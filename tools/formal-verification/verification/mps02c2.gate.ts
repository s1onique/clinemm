// ACT-CLINEMM-MPS-02-C2-HUB-IDENTITY-CONSERVATION-AND-DIRECT-EXECUTABLE-CORRESPONDENCE-01
//
// EXECUTABLE FAILURE CONTROLS for the correspondence runner.
//
// A receipt that reports `status` must never be able to PASS while a process
// exit or an audit finding is non-zero. These gates are pure functions over a
// CAPTURED process result so the negative controls (NC-A) can exercise them
// with controlled fake process-result inputs rather than a fabricated verifier
// run.
//
// Dafny's `audit` may legitimately complete with findings while the auditor
// itself reports completion; the Dafny documentation is explicit that a normal
// audit completion can have findings, so BOTH the process exit AND the finding
// count must be zero for a PASS.

export interface ProcessResult {
	/** Process exit status (`null` when the process could not be spawned). */
	status: number | null;
	/** Combined stdout + stderr. */
	out: string;
}

export interface GateVerdict {
	ok: boolean;
	findings: number;
	reasons: string[];
}

/** Dafny audit gate: requires exit 0 AND zero findings, never one of them. */
export function auditGate(result: ProcessResult): GateVerdict {
	const reasons: string[] = [];
	const countMatch = /Dafny auditor completed with (\d+) findings?/.exec(
		result.out,
	);
	const findings = countMatch ? Number(countMatch[1]) : -1;
	if (result.status !== 0) {
		reasons.push(`dafny audit exited ${String(result.status)}`);
	}
	if (findings !== 0) {
		reasons.push(
			findings < 0
				? "dafny audit did not report a completed finding count"
				: `dafny audit reported ${findings} finding(s)`,
		);
	}
	return { ok: reasons.length === 0, findings, reasons };
}

/** Dafny verify gate: requires exit 0 AND a clean verified/0-error report. */
export function verifyGate(result: ProcessResult): GateVerdict {
	const reasons: string[] = [];
	const match = /finished with (\d+) verified, (\d+) errors?/.exec(result.out);
	const verified = match ? Number(match[1]) : -1;
	const errors = match ? Number(match[2]) : -1;
	if (result.status !== 0) {
		reasons.push(`dafny verify exited ${String(result.status)}`);
	}
	if (verified < 0 || errors !== 0) {
		reasons.push(
			match
				? `dafny verify reported ${String(errors)} error(s)`
				: "dafny verify did not report a clean verified count",
		);
	}
	return { ok: reasons.length === 0, findings: errors, reasons };
}

/** Generic child-process gate: ANY non-zero exit fails closed. */
export function exitGate(label: string, result: ProcessResult): GateVerdict {
	const reasons: string[] = [];
	if (result.status !== 0) {
		reasons.push(`${label} exited ${String(result.status)}`);
	}
	return { ok: reasons.length === 0, findings: 0, reasons };
}
