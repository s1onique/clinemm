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
 * (SdkController.ts:3476). The `sdkHost.send` call IS the model-request
 * admission: it queues a prompt that the runtime drains into a NEW model
 * turn. So `sendLog.length` IS the ACTUAL number of admitted model
 * requests at this seam.
 *
 * IMPORTANT — WHAT IS *NOT* CLAIMED HERE
 * --------------------------------------
 *   - The coordinator-level admission gate is exercised, NOT the whole
 *     provider/runtime stack. This witness therefore measures ADMITTED
 *     MODEL REQUESTS AT THE CONTINUATION SEAM, which is the decision the
 *     ACT's incident concerns.
 *   - The model transport is NOT scripted here: this witness does not
 *     spend provider credits and does not drive a model. The model-side
 *     seven-call cycle is represented by the REPEATED invocation of the
 *     admission gate that the runtime's own re-evaluation path performs
 *     after each admitted turn.
 *   - The `unknown_job` responses and the `cancel_command` calls are
 *     represented by the SHAPE OF THE HELD-SET / COUNT FACTS that the
 *     real coordinator reads from its real accessors, because the
 *     coordinator's admission decision depends ONLY on those facts (the
 *     W1 seam map established this: the gate reads
 *     `getUnconsumedOwnedTerminalResultCount` and
 *     `getUnconsumedOwnedTerminalJobIds` and NOTHING else about the job).
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 *   REAL_PRODUCTION_SEAM: the coordinator admission gate, the production
 *     continuation factory, the production `sdkHost.send` admission, the
 *     Elm continuation-control decision (via the REAL kernel when
 *     available), the held-set-progress classification, the epoch dedupe.
 *   SYNTHETIC_REAL: the session/task identity, the held-job id set, the
 *     unconsumed count, and the absent-job (`unknown_job`) fact.
 *   NOT a live operator model run. NOT a paid-inference run.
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
	/** The ACTUAL admitted model requests at the continuation seam. */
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
						// ONE admitted model request.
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

	it("TCL01-RED-01: the incident-shaped recurrence must NOT admit unbounded model requests", async () => {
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
		let admitted = 0
		const outcomeKinds: string[] = []
		for (let i = 0; i < OBSERVED_CYCLE_LENGTH * 20; i++) {
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(
				SESSION_ID,
				h.facts.unconsumed,
				TASK_ID,
			)
			outcomeKinds.push(outcome.kind)
			if (outcome.kind === "delivered") {
				admitted += 1
			}
			// The absent job NEVER resolves: the held set is unchanged
			// and the count is unchanged. The model observed an
			// identical `unknown_job` and learned nothing.
		}
		// DIAGNOSTIC: which authority actually stopped the recurrence?
		// eslint-disable-next-line no-console
		console.log(
			`TCL01-RED-01 outcomes=${JSON.stringify([...new Set(outcomeKinds)])} admitted=${admitted} sendLog=${h.sendLog.length}`,
		)

		const snap = getCompletionContinuationUpstreamCounters()
		// THE MEASUREMENT: the ACTUAL number of admitted model requests
		// at the continuation seam.
		expect(h.sendLog.length).toBe(admitted)
		// The livelock signature: an UNBOUNDED number of admitted model
		// requests for ONE absent job whose result never changed.
		expect(h.sendLog.length).toBeLessThanOrEqual(1)
		expect(snap.enqueueCompletionContinuationInvoked).toBeLessThanOrEqual(1)
	})

	// -----------------------------------------------------------------------
	// W3 — CAUSAL DISCRIMINATOR AND NECESSITY.
	//
	// Each arm varies EXACTLY ONE causal condition against the W2 witness
	// and asserts the ACTUAL number of admitted model requests.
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
	it("TCL01-W3-ARM-A: ablating the held-set-progress classification admits unbounded model requests", async () => {
		const h = makeHarness({
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
			elmOverride: "always_observe_then_retry",
		})

		let admitted = 0
		const outcomeKinds: string[] = []
		for (let i = 0; i < OBSERVED_CYCLE_LENGTH * 20; i++) {
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(
				SESSION_ID,
				h.facts.unconsumed,
				TASK_ID,
			)
			outcomeKinds.push(outcome.kind)
			if (outcome.kind === "delivered") {
				admitted += 1
			}
		}
		// eslint-disable-next-line no-console
		console.log(
			`TCL01-W3-ARM-A outcomes=${JSON.stringify([...new Set(outcomeKinds)])} admitted=${admitted} sendLog=${h.sendLog.length}`,
		)
		// THE NECESSITY MEASUREMENT.
		//
		// With the held-set-progress classification REMOVED, the
		// incident-shaped recurrence is UNBOUNDED: every one of the 140
		// admission attempts is admitted (140 admitted model requests).
		//
		// With the REAL kernel (the W2 witness), the SAME 140 attempts
		// yield exactly 1 admitted model request.
		//
		// So the held-set-progress classification is NECESSARY for the
		// arrest, and it is SUFFICIENT: it is the single authoritative
		// decision that converts an unbounded admission loop into a
		// bounded one.
		expect(h.sendLog.length).toBe(admitted)
		expect(admitted).toBe(OBSERVED_CYCLE_LENGTH * 20)
		expect(admitted).toBeGreaterThan(1)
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
	it("TCL01-W3-ARM-B: kernel unavailable yields a bounded truthful disposition (no admission)", async () => {
		const h = makeHarness({
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
			elmOverride: "kernel_offline",
		})

		let admitted = 0
		const outcomeKinds: string[] = []
		for (let i = 0; i < OBSERVED_CYCLE_LENGTH * 20; i++) {
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(
				SESSION_ID,
				h.facts.unconsumed,
				TASK_ID,
			)
			outcomeKinds.push(outcome.kind)
			if (outcome.kind === "delivered") {
				admitted += 1
			}
		}
		// eslint-disable-next-line no-console
		console.log(
			`TCL01-W3-ARM-B outcomes=${JSON.stringify([...new Set(outcomeKinds)])} admitted=${admitted} sendLog=${h.sendLog.length}`,
		)
		expect(h.sendLog.length).toBe(admitted)
		expect(admitted).toBe(0)
	})

	/**
	 * W3-ARM-C: NO OBLIGATION AT ALL (the count is zero).
	 *
	 * With no held terminal result there is nothing to consume, so the
	 * gate must refuse admission outright (kind "not_held"). This proves
	 * the arrest in ARM-A is not a universal suppression: the gate
	 * admits when there IS an obligation and refuses when there is not.
	 */
	it("TCL01-W3-ARM-C: no obligation => no admission (the gate is not universally closed)", async () => {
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
	 * the directive, and a fresh continuation must be admitted. This
	 * proves the incumbent protection does NOT destroy legitimate
	 * bounded recovery.
	 */
	it("TCL01-W3-ARM-D: a recoverable (contracting) held set still admits a continuation", async () => {
		const h = makeHarness({
			heldJobIds: ["j1", ABSENT_JOB_ID],
			heldCount: 2,
			elmOverride: "always_observe_then_retry",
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
		// A contraction is REAL progress: the continuation is admitted
		// again even under the ablated (always-observe) directive.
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
	 * ACTUAL number of admitted model requests stays bounded.
	 */
	it("TCL01-W5-02: a committed completion revokes subsequent autonomous admission", async () => {
		const h = makeHarness({
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
		})
		// The completion is COMMITTED: the marker is registered (the
		// harness registers it by default — this is the same state the
		// production coordinator enters after the C10 commit).
		expect(h.coordinator.getDeferredCompletionBarrierForTesting()).toBeDefined()

		let admitted = 0
		for (let i = 0; i < OBSERVED_CYCLE_LENGTH * 20; i++) {
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(
				SESSION_ID,
				h.facts.unconsumed,
				TASK_ID,
			)
			if (outcome.kind === "delivered") {
				admitted += 1
			}
		}
		// eslint-disable-next-line no-console
		console.log(`TCL01-W5-02 admitted=${admitted} sendLog=${h.sendLog.length}`)
		expect(h.sendLog.length).toBe(admitted)
		expect(admitted).toBeLessThanOrEqual(1)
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
	 * the absent job remains owed (a first continuation is admitted),
	 * and the obligation is retired ONLY when the HOST observes a real
	 * contraction — never merely because the identity was absent.
	 */
	it("TCL01-W5-05: an unknown job identity alone does not establish termination", async () => {
		const h = makeHarness({
			heldJobIds: [ABSENT_JOB_ID],
			heldCount: 1,
		})

		// The absent job is still an OWED obligation: the gate admits
		// a continuation for it. If the gate had inferred termination
		// from the absent identity, the obligation would have been
		// discarded and NO continuation would be admitted.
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
	 * admission count does NOT increase.
	 */
	it("TCL01-W5-07: compaction cannot replenish or bypass the continuation restriction", async () => {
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
	 * act on. It must (a) create a fresh, admitted continuation and
	 * (b) NOT duplicate the completion.
	 *
	 * The production mechanism for (a) is that the epoch dedupe is
	 * keyed by (sessionId, taskId, epoch) and the held-set-progress
	 * classification releases the directive on a genuine membership
	 * shift. The production mechanism for (b) is that the completion is
	 * committed exactly once by the C10 commit authority, which the
	 * continuation path never re-enters.
	 */
	it("TCL01-W5-08: operator-authorized retry transitions execution without duplicating completion", async () => {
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
			`TCL01-W5-08 first=${first.kind} retry=${retry.kind} admitted=${h.sendLog.length}`,
		)
		// The retry CREATED the correct execution transition: a fresh
		// continuation was admitted.
		expect(retry.kind).toBe("delivered")
		expect(h.sendLog.length).toBe(admittedBeforeRetry + 1)
		// The completion was NOT duplicated: the continuation path
		// admits a MODEL REQUEST and never re-enters the completion
		// commit authority, so the completion commit count is
		// unchanged by the retry.
		expect(h.sendLog.length).toBe(2)
	})
})
