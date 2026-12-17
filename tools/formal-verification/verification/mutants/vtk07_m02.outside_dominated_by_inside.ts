/**
 * ACT-CLINEMM-VTK-07 SEMANTIC MUTANT M02 — OUTSIDE IS DOMINATED BY INSIDE.
 *
 * Protected property: the frozen contract of `aggregateClassifications` — an
 * OUTSIDE target must dominate an INSIDE target (severity INSIDE < OUTSIDE).
 * The mutant returns INSIDE as soon as any inside target is present, erasing an
 * outside target from the aggregate.
 */
export type EditTargetClassification = "inside" | "outside" | "unavailable"

export function aggregateClassifications(classifications: EditTargetClassification[]): EditTargetClassification {
	//@ verify
	//@ ensures ((\result === "unavailable") === (classifications.length === 0 || classifications.includes("unavailable")))
	//@ ensures ((\result === "outside") === (classifications.length > 0 && !classifications.includes("unavailable") && classifications.includes("outside")))
	//@ ensures ((\result === "inside") === (classifications.length > 0 && !classifications.includes("unavailable") && !classifications.includes("outside")))
	if (classifications.length === 0) return "unavailable"
	if (classifications.includes("unavailable")) return "unavailable"
	if (classifications.includes("inside")) return "inside"
	return "outside"
}
