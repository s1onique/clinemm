/**
 * ACT-CLINEMM-ALM-02-C5 (W1) — R1/R2/R3 receipt-integrity RED discriminators.
 *
 * Drives the SAME qualifying admission/comparator as the incumbent C4
 * correspondence runner (`evaluate`) with an otherwise valid, REAL-CHILD-BACKED
 * receipt tuple, mutates ONE property, and records the first failure cause.
 * Children are actually launched (compiled C2 E oracle + compiled C4 V relation).
 *
 * Usage: bun tools/formal-verification/verification/alm02c5.receipt-controls.ts [receipt.json]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import {
	admitSubject,
	type EvalInput,
	evaluate,
	LOAD_BEARING,
	type OracleRow,
	runChild,
	runRelation,
	typedFrom,
} from "./alm02c4.correspondence-runner";

const V_DIR = "tools/formal-verification/verification";
const FROZEN_C4_ROWS =
	".factory/evidence/ACT-CLINEMM-ALM-02-C4-OBSERVED-TRACE-CORRESPONDENCE-AND-CANONICAL-HOST-QUALIFICATION-01/w1/rows-c4-w1.jsonl";

function sha256(text: string | Buffer): string {
	return createHash("sha256").update(text).digest("hex");
}

function git(args: string[]): string {
	const r = spawnSync("git", args, { encoding: "utf8", timeout: 60_000 });
	if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed`);
	return r.stdout ?? "";
}

interface ControlOutcome {
	id: string;
	mutatedProperty: string;
	mutatedValue: string;
	expectedFirstCause: string;
	actualOk: boolean;
	actualCause: string | null;
	rejectedByIntendedCause: boolean;
}

function parseOracle(stdout: string): OracleRow[] {
	const rows: OracleRow[] = [];
	for (const line of stdout.split("\n")) {
		const t = line.trim();
		if (!t.startsWith("ALM02C2_ROW|")) continue;
		const p = t.split("|");
		if (p.length !== 6) continue;
		rows.push({
			key: p[1],
			shadow: p[2],
			admitted: p[3] === "true",
			cards: Number(p[4]),
			starts: Number(p[5]),
		});
	}
	return rows;
}

const receiptPath =
	process.argv[2] === undefined ? undefined : path.resolve(process.argv[2]);

const manifest = JSON.parse(
	readFileSync(
		path.join(V_DIR, "alm02c4.correspondence.manifest.json"),
		"utf-8",
	),
) as {
	parentRoster: string[];
	extraControls: Array<{ key: string }>;
};
const roster = {
	parents: manifest.parentRoster,
	extras: manifest.extraControls.map((c) => c.key),
};

const rowsText = readFileSync(FROZEN_C4_ROWS, "utf-8");
const rawLines = rowsText.split("\n").filter((l) => l.trim().length > 0);
const rowsSha = sha256(rowsText);
const policyPrefix = sha256(
	Buffer.concat([
		readFileSync(
			"sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts",
		),
		readFileSync(
			"sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts",
		),
	]),
).slice(0, 12);

const subject = admitSubject(LOAD_BEARING);

const oracleChild = runChild(
	[
		"dafny",
		"run",
		"--target:py",
		path.join(V_DIR, "alm02c2.correspondence-harness.dfy"),
	],
	null,
	"E",
);
const oracleRows = parseOracle(oracleChild.stdout);

const baseRelation = runRelation(typedFrom(rawLines), rowsSha);

const base: EvalInput = {
	rawLines,
	roster,
	policyPrefix,
	subject,
	oracleRows,
	oracleReceipt: oracleChild.receipt,
	oracleLaunch: oracleChild.launch,
	relation: baseRelation,
};

const normal = evaluate(base);
if (!normal.ok) {
	console.error("BASELINE NOT GREEN:", normal.cause, normal.checks);
	process.exit(2);
}

const controls: ControlOutcome[] = [];

function record(
	id: string,
	mutatedProperty: string,
	mutatedValue: string,
	expectedFirstCause: string,
	outcome: ReturnType<typeof evaluate>,
): void {
	controls.push({
		id,
		mutatedProperty,
		mutatedValue,
		expectedFirstCause,
		actualOk: outcome.ok,
		actualCause: outcome.cause,
		rejectedByIntendedCause:
			outcome.ok === false && outcome.cause === expectedFirstCause,
	});
}

// R1 — input-digest drift: valid child output/receipt, drift child-bound
// input digest (schema-valid hex, no E/V semantic change).
{
	const relation = {
		...baseRelation,
		receipt: { ...baseRelation.receipt, inputSha256: "0".repeat(64) },
	};
	record(
		"R1_input_digest_drift",
		"relation.receipt.inputSha256",
		`${rowsSha} -> ${"0".repeat(64)}`,
		"R1_input_binding",
		evaluate({ ...base, relation }),
	);
}

// R2 — output-digest tamper: rows/E/V values unchanged, declared stdout digest
// mutated so actual bytes and digest disagree.
{
	const relation = {
		...baseRelation,
		receipt: { ...baseRelation.receipt, stdoutSha256: "1".repeat(64) },
	};
	record(
		"R2_output_digest_tamper",
		"relation.receipt.stdoutSha256",
		`${baseRelation.receipt.stdoutSha256} -> ${"1".repeat(64)}`,
		"R2_output_binding",
		evaluate({ ...base, relation }),
	);
}

// R3 — stale-invocation receipt: previous successful invocation's receipt
// (different invocationId) presented as the current launch.
{
	const relation = {
		...baseRelation,
		receipt: {
			...baseRelation.receipt,
			invocationId: "00000000-0000-4000-8000-000000000000",
		},
	};
	record(
		"R3_stale_invocation_receipt",
		"relation.receipt.invocationId",
		`${baseRelation.receipt.invocationId} -> stale prior invocation`,
		"R3_current_occurrence",
		evaluate({ ...base, relation }),
	);
}

// R3b — cross-role substitution: the E oracle's own successful child receipt
// presented as the V relation child receipt (same argv prefix, success exit).
{
	const relation = { ...baseRelation, receipt: oracleChild.receipt };
	record(
		"R3b_cross_role_child_substitution",
		"relation.receipt (E oracle receipt)",
		"E oracle receipt substituted for V relation receipt",
		"R3_current_occurrence",
		evaluate({ ...base, relation }),
	);
}

const rejected = controls.filter((c) => c.rejectedByIntendedCause).length;
const out = {
	act: "ACT-CLINEMM-ALM-02-C5-RECEIPT-INTEGRITY-AND-FINAL-QUALIFICATION-CLOSURE-01",
	rowsPath: FROZEN_C4_ROWS,
	rowsSha256: rowsSha,
	head: git(["rev-parse", "HEAD"]).trim(),
	normal: {
		ok: normal.ok,
		cause: normal.cause,
		checkCount: normal.checks.length,
	},
	controls,
	controlCount: controls.length,
	controlsRejectedByIntendedCause: rejected,
};
const text = `${JSON.stringify(out, null, 2)}\n`;
if (receiptPath !== undefined) writeFileSync(receiptPath, text, "utf8");
console.log(text);
