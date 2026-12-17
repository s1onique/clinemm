/**
 * ACT-CLINEMM-VTK-07 SEMANTIC MUTANT M05 — ALWAYS-UNAVAILABLE / REJECT-ALL.
 *
 * Protected property: the frozen contract of `aggregateClassifications` must
 * also admit legitimate allowance: an all-inside population must aggregate to
 * INSIDE. The mutant returns UNAVAILABLE unconditionally, which satisfies a
 * one-sided denial-safety assertion but violates exactness and legitimate
 * allowance.
 */
export type EditTargetClassification = "inside" | "outside" | "unavailable"

export function aggregateClassifications(classifications: EditTargetClassification[]): EditTargetClassification {
	//@ verify
	//@ ensures ((\result === "unavailable") === (classifications.length === 0 || classifications.includes("unavailable")))
	//@ ensures ((\result === "outside") === (classifications.length > 0 && !classifications.includes("unavailable") && classifications.includes("outside")))
	//@ ensures ((\result === "inside") === (classifications.length > 0 && !classifications.includes("unavailable") && !classifications.includes("outside")))
	return "unavailable"
}
