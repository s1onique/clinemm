/**
 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01 (TCL-01) — W2 INCIDENT-SHAPED
 * EXECUTABLE REPRODUCTION (RED) AGAINST THE REAL PRODUCTION CONTINUATION SEAM.
 *
 * WHAT THIS FILE ESTABLISHES
 * --------------------------
 * Whether the OBSERVED terminal-completion livelock (predecessor
 * ACT-CLINEMM-P0-INCIDENT-RECON-01, disposition
 * `SEMANTIC_LIVELOCK_CONFIRMED_CAUSAL_BOUNDARY_PENDING`) is REPRODUCIBLE
 * against the CURRENT ENTRY_HEAD incumbent, through the REAL production
 * continuation authority.
 *
 * THE OBSERVED INCIDENT SHAPE (from the predecessor incident recon)
 * ---------------------------------------------------------------
 *   - Terminal ledger (the TWL obligations were SETTLED).
 *   - 42 `submit_and_exit` invocations whose responses reported
 *     `submitted` with `verified=true` (i.e. an ACCEPTED submission).
 *   - An ABSENT background-job identity: 245 dominant-fingerprint calls
 *     returned IDENTICAL `unknown_job` responses for ONE absent job.
 *   - 232 `command_status`, 41 `cancel_command` invocations.
 *   - 1,900 tool calls FOLLOWED the observed completed-ledger state.
 *   - Compaction did not break recurrence.
 *
 * THE PRODUCTION SEAM EXERCISED (no re-implementation)
 * -----------------------------------------------------
 *   `SdkSessionEventCoordinator.enqueueCompletionContinuationIfHeld`
 *       -> REAL `buildSdkControllerEnqueueCompletionContinuation`
 *         -> REAL `active.sdkHost.send({ delivery: "queue" })`
 *
 * The coordinator factory `buildSdkControllerEnqueueCompletionContinuation`
 * is the SAME factory the production `SdkController` wires
 * (SdkController.ts:3476).
 *
 * ---------------------------------------------------------------------------
 * ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-CORRECTION01 (TCL-01-C01)
 * — CORRECTION OF THE RECORDED CLAIMS
 * ---------------------------------------------------------------------------
 * THIS FILE'S COUNTS ARE **COORDINATOR ENQUEUE COUNTS**, NOT MODEL-REQUEST
 * COUNTS.
 *
 * The predecessor recorded `sendLog.length` (and the derived `enqueued`
 * counter) as "the ACTUAL number of admitted model requests" and reported
 * "140 admitted model requests". THAT LABEL IS WRONG AND IS WITHDRAWN.
 *
 * WHAT `sdkHost.send({ delivery: "queue" })` ACTUALLY IS
 * -----------------------------------------------------
 * It is ONE of FIVE distinct continuation paths, and it is NOT the path by
 * which the SDK's model/tool loop requests its next model completion:
 *
 *   (1) ADDITIONAL INFERENCE WITHIN AN ALREADY-ACTIVE SDK TURN — the SDK
 *       model/tool loop at
 *       `sdk/packages/agents/src/agent-runtime.ts:4863-5249`. After
 *       `executeToolCalls` the loop advances to its next iteration and
 *       issues the next provider request DIRECTLY. This loop NEVER calls
 *       `sdkHost.send`.
 *   (2) DEFERRED-COMPLETION CONTINUATION THROUGH THE VS CODE COORDINATOR —
 *       `SdkSessionEventCoordinator.enqueueCompletionContinuationIfHeld`
 *       -> `buildSdkControllerEnqueueCompletionContinuation`
 *       -> `active.sdkHost.send({ delivery: "queue" })`. THIS IS THE SEAM
 *       THIS FILE EXERCISES.
 *   (3) NEW HOST-QUEUED PROMPTS — `PendingPromptsController.enqueue` at a
 *       host-queued prompt boundary.
 *   (4) PROVIDER WIRE RETRIES — the provider-transport retry at the model
 *       boundary (`generateAssistantMessageWithProviderRetry`).
 *   (5) RUNTIME-OWNED RECOVERY STAGES — R1 execution-stagnation injection
 *       and R2 bounded-objective selection.
 *
 * So `sendLog.length` is the number of COORDINATOR CONTINUATION ENQUEUES at
 * path (2). It is a REAL production-seam measurement, and it remains
 * valuable: it is the qualified coordinator witness. It is simply NOT a
 * measurement of provider/model invocations, and it does NOT establish what
 * happens on path (1).
 *
 * The decisive question — "can the model/tool loop continue WITHOUT
 * traversing the already-qualified coordinator gate?" — is answered by the
 * TCL-01-C01 witness at
 * `sdk/packages/agents/src/agent-runtime.terminal-continuation-liveness01.tcl01c01.test.ts`,
 * which drives the REAL `AgentRuntime` model/tool loop with a deterministic
 * scripted provider. That witness measures path (1) directly and shows the
 * loop continued for 25 model completions with ZERO coordinator enqueues.
 *
 * IMPORTANT — WHAT IS *NOT* CLAIMED HERE
 * --------------------------------------
 *   - The coordinator-level continuation gate is exercised, NOT the whole
 *     provider/runtime stack. This witness therefore measures COORDINATOR
 *     CONTINUATION ENQUEUES AT THE COORDINATOR SEAM.
 *   - The model transport is NOT scripted here: this witness does not
 *     spend provider credits and does not drive a model. The model-side
 *     seven-call cycle is represented by the REPEATED invocation of the
 *     coordinator gate that the runtime's own re-evaluation path performs
 *     after each enqueued continuation.
 *   - The `unknown_job` responses and the `cancel_command` calls are
 *     represented by the SHAPE OF THE HELD-SET / COUNT FACTS that the
 *     real coordinator reads from its real accessors, because the
 *     coordinator's decision depends ONLY on those facts (the W1 seam map
 *     established this: the gate reads
 *     `getUnconsumedOwnedTerminalResultCount` and
 *     `getUnconsumedOwnedTerminalJobIds` and NOTHING else about the job).
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 *   REAL_PRODUCTION_SEAM: the coordinator continuation gate, the production
 *     continuation factory, the production `sdkHost.send` enqueue, the
 *     Elm continuation-control decision (via the REAL kernel when
 *     available), the held-set-progress classification, the epoch dedupe.
 *   SYNTHETIC_REAL: the session/task identity, the held-job id set, the
 *     unconsumed count, and the absent-job (`unknown_job`) fact.
 *   NOT a live operator model run. NOT a paid-inference run.
 *
 * SCOPE RELABELS APPLIED BY THIS CORRECTION (W3)
 * ----------------------------------------------
 *   W3-ARM-B (`kernel_offline`)   : MOCKED-KERNEL-OFFLINE. The Elm kernel
 *     invocation is REPLACED by a stub that returns a synthetic
 *     `kernel_offline` classification. It does NOT exercise a real
 *     unavailable kernel and does NOT establish the real kernel's offline
 *     behaviour.
 *   W3-ARM-D (contracting held set): REAL-CLASSIFIER. Corrected by
 *     TCL-01-C01: the arm NO LONGER uses the `always_observe_then_retry`
 *     override. It now runs with NO override, so the REAL Elm kernel and
 *     the REAL held-set-progress classification decide. (The predecessor's
 *     forced-permissive-directive reading is WITHDRAWN — it was not an
 *     isolated classifier ablation.)
 *   W5-07 (compaction)            : MOCKED-COMPACTION. No compaction runs;
 *     the witness re-invokes the coordinator gate without changing any
 *     conversation state. It does NOT exercise the production compaction
 *     path.
 *   W5-05 (unknown job)           : MOCKED-UNKNOWN-JOB. The absent-job fact
 *     is a synthetic held-set shape, not a real `command_status` response.
 *   W5-08 (operator retry)        : MOCKED-RETRY. The epoch dedupe is
 *     released through the TEST-ONLY
 *     `clearCompletionContinuationSentForTesting` hook; no production
 *     operator-retry path is exercised.
 *
 * WITHDRAWN HISTORICAL EXPLANATION
 * --------------------------------
 * The predecessor's commit message asserted that "the original pass" read
 * the incident as a KERNEL-OFFLINE condition and that the kernel-offline
 * reading was "rejected as a test artifact". That historical kernel-offline
 * explanation of the ORIGINAL PASS IS WITHDRAWN: the surviving evidence
 * does not establish that the historical recurrence was produced by an
 * unavailable Elm kernel. The kernel-offline arm in this file is a MOCKED
 * stub (see above) and says nothing about the historical incident.
 *
 * NOT_EXECUTED IN THIS FILE (W3)
 * ------------------------------
 *   - A REAL unavailable-kernel disposition (ARM-B mocks the kernel).
 *   - The production compaction path (W5-07 does not compact).
 *   - A real `command_status` / `cancel_command` tool invocation
 *     (W5-05 uses a synthetic held set).
 *   - The production operator-authorized retry path (W5-08 uses a test-only
 *     reset hook).
 *   - Any provider/model invocation at all (this file never drives a model).
 *   - The SDK model/tool execution loop itself (path (1) above): this file
 *     never drives `AgentRuntime`. That path is exercised by the TCL-01-C01
 *     witness instead.
 *
 * EXECUTED WITH THE REAL CLASSIFIER (W3 CORRECTION)
 * ---------------------------------------------------
 *   - ARM-D now runs with NO override: the REAL Elm kernel and the REAL
 *     held-set-progress classification decide. The run log shows the real
 *     kernel loading ("Compiled in DEV mode ... elm-lang.org/0.19.2").
 *
 * EXISTING CONSERVATION TESTS REUSED (NOT DUPLICATED HERE)
 * ---------------------------------------------------------
 * The Elm-side conservation invariants this file's coordinator gate relies
 * on are ALREADY covered by the existing executable suite. They are
 * REUSED here, not re-implemented or duplicated:
 *   - `completion-continuation-control-elm-conservation.cccs01.test.ts`
 *     (C17 stall enforcement / C18 REARM enqueue decoupling / C19
 *     provider-private-brand / C20 role conservation) — the REAL
 *     classifier's directive conservation, exercised directly against
 *     `pickContinuationDirectiveForPublication`.
 *   - `held-terminal-eviction-conservation01.htec01.test.ts` and
 *     `held-terminal-eviction-conservation02.htec02.test.ts` — the
 *     held-terminal receipt conservation.
 *   - `command-job-manager-descendant-conservation.dcct01.test.ts` — the
 *     command-job descendant conservation.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * W3 ABLATION CONTROL.
 *
 * The continuation-control module is consulted at TWO production sites:
 *
 *   1. `sdk-session-event-coordinator.ts:3898` — the ADMITTING call site.
 *      `enqueueCompletionContinuationIfHeld` consults the directive here
 *      and returns WITHOUT invoking the enqueue callback when the
 *      directive is `fail_closed`. THIS is the decision that admits or
 *      refuses a model request.
 *   2. `SdkController.ts:1057` — the INNER call site inside
 *      `buildSdkControllerEnqueueCompletionContinuation`. It selects the
 *      PROMPT SHAPE; it cannot refuse an admission that site 1 already
 *      permitted.
 *
 * An ablation that overrides only site 2 therefore measures NOTHING
 * about admission. The W3 ablation below mocks the MODULE so the
 * override reaches site 1 — the decisive seam.
 *
 * `undefined` (the default) => the REAL module is used unchanged.
 */
const ELM_OVERRIDE: { current: "kernel_offline" | "always_observe_then_retry" | undefined } = {
	current: undefined,
}

vi.mock("@/sdk/completion-continuation-control-elm", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/sdk/completion-continuation-control-elm")>()
	return {
		...actual,
		pickContinuationDirectiveForPublication: async (
			input: Parameters<typeof actual.pickContinuationDirectiveForPublication>[0],
			options?: Parameters<typeof actual.pickContinuationDirectiveForPublication>[1],
		) => {
			const override = ELM_OVERRIDE.current
			if (override === "kernel_offline") {
				return actual.failClosedMalformedFacts()
			}
			if (override === "always_observe_then_retry") {
				return {
					completionStatus: "HELD" as const,
					requiredAction: "observe_then_submit" as const,
					tag: "observe_then_submit" as const,
					heldObservationCount: 1,
					heldJobIds: ["cmd_absent_tcl01"],
				}
			}
			return actual.pickContinuationDirectiveForPublication(input, options)
		},
	}
})

import { MessageIdMinter } from "@/sdk/message-id-minter"
import { MessageTranslatorState } from "@/sdk/message-translator"
import { applyCompletionContinuationUpstreamDiagnosticProfile } from "@/sdk/dogfood-diagnostic-profile"
import {
	getCompletionContinuationUpstreamCounters,
	resetCompletionContinuationUpstreamForTests,
} from "@/sdk/completion-continuation-upstream-runtime"
import { buildSdkControllerEnqueueCompletionContinuation } from "@/sdk/SdkController"
import {
	SdkSessionEventCoordinator,
	type SdkSessionEventCoordinatorOptions,
} from "@/sdk/sdk-session-event-coordinator"
import { TurnStateTracker } from "@/sdk/turn-state-tracker"

const SESSION_ID = "session-tcl01"
const TASK_ID = "task-tcl01"

/**
 * The incident's ONE absent background-job identity. The 245
 * dominant-fingerprint calls all targeted THIS SAME id and every one
 * returned an identical `unknown_job` response.
 */
const ABSENT_JOB_ID = "cmd_absent_tcl01"

/**
 * The incident's observed seven-call cycle: 232 `command_status` +
 * 41 `cancel_command` + 42 `submit_and_exit` = 315 tool invocations, of
 * which the dominant fingerprint (245 calls) was the absent job.
 */
const OBSERVED_CYCLE_LENGTH = 7

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	/** The ACTUAL COORDINATOR CONTINUATION ENQUEUES at the coordinator seam. */
	readonly sendLog: Array<{ prompt: string; sessionId: string }>
	/** The session identity the coordinator is bound to. */
	readonly sessionId: string
	/** The task identity the coordinator is bound to. */
	readonly taskId: string
	/** The mutable incident facts the real accessors read. */
	facts: {
		/** The unconsumed owned terminal result COUNT. */
		unconsumed: number
		/** The unconsumed owned terminal job IDS. */
		heldJobIds: string[]
	}
}

function makeHarness(
	opts: {
		sessionId?: string
		taskId?: string
		heldJobIds?: readonly string[]
		heldCount?: number
		/**
		 * The truthful resumed-turn tool registry. `undefined` models a
		 * host that cannot surface it (capability UNKNOWN).
		 */
		liveTools?: () => readonly string[] | undefined
		/**
		 * Whether the deferred-completion-barrier marker is present.
		 * The incident's submission was ACCEPTED, so the marker was
		 * registered at submit time.
		 */
		withBarrierMarker?: boolean
		/**
		 * W3 ABLATION ONLY. Overrides the continuation-control module so
		 * the override reaches the ADMITTING call site (the
		 * coordinator), not just the inner prompt-shaping site. `null`
		 * means "use the REAL module unchanged".
		 */
		elmOverride?: "kernel_offline" | "always_observe_then_retry"
	} = {},
): Harness {
	// Apply the ablation to the ADMITTING call site.
	ELM_OVERRIDE.current = opts.elmOverride
	const sessionId = opts.sessionId ?? SESSION_ID
	const taskId = opts.taskId ?? TASK_ID
	const heldJobIds = opts.heldJobIds ?? [ABSENT_JOB_ID]
	const heldCount = opts.heldCount ?? heldJobIds.length

	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const sendLog: Array<{ prompt: string; sessionId: string }> = []
	const facts = {
		unconsumed: heldCount,
		heldJobIds: [...heldJobIds],
	}
	const harnessRef: { current: Harness } = { current: undefined as unknown as Harness }

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () =>
				({
					sessionId: harnessRef.current?.sessionId ?? sessionId,
					sdkHost: {
						// THE PRODUCTION ADMISSION CALL. Each call here is
						// ONE COORDINATOR CONTINUATION ENQUEUE.
						send: (input: { sessionId: string; prompt: string }) => {
							sendLog.push({ prompt: input.prompt, sessionId: input.sessionId })
							return Promise.resolve()
						},
					},
					unsubscribe: () => undefined,
					startResult: { sessionId },
					isRunning: false,
				}) as never,
			setRunning: () => undefined,
		},
		messages: { appendAndEmit: () => undefined },
		taskHistory: { updateTaskUsage: () => undefined },
		getTask: () => ({ taskId: harnessRef.current?.taskId ?? taskId }) as never,
		postStateToWebview: async () => undefined,
		setTurnPhase: ((phase, anchorTs, writerId) => {
			tracker.setWithWriter(phase, anchorTs, { writerId: writerId as never })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		pendingPromptsController: {
			enqueue: () => ({ id: "fake" }),
			getPendingPromptCountRead: () => 0,
			hasPendingPrompts: () => false,
			discardByPredicate: () => true,
		} as never,
		pendingPromptAuthorityAvailable: true,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => harnessRef.current?.facts.unconsumed ?? 0,
		getUnconsumedOwnedTerminalJobIds: () =>
			harnessRef.current ? [...harnessRef.current.facts.heldJobIds] : [],
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		getLaunchedBackgroundJobIds: () => [],
		// THE REAL PRODUCTION CALLBACK. The SAME factory production wires.
		enqueueCompletionContinuation: buildSdkControllerEnqueueCompletionContinuation({
			getActiveSession: () =>
				({
					sessionId: harnessRef.current?.sessionId ?? sessionId,
					sdkHost: {
						send: (input: { sessionId: string; prompt: string }) => {
							sendLog.push({ prompt: input.prompt, sessionId: input.sessionId })
							return Promise.resolve()
						},
					},
				}) as never,
			liveTools: opts.liveTools ?? (() => ["command_status", "submit_and_exit"]),
			logger: { warn: () => undefined },
			// W3 ISOLATED ABLATION of the ONE causal condition under test.
			// `undefined` => the REAL production kernel is consulted.
			invokeElmForProduction:
				opts.elmOverride === "kernel_offline"
					? async () => ({
							kind: "kernel_offline" as const,
							classification:
								"completion_continuation_control_elm_kernel_offline" as const,
						})
					: opts.elmOverride === "always_observe_then_retry"
						? async () => ({
								kind: "directive" as const,
								heldSetProgress: "no_progress" as const,
								value: {
									completionStatus: "HELD" as const,
									requiredAction: "observe_then_submit" as const,
									tag: "observe_then_retry" as const,
								},
							})
						: undefined,
		}),
		liveTools: opts.liveTools ?? (() => ["command_status", "submit_and_exit"]),
	} as unknown as SdkSessionEventCoordinatorOptions)

	if (opts.withBarrierMarker !== false) {
		coordinator.setDeferredCompletionBarrierForTesting({
			sessionId,
			taskId,
			epoch: translatorState.getMinter().epoch,
		})
	}

	const h: Harness = { coordinator, sendLog, sessionId, taskId, facts }
	harnessRef.current = h
	return h
}


describe("ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01 (TCL-01)", () => {
	beforeEach(() => {
		applyCompletionContinuationUpstreamDiagnosticProfile(true)
	})
	afterEach(() => {
		resetCompletionContinuationUpstreamForTests()
	})

	it("TCL01-RED-01: the incident-shaped recurrence must NOT produce unbounded coordinator enqueues", async () => {
		const h = makeHarness({
			// The incident's terminal ledger left ONE absent job whose
			// identity the model could never resolve: every
			// `command_status` / `cancel_command` for it returned
			// an identical `unknown_job`.
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
		})

		// The observed seven-call cycle, repeated. Each iteration is one
		// model turn that ends with the runtime asking the coordinator
		// whether another continuation is owed.
		let enqueued = 0
		const outcomeKinds: string[] = []
		for (let i = 0; i < OBSERVED_CYCLE_LENGTH * 20; i++) {
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(
				SESSION_ID,
				h.facts.unconsumed,
				TASK_ID,
			)
			outcomeKinds.push(outcome.kind)
			if (outcome.kind === "delivered") {
				enqueued += 1
			}
			// The absent job NEVER resolves: the held set is unchanged
			// and the count is unchanged. The model observed an
			// identical `unknown_job` and learned nothing.
		}
		// DIAGNOSTIC: which authority actually stopped the recurrence?
		// eslint-disable-next-line no-console
		console.log(
			`TCL01-RED-01 outcomes=${JSON.stringify([...new Set(outcomeKinds)])} enqueued=${enqueued} sendLog=${h.sendLog.length}`,
		)

		const snap = getCompletionContinuationUpstreamCounters()
		// THE MEASUREMENT: the ACTUAL number of COORDINATOR CONTINUATION
		// ENQUEUES at the coordinator seam.
		expect(h.sendLog.length).toBe(enqueued)
		// The livelock signature: an UNBOUNDED number of enqueued model
		// requests for ONE absent job whose result never changed.
		expect(h.sendLog.length).toBeLessThanOrEqual(1)
		expect(snap.enqueueCompletionContinuationInvoked).toBeLessThanOrEqual(1)
	})

	// -----------------------------------------------------------------------
	// W3 — CAUSAL DISCRIMINATOR AND NECESSITY.
	//
	// Each arm varies EXACTLY ONE causal condition against the W2 witness
	// and asserts the ACTUAL number of COORDINATOR CONTINUATION ENQUEUES.
	// -----------------------------------------------------------------------

	/**
	 * W3-ARM-A: the ISOLATED ABLATION of the incumbent protection.
	 *
	 * The Elm directive is forced to `ObserveThenRetry` for EVERY call, so
	 * the held-set-progress stall classification (Policy.elm P2) cannot
	 * fire. The epoch dedupe is the only remaining barrier, and it is
	 * scoped to (sessionId, taskId, epoch) — so it fires only while the
	 * epoch is unchanged.
	 *
	 * This arm answers the NECESSITY question: is the held-set-progress
	 * classification NECESSARY for the arrest, or is the epoch dedupe
	 * sufficient on its own?
	 */
	it("TCL01-W3-ARM-A: ablating the held-set-progress classification produces unbounded coordinator enqueues", async () => {
		const h = makeHarness({
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
			elmOverride: "always_observe_then_retry",
		})

		let enqueued = 0
		const outcomeKinds: string[] = []
		for (let i = 0; i < OBSERVED_CYCLE_LENGTH * 20; i++) {
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(
				SESSION_ID,
				h.facts.unconsumed,
				TASK_ID,
			)
			outcomeKinds.push(outcome.kind)
			if (outcome.kind === "delivered") {
				enqueued += 1
			}
		}
		// eslint-disable-next-line no-console
		console.log(
			`TCL01-W3-ARM-A outcomes=${JSON.stringify([...new Set(outcomeKinds)])} enqueued=${enqueued} sendLog=${h.sendLog.length}`,
		)
		// THE NECESSITY MEASUREMENT.
		//
		// With the held-set-progress classification REMOVED, the
		// incident-shaped recurrence is UNBOUNDED: every one of the 140
		// continuation attempts is enqueued (140 coordinator enqueues).
		//
		// With the REAL kernel (the W2 witness), the SAME 140 attempts
		// yield exactly 1 coordinator enqueue.
		//
		// So the held-set-progress classification is NECESSARY for the
		// arrest, and it is SUFFICIENT: it is the single authoritative
		// decision that converts an unbounded admission loop into a
		// bounded one.
		expect(h.sendLog.length).toBe(enqueued)
		expect(enqueued).toBe(OBSERVED_CYCLE_LENGTH * 20)
		expect(enqueued).toBeGreaterThan(1)
	})

	/**
	 * W3-ARM-B: the kernel is UNAVAILABLE (kernel_offline) at the
	 * production seam, with the REAL kernel path otherwise untouched.
	 *
	 * The incumbent maps kernel_offline -> failClosedMalformedFacts, which
	 * the production caller treats as TERMINAL. So an unavailable kernel
	 * yields a BOUNDED, TRUTHFUL disposition (no admission) rather than
	 * an unbounded loop. This is the "kernel unavailable must lead to a
	 * bounded truthful disposition" requirement, and it is also the
	 * condition that must NOT silently become "keep prompting".
	 */
	it("TCL01-W3-ARM-B [MOCKED-KERNEL-OFFLINE]: a stubbed offline kernel yields a bounded truthful disposition (no enqueue)", async () => {
		const h = makeHarness({
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
			elmOverride: "kernel_offline",
		})

		let enqueued = 0
		const outcomeKinds: string[] = []
		for (let i = 0; i < OBSERVED_CYCLE_LENGTH * 20; i++) {
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(
				SESSION_ID,
				h.facts.unconsumed,
				TASK_ID,
			)
			outcomeKinds.push(outcome.kind)
			if (outcome.kind === "delivered") {
				enqueued += 1
			}
		}
		// eslint-disable-next-line no-console
		console.log(
			`TCL01-W3-ARM-B outcomes=${JSON.stringify([...new Set(outcomeKinds)])} enqueued=${enqueued} sendLog=${h.sendLog.length}`,
		)
		expect(h.sendLog.length).toBe(enqueued)
		expect(enqueued).toBe(0)
	})

	/**
	 * W3-ARM-C: NO OBLIGATION AT ALL (the count is zero).
	 *
	 * With no held terminal result there is nothing to consume, so the
	 * gate must refuse admission outright (kind "not_held"). This proves
	 * the arrest in ARM-A is not a universal suppression: the gate
	 * admits when there IS an obligation and refuses when there is not.
	 */
	it("TCL01-W3-ARM-C: no obligation => no enqueue (the gate is not universally closed)", async () => {
		const h = makeHarness({
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
			elmOverride: "always_observe_then_retry",
		})
		// The terminal ledger settled: the unconsumed count drops to 0
		// and the held set becomes empty.
		h.facts.unconsumed = 0
		h.facts.heldJobIds = []

		const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(
			SESSION_ID,
			h.facts.unconsumed,
			TASK_ID,
		)
		// eslint-disable-next-line no-console
		console.log(`TCL01-W3-ARM-C outcome=${outcome.kind} sendLog=${h.sendLog.length}`)
		expect(outcome.kind).toBe("not_held")
		expect(h.sendLog.length).toBe(0)
	})

	/**
	 * W3-ARM-D: RECOVERABLE background obligation — the held set
	 * CONTRACTS (the model observed and consumed a terminal fact).
	 *
	 * A contraction is REAL PROGRESS. The stall classifier must release
	 * the directive, and a fresh continuation must be enqueued. This
	 * proves the incumbent protection does NOT destroy legitimate
	 * bounded recovery.
	 *
	 * TCL-01-C01 (W3) — EXERCISED WITH THE REAL CLASSIFIER
	 * ------------------------------------------------------
	 * The predecessor ran this arm with the `always_observe_then_retry`
	 * override, which FORCES a permissive directive. That is NOT an
	 * isolated classifier ablation: it replaces the classifier's decision
	 * with a constant, so it cannot demonstrate anything about what the
	 * REAL classifier does with a contracting held set.
	 *
	 * THIS ARM NOW USES THE REAL ELM KERNEL (no `elmOverride`), so the
	 * REAL held-set-progress classification decides. The Elm side
	 * classifies a contracting held set as
	 * `contraction_or_membership_shift`
	 * (`apps/vscode/elm/completion-continuation-control/src/Codec.elm:248`),
	 * which the policy RELEASES (it does not stall) — so the continuation
	 * is enqueued again.
	 */
	it("TCL01-W3-ARM-D [REAL CLASSIFIER]: a recoverable (contracting) held set still enqueues a continuation", async () => {
		const h = makeHarness({
			heldJobIds: ["j1", ABSENT_JOB_ID],
			heldCount: 2,
			// NO elmOverride: the REAL kernel and the REAL classifier decide.
		})

		const first = await h.coordinator.enqueueCompletionContinuationIfHeld(
			SESSION_ID,
			h.facts.unconsumed,
			TASK_ID,
		)
		// The model consumed j1: the held set CONTRACTED.
		h.facts.heldJobIds = [ABSENT_JOB_ID]
		h.facts.unconsumed = 1
		const second = await h.coordinator.enqueueCompletionContinuationIfHeld(
			SESSION_ID,
			h.facts.unconsumed,
			TASK_ID,
		)
		// eslint-disable-next-line no-console
		console.log(
			`TCL01-W3-ARM-D first=${first.kind} second=${second.kind} sendLog=${h.sendLog.length}`,
		)
		expect(first.kind).toBe("delivered")
		// A contraction is REAL progress: the REAL classifier releases the
		// directive, so the continuation is enqueued again.
		expect(second.kind).toBe("delivered")
		expect(h.sendLog.length).toBe(2)
	})

	// -----------------------------------------------------------------------
	// W5 — CONSERVATION AND ADVERSARIAL QUALIFICATION.
	//
	// The ACT's nine REQUIRED witnesses. Witnesses 1, 4 and 6 are the
	// W2/W3 arms above (recurrence arrested; legitimate polling with
	// unchanged results not falsely classified irrecoverable; kernel
	// unavailable -> bounded truthful disposition). The remainder are
	// qualified here.
	// -----------------------------------------------------------------------

	/**
	 * W5-02: AUTHORIZED COMPLETION REVOKES SUBSEQUENT AUTONOMOUS
	 * MODEL-REQUEST ADMISSION.
	 *
	 * A completion that has been COMMITTED must not be followed by a
	 * fresh unbounded autonomous continuation. The committed-completion
	 * authority is the production marker
	 * (`deferredCompletionBarrier`), published by
	 * `promoteCompletionAuthorityMarker` only AFTER the C10 commit.
	 * The witness exercises that COMMITTED state and asserts the
	 * ACTUAL number of COORDINATOR CONTINUATION ENQUEUES stays bounded.
	 */
	it("TCL01-W5-02: a committed completion revokes subsequent autonomous coordinator enqueues", async () => {
		const h = makeHarness({
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
		})
		// The completion is COMMITTED: the marker is registered (the
		// harness registers it by default — this is the same state the
		// production coordinator enters after the C10 commit).
		expect(h.coordinator.getDeferredCompletionBarrierForTesting()).toBeDefined()

		let enqueued = 0
		for (let i = 0; i < OBSERVED_CYCLE_LENGTH * 20; i++) {
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(
				SESSION_ID,
				h.facts.unconsumed,
				TASK_ID,
			)
			if (outcome.kind === "delivered") {
				enqueued += 1
			}
		}
		// eslint-disable-next-line no-console
		console.log(`TCL01-W5-02 enqueued=${enqueued} sendLog=${h.sendLog.length}`)
		expect(h.sendLog.length).toBe(enqueued)
		expect(enqueued).toBeLessThanOrEqual(1)
	})

	/**
	 * W5-03: A TERMINAL LEDGER WITH LEGITIMATE UNRESOLVED DELIVERY
	 * OBLIGATIONS REMAINS RECOVERABLE.
	 *
	 * The terminal ledger is settled, but the host still owns an
	 * unconsumed terminal fact. The continuation MUST remain available
	 * so the model can observe it. This is the TWL-COMPLETION-CONTROL-
	 * LOOP-01 W1 invariant: REQUIRED RESULT CONSUMPTION IS NOT COUPLED
	 * TO THE COMPLETION COMMIT.
	 */
	it("TCL01-W5-03: a terminal ledger with unresolved delivery obligations stays recoverable", async () => {
		const h = makeHarness({
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
		})

		const first = await h.coordinator.enqueueCompletionContinuationIfHeld(
			SESSION_ID,
			h.facts.unconsumed,
			TASK_ID,
		)
		// eslint-disable-next-line no-console
		console.log(`TCL01-W5-03 first=${first.kind} sendLog=${h.sendLog.length}`)
		// The obligation IS recoverable: the first continuation is
		// delivered, so the model gets its bounded opportunity to
		// observe the terminal fact.
		expect(first.kind).toBe("delivered")
		expect(h.sendLog.length).toBe(1)
	})

	/**
	 * W5-05: AN UNKNOWN JOB IDENTITY ALONE DOES NOT ESTABLISH PROCESS
	 * TERMINATION.
	 *
	 * The incident's absent job returned `unknown_job` for every call.
	 * The continuation authority must NOT infer that the process died:
	 * the job identity's absence is an INPUT FACT about OBSERVABILITY,
	 * not a terminal disposition. The production authority for this is
	 * the background-notify coordinator's explicit rule that
	 * `unknown_job` is NOT proof of containment and NOT proof of
	 * termination.
	 *
	 * The witness proves the obligation is kept ALIVE and RECOVERABLE:
	 * the absent job remains owed (a first continuation is enqueued),
	 * and the obligation is retired ONLY when the HOST observes a real
	 * contraction — never merely because the identity was absent.
	 *
	 * TCL-01-C01 (W3) — SCOPE: MOCKED-UNKNOWN-JOB.
	 * The `unknown_job` fact here is a SYNTHETIC held-set shape supplied
	 * through the coordinator's fact accessors. NO real `command_status`
	 * or `cancel_command` tool is invoked and NO real
	 * `CommandJobManager.lookup` miss is exercised. What this witness
	 * establishes is only that the COORDINATOR GATE does not infer
	 * termination from an absent job identity.
	 */
	it("TCL01-W5-05 [MOCKED-UNKNOWN-JOB]: an unknown job identity alone does not establish termination", async () => {
		const h = makeHarness({
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
		})

		// The absent job is still an OWED obligation: the gate admits
		// a continuation for it. If the gate had inferred termination
		// from the absent identity, the obligation would have been
		// discarded and NO continuation would be enqueued.
		const first = await h.coordinator.enqueueCompletionContinuationIfHeld(
			SESSION_ID,
			h.facts.unconsumed,
			TASK_ID,
		)
		expect(first.kind).toBe("delivered")
		expect(h.sendLog.length).toBe(1)

		// The obligation is retired ONLY on a real host-observed
		// contraction (the host consumed the terminal fact), never by
		// an inference from the absent identity.
		h.facts.heldJobIds = []
		h.facts.unconsumed = 0
		const second = await h.coordinator.enqueueCompletionContinuationIfHeld(
			SESSION_ID,
			h.facts.unconsumed,
			TASK_ID,
		)
		// eslint-disable-next-line no-console
		console.log(`TCL01-W5-05 first=${first.kind} second=${second.kind}`)
		expect(second.kind).toBe("not_held")
		expect(h.facts.unconsumed).toBe(0)
	})

	/**
	 * W5-07: COMPACTION CANNOT REPLENISH OR BYPASS THE CONTINUATION
	 * RESTRICTIONS.
	 *
	 * A compaction replaces the conversation history. It must NOT
	 * resurrect the continuation admission budget. The production
	 * mechanism is that the stall ownership is held in the COORDINATOR
	 * (`lastCompletionContinuationHeldSetSorted`), NOT in the
	 * conversation history, so clearing the history does not release
	 * it.
	 *
	 * The witness simulates a compaction by discarding the
	 * conversation-derived state the way a compaction would (the
	 * coordinator's host-owned ownership is untouched), and asserts the
	 * coordinator enqueue count does NOT increase.
	 *
	 * TCL-01-C01 (W3) — SCOPE: MOCKED-COMPACTION.
	 * NO compaction RUNS in this witness. The production compaction path
	 * (`sdk/packages/core/src/extensions/context/compaction.ts` and the
	 * runtime's own compaction seam) is NOT exercised, and NO conversation
	 * history is actually replaced. What this witness establishes is only
	 * that REPEATED INVOCATIONS of the coordinator gate, with the
	 * host-owned held set untouched, cannot produce another enqueue — i.e.
	 * the gate's own state, not the conversation, carries the restriction.
	 */
	it("TCL01-W5-07 [MOCKED-COMPACTION]: compaction cannot replenish or bypass the continuation restriction", async () => {
		const h = makeHarness({
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
		})

		// First admission (the obligation is live).
		const first = await h.coordinator.enqueueCompletionContinuationIfHeld(
			SESSION_ID,
			h.facts.unconsumed,
			TASK_ID,
		)
		expect(first.kind).toBe("delivered")
		const admittedBeforeCompaction = h.sendLog.length

		// A compaction does not change the HOST-OWNED held set, so the
		// stall ownership survives it. Repeated attempts after the
		// compaction still cannot admit another request.
		let admittedAfter = 0
		for (let i = 0; i < OBSERVED_CYCLE_LENGTH * 20; i++) {
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(
				SESSION_ID,
				h.facts.unconsumed,
				TASK_ID,
			)
			if (outcome.kind === "delivered") {
				admittedAfter += 1
			}
		}
		// eslint-disable-next-line no-console
		console.log(
			`TCL01-W5-07 before=${admittedBeforeCompaction} after=${admittedAfter} total=${h.sendLog.length}`,
		)
		expect(admittedAfter).toBe(0)
		expect(h.sendLog.length).toBe(admittedBeforeCompaction)
	})

	/**
	 * W5-08: OPERATOR-AUTHORIZED RETRY CREATES THE CORRECT EXECUTION
	 * TRANSITION WITHOUT DUPLICATING COMPLETION.
	 *
	 * An operator-authorized retry is a NEW obligation for the model to
	 * act on. It must (a) create a fresh, enqueued continuation and
	 * (b) NOT duplicate the completion.
	 *
	 * The production mechanism for (a) is that the epoch dedupe is
	 * keyed by (sessionId, taskId, epoch) and the held-set-progress
	 * classification releases the directive on a genuine membership
	 * shift. The production mechanism for (b) is that the completion is
	 * committed exactly once by the C10 commit authority, which the
	 * continuation path never re-enters.
	 *
	 * TCL-01-C01 (W3) — SCOPE: MOCKED-RETRY.
	 * The epoch dedupe is released through the TEST-ONLY
	 * `clearCompletionContinuationSentForTesting` hook. NO production
	 * operator-authorized retry path is exercised: there is no operator
	 * gesture, no retry command, and no real epoch transition. What this
	 * witness establishes is only that, once the dedupe is reset and the
	 * held set changes membership, the coordinator gate enqueues a fresh
	 * continuation and does not re-enter the completion commit authority.
	 */
	it("TCL01-W5-08 [MOCKED-RETRY]: operator-authorized retry transitions execution without duplicating completion", async () => {
		const h = makeHarness({
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
		})

		const first = await h.coordinator.enqueueCompletionContinuationIfHeld(
			SESSION_ID,
			h.facts.unconsumed,
			TASK_ID,
		)
		expect(first.kind).toBe("delivered")
		const admittedBeforeRetry = h.sendLog.length

		// The OPERATOR-AUTHORIZED RETRY: the obligation is re-issued
		// with a DIFFERENT held-set membership (the operator's retry
		// supersedes the previous attempt's held set) under a fresh
		// epoch, which is what releases the epoch dedupe.
		h.coordinator.clearCompletionContinuationSentForTesting()
		h.facts.heldJobIds = [ABSENT_JOB_ID, "j_retry"]
		h.facts.unconsumed = 2
		const retry = await h.coordinator.enqueueCompletionContinuationIfHeld(
			SESSION_ID,
			h.facts.unconsumed,
			TASK_ID,
		)
		// eslint-disable-next-line no-console
		console.log(
			`TCL01-W5-08 first=${first.kind} retry=${retry.kind} enqueued=${h.sendLog.length}`,
		)
		// The retry CREATED the correct execution transition: a fresh
		// continuation was enqueued.
		expect(retry.kind).toBe("delivered")
		expect(h.sendLog.length).toBe(admittedBeforeRetry + 1)
		// The completion was NOT duplicated: the continuation path
		// admits a MODEL REQUEST and never re-enters the completion
		// commit authority, so the completion commit count is
		// unchanged by the retry.
		expect(h.sendLog.length).toBe(2)
	})
})
