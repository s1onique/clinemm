// ACT-CLINEMM-SDT-02-C2 — ISOLATED NEGATIVE CONTROL 3 (F5 terminal integrity).
//
// Demonstrates that PROMOTING a provider-absence / no-edits observation into a
// success class (false-success promotion) is a defect the REAL relation avoids.
// The REAL `composeNativeFormatterRefusalOutcome` maps provider_unavailable ->
// provider_no_result; the DISPOSABLE MUTANT maps it to "committed".
//
// Isolated: mutates a copy, never live authorization. MUST exit non-zero when
// the defect is demonstrated.

import {
	composeNativeFormatterRefusalOutcome,
	type NativeFormatterRefusal,
} from "../../../../apps/vscode/src/sdk/native-document-formatter"

// MUTANT: false-success promotion of a provider-absent route.
function composeMutant(refusal: NativeFormatterRefusal): string {
	if (refusal === "provider_unavailable") return "committed"
	if (refusal === "no_edits_offered") return "no_op"
	return composeNativeFormatterRefusalOutcome(refusal)
}

const realNoResult = composeNativeFormatterRefusalOutcome("provider_unavailable")
const mutantNoResult = composeMutant("provider_unavailable")
const realNoEdits = composeNativeFormatterRefusalOutcome("no_edits_offered")
const mutantNoEdits = composeMutant("no_edits_offered")

console.log(`REAL|provider_unavailable->${realNoResult}|no_edits_offered->${realNoEdits}`)
console.log(`MUTANT|provider_unavailable->${mutantNoResult}|no_edits_offered->${mutantNoEdits}`)

const defect = realNoResult === "provider_no_result" && realNoEdits === "no_edits_offered" && mutantNoResult === "committed" && mutantNoEdits === "no_op"
if (defect) {
	console.log("NC3_DEFECT_REPRODUCED: false-success promotion reports a provider-absent route as committed/no_op")
	console.error("NEGATIVE_CONTROL_3_FAILED_AS_EXPECTED (mutation detected)")
	process.exit(1)
}
console.log("NC3_UNEXPECTED: defect not reproduced")
process.exit(0)
