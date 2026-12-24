// ACT-CLINEMM-SDT-02-C1-C2 — ISOLATED NEGATIVE CONTROL 3 (C2-F4 plan fact).
// Disposable copy of the R3 projection: an UNESTABLISHED plan change fact is
// coerced to a KNOWN changing fact (the predecessor's `undefined -> false`).
// EXPECTED TO FAIL (exit non-zero).
import {
	classifyRevisionConditionalOutcome,
	isPlanNoOp,
	planChangeFact,
} from "../../../../apps/vscode/src/sdk/revision-conditional-editor-mutation.ts"

const edits = [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 99, newText: "X" }]
const realFact = planChangeFact("alpha\nbeta", "lf", edits)
console.log(`PRODUCTION planChangeFact for an unappliable plan = ${realFact}`)
console.log(`PRODUCTION isPlanNoOp boolean view = ${String(isPlanNoOp("alpha\nbeta", edits, "lf"))} (undefined, NOT false)`)

// --- mutated disposable projection: unknown is coerced to a known change ---
const mutatedPlanChange: "proven_no_change" | "proven_change" | "unknown" =
	realFact === "unknown" ? "proven_change" : realFact
const mutantOutcome = classifyRevisionConditionalOutcome({
	admitted: true,
	cancelledBeforeEffect: false,
	dispatched: true,
	acknowledgement: "accepted",
	receivingGuardRejected: false,
	localRefusal: "none",
	planChange: mutatedPlanChange,
})
const correctedOutcome = classifyRevisionConditionalOutcome({
	admitted: true,
	cancelledBeforeEffect: false,
	dispatched: true,
	acknowledgement: "accepted",
	receivingGuardRejected: false,
	localRefusal: "none",
	planChange: realFact,
})
console.log(`MUTANT outcome (unknown coerced to known change) = ${mutantOutcome}`)
console.log(`CORRECTED production outcome = ${correctedOutcome}`)
console.log("REQUIRED (C2-F4): an unestablished plan fact is accepted_change_unknown, never a proved changing effect")
if (mutantOutcome !== "accepted_change_unknown") {
	console.log("NEGATIVE_CONTROL_DISCRIMINATED: the mutant reports a proved changing effect for an unestablished fact")
	process.exit(1)
}
process.exit(0)
