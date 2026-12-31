// ACT-CLINEMM-CTX-01-C1 — SEMANTIC MUTATION CAMPAIGN for the CTX-01 formal model.
//
// Each variant mutates ONE CTX-OWNED DECISION in a DISPOSABLE copy of the
// verified model, then runs the appropriate VERIFYING/DIFFERENTIAL witness on
// that variant only:
//
//   - `dafny translate js --include-runtime` (verification ENABLED) compiles the
//     mutant. A proof failure is a PROOF_DETECTED kill: the model's own
//     obligation caught the semantic change.
//   - when the mutant still compiles, the compiled ORACLE is executed and the
//     REAL production correspondence runner compares its rows against the
//     production accumulator. A non-zero exit is a DIFFERENTIAL_DETECTED kill.
//   - exit 0 = SURVIVED (a real residual).
//
// The baseline model file is NEVER modified: every variant is written under a
// disposable root that is removed afterwards.
//
//   ~/.bun/bin/bun tools/formal-verification/verification/ctx01c1.mutation-campaign.ts <out.json>
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = "tools/formal-verification";
const MODEL = `${ROOT}/verification/ctx01c1.context-accounting.dfy`;
const HARNESS = `${ROOT}/verification/ctx01c1.correspondence-harness.dfy`;
const RUNNER = `${ROOT}/verification/ctx01c1.correspondence.ts`;
const DISPOSABLE = `${ROOT}/.ctx01mutants`;

interface Edit {
	readonly old: string;
	readonly new: string;
	readonly all?: boolean;
}

interface ModelMutant {
	readonly id: string;
	readonly target: string;
	readonly clause: string;
	/** Which verified artifact the mutation is applied to. Default: the model. */
	readonly file?: "model" | "harness";
	readonly edits: readonly Edit[];
}

/** The FROZEN roster — declared BEFORE execution. */
const MUTANTS: readonly ModelMutant[] = [
	{
		id: "M01",
		target: "Admit: a repeat delivery/stage is charged as a NEW occurrence (fresh record)",
		clause: "F02 / Q04 / Q13 / Q14",
		edits: [{ old: "    var rec := Merge(a.occurrences[o.key], o);", new: "    var rec := FreshRecord(o);" }],
	},
	{
		id: "M02",
		target: "ScopeKey: join across subject/incarnation (incarnation dropped from the subject key)",
		clause: "F01 / Q16",
		edits: [{ old: "  session * 1000000 + incarnation", new: "  session" }],
	},
	{
		id: "M03",
		target: "Admit: distinct occurrences collapse onto ONE identity (equal-payload dedupe)",
		clause: "F02 / Q13",
		edits: [
			{
				old: "    Acc(a.occurrences[o.key := rec], a.order + [o.key], a.overflow, a.lostPriorEvidence,",
				new: "    Acc(a.occurrences[1 := rec], a.order + [o.key], a.overflow, a.lostPriorEvidence,",
			},
		],
	},
	{
		id: "M04",
		target: "MergeOccupancy: a DENIAL falls back to the aggregate expenditure as occupancy",
		clause: "F03 / Q12 / Q17",
		edits: [
			{
				old: "    if rec.occupancy == NoNat && !rec.occupancyDenied then rec.(occupancyDenied := true)",
				new: "    if rec.occupancy == NoNat && !rec.occupancyDenied then rec.(occupancyDenied := true, occupancy := rec.reportedInput)",
			},
		],
	},
	{
		id: "M05",
		target: "Project: an UNAVAILABLE compaction metric is published as a measured zero",
		clause: "F03 / F08 / Q05 / Q20",
		edits: [
			{
				old: "    if compCov == CovAvailable then SomeNat(|a.compactionIds|) else NoNat)",
				new: "    if compCov == CovAvailable then SomeNat(|a.compactionIds|) else SomeNat(0))",
			},
		],
	},
	{
		id: "M06",
		target: "OccCoverage: lost evidence (overflow/eviction) still promotes to EXACT",
		clause: "F04 / Q06 / Q15",
		edits: [{ old: "  else if known == total && absent == 0 && !lost then CovAvailable", new: "  else if known == total && absent == 0 then CovAvailable" }],
	},
	{
		id: "M07",
		target: "ScanStep: the PEAK is associated with NO capacity (wrong model/capacity association)",
		clause: "F05 / Q01 / Q18",
		edits: [
			{
				old: "    s3.(peak := rec.occupancy, peakKey := SomeNat(k), peakModel := rec.modelId,\n      peakCap := rec.capacity)",
				new: "    s3.(peak := rec.occupancy, peakKey := SomeNat(k), peakModel := rec.modelId,\n      peakCap := NoNat)",
			},
		],
	},
	{
		id: "M08",
		target: "Cut/Intake: a CUT subject is neither frozen nor retired, so late intake reopens it",
		clause: "F01 / F06 / Q02 / Q21",
		edits: [
			{ old: "    var frozen := a.(frozen := true);", new: "    var frozen := a;", all: true },
			{
				old: "function Intake(l: Lifecycle, o: Observation): Lifecycle {\n  match l\n  case Live(a) => Live(Admit(a, o))\n  case Retired(a) => Retired(a)",
				new: "function Intake(l: Lifecycle, o: Observation): Lifecycle {\n  match l\n  case Live(a) => Live(Admit(a, o))\n  case Retired(a) => Live(Admit(a, o))",
			},
		],
	},
	{
		id: "M09",
		target: "OccupancyPercentage: wrong rounding (CEILED instead of FLOORED)",
		clause: "F08 / Q19",
		edits: [
			{
				old: "  else (value / capacity) * 100 + ((value % capacity) * 100) / capacity",
				new: "  else (value / capacity) * 100 + (((value % capacity) * 100) + capacity - 1) / capacity",
			},
		],
	},
	{
		id: "M10",
		target: "Cut: the terminal gate is bypassed (the subject stays LIVE and unfrozen)",
		clause: "F06 / Q02 / Q21",
		edits: [
			{
				old: "function Cut(l: Lifecycle): CutOut {\n  match l\n  case Live(a) =>\n    var frozen := a.(frozen := true);\n    CutOut(Retired(frozen), Project(frozen))\n  case Retired(a) =>\n    var frozen := a.(frozen := true);\n    CutOut(Retired(frozen), Project(frozen))",
				new: "function Cut(l: Lifecycle): CutOut {\n  match l\n  case Live(a) =>\n    var frozen := a;\n    CutOut(Live(frozen), Project(frozen))\n  case Retired(a) =>\n    var frozen := a;\n    CutOut(Live(frozen), Project(frozen))",
			},
		],
	},
	{
		id: "M11",
		target: "CompactionCoverage: coverage is claimed with NO observed committed identity (fabricated zero)",
		clause: "F07 / Q11 / Q20",
		edits: [{ old: "  if !a.compactionObserved then CovUnavailable", new: "  if false then CovUnavailable" }],
	},
	{
		id: "M12",
		target: "Peek: the preterminal read FREEZES the subject (policy mutant at the lifecycle seam: the later add is lost)",
		clause: "F06 / Q03",
		// In the immutable functional model `Peek` cannot mutate its argument,
		// so the freeze-on-peek POLICY is modelled where state transitions
		// exist: the peek trace freezes the accumulator after the read.
		file: "harness",
		edits: [
			{
				old: "  var p := Peek(Live(a));\n  EmitRow(name, 2, a);\n  a := Admit(a, o2);",
				new: "  var p := Peek(Live(a));\n  a := a.(frozen := true);\n  EmitRow(name, 2, a);\n  a := Admit(a, o2);",
			},
		],
	},
	{
		id: "M13",
		target: "Admit: LAWFUL same-occurrence stage enrichment is DROPPED",
		clause: "F02 / F04 / Q04 / Q14",
		edits: [{ old: "    var rec := Merge(a.occurrences[o.key], o);", new: "    var rec := a.occurrences[o.key];" }],
	},
	{
		id: "M14",
		target: "ScopeCut: a CLOSED subject is recreated with a reset (empty) accumulator",
		clause: "F01 / F04 / F06 / Q02 / Q06 / Q15 / Q16",
		edits: [{ old: "  reg[s := Cut(l).life]", new: "  reg[s := Live(EmptyAcc())]" }],
	},
];

function sha256(text: string): string {
	return createHash("sha256").update(text).digest("hex");
}

function applyEdits(source: string, edits: readonly Edit[], id: string): string {
	let out = source;
	for (const edit of edits) {
		if (edit.all) {
			if (!out.includes(edit.old)) throw new Error(`${id}: anchor missing (all): ${edit.old}`);
			out = out.split(edit.old).join(edit.new);
		} else {
			const first = out.indexOf(edit.old);
			if (first < 0) throw new Error(`${id}: anchor missing: ${edit.old}`);
			if (out.indexOf(edit.old, first + 1) >= 0) throw new Error(`${id}: anchor ambiguous: ${edit.old}`);
			out = out.slice(0, first) + edit.new + out.slice(first + edit.old.length);
		}
	}
	if (out === source) throw new Error(`${id}: mutation is a no-op`);
	return out;
}

interface Row {
	readonly id: string;
	readonly target: string;
	readonly clause: string;
	readonly modelSha256: string;
	readonly outcome: "PROOF_DETECTED" | "DIFFERENTIAL_DETECTED" | "SURVIVED";
	readonly exitCode: number | null;
	readonly detail: string;
}

function main(): number {
	const outPath = process.argv[2];
	// Optional bounded roster filter (ACT-CLINEMM-CTX-01-C2 renewal): a
	// comma-separated list of mutant ids executes only those variants. An
	// EMPTY filter preserves the incumbent full-roster behaviour exactly.
	const only = (process.argv[3] ?? "")
		.split(",")
		.map((id) => id.trim())
		.filter((id) => id.length > 0);
	const roster = MUTANTS.filter((m) => only.length === 0 || only.includes(m.id));
	const modelSource = readFileSync(MODEL, "utf8");
	const harnessSource = readFileSync(HARNESS, "utf8");
	const baseline = spawnSync("dafny", ["verify", MODEL], { encoding: "utf8" });
	if (baseline.status !== 0) {
		console.error("BASELINE VERIFY FAILED — no mutation evidence is admissible");
		console.error(baseline.stdout, baseline.stderr);
		return 1;
	}
	console.log(`baseline verify: exit ${baseline.status}`);

	rmSync(DISPOSABLE, { recursive: true, force: true });
	mkdirSync(DISPOSABLE, { recursive: true });
	const rows: Row[] = [];
	for (const mutant of roster) {
		const dir = join(DISPOSABLE, mutant.id);
		mkdirSync(dir, { recursive: true });
		let modelText: string = modelSource;
		let harnessText: string = harnessSource;
		try {
			if (mutant.file === "harness") harnessText = applyEdits(harnessSource, mutant.edits, mutant.id);
			else modelText = applyEdits(modelSource, mutant.edits, mutant.id);
		} catch (error) {
			rows.push({
				id: mutant.id,
				target: mutant.target,
				clause: mutant.clause,
				modelSha256: "",
				outcome: "SURVIVED",
				exitCode: null,
				detail: `ANCHOR_ERROR: ${(error as Error).message}`,
			});
			console.log(`${mutant.id}: ANCHOR_ERROR`);
			continue;
		}
		writeFileSync(join(dir, "ctx01c1.context-accounting.dfy"), modelText);
		writeFileSync(join(dir, "ctx01c1.correspondence-harness.dfy"), harnessText);
		const translate = spawnSync(
			"dafny",
			[
				"translate",
				"js",
				"--include-runtime",
				join(dir, "ctx01c1.correspondence-harness.dfy"),
				"-o",
				join(dir, "oracle"),
			],
			{ encoding: "utf8" },
		);
		if (translate.status !== 0) {
			rows.push({
				id: mutant.id,
				target: mutant.target,
				clause: mutant.clause,
				modelSha256: sha256(modelText),
				outcome: "PROOF_DETECTED",
				exitCode: translate.status,
				detail: `${(translate.stdout || "").trim()} ${(translate.stderr || "").trim()}`.trim().slice(0, 400),
			});
			console.log(`${mutant.id}: PROOF_DETECTED (translate exit ${translate.status})`);
			continue;
		}
		const oracle = spawnSync(process.execPath, [join(dir, "oracle.js")], { encoding: "utf8" });
		const run = spawnSync(process.execPath, [RUNNER, join(dir, "oracle.js")], { encoding: "utf8" });
		const combined = `${run.stdout || ""}${run.stderr || ""}`;
		const detected = run.status !== 0;
		rows.push({
			id: mutant.id,
			target: mutant.target,
			clause: mutant.clause,
			modelSha256: sha256(modelText),
			outcome: detected ? "DIFFERENTIAL_DETECTED" : "SURVIVED",
			exitCode: run.status,
			detail: (detected
				? combined.trim().split("\n").slice(-3).join(" | ")
				: "correspondence exit 0"
			).slice(0, 400) + ` [oracle exit ${oracle.status}]`,
		});
		console.log(
			`${mutant.id}: ${detected ? "DIFFERENTIAL_DETECTED" : "SURVIVED"} (runner exit ${run.status}, oracle exit ${oracle.status})`,
		);
	}
	rmSync(DISPOSABLE, { recursive: true, force: true });
	const detectedCount = rows.filter((r) => r.outcome !== "SURVIVED").length;
	const summary = { baselineVerifyExit: baseline.status, total: rows.length, detected: detectedCount, rows };
	const text = JSON.stringify(summary, null, 2);
	if (outPath) writeFileSync(outPath, `${text}\n`);
	console.log(`MODEL MUTANTS: ${detectedCount}/${rows.length} detected`);
	return detectedCount === rows.length ? 0 : 2;
}

if (import.meta.main) {
	process.exitCode = main();
}
