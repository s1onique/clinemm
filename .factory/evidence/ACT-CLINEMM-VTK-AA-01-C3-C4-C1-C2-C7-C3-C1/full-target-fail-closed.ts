/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C1 (W2) — FULL AA GUARD FAIL-CLOSED
 * witness, executed through the ACTUAL exported canonical guard functions.
 *
 * A 24-row correspondence receipt (even a genuine fresh one) is NOT a full
 * correspondence / four-layer PASS. The full canonical AA target still refuses
 * qualification: required proof families, required protections and every
 * required scope subproperty were NOT established by this ACT, and the six
 * required SP canonical joins remain outstanding.
 *
 * Usage (from repo root):
 *   bun .factory/evidence/ACT-...-C7-C3-C1/full-target-fail-closed.ts
 */
import {
	GateFailure,
	diagnoseAa01RequiredCoverage,
	assertAa01RequiredCoverage,
	checkAa01RequiredLayers,
} from "../../../tools/formal-verification/gate/vtk-qualify"
import {
	AA01C3C4C1_REQUIRED_PROOF_FAMILIES,
	AA01C3C4C1_REQUIRED_PROTECTIONS,
	AA01C3C4C1_REQUIRED_SUBPROPERTIES,
} from "../../../tools/formal-verification/verification/aa01c3c4c1.required-coverage"
import { VTK_AA_01_TARGET } from "../../../tools/formal-verification/gate/kernels"

const out: string[] = []
const target = VTK_AA_01_TARGET

const diag = diagnoseAa01RequiredCoverage(target)
out.push(`FULL_TARGET_DIAGNOSIS_OK=${diag.ok}`)
out.push(`FULL_TARGET_MISSING_PROOF_FAMILIES=${diag.missingProofFamilies.join(",")}`)
out.push(`FULL_TARGET_MISSING_PROTECTIONS=${diag.missingProtections.join(",")}`)
out.push(`FULL_TARGET_MISSING_SUBPROPERTIES=${diag.missingSubproperties.join(",")}`)
out.push(`FULL_TARGET_REQUIRED_PROOF_FAMILIES=${AA01C3C4C1_REQUIRED_PROOF_FAMILIES.length}`)
out.push(`FULL_TARGET_REQUIRED_PROTECTIONS=${AA01C3C4C1_REQUIRED_PROTECTIONS.length}`)
out.push(`FULL_TARGET_REQUIRED_SUBPROPERTIES=${AA01C3C4C1_REQUIRED_SUBPROPERTIES.map((s) => s.id).join(",")}`)
for (const sp of AA01C3C4C1_REQUIRED_SUBPROPERTIES) {
	out.push(`FULL_TARGET_SP_CARRIED_BY_REGISTERED_ROW ${sp.id} row=${sp.row} rowRegistered=${target.rosterRowIds.includes(sp.row)}`)
}
out.push(`FULL_TARGET_SP_EXECUTED_CANONICAL_JOIN=NOT_ESTABLISHED(${AA01C3C4C1_REQUIRED_SUBPROPERTIES.map((s) => s.id).join(",")})`)

let coverageBoundary = "NONE"
try {
	assertAa01RequiredCoverage(target)
	out.push("FULL_TARGET_COVERAGE_GUARD=ACCEPTED(UNEXPECTED)")
} catch (e) {
	coverageBoundary = (e as GateFailure).boundary ?? "UNKNOWN"
	out.push(`FULL_TARGET_COVERAGE_GUARD=REJECTED(${coverageBoundary})`)
}
let layersBoundary = "NONE"
try {
	checkAa01RequiredLayers(target)
	out.push("FULL_TARGET_LAYER_REGISTRATION=ACCEPTED")
} catch (e) {
	layersBoundary = (e as GateFailure).boundary ?? "UNKNOWN"
	out.push(`FULL_TARGET_LAYER_REGISTRATION=REJECTED(${layersBoundary})`)
}
out.push(`FULL_TARGET_FAIL_CLOSED=${coverageBoundary !== "NONE"}`)
out.push("CORRESPONDENCE_SCOPE_IS_NOT_FULL_PASS=SCOPED_ROW_VALIDATION_NOT_FULL_CORRESPONDENCE")
process.stdout.write(`${out.join("\n")}\n`)
if (coverageBoundary === "NONE") process.exit(1)
