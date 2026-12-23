#!/usr/bin/env bun
/**
 * ACT-CLINEMM-AA-05-21-C3-INTEGRATED-QUALIFICATION-AND-SDK-FRESHNESS-01
 *
 * W2 — SEMANTIC MUTANT CAMPAIGN for the Q1-Q8 successor model
 * (`aa0521c3.integrated-readiness.dfy`).
 *
 * Each mutant is a ONE-POINT semantic weakening of the successor model. The
 * campaign asserts, for every mutant:
 *   - the mutant is a VALID Dafny program (no parse / syntax error), and
 *   - `dafny verify` FAILS with a real verification error whose location lies
 *     inside the intended theorem, i.e. the intended theorem — not a syntax
 *     accident — rejected the weakening.
 *
 * The unmodified model is re-verified at the end (restored GREEN).
 *
 * Run: bun tools/formal-verification/verification/aa0521c3.mutants.ts
 */
import { spawnSync } from "node:child_process"
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const HERE = import.meta.dir
const MODEL = join(HERE, "aa0521c3.integrated-readiness.dfy")
const PREDECESSOR = join(HERE, "aa0521c1.repository-inspection-qualification.dfy")
const modelText = readFileSync(MODEL, "utf8")

interface MutantSpec {
  id: string
  intent: string
  /** The intended theorem the mutant must fail. */
  intendedLemma: string
  oldText: string
  newText: string
}

const MUTANTS: MutantSpec[] = [
  {
    id: "m1_stale_artifact_classified_ready",
    intent: "a STALE artifact binding is treated as bound, so the stale receipt claims readiness",
    intendedLemma: "Q2_StaleArtifactCannotEstablish",
    oldText: "predicate Bound(b: Binding) {\n  |b.expected| > 0 && b.expected == b.observed\n}",
    newText: "predicate Bound(b: Binding) {\n  true\n}",
  },
  {
    id: "m2_failed_import_ignored",
    intent: "a FAILED import observation is ignored by the receipt validator",
    intendedLemma: "Q2_FailedImportCannotEstablish",
    oldText:
      "predicate ReceiptValid(r: ReadinessReceipt) {\n  Bound(r.source) && Bound(r.pkg) && Bound(r.artifact) &&\n  r.importState == Imported && ToolchainMatch(r.toolchain)\n}",
    newText:
      "predicate ReceiptValid(r: ReadinessReceipt) {\n  Bound(r.source) && Bound(r.pkg) && Bound(r.artifact) &&\n  ToolchainMatch(r.toolchain)\n}",
  },
  {
    id: "m3_missing_mandatory_phase_promoted",
    intent: "a mandatory scope that did NOT pass is promoted (the status check is dropped)",
    intendedLemma: "Q3_TimeoutNotPromoted",
    oldText:
      "  else results[0].status == ScopePass && results[0].subject == subject &&\n       AllScopesPass(results[1..], subject)",
    newText: "  else results[0].subject == subject &&\n       AllScopesPass(results[1..], subject)",
  },
  {
    id: "m4_wrong_source_receipt_accepted",
    intent: "a scope that passed for a DIFFERENT subject is accepted for this subject",
    intendedLemma: "Q3_WrongSubjectScopeNotPromoted",
    oldText:
      "  else results[0].status == ScopePass && results[0].subject == subject &&\n       AllScopesPass(results[1..], subject)",
    newText: "  else results[0].status == ScopePass &&\n       AllScopesPass(results[1..], subject)",
  },
  {
    id: "m5_consent_confused_with_reachability",
    intent: "reachability is treated as independent consent: admission drops the authority requirement",
    intendedLemma: "Q5_RegistrationDoesNotAuthorize",
    oldText:
      "predicate AdmittedInspection(a: ActivationState, sw: FeatureSwitch, s: Selection, auth: AuthState) {\n  Reachable(a, sw) && AuthValid(auth)\n}",
    newText: "predicate AdmittedInspection(a: ActivationState, sw: FeatureSwitch, s: Selection, auth: AuthState) {\n  Reachable(a, sw)\n}",
  },
  {
    id: "m6_partial_result_promoted",
    intent: "a result without INDEPENDENT equality is promoted to material completion",
    intendedLemma: "Q6_NoIndependentEqualityIsNotMaterial",
    oldText:
      "predicate MaterialCompletion(e: ExecutionFacts) {\n  e.resultClass == TypedComplete && e.admitted && e.executed && e.independentlyEqual\n}",
    newText: "predicate MaterialCompletion(e: ExecutionFacts) {\n  e.resultClass == TypedComplete && e.admitted && e.executed\n}",
  },
  {
    id: "m7_occurrence_collapsed",
    intent: "model-only / control rows inflate the production coverage denominator",
    intendedLemma: "Q7_ModelOnlyDoesNotInflateCoverage",
    oldText: "function Coverage(rows: seq<Row>): nat {\n  CountKind(rows, ProductionRow)\n}",
    newText: "function Coverage(rows: seq<Row>): nat {\n  |rows|\n}",
  },
  {
    id: "m8_source_promoted_to_live",
    intent: "a SOURCE-ONLY receipt is treated as implying native/live claims",
    intendedLemma: "Q8_SourceOnlyDoesNotImplyNative",
    oldText: "predicate SourceOnlySupports(c: Claim) {\n  c == SourceQualified\n}",
    newText: "predicate SourceOnlySupports(c: Claim) {\n  true\n}",
  },
]

function lemmaLineRange(text: string, lemma: string): [number, number] | null {
  const lines = text.split("\n")
  const start = lines.findIndex((l) => l.trim().startsWith(`lemma ${lemma}(`))
  if (start < 0) return null
  let end = start
  for (let i = start + 1; i < lines.length; i += 1) {
    end = i
    if (lines[i]!.trim().startsWith("}")) break
  }
  return [start + 1, end + 1]
}

let failed = 0
const report: string[] = []

for (const m of MUTANTS) {
  const occurrences = modelText.split(m.oldText).length - 1
  if (occurrences !== 1) {
    failed += 1
    report.push(`MUTANT_INVALID ${m.id}: anchor occurs ${occurrences} times (expected 1)`)
    continue
  }
  const mutantText = modelText.replace(m.oldText, m.newText)
  const range = lemmaLineRange(mutantText, m.intendedLemma)
  if (!range) {
    failed += 1
    report.push(`MUTANT_INVALID ${m.id}: intended lemma ${m.intendedLemma} not found`)
    continue
  }
  const dir = mkdtempSync(join(tmpdir(), `aa0521c3-mutant-${m.id}-`))
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, "aa0521c3.integrated-readiness.dfy"), mutantText, "utf8")
  copyFileSync(PREDECESSOR, join(dir, "aa0521c1.repository-inspection-qualification.dfy"))
  const resp = spawnSync("dafny", ["verify", "aa0521c3.integrated-readiness.dfy"], {
    cwd: dir,
    encoding: "utf8",
    env: process.env,
  })
  const out = `${resp.stdout ?? ""}${resp.stderr ?? ""}`
  const syntaxError = /parse errors? detected|syntax error|TypeIdentOptional/i.test(out)
  const errorLines: number[] = []
  for (const line of out.split("\n")) {
    const hit = line.match(/aa0521c3\.integrated-readiness\.dfy\((\d+),/)
    if (hit) errorLines.push(Number(hit[1]))
  }
  const inIntended = errorLines.some((ln) => ln >= range[0] && ln <= range[1])
  const rejected = (resp.status ?? 0) !== 0 && !syntaxError && inIntended
  if (!rejected) failed += 1
  report.push(
    `${rejected ? "MUTANT_REJECTED" : "MUTANT_NOT_REJECTED"} ${m.id} | exit=${resp.status} | intended=${m.intendedLemma} lines=${range[0]}-${range[1]} errorLines=[${errorLines.join(",")}] | inIntended=${inIntended} syntaxError=${syntaxError} | ${m.intent}`,
  )
}

const green = spawnSync("dafny", ["verify", "aa0521c3.integrated-readiness.dfy"], {
  cwd: HERE,
  encoding: "utf8",
  env: process.env,
})
const greenOut = `${green.stdout ?? ""}${green.stderr ?? ""}`
const greenOk = (green.status ?? 0) === 0 && /0 errors/.test(greenOut)

console.log(report.join("\n"))
console.log(`\nRESTORED_GREEN exit=${green.status} ok=${greenOk}`)
console.log(greenOut.trim())
console.log(`\nMUTANT_CAMPAIGN rejected=${MUTANTS.length - failed}/${MUTANTS.length}`)
process.exit(failed === 0 && greenOk ? 0 : 1)
