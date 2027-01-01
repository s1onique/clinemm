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
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = "tools/formal-verification";
const MODEL = `${ROOT}/verification/ctx01c1.context-accounting.dfy`;
const HARNESS = `${ROOT}/verification/ctx01c1.correspondence-harness.dfy`;
// ACT-CLINEMM-CTX-01-C10 (R01/R02): the SAME canonical C1 successor comparator
// the native CORRESPONDENCE_WITNESS phase uses. The FROZEN historical runner
// (`ctx01c1.correspondence.ts`) is unchanged and stays in the closure, but it
// reports compared=95 mismatches=57 on the admitted subject (its trace drivers
// record observations with no owner-side admission), so a "mismatch" measured
// against it does NOT establish a mutant-caused difference. Differential credit
// therefore requires the successor comparator AND (see the causal guard) a GREEN
// unmutated executable baseline measured with this same comparator.
const RUNNER = `${ROOT}/verification/ctx01c5.correspondence.ts`;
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
	readonly outcome: "PROOF_DETECTED" | "DIFFERENTIAL_DETECTED" | "SURVIVED" | "INVALID_ARM";
	readonly exitCode: number | null;
	readonly detail: string;
	/** Raw per-child evidence that discriminates the semantic outcome (B02). */
	readonly evidence?: Readonly<Record<string, unknown>>;
}

/**
 * ACT-CLINEMM-CTX-01-C5 (B01) — STRICT bounded selection.
 *
 * The incumbent filter silently intersected the requested ids with `MUTANTS`,
 * so an unknown, duplicated, malformed or empty selection could run the WRONG
 * population (or none at all) and still report success. A segmented invocation
 * must name an explicit, NONEMPTY, DISTINCT set of REGISTERED ids. Anything
 * else is refused BEFORE any arm executes.
 *
 * Incumbent default preserved EXACTLY: no filter argument at all (`argv` has no
 * argv[3]) still means the whole roster.
 */
export function ctx01c1ParseStrictSelection(
	argv: readonly string[],
	registered: readonly string[],
): { readonly ok: true; readonly ids: readonly string[] } | { readonly ok: false; readonly reason: string } {
	if (argv.length <= 3) return { ok: true, ids: [] };
	const raw = (argv[3] ?? "").trim();
	if (raw.length === 0) return { ok: false, reason: "EMPTY_SELECTION" };
	const tokens = raw.split(",").map((s) => s.trim());
	if (tokens.some((t) => t.length === 0)) return { ok: false, reason: "EMPTY_ID" };
	const seen = new Set<string>();
	const dup: string[] = [];
	for (const t of tokens) {
		if (seen.has(t)) dup.push(t);
		seen.add(t);
	}
	if (dup.length > 0) return { ok: false, reason: `DUPLICATE_ID:${dup.join(",")}` };
	const reg = new Set(registered);
	const unknown = tokens.filter((t) => !reg.has(t));
	if (unknown.length > 0) return { ok: false, reason: `UNKNOWN_ID:${unknown.join(",")}` };
	return { ok: true, ids: tokens };
}

/** Raw child evidence kept per arm so an outcome is never a bare status code. */
interface ChildEvidence {
	readonly argv: readonly string[];
	readonly status: number | null;
	readonly signal: string | null;
	readonly error: string | null;
	readonly stdoutSha: string;
	readonly stderrSha: string;
	readonly tail: string;
}

function captureChild(
	argv: readonly string[],
	result: ReturnType<typeof spawnSync>,
): ChildEvidence {
	const stdout = (result.stdout ?? "") as string;
	const stderr = (result.stderr ?? "") as string;
	return {
		argv,
		status: result.status,
		signal: result.signal ?? null,
		error: result.error === undefined ? null : String(result.error),
		stdoutSha: sha256(stdout),
		stderrSha: sha256(stderr),
		tail: `${stdout}${stderr}`.trim().slice(-600),
	};
}

/** Verifier summary: how many ERRORS the Dafny verifier actually reported. */
export function verifierErrors(text: string): number | null {
	const m = /Dafny program verifier finished with (\d+) verified, (\d+) errors/.exec(text);
	return m === null ? null : Number(m[2]);
}

/** Non-verification failures that must NEVER be read as a semantic kill. */
export function isToolFailure(text: string): boolean {
	return (
		/Error: [^\n]*syntax/i.test(text) ||
		/\bparse error/i.test(text) ||
		/resolution errors?\b/i.test(text) ||
		/Error: Unable to open|No such file|cannot open|ENOENT/i.test(text) ||
		/out of memory|UnknownError|InternalError/i.test(text)
	);
}

// ACT-CLINEMM-CTX-01-C10 (R02) — the correspondence-arm classification, EXTRACTED
// verbatim from the incumbent inline logic so the causal defect is reproducible
// and the repair is measurable against the SAME predicate.
//
// REPRODUCED DEFECT (R02): this predicate reads ONLY the arm's own oracle exit,
// comparator counts and MISMATCH rows. It never compares the arm against the
// UNMUTATED executable baseline. Because the incumbent baseline check is only
// `dafny verify MODEL` (a PROOF check, not an executable one), an already-RED
// comparator makes EVERY arm look differentially detected: the measured
// unmutated frozen-runner output is oracle exit 0, runner exit 1, compared=95,
// mismatches=57 with MISMATCH rows — exactly the shape this returns
// DIFFERENTIAL_DETECTED for. That is why the historical 14 labels are
// CAUSAL_CREDIT_UNESTABLISHED.
export interface Ctx01c1CorrespondenceArmVerdict {
	readonly outcome: "DIFFERENTIAL_DETECTED" | "SURVIVED" | "INVALID_ARM";
	readonly compared: number | null;
	readonly mismatches: number | null;
}

export function ctx01c1ClassifyCorrespondenceArm(input: {
	readonly oracleStatus: number | null;
	readonly runnerStatus: number | null;
	readonly combined: string;
}): Ctx01c1CorrespondenceArmVerdict {
	const comparedMatch = /compared=(\d+)/.exec(input.combined);
	const mismatchesMatch = /mismatches=(\d+)/.exec(input.combined);
	const compared = comparedMatch === null ? null : Number(comparedMatch[1]);
	const mismatchCount = mismatchesMatch === null ? null : Number(mismatchesMatch[1]);
	const hasMismatchRows = /^MISMATCH /m.test(input.combined);
	const oracleGateFailed = /ORACLE GATE FAILED/.test(input.combined);
	let outcome: Ctx01c1CorrespondenceArmVerdict["outcome"];
	if (input.oracleStatus !== 0) outcome = "INVALID_ARM";
	else if (input.runnerStatus === 0) outcome = "SURVIVED";
	else if (oracleGateFailed || compared === null || compared === 0) outcome = "INVALID_ARM";
	else if (mismatchCount !== null && mismatchCount > 0 && hasMismatchRows)
		outcome = "DIFFERENTIAL_DETECTED";
	else outcome = "INVALID_ARM";
	return { outcome, compared, mismatches: mismatchCount };
}

// ACT-CLINEMM-CTX-01-C6 (B03) — RETAIN the ACTUAL raw bytes of every child
// subprocess when the ACT-owned evidence directory is supplied.
//
// A recorded digest whose bytes were discarded is not independently replayable
// evidence: `captureChild` records stdoutSha/stderrSha plus a TRUNCATED tail,
// which cannot be re-read. With CTX01C6_RAW_DIR set, the full bytes of each
// child are retained so the receiving segment writer can re-hash them.
//
// ADDITIVE CAPTURE ONLY. It never influences an outcome, never changes argv
// handling, and leaves B01 (strict selection) and B02 (classification) intact.
const CTX01C6_RAW_DIR = process.env.CTX01C6_RAW_DIR ?? null;

function retainRawBytes(
	armId: string,
	label: string,
	result: ReturnType<typeof spawnSync>,
): void {
	if (CTX01C6_RAW_DIR === null || CTX01C6_RAW_DIR.length === 0) return;
	const dir = join(CTX01C6_RAW_DIR, armId);
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(dir, `${label}.stdout.bin`), result.stdout ?? "");
	writeFileSync(join(dir, `${label}.stderr.bin`), result.stderr ?? "");
}

// ACT-CLINEMM-CTX-01-C10 (R02) — the MANDATORY EXECUTABLE BASELINE GATE.
//
// Differential credit is only meaningful against a GREEN unmutated executable
// baseline measured with the SAME canonical comparator, the same production
// source, the same toolchain/env/module-root and the same frozen 95-row relation.
// A proof-only baseline (`dafny verify MODEL`) is NOT sufficient: it says nothing
// about whether the comparator itself is red.
//
// Every requirement below is derived from the ACTUAL measured baseline output.
// A red, invalid, short, gate-failed or mapping-inconsistent baseline yields a
// typed refusal and ZERO mutant arms.
export const CTX01C1_BASELINE_REQUIRED_ROWS = 95 as const;
/** The exact predeclared mapped cells the successor reports on the frozen rows. */
export const CTX01C1_BASELINE_REQUIRED_MAPPINGS = 4 as const;
/** The premise discriminator ids that must each read `proved=true`. */
export const CTX01C1_BASELINE_REQUIRED_PREMISES = [
	"R06-overflow",
	"R04-contested",
	"C2-D03-unidentified",
] as const;

export interface Ctx01c1BaselineGateVerdict {
	readonly ok: boolean;
	readonly reasons: readonly string[];
	readonly compared: number | null;
	readonly mismatches: number | null;
}

export function ctx01c1BaselineGate(input: {
	readonly proofBaselineExit: number | null;
	readonly translateExit: number | null;
	readonly oracleExit: number | null;
	readonly oracleRows: number;
	readonly runnerExit: number | null;
	readonly runnerCombined: string;
}): Ctx01c1BaselineGateVerdict {
	const reasons: string[] = [];
	if (input.proofBaselineExit !== 0) reasons.push("PROOF_BASELINE_NOT_ZERO");
	if (input.translateExit !== 0) reasons.push("BASELINE_TRANSLATE_FAILED");
	if (input.oracleExit !== 0) reasons.push("BASELINE_ORACLE_FAILED");
	if (input.oracleRows !== CTX01C1_BASELINE_REQUIRED_ROWS) {
		reasons.push(`BASELINE_ORACLE_ROWS:${input.oracleRows}`);
	}
	const verdict = ctx01c1ClassifyCorrespondenceArm({
		oracleStatus: input.oracleExit,
		runnerStatus: input.runnerExit,
		combined: input.runnerCombined,
	});
	if (input.runnerExit !== 0) reasons.push(`BASELINE_RUNNER_EXIT:${String(input.runnerExit)}`);
	if (/ORACLE GATE FAILED/.test(input.runnerCombined)) reasons.push("BASELINE_ORACLE_GATE_FAILED");
	if (verdict.compared !== CTX01C1_BASELINE_REQUIRED_ROWS) {
		reasons.push(`BASELINE_COMPARED:${String(verdict.compared)}`);
	}
	if (verdict.mismatches !== 0) {
		reasons.push(`BASELINE_MISMATCHES:${String(verdict.mismatches)}`);
	}
	if (verdict.outcome === "DIFFERENTIAL_DETECTED") reasons.push("BASELINE_RED_COMPARATOR");
	for (const id of CTX01C1_BASELINE_REQUIRED_PREMISES) {
		// The comparator's premise line carries the measured left/right values
		// and the production predicate after `proved=`, so the check is anchored
		// on the id + proved flag, not on end-of-line.
		const proved = new RegExp(`^premise ${id}: proved=true\\b`, "m").test(input.runnerCombined);
		if (!proved) reasons.push(`BASELINE_PREMISE_NOT_PROVED:${id}`);
	}
	const mapped = input.runnerCombined.match(/^SUCCESSOR_MAPPED /gm) ?? [];
	if (mapped.length !== CTX01C1_BASELINE_REQUIRED_MAPPINGS) {
		reasons.push(`BASELINE_MAPPING_COUNT:${mapped.length}`);
	}
	if (!/^CORRESPONDENCE OK$/m.test(input.runnerCombined)) {
		reasons.push("BASELINE_NOT_CORRESPONDENCE_OK");
	}
	return {
		ok: reasons.length === 0,
		reasons,
		compared: verdict.compared,
		mismatches: verdict.mismatches,
	};
}

function main(): number {
	const outPath = process.argv[2];
	// Optional bounded roster filter (ACT-CLINEMM-CTX-01-C2 renewal).
	//
	// ACT-CLINEMM-CTX-01-C5 (B01): a SUPPLIED filter is now STRICT — an explicit,
	// nonempty, DISTINCT set of REGISTERED ids, or the run is refused with ZERO
	// arm executions. The incumbent default is preserved EXACTLY: with NO filter
	// argument at all the whole frozen roster runs.
	const selection = ctx01c1ParseStrictSelection(
		process.argv,
		MUTANTS.map((m) => m.id),
	);
	if (!selection.ok) {
		console.error(`MUTANT SELECTION REFUSED (${selection.reason}) — zero arms executed`);
		return 3;
	}
	const only = selection.ids;
	const roster = MUTANTS.filter((m) => only.length === 0 || only.includes(m.id));
	// EXACT requested == executed intersection, asserted BEFORE any work.
	if (only.length > 0) {
		const executedIds = roster.map((m) => m.id);
		const exact =
			executedIds.length === only.length && only.every((id) => executedIds.includes(id));
		if (!exact) {
			console.error(
				`MUTANT SELECTION REFUSED (requested/executed mismatch) — zero arms executed`,
			);
			return 3;
		}
	}
	const modelSource = readFileSync(MODEL, "utf8");
	const harnessSource = readFileSync(HARNESS, "utf8");
	const baseline = spawnSync("dafny", ["verify", MODEL], { encoding: "utf8" });
	if (baseline.status !== 0) {
		console.error("BASELINE VERIFY FAILED — no mutation evidence is admissible");
		console.error(baseline.stdout, baseline.stderr);
		return 1;
	}
	const baselineEvidence = captureChild(["dafny", "verify", MODEL], baseline);
	console.log(`baseline verify: exit ${baseline.status}`);

	// Gate-owned module resolution (bignumber.js) supplied EXPLICITLY, exactly as
	// the composed campaign does, so the compiled Dafny runtime resolves its
	// dependency in EVERY invoked child rather than relying on ambient NODE_PATH.
	const gateNodePath = join(process.cwd(), "tools/formal-verification/node_modules");
	const childEnv = { ...process.env, NODE_PATH: gateNodePath };

	rmSync(DISPOSABLE, { recursive: true, force: true });
	mkdirSync(DISPOSABLE, { recursive: true });

	// ACT-CLINEMM-CTX-01-C10 (R02) — the MANDATORY EXECUTABLE BASELINE.
	//
	// BEFORE any mutant arm: compile and RUN the UNMUTATED model through the
	// SAME canonical comparator (RUNNER), the same gate-owned module root and
	// the same env, and require a GREEN result (exit 0, 95 rows, compared=95,
	// mismatches=0, four mapped cells, three proved premises). A proof-only
	// baseline cannot establish this: the comparator itself may be red, in which
	// case every arm would look "differentially detected" for no mutant reason.
	// On failure: TYPED refusal, ZERO mutant arms, no credit.
	const baselineDir = join(DISPOSABLE, "BASELINE");
	mkdirSync(baselineDir, { recursive: true });
	writeFileSync(join(baselineDir, "ctx01c1.context-accounting.dfy"), modelSource);
	writeFileSync(join(baselineDir, "ctx01c1.correspondence-harness.dfy"), harnessSource);
	const bTranslateArgv = [
		"dafny",
		"translate",
		"js",
		"--include-runtime",
		join(baselineDir, "ctx01c1.correspondence-harness.dfy"),
		"-o",
		join(baselineDir, "oracle"),
	];
	const bTranslate = spawnSync(bTranslateArgv[0], bTranslateArgv.slice(1), { encoding: "utf8" });
	retainRawBytes("BASELINE", "translate", bTranslate);
	const bOracleArgv = [process.execPath, join(baselineDir, "oracle.js")];
	const bOracle = spawnSync(bOracleArgv[0], bOracleArgv.slice(1), {
		encoding: "utf8",
		env: childEnv,
	});
	retainRawBytes("BASELINE", "oracle", bOracle);
	const bRunArgv = [process.execPath, RUNNER, join(baselineDir, "oracle.js")];
	const bRun = spawnSync(bRunArgv[0], bRunArgv.slice(1), { encoding: "utf8", env: childEnv });
	retainRawBytes("BASELINE", "runner", bRun);
	const bOracleRows = (bOracle.stdout ?? "")
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.length > 0).length;
	const bCombined = `${bRun.stdout ?? ""}${bRun.stderr ?? ""}`;
	const baselineGate = ctx01c1BaselineGate({
		proofBaselineExit: baseline.status,
		translateExit: bTranslate.status,
		oracleExit: bOracle.status,
		oracleRows: bOracleRows,
		runnerExit: bRun.status,
		runnerCombined: bCombined,
	});
	const execBaseline = {
		argv: { translate: bTranslateArgv, oracle: bOracleArgv, runner: bRunArgv },
		translateExit: bTranslate.status,
		oracleExit: bOracle.status,
		oracleRows: bOracleRows,
		oracleSha256: existsSync(join(baselineDir, "oracle.js"))
			? sha256(readFileSync(join(baselineDir, "oracle.js"), "utf8"))
			: null,
		runnerExit: bRun.status,
		compared: baselineGate.compared,
		mismatches: baselineGate.mismatches,
		ok: baselineGate.ok,
		reasons: baselineGate.reasons,
	};
	if (CTX01C6_RAW_DIR !== null && CTX01C6_RAW_DIR.length > 0) {
		mkdirSync(join(CTX01C6_RAW_DIR, "BASELINE"), { recursive: true });
		writeFileSync(
			join(CTX01C6_RAW_DIR, "BASELINE", "baseline-facts.json"),
			`${JSON.stringify(execBaseline, null, 2)}\n`,
		);
	}
	if (!baselineGate.ok) {
		console.error(
			`EXECUTABLE BASELINE NOT GREEN (${baselineGate.reasons.join(",")}) — zero mutant arms executed`,
		);
		if (outPath) {
			writeFileSync(
				outPath,
				`${JSON.stringify(
					{
						refused: "EXECUTABLE_BASELINE_NOT_GREEN",
						reasons: baselineGate.reasons,
						baselineVerifyExit: baseline.status,
						baselineVerify: baselineEvidence,
						executableBaseline: execBaseline,
						total: 0,
						detected: 0,
						invalid: 0,
						requested: only.length === 0 ? null : only,
						executed: [],
						rows: [],
					},
					null,
					2,
				)}\n`,
			);
		}
		return 4;
	}
	console.log(
		`executable baseline: GREEN compared=${baselineGate.compared} mismatches=${baselineGate.mismatches}`,
	);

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
		const translateArgv = [
			"dafny",
			"translate",
			"js",
			"--include-runtime",
			join(dir, "ctx01c1.correspondence-harness.dfy"),
			"-o",
			join(dir, "oracle"),
		];
		const translate = spawnSync(translateArgv[0], translateArgv.slice(1), { encoding: "utf8" });
		const translateEvidence = captureChild(translateArgv, translate);
		retainRawBytes(mutant.id, "translate", translate);
		if (translate.status !== 0) {
			// ACT-CLINEMM-CTX-01-C5 (B02) — a NONZERO translate is NOT, by itself,
			// proof detection. Establish the CAUSE: run a genuine verification of
			// the mutated model and require a substantive verification failure
			// attributable to the semantic change. Syntax/parse/resolution/tool
			// failures are an INVALID arm, never a kill.
			const verifyArgv = ["dafny", "verify", join(dir, "ctx01c1.context-accounting.dfy")];
			const verify = spawnSync(verifyArgv[0], verifyArgv.slice(1), { encoding: "utf8" });
			retainRawBytes(mutant.id, "verify", verify);
			const verifyText = `${verify.stdout ?? ""}${verify.stderr ?? ""}`;
			const errors = verifierErrors(verifyText);
			const translateText = `${translate.stdout ?? ""}${translate.stderr ?? ""}`;
			const substantive = verify.status !== 0 && errors !== null && errors > 0;
			const outcome: Row["outcome"] = substantive
				? "PROOF_DETECTED"
				: isToolFailure(translateText) || isToolFailure(verifyText)
					? "INVALID_ARM"
					: "INVALID_ARM";
			rows.push({
				id: mutant.id,
				target: mutant.target,
				clause: mutant.clause,
				modelSha256: sha256(modelText),
				outcome,
				exitCode: translate.status,
				detail: `${substantive ? `verify errors=${errors}` : "translate failure NOT attributable to the semantic change"} | translate[${translateEvidence.stdoutSha}/${translateEvidence.stderrSha}/signal=${translateEvidence.signal ?? "none"}] verify[exit=${verify.status} errors=${errors ?? "UNESTABLISHED"}]`,
				evidence: { translate: translateEvidence, verify: captureChild(verifyArgv, verify) },
			});
			console.log(
				`${mutant.id}: ${outcome} (translate exit ${translate.status}, verify errors ${errors ?? "UNESTABLISHED"})`,
			);
			continue;
		}
		// The compiled oracle must actually RUN. A nonzero oracle is an invalid
		// arm, not a behavioural mismatch.
		const oracleArgv = [process.execPath, join(dir, "oracle.js")];
		const oracle = spawnSync(oracleArgv[0], oracleArgv.slice(1), { encoding: "utf8", env: childEnv });
		const oracleEvidence = captureChild(oracleArgv, oracle);
		retainRawBytes(mutant.id, "oracle", oracle);
		const runArgv = [process.execPath, RUNNER, join(dir, "oracle.js")];
		const run = spawnSync(runArgv[0], runArgv.slice(1), { encoding: "utf8", env: childEnv });
		const runEvidence = captureChild(runArgv, run);
		retainRawBytes(mutant.id, "runner", run);
		const combined = `${run.stdout || ""}${run.stderr || ""}`;
		// Registered mismatch evidence: the comparator's own reported counts and
		// MISMATCH rows — never a bare status code.
		const comparedMatch = /compared=(\d+)/.exec(combined);
		const mismatchesMatch = /mismatches=(\d+)/.exec(combined);
		const compared = comparedMatch === null ? null : Number(comparedMatch[1]);
		const mismatchCount = mismatchesMatch === null ? null : Number(mismatchesMatch[1]);
		const hasMismatchRows = /^MISMATCH /m.test(combined);
		const oracleGateFailed = /ORACLE GATE FAILED/.test(combined);
		let outcome: Row["outcome"];
		if (oracle.status !== 0) outcome = "INVALID_ARM";
		else if (run.status === 0) outcome = "SURVIVED";
		else if (oracleGateFailed || compared === null || compared === 0) outcome = "INVALID_ARM";
		else if (mismatchCount !== null && mismatchCount > 0 && hasMismatchRows) outcome = "DIFFERENTIAL_DETECTED";
		else outcome = "INVALID_ARM";
		rows.push({
			id: mutant.id,
			target: mutant.target,
			clause: mutant.clause,
			modelSha256: sha256(modelText),
			outcome,
			exitCode: run.status,
			detail: `${outcome === "DIFFERENTIAL_DETECTED" ? `registered behavioural mismatch: compared=${compared} mismatches=${mismatchCount}` : outcome === "SURVIVED" ? "correspondence exit 0 (survived)" : "not attributable to the semantic change"} | oracle[exit=${oracle.status} signal=${oracleEvidence.signal ?? "none"}] runner[exit=${run.status}]`,
			evidence: { oracle: oracleEvidence, runner: runEvidence },
		});
		console.log(
			`${mutant.id}: ${outcome} (runner exit ${run.status}, oracle exit ${oracle.status}, compared=${compared}, mismatches=${mismatchCount})`,
		);
	}
	rmSync(DISPOSABLE, { recursive: true, force: true });
	const detectedCount = rows.filter(
		(r) => r.outcome === "PROOF_DETECTED" || r.outcome === "DIFFERENTIAL_DETECTED",
	).length;
	const invalidCount = rows.filter((r) => r.outcome === "INVALID_ARM").length;
	const summary = {
		baselineVerifyExit: baseline.status,
		baselineVerify: baselineEvidence,
		total: rows.length,
		detected: detectedCount,
		invalid: invalidCount,
		requested: only.length === 0 ? null : only,
		executed: rows.map((r) => r.id),
		rows,
	};
	const text = JSON.stringify(summary, null, 2);
	if (outPath) writeFileSync(outPath, `${text}\n`);
	console.log(`MODEL MUTANTS: ${detectedCount}/${rows.length} detected (${invalidCount} invalid)`);
	return detectedCount === rows.length && invalidCount === 0 ? 0 : 2;
}

if (import.meta.main) {
	process.exitCode = main();
}
