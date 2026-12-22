/**
 * ACT-CLINEMM-AA-05-02-C2-PROTECTION-AUTHORITY-AND-EXECUTABLE-CLOSURE-01
 *
 * P0 (W0) + bounded protection-binding repair (W1) at the PRODUCTION
 * host-adapter / typed-tool boundary.
 *
 * The reviewed subject bound the integrity admission contract's
 * `protectionInForce` field to `resolveWorkspaceTrust() === true`
 * (`scoped-integrity-host.ts`). Editor Workspace Trust is the editor's
 * decision about running workspace code — it is NOT an enforcement boundary
 * and NOT a protection witness for an in-host native file read. This suite
 * exercises the ACTUAL production adapter
 * (`createVscodeScopedIntegrityHost`) over a REAL live session read authority
 * and asserts the fail-closed contract:
 *
 *   - workspace trust established with protection absent/unknown -> NO admission
 *   - a valid independently scoped grant with actual required protection ->
 *     eligible, and only under ALL incumbent controls
 *   - invalidated authority and unavailable/lost protection -> no stale or
 *     less-protected admission
 *
 * The protection source used in the positive synthetic controls is a
 * SYNTHETIC double labelled as such: it exercises the binding, it does not
 * claim a production enforcement boundary. Production supplies no such
 * source, so the capability remains unavailable in production by design.
 */

import { createHash } from "node:crypto"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentToolContext } from "@cline/shared"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import {
	createVscodeScopedIntegrityHost,
	SCOPED_INTEGRITY_PROTECTION_OPERATION_CLASS,
	type ScopedIntegrityProtectionEvidence,
} from "./scoped-integrity-host"
import { createScopedIntegrityTool, type ScopedIntegrityHost, type ScopedIntegrityToolResult } from "./scoped-integrity-tool"

const sha = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

let root: string
let alpha: string
let alphaDigest: string

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), "aa0502c2-protection-"))
	alpha = join(root, "alpha.txt")
	writeFileSync(alpha, "c2-alpha-inert\n", "utf8")
	alphaDigest = sha("c2-alpha-inert\n")
})

afterAll(() => {
	rmSync(root, { recursive: true, force: true })
})

const context = (): AgentToolContext => ({ agentId: "aa0502c2-test", iteration: 0 }) as AgentToolContext

/** A SYNTHETIC protection-evidence double — exercises the binding, claims no production boundary. */
const SYNTHETIC_EVIDENCE: ScopedIntegrityProtectionEvidence = Object.freeze({
	boundary: "synthetic-test-double",
	enforces: SCOPED_INTEGRITY_PROTECTION_OPERATION_CLASS,
	inForce: true,
})

interface ProductionHostOver {
	trusted?: boolean
	/** Synthetic protection evidence supplied to the adapter (production supplies none). */
	protectionEvidence?: ScopedIntegrityProtectionEvidence | undefined
	owner?: { sessionId: string; taskId: string | undefined } | undefined
}

/**
 * Build the ACTUAL production host adapter over a REAL live session read
 * authority bound to the disposable fixture root.
 */
async function makeProductionHost(over: ProductionHostOver = {}): Promise<{
	host: ScopedIntegrityHost
	authority: Awaited<ReturnType<typeof createSessionCodeIntelligenceReadAuthority>>
}> {
	const authority = createSessionCodeIntelligenceReadAuthority(root)
	await authority.initialize()
	const host = createVscodeScopedIntegrityHost({
		authority,
		workspaceRoot: root,
		resolveActiveOwner: () => ("owner" in over ? over.owner : { sessionId: "sess-aa0502c2", taskId: "task-aa0502c2" }),
		resolveWorkspaceTrust: () => ("trusted" in over ? over.trusted : true),
		...(over.protectionEvidence === undefined ? {} : { resolveProtectionEvidence: () => over.protectionEvidence }),
	})
	return { host, authority }
}

async function invoke(host: ScopedIntegrityHost, operationId: string): Promise<ScopedIntegrityToolResult> {
	const tool = createScopedIntegrityTool({ host })
	return (await tool.execute(
		{ operationId, members: [{ path: alpha, expectedSha256: alphaDigest }] },
		context(),
	)) as ScopedIntegrityToolResult
}

describe("ACT-CLINEMM-AA-05-02-C2 — protection evidence is not editor workspace trust", () => {
	it("P0 control: trusted workspace with protection absent/unknown cannot establish admission", async () => {
		const { host, authority } = await makeProductionHost({ trusted: true })
		try {
			const r = await invoke(host, "op-c2-trusted-no-protection")
			expect(r.status).toBe("refused")
			expect(r.reason).toBe("authority_unbound")
			expect(r.verifiedCount).toBe(0)
			expect(r.authorityApplied).toBe(false)
		} finally {
			await authority.dispose()
		}
	})

	it("workspace trust is a separate prerequisite: protection evidence without trust still refuses", async () => {
		const { host, authority } = await makeProductionHost({ trusted: false, protectionEvidence: SYNTHETIC_EVIDENCE })
		try {
			const r = await invoke(host, "op-c2-untrusted-with-evidence")
			expect(r.status).toBe("refused")
			expect(r.reason).toBe("authority_unbound")
			expect(r.verifiedCount).toBe(0)
		} finally {
			await authority.dispose()
		}
	})

	it("protection evidence for a different operation class is not accepted", async () => {
		const { host, authority } = await makeProductionHost({
			trusted: true,
			protectionEvidence: {
				...SYNTHETIC_EVIDENCE,
				enforces: "spawned_process" as typeof SCOPED_INTEGRITY_PROTECTION_OPERATION_CLASS,
			},
		})
		try {
			const r = await invoke(host, "op-c2-wrong-class")
			expect(r.status).toBe("refused")
			expect(r.reason).toBe("authority_unbound")
			expect(r.verifiedCount).toBe(0)
		} finally {
			await authority.dispose()
		}
	})

	it("protection evidence that is not in force is not accepted", async () => {
		const { host, authority } = await makeProductionHost({
			trusted: true,
			protectionEvidence: { ...SYNTHETIC_EVIDENCE, inForce: false },
		})
		try {
			const r = await invoke(host, "op-c2-evidence-not-in-force")
			expect(r.status).toBe("refused")
			expect(r.reason).toBe("authority_unbound")
			expect(r.verifiedCount).toBe(0)
		} finally {
			await authority.dispose()
		}
	})

	it("a valid independently scoped grant with actual required protection is eligible (synthetic evidence double)", async () => {
		const { host, authority } = await makeProductionHost({ trusted: true, protectionEvidence: SYNTHETIC_EVIDENCE })
		try {
			const r = await invoke(host, "op-c2-eligible")
			expect(r.status).toBe("all_verified")
			expect(r.verifiedCount).toBe(1)
			expect(r.authorityApplied).toBe(true)
			expect(r.taskId).toBe("task-aa0502c2")
			expect(r.ownerId).toBe("sess-aa0502c2")
		} finally {
			await authority.dispose()
		}
	})

	it("revoked authority cannot use a previously established protection evidence", async () => {
		const { host, authority } = await makeProductionHost({ trusted: true, protectionEvidence: SYNTHETIC_EVIDENCE })
		await authority.dispose()
		const r = await invoke(host, "op-c2-revoked")
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("authority_unbound")
		expect(r.verifiedCount).toBe(0)
	})

	it("protection that becomes unavailable at use time is re-resolved and refused (no stale admission)", async () => {
		const authority = createSessionCodeIntelligenceReadAuthority(root)
		await authority.initialize()
		let protectionAvailable = true
		let resolveCount = 0
		const host = createVscodeScopedIntegrityHost({
			authority,
			workspaceRoot: root,
			resolveActiveOwner: () => ({ sessionId: "sess-aa0502c2", taskId: "task-aa0502c2" }),
			resolveWorkspaceTrust: () => true,
			resolveProtectionEvidence: () => {
				resolveCount += 1
				return protectionAvailable ? SYNTHETIC_EVIDENCE : undefined
			},
		})
		try {
			const first = await invoke(host, "op-c2-protection-established")
			expect(first.status).toBe("all_verified")
			expect(first.verifiedCount).toBe(1)
			// Protection is lost; the NEXT operation must re-resolve at USE time
			// and refuse — the earlier establishment is not a stale admission.
			protectionAvailable = false
			const second = await invoke(host, "op-c2-protection-lost")
			expect(second.status).toBe("refused")
			expect(second.reason).toBe("authority_unbound")
			expect(second.verifiedCount).toBe(0)
			expect(resolveCount).toBe(2)
		} finally {
			await authority.dispose()
		}
	})

	it("a missing task identity fails closed even with protection evidence", async () => {
		const { host, authority } = await makeProductionHost({
			trusted: true,
			protectionEvidence: SYNTHETIC_EVIDENCE,
			owner: { sessionId: "sess-aa0502c2", taskId: undefined },
		})
		try {
			const r = await invoke(host, "op-c2-unbound-owner")
			expect(r.status).toBe("refused")
			expect(r.reason).toBe("authority_unbound")
			expect(r.verifiedCount).toBe(0)
		} finally {
			await authority.dispose()
		}
	})
})
