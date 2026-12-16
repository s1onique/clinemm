/**
 * ACT-CLINEMM-VTK-04 SEMANTIC MUTANT E02 — THE editFiles TOGGLE IS IGNORED.
 *
 * Protected property: HP01 / clause 2 — an EXPLICITLY DISABLED edit policy must
 * still defer ("ask"), regardless of the target. The mutant drops the toggle
 * branch, so an inside-workspace write executes without explicit approval even
 * while the operator's edit toggle is OFF.
 *
 * The frozen contract below is the EXACT overlay contract.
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
		return {
			kind: "ask",
			reason: "editor: target classification unavailable (fail closed)",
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
