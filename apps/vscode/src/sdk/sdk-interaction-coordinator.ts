import type { AskQuestionExecutor, CommandExecutionPlan, CommandHostAuthorization } from "@cline/core"
import {
	COMPOSITION_REFORMULATION_REASON_CODE,
	isCompositionReformulatable,
	isReformulatable,
	REFORMULATION_REASON_CODE,
} from "@cline/core/internal/reformulation-classifier"
import type { ConsecutiveMistakeLimitContext, ConsecutiveMistakeLimitDecision, ImageContent, TextContent } from "@cline/shared"
import type { ClineAskQuestion, ClineMessage, TurnPhase } from "@shared/ExtensionMessage"
import type { TurnStateWriterId } from "@shared/turn-state-writer-provenance"
import type { ClineAskResponse } from "@shared/WebviewMessage"
import { processFilesIntoText } from "@/integrations/misc/extract-text"
import { Logger } from "@/shared/services/Logger"
import { approvalRequestIdentityMatches, mintApprovalRequestId } from "./approval-request-identity"

import { resolveEffectiveDiagnosticKnobs } from "./dogfood-diagnostic-profile"
import { isDogfoodRuntime } from "./dogfood-runtime-profile"
import { EDIT_SCOPE_REFUSAL_REASON, evaluateEditMutationScope } from "./editor-mutation-scope"
import { evaluateEditAutoApprovalForRequest } from "./editor-path-authority"
import { MessageIdMinter } from "./message-id-minter"
import { buildToolApprovalAskMessage } from "./message-translator"
import type { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { isCommandTool } from "./sdk-tool-policies"
import { buildToolApprovalDenialReason } from "./tool-approval-denial"
import {
	emitV2Capture,
	newV2CorrelationId,
	resolveCapturePathForProfileEffective,
	v2CommandDigest,
	withV2CaptureContext,
} from "./v2-capture"

/**
 * =============================================================================
 * ACT-CLINEMM-MODEL-QUALITY-WARNING-NONBLOCKING01 — Advisory boundary
 * =============================================================================
 *
 * Historical contract: `mistake_limit_reached` was treated as a hard error
 * with two UI buttons — "Proceed Anyways" / "Start New Task" — where
 * "Start New Task" called `clearTask()` and destroyed the session, while
 * `clearPending(reason)` returned `{ action: "stop" }` which aborted the
 * runtime through the orchestrator. Either path ended the user's task.
 *
 * New contract: `mistake_limit_reached` is an *advisory*, not an error.
 *   - `mistake_limit_reached` no longer appears in the error phase set.
 *   - The user can "Continue" or "Dismiss" — neither forces a new task
 *     and neither aborts the runtime.
 *   - `clearPending` for the mistake-limit prompt resolves with
 *     `action: "continue"` so a session teardown triggered elsewhere
 *     (cancel, mode change) does not hang awaiting a never-arriving
 *     mistake decision; the session-level cancel is the legitimate stop.
 *   - The default continue decision is tagged `kind: "advisory"` for
 *     telemetry.
 *   - Wording is neutral about model identity: the message describes a
 *     protocol-progress symptom, not a brand verdict.
 *
 * Genuine terminal failures still terminate (see SdkController.cancelTask,
 * explicit api_req_failed retry exhaustion, etc.) — the advisory boundary
 * only removes the model-quality → abort coupling.
 */

const TOOL_APPROVAL_DELIVERY_FAILED_REASON = "The tool approval request could not be displayed, so the tool was not executed."

type AskQuestionAnswer = Awaited<ReturnType<AskQuestionExecutor>>

async function buildAnswerWithAttachments(
	text: string,
	images: string[] = [],
	files: string[] = [],
): Promise<Array<TextContent | ImageContent>> {
	const filesText = files.length > 0 ? await processFilesIntoText(files) : ""
	return [
		...(text ? [{ type: "text" as const, text }] : []),
		...images.map((dataUrl): ImageContent => {
			const match = dataUrl.match(/^data:([^;,]+);base64,(.+)$/)
			return { type: "image", mediaType: match?.[1] ?? "image/png", data: match?.[2] ?? dataUrl }
		}),
		...(filesText ? [{ type: "text" as const, text: filesText }] : []),
	]
}

export interface ToolApprovalRequest {
	agentId: string
	conversationId: string
	iteration: number
	toolCallId: string
	toolName: string
	input: unknown
	policy: { enabled?: boolean; autoApprove?: boolean }
}

export interface SdkInteractionCoordinatorOptions {
	messages: SdkMessageCoordinator
	getSessionId: () => string
	postStateToWebview: () => Promise<void>
	/**
	 * ACT-CLINEMM-ALM-03-C3 (W3): host-owned Learn SELECTION fact for the
	 * PUBLICATION closure. `true` ⇒ selected, `false` ⇒ conclusively OFF, any
	 * other value (or a throwing accessor) ⇒ unknown. Absent ⇒ legacy
	 * behaviour with no publication fence (production supplies it).
	 */
	isLearnSelected?: () => boolean | undefined
	/**
	 * CORRECTION04 (TOCTOU fix): evaluate command-tool authority AND
	 * execution constraints in a SINGLE atomic call. The host reads
	 * settings ONCE and produces one immutable evaluation result that
	 * carries both `approved` (authority) and `executionPlan` (constraints).
	 *
	 * This eliminates the TOCTOU between `shouldAutoApproveTool` (which
	 * reads settings to decide authority) and `buildCommandExecutionPlan`
	 * (which reads settings again to build the plan). Settings can change
	 * between the two async evaluations across the approval UI.
	 *
	 * When this option is provided, `shouldAutoApproveTool` is IGNORED
	 * for command tools — the coordinator uses only the atomic evaluator.
	 */
	/**
	 * Evaluates command-tool authority and execution constraints atomically.
	 *
	 * CORRECTION04: this callback is invoked ONLY for command tools.
	 * Non-command tools use the standard ToolPolicy.autoApprove path.
	 *
	 * Return value:
	 *   - ALLOW  => { approved: true, decision.kind: "allow", executionPlan }
	 *   - ASK    => { approved: false, decision.kind: "ask", executionPlan }
	 *   - DENY   => { approved: false, decision.kind: "deny" }
	 *
	 * ACT-CLINEMM-COMMAND-SAFETY-REFORMULATION01:
	 * The optional `hostAuthorization` field carries the ACTUAL evaluated
	 * `CommandHostAuthorization` (mode + workspace roots + realpath evidence).
	 * Hosts SHOULD supply it; the coordinator uses it for the reformulation
	 * eligibility check (item 3 of the predicate: `mode === "safe-only"`
	 * MUST come from the evaluated authorization, not an assumed UI
	 * / config setting). Tests and older mocks that omit it fall back
	 * to "no reformulation" — this is the safe-by-default path.
	 *
	 * ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01:
	 * The optional `mandatorySeatbeltExecution` field carries the
	 * executor-side Seatbelt obligation. When `true`, the runtime
	 * MUST stamp this into `AgentToolContext.mandatorySeatbeltExecution`
	 * before invoking the tool executor. The executor
	 * (`CommandJobManager.start`) refuses host-shell fallback when
	 * `true`. The field is omitted from the coordinator's auto-approve
	 * return path; the coordinator threads it into the runtime
	 * separately when the result is consumed.
	 */
	evaluateCommandToolApproval?: (request: ToolApprovalRequest) =>
		| Promise<
				| {
						approved: boolean
						decision?: {
							kind: "allow" | "ask" | "deny"
							reason: string
							source: string
							/** ACT-CLINEMM-AA-05-15: structured refusal classification (tokens only). */
							refusalClasses?: ReadonlyArray<string>
						}
						executionPlan?: CommandExecutionPlan
						hostAuthorization?: CommandHostAuthorization
						mandatorySeatbeltExecution?: boolean
						admissionRevalidation?: () => boolean
						/**
						 * ACT-CLINEMM-ALM-01-C1 (W2): capability-bound Learn
						 * admission composed at the host decision boundary.
						 */
						learnAdmission?: {
							admitted: true
							occurrenceId: string
							envelopeDigest: string
						}
						/** ACT-CLINEMM-ALM-01-C2 (W1b): receiving-seam binding. */
						learnReceivingBinding?: {
							authorizedCapabilityDigest: string
							revalidate: () => boolean
						}
				  }
				| undefined
		  >
		| {
				approved: boolean
				decision?: {
					kind: "allow" | "ask" | "deny"
					reason: string
					source: string
					/** ACT-CLINEMM-AA-05-15: structured refusal classification (tokens only). */
					refusalClasses?: ReadonlyArray<string>
				}
				executionPlan?: CommandExecutionPlan
				hostAuthorization?: CommandHostAuthorization
				mandatorySeatbeltExecution?: boolean
				admissionRevalidation?: () => boolean
				/** ACT-CLINEMM-ALM-01-C1 (W2): capability-bound Learn admission. */
				learnAdmission?: {
					admitted: true
					occurrenceId: string
					envelopeDigest: string
				}
				/** ACT-CLINEMM-ALM-01-C2 (W1b): receiving-seam binding. */
				learnReceivingBinding?: {
					authorizedCapabilityDigest: string
					revalidate: () => boolean
				}
		  }
		| undefined
	/** @deprecated Use `evaluateCommandToolApproval`. Ignored when that is set for command tools. */
	shouldAutoApproveTool?: (request: ToolApprovalRequest) => boolean
	recordApprovedToolMessage?: (toolCallId: string, messageTs: number) => void
	recordDeniedToolApproval?: (toolCallId: string, toolName: string, reason: string) => void
	/**
	 * The process-wide id/seq/epoch authority, shared with the message translator. Optional so
	 * existing tests that don't need cross-generator id uniqueness keep working; when omitted a
	 * private minter is used. Production wires the shared minter from MessageTranslatorState.
	 */
	getMinter?: () => MessageIdMinter
	/**
	 * Set the authoritative UI turn phase. Called when an approval/ask is pending
	 * (awaiting_approval / awaiting_followup) and when the user responds (back to streaming).
	 * Optional for tests.
	 *
	 * ACT-CLINEMM-LEGACY-TURNSTATE-WRITER-PROVENANCE01: the optional
	 * `writerId` argument tags the mutation for the diagnostic ring.
	 * Callers that omit it preserve the legacy alias behavior
	 * (`unknown-legacy-writer`).
	 */
	setTurnPhase?: (phase: TurnPhase, anchorTs?: number, writerId?: TurnStateWriterId) => void
	/**
	 * Invoked for manually-approved tools after the auto-approve short-circuit, BEFORE the
	 * ask message is emitted. Used to open the edit diff preview so the user decides while
	 * looking at the actual change. Must not throw; failures fall back to a plain ask.
	 */
	onToolApprovalAsk?: (request: ToolApprovalRequest) => Promise<void>
	/**
	 * Returns the workspace cwd that tool paths should be relativized against
	 * for display in the chat view. Unlike SdkDiffEditCoordinator.getCwd (which is
	 * async and returns a fresh lookup), the interaction coordinator uses a
	 * synchronously-cached snapshot (`SdkController.lastKnownWorkspaceRoot`) that
	 * may be `undefined` until the first workspace event arrives.
	 *
	 * Added here as part of ACT-CLINEMM-VSCODIUM-DOGFOOD-PACKAGE01 because upstream
	 * PR #12900 ("fix(vscode): show cwd-relative tool paths in the chat view")
	 * passed `getCwd` at the call site on 2026-08-04 without updating this interface,
	 * leaving the option list drift and breaking `bun run package` typecheck.
	 */
	getCwd?: () => string | undefined
	/**
	 * ACT-CLINEMM-EDITOR-EFFECTIVE-DESTINATION-APPROVAL01 PHASE 2:
	 * Returns the LIVE AutoApproveBar settings snapshot. The coordinator
	 * consults this for the `editFiles` + `editFilesExternally` toggle
	 * pair when evaluating the CURRENT INCLUDED SURFACE (`editor` +
	 * `apply_patch`). Synchronously-cached for the same reason as
	 * `getCwd` — the policy lattice must evaluate without an extra
	 * async hop, but the toggle snapshot must reflect the user's most
	 * recent settings change.
	 *
	 * CORRECTION01 (factory review `HALT_MULTI_TARGET_FAIL_CLOSED_BYPASS`):
	 * This option is MANDATORY for editor/apply_patch. When it is
	 * omitted (or returns undefined) the coordinator returns ASK
	 * ("auto-approval settings unavailable; cannot classify target").
	 * The legacy boolean short-circuit is NEVER consulted as a fallback
	 * for these tool names — that was the load-bearing defect this ACT
	 * exists to eliminate.
	 *
	 * CORRECTION02 (factory review `HALT_TOOL_POLICY_PRECEDENCE_REGRESSION`):
	 * Adds an explicit `request.policy.autoApprove === true` OUTERMOST
	 * priority escape hatch. When set, the coordinator returns ALLOW
	 * without consulting `getAutoApprovalSettings` or `getCwd`. The
	 * default ClineMM host wiring forces `autoApprove=false` for
	 * `editor`/`apply_patch` at the SDK seam, so this is a no-op in the
	 * VSCode host path; it preserves the documented SDK contract for
	 * embedded / JetBrains consumers that wire `toolPolicies` directly.
	 *
	 * FROZEN ClineMM EDIT-TOOL PRECEDENCE (CORRECTION02):
	 *
	 *   1.  request.policy.autoApprove === true          => ALLOW
	 *   2.  otherwise (default ClineMM host wiring):
	 *       a.  getCwd() unavailable          => ASK (fail closed)
	 *       b.  getAutoApprovalSettings() unavailable     => ASK
	 *       c.  classification=inside + editFiles=true    => ALLOW
	 *       d.  classification=outside + editFilesExternally=true  => ALLOW
	 *       e.  classification=outside + editFilesExternally=false => ASK
	 *       f.  classification=unavailable                => ASK (fail closed)
	 *
	 * (Same constraint applies to `getCwd`: omitting it for editor/
	 * apply_patch produces ASK with reason "workspace root unavailable;
	 * cannot classify target".)
	 */
	getAutoApprovalSettings?: () => { editFiles: boolean; editFilesExternally: boolean } | undefined
}

/**
 * Build the warning text shown when the consecutive-mistake advisory fires.
 *
 * ACT-CLINEMM-MODEL-QUALITY-WARNING-NONBLOCKING01: wording must be neutral
 * about model identity and must describe a protocol-progress symptom.
 * `latest` is the most recent mistake details (already trimmed upstream).
 */
export function buildMistakeLimitAdvisoryText(input: {
	consecutiveMistakes: number
	maxConsecutiveMistakes: number
	reason: ConsecutiveMistakeLimitContext["reason"]
	latest?: string
}): string {
	const counter = `${input.consecutiveMistakes}/${input.maxConsecutiveMistakes}`
	const latest = input.latest?.trim()
	const header = `The agent encountered repeated protocol errors (${counter}).`
	const cause = `Latest: ${latest || `${input.reason} at iteration`}`
	const hint = "You can continue and provide feedback, or dismiss and let the agent continue without changes."
	return `${header}\n\n${cause}\n\n${hint}`
}

/**
 * The decision this coordinator emits to the SDK MistakeTracker for
 * `mistake_limit_reached`. We never emit `action: "stop"` here — that
 * decision belongs to session-level cancel flows, not the per-turn
 * protocol-progress advisory. The discriminator lets the orchestrator
 * and telemetry distinguish "user pushed past the limit with guidance"
 * from "user dismissed the advisory".
 */
type MistakeLimitDecision = ConsecutiveMistakeLimitDecision & { kind: "advisory" | "user-resolved" }

/**
 * ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01:
 *
 * Emit the `approval.noncommand.decision.v1` probe at the actual
 * decision boundary for non-command tools. This is the
 * load-bearing CASE B/C discriminator (per
 * `ACT-CLINEMM-EDITOR-TOOL-APPROVAL-FRICTION-RECON01`): every
 * ALLOW or ASK return path for a non-command tool MUST emit a
 * decision record BEFORE returning, paired with the optional
 * `approval.noncommand.ui-published.v1` record that fires later
 * from the manual-ASK branch.
 *
 * Useful compositions:
 *
 *   decision=ALLOW + no publication    -> normal auto-approval
 *   decision=ASK   + publication       -> normal manual approval
 *   decision=ALLOW + publication       -> CASE B (live UI / publication defect)
 *   tool request + no decision record  -> CASE C (seam moved)
 *
 * Identity-gated: fires ONLY when the effective diagnostic profile's
 * `p` knob is ON. The probe is purely observational (never throws).
 */
/**
 * ACT-CLINEMM-ALM-03-C3 (W3): tri-state read of the host-owned Learn SELECTION
 * fact for the publication closure. Absent accessor ⇒ legacy/"off" (ordinary
 * publication conserved, production supplies the fact). A non-boolean value or
 * a throwing accessor is UNKNOWN — never "conclusively OFF".
 */
function readLearnPublicationSelectionFact(read: (() => boolean | undefined) | undefined): "selected" | "off" | "unknown" {
	if (read === undefined) return "off"
	let value: unknown
	try {
		value = read()
	} catch {
		return "unknown"
	}
	if (value === true) return "selected"
	if (value === false) return "off"
	return "unknown"
}

/**
 * ACT-CLINEMM-ALM-03-C4 (W1.A): request-owned Learn selection refusal across
 * the ENTRY and CURRENT observations. An occurrence that was SELECTED (or
 * unknown) at entry — and later turned OFF during an await (stale-selected) —
 * and an occurrence selected (or unknown) at a later observation — OFF → ON
 * during an await — both refuse non-interactively and never publish a card,
 * never fall back to the ordinary ASK, and never start.
 */
function learnSelectionRefusalReason(...selections: Array<"selected" | "off" | "unknown">): string | undefined {
	if (selections.some((s) => s === "selected")) return "learn_selected_route_unsupported_no_card"
	if (selections.some((s) => s === "unknown")) return "learn_selection_unknown"
	return undefined
}

function emitNonCommandDecisionProbe(input: {
	request: ToolApprovalRequest
	approved: boolean
	decisionKind?: "allow" | "ask" | "deny"
	decisionReason?: string
	decisionSource?: string
}): void {
	const profile = resolveEffectiveDiagnosticKnobs(
		process.env,
		isDogfoodRuntime(process.env),
		resolveCapturePathForProfileEffective(process.env),
	)
	if (!profile.p) {
		return
	}
	emitV2Capture({
		codePoint: "approval.noncommand.decision.v1",
		scope: "request",
		data: {
			conversationId: input.request.conversationId,
			toolName: input.request.toolName,
			isCommand: false,
			approved: input.approved,
			decisionKind: input.decisionKind,
			decisionReason: input.decisionReason,
			decisionSource: input.decisionSource,
		},
	})
}

export class SdkInteractionCoordinator {
	private pendingToolApprovalResolve:
		| ((result: {
				approved: boolean
				reason?: string
				decision?: { kind: "allow" | "ask" | "deny"; reason: string; source: string }
		  }) => void)
		| undefined
	private pendingMistakeLimitResolve: ((decision: MistakeLimitDecision) => void) | undefined
	// R3 (upstream ask_question reframe, 59f219fad9): the answer may
	// carry attachments, so the resolver type widens.
	private pendingAskResolve: ((answer: AskQuestionAnswer) => void) | undefined
	// An answered question whose attachments are still loading; cancellation must still settle it.
	private loadingAskResolve: ((answer: AskQuestionAnswer) => void) | undefined
	private pendingToolApprovalMessage:
		| {
				toolCallId: string
				messageTs: number
				toolName: string
				/**
				 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1: host-issued opaque identity of
				 * THIS approval occurrence (session + epoch + messageTs +
				 * toolCallId). Published on the ask row and validated at consume
				 * time before any settlement.
				 */
				approvalRequestId: string
				decision?: { kind: "allow" | "ask" | "deny"; reason: string; source: string }
				executionPlan?: CommandExecutionPlan // CORRECTION04: atomic plan captured at entry
		  }
		| undefined

	// ACT-CLINEMM-COMMAND-SAFETY-REFORMULATION01
	//
	// One-shot reformulation slot, keyed by (agentId, conversationId).
	// Armed when a command-tool evaluation was reformulatable and the
	// coordinator returned `{ approved: false, reason: <prose> }` WITHOUT
	// opening the approval UI. Consumed BEFORE the next command-tool
	// evaluation in the same (agentId, conversationId) so that command
	// receives ordinary policy (likely ASK, possibly ALLOW).
	//
	// This is a BOUNDED_CONVERSATION_CONTINUATION, not a semantic-intent
	// chain. The slot never bleeds across conversations and is cleared
	// by `clearPending` on session teardown.
	private pendingReformulationSlot?: {
		agentId: string
		conversationId: string
		reasonCode: string
	}

	// ACT-CLINEMM-EDITOR-EFFECTIVE-DESTINATION-APPROVAL01 PHASE 2:
	// Single-slot evidence carrier for the editor / apply_patch target-aware
	// ASK path. Set by `handleEditorOrApplyPatchApproval` when the verdict
	// is ASK; read by the manual-ask publication path below to thread the
	// decision into the `pendingToolApprovalMessage` record. Cleared at
	// every approval resolution to prevent bleed-across.
	private lastEditorOrApplyPatchDecision: { kind: "allow" | "ask" | "deny"; reason: string; source: string } | null = null

	constructor(private readonly options: SdkInteractionCoordinatorOptions) {}

	async handleConsecutiveMistakeLimitReached(context: ConsecutiveMistakeLimitContext): Promise<MistakeLimitDecision> {
		const detail = context.details?.trim()
		const latest = detail ? `${context.reason}: ${detail}` : `${context.reason} at iteration ${context.iteration}`
		const askMessage: ClineMessage = {
			ts: this.nextMessageTs(),
			type: "ask",
			ask: "mistake_limit_reached",
			// Neutral wording — see ACT-CLINEMM-MODEL-QUALITY-WARNING-NONBLOCKING01.
			text: buildMistakeLimitAdvisoryText({
				consecutiveMistakes: context.consecutiveMistakes,
				maxConsecutiveMistakes: context.maxConsecutiveMistakes,
				reason: context.reason,
				latest,
			}),
			partial: false,
		}

		this.options.messages.appendAndEmit([askMessage], {
			type: "status",
			payload: { sessionId: this.options.getSessionId(), status: "running" },
		})
		// Advisory is a follow-up for the user to weigh in, not a hard error.
		// `awaiting_followup` puts the input enabled and keeps the session
		// resumable (cf. buttonConfig.buttonsForPhase "awaiting_followup").
		this.options.setTurnPhase?.("awaiting_followup", askMessage.ts, "interaction-handle-mistake-limit")
		await this.options.postStateToWebview()

		return new Promise<MistakeLimitDecision>((resolve) => {
			this.pendingMistakeLimitResolve = resolve
		})
	}

	async handleRequestToolApproval(request: ToolApprovalRequest): Promise<{
		approved: boolean
		reason?: string
		decision?: { kind: "allow" | "ask" | "deny"; reason: string; source: string }
		executionPlan?: CommandExecutionPlan
		/**
		 * ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01:
		 * Executor-side Seatbelt obligation. When `true`, the runtime
		 * stamps this into `AgentToolContext.mandatorySeatbeltExecution`
		 * before invoking the tool executor.
		 */
		mandatorySeatbeltExecution?: boolean
		/**
		 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3 (W1 RP-06 residual):
		 * synchronous admission guard (owner session+epoch liveness composed
		 * with the bound-ALL scope guard) for the automatic ALLOW path. The
		 * runtime invokes it immediately before the executor; false ⇒ fail
		 * closed (`host_policy_denied`), never invoke the executor.
		 */
		admissionRevalidation?: () => boolean
		/** ACT-CLINEMM-ALM-01-C2 (W1b): receiving-seam Learn binding. */
		learnReceivingBinding?: {
			authorizedCapabilityDigest: string
			revalidate: () => boolean
		}
	}> {
		// ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-LIVE-CAPTURE01
		// CORRECTION01 — request-scoped capture context. AsyncLocalStorage
		// propagates correlationId + commandDigest to every code point
		// that fires inside the async callback chain, so C2_3/C4/C5/C6/C7
		// automatically inherit the request identity set by C0.
		const correlationId = newV2CorrelationId()
		const commandDigest = v2CommandDigest(request.input)
		const isCommand = isCommandTool(request.toolName)
		// C0 — heartbeat at the EARLIEST observable entry point before any
		// branching. If an approval card appears but this heartbeat is
		// missing, the instrumented callback was never reached (C0).
		emitV2Capture({
			codePoint: "approval.entry.v2",
			correlationId,
			commandDigest,
			data: {
				toolName: request.toolName,
				isCommand,
			},
		})
		try {
			// ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-LIVE-CAPTURE01
			// CORRECTION01 — wrap the request body in the AsyncLocalStorage
			// context so downstream emitters inherit the correlation pair.
			return await withV2CaptureContext({ correlationId, commandDigest }, () => this.runRequestToolApproval(request))
		} finally {
			// T — terminal record, exactly once per request. Emitted at every
			// return path so the trace is always paired.
			emitV2Capture({
				codePoint: "approval.terminal.v2",
				correlationId,
				commandDigest,
			})
		}
	}

	private async runRequestToolApproval(request: ToolApprovalRequest): Promise<{
		approved: boolean
		reason?: string
		decision?: { kind: "allow" | "ask" | "deny"; reason: string; source: string }
		executionPlan?: CommandExecutionPlan
		/**
		 * ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01:
		 * Executor-side Seatbelt obligation (see handleRequestToolApproval).
		 */
		mandatorySeatbeltExecution?: boolean
		/**
		 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3 (W1 RP-06 residual):
		 * synchronous admission guard (owner session+epoch liveness composed
		 * with the bound-ALL scope guard) for the automatic ALLOW path. The
		 * runtime invokes it immediately before the executor; false ⇒ fail
		 * closed (`host_policy_denied`), never invoke the executor.
		 */
		admissionRevalidation?: () => boolean
		/** ACT-CLINEMM-ALM-01-C2 (W1b): receiving-seam Learn binding. */
		learnReceivingBinding?: {
			authorizedCapabilityDigest: string
			revalidate: () => boolean
		}
	}> {
		// ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2 (L4): capture the approval OWNER at
		// entry (before any await below, e.g. the async `onToolApprovalAsk`
		// preview) so an occurrence identity can never be minted for a
		// different owner that became active while the approval was prepared.
		const approvalOwnerSessionId = this.options.getSessionId()
		const approvalOwnerEpoch = this.getMinter().epoch
		// ACT-CLINEMM-ALM-03-C4 (W1.A): capture the request-owned Learn selection
		// fact at entry (before any await). An occurrence that BEGINS selected
		// must refuse stale even if the operator later turns Learn OFF — never
		// an ordinary ASK fallback.
		const learnSelectionAtEntry = readLearnPublicationSelectionFact(this.options.isLearnSelected)
		// CORRECTION04 TOCTOU fix: evaluate authority AND constraints in ONE call.
		// Call the atomic evaluator ONLY for command tools. Non-command tools
		// use the standard ToolPolicy.autoApprove semantics unchanged.
		const isCommand = isCommandTool(request.toolName)

		// ACT-CLINEMM-COMMAND-SAFETY-REFORMULATION01:
		// Consume the one-shot reformulation slot BEFORE evaluating, when this
		// proposal belongs to the same (agentId, conversationId) as the slot's
		// arming turn. The next proposal receives ordinary policy regardless of
		// whether it itself is reformulatable — the slot is one-shot per
		// causally-connected rejection continuation.
		//
		// `reformulationBlockedForThisCall` short-circuits the reformulation
		// branch below so a consumed slot cannot immediately re-arm on the
		// very next proposal. The block is scoped to this single call; the
		// proposal AFTER that is free to reformulate again if it qualifies.
		let reformulationBlockedForThisCall = false
		if (
			isCommand &&
			this.pendingReformulationSlot &&
			this.pendingReformulationSlot.agentId === request.agentId &&
			this.pendingReformulationSlot.conversationId === request.conversationId
		) {
			this.pendingReformulationSlot = undefined
			reformulationBlockedForThisCall = true
			Logger.log(`[SdkController] Reformulation slot consumed for tool=${request.toolName}`)
		}

		const commandEval = isCommand ? await this.options.evaluateCommandToolApproval?.(request) : undefined

		if (commandEval !== undefined) {
			// ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W2): the occurrence's owner
			// identity captured at entry must still be the live owner after the
			// async authority evaluation (path-authority + parser-helper
			// awaits). A terminal cancellation raises the epoch fence
			// (frozen model SwitchIdentity) and an owner switch moves the
			// session id: either makes this occurrence INACTIVE
			// (IsActive / AA08_SwitchIdentityBlocksStalePending /
			// AA08_PreDispatchRevokeBlocks). Consuming the stale decision would
			// dispatch under an owner identity that no longer owns it.
			const ownerUnchangedAfterEvaluation =
				this.options.getSessionId() === approvalOwnerSessionId && this.getMinter().epoch === approvalOwnerEpoch
			if (!ownerUnchangedAfterEvaluation) {
				Logger.warn(
					`[SdkController] Owner identity changed while the approval authority was being evaluated (entry session=${approvalOwnerSessionId} epoch=${approvalOwnerEpoch}, now=${this.options.getSessionId()} epoch=${this.getMinter().epoch}); refusing stale decision`,
				)
				return {
					approved: false,
					reason: "The task changed while the approval was being evaluated; the operation did not happen.",
				}
			}
			// Command tool: use canonical lattice result.
			// CORRECTION04 DENY preservation: if the canonical evaluator
			// returned DENY, do NOT open an overridable approval UI.
			if (commandEval.decision?.kind === "deny") {
				Logger.log(`[SdkController] Hard DENY for tool=${request.toolName}; no approval UI`)
				return { approved: false, reason: commandEval.decision.reason }
			}
			// ACT-CLINEMM-ALM-01-C1 (W2): capability-bound Learn admission,
			// composed at the FINAL host decision boundary BEFORE one-shot
			// reformulation and approval-card publication. The SHADOW verdict
			// (`commandEval.decision`) is preserved verbatim and never
			// rewritten; the mandatory containment obligation travels with the
			// admission independently of the shadow ASK's decision source. The
			// admission guard composes owner session+epoch liveness with the
			// bound consent/envelope revalidation, so revocation, ABA or a
			// capability change after an await fails closed at the receiver.
			if (commandEval.learnAdmission?.admitted === true && commandEval.approved) {
				const learnAdmissionRevalidation = commandEval.admissionRevalidation
					? () =>
							this.options.getSessionId() === approvalOwnerSessionId &&
							this.getMinter().epoch === approvalOwnerEpoch &&
							commandEval.admissionRevalidation!()
					: undefined
				// ACT-CLINEMM-ALM-01-C2 (W1b): carry the narrow host-owned exact
				// Learn admission binding to the ACTUAL receiving seam. The
				// owner/epoch fence is composed HERE so the receiving guard sees
				// the same owner-epoch-qualified liveness the coordinator does.
				const sourceBinding = commandEval.learnReceivingBinding
				const learnReceivingBinding =
					sourceBinding !== undefined && learnAdmissionRevalidation !== undefined
						? {
								authorizedCapabilityDigest: sourceBinding.authorizedCapabilityDigest,
								revalidate: () => learnAdmissionRevalidation(),
							}
						: undefined
				Logger.log(
					`[SdkController] Learn-admitted discretionary ASK for tool=${request.toolName} (occurrence=${commandEval.learnAdmission.occurrenceId}); shadow verdict preserved`,
				)
				return {
					approved: true,
					decision: commandEval.decision,
					executionPlan: commandEval.executionPlan,
					mandatorySeatbeltExecution: commandEval.mandatorySeatbeltExecution,
					admissionRevalidation: learnAdmissionRevalidation,
					learnReceivingBinding,
				}
			}

			// ACT-CLINEMM-COMMAND-SAFETY-REFORMULATION01:
			// Reformulation short-circuit. The reformulation classifier
			// (from `@cline/core/runtime/command-policy`) returns a
			// non-null prose reason only when:
			//   1. canonical decision.kind === "ask"
			//   2. canonical decision.source === "host_mode_safe_only_fallthrough"
			//   3. hostAuthorization.mode === "safe-only" (from the actual
			//      evaluated authorization, NOT an assumed UI / config state)
			//   4. containsUnquotedShellPattern(rawInput) === true
			//
			// On a match we short-circuit with `{ approved: false, reason }`
			// (identical in shape to the DENY short-circuit above) WITHOUT
			// opening the approval UI, AND we arm a one-shot slot keyed by
			// (agentId, conversationId) that the NEXT command-tool proposal
			// in the same conversation will consume BEFORE evaluating.
			//
			// `reformulationBlockedForThisCall` (set when this call has just
			// consumed a slot) gates the branch so the next proposal receives
			// ordinary policy even if its own content would also qualify.
			//
			// Slot consumption is handled at the top of this method.
			if (!reformulationBlockedForThisCall && commandEval.decision?.kind === "ask" && commandEval.hostAuthorization) {
				// Narrow `decision` to the discriminant shape the
				// reformulation classifier expects. `kind === "ask"`
				// does not auto-narrow `source` from `string` to the
				// discriminated union, so we construct a fresh
				// CommandDecision that the classifier can consume
				// type-safely. We carry the runtime evidence by
				// re-asserting `source` (it IS one of the union
				// members; the production wiring guarantees this).
				const decisionForClassifier = {
					kind: "ask" as const,
					reason: commandEval.decision.reason,
					source: commandEval.decision.source as Parameters<typeof isReformulatable>[0]["source"],
				}
				const reason = isReformulatable(decisionForClassifier, request.input, commandEval.hostAuthorization)
				if (reason !== null) {
					Logger.log(`[SdkController] Reformulation short-circuit for tool=${request.toolName}`)
					emitV2Capture({
						codePoint: "commandSafety.reformulation.v1",
						data: {
							reasonCode: REFORMULATION_REASON_CODE,
							attempt: 1,
							maxAttempts: 1,
						},
					})
					this.pendingReformulationSlot = {
						agentId: request.agentId,
						conversationId: request.conversationId,
						reasonCode: REFORMULATION_REASON_CODE,
					}
					return { approved: false, reason }
				}
			}
			// ACT-CLINEMM-AA-05-15-FACTORY-INSPECTION-UX-REPAIR-01:
			// Bounded reformulation delivery for the AVOIDABLE opaque-composition
			// class. Same one-shot, no-approval-card delivery contract as
			// COMMAND-SAFETY-REFORMULATION01 above, driven ONLY by structured
			// inputs (decision kind/source, the evaluated hostAuthorization mode
			// and the structured refusal classification) — never by raw command
			// text.
			//
			// CONSERVATION: this confers NO authority. The raw composed request is
			// still never executed, and the reformulated work stays governed by
			// the incumbent consent gates (`readFiles` for the read class, the
			// canonical lattice for commands). A genuinely new access
			// (`path-authority-unbound`) or an unresolvable cause
			// (`indeterminate-unknown`) is NOT eligible, so the approval card —
			// the required consent — is still published for it.
			if (!reformulationBlockedForThisCall && commandEval.decision?.kind === "ask" && commandEval.hostAuthorization) {
				const compositionReason = isCompositionReformulatable(
					{
						kind: "ask" as const,
						reason: commandEval.decision.reason,
						source: commandEval.decision.source as Parameters<typeof isReformulatable>[0]["source"],
						...(commandEval.decision.refusalClasses === undefined
							? {}
							: { refusalClasses: commandEval.decision.refusalClasses }),
					},
					commandEval.hostAuthorization,
				)
				if (compositionReason !== null) {
					Logger.log(`[SdkController] Composition reformulation short-circuit for tool=${request.toolName}`)
					emitV2Capture({
						codePoint: "commandSafety.reformulation.v1",
						data: {
							reasonCode: COMPOSITION_REFORMULATION_REASON_CODE,
							attempt: 1,
							maxAttempts: 1,
						},
					})
					this.pendingReformulationSlot = {
						agentId: request.agentId,
						conversationId: request.conversationId,
						reasonCode: COMPOSITION_REFORMULATION_REASON_CODE,
					}
					return { approved: false, reason: compositionReason }
				}
			}
			if (commandEval.approved) {
				Logger.log(`[SdkController] Auto-approving tool execution: tool=${request.toolName}`)
				// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01:
				// Decision-boundary probe for the non-command ALLOW path that
				// flows through the atomic command evaluator. The probe fires
				// BEFORE the return so the discriminator captures the ALLOW
				// decision (without it, this ALLOW was invisible to the
				// editor-tool ACT's CASE B/C analysis).
				if (!isCommand) {
					emitNonCommandDecisionProbe({
						request,
						approved: true,
						decisionKind: "allow",
						decisionReason: commandEval.decision?.reason,
						decisionSource: commandEval.decision?.source,
					})
				}
				// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3 (W1 RP-06 residual):
				// compose the owner session+epoch liveness (terminal owner/epoch
				// fence — frozen model SwitchIdentity) with the bound-ALL scope
				// guard (loss / ABA detection). Only the automatic ALLOW path
				// carries this guard; hard DENY / manual admission / independent
				// user pending / ASK are unchanged.
				const admissionRevalidation = commandEval.admissionRevalidation
					? () =>
							this.options.getSessionId() === approvalOwnerSessionId &&
							this.getMinter().epoch === approvalOwnerEpoch &&
							commandEval.admissionRevalidation!()
					: undefined
				return {
					approved: true,
					decision: commandEval.decision,
					executionPlan: commandEval.executionPlan,
					mandatorySeatbeltExecution: commandEval.mandatorySeatbeltExecution,
					admissionRevalidation,
				}
			}
			// ASK: fall through to open approval UI.
		} else {
			// No atomic evaluator (or non-command tool): use legacy behavior.
			if (isCommand) {
				// Command tool with no atomic evaluator: honor SDK policy
				// `autoApprove` short-circuit and host shouldAutoApproveTool
				// (which the host wires to the canonical command policy
				// lattice when no atomic evaluator is provided).
				if (request.policy.autoApprove === true || this.options.shouldAutoApproveTool?.(request) === true) {
					Logger.log(`[SdkController] Auto-approving tool execution: tool=${request.toolName}`)
					return { approved: true }
				}
			} else {
				// Non-command tool: route through the target-aware composition
				// for the CURRENT INCLUDED SURFACE (`editor` + `apply_patch`).
				// Every other tool (read/browser/MCP/legacy edit names) keeps
				// the legacy boolean short-circuit behavior unchanged.
				if (request.toolName === "editor" || request.toolName === "apply_patch") {
					// CORRECTION01 (factory review `HALT_MULTI_TARGET_FAIL_CLOSED_BYPASS`):
					// For the CURRENT INCLUDED SURFACE (`editor` + `apply_patch`),
					// the target-aware composition is MANDATORY. The legacy
					// boolean short-circuit is NEVER consulted as a fallback for
					// these tool names — that was the load-bearing defect this
					// ACT exists to eliminate. If `getCwd` or
					// `getAutoApprovalSettings` is missing, we ASK (fail closed)
					// with an explicit "missing target-aware authority" reason.
					const editorResult = await this.handleEditorOrApplyPatchApproval(request)
					if (editorResult.approved) {
						// ALLOW: short-circuit the rest of the legacy path.
						return editorResult
					}
					if (editorResult.refused) {
						// ACT-CLINEMM-EDITOR-WRITE-SCOPE-AUTHORITY-01: a scope
						// REFUSAL returns immediately with NO approval card. It is
						// not an ask that Allow all can satisfy.
						return {
							approved: false,
							reason: editorResult.reason,
							decision: editorResult.decision,
						}
					}
					// ASK: fall through to the manual approval-UI publication
					// path below. We stash the decision evidence in a member
					// variable so the publish path can carry it through to
					// the `pendingToolApprovalMessage` record.
					this.lastEditorOrApplyPatchDecision = editorResult.decision ?? null
				} else if (request.policy.autoApprove === true || this.options.shouldAutoApproveTool?.(request) === true) {
					Logger.log(`[SdkController] Auto-approving tool execution: tool=${request.toolName}`)
					// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01:
					// Decision-boundary probe for the legacy non-command ALLOW
					// path. Mirrors the atomic-evaluator ALLOW probe above; both
					// fire BEFORE the return so the editor-tool ACT can correlate
					// "ALLOW returned" with the same conversationId + toolName it
					// sees in the (optional) `ui-published.v1` record downstream.
					emitNonCommandDecisionProbe({
						request,
						approved: true,
						decisionKind: "allow",
						decisionReason: "policy-or-shouldAutoApprove",
						decisionSource: request.policy.autoApprove === true ? "sdk-policy" : "host-callback",
					})
					return { approved: true }
				}
			}
		}

		// ACT-CLINEMM-ALM-03-C3 (W3): PUBLICATION CLOSURE. A SELECTED-Learn
		// occurrence may never reach the card publisher, the pending resolver
		// or the approval-wait scheduler. Command tools were already decided
		// above (the compiled Elm cutover admitted them or refused them, and
		// an ordinary ALLOW/DENY returned before this point). Every remaining
		// route that would publish a card is refused NON-INTERACTIVELY when
		// Learn is selected — or when the selection fact is unknown, which is
		// never "conclusively OFF". Conclusive OFF (and the legacy absence of
		// the fact) conserves the ordinary card unchanged.
		const learnSelectionForPublication = readLearnPublicationSelectionFact(this.options.isLearnSelected)
		const publicationRefusalReason = learnSelectionRefusalReason(learnSelectionAtEntry, learnSelectionForPublication)
		if (publicationRefusalReason !== undefined) {
			Logger.log(
				`[SdkController] Learn publication closure: refusing to publish an approval card for tool=${request.toolName} (entry=${learnSelectionAtEntry}, current=${learnSelectionForPublication})`,
			)
			return {
				approved: false,
				reason: publicationRefusalReason,
			}
		}

		// ACT-CLINEMM-APPROVAL-SPECIMEN-CAPTURE-TOOL02-CORRECTION01
		// Card-publication seam probes — default-off, never throw.
		// `branch` fires unconditionally on entry to the manual-ask code path;
		// `published` fires only after the ask message was actually emitted to
		// the webview. An auto-approved/bypass request returns from one of the
		// earlier `return { approved: true, ... }` exits and never reaches
		// either probe, which is the contract the matching test pins.
		emitV2Capture({
			codePoint: "approval.ui.branch.v2",
			scope: "request",
			data: {
				toolName: request.toolName,
				toolCallId: request.toolCallId,
			},
		})

		// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01:
		// P probe — `approval.noncommand.result.v1`. Gates on the
		// effective diagnostic profile (not on the bare
		// `process.env`): public installs NEVER fire this code
		// point even if `CLINEMM_DIAG_APPROVAL_PUBLICATION_V2=1`
		// is exported (the identity resolver is the sole gate).
		// The gate returns false in public (fail-closed) and true
		// in dogfood by default unless explicitly overridden down.
		// This code point fires ONLY at the ASK fall-through
		// (after `branch`); the matching `decision.v1` probe at
		// every return boundary (ALLOW + ASK) is the load-bearing
		// CASE B/C discriminator (see ACT-CLINEMM-EDITOR-TOOL-
		// APPROVAL-FRICTION-RECON01).
		if (!isCommand) {
			const pProfileAsk = resolveEffectiveDiagnosticKnobs(
				process.env,
				isDogfoodRuntime(process.env),
				resolveCapturePathForProfileEffective(process.env),
			)
			if (pProfileAsk.p) {
				// Decision-boundary probe for the ASK fall-through. Fires
				// BEFORE the result.v1 emit so a single correlationId
				// surfaces both the decision (kind=ask) and the result
				// (`approvalResult: "ask"`); the editor-tool ACT correlates
				// them via the AsyncLocalStorage context. `commandEval` is
				// `undefined` here for non-command tools (the atomic
				// command evaluator only runs for `isCommand === true`),
				// so the reason/source fields default to `undefined`; the
				// downstream `result.v1` and `ui-published.v1` records
				// still carry the conversationId + toolName + correlationId
				// for cross-record joining.
				emitNonCommandDecisionProbe({
					request,
					approved: false,
					decisionKind: "ask",
					decisionReason: commandEval?.decision?.reason,
					decisionSource: commandEval?.decision?.source,
				})
				emitV2Capture({
					codePoint: "approval.noncommand.result.v1",
					scope: "request",
					data: {
						conversationId: request.conversationId,
						toolName: request.toolName,
						isCommand: false,
						approvalResult: "ask",
					},
				})
			}
		}

		// Open the edit diff preview before the Approve/Reject buttons render. This is the only
		// pre-execution point where the adapter has the full tool input (the SDK emits the
		// tool's content events only after approval resolves).
		try {
			await this.options.onToolApprovalAsk?.(request)
		} catch (error) {
			Logger.warn(`[SdkController] onToolApprovalAsk failed; showing plain approval ask: ${error}`)
		}

		// ACT-CLINEMM-ALM-03-C4 (W1.A / A2): revalidate the Learn selection fact
		// AFTER the async preview await and BEFORE any card publication or
		// pending commit. A selection that became Learn (or unknown) while the
		// preview was held must never publish a new card, mint a pending
		// occurrence or dispatch. The closure at entry (above) already refused
		// the pre-await case; this closes the post-await window.
		const learnSelectionAfterAwait = readLearnPublicationSelectionFact(this.options.isLearnSelected)
		const afterAwaitRefusalReason = learnSelectionRefusalReason(learnSelectionAtEntry, learnSelectionAfterAwait)
		if (afterAwaitRefusalReason !== undefined) {
			Logger.log(
				`[SdkController] Learn selection changed during preview await; refusing to publish (tool=${request.toolName}, entry=${learnSelectionAtEntry}, current=${learnSelectionAfterAwait})`,
			)
			return {
				approved: false,
				reason: afterAwaitRefusalReason,
			}
		}

		// ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2 (L4): the owner captured at entry
		// must still be the live owner after the async preparation. A rebind
		// that interleaved with the await must not let this stale approval mint
		// or publish an actionable identity for the new owner.
		const approveOwnerUnchanged =
			this.options.getSessionId() === approvalOwnerSessionId && this.getMinter().epoch === approvalOwnerEpoch
		if (!approveOwnerUnchanged) {
			Logger.warn(
				`[SdkController] Approval owner changed while the approval was being prepared (entry session=${approvalOwnerSessionId}, now=${this.options.getSessionId()}); refusing to publish stale approval`,
			)
			return {
				approved: false,
				reason: "The task changed while the approval was being prepared; the operation did not happen.",
			}
		}

		const toolAskMessageTs = this.nextMessageTs()
		const approvalRequestId = mintApprovalRequestId({
			sessionId: approvalOwnerSessionId,
			epoch: approvalOwnerEpoch,
			messageTs: toolAskMessageTs,
			toolCallId: request.toolCallId,
		})
		const toolAskMessage: ClineMessage = {
			...buildToolApprovalAskMessage(request.toolName, request.input, toolAskMessageTs),
			approvalRequestId,
		}

		this.options.messages.appendAndEmit([toolAskMessage], {
			type: "status",
			payload: { sessionId: this.options.getSessionId(), status: "running" },
		})
		emitV2Capture({
			codePoint: "approval.ui.published.v2",
			scope: "request",
			data: {
				toolName: request.toolName,
				toolCallId: request.toolCallId,
				messageTs: toolAskMessage.ts,
			},
		})
		// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01:
		// P probe (noncommand pair). Fires alongside the existing
		// `approval.ui.published.v2` only when (a) the tool is
		// non-command AND (b) the effective diagnostic profile's
		// `p` knob is ON. The two code points together let
		// `...EDITOR-TOOL-APPROVAL-FRICTION-RECON01` distinguish:
		//   CASE A: `result`+`ui-published` both fire (full
		//           approval UI round-trip — the
		//           ALREADY-RESOLVED auto-approve path).
		//   CASE B: `result` fires, `ui-published` does NOT
		//           (ask resolved without the card being
		//           published — e.g. a synchronous policy
		//           override).
		//   CASE C: `result`+`ui-published` both fire and
		//           the user REJECTS the card (the
		//           ALREADY-OPENED path).
		// The probe is gated by `isCommand === false` to keep the
		// existing command-tool capture site (`branch` /
		// `published`) authoritative for command-tool friction.
		if (!isCommand) {
			const pProfilePublished = resolveEffectiveDiagnosticKnobs(
				process.env,
				isDogfoodRuntime(process.env),
				resolveCapturePathForProfileEffective(process.env),
			)
			if (pProfilePublished.p) {
				emitV2Capture({
					codePoint: "approval.noncommand.ui-published.v1",
					scope: "request",
					data: {
						conversationId: request.conversationId,
						toolName: request.toolName,
						isCommand: false,
						publicationOccurred: true,
						messageTs: toolAskMessage.ts,
					},
				})
			}
		}
		this.options.setTurnPhase?.("awaiting_approval", toolAskMessage.ts, "interaction-handle-tool-approval")

		// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the fork's bare
		// `await this.options.postStateToWebview()` was REMOVED here.
		//
		// The fork awaited the post so the ask row was on the wire before
		// the method returned; upstream established the same guarantee by
		// installing the resolver FIRST and then posting state in a
		// fire-and-forget promise whose `.catch()` denies the approval when
		// the post fails.
		//
		// Keeping BOTH was a merge defect: the bare `await` sat BEFORE the
		// promise-based post, so a failing post REJECTED out of
		// `handleRequestToolApproval` and the `.catch()` denial path (the
		// authority that denies an approval whose ask could not be
		// displayed) was never reached. The approval promise then leaked
		// unresolved. The single authority is upstream's promise-based
		// post + `.catch()` below; the resolver is installed before it so
		// the user can answer while the post is in flight.

		// Register the resolver before posting state: the ask row reaches the webview through
		// appendAndEmit above, so the user can click Approve/Reject while the post is in flight.
		let resolveApproval!: (result: { approved: boolean; reason?: string }) => void
		const approval = new Promise<{ approved: boolean; reason?: string }>((resolve) => {
			resolveApproval = resolve
		})
		this.pendingToolApprovalResolve = resolveApproval
		this.pendingToolApprovalMessage = {
			toolCallId: request.toolCallId,
			messageTs: toolAskMessage.ts,
			toolName: request.toolName,
			approvalRequestId,
			// ACT-CLINEMM-EDITOR-EFFECTIVE-DESTINATION-APPROVAL01 PHASE 2:
			// Thread the editor/apply_patch decision evidence into the
			// pending record when present; otherwise fall back to the
			// command-tool decision carried by commandEval.
			decision: this.lastEditorOrApplyPatchDecision ?? commandEval?.decision,
			executionPlan: commandEval?.executionPlan, // CORRECTION04: plan captured atomically at entry
		}
		// Clear the carrier after consumption to prevent bleed-across.
		this.lastEditorOrApplyPatchDecision = null
		// R3: upstream also marks the awaiting_approval phase without a
		// third argument; the fork passes a structured reason.
		this.options.setTurnPhase?.("awaiting_approval", toolAskMessage.ts)
		Logger.log(`[SdkController] Awaiting tool approval: tool=${request.toolName}`)

		void Promise.resolve()
			.then(() => this.options.postStateToWebview())
			.catch((error) => {
				Logger.warn(`[SdkController] Failed to display tool approval: ${error}`)
				// The post can fail after this approval was answered and a later one is pending;
				// only deny the approval this post was made for.
				if (this.pendingToolApprovalResolve !== resolveApproval) {
					return
				}
				if (this.denyPendingToolApproval(TOOL_APPROVAL_DELIVERY_FAILED_REASON)) {
					// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the fork's turn-state
					// WRITER PROVENANCE authority requires every phase
					// transition to name its writer. Upstream's bare
					// `setTurnPhase("streaming")` left the transition
					// unattributed; the fork threads the writer id.
					this.options.setTurnPhase?.("streaming", undefined, "interaction-tool-approval-delivery-failed")
				}
			})

		return approval
	}

	/**
	 * ACT-CLINEMM-EDITOR-EFFECTIVE-DESTINATION-APPROVAL01 PHASE 2:
	 * Target-aware auto-approval for the CURRENT INCLUDED SURFACE
	 * (`editor` + `apply_patch`).
	 *
	 * Layer contract:
	 *   1. classifier (async fs I/O; realpath + containment)
	 *   2. pure policy lattice (no I/O)
	 *   3. coordinator returns ALLOW or ASK from this method.
	 *
	 * The legacy boolean short-circuit
	 * (`request.policy.autoApprove || shouldAutoApproveTool`) is REPLACED
	 * for these two tool names. Every other tool keeps its existing
	 * behavior (legacy edit-tool names retain conservation; non-edit
	 * tools unchanged).
	 *
	 * If the verdict is ALLOW, this method returns the same shape as
	 * the legacy ALLOW path (with an optional `decision` evidence record).
	 * If the verdict is ASK, this method returns `{ approved: false }`
	 * so the caller falls through to the existing ASK publication path
	 * (which emits the `tool` ask card).
	 */
	private async handleEditorOrApplyPatchApproval(request: ToolApprovalRequest): Promise<{
		approved: boolean
		reason?: string
		decision?: { kind: "allow" | "ask" | "deny"; reason: string; source: string }
		/**
		 * ACT-CLINEMM-EDITOR-WRITE-SCOPE-AUTHORITY-01: a repository-scope
		 * REFUSAL. Distinct from an approval ASK: the caller must return the
		 * refusal WITHOUT publishing an approval card. Auto-approval settings,
		 * Allow all and the tool policy flag cannot satisfy a scope refusal.
		 */
		refused?: boolean
	}> {
		// ACT-CLINEMM-EDITOR-WRITE-SCOPE-AUTHORITY-01.
		//
		// Task-repository scope is decided FIRST and independently of
		// auto-approval, the Allow all override, the legacy
		// `editFilesExternally` preference and the SDK policy flag. A scope
		// denial is a REFUSAL: it returns no approval card, so Allow all can
		// never widen it. The approval lattice below is friction only and runs
		// after scope admission.
		const scopeTaskRoot = this.options.getCwd?.()
		const scope = await evaluateEditMutationScope(request.toolName, request.input, scopeTaskRoot)
		if (!scope.admitted) {
			const reason = scope.reason ?? EDIT_SCOPE_REFUSAL_REASON
			Logger.log(
				`[SdkController] Scope REFUSAL for editor/apply_patch: tool=${request.toolName} classification=${scope.classification}`,
			)
			emitNonCommandDecisionProbe({
				request,
				approved: false,
				decisionKind: "deny",
				decisionReason: "edit-mutation-scope-refusal",
				decisionSource: scope.classification,
			})
			return {
				approved: false,
				refused: true,
				reason,
				decision: {
					kind: "deny",
					reason,
					source: "edit-mutation-scope",
				},
			}
		}

		// CORRECTION02 (factory review `HALT_TOOL_POLICY_PRECEDENCE_REGRESSION`):
		// Outermost priority is `request.policy.autoApprove === true`. When
		// the host's upstream SDK contract surfaces an explicit per-tool
		// `autoApprove=true`, that signal is authoritative — it beats the
		// edit-target safety envelope (priority 1 in the frozen precedence).
		//
		// The default ClineMM host wiring forces `autoApprove=false` for
		// `editor`/`apply_patch` at the SDK seam (see
		// `apps/vscode/src/sdk/sdk-tool-policies.ts:64`), so this branch is
		// unreachable in the standard VSCode host path. It exists so that
		// an embedded or JetBrains consumer wiring `toolPolicies` directly
		// (without `buildToolPolicies`) still gets the documented SDK
		// behavior — `autoApprove=true` => ALLOW.
		if (request.policy.autoApprove === true) {
			Logger.log(`[SdkController] Auto-approving editor/apply_patch via policy.autoApprove: tool=${request.toolName}`)
			emitNonCommandDecisionProbe({
				request,
				approved: true,
				decisionKind: "allow",
				decisionReason: "sdk-policy-autoApprove",
				decisionSource: "sdk-policy-autoApprove",
			})
			return {
				approved: true,
				decision: {
					kind: "allow",
					reason: "sdk-policy-autoApprove",
					source: "sdk-policy-autoApprove",
				},
			}
		}

		// Resolve the live workspace root via the host option. If absent,
		// fail closed: a target-aware ALLOW requires a canonical root.
		const workspaceRoot = this.options.getCwd?.()
		if (!workspaceRoot) {
			return {
				approved: false,
				reason: "editor: workspace root unavailable; cannot classify target",
			}
		}

		// Read the live AutoApproveBar settings. The host wires
		// `getAutoApprovalSettings` to the canonical StateManager snapshot.
		// If the option is absent we fail closed as well (no toggle snapshot).
		const settings = this.options.getAutoApprovalSettings?.()
		if (!settings) {
			return {
				approved: false,
				reason: "editor: auto-approval settings unavailable; cannot classify target",
			}
		}

		const evaluation = await evaluateEditAutoApprovalForRequest(request.toolName, request.input, workspaceRoot, settings)

		if (evaluation.decision.kind === "allow") {
			Logger.log(
				`[SdkController] Auto-approving editor/apply_patch: tool=${request.toolName} classification=${evaluation.classification}`,
			)
			emitNonCommandDecisionProbe({
				request,
				approved: true,
				decisionKind: "allow",
				decisionReason: "edit-effective-destination-policy",
				decisionSource: evaluation.classification,
			})
			return {
				approved: true,
				decision: {
					kind: "allow",
					reason: "edit-effective-destination-policy",
					source: evaluation.classification,
				},
			}
		}

		// ASK: fall through to the existing approval-UI publication.
		// Carry the decision evidence so the pendingToolApprovalMessage
		// record at the manual-ask publication path receives it (it
		// previously received `null` because this method only attached
		// `decision` on the ALLOW branch; see CORRECTION02).
		Logger.log(`[SdkController] ASK editor/apply_patch: tool=${request.toolName} reason=${evaluation.decision.reason}`)
		return {
			approved: false,
			reason: evaluation.decision.reason,
			decision: {
				kind: "ask",
				reason: evaluation.decision.reason,
				source: evaluation.classification,
			},
		}
	}

	/**
	 * Present an ask_question prompt and await the user's answer.
	 *
	 * Upstream's shape (a promise that can also REJECT) is preserved: the
	 * resolver is installed BEFORE the ask is emitted so a response or task
	 * teardown can settle it even while the full webview state is still being
	 * built. The fork's `setTurnPhase` call additionally threads the
	 * structured reason (`interaction-handle-ask-question`) that the fork's
	 * turn-phase authority requires.
	 *
	 * ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the fork's awaited
	 * `postStateToWebview()` was removed — an `await` inside this async
	 * function kept the CALLER's promise suspended for the whole post
	 * duration (so a teardown-settled ask was not observable until the
	 * post completed) and let a failing post reject before the
	 * `.catch()` that owns the rejection was installed. The
	 * resolver-first installation already provides the ordering the
	 * fork's await was reaching for.
	 */
	async handleAskQuestion(question: string, options: string[], _context: unknown): Promise<AskQuestionAnswer> {
		const askData: ClineAskQuestion = {
			question,
			options: options?.length ? options : undefined,
		}
		const askMessage: ClineMessage = {
			ts: this.nextMessageTs(),
			type: "ask",
			ask: "followup",
			text: JSON.stringify(askData),
			partial: false,
		}

		// Install before emitting the ask so responses and task teardown can settle it
		// even while the full webview state is still being built.
		let resolveAnswer!: (answer: AskQuestionAnswer) => void
		let rejectAnswer!: (reason: unknown) => void
		const answer = new Promise<AskQuestionAnswer>((resolve, reject) => {
			resolveAnswer = resolve
			rejectAnswer = reject
		})
		this.pendingAskResolve = resolveAnswer
		// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the turn phase is set BEFORE
		// the ask is emitted (upstream's ordering; the fork emitted first).
		//
		// The fork's order created a race: `appendAndEmit` synchronously
		// notifies the session-event subscribers, and a subscriber that
		// answers the ask (the "accepts an ask_question response as soon as
		// the ask is emitted" contract) resolves the pending ask BEFORE the
		// `awaiting_followup` transition had been recorded. The phase then
		// landed AFTER the `streaming` transition that the answer produced,
		// leaving the turn stuck in `awaiting_followup` with the answer
		// already consumed.
		//
		// Setting the phase first makes the transition order total:
		// `awaiting_followup` (with the fork's writer id) always precedes
		// the `streaming` transition produced by the answer.
		this.options.setTurnPhase?.("awaiting_followup", askMessage.ts, "interaction-handle-ask-question")

		this.options.messages.appendAndEmit([askMessage], {
			type: "status",
			payload: { sessionId: this.options.getSessionId(), status: "running" },
		})
		// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the fork's AWAITED
		// `postStateToWebview()` was REMOVED here.
		//
		// The fork's intent was "the ask row reaches the webview before
		// the caller observes the pending ask". The AWAIT did not
		// achieve that and broke two load-bearing invariants:
		//
		//  1. `handleAskQuestion` is an ASYNC function, so an `await`
		//     inside it keeps the function's OWN returned promise
		//     suspended. The inner `answer` promise could be settled by
		//     `clearPending` (session teardown) while the post was still
		//     in flight, but the CALLER could not observe that
		//     settlement until the post completed — so a cancelled task
		//     stayed suspended for the whole post duration.
		//  2. A FAILING post rejected out of `handleAskQuestion`
		//     before the `.catch()` below (the authority that REJECTS
		//     the ask when it could not be displayed) was installed, and
		//     the ask promise leaked unresolved.
		//
		// Upstream's fire-and-forget post already provides the ordering
		// guarantee the fork wanted: the resolver is installed BEFORE
		// the post is issued (see above), so a response or task teardown
		// can settle the ask even while the webview state is still being
		// built.
		void Promise.resolve()
			.then(() => this.options.postStateToWebview())
			.catch((error) => {
				Logger.warn(`[SdkController] Failed to display question: ${error}`)
				// A cleared/answered ask may already have been replaced by a new one.
				if (this.pendingAskResolve !== resolveAnswer) {
					return
				}
				this.pendingAskResolve = undefined
				// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: thread the fork's
				// turn-state writer id (upstream's bare `setTurnPhase`
				// left the transition unattributed).
				this.options.setTurnPhase?.("streaming", undefined, "interaction-ask-question-delivery-failed")
				rejectAnswer(error)
			})

		return answer
	}

	resolvePendingToolApproval(
		prompt: string | undefined,
		responseType: ClineAskResponse | undefined,
		images?: string[],
		files?: string[],
		approvalRequestId?: string,
	): boolean {
		if (!this.pendingToolApprovalResolve) {
			return false
		}

		const resolve = this.pendingToolApprovalResolve
		const pendingMessage = this.pendingToolApprovalMessage

		if (responseType === "messageResponse") {
			Logger.log("[SdkController] Leaving pending tool approval open and routing user message as queued follow-up")
			this.options.setTurnPhase?.(
				"awaiting_approval",
				pendingMessage?.messageTs,
				"interaction-resolve-tool-approval-message-response",
			)
			// The approval remains pending. The chat message still needs normal follow-up routing.
			return false
		}

		// ACT-CLINEMM-ALM-03-C3 (W3): OFF→ON INVALIDATION BEFORE ACTIVE
		// ACKNOWLEDGMENT. A card published while Learn was OFF is a STALE
		// occurrence the moment the operator selects Learn (or the selection
		// fact becomes unknown — never "conclusively OFF"). It is settled as a
		// REFUSAL through the incumbent denial path before the active
		// acknowledgment can be read as an approval: no automatic human
		// approval, no silent approval, no delayed republish.
		const learnSelectionAtAck = readLearnPublicationSelectionFact(this.options.isLearnSelected)
		if (learnSelectionAtAck !== "off") {
			Logger.log(
				`[SdkController] Learn OFF→ON invalidation: settling a pending card as a refusal (selection=${learnSelectionAtAck}, pendingToolCallId=${pendingMessage?.toolCallId ?? "<none>"})`,
			)
			this.denyPendingToolApproval("learn_selected_pending_superseded")
			return true
		}

		// ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1 — OCCURRENCE-BOUND CONSUME.
		//
		// A YES/NO decision settles the LIVE pending occurrence ONLY when the
		// immutable origin identity the emitter captured matches this pending
		// owner. Missing, malformed, foreign, or stale identity is refused as a
		// no-op: the live pending slot is NOT consumed, replaced, revived or
		// cancelled, and the refusal is consumed (returned handled) so the
		// response cannot leak into generic follow-up routing or be promoted to
		// a fresh affirmative. Validation and settlement are one synchronous
		// transition (no await between them).
		const pendingIdentity = pendingMessage?.approvalRequestId
		if (!approvalRequestIdentityMatches(pendingIdentity, approvalRequestId)) {
			Logger.warn(
				`[SdkController] Refusing unbound/stale tool approval response (responseType=${responseType}, pendingToolCallId=${pendingMessage?.toolCallId ?? "<none>"}); pending approval left untouched`,
			)
			this.options.setTurnPhase?.(
				"awaiting_approval",
				pendingMessage?.messageTs,
				"interaction-resolve-tool-approval-message-response",
			)
			return true
		}

		this.pendingToolApprovalResolve = undefined
		this.pendingToolApprovalMessage = undefined

		const approved = responseType === "yesButtonClicked"
		Logger.log(`[SdkController] Resolving pending tool approval: approved=${approved} (responseType=${responseType})`)
		if (approved && pendingMessage) {
			this.options.recordApprovedToolMessage?.(pendingMessage.toolCallId, pendingMessage.messageTs)
		}

		// Approved or rejected by approval controls, the agent resumes its turn and returns to streaming.
		// On rejection the agent receives the denial and continues; the SDK drives the next phase.
		this.options.setTurnPhase?.("streaming", undefined, "interaction-resolve-tool-approval-yes-no")
		// The reason must state the operation did NOT happen (for edits: the file is
		// unchanged) — raw feedback alone reads like iteration on an applied change.
		const denialReason = buildToolApprovalDenialReason(pendingMessage?.toolName, prompt)
		if (!approved && (prompt?.trim() || images?.length || files?.length)) {
			const userMessage: ClineMessage = {
				ts: this.nextMessageTs(),
				type: "say",
				say: "user_feedback",
				text: prompt ?? "",
				images,
				files,
				partial: false,
			}
			this.options.messages.appendAndEmit([userMessage], {
				type: "status",
				payload: { sessionId: this.options.getSessionId(), status: "running" },
			})
		}
		if (!approved && pendingMessage) {
			this.options.recordDeniedToolApproval?.(pendingMessage.toolCallId, pendingMessage.toolName, denialReason)
		}
		// CORRECTION04: re-emit the atomic plan from entry on user YES.
		resolve({
			approved,
			...(approved ? { executionPlan: pendingMessage?.executionPlan } : { reason: denialReason }),
		})
		return true
	}

	resolvePendingAskQuestion(prompt: string | undefined, images?: string[], files?: string[]): boolean {
		if (!this.pendingAskResolve) {
			return false
		}

		const resolve = this.pendingAskResolve
		this.pendingAskResolve = undefined
		const responseText = prompt ?? ""
		const hasAttachments = !!(images?.length || files?.length)
		Logger.log(`[SdkController] Resolving pending ask_question with: "${responseText.substring(0, 80)}"`)

		if (responseText || hasAttachments) {
			const userMessage: ClineMessage = {
				ts: this.nextMessageTs(),
				type: "say",
				say: "user_feedback",
				text: responseText,
				images,
				files,
				partial: false,
			}
			this.options.messages.appendAndEmit([userMessage], {
				type: "status",
				payload: { sessionId: this.options.getSessionId(), status: "running" },
			})
		}

		// User answered the follow-up — the agent resumes its turn.
		this.options.setTurnPhase?.("streaming", undefined, "interaction-resolve-ask-question")
		if (!hasAttachments) {
			resolve(responseText)
			return true
		}

		// Upstream: an answer that carries attachments must be assembled
		// before it settles the question, so the model receives the files.
		this.loadingAskResolve = resolve
		void buildAnswerWithAttachments(responseText, images, files)
			.catch((error) => {
				Logger.error("[SdkController] Failed to load ask_question attachments: ${error}")
				return responseText
			})
			.then((answer) => {
				if (this.loadingAskResolve === resolve) {
					this.loadingAskResolve = undefined
				}
				// No-op if clearPending already settled this question.
				resolve(answer)
			})
		return true
	}

	/**
	 * Resolve a pending `mistake_limit_reached` advisory.
	 *
	 * ACT-CLINEMM-MODEL-QUALITY-WARNING-NONBLOCKING01: this method MUST NOT
	 * return `{ action: "stop" }`. Mistake recovery is a protocol-progress
	 * concern, not a terminal verdict. The session stays resumable through
	 * every response shape:
	 *
	 *   - `noButtonClicked` (Dismiss): continue with empty guidance. The
	 *     advisory is acknowledged; the loop carries on with the model the
	 *     user chose.
	 *   - `yesButtonClicked` (Continue with no prompt): continue with
	 *     empty guidance.
	 *   - `messageResponse`: continue, forwarding the user's freeform
	 *     guidance as `mistake_limit_reached: <text>` so the next iteration
	 *     can act on it. This is the only shape that pushes guidance into
	 *     the conversation.
	 *
	 * Returns `false` when no advisory is pending (caller no-op).
	 */
	resolvePendingMistakeLimit(prompt: string | undefined, _responseType: ClineAskResponse | undefined): boolean {
		if (!this.pendingMistakeLimitResolve) {
			return false
		}

		const resolve = this.pendingMistakeLimitResolve
		this.pendingMistakeLimitResolve = undefined
		this.options.setTurnPhase?.("streaming", undefined, "interaction-resolve-mistake-limit")

		const trimmedPrompt = prompt?.trim()
		if (trimmedPrompt) {
			const userMessage: ClineMessage = {
				ts: this.nextMessageTs(),
				type: "say",
				say: "user_feedback",
				text: trimmedPrompt,
				partial: false,
			}
			this.options.messages.appendAndEmit([userMessage], {
				type: "status",
				payload: { sessionId: this.options.getSessionId(), status: "running" },
			})
		}

		const guidance = trimmedPrompt ? `mistake_limit_reached: ${trimmedPrompt}` : undefined
		// No guidance → pure dismissal (advisory); user-provided text → user-resolved.
		resolve({
			action: "continue",
			guidance,
			kind: guidance ? "user-resolved" : "advisory",
		} as MistakeLimitDecision)
		return true
	}

	private denyPendingToolApproval(reason: string): boolean {
		const resolve = this.pendingToolApprovalResolve
		if (!resolve) {
			return false
		}

		const pendingMessage = this.pendingToolApprovalMessage
		this.pendingToolApprovalResolve = undefined
		this.pendingToolApprovalMessage = undefined
		// Record before resolving: the denial unblocks the core, which emits the
		// tool's lifecycle events before the caller's abort lands. Unless the
		// denial is already recorded, the translator renders those events as a
		// second tool row next to the still-visible approval ask.
		if (pendingMessage) {
			this.options.recordDeniedToolApproval?.(pendingMessage.toolCallId, pendingMessage.toolName, reason)
		}
		resolve({ approved: false, reason })
		return true
	}

	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2 (F03b): does the supplied occurrence
	 * identity match the LIVE pending command approval? Pure observation — no
	 * settlement mutation. Used to refuse a stale/foreign bound decision BEFORE
	 * any phase publication or generic follow-up routing, so the refusal is a
	 * handled no-op rather than a fresh decision.
	 */
	hasMatchingPendingToolApproval(approvalRequestId: string | undefined): boolean {
		if (!this.pendingToolApprovalResolve) {
			return false
		}
		return approvalRequestIdentityMatches(this.pendingToolApprovalMessage?.approvalRequestId, approvalRequestId)
	}

	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1: capture the identity of the CURRENTLY
	 * pending approval occurrence, if any.
	 *
	 * ONLY for a genuinely synchronous trusted invocation explicitly authorized
	 * to act on the current pending (the local Cline API
	 * `pressPrimaryButton`/`pressSecondaryButton`), captured AT INVOCATION
	 * ENTRY and carried through the same validated consume path. It is NEVER a
	 * substitute for emitter-captured identity at delayed delivery, and it
	 * returns `undefined` when nothing is pending.
	 */
	capturePendingApprovalRequestId(): string | undefined {
		if (!this.pendingToolApprovalResolve) {
			return undefined
		}
		return this.pendingToolApprovalMessage?.approvalRequestId
	}

	/**
	 * ACT-CLINEMM-ALM-03-C4 (W1.A / A1): settle a pending approval occurrence
	 * as a typed refusal at a Learn SELECTION TRANSITION. Called by the host
	 * Learn-activation path (settings boundary / per-task Learn override) when
	 * Learn becomes selected: a card published while OFF is a STALE occurrence
	 * the moment Learn is selected. Settlement goes through the incumbent
	 * denial path (`denyPendingToolApproval`) — no new card, no republish, no
	 * approval, the pending slot is cleared. Returns true iff an occurrence was
	 * settled. Never settles when the selection is conclusively OFF (ordinary
	 * card conserved).
	 */
	settlePendingToolApprovalForLearnActivation(): boolean {
		const selection = readLearnPublicationSelectionFact(this.options.isLearnSelected)
		if (selection === "off") {
			return false
		}
		return this.denyPendingToolApproval("learn_selected_pending_superseded")
	}

	/**
	 * Cancel any pending prompts.
	 *
	 * ACT-CLINEMM-MODEL-QUALITY-WARNING-NONBLOCKING01: the mistake_limit
	 * prompt is advisory, so `clearPending` resolves it with `continue`,
	 * not `stop`. The session-level teardown that triggered `clearPending`
	 * (cancelTask, clearTask, mode change) is the legitimate stop signal —
	 * it propagates through `endActiveSession` and tears down the runtime
	 * directly. Resolving the pending advisory here just unblocks the
	 * MistakeTracker's await so it doesn't hang on a never-arriving
	 * decision.
	 *
	 * Upstream's shape is preserved: the pending ask-question (and its
	 * still-loading attachment variant) is settled with an empty answer so
	 * the outgoing agent run can unwind instead of remaining suspended, and
	 * the pending tool approval is denied through `denyPendingToolApproval`
	 * (which records the denial BEFORE resolving so the translator does not
	 * render a second tool row).
	 */
	clearPending(reason: string): void {
		const resolveAsk = this.pendingAskResolve
		const resolveLoadingAsk = this.loadingAskResolve
		this.pendingAskResolve = undefined
		this.loadingAskResolve = undefined
		// ask_question is awaiting this promise inside the outgoing agent run. Settle it
		// before session teardown so the run can unwind instead of remaining suspended;
		// use an empty answer so the lifecycle reason is not presented as user input.
		resolveAsk?.("")
		resolveLoadingAsk?.("")

		if (this.pendingMistakeLimitResolve) {
			this.pendingMistakeLimitResolve({
				action: "continue",
				guidance: undefined,
				kind: "advisory",
			} as MistakeLimitDecision)
			this.pendingMistakeLimitResolve = undefined
		}
		// ACT-CLINEMM-COMMAND-SAFETY-REFORMULATION01:
		// Drop the pending reformulation slot on session teardown so a
		// later re-instantiation (or a new conversation in the same
		// controller) starts without a stale armed slot.
		this.pendingReformulationSlot = undefined

		this.denyPendingToolApproval(reason)
	}

	/**
	 * Mint a unique message id from the SHARED minter so interaction messages (tool-approval
	 * asks, ask_question, user_feedback) never collide with translator-minted ids. Falls back to
	 * a private minter when none is wired (tests).
	 */
	private nextMessageTs(): number {
		return this.getMinter().nextId()
	}

	private fallbackMinter: MessageIdMinter | undefined
	private getMinter(): MessageIdMinter {
		if (this.options.getMinter) {
			return this.options.getMinter()
		}
		if (!this.fallbackMinter) {
			// Lazy import-free fallback: construct on first use.
			this.fallbackMinter = new MessageIdMinter()
		}
		return this.fallbackMinter
	}
}
