/**
 * Host-owned follow-up APIs for supervised commands.
 *
 * Two distinct tools, two distinct security classes:
 *
 *   - `command_status` is OBSERVATION ONLY. Read-only by construction:
 *     it has no way to terminate the child. The model can poll for
 *     progress / completion without going through the command-policy
 *     adapter. Safe to auto-approve.
 *
 *   - `cancel_command` is the mutating path. It calls
 *     `manager.cancel(...)` which terminates the owned process tree.
 *     It MUST be subject to the same command-policy adapter as
 *     `run_commands`: ALLOW/ASK/DENY with the user's
 *     `executeSafeCommands` preference. The runtime builder adds it to
 *     the SDK toolPolicies registry so `requestToolApproval` fires.
 *
 * This split exists because a single tool whose security class depends
 * on a boolean buried in input is easy to get wrong. Two tools, two
 * capability boundaries.
 */
import { type AgentTool, createTool, type DelegatedWaitObservation, withDelegatedWaitObservationProducer } from "@cline/shared"
import { Logger } from "@/shared/services/Logger"
import type { BackgroundNotifyCoordinator } from "./background-notify-coordinator"
import { CommandJobManager, DEFAULT_EXECUTION_DEADLINE_MS, MAX_STATUS_WAIT_MS } from "./command-job-manager"

export interface CommandStatusInput {
	jobId: string
	/**
	 * Optional wall-clock budget in ms (clamped to MAX_STATUS_WAIT_MS). 0
	 * returns current state immediately.
	 */
	waitMs?: number
	/**
	 * ACT-CLINEMM-HOST-OWNED-BACKGROUND-AWAIT-01 (HOBA-01).
	 *
	 * HOST-OWNED TERMINAL AWAIT. When `true`, this call suspends until the
	 * EXISTING running job publishes an authoritative terminal state, and
	 * resolves with that terminal observation. It does NOT resolve on a
	 * housekeeping expiry: no `state: "running"` result is produced merely
	 * because time passed, so waiting costs ZERO additional inference
	 * requests however long the command runs.
	 *
	 * This is the affordance to use when NO independent authorized work
	 * remains and the final result is required. `waitMs` remains the
	 * deliberately BOUNDED observation (resolves with `running` when the
	 * budget elapses), and `waitMs: 0` remains an immediate snapshot.
	 *
	 * It never terminates, relaunches, extends or re-owns the command, and
	 * an interrupted await does not cancel the command.
	 */
	awaitTerminal?: boolean
}

export interface CommandStatusOutput {
	ok: boolean
	jobId?: string
	state?: string
	elapsedMs?: number
	deadlineRemainingMs?: number
	stdout?: string
	stderr?: string
	outputTruncated?: boolean
	exitCode?: number
	signal?: string
	error?: string
	/**
	 * ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01 (H1):
	 * When `"pending"`, the originating turn attempted a blocking wait
	 * on a notify-owned background job. The wake-driven turn owns
	 * terminal-completion authority for this jobId. The model MUST NOT
	 * call `submit_and_exit` claiming this jobId's terminal result;
	 * the wake will provide the terminal result. Absent on non-notify
	 * jobs and on non-blocking (waitMs==0) status reads.
	 */
	notification?: "pending"
	/**
	 * ACT-CLINEMM-P0-HELD-TERMINAL-EVICTION-CONSERVATION01:
	 * Truthful distinction carried by a `command_status` response
	 * that consulted the BCB's compact terminal-receipt store
	 * (the `CommandJobManager` returned `unknown_job` because the
	 * heavy terminal snapshot was evicted by the bounded FIFO).
	 * The model MUST treat the absence of stdout/stderr as a
	 * truthful signal that the heavy output was NOT retained —
	 * the terminal classification is real but the output must
	 * be re-observed via a fresh `run_commands` invocation.
	 *
	 * When `false`, the model MUST NOT claim full output is
	 * available. The only truthful response is the
	 * `state` + `exitCode` + `signal` payload.
	 *
	 * `undefined` (default) means the response is from a
	 * NON-evicted manager snapshot — the full output IS
	 * available in `stdout` / `stderr`.
	 */
	outputRetained?: boolean
	/**
	 * ACT-CLINEMM-P0-HELD-TERMINAL-EVICTION-CONSERVATION01:
	 * Set to `"evicted_receipt"` when the response is the
	 * compact-receipt path (heavy output was evicted). Absent
	 * for non-evicted responses.
	 *
	 * ACT-CLINEMM-P0-HELD-TERMINAL-EVICTION-CONSERVATION01 / CORR01
	 * (HTEC01-CORR01 / P0): set to `"capacity_drop"` when the
	 * response is the capacity-eviction disposition (the BCB
	 * was at its `MAX_TERMINAL_RECEIPTS` cap and refused to
	 * record this fact, but recorded an explicit
	 * `capacity_drop` disposition so the obligation is
	 * drainable). The model MUST treat this as the canonical
	 * terminal observation for the jobId (the BCB will not
	 * emit a wake for it because the marker is drained).
	 */
	observation?: "evicted_receipt" | "capacity_drop"
	/**
	 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-01) / W3:
	 * Bounded batch-drain marker. When the call supplied
	 * `allOutstanding: true`, this response is a single aggregate
	 * envelope: `results` carries one entry PER genuinely-outstanding
	 * owned terminal identity (each a normal single-job observation
	 * result, already settled through the canonical Path B/C path).
	 * The per-identity `jobId` is preserved in each entry; there is no
	 * count-only acknowledgement.
	 *
	 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-01) / W7 — THE
	 * AGGREGATE `ok` IS NOT A PER-RESULT VERDICT. The envelope's
	 * top-level `ok: true` means ONLY that the BATCH ITSELF ran and
	 * returned (it is the batch-transport acknowledgement); it does NOT
	 * mean every individual observation succeeded. Each `results[]`
	 * entry has its OWN `ok` flag: a genuinely-outstanding identity
	 * whose observation could not be settled (e.g. a mid-batch
	 * interruption or an owner mismatch) reports `ok: false` there. The
	 * model MUST read every entry's `ok` and disposition, never infer
	 * success from the aggregate.
	 */
	allOutstanding?: true
	/**
	 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-01) / W3: per-identity
	 * results for an `allOutstanding` batch call. One entry per identity; each
	 * entry's own `ok`/`state`/`exitCode`/`signal`/`observation` is authoritative
	 * for THAT identity — the envelope's aggregate `ok` does not override them.
	 */
	results?: CommandStatusOutput[]
}

export interface CancelCommandInput {
	jobId: string
}

export interface CancelCommandOutput {
	ok: boolean
	jobId?: string
	state?: string
	stdout?: string
	stderr?: string
	elapsedMs?: number
	error?: string
}

function readStringField(record: Record<string, unknown>, key: string): string {
	const v = record[key]
	if (typeof v !== "string" || v.length === 0) {
		throw new Error(`${key} must be a non-empty string`)
	}
	return v
}

function readOptionalFiniteNumber(record: Record<string, unknown>, key: string): number | undefined {
	const v = record[key]
	if (v === undefined) return undefined
	if (typeof v !== "number" || !Number.isFinite(v)) {
		throw new Error(`${key} must be a finite number when provided`)
	}
	return v
}

/**
 * THE PRODUCTION INPUT-VALIDATION AUTHORITY FOR THE OBSERVATION OPERATION.
 *
 * ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01) — C4f.
 *
 * This is the SINGLE production authority that decides whether a
 * `command_status` call is well-formed. It is exported (rather than
 * duplicated) so that the loop-adjudication eligibility predicate can
 * consult the EXACT SAME authority the tool itself uses, instead of
 * reading a job id out of an UNVALIDATED input record.
 *
 * WHY THE ADJUDICATION BOUNDARY NEEDS IT.
 *
 * The runtime's `tool-started` event is emitted unconditionally, BEFORE the
 * `prepared.skipReason` branch that suppresses execution
 * (`agent-runtime.ts:9615` vs `agent-runtime.ts:9712`). A schema-invalid
 * call therefore REACHES the loop-adjudication boundary even though it
 * never reaches the executor. The eligibility predicate is consulted at that
 * boundary (`session-runtime-orchestrator.ts:2018` -> `2576-2590`), so a
 * predicate that reads only the job id grants a LOOP EXEMPTION to a call
 * shape that the production tool will refuse — silently disabling ordinary
 * loop protection for a repetition that can never observe anything.
 *
 * Reusing this authority keeps ONE definition of "well-formed observation
 * input". No parallel validator is introduced.
 */
export function readStatusInput(input: unknown): CommandStatusInput {
	if (input === null || typeof input !== "object") {
		throw new Error("command_status input must be an object")
	}
	const record = input as Record<string, unknown>
	const jobId = readStringField(record, "jobId")
	const waitMs = readOptionalFiniteNumber(record, "waitMs")
	// ACT-CLINEMM-HOST-OWNED-BACKGROUND-AWAIT-01 (HOBA-01) / AC37.
	// `awaitTerminal` is an explicit boolean. A non-boolean value is
	// ambiguous and is REJECTED rather than coerced, so a malformed call
	// cannot silently become an authoritative suspend.
	const rawAwaitTerminal = record.awaitTerminal
	if (rawAwaitTerminal !== undefined && typeof rawAwaitTerminal !== "boolean") {
		throw new Error("awaitTerminal must be a boolean when provided")
	}
	return {
		jobId,
		waitMs,
		...(rawAwaitTerminal === true ? { awaitTerminal: true as const } : {}),
	}
}

function readCancelInput(input: unknown): CancelCommandInput {
	if (input === null || typeof input !== "object") {
		throw new Error("cancel_command input must be an object")
	}
	const record = input as Record<string, unknown>
	return { jobId: readStringField(record, "jobId") }
}

/**
 * ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01:
 * Path B seam (canonical_status_observed). When `command_status`
 * observes a terminal state on a job that was registered with
 * `notifyOnCompletion=true`, the tool resolves the
 * BackgroundNotifyCoordinator's obligation marker so the
 * completion-barrier can release the held `completed` phase. The
 * marker is consumed iff (a) the snapshot's state is terminal,
 * (b) the optional `backgroundNotifyCoordinator` and
 * `resolveActiveOwner` callbacks were wired by the host, and
 * (c) the marker's owner triple matches the active owner.
 *
 * ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01:
 * the per-call `onRunningObserved` callback fires when this tool
 * observes a `state: "running"` snapshot. The host (production
 * `SdkController` via the `vscode-runtime-builder.ts` wiring)
 * reconciles the `backgroundCommandJobStates` projection map
 * from a stale terminal value back to `running` so the chat row's
 * `liveProjectionTerminalReason` does not retain a "Run failed"
 * pill (the `containment_failed` projection under
 * `CommandStatusMap.containment_failed === "Run failed"` in
 * `apps/vscode/webview-ui/src/components/chat/CommandOutputRow.tsx:367`)
 * after a nonterminal canonical observation. The callback fires
 * ONLY for `state: "running"` snapshots; terminal observations
 * pass through unchanged and do NOT invoke this seam (the
 * existing Path A / B / C / C' terminal drain is the terminal
 * authority).
 */
export interface CreateCommandStatusToolOptions {
	backgroundNotifyCoordinator?: BackgroundNotifyCoordinator
	resolveActiveOwner?: () => { sessionId: string; taskId: string | undefined } | undefined
	/**
	 * ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01:
	 * optional per-call callback fired with the observed
	 * `jobId` when the manager snapshot's `state` is
	 * `"running"`. Production wiring (see
	 * `vscode-runtime-builder.ts:277-282`) forwards this to
	 * the host's `updateBackgroundCommandState(true, jobId)`
	 * (idempotent — already-running entries are a no-op).
	 *
	 * ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01
	 * (RCNC02-05/06): the callback receives an `evidence`
	 * parameter carrying the manager's liveness verdict. The
	 * tool ALWAYS passes `{ isLiveInManager: true }` when the
	 * snapshot's `state === "running"` (the job is alive in
	 * the manager). The host's `updateBackgroundCommandState`
	 * uses this evidence to authorize the bounded fix's
	 * load-bearing reconciliation path: a `running` write that
	 * overwrites a terminal projection is permitted ONLY when
	 * `evidence.isLiveInManager === true`. A direct invocation
	 * without evidence (e.g. a stale-by-causal-ordering test
	 * seam) is refused — a genuine terminal publication is not
	 * silently revoked.
	 */
	onRunningObserved?: (jobId: string, evidence?: { isLiveInManager?: boolean }) => void
	/**
	 * ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1 (AMENDMENT A1)
	 * / TANC-01-C1-AD01: defer the canonical-observation settlement to the
	 * COMMITTED tool-result handoff.
	 *
	 * When true, a terminal snapshot does NOT drain the notify marker (Path B)
	 * or the non-notify observation (Path C/C′) while the tool is still
	 * executing. Instead the decision inputs are recorded against the runtime's
	 * invocation identity, and the settlement runs only when the host reports
	 * that the result was pushed into the conversation.
	 *
	 * Observation is not delivery: a result produced and never committed must
	 * leave the equivalent notification eligible, or the terminal fact is
	 * destroyed in both places at once.
	 *
	 * OFF by default, so a caller that does not wire the commit handoff keeps
	 * the incumbent observation-time settlement exactly.
	 */
	deferCanonicalObservationSettlement?: boolean
}

/**
 * `command_status` — observation only. Cannot terminate the child.
 * Auto-approved by the SDK (no entry in toolPolicies). The tool
 * description is explicit about that boundary so the model does not
 * attempt to use it as a cancel substitute.
 *
 * ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01:
 * When the optional `backgroundNotifyCoordinator` and
 * `resolveActiveOwner` are wired, the tool ALSO resolves the
 * coordinator's obligation marker on terminal observation (the
 * canonical Path B source). Idempotent — the coordinator's
 * `resolveObligation` is itself idempotent.
 */
export function createCommandStatusTool(manager: CommandJobManager, options: CreateCommandStatusToolOptions = {}): AgentTool {
	/**
	 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2 (W2).
	 *
	 * THE INVOCATION-BOUND DELEGATED-WAIT OBSERVATION STORE.
	 *
	 * This is the host-owned producer's OWN record of what the job
	 * lifecycle authority actually did during one invocation, keyed by the
	 * invocation identity the runtime generated (`toolCallId`). It is
	 * never serialised into the tool result, so it cannot be copied,
	 * edited or replayed through the transcript, and it is consumed once
	 * (read + delete) so it cannot be reused by another invocation.
	 *
	 * A generic tool cannot reach it: the binding below is attached to
	 * THIS registered tool object only, and the runtime asks the tool it
	 * actually dispatched.
	 *
	 * The store is bounded: an observation whose invocation never asks is
	 * dropped once the store is full, so a misbehaving caller cannot grow
	 * it without bound.
	 *
	 * F77 — INVOCATION-LIFECYCLE CLEANUP. A receipt must not outlive the
	 * invocation that recorded it. The runtime normally consumes it
	 * immediately after execution, but a trajectory that resolves the tool
	 * call without ever asking (a throwing PostToolUse hook, a cancelled
	 * turn) would otherwise leave the receipt behind, and a LATER
	 * invocation reusing the model-supplied `toolCallId` — one that fails
	 * before recording its own receipt, e.g. `unknown_job` — would be
	 * served the earlier invocation's wait. Entering an invocation
	 * therefore DISCARDS any pending receipt for that identity first, so
	 * an invocation can only ever observe what it recorded itself.
	 */
	const delegatedWaitObservations = new Map<string, DelegatedWaitObservation>()
	const MAX_DELEGATED_WAIT_OBSERVATIONS = 64
	const recordDelegatedWaitObservation = (toolCallId: string | undefined, observation: DelegatedWaitObservation): void => {
		if (!toolCallId) {
			return
		}
		if (delegatedWaitObservations.size >= MAX_DELEGATED_WAIT_OBSERVATIONS) {
			const oldest = delegatedWaitObservations.keys().next()
			if (!oldest.done) {
				delegatedWaitObservations.delete(oldest.value)
			}
		}
		delegatedWaitObservations.set(toolCallId, observation)
	}
	/**
	 * ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1 (AMENDMENT A1)
	 * / TANC-01-C1-AD01 — THE SETTLEMENT BOUNDARY.
	 *
	 * `command_status` owns the authoritative OBSERVATION of a job's terminal
	 * result. It does NOT own the result's DELIVERY: the result belongs to the
	 * conversation only once the runtime pushes it into the transcript. So this
	 * call either RECORDS the observation for settlement at the committed
	 * handoff (when the host wired that handoff and supplied the runtime's own
	 * invocation identity) or, for a caller with no runtime invocation identity,
	 * keeps the incumbent observation-time settlement exactly.
	 *
	 * Nothing about the DECISION changes between the two shapes: the owner
	 * triple, the resolution reason and both Path C gates are computed here and
	 * carried verbatim.
	 */
	const settleCanonicalObservation = (
		observation: import("./background-notify-coordinator").DeferredCanonicalObservation,
		invocation: { toolCallId?: string; deferralRoot?: string } | undefined,
	): void => {
		const coordinator = options.backgroundNotifyCoordinator
		if (!coordinator) {
			return
		}
		const deferralRoot = invocation?.deferralRoot ?? invocation?.toolCallId
		if (options.deferCanonicalObservationSettlement && deferralRoot) {
			// The prerequisite has NOT become true yet. Record only.
			coordinator.recordDeferredCanonicalObservation(deferralRoot, observation)
			return
		}
		// Incumbent observation-time settlement (no runtime invocation identity,
		// or the host did not wire the committed handoff).
		if (observation.resolveNotifyObligation) {
			const decision = coordinator.resolveObligation({
				jobId: observation.jobId,
				sessionId: observation.sessionId,
				taskId: observation.taskId,
				resolution: observation.resolution,
			})
			if (decision.kind === "resolved") {
				Logger.warn(
					`[command_status] Path B resolution drained marker for jobId=${observation.jobId} (session=${observation.sessionId})`,
				)
			}
		}
		// ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1-C2 (F04):
		// the INCUMBENT order. When the caller recorded the GATE, the predicate is
		// evaluated HERE — after Path B — exactly as the incumbent code did.
		// Recording its observation-time VALUE would not be equivalent: Path B can
		// consume the marker the predicate reads.
		const drainNonNotifyObservation = observation.drainNonNotifyObservationGate
			? !coordinator.hasActiveNotify(observation.jobId)
			: observation.drainNonNotifyObservation
		if (drainNonNotifyObservation) {
			coordinator.consumeNonNotifyTerminalObservation({
				jobId: observation.jobId,
				sessionId: observation.sessionId,
				taskId: observation.taskId,
			})
			Logger.warn(
				`[command_status] Path C drained non-notify terminal observation for jobId=${observation.jobId} (session=${observation.sessionId})`,
			)
		}
	}

	/**
	 * ACT-CLINEMM-BJCC-03-C1 — THE OBSERVING IDENTITY.
	 *
	 * A canonical observation may SETTLE, DRAIN and (through
	 * `resolveObligation`'s discard arbitration) DISCARD a terminal wake. The
	 * authority for that mutation belongs to the invocation that actually made
	 * the observation, and the incumbent settlement contract in
	 * `BackgroundNotifyCoordinator` already fences it: every settlement path
	 * compares the supplied `(sessionId, taskId)` triple against the owner the
	 * obligation was registered for and answers `no_marker` / `owner_mismatch`
	 * when it differs.
	 *
	 * The predecessor supplied that triple from `resolveActiveOwner()` ALONE —
	 * the host's GLOBALLY ACTIVE session — so the authority was the session
	 * that happened to be active, not the session that observed. When a
	 * foreign session observed a job owned by another session while the owner
	 * was the active one, the observation was attributed to the OWNER and the
	 * owner's queued terminal wake was discarded by a session that never
	 * received it.
	 *
	 * The legitimate authorization context is already present at this
	 * boundary: the runtime stamps the INVOKING session on every tool
	 * execution (`AgentToolContext.sessionId`, populated by
	 * `agent-runtime.ts` at the `prepared.tool.execute(...)` call from the
	 * host-owned session id). So:
	 *
	 *   - invoking identity ABSENT (a non-runtime caller): the incumbent
	 *     attribution is conserved exactly — no identity is invented.
	 *   - invoking identity EQUAL to the resolved owner session: the incumbent
	 *     attribution and every downstream settlement behaviour are conserved.
	 *   - invoking identity DIFFERENT from the resolved owner session: this
	 *     invocation is a FOREIGN observer. No owner triple is supplied, so no
	 *     settlement, drain or discard is offered and the owner's obligation
	 *     and queued wake are conserved.
	 *
	 * Task and epoch fencing are untouched: the `taskId` half of the triple
	 * still comes from the resolved owner, so a stale task continues to be
	 * rejected by the coordinator's own owner guard.
	 */
	type ObservationOwnerDecision =
		| { kind: "resolved"; owner: { sessionId: string; taskId: string | undefined } }
		| { kind: "unavailable" }
		| { kind: "foreign_observer"; invokingSessionId: string; activeSessionId: string }
	const resolveObservationOwner = (invocation: { sessionId?: string } | undefined): ObservationOwnerDecision => {
		const activeOwner = options.resolveActiveOwner?.()
		if (!activeOwner) {
			return { kind: "unavailable" }
		}
		const invokingSessionId = typeof invocation?.sessionId === "string" ? invocation.sessionId.trim() : ""
		if (!invokingSessionId) {
			// No runtime-supplied invocation identity: conserve the incumbent
			// attribution rather than inventing one.
			return { kind: "resolved", owner: activeOwner }
		}
		if (invokingSessionId !== activeOwner.sessionId) {
			Logger.warn(
				`[command_status] refusing canonical-observation settlement: invoking session=${invokingSessionId} is not the resolved owner session=${activeOwner.sessionId}`,
			)
			return { kind: "foreign_observer", invokingSessionId, activeSessionId: activeOwner.sessionId }
		}
		return { kind: "resolved", owner: activeOwner }
	}

	const tool: AgentTool = createTool({
		name: "command_status",
		description:
			"Inspect or wait for the state of a long-running shell command previously launched via run_commands. " +
			"Pass the jobId returned by run_commands. " +
			"To observe EVERY outstanding terminal result the task still owns in ONE call (the bounded finalization drain), " +
			"pass `allOutstanding: true` instead of a jobId — every genuinely-outstanding owned terminal identity is observed " +
			"and settled, and the result carries one entry per identity with its terminal disposition. " +
			"CHOOSE THE OPERATION THAT MATCHES WHAT YOU ACTUALLY NEED. " +
			"If independent authorized work remains, continue that work instead of waiting. " +
			"If you need current progress or output, use waitMs: 0 (or omit it) for an immediate snapshot. " +
			"If you need a deliberately bounded observation, pass a positive waitMs (clamped to " +
			MAX_STATUS_WAIT_MS +
			"ms): it blocks until the job reaches a terminal state or the budget elapses, and then truthfully reports " +
			"state=running. " +
			"If you are blocked SOLELY on the command's final result, pass `awaitTerminal: true`: the host waits for the " +
			"command's authoritative completion (or an authorized interruption) and returns the terminal result. " +
			"PREFER `awaitTerminal: true` OVER REPEATED BOUNDED WAITS. A bounded wait that returns state=running costs " +
			"you another model request, so re-issuing it in a loop burns inference without learning anything new; one " +
			"terminal await costs nothing while the command runs. " +
			"If — and only if — the job was launched with notifyOnCompletion (so this call owns a notification " +
			"for it), the response may also carry notification=pending, meaning a background completion WILL notify " +
			"you: continue with other work rather than waiting again. " +
			"Do not relaunch the command merely to obtain its result — await the existing jobId. " +
			"This tool is OBSERVATION ONLY; it cannot terminate the child. To terminate a running command, use cancel_command.",
		inputSchema: {
			type: "object",
			properties: {
				jobId: { type: "string", description: "Job identifier returned by run_commands." },
				waitMs: {
					type: "number",
					description:
						"How long to WAIT for the job to reach a terminal state. Clamped to [0, " +
						MAX_STATUS_WAIT_MS +
						"]. 0 (or omitted) returns the current state immediately. Use a positive value only for a " +
						"deliberately BOUNDED observation: if the budget elapses first, the response is state=running. " +
						"When you need the final result, prefer `awaitTerminal: true` instead of re-issuing bounded waits.",
				},
				allOutstanding: {
					type: "boolean",
					description:
						"ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01: when true, observe and settle EVERY outstanding " +
						"terminal result the active task still owns in this one call, returning one entry per identity " +
						"(`results`). Use this for the bounded finalization drain instead of issuing one command_status " +
						"per jobId. When true, `jobId` is not required. NOTE: the aggregate `ok: true` means the batch " +
						"ran, NOT that every individual observation succeeded — read each `results[]` entry's own `ok` " +
						"and disposition.",
				},
				awaitTerminal: {
					type: "boolean",
					description:
						"ACT-CLINEMM-HOST-OWNED-BACKGROUND-AWAIT-01: when true, HOST-OWNED TERMINAL AWAIT — this call " +
						"suspends until the existing running job publishes its authoritative terminal result and returns " +
						"that observation. It does NOT return `running` merely because time passed, so it costs no " +
						"additional model requests however long the command runs. Use it when NO independent authorized " +
						"work remains and you need the command's final result. Do not combine it with a positive `waitMs` " +
						"(that pair is rejected). An interrupted await ends the WAIT only; it never cancels the command.",
				},
			},
			required: [],
		},
		// ACT-CLINEMM-HOST-OWNED-BACKGROUND-AWAIT-01 (HOBA-01).
		//
		// The declared ceiling must cover the LONGEST legitimate invocation.
		// A bounded `waitMs` call still resolves within MAX_STATUS_WAIT_MS, so
		// raising this ceiling changes nothing for it. An `awaitTerminal` call
		// may legitimately remain pending until the command's OWN authoritative
		// deadline fires, which is capped by the manager's
		// `maxExecutionDeadlineMs` (`DEFAULT_EXECUTION_DEADLINE_MS`). A
		// 35-second ceiling would abort exactly the wait this ACT introduces,
		// so the ceiling follows the command authority it observes instead of
		// the bounded-wait budget.
		timeoutMs: DEFAULT_EXECUTION_DEADLINE_MS + 60_000,
		retryable: false,
		maxRetries: 0,
		execute: async (input: unknown, context) => {
			// F77 — INVOCATION-LIFECYCLE CLEANUP. This invocation starts
			// with NO pending receipt for its identity: anything an earlier
			// invocation left behind (its read never happened) is discarded
			// here, BEFORE any early return can skip recording. An invocation
			// that fails before recording therefore observes `undefined`
			// ("not established") instead of a sibling's wait, while a
			// genuine receipt this invocation records below is still served.
			const invocationToolCallId = context?.toolCallId
			if (invocationToolCallId) {
				delegatedWaitObservations.delete(invocationToolCallId)
			}
			// ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1
			// (AMENDMENT A1) / TANC-01-C1-AD01: the invocation identity a
			// deferred settlement is keyed by.
			//
			//   - `toolCallId` is the runtime's own invocation identity, the
			//     same one the committed tool-result part carries, so the
			//     committed handoff can name exactly this invocation.
			//   - `deferralRoot` lets an INNER observation of the
			//     `allOutstanding` batch attribute itself to the OUTER
			//     invocation (the only identity the runtime actually
			//     commits), WITHOUT reusing that identity in the delegated
			//     wait store.
			const invocationIdentity = {
				toolCallId: invocationToolCallId,
				deferralRoot:
					(context as { canonicalObservationDeferralRoot?: string } | undefined)?.canonicalObservationDeferralRoot ??
					invocationToolCallId,
			}
			// ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-01) / W3:
			// Bounded batch drain. Resolves the EXACT outstanding owned terminal
			// identities from the authoritative coordinator and observes+settles
			// each through the SAME single-job path below (Path B/C), returning one
			// entry per identity. No new settlement logic; no blind acknowledgement;
			// identities come from the receipt/observer authority, not a count.
			const batchInput = (input ?? {}) as Record<string, unknown>
			if (batchInput.allOutstanding === true) {
				// ACT-CLINEMM-BJCC-03-C1: the batch drains the EXACT outstanding
				// owned terminal identities of the OBSERVING owner. A foreign
				// observer enumerates and settles nothing, so it cannot reach
				// another owner's obligations through the aggregate transport.
				const decision = resolveObservationOwner(context)
				const coord = options.backgroundNotifyCoordinator
				if (decision.kind !== "resolved" || !coord) {
					return [
						{
							ok: false,
							error:
								decision.kind === "foreign_observer"
									? `allOutstanding refused: the invoking session is not the resolved owner (foreign observer)`
									: "allOutstanding requires an active owner and the background notify coordinator",
						} satisfies CommandStatusOutput,
					]
				}
				const owner = decision.owner
				const outstanding = coord.unconsumedOwnedTerminalJobIdsForOwner(owner.sessionId, owner.taskId)
				const results: CommandStatusOutput[] = []
				for (const jobId of outstanding) {
					// ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-01) / W6:
					// INTERRUPTION isolation at the batch DELIVERY boundary. A throw
					// from ONE identity's observation (e.g. a cancelled turn surfacing
					// as an executor error) must NOT reject the whole batch and discard
					// the already-produced results of the identities observed before and
					// after it. Preserve EXACT identity and report a TRUTHFUL
					// per-identity failure. This wraps the observation ONLY: it does not
					// change settlement semantics, completion authority, NoProgress or
					// capacity — the failing identity's obligation is simply left
					// unresolved (truthful) because its observation did not settle it.
					let single: CommandStatusOutput[]
					try {
						// TANC-01-C1/A1: the inner observation is attributed to the
						// OUTER invocation's deferral root (the only identity the
						// runtime commits), while keeping its OWN delegated-wait
						// identity so the outer receipt is untouched.
						single = (await tool.execute({ jobId, waitMs: 0 }, {
							toolCallId: invocationIdentity.toolCallId ? `${invocationIdentity.toolCallId}#${jobId}` : undefined,
							...(invocationIdentity.deferralRoot
								? { canonicalObservationDeferralRoot: invocationIdentity.deferralRoot }
								: {}),
						} as never)) as CommandStatusOutput[]
					} catch (error) {
						results.push({
							ok: false,
							jobId,
							error: `observation_interrupted: ${error instanceof Error ? error.message : String(error)}`,
						})
						continue
					}
					const first = single[0]
					// Preserve EXACT per-identity identity even when the single-job
					// observation returns an error (e.g. unknown_job): the batch entry
					// MUST carry the identity it corresponds to, so there is never a
					// count-only or identity-less acknowledgement.
					results.push(first ? { ...first, jobId: first.jobId ?? jobId } : { ok: false, jobId, error: "no_result" })
				}
				return [{ ok: true, allOutstanding: true as const, results } satisfies CommandStatusOutput]
			}
			let typed: CommandStatusInput
			try {
				typed = readStatusInput(input)
			} catch (error) {
				return [{ ok: false, error: error instanceof Error ? error.message : String(error) }]
			}
			const requestedWaitMs = Math.max(0, Math.min(typed.waitMs ?? 0, MAX_STATUS_WAIT_MS))

			// ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01
			// (H1): for a notify-owned active job, the originating turn
			// MUST NOT synchronously wait the job to terminal state. The
			// wake-driven turn is the sole terminal-completion authority.
			// The originating turn's blocking-wait attempt is the live
			// defect that produces two `submit_and_exit` completions for
			// ONE notify-owned background job. See `02-recon.md` and
			// `04-authority-discriminator.md` for the full causal
			// analysis.
			//
			// H1 short-circuit contract:
			//   - when `BackgroundNotifyCoordinator.hasActiveNotify(J)`
			//     returns true AND `waitMs > 0`, fall back to a
			//     non-blocking snapshot (manager.status with waitMs=0).
			//   - the snapshot is returned truthfully (state may be
			//     "running" or already terminal if the listener is
			//     microtasks behind).
			//   - Path B (resolveObligation) is SUPPRESSED for this
			//     call. The wake listener owns the marker drain; if the
			//     marker is still present the wake is pending, if the
			//     marker is gone the wake has already fired or the
			//     listener is microtasks from firing.
			//   - the response carries `notification: "pending"` as a
			//     structured signal that the wake owns terminal
			//     completion for this jobId.
			//
			// H1 invariant: under the H1 contract the originating turn
			// cannot claim `submit_and_exit` for J's terminal completion
			// via this code path. The wake is the single authority.
			//
			// Conservation (R4/R5): `command_status(J, waitMs == 0)`
			// and command_status on a NON-notify-owned job both pass
			// through unchanged. notify=false default produces zero
			// state delta.
			//
			// ACT-CLINEMM-AUTHORITATIVE-ASYNC-WAIT-01 (AAW-01)
			// --------------------------------------------------
			// AUTHORITATIVE BOUNDED WAIT (W4 implementation).
			//
			// The H1 short-circuit above was correct for its own
			// narrow purpose (prevent two `submit_and_exit` completions
			// for ONE notify-owned background job) but it produced a
			// DIFFERENT, and for the agent, far more expensive defect:
			// it converted an EXPLICITLY AUTHORIZED bounded wait into
			// an immediate observation. The agent asked to wait, was
			// told "running, a wake will tell you", and then had to
			// re-ask (one model request per re-ask) to discover that
			// the job was STILL running. That is the busy-poll loop
			// AAW-01 exists to eliminate: the historical workload
			// recorded 107 such calls against one silent 240s command.
			//
			// The bounded wait itself does NOT conflict with the wake
			// authority. Both are OBSERVERS of the SAME terminal
			// publication:
			//
			//   - the WAKE is triggered BY the terminal publication
			//     (BackgroundNotifyCoordinator Path A / consumeTerminal);
			//   - the WAIT resolves ON the terminal publication
			//     (CommandJobManager.status -> exitTransitions promise).
			//
			// The coordinator ALREADY owns the arbitration between the
			// two: the `discardQueuedWake` dual-delivery seam
			// (background-notify-coordinator.ts) exists precisely to
			// remove a wake that Path B (`resolveObligation`) has
			// superseded, BEFORE runTurn consumes it. So the correct
			// composition is:
			//
			//   - the wait ACTUALLY waits (bounded by the effective wait
			//     budget and the manager's terminal transition);
			//   - if the wait ended on a TERMINAL state, Path B runs and
			//     drains the marker, superseding the wake so exactly ONE
			//     logical terminal outcome exists (I08);
			//   - if the wait ended on a NON-terminal state (budget
			//     elapsed, job still running), the marker stays ALIVE and
			//     the wake stays the sole completion authority, and the
			//     response carries `notification: "pending"` (I08, I03).
			//
			// What this changes and what it does NOT:
			//   - it does NOT make every `command_status` call a wait:
			//     waitMs == 0 remains an immediate inspection;
			//   - it does NOT create a second terminal-completion owner:
			//     the wake remains the authority when the wait does not
			//     reach a terminal state, and Path B arbitrates when it
			//     does;
			//   - it does NOT extend any deadline, add persisted state,
			//     a scheduler, or a public API surface;
			//   - it does NOT bypass cancellation: the wait is an await
			//     inside the tool call and inherits the incumbent
			//     tool-call abort semantics plus the manager's own
			//     cancel/deadline authority (I09).
			//
			// THE RESTORED CONTRACT IS *BOUNDED* WAITING, WITH A
			// 30-SECOND CAP — NOT ARBITRARY-DURATION EXCLUSIVE WAITING.
			//
			// The wait is bounded on both ends: by the caller's
			// requested budget AND by the production cap
			// `MAX_STATUS_WAIT_MS` = 30_000 ms (30 seconds). The tool
			// clamps the requested budget to that cap
			// (`requestedWaitMs = max(0, min(waitMs, MAX_STATUS_WAIT_MS))`)
			// and the manager clamps again at the primitive
			// (`waitMs = max(0, min(options.waitMs, MAX_STATUS_WAIT_MS))`).
			// A caller asking for 300000 ms (5 minutes) therefore gets
			// 30 seconds, NOT 5 minutes: when the capped budget elapses
			// before the job reaches a terminal state, the wait returns
			// truthfully with `state=running` (and, for a notify-owned
			// job, `notification: "pending"`).
			//
			// So an authorized exclusive wait can never hold the turn for
			// an arbitrary duration: it holds at most the 30-second cap,
			// after which the job's state is reported and the turn
			// regains control. "Authorized bounded wait" means exactly
			// this — a bounded, capped wait — and NOT an unbounded or
			// arbitrary-duration hold on the turn.
			const notifyOwned =
				!!options.backgroundNotifyCoordinator && options.backgroundNotifyCoordinator.hasActiveNotify(typed.jobId)
			// The wait is now HONORED for notify-owned jobs too. The
			// `notification: "pending"` marker and the Path B suppression
			// are decided AFTER the wait, from the state actually
			// observed, so they remain truthful (see below).
			const waitMs = requestedWaitMs

			// ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2
			// (W1): THE ACTUAL WAIT BOUNDARY. This call is the ONLY place the
			// job lifecycle authority is consulted, so it is the only place a
			// delegated wait can have happened. Measure how long it REALLY
			// blocked: the manager returns at once for a terminal job, for an
			// unknown job and for a zero budget, and only blocks — bounded by
			// the budget — for a running job.
			const statusStartedAtMs = Date.now()
			// ACT-CLINEMM-HOST-OWNED-BACKGROUND-AWAIT-01 (HOBA-01).
			//
			// THE REPAIR ITSELF. `awaitTerminal: true` suspends on the
			// INCUMBENT command lifecycle until the command actually
			// terminalizes. It does NOT resolve on an elapsed budget, so the
			// model is not woken with `state: "running"` and does not have to
			// re-issue the wait: waiting-induced inference is zero.
			//
			// Everything AFTER this point is the EXISTING observation
			// pipeline (delegated-wait record, running-projection
			// reconciliation, Path B/C/C' receipt drain, response shaping),
			// so terminal receipt authority is not duplicated — the awaited
			// terminal observation is consumed exactly as an immediate
			// terminal `status` observation would be.
			let status: Awaited<ReturnType<CommandJobManager["status"]>>
			if (typed.awaitTerminal === true) {
				// AC37 — an ambiguous combination is REFUSED, not silently
				// reinterpreted. `awaitTerminal` and a positive bounded wait
				// are two different contracts.
				if (typeof typed.waitMs === "number" && typed.waitMs > 0) {
					return [
						{
							ok: false,
							jobId: typed.jobId,
							error: "awaitTerminal and a positive waitMs are mutually exclusive",
						} satisfies CommandStatusOutput,
					]
				}
				const awaited = await manager.awaitTerminal({
					jobId: typed.jobId,
					...(context?.signal ? { signal: context.signal } : {}),
				})
				if (!awaited.ok) {
					if (awaited.code === "unknown_job") {
						status = { ok: false, code: "unknown_job" }
					} else {
						// The WAIT ended (task/operator interruption or the
						// await bound); the COMMAND did not. No terminal
						// state is claimed and no receipt is consumed —
						// the command remains owned by its own authority.
						return [
							{
								ok: false,
								jobId: typed.jobId,
								error: `${awaited.code}: ${typed.jobId}`,
							} satisfies CommandStatusOutput,
						]
					}
				} else {
					status = awaited as typeof status
				}
			} else {
				status = await manager.status({ jobId: typed.jobId, waitMs })
			}
			const statusWaitedMs = Math.max(0, Date.now() - statusStartedAtMs)
			if (!status.ok) {
				// ACT-CLINEMM-P0-HELD-TERMINAL-EVICTION-CONSERVATION01:
				// the manager returned `unknown_job` — the heavy
				// terminal snapshot was evicted by the bounded FIFO
				// (see command-job-manager.ts:2770-2782). The
				// pre-fix code returned the early error WITHOUT
				// consulting the BCB, leaving the held obligation
				// permanently unresolvable.
				//
				// Bounded repair: consult the
				// BackgroundNotifyCoordinator's compact terminal-
				// receipt store. If a receipt exists for this
				// jobId AND the supplied owner triple matches,
				// the BCB drains the obligation through the
				// canonical observation path (Path B
				// `resolveObligation` for notify=true, Path C
				// `consumeNonNotifyTerminalObservation` for
				// fire-and-forget) and returns a TRUTHFUL response
				// that distinguishes:
				//
				//   - state: receipt.terminalState (canonical fact)
				//   - exitCode: receipt.exitCode     (when present)
				//   - signal: receipt.signal         (when present)
				//   - outputRetained: false          (truthful: heavy
				//                                    output evicted)
				//   - observation: "evicted_receipt" (load-bearing
				//                                    distinction)
				//
				// If the receipt is absent (the BCB never observed
				// a terminal fact for this jobId), OR the owner
				// doesn't match, fall through to the truthful
				// `unknown_job` response.
				if (options.backgroundNotifyCoordinator && options.resolveActiveOwner) {
					// ACT-CLINEMM-BJCC-03-C1: the receipt drain settles an
					// obligation and is therefore offered ONLY to the OBSERVING
					// owner. A foreign observer supplies no owner triple and
					// falls through to the truthful `unknown_job` response.
					const decision = resolveObservationOwner(context)
					const activeOwner = decision.kind === "resolved" ? decision.owner : undefined
					if (activeOwner) {
						const receiptDecision = options.backgroundNotifyCoordinator.consumeTerminalReceipt({
							jobId: typed.jobId,
							sessionId: activeOwner.sessionId,
							taskId: activeOwner.taskId,
						})
						if (receiptDecision.kind === "resolved") {
							const r = receiptDecision.receipt
							return [
								{
									ok: true,
									jobId: r.jobId,
									// The terminal classification is the
									// canonical fact; the model MUST be
									// able to see it.
									state: r.terminalState,
									elapsedMs: 0,
									deadlineRemainingMs: 0,
									// TRUTHFUL: stdout/stderr were evicted
									// from the manager. Do NOT fabricate
									// them. The model must re-run the
									// command to recover full output.
									stdout: "",
									stderr: "",
									outputTruncated: false,
									...(r.exitCode !== undefined ? { exitCode: r.exitCode } : {}),
									...(r.reason !== undefined && r.reason !== null ? { signal: r.reason } : {}),
									// The receipt is the load-bearing
									// truthful distinction: the heavy
									// output was evicted but the
									// terminal classification was
									// preserved.
									outputRetained: false,
									observation: "evicted_receipt",
								},
							]
						}
						// HTEC01-CORR01 / P0: the receipt store was at
						// cap and refused to record this fact. The
						// BCB recorded an explicit `capacity_drop`
						// disposition (a synthetic receipt) so the
						// obligation is drainable. The response
						// carries the same terminal classification
						// fields as the evicted_receipt path, with
						// the `capacity_drop` observation as the
						// truthful distinction.
						if (receiptDecision.kind === "capacity_drop") {
							const r = receiptDecision.receipt
							return [
								{
									ok: true,
									jobId: r.jobId,
									state: r.terminalState,
									elapsedMs: 0,
									deadlineRemainingMs: 0,
									stdout: "",
									stderr: "",
									outputTruncated: false,
									...(r.exitCode !== undefined ? { exitCode: r.exitCode } : {}),
									...(r.reason !== undefined && r.reason !== null ? { signal: r.reason } : {}),
									outputRetained: false,
									observation: "capacity_drop",
								},
							]
						}
						// ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01
						// (HCE-04 / OOA-01) — ORPHANED OBSERVATION
						// AUTHORITY.
						//
						// The manager returned `unknown_job` and the BCB
						// returned the EXPLICIT RECOVERY DISPOSITION
						// `observation_unavailable` — meaning the BCB still
						// OWNS an outstanding observation obligation for
						// this jobId but has NO terminal receipt to back it
						// (the job terminalized without ever producing
						// `command_job_terminal_committed`, and its
						// registry backing has since been reclaimed).
						//
						// Returning a bare `unknown_job` here would be
						// truthful about the REGISTRY but SILENT about
						// the outstanding OBSERVATION AUTHORITY, leaving
						// the agent to retry the same unobservable
						// condition forever. The explicit disposition is
						// surfaced instead, so the agent learns the
						// outcome is `observation_unavailable` — a
						// truthful ground on which to stop retrying and
						// transition to explicit blocked / failed
						// quiescence.
						//
						// NO FABRICATED SUCCESS: no terminal state, no exit
						// code and no output are reconstructed. The
						// terminal classification is genuinely unknown.
						if (receiptDecision.kind === "observation_unavailable") {
							return [
								{
									ok: false,
									jobId: typed.jobId,
									error: `observation_unavailable: ${typed.jobId}`,
									observation: "observation_unavailable",
									state: undefined,
									exitCode: undefined,
									stdout: "",
									stderr: "",
									outputRetained: false,
									outputTruncated: false,
								},
							]
						}
						// owner_mismatch or not_present: fall through
						// to the truthful unknown_job response.
					}
				}
				return [{ ok: false, error: `unknown_job: ${typed.jobId}` }]
			}
			const snap = status.snapshot
			// ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2
			// (W2): record the observation this invocation ACTUALLY made. It
			// is keyed by the runtime-generated invocation identity and never
			// appears in the returned payload, so the runtime — and only the
			// runtime — can correlate it with THIS tool call. A terminal job,
			// a zero budget and a non-blocking path all record the truthful
			// fact that no delegated wait occurred.
			recordDelegatedWaitObservation(context?.toolCallId, {
				jobId: typed.jobId,
				requestedWaitMs: waitMs,
				waitedMs: statusWaitedMs,
				stillRunning: snap.state === "running",
			})
			// ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01:
			// Nonterminal-observation reconciliation. When the manager
			// snapshot's state is `"running"`, fire the host's
			// `onRunningObserved` callback so the
			// `backgroundCommandJobStates` projection map is reconciled
			// from any stale terminal value (e.g. a one-shot
			// `command_job_containment_failed` emit that fired while the
			// job was actually still alive) back to `"running"`. The
			// callback is OPTIONAL: production code wires it via
			// `vscode-runtime-builder.ts:277-282` and the host's
			// `SdkController.updateBackgroundCommandState(true, jobId)`
			// semantics. The callback is FIRE-AND-FORGET (no awaited
			// promise) so the tool's return payload is not blocked on
			// the projection reconciliation; the next
			// `getStateToPostToWebview()` post picks up the change.
			// Terminal observations do NOT fire the callback — the
			// existing Path A / B / C / C' terminal drain is the
			// terminal authority, and reasserting `running` would
			// race the terminal listener.
			if (snap.state === "running") {
				// ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01
				// (RCNC02-05/06/07): pass the manager's liveness
				// evidence to the host. The manager snapshot
				// state is `"running"`, so the job is alive in
				// `manager.active`. The host's
				// `updateBackgroundCommandState` uses this
				// evidence to authorize the bounded fix's
				// load-bearing reconciliation path: a `running`
				// write that overwrites a terminal projection
				// is permitted ONLY when the manager confirms
				// the job is alive. A delayed stale observation
				// (after a genuine terminal publication) cannot
				// produce a manager-`running` snapshot because
				// the manager's `finalize()` has already moved
				// the job to `this.terminal`.
				//
				// RCNC02-07 (currentness): the bounded fix's
				// currentness gap is closed at the observation
				// site (this method) AND at the controller's
				// writer (see `updateBackgroundCommandState`).
				// The callback's evidence is a Boolean assertion
				// that the snapshot's state was "running" at
				// the time of the snapshot; the controller's
				// writer re-checks via the manager's
				// `isJobActive(jobId)` method at the moment of
				// the write, closing the structural gap the
				// Factory reviewer identified.
				options.onRunningObserved?.(typed.jobId, { isLiveInManager: true })
			}
			// ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01:
			// Path B resolution. When this status call observes a
			// TERMINAL state on a job that was registered with
			// notifyOnCompletion=true, drain the obligation marker so
			// the completion-barrier can release the held `completed`
			// phase. `containment_failed` is the explicit "no wake"
			// trigger (matches the Path A consumer at
			// `vscode-run-commands-tool.ts`).
			//
			// Owner identity is resolved from the active session so a
			// stale poll from a different session cannot drain a marker
			// it does not own. This matches the Path A consumeTerminal
			// owner-mismatch check at
			// `background-notify-coordinator.ts:382-388`.
			//
			// ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01
			// (H1): when the originating turn's call is the notify-owned
			// blocking-wait shape (waitMs>0 + hasActiveNotify=true),
			// Path B is SUPPRESSED. The wake listener owns the marker
			// drain. Suppressing Path B eliminates the fire-and-forget
			// race between consumeTerminal (Path A) and
			// resolveObligation (Path B) — both call paths can no longer
			// race to drain the marker for the same originating turn.
			//
			// ACT-CLINEMM-AUTHORITATIVE-ASYNC-WAIT-01 (AAW-01):
			// the suppression is now CONDITIONAL on the wait NOT
			// having reached a terminal state. The wait and the wake
			// are two observers of the SAME terminal publication:
			//
			//   - wait reached TERMINAL  -> Path B drains the marker and
			//     the coordinator's `discardQueuedWake` dual-delivery
			//     seam supersedes the already-enqueued wake, so exactly
			//     ONE logical terminal outcome exists (I08). The
			//     originating turn now owns the terminal result.
			//   - wait did NOT reach TERMINAL (budget elapsed, job still
			//     running) -> the marker stays ALIVE, the wake stays the
			//     sole completion authority, and Path B stays SUPPRESSED
			//     exactly as H1 requires. The response carries
			//     `notification: "pending"`.
			//
			// The distinction is made on the state ACTUALLY OBSERVED
			// after the wait, not on the requested wait duration, so
			// both branches are truthful.
			const waitReachedTerminal = notifyOwned && snap.state !== "running" && snap.state !== "containment_failed"
			const suppressPathB = notifyOwned && requestedWaitMs > 0 && !waitReachedTerminal
			if (
				!suppressPathB &&
				options.backgroundNotifyCoordinator &&
				options.resolveActiveOwner &&
				snap.state !== "running" &&
				snap.state !== "containment_failed"
			) {
				// ACT-CLINEMM-BJCC-03-C1: Path B settles (and, through the
				// coordinator's discard arbitration, REMOVES) the owner's
				// terminal wake. The authority is the OBSERVING invocation, so a
				// foreign observer supplies no owner triple and settles nothing.
				const ownerDecision = resolveObservationOwner(context)
				const activeOwner = ownerDecision.kind === "resolved" ? ownerDecision.owner : undefined
				if (activeOwner) {
					// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION01 /
					// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION02:
					// Path B (the notify-owned marker drain) and Path C (the
					// non-notify terminal observation drain) are ONE canonical
					// observation of this job's terminal fact. Both gates are
					// evaluated HERE, against the coordinator state this
					// invocation actually saw; only the SETTLEMENT boundary is
					// delegated (see `settleCanonicalObservation`).
					settleCanonicalObservation(
						{
							jobId: typed.jobId,
							sessionId: activeOwner.sessionId,
							taskId: activeOwner.taskId,
							resolution: "canonical_status_observed",
							// TANC-01-C1-A2 (W1): what the committed handoff
							// must show for THIS observation to be settled.
							toolName: tool.name,
							committedJobState: snap.state,
							resolveNotifyObligation: true,
							// F04: record the GATE, not its observation-time value.
							// The incumbent code evaluated `!hasActiveNotify(jobId)`
							// AFTER Path B; deferral must not reorder it.
							drainNonNotifyObservation: false,
							drainNonNotifyObservationGate: true,
						},
						invocationIdentity,
					)
				}
			}
			// ACT-CLINEMM-POST-CONSUMPTION-COMPLETION-AUTHORITY01:
			// Path C' — drain the non-notify terminal observation
			// EVEN when `snap.state === "containment_failed"`. The
			// `vscode-run-commands-tool.ts:892-912` non-notify record
			// path registers the observation UNCONDITIONALLY for
			// every terminal state, including containment_failed.
			// Path B above keeps the containment_failed exclusion
			// because the notify=true wake has no listener for that
			// terminal class (the wake consumer remains the
			// load-bearing authority for notify=true
			// containment_failed jobs). The non-notify observation,
			// however, has no parallel wake — the owning agent MUST
			// observe the terminal fact (the BCB01 §0.1 second
			// conjunct) before completion can commit. Without this
			// branch the live chronology
			// (HALT_POST_CONSUMPTION_COMPLETION_AUTHORITY) shows
			// the BCB barrier held forever on
			// `unconsumedOwnedTerminalResultsForC10 > 0` for the
			// held containment_failed job, and the second
			// `submit_and_exit` never reaches
			// `task_completion_committed`.
			//
			// Owner-mismatch check is enforced by
			// `BackgroundNotifyCoordinator.consumeNonNotifyTerminalObservation`
			// (same as Path C above).
			if (options.backgroundNotifyCoordinator && options.resolveActiveOwner && snap.state === "containment_failed") {
				// ACT-CLINEMM-BJCC-03-C1: Path C′ drains a non-notify terminal
				// observation — a settlement. It is offered ONLY to the
				// OBSERVING owner; a foreign observer supplies no owner triple.
				const ownerDecision = resolveObservationOwner(context)
				const activeOwner = ownerDecision.kind === "resolved" ? ownerDecision.owner : undefined
				if (activeOwner) {
					if (!options.backgroundNotifyCoordinator.hasActiveNotify(typed.jobId)) {
						settleCanonicalObservation(
							{
								jobId: typed.jobId,
								sessionId: activeOwner.sessionId,
								taskId: activeOwner.taskId,
								resolution: "canonical_status_observed",
								// TANC-01-C1-A2 (W1): the committed handoff must
								// show THIS observation for settlement.
								toolName: tool.name,
								committedJobState: snap.state,
								resolveNotifyObligation: false,
								drainNonNotifyObservation: true,
							},
							invocationIdentity,
						)
					}
				}
			}
			return [
				{
					ok: true,
					jobId: snap.id,
					state: snap.state,
					elapsedMs: snap.elapsedMs,
					deadlineRemainingMs: snap.deadlineRemainingMs,
					stdout: snap.stdout,
					stderr: snap.stderr,
					outputTruncated: snap.outputTruncated,
					// ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01
					// (H1): when the originating turn attempted a
					// notify-owned blocking wait, signal that the wake
					// owns terminal completion. The model MUST NOT call
					// `submit_and_exit` claiming this jobId's terminal
					// result; the wake will provide the terminal result.
					...(suppressPathB ? { notification: "pending" as const } : {}),
					...(snap.exitCode !== undefined ? { exitCode: snap.exitCode } : {}),
					...(snap.signal !== undefined ? { signal: snap.signal } : {}),
				},
			]
		},
	})
	// ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2 (W2):
	// bind the invocation-bound observation store to THIS registered tool
	// object. The binding is symbol-keyed and non-enumerable, so it is not
	// part of the tool's payload surface; a generic tool cannot express it
	// and the runtime only asks the tool it actually dispatched.
	return withDelegatedWaitObservationProducer(tool, {
		takeDelegatedWaitObservation(toolCallId) {
			if (!toolCallId) {
				return undefined
			}
			const observation = delegatedWaitObservations.get(toolCallId)
			delegatedWaitObservations.delete(toolCallId)
			return observation
		},
	})
}

/**
 * `cancel_command` — terminates the owned process tree. MUST be
 * registered through the command-policy adapter: the runtime builder
 * adds `cancel_command` to `toolPolicies` so `requestToolApproval` is
 * invoked, then the existing `getCommandHostAuthorization` flow decides
 * ALLOW / ASK / DENY based on the user's executeSafeCommands setting.
 */
export function createCancelCommandTool(manager: CommandJobManager): AgentTool {
	return createTool({
		name: "cancel_command",
		description:
			"Terminate a long-running shell command previously launched via run_commands. " +
			"Pass the jobId returned by run_commands. The owned process tree is terminated via " +
			"SIGTERM, escalating to SIGKILL after a short grace period. Idempotent: " +
			"re-cancelling an already-terminal or already-cancelled job is a no-op.",
		inputSchema: {
			type: "object",
			properties: {
				jobId: { type: "string", description: "Job identifier returned by run_commands." },
			},
			required: ["jobId"],
		},
		timeoutMs: 10_000,
		retryable: false,
		maxRetries: 0,
		execute: async (input: unknown) => {
			let typed: CancelCommandInput
			try {
				typed = readCancelInput(input)
			} catch (error) {
				return [{ ok: false, error: error instanceof Error ? error.message : String(error) }]
			}
			const result = await manager.cancel({ jobId: typed.jobId })
			if (!result.ok) {
				return [{ ok: false, error: `unknown_job: ${typed.jobId}` }]
			}
			// Observe post-cancel state to surface partial output and
			// exit information to the model.
			const status = await manager.status({ jobId: typed.jobId, waitMs: 0 })
			const out: CancelCommandOutput = {
				ok: true,
				jobId: typed.jobId,
				state: result.state,
			}
			if (status.ok) {
				out.stdout = status.snapshot.stdout
				out.stderr = status.snapshot.stderr
				out.elapsedMs = status.snapshot.elapsedMs
			}
			return [out]
		},
	})
}
