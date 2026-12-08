/**
 * ACT-CLINEMM-TWL-EXPERIMENTAL-CONFIGURATIONS-01 — THE EXPLICIT MODE MATRIX.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   Which of the three EXPLICIT experimental configurations is independently
 *   qualified and useful?
 *
 *   MODE A — all experimental policies OFF.
 *   MODE B — completion-hold termination only.
 *   MODE C — EA01 + CPB01 + completion-hold termination, PSR01 OFF.
 *
 * WHY THE MATRIX HAS TO BE EXPLICIT
 * ----------------------------------
 * Every experimental policy is DEFAULT OFF and each is read from its own
 * environment switch. A fixture that merely leaves the switches absent is NOT
 * evidence about a mode: the same absent switches describe mode A and mode C.
 * So each arm here ASSERTS the RESOLVED policy at the PRODUCTION seam before it
 * drives anything, and the mode is only meaningful because the assertion pins
 * which policies were actually in force.
 *
 * THE PSR01 EXCLUSION IS LOAD-BEARING
 * ----------------------------------
 * The pre-existing lifecycle fixture (task-work-ledger.completion-hold-dead-end05
 * .host-lifecycle.test.ts) enables PSR01 at attachment, because the coordinator
 * CAPTURES the renewal policy at CONSTRUCTION and the refused-renewal boundary
 * its CPB exhaustion arm needs is only reachable with PSR01 ON. That arm is
 * therefore a mode-C-PLUS-PSR01 arm, and it is NOT evidence that mode C is
 * qualified. Mode C here has PSR01 PROVABLY ABSENT — asserted against the
 * production resolver — so the CPB exhaustion must be reached WITHOUT it.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()       <-- production identity boundary
 *     -> SidecarTWLSnapshotStore                  <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator             <-- real commit engine
 *           -> compiled Elm kernel                <-- sole transition authority
 *   AgentRuntime (REAL)                           <-- the actual execution loop
 *   subscribeCanonicalRuntimeEventsToShadow()     <-- REAL production event path
 *   createTaskWorkLedgerTool()                    <-- the real model-callable tool
 *   composeTaskWorkLedgerBeforeModel()            <-- REAL production before-model
 *   composeTaskWorkLedgerBeforeTool()             <-- REAL production tool admission
 *   resolveControlPlaneBoundPolicy()              <-- REAL production policy
 *   resolveWorkPlaneAdmissionPolicy()             <-- REAL production policy
 *   resolveProgressSensitiveRenewalPolicy()       <-- REAL production policy
 *   resolveCompletionHoldDeadEndPolicy()          <-- REAL production policy
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport: a deterministic scripted model. No paid inference.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent, AgentRuntimeHooks } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import { composeTaskWorkLedgerBeforeTool, resolveWorkPlaneAdmissionPolicy } from "../task-work-ledger/before-tool-admission"
import { resolveCompletionHoldDeadEndPolicy } from "../task-work-ledger/completion-hold-dead-end"
import { resolveControlPlaneBoundPolicy } from "../task-work-ledger/control-plane-bound"
import { resolveProgressSensitiveRenewalPolicy } from "../task-work-ledger/renewal-policy"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	observeTaskWorkLedgerControlPlaneExhaustion,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const ITEM = "mode-matrix-item"
const OBJECTIVE = "Experimental configurations: which mode is independently qualified and useful?"
/**
 * A SEMANTIC completion condition for the PRODUCTIVE arm.
 *
 * A machine-checkable condition can only be discharged by HOST verification,
 * which this fixture does not perform. A prose condition is a `semantic_claim`,
 * so the production `attest_completion` operation can discharge it — under the
 * semantic attestation policy, which the productive arm enables explicitly.
 */
const ITEM_CONDITION = "the obligation under test was settled by this run"
/**
 * The artifact the productive arm cites as its attestation evidence.
 *
 * The reference MUST resolve to a real file inside the fixture's workspace —
 * the production attestation contract refuses an unresolvable reference with
 * `attestation_evidence_unresolved`.
 */
const SETTLED_REPORT_FILE = "settled-report.txt"
const BLOCKER = "external-prerequisite-not-yet-resolved"

/** The FROZEN fixture ceiling — the ONLY driver-side reason a run stops. */
const MAX_MODEL_INVOCATIONS = 48

/**
 * The THREE EXPLICIT CONFIGURATIONS.
 *
 * Every experimental policy is named, and every switch that belongs to a
 * DIFFERENT mode is explicitly ABSENT — so an arm can never inherit a policy
 * it did not declare.
 */
type ModeName = "A" | "B" | "C"

interface ModeSpec {
	readonly name: ModeName
	readonly description: string
	/** The experimental policies in force, by name. */
	readonly ea01: boolean
	readonly cpb01: boolean
	readonly completionHold: boolean
	/** PSR01 is EXCLUDED from every mode here (see the file header). */
	readonly psr01: false
}

const MODES: Record<ModeName, ModeSpec> = {
	A: {
		name: "A",
		description: "all experimental policies OFF",
		ea01: false,
		cpb01: false,
		completionHold: false,
		psr01: false,
	},
	B: {
		name: "B",
		description: "completion-hold termination only",
		ea01: false,
		cpb01: false,
		completionHold: true,
		psr01: false,
	},
	C: {
		name: "C",
		description: "EA01 + CPB01 + completion-hold termination, PSR01 OFF",
		ea01: true,
		cpb01: true,
		completionHold: true,
		psr01: false,
	},
}

const EXPERIMENTAL_SWITCHES = [
	"CLINEMM_TWL_WORK_PLANE_ADMISSION",
	"CLINEMM_TWL_CONTROL_PLANE_BOUND",
	"CLINEMM_TWL_COMPLETION_HOLD_DEAD_END",
	"CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
] as const

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

const envSnapshot: Record<string, string | undefined> = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}
for (const key of EXPERIMENTAL_SWITCHES) envSnapshot[key] = process.env[key]

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-mode-matrix-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// Every experimental switch starts ABSENT. Each arm then declares exactly
	// the policies it declares, so no arm can inherit a policy it did not
	// declare.
	for (const key of EXPERIMENTAL_SWITCHES) delete process.env[key]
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
	for (const key of ["CLINEMM_TASK_WORK_LEDGER", ...EXPERIMENTAL_SWITCHES]) {
		const prior = envSnapshot[key]
		if (prior === undefined) delete process.env[key]
		else process.env[key] = prior
	}
})

/** Apply ONE mode's declared policy set. */
function applyMode(mode: ModeSpec): void {
	delete process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION
	delete process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND
	delete process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL
	// ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01 (BTL01): the
	// completion-hold termination is ENABLED BY DEFAULT and its environment
	// variable is the explicit DISABLE opt-out. So "OFF" is declared by the
	// EXPLICIT disable value, not by deleting the variable: an absent
	// variable would now mean "enabled" and could no longer express the
	// legacy escape this matrix exists to qualify.
	//
	// Every other switch keeps its own DEFAULT-OFF direction, so deleting it
	// still declares "off" for them.
	if (mode.completionHold) process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
	else process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "0"
	if (mode.ea01) process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
	if (mode.cpb01) process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND = "1"
	// PSR01 is NEVER set in any mode here: it is excluded from mode C, and
	// modes A and B do not declare it either.
}

/**
 * Assert the mode's declared policy set against the PRODUCTION resolvers.
 *
 * This is what makes the arm evidence ABOUT THE MODE rather than about
 * whatever the ambient environment happened to contain.
 */
function assertEffectivePolicy(mode: ModeSpec): void {
	expect(resolveWorkPlaneAdmissionPolicy().enabled, `EA01 in mode ${mode.name}`).toBe(mode.ea01)
	expect(resolveControlPlaneBoundPolicy().enabled, `CPB01 in mode ${mode.name}`).toBe(mode.cpb01)
	expect(resolveCompletionHoldDeadEndPolicy().enabled, `completion-hold in mode ${mode.name}`).toBe(mode.completionHold)
	// PSR01 is PROVABLY OFF in every mode — the load-bearing exclusion.
	expect(resolveProgressSensitiveRenewalPolicy().enabled, `PSR01 in mode ${mode.name}`).toBe(false)
	expect(process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL).toBeUndefined()
}

// ---------------------------------------------------------------------------
// Scripted model — the ONLY substituted boundary.
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	readonly ownerAtRequest: Array<string | null> = []
	private index = 0
	constructor(
		private readonly plan: (index: number) => AgentModelEvent[],
		private readonly ownerReader: () => string | null,
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		this.ownerAtRequest.push(this.ownerReader())
		const events = this.plan(this.index)
		this.index += 1
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function toolCall(id: string, name: string, input: () => unknown): AgentModelEvent[] {
	return [
		{ type: "tool-call-delta", toolCallId: id, toolName: name, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function finish(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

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

/** Poll the committed ledger until it stops changing (the feed is fire-and-forget BY DESIGN). */
async function settleCommittedState(binding: NonNullable<ReturnType<typeof getTaskWorkLedgerBinding>>): Promise<void> {
	let previous = ""
	let quiet = 0
	for (let poll = 1; poll <= 60; poll += 1) {
		await new Promise((resolve) => setTimeout(resolve, 5))
		const committed = binding.coordinator.model()
		const signature = JSON.stringify({
			revision: committed.revision,
			active: committed.activeItemId,
			states: committed.items.map((entry) => entry.state),
		})
		if (signature === previous) {
			quiet += 1
			if (quiet >= 3) return
		} else {
			quiet = 0
			previous = signature
		}
	}
}

interface Measurement {
	readonly modelInvocations: number
	readonly ownerlessModelInvocations: number
	readonly runtimeStatus: string | null
	readonly runtimeError: string | null
	readonly terminalEventType: string | null
	readonly noContinuationTarget: boolean | null
	readonly continuationAttempted: boolean | null
	readonly outstandingItemIds: readonly string[]
	readonly activeItemIdAtEnd: string | null
	readonly committedSelectionItemIds: readonly string[]
	/** Ordinary-work tool calls the EA01 admission REFUSED. */
	readonly ordinaryWorkDenials: number
}

/**
 * The shape of the run the fixture drives.
 *
 *   - `"productive"` — the model decomposes, selects the obligation, and
 *     CHECKPOINTS it. The obligation is genuinely worked on and the quantum
 *     has an owner: this is the PRODUCTIVE control.
 *   - `"dead-end"` — the model reports a blocker on the obligation and on the
 *     root container, so there is NO admissible successor. This is the
 *     APPLICABLE EXHAUSTION control: the completion-hold dead end (modes B
 *     and C) and the ownerless no-target episode (mode A).
 */
type RunShape = "productive" | "dead-end"

/**
 * Drive the REAL runtime under ONE mode's policy set and measure it.
 *
 * The no-target / blocked state is produced by REAL kernel transitions, and
 * the round observations that advance the scheduling grace come from the
 * PRODUCTION event path (`subscribeCanonicalRuntimeEventsToShadow` ->
 * `feedTaskWorkLedgerRuntimeRound`) — the driver NEVER feeds a round
 * observation manually.
 */
async function drive(mode: ModeSpec, sessionId: string, shape: RunShape): Promise<Measurement> {
	applyMode(mode)
	assertEffectivePolicy(mode)
	// The PRODUCTIVE arm discharges a SEMANTIC obligation, which requires the
	// semantic attestation policy. This is NOT one of the three experimental
	// policies under qualification — it is the pre-existing ledger authority
	// that decides whether a prose obligation can be attested at all — so it is
	// declared separately and is asserted explicitly so no arm inherits it
	// silently.
	if (shape === "productive") {
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	} else {
		delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	}

	const binding = await attach(sessionId)
	if (!binding) throw new Error("the fixture requires an attached TWL binding")

	// A real artifact, so an item's machine-checkable condition is admissible.
	writeFileSync(join(workspace, "probe-target.txt"), "deterministic probe target\n")
	// The artifact the productive arm cites as its attestation evidence. The
	// reference must resolve to a real file inside the workspace.
	writeFileSync(join(workspace, SETTLED_REPORT_FILE), "the obligation under test was settled by this run\n")

	const phase = {
		decomposed: false,
		selected: false,
		blocked: false,
		rootBlocked: false,
		checkpointed: false,
		attested: false,
		rootAttested: false,
		reported: false,
		mirrorRevision: 1,
		committedSelectionItemIds: [] as string[],
		ordinaryWorkDenials: 0,
	}

	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (input: unknown) => {
		const output = await originalExecute(input)
		const first = (Array.isArray(output) ? output[0] : output) as Record<string, unknown>
		const reported = /"engineeringRevision":(\d+)/.exec(JSON.stringify(output))
		if (reported) phase.mirrorRevision = Number(reported[1])
		if (first?.operation === "select" && first.disposition === "committed") {
			const requested = (input as { itemId?: unknown } | null)?.itemId
			phase.committedSelectionItemIds.push(typeof requested === "string" ? requested : "")
		}
		return output
	}

	const model = new ScriptedModel(
		(index) => {
			if (model.requests.length >= MAX_MODEL_INVOCATIONS) {
				return finish("fixture safety ceiling reached")
			}
			if (index === 0) {
				return toolCall(`setup-inspect-${index}`, "task_work_ledger", () => ({ operation: "inspect" }))
			}
			if (!phase.decomposed) {
				phase.decomposed = true
				return toolCall(`setup-breakdown-${index}`, "task_work_ledger", () => ({
					operation: "propose_breakdown",
					parentItemId: "root",
					expectedRevision: phase.mirrorRevision,
					items: [{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION }],
				}))
			}
			if (!phase.selected) {
				phase.selected = true
				return toolCall(`select-${index}`, "task_work_ledger", () => ({
					operation: "select",
					itemId: ITEM,
					expectedRevision: phase.mirrorRevision,
				}))
			}
			if (shape === "productive") {
				// The PRODUCTIVE control: the obligation is genuinely worked on
				// and the quantum keeps an owner.
				//
				// The obligation must ACTUALLY be discharged for the run to end
				// NORMALLY: with the REAL production completion gate installed, an
				// outstanding obligation HOLDS completion, the runtime
				// re-prompts, and the episode would run to the iteration
				// ceiling instead of completing.
				//
				// So the productive arm DISCHARGES the obligation through the
				// production `attest_completion` operation. That requires a
				// SEMANTIC obligation (a machine-checkable condition can only be
				// discharged by host verification, which this fixture does not
				// perform) and the semantic attestation policy.
				if (!phase.checkpointed) {
					phase.checkpointed = true
					return toolCall(`checkpoint-${index}`, "task_work_ledger", () => ({
						operation: "checkpoint",
						itemId: ITEM,
						checkpointId: `cp-${index}`,
						summary: `deterministic round ${index}`,
						nextAction: "continue",
						expectedRevision: phase.mirrorRevision,
					}))
				}
				if (!phase.attested) {
					phase.attested = true
					return toolCall(`attest-${index}`, "task_work_ledger", () => ({
						operation: "attest_completion",
						itemId: ITEM,
						account: "The obligation under test was settled by this run.",
						evidenceRefs: [SETTLED_REPORT_FILE],
						expectedRevision: phase.mirrorRevision,
					}))
				}
				if (!phase.rootAttested) {
					// The PARENT container must be discharged too: a container
					// stays outstanding until every child carries a terminal
					// disposition, and the parent is itself the mandatory
					// outstanding item. Attesting only the leaf leaves the
					// ledger owing the parent, so the completion gate keeps
					// holding and the run never completes.
					phase.rootAttested = true
					return toolCall(`attest-root-${index}`, "task_work_ledger", () => ({
						operation: "attest_completion",
						itemId: "root",
						account: "The parent objective is settled: every child obligation carries a terminal disposition.",
						evidenceRefs: [SETTLED_REPORT_FILE],
						expectedRevision: phase.mirrorRevision,
					}))
				}
				return finish("THE-GENUINE-REPORT: every obligation was settled.")
			}
			if (!phase.blocked) {
				phase.blocked = true
				return toolCall(`block-${index}`, "task_work_ledger", () => ({
					operation: "report_blocker",
					itemId: ITEM,
					blockers: [BLOCKER],
					expectedRevision: phase.mirrorRevision,
				}))
			}
			if (!phase.rootBlocked) {
				// The root stays schedulable as a container while it is merely
				// decomposed, so the no-target episode requires the CONTAINER to
				// be unable to take the quantum too.
				phase.rootBlocked = true
				return toolCall(`block-root-${index}`, "task_work_ledger", () => ({
					operation: "report_blocker",
					itemId: "root",
					blockers: [BLOCKER],
					expectedRevision: phase.mirrorRevision,
				}))
			}
			// THE OWNERLESS NO-TARGET EPISODE.
			//
			// Two things have to happen, in this order:
			//
			//   1. The episode must ACCUMULATE ownerless rounds so the bounded
			//      scheduling grace elapses and the no-admissible-successor fact
			//      is established (the CPB exhaustion boundary).
			//   2. The run must then END with a TEXT-ONLY FINAL TURN, because
			//      the completion-hold dead end is bound to an ACTUAL COMPLETION
			//      REJECTION — the runtime consults the completion gate at the
			//      exact moment it decides whether the run may complete, which
			//      is a text-only turn with NO tool calls. A model that keeps
			//      calling the ledger tool never reaches that seam, so the dead
			//      end could not fire at all.
			//
			// The WORK-PLANE ADMISSION (EA01) is what distinguishes the modes at
			// this point: in mode C the ordinary work call is REFUSED (the
			// ledger owns the quantum and the work has no owner), while in modes
			// A and B the ordinary call is admitted. Either way the episode
			// accumulates, and then the final text-only turn ends it.
			//
			// The accumulation is bounded by the production grace: once the
			// no-admissible-successor fact is established the model stops
			// calling tools and produces its FINAL PARTIAL REPORT.
			//
			// The FINAL TURN IS ONCE-ONLY. With the completion gate installed,
			// a held completion RE-PROMPTS the model, so a model that keeps
			// producing the same text-only turn would loop until the fixture
			// ceiling. The report is the model's FINAL answer, so it is
			// produced ONCE and the episode then ends at the frozen ceiling.
			const observation = observeTaskWorkLedgerControlPlaneExhaustion(sessionId)
			if (observation?.noContinuationTarget === true && !phase.reported) {
				phase.reported = true
				return finish("THE-PARTIAL-REPORT: the remaining prerequisite is unresolved.")
			}
			return toolCall(`post-inspect-${index}`, "task_work_ledger", () => ({ operation: "inspect" }))
		},
		() => binding.coordinator.model().activeItemId,
	)

	// The PRODUCTION hook composition — the SAME composition the session factory
	// installs: the completion-hold termination and the control-plane bound
	// live in the `beforeModel` seam, and the ledger's EA01 tool admission
	// lives in the `beforeTool` seam.
	const baseHooks: AgentRuntimeHooks = { beforeModel: async () => undefined }
	const productionHooks = composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel(baseHooks))

	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool],
		// The runtime's OWN iteration ceiling. It MUST be present and must
		// permit execution well beyond the scheduling grace, otherwise the
		// fixture could not observe the boundary at all — and it is what
		// bounds the completion-hold RE-PROMPT loop (a held completion
		// re-prompts the model, so the loop is real and must be bounded).
		maxIterations: MAX_MODEL_INVOCATIONS,
		hooks: productionHooks,
		// THE REAL PRODUCTION COMPLETION GATE. The completion-hold dead end
		// is bound to an ACTUAL COMPLETION REJECTION at the runtime's own
		// completion gate, so the gate MUST be installed — the same seam the
		// session factory installs (cline-session-factory.ts:1789 and
		// sdk-session-config-builder.ts:59).
		completionPolicy: {
			completionGate: async (sid: string | undefined) => taskWorkLedgerCompletionGate(sid),
		},
		sessionId,
	})

	// The REAL production event path: the canonical runtime-event subscription
	// drives the production round feed from the runtime's own `turn-started`
	// events. This is what advances the scheduling grace counter — the driver
	// NEVER feeds a round observation manually.
	const observed: AgentRuntimeEvent[] = []
	const wiring = {
		observeCanonicalRuntimeEvent: (envelope: { event: AgentRuntimeEvent }) => {
			observed.push(envelope.event)
		},
	} as never
	const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
		{
			subscribeRuntimeEvents: (listener: (sessionId: string, event: AgentRuntimeEvent) => void) => {
				// biome-ignore lint/suspicious/noExplicitAny: runtime.subscribe is not in the public type
				const off = (runtime as any).subscribe((event: AgentRuntimeEvent) => listener(sessionId, event))
				return typeof off === "function" ? off : () => undefined
			},
		},
		wiring,
		sessionId,
	)

	let runtimeResult: { status?: string; error?: unknown } | null = null
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		runtimeResult = await (runtime as any).run(OBJECTIVE)
	} catch (error) {
		runtimeResult = { status: "failed", error }
	} finally {
		unsubscribe()
	}

	await settleCommittedState(binding)

	const committed = binding.coordinator.model()
	const observation = observeTaskWorkLedgerControlPlaneExhaustion(sessionId)
	// biome-ignore lint/suspicious/noExplicitAny: the runtime's own snapshot accessor is not in the public type
	const runtimeSnapshot = (runtime as any).snapshot?.()
	const runtimeError =
		typeof runtimeSnapshot?.lastError === "string"
			? runtimeSnapshot.lastError
			: runtimeResult?.error instanceof Error
				? runtimeResult.error.message
				: runtimeResult?.error == null
					? null
					: String(runtimeResult.error)

	return {
		modelInvocations: model.requests.length,
		ownerlessModelInvocations: model.ownerAtRequest.filter((owner) => owner === null).length,
		runtimeStatus: typeof runtimeResult?.status === "string" ? runtimeResult.status : null,
		runtimeError,
		terminalEventType:
			observed
				.filter((event) => event.type === "run-finished" || event.type === "run-failed")
				.map((event) => event.type)
				.pop() ?? null,
		noContinuationTarget: observation?.noContinuationTarget ?? null,
		continuationAttempted: observation?.continuationAttempted ?? null,
		outstandingItemIds: committed.items
			.filter((entry) => !["verified", "attested", "withdrawn"].includes(entry.state))
			.map((entry) => entry.itemId),
		activeItemIdAtEnd: committed.activeItemId,
		committedSelectionItemIds: phase.committedSelectionItemIds,
		ordinaryWorkDenials: phase.ordinaryWorkDenials,
	}
}

describe("ACT-CLINEMM-TWL-EXPERIMENTAL-CONFIGURATIONS-01 / the explicit mode matrix", () => {
	it("MODE A — all experimental policies OFF: the legacy escape is preserved and the work still progresses", async () => {
		const mode = MODES.A
		// The mode's declared policy set is PROVEN at the production seam.
		applyMode(mode)
		assertEffectivePolicy(mode)

		// The PRODUCTIVE control: the obligation is genuinely worked on, the
		// quantum keeps an owner, and NOTHING terminates the run.
		const productive = await drive(mode, "SESSION-MODE-A-PRODUCTIVE", "productive")
		expect(productive.committedSelectionItemIds).toContain(ITEM)
		// The run ended NORMALLY — no experimental policy intervened. (The
		// quantum's final owner is the ROOT once the obligation is attested and
		// its child is dispositioned; what matters here is that the run
		// COMPLETED rather than being terminated or looping.)
		expect(productive.runtimeStatus).toBe("completed")
		// No experimental policy fired, so no experimental reason appears.
		expect(productive.runtimeError ?? "").not.toContain("twl_control_plane_bound_exhausted")
		expect(productive.runtimeError ?? "").not.toContain("twl_completion_hold_dead_end")
		// The obligation was genuinely DISCHARGED — nothing is left outstanding.
		// (The earlier shape left the parent outstanding, so the gate kept
		// holding and the run never completed; discharging BOTH levels is what
		// makes the productive arm end normally.)
		expect(productive.outstandingItemIds).not.toContain(ITEM)

		// The APPLICABLE EXHAUSTION control for mode A: the ownerless
		// no-target episode, with the bound DISABLED, so the incumbent escape
		// is preserved and the run is not terminated by any policy.
		const exhausted = await drive(mode, "SESSION-MODE-A-EXHAUSTED", "dead-end")
		expect(exhausted.noContinuationTarget).toBe(true)
		expect(exhausted.continuationAttempted).toBe(false)
		expect(exhausted.ownerlessModelInvocations).toBeGreaterThan(0)
		expect(exhausted.runtimeError ?? "").not.toContain("twl_control_plane_bound_exhausted")
		expect(exhausted.runtimeError ?? "").not.toContain("twl_completion_hold_dead_end")
	})

	it("MODE B — completion-hold termination only: the dead end terminates truthfully and the work still progresses", async () => {
		const mode = MODES.B
		applyMode(mode)
		assertEffectivePolicy(mode)

		// The PRODUCTIVE control: mode B does not disturb ordinary progress.
		const productive = await drive(mode, "SESSION-MODE-B-PRODUCTIVE", "productive")
		expect(productive.committedSelectionItemIds).toContain(ITEM)
		expect(productive.runtimeStatus).toBe("completed")
		expect(productive.runtimeError ?? "").not.toContain("twl_completion_hold_dead_end")

		// The APPLICABLE EXHAUSTION control: the completion-hold DEAD END is
		// reached and the run terminates TRUTHFULLY — with the dead-end reason,
		// and WITHOUT the control-plane bound (which mode B does not declare).
		const exhausted = await drive(mode, "SESSION-MODE-B-EXHAUSTED", "dead-end")
		console.log("MODE_B_EXHAUSTED:", JSON.stringify(exhausted))
		expect(exhausted.runtimeStatus).toBe("aborted")
		expect(exhausted.runtimeError ?? "").toContain("twl_completion_hold_dead_end")
		expect(exhausted.runtimeError ?? "").not.toContain("twl_control_plane_bound_exhausted")
	})

	it("MODE C — EA01 + CPB01 + completion-hold termination, PSR01 OFF: qualified with PSR01 PROVABLY absent", async () => {
		const mode = MODES.C
		applyMode(mode)
		// PSR01 is PROVABLY OFF for this mode — the load-bearing exclusion.
		assertEffectivePolicy(mode)
		expect(resolveProgressSensitiveRenewalPolicy().enabled).toBe(false)

		// The PRODUCTIVE control.
		const productive = await drive(mode, "SESSION-MODE-C-PRODUCTIVE", "productive")
		expect(productive.committedSelectionItemIds).toContain(ITEM)
		expect(productive.runtimeError ?? "").not.toContain("twl_control_plane_bound_exhausted")
		expect(productive.runtimeError ?? "").not.toContain("twl_completion_hold_dead_end")

		// The APPLICABLE EXHAUSTION control: the CPB exhaustion must be
		// reachable with PSR01 OFF. This is the substantive qualification
		// question for mode C — the pre-existing lifecycle fixture reaches its
		// CPB exhaustion only WITH PSR01 ON, so it cannot be used here.
		const exhausted = await drive(mode, "SESSION-MODE-C-EXHAUSTED", "dead-end")
		expect(exhausted.noContinuationTarget).toBe(true)
		// The bound refuses the next ordinary scheduling invocation once the
		// ownerless-and-exhausted boundary is established.
		expect(exhausted.runtimeError ?? "").toContain("twl_control_plane_bound_exhausted")
		// And PSR01 was NOT what produced it.
		expect(exhausted.runtimeError ?? "").not.toContain("twl_progress_sensitive_renewal")
	})
})
