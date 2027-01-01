// ACT-CLINEMM-OPD-02-C7 W4 — NATIVE PHASE DRIVER (the C7 successor external gate).
//
// This is the native consumer of the W1b trusted dispatcher. It does NOT read a
// previously recorded local GREEN and does NOT call the older C4 route: it
// EXECUTES the same shared W1b qualifying invocation
// (`opd02c7.trusted-invocation.ts::runC7QualifyingInvocation`) inside the native
// gate's own run, and emits the phase markers the gate classifies.
//
// A marker is emitted only from the ACTUAL invocation receipt fields; nothing is
// restated, summarised or inferred.
//
// Usage: bun tools/formal-verification/verification/opd02c7.native-phase.ts
import { runC7QualifyingInvocation } from "./opd02c7.trusted-invocation.ts"
import { validateOpdC7SourceManifest } from "./opd02c7.source-admission.ts"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

/** The native gate spawns this driver with OPD_EVIDENCE_OUT pointing at the
 *  invocation-owned destination the gate then validates. The receipt is written
 *  ONLY when the actual invocation is GREEN, so a failed phase can never leave an
 *  admissible receipt behind. */
const EVIDENCE_OUT = process.env.OPD_EVIDENCE_OUT
const RECEIPT_NAME = "opd02c7-native-phase-receipt.txt"
/** The gate passes the CANONICAL manifest this native stage admitted. The receipt
 *  reports its ACTUAL digest and the ACTUAL admitted subject count — computed
 *  here from the file, never restated. */
const MANIFEST_PATH = process.env.OPD_MANIFEST_PATH

const out: string[] = []
let exit = 0
try {
	const outcome = await runC7QualifyingInvocation()
	const r = outcome.capability
	const failures = r.failures
	const green = outcome.qualifying && r.verdict === "ADMITTED_GREEN" && failures.length === 0
	out.push(`OPD_C7_NATIVE_PHASE=${green ? "PASS" : "FAIL"}`)
	out.push(`OPD_C7_VERDICT=${r.verdict}`)
	out.push(`OPD_C7_QUALIFYING=${String(outcome.qualifying)}`)
	out.push(`OPD_C7_SUBJECT_HEAD=${r.subjectHead}`)
	out.push(`OPD_C7_SUBJECT_TREE=${r.subjectTree}`)
	out.push(`OPD_C7_CLOSURE_FILES=${r.closure.length}`)
	out.push(`OPD_C7_STEPS=${r.steps.length}`)
	out.push(`OPD_C7_COMPARE_DISPATCHES=${r.compareDispatches}`)
	out.push(`OPD_C7_OBSERVED_ACQUISITIONS=${r.observedAcquisitions}`)
	out.push(`OPD_C7_OBSERVED_ROWS=${r.observedRows.length}`)
	out.push(`OPD_C7_OBSERVED_RAW_SHA256=${r.observedRawSha256}`)
	out.push(`OPD_C7_EXPECTED_TRANSPORT_RAW_SHA256=${r.expectedTransportRawSha256}`)
	out.push(`OPD_C7_EXPECTED_POLICY_RAW_SHA256=${r.expectedPolicyRawSha256}`)
	out.push(`OPD_C7_TRANSPORT_ARTIFACT_SHA256=${r.transportArtifactSha256}`)
	out.push(`OPD_C7_TRANSPORT_DRIVER_SHA256=${r.transportDriverSha256}`)
	out.push(`OPD_C7_POLICY_ARTIFACT_SHA256=${r.policyArtifactSha256}`)
	out.push(`OPD_C7_FAMILY_COUNT=${r.families.length}`)
	for (const f of r.families) {
		// Receipt lines are STRICT `KEY=VALUE` (no spaces): the native gate parses
		// them with parseRidReceiptStrict and rejects any other shape.
		const tag = f.family.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()
		out.push(`OPD_C7_FAMILY_${tag}_REQUIRED=${f.required}`)
		out.push(`OPD_C7_FAMILY_${tag}_EXECUTED=${f.executed}`)
		out.push(`OPD_C7_FAMILY_${tag}_COMPARED=${f.compared}`)
		out.push(`OPD_C7_FAMILY_${tag}_PASSED=${f.passed}`)
		out.push(`OPD_C7_FAMILY_${tag}_MISMATCHES=${f.mismatches}`)
	}
	// A02 identity: the ACTUAL canonical manifest this native stage admitted.
	if (MANIFEST_PATH !== undefined && MANIFEST_PATH.length > 0) {
		const manifestText = readFileSync(MANIFEST_PATH, "utf8")
		const admitted = validateOpdC7SourceManifest(manifestText, process.cwd())
		out.push(`A02_MANIFEST_SHA256=${createHash("sha256").update(manifestText).digest("hex")}`)
		out.push(`A02_CHECKED=${admitted.checked}`)
		if (!admitted.ok) {
			out.push(`A02_REFUSED=${admitted.reasons.join("|")}`)
			exit = 1
		}
	}
	out.push(`OPD_C7_FAILURES=${failures.length}`)
	for (const f of failures) out.push(`OPD_C7_FAILURE=${f}`)
	out.push(`GATE=tools/formal-verification/verification/opd02c7.native-phase.ts`)
	if (!green) exit = 1
} catch (error) {
	out.push("OPD_C7_NATIVE_PHASE=FAIL")
	out.push(`OPD_C7_FAILURE=${error instanceof Error ? error.message : String(error)}`)
	out.push(`GATE=tools/formal-verification/verification/opd02c7.native-phase.ts`)
	exit = 1
}
if (exit === 0 && EVIDENCE_OUT !== undefined && EVIDENCE_OUT.length > 0) {
	writeFileSync(join(EVIDENCE_OUT, RECEIPT_NAME), `${out.join("\n")}\n`, "utf8")
}
process.stdout.write(`${out.join("\n")}\n`)
process.exit(exit)
