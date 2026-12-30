/**
 * Shared tool policy and execution record types.
 */

import { z } from "zod";

export interface ToolPolicy {
	/**
	 * Whether the tool can be executed at all.
	 * @default true
	 */
	enabled?: boolean;
	/**
	 * Whether this tool can run without asking the client for approval.
	 * @default true
	 */
	autoApprove?: boolean;
}

// =============================================================================
// Tool Call Record
// =============================================================================

/**
 * Record of a tool call execution
 */
export interface ToolCallRecord {
	/** Unique identifier for this tool call */
	id: string;
	/** Name of the tool that was called */
	name: string;
	/** Absent for ordinary AgentRuntime-executed tools. */
	execution?: "client" | "provider";
	/** Input passed to the tool */
	input: unknown;
	/** Output returned from the tool (if successful) */
	output: unknown;
	/** Error message (if the tool failed) */
	error?: string;
	/** Time taken to execute the tool in milliseconds */
	durationMs: number;
	/** Timestamp when the tool call started */
	startedAt: Date;
	/** Timestamp when the tool call ended */
	endedAt: Date;
}

export interface ToolApprovalRequest {
	/**
	 * Core/hub runtime session identifier.
	 *
	 * This is the routing and lifecycle id for the task/session that owns the
	 * tool call. Hosts and hub transports use it to deliver approval events to
	 * clients subscribed to that session and to correlate approval responses
	 * with the pending runtime session. It should not be used as the transcript
	 * id for model history.
	 */
	sessionId: string;
	/**
	 * Agent instance identifier.
	 *
	 * This identifies the lead or delegated agent that requested the tool call.
	 * It is used for attribution in approval prompts, events, telemetry, and
	 * team/sub-agent flows. It is not a hub routing key and should not be used
	 * to find the owning runtime session.
	 */
	agentId: string;
	/**
	 * Agent conversation/transcript identifier.
	 *
	 * This identifies the model conversation that produced the tool call. Tools,
	 * hooks, telemetry, and persisted session metadata use it to correlate work
	 * with the agent's message history. It is contextual data, not the hub event
	 * routing key.
	 */
	conversationId: string;
	iteration: number;
	toolCallId: string;
	toolName: string;
	input: unknown;
	policy: ToolPolicy;
}

/**
 * FactoryBindingProbeCapability -- the synthetic zero-authority
 * capability used by the binding seam proof.
 *
 * ACT-CLINEMM-COMMAND-AUTHORITY-EXECUTION-CAPABILITY-BINDING01.
 * Never authority-bearing; carries only a correlation identifier
 * for RED/GREEN tests. Permitted to flow through the legacy
 * tool-call channel (AgentToolContext.executionCapability,
 * ToolApprovalResult.executionCapability) because it has no
 * real-world authority to leak.
 */
export interface FactoryBindingProbeCapability {
	readonly kind: "factory-binding-probe"
	readonly correlationId: string
}

/**
 * FilesystemCreateOnlyCapability -- REAL authority-bearing variant.
 *
 * ACT-CLINEMM-MACOS-SEATBELT-DARWIN-MKTEMP-CAPABILITY01:
 *
 * Grants create-only filesystem authority scoped to the listed
 * `roots`. This is the first real authority-bearing variant in
 * the union, which is why the C2 GUARD ACT enforces a strict
 * rule: real authority MUST travel on a per-command plan entry,
 * NEVER on the legacy tool-call channel.
 *
 * Kernel mapping (Darwin Seatbelt):
 *   roots[i] -> (allow file-write-create (subpath "<root>"))
 *
 * This is a CLOSED leaf. Widening requires adding a new union
 * member to `InternalExecutionCapability`.
 */
export interface FilesystemCreateOnlyCapability {
	readonly kind: "filesystem-create-only"
	readonly roots: ReadonlyArray<string>
}

/**
 * InternalExecutionCapability -- CLOSED runtime-owned authority slot.
 *
 * ACT-CLINEMM-COMMAND-AUTHORITY-EXECUTION-CAPABILITY-BINDING01
 * C2 plumbing (CORRECTION01 of C1). The shape is a closed union
 * enumerated explicitly. The runtime owns the writer; nothing else
 * may populate it.
 *
 * IMPORTANT: this is NOT a generic metadata bag. The union has a
 * literal `kind` discriminator; untrusted model/tool metadata
 * CANNOT create an InternalExecutionCapability because the runtime
 * is the only writer and only constructs values of an explicit
 * variant from the host's policy callback.
 *
 * ACT-CLINEMM-MACOS-SEATBELT-DARWIN-MKTEMP-CAPABILITY01-C2 GUARD:
 * The legacy tool-call channel (`AgentToolContext.executionCapability`
 * and `ToolApprovalResult.executionCapability`) is typed as
 * `ToolCallExecutionCapability` (factory-binding-probe ONLY).
 * Real authority-bearing variants (`filesystem-create-only`, ...)
 * are reachable only via `CommandExecutionPlanEntry.executionCapability`
 * and only after per-command plan correlation succeeds.
 *
 * Provenance boundary (see metadata-provenance.md in the ACT):
 *   TRUSTED SOURCE:
 *     authorization/approval execution plan
 *       -> runtime-owned executionCapability (THIS TYPE)
 *   UNTRUSTED / NON-AUTHORITATIVE:
 *     prepared.toolCall.metadata
 *       -> MUST NEVER populate typed slot
 */
export type InternalExecutionCapability =
	| FactoryBindingProbeCapability
	| FilesystemCreateOnlyCapability

/**
 * ToolCallExecutionCapability -- the legacy tool-call channel union.
 *
 * ACT-CLINEMM-MACOS-SEATBELT-DARWIN-MKTEMP-CAPABILITY01-C2 GUARD:
 *
 * Compile-time guarantee that the legacy tool-call slot cannot
 * carry real authority. Only the synthetic factory-binding probe
 * is permitted here. Real authority-bearing variants MUST travel
 * on `CommandExecutionPlanEntry.executionCapability` (the
 * per-command channel).
 *
 * Why a separate type? TypeScript type narrowing is the structural
 * guarantee, but the runtime guard in
 * `executeShellCommands` (sdk/packages/core/src/extensions/tools/definitions.ts)
 * is the actual security boundary -- the runtime rejects any
 * tool-call capability whose `kind` is not `"factory-binding-probe"`
 * before fanout.
 */
export type ToolCallExecutionCapability = FactoryBindingProbeCapability

/**
 * ACT-CLINEMM-ALM-01-C2 (W1b) — the narrow host-owned exact Learn admission
 * binding that crosses the incumbent approval/context channel to the ACTUAL
 * receiving seam (`CommandJobManager.start`).
 *
 * Provenance contract (same closed runtime-owned family as
 * `executionCapability` / `mandatorySeatbeltExecution` /
 * `admissionRevalidation`): stamped ONLY by the host's authorization callback
 * on the positively-bound Learn path. Untrusted sources (model-stream
 * metadata, MCP, webview, gRPC) cannot populate it, and it is NEVER derived
 * from `mandatorySeatbeltExecution` — ordinary mandatory-Seatbelt paths carry
 * NO binding at all, so their behaviour is byte-identical.
 *
 * It carries NO authority of its own: it is an exact CONSERVATION datum the
 * receiver must honour. `authorizedCapabilityDigest` is the canonical
 * projection of the operator-visible, confirmed envelope; `revalidate` is the
 * host's synchronous live check (current consent token + generation +
 * envelope binding + owner/epoch). The receiver compares the digest against
 * the capability it ACTUALLY built (an independent observation, never the
 * same copied value) and re-runs `revalidate` at the final synchronous start
 * boundary, after every await (including `backend.prepare`).
 */
export interface LearnReceivingBinding {
	/** Canonical projection digest of the confirmed authorized envelope. */
	readonly authorizedCapabilityDigest: string;
	/**
	 * Host-owned synchronous live check: is the consent that authorized this
	 * exact envelope still current (token valid, generation unchanged,
	 * envelope binding unchanged, owner/epoch unchanged)? False ⇒ fail closed.
	 */
	readonly revalidate: () => boolean;
}

export interface ToolApprovalResult {
	approved: boolean;
	reason?: string;
	/**
	 * ACT-CLINEMM-ALM-01-C2 (W1b): exact Learn receiving binding. Present ONLY
	 * when a genuinely discretionary ASK was admitted under an explicit,
	 * envelope-bound Learn consent. See {@link LearnReceivingBinding}.
	 */
	learnReceivingBinding?: LearnReceivingBinding;
	/**
	 * Optional runtime-owned authority slot stamped by the host's
	 * authorization callback. The runtime is the only writer; the
	 * value crosses the AgentToolContext.executionCapability seam
	 * into the executor as a TYPED SLOT, not via the generic
	 * metadata bag.
	 *
	 * ACT-CLINEMM-COMMAND-AUTHORITY-EXECUTION-CAPABILITY-BINDING01:
	 * provenance-classified (metadata-provenance.md). MUST be
	 * populated by the host's policy callback if and only if the
	 * callback intends to grant per-invocation authority. The
	 * runtime reads this field at the construction site
	 * (agent-runtime.ts) and typechecks the value; untrusted
	 * model/tool metadata CANNOT populate it.
	 *
	 * ACT-CLINEMM-MACOS-SEATBELT-DARWIN-MKTEMP-CAPABILITY01-C2 GUARD:
	 * This field is typed as `ToolCallExecutionCapability`
	 * (factory-binding-probe only). Real authority-bearing
	 * variants (`filesystem-create-only`, ...) are NOT reachable
	 * through this field at compile time. Hosts that need to grant
	 * real authority MUST do so via
	 * `executionPlan.commands[i].executionCapability`.
	 */
	executionCapability?: ToolCallExecutionCapability;
	/**
	 * Optional canonical decision from the host's command policy evaluator.
	 *
	 * When set, the coordinator MUST check `decision.kind` BEFORE
	 * consulting `approved`. Specifically:
	 *   - kind === "deny"  => return { approved: false }. Do NOT open
	 *                          an overridable approval UI. Nothing executes.
	 *   - kind === "ask"   => open the approval UI. On YES, re-emit
	 *                          the same decision object (or preserve the
	 *                          executionPlan). On NO, deny.
	 *   - kind === "allow" => auto-approve (handled via approved=true).
	 *
	 * This field is set exclusively by hosts that use the canonical
	 * command policy (evaluateCommandPolicy / evaluateCommandToolApproval).
	 * Hosts that use the legacy boolean path should omit it.
	 */
	decision?: {
		kind: "allow" | "ask" | "deny";
		reason: string;
		source: string;
	};
	/**
	 * ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01:
	 *
	 * Conditional authority flag. When `true`, the runtime MUST
	 * thread this value into `AgentToolContext.mandatorySeatbeltExecution`
	 * before invoking the tool executor. The executor
	 * (`CommandJobManager.start`) uses the value to enforce the
	 * Seatbelt obligation (no host-shell fallback).
	 *
	 * Provenance contract:
	 *   Source 1 (model/tool metadata):  NOT used.
	 *   Source 2 (runtime-owned keys):  NOT used.
	 *   Source 3 (host-attached; trusted IF typed slot): IS used,
	 *     via `evaluateCommandToolApprovalWithPlan` -> this slot.
	 *     The flag is set ONLY when the canonical policy emitted
	 *     `host_mode_all_seatbelt_required` (which is the
	 *     executor-side obligation source).
	 *
	 * `false` or `undefined`: no obligation; the existing
	 * sandbox-or-host path runs unchanged.
	 */
	mandatorySeatbeltExecution?: boolean;
	/**
	 * Optional execution plan returned by the approval callback.
	 *
	 * When set, the AgentRuntime MUST replace the tool input used for
	 * execution with `executionPlan.transformedInput` before invoking the
	 * tool. The runtime MUST NOT silently fall back to the original
	 * (possibly unhardened) input. This is the structural enforcement
	 * point for CORRECTION04: the classifier produces a hardened argv,
	 * the approval callback adopts it, and the executor must run that
	 * argv — never the raw model input.
	 *
	 * Hosts that do not need hardening (e.g. non-command tools) should
	 * leave this undefined; the runtime will use the original input.
	 */
	executionPlan?: CommandExecutionPlan;
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3 (W1 RP-06 residual):
	 *
	 * Optional synchronous pre-admission authority revalidation. When set,
	 * the runtime MUST invoke it synchronously IMMEDIATELY before the
	 * irreversible `tool.execute(...)` call — with NO awaited boundary in
	 * between. When it returns `false`, the runtime MUST fail closed: the
	 * executor is not invoked and the attempt is classified as a host
	 * policy denial (`host_policy_denied`).
	 *
	 * Why this exists: the decision→executor window is crossed by awaited
	 * continuations (`requestToolApproval` finally-state emission, the
	 * runtime `tool-started` emit, edit-attempt observation). A Promise
	 * job scheduled from the decision boundary can commit a real authority
	 * write (task-scoped ALL removal, owner/epoch invalidation, ABA) before
	 * the executor runs. Re-reading the CURRENT bound authority at the last
	 * synchronous point before admission closes that window without
	 * weakening the frozen Dafny contract (a lost automatic grant never
	 * dispatches; a terminal owner/epoch invalidation never revives).
	 *
	 * Provenance (same trusted host→runtime channel as
	 * `executionCapability` / `executionPlan`): stamped ONLY by the host's
	 * authorization callback. Untrusted sources (model-stream metadata,
	 * MCP, webview, gRPC) cannot populate it.
	 */
	admissionRevalidation?: () => boolean;
}

/**
 * Command execution envelope produced by the canonical command policy
 * (CORRECTION04). Provenance is retained so the executor can defensively
 * verify that the plan agrees with the evaluated decisions.
 */
export interface CommandExecutionPlan {
	/**
	 * The hardened input that the executor must use. For run_commands
	 * (and any other command-shaped tool) this is the same shape as the
	 * original tool input, but with `command` / `commands` rewritten
	 * under the per-command SafeExecutionProfile.
	 */
	transformedInput: unknown;
	/**
	 * Per-command provenance. Indexes align with the original normalized
	 * command list. This is for telemetry / audit / debugging — the
	 * executor MUST use `transformedInput` for execution, not the
	 * entries here.
	 */
	commands: ReadonlyArray<CommandExecutionPlanEntry>;
}

export interface CommandExecutionPlanEntry {
	commandIndex: number;
	/**
	 * The hardened command that will be executed. For a string command
	 * this is the rewritten string; for a structured command this is
	 * the rewritten `{command, args}` object.
	 */
	hardenedCommand: string | Record<string, unknown>;
	/**
	 * The source rule that matched this command (e.g. "host_safe_pwd"),
	 * or undefined if the command was not matched by any safe rule.
	 */
	matchedRuleSource?: string;
	/**
	 * The SafeExecutionProfile source applied to this command (e.g.
	 * "host_safe_git_diff_profile"), or undefined if no profile was
	 * applied.
	 */
	profileSource?: string;
	/**
	 * ACT-CLINEMM-RUN-COMMAND-PER-COMMAND-AUTHORITY-BINDING01:
	 *
	 * Optional per-command authority slot stamped by the host's
	 * authorization callback. The capability travels with the
	 * authorization entry that granted it (NOT a parallel array; NOT
	 * a text match). When the runtime+executor correlate the plan
	 * against the actual executable commands, the executor consumes
	 * entry.executionCapability as the EXACT authority for command
	 * `commandIndex`.
	 *
	 * Provenance boundary (same trust model as
	 * `ToolApprovalResult.executionCapability`):
	 *   TRUSTED SOURCE: host's policy callback result for THIS entry.
	 *   UNTRUSTED: model-stream metadata, MCP, webview, gRPC.
	 *
	 * `InternalExecutionCapability` is a closed union with literal
	 * `kind` discriminator; widening requires editing
	 * `InternalExecutionCapability` itself (not metadata).
	 *
	 * Once a valid per-command plan exists, the executor MUST use
	 * `entry.executionCapability` (or undefined) and MUST NOT fall
	 * back to the tool-call `AgentToolContext.executionCapability`.
	 * A missing entry means a missing capability; silent broadening
	 * of authority is forbidden (binding-design.md FAIL-CLOSED).
	 */
	executionCapability?: InternalExecutionCapability;
}

/**
 * Model-facing reason a client sends when the user rejects a tool approval.
 * No tool name is interpolated: tool results are already paired with their
 * tool call blocks. Hosts also match on this string to classify a tool
 * result as a user rejection (vs. a timeout/disconnect/system rejection).
 */
export const USER_REJECTED_TOOL_REASON =
	"This tool call was rejected by the user and not executed.";

/**
 * Guidance the agent runtime appends to every rejected tool approval reason
 * so the model treats the rejection as deliberate instead of retrying it as
 * a tool/system failure. Clients only supply the leading reason (who
 * rejected and why); the runtime appends this suffix.
 */
export const TOOL_REJECTION_SUFFIX =
	"NOT a tool or system failure. Clarify with user before proceeding.";

/**
 * ACT-CLINEMM-ALM-05-TYPED-POLICY-REFUSALS-AND-AUTONOMOUS-RECOVERY-01 (W1a):
 *
 * Closed, typed representation of a HOST-ESTABLISHED, pre-dispatch POLICY
 * REFUSAL.
 *
 * A policy refusal is a normal typed non-executed result. It is NOT a tool
 * failure, NOT a system failure and NOT an operator denial — those keep their
 * own existing representations (`USER_REJECTED_TOOL_REASON`, `toolError`,
 * cancellation). Provenance is the host decision boundary
 * (`ToolApprovalResult.decision.kind === "deny"` reached through a
 * host-authored policy path); it is never derived by matching substrings of
 * tool stderr, model-generated text or an arbitrary MCP payload.
 *
 * The CLOSED shape is the trust boundary: a forged object, malformed data or
 * an unknown stage cannot become a trusted policy refusal (see
 * `decodePolicyRefusal`, which fails closed and never maps a rejection to an
 * allow or to an operator denial).
 */
export const POLICY_REFUSAL_STATUS = "policy_refused" as const;

/**
 * The single closed recovery directive for a policy refusal.
 *
 * It is ADVICE. It is never authority, never a grant and never an exemption:
 * continuing work still requires independent authorization and the unchanged
 * receiving gate. It never asks an unspecified user for approval, never opens
 * an approval interaction and never invites a retry of the refused action.
 */
export const POLICY_REFUSAL_RECOVERY = "authorized_alternative_or_report_blocker" as const;

/**
 * CLOSED SEMANTIC MEMBERSHIP of a host-established refusal reason.
 *
 * ACT-CLINEMM-ALM-05-C1 (R2): a token SHAPE is not membership. The closed
 * vocabulary is the authoritative incumbent Learn refusal vocabulary, NOT a
 * second hand-maintained parser policy: this projection is bound one-to-one
 * to `RefusalReason` / `refusalReasonTag` in
 * `apps/vscode/elm/learn-decision-authority/src/Domain.elm`, whose eleven
 * tags are reproduced verbatim below. That authority stays the owner of the
 * vocabulary; this is a read-only projection of it, and the ALM-05-C1
 * correspondence arm proves the two agree.
 *
 * A syntactically valid but INVENTED token (e.g. `unknown_reason`,
 * `invented_reason`) is NOT a member and is therefore never admitted.
 */
export const HOST_POLICY_REFUSAL_REASONS = [
	"stale_owner",
	"revoked_consent",
	"hard_deny",
	"explicit_prohibition",
	"invalid_plan",
	"unsupported_route",
	"backend_unavailable",
	"envelope_unbound",
	"invalid_request",
	"authority_not_established",
	"evidence_not_reserved",
] as const;

/** A member of the closed authoritative refusal-reason vocabulary. */
export type HostPolicyRefusalReason = (typeof HOST_POLICY_REFUSAL_REASONS)[number];

const HOST_POLICY_REFUSAL_REASON_SET: ReadonlySet<string> = new Set<string>(
	HOST_POLICY_REFUSAL_REASONS,
);

/**
 * Bounded token shape — a SUPPLEMENTARY privacy bound only.
 *
 * It can never establish membership or provenance: it only keeps free text,
 * argv, shell strings, paths and secret-bearing prose from crossing the
 * boundary even if such a value were ever considered. Membership is decided
 * by {@link HOST_POLICY_REFUSAL_REASON_SET}.
 */
const POLICY_REFUSAL_REASON_PATTERN = /^[a-z][a-z0-9_]{2,63}$/;

export interface PolicyRefusal {
	/** Closed result class. Only a trusted policy refusal carries it. */
	readonly status: typeof POLICY_REFUSAL_STATUS;
	/** Host-established reason token, verbatim from the authority. */
	readonly reason: string;
	/**
	 * `false` ONLY when pre-dispatch/no-start truth is positively established
	 * for THIS scoped occurrence. An unknown, partial or already-started
	 * operation must not produce it.
	 */
	readonly executed: false;
	/** Closed, actor-neutral recovery directive (advice only). */
	readonly recovery: typeof POLICY_REFUSAL_RECOVERY;
}

/**
 * True only for a member of the CLOSED authoritative refusal-reason
 * vocabulary (and, supplementarily, a bounded privacy-safe token).
 */
export function isHostPolicyRefusalReason(value: unknown): value is HostPolicyRefusalReason {
	return (
		typeof value === "string" &&
		HOST_POLICY_REFUSAL_REASON_SET.has(value) &&
		POLICY_REFUSAL_REASON_PATTERN.test(value) &&
		value !== USER_REJECTED_TOOL_REASON
	);
}

/**
 * Construct a typed policy refusal from a host-established reason. Returns
 * `undefined` for anything that is not a bounded host token — an unbounded or
 * foreign string is never promoted to a trusted policy refusal.
 */
export function createPolicyRefusal(reason: unknown): PolicyRefusal | undefined {
	if (!isHostPolicyRefusalReason(reason)) return undefined;
	return {
		status: POLICY_REFUSAL_STATUS,
		reason,
		executed: false,
		recovery: POLICY_REFUSAL_RECOVERY,
	};
}

/**
 * STRICT decode of a candidate typed policy refusal.
 *
 * Fail-closed by construction: the object must be a plain object carrying
 * EXACTLY the closed discriminant values. Unknown status, unknown recovery,
 * an unestablished `executed` value or a foreign reason token all yield
 * `undefined`, which callers MUST treat as "not a trusted policy refusal" —
 * never as an allow and never as an operator denial.
 */
export function decodePolicyRefusal(value: unknown): PolicyRefusal | undefined {
	if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
	const candidate = value as Record<string, unknown>;
	if (candidate.status !== POLICY_REFUSAL_STATUS) return undefined;
	if (candidate.recovery !== POLICY_REFUSAL_RECOVERY) return undefined;
	if (candidate.executed !== false) return undefined;
	if (!isHostPolicyRefusalReason(candidate.reason)) return undefined;
	return createPolicyRefusal(candidate.reason);
}

/**
 * Deterministic, ACTOR-NEUTRAL, model-facing rendering of a typed policy
 * refusal.
 *
 * It is a pure function of the typed result — no LLM call, no user identity,
 * no lexical or paraphrase imperative to "ask"/"clarify" with an unspecified
 * user, no approval card, no prompt to evade or disable policy. "Task owner"
 * means the existing controlling task/parent boundary, not a guessed human and
 * not a new message channel.
 */
export function formatPolicyRefusalMessage(refusal: PolicyRefusal): string {
	const executedClause = refusal.executed === false ? " This operation was not executed." : "";
	return (
		`Policy refused: ${refusal.reason}.` +
		executedClause +
		" Continue only with independently authorized alternatives." +
		" If the required objective remains blocked, report its missing capability to the task owner."
	);
}

/**
 * Deterministic, ACTOR-NEUTRAL rendering of a TRUSTED host policy DENIAL whose
 * reason could NOT be safely admitted (unknown, malformed, foreign or
 * disagreeing token).
 *
 * ACT-CLINEMM-ALM-05-C1 (R2/P0-03): the host's own deny decision is still a
 * policy refusal — it is not an operator decline and not a tool failure — so
 * the human-directed `TOOL_REJECTION_SUFFIX` ("Clarify with user before
 * proceeding.") MUST NOT be appended here: no operator is being asked. The
 * reason is not projected (it could not be safely admitted), so the
 * disposition is the truthful neutral "blocked / unknown" one. This function
 * grants nothing: it is advice only.
 */
export function formatUnknownHostPolicyDenialMessage(): string {
	return (
		"Policy refused: the host declined this operation and the refusal reason" +
		" is not a recognised policy reason token." +
		" This operation was not executed." +
		" Continue only with independently authorized alternatives." +
		" If the required objective remains blocked, report its missing capability to the task owner."
	);
}

export const ToolCallRecordSchema = z.object({
	id: z.string(),
	name: z.string(),
	execution: z.enum(["client", "provider"]).optional(),
	input: z.unknown(),
	output: z.unknown(),
	error: z.string().optional(),
	durationMs: z.number(),
	startedAt: z.date(),
	endedAt: z.date(),
});
