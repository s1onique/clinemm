/**
 * ACT-CLINEMM-VTK-04 SEMANTIC MUTANT E04 — CORRECT KIND, INCORRECT LOAD-BEARING
 * REASON.
 *
 * Protected property: HP08 / clause 4 — the exact reason payload is conserved.
 * The mutant returns the CORRECT decision kind (`ask`) for an outside target
 * without external authority, but with a DIFFERENT reason string, so a consumer
 * that discriminates on the reason (or an operator reading the recorded
 * disposition) is given a false account of WHY the write was deferred.
 *
 * This is the mutation that a kind-only contract could not reject; it isolates
 * the reason payload as load-bearing.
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

	if (ctx.editFilesExternally) {
		return { kind: "allow" }
	}

	return {
		kind: "ask",
		reason: "editor: outside-workspace target deferred",
	}
}
