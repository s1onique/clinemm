// ACT-CLINEMM-MPS-02-C2-HUB-IDENTITY-CONSERVATION-AND-DIRECT-EXECUTABLE-CORRESPONDENCE-01
//
// NC-A — EXECUTABLE FAILURE CONTROLS for the correspondence gate functions.
//
// These are CONTROLLED FAKE PROCESS-RESULT INPUTS to the gate functions; they
// are NOT a verifier run and never substitute for one. Each control must make
// a PASS impossible.
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/mps02c2.negative-controls.ts
import { auditGate, exitGate, verifyGate } from "./mps02c2.gate.ts";

interface Control {
	id: string;
	description: string;
	passed: boolean;
}

const controls: Control[] = [];

function control(id: string, description: string, passed: boolean): void {
	controls.push({ id, description, passed });
}

// ---- audit gate -------------------------------------------------------------
// A clean SUMMARY with a NON-ZERO exit must still fail.
const auditNonZeroExitCleanSummary = auditGate({
	status: 2,
	out: "Dafny auditor completed with 0 findings",
});
control(
	"NC-A-01",
	"audit: non-zero exit + clean summary is refused",
	auditNonZeroExitCleanSummary.ok === false &&
		auditNonZeroExitCleanSummary.findings === 0 &&
		auditNonZeroExitCleanSummary.reasons.some((r) => r.includes("exited 2")),
);

// A ZERO exit with findings must still fail.
const auditZeroExitFindings = auditGate({
	status: 0,
	out: "Dafny auditor completed with 3 findings",
});
control(
	"NC-A-02",
	"audit: zero exit + 3 findings is refused",
	auditZeroExitFindings.ok === false &&
		auditZeroExitFindings.findings === 3 &&
		auditZeroExitFindings.reasons.some((r) => r.includes("3 finding")),
);

// No completed count at all must fail (grep alone is not enough).
const auditNoCount = auditGate({ status: 0, out: "auditor output truncated" });
control(
	"NC-A-03",
	"audit: zero exit with no reported finding count is refused",
	auditNoCount.ok === false && auditNoCount.findings === -1,
);

// The genuine clean pair DOES pass (the gate is not reject-all).
const auditClean = auditGate({
	status: 0,
	out: "Dafny auditor completed with 0 findings",
});
control(
	"NC-A-04",
	"audit: zero exit + zero findings passes",
	auditClean.ok === true && auditClean.findings === 0,
);

// ---- verify gate ------------------------------------------------------------
const verifyNonZero = verifyGate({
	status: 4,
	out: "Dafny program verifier finished with 57 verified, 0 errors",
});
control(
	"NC-A-05",
	"verify: non-zero exit + clean summary is refused",
	verifyNonZero.ok === false,
);

const verifyErrors = verifyGate({
	status: 0,
	out: "Dafny program verifier finished with 57 verified, 2 errors",
});
control(
	"NC-A-06",
	"verify: zero exit + errors is refused",
	verifyErrors.ok === false && verifyErrors.findings === 2,
);

const verifyNoCount = verifyGate({ status: 0, out: "no summary line" });
control(
	"NC-A-07",
	"verify: zero exit without a clean count is refused",
	verifyNoCount.ok === false,
);

const verifyClean = verifyGate({
	status: 0,
	out: "Dafny program verifier finished with 8 verified, 0 errors",
});
control(
	"NC-A-08",
	"verify: zero exit + 0 errors passes",
	verifyClean.ok === true,
);

// ---- generic exit gate (compile / execute / production exporter) -------------
control(
	"NC-A-09",
	"translate: non-zero exit is refused",
	exitGate("dafny translate", { status: 3, out: "" }).ok === false,
);
control(
	"NC-A-10",
	"compiled harness execution: non-zero exit is refused",
	exitGate("compiled harness execution", { status: 1, out: "rows..." }).ok ===
		false,
);
control(
	"NC-A-11",
	"production exporter (vitest) : non-zero exit is refused",
	exitGate("production exporter", { status: 1, out: "FAIL" }).ok === false,
);
control(
	"NC-A-12",
	"a process that could not be spawned (status null) is refused",
	exitGate("production exporter", { status: null, out: "boom" }).ok === false,
);

const failed = controls.filter((entry) => !entry.passed);
const receipt = {
	act: "ACT-CLINEMM-MPS-02-C2",
	panel: "NC-A gate failure controls (controlled fake process results)",
	controls,
	passed: controls.length - failed.length,
	failed: failed.length,
	status: failed.length === 0 ? "PASS" : "FAIL",
};
process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`);
process.exit(receipt.status === "PASS" ? 0 : 1);
