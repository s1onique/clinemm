/**
 * ACT-CLINEMM-ALM-02-C5 (W2) — per-guard necessity ablations on OWNED COPIES.
 *
 * For each required guard family a single load-bearing check is disabled in an
 * owned temporary copy of the final qualifying checker (never the committed
 * file), then the otherwise-valid positive and the intended negative are run
 * through the SAME evaluator. Records pre/altered/restored hashes. Where a
 * redundant guard masks another the observed masking cause is recorded
 * honestly; a complete-path survivor is only claimed when actually observed.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import type { EvalInput } from "./alm02c4.correspondence-runner";
import * as orig from "./alm02c4.correspondence-runner";
import { generateTraceDafny } from "./alm02c4.trace-admission";

const V_DIR = "tools/formal-verification/verification";
const C4_ROWS =
	".factory/evidence/ACT-CLINEMM-ALM-02-C4-OBSERVED-TRACE-CORRESPONDENCE-AND-CANONICAL-HOST-QUALIFICATION-01/w1/rows-c4-w1.jsonl";
const OUT =
	".factory/evidence/ACT-CLINEMM-ALM-02-C5-RECEIPT-INTEGRITY-AND-FINAL-QUALIFICATION-CLOSURE-01/w2/necessity-ablations.json";

function sha256(t: string | Buffer): string {
	return createHash("sha256").update(t).digest("hex");
}
function countOcc(src: string, sub: string): number {
	let n = 0;
	let i = src.indexOf(sub);
	while (i !== -1) {
		n += 1;
		i = src.indexOf(sub, i + sub.length);
	}
	return n;
}
interface OracleRowLite {
	key: string;
	shadow: string;
	admitted: boolean;
	cards: number;
	starts: number;
}
function parseOracle(stdout: string): OracleRowLite[] {
	const rows: OracleRowLite[] = [];
	for (const line of stdout.split("\n")) {
		const t = line.trim();
		if (!t.startsWith("ALM02C2_ROW|")) continue;
		const p = t.split("|");
		if (p.length !== 6) continue;
		rows.push({
			key: p[1] as string,
			shadow: p[2] as string,
			admitted: p[3] === "true",
			cards: Number(p[4]),
			starts: Number(p[5]),
		});
	}
	return rows;
}
function mutateRow(
	lines: string[],
	key: string,
	mutate: (r: Record<string, unknown>) => void,
): string[] {
	return lines.map((line) => {
		if (line.trim().length === 0) return line;
		const r = JSON.parse(line) as Record<string, unknown>;
		if (r.key !== key) return line;
		mutate(r);
		return JSON.stringify(r);
	});
}

const manifest = JSON.parse(
	readFileSync(
		path.join(V_DIR, "alm02c4.correspondence.manifest.json"),
		"utf-8",
	),
) as { parentRoster: string[]; extraControls: Array<{ key: string }> };
const roster = {
	parents: manifest.parentRoster,
	extras: manifest.extraControls.map((c) => c.key),
};
const rowsText = readFileSync(C4_ROWS, "utf-8");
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

const subject = orig.admitSubject(orig.LOAD_BEARING);
const oracleChild = orig.runChild(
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
const baseRelation = orig.runRelation(orig.typedFrom(rawLines), rowsSha);

const base: EvalInput = {
	rawLines,
	roster,
	policyPrefix,
	subject,
	oracleRows: oracleRows as unknown as EvalInput["oracleRows"],
	oracleReceipt: oracleChild.receipt,
	oracleLaunch: oracleChild.launch,
	relation: baseRelation,
};
const normal = orig.evaluate(base);
if (!normal.ok) {
	console.error("BASELINE NOT GREEN", normal.cause);
	process.exit(2);
}

// --- negative inputs (shared; identical interventions to the roster) ---------
const r1Neg: EvalInput = {
	...base,
	relation: {
		...baseRelation,
		receipt: { ...baseRelation.receipt, inputSha256: "0".repeat(64) },
	},
};
const r2Neg: EvalInput = {
	...base,
	relation: {
		...baseRelation,
		receipt: { ...baseRelation.receipt, stdoutSha256: "1".repeat(64) },
	},
};
const r3Neg: EvalInput = {
	...base,
	relation: {
		...baseRelation,
		receipt: {
			...baseRelation.receipt,
			invocationId: "00000000-0000-4000-8000-000000000000",
		},
	},
};
const prepareNeg: EvalInput = {
	...base,
	typedOverride: new Map<string, Record<string, unknown>>([
		["C3-AP2.decline", { prepareAttempts: 1 }],
	]),
};
const reserveNeg: EvalInput = {
	...base,
	typedOverride: new Map<string, Record<string, unknown>>([
		["C4-EX2.learn-reserve-refused", { reservationSucceeded: true }],
	]),
};
const dupNeg: EvalInput = {
	...base,
	rawLines: rawLines.map((l) => {
		if (l.trim().length === 0) return l;
		const r = JSON.parse(l) as Record<string, unknown>;
		if (r.key !== "F03") return l;
		return `${l.slice(0, -1)},"deliveredMarker":${JSON.stringify(r.deliveredMarker)}}`;
	}),
};
const declineLines = mutateRow(rawLines, "C3-AP2.decline", (r) => {
	r.starts = 1;
});
const declineRelation = orig.runRelation(
	orig.typedFrom(declineLines),
	sha256(declineLines.join("\n")),
);
const declineNeg: EvalInput = {
	...base,
	rawLines: declineLines,
	relation: declineRelation,
};

const runnerPath = path.join(V_DIR, "alm02c4.correspondence-runner.ts");
const traceAdmissionPath = path.join(V_DIR, "alm02c4.trace-admission.ts");
const preRunner = sha256(readFileSync(runnerPath));
const preTraceAdmission = sha256(readFileSync(traceAdmissionPath));

function replaceOnce(
	src: string,
	oldText: string,
	newText: string,
	id: string,
): string {
	const n = countOcc(src, oldText);
	if (n !== 1)
		throw new Error(`ablation ${id}: expected 1 occurrence, got ${n}`);
	return src.replace(oldText, newText);
}

interface RunnerAblationSpec {
	id: string;
	family: string;
	guard: string;
	oldText: string;
	newText: string;
	negInput: EvalInput;
	expectedOriginalCause: string;
	expectSurvivor: boolean;
	masks?: string[];
}

const runnerAblations: RunnerAblationSpec[] = [
	{
		id: "ABL_PROV_R1_input_digest",
		family: "provenance",
		guard: "finishEval V input-digest binding (R1_input_binding)",
		oldText:
			'\tif (rr.inputSha256 !== vlaunch.inputSha256) return fail("R1_input_binding");\n',
		newText: "\t/* ABLATED R1_input_binding */\n",
		negInput: r1Neg,
		expectedOriginalCause: "R1_input_binding",
		expectSurvivor: true,
	},
	{
		id: "ABL_PROV_R2_output_digest",
		family: "provenance",
		guard: "finishEval V output-digest binding (R2_output_binding)",
		oldText:
			'\tif (rr.stdoutSha256 !== vlaunch.stdoutSha256)\n\t\treturn fail("R2_output_binding");\n',
		newText: "\t/* ABLATED R2_output_binding */\n",
		negInput: r2Neg,
		expectedOriginalCause: "R2_output_binding",
		expectSurvivor: true,
	},
	{
		id: "ABL_PROV_R3_current_occurrence",
		family: "provenance",
		guard: "finishEval V launch-occurrence binding (R3_current_occurrence)",
		oldText:
			'\tif (rr.invocationId !== vlaunch.invocationId)\n\t\treturn fail("R3_current_occurrence");\n',
		newText: "\t/* ABLATED R3_current_occurrence */\n",
		negInput: r3Neg,
		expectedOriginalCause: "R3_current_occurrence",
		expectSurvivor: true,
	},
	{
		id: "ABL_PROJ_prepare_count",
		family: "trace-projection",
		guard: "T_projection_fidelity prepareAttempts clause",
		oldText: "\t\t\td.typed.prepareAttempts !== honest.prepareAttempts ||\n",
		newText: "\t\t\tfalse ||\n",
		negInput: prepareNeg,
		expectedOriginalCause: "T_projection_fidelity",
		expectSurvivor: true,
	},
	{
		id: "ABL_PROJ_reservation_truth",
		family: "trace-projection",
		guard: "T_projection_fidelity reservationSucceeded clause",
		oldText:
			"\t\t\td.typed.reservationSucceeded !== res.some((r) => r.returned === true)\n\t\t) {\n",
		newText: "\t\t\tfalse\n\t\t) {\n",
		negInput: reserveNeg,
		expectedOriginalCause: "T_projection_fidelity",
		expectSurvivor: true,
	},
	{
		id: "ABL_T_duplicate_key_guard",
		family: "structural-conservation",
		guard: "assertNoDuplicateJsonKeys (C2 duplicate-property / C3 X03)",
		oldText: "\t\t\tassertNoDuplicateJsonKeys(line, peek.key);\n",
		newText: "\t\t\t/* ABLATED duplicate-key guard */\n",
		negInput: dupNeg,
		expectedOriginalCause: "T_duplicate_or_decode",
		expectSurvivor: true,
	},
	{
		id: "ABL_V_runner_within_bound",
		family: "compiled-relation",
		guard: "finishEval per-row V withinBound admission",
		oldText: `\t\tif (!rel.withinBound) return fail(\`V_within_bound:\${d.key}\`);\n`,
		newText: "\t\t/* ABLATED V_within_bound */\n",
		negInput: declineNeg,
		expectedOriginalCause: "V_within_bound:C3-AP2.decline",
		expectSurvivor: false,
		masks: [
			"V_permitted_below_observed:C3-AP2.decline",
			"V_trace_out_of_bound",
		],
	},
	{
		id: "ABL_V_runner_permitted_below_observed",
		family: "compiled-relation",
		guard: "finishEval V permittedStarts<observedStarts admission",
		oldText: `\t\tif (rel.observedStarts > 0 && rel.permittedStarts < rel.observedStarts) {\n\t\t\treturn fail(\`V_permitted_below_observed:\${d.key}\`);\n\t\t}\n`,
		newText: "\t\t/* ABLATED V_permitted_below_observed */\n",
		negInput: declineNeg,
		expectedOriginalCause: "V_within_bound:C3-AP2.decline",
		expectSurvivor: false,
		masks: ["V_within_bound:C3-AP2.decline"],
	},
	{
		id: "ABL_V_runner_trace_inbound",
		family: "compiled-relation",
		guard: "finishEval trace-level inBound admission",
		oldText:
			'\tif (!relation.trace.inBound) return fail("V_trace_out_of_bound");\n',
		newText: "\t/* ABLATED V_trace_out_of_bound */\n",
		negInput: declineNeg,
		expectedOriginalCause: "V_within_bound:C3-AP2.decline",
		expectSurvivor: false,
		masks: ["V_within_bound:C3-AP2.decline"],
	},
];

interface AblationResult {
	id: string;
	family: string;
	guard: string;
	preSha256: string;
	alteredSha256: string;
	restoredSha256: string;
	restoredByteIdentical: boolean;
	positiveWithGuardAbsent: { ok: boolean; cause: string | null };
	negativeOriginal: { ok: boolean; cause: string | null };
	negativeWithGuardAbsent: { ok: boolean; cause: string | null };
	outcome: "SURVIVOR" | "MASKED" | "UNEXPECTED";
	maskedBy?: string[];
}

const results: AblationResult[] = [];
for (const spec of runnerAblations) {
	const src = readFileSync(runnerPath, "utf-8");
	const altered = replaceOnce(src, spec.oldText, spec.newText, spec.id);
	const copyPath = path.join(V_DIR, `alm02c5_ablate_${spec.id}.ts`);
	writeFileSync(copyPath, altered, "utf-8");
	let mod: {
		evaluate: (i: EvalInput) => { ok: boolean; cause: string | null };
	};
	try {
		mod = (await import(pathToFileURL(path.resolve(copyPath)).href)) as {
			evaluate: (i: EvalInput) => { ok: boolean; cause: string | null };
		};
	} catch (e) {
		rmSync(copyPath, { force: true });
		throw e;
	}
	const alteredSha = sha256(altered);
	const positiveAltered = mod.evaluate(base);
	const negativeAltered = mod.evaluate(spec.negInput);
	// Restore the owned copy to byte-identical committed bytes and verify.
	writeFileSync(copyPath, src, "utf-8");
	const restoredSha = sha256(readFileSync(copyPath));
	const restoredByteIdentical = restoredSha === preRunner;
	rmSync(copyPath, { force: true });
	const negativeOriginal = orig.evaluate(spec.negInput);
	const outcome: AblationResult["outcome"] = negativeAltered.ok
		? "SURVIVOR"
		: spec.expectSurvivor
			? "UNEXPECTED"
			: "MASKED";
	results.push({
		id: spec.id,
		family: spec.family,
		guard: spec.guard,
		preSha256: preRunner,
		alteredSha256: alteredSha,
		restoredSha256: restoredSha,
		restoredByteIdentical,
		positiveWithGuardAbsent: {
			ok: positiveAltered.ok,
			cause: positiveAltered.cause,
		},
		negativeOriginal: {
			ok: negativeOriginal.ok,
			cause: negativeOriginal.cause,
		},
		negativeWithGuardAbsent: {
			ok: negativeAltered.ok,
			cause: negativeAltered.cause,
		},
		outcome,
		maskedBy: negativeAltered.ok ? undefined : spec.masks,
	});
}

// --- family 3: compiled V predicate ablation on an OWNED COPY of the model ---
// The frozen .dfy stays byte-identical; only an owned temp copy weakens the
// licensed-start bound (PermittedStarts) so the compiled child reports an
// in-bound result for the forged decline start. Proves the actual compiled V
// predicate result — not only the local TS assertions — is load-bearing.
function parseRelationOut(stdout: string) {
	const rows: Array<Record<string, unknown>> = [];
	let trace: Record<string, unknown> | null = null;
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
	return { rows, trace };
}

const modelPath = path.join(V_DIR, "alm02c4.observed-relation.dfy");
const harnessPath = path.join(V_DIR, "alm02c4.relation-harness.dfy");
const modelSrc = readFileSync(modelPath, "utf-8");
const harnessSrc = readFileSync(harnessPath, "utf-8");
const modelPre = sha256(modelSrc);
const harnessPre = sha256(harnessSrc);
const oldPermitted = [
	"function PermittedStarts(o: TraceOccurrence): nat {",
	"  if ChronologyHolds(o) &&",
	"    (OrdinaryAllowAdmits(o) || HumanConfirmedAdmits(o) || LearnAdmittedAdmits(o))",
	"  then 1",
	"  else 0",
	"}",
].join("\n");
const newPermitted = [
	"function PermittedStarts(o: TraceOccurrence): nat {",
	"  o.observedStarts",
	"}",
].join("\n");
if (countOcc(modelSrc, oldPermitted) !== 1)
	throw new Error("compiled-ablation: PermittedStarts pattern not unique");
const alteredModel = modelSrc.replace(oldPermitted, newPermitted);
const alteredModelSha = sha256(alteredModel);

function runCompiledRelation(
	modelText: string,
	lines: string[],
): NonNullable<EvalInput["relation"]> {
	const tmp = mkdtempSync(path.join(os.tmpdir(), "alm02c5-ablate-model-"));
	try {
		const tModel = path.join(tmp, "alm02c4.observed-relation.dfy");
		const tHarness = path.join(tmp, "alm02c4.relation-harness.dfy");
		writeFileSync(tModel, modelText, "utf-8");
		writeFileSync(tHarness, harnessSrc, "utf-8");
		const inputSha = sha256(lines.join("\n"));
		const dfy = generateTraceDafny(orig.typedFrom(lines), tHarness, inputSha);
		const traceFile = path.join(tmp, "trace.dfy");
		writeFileSync(traceFile, dfy, "utf-8");
		const child = orig.runChild(
			["dafny", "run", "--target:py", "--no-verify", traceFile],
			inputSha,
			"V",
		);
		const parsed = parseRelationOut(child.stdout);
		return {
			receipt: child.receipt,
			launch: { ...child.launch, generatedTraceSha256: sha256(dfy) },
			rows: parsed.rows as unknown as NonNullable<
				EvalInput["relation"]
			>["rows"],
			trace: parsed.trace as unknown as NonNullable<
				EvalInput["relation"]
			>["trace"],
		};
	} finally {
		rmSync(tmp, { recursive: true, force: true });
	}
}

const weakenedBaseRelation = runCompiledRelation(alteredModel, rawLines);
const weakenedDeclineRelation = runCompiledRelation(alteredModel, declineLines);
const compiledPositive = orig.evaluate({
	...base,
	relation: weakenedBaseRelation,
});
const compiledNegative = orig.evaluate({
	...base,
	rawLines: declineLines,
	relation: weakenedDeclineRelation,
});
const modelPost = sha256(readFileSync(modelPath));
const harnessPost = sha256(readFileSync(harnessPath));

interface CompiledAblationResult {
	id: string;
	family: string;
	guard: string;
	modelPreSha256: string;
	modelAlteredSha256: string;
	modelPostSha256: string;
	restoredByteIdentical: boolean;
	positiveOk: boolean;
	negativeOk: boolean;
	negativeCause: string | null;
	postRestoreOriginalCause: string | null;
	outcome: "SURVIVOR" | "MASKED" | "UNEXPECTED";
}

const compiledAblation: CompiledAblationResult = {
	id: "ABL_COMPILED_PermittedStarts_bound",
	family: "compiled-relation",
	guard:
		"verified PermittedStarts licensed-start bound (compiled child result)",
	modelPreSha256: modelPre,
	modelAlteredSha256: alteredModelSha,
	modelPostSha256: modelPost,
	restoredByteIdentical: modelPre === modelPost,
	positiveOk: compiledPositive.ok,
	negativeOk: compiledNegative.ok,
	negativeCause: compiledNegative.cause,
	postRestoreOriginalCause: orig.evaluate(declineNeg).cause,
	outcome: compiledNegative.ok ? "SURVIVOR" : "UNEXPECTED",
};

const survivors = results.filter((r) => r.outcome === "SURVIVOR").length;
const masked = results.filter((r) => r.outcome === "MASKED").length;
const unexpected =
	results.filter((r) => r.outcome === "UNEXPECTED").length +
	(compiledAblation.outcome === "UNEXPECTED" ? 1 : 0);

const conservation = {
	note: "Original C2 duplicate-property and C3 X guard necessity conservation; C3 historical ablation results retained, not counted as new.",
	c2DuplicateProperty: {
		freshControl: "duplicate_json_property (w2/control-roster.json)",
		guard: "assertNoDuplicateJsonKeys (strict decoded duplicate key)",
		c5FreshAblation: "ABL_T_duplicate_key_guard",
		c5AblationOutcome:
			results.find((r) => r.id === "ABL_T_duplicate_key_guard")?.outcome ??
			null,
	},
	c3X: [
		{
			id: "X01_decline_forged_start",
			freshControl: "w2/control-roster.json",
			c5GuardAblations: [
				"ABL_COMPILED_PermittedStarts_bound",
				"ABL_V_runner_within_bound",
				"ABL_V_runner_permitted_below_observed",
				"ABL_V_runner_trace_inbound",
			],
			historicalAblation:
				"C3 w3-guards.txt exactApprovalGuard (retained, not new)",
		},
		{
			id: "X02_string_count",
			freshControl: "w2/control-roster.json",
			c5Guard: "strict numeric type guard (trace-admission num)",
			historicalAblation:
				"C3 w3-guards.txt noNumericCoercion (retained, not new)",
		},
		{
			id: "X03_conflicting_escaped_duplicate_key",
			freshControl: "w2/control-roster.json",
			c5GuardAblation: "ABL_T_duplicate_key_guard",
			historicalAblation:
				"C3 w3-guards.txt strictDecodedKeys (retained, not new)",
		},
		{
			id: "X04_extra_oracle_row",
			freshControl: "w2/control-roster.json",
			c5Guard: "E_extra_oracle_row oracle key roster admission",
			historicalAblation:
				"C3 w3-guards.txt rosterExactOracle (retained, not new)",
		},
	],
};

const summary = {
	act: "ACT-CLINEMM-ALM-02-C5-RECEIPT-INTEGRITY-AND-FINAL-QUALIFICATION-CLOSURE-01",
	runnerPreSha256: preRunner,
	traceAdmissionPreSha256: preTraceAdmission,
	traceAdmissionPostSha256: sha256(readFileSync(traceAdmissionPath)),
	runnerPostSha256: sha256(readFileSync(runnerPath)),
	modelPreSha256: modelPre,
	modelPostSha256: modelPost,
	modelRestoredByteIdentical: modelPre === modelPost,
	harnessPreSha256: harnessPre,
	harnessPostSha256: harnessPost,
	normalPositiveOk: normal.ok,
	ablationCount: results.length,
	survivorCount: survivors,
	maskedCount: masked,
	unexpectedCount: unexpected,
	results,
	compiledAblation,
	conservation,
};
writeFileSync(OUT, JSON.stringify(summary, null, 2), "utf-8");
console.log(
	JSON.stringify(
		{
			ablationCount: results.length,
			survivorCount: survivors,
			maskedCount: masked,
			unexpectedCount: unexpected,
			normalPositiveOk: normal.ok,
			compiledAblation: {
				id: compiledAblation.id,
				outcome: compiledAblation.outcome,
				positiveOk: compiledAblation.positiveOk,
				negativeOk: compiledAblation.negativeOk,
				restoredByteIdentical: compiledAblation.restoredByteIdentical,
			},
		},
		null,
		2,
	),
);
if (unexpected > 0) process.exit(1);
