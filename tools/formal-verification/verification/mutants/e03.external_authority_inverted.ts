/**
 * ACT-CLINEMM-VTK-04 SEMANTIC MUTANT E03 — EXTERNAL WRITES INVERT THE AUTHORITY.
 *
 * Protected property: HP05 / clause 3 — explicit approval authority must not be
 * granted beyond its scope. The mutant inverts the `editFilesExternally`
 * condition, so an OUTSIDE-workspace target is auto-approved while the explicit
 * external authority is OFF (and deferred only when it is ON).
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

	if (!ctx.editFiles) {
		return {
			kind: "ask",
			reason: "editor: editFiles toggle is off",
		}
	}

	if (ctx.classification === "inside") {
		return { kind: "allow" }
	}

	if (!ctx.editFilesExternally) {
		return { kind: "allow" }
	}

	return {
		kind: "ask",
		reason: "editor: target is outside the workspace and editFilesExternally is off",
	}
}
