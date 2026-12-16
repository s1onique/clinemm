/**
 * ACT-CLINEMM-VTK-04 — ANNOTATION-ONLY overlay of the VERIFIED HOST EXECUTION
 * POLICY CORE `evaluateEditAutoApproval`, contract
 * `vtk04.editor-auto-approval.v1`.
 *
 * AUTHORITY. This file is an ANNOTATION-ONLY overlay of
 * `apps/vscode/src/sdk/editor-auto-approval-policy.ts`. The executable body of
 * `evaluateEditAutoApproval` below is reproduced byte-for-byte from that
 * production source; the ONLY delta is the `//@` annotation block.
 * `qualify.sh` proves that conservation before it verifies anything.
 *
 * WHAT THE FUNCTION AUTHORIZES. `evaluateEditAutoApproval` is the host
 * execution-policy decision for the editor / apply_patch TOOL ADMISSION
 * boundary. Its result decides whether a write-shaped tool call EXECUTES
 * WITHOUT explicit operator approval (`kind: "allow"`) or is DEFERRED to an
 * explicit operator approval request (`kind: "ask"`). It does not execute
 * anything and it enforces nothing itself: the production consumer
 * (`evaluateEditAutoApprovalForRequest` -> `SdkInteractionCoordinator`) turns
 * the returned kind into the request/dispatch disposition.
 *
 * THE CONTRACT IS COMPLETE, NOT A SET OF LOWER BOUNDS. Every property is a
 * BICONDITIONAL over the COMPLETE finite domain, so the returned kind AND the
 * exact reason payload are both decided by the frozen postconditions. The
 * branch antecedents are mutually exclusive and exhaustive, so verification
 * cannot succeed with a partially specified or over-permissive relation.
 *
 * The filesystem-specific evidence production (`classifyEditTarget`) is
 * deliberately OUTSIDE this model: it constructs the `classification` FACT
 * value. Verification of this decision relation establishes nothing about the
 * truthfulness of that fact.
 */

export type EditTargetClassification = "inside" | "outside" | "unavailable"

export interface EditApprovalContext {
	editFiles: boolean
	editFilesExternally: boolean
	classification: EditTargetClassification
}

export type EditApprovalDecision = { kind: "allow" } | { kind: "ask"; reason: string }

export function evaluateEditAutoApproval(ctx: EditApprovalContext): EditApprovalDecision {
	//@ verify
	//@ ensures ((ctx.classification === "unavailable") === (\result.kind === "ask" && \result.reason === "editor: target classification unavailable (fail closed)"))
	//@ ensures ((ctx.classification !== "unavailable" && !ctx.editFiles) === (\result.kind === "ask" && \result.reason === "editor: editFiles toggle is off"))
	//@ ensures ((\result.kind === "allow") === (ctx.classification !== "unavailable" && ctx.editFiles && (ctx.classification === "inside" || (ctx.classification === "outside" && ctx.editFilesExternally))))
	//@ ensures ((ctx.classification === "outside" && ctx.editFiles && !ctx.editFilesExternally) === (\result.kind === "ask" && \result.reason === "editor: target is outside the workspace and editFilesExternally is off"))
	// UNAVAILABLE: fail closed (ASK). Even an explicit `editFilesExternally=true`
	// cannot rescue us — we have no evidence to evaluate.
	if (ctx.classification === "unavailable") {
		return {
			kind: "ask",
			reason: "editor: target classification unavailable (fail closed)",
		}
	}

	// editFiles=false always ASK regardless of target.
	if (!ctx.editFiles) {
		return {
			kind: "ask",
			reason: "editor: editFiles toggle is off",
		}
	}

	// editFiles=true. The classification dimension is now load-bearing.
	if (ctx.classification === "inside") {
		return { kind: "allow" }
	}

	// classification === "outside".
	if (ctx.editFilesExternally) {
		return { kind: "allow" }
	}

	return {
		kind: "ask",
		reason: "editor: target is outside the workspace and editFilesExternally is off",
	}
}
