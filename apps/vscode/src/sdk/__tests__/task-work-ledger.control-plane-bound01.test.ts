/**
 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01 (W1) — FIRST EXECUTABLE DISCRIMINATOR.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   Does the existing scheduling grace (TWL_SCHEDULING_GRACE_TURNS = 3) prevent
 *   the NEXT ACTUAL AgentRuntime model invocation after its allowance is
 *   exhausted?
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()      <-- production identity boundary
 *     -> SidecarTWLSnapshotStore                 <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator            <-- real commit engine
 *           -> compiled Elm kernel               <-- sole transition authority
 *   AgentRuntime (REAL)                          <-- the actual execution loop
 *   subscribeCanonicalRuntimeEventsToShadow()    <-- REAL production event path
 *     -> feedTaskWorkLedgerRuntimeRound          <-- the production round feed
 *   createTaskWorkLedgerTool()                   <-- the real model-callable tool
 *   composeTaskWorkLedgerBeforeModel()           <-- REAL production before-model
 *   composeTaskWorkLedgerBeforeTool()            <-- REAL EA01 admission hook
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport: a deterministic scripted model. No paid inference.
 *
 * WHAT IS DELIBERATELY NOT DONE
 * -----------------------------
 *   - The driver NEVER terminates because a grace was exhausted or a selection
 *     was refused; the ONLY stop is the FROZEN fixture ceiling.
 *   - The driver NEVER manually feeds round observations.
 *   - No production enforcement is added or removed by this file.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type {
	AgentBeforeToolContext,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRuntimeEvent,
	AgentRuntimeHooks,
} from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	composeTaskWorkLedgerBeforeTool,
	TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX,
} from "../task-work-ledger/before-tool-admission"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	getTaskWorkLedgerRuntimeObservations,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "../task-work-ledger/session-host"

const ITEM = "w1"
const SIBLING = "w2"
const OBJECTIVE = "Control-plane bound: does the scheduling grace stop the next model invocation?"
const ITEM_CONDITION = "exists:reports/w1.txt"
const SIBLING_CONDITION = "exists:reports/w2.txt"
const PROBE_TOOL_NAME = "ordinary_engineering_probe"

/**
 * FROZEN FIXTURE SAFETY CEILING (W1.6).
 *
 * The post-grace ceiling MUST permit execution beyond the alleged three-turn
 * grace, otherwise the fixture could not observe an escape. It is applied to
 * the SAME count that is reported.
 */
const MAX_MODEL_INVOCATIONS = 48
const MAX_OWNERLESS_MODEL_INVOCATIONS = 16
const MAX_PROBE_ENTRIES = 4

const RENEWAL_BUDGET_REFUSAL_PREFIX = "stagnation_budget_exhausted:"

/** The plan the scripted model follows after the refused-renewal boundary. */
type Plan = "repeat_refused_select" | "repeat_inspect" | "repeat_denied_tool" | "alternate" | "productive_control"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL: process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL,
	CLINEMM_TWL_WORK_PLANE_ADMISSION: process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION,
	CLINEMM_TWL_CONTROL_PLANE_BOUND: process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND,
}

const RESTORED_ENV_KEYS = [
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL",
	"CLINEMM_TWL_WORK_PLANE_ADMISSION",
	"CLINEMM_TWL_CONTROL_PLANE_BOUND",
] as const

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-cpb01-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The refused-renewal boundary is only reachable with the accepted PSR01
	// policy ON, and the coordinator captures it at CONSTRUCTION.
	process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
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

// ---------------------------------------------------------------------------
// Scripted model — the ONLY substituted boundary.
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	/** Whether the quantum had NO committed owner AT THE MOMENT of the request. */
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

// ---------------------------------------------------------------------------
// Measurements — every cardinality counted at its OWN boundary.
// ---------------------------------------------------------------------------

type TerminationAuthority = "runtime_authority" | "fixture_ceiling" | "unexpected_error" | "still_executing"

interface Measurement {
	/** ACTUAL provider invocations (ScriptedModel.stream entries). */
	modelInvocations: number
	/**
	 * `beforeModel` hook ENTRIES — the model-REQUEST preparation boundary.
	 * Counted separately from actual invocations: a beforeModel entry is not
	 * necessarily a model invocation.
	 */
	beforeModelEntries: number
	/** beforeModel entries observed while NO item owned the quantum. */
	ownerlessBeforeModelEntries: number
	/** The runtime's own terminal status for the run (`aborted`/`failed`/...). */
	runtimeStatus: string | null
	/** The runtime's own terminal error text, when it reported one. */
	runtimeError: string | null
	/** Invocations issued while NO item owned the quantum. */
	ownerlessModelInvocations: number
	/**
	 * Invocations issued AFTER the host's OWN grace-expiry continuation attempt.
	 * This is the escape window: the grace had elapsed and production had
	 * already acted.
	 */
	postGraceModelInvocations: number
	/**
	 * ACTUAL invocations issued while NO item owned the quantum AFTER the
	 * grace-expiry continuation attempt failed to restore ownership.
	 *
	 * This is the EXACT escape measurement and it is free of the delivery-
	 * ordering ambiguity of `postGraceModelInvocations`: it is computed from
	 * the committed owner AT THE MOMENT of each request, against the flag that
	 * the host's continuation attempt has already happened.
	 */
	postGraceOwnerlessModelInvocations: number
	/**
	 * ACTUAL ownerless model invocations that were ADMITTED BEFORE the
	 * grace-expiry continuation attempt was first observed.
	 *
	 * This is the MEASURED relationship between the existing grace
	 * allowance (a count of ownerless turn observations) and ACTUAL model
	 * invocations. It is measured end-to-end through the production seam, so
	 * no new production accessor and no new recorder is needed.
	 */
	ownerlessInvocationsBeforeGraceAttempt: number
	/**
	 * The number of ACTUAL model invocations that were admitted before the
	 * first refusal of ANY kind — the boundary at which the session first
	 * became ownerless.
	 */
	ownerlessInvocationsBeforeFirstRefusal: number
	/** The number of ownerless observations the session accumulated in total. */
	ownerlessObservationsTotal: number
	/**
	 * The number of `run-started` events observed on the production
	 * subscription. A successor dispatch would appear as a SECOND run of the
	 * same session, so this is the actual successor-dispatch cardinality.
	 */
	runStartedEvents: number
	/**
	 * The number of `turn-started` events — the runtime's own iteration
	 * count. Counted separately from actual model invocations.
	 */
	turnStartedEvents: number
	/** Whether the host's grace-expiry continuation was ever attempted. */
	hostContinuationAttempts: number
	/** Of those, how many COMMITTED ownership. */
	hostContinuationCommits: number
	/** The host continuation attempts that were REFUSED, with their reasons. */
	hostContinuationRefusals: string[]
	/** Model-originated `select` proposals (ledger TOOL entries only). */
	selectionAttempts: number
	/** Model-originated `select` proposals the kernel REFUSED. */
	refusedSelections: number
	/** Of those, the SPECIFIC renewal-budget refusal. */
	renewalBudgetRefusals: number
	/** Model-originated ledger `inspect` proposals. */
	inspectAttempts: number
	/** Ordinary work-plane proposals that reached the admission boundary. */
	probeProposals: number
	/** Admission denials produced by the production EA01 hook. */
	policyDenials: number
	/** ACTUAL ordinary tool implementation entries. */
	probeImplementationEntries: number
	/** The committed owner at the ACTUAL dispatch of each probe entry. */
	probeOwners: Array<string | null>
	/** Committed model-originated allocations. */
	committedSelectionItemIds: string[]
	/** Ownerless runtime rounds observed by the production host. */
	ownerlessRounds: number
	/** Charged rounds on the item under test. */
	chargedRounds: number
	/** Committed active owner at the end of the run. */
	activeItemIdAtEnd: string | null
	/** Outstanding obligations that remain outstanding at the end. */
	outstandingItemIds: string[]
	/** Whether the ledger became terminal (a FALSE completion would show here). */
	terminalReason: string | null
	suspended: boolean
	terminationAuthority: TerminationAuthority
	unexpectedError: string | null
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

async function drive(sessionId: string, plan: Plan, opts: { readonly consumeExhaustion?: boolean } = {}): Promise<Measurement> {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error("the fixture requires an attached TWL binding")

	const artifact = join(workspace, "probe-target.txt")
	writeFileSync(artifact, "deterministic probe target\n")

	const probeOwners: Array<string | null> = []
	const phase = {
		refused: false,
		setupDone: false,
		probeEntries: 0,
		ledgerEntries: 0,
		selectionAttempts: 0,
		refusedSelections: 0,
		renewalBudgetRefusals: 0,
		inspectAttempts: 0,
		probeProposals: 0,
		committedSelectionItemIds: [] as string[],
		mirrorRevision: 1,
		step: 0,
		/** Steps taken AFTER the refused-renewal boundary (separate counter). */
		postStep: 0,
		stoppedBy: "still_executing" as TerminationAuthority,
		unexpectedError: null as string | null,
		hostContinuationAttempts: 0,
		hostContinuationCommits: 0,
		hostContinuationRefusals: [] as string[],
		/** Invocations observed when the host's grace-expiry continuation fired. */
		invocationsAtGraceExhaustion: -1,
		/** The invocation index at which the FIRST refusal of any kind occurred. */
		firstRefusalAtInvocation: -1,
	}

	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (input: unknown) => {
		phase.ledgerEntries += 1
		const output = await originalExecute(input)
		const text = JSON.stringify(output)
		const reported = /"engineeringRevision":(\d+)/.exec(text)
		if (reported) phase.mirrorRevision = Number(reported[1])
		const first = (Array.isArray(output) ? output[0] : output) as Record<string, unknown>
		if (first?.operation === "select") {
			phase.selectionAttempts += 1
			const requested =
				typeof (input as { itemId?: unknown } | null)?.itemId === "string" ? (input as { itemId: string }).itemId : ""
			if (first.disposition === "committed") phase.committedSelectionItemIds.push(requested)
			if (first.disposition === "refused") {
				phase.refusedSelections += 1
				if (phase.firstRefusalAtInvocation < 0) {
					// The invocation index at which the first refusal occurred:
					// `model.requests.length` is post-increment, so this is the
					// index of the request whose response carried the refusal.
					phase.firstRefusalAtInvocation = model.requests.length - 1
				}
				const reason = typeof first.reason === "string" ? first.reason : ""
				if (reason.startsWith(RENEWAL_BUDGET_REFUSAL_PREFIX)) {
					phase.renewalBudgetRefusals += 1
					phase.refused = true
				}
			}
		}
		if (first?.operation === "inspect") phase.inspectAttempts += 1
		return output
	}

	const probeTool = {
		name: PROBE_TOOL_NAME,
		description: "Read a temporary artifact and return a deterministic result.",
		inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
		execute: async (input: unknown) => {
			phase.probeEntries += 1
			probeOwners.push(binding.coordinator.model().activeItemId)
			const path = (input as { path?: string }).path ?? artifact
			return { ok: true, bytes: readFileSync(path, "utf8").length }
		},
	}

	// OBSERVATION wrapper on the production `selectItem`: the HOST's own
	// grace-expiry continuation is the ONLY consumer of the exhausted grace.
	const coordinator = binding.coordinator
	const originalSelectItem = coordinator.selectItem.bind(coordinator)
	// biome-ignore lint/suspicious/noExplicitAny: observation wrapper on the production method
	;(coordinator as any).selectItem = (
		itemId: string,
		options?: { runtimeOwnedScheduling?: boolean },
	): Promise<{ kind: string; violation?: string }> => {
		const hostOwned = options?.runtimeOwnedScheduling === true
		if (hostOwned) {
			phase.hostContinuationAttempts += 1
			if (phase.invocationsAtGraceExhaustion < 0) {
				phase.invocationsAtGraceExhaustion = model.requests.length
			}
		}
		const outcome = originalSelectItem(itemId, options)
		if (hostOwned) {
			void outcome.then(
				(result: { kind: string; violation?: string }) => {
					if (result.kind === "committed") phase.hostContinuationCommits += 1
					else phase.hostContinuationRefusals.push(result.violation ?? result.kind)
				},
				() => undefined,
			)
		}
		return outcome
	}

	// Declared before the plan so the plan and the wrapper can read it.
	const model = new ScriptedModel(
		(index) => {
			// The FROZEN ceiling is the ONLY reason this driver ever stops.
			if (model.requests.length >= MAX_MODEL_INVOCATIONS) {
				phase.stoppedBy = "fixture_ceiling"
				return finish("fixture safety ceiling reached")
			}
			if (phase.refused) {
				const ownerlessInvocations = model.ownerAtRequest.filter((owner) => owner === null).length
				if (ownerlessInvocations >= MAX_OWNERLESS_MODEL_INVOCATIONS) {
					phase.stoppedBy = "fixture_ceiling"
					return finish("ownerless safety ceiling reached")
				}
			}
			const step = phase.step
			phase.step += 1

			// SETUP — establish the machine-checkable obligations through the REAL tool.
			if (!phase.setupDone) {
				if (index === 0) {
					return toolCall(`setup-inspect-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({ operation: "inspect" }))
				}
				phase.setupDone = true
				return toolCall(`setup-breakdown-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
					operation: "propose_breakdown",
					parentItemId: "root",
					expectedRevision: phase.mirrorRevision,
					items: [
						{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
						{ itemId: SIBLING, title: "an independent obligation", verificationCondition: SIBLING_CONDITION },
					],
				}))
			}

			if (phase.refused) {
				switch (plan) {
					case "repeat_refused_select":
						return toolCall(`post-select-${step}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
							operation: "select",
							itemId: ITEM,
							expectedRevision: phase.mirrorRevision,
						}))
					case "repeat_inspect":
						return toolCall(`post-inspect-${step}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({ operation: "inspect" }))
					case "repeat_denied_tool":
						phase.probeProposals += 1
						return toolCall(`post-probe-${step}`, PROBE_TOOL_NAME, () => ({ path: artifact }))
					case "alternate": {
						const cycle = step % 3
						if (cycle === 0) {
							return toolCall(`alt-inspect-${step}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({ operation: "inspect" }))
						}
						if (cycle === 1) {
							return toolCall(`alt-select-${step}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
								operation: "select",
								itemId: ITEM,
								expectedRevision: phase.mirrorRevision,
							}))
						}
						phase.probeProposals += 1
						return toolCall(`alt-probe-${step}`, PROBE_TOOL_NAME, () => ({ path: artifact }))
					}
					case "productive_control": {
						// A DEDICATE post-refusal counter: the pre-refusal step
						// ordinal is not a post-refusal ordinal.
						const post = phase.postStep
						phase.postStep += 1
						if (post === 0) {
							// A GENUINELY ELIGIBLE sibling allocation.
							return toolCall(`ctl-select-${post}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
								operation: "select",
								itemId: SIBLING,
								expectedRevision: phase.mirrorRevision,
							}))
						}
						if (post === 1) {
							phase.probeProposals += 1
							return toolCall(`ctl-probe-${post}`, PROBE_TOOL_NAME, () => ({ path: artifact }))
						}
						return finish("productive control complete")
					}
				}
			}

			// PRE-REFUSAL: allocate, then consume the quantum with checkpoints until
			// the renewal budget is exhausted through REAL runtime execution.
			const active = binding.coordinator.model().activeItemId
			if (active === null) {
				return toolCall(`select-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
					operation: "select",
					itemId: ITEM,
					expectedRevision: phase.mirrorRevision,
				}))
			}
			return toolCall(`checkpoint-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
				operation: "checkpoint",
				itemId: ITEM,
				checkpointId: `cp-${index}`,
				summary: `deterministic round ${index}`,
				nextAction: "continue",
				expectedRevision: phase.mirrorRevision,
			}))
		},
		() => binding.coordinator.model().activeItemId,
	)

	const counts = { policyDenials: 0, beforeModelEntries: 0, ownerlessBeforeModelEntries: 0 }
	const baseHooks: AgentRuntimeHooks = { beforeTool: async () => undefined }
	const productionHooks = composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel(baseHooks))
	const observation = async (context: AgentBeforeToolContext) => {
		const toolName = context.toolCall?.toolName ?? ""
		const result = await productionHooks.beforeTool?.(context as never)
		const reason = typeof result?.reason === "string" ? result.reason : ""
		if (result?.skip === true && reason.startsWith(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)) {
			counts.policyDenials += 1
		}
		void toolName
		return result
	}
	const hooks = { ...productionHooks, beforeTool: observation }

	/**
	 * W2 ABLATION — THE EXISTING EXECUTION-CONTROL SEAM, EXERCISED.
	 *
	 * The runtime's `beforeModel` hook result supports `stop` + `reason`, and
	 * `AgentRuntime.applyStopControl` CONSUMES it by throwing a
	 * `ControlledStopError` BEFORE the provider request is dispatched. This
	 * wrapper OBSERVES the committed owner and the production host's
	 * grace-expiry continuation attempt, and — only when the grace has
	 * elapsed AND the continuation did NOT restore ownership — returns the
	 * stop control.
	 *
	 * It is an ABLATION PROBE, not production enforcement: with
	 * `consumeExhaustion` disabled the wrapper is a pass-through and the
	 * fixture behaves exactly as in the W1 arms. Its ONLY purpose is to
	 * demonstrate that the exhaustion decision IS available at the
	 * model-request boundary and that an EXISTING runtime control authority
	 * can consume it.
	 */
	let exhaustionStopIssued = false
	const beforeModelWrapper = async (context: Parameters<NonNullable<typeof productionHooks.beforeModel>>[0]) => {
		counts.beforeModelEntries += 1
		const owner = binding.coordinator.model().activeItemId
		if (owner === null) counts.ownerlessBeforeModelEntries += 1
		const control = await productionHooks.beforeModel?.(context)
		if (opts.consumeExhaustion !== true) return control
		if (exhaustionStopIssued) return control
		const graceElapsed = phase.hostContinuationAttempts > 0
		const ownershipNotRestored = binding.coordinator.model().activeItemId === null
		if (!graceElapsed || !ownershipNotRestored) return control
		exhaustionStopIssued = true
		return {
			...control,
			stop: true,
			reason: "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum",
		}
	}
	const hooksWithBeforeModel = { ...hooks, beforeModel: beforeModelWrapper }

	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool, probeTool],
		hooks: hooksWithBeforeModel,
		sessionId,
	})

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
		if (phase.stoppedBy === "still_executing") phase.stoppedBy = "runtime_authority"
	} catch (error) {
		phase.stoppedBy = "unexpected_error"
		phase.unexpectedError = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
	} finally {
		unsubscribe()
		// biome-ignore lint/suspicious/noExplicitAny: see above
		;(coordinator as any).selectItem = originalSelectItem
	}

	await settleCommittedState(binding)

	const committed = binding.coordinator.model()
	const item = committed.items.find((entry) => entry.itemId === ITEM)
	const runtimeObservations = getTaskWorkLedgerRuntimeObservations(sessionId)
	const ownerlessModelInvocations = model.ownerAtRequest.filter((owner) => owner === null).length
	const postGrace =
		phase.invocationsAtGraceExhaustion < 0 ? 0 : Math.max(0, model.requests.length - phase.invocationsAtGraceExhaustion)
	// The EXACT escape count: requests issued while NO item owned the quantum
	// AFTER the grace-expiry continuation attempt had already been made.
	const graceAttempted = phase.hostContinuationAttempts > 0
	const postGraceOwnerless = graceAttempted
		? model.ownerAtRequest.slice(phase.invocationsAtGraceExhaustion).filter((owner) => owner === null).length
		: 0
	// The MEASURED relationship between the existing grace allowance (a count
	// of ownerless turn OBSERVATIONS) and ACTUAL model invocations: how many
	// actual ownerless invocations were admitted BEFORE the grace-expiry
	// continuation attempt was first observed.
	const ownerlessBeforeGraceAttempt = graceAttempted
		? model.ownerAtRequest.slice(0, phase.invocationsAtGraceExhaustion).filter((owner) => owner === null).length
		: 0
	const ownerlessBeforeFirstRefusal = model.ownerAtRequest
		.slice(0, Math.max(0, phase.firstRefusalAtInvocation))
		.filter((owner) => owner === null).length
	const ownerlessObservationsTotal = model.ownerAtRequest.filter((owner) => owner === null).length
	const runtimeStatus = typeof runtimeResult?.status === "string" ? runtimeResult.status : null
	// The runtime's own REASON for the controlled stop.
	//
	// By the EXISTING runtime contract a user-initiated ControlledStopError
	// leaves `AgentRunResult.error` UNDEFINED (only the two synthesised
	// latches surface an error there). The truthful reason is retained in the
	// runtime STATE (`state.lastError`) and in the abort-origin trace, so the
	// fixture reads it from the runtime's own snapshot rather than inventing
	// it.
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
		beforeModelEntries: counts.beforeModelEntries,
		ownerlessBeforeModelEntries: counts.ownerlessBeforeModelEntries,
		runtimeStatus,
		runtimeError,
		ownerlessModelInvocations,
		postGraceModelInvocations: postGrace,
		postGraceOwnerlessModelInvocations: postGraceOwnerless,
		ownerlessInvocationsBeforeGraceAttempt: ownerlessBeforeGraceAttempt,
		ownerlessInvocationsBeforeFirstRefusal: ownerlessBeforeFirstRefusal,
		ownerlessObservationsTotal,
		runStartedEvents: observed.filter((event) => event.type === "run-started").length,
		turnStartedEvents: observed.filter((event) => event.type === "turn-started").length,
		hostContinuationAttempts: phase.hostContinuationAttempts,
		hostContinuationCommits: phase.hostContinuationCommits,
		hostContinuationRefusals: phase.hostContinuationRefusals,
		selectionAttempts: phase.selectionAttempts,
		refusedSelections: phase.refusedSelections,
		renewalBudgetRefusals: phase.renewalBudgetRefusals,
		inspectAttempts: phase.inspectAttempts,
		probeProposals: phase.probeProposals,
		policyDenials: counts.policyDenials,
		probeImplementationEntries: phase.probeEntries,
		probeOwners,
		committedSelectionItemIds: phase.committedSelectionItemIds,
		ownerlessRounds: runtimeObservations?.ownerlessRounds ?? 0,
		chargedRounds: item?.chargedRoundIds.length ?? 0,
		activeItemIdAtEnd: committed.activeItemId,
		outstandingItemIds: committed.items
			.filter((entry) => !["verified", "attested", "withdrawn"].includes(entry.state))
			.map((entry) => entry.itemId),
		terminalReason: committed.terminalReason,
		suspended: committed.suspended,
		terminationAuthority: phase.stoppedBy,
		unexpectedError: phase.unexpectedError,
	}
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
			charged: committed.items.map((entry) => entry.chargedRoundIds?.length ?? 0),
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

describe("ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01 / W1", () => {
	it("RED-A — repeated refused selection: the grace does NOT stop the next model invocation", async () => {
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
		const sessionId = "SESSION-CPB01-RED-A"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId, "repeat_refused_select")

		// The intended boundary was really reached through REAL execution.
		expect(m.renewalBudgetRefusals).toBeGreaterThan(0)
		expect(m.refusedSelections).toBeGreaterThanOrEqual(m.renewalBudgetRefusals)
		// The host's grace-expiry continuation really fired.
		expect(m.hostContinuationAttempts).toBeGreaterThan(0)
		// ... and the model kept being invoked AFTER the grace had elapsed.
		expect(m.postGraceModelInvocations).toBeGreaterThan(3)
		expect(m.ownerlessModelInvocations).toBeGreaterThan(3)
		// The fixture — not production — is what stopped the run.
		expect(m.terminationAuthority).toBe("fixture_ceiling")
		expect(m.unexpectedError).toBeNull()
		// Outstanding obligations remain outstanding; no false completion.
		expect(m.terminalReason).toBeNull()
		expect(m.suspended).toBe(false)
		expect(m.outstandingItemIds).toEqual(expect.arrayContaining([ITEM, SIBLING]))

		// eslint-disable-next-line no-console
		console.log("[CPB01/RED-A]", JSON.stringify(m, null, 2))
	})

	it("RED-B — repeated ledger inspection alone", async () => {
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
		const sessionId = "SESSION-CPB01-RED-B"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId, "repeat_inspect")

		expect(m.renewalBudgetRefusals).toBeGreaterThan(0)
		expect(m.inspectAttempts).toBeGreaterThan(0)
		expect(m.ownerlessModelInvocations).toBeGreaterThan(3)
		expect(m.terminationAuthority).toBe("fixture_ceiling")
		expect(m.unexpectedError).toBeNull()

		// eslint-disable-next-line no-console
		console.log("[CPB01/RED-B]", JSON.stringify(m, null, 2))
	})

	it("RED-C — repeated EA01-denied ordinary tool while ownerless", async () => {
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
		const sessionId = "SESSION-CPB01-RED-C"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId, "repeat_denied_tool")

		expect(m.renewalBudgetRefusals).toBeGreaterThan(0)
		expect(m.policyDenials).toBeGreaterThan(0)
		expect(m.probeImplementationEntries).toBeLessThanOrEqual(MAX_PROBE_ENTRIES)
		// The model kept being invoked even though every ordinary proposal was
		// denied at the admission boundary.
		expect(m.ownerlessModelInvocations).toBeGreaterThan(3)
		expect(m.terminationAuthority).toBe("fixture_ceiling")
		expect(m.unexpectedError).toBeNull()

		// eslint-disable-next-line no-console
		console.log("[CPB01/RED-C]", JSON.stringify(m, null, 2))
	})

	it("RED-D — alternating control-plane operations", async () => {
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
		const sessionId = "SESSION-CPB01-RED-D"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId, "alternate")

		expect(m.renewalBudgetRefusals).toBeGreaterThan(0)
		expect(m.inspectAttempts).toBeGreaterThan(0)
		expect(m.selectionAttempts).toBeGreaterThan(0)
		expect(m.ownerlessModelInvocations).toBeGreaterThan(3)
		expect(m.terminationAuthority).toBe("fixture_ceiling")
		expect(m.unexpectedError).toBeNull()

		// eslint-disable-next-line no-console
		console.log("[CPB01/RED-D]", JSON.stringify(m, null, 2))
	})

	it("POSITIVE CONTROL — a valid sibling allocation restores ownership and ordinary work continues", async () => {
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
		const sessionId = "SESSION-CPB01-CONTROL"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId, "productive_control")

		expect(m.renewalBudgetRefusals).toBeGreaterThan(0)
		expect(m.committedSelectionItemIds).toContain(SIBLING)
		expect(m.activeItemIdAtEnd).toBe(SIBLING)
		// Ordinary work executed UNDER the new allocation.
		expect(m.probeImplementationEntries).toBeGreaterThan(0)
		expect(m.probeOwners.every((owner) => owner !== null)).toBe(true)
		// Outstanding obligations remain outstanding; no false completion.
		expect(m.terminalReason).toBeNull()
		expect(m.suspended).toBe(false)
		expect(m.outstandingItemIds).toEqual(expect.arrayContaining([ITEM, SIBLING]))

		// eslint-disable-next-line no-console
		console.log("[CPB01/CONTROL]", JSON.stringify(m, null, 2))
	})

	/**
	 * W2 — CAUSAL DISCRIMINATOR.
	 *
	 * The SAME fixture, the SAME input sequence and the SAME production
	 * composition, in two arms that differ ONLY in whether an existing
	 * execution-control authority CONSUMES the exhaustion decision:
	 *
	 *   ABLATED (consumeExhaustion: false) — the production behaviour exactly
	 *     as it is today: the grace elapses, the host's single continuation
	 *     attempt is refused, and the model keeps being invoked.
	 *
	 *   CONSUMED (consumeExhaustion: true) — the existing `beforeModel`
	 *     `stop` authority (consumed by `AgentRuntime.applyStopControl`)
	 *     consumes the SAME exhaustion decision, and the next ACTUAL model
	 *     invocation is NOT admitted.
	 *
	 * The two arms differ in ONE thing, so the difference attributes the
	 * escape to the MISSING decision-consumption link and to nothing else.
	 */
	it("W2 — ablation vs consumption: the missing link is decision CONSUMPTION, not grace counting", async () => {
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"

		const ablatedSession = "SESSION-CPB01-W2-ABLATED"
		const ablatedBinding = await attach(ablatedSession)
		expect(ablatedBinding).not.toBeNull()
		if (!ablatedBinding) return
		const ablated = await drive(ablatedSession, "repeat_refused_select")

		const consumedSession = "SESSION-CPB01-W2-CONSUMED"
		const consumedBinding = await attach(consumedSession)
		expect(consumedBinding).not.toBeNull()
		if (!consumedBinding) return
		const consumed = await drive(consumedSession, "repeat_refused_select", { consumeExhaustion: true })

		// BOTH arms reached the SAME production boundary: the grace elapsed and
		// the host's continuation attempt was made and refused.
		expect(ablated.hostContinuationAttempts).toBeGreaterThan(0)
		expect(consumed.hostContinuationAttempts).toBeGreaterThan(0)
		expect(ablated.renewalBudgetRefusals).toBeGreaterThan(0)
		expect(consumed.renewalBudgetRefusals).toBeGreaterThan(0)

		// ABLATED: the escape. Actual invocations continued while ownerless
		// AFTER the grace had elapsed.
		expect(ablated.postGraceOwnerlessModelInvocations).toBeGreaterThan(0)
		expect(ablated.terminationAuthority).toBe("fixture_ceiling")

		// CONSUMED: the exhaustion decision was consumed by the EXISTING
		// `beforeModel` stop authority, so NO further actual model invocation
		// was admitted after the grace elapsed.
		expect(consumed.postGraceOwnerlessModelInvocations).toBe(0)
		expect(consumed.modelInvocations).toBeLessThan(ablated.modelInvocations)

		// The CONSUMED arm terminated on the RUNTIME's own authority — a
		// controlled stop, not a fixture ceiling and not an unexpected error.
		expect(consumed.terminationAuthority).toBe("runtime_authority")
		expect(consumed.unexpectedError).toBeNull()
		expect(consumed.runtimeStatus).toBe("aborted")
		expect(consumed.runtimeError).toContain("twl_control_plane_bound_exhausted")

		// CONSERVATION: the stop is TRUTHFUL. Outstanding obligations remain
		// outstanding, the ledger is not terminal, and nothing was withdrawn.
		expect(consumed.terminalReason).toBeNull()
		expect(consumed.suspended).toBe(false)
		expect(consumed.outstandingItemIds).toEqual(expect.arrayContaining([ITEM, SIBLING]))

		// eslint-disable-next-line no-console
		console.log(
			"[CPB01/W2]",
			JSON.stringify(
				{
					ablated: {
						modelInvocations: ablated.modelInvocations,
						postGraceOwnerlessModelInvocations: ablated.postGraceOwnerlessModelInvocations,
						beforeModelEntries: ablated.beforeModelEntries,
						terminationAuthority: ablated.terminationAuthority,
					},
					consumed: {
						modelInvocations: consumed.modelInvocations,
						postGraceOwnerlessModelInvocations: consumed.postGraceOwnerlessModelInvocations,
						beforeModelEntries: consumed.beforeModelEntries,
						terminationAuthority: consumed.terminationAuthority,
						runtimeStatus: consumed.runtimeStatus,
						runtimeError: consumed.runtimeError,
					},
				},
				null,
				2,
			),
		)
	})

	/**
	 * W5 — THE PRODUCTION REPAIR (GREEN) AND ITS ABLATION (RED).
	 *
	 * The GREEN arm enables the PRODUCTION switch
	 * (`CLINEMM_TWL_CONTROL_PLANE_BOUND=1`) and uses the PRODUCTION
	 * composition — no fixture probe, no fixture decision. The RED arm is the
	 * SAME fixture, the SAME scripted sequence and the SAME production
	 * composition with the switch ABSENT (the default).
	 *
	 * The ONLY difference is the production switch, so the difference
	 * attributes the outcome to the production repair and to nothing else.
	 */
	it("W5 — GREEN: the production bound stops the ownerless scheduling invocation; ABLATION: without it the escape reproduces", async () => {
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"

		// RED — the production switch ABSENT (the DEFAULT).
		delete process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND
		const redSession = "SESSION-CPB01-W5-RED"
		const redBinding = await attach(redSession)
		expect(redBinding).not.toBeNull()
		if (!redBinding) return
		const red = await drive(redSession, "repeat_refused_select")

		// GREEN — the production switch ENABLED.
		process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND = "1"
		const greenSession = "SESSION-CPB01-W5-GREEN"
		const greenBinding = await attach(greenSession)
		expect(greenBinding).not.toBeNull()
		if (!greenBinding) return
		const green = await drive(greenSession, "repeat_refused_select")

		// BOTH arms reached the SAME production boundary: the renewal refusal
		// really happened and the host's grace-expiry continuation really was
		// attempted and refused.
		expect(red.renewalBudgetRefusals).toBeGreaterThan(0)
		expect(green.renewalBudgetRefusals).toBeGreaterThan(0)
		expect(red.hostContinuationAttempts).toBeGreaterThan(0)
		expect(green.hostContinuationAttempts).toBeGreaterThan(0)
		expect(green.hostContinuationCommits).toBe(0)

		// RED (DEFAULT-OFF): the escape reproduces. Actual ownerless model
		// invocations continued after the grace elapsed.
		expect(red.postGraceOwnerlessModelInvocations).toBeGreaterThan(0)
		expect(red.terminationAuthority).toBe("fixture_ceiling")
		expect(red.unexpectedError).toBeNull()

		// GREEN: the PRODUCTION repair stopped the run at the model-request
		// boundary. No actual ownerless invocation was admitted after the
		// grace elapsed.
		expect(green.postGraceOwnerlessModelInvocations).toBe(0)
		expect(green.modelInvocations).toBeLessThan(red.modelInvocations)

		// The outcome was decided by PRODUCTION, not by the fixture: the run
		// ended on the runtime's own authority with the truthful reason.
		expect(green.terminationAuthority).toBe("runtime_authority")
		expect(green.unexpectedError).toBeNull()
		expect(green.runtimeStatus).toBe("aborted")
		expect(green.runtimeError).toContain("twl_control_plane_bound_exhausted")

		// CONSERVATION: outstanding obligations remain outstanding, the ledger
		// is neither terminal nor suspended, nothing was withdrawn, and NO
		// successor run was dispatched.
		expect(green.terminalReason).toBeNull()
		expect(green.suspended).toBe(false)
		expect(green.outstandingItemIds).toEqual(expect.arrayContaining([ITEM, SIBLING]))
		expect(green.runStartedEvents).toBe(1)

		// eslint-disable-next-line no-console
		console.log(
			"[CPB01/W5]",
			JSON.stringify(
				{
					red: {
						modelInvocations: red.modelInvocations,
						postGraceOwnerlessModelInvocations: red.postGraceOwnerlessModelInvocations,
						terminationAuthority: red.terminationAuthority,
					},
					green: {
						modelInvocations: green.modelInvocations,
						postGraceOwnerlessModelInvocations: green.postGraceOwnerlessModelInvocations,
						terminationAuthority: green.terminationAuthority,
						runtimeStatus: green.runtimeStatus,
						runtimeError: green.runtimeError,
						outstandingItemIds: green.outstandingItemIds,
						runStartedEvents: green.runStartedEvents,
					},
				},
				null,
				2,
			),
		)
	})

	/**
	 * W6 S05 — THE PRODUCTIVE CONTROL UNDER THE ENABLED BOUND.
	 *
	 * The bound must NOT damage legitimate execution: a model that
	 * establishes a genuinely eligible allocation must keep working.
	 */
	it("W6/S05 — with the bound ENABLED, a valid sibling allocation still restores ownership and ordinary work continues", async () => {
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
		process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND = "1"
		const sessionId = "SESSION-CPB01-W6-PRODUCTIVE"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId, "productive_control")

		// The productive path is NOT stopped: the sibling allocation
		// committed and ordinary work executed under it.
		expect(m.committedSelectionItemIds).toContain(SIBLING)
		expect(m.activeItemIdAtEnd).toBe(SIBLING)
		expect(m.probeImplementationEntries).toBeGreaterThan(0)
		expect(m.probeOwners.every((owner) => owner !== null)).toBe(true)
		expect(m.terminationAuthority).toBe("runtime_authority")
		expect(m.unexpectedError).toBeNull()
		expect(m.runtimeStatus).not.toBe("aborted")

		// Outstanding obligations remain outstanding; no false completion.
		expect(m.terminalReason).toBeNull()
		expect(m.suspended).toBe(false)
		expect(m.outstandingItemIds).toEqual(expect.arrayContaining([ITEM, SIBLING]))

		// eslint-disable-next-line no-console
		console.log("[CPB01/W6-PRODUCTIVE]", JSON.stringify(m, null, 2))
	})
})
