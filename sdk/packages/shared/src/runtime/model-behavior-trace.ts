/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01
 *
 * Model-agnostic flight recorder for observable model behavior.
 *
 * PURPOSE
 * -------
 * Answer, with executable evidence, the question:
 *
 *   "When a model appears to loop, is it actually making repeated model
 *    decisions, encountering runtime failures, losing context, or performing
 *    productive work that merely requires more calls?"
 *
 * The recorder is a CENTRALIZED bounded ring. It is deliberately NOT one
 * ring per subsystem: the whole point is a single interleaved timeline where
 * model requests, tool executions, loop-detector verdicts, and compaction
 * boundaries can be correlated against one another.
 *
 * HARD CONSTRAINTS (see the ACT)
 * ------------------------------
 *   - Default OFF. No records are produced until explicitly enabled.
 *   - Model-agnostic. No provider/model special-casing anywhere.
 *   - Read-only observation. The recorder NEVER changes model requests,
 *     prompts, tool execution, compaction policy, lifecycle authority, or
 *     loop-detector behavior.
 *   - No disk writes until an explicit Dump. The recorder is memory-only.
 *   - Privacy-preserving. No prompt contents, reasoning text, tool
 *     arguments, tool results, credentials, environment values, or raw
 *     request bodies are recorded by default.
 *   - Bounded. Ring capacity is capped by BOTH a record count and a byte
 *     budget; dropped records are REPORTED (count + sequence range), never
 *     silently presented as exhaustive.
 *   - Failure-isolated. A recorder failure must never affect a model call,
 *     tool execution, or lifecycle commit. Every public entry point is
 *     wrapped so a throw degrades to a no-op.
 *
 * EVIDENCE BOUNDARY
 * -----------------
 * Correlation fields are carried on every record. Where an identity is
 * unavailable the field is ABSENT (not guessed) and the record carries an
 * `evidenceBoundary` marker so an analyst can tell "not correlated" apart
 * from "correlated to the wrong thing". Events are NEVER correlated by
 * timestamp alone.
 */

// =============================================================================
// Limits
// =============================================================================

/** Maximum number of records retained in the ring. */
export const MODEL_BEHAVIOR_TRACE_MAX_RECORDS = 8_192;

/** Maximum retained payload size, in bytes, across all records in the ring. */
export const MODEL_BEHAVIOR_TRACE_MAX_BYTES = 4 * 1024 * 1024;

/** Sentinel used wherever a value could not be observed from the runtime. */
export const MODEL_BEHAVIOR_TRACE_UNAVAILABLE =
	"UNAVAILABLE_FROM_TRACE" as const;

// =============================================================================
// Schema
// =============================================================================

/**
 * The correlation identity carried on every record.
 *
 * Every field is optional on purpose: an unavailable identity is omitted
 * rather than invented. `traceId` is always present because it is minted by
 * the recorder itself.
 */
export interface ModelBehaviorTraceIdentity {
	/** Recorder-scoped id. Stable for the lifetime of the recorder. */
	readonly traceId: string;
	/** Host-owned session id, when the producer knows it. */
	readonly sessionId?: string;
	/** Host-owned task id, when the producer knows it. */
	readonly taskId?: string;
	/** Runtime run id, when the producer knows it. */
	readonly runId?: string;
	/** Agent iteration number, when the producer knows it. */
	readonly iteration?: number;
	/**
	 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
	 *
	 * The per-model-REQUEST correlation id.
	 *
	 * The runtime already mints ONE id per issued model request
	 * (`agent-runtime.ts`) and places it into the request metadata bag, from
	 * where the provider layer reads it (`ai-sdk.ts` reads
	 * `metadata.modelRequestId`) and the task-lifecycle telemetry channel
	 * already carries it. Before this ACT the trace records did NOT carry it,
	 * so a provider-terminal record could not be joined to the provider's own
	 * request identity by anything other than a timestamp.
	 *
	 * It is DISTINCT from the AI SDK `callId` and from any provider HTTP
	 * request id: those are separate identities and are never conflated
	 * with this one.
	 */
	readonly modelRequestId?: string;
	/**
	 * ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01.
	 *
	 * The PREPARATION REQUEST IDENTITY — the id the agent runtime minted
	 * ONCE, EARLY, in `prepareModelRequest()` for the model request being
	 * prepared, BEFORE the compaction pipeline ran.
	 *
	 * It is DISTINCT from {@link ModelBehaviorTraceIdentity.modelRequestId},
	 * which is the PROVIDER ATTEMPT identity (minted later, per issued
	 * attempt). The relationship is:
	 *
	 *   one preparationRequestId  ->  one prepared request
	 *   one prepared request      ->  N provider attempts (retries)
	 *
	 * A provider RETRY against the same prepared request keeps the SAME
	 * `preparationRequestId` and receives a DIFFERENT `modelRequestId`.
	 *
	 * It is forwarded to the compaction DECISION seam so a decision can be
	 * joined to the exact request it measured, and from there to the
	 * dispatch and the provider-reported usage. Before this ACT the decision
	 * seam minted its own identity, which made that join inferential.
	 *
	 * ABSENT (never synthesized) when the producer did not supply one.
	 */
	readonly preparationRequestId?: string;
	/** Configured provider id, when known. */
	readonly providerId?: string;
	/** Configured model id, when known. */
	readonly modelId?: string;
}

/**
 * Classification of the evidence boundary for a record.
 *
 * - `observed`            — the record reflects a directly observed runtime fact.
 * - `partial_identity`    — some correlation identities were unavailable.
 * - `no_identity`         — no session/task/run identity was available.
 * - `synthesized`         — the value was derived (e.g. a fingerprint), not raw.
 * - `inferred_budget`     — the effective budget was inferred by the production resolver.
 */
export type ModelBehaviorTraceEvidenceBoundary =
	| "observed"
	| "partial_identity"
	| "no_identity"
	| "synthesized"
	| "inferred_budget";

/** The event kinds the recorder understands. */
export type ModelBehaviorTraceEvent =
	| "model_config"
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R3/R4).
	 *
	 * The EFFECTIVE model configuration observed at the model-request
	 * boundary, carrying the real session/run identity.
	 */
	| "effective_model_config"
	| "model_request_start"
	| "model_request_finish"
	| "model_request_error"
	| "model_request_abort"
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WIRE-REASONING-TRACE01.
	 *
	 * The SERIALIZED provider wire controls observed for ONE model request.
	 *
	 * This is the ONLY authority on what the provider ACTUALLY received:
	 * the `effective_model_config` event says what the runtime REQUESTED,
	 * and this event says what was SERIALIZED onto the wire.
	 *
	 * The observation carries ONLY the reasoning-relevant control fields
	 * (the serialized thinking mode, the serialized effort, the
	 * Anthropic-compatible `output_config.effort`, the output-token cap)
	 * plus the correlation identity. The prompt, the messages, the tool
	 * arguments and the credentials are NEVER retained.
	 *
	 * The event is OPTIONAL: when no wire observer is registered, no such
	 * record is produced, and the absence of wire evidence is reported as
	 * UNVERIFIED — never as a reasoning mismatch.
	 */
	| "model_wire_reasoning"
	| "tool_start"
	| "tool_finish"
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * A native edit was REQUESTED. This event says nothing about whether
	 * the file was modified.
	 */
	| "edit_attempt"
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * The write layer reported the ACTUAL result of an edit attempt.
	 */
	| "edit_application"
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * An edit attempt failed, with a STRUCTURAL failure category.
	 */
	| "edit_failure"
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R2).
	 *
	 * The write layer RESOLVED the destination of an edit: where the write
	 * would land relative to the active workspace, whether the destination
	 * already existed, and how the input path was classified.
	 *
	 * This event is the ONLY place the trace learns about a write that
	 * landed OUTSIDE the intended workspace. Without it an absolute-path
	 * write outside the workspace and a write inside it produce IDENTICAL
	 * `edit_application` evidence.
	 */
	| "edit_target_resolved"
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R3).
	 *
	 * The write layer INDEPENDENTLY verified one write by reading the
	 * destination back from disk.
	 *
	 * This is the ONLY evidence that the bytes the executor INTENDED to
	 * write are actually the bytes on disk.
	 */
	| "edit_write_verification"
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR01.
	 *
	 * A CHECKPOINT observation of the previously observed edit targets.
	 *
	 * The `edit_write_verification` event records what an INDEPENDENT
	 * read-back observed IMMEDIATELY AFTER an individual write. It says
	 * nothing about whether that state SURVIVED subsequent commands: a
	 * shell command that restores the original content produces no native
	 * editor event, so the last read-back still describes the file as
	 * changed when the trace is dumped.
	 *
	 * This event is the ACTUAL filesystem observation taken at an explicit
	 * checkpoint (an operator checkpoint or a trace dump). It is the ONLY
	 * authority for a retained-change classification.
	 */
	| "edit_checkpoint_observation"
	/**
	 * ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01.
	 *
	 * ONE command's genuine PROCESS outcome, observed at the authority that
	 * actually owns the process — NOT at the tool-call boundary.
	 *
	 * A `run_commands` invocation executes N commands CONCURRENTLY and
	 * returns N positional results. `tool_finish` carries ONE aggregate
	 * outcome for the whole tool call, so a batch whose command 0 exits 0 and
	 * whose command 1 exits 3 is INDISTINGUISHABLE at the trace boundary.
	 * This event restores the per-command cardinality: one observation per
	 * command, correlated by `(sessionId, toolCallId, commandIndex)`.
	 *
	 * A background command produces a NONTERMINAL `running` observation at
	 * the handoff and its authoritative terminal observation LATER — possibly
	 * after the enclosing `tool_finish`. The two are distinct records.
	 */
	| "process_observation"
	| "loop_verdict"
	| "compaction_diagnostics"
	| "compaction_completed"
	/**
	 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
	 *
	 * A TERMINATION was INITIATED — this is the ORIGIN event, observed at
	 * the seam where the abort is actually requested, NOT a retrospective
	 * inference from a terminal `status`.
	 *
	 * Before this ACT there was no origin evidence at all: `status="aborted"`
	 * was indistinguishable between an explicit user cancel, a
	 * recovery-budget controlled stop, a loop-detector hard escalation and
	 * a session disposal.
	 */
	| "run_abort_requested"
	| "run_terminated"
	/**
	 * ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 (RAO-01).
	 *
	 * ONE task-global LOGICAL ADMISSION DECISION, observed AT THE DECISION
	 * BOUNDARY — not reconstructed afterwards.
	 *
	 * The producer is `AgentRuntime.enforceLogicalAdmission()`, the single
	 * production call site of `ResourceAdmissionEnvelope.admitLogicalRequest()`.
	 * The recorded consumed counters are the ENVELOPE'S OWN authoritative
	 * counters, read synchronously immediately before and immediately after
	 * the atomic synchronous admission call. They are therefore never
	 * derived from a provider-request count, a TWL charged round, a runtime
	 * iteration, request-time configuration or a later envelope snapshot.
	 *
	 * ACCOUNTING AUTHORITY CORRELATION. The task-global accounting authority
	 * is the host-owned session id that owns the ONE envelope
	 * (`TaskResourceBudgetAuthority`), and it is carried by the RECORD-LEVEL
	 * `sessionId` identity — no diagnostic-only identifier is minted. Parent,
	 * child and auxiliary admissions are distinguishable because each
	 * emitting runtime stamps its own `admissionSite`, `agentId` and
	 * `parentAgentId`, while the shared envelope's monotonic consumed counter
	 * shows that they charge ONE authority (`consumedBefore` of one decision
	 * is `consumedAfter` of the previous one on the same session).
	 *
	 * The payload carries ONLY structural scalars and closed-vocabulary
	 * tokens: the outcome, the refusal reason, the counters, the effective
	 * allocation, the absolute operator authorization, the tranche size and
	 * the grant transition the admission itself produced. It never carries
	 * prompt content, tool arguments, provider credentials, environment
	 * values or any request body.
	 */
	| "logical_admission"
	/**
	 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01.
	 *
	 * A FILESYSTEM PERMISSION FAILURE was observed at the command
	 * execution boundary.
	 *
	 * This event is the ONLY authority for the operator-visible filesystem
	 * permission section of the task completion report: the completion
	 * report and this recorder read the SAME observation set, so the two
	 * cannot disagree.
	 *
	 * The payload carries structural scalars only — the errno, the
	 * operation, the attribution, the evidence quality and the observed
	 * path. It NEVER carries the command text, its arguments, stdout,
	 * stderr or raw tool output.
	 */
	| "filesystem_permission_observation";

/**
 * One recorded observation.
 *
 * `payload` holds ONLY privacy-safe scalar facts. Raw text, arguments,
 * results, and request bodies are never stored here.
 */
export interface ModelBehaviorTraceRecord extends ModelBehaviorTraceIdentity {
	/** Monotonically increasing sequence number, unique per recorder. */
	readonly seq: number;
	/** ISO-8601 timestamp of the observation. */
	readonly timestamp: string;
	/** What happened. */
	readonly event: ModelBehaviorTraceEvent;
	/** How trustworthy the correlation on this record is. */
	readonly evidenceBoundary: ModelBehaviorTraceEvidenceBoundary;
	/** Privacy-safe scalar facts about the observation. */
	readonly payload: Readonly<Record<string, unknown>>;
}

/**
 * The provenance of the effective input budget.
 *
 * These are the ACTUAL sources the production resolver consults, in
 * precedence order. `fallback_128k` is the production `DEFAULT_MAX_INPUT_TOKENS`
 * fallback used when the model exposes neither an input limit nor a context
 * window.
 */
export type ModelBehaviorTraceBudgetSource =
	| "modelMaxInputTokens"
	| "contextWindow"
	| "userCeiling"
	| "fallback_128k";

/**
 * A snapshot of model configuration.
 *
 * Selected / SDK-resolved / provider-confirmed identities are DISTINCT on
 * purpose. A provider-confirmed identity is only ever populated when the
 * provider actually exposed one — it is never inferred from the request.
 */
export interface ModelBehaviorTraceModelConfig {
	/** What the user selected. */
	readonly selectedProviderId?: string;
	readonly selectedModelId?: string;
	/** What the SDK resolved the request to. */
	readonly runtimeProviderId?: string;
	readonly runtimeModelId?: string;
	/** What the server reported, only when the provider exposed it. */
	readonly providerConfirmedModelId?: string;
	readonly thinkingEnabled?: boolean;
	readonly reasoningEffort?: string;
	readonly temperature?: number;
	readonly topP?: number;
	readonly maxOutputTokens?: number;
	readonly contextWindow?: number;
	readonly maxInputTokens?: number;
	readonly userContextCeiling?: number;
	readonly toolCount?: number;
	readonly toolNames?: readonly string[];
	readonly sourceHead?: string;
	readonly extensionVersion?: string;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R2).
	 *
	 * The SHA-256 of the ACTUAL installed `dist/extension.js` bundle bytes.
	 *
	 * This is the artifact identity, NOT the source identity. It is read from
	 * the installed bundle via `resolveInstalledBundleIdentity()`, so it
	 * describes the bytes that actually ran. `sourceHead` remains a SEPARATE
	 * fact: it is informational only, and "unknown" source provenance never
	 * becomes a match on its own.
	 */
	readonly extensionBundleSha256?: string;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R3).
	 *
	 * The EFFECTIVE context input budget the production compaction/model
	 * resolver actually applies, together with the provenance of the value
	 * that won.
	 *
	 * - `effectiveMaxInputTokens` — the number the production policy uses.
	 * - `inputBudgetSource` — which input determined it
	 *   (`modelMaxInputTokens` | `contextWindow` | `userCeiling` |
	 *   `fallback_128k`).
	 * - `userContextCeilingMode` — `auto` when the configured ceiling is
	 *   undefined AND the operating mode is the verified Auto mode; `explicit`
	 *   when a numeric ceiling governs. This distinguishes "no ceiling
	 *   configured" (a known operating mode) from "ceiling unknown".
	 */
	readonly effectiveMaxInputTokens?: number;
	readonly inputBudgetSource?: string;
	readonly userContextCeilingMode?: "auto" | "explicit";
}

/**
 * A privacy-preserving, stable-within-trace fingerprint of normalized
 * tool arguments.
 *
 * The fingerprint is an HMAC over a canonicalized argument form, keyed by
 * an EPHEMERAL per-trace random key. That means:
 *   - the same normalized arguments produce the same fingerprint WITHIN one
 *     trace (so repetition is detectable),
 *   - the same arguments produce a DIFFERENT fingerprint ACROSS traces
 *     (so a dump cannot be used as a cross-session rainbow table),
 *   - low-entropy values (a bare filename, a flag, a numeric literal) are
 *     not recoverable by dictionary attack, because the key is unknown.
 */
export interface ModelBehaviorTraceFingerprint {
	readonly fingerprint: string;
	/** Key id of the ephemeral key used; never the key itself. */
	readonly keyId: string;
}

// =============================================================================
// Argument normalization (privacy-preserving)
// =============================================================================

/**
 * Normalize an arbitrary argument value into a canonical, comparable shape
 * WITHOUT retaining the original values.
 *
 * Strategy:
 *   - object keys are sorted (so key order does not change the fingerprint),
 *   - string values are replaced by their TYPE plus a length bucket AND a
 *     KEYED digest of the value (see `fingerprintArguments` — the digest is
 *     an HMAC under an ephemeral per-trace key, so it distinguishes two
 *     different same-length strings WITHOUT exposing either, and cannot be
 *     reversed or dictionary-attacked without the key),
 *   - numeric values keep their exact value ONLY in the digest (the
 *     normalized shape records finiteness, not the number),
 *   - array LENGTHS are preserved (a different number of arguments is a
 *     meaningfully different action),
 *   - nested structures are normalized recursively with a depth cap.
 *
 * The result is deliberately lossy in its STRUCTURE, but the final
 * fingerprint is computed over the canonicalized structure together with
 * the keyed digests, so distinct actions stay distinguishable.
 */
export function normalizeTraceArguments(
	value: unknown,
	depth = 0,
	digest?: (input: string) => string | Promise<string>,
): unknown {
	const MAX_DEPTH = 6;
	if (depth > MAX_DEPTH) {
		return { $depth: "truncated" };
	}
	if (value === null) {
		return { $type: "null" };
	}
	if (value === undefined) {
		return { $type: "undefined" };
	}
	switch (typeof value) {
		case "string":
			return {
				$type: "string",
				$len: lengthBucket(value.length),
				...(digest ? { $digest: digest(value) } : {}),
			};
		case "number":
			return {
				$type: "number",
				$finite: Number.isFinite(value),
				...(digest ? { $digest: digest(String(value)) } : {}),
			};
		case "boolean":
			return { $type: "boolean", $value: value };
		case "bigint":
			return { $type: "bigint" };
		case "symbol":
			return { $type: "symbol" };
		case "function":
			return { $type: "function" };
		default:
			break;
	}
	if (Array.isArray(value)) {
		return {
			$type: "array",
			$len: value.length,
			$items: value.map((item) =>
				normalizeTraceArguments(item, depth + 1, digest),
			),
		};
	}
	if (value instanceof Date) {
		return { $type: "date" };
	}
	if (value instanceof Error) {
		return { $type: "error", $name: value.name };
	}
	const record = value as Record<string, unknown>;
	const out: Record<string, unknown> = { $type: "object" };
	for (const key of Object.keys(record).sort()) {
		out[key] = normalizeTraceArguments(record[key], depth + 1, digest);
	}
	return out;
}

/**
 * Asynchronously normalize an argument value, awaiting any keyed digests.
 *
 * This is the variant the recorder uses: the keyed digest is an HMAC, which
 * is asynchronous under WebCrypto.
 */
export async function normalizeTraceArgumentsAsync(
	value: unknown,
	digest: (input: string) => Promise<string>,
	depth = 0,
): Promise<unknown> {
	const MAX_DEPTH = 6;
	if (depth > MAX_DEPTH) {
		return { $depth: "truncated" };
	}
	if (value === null) {
		return { $type: "null" };
	}
	if (value === undefined) {
		return { $type: "undefined" };
	}
	switch (typeof value) {
		case "string":
			return {
				$type: "string",
				$len: lengthBucket(value.length),
				$digest: await digest(value),
			};
		case "number":
			return {
				$type: "number",
				$finite: Number.isFinite(value),
				$digest: await digest(String(value)),
			};
		case "boolean":
			return { $type: "boolean", $value: value };
		case "bigint":
			return { $type: "bigint" };
		case "symbol":
			return { $type: "symbol" };
		case "function":
			return { $type: "function" };
		default:
			break;
	}
	if (Array.isArray(value)) {
		const items = await Promise.all(
			value.map((item) =>
				normalizeTraceArgumentsAsync(item, digest, depth + 1),
			),
		);
		return { $type: "array", $len: value.length, $items: items };
	}
	if (value instanceof Date) {
		return { $type: "date" };
	}
	if (value instanceof Error) {
		return { $type: "error", $name: value.name };
	}
	const record = value as Record<string, unknown>;
	const out: Record<string, unknown> = { $type: "object" };
	for (const key of Object.keys(record).sort()) {
		out[key] = await normalizeTraceArgumentsAsync(
			record[key],
			digest,
			depth + 1,
		);
	}
	return out;
}

/**
 * Bucket a length into a small, non-revealing band.
 *
 * Bands (not exact lengths) keep the fingerprint stable against trivial
 * jitter while still distinguishing materially different argument shapes.
 */
function lengthBucket(length: number): string {
	if (length === 0) return "0";
	if (length <= 4) return "1-4";
	if (length <= 16) return "5-16";
	if (length <= 64) return "17-64";
	if (length <= 256) return "65-256";
	if (length <= 1024) return "257-1024";
	return "1025+";
}

// =============================================================================
// Keyed fingerprint (ephemeral per-trace)
// =============================================================================

/**
 * Minimal HMAC-SHA256 over a string, implemented on top of the platform
 * `crypto` module.
 *
 * This lives in `@cline/shared` (not in the extension) so the SDK core can
 * fingerprint tool arguments with the SAME key material the extension
 * recorder uses — a fingerprint computed in one place and compared in
 * another must agree.
 */
export async function hmacSha256(
	key: string,
	message: string,
): Promise<string> {
	const subtle = globalThis.crypto?.subtle;
	if (!subtle) {
		throw new Error("model-behavior-trace: WebCrypto subtle is unavailable");
	}
	const encoder = new TextEncoder();
	const keyBytes = await subtle.importKey(
		"raw",
		encoder.encode(key),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	const signature = await subtle.sign(
		"HMAC",
		keyBytes,
		encoder.encode(message),
	);
	return [...new Uint8Array(signature)]
		.map((byte) => byte.toString(16).padStart(2, "0"))
		.join("");
}

/**
 * Stable canonical JSON serialization (sorted keys) for fingerprinting.
 */
export function canonicalizeTraceValue(value: unknown): string {
	if (value === null || typeof value !== "object") {
		return JSON.stringify(value ?? null) ?? "null";
	}
	if (Array.isArray(value)) {
		return `[${value.map((item) => canonicalizeTraceValue(item)).join(",")}]`;
	}
	const record = value as Record<string, unknown>;
	const parts = Object.keys(record)
		.sort()
		.map(
			(key) => `${JSON.stringify(key)}:${canonicalizeTraceValue(record[key])}`,
		);
	return `{${parts.join(",")}}`;
}

// =============================================================================
// Tool categorization
// =============================================================================

/** Coarse tool category. Used for milestone/analysis grouping. */
export type ModelBehaviorTraceToolCategory =
	| "read"
	| "search"
	| "write"
	| "test"
	| "command"
	| "other";

// =============================================================================
// Edit observation schema
// =============================================================================
//
// ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01
//
// The edit chain is:
//
//   edit requested → authorized → executor invoked → mutation applied
//     → file revision observed → subsequent revision → verification
//
// Each link has a DIFFERENT authority, and the trace records them as
// SEPARATE events so a generic "tool succeeded" can never be mistaken for
// "a source file was actually modified".
//
// PRIVACY: nothing below carries a raw path, a raw content hash of user
// data, old/new text, a patch body, or a command. File identity is an
// EPHEMERAL keyed fingerprint that is stable within ONE capture and is not
// comparable across captures.

/**
 * The structural kind of edit the model requested.
 *
 * Derived from the TOOL INPUT SHAPE (never from model prose), so the
 * classification is reproducible.
 */
export type ModelBehaviorTraceEditOperation =
	| "create"
	| "replace"
	| "insert"
	| "update"
	| "delete"
	| "move";

/**
 * The authorization state of an edit at the moment the executor boundary
 * was reached.
 *
 * - `approved` — the runtime authorized the tool call.
 * - `rejected` — the runtime DENIED the tool call (user or host policy).
 * - `skipped` — the runtime never asked for authorization because the call
 *   was structurally ineligible (unknown tool, schema-invalid input,
 *   policy-disabled tool, pre-execution recovery breaker).
 * - `unavailable` — the authorization state could not be observed.
 */
export type ModelBehaviorTraceEditApprovalOutcome =
	| "approved"
	| "rejected"
	| "skipped"
	| "unavailable";

/**
 * The structural classification of an edit failure.
 *
 * These categories are produced from TYPED executor results (the SDK's
 * `DiffError` for patch problems, the editor executor's own typed
 * rejections) — NEVER by substring-searching model-generated error prose.
 */
export type ModelBehaviorTraceEditFailureCategory =
	| "text_not_found"
	| "multiple_matches"
	| "invalid_patch"
	| "hunk_mismatch"
	| "path_rejected"
	| "permission_denied"
	| "approval_rejected"
	| "timeout"
	| "runtime_abort"
	// ACT-CLINEMM-HAA-03-03: the scoped source-revision precondition's typed
	// refusals. A refusal means the guarded edit returned BEFORE any write, so
	// the file is unchanged; it is never a success and never a silent downgrade
	// to the legacy route.
	| "revision_invalid_assertion"
	| "revision_mismatch"
	| "revision_unsupported_scope"
	| "revision_unavailable"
	| "unknown";

/**
 * The outcome of the write attempt itself.
 *
 * - `applied` — at least one file was actually mutated.
 * - `rejected` — the executor refused the edit (e.g. ambiguous match).
 * - `failed` — the executor ran and the write did not complete.
 * - `timed_out` — the executor exceeded its timeout.
 */
export type ModelBehaviorTraceEditApplicationOutcome =
	| "applied"
	| "rejected"
	| "failed"
	| "timed_out";

/**
 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
 *
 * WHO initiated a termination.
 *
 * This is observed at the seam where the abort is actually REQUESTED, never
 * inferred afterwards from a terminal status. The set is deliberately
 * restricted to the origins the runtime can actually observe at a real
 * production seam — a classification the runtime cannot determine reliably
 * is NOT defined here, because a fabricated origin is worse than an absent
 * one.
 *
 * - `explicit_abort_request`    — an abort was requested through the public
 *                                 `abort()` API by a host / caller.
 * - `runtime_controlled_stop`    — the runtime itself stopped the run through
 *                                 a controlled-stop path (e.g. the bounded
 *                                 recovery budget, or a hook requesting a
 *                                 stop). This is DISTINCT from an explicit
 *                                 cancel.
 * - `loop_detector_escalation`   — the production loop detector escalated.
 * - `session_disposal`           — the session was disposed / shut down.
 * - `provider_exception`         — a provider failure terminated the run.
 * - `unknown`                    — the origin could not be determined.
 */
export type ModelBehaviorTraceAbortOrigin =
	| "explicit_abort_request"
	| "runtime_controlled_stop"
	| "loop_detector_escalation"
	| "session_disposal"
	| "provider_exception"
	| "unknown";

/**
 * ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01.
 *
 * WHICH production seam REQUESTED a runtime-controlled stop.
 *
 * `runtime_controlled_stop` is a SINGLE origin produced by SEVERAL distinct
 * authorities: the completion gate, the terminal (execution-stagnation)
 * authority, the bounded-recovery latch, the observation-capacity latch and
 * the four runtime hook seams all terminate the run through the SAME
 * `applyStopControl` sink. The origin alone therefore cannot say which
 * authority decided the stop — which is exactly why an incident that reports
 * only the origin cannot be diagnosed.
 *
 * The authority is declared by the seam that requests the stop, for the same
 * reason the ORIGIN is: that seam is the only party that knows which
 * production path initiated the termination. It is NEVER inferred afterwards
 * from the terminal status.
 *
 * The set is restricted to authorities the runtime can observe at a REAL
 * production seam. A classification the runtime cannot determine reliably is
 * not defined, because a fabricated authority is worse than an absent one.
 */
export type ModelBehaviorTraceStopAuthority =
	/** The completion gate rejected the completion (hold / dead-end). */
	| "completion_gate"
	/** The terminal authority (execution stagnation) decided to terminate. */
	| "terminal_authority"
	/** The bounded (second-stage) recovery latch exhausted the allowance. */
	| "bounded_recovery_latch"
	/** The observation-capacity authority refused to continue. */
	| "observation_capacity"
	/** A runtime hook requested the stop (beforeRun / beforeModel / ...). */
	| "runtime_hook"
	/**
	 * The consecutive-mistake tracker requested the stop (its
	 * `action: "stop"` decision). ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01-CORRECTION-01:
	 * the producer declares its OWN authority, so this seam is distinguishable
	 * from an unclassified stop.
	 */
	| "mistake_tracker"
	/** The stop was requested at a seam with no further classification. */
	| "unclassified";

/**
 * ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01.
 *
 * The TYPED reason a runtime-controlled stop occurred.
 *
 * This is a CLOSED vocabulary, not a free-form message. A free-form reason
 * would be exactly as unexportable as the existing `abortReason` (which the
 * incident-export boundary deliberately drops), so a typed reason is what
 * makes the stop diagnosable from an exported incident.
 *
 * `unclassified` is a FIRST-CLASS member: an unrecognized stop stays
 * explicitly unknown and is never back-filled with a guess.
 */
export type ModelBehaviorTraceStopReason =
	| "execution_stagnation_recovery_exhausted"
	| "execution_stagnation_recovery_undelivered"
	// ACT-CLINEMM-ESPC-03-C1-C2 (F02) — THE INDEPENDENT
	// RECONNAISSANCE-CONTINUATION-EXHAUSTED CAUSE.
	//
	// It mirrors `AgentRuntimeStopReason`'s own member so the typed trace
	// vocabulary admits the token the producing authority already emits. The
	// member is ADDITIVE: it drops nothing and stays distinct from
	// `execution_stagnation_recovery_exhausted` (which asserts consecutive
	// non-advancement this trajectory never had) and from
	// `execution_stagnation_recovery_undelivered` (a delivery fault).
	| "execution_stagnation_reconnaissance_continuation_exhausted"
	| "bounded_recovery_exhausted"
	| "observation_capacity_exhausted"
	| "completion_hold_dead_end"
	| "twl_control_plane_bound_exhausted"
	| "twl_work_plane_admission_denied"
	| "operator_cancellation"
	| "unclassified";

/**
 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
 *
 * WHICH production path produced the SDK run-terminal result.
 *
 * - `resolved_run_result`      — the run returned a result object.
 * - `caught_exception`         — the run threw and the boundary caught it.
 * - `controlled_stop`          — the run ended via a controlled-stop path.
 * - `observed_cancellation`    — the run ended because an abort was observed.
 */
export type ModelBehaviorTraceTerminalPath =
	| "resolved_run_result"
	| "caught_exception"
	| "controlled_stop"
	| "observed_cancellation";

/**
 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
 *
 * The OBSERVED outcome of a provider request.
 *
 * The distinction between `completed` and the terminal failures matters:
 * a clean provider finish reason is not necessarily available when a request
 * throws or is cancelled, and that absence must be preserved rather than
 * filled in.
 *
 * - `completed`                 — the provider stream finished normally.
 * - `provider_error`            — the provider reported a terminal error.
 * - `stream_error`              — the stream failed after it had started.
 * - `timeout`                   — a native timeout aborted the request.
 * - `caller_cancelled`          — the caller cancelled the request.
 * - `in_flight_at_run_end`      — NO terminal provider event was observed
 *                                before the run ended. This is an
 *                                OBSERVATIONAL classification, not a
 *                                provider fault.
 * - `terminal_event_unobserved` — the request was observed to end but no
 *                                terminal provider event was seen.
 */
export type ModelBehaviorTraceRequestOutcome =
	| "completed"
	| "provider_error"
	| "stream_error"
	| "timeout"
	| "caller_cancelled"
	| "in_flight_at_run_end"
	| "terminal_event_unobserved";

/**
 * The provenance of a recorded fact.
 *
 * - `REAL_PRODUCTION_SEAM` — observed at the layer that performs the write.
 * - `INFERRED` — a heuristic derived from correlated observations.
 */
export type ModelBehaviorTraceEvidenceProvenance =
	| "REAL_PRODUCTION_SEAM"
	| "INFERRED";

/**
 * One observed file mutation, reported by the layer that performed the write.
 *
 * The `contentVersion` pair is an EPHEMERAL keyed fingerprint of the file's
 * bytes: `pre` is the version observed before the write, `post` the version
 * observed after it. Equal pre/post values mean the write was a NO-OP.
 */
export interface ModelBehaviorTraceEditFileMutation {
	/**
	 * Ephemeral HMAC of the resolved path. Never the path itself.
	 *
	 * ABSENT when the sink could not compute it; the record then says the
	 * identity is unavailable rather than inventing one.
	 */
	readonly fileIdentity?: string;
	/** Ephemeral fingerprint of the file content BEFORE the write. */
	readonly contentVersionPre?: string;
	/** Ephemeral fingerprint of the file content AFTER the write. */
	readonly contentVersionPost?: string;
	/** Approximate lines added, when safely computable. */
	readonly linesAdded?: number;
	/** Approximate lines removed, when safely computable. */
	readonly linesRemoved?: number;
	/**
	 * True when the measurement was skipped because the file exceeded the
	 * instrumentation's size limit. The write still happened; only the
	 * measurement was skipped.
	 */
	readonly measurementSkipped?: "MEASUREMENT_SKIPPED_SIZE_LIMIT";
}

/**
 * The observed result of ONE edit attempt.
 *
 * `mutatedFileCount` and `requestedFileCount` are kept separate so a
 * PARTIALLY applied multi-file patch is reported accurately: a failure
 * after the first file was written is NOT "zero applied changes".
 */
export interface ModelBehaviorTraceEditApplication {
	/**
	 * The runtime tool-call identity that produced this observation.
	 *
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01-CORR01: this is the
	 * ONLY authority that joins an application/failure to its originating
	 * `edit_attempt`. The runtime stamps the identity into the trusted
	 * tool-context metadata and the executor forwards it verbatim, so the
	 * join is an exact identity match — never a timestamp proximity or an
	 * array adjacency.
	 *
	 * ABSENT when the executor was invoked without a trusted identity (a
	 * sink attached outside the runtime's tool context). Such an observation
	 * stays UNVERIFIED: it is counted on its own, but it is never paired
	 * with an attempt.
	 */
	readonly toolCallId?: string;
	/**
	 * The native editing tool that performed the write: `editor` or
	 * `apply_patch`.
	 *
	 * The two are MUTUALLY EXCLUSIVE in the tool registry, so this field
	 * records WHICH native editing tool was actually available to the
	 * model in this run.
	 */
	readonly toolName?: string;
	/** The structural outcome of the write attempt. */
	readonly outcome: ModelBehaviorTraceEditApplicationOutcome;
	/** Failure category, when the outcome was not `applied`. */
	readonly failureCategory?: ModelBehaviorTraceEditFailureCategory;
	/** How many files the edit REQUESTED. */
	readonly requestedFileCount: number;
	/** How many files were ACTUALLY mutated. */
	readonly mutatedFileCount: number;
	/**
	 * How many requested files were NOT mutated.
	 *
	 * Derived from the executor's own accounting, not from a diff.
	 */
	readonly unmutatedFileCount: number;
	/**
	 * True when every requested file was written but the content is
	 * byte-identical to before (a no-op edit).
	 */
	readonly noOp: boolean;
	/** Per-file pre/post content-version fingerprints. */
	readonly fileMutations?: readonly ModelBehaviorTraceEditFileMutation[];
	/** Elapsed executor duration, in milliseconds. */
	readonly durationMs?: number;
	/** The provenance of this observation. */
	readonly provenance: ModelBehaviorTraceEvidenceProvenance;
}

// =============================================================================
// Edit target resolution schema
// =============================================================================
//
// ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R2/R3)
//
// WHY THIS EXISTS
// ---------------
// The `edit_application` event answers "did the write call return without an
// error?". It does NOT answer "WHERE did the write land?", and it does NOT
// answer "what is actually on disk afterwards?".
//
// Those two gaps are exactly what makes a benchmark run that produced
// THIRTEEN applied native writes and ZERO retained workspace changes
// unexplainable from the trace alone:
//
//   - the production executor ACCEPTS an absolute input path without any
//     containment check, so an out-of-workspace write is indistinguishable
//     from an in-workspace write in the existing evidence;
//   - the existing `contentVersionPost` is the fingerprint of the content
//     the executor INTENDED to write, not of the bytes on disk, so it can
//     never contradict a successful write.
//
// The types below close both gaps with BOUNDED, PRIVACY-SAFE facts. No raw
// absolute path, no relative path, no file content and no source text is
// ever carried: identities are EPHEMERAL keyed HMACs computed by the sink.

/**
 * How the executor's INPUT path was classified before resolution.
 *
 * - `relative` — the model supplied a path relative to the executor's
 *   working directory.
 * - `absolute` — the model supplied an absolute path. This is the
 *   classification that MATTERS: the production executor accepts an
 *   absolute path as-is, so an absolute path is the only way a native
 *   write can land outside the workspace without an error.
 */
export type ModelBehaviorTraceEditPathInputKind = "relative" | "absolute";

/**
 * Where the resolved destination sits relative to the ACTIVE workspace.
 *
 * - `active_workspace` — the canonical destination is under the active
 *   workspace root.
 * - `other_workspace` — the canonical destination is under a DIFFERENT
 *   known workspace root.
 * - `outside_workspace` — the canonical destination is outside every known
 *   workspace root.
 * - `unknown` — the destination could not be classified (no workspace
 *   identity was available to the executor).
 */
export type ModelBehaviorTraceEditDestinationScope =
	| "active_workspace"
	| "other_workspace"
	| "outside_workspace"
	| "unknown";

/**
 * The MARKER used when the destination scope could not be established.
 *
 * A missing canonicalization is NEVER silently reported as "inside the
 * workspace": the trace records the failure to verify instead.
 */
export const MODEL_BEHAVIOR_TRACE_PATH_SCOPE_UNVERIFIED =
	"PATH_SCOPE_UNVERIFIED" as const;

/**
 * The resolution of ONE edit destination.
 *
 * Every field is privacy-safe: the workspace identity and the file identity
 * are EPHEMERAL keyed fingerprints, and the destination itself is described
 * only by its SCOPE relative to the workspace.
 */
export interface ModelBehaviorTraceEditTargetResolution {
	/**
	 * The runtime tool-call identity that produced this observation.
	 *
	 * The SAME identity the `edit_attempt` / `edit_application` events
	 * carry, so all three links of one edit join by EXACT identity.
	 */
	readonly toolCallId?: string;
	/** The native editing tool that resolved the destination. */
	readonly toolName?: string;
	/** How the INPUT path was classified. */
	readonly inputPathKind: ModelBehaviorTraceEditPathInputKind;
	/**
	 * The ephemeral fingerprint of the ACTIVE workspace root.
	 *
	 * ABSENT when the executor had no workspace identity. It is an
	 * HMAC of the canonical workspace path — never the path itself.
	 */
	readonly workspaceIdentity?: string;
	/**
	 * The ephemeral fingerprint of the EXECUTOR's working directory.
	 *
	 * This is NOT necessarily the workspace: the production tool
	 * definitions default `cwd` to `process.cwd()`, which in the VS Code
	 * extension host is frequently NOT the workspace root. Recording the
	 * two identities separately is what makes the difference visible.
	 *
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR01: this is the
	 * fingerprint of the EXECUTOR'S OWN working directory — the `cwd` the
	 * tool execution boundary was given — and NEVER of the edit
	 * destination. Two destinations written from the SAME cwd therefore
	 * carry the SAME `executorCwdIdentity`.
	 *
	 * ABSENT when the executor had no working directory to report; the
	 * identity is then unavailable rather than substituted by a
	 * destination fingerprint.
	 */
	readonly executorCwdIdentity?: string;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR02: the
	 * ephemeral fingerprint of the RESOLVED DESTINATION PATH.
	 *
	 * This is the SHARED, TRUSTED per-target identity. It is the SAME
	 * fingerprint the `edit_write_verification` event carries for the same
	 * destination, because both are computed by the sink from the same
	 * resolved path.
	 *
	 * WHY IT EXISTS
	 * -------------
	 * The destination scope and the independent verification describe two
	 * views of the SAME write, but a single tool call can write MANY
	 * destinations. `toolCallId` alone therefore cannot say WHICH scope
	 * belongs to WHICH verified write: several destinations share one
	 * tool-call id. With this identity the two views join by EXACT
	 * per-target identity, and an ambiguous join is rejected rather than
	 * guessed.
	 *
	 * ABSENT when the fingerprint could not be computed. The destination is
	 * then reported as UNATTRIBUTED — never attributed by tool-call id
	 * alone.
	 */
	readonly fileIdentity?: string;
	/**
	 * The canonical scope of the resolved destination.
	 */
	readonly destinationScope: ModelBehaviorTraceEditDestinationScope;
	/**
	 * True when the destination was canonically resolved (symlinks
	 * followed) and the scope was therefore established from the REAL
	 * target rather than from a lexical guess.
	 */
	readonly canonicalized: boolean;
	/**
	 * True when the destination file EXISTED before the operation.
	 *
	 * This is what separates a genuine NEW-file creation from an
	 * OVERWRITE of an existing file. A `create` operation applied to an
	 * already-existing file is an overwrite, and the trace must not
	 * report it as a new file.
	 */
	readonly destinationExistedBefore: boolean;
	/**
	 * True when the resolved destination was under the DESIGNATED
	 * benchmark root (the root the operator nominated for the run).
	 *
	 * When no benchmark root was designated this field is ABSENT, and the
	 * `benchmarkRootIdentity` is absent too — "no benchmark root" is
	 * never reported as "outside the benchmark root".
	 */
	readonly underBenchmarkRoot?: boolean;
	/**
	 * The ephemeral fingerprint of the designated benchmark root.
	 */
	readonly benchmarkRootIdentity?: string;
	/** The provenance of this resolution. */
	readonly provenance: ModelBehaviorTraceEvidenceProvenance;
}

/**
 * The INDEPENDENT verification of one write, measured from disk.
 *
 * The distinction this type exists to preserve:
 *
 * - the INTENDED fingerprint is what the executor calculated from the
 *   content it was about to write;
 * - the ACTUAL fingerprint is what an INDEPENDENT read-back observed on
 *   disk afterwards.
 *
 * When they differ, the write landed somewhere else (or was rewritten).
 * When the read-back could not be performed, the outcome is UNVERIFIED —
 * never "succeeded".
 *
 * NOTHING in this type asserts DURABILITY. A successful write is not an
 * fsync, and a successful read-back is not a proof that the bytes survive a
 * power loss. The type deliberately has no durability field.
 */
export interface ModelBehaviorTraceEditWriteVerification {
	/** The runtime tool-call identity. */
	readonly toolCallId?: string;
	/** The native editing tool that performed the write. */
	readonly toolName?: string;
	/** The ephemeral fingerprint of the file the write targeted. */
	readonly fileIdentity?: string;
	/** True when the write call returned without throwing. */
	readonly writeReturned: boolean;
	/** True when an independent read-back was actually attempted. */
	readonly readbackAttempted: boolean;
	/**
	 * True when the independent read-back observed the SAME bytes the
	 * executor intended to write.
	 *
	 * False when the read-back observed DIFFERENT bytes. ABSENT when the
	 * read-back was not attempted or did not complete.
	 */
	readonly readbackMatched?: boolean;
	/**
	 * True when the destination file EXISTED when the read-back ran.
	 *
	 * A file that was created and then deleted reports `false` here — it
	 * is NOT evidence of a retained change.
	 */
	readonly fileExistsAfterWrite: boolean;
	/**
	 * The fingerprint of the content actually observed on disk.
	 *
	 * This is the INDEPENDENTLY MEASURED fingerprint, never the
	 * intended one.
	 */
	readonly actualContentFingerprint?: string;
	/**
	 * The fingerprint of the content the executor INTENDED to write.
	 *
	 * Present so a consumer can compare it against the actual one
	 * WITHOUT re-deriving the intent.
	 */
	readonly intendedContentFingerprint?: string;
	/**
	 * Why the measurement was skipped, when it was.
	 *
	 * - `MEASUREMENT_SKIPPED_SIZE_LIMIT` — the file exceeded the
	 *   instrumentation's size budget.
	 * - `READBACK_UNAVAILABLE` — the destination could not be read back
	 *   (it was removed between the write and the read, or the read
	 *   failed). The write's outcome is then UNVERIFIED.
	 * - `READBACK_NOT_ATTEMPTED` — the read-back was not performed.
	 */
	readonly measurementSkippedReason?:
		| "MEASUREMENT_SKIPPED_SIZE_LIMIT"
		| "READBACK_UNAVAILABLE"
		| "READBACK_NOT_ATTEMPTED";
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR01: the number
	 * of bytes the read-back asked the operating system for.
	 *
	 * This is the RESOURCE observation of the read-back. A bounded read
	 * never asks for more than `EDIT_OBSERVATION_MAX_FILE_BYTES + 1`,
	 * whatever the destination's size; a whole-file read would report the
	 * whole file's size here.
	 */
	readonly readBytesRequested?: number;
	/**
	 * The provenance of the verification.
	 *
	 * `REAL_PRODUCTION_SEAM` means the read-back was a real filesystem
	 * read performed by the write layer.
	 */
	readonly provenance: ModelBehaviorTraceEvidenceProvenance;
}

// =============================================================================
// Edit checkpoint observation schema
// =============================================================================
//
// ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR01
//
// WHY THIS EXISTS
// ---------------
// The `edit_write_verification` event records what an INDEPENDENT read-back
// observed IMMEDIATELY AFTER an individual write. It is real evidence about
// the disk state at that instant — but it says NOTHING about whether that
// state SURVIVED the commands that ran afterwards.
//
// The failure mode is concrete:
//
//   T1  native editor writes B        → read-back confirms B on disk
//   T2  a shell command restores A     → NO native editor event is emitted
//   T3  the trace is dumped            → the last read-back still says "B"
//
// A comparator that derives "retained change" from the last read-back
// therefore reports RETAINED_CHANGED for a workspace that is demonstrably
// back at A. The classification is unsound.
//
// The fix is a SEPARATE, EXPLICIT filesystem observation taken at a
// checkpoint — an operator checkpoint or a trace dump. The write layer
// keeps an EPHEMERAL, IN-MEMORY registry of the destinations it has
// observed, and at checkpoint time re-observes each of them. The registry
// holds RAW PATHS ONLY in memory; nothing is ever serialized, and only
// ephemeral fingerprints leave it.
//
// A retained-change classification REQUIRES this observation. When no
// checkpoint was captured, the honest answer is UNAVAILABLE_FROM_TRACE.

/**
 * The state of ONE previously observed target at a checkpoint.
 *
 * - `present` — the target exists at the checkpoint and its content was
 *   measured.
 * - `absent` — the target does NOT exist at the checkpoint. It was deleted
 *   (or never created) after the last observed write.
 * - `unreadable` — the target exists but could not be read (a permission
 *   error, an I/O error). The state is genuinely UNKNOWN — it is never
 *   reported as "unchanged".
 */
export type ModelBehaviorTraceEditCheckpointTargetState =
	| "present"
	| "absent"
	| "unreadable";

/**
 * The CHECKPOINT observation of ONE previously observed edit target.
 *
 * Every field is privacy-safe: the target is identified by an EPHEMERAL
 * keyed fingerprint and described only by its OBSERVED STATE.
 */
export interface ModelBehaviorTraceEditCheckpointTarget {
	/** The ephemeral fingerprint of the observed target. */
	readonly fileIdentity?: string;
	/**
	 * The state of the target at the checkpoint.
	 */
	readonly state: ModelBehaviorTraceEditCheckpointTargetState;
	/**
	 * The fingerprint of the content observed at the checkpoint.
	 *
	 * ABSENT when the target was absent or unreadable.
	 */
	readonly contentFingerprint?: string;
	/**
	 * Why the content was not measured, when it was not.
	 *
	 * - `MEASUREMENT_SKIPPED_SIZE_LIMIT` — the target exceeded the
	 *   instrumentation's size budget.
	 * - `READBACK_UNAVAILABLE` — the target could not be read.
	 */
	readonly measurementSkippedReason?:
		| "MEASUREMENT_SKIPPED_SIZE_LIMIT"
		| "READBACK_UNAVAILABLE";
}

/**
 * The checkpoint observation of the previously observed edit targets.
 *
 * This is the ONLY authority for a retained-change classification.
 */
export interface ModelBehaviorTraceEditCheckpointObservation {
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR02: the
	 * session that owns the runs this checkpoint observed.
	 *
	 * The checkpoint is a CAPTURE-scoped observation, but the evidence it
	 * carries belongs to a SPECIFIC run. Without this identity the
	 * comparator's identity-verified scope drops the checkpoint entirely
	 * when a run is selected, and a checkpoint that aggregates two runs
	 * cannot be attributed to either.
	 */
	readonly sessionId?: string;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR02: the run
	 * that owns the targets this checkpoint observed.
	 */
	readonly runId?: string;
	/**
	 * The number of previously observed targets the checkpoint re-observed.
	 */
	readonly observedTargetCount: number;
	/**
	 * The per-target checkpoint observations.
	 */
	readonly targets: readonly ModelBehaviorTraceEditCheckpointTarget[];
	/**
	 * The provenance of the checkpoint observation.
	 *
	 * `REAL_PRODUCTION_SEAM` means the checkpoint was a real filesystem
	 * observation performed by the write layer.
	 */
	readonly provenance: ModelBehaviorTraceEvidenceProvenance;
}

/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
 *
 * The tool-context metadata key that carries the trace sink into the
 * executor.
 *
 * The runtime stamps the sink onto every `AgentToolContext`'s metadata,
 * so the executor can reach the observation channel WITHOUT changing the
 * public `EditorExecutor` / `ApplyPatchExecutor` signatures and WITHOUT
 * adding a public protocol field.
 */
export const EDIT_OBSERVATION_SINK_METADATA_KEY =
	"__clineModelBehaviorTraceSink";

/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
 *
 * The tool-context metadata key that carries the correlation identity
 * (session / run / tool call) into the executor.
 */
export const EDIT_OBSERVATION_IDENTITY_METADATA_KEY =
	"__clineModelBehaviorTraceIdentity";

/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
 *
 * The tool-context metadata key that carries the AUTHORIZATION OUTCOME
 * into the executor.
 *
 * The runtime is the authority for whether a tool call was authorized:
 * only it knows whether the host denied the call, whether the tool was
 * policy-disabled, and whether the approval round-trip happened at all.
 * The executor cannot infer any of that, so the runtime hands the
 * structural answer down through the tool context.
 */
export const EDIT_OBSERVATION_APPROVAL_METADATA_KEY =
	"__clineModelBehaviorTraceApprovalOutcome";

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02.
 *
 * The tool-context metadata key that carries the VERIFIED MUTATION FACT
 * REPORTER into the mutation executor.
 *
 * WHY A CONTEXT KEY
 * -----------------
 * The tool envelope owns the reporter (it is the layer that assembles the
 * result the progress classifier reads), but the executor owns the write.
 * The executor is built by the HOST, so the tool envelope cannot inject a
 * callback into it at construction time. The tool context is the channel the
 * executor already reads, so the reporter travels there.
 *
 * WHY IT IS A FACT REPORTER AND NOT A SINK
 * -----------------------------------------
 * The reporter is BOUNDED: it carries ONE verified fact per write, and it is
 * installed by the tool envelope that owns the write's result. It is not a
 * telemetry stream and it establishes no authority.
 *
 * Its ABSENCE means the fact is NOT ESTABLISHED — never "unchanged".
 */
export const EDIT_MUTATION_REPORTER_METADATA_KEY =
	"__clineEditMutationReporter";

/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R2).
 *
 * The tool-context metadata key that carries the WORKSPACE IDENTITY into the
 * executor.
 *
 * The executor is the only layer that knows the RESOLVED destination, so it
 * is the only layer that can classify a destination as inside or outside the
 * workspace. It needs the workspace root to do that, and the host owns the
 * workspace root — so the host hands it down here.
 *
 * The value is a plain object of ABSOLUTE PATHS. It is consumed INSIDE the
 * executor to compute SCOPES and EPHEMERAL fingerprints; it is never
 * forwarded to the sink and never recorded.
 */
export const EDIT_OBSERVATION_WORKSPACE_METADATA_KEY =
	"__clineModelBehaviorTraceWorkspace";

/**
 * ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01.
 *
 * The tool-context metadata key that carries the trace sink into the
 * COMMAND EXECUTOR.
 *
 * This is the SAME established channel the edit instrumentation uses
 * (`EDIT_OBSERVATION_SINK_METADATA_KEY`): the runtime stamps the sink onto
 * every `AgentToolContext`'s metadata, so the executor can reach the
 * observation channel WITHOUT changing the public `ShellExecutor` signature
 * and WITHOUT adding a public protocol field.
 *
 * The command executor is the ONLY layer that knows the true process
 * outcome: the foreground executor owns the VS Code terminal's completion
 * details, and the background executor owns the `CommandJobManager` that
 * supervises the process tree. Neither fact is reachable from the tool-call
 * boundary.
 */
export const COMMAND_PROCESS_OBSERVATION_SINK_METADATA_KEY =
	"__clineModelBehaviorTraceSink";

/**
 * ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01.
 *
 * The tool-context metadata key that carries the PER-COMMAND positional
 * identity into the command executor.
 *
 * `executeShellCommands` fans out over the command array CONCURRENTLY and
 * knows each command's POSITIONAL index; the executor receives only the
 * command, the cwd, and the tool context. Without this stamp the executor
 * cannot tell command 0 from command 1 in a batch, so the per-command
 * correlation key `(sessionId, toolCallId, commandIndex)` cannot be formed.
 *
 * The value is a plain NUMBER — the positional index of the command within
 * its `run_commands` batch. It is NOT a model-provided value and it is NOT
 * a command string.
 */
export const COMMAND_PROCESS_OBSERVATION_INDEX_METADATA_KEY =
	"__clineCommandProcessObservationIndex";

/**
 * ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01.
 *
 * The TERMINAL CLASS of one observed command process.
 *
 * These are the classes the source authorities can actually distinguish.
 * The set is deliberately CLOSED so an unknown class cannot be invented:
 *
 *   - `running`            — a background handoff; the terminal outcome is
 *                            not yet observed. NOT a success.
 *   - `exited`             — a real process terminal observation. The exit
 *                            code is carried ONLY when it was actually
 *                            observed; its absence means "unknown", never 0.
 *   - `cancelled`          — a host-owned cancellation outcome.
 *   - `deadline_exceeded`  — the host execution deadline was reached.
 *   - `spawn_failed`       — no successful process spawn.
 *   - `containment_failed` — the terminal containment invariant failed.
 *   - `unknown`            — a required terminal fact could not be
 *                            established (e.g. shell integration reported no
 *                            exit code, or the terminal closed mid-command).
 */
export type ModelBehaviorTraceProcessTerminalState =
	| "running"
	| "exited"
	| "cancelled"
	| "deadline_exceeded"
	| "spawn_failed"
	| "containment_failed"
	| "unknown";

/**
 * ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01.
 *
 * The EXECUTION MODE of one observed command.
 *
 * `foreground` — the command ran in the host's shared terminal and its
 * completion was observed through shell integration.
 *
 * `background` — the command was handed to the supervised job manager,
 * which owns the process tree and the eventual terminal fact.
 */
export type ModelBehaviorTraceProcessExecutionMode =
	| "foreground"
	| "background";

/**
 * ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01.
 *
 * The privacy-safe payload of ONE process observation.
 *
 * Every field is a STRUCTURAL scalar. There is deliberately no field for a
 * command string, an argument array, stdout, stderr, an environment
 * variable, an absolute path, or any raw tool output: the observation
 * describes the PROCESS OUTCOME, never its content.
 */
export interface ModelBehaviorTraceProcessObservation {
	/** The tool call that launched the command. */
	readonly toolCallId: string;
	/** The positional index of the command within its tool-call batch. */
	readonly commandIndex: number;
	/** The execution mode the command ran under. */
	readonly executionMode: ModelBehaviorTraceProcessExecutionMode;
	/**
	 * The observed terminal class. `running` means the terminal outcome is
	 * not yet known; it is NEVER a success.
	 */
	readonly terminalState: ModelBehaviorTraceProcessTerminalState;
	/**
	 * The ACTUAL observed process exit code.
	 *
	 * Present ONLY when the process authority reported one. An absent exit
	 * code means "not observed" — it is NEVER equivalent to 0, and it is
	 * NEVER inferred from a tool-wrapper error.
	 */
	readonly exitCode?: number;
	/**
	 * The termination signal, when the process authority reported one.
	 */
	readonly signal?: string;
	/**
	 * The background job identity, for a background command whose job id
	 * was established. This binds the originating command to the manager's
	 * eventual terminal state.
	 */
	readonly jobId?: string;
	/**
	 * The provenance of the observation. `REAL_PRODUCTION_SEAM` means the
	 * fact was read from the authority that owns the process.
	 */
	readonly provenance?: ModelBehaviorTraceEvidenceProvenance;
	/**
	 * A bounded structural label describing WHICH authority produced the
	 * observation (e.g. `foreground_terminal_completion`,
	 * `background_job_manager`). Never a command, a path, or output.
	 */
	readonly source?: string;
}

/**
 * The workspace identity the host hands down to the executor.
 *
 * Only the paths are carried — the executor is responsible for reducing
 * them to scopes and ephemeral fingerprints before anything is reported.
 */
export interface ModelBehaviorTraceWorkspaceIdentity {
	/**
	 * The ACTIVE workspace root — the root the operator is working in.
	 */
	readonly workspaceRoot?: string;
	/**
	 * Every OTHER known workspace root (a multi-root VS Code workspace).
	 *
	 * A destination under one of these is `other_workspace`, not
	 * `outside_workspace`.
	 */
	readonly otherWorkspaceRoots?: readonly string[];
	/**
	 * The DESIGNATED benchmark root for the run.
	 *
	 * The root whose retained changes the benchmark actually measures. It
	 * is frequently the same as `workspaceRoot`, but it is carried
	 * separately because "the workspace the agent was given" and "the
	 * workspace the benchmark measures" are different questions.
	 */
	readonly benchmarkRoot?: string;
}

/**
 * The structural description of a requested native edit.
 *
 * Produced from the tool INPUT SHAPE alone. No content is retained.
 */
export interface ModelBehaviorTraceEditRequestShape {
	/** The structural kind of edit requested. */
	readonly operation: ModelBehaviorTraceEditOperation;
	/** How many files the edit targeted. */
	readonly targetCount: number;
	/** The SIZE of the requested edit, in characters. */
	readonly requestedChars: number;
	/**
	 * The path to fingerprint, when the input carries a resolvable path.
	 *
	 * The path is handed to the SINK (which owns the key) and is never
	 * retained by the caller.
	 */
	readonly resolvedPath?: string;
}

/**
 * Describe a native edit request from its tool input.
 *
 * `editor` input carries a `path`, an optional `old_text`, an optional
 * `new_text` and an optional `insert_line`. `apply_patch` input carries a
 * freeform patch body.
 *
 * The description is purely structural: the patch body is scanned for
 * MARKERS and for the count of targets, but neither the body nor any
 * path is retained in the result beyond the single path the caller needs
 * to hand to the sink for fingerprinting.
 */
export function describeEditRequest(
	toolName: string,
	input: unknown,
): ModelBehaviorTraceEditRequestShape {
	if (toolName === "apply_patch") {
		const patchText =
			typeof input === "string"
				? input
				: typeof (input as { input?: unknown } | undefined)?.input === "string"
					? (input as { input: string }).input
					: "";
		return {
			operation: classifyPatchOperationShape(patchText),
			targetCount: countPatchTargetsShape(patchText),
			requestedChars: patchText.length,
		};
	}
	const record = (input ?? {}) as {
		path?: unknown;
		old_text?: unknown;
		new_text?: unknown;
		insert_line?: unknown;
	};
	let requestedChars = 0;
	if (typeof record.old_text === "string") {
		requestedChars += record.old_text.length;
	}
	if (typeof record.new_text === "string") {
		requestedChars += record.new_text.length;
	}
	return {
		operation:
			record.insert_line != null
				? "insert"
				: record.old_text == null
					? "create"
					: "replace",
		targetCount: 1,
		requestedChars,
		...(typeof record.path === "string" ? { resolvedPath: record.path } : {}),
	};
}

/**
 * The structural kind of an `apply_patch` request.
 *
 * A patch MAY target several files with different actions. The reported
 * operation is the DOMINANT one — the action that covers the most
 * targets — so a mixed patch is not mislabelled by whichever marker
 * happens to appear first in the text. Ties are broken by the fixed
 * order below, which is deterministic.
 */
export function classifyPatchOperationShape(
	patchText: string,
): ModelBehaviorTraceEditOperation {
	const counts = {
		create: countPatchTargetsShape(patchText, "*** Add File:"),
		update: countPatchTargetsShape(patchText, "*** Update File:"),
		delete: countPatchTargetsShape(patchText, "*** Delete File:"),
	};
	if (
		counts.update > 0 &&
		counts.update >= counts.create &&
		counts.update >= counts.delete
	) {
		return "update";
	}
	if (counts.create > 0 && counts.create > counts.delete) {
		return "create";
	}
	if (counts.delete > 0) {
		return "delete";
	}
	if (patchText.includes("*** Move to:")) {
		return "move";
	}
	return "update";
}

/**
 * How many distinct files an `apply_patch` request targets.
 *
 * When a `marker` is supplied only that action's targets are counted.
 */
export function countPatchTargetsShape(
	patchText: string,
	marker?: string,
): number {
	const markers = marker
		? [marker]
		: ["*** Add File:", "*** Update File:", "*** Delete File:"];
	const targets = new Set<string>();
	for (const line of patchText.split("\n")) {
		const trimmed = line.trim();
		for (const candidate of markers) {
			if (trimmed.startsWith(candidate)) {
				targets.add(trimmed.slice(candidate.length).trim());
			}
		}
	}
	return targets.size;
}

/**
 * The STRUCTURE of one requested native edit.
 *
 * This is the "edit requested" link of the chain. It deliberately does NOT
 * say whether the edit was applied.
 */
export interface ModelBehaviorTraceEditAttempt {
	/** The actual runtime tool-call identity. */
	readonly toolCallId: string;
	/** `editor` or `apply_patch`. */
	readonly toolName: string;
	/** The structural kind of edit requested. */
	readonly operation: ModelBehaviorTraceEditOperation;
	/**
	 * Ephemeral HMAC of the resolved path.
	 *
	 * For a MULTI-file patch this is the identity of the FIRST targeted
	 * file; the per-file identities are reported in the application event.
	 */
	readonly fileIdentity: string;
	/** How many files the edit targeted. */
	readonly targetCount: number;
	/**
	 * The SIZE of the requested edit, in characters.
	 *
	 * This is a LENGTH, never the text itself.
	 */
	readonly requestedChars: number;
	/** The authorization state observed at the executor boundary. */
	readonly approvalOutcome: ModelBehaviorTraceEditApprovalOutcome;
	/** Whether the executor was actually invoked. */
	readonly executionInvoked: boolean;
}

/**
 * Classify a tool by NAME only (never by its arguments).
 *
 * Name-based classification is model-agnostic and does not inspect content.
 * The mapping is deliberately coarse and order-sensitive: the first match
 * wins, so more specific categories are checked first.
 */
export function categorizeTraceTool(
	toolName: string,
): ModelBehaviorTraceToolCategory {
	// Tool names are conventionally snake_case or kebab-case, so the word
	// boundary must treat `_` and `-` as separators (the default `\b` does
	// not: `_` is a word character).
	const name = toolName.toLowerCase().replace(/[_\-.]+/g, " ");
	if (
		/(^| )(test|tests|spec|specs|jest|vitest|pytest|mocha|go test|cargo test)( |$)/.test(
			name,
		)
	) {
		return "test";
	}
	if (
		/(^| )(search|grep|glob|find|list|ls|ripgrep|codebase|explore)( |$)/.test(
			name,
		)
	) {
		return "search";
	}
	if (/(^| )(read|cat|view|open|get file|load)( |$)/.test(name)) {
		return "read";
	}
	if (
		/(^| )(write|edit|create|delete|remove|replace|apply patch|patch|insert|update)( |$)/.test(
			name,
		)
	) {
		return "write";
	}
	if (
		/(^| )(command|bash|shell|exec|execute|run|terminal|process)( |$)/.test(
			name,
		)
	) {
		return "command";
	}
	return "other";
}

// =============================================================================
// Recorder
// =============================================================================

/** Options accepted by {@link ModelBehaviorTraceRecorder}. */
export interface ModelBehaviorTraceRecorderOptions {
	/** Max retained records. Defaults to {@link MODEL_BEHAVIOR_TRACE_MAX_RECORDS}. */
	readonly maxRecords?: number;
	/** Max retained bytes. Defaults to {@link MODEL_BEHAVIOR_TRACE_MAX_BYTES}. */
	readonly maxBytes?: number;
	/**
	 * Ephemeral fingerprint key. When omitted the recorder mints one.
	 * Tests may inject a fixed key to make fingerprints deterministic.
	 */
	readonly fingerprintKey?: string;
	/** Stable trace id. When omitted the recorder mints one. */
	readonly traceId?: string;
	/** Clock injection point for deterministic tests. */
	readonly now?: () => number;
}

/**
 * What a Dump reports about the ring's completeness.
 *
 * The ACT requires that an incomplete trace is NEVER silently presented as
 * exhaustive. Every dump carries this block.
 */
export interface ModelBehaviorTraceTruncation {
	/** True when at least one record was dropped from the ring. */
	readonly truncated: boolean;
	/** How many records were dropped. */
	readonly droppedCount: number;
	/** Lowest dropped sequence number, when any were dropped. */
	readonly droppedFromSeq?: number;
	/** Highest dropped sequence number, when any were dropped. */
	readonly droppedToSeq?: number;
	/** Total records ever accepted by the recorder. */
	readonly totalRecorded: number;
	/** Records currently retained in the ring. */
	readonly retainedCount: number;
	/** Approximate retained bytes. */
	readonly retainedBytes: number;
}

/** A dump payload: the records plus their completeness metadata. */
export interface ModelBehaviorTraceDump {
	readonly traceId: string;
	readonly records: readonly ModelBehaviorTraceRecord[];
	readonly truncation: ModelBehaviorTraceTruncation;
	/** ISO timestamp of the dump. */
	readonly dumpedAt: string;
}

/**
 * The centralized bounded recorder.
 *
 * Failure isolation: every public method catches its own errors. A recorder
 * failure degrades to a no-op and never propagates into a model call, a
 * tool execution, or a lifecycle commit.
 */
export class ModelBehaviorTraceRecorder {
	private readonly records: ModelBehaviorTraceRecord[] = [];
	private readonly maxRecords: number;
	private readonly maxBytes: number;
	private readonly now: () => number;
	private readonly fingerprintKey: string;
	private readonly fingerprintKeyId: string;

	private enabled = false;
	private nextSeq = 1;
	private totalRecorded = 0;
	private retainedBytes = 0;
	private droppedCount = 0;
	private droppedFromSeq: number | undefined;
	private droppedToSeq: number | undefined;
	private readonly traceId: string;

	constructor(options: ModelBehaviorTraceRecorderOptions = {}) {
		this.maxRecords = Math.max(
			1,
			options.maxRecords ?? MODEL_BEHAVIOR_TRACE_MAX_RECORDS,
		);
		this.maxBytes = Math.max(
			1,
			options.maxBytes ?? MODEL_BEHAVIOR_TRACE_MAX_BYTES,
		);
		this.now = options.now ?? (() => Date.now());
		this.traceId = options.traceId ?? mintTraceId();
		this.fingerprintKey = options.fingerprintKey ?? mintFingerprintKey();
		this.fingerprintKeyId = mintKeyId(this.fingerprintKey);
	}

	/** The recorder-scoped trace id. */
	getTraceId(): string {
		return this.traceId;
	}

	/** True when the recorder is armed. */
	isEnabled(): boolean {
		return this.enabled;
	}

	/**
	 * Arm or disarm the recorder.
	 *
	 * Disarming NEVER clears the buffer — the operator must still be able to
	 * dump evidence captured before the toggle.
	 */
	setEnabled(enabled: boolean): void {
		this.enabled = enabled;
	}

	/**
	 * Record one observation.
	 *
	 * Returns the stored record, or `undefined` when the recorder is OFF or
	 * the record failed to serialize. Never throws.
	 */
	record(
		event: ModelBehaviorTraceEvent,
		identity: Omit<ModelBehaviorTraceIdentity, "traceId">,
		payload: Record<string, unknown> = {},
		options: {
			readonly evidenceBoundary?: ModelBehaviorTraceEvidenceBoundary;
		} = {},
	): ModelBehaviorTraceRecord | undefined {
		if (!this.enabled) {
			return undefined;
		}
		try {
			const seq = this.nextSeq++;
			const record: ModelBehaviorTraceRecord = {
				seq,
				timestamp: new Date(this.now()).toISOString(),
				traceId: this.traceId,
				event,
				evidenceBoundary:
					options.evidenceBoundary ?? classifyEvidenceBoundary(identity),
				...(identity.sessionId !== undefined
					? { sessionId: identity.sessionId }
					: {}),
				...(identity.taskId !== undefined ? { taskId: identity.taskId } : {}),
				...(identity.runId !== undefined ? { runId: identity.runId } : {}),
				...(identity.iteration !== undefined
					? { iteration: identity.iteration }
					: {}),
				...(identity.modelRequestId !== undefined
					? { modelRequestId: identity.modelRequestId }
					: {}),
				...(identity.providerId !== undefined
					? { providerId: identity.providerId }
					: {}),
				...(identity.modelId !== undefined
					? { modelId: identity.modelId }
					: {}),
				payload: sanitizePayload(payload),
			};
			this.append(record);
			return record;
		} catch {
			// Failure isolation: a recorder bug must never affect production.
			return undefined;
		}
	}

	/**
	 * Compute a stable-within-trace fingerprint of normalized arguments.
	 *
	 * Returns `undefined` when the recorder is OFF or the fingerprint could
	 * not be computed. Never throws.
	 */
	async fingerprintArguments(
		toolName: string,
		input: unknown,
	): Promise<ModelBehaviorTraceFingerprint | undefined> {
		if (!this.enabled) {
			return undefined;
		}
		try {
			// A per-call keyed digest lets two DIFFERENT same-length values
			// produce different fingerprints without exposing either: the HMAC
			// key is ephemeral and never leaves the recorder, so the digest
			// cannot be reversed or dictionary-attacked from a dump.
			const digest = (input: string) =>
				hmacSha256(this.fingerprintKey, `v:${input}`).then((value) =>
					value.slice(0, 32),
				);
			const normalized = await normalizeTraceArgumentsAsync(input, digest);
			const message = `${toolName}${canonicalizeTraceValue(normalized)}`;
			const fingerprint = await hmacSha256(this.fingerprintKey, message);
			return { fingerprint, keyId: this.fingerprintKeyId };
		} catch {
			return undefined;
		}
	}

	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * Compute a stable-within-capture fingerprint of a RESOLVED FILE PATH.
	 *
	 * The path is NEVER retained: only the keyed digest leaves this method.
	 * The digest is stable within ONE capture (so a file's revisions can be
	 * correlated) and is NOT comparable across captures, because the key is
	 * minted per recorder and never persisted.
	 *
	 * Returns `undefined` when the recorder is OFF. Never throws.
	 */
	async fingerprintFilePath(resolvedPath: string): Promise<string | undefined> {
		if (!this.enabled) {
			return undefined;
		}
		try {
			// The digest is TRUNCATED to 32 hex characters so it always
			// survives the payload sanitizer's length ceiling (a 64-char
			// SHA-256 digest would sit exactly on the boundary). The
			// truncation is still collision-free for a single capture's
			// file set.
			return (
				await hmacSha256(this.fingerprintKey, `path:${resolvedPath}`)
			).slice(0, 32);
		} catch {
			return undefined;
		}
	}

	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * Compute a stable-within-capture fingerprint of FILE CONTENT.
	 *
	 * Used to detect a file REVISION (content version changed) and a NO-OP
	 * write (pre and post versions identical). The content is NEVER
	 * retained: only the keyed digest leaves this method.
	 *
	 * Returns `undefined` when the recorder is OFF. Never throws.
	 */
	async fingerprintFileContent(content: string): Promise<string | undefined> {
		if (!this.enabled) {
			return undefined;
		}
		try {
			// See `fingerprintFilePath`: truncated to stay under the
			// sanitizer's length ceiling.
			return (
				await hmacSha256(this.fingerprintKey, `content:${content}`)
			).slice(0, 32);
		} catch {
			return undefined;
		}
	}

	/** The retained records, oldest first. */
	getRecords(): readonly ModelBehaviorTraceRecord[] {
		return this.records;
	}
	/** How many records are currently retained. */
	getRecordCount(): number {
		return this.records.length;
	}

	/** The completeness metadata for the current ring state. */
	getTruncation(): ModelBehaviorTraceTruncation {
		return {
			truncated: this.droppedCount > 0,
			droppedCount: this.droppedCount,
			...(this.droppedFromSeq !== undefined
				? { droppedFromSeq: this.droppedFromSeq }
				: {}),
			...(this.droppedToSeq !== undefined
				? { droppedToSeq: this.droppedToSeq }
				: {}),
			totalRecorded: this.totalRecorded,
			retainedCount: this.records.length,
			retainedBytes: this.retainedBytes,
		};
	}

	/** Build the dump payload (records + completeness metadata). */
	dump(): ModelBehaviorTraceDump {
		return {
			traceId: this.traceId,
			records: [...this.records],
			truncation: this.getTruncation(),
			dumpedAt: new Date(this.now()).toISOString(),
		};
	}

	/**
	 * Reset the recorder to a pristine state. Test seam only — production
	 * code never calls this.
	 */
	_reset(): void {
		this.records.length = 0;
		this.enabled = false;
		this.nextSeq = 1;
		this.totalRecorded = 0;
		this.retainedBytes = 0;
		this.droppedCount = 0;
		this.droppedFromSeq = undefined;
		this.droppedToSeq = undefined;
	}

	// --------------------------------------------------------------------------
	// Internals
	// --------------------------------------------------------------------------

	private append(record: ModelBehaviorTraceRecord): void {
		const size = estimateRecordBytes(record);
		this.totalRecorded += 1;
		this.records.push(record);
		this.retainedBytes += size;

		// Evict oldest records until BOTH bounds are satisfied. A single
		// oversized record still gets evicted so the ring cannot grow without
		// bound.
		while (
			this.records.length > this.maxRecords ||
			(this.retainedBytes > this.maxBytes && this.records.length > 1)
		) {
			const evicted = this.records.shift();
			if (!evicted) {
				break;
			}
			this.retainedBytes -= estimateRecordBytes(evicted);
			this.droppedCount += 1;
			this.droppedFromSeq =
				this.droppedFromSeq === undefined
					? evicted.seq
					: Math.min(this.droppedFromSeq, evicted.seq);
			this.droppedToSeq =
				this.droppedToSeq === undefined
					? evicted.seq
					: Math.max(this.droppedToSeq, evicted.seq);
		}
	}
}

// =============================================================================
// Module helpers
// =============================================================================

/**
 * Keys that MUST NEVER be written into a trace payload.
 *
 * The recorder's privacy guarantee is enforced structurally: the payload
 * sanitizer drops these keys rather than trusting callers to omit them.
 * The list is deliberately broad — a key whose NAME suggests it could carry
 * user content or a secret is dropped even if a particular value would
 * happen to be harmless.
 */
const FORBIDDEN_PAYLOAD_KEYS = new Set([
	"apikey",
	"api_key",
	"args",
	"argv",
	"auth",
	"authorization",
	"body",
	"command",
	"content",
	"credential",
	"credentials",
	"env",
	"environment",
	"input",
	"message",
	"messages",
	"output",
	"password",
	"path",
	"prompt",
	"raw",
	"reasoning",
	"request",
	"requestbody",
	"request_body",
	"response",
	"result",
	"secret",
	"stderr",
	"stdout",
	"systemprompt",
	"system_prompt",
	"text",
	"thinking",
	"token",
	"tokens",
	"value",
]);

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-RECOVERY-COMPOSITION-01 (W3).
 *
 * The payload keys whose ARRAYS are projected TAIL-FIRST.
 *
 * WHY A NAMED SET AND NOT A BLANKET RULE
 * --------------------------------------
 * The generic array ceiling keeps the HEAD of an array and discards the
 * TAIL. That is the right default for an array of independent facts, where
 * the earliest entries are as informative as the latest.
 *
 * It is exactly backwards for the execution-stagnation DECISION HISTORY,
 * because that array is an ORDERED TRAJECTORY: it exists to explain WHY a
 * run stopped, so the records that carry the explanation are the LAST
 * ones — the terminal evaluation, the terminal application, the last
 * accepted progress and the last recovery charge.
 *
 * The incident `manual-incident-mxh1b577-1-51zozi` observed the
 * consequence. The runtime retained 350 decision records and reported
 * `stagnationDecisionHistoryRetainedCount: 350` with
 * `stagnationDecisionHistoryTruncated: false`, but the exported trace
 * carried only the OLDEST 64 of them — a contiguous seq 1..64 prefix that
 * ended at iteration 27, while the run reached iteration 147. The entire
 * terminal tail was destroyed, so the export could state THAT the run
 * stopped but could never show the decision trajectory that led there.
 *
 * The set is EXPLICIT and CLOSED: only the named key changes behaviour,
 * and every other array keeps the incumbent head-side projection. Nothing
 * about the payload's privacy contract changes — the same closed-vocabulary
 * verdicts, numeric counters and opaque identities are produced either
 * way, and the SAME 64-record ceiling applies, so the payload cannot grow.
 */
const TAIL_PRESERVED_PAYLOAD_KEYS = new Set(["stagnationDecisionHistory"]);

/**
 * ACT-CLINEMM-OPD-02-C3-TYPED-STOP-REASON-AUTHORITY-CONSERVATION-01.
 *
 * THE TYPED-STOP-REASON CONSERVATION BOUNDARY.
 *
 * WHY THIS EXISTS
 * ---------------
 * The generic string projection below replaces ANY string longer than 64
 * characters with `[STRING:<len>]`. That is the right default for opaque
 * identifiers and for content-bearing text, but it is a LOSSY projection for
 * the ONE payload field whose exact value IS the pause authority's own type
 * distinction: `stopReason`.
 *
 * The demonstrated P0: the runtime hook reason
 * `twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum` is
 * EXACTLY 68 characters, so the diagnostic projection replaced it with
 * `[STRING:68]` BEFORE the SDK abort-cause retention read it back. The
 * retained terminal evidence then carried no recognizable producer token, so
 * the real pause resolver could only return
 * `integrity_fault:unrecognized_producer_token` with no bounded detail and
 * no source occurrence — even though the frozen Elm policy DOES recognize
 * that exact token. A valid, admitted, applied runtime stop reason was
 * destroyed by the DIAGNOSTIC layer.
 *
 * WHAT IS CONSERVED, AND WHAT IS NOT
 * ----------------------------------
 * The set below is FINITE, CLOSED and EXACT-MEMBERSHIP: a value is conserved
 * only when the WHOLE string is byte-identical to one of these admitted
 * typed tokens. Concretely, and deliberately:
 *
 *   - the general 64-character ceiling is NOT raised and is unchanged for
 *     every other string and every other key;
 *   - NO prefix is exempted — a string that merely STARTS WITH a known
 *     prefix (`...:no_item_owns_the_execution_quantum`, `...:extra`, a
 *     truncated token, an embedded prefix) is still elided, so a near-miss
 *     can never be laundered into a recognized token;
 *   - NO arbitrary string is preserved under `stopReason`: only these exact
 *     closed-vocabulary tokens;
 *   - the completion-hold host reason (`twl_completion_hold_dead_end:<id>:
 *     <prerequisite>`) is DELIBERATELY NOT here. Its tail is bounded free
 *     text, not a closed token, and preserving it would reintroduce raw
 *     completion-hold text into the diagnostic record;
 *   - ALL other sanitisation is untouched: `FORBIDDEN_PAYLOAD_KEYS`
 *     redaction, the array ceiling, the tail-preserved decision history,
 *     error-message redaction and the value-shape rules all still apply,
 *     because this boundary is consulted only in the string branch, for the
 *     exact key and the exact value.
 *
 * The conservation is a TRANSPORT fix, not a classification change: the
 * closed tokens are the same ones the frozen Elm pause policy already
 * recognizes, and an unrecognized long token is STILL elided, so this
 * boundary can never mint pause authority.
 */
const CONSERVED_TYPED_STOP_REASON_TOKENS: ReadonlySet<string> = new Set([
	"twl_work_plane_admission_denied",
	"twl_work_plane_admission_denied:work_plane_admission_denied",
	"twl_control_plane_bound_exhausted",
	"twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum",
	"twl_control_plane_bound_exhausted:no_admissible_successor",
]);

/**
 * The payload keys whose exact admitted typed stop-reason token is conserved.
 *
 * A named set, not a blanket rule: only the field that carries the typed stop
 * reason is exempt from the lossy projection, and only for the exact tokens
 * above.
 */
const CONSERVED_TYPED_STOP_REASON_KEYS: ReadonlySet<string> = new Set([
	"stopReason",
]);

/**
 * Strip non-privacy-safe values from a payload.
 *
 * Allowed value shapes: `undefined`, `null`, booleans, finite numbers,
 * strings that are short AND not obviously content-bearing, and arrays of
 * allowed scalars. Everything else is replaced by a type marker.
 */
export function sanitizePayload(
	payload: Record<string, unknown>,
): Readonly<Record<string, unknown>> {
	const out: Record<string, unknown> = {};
	for (const key of Object.keys(payload)) {
		const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, "");
		if (FORBIDDEN_PAYLOAD_KEYS.has(normalizedKey)) {
			out[key] = "[REDACTED_BY_TRACE_SCHEMA]";
			continue;
		}
		out[key] = sanitizePayloadValue(payload[key], key);
	}
	return out;
}

/**
 * Select the records a TAIL-PRESERVED array retains.
 *
 * The selection is by the records' OWN decision-sequence identity, so the
 * retained set is the most recent records regardless of the order the
 * producer happened to write them in.
 *
 * A record without a usable sequence identity cannot be established as a
 * terminal record, so it must not displace one. The selection therefore
 * keeps such records only in the space left over after every record WITH a
 * sequence identity has been placed, and it falls back to the array's own
 * tail when NO record carries a sequence identity at all.
 */
function selectTailPreservedRecords(
	value: readonly unknown[],
	ceiling: number,
): readonly unknown[] {
	if (value.length <= ceiling) {
		return value;
	}
	const identified = value.filter(
		(item): item is { readonly seq: number } =>
			typeof item === "object" &&
			item !== null &&
			!Array.isArray(item) &&
			typeof (item as { readonly seq?: unknown }).seq === "number" &&
			Number.isFinite((item as { readonly seq: number }).seq),
	);
	if (identified.length === 0) {
		// No record establishes its own sequence identity, so the array's
		// own tail is the only ordering available.
		return value.slice(value.length - ceiling);
	}
	const bySequence = [...identified].sort(
		(left, right) => left.seq - right.seq,
	);
	return bySequence.slice(bySequence.length - ceiling);
}

function sanitizePayloadValue(value: unknown, key?: string): unknown {
	if (value === undefined || value === null) {
		return value;
	}
	if (typeof value === "boolean") {
		return value;
	}
	if (typeof value === "number") {
		return Number.isFinite(value) ? value : String(value);
	}
	if (typeof value === "string") {
		// ACT-CLINEMM-OPD-02-C3: the TYPED STOP REASON conservation boundary.
		//
		// The diagnostic projection must never destroy the exact admitted
		// typed stop reason, because that exact value IS the pause
		// authority's own type distinction. Conservation is EXACT (whole
		// string) and CLOSED (finite set), so a near-miss, a prefix, an
		// embedded prefix or an arbitrary long string is still elided and
		// the classifier stays the sole authority.
		if (
			key !== undefined &&
			CONSERVED_TYPED_STOP_REASON_KEYS.has(key) &&
			CONSERVED_TYPED_STOP_REASON_TOKENS.has(value)
		) {
			return value;
		}
		// Long strings are the classic carrier for raw content. Only short
		// opaque identifiers survive.
		return value.length <= 64 ? value : `[STRING:${value.length}]`;
	}
	if (Array.isArray(value)) {
		// ACT-CLINEMM-EXECUTION-STAGNATION-RECOVERY-COMPOSITION-01 (W3).
		//
		// THE TERMINAL-TAIL PRESERVATION.
		//
		// The generic projection keeps the HEAD of an array and discards the
		// TAIL. For the execution-stagnation DECISION HISTORY that is
		// backwards: the history is an ORDERED TRAJECTORY that exists to
		// explain WHY a run stopped, so the records that carry the
		// explanation are the LAST ones.
		//
		// The incident `manual-incident-mxh1b577-1-51zozi` observed the
		// consequence: the runtime retained 350 decision records and
		// reported `stagnationDecisionHistoryRetainedCount: 350` with
		// `stagnationDecisionHistoryTruncated: false`, but the exported
		// trace carried only the OLDEST 64 of them — a contiguous seq
		// 1..64 prefix ending at iteration 27, while the run reached
		// iteration 147. The terminal evaluation, the terminal
		// application, the last accepted progress and the last recovery
		// charge were all destroyed.
		//
		// The NAMED key is therefore projected TAIL-FIRST: the most recent
		// records are retained and the oldest are dropped. The SAME
		// 64-record ceiling applies, so the payload cannot grow, and every
		// record is still reduced to the same closed-vocabulary verdicts,
		// numeric counters and opaque identities, so the privacy contract is
		// unchanged. Every OTHER array keeps the incumbent head-side
		// projection.
		if (key !== undefined && TAIL_PRESERVED_PAYLOAD_KEYS.has(key)) {
			return selectTailPreservedRecords(value, 64).map((item) =>
				sanitizePayloadValue(item),
			);
		}
		return value.slice(0, 64).map((item) => sanitizePayloadValue(item));
	}
	if (typeof value === "object") {
		const record = value as Record<string, unknown>;
		const out: Record<string, unknown> = {};
		for (const recordKey of Object.keys(record).slice(0, 64)) {
			out[recordKey] = sanitizePayloadValue(record[recordKey]);
		}
		return out;
	}
	return `[${typeof value}]`;
}

/**
 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
 *
 * The maximum retained length of a sanitized error message.
 */
export const MODEL_BEHAVIOR_TRACE_MAX_ERROR_MESSAGE_LENGTH = 240;

/**
 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
 *
 * Patterns whose CONTENT is replaced before a message is retained.
 *
 * An error message is attacker-adjacent content: a provider can echo a
 * credential back inside an error string. The retained artifact must not
 * become a credential exfiltration channel, so known credential shapes are
 * replaced with a shape-preserving marker BEFORE the message is bounded.
 *
 * The marker preserves the SHAPE (`[REDACTED:...]`) so an analyst can still
 * see that a secret was present without learning its value.
 */
const SECRET_MESSAGE_PATTERNS: ReadonlyArray<{
	readonly label: string;
	readonly pattern: RegExp;
}> = [
	// `Authorization: Bearer <token>` / `api-key: <value>` style headers.
	{
		label: "authorization",
		pattern: /\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi,
	},
	{
		label: "api_key",
		pattern:
			/\b(?:api[_-]?key|apikey|secret[_-]?key|access[_-]?token|refresh[_-]?token|session[_-]?token|client[_-]?secret|private[_-]?key|password|passwd)\b\s*[:=]\s*["']?([^\s"',;}]{4,})/gi,
	},
	// `sk-...` / `sk-ant-...` style vendor key prefixes.
	{
		label: "vendor_key",
		pattern: /\b(?:sk|pk|rk|key|ghp|gho|xox[baprs])[-_][A-Za-z0-9_-]{8,}\b/g,
	},
	// A JWT (three base64url segments separated by dots).
	{
		label: "jwt",
		pattern: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g,
	},
	// A `Cookie:` / `Set-Cookie:` header value.
	{
		label: "cookie",
		pattern: /\b(?:set-)?cookie\b\s*[:=]\s*[^\n]{4,}/gi,
	},
];

/**
 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
 *
 * Produce a BOUNDED, SECRET-SCRUBBED, single-line error message suitable
 * for retention in a diagnostic artifact.
 *
 * Guarantees:
 *   - credential-shaped content is REPLACED, never truncated away and never
 *     retained;
 *   - the result is bounded to `maxLength` characters and carries an
 *     explicit truncation marker when it was cut;
 *   - control characters (including newlines) are collapsed so the value
 *     cannot forge additional artifact lines;
 *   - a non-string input yields `undefined` rather than a guessed string.
 *
 * This is the ONLY sanctioned way for the SDK to place an error message into
 * a trace payload.
 */
export function sanitizeTraceErrorMessage(
	value: unknown,
	maxLength: number = MODEL_BEHAVIOR_TRACE_MAX_ERROR_MESSAGE_LENGTH,
): string | undefined {
	if (typeof value !== "string") {
		return undefined;
	}
	const limit = Math.max(16, maxLength);
	let scrubbed = value.replace(/[\r\n\t\v\f]+/g, " ");
	for (const { label, pattern } of SECRET_MESSAGE_PATTERNS) {
		scrubbed = scrubbed.replace(pattern, `[REDACTED:${label}]`);
	}
	// A residual `Bearer <token>` whose token was too short to match the
	// pattern above is still scrubbed by the generic credential rule, but a
	// bare high-entropy token that survived both is dropped with the
	// surrounding assignment.
	if (scrubbed.length <= limit) {
		return scrubbed;
	}
	return `${scrubbed.slice(0, limit)}…[TRUNCATED:${scrubbed.length}]`;
}

/**
 * Classify the evidence boundary implied by the available identities.
 *
 * A record with no session/task/run identity cannot be correlated to a
 * specific execution and must say so.
 */
export function classifyEvidenceBoundary(
	identity: Omit<ModelBehaviorTraceIdentity, "traceId">,
): ModelBehaviorTraceEvidenceBoundary {
	const hasSession = identity.sessionId !== undefined;
	const hasTask = identity.taskId !== undefined;
	const hasRun = identity.runId !== undefined;
	if (!hasSession && !hasTask && !hasRun) {
		return "no_identity";
	}
	if (hasSession && hasTask && hasRun) {
		return "observed";
	}
	return "partial_identity";
}

/**
 * Approximate the retained byte cost of a record.
 *
 * Uses the serialized length so the byte cap reflects what the dump will
 * actually cost on disk.
 */
export function estimateRecordBytes(record: ModelBehaviorTraceRecord): number {
	try {
		return JSON.stringify(record).length;
	} catch {
		return 256;
	}
}

/**
 * Mint a random, opaque trace id.
 */
export function mintTraceId(): string {
	const bytes = new Uint8Array(12);
	globalThis.crypto.getRandomValues(bytes);
	return `mbt_${hex(bytes)}`;
}

/**
 * Mint an ephemeral fingerprint key.
 *
 * The key NEVER leaves the recorder; only a short key id (derived from it)
 * is exposed on fingerprints, so two fingerprints can be shown to belong to
 * the same key without the key itself being recoverable.
 */
export function mintFingerprintKey(): string {
	const bytes = new Uint8Array(32);
	globalThis.crypto.getRandomValues(bytes);
	return hex(bytes);
}

/**
 * Derive a short, non-reversible key id from a fingerprint key.
 */
export function mintKeyId(key: string): string {
	// A short prefix of a non-cryptographic hash is sufficient here: the key
	// id is a LABEL, not a secret, and the key itself is never exposed.
	let hash = 0x811c9dc5;
	for (let index = 0; index < key.length; index += 1) {
		hash ^= key.charCodeAt(index);
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	return `k_${hash.toString(16).padStart(8, "0")}`;
}

function hex(bytes: Uint8Array): string {
	return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// =============================================================================
// SDK observation sink
// =============================================================================

/**
 * The observation contract the SDK core calls into.
 *
 * This is intentionally a NARROW, read-only interface: the SDK reports what
 * it observed and the sink decides whether to record it. The SDK never
 * reads back a decision, so the sink can NEVER influence execution.
 *
 * Every method is optional so a partially-implemented sink still compiles.
 */
export interface ModelBehaviorTraceSink {
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01-CORR01: report whether tracing is
	 * currently ARMED.
	 *
	 * This is a pure, synchronous, side-effect-free read of the recorder's
	 * enable bit. It exists so the runtime can take a SYNCHRONOUS fast path
	 * when tracing is OFF: without it, the runtime would have to `await` the
	 * fingerprint promise on every tool call, and that `await` introduces an
	 * extra microtask suspension point between the tool-start boundary and
	 * the tool execution even when the recorder is inert.
	 *
	 * When this is ABSENT the runtime conservatively awaits the fingerprint
	 * (it cannot prove tracing is off), so behavior is unchanged for sinks
	 * that do not implement the signal.
	 */
	isTraceEnabled?: () => boolean;
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * Report whether the BOUNDED RECOVERY-OBSERVER CAPTURE is armed.
	 *
	 * WHY THE SIGNAL LIVES ON THE SINK
	 * --------------------------------
	 * The activation decision belongs to the HOST: it is resolved from the
	 * incumbent dogfood feature profile by the host's own sink implementation.
	 * The SDK therefore asks the sink instead of reading an environment
	 * variable, so there is no second configuration mechanism and no
	 * package-layer knowledge of a profile.
	 *
	 * A sink that does not implement this signal observes nothing, which is
	 * why every standalone embedder, and every harness that does not arm the
	 * probe, pays only a null check and sees unchanged engineering behaviour.
	 *
	 * The signal MUST be a pure, synchronous, side-effect-free read. A
	 * throwing signal is answered as DISARMED.
	 */
	isRecoveryObserverCaptureEnabled?: () => boolean;
	/**
	 * Compute a privacy-preserving fingerprint of a tool call's arguments.
	 *
	 * The SDK passes the RAW arguments here and the implementation returns
	 * only the fingerprint. The implementation MUST NOT retain the raw
	 * arguments. This keeps the ephemeral fingerprint key inside the
	 * recorder (which owns it) while still letting the SDK compute the
	 * fingerprint at the tool boundary.
	 */
	fingerprintToolArguments?: (
		toolName: string,
		input: unknown,
	) => Promise<string | undefined> | string | undefined;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * Compute a privacy-preserving fingerprint of a RESOLVED FILE PATH.
	 *
	 * The SDK passes the resolved absolute path and receives only the
	 * fingerprint. The implementation MUST NOT retain the path. The
	 * fingerprint is an EPHEMERAL keyed HMAC: it is stable within ONE
	 * capture (so a file's revisions can be correlated) and is NOT
	 * comparable across captures (the key is per-recorder and never
	 * persisted).
	 */
	fingerprintFilePath?: (
		resolvedPath: string,
	) => Promise<string | undefined> | string | undefined;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * Compute a privacy-preserving fingerprint of FILE CONTENT.
	 *
	 * Used to detect a file revision (content version) and a no-op write
	 * (identical pre/post versions). The implementation MUST NOT retain
	 * the content.
	 */
	fingerprintFileContent?: (
		content: string,
	) => Promise<string | undefined> | string | undefined;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R3/R4).
	 *
	 * The EFFECTIVE model configuration observed at the boundary where the
	 * values actually govern execution — the model request the runtime is
	 * about to issue.
	 *
	 * This is deliberately a SEPARATE channel from the build-time
	 * `model_config` snapshot: the build-time snapshot describes what the
	 * host CONFIGURED (and may predate the session id), while this one
	 * describes what the runtime EFFECTIVELY sends, carrying the real
	 * session/run identity.
	 *
	 * The payload carries only privacy-safe scalars:
	 * `toolCount`, `toolNames`, `reasoningEffort`, `thinkingEnabled`,
	 * `maxOutputTokens`.
	 */
	onEffectiveModelConfig?: (observation: ModelBehaviorTraceObservation) => void;
	/** A model request is about to be issued. */
	onModelRequestStart?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 (RAO-01).
	 *
	 * ONE task-global logical admission decision, reported AT the decision
	 * boundary by the runtime that took it.
	 *
	 * This is the OBSERVATION channel of the incumbent model-behavior
	 * recorder, not a second evidence subsystem: whatever implements it
	 * decides whether the observation is retained, exactly like every other
	 * channel here. A sink that does not implement it observes nothing and
	 * the runtime pays only a null check.
	 *
	 * The runtime calls it SYNCHRONOUSLY, immediately after the authoritative
	 * `admitLogicalRequest()` call returned, and a throw from it is caught at
	 * the runtime — a diagnostic may never change an admission outcome, the
	 * entitlement, the grant evaluation, the recovery behaviour, the terminal
	 * authority or the provider dispatch cardinality.
	 */
	onLogicalAdmission?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-ROUND-C-HARNESS-02 CORRECTION01 — the request has
	 * finished preparation and is provider-ready.
	 *
	 * Reported AFTER compaction, every `beforeModel` transformation and
	 * the final budget check, but BEFORE the provider round trip. The
	 * boundary keeps preparation time independent from provider time.
	 */
	onRequestPrepared?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-ROUND-C-HARNESS-02 CORRECTION02 — the provider request
	 * was ACTUALLY SUBMITTED.
	 *
	 * Reported at the real dispatch seam: the instant the provider's
	 * `stream()` is invoked. This is the anchor for every provider-side
	 * timer (the submission instant, the first response event and the
	 * first generated token).
	 *
	 * Anchoring those timers at the START of request preparation would
	 * charge the preparation cost to the provider: a 250 ms preparation
	 * followed by 100 ms to the first token would report a 350 ms
	 * time-to-first-token instead of the true 100 ms. This channel exists so
	 * the provider interval is measured from submission, not from
	 * preparation.
	 */
	onProviderRequestSubmitted?: (
		observation: ModelBehaviorTraceObservation,
	) => void;
	/**
	 * ACT-CLINEMM-ROUND-C-HARNESS-02 CORRECTION01 — the provider round
	 * trip has ended.
	 *
	 * Reported when the provider's stream completes. This closes the
	 * provider-bound interval separately from request preparation.
	 */
	onProviderRequestCompleted?: (
		observation: ModelBehaviorTraceObservation,
	) => void;
	/**
	 * ACT-CLINEMM-ROUND-C-TRACE-QUAL01 — the FIRST PROVIDER RESPONSE EVENT.
	 *
	 * Reported at the instant the provider's stream produces its FIRST
	 * observed event — the provider acknowledging the request or sending
	 * its first byte.
	 *
	 * This is NOT the first generated token and NOT the stream's
	 * completion. A transport chunk is not necessarily model output, so
	 * this channel measures the transport's time-to-first-event and must
	 * never be reported as a time-to-first-token.
	 *
	 * A provider that cannot observe this event must NOT call this
	 * method; the measurement then stays unavailable.
	 */
	onProviderFirstResponse?: (
		observation: ModelBehaviorTraceObservation,
	) => void;
	/**
	 * ACT-CLINEMM-ROUND-C-TRACE-QUAL01 CORRECTION01 (P0-3) — the FIRST
	 * GENERATED TEXT.
	 *
	 * Reported at the instant the provider's stream produces its first
	 * observed GENERATED TEXT — a NON-EMPTY `text-delta`. The span it closes
	 * measures from the request's submission to that text.
	 *
	 * ## This is NOT a first-token measurement
	 *
	 * The boundary is named for what it MEASURES. A text delta is a
	 * client-side observation of generated TEXT, and it is NOT proof of the
	 * model's first generated TOKEN:
	 *
	 *   - a reasoning-first request generates REASONING tokens before any
	 *     text delta exists, so the first text is strictly later than the
	 *     model's first generated token;
	 *   - a tool-call-only request generates tokens without ever emitting a
	 *     text delta, so there is no first text at all;
	 *   - the provider's own token accounting is not surfaced at this seam,
	 *     so the SERVER-SIDE time to first token is
	 *     `UNAVAILABLE_FROM_TRACE`.
	 *
	 * The observation therefore carries `serverSideTtft:
	 * "UNAVAILABLE_FROM_TRACE"` so no consumer can mistake this boundary for
	 * an authoritative TTFT.
	 *
	 * A provider that cannot observe the first generated text must NOT call
	 * this method; the measurement then stays unavailable rather than being
	 * inferred from the stream's completion.
	 */
	onProviderFirstText?: (observation: ModelBehaviorTraceObservation) => void;
	/** A model request completed (successfully or with a finish reason). */
	onModelRequestFinish?: (observation: ModelBehaviorTraceObservation) => void;
	/** A model request failed. */
	onModelRequestError?: (observation: ModelBehaviorTraceObservation) => void;
	/** A model request was aborted / cancelled. */
	onModelRequestAbort?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WIRE-REASONING-TRACE01.
	 *
	 * The `model_wire_reasoning` event is NOT a sink channel, and there is
	 * deliberately NO `onModelWireReasoning` member here.
	 *
	 * The SERIALIZED provider wire controls are observed at the TRANSPORT
	 * seam, where the serialized body actually exists — not by the agent
	 * runtime, which does not own the provider wire encoding. The transport
	 * reaches the recorder through the process-wide wire-observer registry
	 * (`registerModelBehaviorWireReasoningObserver`), not through this sink.
	 *
	 * Declaring an unused sink channel here would advertise an API that
	 * nothing ever calls, so the only entry point for wire evidence is the
	 * observer registry.
	 */
	/** A tool call started. */
	onToolStart?: (observation: ModelBehaviorTraceObservation) => void;
	/** A tool call finished. */
	onToolFinish?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-ROUND-C-HARNESS-02 — the SCHEMA VALIDATION boundary.
	 *
	 * Reported at the point where the runtime validates a tool call's
	 * input against the tool's own schema, BEFORE approval and BEFORE
	 * execution.
	 *
	 * The payload carries the tool's identity, the validation outcome and
	 * the SIZE and DIGEST of the input — never the input itself, never a
	 * command's arguments, never a file's content.
	 */
	onSchemaValidation?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-ROUND-C-HARNESS-02 — the TOOL RESULT DELIVERY boundary.
	 *
	 * Reported at the point where a tool result becomes part of the
	 * CONVERSATION — the moment the result is appended to the message
	 * list, not the moment the executor returned it.
	 *
	 * The distinction matters: a result can be produced and never
	 * delivered. The payload carries the result's SIZE and DIGEST, never
	 * its content.
	 */
	onToolResultDelivered?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-ROUND-C-HARNESS-02 — the PROVIDER-READY boundary.
	 *
	 * Reported at the point where the FINAL provider-bound message
	 * representation is computed — after every transformation and safety
	 * pass, immediately before the request leaves the process.
	 *
	 * This is NOT the persistent conversation history. The two differ: a
	 * result may be in the conversation and rewritten, shortened or
	 * omitted from the request that is actually sent.
	 *
	 * The payload carries the request's SIZE, the per-result inclusion
	 * classification and content DIGESTS — never the request's content.
	 */
	onProviderReady?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-MPS-04-C3 (I2) — the PROVIDER-SUBMISSION boundary.
	 *
	 * Reported where the provider request is ACTUALLY ISSUED: after preparation
	 * (compaction, every `beforeModel` transform and the budget) AND after the
	 * provider-ATTEMPT identity is bound, immediately before the stream is
	 * opened.
	 *
	 * `onProviderReady` is PREPARATION. A prepared request can still be
	 * discarded (a throw, a steer, an abort) without ever being submitted, so
	 * preparation is NOT evidence that the provider was asked to serve the
	 * material. Only this boundary is.
	 *
	 * The payload carries the exact-content DIGEST of each PROVIDER-VISIBLE
	 * tool result keyed by its originating `tool_use_id`, together with the
	 * provider-attempt and preparation identities. NEVER any content, prompt,
	 * argument, path or credential.
	 */
	onProviderSubmission?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * A native edit was REQUESTED by the model.
	 *
	 * The payload carries the request's STRUCTURE only — never a path,
	 * never old/new text, never a patch body:
	 * `toolCallId`, `toolName`, `operation`, `fileIdentity`,
	 * `targetCount`, `requestedChars`, `approvalOutcome`,
	 * `executionInvoked`.
	 */
	onEditAttempt?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * The write layer reported the ACTUAL result of an edit attempt.
	 */
	onEditApplication?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01.
	 *
	 * An edit attempt failed, with a STRUCTURAL failure category.
	 */
	onEditFailure?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R2).
	 *
	 * The write layer RESOLVED the destination of an edit.
	 *
	 * The payload carries the destination's SCOPE relative to the active
	 * workspace, the input-path classification, the ephemeral workspace /
	 * executor-cwd identities, whether the destination existed before the
	 * operation, and whether it was under the designated benchmark root.
	 *
	 * No raw path and no content is ever carried.
	 */
	onEditTargetResolved?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R3).
	 *
	 * The write layer INDEPENDENTLY verified one write by reading the
	 * destination back from disk.
	 *
	 * The payload carries `writeReturned`, `readbackAttempted`,
	 * `readbackMatched`, `fileExistsAfterWrite`, the actual content
	 * fingerprint, the intended content fingerprint and the reason the
	 * measurement was skipped.
	 */
	onEditWriteVerification?: (
		observation: ModelBehaviorTraceObservation,
	) => void;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR01.
	 *
	 * The write layer took a CHECKPOINT observation of the previously
	 * observed edit targets.
	 *
	 * The payload carries the per-target checkpoint states
	 * (`present` / `absent` / `unreadable`), the ephemeral target
	 * fingerprints and the checkpointed content fingerprints. No raw path
	 * is ever carried.
	 */
	onEditCheckpointObservation?: (
		observation: ModelBehaviorTraceObservation,
	) => void;
	/**
	 * ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01.
	 *
	 * ONE command's genuine process outcome was observed at the authority
	 * that owns the process.
	 *
	 * The payload carries the per-command positional identity, the observed
	 * terminal class, and — ONLY when actually observed — the process exit
	 * code. It NEVER carries the command text, its arguments, stdout,
	 * stderr, environment values, absolute paths, or raw tool output.
	 *
	 * A background command produces a `running` observation at the handoff
	 * and its terminal observation later, possibly after the enclosing
	 * `tool_finish`.
	 */
	onProcessObservation?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01.
	 *
	 * ONE filesystem permission failure was observed at the command
	 * execution boundary.
	 *
	 * The payload carries the observed errno, operation, path, the
	 * established attribution and the evidence quality. Sandbox causality
	 * is NEVER inferred from an error string: an observation whose
	 * evidence is `output_inferred` carries an `unknown` attribution
	 * unless the host held real structured evidence.
	 *
	 * It NEVER carries the command text, its arguments, stdout, stderr,
	 * environment values or raw tool output.
	 */
	onFilesystemPermissionObservation?: (
		observation: ModelBehaviorTraceObservation,
	) => void;
	/** The production loop detector returned a verdict. */
	onLoopVerdict?: (observation: ModelBehaviorTraceObservation) => void;
	/** The production compaction resolver produced its diagnostics. */
	onCompactionDiagnostics?: (
		observation: ModelBehaviorTraceObservation,
	) => void;
	/** The production compaction completed. */
	onCompactionCompleted?: (observation: ModelBehaviorTraceObservation) => void;
	/** The run terminated. */
	onRunTerminated?: (observation: ModelBehaviorTraceObservation) => void;
	/**
	 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
	 *
	 * A TERMINATION was INITIATED. This is the abort-ORIGIN channel.
	 *
	 * The payload carries the observed origin classification, the initiating
	 * component, a bounded sanitized reason, and — when known — the
	 * `modelRequestId` of the request that was in flight at the moment the
	 * termination was requested.
	 */
	onRunAbortRequested?: (observation: ModelBehaviorTraceObservation) => void;
}

/**
 * What the SDK hands to the sink for one observation.
 *
 * `payload` contains privacy-safe facts only. The SDK is responsible for
 * NOT passing raw content through this channel.
 */
export interface ModelBehaviorTraceObservation {
	readonly sessionId?: string;
	readonly taskId?: string;
	readonly runId?: string;
	readonly iteration?: number;
	/**
	 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
	 *
	 * The per-model-request correlation id. See
	 * {@link ModelBehaviorTraceIdentity.modelRequestId}.
	 */
	readonly modelRequestId?: string;
	/**
	 * ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01.
	 *
	 * The PREPARATION REQUEST IDENTITY. See
	 * {@link ModelBehaviorTraceIdentity.preparationRequestId}.
	 */
	readonly preparationRequestId?: string;
	readonly providerId?: string;
	readonly modelId?: string;
	readonly payload: Readonly<Record<string, unknown>>;
}

/**
 * A sink that observes nothing. Used as the default so the production path
 * pays only a null check.
 */
export const NOOP_MODEL_BEHAVIOR_TRACE_SINK: ModelBehaviorTraceSink = {};

/**
 * ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01 (P0-2 correction).
 *
 * Whether the PROVIDER-DISPATCH RECORD must be computed for this sink.
 *
 * The dispatch record carries the extra measurement the compaction evidence
 * contract needs: the final projection's estimated token count, its
 * message/tool counts and its deterministic fingerprint. Computing it is
 * NOT free — it re-projects the provider-visible messages, re-runs the
 * token estimator, canonicalizes the projection and computes a synchronous
 * SHA-256.
 *
 * That work must happen ONLY when somebody is listening. Otherwise an
 * ordinary request in a public profile would pay for a measurement no
 * consumer reads, which violates the tracing-OFF conservation contract.
 *
 * The guard is at the PRODUCER: the runtime checks this BEFORE building the
 * record, so the projection/hash work never executes when the sink is
 * absent or has none of the dispatch-record channels.
 *
 * A DISABLED sink is indistinguishable from an absent one here: a sink
 * object that exposes the channels but is internally disabled still
 * receives the observation, and the observation is the sink's business.
 * The OFF-path contract is enforced by the HOST, which installs NO sink
 * (or the no-op sink) when the diagnostic is disabled.
 */
export function isProviderDispatchRecordRequired(
	sink: ModelBehaviorTraceSink | undefined,
): boolean {
	if (!sink) {
		return false;
	}
	return Boolean(
		sink.onRequestPrepared ||
			sink.onProviderRequestSubmitted ||
			sink.onProviderRequestCompleted,
	);
}
