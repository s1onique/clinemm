/**
 * ACT-CLINEMM-VERIFICATION-RECEIPT-AVAILABILITY-RECON-01 (EQI-01) — W3.
 *
 * THE PRODUCTION-SEAM CHARACTERIZATION WITNESSES FOR THE INCIDENT.
 *
 * Everything here runs through the REAL seams:
 *
 *   - `openTaskWorkLedgerForSession` (the real session open seam),
 *   - `buildTaskWorkLedgerTool`     (the real model-facing tool, whose
 *     `attest_completion` ADAPTER composes the existing kernel transitions),
 *   - the REAL coordinator,
 *   - the REAL compiled Elm kernel,
 *   - a disposable filesystem workspace.
 *
 * There is NO test-local verifier and NO copied approximation of the decision:
 * every verdict, receipt, settlement and completion decision below is produced
 * by the production implementation.
 *
 * WHAT THIS WITNESS SET ESTABLISHES
 * ---------------------------------
 * The incident (PolyC `ACT-POLYC-LEGACY-C-LEXER-EOF-SAFETY01-CORRECTION01`)
 * reported 9 verification receipts, ALL unavailable, 0 verified obligations,
 * 9 attested obligations. Its predecessor reported 8 verified / 1 attested.
 *
 * The discriminating mechanism is the SHAPE OF THE DECLARED CONDITION, not a
 * verifier failure and not a completion-policy change:
 *
 *   - the predecessor declared `exists:<path>` (reserved machine syntax);
 *   - CORRECTION01 declared the literal prose token `semantic`.
 *
 * A condition that does not open with a reserved prefix classifies as
 * `semantic_claim`, for which the host verifier has NO authority and answers
 * `unavailable` BY DESIGN. The obligation is then attestation-eligible under
 * `semantic_attestation_authorized`, so a model attestation settles it, and the
 * terminal disposition counts it as settled.
 *
 * Witness map:
 *   A (availability)  — the real verifier's verdict for each condition shape
 *   B (settlement)    — unavailable receipt → attestation settles the obligation
 *   C (completion)    — attested obligations → completion authorized
 *   D (the guard)     — a machine-checkable condition is NEVER attestable
 *
 * EVIDENCE CLASS: REPRODUCED_REAL_PRODUCTION_SEAM (the composed `attest_completion`
 * adapter, the real coordinator and the real Elm kernel are exercised).
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-eqi01-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
})

interface OpenOptions {
	readonly label: string
	readonly workspaceRoots: readonly string[]
	readonly attestationAuthorized?: boolean
}

async function openLedger(options: OpenOptions): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${options.label}`,
		taskId: `session-${options.label}`,
		objective: "Restore executable EOF qualification and report the result",
		completionCondition: "The work packages are settled and the result is reported",
		items: [],
		enabled: true,
		sessionsDir: tempRoot(`${options.label}-sessions`),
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

/**
 * The tool result is an open record in the incumbent contract; the witnesses
 * assert on the fields they observe, so a narrow structural type is used here
 * rather than `any`.
 */
interface ToolResult {
	readonly ok?: boolean
	readonly disposition?: string
	readonly reason?: string
	readonly revision?: number
	readonly steps?: readonly { readonly operation: string }[]
	readonly verification?: { readonly verdict: string; readonly cause: string; readonly receiptId: string }
	readonly blockedBy?: readonly string[]
	readonly inadmissibleConditions?: readonly { readonly itemId: string; readonly cause: string }[]
	readonly malformedConditions?: readonly { readonly itemId: string; readonly condition: string }[]
}

async function invokeTool(binding: TaskWorkLedgerSessionBinding, input: Record<string, unknown>): Promise<ToolResult> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute(input, {} as never)
	const record = Array.isArray(raw) ? raw[0] : raw
	// The tool contract is an OPEN record, so the raw value is narrowed to the
	// observed structural shape explicitly. An absent or non-record result is a
	// defect in the witness itself and must fail loudly rather than be read as
	// an empty result.
	if (record === undefined || record === null || typeof record !== "object") {
		throw new Error("Expected the task work ledger tool to return a result record")
	}
	return record as ToolResult
}

/**
 * The verification receipt a witness observes.
 *
 * The receipt is OPTIONAL on the tool result, so every witness narrows it
 * explicitly: a missing receipt is a failure of the witness's premise, never a
 * silently-skipped assertion.
 */
function receiptOf(result: ToolResult): { readonly verdict: string; readonly cause: string; readonly receiptId: string } {
	const verification = result.verification
	if (verification === undefined) {
		throw new Error("Expected an actual verification receipt")
	}
	return verification
}

/** The inadmissible conditions a witness observes. */
function inadmissibleOf(result: ToolResult): readonly { readonly itemId: string; readonly cause: string }[] {
	const conditions = result.inadmissibleConditions
	if (conditions === undefined) {
		throw new Error("Expected inadmissible verification conditions")
	}
	return conditions
}

function item(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	return binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
}

function token(binding: TaskWorkLedgerSessionBinding): number {
	return binding.coordinator.engineeringRevisionValue()
}

function propose(
	binding: TaskWorkLedgerSessionBinding,
	items: Record<string, unknown>[],
	parentItemId = "root",
): Promise<ToolResult> {
	return invokeTool(binding, {
		operation: "propose_breakdown",
		expectedRevision: token(binding),
		parentItemId,
		items,
	})
}

/**
 * An attestation requires at least one RESOLVABLE evidence reference — the host
 * resolves the reference itself (a reference that does not resolve makes the
 * attestation inadmissible). Resolution establishes the validity of the
 * reference, NOT semantic correctness.
 */
function evidenceArtifact(workspace: string, name = "evidence.txt"): string {
	const artifact = path.join(workspace, name)
	fs.writeFileSync(artifact, "observed evidence\n", "utf8")
	return artifact
}

/**
 * The CORRECTION01 declaration shape: the literal prose token `semantic`.
 * This is reproduced VERBATIM from the incident transcript.
 */
const SEMANTIC = "semantic"

describe("A — the real verifier's verdict per declared condition shape", () => {
	test("A1: `semantic` is a semantic claim → the host answers `unavailable`", async () => {
		const workspace = tempRoot("a1")
		const binding = await openLedger({ label: "a1", workspaceRoots: [workspace] })

		const proposal = await propose(binding, [
			{ itemId: "w3", title: "W3 exact EOF contract", verificationCondition: SEMANTIC },
		])
		expect(proposal.ok).toBe(true)

		const result = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "w3",
		})

		// The receipt EXISTS (dispatch WAS attempted) and it says `unavailable`.
		const receipt = receiptOf(result)
		expect(result.ok).toBe(true)
		expect(result.disposition).toBe("committed")
		expect(receipt.verdict).toBe("unavailable")
		expect(receipt.cause).toContain("no host authority establishes semantic correctness")
		expect(receipt.receiptId).toContain("host:w3:semantic_claim:")

		// The obligation is NOT settled — it stays awaiting verification.
		expect(item(binding, "w3")?.state).toBe("awaiting_verification")
		const projection = binding.coordinator.operatorProjection()
		expect(projection.verifiedCount).toBe(0)
		expect(projection.attestedCount).toBe(0)
		expect(projection.mandatoryOutstanding).toContain("w3")
	})

	test("A2: `exists:<path>` is machine-checkable → the host answers `verified`", async () => {
		const workspace = tempRoot("a2")
		const artifact = path.join(workspace, "production-delta.tsv")
		fs.writeFileSync(artifact, "delta\n", "utf8")
		const binding = await openLedger({ label: "a2", workspaceRoots: [workspace] })

		const proposal = await propose(binding, [
			{ itemId: "w3", title: "W3 production delta", verificationCondition: `exists:${artifact}` },
		])
		expect(proposal.ok).toBe(true)

		const result = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "w3",
		})

		const receipt = receiptOf(result)
		expect(result.ok).toBe(true)
		expect(receipt.verdict).toBe("verified")
		expect(receipt.receiptId).toContain("host:w3:artifact_exists:")

		// The obligation is settled as VERIFIED — and the counters prove it.
		expect(item(binding, "w3")?.state).toBe("verified")
		const projection = binding.coordinator.operatorProjection()
		expect(projection.verifiedCount).toBe(1)
		expect(projection.attestedCount).toBe(0)
	})

	test("A3: THE DISCRIMINATOR — one factor varied, all else conserved", async () => {
		// The ledger, the policy, the verifier, the workspace and the evidence are
		// IDENTICAL across the two subjects. ONLY the declared condition shape
		// differs, and it flips the receipt from `unavailable` to `verified`.
		const workspace = tempRoot("a3")
		const artifact = path.join(workspace, "results.tsv")
		fs.writeFileSync(artifact, "results\n", "utf8")

		const semantic = await openLedger({ label: "a3-semantic", workspaceRoots: [workspace] })
		const machine = await openLedger({ label: "a3-machine", workspaceRoots: [workspace] })

		await propose(semantic, [{ itemId: "w", title: "W", verificationCondition: SEMANTIC }])
		await propose(machine, [{ itemId: "w", title: "W", verificationCondition: `exists:${artifact}` }])

		const semanticResult = await invokeTool(semantic, {
			operation: "request_verification",
			expectedRevision: token(semantic),
			itemId: "w",
		})
		const machineResult = await invokeTool(machine, {
			operation: "request_verification",
			expectedRevision: token(machine),
			itemId: "w",
		})

		expect(receiptOf(semanticResult).verdict).toBe("unavailable")
		expect(receiptOf(machineResult).verdict).toBe("verified")
	})

	test("A4: `unavailable` is NEVER produced by a verifier outage — the real branches", async () => {
		const workspace = tempRoot("a4")
		const binding = await openLedger({ label: "a4", workspaceRoots: [workspace] })

		// (a) semantic claim
		await propose(binding, [{ itemId: "sem", title: "S", verificationCondition: SEMANTIC }])
		const sem = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "sem",
		})
		const semReceipt = receiptOf(sem)
		expect(semReceipt.verdict).toBe("unavailable")
		expect(semReceipt.cause).toContain("no host authority establishes semantic correctness")

		// (b) a machine-checkable condition whose artifact is MISSING is `unverified`,
		//     NOT `unavailable` — absence of the artifact is a decidable fact.
		await propose(binding, [
			{ itemId: "missing", title: "M", verificationCondition: `exists:${path.join(workspace, "nope.tsv")}` },
		])
		const missing = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "missing",
		})
		expect(receiptOf(missing).verdict).toBe("unverified")

		// (c) a machine-checkable condition whose artifact is OUTSIDE the
		//     observation authority is refused at the ADMISSION boundary, so it
		//     never commits and can never become attestable either.
		const outsideRoot = tempRoot("a4-outside")
		const outsideArtifact = path.join(outsideRoot, "phase0.txt")
		fs.writeFileSync(outsideArtifact, "PHASE0-EXIT\n", "utf8")
		const outsideProposal = await propose(binding, [
			{ itemId: "outside", title: "O", verificationCondition: `exists:${outsideArtifact}` },
		])
		expect(outsideProposal.ok).toBe(false)
		expect(outsideProposal.reason).toBe("inadmissible_verification_condition:outside")
		expect(inadmissibleOf(outsideProposal)[0].cause).toBe("artifact_outside_observation_authority")
		expect(item(binding, "outside")).toBeUndefined()

		// (d) a malformed RESERVED condition is refused at admission and never
		//     commits — so it cannot become attestable.
		const malformed = await propose(binding, [
			{ itemId: "malformed", title: "X", verificationCondition: "exists:A|exists:B" },
		])
		expect(malformed.ok).toBe(false)
		expect(malformed.reason).toBe("malformed_machine_verification_condition:malformed")
		expect(item(binding, "malformed")).toBeUndefined()
	})
})

describe("B — the settlement authority: an unavailable receipt, then an attestation", () => {
	test("B1: a semantic obligation with an `unavailable` receipt settles as ATTESTED", async () => {
		const workspace = tempRoot("b1")
		const binding = await openLedger({
			label: "b1",
			workspaceRoots: [workspace],
			attestationAuthorized: true,
		})

		await propose(binding, [{ itemId: "w3", title: "W3 exact EOF contract", verificationCondition: SEMANTIC }])

		// The model states completion. The ADAPTER composes the existing
		// transitions: request_verification -> attest_completion.
		const settled = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "w3",
			account: "The EOF contract is frozen and the harness is strengthened with repeated EOF invocations.",
			evidenceRefs: [evidenceArtifact(workspace)],
		})

		// The composed adapter reports BOTH steps, so the receipt and the
		// settlement are observable in one result.
		expect(settled.ok).toBe(true)
		expect(settled.disposition).toBe("committed")
		expect(settled.steps?.map((step) => step.operation)).toEqual(["request_verification", "attest_completion"])

		// The settlement is an ATTESTATION, never a verification.
		expect(item(binding, "w3")?.state).toBe("attested")
		const projection = binding.coordinator.operatorProjection()
		expect(projection.verifiedCount).toBe(0)
		expect(projection.attestedCount).toBe(1)
		// The ROOT is still outstanding — the child is settled, not the task.
		expect(projection.mandatoryOutstanding).toEqual(["root"])
	})

	test("B2: a machine-checkable obligation settles as VERIFIED and attestation is NOT attempted", async () => {
		const workspace = tempRoot("b2")
		const artifact = path.join(workspace, "results.tsv")
		fs.writeFileSync(artifact, "results\n", "utf8")
		const binding = await openLedger({
			label: "b2",
			workspaceRoots: [workspace],
			attestationAuthorized: true,
		})

		await propose(binding, [{ itemId: "w3", title: "W3 production delta", verificationCondition: `exists:${artifact}` }])

		const settled = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "w3",
			account: "The production delta is recorded.",
			evidenceRefs: [evidenceArtifact(workspace)],
		})

		// The host verified the authorized condition: the adapter returns
		// `already_verified` and NEVER composes an attestation step.
		expect(settled.ok).toBe(true)
		expect(settled.disposition).toBe("already_verified")
		expect(settled.steps?.map((step) => step.operation)).toEqual(["request_verification"])

		expect(item(binding, "w3")?.state).toBe("verified")
		const projection = binding.coordinator.operatorProjection()
		expect(projection.verifiedCount).toBe(1)
		expect(projection.attestedCount).toBe(0)
	})

	test("B3: a machine-checkable obligation can NEVER be discharged by attestation", async () => {
		const workspace = tempRoot("b3")
		const binding = await openLedger({
			label: "b3",
			workspaceRoots: [workspace],
			attestationAuthorized: true,
		})

		// A machine-checkable condition whose artifact does NOT exist: the host
		// answers `unverified` and the item returns to `in_progress`.
		await propose(binding, [
			{ itemId: "w3", title: "W3 production delta", verificationCondition: `exists:${path.join(workspace, "absent.tsv")}` },
		])

		const settled = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "w3",
			account: "I assert the work is done.",
			evidenceRefs: [evidenceArtifact(workspace)],
		})

		// The attestation did NOT commit: the item is not awaiting verification,
		// so no attestation is admissible.
		expect(settled.ok).toBe(false)
		expect(settled.disposition).toBe("refused")
		expect(settled.reason).toBe("attestation_not_admissible:w3")
		expect(item(binding, "w3")?.state).not.toBe("attested")
		expect(binding.coordinator.operatorProjection().attestedCount).toBe(0)
	})

	test("B4: the policy is the host's — under host_verification_only an attestation is refused", async () => {
		const workspace = tempRoot("b4")
		const binding = await openLedger({ label: "b4", workspaceRoots: [workspace] })

		await propose(binding, [{ itemId: "w3", title: "W3 exact EOF contract", verificationCondition: SEMANTIC }])

		const settled = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "w3",
			account: "I assert the work is done.",
			evidenceRefs: [evidenceArtifact(workspace)],
		})

		expect(settled.ok).toBe(false)
		expect(settled.disposition).toBe("refused")
		expect(binding.coordinator.operatorProjection().attestedCount).toBe(0)
	})
})

describe("C — the completion authority: attested obligations authorize completion", () => {
	test("C1: with one obligation still outstanding, completion is REFUSED", async () => {
		const workspace = tempRoot("c1")
		const binding = await openLedger({
			label: "c1",
			workspaceRoots: [workspace],
			attestationAuthorized: true,
		})

		await propose(binding, [
			{ itemId: "w3", title: "W3", verificationCondition: SEMANTIC },
			{ itemId: "w4", title: "W4", verificationCondition: SEMANTIC },
		])

		// Settle only the FIRST child.
		await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "w3",
			account: "W3 is complete.",
			evidenceRefs: [evidenceArtifact(workspace)],
		})

		const projection = binding.coordinator.operatorProjection()
		expect(projection.attestedCount).toBe(1)
		expect(projection.mandatoryOutstanding).toContain("w4")

		// The root cannot complete: a mandatory child is still outstanding.
		const rootAttempt = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "root",
			account: "The ACT is complete.",
			evidenceRefs: [evidenceArtifact(workspace)],
		})
		expect(rootAttempt.ok).toBe(false)
		expect(rootAttempt.reason).toBe("unresolved_children:root")
		expect(rootAttempt.blockedBy).toContain("w4")
	})

	test("C2: once every obligation is settled, completion is AUTHORIZED", async () => {
		const workspace = tempRoot("c2")
		const binding = await openLedger({
			label: "c2",
			workspaceRoots: [workspace],
			attestationAuthorized: true,
		})

		await propose(binding, [{ itemId: "w3", title: "W3", verificationCondition: SEMANTIC }])

		await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "w3",
			account: "W3 is complete.",
			evidenceRefs: [evidenceArtifact(workspace)],
		})

		// The root is still outstanding, so the REAL completion evaluator holds.
		const held = await binding.coordinator.evaluateCompletion()
		expect(held.kind).toBe("not_persisted")

		const projection = binding.coordinator.operatorProjection()
		expect(projection.mandatoryOutstanding).toEqual(["root"])
		expect(projection.mandatoryOutstanding.length).toBe(1)

		// The root settles and the ledger reaches its terminal disposition.
		const rootSettled = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "root",
			account: "The ACT is complete.",
			evidenceRefs: [evidenceArtifact(workspace)],
		})
		expect(rootSettled.ok).toBe(true)

		const afterRoot = binding.coordinator.operatorProjection()
		expect(afterRoot.mandatoryOutstanding).toEqual([])
		expect(afterRoot.mandatoryOutstanding.length).toBe(0)
		expect(afterRoot.outstandingCount).toBe(0)

		// Now the REAL completion evaluator authorizes the terminal transition.
		const terminal = await binding.coordinator.evaluateCompletion()
		expect(terminal.kind).toBe("committed")
	})

	test("C3: THE INCIDENT'S AGGREGATE — 0 verified / 9 attested / 0 outstanding is REPRODUCIBLE", async () => {
		// This is the CORRECTION01 aggregate, reproduced through the production
		// seam: nine obligations declared with the literal token `semantic`, all
		// settled by attestation, none verified, none outstanding.
		const workspace = tempRoot("c3")
		const binding = await openLedger({
			label: "c3",
			workspaceRoots: [workspace],
			attestationAuthorized: true,
		})

		const items = Array.from({ length: 8 }, (_, index) => ({
			itemId: `w${index}`,
			title: `W${index}`,
			verificationCondition: SEMANTIC,
		}))
		await propose(binding, items)

		for (const entry of items) {
			const settled = await invokeTool(binding, {
				operation: "attest_completion",
				expectedRevision: token(binding),
				itemId: entry.itemId,
				account: `${entry.itemId} is complete.`,
				evidenceRefs: [evidenceArtifact(workspace)],
			})
			expect(settled.ok, entry.itemId).toBe(true)
			expect(settled.disposition, entry.itemId).toBe("committed")
		}

		const rootSettled = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "root",
			account: "The ACT is complete.",
			evidenceRefs: [evidenceArtifact(workspace)],
		})
		expect(rootSettled.ok).toBe(true)

		const projection = binding.coordinator.operatorProjection()
		// The incident's exact aggregate.
		expect(projection.verifiedCount).toBe(0)
		expect(projection.attestedCount).toBe(9)
		expect(projection.outstandingCount).toBe(0)
		expect(projection.mandatoryOutstanding).toEqual([])

		// Nine receipts were produced, and every one of them was `unavailable`.
		const receipts = binding.coordinator.model().items.flatMap((entry) => entry.receipts)
		expect(receipts).toHaveLength(9)
		expect(receipts.every((receipt) => receipt.verdict === "unavailable")).toBe(true)
	})
})
