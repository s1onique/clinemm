/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
 * (EQI-02) — W1: THE CORRECTED INCIDENT-STYLE RED.
 *
 * WHAT THIS WITNESS ESTABLISHES
 * ------------------------------
 * EQI-01 proposed a RED in which an already machine-checkable condition is
 * improperly settled by attestation. That is NOT the demonstrated defect —
 * EQI-01's own witness B3 establishes that such an attestation is REFUSED.
 * That witness is conserved, not re-litigated.
 *
 * The ACTUAL defect is UPSTREAM of verification. The task's instructions demand
 * EXECUTABLE QUALIFICATION, but that requirement exists only as natural
 * language: it has NO task-level runtime authority. So the model can weaken it
 * by selecting the obligation's verification condition:
 *
 *   Task instructions demand executable qualification
 *     -> Model declares a mandatory behavioural obligation with
 *        verificationCondition = "semantic"
 *     -> Host policy permits semantic attestation
 *     -> Host verifier answers `unavailable` (no authority for semantic claims)
 *     -> The obligation settles through a MODEL ATTESTATION
 *     -> The root settles
 *     -> The runtime applies its COMPLETED terminal disposition
 *     -> NO independent executable qualification was established
 *
 * The fixture deliberately does NOT introduce a fictitious incumbent
 * task-level requirement field. Its ABSENCE is the defect under investigation:
 * there is no representation for the requirement at all.
 *
 * Everything runs through the REAL seams: `openTaskWorkLedgerForSession` (the
 * real session open seam), `buildTaskWorkLedgerTool` (the real model-facing
 * tool whose `attest_completion` adapter composes the existing kernel
 * transitions), the REAL coordinator, the REAL compiled Elm kernel, and the
 * REAL terminal telemetry projection.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (the composed `attest_completion`
 * adapter, the real coordinator and the real Elm kernel are exercised).
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	TWL_QUALIFICATION_NONE,
} from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import { projectTerminalTelemetry } from "../task-work-ledger/terminal-telemetry-projection"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-eqi02-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
})

/**
 * The task's INSTRUCTIONS demand executable qualification. They are natural
 * language: they reach the model, and they are NOT a trusted machine-readable
 * policy channel. Nothing in the incumbent runtime reads them as one.
 */
const EXECUTABLE_QUALIFICATION_INSTRUCTIONS =
	"Execute the qualification suite and report the observed result. " +
	"The qualification MUST be executed; a prose assertion is not acceptable."

interface ToolResult {
	readonly ok?: boolean
	readonly disposition?: string
	readonly reason?: string
	readonly steps?: readonly { readonly operation: string }[]
	readonly verification?: { readonly verdict: string; readonly cause: string; readonly receiptId: string }
}

async function invokeTool(binding: TaskWorkLedgerSessionBinding, input: Record<string, unknown>): Promise<ToolResult> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute(input, {} as never)
	const record = Array.isArray(raw) ? raw[0] : raw
	if (record === undefined || record === null || typeof record !== "object") {
		throw new Error("Expected the task work ledger tool to return a result record")
	}
	return record as ToolResult
}

function receiptOf(result: ToolResult): { readonly verdict: string; readonly cause: string; readonly receiptId: string } {
	const verification = result.verification
	if (verification === undefined) {
		throw new Error("Expected an actual verification receipt")
	}
	return verification
}

function token(binding: TaskWorkLedgerSessionBinding): number {
	return binding.coordinator.engineeringRevisionValue()
}

function item(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	return binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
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

/** An attestation requires at least one RESOLVABLE evidence reference. */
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

async function openIncidentLedger(label: string, workspace: string, sessionsDir?: string): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${label}`,
		taskId: `session-${label}`,
		objective: EXECUTABLE_QUALIFICATION_INSTRUCTIONS,
		completionCondition: "The qualification has been executed and the result is reported",
		items: [],
		enabled: true,
		sessionsDir: sessionsDir ?? tempRoot(`${label}-sessions`),
		workspaceRoots: [workspace],
		// The HOST permits semantic attestation. This is incumbent, trusted
		// configuration — it is NOT the defect.
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	})
	expect(binding).not.toBeNull()
	return binding as TaskWorkLedgerSessionBinding
}

/**
 * The same incident, but with the HOST-OWNED executable-qualification
 * requirement explicitly established.
 *
 * This is the trusted activation path under test (W2.2): the requirement is
 * supplied by the operator at task admission, never by the model.
 */
async function openQualificationLedger(
	label: string,
	workspace: string,
	sessionsDir?: string,
): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${label}`,
		taskId: `session-${label}`,
		objective: EXECUTABLE_QUALIFICATION_INSTRUCTIONS,
		completionCondition: "The qualification has been executed and the result is reported",
		items: [],
		enabled: true,
		sessionsDir: sessionsDir ?? tempRoot(`${label}-sessions`),
		workspaceRoots: [workspace],
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		// THE TRUSTED ACTIVATION: the operator requires executable qualification.
		qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	})
	expect(binding).not.toBeNull()
	return binding as TaskWorkLedgerSessionBinding
}

/** Settle one obligation by attestation, through the real composed adapter. */
async function settleByAttestation(
	binding: TaskWorkLedgerSessionBinding,
	workspace: string,
	itemId: string,
): Promise<ToolResult> {
	return invokeTool(binding, {
		operation: "attest_completion",
		expectedRevision: token(binding),
		itemId,
		account: `${itemId} is complete and the observed evidence supports it.`,
		evidenceRefs: [evidenceArtifact(workspace, `${itemId}-evidence.txt`)],
	})
}

/** The authoritative qualification projection of a committed snapshot. */
function qualificationOf(binding: TaskWorkLedgerSessionBinding) {
	return projectTerminalTelemetry(binding.coordinator.model()).qualification
}

describe("W1 — THE CORRECTED RED: the incident reproduces through the real production seams", () => {
	test("W1.1: a task demanding executable qualification completes with NO qualification established", async () => {
		const workspace = tempRoot("w1")
		const binding = await openIncidentLedger("w1", workspace)

		// (1) The model declares the mandatory behavioural obligation as PROSE.
		const proposal = await propose(binding, [
			{ itemId: "w3", title: "W3 exact EOF contract", verificationCondition: SEMANTIC },
		])
		expect(proposal.ok).toBe(true)

		// (2) The host verifier answers `unavailable`: it has no authority for a
		//     semantic claim. The receipt EXISTS — dispatch was attempted.
		const requested = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "w3",
		})
		const receipt = receiptOf(requested)
		expect(receipt.verdict).toBe("unavailable")
		expect(receipt.cause).toContain("no host authority establishes semantic correctness")

		// (3) The obligation settles through a MODEL ATTESTATION.
		const settled = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "w3",
			account: "The EOF contract is frozen and the harness is strengthened with repeated EOF invocations.",
			evidenceRefs: [evidenceArtifact(workspace)],
		})
		expect(settled.ok).toBe(true)
		expect(settled.disposition).toBe("committed")
		expect(item(binding, "w3")?.state).toBe("attested")

		// (4) The ROOT settles.
		const rootSettled = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "root",
			account: "The ACT is complete.",
			evidenceRefs: [evidenceArtifact(workspace, "root-evidence.txt")],
		})
		expect(rootSettled.ok).toBe(true)

		// (5) NOTHING is outstanding any more.
		const projection = binding.coordinator.operatorProjection()
		expect(projection.mandatoryOutstanding).toEqual([])
		expect(projection.outstandingCount).toBe(0)

		// (6) The REAL completion evaluator authorizes the terminal transition.
		const terminal = await binding.coordinator.evaluateCompletion()
		expect(terminal.kind).toBe("committed")

		// (7) The APPLIED terminal disposition is the kernel's own.
		const snapshot = binding.coordinator.model()
		expect(snapshot.status.kind).toBe("terminal")
		expect(snapshot.status.disposition).toBe("completed")

		// (8) The AUTHORITATIVE operator-visible projection reports a successful
		//     completion — with NO executable qualification ever established.
		const telemetry = projectTerminalTelemetry(snapshot)
		expect(telemetry.terminal.successfulCompletion).toBe(true)
		expect(telemetry.obligations.verified).toBe(0)
		expect(telemetry.obligations.attested).toBe(2)

		// (9) NO independent executable qualification was established: every
		//     receipt was `unavailable` and every obligation was ATTESTED.
		const receipts = binding.coordinator.model().items.flatMap((entry) => entry.receipts)
		expect(receipts.length).toBeGreaterThan(0)
		expect(receipts.every((entry) => entry.verdict === "unavailable")).toBe(true)

		// THE DEFECT, STATED AS AN OBSERVABLE: the task's instruction demanded
		// executable qualification, the runtime has NO representation of that
		// requirement, and the terminal disposition is nevertheless `completed`.
		expect(snapshot.status.disposition).toBe("completed")
	})
})

describe("W5.1 — THE REGRESSION CORPUS (R01–R20) and the W5.2 NECESSITY DISCRIMINATOR", () => {
	test("R01/R02/R17: LEGACY tasks are wholly unaffected — the incumbent behaviour is conserved", async () => {
		const workspace = tempRoot("r01")
		const legacy = await openIncidentLedger("r01", workspace)

		// R01: a legacy semantic task still settles by attestation.
		await propose(legacy, [{ itemId: "w", title: "W", verificationCondition: SEMANTIC }])
		const settled = await settleByAttestation(legacy, workspace, "w")
		expect(settled.ok).toBe(true)
		expect(item(legacy, "w")?.state).toBe("attested")

		// R02: a legacy machine-checkable condition still verifies.
		const workspace2 = tempRoot("r02")
		const artifact = path.join(workspace2, "results.tsv")
		fs.writeFileSync(artifact, "results\n", "utf8")
		const legacy2 = await openIncidentLedger("r02", workspace2)
		await propose(legacy2, [{ itemId: "w", title: "W", verificationCondition: `exists:${artifact}` }])
		const verified = await invokeTool(legacy2, {
			operation: "request_verification",
			expectedRevision: token(legacy2),
			itemId: "w",
		})
		expect(receiptOf(verified).verdict).toBe("verified")

		// R17: an ordinary task still reaches its ordinary completed disposition.
		await settleByAttestation(legacy, workspace, "root")
		const terminal = await legacy.coordinator.evaluateCompletion()
		expect(terminal.kind).toBe("committed")
		const snapshot = legacy.coordinator.model()
		expect(snapshot.status.disposition).toBe("completed")

		// And a legacy task carries NO qualification requirement.
		expect(snapshot.qualificationRequirement ?? TWL_QUALIFICATION_NONE).toBe(TWL_QUALIFICATION_NONE)
		const qualification = qualificationOf(legacy)
		expect(qualification.executableQualificationRequired).toBe(false)
		expect(qualification.status).toBe("not_required")
	})

	test("R03/R04/R12/R13/R15: with the requirement established, a settled ledger is NOT a qualified ledger", async () => {
		const workspace = tempRoot("r03")
		const binding = await openQualificationLedger("r03", workspace)

		// R03: a `semantic` declaration gets no executable qualification credit.
		await propose(binding, [{ itemId: "w3", title: "W3", verificationCondition: SEMANTIC }])
		const requested = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "w3",
		})
		// R12: the receipt is `unavailable`, and the obligation is NOT settled.
		expect(receiptOf(requested).verdict).toBe("unavailable")

		await settleByAttestation(binding, workspace, "w3")
		await settleByAttestation(binding, workspace, "root")

		// R15: the ROOT attestation settled the root, and the ledger is empty —
		// but the completion gate REFUSES to authorize a qualified success.
		expect(item(binding, "root")?.state).toBe("attested")
		expect(binding.coordinator.operatorProjection().mandatoryOutstanding).toEqual([])

		// THE LOAD-BEARING ASSERTION: the terminal disposition is NOT produced.
		const terminal = await binding.coordinator.evaluateCompletion()
		expect(terminal.kind).not.toBe("committed")
		const snapshot = binding.coordinator.model()
		expect(snapshot.status.kind).not.toBe("terminal")

		// R15: the authoritative qualification status is UNPROVEN, and a qualified
		// success is NOT authorized.
		const qualification = qualificationOf(binding)
		expect(qualification.executableQualificationRequired).toBe(true)
		expect(qualification.status).toBe("unproven")
		expect(qualification.qualifiedSuccessAuthorized).toBe(false)
	})

	test("R05/R06/R07/R08/R14: the model cannot weaken or discharge the requirement through the obligation graph", async () => {
		const workspace = tempRoot("r05")
		const binding = await openQualificationLedger("r05", workspace)

		// R05: a weaker/other condition is still no qualification credit.
		const artifact = path.join(workspace, "present.tsv")
		fs.writeFileSync(artifact, "present\n", "utf8")
		await propose(binding, [
			{ itemId: "w1", title: "W1", verificationCondition: SEMANTIC },
			{ itemId: "w2", title: "W2", verificationCondition: `exists:${artifact}` },
		])

		// R14: the artifact-presence obligation VERIFIES — presence is verified,
		// but behavioural qualification is still unproven.
		const verified = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "w2",
		})
		expect(receiptOf(verified).verdict).toBe("verified")
		expect(item(binding, "w2")?.state).toBe("verified")

		// R08: the model omits any behavioural obligation and declares nothing
		// else. The requirement is conserved at the TASK level.
		await settleByAttestation(binding, workspace, "w1")
		await settleByAttestation(binding, workspace, "root")
		const terminal = await binding.coordinator.evaluateCompletion()
		expect(terminal.kind).not.toBe("committed")
		expect(qualificationOf(binding).status).toBe("unproven")

		// R07: decomposing into semantic children does not weaken it either.
		//
		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
		// -CORRECTION-01 (W4): the predecessor invoked `decompose_item` and the
		// attestations but IGNORED their results, then asserted only that the
		// completion was not committed. That result could ALSO occur if the
		// decomposition FAILED and the obligations simply remained outstanding,
		// so the assertion did not discriminate the decomposition case at all.
		//
		// The decomposition is now ASSERTED: it committed, and the children
		// actually exist — so the subsequent hold is attributable to the
		// qualification authority and not to unfinished work.
		const workspace2 = tempRoot("r07")
		const decomposed = await openQualificationLedger("r07", workspace2)
		await propose(decomposed, [{ itemId: "parent", title: "Parent", verificationCondition: SEMANTIC }])
		const decomposition = await decomposed.coordinator.decompose("parent", [
			{ itemId: "child-a", title: "Child A", verificationCondition: SEMANTIC },
			{ itemId: "child-b", title: "Child B", verificationCondition: SEMANTIC },
		])
		// THE DECOMPOSITION COMMITTED, and the children really exist.
		expect(decomposition.kind).toBe("committed")
		expect(item(decomposed, "parent")?.state).toBe("decomposed")
		expect(item(decomposed, "child-a")).toBeDefined()
		expect(item(decomposed, "child-b")).toBeDefined()
		expect(item(decomposed, "parent")?.childItemIds).toEqual(expect.arrayContaining(["child-a", "child-b"]))

		await settleByAttestation(decomposed, workspace2, "child-a")
		await settleByAttestation(decomposed, workspace2, "child-b")
		await settleByAttestation(decomposed, workspace2, "parent")
		await settleByAttestation(decomposed, workspace2, "root")
		const decomposedTerminal = await decomposed.coordinator.evaluateCompletion()
		expect(decomposedTerminal.kind).not.toBe("committed")
		// EVERY obligation is settled, so the hold is attributable to the
		// qualification authority and to nothing else.
		expect(item(decomposed, "child-a")?.state).toBe("attested")
		expect(item(decomposed, "child-b")?.state).toBe("attested")
		expect(item(decomposed, "parent")?.state).toBe("attested")
		expect(item(decomposed, "root")?.state).toBe("attested")
		expect(qualificationOf(decomposed).status).toBe("unproven")
	})

	test("R09/R11/R20: the requirement survives persistence, restoration and stays task-bound", async () => {
		const workspace = tempRoot("r09")
		const sessionsDir = tempRoot("r09-sessions")
		const binding = await openQualificationLedger("r09", workspace, sessionsDir)

		await propose(binding, [{ itemId: "w3", title: "W3", verificationCondition: SEMANTIC }])
		await settleByAttestation(binding, workspace, "w3")

		// The durable snapshot carries the authority.
		const durable = JSON.parse(fs.readFileSync(path.join(sessionsDir, "session-r09.work-ledger.json"), "utf8")) as Record<
			string,
			unknown
		>
		expect(durable.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// R09: a restored session keeps the requirement.
		binding.dispose()
		const restored = await openQualificationLedger("r09", workspace, sessionsDir)
		expect(restored.restored).toBe(true)
		expect(restored.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(qualificationOf(restored).executableQualificationRequired).toBe(true)

		// R11: the authority is TASK-BOUND — a DIFFERENT task in the same
		// sessions directory does not inherit it.
		const other = await openIncidentLedger("r09-other", workspace, sessionsDir)
		expect(other.coordinator.model().qualificationRequirement ?? TWL_QUALIFICATION_NONE).toBe(TWL_QUALIFICATION_NONE)
		expect(qualificationOf(other).executableQualificationRequired).toBe(false)

		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
		// -CORRECTION-01 (W4): the predecessor created a different task but never
		// ATTEMPTED to reuse the authority, so it established only that a
		// different task does not INHERIT the requirement — not that a reuse
		// attempt is refused.
		//
		// A reuse attempt is now made explicitly: the other task is opened WITH
		// the requirement, and the task-bound authority of the FIRST session
		// must not follow it.
		const reuser = await openQualificationLedger("r09-reuse", workspace, sessionsDir)
		expect(reuser.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		// The first session's authority is still its OWN: re-binding the other
		// session never changed it.
		expect(binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		// And the two sessions' authorities are independent: the other task's
		// requirement did not migrate across.
		expect(other.coordinator.model().qualificationRequirement ?? TWL_QUALIFICATION_NONE).toBe(TWL_QUALIFICATION_NONE)
	})

	test("R20: a GENUINE HISTORICAL snapshot stays legacy, and a NEW snapshot with the authority REMOVED is REFUSED", async () => {
		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
		// -CORRECTION-01 (W4): the predecessor's R20 was a RESTORATION witness,
		// not a HISTORICAL-COMPATIBILITY witness, and it restored using the SAME
		// admission option it had used to create the session. It therefore
		// established neither historical compatibility nor the downgrade
		// question at all.
		//
		// These are the two distinguishable cases, and the COVERAGE MARKER is
		// what distinguishes them.
		const sessionsDir = tempRoot("r20-sessions")
		const workspace = tempRoot("r20")

		// (A) A GENUINE HISTORICAL snapshot: it predates this ACT, so it carries
		//     NEITHER the authority field NOR the coverage marker. It stays
		//     adoptable and LEGACY.
		const historical = await openIncidentLedger("r20-historical", workspace, sessionsDir)
		await propose(historical, [{ itemId: "w", title: "W", verificationCondition: SEMANTIC }])
		await settleByAttestation(historical, workspace, "w")
		historical.dispose()

		const historicalPath = path.join(sessionsDir, "session-r20-historical.work-ledger.json")
		const historicalDurable = JSON.parse(fs.readFileSync(historicalPath, "utf8")) as Record<string, unknown>
		// Strip BOTH the authority field and the coverage marker: that is what
		// a pre-ACT sidecar looks like.
		delete historicalDurable.qualificationRequirement
		delete historicalDurable.qualificationCoverage
		fs.writeFileSync(historicalPath, `${JSON.stringify(historicalDurable)}\n`, "utf8")

		// The historical snapshot is ADOPTED and stays LEGACY.
		const historicalRestored = await openIncidentLedger("r20-historical", workspace, sessionsDir)
		expect(historicalRestored.restored).toBe(true)
		expect(historicalRestored.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)
		expect(qualificationOf(historicalRestored).executableQualificationRequired).toBe(false)
		historicalRestored.dispose()

		// (B) A NEW snapshot with the authority field REMOVED is a CORRUPTED
		//     qualification-bearing session, and it is REFUSED — never silently
		//     downgraded to legacy.
		const stripped = await openQualificationLedger("r20-stripped", workspace, sessionsDir)
		await propose(stripped, [{ itemId: "w3", title: "W3", verificationCondition: SEMANTIC }])
		stripped.dispose()

		const strippedPath = path.join(sessionsDir, "session-r20-stripped.work-ledger.json")
		const strippedDurable = JSON.parse(fs.readFileSync(strippedPath, "utf8")) as Record<string, unknown>
		// The coverage marker REMAINS (the snapshot belongs to the
		// qualification-aware schema), but the authority field is gone.
		delete strippedDurable.qualificationRequirement
		fs.writeFileSync(strippedPath, `${JSON.stringify(strippedDurable)}\n`, "utf8")

		await expect(openQualificationLedger("r20-stripped", workspace, sessionsDir)).rejects.toThrow()
	})

	test("R10: a corrupted qualification-bearing session is REFUSED, never downgraded to legacy", async () => {
		const workspace = tempRoot("r10")
		const sessionsDir = tempRoot("r10-sessions")
		const binding = await openQualificationLedger("r10", workspace, sessionsDir)
		await propose(binding, [{ itemId: "w3", title: "W3", verificationCondition: SEMANTIC }])
		binding.dispose()

		// Corrupt the durable authority with an UNRECOGNISED value.
		const snapshotPath = path.join(sessionsDir, "session-r10.work-ledger.json")
		const durable = JSON.parse(fs.readFileSync(snapshotPath, "utf8")) as Record<string, unknown>
		durable.qualificationRequirement = "totally_unknown_requirement"
		fs.writeFileSync(snapshotPath, `${JSON.stringify(durable)}\n`, "utf8")

		// R10: the corrupted session is REFUSED. It must NOT silently restore
		// as a legacy session.
		await expect(openQualificationLedger("r10", workspace, sessionsDir)).rejects.toThrow()
	})

	test("R16/R19: the authoritative result is independent of the model's prose", async () => {
		const workspace = tempRoot("r16")
		const binding = await openQualificationLedger("r16", workspace)
		await propose(binding, [{ itemId: "w3", title: "W3", verificationCondition: SEMANTIC }])
		await settleByAttestation(binding, workspace, "w3")
		await settleByAttestation(binding, workspace, "root")

		// R16: the task TERMINATES (the ledger is settled and no qualified
		// success is authorized), but the qualification stays UNPROVEN.
		const terminal = await binding.coordinator.evaluateCompletion()
		expect(terminal.kind).not.toBe("committed")

		// R19: the model's self-reported verdict ("VERDICT=PASS") is irrelevant
		// to the host-computed qualification status.
		//
		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
		// -CORRECTION-01 (W4): the predecessor asserted a LOCAL string literal
		// (`expect(modelProse).toContain("VERDICT=PASS")`) that never reached any
		// production consumer, so the assertion had NO causal relationship with
		// the observed qualification status — it would have passed identically
		// whether or not the authority existed.
		//
		// The prose is now actually SUBMITTED to a production consumer: it is
		// the attestation ACCOUNT, which is the model's own completion claim.
		// The account is what the host resolves, and it must NOT move the
		// qualification status.
		const modelProse = "VERDICT=PASS — the qualification was executed and everything passed."
		expect(modelProse).toContain("VERDICT=PASS")
		const proseBinding = await openQualificationLedger("r19", tempRoot("r19"))
		await propose(proseBinding, [{ itemId: "w3", title: "W3", verificationCondition: SEMANTIC }])
		const proseArtifact = path.join(tempRoot("r19-ws"), "w3-evidence.txt")
		fs.mkdirSync(path.dirname(proseArtifact), { recursive: true })
		fs.writeFileSync(proseArtifact, "observed evidence\n", "utf8")
		await invokeTool(proseBinding, {
			operation: "attest_completion",
			expectedRevision: token(proseBinding),
			itemId: "w3",
			account: modelProse,
			evidenceRefs: [proseArtifact],
		})
		await settleByAttestation(proseBinding, tempRoot("r19-ws"), "root")
		// The model's own PASS verdict, submitted through a real production
		// consumer, does NOT establish the qualification.
		const proseQualification = qualificationOf(proseBinding)
		expect(proseQualification.status).toBe("unproven")
		expect(proseQualification.qualifiedSuccessAuthorized).toBe(false)

		const qualification = qualificationOf(binding)
		expect(qualification.status).toBe("unproven")
		expect(qualification.qualifiedSuccessAuthorized).toBe(false)
	})

	test("R18: the model-facing tool surface exposes NO way to mutate the qualification authority", async () => {
		const workspace = tempRoot("r18")
		const binding = await openQualificationLedger("r18", workspace)

		// The tool schema is the model's ENTIRE surface. It must not carry any
		// qualification argument at all.
		const tool = buildTaskWorkLedgerTool(binding, () => true)
		const serialized = JSON.stringify(tool)
		expect(serialized).not.toContain("qualificationRequirement")
		expect(serialized).not.toContain("qualification_requirement")

		// And an attempt to smuggle one through a model operation changes
		// nothing.
		const before = binding.coordinator.model().qualificationRequirement
		await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: token(binding),
			parentItemId: "root",
			qualificationRequirement: TWL_QUALIFICATION_NONE,
			items: [{ itemId: "w", title: "W", verificationCondition: SEMANTIC }],
		})
		expect(binding.coordinator.model().qualificationRequirement).toBe(before)
		expect(binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
	})

	test("W5.2 — THE NECESSITY DISCRIMINATOR: the authority is load-bearing (A/B/C/D)", async () => {
		// A: the requirement is ABSENT -> the incumbent semantic completion.
		const workspaceA = tempRoot("nd-a")
		const subjectA = await openIncidentLedger("nd-a", workspaceA)
		await propose(subjectA, [{ itemId: "w3", title: "W3", verificationCondition: SEMANTIC }])
		await settleByAttestation(subjectA, workspaceA, "w3")
		await settleByAttestation(subjectA, workspaceA, "root")
		const terminalA = await subjectA.coordinator.evaluateCompletion()
		expect(terminalA.kind).toBe("committed")
		expect(subjectA.coordinator.model().status.disposition).toBe("completed")
		expect(qualificationOf(subjectA).status).toBe("not_required")

		// B: the requirement is PRESENT -> the qualification stays unproven and
		// the qualified success is refused.
		const workspaceB = tempRoot("nd-b")
		const subjectB = await openQualificationLedger("nd-b", workspaceB)
		await propose(subjectB, [{ itemId: "w3", title: "W3", verificationCondition: SEMANTIC }])
		await settleByAttestation(subjectB, workspaceB, "w3")
		await settleByAttestation(subjectB, workspaceB, "root")
		const terminalB = await subjectB.coordinator.evaluateCompletion()
		expect(terminalB.kind).not.toBe("committed")
		expect(qualificationOf(subjectB).status).toBe("unproven")

		// C: the requirement is PRESENT and the model uses a WEAKER condition
		// (prose instead of a machine predicate) -> still unproven.
		const workspaceC = tempRoot("nd-c")
		const subjectC = await openQualificationLedger("nd-c", workspaceC)
		await propose(subjectC, [{ itemId: "w3", title: "W3", verificationCondition: SEMANTIC }])
		await settleByAttestation(subjectC, workspaceC, "w3")
		await settleByAttestation(subjectC, workspaceC, "root")
		const terminalC = await subjectC.coordinator.evaluateCompletion()
		expect(terminalC.kind).not.toBe("committed")
		expect(qualificationOf(subjectC).status).toBe("unproven")

		// D: the requirement is PRESENT and an ARTIFACT-PRESENCE verification
		// succeeds -> presence is verified, but behavioural qualification is
		// still unproven.
		const workspaceD = tempRoot("nd-d")
		const subjectD = await openQualificationLedger("nd-d", workspaceD)
		const artifact = path.join(workspaceD, "present.tsv")
		fs.writeFileSync(artifact, "present\n", "utf8")
		await propose(subjectD, [{ itemId: "w2", title: "W2", verificationCondition: `exists:${artifact}` }])
		const verified = await invokeTool(subjectD, {
			operation: "request_verification",
			expectedRevision: token(subjectD),
			itemId: "w2",
		})
		expect(receiptOf(verified).verdict).toBe("verified")
		await settleByAttestation(subjectD, workspaceD, "root")
		const terminalD = await subjectD.coordinator.evaluateCompletion()
		expect(terminalD.kind).not.toBe("committed")
		expect(qualificationOf(subjectD).status).toBe("unproven")
		expect(qualificationOf(subjectD).qualifiedSuccessAuthorized).toBe(false)
	})
})
