/**
 * ACT-CLINEMM-VTK-07 SEMANTIC MUTANT M01 — UNAVAILABLE IS DOWNGRADED/IGNORED.
 *
 * Protected property: the frozen contract of `aggregateClassifications` — an
 * UNAVAILABLE target must dominate the aggregate (fail closed). The mutant
 * drops the unavailable check, so a population containing an unavailable target
 * can aggregate to OUTSIDE or INSIDE.
 *
 * The frozen contract below is the EXACT overlay contract: the mutant never
 * weakens the property it violates.
 */
export type EditTargetClassification = "inside" | "outside" | "unavailable"

export function aggregateClassifications(classifications: EditTargetClassification[]): EditTargetClassification {
	//@ verify
	//@ ensures ((\result === "unavailable") === (classifications.length === 0 || classifications.includes("unavailable")))
	//@ ensures ((\result === "outside") === (classifications.length > 0 && !classifications.includes("unavailable") && classifications.includes("outside")))
	//@ ensures ((\result === "inside") === (classifications.length > 0 && !classifications.includes("unavailable") && !classifications.includes("outside")))
	if (classifications.length === 0) return "unavailable"
	if (classifications.includes("outside")) return "outside"
	return "inside"
}
