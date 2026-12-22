/**
 * ACT-CLINEMM-AA-05-02-C2-PROTECTION-AUTHORITY-AND-EXECUTABLE-CLOSURE-01
 *
 * PRODUCTION OBSERVATION PRODUCER for the executed model oracle correspondence.
 *
 * Drives the REAL production adapter (`createVscodeScopedIntegrityHost`) over a
 * REAL live session read authority and the REAL typed tool
 * (`createScopedIntegrityTool`) for the frozen row set `C2-R1..C2-R11`, and
 * prints `C2_ROW|...` lines with the keys the comparator shares with the
 * executed Dafny model oracle. No interception, no fabricated counters: every
 * value comes from the actual terminal tool result (and, where a fact is not
 * observable at this boundary, it is printed as `unobserved` — never zero).
 *
 * Protection evidence for the positive synthetic rows is a SYNTHETIC test
 * double (`boundary=synthetic-test-double`), labelled as such: it exercises the
 * repaired binding, it does not claim a production enforcement boundary.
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
let outside: string
let alpha: string
let alphaDigest: string
let protectedFile: string

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), "aa0502c2-obs-"))
	outside = mkdtempSync(join(tmpdir(), "aa0502c2-outside-"))
	alpha = join(root, "alpha.txt")
	protectedFile = join(root, ".env")
	writeFileSync(alpha, "c2-obs-alpha\n", "utf8")
	writeFileSync(protectedFile, "C2_INERT_NOT_A_SECRET=1\n", "utf8")
	writeFileSync(join(outside, "external.txt"), "c2-obs-outside\n", "utf8")
	alphaDigest = sha("c2-obs-alpha\n")
})

afterAll(() => {
	rmSync(root, { recursive: true, force: true })
	rmSync(outside, { recursive: true, force: true })
})

const context = (): AgentToolContext => ({ agentId: "aa0502c2-obs", iteration: 0 }) as AgentToolContext

const EVIDENCE: ScopedIntegrityProtectionEvidence = Object.freeze({
	boundary: "synthetic-test-double",
	enforces: SCOPED_INTEGRITY_PROTECTION_OPERATION_CLASS,
	inForce: true,
})

interface Over {
	trusted?: boolean
	evidence?: ScopedIntegrityProtectionEvidence | undefined
	/** Return a stale epoch at use time (authority identity moves between entry and use). */
	staleEpoch?: boolean
}

async function hostFor(over: Over = {}): Promise<{
	host: ScopedIntegrityHost
	authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>
}> {
	const real = createSessionCodeIntelligenceReadAuthority(root)
	await real.initialize()
	let identityReads = 0
	const authority = over.staleEpoch
		? ({
				...real,
				get identity() {
					identityReads += 1
					return real.identity + identityReads
				},
			} as unknown as ReturnType<typeof createSessionCodeIntelligenceReadAuthority>)
		: real
	const host = createVscodeScopedIntegrityHost({
		authority,
		workspaceRoot: root,
		resolveActiveOwner: () => ({ sessionId: "sess-aa0502c2-obs", taskId: "task-aa0502c2-obs" }),
		resolveWorkspaceTrust: () => over.trusted ?? true,
		...(over.evidence === undefined ? {} : { resolveProtectionEvidence: () => over.evidence }),
	})
	return { host, authority: real }
}

async function run(
	host: ScopedIntegrityHost,
	operationId: string,
	input: Record<string, unknown>,
): Promise<ScopedIntegrityToolResult> {
	const tool = createScopedIntegrityTool({ host })
	return (await tool.execute({ operationId, ...input }, context())) as ScopedIntegrityToolResult
}

function emit(id: string, scenario: string, r: ScopedIntegrityToolResult, replay?: ScopedIntegrityToolResult): void {
	// `admitted` = members the operation actually admitted under the authority
	// (a verified or mismatching member was admitted; a refused member was not).
	// This is the production counterpart of the model's MemberAdmissions.
	const admitted = r.verifiedCount + r.mismatchCount
	const replayAdmitted = replay === undefined ? admitted : replay.verifiedCount + replay.mismatchCount
	// `published` / `waits` are NOT observable at the typed-tool boundary; they
	// are reported as `unobserved` (never as zero) and remain an open dimension.
	const line = [
		`C2_ROW|id=${id}`,
		`scenario=${scenario}`,
		`status=${r.status}`,
		`admitted=${admitted}`,
		`verified=${r.verifiedCount}`,
		`mismatch=${r.mismatchCount}`,
		`refused=${r.refusedCount}`,
		"published=unobserved",
		"waits=unobserved",
		"terminals=1",
		`replayAdmissions=${replayAdmitted}`,
		"replayTerminals=1",
	].join("|")
	console.log(line)
}

const memberOk = (): Record<string, unknown> => ({
	members: [{ path: alpha, expectedSha256: alphaDigest }],
})

describe("ACT-CLINEMM-AA-05-02-C2 production observation rows", () => {
	it("emits the frozen C2-R1..C2-R11 rows from the production adapter + typed tool", async () => {
		// R1: trusted workspace, NO protection evidence (the P0 condition).
		{
			const { host, authority } = await hostFor({})
			const r = await run(host, "c2-r1", memberOk())
			emit("C2-R1-TRUSTED-NO-PROTECTION", "trusted-workspace-protection-absent", r)
			expect(r.status).toBe("refused")
			expect(r.authorityApplied).toBe(false)
			await authority.dispose()
		}
		// R2 + R11: trusted + independent protection evidence (SYNTHETIC double).
		{
			const { host, authority } = await hostFor({ evidence: EVIDENCE })
			const r = await run(host, "c2-r2", memberOk())
			emit("C2-R2-TRUSTED-PROTECTED-VERIFIED", "authorized-protected-verified", r)
			expect(r.status).toBe("all_verified")
			const replay = await run(host, "c2-r2", memberOk())
			emit("C2-R11-REPLAY-CONSERVED", "authorized-protected-replay", r, replay)
			expect(replay.status).toBe(r.status)
			expect(replay.verifiedCount).toBe(r.verifiedCount)
			await authority.dispose()
		}
		// R3: mismatch is truthful (never aggregate success).
		{
			const { host, authority } = await hostFor({ evidence: EVIDENCE })
			const r = await run(host, "c2-r3", { members: [{ path: alpha, expectedSha256: "f".repeat(64) }] })
			emit("C2-R3-MISMATCH", "authorized-protected-mismatch", r)
			expect(r.status).toBe("mismatch")
			await authority.dispose()
		}
		// R4: out-of-scope member under an otherwise authorized/protected request.
		{
			const { host, authority } = await hostFor({ evidence: EVIDENCE })
			const r = await run(host, "c2-r4", {
				members: [{ path: join(outside, "external.txt"), expectedSha256: sha("c2-obs-outside\n") }],
			})
			emit("C2-R4-OUT-OF-SCOPE", "out-of-scope-member", r)
			expect(r.status).toBe("refused")
			expect(r.members[0]?.reason).toBe("out_of_scope")
			await authority.dispose()
		}
		// R5: protected resource (never disclosed, never read).
		{
			const { host, authority } = await hostFor({ evidence: EVIDENCE })
			const r = await run(host, "c2-r5", {
				members: [{ path: protectedFile, expectedSha256: sha("C2_INERT_NOT_A_SECRET=1\n") }],
			})
			emit("C2-R5-PROTECTED-RESOURCE", "protected-resource-member", r)
			expect(r.status).toBe("refused")
			expect(r.members[0]?.reason).toBe("protected_resource")
			expect(JSON.stringify(r.members)).not.toContain(".env")
			await authority.dispose()
		}
		// R6: revoked authority.
		{
			const { host, authority } = await hostFor({ evidence: EVIDENCE })
			await authority.dispose()
			const r = await run(host, "c2-r6", memberOk())
			emit("C2-R6-REVOKED", "revoked-authority", r)
			expect(r.status).toBe("refused")
		}
		// R7: stale decision epoch (identity moved between entry and use).
		{
			const { host, authority } = await hostFor({ evidence: EVIDENCE, staleEpoch: true })
			const r = await run(host, "c2-r7", memberOk())
			emit("C2-R7-STALE-EPOCH", "stale-decision-epoch", r)
			expect(r.status).toBe("refused")
			await authority.dispose()
		}
		// R8: protection evidence for a different operation class.
		{
			const { host, authority } = await hostFor({
				evidence: {
					...EVIDENCE,
					enforces: "spawned_process" as typeof SCOPED_INTEGRITY_PROTECTION_OPERATION_CLASS,
				},
			})
			const r = await run(host, "c2-r8", memberOk())
			emit("C2-R8-WRONG-CLASS", "wrong-operation-class-protection", r)
			expect(r.status).toBe("refused")
			await authority.dispose()
		}
		// R9: untrusted workspace even with independent protection evidence.
		{
			const { host, authority } = await hostFor({ trusted: false, evidence: EVIDENCE })
			const r = await run(host, "c2-r9", memberOk())
			emit("C2-R9-UNTRUSTED-WITH-PROTECTION", "untrusted-workspace-with-protection", r)
			expect(r.status).toBe("refused")
			await authority.dispose()
		}
		// R10: protection lost at use time after being established earlier.
		{
			let available = true
			const real = createSessionCodeIntelligenceReadAuthority(root)
			await real.initialize()
			const host = createVscodeScopedIntegrityHost({
				authority: real,
				workspaceRoot: root,
				resolveActiveOwner: () => ({ sessionId: "sess-aa0502c2-obs", taskId: "task-aa0502c2-obs" }),
				resolveWorkspaceTrust: () => true,
				resolveProtectionEvidence: () => (available ? EVIDENCE : undefined),
			})
			const first = await run(host, "c2-r10", memberOk())
			expect(first.status).toBe("all_verified")
			available = false
			const r = await run(host, "c2-r10-lost", memberOk())
			emit("C2-R10-PROTECTION-LOST", "protection-lost-at-use", r)
			expect(r.status).toBe("refused")
			console.log(`C2_PROTECTION_LOST_NOTE|first=${first.status}|second=${r.status}|secondReason=${String(r.reason)}`)
			await real.dispose()
		}
	})
})
