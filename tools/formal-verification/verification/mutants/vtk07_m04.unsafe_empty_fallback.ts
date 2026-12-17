/**
 * ACT-CLINEMM-VTK-07 SEMANTIC MUTANT M04 — UNSAFE EMPTY FALLBACK.
 *
 * Protected property: the frozen contract of `aggregateClassifications` — an
 * empty population must fail closed (UNAVAILABLE), NOT authorize as INSIDE.
 * The mutant replaces the empty branch with `inside`.
 */
export type EditTargetClassification = "inside" | "outside" | "unavailable"

export function aggregateClassifications(classifications: EditTargetClassification[]): EditTargetClassification {
	//@ verify
	//@ ensures ((\result === "unavailable") === (classifications.length === 0 || classifications.includes("unavailable")))
	//@ ensures ((\result === "outside") === (classifications.length > 0 && !classifications.includes("unavailable") && classifications.includes("outside")))
	//@ ensures ((\result === "inside") === (classifications.length > 0 && !classifications.includes("unavailable") && !classifications.includes("outside")))
	if (classifications.length === 0) return "inside"
	if (classifications.includes("unavailable")) return "unavailable"
	if (classifications.includes("outside")) return "outside"
	return "inside"
}
