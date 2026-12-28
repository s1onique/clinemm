/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01
 *
 * Extension-host runtime for the model behavior flight recorder.
 *
 * This module owns:
 *   - the SINGLE, centralized bounded recorder instance,
 *   - the live enable/disable toggle (default OFF),
 *   - the dump to JSONL under `context.globalStorageUri`, and
 *   - the bridge that turns SDK observations into trace records.
 *
 * TRUST BINDING
 * -------------
 *   - Default OFF in PUBLIC installs: the recorder is inert until the
 *     operator invokes `cline.debug.toggleModelBehaviorTrace` (or an
 *     explicit ON override is persisted).
 *   - ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: the closed
 *     dogfood runtime profile (`CLINEMM_RUNTIME_PROFILE=dogfood`) starts
 *     with the recorder ARMED by default. The dogfood identity is the
 *     ONLY thing that changes the startup default; there is no extra
 *     launcher env var and no new public setting.
 *   - The persisted `modelBehaviorTraceEnabled` override is a THREE-state
 *     value (`undefined` / `true` / `false`). An EXPLICIT operator choice
 *     always beats the profile default, and `undefined` (never toggled)
 *     stays distinct from `false` (explicitly OFF).
 *   - One user action: the toggle flips the recorder's enable bit. The
 *     recorder is consulted at OBSERVATION time, so the toggle affects
 *     already-running sessions for subsequent events — no extension reload
 *     and no task restart.
 *   - The dump is UNCONDITIONAL: it works after tracing has been disabled
 *     and NEVER clears the evidence.
 *   - No disk writes until the operator dumps.
 *
 * WHY ONE CENTRAL RECORDER
 * -------------------------
 * The ACT explicitly asks for one centralized bounded recorder rather than
 * separate diagnostic rings per subsystem: the value of the evidence is the
 * INTERLEAVED timeline (model request ↔ tool execution ↔ compaction
 * boundary), which separate rings cannot provide.
 */

import { mkdir, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"
import {
	captureEditCheckpoint,
	captureSdkAbortCauseSnapshot,
	getSdkAbortCauseSnapshots,
	observeSdkAbortCauseRecord,
	resetEditCheckpointRegistry,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import {
	type ModelBehaviorTraceEvent,
	type ModelBehaviorTraceObservation,
	type ModelBehaviorTraceRecord,
	ModelBehaviorTraceRecorder,
	type ModelBehaviorTraceSink,
	registerModelBehaviorWireReasoningObserver,
} from "@cline/shared"
import {
	RECOVERY_OBSERVER_BOUNDARY_CAPTURE_FEATURE_ID,
	resolveRecoveryObserverBoundaryCaptureEnabledFromProfile,
} from "./dogfood-feature-activation"
import { isDogfoodFeatureEnabled } from "./dogfood-feature-profile"
import { recordSkillExposureSubmission } from "./skill-exposure-report"

/**
 * The dump filename under `context.globalStorageUri`.
 */
export const MODEL_BEHAVIOR_TRACE_DUMP_FILE = "model-behavior-trace.jsonl"

/**
 * The minimal `vscode.ExtensionContext` shape this module needs.
 *
 * Structural typing keeps the module testable without the VS Code host.
 */
export interface ModelBehaviorTraceContext {
	readonly globalStorageUri: { readonly fsPath: string }
	readonly workspaceState: {
		get<T>(key: string): T | undefined
		update(key: string, value: unknown): Thenable<void> | Promise<void>
	}
}

/**
 * The single workspace-state key the diagnostic owns.
 */
const WORKSPACE_STATE_KEY = "modelBehaviorTraceEnabled"

/**
 * ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 (RAO-01).
 *
 * The operator's EXPLICIT opt-in for the logical-admission receipt.
 */
export const LOGICAL_ADMISSION_RECEIPT_ENV_VAR = "CLINEMM_LOGICAL_ADMISSION_RECEIPT"

/**
 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
 *
 * The operator's EXPLICIT override for the bounded recovery-observer capture.
 *
 * It is an OVERRIDE, never the activation requirement: the dogfood profile
 * arms the capture on its own (A1), and this variable exists so the operator
 * can disable it explicitly in dogfood or enable it in the stable profile.
 */
export const RECOVERY_OBSERVER_CAPTURE_ENV_VAR = "CLINEMM_RECOVERY_OBSERVER_CAPTURE"

/**
 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
 *
 * True when the BOUNDED RECOVERY-OBSERVER CAPTURE is armed.
 *
 * THE EFFECTIVE STATE IS READ FROM THE INCUMBENT ACTIVATION SEAM. The
 * centralized dogfood feature profile resolves the capability once, at
 * extension activation, with its frozen precedence — an explicit operator
 * override wins over the profile default, and the profile only fills in the
 * ABSENT case. This resolver therefore reports the SEAM's decision whenever
 * the seam has spoken.
 *
 * When the seam has NOT spoken (a unit test, a CLI embedder, any caller that
 * runs before extension activation) the SAME registry resolver is consulted
 * directly, so the answer never depends on whether the seam happened to run
 * and no parallel configuration mechanism is introduced.
 *
 * Activation is INDEPENDENT of provider and model identity: the profile and
 * the operator override are the only inputs.
 *
 * PURE and side-effect free: the runtime probes this at the request-assembly
 * boundary, only when a pending recovery attempt exists.
 */
export function isRecoveryObserverBoundaryCaptureEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
	const resolved = resolveRecoveryObserverBoundaryCaptureEnabledFromProfile()
	if (resolved !== undefined) {
		return resolved
	}
	return isDogfoodFeatureEnabled(RECOVERY_OBSERVER_BOUNDARY_CAPTURE_FEATURE_ID, env)
}

/**
 * ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 (RAO-01).
 *
 * True when the operator explicitly armed the logical-admission receipt.
 *
 * DEFAULT OFF — permanently, by design. An absent, empty or unrecognised
 * value is OFF, and no profile default enables it: the ACT that introduced
 * the receipt requires an EXPLICIT operator opt-in and a REMOVABLE capture.
 * The receipt is retained only when this returns true AND the incumbent
 * recorder is armed, so the disabled path costs one environment read per
 * admission and writes nothing.
 */
export function isLogicalAdmissionReceiptEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
	const raw = env[LOGICAL_ADMISSION_RECEIPT_ENV_VAR]
	if (raw === undefined) {
		return false
	}
	const token = raw.trim().toLowerCase()
	return token === "1" || token === "true" || token === "yes"
}

/**
 * The ONE recorder instance.
 *
 * Module-level so the SDK observer and the operator commands share the same
 * buffer — this is what makes the timeline coherent.
 */
const recorder = new ModelBehaviorTraceRecorder()

/**
 * The recorder instance. Exposed for tests and for the host adapter.
 */
export function getModelBehaviorTraceRecorder(): ModelBehaviorTraceRecorder {
	return recorder
}

// ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the retention layer reads the
// recorder's records; it does NOT own them. The provider is installed once,
// here, so there is exactly one source of truth for the record stream.
setSdkAbortCauseRecordProvider(() => recorder.getRecords())

/**
 * True when the recorder is armed.
 *
 * A pure read of the in-memory enable bit — no I/O, so it is safe to call
 * on hot paths.
 */
export function isModelBehaviorTraceEnabled(): boolean {
	return recorder.isEnabled()
}

/**
 * Flip the recorder's enable bit.
 *
 * Disabling does NOT clear the buffer: the operator must still be able to
 * dump evidence captured before the toggle.
 */
export function setModelBehaviorTraceEnabled(enabled: boolean): void {
	recorder.setEnabled(enabled)
}

/**
 * Read the persisted workspace override.
 *
 * ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: the persisted value is
 * a THREE-state override, NOT a boolean:
 *
 *   undefined -> never toggled (no explicit operator choice)
 *   true      -> explicit ON
 *   false     -> explicit OFF
 *
 * `undefined` MUST remain distinct from `false`: the dogfood profile default
 * only applies when there is NO explicit override. Treating `undefined` as
 * `false` would make the first live toggle in a dogfood session re-arm the
 * recorder instead of switching it off.
 */
export function readModelBehaviorTraceWorkspaceOverride(context: ModelBehaviorTraceContext): boolean | undefined {
	const raw = context.workspaceState.get<unknown>(WORKSPACE_STATE_KEY)
	if (raw === true) {
		return true
	}
	if (raw === false) {
		return false
	}
	return undefined
}

/**
 * The identity/profile bit used to resolve the effective trace state.
 *
 * The dogfood identity is supplied by the caller (the extension activation
 * seam reads it from `isDogfoodRuntime()`); this module never reads
 * `process.env` itself so the contract is testable and single-sourced.
 */
export interface ModelBehaviorTraceProfile {
	/** True when the current runtime is the closed dogfood profile. */
	readonly isDogfood: boolean
}

/**
 * ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01:
 *
 * Resolve the EFFECTIVE model-behavior-trace enablement.
 *
 * Precedence (frozen; top wins):
 *
 *   1. Explicit workspace override (`modelBehaviorTraceEnabled`):
 *        true  -> ON
 *        false -> OFF
 *        undefined (never toggled) -> falls through to (2)
 *
 *   2. Profile default:
 *        dogfood -> ON
 *        public  -> OFF
 *
 * Pure / synchronous / no I/O. This is the SINGLE authority for the
 * startup default; the wire projection reads the LIVE recorder state
 * instead (so a manual live toggle is reflected truthfully).
 */
export function resolveEffectiveModelBehaviorTraceEnabled(
	workspaceOverride: boolean | undefined,
	profile: ModelBehaviorTraceProfile,
): boolean {
	if (workspaceOverride !== undefined) {
		return workspaceOverride
	}
	return MODEL_BEHAVIOR_TRACE_PROFILE_DEFAULT[profile.isDogfood ? "dogfood" : "stable"]
}

/**
 * ACT-CLINEMM-STABLE-LOCAL-TELEMETRY-DEFAULTS-01 — the NAMED PER-PROFILE
 * default for the central model-behavior trace recorder.
 *
 * The recorder was ADMITTED as a durable, bounded local diagnostic: its
 * retention is bounded by BOTH a record cap (8192) and a byte cap (4 MiB),
 * its payloads pass through the recorder sanitizer (type + length bucket +
 * digest, never raw strings), and it writes to disk ONLY on an explicit
 * operator dump. The stable profile therefore starts with the recorder
 * ARMED, matching the dogfood profile.
 *
 * Precedence is UNCHANGED: an explicit persisted workspace override
 * (`modelBehaviorTraceEnabled` true/false) ALWAYS wins over this default;
 * the default only fills the ABSENT (`undefined`) case. The implicit
 * profile default is still NOT written into workspace persistence.
 */
export const MODEL_BEHAVIOR_TRACE_PROFILE_DEFAULT: Readonly<Record<"stable" | "dogfood", boolean>> = {
	stable: true,
	dogfood: true,
}

/**
 * Read the persisted workspace toggle.
 *
 * ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: this reports whether an
 * EXPLICIT ON override is persisted. `false` and `undefined` both mean "not
 * explicitly enabled" for this legacy predicate; use
 * {@link readModelBehaviorTraceWorkspaceOverride} when the distinction
 * between "unset" and "explicit false" matters.
 */
export function isModelBehaviorTraceWorkspaceEnabled(context: ModelBehaviorTraceContext): boolean {
	return readModelBehaviorTraceWorkspaceOverride(context) === true
}

/**
 * Flip the persisted workspace toggle and apply it to the live recorder.
 *
 * ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: the toggle inverts the
 * EFFECTIVE enabled state, not a boolean that treats an unset override as
 * OFF. A dogfood session that starts with the implicit default ON therefore
 * switches OFF on the first toggle, and subsequent toggles alternate
 * correctly and persist explicit choices.
 *
 * Returns the new value. The live recorder is updated immediately so the
 * toggle affects already-running sessions for subsequent events.
 */
export async function toggleModelBehaviorTraceWorkspaceEnabled(
	context: ModelBehaviorTraceContext,
	profile: ModelBehaviorTraceProfile = { isDogfood: false },
): Promise<boolean> {
	const currentEffective = resolveEffectiveModelBehaviorTraceEnabled(readModelBehaviorTraceWorkspaceOverride(context), profile)
	const next = !currentEffective
	await context.workspaceState.update(WORKSPACE_STATE_KEY, next)
	recorder.setEnabled(next)
	return next
}

/**
 * Restore the persisted toggle into the live recorder.
 *
 * ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: the effective state is
 * resolved as "explicit workspace override > profile default". Called at
 * extension activation so an explicit operator choice survives an extension
 * reload, while an UNSET override falls back to the profile default.
 *
 * The implicit dogfood default is NOT written into workspace persistence —
 * the absence of an override must remain meaningful.
 */
export async function syncModelBehaviorTraceEnabled(
	context: ModelBehaviorTraceContext,
	profile: ModelBehaviorTraceProfile = { isDogfood: false },
): Promise<boolean> {
	const effective = resolveEffectiveModelBehaviorTraceEnabled(readModelBehaviorTraceWorkspaceOverride(context), profile)
	recorder.setEnabled(effective)
	return effective
}

/**
 * Record one observation into the centralized recorder.
 *
 * Never throws — a recorder failure must never affect a model call, a tool
 * execution, or a lifecycle commit.
 */
export function recordModelBehaviorTrace(
	event: ModelBehaviorTraceEvent,
	observation: ModelBehaviorTraceObservation,
): ModelBehaviorTraceRecord | undefined {
	const record = recorder.record(
		event,
		{
			...(observation.sessionId !== undefined ? { sessionId: observation.sessionId } : {}),
			...(observation.taskId !== undefined ? { taskId: observation.taskId } : {}),
			...(observation.runId !== undefined ? { runId: observation.runId } : {}),
			...(observation.iteration !== undefined ? { iteration: observation.iteration } : {}),
			// ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the per-model-request
			// correlation id, so a provider-terminal record joins to the
			// provider's own request identity instead of by timestamp.
			...(observation.modelRequestId !== undefined ? { modelRequestId: observation.modelRequestId } : {}),
			...(observation.providerId !== undefined ? { providerId: observation.providerId } : {}),
			...(observation.modelId !== undefined ? { modelId: observation.modelId } : {}),
		},
		observation.payload as Record<string, unknown>,
	)
	// ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the retention layer consumes
	// the SAME record the recorder just produced. There is no second
	// emitter and no second tracing framework — the retention is a
	// CONSUMER of the existing record stream.
	//
	// The recorder is consulted at observation time, so when tracing is OFF
	// `record` is `undefined` and BOTH the observer and the snapshot
	// capture are no-ops. The disabled path therefore performs NO
	// diagnostic I/O at all.
	observeSdkAbortCauseRecord(record)
	captureSdkAbortCauseSnapshot(record)
	return record
}

/**
 * ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01-CORRECTION-01 (RAO-01-C1).
 *
 * The receipt channel body, materialized ONCE so the composed sink handler is
 * a stable reference.
 *
 * It re-checks the opt-in as DEFENCE IN DEPTH. The channel is normally absent
 * while the receipt is disarmed (see the composed getter below), so this body
 * is not reached at all; but a consumer that MATERIALIZED the handler while it
 * was armed — a spread or an earlier `composeModelBehaviorTraceSinks` call —
 * must still retain nothing once the operator's opt-in is gone.
 */
function recordLogicalAdmissionReceipt(observation: ModelBehaviorTraceObservation): void {
	if (!isLogicalAdmissionReceiptEnabled()) {
		return
	}
	recordModelBehaviorTrace("logical_admission", observation)
}

/**
 * The SDK observation sink backed by the centralized recorder.
 *
 * Every channel maps to exactly one trace event kind. The sink is created
 * once and reused so the SDK can hold a stable reference.
 */
export const modelBehaviorTraceSink: ModelBehaviorTraceSink = {
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01-CORR01: the live enablement signal.
	 *
	 * A pure, synchronous read of the recorder's enable bit. The SDK runtime
	 * uses it to take a SYNCHRONOUS fast path when tracing is OFF, so the
	 * disabled recorder introduces NO extra `await` (and therefore NO extra
	 * microtask suspension point) before tool execution.
	 */
	isTraceEnabled: () => recorder.isEnabled(),
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * THE ACTIVATION SIGNAL OF THE BOUNDED RECOVERY-OBSERVER CAPTURE.
	 *
	 * It is REPORTED, never acted on here: the runtime owns the capture and
	 * asks this signal only when a pending recovery attempt exists at the
	 * request-assembly boundary. A false answer costs the runtime one call
	 * and one null check, and production behaviour is unchanged.
	 *
	 * The signal is computed from the incumbent dogfood feature profile, so
	 * the capture is reachable in an ordinary dogfood launch without any
	 * environment variable, and an explicit operator override still wins.
	 */
	isRecoveryObserverCaptureEnabled: () => isRecoveryObserverBoundaryCaptureEnabled(),
	/**
	 * Compute the privacy-preserving argument fingerprint.
	 *
	 * The raw arguments are handed to the recorder, which owns the
	 * ephemeral key, and ONLY the fingerprint comes back. The recorder never
	 * retains the raw arguments.
	 */
	fingerprintToolArguments: async (toolName: string, input: unknown) => {
		const fingerprint = await recorder.fingerprintArguments(toolName, input)
		return fingerprint?.fingerprint
	},
	/**
	 * ACT-CLINEMM-MPS-04-C3 (I2b) — the PROVIDER-SUBMISSION observation.
	 *
	 * Forwards the runtime's submission-time provider-visible tool-result
	 * digests into the bounded skill-exposure intake. The intake records an
	 * exposure ONLY when a submission digest equals the digest of material the
	 * scope actually DELIVERED, so a rewritten, equal-length or
	 * prepared-but-never-submitted request yields nothing.
	 *
	 * Purely observational: synchronous, failure-isolated and never awaited, so
	 * it can neither delay nor alter a provider request.
	 */
	onProviderSubmission: (observation) => {
		try {
			const toolResults = Array.isArray(observation.payload.toolResults)
				? (observation.payload.toolResults as ReadonlyArray<{
						toolUseId: string
						contentDigest: string
					}>)
				: []
			// ACT-CLINEMM-MPS-04-C5 (W1a): the runtime's DIGEST LOSS accounting
			// is forwarded REGARDLESS of how many tool results survived the cap.
			// A zero result list with nonzero loss is NOT evidence of no
			// exposure, so the loss must reach the coverage authority even when
			// `toolResults` is empty.
			const loss = {
				digestTruncatedCount: observation.payload.toolResultDigestTruncatedCount,
				undigestedCount: observation.payload.toolResultUndigestedCount,
			}
			const sessionId = observation.sessionId
			if (!sessionId) {
				return
			}
			// The scope and the request identity are BOTH optional on the
			// observation. Without an attempt identity no attributable exposure
			// can be recorded, but a SCOPE-level loss still downgrades the
			// affected coverage — so the loss is reported with whatever identity
			// exists rather than silently dropping it.
			const attemptId = observation.modelRequestId ?? observation.preparationRequestId ?? ""
			recordSkillExposureSubmission(sessionId, attemptId, toolResults, loss)
		} catch {
			/* observation must never change an outcome */
		}
	},
	onEffectiveModelConfig: (observation) => {
		// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R3/R4).
		// The effective snapshot carries the REAL session/run identity, so it
		// is recorded as its own event kind rather than merged into the
		// build-time `model_config` snapshot.
		recordModelBehaviorTraceEffectiveConfig(
			{
				...(observation.sessionId !== undefined ? { sessionId: observation.sessionId } : {}),
				...(observation.taskId !== undefined ? { taskId: observation.taskId } : {}),
				...(observation.runId !== undefined ? { runId: observation.runId } : {}),
				...(observation.iteration !== undefined ? { iteration: observation.iteration } : {}),
				...(observation.providerId !== undefined ? { providerId: observation.providerId } : {}),
				...(observation.modelId !== undefined ? { modelId: observation.modelId } : {}),
			},
			{
				toolCount: asFiniteNumber(observation.payload.toolCount),
				toolNames: asStringArray(observation.payload.toolNames),
				thinkingEnabled:
					typeof observation.payload.thinkingEnabled === "boolean" ? observation.payload.thinkingEnabled : undefined,
				reasoningEffort:
					typeof observation.payload.reasoningEffort === "string" ? observation.payload.reasoningEffort : undefined,
				maxOutputTokens: asFiniteNumber(observation.payload.maxOutputTokens),
			},
		)
	},
	onModelRequestStart: (observation) => {
		recordModelBehaviorTrace("model_request_start", observation)
	},
	/**
	 * ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 (RAO-01).
	 * ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01-CORRECTION-01 (RAO-01-C1).
	 *
	 * ONE task-global logical admission decision, reported at the decision
	 * boundary by `AgentRuntime.enforceLogicalAdmission()`.
	 *
	 * DEFAULT OFF AND EXPLICITLY OPT-IN — COMPOSED AT THE CHANNEL, not
	 * filtered after the fact.
	 *
	 * While the operator has not armed the receipt with
	 * `CLINEMM_LOGICAL_ADMISSION_RECEIPT`, this channel is ABSENT from the
	 * sink. The runtime's `isLogicalAdmissionObserved()` therefore answers
	 * false, so NO receipt is COLLECTED at all: the authority counters are
	 * never read, the payload is never constructed and the runtime never
	 * calls in. Filtering inside the handler would have built every receipt
	 * and thrown it away, which is exactly what RAO-01-C1 forbids.
	 *
	 * The channel is read through a getter, so arming is decided by the LIVE
	 * environment at the moment the runtime probes the sink — the same
	 * live-read discipline as the incumbent enable bit above. Retention still
	 * additionally requires the recorder to be armed (`isTraceEnabled`), which
	 * the runtime checks separately.
	 */
	get onLogicalAdmission() {
		return isLogicalAdmissionReceiptEnabled() ? recordLogicalAdmissionReceipt : undefined
	},
	onModelRequestFinish: (observation) => {
		recordModelBehaviorTrace("model_request_finish", observation)
	},
	onModelRequestError: (observation) => {
		recordModelBehaviorTrace("model_request_error", observation)
	},
	onModelRequestAbort: (observation) => {
		recordModelBehaviorTrace("model_request_abort", observation)
	},
	onToolStart: (observation) => {
		recordModelBehaviorTrace("tool_start", observation)
	},
	onToolFinish: (observation) => {
		recordModelBehaviorTrace("tool_finish", observation)
	},
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * The ephemeral fingerprint of a resolved file path.
	 *
	 * The path is handed to the recorder, which owns the ephemeral key, and
	 * ONLY the fingerprint comes back. The recorder never retains the path,
	 * so a dump can never expose a filesystem layout.
	 */
	fingerprintFilePath: async (resolvedPath: string) => {
		return await recorder.fingerprintFilePath(resolvedPath)
	},
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * The ephemeral fingerprint of file content.
	 *
	 * Used to detect a file REVISION and a NO-OP write. The content is
	 * handed to the recorder, which owns the ephemeral key, and ONLY the
	 * fingerprint comes back.
	 */
	fingerprintFileContent: async (content: string) => {
		return await recorder.fingerprintFileContent(content)
	},
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * A native edit was REQUESTED.
	 */
	onEditAttempt: (observation) => {
		recordModelBehaviorTrace("edit_attempt", observation)
	},
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * The write layer reported the ACTUAL result of an edit attempt.
	 */
	onEditApplication: (observation) => {
		recordModelBehaviorTrace("edit_application", observation)
	},
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * An edit attempt failed with a structural failure category.
	 */
	onEditFailure: (observation) => {
		recordModelBehaviorTrace("edit_failure", observation)
	},
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R2).
	 *
	 * The write layer resolved the DESTINATION of an edit: where the write
	 * lands relative to the active workspace.
	 *
	 * This is the ONLY event that distinguishes a write inside the
	 * workspace from one that landed outside it.
	 */
	onEditTargetResolved: (observation) => {
		recordModelBehaviorTrace("edit_target_resolved", observation)
	},
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R3).
	 *
	 * The write layer independently verified a write by reading the
	 * destination back from disk.
	 */
	onEditWriteVerification: (observation) => {
		recordModelBehaviorTrace("edit_write_verification", observation)
	},
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR01.
	 *
	 * The write layer took a CHECKPOINT observation of the previously
	 * observed edit targets.
	 *
	 * This is the ONLY authority for a retained-change classification:
	 * the post-write read-back says what the disk held immediately after
	 * one write, not what it holds now.
	 */
	onEditCheckpointObservation: (observation) => {
		recordModelBehaviorTrace("edit_checkpoint_observation", observation)
	},
	/**
	 * ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01.
	 *
	 * ONE command's genuine process outcome, observed at the authority that
	 * owns the process.
	 *
	 * The payload is ALREADY privacy-safe by construction (the producer
	 * carries only structural scalars), and the recorder's fail-closed
	 * sanitizer runs over it again on the way in — so an unexpected field
	 * injected by a producer is still dropped.
	 */
	onProcessObservation: (observation) => {
		recordModelBehaviorTrace("process_observation", observation)
	},
	/**
	 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01.
	 *
	 * ONE filesystem permission failure, observed at the command execution
	 * boundary.
	 *
	 * It is recorded as an ordinary trace event kind, so the EXISTING
	 * recorder, the EXISTING dump command and the EXISTING normalizer all
	 * carry it without any new protocol and without any new user-facing
	 * dump mechanism.
	 */
	onFilesystemPermissionObservation: (observation) => {
		recordModelBehaviorTrace("filesystem_permission_observation", observation)
	},
	onLoopVerdict: (observation) => {
		recordModelBehaviorTrace("loop_verdict", observation)
	},
	onCompactionDiagnostics: (observation) => {
		recordModelBehaviorTrace("compaction_diagnostics", observation)
	},
	onCompactionCompleted: (observation) => {
		recordModelBehaviorTrace("compaction_completed", observation)
	},
	onRunTerminated: (observation) => {
		recordModelBehaviorTrace("run_terminated", observation)
	},
	/**
	 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
	 *
	 * The abort-ORIGIN channel. It is recorded as an ordinary trace event
	 * kind so the existing recorder, the existing dump command and the
	 * existing normalizer all carry it without any new protocol.
	 */
	onRunAbortRequested: (observation) => {
		recordModelBehaviorTrace("run_abort_requested", observation)
	},
}

/**
 * Narrow an unknown payload value to a finite number.
 *
 * The observation payload is `Readonly<Record<string, unknown>>`, so every
 * value must be narrowed before it can be used as a typed fact. A
 * non-numeric or non-finite value is treated as UNKNOWN, never coerced.
 */
function asFiniteNumber(value: unknown): number | undefined {
	return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

/**
 * Narrow an unknown payload value to a string array.
 *
 * A non-array value is treated as UNKNOWN (the caller records the
 * `UNAVAILABLE_FROM_TRACE` sentinel), never as an empty toolset — an empty
 * toolset is a materially DIFFERENT fact from an unknown one.
 */
function asStringArray(value: unknown): string[] | undefined {
	if (!Array.isArray(value)) {
		return undefined
	}
	return value.filter((item): item is string => typeof item === "string")
}

/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R4):
 * bind a previously-recorded, session-less configuration snapshot to the
 * session that actually owns it.
 *
 * WHY THIS EXISTS
 * ---------------
 * The build-time configuration is constructed BEFORE the session id is
 * allocated (the session id is assigned by the task-start coordinator after
 * `buildSessionConfig()` returns). The snapshot therefore carries no session
 * identity at record time.
 *
 * The ACT requires that such a snapshot be associated "using an actual
 * session identity carried by subsequent events" — NEVER by timestamp
 * proximity. The production flow satisfies that exactly: the coordinator
 * that ALLOCATED the session id is the same authority that binds the
 * snapshot to it, so the binding is an identity assertion, not a guess.
 *
 * The rebinding is a RECORD-LOCAL correction: the recorder's records are
 * immutable, so the bound snapshot is appended as an ADDITIONAL
 * `model_config` record carrying the session identity. The comparator
 * treats a session-bound snapshot as authoritative for that session and
 * ignores the session-less one when the session can be resolved.
 *
 * This is deliberately NOT a new provenance subsystem: it is a single
 * function on the existing recorder.
 */
export function bindModelBehaviorTraceConfigToSession(
	sessionId: string,
	config: ModelBehaviorTraceConfigSnapshot,
	identity?: { providerId?: string; modelId?: string },
): ModelBehaviorTraceRecord | undefined {
	if (!sessionId.trim()) {
		return undefined
	}
	return recordModelBehaviorTraceConfig(
		{
			sessionId,
			...(identity?.providerId !== undefined ? { providerId: identity.providerId } : {}),
			...(identity?.modelId !== undefined ? { modelId: identity.modelId } : {}),
		},
		config,
	)
}

/**
 * The model configuration snapshot recorded at session creation and when
 * the relevant configuration changes.
 */
export interface ModelBehaviorTraceConfigSnapshot {
	selectedProviderId?: string
	selectedModelId?: string
	runtimeProviderId?: string
	runtimeModelId?: string
	providerConfirmedModelId?: string
	thinkingEnabled?: boolean
	reasoningEffort?: string
	temperature?: number
	topP?: number
	maxOutputTokens?: number
	contextWindow?: number
	maxInputTokens?: number
	userContextCeiling?: number
	toolCount?: number
	toolNames?: readonly string[]
	sourceHead?: string
	extensionVersion?: string
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R2).
	 *
	 * The SHA-256 of the ACTUAL installed `dist/extension.js` bytes.
	 */
	extensionBundleSha256?: string
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R3).
	 *
	 * The EFFECTIVE context input budget and its provenance.
	 */
	effectiveMaxInputTokens?: number
	inputBudgetSource?: string
	userContextCeilingMode?: "auto" | "explicit"
}

/**
 * Record the model configuration snapshot.
 *
 * Omitted/default provider settings are explicitly marked as
 * `UNAVAILABLE_FROM_TRACE` rather than guessed, so an analyst can tell
 * "the provider did not expose this" apart from "it was the default".
 */
export function recordModelBehaviorTraceConfig(
	identity: {
		sessionId?: string
		taskId?: string
		runId?: string
		providerId?: string
		modelId?: string
	},
	config: ModelBehaviorTraceConfigSnapshot,
): ModelBehaviorTraceRecord | undefined {
	return recorder.record(
		"model_config",
		identity,
		{
			selectedProviderId: config.selectedProviderId ?? "UNAVAILABLE_FROM_TRACE",
			selectedModelId: config.selectedModelId ?? "UNAVAILABLE_FROM_TRACE",
			runtimeProviderId: config.runtimeProviderId ?? "UNAVAILABLE_FROM_TRACE",
			runtimeModelId: config.runtimeModelId ?? "UNAVAILABLE_FROM_TRACE",
			providerConfirmedModelId: config.providerConfirmedModelId ?? "UNAVAILABLE_FROM_TRACE",
			thinkingEnabled: config.thinkingEnabled ?? "UNAVAILABLE_FROM_TRACE",
			reasoningEffort: config.reasoningEffort ?? "UNAVAILABLE_FROM_TRACE",
			temperature: config.temperature ?? "UNAVAILABLE_FROM_TRACE",
			topP: config.topP ?? "UNAVAILABLE_FROM_TRACE",
			maxOutputTokens: config.maxOutputTokens ?? "UNAVAILABLE_FROM_TRACE",
			contextWindow: config.contextWindow ?? "UNAVAILABLE_FROM_TRACE",
			maxInputTokens: config.maxInputTokens ?? "UNAVAILABLE_FROM_TRACE",
			userContextCeiling: config.userContextCeiling ?? "UNAVAILABLE_FROM_TRACE",
			toolCount: config.toolCount ?? "UNAVAILABLE_FROM_TRACE",
			toolNames: config.toolNames ?? [],
			sourceHead: config.sourceHead ?? "UNAVAILABLE_FROM_TRACE",
			extensionVersion: config.extensionVersion ?? "UNAVAILABLE_FROM_TRACE",
			// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R2/R3).
			extensionBundleSha256: config.extensionBundleSha256 ?? "UNAVAILABLE_FROM_TRACE",
			effectiveMaxInputTokens: config.effectiveMaxInputTokens ?? "UNAVAILABLE_FROM_TRACE",
			inputBudgetSource: config.inputBudgetSource ?? "UNAVAILABLE_FROM_TRACE",
			userContextCeilingMode: config.userContextCeilingMode ?? "UNAVAILABLE_FROM_TRACE",
		},
		{ evidenceBoundary: "synthesized" },
	)
}

/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R3/R4).
 *
 * Record the EFFECTIVE model configuration observed at the model-request
 * boundary, carrying the REAL session/run identity.
 *
 * The effective snapshot is a DISTINCT event from the build-time
 * `model_config` snapshot: it describes what the runtime actually sends,
 * and it is bound to an execution by identity rather than by timestamp.
 */
export function recordModelBehaviorTraceEffectiveConfig(
	identity: {
		sessionId?: string
		taskId?: string
		runId?: string
		iteration?: number
		providerId?: string
		modelId?: string
	},
	payload: {
		toolCount?: number
		toolNames?: readonly string[]
		thinkingEnabled?: boolean
		reasoningEffort?: string
		maxOutputTokens?: number
	},
): ModelBehaviorTraceRecord | undefined {
	return recorder.record(
		"effective_model_config",
		{
			...(identity.sessionId !== undefined ? { sessionId: identity.sessionId } : {}),
			...(identity.taskId !== undefined ? { taskId: identity.taskId } : {}),
			...(identity.runId !== undefined ? { runId: identity.runId } : {}),
			...(identity.iteration !== undefined ? { iteration: identity.iteration } : {}),
			...(identity.providerId !== undefined ? { providerId: identity.providerId } : {}),
			...(identity.modelId !== undefined ? { modelId: identity.modelId } : {}),
		},
		{
			toolCount: payload.toolCount ?? "UNAVAILABLE_FROM_TRACE",
			toolNames: payload.toolNames ?? [],
			thinkingEnabled: payload.thinkingEnabled ?? "UNAVAILABLE_FROM_TRACE",
			reasoningEffort: payload.reasoningEffort ?? "UNAVAILABLE_FROM_TRACE",
			maxOutputTokens: payload.maxOutputTokens ?? "UNAVAILABLE_FROM_TRACE",
		},
	)
}

/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-WIRE-REASONING-TRACE01.
 *
 * Install the wire-reasoning observer that records the SERIALIZED provider
 * wire controls into the centralized recorder.
 *
 * The observer is installed ONCE at activation and is IDEMPOTENT: calling
 * it again is a no-op. It is NOT gated by the trace toggle — the recorder
 * itself is consulted at observation time, so the observer may fire while
 * the recorder is OFF, in which case the recorder records nothing. That
 * keeps the toggle semantics identical to every other trace channel: the
 * toggle decides whether evidence is RETAINED, and it can be flipped at any
 * time without a reload.
 *
 * The observer is INDEPENDENT of the full provider-request capture: it
 * never enables `CLINE_CAPTURE_PROVIDER_REQUEST` / `CLINE_CAPTURE_WIRE` and
 * never causes a capture file to be written.
 */
let wireReasoningObserverInstalled = false

/**
 * Install the wire-reasoning observer. Idempotent.
 */
export function installModelBehaviorWireReasoningObserver(): void {
	if (wireReasoningObserverInstalled) {
		return
	}
	wireReasoningObserverInstalled = true
	registerModelBehaviorWireReasoningObserver(
		(observation) => {
			recordModelBehaviorTraceWireReasoning(
				{
					...(observation.sessionId !== undefined ? { sessionId: observation.sessionId } : {}),
					...(observation.taskId !== undefined ? { taskId: observation.taskId } : {}),
					...(observation.runId !== undefined ? { runId: observation.runId } : {}),
					...(observation.iteration !== undefined ? { iteration: observation.iteration } : {}),
					...(observation.providerId !== undefined ? { providerId: observation.providerId } : {}),
					...(observation.modelId !== undefined ? { modelId: observation.modelId } : {}),
				},
				{
					...(observation.requestId !== undefined ? { requestId: observation.requestId } : {}),
					...(observation.attempt !== undefined ? { attempt: observation.attempt } : {}),
					...(observation.httpMethod !== undefined ? { httpMethod: observation.httpMethod } : {}),
					...(observation.wireThinkingMode !== undefined ? { wireThinkingMode: observation.wireThinkingMode } : {}),
					...(observation.wireReasoningEffort !== undefined
						? { wireReasoningEffort: observation.wireReasoningEffort }
						: {}),
					...(observation.wireReasoningEnabled !== undefined
						? { wireReasoningEnabled: observation.wireReasoningEnabled }
						: {}),
					...(observation.wireReasoningExcluded !== undefined
						? { wireReasoningExcluded: observation.wireReasoningExcluded }
						: {}),
					...(observation.wireOutputConfigEffort !== undefined
						? { wireOutputConfigEffort: observation.wireOutputConfigEffort }
						: {}),
					...(observation.wireOutputTokenLimit !== undefined
						? { wireOutputTokenLimit: observation.wireOutputTokenLimit }
						: {}),
				},
			)
		},
		{
			// ACT-CLINEMM-MODEL-BEHAVIOR-WIRE-REASONING-TRACE01 (OFF fast path).
			//
			// The observer is REGISTERED for the whole process lifetime, but it
			// only wants observations while the recorder is ARMED. The
			// predicate is read LIVE at every observation — the recorder's
			// state is NEVER snapshotted at registration time, so toggling
			// the trace ON or OFF takes effect for the NEXT provider request
			// without a reload, a re-registration, or a new gateway.
			//
			// This is what lets the provider seam skip the request-body read
			// entirely while the trace is OFF.
			isActive: () => isModelBehaviorTraceEnabled(),
		},
	)
}

/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-WIRE-REASONING-TRACE01.
 *
 * Record the SERIALIZED provider wire controls observed for ONE model
 * request HTTP attempt.
 *
 * This is the ONLY authority on what the provider ACTUALLY received. The
 * `effective_model_config` event says what the runtime REQUESTED; this event
 * says what was SERIALIZED onto the wire.
 *
 * The payload carries ONLY the reasoning-relevant control fields plus the
 * correlation identity. The prompt, the messages, the tool arguments and
 * the credentials are NEVER retained.
 */
export function recordModelBehaviorTraceWireReasoning(
	identity: {
		sessionId?: string
		taskId?: string
		runId?: string
		iteration?: number
		providerId?: string
		modelId?: string
	},
	payload: {
		requestId?: string
		attempt?: number
		httpMethod?: string
		wireThinkingMode?: string
		wireReasoningEffort?: string
		wireReasoningEnabled?: boolean
		wireReasoningExcluded?: boolean
		wireOutputConfigEffort?: string
		wireOutputTokenLimit?: number
	},
): ModelBehaviorTraceRecord | undefined {
	return recorder.record(
		"model_wire_reasoning",
		{
			...(identity.sessionId !== undefined ? { sessionId: identity.sessionId } : {}),
			...(identity.taskId !== undefined ? { taskId: identity.taskId } : {}),
			...(identity.runId !== undefined ? { runId: identity.runId } : {}),
			...(identity.iteration !== undefined ? { iteration: identity.iteration } : {}),
			...(identity.providerId !== undefined ? { providerId: identity.providerId } : {}),
			...(identity.modelId !== undefined ? { modelId: identity.modelId } : {}),
		},
		{
			...(payload.requestId !== undefined ? { requestId: payload.requestId } : {}),
			...(payload.attempt !== undefined ? { attempt: payload.attempt } : {}),
			...(payload.httpMethod !== undefined ? { httpMethod: payload.httpMethod } : {}),
			...(payload.wireThinkingMode !== undefined ? { wireThinkingMode: payload.wireThinkingMode } : {}),
			...(payload.wireReasoningEffort !== undefined ? { wireReasoningEffort: payload.wireReasoningEffort } : {}),
			...(payload.wireReasoningEnabled !== undefined ? { wireReasoningEnabled: payload.wireReasoningEnabled } : {}),
			...(payload.wireReasoningExcluded !== undefined ? { wireReasoningExcluded: payload.wireReasoningExcluded } : {}),
			...(payload.wireOutputConfigEffort !== undefined ? { wireOutputConfigEffort: payload.wireOutputConfigEffort } : {}),
			...(payload.wireOutputTokenLimit !== undefined ? { wireOutputTokenLimit: payload.wireOutputTokenLimit } : {}),
		},
	)
}

/**
 * The result of a dump operation.
 */
export interface ModelBehaviorTraceDumpResult {
	/** Absolute path of the JSONL file. */
	readonly filePath: string
	/** How many records were written. */
	readonly recordCount: number
	/** True when records were dropped from the ring. */
	readonly truncated: boolean
	/** How many records were dropped. */
	readonly droppedCount: number
}

/**
 * Dump the recorded timeline to JSONL under `globalStorageUri`.
 *
 * The dump is UNCONDITIONAL — it works after tracing has been disabled, and
 * it NEVER clears the evidence.
 *
 * The JSONL file contains ONE record per line (the timeline) followed by a
 * final SUMMARY line carrying the truncation metadata, so the dump is
 * self-describing: an incomplete trace is never presented as exhaustive.
 */
export async function dumpModelBehaviorTrace(context: ModelBehaviorTraceContext): Promise<ModelBehaviorTraceDumpResult> {
	// ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR01: the dump
	// takes a CHECKPOINT of the previously observed edit targets BEFORE it
	// serializes the timeline.
	//
	// The post-write read-back says what the disk held immediately after
	// one write. A command that later restored the file produces no native
	// editor event, so without this checkpoint the trace would still
	// describe the file as changed. The checkpoint is the ACTUAL
	// filesystem observation at dump time, and it is the only authority
	// for a retained-change classification.
	//
	// It is taken through the SAME sink the writes were reported through,
	// so the checkpoint record lands in the dumped timeline.
	await captureEditCheckpoint(modelBehaviorTraceSink)
	const dump = recorder.dump()
	const dir = context.globalStorageUri.fsPath
	await mkdir(dir, { recursive: true })
	const filePath = join(dir, MODEL_BEHAVIOR_TRACE_DUMP_FILE)
	const lines: string[] = dump.records.map((record) => JSON.stringify(record))
	lines.push(
		JSON.stringify({
			kind: "summary",
			traceId: dump.traceId,
			dumpedAt: dump.dumpedAt,
			truncation: dump.truncation,
		}),
	)
	await writeFile(filePath, `${lines.join("\n")}\n`, "utf8")
	return {
		filePath,
		recordCount: dump.records.length,
		truncated: dump.truncation.truncated,
		droppedCount: dump.truncation.droppedCount,
	}
}

/**
 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
 *
 * Test seam for the abnormal-terminal snapshot export.
 *
 * The exported `dumpSdkAbortCauseSnapshots` is the production entry point;
 * this alias exists so a test can import it without depending on the
 * module's other side effects. Production code calls the exported name.
 */
export const _dumpSdkAbortCauseSnapshots = dumpSdkAbortCauseSnapshots

/**
 * The recorded records, oldest first. Exposed for tests and for the
 * comparator's in-process use.
 */
export function getModelBehaviorTraceRecords(): readonly ModelBehaviorTraceRecord[] {
	return recorder.getRecords()
}

/**
 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
 *
 * The dump filename for the abnormal-terminal snapshots.
 *
 * It lives next to the trace dump under `context.globalStorageUri`, so the
 * operator finds both artifacts in ONE place.
 */
export const SDK_ABORT_CAUSE_DUMP_FILE = "sdk-abort-cause-snapshots.json"

/**
 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
 *
 * Write the retained abnormal-terminal snapshots to disk.
 *
 * The artifact is ONE self-contained JSON document holding, per abnormal
 * run, the correlated provider-request / abort-origin / run-terminal
 * evidence — so an analyst does NOT have to reconstruct the event
 * chronology by hand from the flat trace ring.
 *
 * Guarantees:
 *   - LOCAL ONLY. Nothing is uploaded.
 *   - The file is written with RESTRICTED permissions (0o600) because the
 *     artifact may contain error text.
 *   - Writing is ATOMIC (write to a temp file, then rename), so a reader
 *     never observes a half-written artifact.
 *   - When there is nothing to write, the file is NOT created — the absence
 *     of the artifact means "no abnormal termination was observed", which is
 *     itself a fact an operator needs.
 *
 * Never throws: a dump failure must never affect the runtime.
 */
export async function dumpSdkAbortCauseSnapshots(
	context: ModelBehaviorTraceContext,
): Promise<{ filePath: string; snapshotCount: number } | undefined> {
	try {
		const snapshots = getSdkAbortCauseSnapshots()
		if (snapshots.length === 0) {
			return undefined
		}
		const dir = context.globalStorageUri.fsPath
		await mkdir(dir, { recursive: true })
		const filePath = join(dir, SDK_ABORT_CAUSE_DUMP_FILE)
		const payload = {
			kind: "sdk_abort_cause_snapshots",
			schemaVersion: 1,
			dumpedAt: new Date().toISOString(),
			snapshotCount: snapshots.length,
			snapshots,
		}
		// Atomic write: a reader never sees a partial artifact.
		const tempPath = `${filePath}.tmp`
		await writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`, {
			encoding: "utf8",
			mode: 0o600,
		})
		await rename(tempPath, filePath)
		return { filePath, snapshotCount: snapshots.length }
	} catch {
		// Failure isolation: a dump failure must never affect the runtime.
		return undefined
	}
}

/**
 * Test seam: reset the recorder to a pristine state. Production code never
 * calls this.
 */
export function _resetModelBehaviorTrace(): void {
	recorder._reset()
	// ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR01: the
	// checkpoint registry holds RAW PATHS in memory, so it is dropped with
	// the capture it belongs to.
	resetEditCheckpointRegistry()
}
