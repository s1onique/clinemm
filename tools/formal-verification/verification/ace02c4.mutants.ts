/**
 * ACT-CLINEMM-ACE-02-C4-EXECUTABLE-PANEL-AND-FORMAL-QUALIFICATION-CLOSURE-01
 * W2 — renewed semantic mutation campaign (C4).
 *
 * Renews the 13 frozen C2 semantic sites (M01 M02a M02b M03a M03b M03c M04 M05
 * M06 M07 M08 M08b M09) with the exact search/replace edits and intended
 * lemmas taken from the sealed C2 runner `ace02c2.mutants.ts`. No adapter file
 * was added for C4, so the CM1/CM2/CM3 classes map onto existing frozen sites.
 * Every mutant is applied to a SCRATCH COPY of the frozen C2 model (qualified
 * bytes never modified), verified with incumbent `dafny verify`, classified:
 *   killed = child nonzero AND diagnostic names the intended lemma
 *   survived = child exited 0
 *   invalid = syntax/type/timeout or failure not naming the lemma
 *
 * Usage: bun ace02c4.mutants.ts [receipt.json]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const MODEL =
  "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/ace02c2.argv-authorization.dfy";
const RECEIPT = process.argv[2];

type Site = { key: string; cls: string; lemma: string; search: string; replace: string };

const SITES: Site[] = [
  {
    key: "M01",
    cls: "CM2",
    lemma: "FQ03_NonFaithfulNeverAllow",
    search:
      "  else if ruleMatched && ArgvFaithful(s) && BoundAll(s, ev) then (Allow, RRuleMatched)",
    replace: "  else if ruleMatched then (Allow, RRuleMatched)",
  },
  {
    key: "M02a",
    cls: "CM1",
    lemma: "FQ02_SameDisplayDistinctIdentity",
    search:
      '  Display(s) + "|" + s.executable + "|" + Join(ArgvTexts(s)) + "|" +\n    Join(seq(|s.argv|, i requires 0 <= i < |s.argv| => FlagText(s.argv[i].faithful)))',
    replace: "  Display(s)",
  },
  {
    key: "M02b",
    cls: "CM1",
    lemma: "FQ03_NonFaithfulNeverAllow",
    search:
      "  else if ruleMatched && ArgvFaithful(s) && BoundAll(s, ev) then (Allow, RRuleMatched)",
    replace: "  else if ruleMatched && BoundAll(s, ev) then (Allow, RRuleMatched)",
  },
  {
    key: "M03a",
    cls: "CM2",
    lemma: "FQ03_ModeAllRequiresFaithfulAndBound",
    search: "    if ArgvFaithful(s) && BoundAll(s, ev) then (Allow, RHostModeAll)",
    replace: "    if true then (Allow, RHostModeAll)",
  },
  {
    key: "M03b",
    cls: "CM1",
    lemma: "FQ03_RenderedDigestAloneDoesNotPromote",
    search: "  else if !pe.parserSubjectFaithful then band",
    replace: "  else if false then band",
  },
  {
    key: "M03c",
    cls: "CM1",
    lemma: "FQ02_PromotionRequiresTokensAndDigest",
    search: "  else if pe.subjectDigest != SubjectDigest(s) then band",
    replace: "  else if false then band",
  },
  {
    key: "M04",
    cls: "CM2",
    lemma: "FQ01_StaleForeignRevokedNeverAllow",
    search:
      "  else if !snap.grantLive || !snap.subjectMatches || snap.revision < 0 then (Ask, RHostWorkspaceAsk)",
    replace: "  else if false then (Ask, RHostWorkspaceAsk)",
  },
  {
    key: "M05",
    cls: "CM2",
    lemma: "FQ04_TypedSubjectNeedsDirectRoute",
    search: "  route == RouteBackgroundDirect",
    replace: "  route != RouteUnknown",
  },
  {
    key: "M06",
    cls: "CM2",
    lemma: "FQ05_BatchRequiresEveryMember",
    search:
      "  (forall i :: 0 <= i < |members| ==> perMember[i] && BoundAll(members[i], slices[i]))",
    replace:
      "  (exists i :: 0 <= i < |members| && perMember[i] && BoundAll(members[i], slices[i]))",
  },
  {
    key: "M07",
    cls: "CM2",
    lemma: "FQ04_MissingPrepareOrBackendRefuses",
    search: "  RouteAdmitsTyped(plan.route) &&\n  plan.prepareOk && plan.backendAvailable",
    replace: "  RouteAdmitsTyped(plan.route)",
  },
  {
    key: "M08",
    cls: "CM3",
    lemma: "FQ06_UnboundVerdictCannotDispatch",
    search: "  r.decidee == r.dispatching &&\n",
    replace: "",
  },
  {
    key: "M08b",
    cls: "CM3",
    lemma: "FQ06_DuplicateCannotDispatch",
    search: "  r.prepareOk &&\n  !r.alreadyDispatched",
    replace: "  r.prepareOk",
  },
  {
    key: "M09",
    cls: "CM2",
    lemma: "FQ07_NonZeroExitIsNotSuccess",
    search:
      "  |required| > 0 && FactsDelivered(delivered, required) && term.Exited? && term.code == 0",
    replace: "  |required| > 0",
  },
];

function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function verify(path: string) {
  const r = spawnSync("dafny", ["verify", path, "--cores", "2"], { encoding: "utf8" });
  return {
    status: r.status,
    signal: r.signal,
    error: r.error ? String(r.error) : null,
    out: `${r.stdout ?? ""}${r.stderr ?? ""}`,
  };
}

function declareRanges(source: string): Array<{ name: string; start: number; end: number }> {
  const lines = source.split("\n");
  const decls: Array<{ name: string; start: number }> = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*(?:lemma|function|predicate|datatype|method)\s+([A-Za-z0-9_]+)/.exec(
      lines[i] ?? "",
    );
    if (m?.[1] !== undefined) decls.push({ name: m[1], start: i + 1 });
  }
  return decls.map((d, idx) => ({
    name: d.name,
    start: d.start,
    end: idx + 1 < decls.length ? (decls[idx + 1]?.start ?? lines.length) - 1 : lines.length,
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
const baseVerified = Number(/finished with (\d+) verified/.exec(baseline.out)?.[1] ?? "0");
const scratch = mkdtempSync(join(tmpdir(), "ace02c4-mutants-"));
const results: unknown[] = [];

for (const s of SITES) {
  const occurrences = original.split(s.search).length - 1;
  if (occurrences !== 1) {
    results.push({ key: s.key, cls: s.cls, lemma: s.lemma, state: "invalid", reason: `occurrences=${occurrences}` });
    continue;
  }
  const copy = join(scratch, `ace02c4.${s.key}.dfy`);
  const mutated = original.replace(s.search, s.replace);
  writeFileSync(copy, mutated);
  const digest = sha256(copy);
  const child = verify(copy);
  const intended = declareRanges(mutated).find((r) => r.name === s.lemma);
  const errs = errorLines(child.out, copy);
  const namesIntended = intended !== undefined && errs.some((l) => l >= intended.start && l <= intended.end);
  const syntax = /parse errors|resolution errors|does not exist|error CS/i.test(child.out);
  let state: string;
  if (child.error !== null || child.signal !== null || child.status === null) state = "not-run";
  else if (child.status === 0) state = "survived";
  else if (syntax) state = "invalid";
  else if (namesIntended) state = "killed";
  else state = "invalid";
  results.push({
    key: s.key,
    cls: s.cls,
    lemma: s.lemma,
    mutantDigest: digest,
    lemmaRange: intended ?? null,
    errorLines: errs,
    childStatus: child.status,
    childSignal: child.signal,
    diagnosticNamesLemma: namesIntended,
    verified: Number(/finished with (\d+) verified/.exec(child.out)?.[1] ?? "0"),
    state,
  });
}

const afterDigest = sha256(MODEL);
const postRestore = verify(MODEL);
const receipt = {
  act: "ACT-CLINEMM-ACE-02-C4-EXECUTABLE-PANEL-AND-FORMAL-QUALIFICATION-CLOSURE-01",
  model: MODEL,
  originalDigest,
  postRestoreDigest: afterDigest,
  restoreByteIdentical: originalDigest === afterDigest,
  classMapNote:
    "No adapter file added for C4; CM1/CM2/CM3 classes map onto existing frozen C2 sites (CM1->M02a/M02b/M03b/M03c, CM2->M01/M03a/M04/M05/M06/M07/M09, CM3->M08/M08b).",
  baseline: { childStatus: baseline.status, verified: baseVerified },
  postRestore: {
    childStatus: postRestore.status,
    verified: Number(/finished with (\d+) verified/.exec(postRestore.out)?.[1] ?? "0"),
  },
  results,
};
if (RECEIPT !== undefined && RECEIPT !== "") {
  writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`);
}
const killed = results.filter((r) => (r as { state?: string }).state === "killed").length;
console.log(
  JSON.stringify({ killed, total: results.length, baselineVerified: baseVerified, restoreByteIdentical: originalDigest === afterDigest }),
);
