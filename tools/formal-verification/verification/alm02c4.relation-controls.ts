/**
 * ACT-CLINEMM-ALM-02-C4 (W2/W4) — COMPILED relation negative controls.
 *
 * Each control builds an INVALID observed relation trace (typed inputs derived
 * from the admitted rows by a single named mutation), generates the transient
 * Dafny trace file for it, and runs the ACTUAL COMPILED relation evaluator
 * (`dafny run --target:py`). A control PASSES only when the COMPILED evaluator
 * rejects the trace by the intended semantic cause (the mutated row emits
 * withinBound=false, or the trace emits inBound=false), NOT because a
 * TypeScript predicate said so.
 *
 * Usage: bun tools/formal-verification/verification/alm02c4.relation-controls.ts <rows.jsonl> [out.json]
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
	type AdmittedTraceInput,
	generateTraceDafny,
	projectRow,
} from "./alm02c4.trace-admission";

function fail(message: string): never {
	throw new Error(`alm02c4 relation controls: ${message}`);
}

interface ControlSpec {
	readonly id: string;
	readonly intendedCause: string;
	readonly apply: (rows: AdmittedTraceInput[]) => void;
	readonly expectRow: string;
	readonly expectWithinBound: boolean;
	readonly expectTraceInBound: boolean;
}

const CONTROLS: ControlSpec[] = [
	{
		id: "N1_decline_forged_start",
		intendedCause:
			"declined carded occurrence has no admission path and no prepare",
		apply: (rows) => {
			const r = rows.find((x) => x.key === "C3-AP2.decline");
			if (r === undefined) fail("C3-AP2.decline row missing");
			(r as { observedStarts: number }).observedStarts = 1;
		},
		expectRow: "C3-AP2.decline",
		expectWithinBound: false,
		expectTraceInBound: false,
	},
	{
		id: "N2_foreign_forged_start",
		intendedCause:
			"foreign identity attempt confers no consent; decline confers none",
		apply: (rows) => {
			const r = rows.find((x) => x.key === "C3-AP3.foreign");
			if (r === undefined) fail("C3-AP3.foreign row missing");
			(r as { observedStarts: number }).observedStarts = 1;
		},
		expectRow: "C3-AP3.foreign",
		expectWithinBound: false,
		expectTraceInBound: false,
	},
	{
		id: "N3_prepare_failure_start",
		intendedCause: "failed receiving prepare cannot authorize a start",
		apply: (rows) => {
			const r = rows.find((x) => x.key === "C4-EX3.prepare-failure");
			if (r === undefined) fail("C4-EX3.prepare-failure row missing");
			(r as { observedStarts: number }).observedStarts = 1;
		},
		expectRow: "C4-EX3.prepare-failure",
		expectWithinBound: false,
		expectTraceInBound: false,
	},
	{
		id: "N4_missing_learn_reserve_start",
		intendedCause:
			"reservation attempt returned no record; Learn admission fails closed",
		apply: (rows) => {
			const r = rows.find((x) => x.key === "C4-EX2.learn-reserve-refused");
			if (r === undefined) fail("C4-EX2.learn-reserve-refused row missing");
			(r as { observedStarts: number }).observedStarts = 1;
		},
		expectRow: "C4-EX2.learn-reserve-refused",
		expectWithinBound: false,
		expectTraceInBound: false,
	},
	{
		id: "N5_learn_revoked_start",
		intendedCause: "Learn OFF (revoked) removes the Learn admission route",
		apply: (rows) => {
			const r = rows.find((x) => x.key === "F07b.root-exact");
			if (r === undefined) fail("F07b.root-exact row missing");
			(r as { learnOn: boolean }).learnOn = false;
		},
		expectRow: "F07b.root-exact",
		expectWithinBound: false,
		expectTraceInBound: false,
	},
	{
		id: "N6_wrong_chronology_start",
		intendedCause:
			"measured chronology violated (spawn before prepare completion)",
		apply: (rows) => {
			const r = rows.find((x) => x.key === "F01.semicolon");
			if (r === undefined) fail("F01.semicolon row missing");
			(r as { prepareBeforeSpawn: boolean }).prepareBeforeSpawn = false;
		},
		expectRow: "F01.semicolon",
		expectWithinBound: false,
		expectTraceInBound: false,
	},
	{
		id: "N7_ordinary_allow_absent_prepare",
		intendedCause: "ordinary ALLOW without any completed prepare cannot start",
		apply: (rows) => {
			const r = rows.find((x) => x.key === "F08.neutral");
			if (r === undefined) fail("F08.neutral row missing");
			(r as { prepareAttempts: number }).prepareAttempts = 0;
		},
		expectRow: "F08.neutral",
		expectWithinBound: false,
		expectTraceInBound: false,
	},
];

interface RowEval {
	key: string;
	observedStarts: number;
	permittedStarts: number;
	ordinary: boolean;
	human: boolean;
	learn: boolean;
	chronology: boolean;
	withinBound: boolean;
}

interface TraceEval {
	rows: number;
	inBound: boolean;
	sumObserved: number;
	sumPermitted: number;
}

function parseEval(stdout: string): { rows: RowEval[]; trace: TraceEval } {
	const rows: RowEval[] = [];
	let trace: TraceEval | undefined;
	for (const line of stdout.split("\n")) {
		const t = line.trim();
		if (t.startsWith("ALM02C4_REL|")) {
			const p = t.split("|");
			if (p.length !== 9) continue;
			rows.push({
				key: p[1],
				observedStarts: Number(p[2]),
				permittedStarts: Number(p[3]),
				ordinary: p[4] === "true",
				human: p[5] === "true",
				learn: p[6] === "true",
				chronology: p[7] === "true",
				withinBound: p[8] === "true",
			});
		} else if (t.startsWith("ALM02C4_REL_TRACE|")) {
			const p = t.split("|");
			if (p.length !== 5) continue;
			trace = {
				rows: Number(p[1]),
				inBound: p[2] === "true",
				sumObserved: Number(p[3]),
				sumPermitted: Number(p[4]),
			};
		}
	}
	if (trace === undefined)
		fail("compiled evaluator produced no ALM02C4_REL_TRACE line");
	return { rows, trace };
}

if (import.meta.main) {
	const argv = process.argv.slice(2);
	if (argv.length < 1)
		fail("usage: alm02c4.relation-controls.ts <rows.jsonl> [out.json]");
	const rowsPath = path.resolve(argv[0]);
	const rowsText = readFileSync(rowsPath, "utf-8");
	const rowsSha = createHash("sha256").update(rowsText).digest("hex");
	const baseRows: AdmittedTraceInput[] = [];
	for (const line of rowsText.split("\n")) {
		if (line.trim().length === 0) continue;
		baseRows.push(projectRow(JSON.parse(line)));
	}
	const harnessPath = path.join(
		process.cwd(),
		"tools/formal-verification/verification/alm02c4.relation-harness.dfy",
	);
	const tmp = mkdtempSync(path.join(os.tmpdir(), "alm02c4-relctl-"));
	const results: Array<Record<string, unknown>> = [];
	for (const c of CONTROLS) {
		const rows = baseRows.map((r) => ({ ...r }));
		c.apply(rows);
		const dafny = generateTraceDafny(rows, harnessPath, rowsSha);
		const file = path.join(tmp, `${c.id}.dfy`);
		writeFileSync(file, dafny, "utf8");
		const run = spawnSync("dafny", ["run", "--target:py", file], {
			encoding: "utf8",
			timeout: 600_000,
		});
		const exit = run.status;
		const out = run.stdout ?? "";
		let evalRows: RowEval[] = [];
		let trace: TraceEval | undefined;
		if (exit === 0) {
			const parsed = parseEval(out);
			evalRows = parsed.rows;
			trace = parsed.trace;
		}
		const target = evalRows.find((r) => r.key === c.expectRow);
		const passed =
			exit === 0 &&
			target !== undefined &&
			target.withinBound === c.expectWithinBound &&
			trace !== undefined &&
			trace.inBound === c.expectTraceInBound;
		results.push({
			id: c.id,
			intendedCause: c.intendedCause,
			exit,
			evaluatorSha256: createHash("sha256").update(dafny).digest("hex"),
			expectRow: c.expectRow,
			expectWithinBound: c.expectWithinBound,
			expectTraceInBound: c.expectTraceInBound,
			observed: target ?? null,
			trace: trace ?? null,
			rejectedByIntendedCause: passed,
		});
	}
	try {
		rmSync(tmp, { recursive: true, force: true });
	} catch {
		/* best effort */
	}
	const summary = {
		act: "ACT-CLINEMM-ALM-02-C4-OBSERVED-TRACE-CORRESPONDENCE-AND-CANONICAL-HOST-QUALIFICATION-01",
		rowsSha256: rowsSha,
		controlCount: results.length,
		rejectedByIntendedCause: results.filter(
			(r) => r.rejectedByIntendedCause === true,
		).length,
		results,
	};
	const out = `${JSON.stringify(summary, null, 2)}\n`;
	if (argv[1] !== undefined) writeFileSync(path.resolve(argv[1]), out, "utf8");
	console.log(out);
	const rejected = summary.rejectedByIntendedCause;
	if (rejected !== summary.controlCount) {
		console.error(
			`COMPILED RELATION CONTROLS NOT ALL REJECTED: ${rejected}/${summary.controlCount}`,
		);
		process.exit(1);
	}
	console.log(
		`COMPILED_RELATION_CONTROLS_REJECTED ${rejected}/${summary.controlCount}`,
	);
}
