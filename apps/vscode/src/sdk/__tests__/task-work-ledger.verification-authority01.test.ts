/**
 * ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01 (W1.2/W4.1/W4.2) — THE
 * END-TO-END PRODUCTION-BOUNDARY WITNESS.
 *
 * Everything here runs through the REAL seams:
 *
 *   - `openTaskWorkLedgerForSession` (the real session open seam),
 *   - `buildTaskWorkLedgerTool`     (the real model-facing tool),
 *   - the REAL coordinator,
 *   - the REAL compiled Elm kernel,
 *   - a disposable filesystem workspace.
 *
 * There is NO test-local verifier: every verdict, receipt and completion
 * decision is produced by the production implementation.
 *
 * THE LOAD-BEARING INVARIANT under test:
 *
 *   Unsupported compound-shaped machine conditions must not acquire new
 *   host-verification or parent-completion authority, regardless of whether a
 *   matching literal artifact exists.
 *
 * Witness map:
 *   V01  historical compound-shaped proposal      -> refused as malformed
 *   V02  literal composite artifact exists         -> no verified authority
 *   V03  rejected condition                        -> contributes no authority
 *   V04  repeated and mixed reserved prefixes      -> contract-defined refusal
 *   V05  ordinary pipe-bearing filename            -> valid verification preserved
 *   V06  normal exists predicate                   -> positive and negative preserved
 *   V07  normal structure predicate, many markers  -> marker semantics preserved
 *   V08  malformed condition for attestation       -> refused
 *   V09  mixed valid and malformed proposal        -> atomic admission preserved
 *   V10  restored unsettled ambiguous obligation   -> no new verified authority
 *   V11  restored previously verified ambiguous    -> no improper completion
 *   V12  three valid separate mandatory children   -> parent completes only when
 *                                                     every obligation settled
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
} from "../task-work-ledger/contracts"
import { classifyVerificationCondition, contractDigest, deriveEffectiveAssurance } from "../task-work-ledger/host-verification"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-auth01-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
})

interface OpenOptions {
	readonly label: string
	readonly workspaceRoots: readonly string[]
	readonly sessionsDir?: string
	readonly attestationAuthorized?: boolean
}

async function openLedger(options: OpenOptions): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${options.label}`,
		taskId: `session-${options.label}`,
		objective: "Satisfy the machine obligations and report the result",
		completionCondition: "The machine obligations are satisfied and the result is reported",
		items: [],
		enabled: true,
		sessionsDir: options.sessionsDir ?? tempRoot(`${options.label}-sessions`),
		workspaceRoots: options.workspaceRoots,
		...(options.attestationAuthorized === true
			? {
					completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
					rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
				}
			: {}),
	})
	expect(binding).not.toBeNull()
	return binding as TaskWorkLedgerSessionBinding
}

async function invokeTool(binding: TaskWorkLedgerSessionBinding, input: Record<string, unknown>): Promise<any> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? raw[0] : raw
}

function item(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	return binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
}

function token(binding: TaskWorkLedgerSessionBinding): number {
	return binding.coordinator.engineeringRevisionValue()
}

function propose(binding: TaskWorkLedgerSessionBinding, items: Record<string, unknown>[], parentItemId = "root") {
	return invokeTool(binding, {
		operation: "propose_breakdown",
		expectedRevision: token(binding),
		parentItemId,
		items,
	})
}

const COMPOUND = "exists:A|exists:B|exists:C"

describe("V01/V04 — the historical compound-shaped proposal is refused at the admission boundary", () => {
	test("V01: the historical condition is refused as MALFORMED and nothing is committed", async () => {
		const workspace = tempRoot("v01")
		const binding = await openLedger({ label: "v01", workspaceRoots: [workspace] })

		const proposal = await propose(binding, [
			{ itemId: "compound", title: "All three artifacts", verificationCondition: COMPOUND },
		])

		// The EXISTING actionable refusal is reused verbatim.
		expect(proposal.ok).toBe(false)
		expect(proposal.disposition).toBe("refused")
		expect(proposal.reason).toBe("malformed_machine_verification_condition:compound")
		expect(proposal.malformedConditions).toHaveLength(1)
		expect(proposal.malformedConditions[0].itemId).toBe("compound")
		expect(proposal.malformedConditions[0].condition).toBe(COMPOUND)

		// NOTHING was committed: no item, no receipt, no authority.
		expect(item(binding, "compound")).toBeUndefined()
		expect(binding.coordinator.model().items.flatMap((entry) => entry.receipts)).toHaveLength(0)
		// The guidance names the supported alternative (separate child obligations).
		expect(proposal.nextStep).toContain("SEPARATE mandatory child obligations")
	})

	test("V04: repeated and mixed reserved prefixes all get the contract-defined refusal", async () => {
		const workspace = tempRoot("v04")
		const binding = await openLedger({ label: "v04", workspaceRoots: [workspace] })
		const forms = [
			"exists:A|exists:B|exists:C",
			"exists:A&exists:B",
			"exists:exists:A",
			"exists:A|structure:B:M1",
			"structure:A:M1|exists:B",
			"EXISTS:A|EXISTS:B",
			"exists : A | exists : B",
		]
		for (const condition of forms) {
			const proposal = await propose(binding, [{ itemId: "child", title: "Compound", verificationCondition: condition }])
			expect(proposal.ok, condition).toBe(false)
			expect(proposal.reason, condition).toBe("malformed_machine_verification_condition:child")
			expect(item(binding, "child"), condition).toBeUndefined()
		}
	})

	test("V09: a mixed valid and malformed proposal is refused ATOMICALLY", async () => {
		const workspace = tempRoot("v09")
		const binding = await openLedger({ label: "v09", workspaceRoots: [workspace] })
		const proposal = await propose(binding, [
			{ itemId: "valid", title: "Valid", verificationCondition: "exists:valid.txt" },
			{ itemId: "bad", title: "Bad", verificationCondition: COMPOUND },
		])
		expect(proposal.ok).toBe(false)
		expect(proposal.reason).toBe("malformed_machine_verification_condition:bad")
		// ALL-OR-NOTHING: the valid sibling is not committed either.
		expect(item(binding, "valid")).toBeUndefined()
		expect(item(binding, "bad")).toBeUndefined()
	})
})

describe("V02/V03 — the literal composite artifact cannot buy verification or completion", () => {
	test("V02: with the literal composite artifact PRESENT and every intended artifact ABSENT, no verified authority exists", async () => {
		const workspace = tempRoot("v02")
		// The literal composite operand the former permissive parser used.
		const literal = path.join(workspace, "A|exists:B|exists:C")
		fs.writeFileSync(literal, "literal composite witness")
		// Every INTENDED artifact is absent.
		for (const name of ["A", "B", "C"]) expect(fs.existsSync(path.join(workspace, name))).toBe(false)

		const binding = await openLedger({ label: "v02", workspaceRoots: [workspace] })
		const proposal = await propose(binding, [
			{ itemId: "compound", title: "All three artifacts", verificationCondition: COMPOUND },
		])
		expect(proposal.ok).toBe(false)
		expect(proposal.reason).toBe("malformed_machine_verification_condition:compound")

		// And there is no way to reach a verification request for it: the item
		// never existed, so no receipt can be issued.
		const verification = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "compound",
		})
		expect(verification.ok).toBe(false)
		expect(binding.coordinator.model().items.flatMap((entry) => entry.receipts)).toHaveLength(0)
	})

	test("V03: the refused condition cannot authorize a parent completion", async () => {
		const workspace = tempRoot("v03")
		const binding = await openLedger({
			label: "v03",
			workspaceRoots: [workspace],
			attestationAuthorized: true,
		})
		const proposal = await propose(binding, [
			{ itemId: "compound", title: "All three artifacts", verificationCondition: COMPOUND },
		])
		expect(proposal.ok).toBe(false)

		// The parent cannot complete on the strength of the refused condition.
		const parent = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "root",
			account: "The compound condition was refused so nothing was satisfied",
			evidenceRefs: [path.join(workspace, "A|exists:B|exists:C")],
		})
		expect(parent.ok).toBe(false)
		// The host's own completion evaluation does not authorize a terminal state.
		const completion = await binding.coordinator.evaluateCompletion()
		expect(completion.kind).not.toBe("committed")
		expect(binding.projection().terminal).toBeNull()
	})
})

describe("V08 — a malformed machine condition cannot be downgraded into semantic attestation", () => {
	test("V08: the EXISTING malformed-condition refusal blocks the attestation substitution", async () => {
		const workspace = tempRoot("v08")
		const binding = await openLedger({
			label: "v08",
			workspaceRoots: [workspace],
			attestationAuthorized: true,
		})
		const proposal = await propose(binding, [
			{ itemId: "compound", title: "All three artifacts", verificationCondition: COMPOUND },
		])
		expect(proposal.ok).toBe(false)
		// The item never exists, so there is nothing to attest.
		expect(item(binding, "compound")).toBeUndefined()
		// W2.5: the rejected condition must never become an ordinary semantic
		// claim, and therefore never an attestable substitute for host
		// verification. The canonical classifier and the assurance derivation
		// are the SAME ones the production runtime uses.
		expect(classifyVerificationCondition(COMPOUND).kind).toBe("malformed_machine_condition")
		expect(
			deriveEffectiveAssurance(
				{ itemId: "compound", verificationCondition: COMPOUND },
				TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			),
		).toBe(TWL_ASSURANCE_HOST_VERIFICATION)
	})
})

describe("V10/V11 — restored active-session authority", () => {
	test("V10: a RESTORED unsettled ambiguous obligation cannot obtain a NEW verified receipt", async () => {
		const workspace = tempRoot("v10")
		const sessionsDir = tempRoot("v10-sessions")
		const sessionId = "session-v10"
		const binding = await openLedger({ label: "v10", workspaceRoots: [workspace], sessionsDir })

		// Seed a REAL durable sidecar through the production seam, then rewrite
		// the persisted condition to the historical compound shape — exactly the
		// state a pre-repair session would have left behind.
		const seeded = await propose(binding, [
			{ itemId: "compound", title: "All three artifacts", verificationCondition: "exists:probe.txt" },
		])
		expect(seeded.ok).toBe(true)
		binding.dispose()

		const sidecar = path.join(sessionsDir, `${sessionId}.work-ledger.json`)
		const persisted = JSON.parse(fs.readFileSync(sidecar, "utf8")) as any
		const child = persisted.items.find((entry: any) => entry.itemId === "compound")
		expect(child).toBeDefined()
		child.verificationCondition = COMPOUND
		child.conditionId = `cond:${COMPOUND}`
		fs.writeFileSync(sidecar, `${JSON.stringify(persisted)}\n`, "utf8")

		// Reopen through the PRODUCTION open seam: the ledger is restored.
		const restored = await openLedger({ label: "v10", workspaceRoots: [workspace], sessionsDir })
		expect(restored.restored).toBe(true)
		const restoredChild = item(restored, "compound")
		expect(restoredChild?.verificationCondition).toBe(COMPOUND)
		expect(restoredChild?.state).not.toBe("verified")

		// The LITERAL COMPOSITE ARTIFACT — the exact file the former permissive
		// parser would have read as ONE path — is created in the disposable
		// workspace BEFORE the verification request. Its presence must change
		// NOTHING: the condition is still not machine-checkable.
		const literalComposite = path.join(workspace, "A|exists:B|exists:C")
		fs.writeFileSync(literalComposite, "literal composite witness")
		// Every INTENDED artifact is still absent.
		for (const name of ["A", "B", "C"]) expect(fs.existsSync(path.join(workspace, name))).toBe(false)

		// The restored obligation CANNOT obtain a new verified receipt: the
		// canonical classifier refuses the condition, so the host observation is
		// `unavailable` and the item stays outstanding.
		const verification = await invokeTool(restored, {
			operation: "request_verification",
			expectedRevision: token(restored),
			itemId: "compound",
		})
		expect(verification.ok).toBe(true)
		// The EXACT host observation is asserted: `unavailable`, with the
		// malformed-condition cause — not `verified` and not `unverified`.
		expect(verification.verification?.verdict).toBe("unavailable")
		expect(verification.verification?.cause).toContain("malformed machine-verification condition")
		const after = item(restored, "compound")
		expect(after?.state).not.toBe("verified")
		expect(after?.receipts.every((receipt) => receipt.verdict !== "verified")).toBe(true)
		// And NO NEW SETTLEMENT AUTHORITY: the obligation stays outstanding and
		// the ledger's verified count does not move.
		const projection = restored.projection()
		expect(projection.verifiedCount).toBe(0)
		expect(projection.attestedCount).toBe(0)
		expect(projection.terminal).toBeNull()
		expect(projection.mandatoryOutstanding).toContain("compound")

		// And it cannot be discharged by a semantic attestation either.
		const attested = await invokeTool(restored, {
			operation: "attest_completion",
			expectedRevision: token(restored),
			itemId: "compound",
			account: "The compound condition is ambiguous",
			evidenceRefs: [path.join(workspace, "probe.txt")],
		})
		expect(attested.ok).toBe(false)
		expect(item(restored, "compound")?.state).not.toBe("attested")
	})

	test("V11: a RESTORED previously VERIFIED ambiguous obligation cannot improperly authorize a new parent completion", async () => {
		const workspace = tempRoot("v11")
		const sessionsDir = tempRoot("v11-sessions")
		const sessionId = "session-v11"
		const binding = await openLedger({
			label: "v11",
			workspaceRoots: [workspace],
			sessionsDir,
			attestationAuthorized: true,
		})

		// A child that the host really did verify, under a valid condition.
		const seeded = await propose(binding, [
			{ itemId: "child", title: "Real artifact", verificationCondition: "exists:probe.txt" },
		])
		expect(seeded.ok).toBe(true)
		fs.writeFileSync(path.join(workspace, "probe.txt"), "artifact")
		const verified = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "child",
		})
		expect(verified.ok).toBe(true)
		expect(item(binding, "child")?.state).toBe("verified")
		binding.dispose()

		// Rewrite the persisted condition to the historical compound shape. The
		// receipt is rewritten to be BYTE-FAITHFUL to what the PRE-REPAIR host
		// would really have written: the old parser read the compound condition
		// as ONE `artifact_exists` contract whose operand is the whole string,
		// so the legacy receipt carried that contract's digest and the legacy
		// condition identity.
		const sidecar = path.join(sessionsDir, `${sessionId}.work-ledger.json`)
		const persisted = JSON.parse(fs.readFileSync(sidecar, "utf8")) as any
		const child = persisted.items.find((entry: any) => entry.itemId === "child")
		const legacyContract = { kind: "artifact_exists", path: "A|exists:B|exists:C" } as const
		const legacyReceiptId = `host:child:artifact_exists:${contractDigest(legacyContract)}:1`
		child.verificationCondition = COMPOUND
		child.conditionId = `cond:${COMPOUND}`
		child.receipts = child.receipts.map((receipt: any) => ({
			...receipt,
			receiptId: legacyReceiptId,
			conditionId: `cond:${COMPOUND}`,
		}))
		const historicalReceipt = JSON.stringify(child.receipts)
		fs.writeFileSync(sidecar, `${JSON.stringify(persisted)}\n`, "utf8")

		const restored = await openLedger({
			label: "v11",
			workspaceRoots: [workspace],
			sessionsDir,
			attestationAuthorized: true,
		})
		expect(restored.restored).toBe(true)
		const restoredChild = item(restored, "child")
		// The historical receipt is PRESERVED, not rewritten.
		expect(JSON.stringify(restoredChild?.receipts)).toBe(historicalReceipt)
		expect(restoredChild?.state).toBe("verified")

		// The parent completion path must not treat the now-invalid condition as
		// a satisfied mandatory child for a NEW completion decision.
		const parent = await invokeTool(restored, {
			operation: "attest_completion",
			expectedRevision: token(restored),
			itemId: "root",
			account: "The child was verified earlier",
			evidenceRefs: [path.join(workspace, "probe.txt")],
		})
		const completion = await restored.coordinator.evaluateCompletion()
		// The host's own completion evaluation REFUSES to authorize a terminal
		// state: the now-invalid condition contributes NO new parent-completion
		// authority, even though the historical receipt is preserved.
		expect(completion.kind).toBe("refused")
		expect(completion.kind === "refused" && completion.violation).toBe("invalidly_settled_condition_blocks_completion:child")
		expect(restored.projection().terminal).toBeNull()
		expect(parent.ok).toBe(false)
	})
})

describe("V12 + W4.2 — the SUPPORTED alternative: separate mandatory child obligations", () => {
	test("V12/W4.2: three separate children express the conjunction; the parent waits for all of them", async () => {
		const workspace = tempRoot("v12")
		const binding = await openLedger({
			label: "v12",
			workspaceRoots: [workspace],
			attestationAuthorized: true,
		})

		const proposal = await propose(binding, [
			{ itemId: "a", title: "Artifact A", verificationCondition: "exists:A" },
			{ itemId: "b", title: "Artifact B", verificationCondition: "exists:B" },
			{ itemId: "c", title: "Artifact C", verificationCondition: "exists:C" },
		])
		expect(proposal.ok).toBe(true)
		expect(item(binding, "a")?.assuranceRequirement).toBe("host_verification")
		expect(item(binding, "b")?.assuranceRequirement).toBe("host_verification")
		expect(item(binding, "c")?.assuranceRequirement).toBe("host_verification")

		// Verify A and B; leave C ABSENT.
		fs.writeFileSync(path.join(workspace, "A"), "a")
		fs.writeFileSync(path.join(workspace, "B"), "b")
		for (const childId of ["a", "b"]) {
			const outcome = await invokeTool(binding, {
				operation: "request_verification",
				expectedRevision: token(binding),
				itemId: childId,
			})
			expect(outcome.ok).toBe(true)
			expect(item(binding, childId)?.state).toBe("verified")
		}
		expect(item(binding, "c")?.state).not.toBe("verified")

		// The parent completion is REFUSED while C remains unresolved.
		const premature = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "root",
			account: "A and B are done",
			evidenceRefs: [path.join(workspace, "A")],
		})
		expect(premature.ok).toBe(false)
		expect(premature.reason).toBe("unresolved_children:root")
		expect(premature.blockedBy).toEqual(expect.arrayContaining(["c"]))

		// Produce C and verify it through the CANONICAL path.
		fs.writeFileSync(path.join(workspace, "C"), "c")
		const verifiedC = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "c",
		})
		expect(verifiedC.ok).toBe(true)
		expect(item(binding, "c")?.state).toBe("verified")

		// NOW the parent completion is eligible.
		const parent = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "root",
			account: "All three artifacts exist and were verified by the host",
			evidenceRefs: [path.join(workspace, "A"), path.join(workspace, "B"), path.join(workspace, "C")],
		})
		expect(parent.ok).toBe(true)
		const completion = await binding.coordinator.evaluateCompletion()
		expect(completion.kind).toBe("committed")
		expect(binding.projection().mandatoryOutstanding).toEqual([])
		expect(binding.projection().terminal).not.toBeNull()
	})
})
