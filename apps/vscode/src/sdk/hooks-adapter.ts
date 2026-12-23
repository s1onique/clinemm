// Bridges Cline's file-based hook scripts into the SDK's runtime hooks.
//
// Runtime hooks use typed in-process lifecycle callbacks:
//   TaskStart        -> beforeRun
//   UserPromptSubmit -> beforeRun with the latest submitted user message
//   PreToolUse       -> beforeTool
//   PostToolUse      -> afterTool
//   TaskComplete     -> afterRun when completed
//   TaskCancel       -> afterRun when aborted
//   beforeModel      -> inject the session-start prime packet (ACT-MYC-CLINEMM02-C-CORRECTION01; identity join fixed in CORRECTION02)
//
// Deferred hooks (NOT wired here): TaskResume, TaskError, SessionShutdown,
// PreCompact, Notification.

import type {
	AgentAfterToolContext,
	AgentBeforeModelContext,
	AgentBeforeToolContext,
	AgentHooks,
	AgentRunLifecycleContext,
	AgentRunStartResult,
	AgentStopControl,
} from "@cline/shared"
import type { ClineMessage } from "@shared/ExtensionMessage"
import { Logger } from "@shared/services/Logger"
import { resolveEffectiveBeforeModelCheckpoint } from "@shared/storage/beforeModelCheckpoint"
import { HookFactory } from "@/core/hooks/hook-factory"
import { getHooksEnabledSafe } from "@/core/hooks/hooks-utils"
import type { StateManager } from "@/core/storage/StateManager"
import {
	buildBeforeModelCheckpointResult,
	createBeforeModelCheckpointState,
	observeBeforeModelCheckpointEvent,
} from "./before-model-checkpoint"
import { resolveMycRecallProvenanceEnabled } from "./dogfood-feature-activation"
import { recordMycEvaluation } from "./myc-evaluation-recorder"
import { getMycPrimeResult } from "./myc-prime-automation"
import {
	isMycPrimeLiveDiagEnabled,
	recordMycPrimeLiveBind,
	recordMycPrimeLiveCapture,
	recordMycPrimeLiveEnter,
	recordMycPrimeLiveInjection,
	recordMycPrimeLiveLookup,
} from "./myc-prime-live-diag"
import {
	MYC_RECALL_AUTHORIZATION,
	MYC_RECALL_PROVENANCE_METADATA_KEY,
	MYC_RECALL_SOURCE_CLASS,
	resolveMycRecallContributionProvenance,
} from "./myc-recall-provenance"

// Per-session flag: once we have injected the prime for a given sessionId
// at iteration 1, subsequent iterations MUST NOT re-inject (the runtime
// has already seen the text and would treat a second injection as
// duplicate context). The Map is keyed by the canonical HOST sessionId
// (snapshot.sessionId — the same key as `runMycPrimeOnSessionStart`'s
// recorder key, which is keyed by `startResult.sessionId` ==
// `CoreSessionConfig.sessionId` in production). Cleared per session via
// `clearPrimeInjectionStateForSession` so it cannot grow unbounded across
// long-running hosts.
const primeInjectedSessionIds = new Map<string, true>()

/**
 * Drop the per-session injection flag for a single host session id.
 * Called by `SdkSessionLifecycle.endActiveSession` when a session is
 * torn down (new install or replace), so the bounded Map stays at most
 * ONE entry per active session — NOT an unbounded growth set across
 * the host's lifetime.
 *
 * Missing entries are a no-op (idempotent). Safe to call on already-
 * cleared ids.
 */
export function clearPrimeInjectionStateForSession(sessionId: string): void {
	primeInjectedSessionIds.delete(sessionId)
}

/**
 * Test-only: clear the per-session injection tracker entirely. The
 * RED/GREEN witnesses for ACT-MYC-CLINEMM02-C-CORRECTION0{1,2} call this
 * in beforeEach so each test starts with a clean injection state. NOT
 * for production use.
 */
export function __resetPrimeInjectionStateForTests(): void {
	primeInjectedSessionIds.clear()
}

export type HookMessageEmitter = (message: ClineMessage) => void

function toStringRecord(input: unknown): Record<string, string> {
	if (input == null || typeof input !== "object" || Array.isArray(input)) {
		return {}
	}
	const result: Record<string, string> = {}
	for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
		result[key] = typeof value === "string" ? value : JSON.stringify(value)
	}
	return result
}

function mapStopControl(hookOutput: {
	cancel?: boolean
	errorMessage?: string
	contextModification?: string
}): AgentStopControl | undefined {
	if (!hookOutput.cancel) {
		return undefined
	}
	// A cancelling hook's contextModification is never injected as context;
	// it serves as the fallback explanation when no errorMessage was given.
	const reason = hookOutput.errorMessage?.trim() || hookOutput.contextModification?.trim() || undefined
	return {
		stop: true,
		reason,
	}
}

/**
 * Maps a hook's output to a stop-or-context result: cancel stops the run (its
 * message travels as the reason, never as context), otherwise
 * contextModification is returned for injection as a <hook_context> block.
 * HookFactory already truncates contextModification at 50KB.
 */
function mapStopOrContextResult(hookOutput: {
	cancel?: boolean
	errorMessage?: string
	contextModification?: string
}): AgentRunStartResult | undefined {
	const stopControl = mapStopControl(hookOutput)
	if (stopControl) {
		return stopControl
	}
	const contextModification = hookOutput.contextModification?.trim()
	return contextModification ? { appendContext: contextModification } : undefined
}

function taskIdFromSnapshot(snapshot: AgentRunLifecycleContext["snapshot"]): string {
	return snapshot.conversationId ?? snapshot.runId ?? snapshot.agentId
}

function textFromMessageContent(content: readonly { type: string; text?: string }[]): string {
	return content
		.filter((part) => part.type === "text" && typeof part.text === "string")
		.map((part) => part.text)
		.join("")
}

function latestUserPrompt(ctx: AgentRunLifecycleContext): string {
	for (let index = ctx.snapshot.messages.length - 1; index >= 0; index -= 1) {
		const message = ctx.snapshot.messages[index]
		// Injected hook-context blocks are user-role messages with a system
		// display role; feeding one back to a hook as "the prompt" would hand
		// hooks their own previous output.
		if (message?.role === "user" && message.metadata?.displayRole !== "system") {
			return textFromMessageContent(message.content)
		}
	}
	return ""
}

function buildHookStatusMessage(opts: {
	hookName: string
	status: "running" | "completed" | "failed" | "cancelled"
	toolName?: string
	ts?: number
}): ClineMessage {
	return {
		ts: opts.ts ?? Date.now(),
		type: "say",
		say: "hook_status",
		text: JSON.stringify({
			hookName: opts.hookName,
			...(opts.toolName && { toolName: opts.toolName }),
			status: opts.status,
		}),
		partial: false,
	}
}

export function buildAgentHooks(
	stateManager: StateManager,
	emitHookMessage?: HookMessageEmitter,
	sessionWorkspaceRoot?: string,
	/**
	 * ACT-MYC-CLINEMM-AUTOMATIC-PRIME-LIVE-BOUNDARY-CAPTURE01: optional
	 * canonical host sessionId. When provided AND the live diagnostic is
	 * enabled, the BIND observation is recorded against this id so a
	 * post-capture join can compare it against the operator's captured
	 * MYC_SESSION_ID and against the later `enter.sessionId` from
	 * `beforeModel`. When omitted (or diagnostics disabled), the
	 * observation is a no-op — zero state writes, zero log lines, zero
	 * request mutations. Production callers in
	 * `sdk-session-config-builder.ts` pass `config.sessionId`.
	 */
	bindSessionId?: string,
): AgentHooks {
	const hooksEnabled = () => getHooksEnabledSafe(stateManager.getGlobalSettingsKey("hooksEnabled"))
	// ACT-CLINEMM-BEFOREMODEL-OPERATOR-CHECKPOINT-01: the EFFECTIVE
	// operator checkpoint configuration is resolved and FROZEN HERE — at
	// hook-bag construction time, which is once per SDK session.
	//
	// Freezing here is what makes "edits made during an active task
	// apply to the next new task, not halfway through an existing one"
	// true: the running session keeps the configuration it was built
	// with, and the next session picks up the new values.
	//
	// The resolver requires ALL of: the parent Hooks feature enabled, the
	// checkpoint toggle enabled, non-empty prompt text, and a valid
	// positive integer interval. A malformed persisted value degrades to
	// "not effective" (fail closed) and can never modify a request.
	const beforeModelCheckpointConfig = resolveEffectiveBeforeModelCheckpoint({
		hooksEnabled: getHooksEnabledSafe(stateManager.getGlobalSettingsKey("hooksEnabled")),
		enabled: stateManager.getGlobalSettingsKey("beforeModelCheckpointEnabled"),
		text: stateManager.getGlobalSettingsKey("beforeModelCheckpointText"),
		interval: stateManager.getGlobalSettingsKey("beforeModelCheckpointInterval"),
	})
	// Per-session state owned by THIS hook instance. A fresh session
	// builds a fresh hook bag, so the counter resets — there is no
	// module-global counter.
	const beforeModelCheckpointState = createBeforeModelCheckpointState()
	// The session key scopes the deterministic checkpoint message id. It
	// falls back to the runtime's own ids when the host did not supply
	// one.
	const beforeModelCheckpointSessionKey = bindSessionId ?? "session"
	// Session-scoped discovery: the session's root is not always among the
	// window's workspace folders (e.g. the chat-workspace fallback when no
	// folder is open), so the factory also scans this session's own workspace.
	const createFactory = () => new HookFactory({ sessionWorkspaceRoot })

	// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-LIVE-BOUNDARY-CAPTURE01: fire the
	// BIND observation up-front so a missing BIND event in the captured
	// trace is unambiguous evidence of "the runtime was never given a
	// hook bag" (Case A), not "the bag was built but never invoked".
	if (bindSessionId) {
		recordMycPrimeLiveBind(bindSessionId)
	}

	// ACT-CLINEMM-BEFOREMODEL-OPERATOR-CHECKPOINT-01: the pre-existing
	// MYC prime injection, extracted verbatim into its own closure so the
	// `beforeModel` hook can COMPOSE the operator checkpoint with it.
	// The prime's behaviour (including its diagnostics) is UNCHANGED.
	const runPrimeBeforeModel = async (
		ctx: AgentBeforeModelContext,
	): Promise<{ messages?: readonly import("@cline/shared").AgentMessage[]; options?: Record<string, unknown> } | undefined> => {
		try {
			// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-LIVE-BOUNDARY-CAPTURE01:
			// fire the ENTER observation before any short-circuit.
			// The discriminator tree in ACT §17 needs the ENTER
			// event to be present even when the body short-circuits
			// on iteration>1 or missing sessionId, otherwise Case
			// A ("hook never installed") is indistinguishable
			// from Case C ("hook installed and fired, but
			// `snapshot.sessionId` was undefined"). The
			// `__no_session__` sentinel is the same key the
			// downstream `recordMycPrimeLiveLookup`/`Injection`
			// calls already use, so a post-capture join finds
			// every observation under the same key.
			if (isMycPrimeLiveDiagEnabled()) {
				const enterKey = ctx.snapshot.sessionId ?? ctx.snapshot.conversationId ?? "__no_session__"
				recordMycPrimeLiveEnter(enterKey, ctx.snapshot.sessionId, ctx.snapshot.iteration)
			}
			// Iteration gate: only inject on the very first model
			// request of the run. Later iterations would duplicate
			// the prime (it is already in the conversation).
			if (ctx.snapshot.iteration > 1) {
				if (isMycPrimeLiveDiagEnabled()) {
					const sid = ctx.snapshot.sessionId ?? ctx.snapshot.conversationId
					if (sid) {
						recordMycPrimeLiveLookup(sid, {
							attempted: true,
							snapshotSessionIdPresent: ctx.snapshot.sessionId !== undefined,
							matchedRecordedSession: getMycPrimeResult(sid) !== undefined,
							recordedPrimeFound: (() => {
								const r = getMycPrimeResult(sid)
								return Boolean(r && r.status === "ok" && r.text)
							})(),
							iteration: ctx.snapshot.iteration,
							// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-LIVE-BOUNDARY-CAPTURE01:
							// record the actual lookup key so a post-capture
							// join can tell `snapshot.sessionId` lookups from
							// `conversationId` fallbacks. In this branch
							// `sid` is exactly the post-fallback key.
							lookupKey: sid,
						})
						recordMycPrimeLiveInjection(sid, {
							attempted: true,
							injected: false,
							reason: "iteration_not_first",
							iteration: ctx.snapshot.iteration,
						})
					}
				}
				return undefined
			}
			// CORRECTION02: use the HOST sessionId, not the
			// agent conversationId. The fallback to conversationId
			// is ONLY for hand-built partial snapshots / test
			// fixtures that predate CORRECTION02 — in production,
			// every live snapshot carries `sessionId` (populated
			// from `AgentRuntimeConfig.sessionId`).
			const sessionId = ctx.snapshot.sessionId ?? ctx.snapshot.conversationId
			if (!sessionId) {
				if (isMycPrimeLiveDiagEnabled()) {
					recordMycPrimeLiveLookup("__no_session__", {
						attempted: true,
						snapshotSessionIdPresent: false,
						matchedRecordedSession: false,
						recordedPrimeFound: false,
						iteration: ctx.snapshot.iteration,
						// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-LIVE-BOUNDARY-CAPTURE01:
						// the lookup key is `__no_session__` here because
						// both `snapshot.sessionId` and
						// `snapshot.conversationId` are absent.
						lookupKey: "__no_session__",
					})
					recordMycPrimeLiveInjection("__no_session__", {
						attempted: true,
						injected: false,
						reason: "no_session_id",
						iteration: ctx.snapshot.iteration,
					})
				}
				return undefined
			}
			// ACT-MYC-CLINEMM03-LIVE-DIAG01: observe the recorder
			// lookup BEFORE deciding injection. This is the
			// discriminator between
			//   acquisition=ok & lookup.recordedPrimeFound=false
			// (identity/join boundary; HALT_LIVE_PRIME_LOOKUP_MISS)
			// and
			//   acquisition=ok & lookup.recordedPrimeFound=true
			// (correct identity, recorder populated).
			if (isMycPrimeLiveDiagEnabled()) {
				const recordedForLookup = getMycPrimeResult(sessionId)
				const primeFoundForLookup = Boolean(
					recordedForLookup && recordedForLookup.status === "ok" && recordedForLookup.text,
				)
				recordMycPrimeLiveLookup(sessionId, {
					attempted: true,
					snapshotSessionIdPresent: ctx.snapshot.sessionId !== undefined,
					matchedRecordedSession: recordedForLookup !== undefined,
					recordedPrimeFound: primeFoundForLookup,
					iteration: ctx.snapshot.iteration,
					// ACT-MYC-CLINEMM-AUTOMATIC-PRIME-LIVE-BOUNDARY-CAPTURE01:
					// record the post-fallback lookup key. When
					// `snapshot.sessionId` is undefined, this is
					// `snapshot.conversationId`; when it is defined,
					// this is `snapshot.sessionId` itself. The
					// discriminator tree can compare `lookupKey`
					// against `bind.sessionId` to detect a key
					// mismatch (Case B).
					lookupKey: sessionId,
				})
				// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: record
				// the prime LOOKUP at the existing production
				// boundary (the prime diagnostic lookup site).
				// The recorder is dogfood-only (a strict no-op when
				// disabled) and records bounded metadata only. The
				// lookup is recorded against the SAME session id
				// the lookup used, so the injection event
				// correlates with its real session.
				recordMycEvaluation(sessionId, "prime_lookup", {
					toolName: "myc_prime",
					resultClass: primeFoundForLookup ? "success" : "empty",
					resultCount: primeFoundForLookup ? 1 : 0,
					detail: primeFoundForLookup ? "recorded_prime_found" : "recorded_prime_missing",
				})
			}
			// Per-session dedupe: even if iteration=1 fires twice
			// (defensive), only inject once.
			if (primeInjectedSessionIds.has(sessionId)) {
				if (isMycPrimeLiveDiagEnabled()) {
					recordMycPrimeLiveInjection(sessionId, {
						attempted: true,
						injected: false,
						reason: "already_injected",
						iteration: ctx.snapshot.iteration,
					})
				}
				return undefined
			}
			const recorded = getMycPrimeResult(sessionId)
			if (!recorded) {
				if (isMycPrimeLiveDiagEnabled()) {
					recordMycPrimeLiveInjection(sessionId, {
						attempted: true,
						injected: false,
						reason: "no_recorded_prime",
						iteration: ctx.snapshot.iteration,
					})
				}
				primeInjectedSessionIds.set(sessionId, true)
				return undefined
			}
			if (recorded.status !== "ok" || !recorded.text) {
				if (isMycPrimeLiveDiagEnabled()) {
					recordMycPrimeLiveInjection(sessionId, {
						attempted: true,
						injected: false,
						reason: "prime_empty",
						iteration: ctx.snapshot.iteration,
					})
				}
				primeInjectedSessionIds.set(sessionId, true)
				return undefined
			}
			primeInjectedSessionIds.set(sessionId, true)
			// ACT-CLINEMM-HAA-05-02: the provenance of the recall this
			// contribution CONSUMES — resolved from the SAME recorded result
			// whose text is injected below (never from a later lookup). The
			// binding is verified against the consumed content, so a KNOWN
			// INCONSISTENT binding is degraded and never presented as a valid
			// scoped contribution. When the capability is OFF this is
			// `undefined` and the incumbent packet + options are byte-identical.
			const recallProvenance = resolveMycRecallProvenanceEnabled()
				? resolveMycRecallContributionProvenance(recorded, sessionId)
				: undefined
			// Build a synthetic user message that carries the
			// prime packet. The runtime will REPLACE the request
			// messages with this returned array (per
			// agent-runtime.ts:1937-1939: `if (result?.messages)
			// { request = { ...request, messages: cloneMessages(result.messages) } }`).
			// We therefore must include the ORIGINAL messages
			// (the user's prompt) so the model still sees it.
			const packetText =
				// ACT-CLINEMM-HAA-05-02 (R3): a provider requires a user-role
				// envelope for this contribution, so the data-only source class
				// is made EXPLICIT in the model-facing representation. This is a
				// classification, not an enforcement claim: the host's own
				// authorization remains the sole authority.
				(recallProvenance
					? `<prime_packet source="myc" session="${sessionId}" ts="${recorded.ts}" source_class="${MYC_RECALL_SOURCE_CLASS}" authorization="${MYC_RECALL_AUTHORIZATION}">\n`
					: `<prime_packet source="myc" session="${sessionId}" ts="${recorded.ts}">\n`) +
				recorded.text +
				`\n</prime_packet>`
			const primeMessage = {
				id: `prime-${sessionId}-${recorded.ts}`,
				role: "user" as const,
				content: [
					{
						type: "text" as const,
						text: packetText,
					},
				],
				createdAt: recorded.ts,
			}
			const result: {
				messages: typeof ctx.request.messages
				options?: Record<string, unknown>
			} = {
				messages: [...ctx.request.messages, primeMessage],
			}
			// ACT-MYC-CLINEMM03-LIVE-DIAG01: when diagnostic mode
			// is enabled, stamp a stable captureId onto the
			// request metadata so downstream provider-capture
			// stages (CLINE_CAPTURE_PROVIDER_REQUEST=summary|full,
			// CLINE_CAPTURE_WIRE=true) write files keyed by this
			// id. Existing metadata is PRESERVED by structural
			// merge: existing keys (`existing`, etc.) survive
			// intact; only `captureId`, `sessionId`, `iteration`,
			// and `mycPrimeDiag` are added/overridden.
			if (isMycPrimeLiveDiagEnabled()) {
				const captureId = `mycprime-${sessionId}-${recorded.ts}`
				const existingOptions =
					ctx.request.options && typeof ctx.request.options === "object"
						? (ctx.request.options as Record<string, unknown>)
						: {}
				const existingMetadata =
					existingOptions.metadata && typeof existingOptions.metadata === "object"
						? (existingOptions.metadata as Record<string, unknown>)
						: {}
				const mergedMetadata: Record<string, unknown> = {
					...existingMetadata,
					captureId,
					sessionId,
					iteration: ctx.snapshot.iteration,
					mycPrimeDiag: true,
				}
				result.options = {
					...existingOptions,
					metadata: mergedMetadata,
				}
				recordMycPrimeLiveInjection(sessionId, {
					attempted: true,
					injected: true,
					reason: "ok",
					packetBytes: Buffer.byteLength(packetText, "utf8"),
					iteration: ctx.snapshot.iteration,
				})
				recordMycPrimeLiveCapture(sessionId, {
					captureId,
					aiSdkPromptObserved: true,
				})
			}
			// ACT-CLINEMM-HAA-05-02 (R2): attach the recall provenance to the
			// EXISTING request-metadata bag — the same transport-side
			// correlation channel the AG-04 carrier uses, never a provider
			// payload field. The record is under its OWN key, DISTINCT from the
			// AG-04 instruction provenance, and existing metadata (including
			// the diagnostic stamp above) is PRESERVED by structural merge.
			if (recallProvenance) {
				const existingOptions =
					result.options ??
					(ctx.request.options && typeof ctx.request.options === "object"
						? (ctx.request.options as Record<string, unknown>)
						: {})
				const existingMetadata =
					existingOptions.metadata && typeof existingOptions.metadata === "object"
						? (existingOptions.metadata as Record<string, unknown>)
						: {}
				result.options = {
					...existingOptions,
					metadata: {
						...existingMetadata,
						[MYC_RECALL_PROVENANCE_METADATA_KEY]: recallProvenance,
					},
				}
			}
			// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: record the
			// prime INJECTION (and the SEPARATE model-context
			// delivery observation) at the existing production
			// boundary. The two observations are kept DISTINCT:
			//
			//   - `prime_injection`             — the packet was built
			//     and handed to the runtime.
			//   - `prime_model_context_delivery` — the packet reached
			//     the MODEL request context.
			//
			// Only the measurable byte size is recorded — NEVER the
			// packet text, never the prime text.
			recordMycEvaluation(sessionId, "prime_injection", {
				toolName: "myc_prime",
				resultClass: "success",
				resultCount: 1,
				outputBytes: Buffer.byteLength(packetText, "utf8"),
				detail: "ok",
			})
			recordMycEvaluation(sessionId, "prime_model_context_delivery", {
				toolName: "myc_prime",
				resultClass: "success",
				resultCount: 1,
				outputBytes: Buffer.byteLength(packetText, "utf8"),
				detail: "ok",
			})
			return result
		} catch (error) {
			// Never throw — DEGRADED_WITH_DIAGNOSTIC.
			Logger.warn("[HooksAdapter] beforeModel prime injection failed:", error)
			return undefined
		}
	}

	return {
		// ACT-CLINEMM-BEFOREMODEL-OPERATOR-CHECKPOINT-01: observe the
		// runtime's event stream to count COMPLETED tool-using assistant
		// turns.
		//
		// The runtime emits `turn-finished` with `toolCallCount > 0` AFTER
		// the assistant turn's tool results have been delivered, so this
		// counts finished tool-using TURNS — not tool calls, not provider
		// attempts and not UI updates. A turn that issued three tool calls
		// counts as ONE turn; a turn with zero tool calls does not advance
		// the counter at all.
		//
		// The observer is failure-isolated: a throwing observer can never
		// influence the run.
		onEvent: (event) => {
			try {
				observeBeforeModelCheckpointEvent(beforeModelCheckpointState, event)
			} catch (error) {
				Logger.warn("[HooksAdapter] beforeModel checkpoint event observer failed:", error)
			}
		},

		async beforeRun(ctx: AgentRunLifecycleContext): Promise<AgentRunStartResult | undefined> {
			const taskStart = await runTaskStart(ctx, hooksEnabled, createFactory, emitHookMessage)
			if (taskStart?.stop) {
				return taskStart
			}
			const promptSubmit = await runUserPromptSubmit(ctx, hooksEnabled, createFactory, emitHookMessage)
			if (promptSubmit?.stop) {
				return promptSubmit
			}
			const appendContext = [taskStart?.appendContext, promptSubmit?.appendContext]
				.filter((text): text is string => Boolean(text?.trim()))
				.join("\n\n")
			return appendContext ? { appendContext } : undefined
		},

		// ACT-MYC-CLINEMM02-C-CORRECTION01: inject the session-start
		// `myc prime` packet into the FIRST model request so the agent
		// has model-visible memory of the prime. Subsequent iterations
		// must NOT re-inject (the prime text is already part of the
		// conversation history after iteration 1). The singleton is
		// populated by `SdkSessionLifecycle.startNewSession`'s awaited
		// `onMycPrimeRequested` callback BEFORE the lifecycle returns
		// `started` — so this hook always finds a recorded result by
		// the time the first model request fires.
		//
		// ACT-MYC-CLINEMM02-C-CORRECTION02 — IDENTITY JOIN FIX.
		// The lookup key is `snapshot.sessionId` (the host-owned
		// session id from `CoreSessionConfig.sessionId`,
		// surfaced via `AgentRuntimeConfig.sessionId`), NOT
		// `snapshot.conversationId` (the agent transcript id
		// auto-generated by `ConversationStore` as
		// `conv_<ts>_<rand>`). In production these are two
		// DIFFERENT identity layers; the prime recorder is
		// keyed by the host sessionId, so the lookup MUST use
		// the same key or the prime is never found.
		// Fallback to `conversationId` is kept ONLY for the
		// pre-CORRECTION02 synthetic-id test fixture (where
		// the two ids happen to be equal by construction); in
		// production `snapshot.sessionId` is always populated
		// by the live runtime.
		//
		// Failure modes (all DEGRADED_WITH_DIAGNOSTIC, never throw):
		//   - no myc prime recorded (status="skipped"/"failed"/"ok" but
		//     no text)   -> no messages replacement; pass through.
		//   - sessionId already injected -> no messages replacement.
		//   - runtime iteration > 1     -> no messages replacement.
		async beforeModel(
			ctx: AgentBeforeModelContext,
		): Promise<
			{ messages?: readonly import("@cline/shared").AgentMessage[]; options?: Record<string, unknown> } | undefined
		> {
			// ACT-CLINEMM-BEFOREMODEL-OPERATOR-CHECKPOINT-01: the
			// operator checkpoint is COMPOSED with the pre-existing MYC
			// prime hook. The prime result is computed first (its
			// behaviour is unchanged), then the checkpoint is appended to
			// whichever message list the prime produced.
			//
			// Composition rules:
			//   - the prime's messages are the base when the prime
			//     injected; otherwise the ORIGINAL request messages are
			//     the base,
			//   - the prime's `options` (the diagnostic metadata stamp) are
			//     PRESERVED verbatim,
			//   - the checkpoint is APPENDED last, so the original
			//     messages and their ordering are preserved and the
			//     checkpoint never lands inside a tool-call/tool-result
			//     pair,
			//   - when the feature is disabled the prime result is
			//     returned UNCHANGED — the provider request is conserved.
			try {
				const primeResult = await runPrimeBeforeModel(ctx)
				const checkpointResult = buildBeforeModelCheckpointResult(
					beforeModelCheckpointState,
					beforeModelCheckpointConfig,
					ctx,
					beforeModelCheckpointSessionKey,
				)
				if (!checkpointResult?.messages) {
					// No checkpoint contribution: the prime result (which may
					// be `undefined`) is returned UNCHANGED.
					return primeResult
				}
				// The checkpoint contribution is exactly ONE appended message.
				// It is appended AFTER the prime's messages so that the
				// original messages, the prime and the checkpoint all keep
				// their relative order.
				const checkpointMessage = checkpointResult.messages[checkpointResult.messages.length - 1]
				const baseMessages = primeResult?.messages ?? ctx.request.messages
				const composed: {
					messages: readonly import("@cline/shared").AgentMessage[]
					options?: Record<string, unknown>
				} = {
					messages: [...baseMessages, checkpointMessage],
				}
				if (primeResult?.options) {
					composed.options = primeResult.options
				}
				return composed
			} catch (error) {
				// Never throw — DEGRADED_WITH_DIAGNOSTIC.
				Logger.warn("[HooksAdapter] beforeModel failed:", error)
				return undefined
			}
		},

		async beforeTool(
			ctx: AgentBeforeToolContext,
		): Promise<{ stop?: boolean; reason?: string; appendContext?: string } | undefined> {
			let runningTs: number | undefined
			try {
				if (!hooksEnabled()) {
					return undefined
				}

				const taskId = taskIdFromSnapshot(ctx.snapshot)
				const toolName = ctx.toolCall.toolName
				const factory = createFactory()
				const runner = await factory.create("PreToolUse", taskId, toolName)
				if (runner.isNoOp) {
					return undefined
				}

				const runningMsg = buildHookStatusMessage({ hookName: "PreToolUse", toolName, status: "running" })
				runningTs = runningMsg.ts
				emitHookMessage?.(runningMsg)

				const result = await runner.run({
					taskId,
					preToolUse: {
						toolName,
						parameters: toStringRecord(ctx.input),
					},
				})

				emitHookMessage?.(
					buildHookStatusMessage({
						hookName: "PreToolUse",
						toolName,
						status: result.cancel ? "cancelled" : "completed",
						ts: runningTs,
					}),
				)
				return mapStopOrContextResult(result)
			} catch (error) {
				emitHookMessage?.(
					buildHookStatusMessage({
						hookName: "PreToolUse",
						toolName: ctx.toolCall.toolName,
						status: "failed",
						ts: runningTs,
					}),
				)
				Logger.error("[HooksAdapter] beforeTool hook failed:", error)
				return undefined
			}
		},

		async afterTool(ctx: AgentAfterToolContext): Promise<
			| {
					stop?: boolean
					reason?: string
					appendContext?: string
			  }
			| undefined
		> {
			let runningTs: number | undefined
			try {
				if (!hooksEnabled()) {
					return undefined
				}

				const taskId = taskIdFromSnapshot(ctx.snapshot)
				const toolName = ctx.toolCall.toolName
				const factory = createFactory()
				const runner = await factory.create("PostToolUse", taskId, toolName)
				if (runner.isNoOp) {
					return undefined
				}

				const runningMsg = buildHookStatusMessage({ hookName: "PostToolUse", toolName, status: "running" })
				runningTs = runningMsg.ts
				emitHookMessage?.(runningMsg)

				const result = await runner.run({
					taskId,
					postToolUse: {
						toolName,
						parameters: toStringRecord(ctx.input),
						result: String(ctx.result.output ?? ""),
						success: !ctx.result.isError,
						executionTimeMs: ctx.durationMs,
					},
				})

				emitHookMessage?.(
					buildHookStatusMessage({
						hookName: "PostToolUse",
						toolName,
						status: result.cancel ? "cancelled" : "completed",
						ts: runningTs,
					}),
				)
				return mapStopOrContextResult(result)
			} catch (error) {
				emitHookMessage?.(
					buildHookStatusMessage({
						hookName: "PostToolUse",
						toolName: ctx.toolCall.toolName,
						status: "failed",
						ts: runningTs,
					}),
				)
				Logger.error("[HooksAdapter] afterTool hook failed:", error)
				return undefined
			}
		},

		async afterRun(ctx): Promise<void> {
			let hookName: "TaskComplete" | "TaskCancel" | undefined
			let runningTs: number | undefined
			try {
				if (!hooksEnabled()) {
					return
				}

				hookName =
					ctx.result.status === "completed"
						? "TaskComplete"
						: ctx.result.status === "aborted"
							? "TaskCancel"
							: undefined
				if (!hookName) {
					return
				}

				const taskId = taskIdFromSnapshot(ctx.snapshot)
				const factory = createFactory()
				const runner = await factory.create(hookName, taskId)
				if (runner.isNoOp) {
					return
				}

				const runningMsg = buildHookStatusMessage({ hookName, status: "running" })
				runningTs = runningMsg.ts
				emitHookMessage?.(runningMsg)

				if (hookName === "TaskComplete") {
					await runner.run({
						taskId,
						taskComplete: {
							taskMetadata: {
								taskId,
								ulid: "",
								initialTask: "",
								result: ctx.result.outputText,
							},
						},
					})
				} else {
					await runner.run({
						taskId,
						taskCancel: {
							taskMetadata: {
								taskId,
								ulid: "",
								initialTask: "",
								completionStatus: "cancelled",
							},
						},
					})
				}

				emitHookMessage?.(buildHookStatusMessage({ hookName, status: "completed", ts: runningTs }))
			} catch (error) {
				emitHookMessage?.(
					buildHookStatusMessage({ hookName: hookName ?? "TaskComplete", status: "failed", ts: runningTs }),
				)
				Logger.error("[HooksAdapter] afterRun hook failed:", error)
			}
		},
	}
}

async function runTaskStart(
	ctx: AgentRunLifecycleContext,
	hooksEnabled: () => boolean,
	createFactory: () => HookFactory,
	emitHookMessage?: HookMessageEmitter,
): Promise<AgentRunStartResult | undefined> {
	let runningTs: number | undefined
	try {
		if (!hooksEnabled()) {
			return undefined
		}

		const taskId = taskIdFromSnapshot(ctx.snapshot)
		const factory = createFactory()
		const runner = await factory.create("TaskStart", taskId)
		if (runner.isNoOp) {
			return undefined
		}

		const runningMsg = buildHookStatusMessage({ hookName: "TaskStart", status: "running" })
		runningTs = runningMsg.ts
		emitHookMessage?.(runningMsg)

		const result = await runner.run({
			taskId,
			taskStart: {
				taskMetadata: {
					taskId,
					ulid: "",
					initialTask: latestUserPrompt(ctx),
				},
			},
		})

		emitHookMessage?.(
			buildHookStatusMessage({
				hookName: "TaskStart",
				status: result.cancel ? "cancelled" : "completed",
				ts: runningTs,
			}),
		)
		return mapStopOrContextResult(result)
	} catch (error) {
		emitHookMessage?.(buildHookStatusMessage({ hookName: "TaskStart", status: "failed", ts: runningTs }))
		Logger.error("[HooksAdapter] beforeRun (TaskStart) hook failed:", error)
		return undefined
	}
}

async function runUserPromptSubmit(
	ctx: AgentRunLifecycleContext,
	hooksEnabled: () => boolean,
	createFactory: () => HookFactory,
	emitHookMessage?: HookMessageEmitter,
): Promise<AgentRunStartResult | undefined> {
	let runningTs: number | undefined
	try {
		if (!hooksEnabled()) {
			return undefined
		}

		const taskId = taskIdFromSnapshot(ctx.snapshot)
		const factory = createFactory()
		const runner = await factory.create("UserPromptSubmit", taskId)
		if (runner.isNoOp) {
			return undefined
		}

		const runningMsg = buildHookStatusMessage({ hookName: "UserPromptSubmit", status: "running" })
		runningTs = runningMsg.ts
		emitHookMessage?.(runningMsg)

		const result = await runner.run({
			taskId,
			userPromptSubmit: {
				prompt: latestUserPrompt(ctx),
				attachments: [],
			},
		})

		emitHookMessage?.(
			buildHookStatusMessage({
				hookName: "UserPromptSubmit",
				status: result.cancel ? "cancelled" : "completed",
				ts: runningTs,
			}),
		)
		return mapStopOrContextResult(result)
	} catch (error) {
		emitHookMessage?.(buildHookStatusMessage({ hookName: "UserPromptSubmit", status: "failed", ts: runningTs }))
		Logger.error("[HooksAdapter] beforeRun (UserPromptSubmit) hook failed:", error)
		return undefined
	}
}
