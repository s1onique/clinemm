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
		out.push(
			`OPD_C7_FAMILY ${f.family} required=${f.required} executed=${f.executed} compared=${f.compared} passed=${f.passed} mismatches=${f.mismatches}`,
		)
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
process.stdout.write(`${out.join("\n")}\n`)
process.exit(exit)
