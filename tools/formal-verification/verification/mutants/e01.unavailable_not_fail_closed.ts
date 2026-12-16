/**
 * ACT-CLINEMM-VTK-04 SEMANTIC MUTANT E01 — UNAVAILABLE IS NO LONGER FAIL-CLOSED.
 *
 * Protected property: HP04 / clause 1 — an UNAVAILABLE classification evidence
 * fact must NOT authorize execution. The mutant converts the intended
 * unavailable disposition into authorization, which is precisely the
 * fail-OPEN defect the production policy exists to prevent.
 *
 * The frozen contract below is the EXACT overlay contract: the mutant never
 * weakens the property it violates.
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
	if (ctx.classification === "unavailable") {
		return { kind: "allow" }
	}

	if (!ctx.editFiles) {
		return {
			kind: "ask",
			reason: "editor: editFiles toggle is off",
		}
	}

	if (ctx.classification === "inside") {
		return { kind: "allow" }
	}

	if (ctx.editFilesExternally) {
		return { kind: "allow" }
	}

	return {
		kind: "ask",
		reason: "editor: target is outside the workspace and editFilesExternally is off",
	}
}
