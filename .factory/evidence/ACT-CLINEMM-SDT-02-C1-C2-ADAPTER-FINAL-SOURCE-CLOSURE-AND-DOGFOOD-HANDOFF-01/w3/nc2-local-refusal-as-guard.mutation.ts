// ACT-CLINEMM-SDT-02-C1-C2 — ISOLATED NEGATIVE CONTROL 2 (C2-F3 boundary truth).
// Disposable copy of the R2 defect: the host binding labels its OWN local
// pre-native version mismatch `receivingGuardRejected: true`. EXPECTED TO FAIL.
import {
	classifyRevisionConditionalOutcome,
	type RevisionConditionalEffectObservation,
} from "../../../../apps/vscode/src/sdk/revision-conditional-editor-mutation.ts"

// --- mutated disposable binding result: local pret-native check labelled guard ---
function mutantBindingResult(baselineVersion: number, liveVersion: number, nativeInvoked: number) {
	if (liveVersion !== baselineVersion) {
		return { acknowledgement: "rejected" as const, receivingGuardRejected: true, nativeInvoked }
	}
	return { acknowledgement: "accepted" as const, receivingGuardRejected: false, nativeInvoked }
}

const mutant = mutantBindingResult(1, 2, 0)
console.log(`MUTANT local pre-native refusal = ${JSON.stringify(mutant)} native_invocations=0`)
console.log("REQUIRED (C2-F3): a local pre-native refusal is NOT a receiving-side guard observation")
const mutantOutcome = classifyRevisionConditionalOutcome({
	admitted: true,
	cancelledBeforeEffect: false,
	dispatched: true,
	acknowledgement: "rejected",
	receivingGuardRejected: mutant.receivingGuardRejected,
	localRefusal: "none",
	planChange: "proven_change",
} satisfies RevisionConditionalEffectObservation)
console.log(`MUTANT classifier outcome = ${mutantOutcome}`)

// the corrected production mapping of the SAME observation
const correctedOutcome = classifyRevisionConditionalOutcome({
	admitted: true,
	cancelledBeforeEffect: false,
	dispatched: true,
	acknowledgement: "rejected",
	receivingGuardRejected: false,
	localRefusal: "stale_before_native",
	planChange: "proven_change",
})
console.log(`CORRECTED production outcome (typed local refusal) = ${correctedOutcome}`)
if (mutant.receivingGuardRejected !== false) {
	console.log("NEGATIVE_CONTROL_DISCRIMINATED: the mutant claims a receiving-side guard observation it never made")
	process.exit(1)
}
process.exit(0)
