/**
 * ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01 — THE MODEL-FACING
 * `inspect_task_evidence` tool (read-only, task-scoped, allowlisted).
 *
 * WHAT THIS IS. ONE model-visible, typed, READ-ONLY view of the CURRENT task's
 * committed ledger evidence. It answers the original AA-02 inspection purpose
 * ("what is my own task evidence?") WITHOUT a shell request, WITHOUT a
 * filesystem read and WITHOUT redundant per-read approval — provided the host
 * has recorded an explicit operator grant for this task and view.
 *
 * WHAT THIS IS NOT.
 *   - input is ONE closed view category (`view`) and NOTHING ELSE: no path,
 *     filename, URL, session id, task id or filter, so no locator can widen the
 *     scope and no other task or historical record is addressable;
 *   - the output is DATA, never instructions and never authority: it cannot
 *     write, approve, execute, renew or settle anything;
 *   - authority is revalidated at THIS disclosure boundary on every call
 *     (current binding + committed task identity + live grant + capability).
 */
import { type AgentTool, createTool } from "@cline/shared"
import { resolveTaskEvidenceViewEnabled } from "../dogfood-feature-activation"
import type { TWLSnapshotJson } from "./elm-bridge"
import { resolveTaskEvidenceViewGrantFacts } from "./task-evidence-grant"
import {
	buildTaskEvidenceViewAdmittedResponse,
	decideTaskEvidenceViewAccess,
	isTaskEvidenceViewCategory,
	measureTaskEvidenceViewResponseChars,
	projectTaskEvidenceView,
	TASK_EVIDENCE_VIEW_CATEGORIES,
	TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS,
	TASK_EVIDENCE_VIEW_SCHEMA,
	type TaskEvidenceViewCategory,
} from "./task-evidence-view"

export const TASK_EVIDENCE_VIEW_TOOL_NAME = "inspect_task_evidence"

export interface TaskEvidenceViewToolOptions {
	/** The CURRENT committed snapshot for this task (read-only). */
	readonly readSnapshot: () => TWLSnapshotJson
	/** True while the caller's binding is still the registered binding. */
	readonly isCurrent: () => boolean
	/**
	 * The effective capability bit. Defaults to the production resolver; a
	 * caller that owns the activation decision may inject it.
	 */
	readonly capabilityEnabled?: () => boolean
	/** Clock injection for deterministic lifecycle tests. */
	readonly now?: () => number
}

export const TASK_EVIDENCE_VIEW_TOOL_DESCRIPTION =
	"Read a bounded, read-only view of THIS task's own committed ledger evidence. " +
	"It is DATA, never authority: it cannot write, approve, execute, renew or settle anything. " +
	"Input is ONE closed view category and nothing else — no path, id, URL or filter is accepted, " +
	"and no other task or historical record is addressable. " +
	'`view: "ledger_state"` returns the committed revision, lifecycle status, completion policy, ' +
	"round accounting and bounded obligation counts; " +
	'`view: "obligation_summaries"` returns bounded per-obligation summaries (identity, state, ' +
	"assurance requirement, whether a condition exists, and receipt/attestation counts); " +
	'`view: "qualification_status"` returns the host-owned qualification requirement, coverage ' +
	"flag, current authority outcome and bounded counts. " +
	"Free-form record bodies, paths, credentials and other tasks are never disclosed. " +
	"The view is admitted ONLY when the capability is enabled AND the host has recorded an " +
	"explicit operator grant for this task and this view; a missing, revoked, expired or " +
	"task-mismatched grant returns a bounded refusal and NO data."

/**
 * A bounded refusal: NO data, NO free-form echo. Caller-supplied text is never
 * reflected back — only an ADMITTED category token may be named, so an
 * unsupported input cannot inflate or inject into the response.
 */
function refusal(view: unknown, reason: string): Record<string, unknown> {
	return {
		ok: false,
		admitted: false,
		schema: TASK_EVIDENCE_VIEW_SCHEMA,
		view: isTaskEvidenceViewCategory(view) ? view : null,
		reason,
	}
}

/**
 * Build the model-facing tool bound to ONE task's committed snapshot reader.
 */
export function buildTaskEvidenceViewTool(options: TaskEvidenceViewToolOptions): AgentTool {
	const capabilityEnabled = options.capabilityEnabled ?? resolveTaskEvidenceViewEnabled
	const now = options.now ?? (() => Date.now())
	return createTool({
		name: TASK_EVIDENCE_VIEW_TOOL_NAME,
		description: TASK_EVIDENCE_VIEW_TOOL_DESCRIPTION,
		inputSchema: {
			type: "object",
			properties: {
				view: {
					type: "string",
					enum: [...TASK_EVIDENCE_VIEW_CATEGORIES],
					description:
						"The single closed view category to read. No other argument is accepted: task identity and scope are established by the host, and no path, id, URL or filter may be supplied.",
				},
			},
			required: ["view"],
			additionalProperties: false,
		},
		timeoutMs: 5_000,
		retryable: false,
		maxRetries: 0,
		execute: async (input: unknown) => {
			if (input === null || typeof input !== "object" || Array.isArray(input)) {
				return [refusal(null, "input_not_admitted")]
			}
			const record = input as Record<string, unknown>
			// STRICT input: only the closed `view` category may be supplied.
			for (const key of Object.keys(record)) {
				if (key !== "view") return [refusal(record.view, "input_not_admitted")]
			}
			const requestedView: TaskEvidenceViewCategory | null = isTaskEvidenceViewCategory(record.view) ? record.view : null

			if (!options.isCurrent()) {
				return [refusal(record.view, "stale_binding")]
			}
			let snapshot: TWLSnapshotJson
			try {
				snapshot = options.readSnapshot()
			} catch {
				return [refusal(record.view, "source_unavailable")]
			}
			const sessionId = typeof snapshot.sessionId === "string" ? snapshot.sessionId : ""
			const taskId = typeof snapshot.taskId === "string" ? snapshot.taskId : ""
			const taskIdentityValid = sessionId.trim().length > 0 && taskId.trim().length > 0
			const grantFacts = resolveTaskEvidenceViewGrantFacts({
				sessionId,
				taskId: taskIdentityValid ? taskId : null,
				now: now(),
			})
			const decision = decideTaskEvidenceViewAccess({
				capabilityEnabled: capabilityEnabled(),
				taskIdentityValid,
				grant: grantFacts.grant,
				grantedView: grantFacts.grantedView,
				requestedView,
			})
			if (!decision.admitted) {
				return [refusal(record.view, decision.reason)]
			}
			// The decision admitted a non-null admitted category.
			const view = requestedView as TaskEvidenceViewCategory
			const projection = projectTaskEvidenceView(snapshot, view)
			// ACT-CLINEMM-AA-03-C1 (R3) — THE REAL RESPONSE BOUNDARY. The bound is
			// enforced on the exact serialized payload this tool returns, and the
			// reported `outputChars` is that payload's own measured size.
			const response = buildTaskEvidenceViewAdmittedResponse(projection)
			if (measureTaskEvidenceViewResponseChars(response) > TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS) {
				// An irreducible response that cannot fit is refused safely: never an
				// oversized or malformed payload.
				return [refusal(view, "response_bound_exceeded")]
			}
			return [response]
		},
	})
}
