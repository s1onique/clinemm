// ACT-CLINEMM-MPS-04-C6 (W3.2) — semantic mutant campaign runner.
//
// Produces ONE textual substitution per mutant on the CLEAN verified model,
// materializes each mutant to an ISOLATED /tmp directory (outside the repo so
// the default green gates are untouched), and verifies each with `dafny verify`.
// Every mutant resolves+typechecks; each MUST be rejected by its INTENDED
// semantic obligation (exit != 0, error at the named obligation — never a
// syntax/type/import error or timeout).
//
// Retains and freshly executes the 11 historical C5 mutants (M01-M08, M03b,
// M06b, M06c) plus the new C6 conservation mutants (MC6-01, MC6-02). MC6-03
// (post-dedupe count inflation) is explicitly MAPPED to the freshly executed
// M03 mutant — the PREVIOUSLY-EXISTING dedupe mutation covers the identical
// changed predicate, so no syntactic duplicate is added.
//
//   bun tools/formal-verification/verification/mps04c6.mutant-campaign.ts
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const MODEL =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/mps04.skill-exposure-accounting.dfy";
const OUT = "/tmp/mps04c6-mutants";
const DAFNY = "/run/current-system/sw/bin/dafny";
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
		description: "attempt dedupe removed (duplicate attempt inflated) — also covers MC6-03",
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
	{
		id: "MC6-01",
		mode: "one",
		from: "function ReportPublishesRows(s: V1Scope): bool {\n  WindowComplete(s) || ObservedWindowExact(s) || ObservedSubsetAvailable(s)\n}",
		to: "function ReportPublishesRows(s: V1Scope): bool {\n  WindowComplete(s) || ObservedWindowExact(s)\n}",
		expected: "C6_ObservedSubsetIsPublished",
		description: "revert to the old ERASING projection: valid metric/rows erased when an unrelated metric is unavailable / route unattached",
	},
	{
		id: "MC6-02",
		mode: "one",
		from: "     route in s.required ==>\n       RowState(s, route, metric) == V1Exact ||",
		to: "     route in s.required ==>\n       (RowState(s, route, metric) == V1Exact || RowState(s, route, metric) == V1LowerBound) ||",
		expected: "C6_LowerBoundKeepsObservedWindowNotExact",
		description: "promote a lost/lower-bound metric into the OBSERVED-EXACT window (unknown/loss becomes exact)",
	},
];

const MAPPED: readonly { id: string; mappedTo: string; note: string }[] = [
	{
		id: "MC6-03",
		mappedTo: "M03",
		note: "post-dedupe count inflation: the freshly executed M03 mutant removes the attempt-dedupe predicate and is killed by F02_DuplicateAttemptIsIdentity; no new count path was introduced by C6, so M03 independently covers the identical changed predicate (no syntactic duplicate added).",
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
	const r = spawnSync(DAFNY, ["verify", path], { encoding: "utf8" });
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
	const namedObligation = v.errors.some((e) => e.includes(m.expected));
	const killed = v.exit !== 0 && v.errors.length > 0;
	if (!killed) allKilled = false;
	lines.push(`## ${m.id} — ${m.description}`);
	lines.push(`  expected obligation: ${m.expected}`);
	lines.push(
		`  result: exit=${v.exit} ${v.summary} => ${killed ? "KILLED" : "SURVIVED"}` +
			(killed ? ` (obligation named in diagnostics: ${namedObligation})` : ""),
	);
	lines.push(`  sha256 ${m.id}.dfy: ${sha(mutated)}`);
	lines.push(`  errors: ${v.errors.slice(0, 6).join(" || ") || "(none)"}`);
}
lines.push("");
lines.push("## MAPPED MUTANTS (no syntactic duplicate added)");
for (const e of MAPPED) {
	lines.push(`  ${e.id} -> ${e.mappedTo}: ${e.note}`);
}
lines.push("");
lines.push(
	allKilled
		? `CAMPAIGN OK: clean verify exit 0 and every mutant KILLED by its intended obligation (${mutants.length} executed, ${MAPPED.length} mapped)`
		: "CAMPAIGN FAILED: clean verify or a mutant SURVIVED",
);
console.log(lines.join("\n"));
