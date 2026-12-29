/**
 * ACT-CLINEMM-ACE-02-C6 W3b — genuine C5/C6 SEMANTIC MUTATION campaign at the
 * changed load-bearing contracts of the admitted C5 harness
 * (`ace02c5.correspondence-harness.dfy`).
 *
 * Each mutant is applied INDEPENDENTLY to the same pristine harness bytes in an
 * isolated ACT-owned scratch copy (the qualified bytes are never modified),
 * verified with the incumbent `dafny verify`, and classified:
 *   killed   = child nonzero AND the diagnostic names the INTENDED lemma
 *   survived = child exited 0
 *   invalid  = syntax/type/timeout/crash or a failure not naming the lemma
 *
 * Contracts covered here (the frozen C2 lattice is renewed separately by the
 * admitted `ace02c2.mutants.ts` campaign): structure-only eligibility and
 * L2/L2b, distinct mode-ALL opaque authorization, the opaque composition
 * requirement on the structure-caused branch, parser-proven leaf/binding,
 * hard floor, strengthening provenance and the Seatbelt obligation, the
 * promotion-source constructor, deny monotonicity and path reachability.
 *
 * Usage: bun ace02c6.mutants.ts [receipt.json]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	copyFileSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const VERIFY_DIR =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification";
const MODEL = `${VERIFY_DIR}/ace02c5.correspondence-harness.dfy`;
const INCLUDED = `${VERIFY_DIR}/ace02c2.argv-authorization.dfy`;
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
		key: "C6M01",
		family: "C6M01-structure-only-eligibility-widened",
		intent:
			"add an authority-bearing V1 ASK reason to the structure-only promotable class",
		search:
			"  src == SrcSafeOnlyFallthrough || src == SrcRiskOpaqueComposition",
		replace:
			"  src == SrcSafeOnlyFallthrough || src == SrcRiskOpaqueComposition || src == SrcWorkspacePathAuthority",
		lemma: "L2b_AuthorityAskNeverPromoted",
	},
	{
		key: "C6M02",
		family: "C6M02-L2-parser-proven-without-structure-only",
		intent:
			"let the parser-proven branch promote an authority-bearing V1 ASK reason (L2)",
		search:
			"  g.sourceBound &&\n  v1.disposition != NeverAuto &&\n  StructureOnlyPromotable(v1.source) &&\n  !g.pathBearingEvidenceMissing &&",
		replace:
			"  g.sourceBound &&\n  v1.disposition != NeverAuto &&\n  !g.pathBearingEvidenceMissing &&",
		lemma: "L2_PromotionRequiresStructureOnlyOrModeAllGate",
	},
	{
		key: "C6M03",
		family: "C6M03-parser-proven-without-subject-faithfulness",
		intent:
			"drop the typed-projection guard (parserSubjectFaithful) from the parser-proven branch",
		search: "  g.parserSubjectFaithful &&\n  g.hasParserProvenLeaf &&",
		replace: "  g.hasParserProvenLeaf &&",
		lemma: "L4_ParserProvenNeedsLeafAndBinding",
	},
	{
		key: "C6M04",
		family: "C6M04-mode-all-gate-widened",
		intent:
			"let the mode-ALL opaque gate fire from a non-mode-ALL V1 ASK reason (distinct authorization path)",
		search:
			"  v1.source == SrcModeAllOpaqueAuthorityIndeterminate &&\n  g.modeAll &&",
		replace: "  g.modeAll &&",
		lemma: "L3_ModeAllOpaquePathIsDisjointFromStructureOnly",
	},
	{
		key: "C6M05",
		family: "C6M05-structure-caused-without-opaque-token",
		intent:
			"drop the opaque-composition-token gate from the structure-caused promotion branch",
		search: "  g.opaqueCommandCount > 0\n}",
		replace: "  g.opaqueCommandCount > 0 && g.hasParserProvenLeaf\n}",
		lemma: "L9_EachPathReachableAndDiscriminating",
	},
	{
		key: "C6M06",
		family: "C6M06-hard-floor-dropped",
		intent:
			"let the structure-caused branch promote a never-auto-approve (hard floor) V1 ASK",
		search:
			"  v1.disposition != NeverAuto &&\n  StructureOnlyPromotable(v1.source) &&\n  !g.pathBearingEvidenceMissing &&\n  g.pathBearingEvidenceBound &&\n  g.opaqueCommandCount > 0",
		replace:
			"  StructureOnlyPromotable(v1.source) &&\n  !g.pathBearingEvidenceMissing &&\n  g.pathBearingEvidenceBound &&\n  g.opaqueCommandCount > 0",
		lemma: "L7_NeverAutoAskNeverPromoted",
	},
	{
		key: "C6M07",
		family: "C6M07-strengthen-provenance-collapsed",
		intent:
			"attribute the V2 strengthening to the promotion source constructor instead of the distinct strengthen constructor",
		search: "      Outcome(VAsk, NeverAuto, SrcRiskV2StructuredStrengthen)",
		replace: "      Outcome(VAsk, NeverAuto, SrcRiskV2StructuredPromotion)",
		lemma: "L10_StrengthenSourceIsDistinctAndNeverAPromotion",
	},
	{
		key: "C6M08",
		family: "C6M08-seatbelt-obligation-dropped",
		intent:
			"let the V2 strengthen branch downgrade an ALLOW even when the Seatbelt obligation is honored",
		search:
			"    else if v1.decision == VAllow && !g.seatbeltObligationHonored then",
		replace: "    else if v1.decision == VAllow then",
		lemma: "L12_SeatbeltObligationHonoredPreventsStrengthen",
	},
	{
		key: "C6M09",
		family: "C6M09-promotion-source-collapsed",
		intent:
			"emit the strengthen constructor on a genuine promotion branch (destroying the distinct-source contract)",
		search:
			"    Outcome(VAllow, AutoEligible, SrcRiskV2StructuredPromotion)\n  else if ModeAllOpaqueAuthority(v1, g) then",
		replace:
			"    Outcome(VAllow, AutoEligible, SrcRiskV2StructuredStrengthen)\n  else if ModeAllOpaqueAuthority(v1, g) then",
		lemma: "L11_PromotionSourceIsThePromotionConstructor",
	},
	{
		key: "C6M10",
		family: "C6M10-deny-monotonicity-broken",
		intent: "let V2 weaken a V1 DENY",
		search: "  if v1.decision == VDeny then v1",
		replace:
			"  if v1.decision == VDeny then Outcome(VAsk, DispAsk, SrcRiskParseFailed)",
		lemma: "L1_DenyNeverWeakened",
	},
	{
		key: "C6M11",
		family: "C6M11-parser-proven-path-made-unreachable",
		intent:
			"add a gate that makes the parser-proven path unreachable (vacuity of the promotion paths)",
		search: "  g.pathBearingEvidenceBound &&\n  g.promoteToAllow\n}",
		replace:
			"  g.pathBearingEvidenceBound &&\n  g.promoteToAllow &&\n  g.modeAll\n}",
		lemma: "L9_EachPathReachableAndDiscriminating",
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
const scratch = mkdtempSync(join(tmpdir(), "ace02c6-mutants-"));
copyFileSync(INCLUDED, join(scratch, "ace02c2.argv-authorization.dfy"));
const results: unknown[] = [];

for (const m of MUTANTS) {
	const occurrences = original.split(m.search).length - 1;
	if (occurrences !== 1) {
		results.push({
			key: m.key,
			family: m.family,
			intent: m.intent,
			lemma: m.lemma,
			state: "invalid",
			reason: `search occurrences=${occurrences}`,
		});
		continue;
	}
	const copy = join(scratch, `ace02c5.${m.key}.dfy`);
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
const auditBaseline = spawnSync("dafny", ["audit", MODEL], {
	encoding: "utf8",
});
const receipt = {
	act: "ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01",
	model: MODEL,
	includedModel: INCLUDED,
	includedDigest: sha256(INCLUDED),
	originalDigest,
	postRestoreDigest: afterDigest,
	restoreByteIdentical: originalDigest === afterDigest,
	history:
		"every mutant is applied INDEPENDENTLY to the same pristine harness bytes (no cumulative mutation); scratch copies are ACT-owned and isolated",
	baseline: { childStatus: baseline.status, verified: baseVerified },
	postRestore: {
		childStatus: postRestore.status,
		verified: Number(
			/finished with (\d+) verified/.exec(postRestore.out)?.[1] ?? "0",
		),
	},
	auditPostRestore: {
		status: auditBaseline.status,
		out: (auditBaseline.stdout ?? "").trim(),
	},
	results,
};
if (RECEIPT !== undefined && RECEIPT !== "") {
	writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`);
}
const killed = results.filter(
	(r) => (r as { state?: string }).state === "killed",
).length;
const survived = results.filter(
	(r) => (r as { state?: string }).state === "survived",
).length;
const invalid = results.filter(
	(r) => (r as { state?: string }).state === "invalid",
).length;
console.log(
	JSON.stringify({
		killed,
		survived,
		invalid,
		total: results.length,
		baselineVerified: baseVerified,
		postRestoreVerified: receipt.postRestore.verified,
		restoreByteIdentical: originalDigest === afterDigest,
		nonKilled: results
			.filter((r) => (r as { state?: string }).state !== "killed")
			.map((r) => ({
				key: (r as { key: string }).key,
				state: (r as { state: string }).state,
				reason: (r as { reason?: string }).reason ?? null,
			})),
	}),
);
if (survived > 0 || invalid > 0) process.exitCode = 1;
