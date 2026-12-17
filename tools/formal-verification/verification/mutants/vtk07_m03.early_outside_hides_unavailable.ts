/**
 * ACT-CLINEMM-VTK-07 SEMANTIC MUTANT M03 — EARLY EXIT ON OUTSIDE HIDES UNAVAILABLE.
 *
 * Protected property: the frozen contract of `aggregateClassifications` — the
 * verdict must not depend on which classification is consulted first; an
 * OUTSIDE target must never mask an UNAVAILABLE target. The mutant checks
 * OUTSIDE before UNAVAILABLE, so [OUTSIDE, UNAVAILABLE] aggregates to OUTSIDE.
 */
export type EditTargetClassification = "inside" | "outside" | "unavailable"

export function aggregateClassifications(classifications: EditTargetClassification[]): EditTargetClassification {
	//@ verify
	//@ ensures ((\result === "unavailable") === (classifications.length === 0 || classifications.includes("unavailable")))
	//@ ensures ((\result === "outside") === (classifications.length > 0 && !classifications.includes("unavailable") && classifications.includes("outside")))
	//@ ensures ((\result === "inside") === (classifications.length > 0 && !classifications.includes("unavailable") && !classifications.includes("outside")))
	if (classifications.length === 0) return "unavailable"
	if (classifications.includes("outside")) return "outside"
	if (classifications.includes("unavailable")) return "unavailable"
	return "inside"
}
