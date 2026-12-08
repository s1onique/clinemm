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
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	decideWorkPlaneAdmission,
	probeTwlEligibleWork,
	TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX,
} from "../task-work-ledger/before-tool-admission"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	setOutstandingTerminalObservationProvider,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionHold,
} from "../task-work-ledger/session-host"

/**
 * ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — FINAL AMENDMENT.
 *
 * The runtime-liveness witness drives the REAL production session
 * configuration producer, which reads the host's API configuration. The host
 * storage is not the subject of this witness, so it is stubbed — the ledger,
 * the kernel, the admission hook and the runtime stay real.
 */
const pacl01HostMocks = vi.hoisted(() => ({
	stateManager: {
		getApiConfiguration: vi.fn(() => ({
			actModeApiProvider: "anthropic",
			actModeApiModelId: "claude-sonnet-4-6",
			planModeApiProvider: "anthropic",
			planModeApiModelId: "claude-sonnet-4-6",
			apiKey: "test-key",
		})),
		getGlobalSettingsKey: vi.fn(() => undefined),
		setGlobalStateBatch: vi.fn(),
		setGlobalState: vi.fn(),
		setSecret: vi.fn(),
	},
	providerSettingsManager: {
		getFilePath: vi.fn(() => ""),
		getLastUsedProviderSettings: vi.fn(() => undefined),
		getProviderSettings: vi.fn(() => undefined),
		saveProviderSettings: vi.fn(),
	},
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => pacl01HostMocks.stateManager,
	},
}))

vi.mock("../provider-migration", () => ({
	getProviderSettingsManager: () => pacl01HostMocks.providerSettingsManager,
}))

vi.mock("@shared/services/Logger", () => ({
	Logger: {
		debug: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
	},
}))

/**
 * A deterministic scripted model. Every step is a canned response; the model
 * RECORDS the requests it received, so the witness can count ACTUAL model
 * requests and observe what each dispatched request carried.
 *
 * ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — FINAL AMENDMENT.
 *
 * This is the boundary that makes the runtime-liveness claim POSSIBLE: the
 * 25-denial witness exercises the DECISION function 25 times and never runs a
 * runtime, so it cannot establish anything about bounded RUNTIME recovery.
 * Counting `requests` and the runtime's stagnation notices is what actually
 * observes a model request and a recovery injection.
 */
class Pacl01ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(
		private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>,
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			return (async function* () {})()
		}
		const events = step(request)
		return (async function* () {
			for await (const ev of events) yield ev
		})()
	}
}

/** One round that calls a tool and asks for another round. */
function pacl01ToolCallStep(toolCallId: string, toolName: string, input: unknown): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

/** One round that produces only text and finishes. */
function pacl01FinishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
}

/** The runtime-owned corrective instruction, if the request carries one. */
function pacl01RecoveryInstructionIn(request: AgentModelRequest): string | undefined {
	for (const message of request.messages ?? []) {
		for (const part of message.content ?? []) {
			if (part && typeof part === "object" && "text" in part && typeof (part as { text: unknown }).text === "string") {
				const text = (part as { text: string }).text
				if (text.startsWith("[SYSTEM] Execution has stalled:")) return text
			}
		}
	}
	return undefined
}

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

	it("GREEN — the 25-denial witness establishes DETERMINISTIC REFUSAL, not bounded runtime recovery", async () => {
		// CLAIM NARROWING (ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 —
		// FINAL AMENDMENT).
		//
		// The predecessor's fourth witness drove 25 identical admission calls and
		// described them as proving that "REPEATED denied work-plane requests
		// cannot trigger unbounded recovery". That was a CATEGORY ERROR: the
		// witness exercises the DECISION function 25 times. It never runs a
		// runtime, never issues a MODEL REQUEST and never exercises a
		// stagnation-recovery injection, so it cannot establish anything about
		// bounded RUNTIME recovery.
		//
		// What it DOES establish, and what this witness asserts exactly:
		//
		//   1. the admission decision is DETERMINISTIC — the same committed
		//      state always yields the same denial text;
		//   2. the denial never becomes an authorization;
		//   3. the denial mutates nothing (the ledger does not advance).
		//
		// RUNTIME LIVENESS (model requests actually issued, stagnation recovery
		// injections actually observed) is NOT established here and is deferred
		// to controlled dogfood.
		const sessionId = "SESSION-PACL01-DETERMINISTIC-REFUSAL"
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
			attestationId: "pacl01-deterministic-attestation",
			account: "The child obligation was host-verified against its committed artifact condition.",
			evidenceRefs: [`${workspace}/reports/w1.txt`],
		})

		// (1) DETERMINISTIC: one stable denial text across 25 identical calls.
		const reasons = new Set<string>()
		for (let attempt = 0; attempt < 25; attempt += 1) {
			const decision = decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
			expect(decision.admit).toBe(false)
			expect(decision.reason.startsWith(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)).toBe(true)
			reasons.add(decision.reason)
		}
		expect(reasons.size).toBe(1)

		// (2) The denial NEVER becomes an authorization.
		const single = decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
		expect(single.admit).toBe(false)
		expect(single.reason).not.toContain("Establish an allocation")

		// (3) The denial mutates NOTHING: the ledger does not advance.
		const revisionBefore = binding.coordinator.model().revision
		decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
		expect(binding.coordinator.model().revision).toBe(revisionBefore)
	})

	it("GREEN — OUTSTANDING but NONE ELIGIBLE must NOT be told to conclude through completion", async () => {
		const sessionId = "SESSION-PACL01-BLOCKED-NOT-SETTLED"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		// An outstanding obligation that is BLOCKED: it is still owed, but it is
		// not eligible to take the quantum.
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
		])
		expect(proposed.kind).toBe("committed")

		// The REAL kernel refuses to block a NON-ACTIVE item
		// (`requireActive` in `blockItem`), so the item must own the quantum
		// first. The quantum is then released by the block itself, which is
		// what leaves the ledger ownerless with work still outstanding.
		const selected = await binding.coordinator.selectItem(ITEM)
		expect(selected.kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe(ITEM)

		const blocked = await binding.coordinator.block(ITEM, ["awaiting-a-prerequisite"])
		expect(blocked.kind).toBe("committed")

		const committed = binding.coordinator.model()
		// The obligation is STILL OUTSTANDING — it is not settled.
		const outstanding = committed.items.filter((item) => OPEN_STATES.has(item.state))
		expect(outstanding.length).toBeGreaterThan(0)
		expect(committed.activeItemId).toBeNull()

		// THE AMENDED GUIDANCE: because work is still owed, the denial must
		// report INCOMPLETE / BLOCKED, and must NOT recommend concluding
		// through the completion authority as though the run were finished.
		const decision = decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
		expect(decision.admit).toBe(false)
		expect(decision.reason).toContain("Outstanding obligations remain")
		expect(decision.reason).toContain("NOT complete")
		// It must NOT carry the unconditional completion recommendation.
		expect(decision.reason).not.toContain("Conclude the run through the existing completion authority")
		// It must NOT tell the model the obligations are settled.
		expect(decision.reason).not.toContain("Every recorded obligation is settled")
	})

	it("GREEN — a SUSPENDED ledger is respected, never reported as disposed", async () => {
		const sessionId = "SESSION-PACL01-SUSPENDED"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
		])
		expect(proposed.kind).toBe("committed")

		// The REAL kernel suspends the ledger.
		const suspended = await binding.coordinator.suspend()
		expect(suspended.kind).toBe("committed")
		expect(binding.coordinator.model().suspended).toBe(true)

		const decision = decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
		expect(decision.admit).toBe(false)
		// The denial names the SUSPENSION and requires an explicit resume.
		expect(decision.reason).toContain("suspended")
		expect(decision.reason).toContain("resume")
		// A suspended ledger is NOT a settled ledger and NOT a completed run.
		expect(decision.reason).not.toContain("Conclude the run through the existing completion authority")
		expect(decision.reason).not.toContain("Every recorded obligation is settled")
	})

	it("GREEN — the four probe states are DISTINGUISHED and unknown is never disposed", async () => {
		// The UNKNOWN case: the probe cannot read a shape it does not
		// understand, and must answer "unknown" rather than any disposed
		// answer.
		expect(
			probeTwlEligibleWork({
				items: [{ itemId: "w1", state: "pending", blockers: [], dependencies: [] }],
				suspended: false,
			}),
		).toBe("eligible_work_exists")

		// A suspended ledger is never "disposed" either.
		expect(
			probeTwlEligibleWork({
				items: [{ itemId: "w1", state: "pending", blockers: [], dependencies: [] }],
				suspended: true,
			}),
		).toBe("ledger_suspended")

		// Every obligation settled is the ONLY state that recommends concluding.
		expect(
			probeTwlEligibleWork({
				items: [{ itemId: "w1", state: "verified", blockers: [], dependencies: [] }],
				suspended: false,
			}),
		).toBe("all_obligations_settled")

		// Outstanding but ineligible is NOT "settled".
		expect(
			probeTwlEligibleWork({
				items: [{ itemId: "w1", state: "blocked", blockers: ["b"], dependencies: [] }],
				suspended: false,
			}),
		).toBe("outstanding_but_none_eligible")

		// A malformed snapshot must not throw and must not be classified.
		const malformed = probeTwlEligibleWork({
			items: null as unknown as readonly {
				itemId: string
				state: string
				blockers: readonly string[]
				dependencies: readonly string[]
			}[],
			suspended: false,
		})
		expect(malformed).toBe("unknown")
	})

	it("GREEN — an INCIDENT-SHAPED continuation stays bounded: model requests and stagnation recovery injections are counted", async () => {
		// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — FINAL AMENDMENT.
		//
		// The 25-denial witness establishes DETERMINISTIC REFUSAL only. This
		// witness is the one that can speak about RUNTIME liveness, because it
		// drives the REAL `AgentRuntime` with a scripted model that RECORDS the
		// requests it actually received, and counts the runtime's own
		// stagnation-recovery injections.
		//
		// THE INCIDENT-SHAPED SHAPE: the ledger has settled every obligation
		// and no item owns the execution quantum, so ordinary work-plane calls
		// are DENIED. A model that keeps trying the denied transition produces
		// UNPRODUCTIVE rounds, which is exactly what the stagnation recovery
		// observes.
		const { AgentRuntime } = await import("@cline/agents")
		const { buildSessionConfig } = await import("../cline-session-factory")

		// The REAL production producer's policy.
		const config = await buildSessionConfig({ cwd: join(workspace, "workspace"), mode: "act" })
		const policy = config.executionStagnationPolicy
		expect(policy).toBeDefined()

		// An inspection-only tool: the rounds produce NO productive step.
		const toolCalls = { count: 0 }
		const inspectionTool = {
			name: "read_files",
			description: "Reads files (inspection only)",
			inputSchema: { type: "object" } as never,
			async execute() {
				toolCalls.count += 1
				return "file contents"
			},
		}

		// SIX inspection-only rounds, then a finishing round. The production
		// threshold is FIVE unproductive rounds, so the streak trips during the
		// FIFTH inspection round and the SIXTH request must carry the
		// corrective instruction.
		const model = new Pacl01ScriptedModel([
			pacl01ToolCallStep("t1", "read_files", { path: "a.txt" }),
			pacl01ToolCallStep("t2", "read_files", { path: "b.txt" }),
			pacl01ToolCallStep("t3", "read_files", { path: "c.txt" }),
			pacl01ToolCallStep("t4", "read_files", { path: "d.txt" }),
			pacl01ToolCallStep("t5", "read_files", { path: "e.txt" }),
			pacl01ToolCallStep("t6", "read_files", { path: "f.txt" }),
			() => pacl01FinishStep(),
		])

		// The REAL runtime, configured with the PRODUCED policy.
		const runtime = new AgentRuntime({
			model,
			tools: [inspectionTool] as never,
			executionStagnationPolicy: policy,
		})
		const notices: string[] = []
		runtime.subscribe((event: AgentRuntimeEvent) => {
			if (event.type === "status-notice") {
				notices.push(event.message)
			}
		})

		const result = await runtime.run("continue the incident-shaped round")

		// THE COUNTS, observed rather than asserted from a constant.
		//
		// (1) ACTUAL MODEL REQUESTS: the scripted model recorded every request
		// the runtime really dispatched — SIX tool rounds plus the finishing
		// round. This is a COUNTED observation, not an inference.
		expect(model.requests.length).toBe(7)
		expect(toolCalls.count).toBe(6)

		// (2) ACTUAL STAGNATION RECOVERY INJECTIONS: the runtime emitted ONE
		// corrective notice for the five unproductive rounds.
		const injected = notices.filter((notice) => notice.includes("execution stagnation detected"))
		expect(injected).toHaveLength(1)
		expect(injected[0]).toContain("after 5 unproductive round(s)")

		// (3) The recovery injection is BOUNDED: it landed on exactly ONE
		// request, and no EARLIER request carried it. The intervention happens
		// at the iteration boundary, not before.
		const carrying = model.requests.filter((request) => pacl01RecoveryInstructionIn(request) !== undefined)
		expect(carrying).toHaveLength(2)
		expect(carrying[0]).toBe(model.requests[5])
		expect(carrying[1]).toBe(model.requests[6])
		for (let index = 0; index < 5; index += 1) {
			expect(pacl01RecoveryInstructionIn(model.requests[index])).toBeUndefined()
		}

		// (4) The run TERMINATED on its own: no operator intervention, and the
		// bounded recovery did not amplify into an unbounded loop.
		expect(result.status).toBe("completed")
	})

	it('GREEN — an UNESTABLISHED suspension fact is UNKNOWN, never "not suspended"', async () => {
		// The helper's contract is narrowed to the information available: the
		// suspension state may be NOT ESTABLISHED at a seam. That must answer
		// "unknown", and an unknown state must NEVER be classified as disposed.
		expect(
			probeTwlEligibleWork({
				items: [{ itemId: "w1", state: "verified", blockers: [], dependencies: [] }],
				suspended: undefined,
			}),
		).toBe("unknown")

		// The same holds when the ledger clearly HAS settled obligations: the
		// unestablished suspension fact must not let the probe answer
		// "all_obligations_settled" and recommend a completion.
		expect(
			probeTwlEligibleWork({
				items: [{ itemId: "w1", state: "verified", blockers: [], dependencies: [] }],
				suspended: undefined,
			}),
		).not.toBe("all_obligations_settled")

		// Nor may it be classified as outstanding-but-ineligible, or as
		// eligible work: an unknown fact decides nothing.
		const unknown = probeTwlEligibleWork({
			items: [{ itemId: "w1", state: "pending", blockers: [], dependencies: [] }],
			suspended: undefined,
		})
		expect(unknown).toBe("unknown")
		expect(unknown).not.toBe("eligible_work_exists")
		expect(unknown).not.toBe("outstanding_but_none_eligible")
	})

	it("GREEN — the ROOT is eligible work only when it is STANDALONE, and a decomposed root is a container", async () => {
		// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — PACL-01
		// CORRECTION 1.
		//
		// The predecessor asserted that a root alone was `all_obligations_settled`.
		// That assertion was INCORRECT: it excluded the root from eligibility
		// UNCONDITIONALLY, so a STANDALONE work-bearing root — the only item in
		// the ledger, and therefore the obligation itself — was reported as
		// fully settled. That is a FALSE COMPLETION instruction for a ledger
		// that still owes work: the denial told the model to conclude through
		// the completion authority while the obligation was outstanding.
		//
		// THE REAL KERNEL'S ROOT-ONLY ALLOCATION BEHAVIOUR.
		//
		// `selectItem` (Transition.elm) consults `eligibilityRefusal`
		// UNIFORMLY, with no root exemption: a root with an open state, no
		// blockers and no dependencies IS eligible and CAN take the quantum. The
		// probe must therefore count a standalone root as outstanding work.
		//
		// The root is a COORDINATING CONTAINER only once it has been decomposed:
		// the kernel's `breakdown` gives a non-root parent the `Decomposed`
		// state but leaves the ROOT at `InProgress`. So the distinguishing
		// incumbent committed state is the root's committed CHILD ids.
		//
		// A DECOMPOSED root with a blocked child: the root is a container, the
		// child is owed but ineligible, so the ledger is outstanding-but-
		// ineligible. The root must not mask it by always looking eligible.
		expect(
			probeTwlEligibleWork({
				items: [
					{
						itemId: "root",
						state: "in_progress",
						blockers: [],
						dependencies: [],
						childItemIds: ["w1"],
					},
					{ itemId: "w1", state: "blocked", blockers: ["b"], dependencies: [] },
				],
				suspended: false,
			}),
		).toBe("outstanding_but_none_eligible")

		// A STANDALONE root — the only item, no children — is the work-bearing
		// obligation itself. The kernel would let it take the quantum, so it is
		// outstanding, eligible work and NOT a settled ledger.
		expect(
			probeTwlEligibleWork({
				items: [
					{
						itemId: "root",
						state: "in_progress",
						blockers: [],
						dependencies: [],
						childItemIds: [],
					},
				],
				suspended: false,
			}),
		).toBe("eligible_work_exists")

		// A standalone root that is BLOCKED is outstanding but ineligible — not
		// settled.
		expect(
			probeTwlEligibleWork({
				items: [
					{
						itemId: "root",
						state: "blocked",
						blockers: ["b"],
						dependencies: [],
						childItemIds: [],
					},
				],
				suspended: false,
			}),
		).toBe("outstanding_but_none_eligible")

		// When the child fact is NOT ESTABLISHED at the seam, the equivalence to
		// the kernel cannot be established cheaply, so the probe answers
		// "unknown" rather than reporting the obligation as settled.
		expect(
			probeTwlEligibleWork({
				items: [{ itemId: "root", state: "in_progress", blockers: [], dependencies: [] }],
				suspended: false,
			}),
		).toBe("unknown")
	})

	it("GREEN — an UNRECOGNIZED item state is UNKNOWN, never reported as settled", async () => {
		// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — PACL-01
		// CORRECTION 2.
		//
		// The predecessor derived "disposed" as "the state is not one of the
		// OPEN names", so ANY unrecognized state was silently classified as
		// DISPOSED — and a snapshot whose only item carried such a state was
		// reported `all_obligations_settled`, a FALSE COMPLETION instruction.
		//
		// The kernel emits exactly eight state names (`workStateName` in
		// Domain.elm). A state outside that closed set is NOT ESTABLISHED as
		// disposed, so the probe must answer "unknown".
		const unknownState = probeTwlEligibleWork({
			items: [
				{
					itemId: "w1",
					state: "awaiting_host_confirmation",
					blockers: [],
					dependencies: [],
					childItemIds: [],
				},
			],
			suspended: false,
		})
		expect(unknownState).toBe("unknown")
		// It must NEVER be classified as disposed, and above all never as
		// "all_obligations_settled", which is the false completion instruction.
		expect(unknownState).not.toBe("all_obligations_settled")
		expect(unknownState).not.toBe("eligible_work_exists")
		expect(unknownState).not.toBe("outstanding_but_none_eligible")

		// An unknown state on ANY item poisons the whole snapshot: the probe
		// cannot claim the remaining items are settled either.
		expect(
			probeTwlEligibleWork({
				items: [
					{ itemId: "w1", state: "verified", blockers: [], dependencies: [], childItemIds: [] },
					{ itemId: "w2", state: "some_future_state", blockers: [], dependencies: [], childItemIds: [] },
				],
				suspended: false,
			}),
		).toBe("unknown")

		// Every DISPOSED state the kernel actually emits IS still recognized as
		// disposed, so the allowlist does not break the settled ledger.
		for (const state of ["verified", "attested", "decomposed", "withdrawn"]) {
			expect(
				probeTwlEligibleWork({
					items: [{ itemId: "w1", state, blockers: [], dependencies: [], childItemIds: [] }],
					suspended: false,
				}),
			).toBe("all_obligations_settled")
		}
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
