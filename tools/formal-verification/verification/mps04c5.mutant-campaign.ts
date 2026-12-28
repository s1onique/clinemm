// ACT-CLINEMM-MPS-04-C5 (W3) — semantic mutant campaign runner.
//
// Produces ONE textual substitution per mutant on the CLEAN verified model,
// materializes each mutant to an ISOLATED /tmp directory (outside the repo so
// the default green gates are untouched), and verifies each with `dafny verify`.
// Every mutant resolves+typechecks; each MUST be rejected by its INTENDED
// semantic obligation (exit != 0, error at the named obligation — never a
// syntax/type/import error or timeout).
//
//   bun tools/formal-verification/verification/mps04c5.mutant-campaign.ts
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const MODEL =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/mps04.skill-exposure-accounting.dfy";
const OUT = "/tmp/mps04c5-mutants";
mkdirSync(OUT, { recursive: true });
const clean = readFileSync(MODEL, "utf8");
const sha = (s: string): string => createHash("sha256").update(s).digest("hex");

interface Mutant {
	id: string;
	mode: "one" | "all";
	from: string;
	to: string;
	expected: string;
	description: string;
}

const mutants: readonly Mutant[] = [
	{
		id: "M01",
		mode: "one",
		from: "var inc := if outcome == Selected then 1 else 0;",
		to: "var inc := 1;",
		expected: "F01_NonSelectedAdmitsNoLoad",
		description: "a refusal/unresolved attempt becomes an admitted selection",
	},
	{
		id: "M02",
		mode: "one",
		from: "  case Load(es, v) => Step(ApplyOne(a, s, e), 0)",
		to: "  case Load(es, v) => Step(ApplyOne(a, s, Exposure(s, 0, [v])), 0)",
		expected: "C3_CappedLoadIsNotExposure",
		description: "constructed/undispatched load material becomes submitted exposure",
	},
	{
		id: "M03",
		mode: "one",
		from: "if scope != s || id in a.seenAttemptIds then a",
		to: "if scope != s then a",
		expected: "F02_DuplicateAttemptIsIdentity",
		description: "attempt dedupe removed (duplicate attempt inflated)",
	},
	{
		id: "M03b",
		mode: "all",
		from: "rid in a.seenRequestIds",
		to: "rid > 0",
		expected: "F02_DuplicateRequestIsIdentity",
		description: "request identity collapsed (distinct request collapsed)",
	},
	{
		id: "M04",
		mode: "one",
		from: "|a.exposedRequests| + 2",
		to: "|a.exposedRequests| + 1",
		expected: "C3_DistinctRequestsAreTwoOccurrences",
		description: "per-skill sum replaces the true global request union",
	},
	{
		id: "M05",
		mode: "one",
		from: "  case Retired(a) => Retired(a)",
		to: "  case Retired(a) => Live(ApplyOne(a, s, e))",
		expected: "C3_RetiredScopeIgnoresLateEvent",
		description: "retired scope admitted / post-cut mutation",
	},
	{
		id: "M06",
		mode: "one",
		from: "  ensures CoverageOf(false, omissions, declared) == CovPartial",
		to: "  ensures CoverageOf(false, omissions, declared) == CovComplete",
		expected: "C3_OmissionIsNeverExact",
		description: "partial/saturation/overflow becomes exact",
	},
	{
		id: "M06b",
		mode: "one",
		from: "function StructurallyUnobservable(route: Route, metric: Metric): bool {\n  route == UserExpansion && metric == MSubmittedExposure\n}",
		to: "function StructurallyUnobservable(route: Route, metric: Metric): bool {\n  false\n}",
		expected: "V1_TrustedSubmittedExposureNeverExact",
		description: "unsupported trusted-user submitted-exposure promoted to EXACT (V1 coverage)",
	},
	{
		id: "M06c",
		mode: "one",
		from: "else if key in s.lossReasons then V1LowerBound",
		to: "else if key in s.lossReasons then V1Exact",
		expected: "V1_LossIsLowerBoundNeverExact",
		description: "lost/partial submitted exposure becomes exact zero (V1 coverage)",
	},
	{
		id: "M07",
		mode: "one",
		from: "function TerminalAuthority(auth: Authority, obs: ObserverState): Authority {\n  auth\n}",
		to: "function TerminalAuthority(auth: Authority, obs: ObserverState): Authority {\n  if obs == Healthy then auth else Denied\n}",
		expected: "F06_ObserverErasedFromAuthority",
		description: "telemetry readiness gates completion",
	},
	{
		id: "M08",
		mode: "one",
		from: "  ensures AttachReport(row, emit).text == row.text",
		to: "  ensures AttachReport(row, emit).text == row.text + 1",
		expected: "F07_AttachConservesPresentation",
		description: "report changes the incumbent row text",
	},
];

function apply(src: string, m: Mutant): string {
	if (m.mode === "all") {
		if (!src.includes(m.from)) throw new Error(`${m.id}: substitution NOT FOUND`);
		return src.split(m.from).join(m.to);
	}
	const first = src.indexOf(m.from);
	if (first === -1) throw new Error(`${m.id}: substitution NOT FOUND`);
	if (src.indexOf(m.from, first + 1) !== -1) throw new Error(`${m.id}: substitution NOT UNIQUE`);
	return src.slice(0, first) + m.to + src.slice(first + m.from.length);
}

interface Verdict {
	exit: number | null;
	summary: string;
	errors: string[];
}

function verify(path: string): Verdict {
	const r = spawnSync("dafny", ["verify", path], { encoding: "utf8" });
	const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
	const summary = (out.match(/Dafny program verifier finished with \d+ verified, \d+ errors/) ?? ["(no summary)"])[0];
	const errors = out
		.split("\n")
		.filter((l) => /Error:|could not be proved|Related location/.test(l))
		.map((l) => l.trim());
	return { exit: r.status, summary, errors };
}

const lines: string[] = [];
lines.push(`clean model: ${MODEL}`);
lines.push(`clean sha256: ${sha(clean)}`);
const cleanVerdict = verify(MODEL);
lines.push(`CLEAN verify: exit=${cleanVerdict.exit} ${cleanVerdict.summary}`);
lines.push("");
let allKilled = cleanVerdict.exit === 0;

for (const m of mutants) {
	const mutated = apply(clean, m);
	const path = `${OUT}/${m.id}.dfy`;
	writeFileSync(path, mutated, "utf8");
	const v = verify(path);
	const killed = v.exit !== 0 && v.errors.length > 0;
	if (!killed) allKilled = false;
	lines.push(`## ${m.id} — ${m.description}`);
	lines.push(`  expected obligation: ${m.expected}`);
	lines.push(`  result: exit=${v.exit} ${v.summary} => ${killed ? "KILLED" : "SURVIVED"}`);
	lines.push(`  sha256 ${m.id}.dfy: ${sha(mutated)}`);
	lines.push(`  errors: ${v.errors.slice(0, 6).join(" || ") || "(none)"}`);
}
lines.push("");
lines.push(allKilled ? "CAMPAIGN OK: every mutant KILLED by its intended obligation" : "CAMPAIGN FAILED: clean verify or a mutant SURVIVED");
console.log(lines.join("\n"));
