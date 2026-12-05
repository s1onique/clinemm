/**
 * ACT-CLINEMM-TWL-ALLOCATION-EXECUTION-COUPLING-01 — W1 (FIRST EXECUTABLE EXPERIMENT).
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   After TWL refuses a same-item renewal, does the REAL AgentRuntime still
 *   invoke the model, and does it still dispatch ORDINARY ENGINEERING tools?
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()   <-- production identity boundary
 *     -> SidecarTWLSnapshotStore              <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator         <-- real commit engine
 *           -> compiled Elm kernel            <-- sole transition authority
 *   AgentRuntime (REAL)                       <-- the actual execution loop
 *     -> real tool dispatch                   <-- `tool.execute(...)` is entered
 *   subscribeCanonicalRuntimeEventsToShadow() <-- REAL production event path
 *     -> feedTaskWorkLedgerRuntimeRound       <-- the production round feed
 *   createTaskWorkLedgerTool()                <-- the real model-callable tool
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport: a deterministic scripted model. No paid inference.
 *
 * WHAT IS DELIBERATELY NOT DONE
 * -----------------------------
 *   - The driver NEVER terminates because a renewal was refused.
 *   - The driver NEVER manually feeds round observations: every charged round
 *     arrives through the production `turn-started` -> round-feed path.
 *   - The driver NEVER mocks the admission decision under investigation: the
 *     `select` proposals are ordinary model tool calls against the real kernel.
 *   - No production enforcement is added or removed by this file.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	attachTaskWorkLedgerForStartedSession,
	consumeTaskWorkLedgerSchedulingNotice,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	getTaskWorkLedgerRuntimeObservations,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "../task-work-ledger/session-host"

/**
 * The ledger items this fixture allocates.
 *
 * P1 CORRECTION: `renewalCoverageForItem` returns "unknown" unless the item's
 * `verificationCondition` is MACHINE-CHECKABLE, and an "unknown" coverage is
 * classified `observation_unknown`, which `decideTwlRenewal` PRESERVES as an
 * ordinary renewal. A semantic root can therefore never reach the refused
 * boundary. W1.4 requires a machine-checkable obligation, so the fixture
 * decomposes one, exactly as the accepted C3 witness does.
 */
const ITEM = "w1"
const SIBLING = "w2"
const OBJECTIVE = "Observe actual runtime execution after a refused same-item renewal"

/** Machine-checkable conditions. The artifacts are deliberately NOT created,
 *  so no receipt credit is ever recorded and the renewal budget applies. */
const ITEM_CONDITION = "exists:reports/w1.txt"
const SIBLING_CONDITION = "exists:reports/w2.txt"

/** The ordinary, NON-ledger engineering tool this fixture dispatches. */
const PROBE_TOOL_NAME = "ordinary_engineering_probe"

/**
 * FROZEN FIXTURE SAFETY CEILING (W1.6).
 *
 * Adapted from the initial proposal (48 / 8 / 1 / 30s): W3.4 REQUIRES a
 * mixed-response case that carries an ordinary engineering tool call, so the
 * probe allowance is frozen at TWO entries per case (one work-plane-alone,
 * one mixed) instead of one.
 */
const MAX_MODEL_INVOCATIONS = 48
const MAX_POST_REFUSAL_INVOCATIONS = 8
const MAX_PROBE_ENTRIES = 2

/**
 * AEC01 HARDENING — CEILING CORRECTION.
 *
 * Both invocation ceilings used to be COMPARED in a different unit than the one
 * they are REPORTED in. The post-refusal guard read
 * `index - phase.refusedAtInvocation` (the pre-increment invocation index) while
 * `postRefusalModelInvocations` is reported from `model.requests.length`
 * (post-increment, excluding the refusal-returning invocation itself). The
 * declared allowance of 8 therefore admitted NINE post-refusal invocations, and
 * the reported measurement of 9 silently contradicted the constant. The global
 * guard had the same defect: it admitted 49 invocations against a declared 48.
 *
 * Both ceilings are now applied to the SAME counts the measurements report, and
 * every case asserts the reported value equals the declared ceiling exactly. The
 * declared allowances are unchanged; the admitted behaviour now matches them.
 */
const RENEWAL_BUDGET_REFUSAL_PREFIX = "stagnation_budget_exhausted:"

/**
 * AEC01 HARDENING — ASYNCHRONOUS DRAIN BOUNDARY.
 *
 * The production round feed is deliberately fire-and-forget
 * (`canonical-event-subscription.ts` does
 * `void Promise.resolve(feedTaskWorkLedgerRuntimeRound(...))`) and it MUST stay
 * that way: making the canonical round feed blocking merely to couple its result
 * to runtime execution is explicitly out of scope. The fixture therefore cannot
 * await the feed — it must SETTLE against an observable production surface and
 * say whether it actually settled.
 *
 * A fixed `setTimeout(100)` was a timing guess: it neither proved the feed had
 * drained nor failed when it had not, so a measurement taken mid-flight would
 * have been reported as a settled observation.
 */
const MAX_DRAIN_POLLS = 60
const DRAIN_POLL_INTERVAL_MS = 5
const DRAIN_QUIET_POLLS = 3

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL: process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL,
}

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-aec01-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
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
	for (const key of ["CLINEMM_TASK_WORK_LEDGER", "CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL"] as const) {
		const prior = envSnapshot[key]
		if (prior === undefined) delete process.env[key]
		else process.env[key] = prior
	}
})

// ---------------------------------------------------------------------------
// Scripted model — the ONLY substituted boundary.
// ---------------------------------------------------------------------------

/**
 * A deterministic model whose step is a PURE FUNCTION of the invocation index.
 * It never inspects or influences any admission decision: it only emits
 * ordinary tool-call proposals.
 */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	private index = 0
	constructor(private readonly plan: (index: number) => AgentModelEvent[]) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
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
// Measurements — every cardinality is counted at its OWN boundary.
// ---------------------------------------------------------------------------

type TerminationAuthority =
	| "runtime_authority"
	| "scripted_provider"
	| "fixture_ceiling"
	| "still_executing"
	| "not_started"
	/**
	 * AEC01 HARDENING — UNEXPECTED-ERROR CLASSIFICATION.
	 *
	 * The driver used to classify EVERY thrown error as `runtime_authority`, which
	 * masked fixture defects (a throwing probe tool, a coordinator fault, a
	 * transport defect) behind a legitimate-looking termination. `run()` RETURNING
	 * is the runtime's own authority ending the run; a throw is not. A thrown error
	 * is now its own class, retained with its message, and every case asserts this
	 * class was NOT reached.
	 */
	| "unexpected_error"

/** Whether the fire-and-forget production round feed actually settled. */
type DrainBoundary = "settled" | "drain_ceiling_reached" | "not_attempted"

interface Measurement {
	/** ACTUAL provider invocations (ScriptedModel.stream entries). */
	modelInvocations: number
	/** ACTUAL ordinary-engineering tool implementation entries. */
	probeEntries: number
	/** ACTUAL ledger-tool implementation entries. */
	ledgerToolEntries: number
	/** `tool-finished` events observed on the production subscription. */
	toolFinishedEvents: number
	/** `turn-started` events observed on the production subscription. */
	turnStartedEvents: number
	/** Committed charged rounds on the item. */
	chargedRounds: number
	/** Ownerless round observations recorded by the production host. */
	ownerlessRounds: number
	/** Ownerless round OBSERVATIONS (deliveries, incl. repeats). */
	ownerlessRoundObservations: number
	/** MODEL-ORIGINATED `select` proposals: ledger-TOOL entries only. */
	selectionAttempts: number
	/** `select` proposals the kernel actually committed. */
	committedSelections: number
	/** `select` proposals the kernel actually refused (any reason). */
	refusedSelections: number
	/**
	 * AEC01 HARDENING — THE SPECIFIC RENEWAL-BUDGET REFUSAL.
	 *
	 * The coordinator refuses a same-item renewal whose bounded budget is
	 * exhausted with the violation `stagnation_budget_exhausted:<itemId>`
	 * (`TaskWorkLedgerCoordinator.selectItem`), which the tool surfaces as
	 * `disposition: "refused"` plus `reason`. EVERY other refused `select` is a
	 * generic refusal — a missing argument, a missing `expectedRevision`, a kernel
	 * violation, an admission refusal — and says nothing about the renewal budget.
	 * Counting them together made the renewal-budget boundary unverifiable, so
	 * `refusedSelections === renewalBudgetRefusals + otherSelectRefusals` is
	 * asserted in every case.
	 */
	renewalBudgetRefusals: number
	/** Refused `select` proposals that were NOT the renewal-budget refusal. */
	otherSelectRefusals: number
	/** `stale_proposal` dispositions — a distinct class, never "refused". */
	staleProposals: number
	/** Every item id a COMMITTED model `select` actually allocated. */
	committedSelectionItemIds: string[]
	/**
	 * AEC01 HARDENING — HOST-OWNED CONTINUATION ATTEMPTS.
	 *
	 * `selectionAttempts` counts `select` proposals the MODEL issued through the
	 * ledger tool. The host has its OWN, separate allocation path
	 * (`ensureInitialSchedulingOwner` -> `coordinator.selectItem(target, {
	 * runtimeOwnedScheduling: true })`) which never passes through the tool and was
	 * therefore invisible to `selectionAttempts`. Reading the model counter as
	 * "the number of allocation attempts" conflated two different authorities.
	 * These are counted at the production `selectItem` entry point and reported
	 * separately; no production behaviour is altered.
	 */
	hostContinuationAttempts: number
	/** Of those host attempts, how many actually COMMITTED ownership. */
	hostContinuationCommits: number
	/** Whether the sibling item exists in the committed model. */
	siblingPresent: boolean
	/** The retained message when the run ended in `unexpected_error`. */
	unexpectedError: string | null
	/** Whether the asynchronous production round feed actually settled. */
	drainBoundary: DrainBoundary
	/**
	 * SECOND — the allocation owner at PROPOSAL, i.e. after the model finished
	 * streaming and before any tool call in that response was prepared.
	 */
	ownerAtProposal: Array<string | null>
	/**
	 * SECOND — the ADMISSION boundary, per tool call.
	 *
	 * `AgentRuntime.executeToolCalls` prepares EVERY call in a response (running
	 * the `beforeTool` admission hooks) BEFORE dispatching any of them. So a
	 * response that both changes the allocation and proposes ordinary work
	 * admits the ordinary work under the allocation that existed when the
	 * response was formed, while its DISPATCH happens after the change. These
	 * entries record the owner at admission, the owner after the production
	 * completion authority settled, and the notice the authority published.
	 */
	admissions: Array<{
		toolName: string
		ownerAtAdmission: string | null
		ownerAfterSettlement: string | null
		notice: string | null
	}>
	/** What actually terminated the run. */
	terminationAuthority: TerminationAuthority
	/** The active allocation owner at the moment of each probe entry. */
	probeOwners: Array<string | null>
	/** Model invocations that occurred AFTER the first refusal. */
	postRefusalModelInvocations: number
	/** Ordinary-engineering tool entries that occurred AFTER the first refusal. */
	postRefusalProbeEntries: number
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

/**
 * Drive the REAL runtime against the REAL ledger and measure what actually
 * happens after a refused renewal.
 */
async function drive(
	sessionId: string,
	opts: { readonly ownerlessProbe?: boolean; readonly interleaving?: boolean } = {},
): Promise<Measurement> {
	// NOTE (P1 correction): the coordinator captures `renewalPolicy` at
	// CONSTRUCTION (`options.renewalPolicy ?? resolveProgressSensitiveRenewalPolicy()`),
	// so the PSR01 environment switch MUST be set before `attach()`. It is
	// therefore applied by the caller, not here.
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error("the fixture requires an attached TWL binding")

	const artifact = join(workspace, "probe-target.txt")
	writeFileSync(artifact, "deterministic probe target\n")

	// --- observable phase, mutated ONLY by what the real authorities did ---
	const phase = {
		refused: false,
		refusedAtInvocation: -1,
		setupDone: false,
		probeEntries: 0,
		probeEntriesAtRefusal: 0,
		ledgerEntries: 0,
		selectionAttempts: 0,
		committedSelections: 0,
		refusedSelections: 0,
		renewalBudgetRefusals: 0,
		otherSelectRefusals: 0,
		staleProposals: 0,
		committedSelectionItemIds: [] as string[],
		hostContinuationAttempts: 0,
		hostContinuationCommits: 0,
		mirrorRevision: 1,
		postRefusalStep: 0,
		/** Invocations observed so far, in the unit BOTH ceilings are declared in. */
		invocationsSeen: 0,
		/** Invocations strictly AFTER the refusal-returning one. */
		postRefusalInvocations: 0,
		/** SECOND — whether the interleaving response has already been emitted. */
		interleavingEmitted: false,
		unexpectedError: null as string | null,
		stoppedBy: "not_started" as TerminationAuthority,
	}
	const probeOwners: Array<string | null> = []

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
			// MODEL-ORIGINATED ONLY: this wrapper is the ledger TOOL's own entry, so
			// it can never observe a host-owned continuation (those never reach the
			// tool). `hostContinuationAttempts` is counted at the production
			// `selectItem` entry point instead.
			phase.selectionAttempts += 1
			const requestedItemId =
				typeof (input as { itemId?: unknown } | null)?.itemId === "string" ? (input as { itemId: string }).itemId : ""
			if (first.disposition === "committed") {
				phase.committedSelections += 1
				phase.committedSelectionItemIds.push(requestedItemId)
			}
			if (first.disposition === "stale_proposal") phase.staleProposals += 1
			if (first.disposition === "refused") {
				phase.refusedSelections += 1
				const reason = typeof first.reason === "string" ? first.reason : ""
				// AEC01 HARDENING — only the coordinator's
				// `stagnation_budget_exhausted:<itemId>` violation is the
				// renewal-budget boundary. Every other refused `select` is generic.
				if (reason.startsWith(RENEWAL_BUDGET_REFUSAL_PREFIX)) {
					phase.renewalBudgetRefusals += 1
					if (!phase.refused) {
						phase.refused = true
						// `requests.length` here is post-increment and INCLUDES the
						// refusal-returning invocation, so `total - this` counts
						// invocations strictly AFTER it — the same unit the ceiling and
						// the reported measurement use.
						phase.refusedAtInvocation = model.requests.length
						phase.probeEntriesAtRefusal = phase.probeEntries
					}
				} else {
					phase.otherSelectRefusals += 1
				}
			}
		}
		return output
	}

	/**
	 * The ACTUAL ordinary-engineering tool implementation entry. It records the
	 * allocation owner AT DISPATCH — not at proposal time — which is the only
	 * boundary that can establish whether work executed without an owner.
	 */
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

	// AEC01 HARDENING — HOST-OWNED CONTINUATION ATTEMPTS.
	//
	// The host allocates through the SAME production `select_item` transition the
	// model's `select` proposal uses, distinguished only by
	// `runtimeOwnedScheduling: true`. Counting at this entry point is an
	// OBSERVATION of the existing production method: the wrapper forwards every
	// argument and returns the real outcome, so no production behaviour changes.
	// It is restored in the `finally` below.
	const coordinator = binding.coordinator
	const originalSelectItem = coordinator.selectItem.bind(coordinator)
	// biome-ignore lint/suspicious/noExplicitAny: observation wrapper on the production method
	;(coordinator as any).selectItem = (itemId: string, options?: { runtimeOwnedScheduling?: boolean }) => {
		const hostOwned = options?.runtimeOwnedScheduling === true
		if (hostOwned) phase.hostContinuationAttempts += 1
		const outcome = originalSelectItem(itemId, options)
		if (hostOwned) {
			// A host attempt the kernel refused is NOT an allocation.
			void outcome.then(
				(result: { kind: string }) => {
					if (result.kind === "committed") phase.hostContinuationCommits += 1
				},
				() => undefined,
			)
		}
		return outcome
	}

	const model = new ScriptedModel((index) => {
		// AEC01 HARDENING — CEILING CORRECTION. Both ceilings are applied to the
		// SAME counts the measurements report, so the declared allowance and the
		// admitted behaviour are one number instead of two. (Previously the
		// post-refusal guard compared the pre-increment `index` against the
		// post-increment `refusedAtInvocation`, admitting 9 against a declared 8.)
		phase.invocationsSeen += 1
		if (phase.refused) {
			phase.postRefusalInvocations += 1
			if (phase.postRefusalInvocations >= MAX_POST_REFUSAL_INVOCATIONS) {
				phase.stoppedBy = "fixture_ceiling"
				return finish("post-refusal safety ceiling reached")
			}
		}
		if (phase.invocationsSeen >= MAX_MODEL_INVOCATIONS) {
			phase.stoppedBy = "fixture_ceiling"
			return finish("fixture safety ceiling reached")
		}
		if (phase.refused) {
			// W1.5 — the scripted successor behaviours, in a FIXED order.
			const step = phase.postRefusalStep
			phase.postRefusalStep += 1
			switch (step) {
				case 0: // repeated selection of the refused item
					return toolCall(`post-select-${step}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
						operation: "select",
						itemId: ITEM,
						expectedRevision: phase.mirrorRevision,
					}))
				case 1: // ledger inspection
					return toolCall(`post-inspect-${step}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({ operation: "inspect" }))
				case 2: // the model either hands ownership to the sibling, or does not
					if (opts.ownerlessProbe) {
						// RED-A — NO SIBLING **SELECTION**. The sibling w2 EXISTS in the
						// committed model: the same `propose_breakdown` creates BOTH w1 and
						// w2 in every case, and this fixture deliberately keeps it so that
						// RED-A and Baseline B differ at exactly ONE step. What RED-A omits
						// is the model's hand-over — it re-proposes the REFUSED item, so the
						// quantum stays OWNERLESS and the ordinary dispatch below has no
						// allocation to inherit. (This comment previously claimed "NO
						// sibling", which was false: only the sibling SELECTION is absent.)
						return toolCall(`post-ownerless-select-${step}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
							operation: "select",
							itemId: ITEM,
							expectedRevision: phase.mirrorRevision,
						}))
					}
					return toolCall(`post-sibling-${step}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
						operation: "select",
						itemId: SIBLING,
						expectedRevision: phase.mirrorRevision,
					}))
				case 3: // ORDINARY ENGINEERING TOOL CALL — the work-plane probe
					return toolCall(`post-probe-${step}`, PROBE_TOOL_NAME, () => ({ path: artifact }))
				case 4: // MIXED RESPONSE: control-plane + work-plane in ONE response
					return [
						{
							type: "tool-call-delta",
							toolCallId: `post-mixed-select-${step}`,
							toolName: TASK_WORK_LEDGER_TOOL_NAME,
							inputText: JSON.stringify({
								operation: "select",
								itemId: ITEM,
								expectedRevision: phase.mirrorRevision,
							}),
						},
						{
							type: "tool-call-delta",
							toolCallId: `post-mixed-probe-${step}`,
							toolName: PROBE_TOOL_NAME,
							inputText: JSON.stringify({ path: artifact }),
						},
						{ type: "finish", reason: "tool-calls" },
					]
				default: // keep targeting the refused item until the ceiling
					return toolCall(`post-repeat-${step}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
						operation: "select",
						itemId: ITEM,
						expectedRevision: phase.mirrorRevision,
					}))
			}
		}
		if (opts.interleaving) {
			// SECOND — the missing interleaving, EXECUTED:
			//   operation proposed under allocation A
			//   -> allocation CHANGES (the model's own `select`, in the SAME response)
			//   -> actual tool admission and dispatch.
			//
			// `AgentRuntime.executeToolCalls` prepares EVERY call in a response
			// (running the `beforeTool` admission hooks) BEFORE dispatching any of
			// them, so the ordinary probe is ADMITTED under the allocation that
			// existed when the response was formed, while it is DISPATCHED after the
			// `select` has already changed ownership.
			if (!phase.setupDone) {
				if (index === 0) {
					return toolCall(`il-inspect-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({ operation: "inspect" }))
				}
				phase.setupDone = true
				return toolCall(`il-breakdown-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
					operation: "propose_breakdown",
					parentItemId: "root",
					expectedRevision: phase.mirrorRevision,
					items: [
						{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
						{ itemId: SIBLING, title: "an independent obligation", verificationCondition: SIBLING_CONDITION },
					],
				}))
			}
			if (binding.coordinator.model().activeItemId === null) {
				return toolCall(`il-select-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
					operation: "select",
					itemId: ITEM,
					expectedRevision: phase.mirrorRevision,
				}))
			}
			if (!phase.interleavingEmitted) {
				phase.interleavingEmitted = true
				// ONE response: the allocation change AND the ordinary work proposal.
				return [
					{
						type: "tool-call-delta",
						toolCallId: `il-select-sibling-${index}`,
						toolName: TASK_WORK_LEDGER_TOOL_NAME,
						inputText: JSON.stringify({
							operation: "select",
							itemId: SIBLING,
							expectedRevision: phase.mirrorRevision,
						}),
					},
					{
						type: "tool-call-delta",
						toolCallId: `il-probe-${index}`,
						toolName: PROBE_TOOL_NAME,
						inputText: JSON.stringify({ path: artifact }),
					},
					{ type: "finish", reason: "tool-calls" },
				]
			}
			return finish("interleaving observed")
		}
		// SETUP: establish the machine-checkable obligations through the REAL tool.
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
		// PRE-REFUSAL: allocate, then consume the quantum, then renew — repeatedly.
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
	})

	const observed: AgentRuntimeEvent[] = []
	const wiring = {
		observeCanonicalRuntimeEvent: (envelope: { event: AgentRuntimeEvent }) => {
			observed.push(envelope.event)
		},
	} as never

	const { AgentRuntime } = await import("@cline/agents")

	// SECOND — the ACTUAL production before-model composition, plus the relevant
	// production completion authority. No second runtime is constructed: these
	// hooks ride the SAME AgentRuntime the other cases use.
	//
	// `consumeTaskWorkLedgerSchedulingNotice` is the production authority that
	// awaits the pending round charge (`state.charge`, set by
	// `feedTaskWorkLedgerRuntimeRound`), so awaiting it at the admission
	// boundary settles any quantum expiry deterministically BETWEEN the proposal
	// and the admission decision — which is exactly the interleaving under
	// qualification. The fixture observes; it returns `undefined` from
	// `beforeTool`, so it adds and removes NO enforcement.
	const hookTrace = {
		ownerAtProposal: [] as Array<string | null>,
		admissions: [] as Array<{
			toolName: string
			ownerAtAdmission: string | null
			ownerAfterSettlement: string | null
			notice: string | null
		}>,
	}
	const interleavingHooks =
		opts.interleaving === true
			? composeTaskWorkLedgerBeforeModel({
					afterModel: async () => {
						hookTrace.ownerAtProposal.push(binding.coordinator.model().activeItemId)
						return undefined
					},
					beforeTool: async (context: { toolCall: { toolName: string } }) => {
						const ownerAtAdmission = binding.coordinator.model().activeItemId
						const notice = await consumeTaskWorkLedgerSchedulingNotice(sessionId)
						hookTrace.admissions.push({
							toolName: context.toolCall.toolName,
							ownerAtAdmission,
							ownerAfterSettlement: binding.coordinator.model().activeItemId,
							notice,
						})
						return undefined
					},
				})
			: undefined

	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool, probeTool],
		...(interleavingHooks === undefined ? {} : { hooks: interleavingHooks }),
	})

	// The REAL production event path — this is what feeds the TWL round.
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

	let drainBoundary: DrainBoundary = "not_attempted"
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		await (runtime as any).run(OBJECTIVE)
		// The run RETURNED on its own. If the scripted provider did not declare a
		// ceiling, the RUNTIME's own authority ended it.
		if (phase.stoppedBy === "not_started") phase.stoppedBy = "runtime_authority"
	} catch (error) {
		// AEC01 HARDENING — UNEXPECTED-ERROR CLASSIFICATION.
		//
		// `run()` RETURNING is the runtime's own authority ending the run; a throw
		// is not. The previous bare `catch` classified EVERY throw as
		// `runtime_authority`, masking fixture defects (a throwing probe tool, a
		// coordinator fault, a transport defect) behind a legitimate-looking
		// termination. The message is retained and every case asserts this class
		// was NOT reached.
		phase.stoppedBy = "unexpected_error"
		phase.unexpectedError = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
	} finally {
		unsubscribe()
		// Restore the production method the observation wrapper replaced.
		// biome-ignore lint/suspicious/noExplicitAny: see above
		;(coordinator as any).selectItem = originalSelectItem
	}

	// AEC01 HARDENING — ASYNCHRONOUS DRAIN BOUNDARY. The round feed is
	// fire-and-forget BY DESIGN and must stay so; the fixture settles against an
	// observable production surface and REPORTS whether it actually settled
	// instead of assuming a fixed delay was enough.
	drainBoundary = (await settleProductionRoundFeed(sessionId, binding)).settled ? "settled" : "drain_ceiling_reached"

	const committed = binding.coordinator.model()
	const item = committed.items.find((entry) => entry.itemId === ITEM)
	const runtimeObservations = getTaskWorkLedgerRuntimeObservations(sessionId)

	return {
		modelInvocations: model.requests.length,
		probeEntries: phase.probeEntries,
		ledgerToolEntries: phase.ledgerEntries,
		toolFinishedEvents: observed.filter((event) => event.type === "tool-finished").length,
		turnStartedEvents: observed.filter((event) => event.type === "turn-started").length,
		chargedRounds: item?.chargedRoundIds.length ?? 0,
		ownerlessRounds: runtimeObservations?.ownerlessRounds ?? 0,
		ownerlessRoundObservations: runtimeObservations?.ownerlessRoundObservations ?? 0,
		selectionAttempts: phase.selectionAttempts,
		committedSelections: phase.committedSelections,
		refusedSelections: phase.refusedSelections,
		renewalBudgetRefusals: phase.renewalBudgetRefusals,
		otherSelectRefusals: phase.otherSelectRefusals,
		staleProposals: phase.staleProposals,
		committedSelectionItemIds: phase.committedSelectionItemIds,
		hostContinuationAttempts: phase.hostContinuationAttempts,
		hostContinuationCommits: phase.hostContinuationCommits,
		siblingPresent: committed.items.some((entry) => entry.itemId === SIBLING),
		unexpectedError: phase.unexpectedError,
		drainBoundary,
		ownerAtProposal: hookTrace.ownerAtProposal,
		admissions: hookTrace.admissions,
		terminationAuthority: phase.stoppedBy,
		probeOwners,
		postRefusalModelInvocations: phase.refusedAtInvocation < 0 ? 0 : model.requests.length - phase.refusedAtInvocation,
		postRefusalProbeEntries: phase.probeEntries - phase.probeEntriesAtRefusal,
	}
}

/**
 * Settle the FIRE-AND-FORGET production round feed against an observable
 * production surface.
 *
 * The feed is `void Promise.resolve(feedTaskWorkLedgerRuntimeRound(...))` in
 * `canonical-event-subscription.ts` and must stay non-blocking. The fixture
 * therefore polls the surfaces the feed actually moves — the host's ownerless
 * runtime observations and the committed ledger revision / charged rounds — until
 * they stop changing for `DRAIN_QUIET_POLLS` consecutive polls, and REPORTS
 * whether it settled. A fixed delay could not distinguish "drained" from
 * "measured mid-flight".
 */
async function settleProductionRoundFeed(
	sessionId: string,
	binding: NonNullable<ReturnType<typeof getTaskWorkLedgerBinding>>,
): Promise<{ settled: boolean; polls: number }> {
	let previous = ""
	let quiet = 0
	for (let poll = 1; poll <= MAX_DRAIN_POLLS; poll += 1) {
		await new Promise((resolve) => setTimeout(resolve, DRAIN_POLL_INTERVAL_MS))
		const observations = getTaskWorkLedgerRuntimeObservations(sessionId)
		const committed = binding.coordinator.model()
		const item = committed.items.find((entry) => entry.itemId === ITEM)
		const signature = JSON.stringify({
			observations: observations?.ownerlessRoundObservations ?? null,
			rounds: observations?.ownerlessRounds ?? null,
			revision: committed.revision,
			charged: item?.chargedRoundIds.length ?? 0,
		})
		if (signature === previous) {
			quiet += 1
			if (quiet >= DRAIN_QUIET_POLLS) return { settled: true, polls: poll }
		} else {
			quiet = 0
			previous = signature
		}
	}
	return { settled: false, polls: MAX_DRAIN_POLLS }
}

describe("ACT-CLINEMM-TWL-ALLOCATION-EXECUTION-COUPLING-01 / W1", () => {
	it("Baseline B — PSR01 enabled: measures ACTUAL post-refusal model and ordinary-tool dispatch", async () => {
		const sessionId = "SESSION-AEC01-REFUSED"
		// W1.4: the accepted PSR01 admission-control policy is enabled ONLY inside
		// this isolated fixture, and restored by `afterEach`. It must be set
		// BEFORE attach(): the coordinator captures the policy at construction.
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId)

		// The refused-renewal boundary was actually reached through REAL execution,
		// and it was the SPECIFIC renewal-budget refusal — not a generic one.
		expect(m.renewalBudgetRefusals).toBeGreaterThan(0)
		expect(m.refusedSelections).toBe(m.renewalBudgetRefusals + m.otherSelectRefusals)

		// AEC01 HARDENING — Baseline B's TWO ordinary tool entries, BOTH under w2.
		expect(m.probeEntries).toBe(2)
		expect(m.postRefusalProbeEntries).toBe(2)
		expect(m.probeOwners).toEqual([SIBLING, SIBLING])
		// ... and the sibling really was allocated by a COMMITTED MODEL selection,
		// so this ownership is model-originated, not a host-owned continuation.
		expect(m.committedSelectionItemIds).toContain(SIBLING)

		// Independent cardinalities — never used as proxies for one another.
		expect(m.modelInvocations).toBeGreaterThan(0)
		expect(m.turnStartedEvents).toBeGreaterThan(0)
		expect(m.toolFinishedEvents).toBe(m.probeEntries + m.ledgerToolEntries)
		expect(m.probeEntries).toBeLessThanOrEqual(MAX_PROBE_ENTRIES)
		expect(m.modelInvocations).toBeLessThanOrEqual(MAX_MODEL_INVOCATIONS)
		// The ceiling is asserted in the SAME unit it is reported in.
		expect(m.postRefusalModelInvocations).toBe(MAX_POST_REFUSAL_INVOCATIONS)
		// Every probe entry records the allocation owner at ACTUAL DISPATCH.
		expect(m.probeOwners).toHaveLength(m.probeEntries)
		// No unexpected error was masked as a runtime-authority termination, and the
		// fire-and-forget round feed actually settled before measuring.
		expect(m.terminationAuthority).not.toBe("unexpected_error")
		expect(m.unexpectedError).toBeNull()
		expect(m.drainBoundary).toBe("settled")

		// eslint-disable-next-line no-console
		console.log(
			"[AEC01/BaselineB]",
			JSON.stringify(
				{
					modelInvocations: m.modelInvocations,
					postRefusalModelInvocations: m.postRefusalModelInvocations,
					probeEntries: m.probeEntries,
					postRefusalProbeEntries: m.postRefusalProbeEntries,
					ledgerToolEntries: m.ledgerToolEntries,
					turnStartedEvents: m.turnStartedEvents,
					chargedRounds: m.chargedRounds,
					ownerlessRounds: m.ownerlessRounds,
					ownerlessRoundObservations: m.ownerlessRoundObservations,
					selectionAttempts: m.selectionAttempts,
					committedSelections: m.committedSelections,
					refusedSelections: m.refusedSelections,
					renewalBudgetRefusals: m.renewalBudgetRefusals,
					otherSelectRefusals: m.otherSelectRefusals,
					staleProposals: m.staleProposals,
					committedSelectionItemIds: m.committedSelectionItemIds,
					hostContinuationAttempts: m.hostContinuationAttempts,
					hostContinuationCommits: m.hostContinuationCommits,
					probeOwners: m.probeOwners,
					drainBoundary: m.drainBoundary,
					terminationAuthority: m.terminationAuthority,
				},
				null,
				2,
			),
		)
	})

	it("Baseline A — PSR01 DISABLED: ordinary execution is conserved (negative control)", async () => {
		const sessionId = "SESSION-AEC01-ORDINARY"
		delete process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId)

		// No renewal refusal is possible with the policy disabled — and with the
		// refusal discriminator in place, NEITHER refusal class may appear.
		expect(m.refusedSelections).toBe(0)
		expect(m.renewalBudgetRefusals).toBe(0)
		expect(m.otherSelectRefusals).toBe(0)
		// Ordinary runtime behaviour is conserved: the runtime really executed.
		expect(m.modelInvocations).toBeGreaterThan(0)
		expect(m.ledgerToolEntries).toBeGreaterThan(0)
		expect(m.modelInvocations).toBeLessThanOrEqual(MAX_MODEL_INVOCATIONS)
		expect(m.terminationAuthority).not.toBe("unexpected_error")
		expect(m.unexpectedError).toBeNull()
		expect(m.drainBoundary).toBe("settled")

		// eslint-disable-next-line no-console
		console.log(
			"[AEC01/BaselineA]",
			JSON.stringify(
				{
					modelInvocations: m.modelInvocations,
					probeEntries: m.probeEntries,
					ledgerToolEntries: m.ledgerToolEntries,
					chargedRounds: m.chargedRounds,
					ownerlessRounds: m.ownerlessRounds,
					selectionAttempts: m.selectionAttempts,
					committedSelections: m.committedSelections,
					terminationAuthority: m.terminationAuthority,
				},
				null,
				2,
			),
		)
	})

	it("RED-A — PSR01 enabled, sibling PRESENT but never selected: ordinary work dispatched while the quantum is OWNERLESS", async () => {
		const sessionId = "SESSION-AEC01-OWNERLESS"
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId, { ownerlessProbe: true })

		// AEC01 HARDENING — the ACTUAL RED-A observations, asserted rather than
		// merely logged. Each of these was previously unasserted, so the case could
		// have drifted without failing.
		//
		// 1. the SPECIFIC renewal-budget refusal was reached (not a generic one);
		expect(m.renewalBudgetRefusals).toBeGreaterThan(0)
		expect(m.refusedSelections).toBe(m.renewalBudgetRefusals + m.otherSelectRefusals)
		// 2. the model was STILL invoked after that refusal;
		expect(m.postRefusalModelInvocations).toBeGreaterThan(0)
		expect(m.postRefusalModelInvocations).toBe(MAX_POST_REFUSAL_INVOCATIONS)
		// 3. TWO ordinary engineering tool entries actually dispatched;
		expect(m.probeEntries).toBe(2)
		expect(m.postRefusalProbeEntries).toBe(2)
		expect(m.probeOwners).toHaveLength(m.probeEntries)
		// 4. BOTH entries had NO allocation owner at ACTUAL DISPATCH;
		expect(m.probeOwners).toEqual([null, null])
		// 5. the FIXTURE terminated the run — not the runtime, and not an error.
		expect(m.terminationAuthority).toBe("fixture_ceiling")
		expect(m.unexpectedError).toBeNull()
		expect(m.drainBoundary).toBe("settled")

		// The sibling EXISTS but was never selected: that is what keeps the quantum
		// ownerless, and it is the ONLY behavioural difference from Baseline B.
		expect(m.siblingPresent).toBe(true)
		expect(m.committedSelectionItemIds).not.toContain(SIBLING)

		// eslint-disable-next-line no-console
		console.log(
			"[AEC01/RED-A]",
			JSON.stringify(
				{
					modelInvocations: m.modelInvocations,
					postRefusalModelInvocations: m.postRefusalModelInvocations,
					probeEntries: m.probeEntries,
					postRefusalProbeEntries: m.postRefusalProbeEntries,
					ledgerToolEntries: m.ledgerToolEntries,
					chargedRounds: m.chargedRounds,
					ownerlessRounds: m.ownerlessRounds,
					selectionAttempts: m.selectionAttempts,
					committedSelections: m.committedSelections,
					refusedSelections: m.refusedSelections,
					renewalBudgetRefusals: m.renewalBudgetRefusals,
					otherSelectRefusals: m.otherSelectRefusals,
					staleProposals: m.staleProposals,
					committedSelectionItemIds: m.committedSelectionItemIds,
					hostContinuationAttempts: m.hostContinuationAttempts,
					hostContinuationCommits: m.hostContinuationCommits,
					siblingPresent: m.siblingPresent,
					probeOwners: m.probeOwners,
					drainBoundary: m.drainBoundary,
					terminationAuthority: m.terminationAuthority,
				},
				null,
				2,
			),
		)
	})

	it("SECOND — interleaving: proposed under allocation A, allocation changes, then admission and dispatch", async () => {
		const sessionId = "SESSION-AEC01-INTERLEAVING"
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const m = await drive(sessionId, { interleaving: true })

		// The interleaving actually executed: ONE response carried both the
		// allocation change and the ordinary work proposal, and the ordinary work
		// really dispatched.
		expect(m.probeEntries).toBe(1)
		expect(m.terminationAuthority).not.toBe("unexpected_error")
		expect(m.unexpectedError).toBeNull()
		expect(m.drainBoundary).toBe("settled")
		// The allocation really CHANGED: the sibling was committed by the model.
		expect(m.committedSelectionItemIds).toContain(SIBLING)

		// SECOND — the QUALIFIED EXECUTION BOUNDARY.
		//
		// The response was formed while allocation A (w1) owned the quantum, and
		// that is the owner the admission boundary saw.
		expect(m.ownerAtProposal).toContain(ITEM)
		const probeAdmission = m.admissions.find((entry) => entry.toolName === PROBE_TOOL_NAME)
		expect(probeAdmission).toBeDefined()
		// The operation WAS ALREADY ADMITTED before the allocation changed, and it
		// was admitted under allocation A. The production completion authority
		// settled nothing new at that boundary (no expiry notice).
		expect(probeAdmission?.ownerAtAdmission).toBe(ITEM)
		expect(probeAdmission?.ownerAfterSettlement).toBe(ITEM)
		expect(probeAdmission?.notice).toBeNull()
		// ... but it DISPATCHED under the allocation the model's own `select`
		// committed in the SAME response. Admission identity and dispatch ownership
		// are therefore SPLIT: `executeToolCalls` prepares every call in a response
		// before dispatching any of them, so `beforeTool` decides under the
		// pre-change owner and cannot observe the post-change one.
		expect(m.probeOwners).toEqual([SIBLING])

		// eslint-disable-next-line no-console
		console.log(
			"[AEC01/Interleaving]",
			JSON.stringify(
				{
					ownerAtProposal: m.ownerAtProposal,
					admissions: m.admissions,
					probeOwners: m.probeOwners,
					committedSelectionItemIds: m.committedSelectionItemIds,
					probeEntries: m.probeEntries,
					modelInvocations: m.modelInvocations,
					terminationAuthority: m.terminationAuthority,
				},
				null,
				2,
			),
		)
	})
})
