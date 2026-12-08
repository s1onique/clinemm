/**
 * ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 (PACL-01) — RED-ONLY
 * WITNESS.
 *
 * THE INCIDENT
 * ------------
 *   HOTS-01's correction landed at e7ce5e204. All three obligations settled,
 *   zero outstanding. The subsequent verification attempts were DENIED by the
 *   work-plane admission hook because no execution quantum existed — and the
 *   denial's own text instructed the model to "Establish an allocation through
 *   task_work_ledger(select)". No selectable item existed. The stagnation
 *   recovery then amplified the impossible transition, and the host reported
 *   "runtime outcome failed, ledger status initialized".
 *
 * THE DISTINCTION THIS WITNESS FORCES
 * ------------------------------------
 *   "Zero outstanding obligations" is NOT "authoritative terminal settlement".
 *   The ledger can hold NO ELIGIBLE OBLIGATION while still being NON-TERMINAL,
 *   and that is precisely the state the incident lived in.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession -> SidecarTWLSnapshotStore ->
 *   TaskWorkLedgerCoordinator -> the compiled Elm kernel; the REAL production
 *   admission hook composition; and the REAL `decideWorkPlaneAdmission`.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport (a deterministic scripted model; no paid
 *   inference). The ledger, the kernel and the admission hook are real.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (RED).
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { decideWorkPlaneAdmission, TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX } from "../task-work-ledger/before-tool-admission"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	setOutstandingTerminalObservationProvider,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionHold,
} from "../task-work-ledger/session-host"

const OBJECTIVE = "PACL-01: after every obligation settles, the host must not demand an impossible allocation"
const ITEM = "w1"
const SIBLING = "w2"
const ITEM_CONDITION = "exists:reports/w1.txt"
const SIBLING_CONDITION = "exists:reports/w2.txt"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
	CLINEMM_TWL_WORK_PLANE_ADMISSION: process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION,
}

const RESTORED_ENV_KEYS = [
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_TWL_WORK_PLANE_ADMISSION",
] as const

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-pacl01-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(join(workspace, "reports"), { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attached.clear()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	for (const key of RESTORED_ENV_KEYS) {
		const prior = envSnapshot[key]
		if (prior === undefined) delete process.env[key]
		else process.env[key] = prior
	}
})

async function attach(sessionId: string) {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (binding) attached.add(sessionId)
	return binding
}

/** The state names the kernel treats as DISPOSED (settled or withdrawn). */
const DISPOSED_STATES = new Set(["verified", "attested", "decomposed", "withdrawn"])

/** The state names the kernel's eligibility predicate treats as OPEN. */
const OPEN_STATES = new Set(["pending", "in_progress", "blocked", "awaiting_verification"])

describe("ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 / PACL-01", () => {
	it("RED — with every obligation settled, the admission denial must NOT instruct an impossible selection", async () => {
		const sessionId = "SESSION-PACL01-SETTLED"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		// Establish two machine-checkable obligations through the REAL coordinator.
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
			{ itemId: SIBLING, title: "an independent obligation", verificationCondition: SIBLING_CONDITION },
		])
		expect(proposed.kind).toBe("committed")

		// Settle BOTH obligations through the REAL host verification authority by
		// creating the artifacts the committed conditions name.
		writeFileSync(join(workspace, "reports", "w1.txt"), "settled\n")
		writeFileSync(join(workspace, "reports", "w2.txt"), "settled\n")

		for (const itemId of [ITEM, SIBLING]) {
			const verified = await binding.verifyItem(itemId)
			expect(verified.kind).toBe("committed")
		}

		// The root is the durable parent obligation; it carries a SEMANTIC
		// condition, so it is settled by an evidence-backed model attestation —
		// exactly the route HOTS-01's incident took.
		const rootVerified = await binding.verifyItem("root")
		expect(rootVerified.kind).toBe("committed")

		const attested = await binding.attestSemanticCompletion({
			itemId: "root",
			attestationId: "pacl01-root-attestation",
			account: "Every child obligation was host-verified against its committed artifact condition.",
			evidenceRefs: [`${workspace}/reports/w1.txt`, `${workspace}/reports/w2.txt`],
		})
		expect(attested.kind).toBe("committed")

		const committed = binding.coordinator.model()
		expect(committed.items.filter((item) => DISPOSED_STATES.has(item.state)).length).toBe(committed.items.length)
		// THE INCIDENT-SHAPED STATE: zero outstanding obligations.
		expect(committed.items.filter((item) => !DISPOSED_STATES.has(item.state)).length).toBe(0)
		// ... and the ledger is NOT terminal, because terminal settlement is a
		// separate, authoritative disposition that zero outstanding obligations
		// does NOT establish.
		expect(committed.status.kind).not.toBe("terminal")
		// ... and no item owns the execution quantum.
		expect(committed.activeItemId).toBeNull()

		// THE DEFECT (now repaired): the production admission denial instructed
		// the model to establish an allocation, even though NO selectable item
		// existed. The denial is PRESERVED for the ordinary work-plane call...
		const decision = decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
		expect(decision.admit).toBe(false)
		expect(decision.reason.startsWith(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)).toBe(true)

		// THE IMPOSSIBLE INSTRUCTION. There is no eligible item to select: every
		// committed item is DISPOSED, so the kernel's eligibility predicate
		// refuses all of them.
		const eligible = committed.items.filter(
			(item) => OPEN_STATES.has(item.state) && item.blockers.length === 0 && item.dependencies.length === 0,
		)
		expect(eligible.length).toBe(0)

		// THE REPAIR: the denial names NO selection, no renewal and no reopening
		// of a settled obligation, because none exists to name. The prohibition
		// is stated as a NEGATIVE ("do not select, renew or reopen"), so the
		// assertion looks for the IMPERATIVE form the predecessor used.
		expect(decision.reason).not.toContain("task_work_ledger(select)")
		expect(decision.reason).not.toContain("Establish an allocation")
		expect(decision.reason).not.toMatch(/\bselect an item\b/i)
		expect(decision.reason).not.toMatch(/\brenew (the|this) /i)
		expect(decision.reason).not.toMatch(/\breopen (the|this|it) /i)
		// It states the lawful disposition instead: conclude through the EXISTING
		// completion authority.
		expect(decision.reason).toContain("submit_and_exit")
	})

	it("GREEN — the incumbent recovery behaviour is PRESERVED when eligible work EXISTS", async () => {
		const sessionId = "SESSION-PACL01-ELIGIBLE"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		// One outstanding, ELIGIBLE obligation: an allocation IS lawful here.
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
		])
		expect(proposed.kind).toBe("committed")

		const committed = binding.coordinator.model()
		expect(committed.activeItemId).toBeNull()

		const eligible = committed.items.filter(
			(item) => OPEN_STATES.has(item.state) && item.blockers.length === 0 && item.dependencies.length === 0,
		)
		expect(eligible.length).toBeGreaterThan(0)

		// THE INCUMBENT INSTRUCTION STANDS VERBATIM: with eligible work the
		// denial still tells the model to establish an allocation.
		const decision = decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
		expect(decision.admit).toBe(false)
		expect(decision.reason).toContain("Establish an allocation through task_work_ledger(select)")
	})

	it("GREEN — the completion-control authority REMAINS ADMITTED when no allocation exists", async () => {
		const sessionId = "SESSION-PACL01-COMPLETION-AUTHORITY"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
		])
		expect(proposed.kind).toBe("committed")
		writeFileSync(join(workspace, "reports", "w1.txt"), "settled\n")
		await binding.verifyItem(ITEM)
		await binding.verifyItem("root")
		await binding.attestSemanticCompletion({
			itemId: "root",
			attestationId: "pacl01-authority-attestation",
			account: "The child obligation was host-verified against its committed artifact condition.",
			evidenceRefs: [`${workspace}/reports/w1.txt`],
		})

		// The FINAL REPORTING tools stay admitted even with no allocation.
		for (const toolName of ["submit_and_exit", "attempt_completion", "command_status", "cancel_command"]) {
			const decision = decideWorkPlaneAdmission({ sessionId, toolName })
			expect(decision.admit).toBe(true)
		}
		// ... and ORDINARY work is still denied.
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" }).admit).toBe(false)
	})

	it("GREEN — REPEATED denied work-plane requests cannot trigger unbounded recovery", async () => {
		const sessionId = "SESSION-PACL01-REPEATED-DENIAL"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
		])
		expect(proposed.kind).toBe("committed")
		writeFileSync(join(workspace, "reports", "w1.txt"), "settled\n")
		await binding.verifyItem(ITEM)
		await binding.verifyItem("root")
		await binding.attestSemanticCompletion({
			itemId: "root",
			attestationId: "pacl01-repeated-attestation",
			account: "The child obligation was host-verified against its committed artifact condition.",
			evidenceRefs: [`${workspace}/reports/w1.txt`],
		})

		// The denial is STABLE across many repetitions: it never drifts into an
		// IMPERATIVE to select, and it never becomes an authorization.
		const reasons = new Set<string>()
		for (let attempt = 0; attempt < 25; attempt += 1) {
			const decision = decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
			expect(decision.admit).toBe(false)
			expect(decision.reason).not.toContain("Establish an allocation")
			expect(decision.reason).not.toContain("task_work_ledger(select)")
			reasons.add(decision.reason)
		}
		// ONE stable denial text: no unbounded drift, no escalating instruction.
		expect(reasons.size).toBe(1)
		// The ledger did not advance: a denial mutates nothing.
		const revisionBefore = binding.coordinator.model().revision
		decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
		expect(binding.coordinator.model().revision).toBe(revisionBefore)
	})

	it("GREEN — a MISSING required verification cannot silently authorize success", async () => {
		const sessionId = "SESSION-PACL01-MISSING-VERIFICATION"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		// An outstanding, HOST-VERIFIED obligation whose artifact does NOT
		// exist: the verification cannot succeed.
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
		])
		expect(proposed.kind).toBe("committed")

		const verification = await binding.verifyItem(ITEM)
		expect(verification.kind).toBe("committed")
		const receipt = binding.coordinator.model().items.find((item) => item.itemId === ITEM)?.receipts ?? []
		expect(receipt.length).toBeGreaterThan(0)
		// The verdict is NEGATIVE: the artifact is absent.
		expect(receipt.every((entry) => entry.verdict !== "verified")).toBe(true)

		// THE COMPLETION AUTHORITY IS UNCHANGED AND STILL HOLDS: the incumbent
		// completion-control seam decides, and it can only HOLD.
		const hold = await taskWorkLedgerCompletionHold(sessionId)
		expect(hold).toBeDefined()
		expect(String(hold)).toContain("HELD")

		// The repair did not convert the incomplete obligation into a successful
		// completion: the ledger is still NOT terminal.
		expect(binding.coordinator.model().status.kind).not.toBe("terminal")
		expect(binding.coordinator.model().activeItemId).toBeNull()
	})

	it("GREEN — the existing containment and terminal-observation guards remain AUTHORITATIVE", async () => {
		const sessionId = "SESSION-PACL01-CONTAINMENT"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
		])
		expect(proposed.kind).toBe("committed")
		writeFileSync(join(workspace, "reports", "w1.txt"), "settled\n")
		await binding.verifyItem(ITEM)
		await binding.verifyItem("root")
		await binding.attestSemanticCompletion({
			itemId: "root",
			attestationId: "pacl01-containment-attestation",
			account: "The child obligation was host-verified against its committed artifact condition.",
			evidenceRefs: [`${workspace}/reports/w1.txt`],
		})

		// THE COMPLETION-CONTROL AUTHORITY IS UNCHANGED: the kernel evaluates
		// the parent completion itself. With every obligation settled it
		// AUTHORIZES the terminal disposition — and it is the kernel's own
		// decision, not this repair's.
		const evaluated = await binding.coordinator.evaluateCompletion()
		expect(evaluated.kind).toBe("committed")
		expect(binding.coordinator.model().status.kind).toBe("terminal")
		expect(binding.coordinator.model().status.disposition).toBe("completed")

		// THE TERMINAL-OBSERVATION GUARD: a terminal ledger does NOT by itself
		// release the completion hold. The hold is released only when the HOST
		// reports nothing outstanding. The HOST-REGISTERED provider is the
		// incumbent authority; it is consulted, never replaced.
		setOutstandingTerminalObservationProvider(() => ["job-pacl01-outstanding"])
		try {
			const terminalHold = await taskWorkLedgerCompletionHold(sessionId)
			// The ledger is complete, but the host still owes a consumption, so
			// the hold is NOT released.
			expect(terminalHold).toBeDefined()
			expect(String(terminalHold)).toContain("HELD")
			expect(String(terminalHold)).toContain("job-pacl01-outstanding")
		} finally {
			setOutstandingTerminalObservationProvider(undefined)
		}

		// With nothing outstanding the incumbent terminal short-circuit applies.
		const released = await taskWorkLedgerCompletionHold(sessionId)
		expect(released).toBeUndefined()
	})

	it("GREEN — operator cancellation REMAINS EFFECTIVE with no allocation", async () => {
		const sessionId = "SESSION-PACL01-CANCELLATION"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
		])
		expect(proposed.kind).toBe("committed")
		writeFileSync(join(workspace, "reports", "w1.txt"), "settled\n")
		await binding.verifyItem(ITEM)
		await binding.verifyItem("root")
		await binding.attestSemanticCompletion({
			itemId: "root",
			attestationId: "pacl01-cancellation-attestation",
			account: "The child obligation was host-verified against its committed artifact condition.",
			evidenceRefs: [`${workspace}/reports/w1.txt`],
		})

		// The CANCELLATION authority is admitted even with no allocation: the
		// repair never revokes it.
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "cancel_command" }).admit).toBe(true)
		// ... and the CONTROL PLANE stays admitted, so the ledger itself
		// remains inspectable and reportable.
		expect(decideWorkPlaneAdmission({ sessionId, toolName: TASK_WORK_LEDGER_TOOL_NAME }).admit).toBe(true)
	})
})
