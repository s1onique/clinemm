/**
 * ACT-CLINEMM-ESPC-02-C1 — F02/F08 proof-mutant receipts.
 * Copies each verified model to a temp file, applies ONE intended semantic
 * mutation, runs `dafny verify`, and requires a non-zero verification failure
 * (not a parse/type error). Restores nothing in-place (source untouched).
 */
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const DAFNY = process.env.DAFNY ?? "/run/current-system/sw/bin/dafny";
const sha256 = (v: string | Buffer) => createHash("sha256").update(v).digest("hex");
const dir = mkdtempSync(join(tmpdir(), "espc02c1-mutants-"));
const versionRun = spawnSync(DAFNY, ["--version"], { encoding: "utf8" });
const version = (versionRun.stdout + versionRun.stderr).trim();

interface MutantSpec {
	id: string;
	file: string;
	from: string;
	to: string;
	expectedFailure: string;
	expectedOutputMarkers: readonly string[];
	intendedReason: string;
}
const mutants: MutantSpec[] = [
	{
		id: "F02-M1-omit-eviction",
		file: "tools/formal-verification/verification/espc02c1.bounded-observation-history.dfy",
		from: "if |s| <= cap then s else s[|s| - cap ..]",
		to: "s",
		expectedFailure: "F02a_MergeCapacity",
		expectedOutputMarkers: ["TruncateTail", "errors"],
		intendedReason: "removing tail truncation violates the retained capacity bound",
	},
	{
		id: "F08-M-T1-bypass-continuation-guards",
		file: "tools/formal-verification/verification/espc02c1.terminal-absorption.dfy",
		// ACT-CLINEMM-ESPC-03-C1-C6: the anchor is the CURRENT (amended) Decide
		// composition, which no longer routes through the ContinuationPermitted
		// predicate. The mutation drops the guard that protects a REACHABLE
		// authorized intervention, so a terminal decision preempts it.
		from: "  else if o.authorizedInterventionReachable then Continue\n",
		to: "  else if false then Continue\n",
		expectedFailure: "F08a_NoPreemptAuthorizedIntervention",
		expectedOutputMarkers: ["Decide(o, p) == Continue", "errors"],
		intendedReason: "terminal decision preempts authorized intervention / permitted continuation",
	},
	{
		id: "F08-M-T2-dispatch-after-applied-terminal",
		file: "tools/formal-verification/verification/espc02c1.terminal-absorption.dfy",
		from: "!s.stopLatch && s.queuedWork > 0",
		to: "s.queuedWork > 0",
		expectedFailure: "F08c_ApplicationStopsAutonomousDispatch",
		expectedOutputMarkers: ["AutonomousDispatchAdmitted", "errors"],
		intendedReason: "dropping the stop-latch premise admits autonomous dispatch after applied terminal",
	},
];

const results = [];
for (const m of mutants) {
	const original = readFileSync(join(REPO, m.file), "utf8");
	const occurrences = original.split(m.from).length - 1;
	if (occurrences !== 1) {
		throw new Error(`${m.id}: mutation anchor occurrences=${occurrences}`);
	}
	const mutated = original.replace(m.from, m.to);
	const mutatedPath = join(dir, `${m.id}.dfy`);
	writeFileSync(mutatedPath, mutated);
	const run = spawnSync(DAFNY, ["verify", mutatedPath], {
		encoding: "utf8",
		timeout: 120_000,
	});
	const output = `${run.stdout}${run.stderr}`;
	const isVerificationError = run.status !== 0 && /Dafny program verifier finished with \d+ verified, [1-9]\d* errors/.test(output) && !/parse errors/.test(output);
	const hitExpected = m.expectedOutputMarkers.every((marker) => output.includes(marker));
	results.push({
		id: m.id,
		file: m.file,
		originalSha256: sha256(original),
		mutatedSha256: sha256(mutated),
		mutation: { from: m.from, to: m.to },
		expectedFailure: m.expectedFailure,
		expectedOutputMarkers: m.expectedOutputMarkers,
		intendedReason: m.intendedReason,
		dafnyExit: run.status,
		failedAsIntended: isVerificationError && hitExpected,
		outputTail: output.trim().split("\n").slice(-25).join("\n"),
	});
}
const report = {
	act: "ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01",
	dafny: DAFNY,
	version,
	mutants: results,
	allFailedAsIntended: results.every((r) => r.failedAsIntended),
};
const outPath =
	process.argv[2] ??
	join(
		REPO,
		".factory/evidence/ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01/w1-w2-mutants.json",
	);
writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);
for (const r of results) {
	console.log(`${r.id}: exit=${r.dafnyExit} failedAsIntended=${r.failedAsIntended}`);
}
console.log(`version=${version}`);
console.log(`receipt=${outPath}`);
process.exit(report.allFailedAsIntended ? 0 : 1);
