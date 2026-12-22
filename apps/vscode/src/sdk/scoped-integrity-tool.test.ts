import { createHash } from "node:crypto"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentToolContext } from "@cline/shared"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
	createScopedIntegrityTool,
	SCOPED_INTEGRITY_TOOL_NAME,
	type ScopedIntegrityHost,
	type ScopedIntegrityToolResult,
} from "./scoped-integrity-tool"

const sha = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

let root: string
let alpha: string
let manifest: string
let alphaDigest: string
let betaDigest: string

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), "aa0502c1-tool-"))
	alpha = join(root, "alpha.txt")
	const beta = join(root, "beta.txt")
	writeFileSync(alpha, "c1-alpha-inert\n", "utf8")
	writeFileSync(beta, "c1-beta-inert\n", "utf8")
	alphaDigest = sha("c1-alpha-inert\n")
	betaDigest = sha("c1-beta-inert\n")
	manifest = join(root, "SHA256SUMS")
	writeFileSync(manifest, `${alphaDigest}  alpha.txt\n${betaDigest}  beta.txt\n`, "utf8")
})

afterAll(() => {
	rmSync(root, { recursive: true, force: true })
})

const context = (signal?: AbortSignal): AgentToolContext =>
	({ agentId: "aa0502c1-test", iteration: 0, ...(signal === undefined ? {} : { signal }) }) as AgentToolContext

interface HostOver {
	live?: boolean
	revision?: number
	trusted?: boolean
	owner?: { sessionId: string; taskId: string | undefined }
}

/** A host double whose facts are the INCUMBENT boundaries' values (cwd, owner, live identity, trust). */
function makeHost(over: HostOver = {}): ScopedIntegrityHost {
	const live = over.live ?? true
	const revision = over.revision ?? 7
	const trusted = over.trusted ?? true
	const owner = "owner" in over ? over.owner : { sessionId: "sess-aa0502c1", taskId: "task-aa0502c1" }
	return {
		resolveAuthorityRevision: () => (live ? revision : undefined),
		resolveAuthority: (decisionEpoch) => {
			if (!live) return undefined
			if (revision !== decisionEpoch) return undefined
			if (owner === undefined || owner.taskId === undefined) return undefined
			return {
				approvedRoots: [root],
				taskId: owner.taskId,
				ownerId: owner.sessionId,
				grantEpoch: revision,
				decisionEpoch,
				valid: true,
				protectionInForce: trusted,
			}
		},
	}
}

async function invoke(host: ScopedIntegrityHost, input: unknown, signal?: AbortSignal): Promise<ScopedIntegrityToolResult> {
	const tool = createScopedIntegrityTool({ host })
	return (await tool.execute(input, context(signal))) as ScopedIntegrityToolResult
}

describe("ACT-CLINEMM-AA-05-02-C1 scoped_integrity_verify production tool", () => {
	it("is a callable typed AgentTool with the canonical name and a strict schema", () => {
		const tool = createScopedIntegrityTool({ host: makeHost() })
		expect(tool.name).toBe(SCOPED_INTEGRITY_TOOL_NAME)
		// Authority-shaped input is rejected: the model may supply ONLY integrity inputs.
		expect(tool.validateInput?.({ operationId: "x", valid: true })).toBeDefined()
		expect(tool.validateInput?.({ operationId: "x", approvedRoots: [root] })).toBeDefined()
		expect(tool.validateInput?.({ operationId: "x", protectionInForce: true })).toBeDefined()
		expect(tool.validateInput?.({ operationId: "x" })).toBeUndefined()
	})

	it("verifies under a host-established authority and correlates the terminal result", async () => {
		const r = await invoke(makeHost(), {
			operationId: "op-c1-manifest",
			manifest: { manifestPath: manifest },
		})
		expect(r.status).toBe("all_verified")
		expect(r.verifiedCount).toBe(2)
		expect(r.members).toHaveLength(2)
		expect(r.authorityApplied).toBe(true)
		expect(r.taskId).toBe("task-aa0502c1")
		expect(r.ownerId).toBe("sess-aa0502c1")
		expect(r.grantEpoch).toBe(7)
	})

	it("reports a mismatch truthfully (never aggregate success)", async () => {
		const r = await invoke(makeHost(), {
			operationId: "op-c1-mismatch",
			members: [{ path: alpha, expectedSha256: "f".repeat(64) }],
		})
		expect(r.status).toBe("mismatch")
		expect(r.mismatchCount).toBe(1)
		expect(r.verifiedCount).toBe(0)
	})

	it("refuses when the host cannot establish any authority (no less-protected fallback)", async () => {
		const host: ScopedIntegrityHost = {
			resolveAuthorityRevision: () => undefined,
			resolveAuthority: () => undefined,
		}
		const r = await invoke(host, {
			operationId: "op-c1-no-authority",
			members: [{ path: alpha, expectedSha256: alphaDigest }],
		})
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("authority_unbound")
		expect(r.verifiedCount).toBe(0)
		expect(r.authorityApplied).toBe(false)
	})

	it("refuses when the required protection is not in force", async () => {
		const r = await invoke(makeHost({ trusted: false }), {
			operationId: "op-c1-no-protection",
			members: [{ path: alpha, expectedSha256: alphaDigest }],
		})
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("authority_unbound")
		expect(r.verifiedCount).toBe(0)
	})

	it("a revoked authority (not live) cannot authorize subsequent use", async () => {
		const r = await invoke(makeHost({ live: false }), {
			operationId: "op-c1-revoked",
			members: [{ path: alpha, expectedSha256: alphaDigest }],
		})
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("authority_unbound")
		expect(r.verifiedCount).toBe(0)
	})

	it("a missing task identity fails closed (unbound owner)", async () => {
		const r = await invoke(makeHost({ owner: { sessionId: "sess-aa0502c1", taskId: undefined } }), {
			operationId: "op-c1-unbound-owner",
			members: [{ path: alpha, expectedSha256: alphaDigest }],
		})
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("authority_unbound")
	})

	it("a pre-aborted signal returns a cancelled result without authority or file work", async () => {
		const controller = new AbortController()
		controller.abort()
		const r = await invoke(makeHost(), { operationId: "op-c1-cancel", members: [{ path: alpha }] }, controller.signal)
		expect(r.status).toBe("cancelled")
		expect(r.verifiedCount).toBe(0)
	})
})
