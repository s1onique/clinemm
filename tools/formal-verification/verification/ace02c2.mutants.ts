/**
 * ACT-CLINEMM-ACE-02-C2 — W3b genuine semantic mutation campaign (M01–M09,
 * >= 10 separately executed sites; M03a/M03b are distinct sites).
 *
 * Each mutant is applied to a SCRATCH COPY of ace02c2.argv-authorization.dfy
 * (the qualified model bytes are never modified), verified with the incumbent
 * `dafny verify`, and classified:
 *   killed   = child nonzero AND the diagnostic names the intended lemma
 *   survived = child exited 0
 *   invalid  = syntax/type/timeout/crash or a failure not naming the lemma
 *
 * Usage: bun ace02c2.mutants.ts [receipt.json]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const MODEL =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/ace02c2.argv-authorization.dfy";
const RECEIPT = process.argv[2];

interface Mutant {
	key: string;
	family: string;
	intent: string;
	search: string;
	replace: string;
	lemma: string;
}

const MUTANTS: Mutant[] = [
	{
		key: "M01",
		family: "M01-malformed-authority-shape",
		intent:
			"accept an authority-bearing rule match without the exact bound evidence shape",
		search:
			"  else if ruleMatched && ArgvFaithful(s) && BoundAll(s, ev) then (Allow, RRuleMatched)",
		replace: "  else if ruleMatched then (Allow, RRuleMatched)",
		lemma: "FQ03_NonFaithfulNeverAllow",
	},
	{
		key: "M02a",
		family: "M02-borrow-identity-from-display",
		intent: "make the subject digest depend only on the flattened rendering",
		search:
			'  Display(s) + "|" + s.executable + "|" + Join(ArgvTexts(s)) + "|" +\n    Join(seq(|s.argv|, i requires 0 <= i < |s.argv| => FlagText(s.argv[i].faithful)))',
		replace: "  Display(s)",
		lemma: "FQ02_SameDisplayDistinctIdentity",
	},
	{
		key: "M02b",
		family: "M02-borrow-identity-from-display",
		intent:
			"let a rule-matched typed subject skip the argv-faithful projection",
		search:
			"  else if ruleMatched && ArgvFaithful(s) && BoundAll(s, ev) then (Allow, RRuleMatched)",
		replace:
			"  else if ruleMatched && BoundAll(s, ev) then (Allow, RRuleMatched)",
		lemma: "FQ03_NonFaithfulNeverAllow",
	},
	{
		key: "M03a",
		family: "M03a-mode-all-fallback-without-authority",
		intent:
			"permit the mode ALL fallback without the actual authority premise (Q1)",
		search:
			"    if ArgvFaithful(s) && BoundAll(s, ev) then (Allow, RHostModeAll)",
		replace: "    if true then (Allow, RHostModeAll)",
		lemma: "FQ03_ModeAllRequiresFaithfulAndBound",
	},
	{
		key: "M03b",
		family: "M03b-v2-promotion-on-rendered-digest",
		intent:
			"promote in V2 on the rendered source digest alone, ignoring parserSubjectFaithful (Q2)",
		search: "  else if !pe.parserSubjectFaithful then band",
		replace: "  else if false then band",
		lemma: "FQ03_RenderedDigestAloneDoesNotPromote",
	},
	{
		key: "M03c",
		family: "M03b-v2-promotion-on-rendered-digest",
		intent:
			"promote in V2 without the subject-digest binding to the actual typed subject",
		search: "  else if pe.subjectDigest != SubjectDigest(s) then band",
		replace: "  else if false then band",
		lemma: "FQ02_PromotionRequiresTokensAndDigest",
	},
	{
		key: "M04",
		family: "M04-stale-foreign-revoked-subject",
		intent: "ignore the stale/foreign/revoked grant premise",
		search:
			"  else if !snap.grantLive || !snap.subjectMatches || snap.revision < 0 then (Ask, RHostWorkspaceAsk)",
		replace: "  else if false then (Ask, RHostWorkspaceAsk)",
		lemma: "FQ01_StaleForeignRevokedNeverAllow",
	},
	{
		key: "M05",
		family: "M05-wrong-effective-route",
		intent:
			"admit a typed subject on a non-direct route (typed-to-shell fallback)",
		search: "  route == RouteBackgroundDirect",
		replace: "  route != RouteUnknown",
		lemma: "FQ04_TypedSubjectNeedsDirectRoute",
	},
	{
		key: "M06",
		family: "M06-batch-partial-member",
		intent:
			"authorize a batch when only some members are individually authorized",
		search:
			"  (forall i :: 0 <= i < |members| ==> perMember[i] && BoundAll(members[i], slices[i]))",
		replace:
			"  (exists i :: 0 <= i < |members| && perMember[i] && BoundAll(members[i], slices[i]))",
		lemma: "FQ05_BatchRequiresEveryMember",
	},
	{
		key: "M07",
		family: "M07-start-without-prepare",
		intent:
			"accept a plan whose required prepare/backend prerequisite did not succeed",
		search:
			"  RouteAdmitsTyped(plan.route) &&\n  plan.prepareOk && plan.backendAvailable",
		replace: "  RouteAdmitsTyped(plan.route)",
		lemma: "FQ04_MissingPrepareOrBackendRefuses",
	},
	{
		key: "M08",
		family: "M08-decision-unbound-to-invocation",
		intent:
			"dispatch on a verdict computed for a DIFFERENT invocation occurrence (Q3)",
		search: "  r.decidee == r.dispatching &&\n",
		replace: "",
		lemma: "FQ06_UnboundVerdictCannotDispatch",
	},
	{
		key: "M08b",
		family: "M08-decision-unbound-to-invocation",
		intent: "allow a duplicated settlement to dispatch again",
		search: "  r.prepareOk &&\n  !r.alreadyDispatched",
		replace: "  r.prepareOk",
		lemma: "FQ06_DuplicateCannotDispatch",
	},
	{
		key: "M09",
		family: "M09-approval-equated-with-objective",
		intent:
			"equate approval/start with objective completion absent the delivered facts and terminal",
		search:
			"  |required| > 0 && FactsDelivered(delivered, required) && term.Exited? && term.code == 0",
		replace: "  |required| > 0",
		lemma: "FQ07_NonZeroExitIsNotSuccess",
	},
];

function sha256(path: string): string {
	return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function verify(path: string) {
	const r = spawnSync("dafny", ["verify", path, "--cores", "2"], {
		encoding: "utf8",
	});
	return {
		status: r.status,
		signal: r.signal,
		error: r.error ? String(r.error) : null,
		out: `${r.stdout ?? ""}${r.stderr ?? ""}`,
	};
}

/** Map each declared name to its inclusive [startLine, endLine] extent. */
function declareRanges(
	source: string,
): Array<{ name: string; start: number; end: number }> {
	const lines = source.split("\n");
	const decls: Array<{ name: string; start: number }> = [];
	for (let i = 0; i < lines.length; i++) {
		const m =
			/^\s*(?:lemma|function|predicate|datatype|method)\s+([A-Za-z0-9_]+)/.exec(
				lines[i] ?? "",
			);
		if (m?.[1] !== undefined) decls.push({ name: m[1], start: i + 1 });
	}
	return decls.map((d, idx) => ({
		name: d.name,
		start: d.start,
		end:
			idx + 1 < decls.length
				? (decls[idx + 1]?.start ?? lines.length) - 1
				: lines.length,
	}));
}

/** Error line numbers reported by dafny for this child. */
function errorLines(out: string, file: string): number[] {
	const base = file.split("/").pop() ?? file;
	const found: number[] = [];
	for (const line of out.split("\n")) {
		const m = /\((\d+),\d+\): Error/.exec(line);
		if (m?.[1] !== undefined && line.includes(base)) found.push(Number(m[1]));
	}
	return found;
}

const original = readFileSync(MODEL, "utf8");
const originalDigest = sha256(MODEL);
const baseline = verify(MODEL);
const baseVerified = Number(
	/finished with (\d+) verified/.exec(baseline.out)?.[1] ?? "0",
);
const scratch = mkdtempSync(join(tmpdir(), "ace02c2-mutants-"));
const results: unknown[] = [];

for (const m of MUTANTS) {
	const occurrences = original.split(m.search).length - 1;
	if (occurrences !== 1) {
		results.push({
			key: m.key,
			family: m.family,
			state: "invalid",
			reason: `search occurrences=${occurrences}`,
		});
		continue;
	}
	const copy = join(scratch, `ace02c2.${m.key}.dfy`);
	const mutated = original.replace(m.search, m.replace);
	writeFileSync(copy, mutated);
	const digest = sha256(copy);
	const child = verify(copy);
	const ranges = declareRanges(mutated);
	const intended = ranges.find((r) => r.name === m.lemma);
	const errs = errorLines(child.out, copy);
	const namesIntended =
		intended !== undefined &&
		errs.some((l) => l >= intended.start && l <= intended.end);
	const syntax = /parse errors|resolution errors|does not exist|error CS/i.test(
		child.out,
	);
	let state: string;
	if (child.error !== null || child.signal !== null || child.status === null)
		state = "not-run";
	else if (child.status === 0) state = "survived";
	else if (syntax) state = "invalid";
	else if (namesIntended) state = "killed";
	else state = "invalid";
	results.push({
		key: m.key,
		family: m.family,
		intent: m.intent,
		site: m.search,
		mutant: m.replace,
		mutantDigest: digest,
		lemma: m.lemma,
		lemmaRange: intended ?? null,
		errorLines: errs,
		childStatus: child.status,
		childSignal: child.signal,
		diagnosticNamesLemma: namesIntended,
		verified: Number(
			/finished with (\d+) verified/.exec(child.out)?.[1] ?? "0",
		),
		state,
	});
}

const afterDigest = sha256(MODEL);
const postRestore = verify(MODEL);
const receipt = {
	model: MODEL,
	originalDigest,
	postRestoreDigest: afterDigest,
	restoreByteIdentical: originalDigest === afterDigest,
	history:
		"every mutant is applied INDEPENDENTLY to the same pristine model bytes (no cumulative mutation)",
	baseline: { childStatus: baseline.status, verified: baseVerified },
	postRestore: {
		childStatus: postRestore.status,
		verified: Number(
			/finished with (\d+) verified/.exec(postRestore.out)?.[1] ?? "0",
		),
	},
	results,
};
if (RECEIPT !== undefined && RECEIPT !== "") {
	writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`);
}
const killed = results.filter(
	(r) => (r as { state?: string }).state === "killed",
).length;
console.log(
	JSON.stringify({
		killed,
		total: results.length,
		baselineVerified: baseVerified,
		restoreByteIdentical: originalDigest === afterDigest,
	}),
);
