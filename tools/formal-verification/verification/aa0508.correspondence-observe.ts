// ACT-CLINEMM-AA-05-08-HOST-OWNED-TOOLCHAIN-READINESS-DIAGNOSTICS-01
//
// OBSERVED-ROW PRODUCER for the executed correspondence comparator.
//
// Runs the REAL production TypeScript diagnostic module
// (apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts) on INERT fixture facts
// and emits observed rows JSON. NOTHING is executed as a shell payload; the
// production module is pure (no I/O, no subprocess, no environment read).
//
// Usage:
//   bun tools/formal-verification/verification/aa0508.correspondence-observe.ts [out.json]
import { writeFileSync } from "node:fs"
import { deriveToolchainFailureDiagnostic } from "../../../apps/vscode/src/sdk/toolchain-readiness-diagnostic"

interface Fixture {
	key: string
	terminalState:
		| "exited"
		| "cancelled"
		| "deadline_exceeded"
		| "spawn_failed"
		| "containment_failed"
		| "not_admitted"
		| "unknown"
	exitCode?: number
	output: string
	occurrenceId: string
}

// Frozen inert fixture roster (same keys as the oracle harness). The output
// text is UNTRUSTED and only used by the production classifier to decide what
// the command REPORTED.
const FIXTURES: Fixture[] = [
	{ key: "P1", terminalState: "exited", exitCode: 127, output: "zsh:1: command not found: bun", occurrenceId: "job-i04" },
	{ key: "P2", terminalState: "exited", exitCode: 0, output: "ok", occurrenceId: "job-p2" },
	{ key: "N1", terminalState: "exited", exitCode: 127, output: "opaque failure", occurrenceId: "job-n1" },
	{ key: "N2", terminalState: "exited", exitCode: 0, output: "bun is installed and available", occurrenceId: "job-n2" },
	{ key: "N3", terminalState: "exited", exitCode: 127, output: "zsh:1: command not found: bun", occurrenceId: "job-n3" },
	{ key: "N6", terminalState: "containment_failed", output: "", occurrenceId: "job-n6" },
	{ key: "N7A", terminalState: "spawn_failed", output: "", occurrenceId: "job-n7a" },
	{ key: "N7B", terminalState: "cancelled", output: "", occurrenceId: "job-n7b" },
]

const rows = FIXTURES.map((f) => {
	const d = deriveToolchainFailureDiagnostic({
		terminalState: f.terminalState,
		exitCode: f.exitCode,
		output: f.output,
		occurrenceId: f.occurrenceId,
	})
	return {
		id: f.key,
		attemptOutcome: d.attemptOutcome,
		reportedFailure: d.reportedFailure,
		readiness: d.readiness,
		occurrenceId: d.occurrenceId ?? "",
	}
})

const doc = {
	actId: "ACT-CLINEMM-AA-05-08-HOST-OWNED-TOOLCHAIN-READINESS-DIAGNOSTICS-01",
	source: "apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts",
	evidenceClass: "REAL_PRODUCTION_MODULE",
	rows,
}

const outPath = process.argv[2]
const json = JSON.stringify(doc, null, 1) + "\n"
if (outPath) {
	writeFileSync(outPath, json, "utf8")
}
console.log(json)
