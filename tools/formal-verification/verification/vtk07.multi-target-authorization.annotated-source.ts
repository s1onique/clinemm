/**
 * ACT-CLINEMM-VTK-07-MULTI-TARGET-AUTHORIZATION-COMPOSITION-01 — ANNOTATION-ONLY
 * overlay of the VERIFIED MULTI-TARGET AGGREGATION AUTHORITY
 * `aggregateClassifications`, contract `vtk07.multi-target-authorization.v1`.
 *
 * AUTHORITY. This file is an ANNOTATION-ONLY overlay of
 * `apps/vscode/src/sdk/editor-path-authority.ts`. The executable body of
 * `aggregateClassifications` below is reproduced byte-for-byte from that
 * production source; the ONLY delta is the `//@` annotation block.
 * `qualify.sh` proves that conservation before it verifies anything.
 *
 * WHAT THE FUNCTION AUTHORIZES. `aggregateClassifications` reduces the
 * per-target classification facts of an editor / apply_patch request to the
 * single aggregate classification consumed by `evaluateEditAutoApproval`.
 * `evaluateEditAutoApprovalForRequest` (same production module) enumerates the
 * targets, calls `classifyEditTarget` per target, reduces with this function and
 * passes the aggregate to the policy lattice. The aggregate is therefore the
 * authority that decides whether an OUTSIDE or UNAVAILABLE target can disappear
 * before the policy is consulted.
 *
 * THE CONTRACT IS COMPLETE, NOT A SET OF LOWER BOUNDS. Every clause is a
 * biconditional over the COMPLETE returned classification, and the three
 * clauses are mutually exclusive and exhaustive. The empty population is a
 * separate, explicit case: it returns `unavailable` (fail closed), which is NOT
 * the identity of the three-element join. No clause assumes `classifications`
 * is dense beyond the declared `EditTargetClassification[]` type; the verified
 * representation is an arbitrary finite Dafny `seq<EditTargetClassification>`.
 *
 * The classification FACT production (`classifyEditTarget`) is deliberately
 * OUTSIDE this model: verification establishes nothing about the truthfulness
 * of an individual target's classification.
 */

export type EditTargetClassification = "inside" | "outside" | "unavailable"

export function aggregateClassifications(classifications: EditTargetClassification[]): EditTargetClassification {
	//@ verify
	//@ ensures ((\result === "unavailable") === (classifications.length === 0 || classifications.includes("unavailable")))
	//@ ensures ((\result === "outside") === (classifications.length > 0 && !classifications.includes("unavailable") && classifications.includes("outside")))
	//@ ensures ((\result === "inside") === (classifications.length > 0 && !classifications.includes("unavailable") && !classifications.includes("outside")))
	if (classifications.length === 0) return "unavailable"
	if (classifications.includes("unavailable")) return "unavailable"
	if (classifications.includes("outside")) return "outside"
	return "inside"
}
