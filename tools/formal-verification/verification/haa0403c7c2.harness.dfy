// ACT-CLINEMM-HAA-04-03-C7-C2-C1 — EXECUTABLE CROSS-CHECK HARNESS.
//
// Proves nothing. It EXECUTES the VERIFIED C7-C2 archive scope model over a
// bounded deterministic corpus and prints canonical rows so the TypeScript
// correspondence runner can compare the REAL production seam
// (`joinPreparationDispatchBindings` in
// apps/vscode/src/sdk/automatic-incident-export-sources.ts and the
// `dispatchBinding` counts of `buildCacheEvidence` in
// apps/vscode/src/sdk/cache-economics-export.ts, driven through the ACTUAL
// archive consumer `prepareAutomaticIncidentExport`) against the model
// decisions.
//
// THE CORPUS IS THE PRODUCTION-REACHABLE POPULATION. The TDP projection the
// archive join reads is SINGLE-SCOPE (one session, one task, one epoch), so a
// same-projection FOREIGN candidate is structurally unreachable: the corpus
// therefore contains NO mixed-scope candidate list and NO absent incident or
// row identity (production emits no retained row at all in those cases). Those
// cases are proven by named lemmas in the model and are declared structurally
// unreachable in formal-coverage.md — they are NOT fabricated as oracle rows.
//
// ROW FORMAT (pipe separated, value part is everything after `ARCHIVE|<tag>`):
//   ARCHIVE|<tag>|<incSess>|<incTask>|<rowSess>|<rowTask>|<rowPrep>|<rowSubmitted>|
//     <candidateCount>|<decision>
// where
//   <decision> = unjoined | ambiguous | joined:<attempt>[,...]
//   <attempt>  = <attemptId>:<usage>   usage = unknown | known(<nat>)
//
// Translate:
//   dafny translate js --include-runtime haa0403c7c2.harness.dfy -o <dir>/harness
//   bun <dir>/harness.js
include "haa0403c7c2.archive-scope-qualification.dfy"

// ---------------------------------------------------------------------------
// Canonical encoders.
// ---------------------------------------------------------------------------

function SmallDigit(d: nat): string {
  if d == 0 then "0"
  else if d == 1 then "1"
  else if d == 2 then "2"
  else if d == 3 then "3"
  else if d == 4 then "4"
  else if d == 5 then "5"
  else if d == 6 then "6"
  else if d == 7 then "7"
  else if d == 8 then "8"
  else "9"
}

function Digits(v: nat): string
  decreases v
{
  if v < 10 then SmallDigit(v) else Digits(v / 10) + SmallDigit(v % 10)
}

function IdCode(x: IdentityFact): string {
  match x
  case IdentityAbsent => "absent"
  case IdentityEstablished(id) => id
}

function UsageCode(u: UsageFact): string {
  match u
  case UsageKnown(v) => "known(" + Digits(v) + ")"
  case UsageUnknown => "unknown"
}

function AttemptsCode(bs: seq<AttemptBinding>): string
  decreases |bs|
{
  if |bs| == 0 then ""
  else if |bs| == 1 then bs[0].attemptId + ":" + UsageCode(bs[0].usage)
  else bs[0].attemptId + ":" + UsageCode(bs[0].usage) + "," + AttemptsCode(bs[1..])
}

function BindingCode(b: ArchiveBinding): string {
  match b
  case Unjoined => "unjoined"
  case Ambiguous => "ambiguous"
  case Joined(attempts) => "joined:" + AttemptsCode(attempts)
}

// ---------------------------------------------------------------------------
// Corpus identifiers. These are the EXACT strings the production correspondence
// test uses, so a row identity is shared by both sides.
// ---------------------------------------------------------------------------

function SessId(): string { "S-HAA" }

function TaskA(): string { "task-A" }

function TaskB(): string { "task-B" }

function Prep1(): string { "prep-1" }

function Prep2(): string { "prep-2" }

function PrepExt(): string { "prep-1-EXTENDED" }

function Att1(): string { "att-1" }

function Att2(): string { "att-2" }

function XSess(): IdentityFact { IdentityEstablished(SessId()) }

function TaskAFact(): IdentityFact { IdentityEstablished(TaskA()) }

function TaskBFact(): IdentityFact { IdentityEstablished(TaskB()) }

function Prep1Fact(): IdentityFact { IdentityEstablished(Prep1()) }

function Prep2Fact(): IdentityFact { IdentityEstablished(Prep2()) }

function PrepExtFact(): IdentityFact { IdentityEstablished(PrepExt()) }

function AIncident(): IncidentIdentity { IncidentIdentity(XSess(), TaskAFact()) }

function ARow(submitted: bool): RetainedRow {
  RetainedRow(XSess(), TaskAFact(), Prep1Fact(), submitted)
}

function Key(task: IdentityFact, prep: IdentityFact): CertifiedKey {
  CertifiedKey(XSess(), task, prep, EpochObserved(1))
}

function Cand(task: IdentityFact, prep: IdentityFact, attempts: seq<Attempt>): Candidate {
  Candidate(Key(task, prep), attempts)
}

// ---------------------------------------------------------------------------
// Row emission.
//
// The trailing seven fields are the SUMMARY DISCLOSURE aggregates of the ONE
// retained row in the population — the exact field set of
// `ProjectionDispatchBindingDisclosure` (buildCacheEvidence):
//   joinedPreparations | unjoinedPreparations | ambiguousPreparations |
//   unknownIdentityPreparations | certifiedAttempts |
//   attemptsWithKnownUsage | attemptsWithUnknownUsage
// ---------------------------------------------------------------------------

method PrintCase(tag: string, incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>) {
  var b := Decide(incident, row, candidates);
  var attempts := AttemptsOf(b);
  print "ARCHIVE|", tag, "|",
    IdCode(incident.session), "|", IdCode(incident.task), "|",
    IdCode(row.session), "|", IdCode(row.task), "|", IdCode(row.preparationRequestId), "|",
    (if row.submitted then "T" else "F"), "|",
    Digits(|candidates|), "|",
    BindingCode(b), "|",
    (if b.Joined? then "1" else "0"), "|",
    (if b == Unjoined then "1" else "0"), "|",
    (if b == Ambiguous then "1" else "0"), "|",
    "0", "|",
    Digits(|attempts|), "|",
    Digits(KnownCount(attempts)), "|",
    Digits(UnknownCount(attempts)), "\n";
}

// ---------------------------------------------------------------------------
// X1 — EXACT SCOPE. Session, task and preparation identity are all required.
// ---------------------------------------------------------------------------

method EnumExactScope() {
  // a01 — exact session + task + preparation: ONE eligible candidate joins with
  // its known-ZERO attempt.
  PrintCase("a01", AIncident(), ARow(true),
    [Cand(TaskAFact(), Prep1Fact(), [Attempt(Att1(), UsageKnown(0))])]);
  // a02 — the same exact scope, attempt usage UNKNOWN: never converted to zero.
  PrintCase("a02", AIncident(), ARow(true),
    [Cand(TaskAFact(), Prep1Fact(), [Attempt(Att1(), UsageUnknown)])]);
  // a03 — a certified RETRY: ONE candidate with TWO attempts, both conserved.
  PrintCase("a03", AIncident(), ARow(true),
    [Cand(TaskAFact(), Prep1Fact(),
      [Attempt(Att1(), UsageKnown(0)), Attempt(Att2(), UsageUnknown)])]);
  // a04 — no certified candidate at all: UNJOINED. No submission ever bound the
  // retained row, so its E3 submitted flag stays FALSE.
  PrintCase("a04", AIncident(), ARow(false), []);
  // a05 — a candidate of a FOREIGN PREPARATION identity (same session + task).
  // The observed submission bound the OTHER preparation, so the retained
  // prep-1 row is never submitted.
  PrintCase("a05", AIncident(), ARow(false),
    [Cand(TaskAFact(), Prep2Fact(), [Attempt(Att1(), UsageKnown(0))])]);
  // a06 — a FOREIGN TASK candidate with the SAME session and preparation
  // identity: the known mismatch dominates, and the runtime-refused submission
  // never bound the retained row.
  PrintCase("a06", AIncident(), ARow(false),
    [Cand(TaskBFact(), Prep1Fact(), [Attempt(Att1(), UsageKnown(0))])]);
  // a12 — a PREFIX-ONLY preparation identity is never an equality: the observed
  // submission bound the EXTENDED preparation, not the retained one.
  PrintCase("a12", AIncident(), ARow(false),
    [Cand(TaskAFact(), PrepExtFact(), [Attempt(Att1(), UsageKnown(0))])]);
}

// ---------------------------------------------------------------------------
// X2 — ELIGIBLE CARDINALITY. Ineligible candidates never change the population.
// ---------------------------------------------------------------------------

method EnumCardinality() {
  // a07 — TWO eligible candidates of the same exact scope: AMBIGUOUS, never a
  // heuristic pick.
  PrintCase("a07", AIncident(), ARow(true),
    [Cand(TaskAFact(), Prep1Fact(), [Attempt(Att1(), UsageUnknown)]),
     Cand(TaskAFact(), Prep1Fact(), [Attempt(Att2(), UsageUnknown)])]);
  // a08 — ONE ineligible (foreign preparation) candidate AND one eligible
  // candidate: the ineligible candidate does not change the population, so the
  // eligible one still joins ALONE.
  PrintCase("a08", AIncident(), ARow(true),
    [Cand(TaskAFact(), Prep2Fact(), [Attempt("att-9", UsageKnown(7))]),
     Cand(TaskAFact(), Prep1Fact(), [Attempt(Att1(), UsageKnown(0))])]);
}

// ---------------------------------------------------------------------------
// X3 — ATTRIBUTION CONSERVATION. Duplicate replay / duplicate receipt
// idempotence at the certified population, and known zero vs unknown usage.
// ---------------------------------------------------------------------------

method EnumConservation() {
  // a09 — a REPLAYED physical attempt is ONE attempt: the certified population
  // conserves it once.
  PrintCase("a09", AIncident(), ARow(true),
    [Cand(TaskAFact(), Prep1Fact(), [Attempt(Att1(), UsageKnown(0))])]);
  // a10 — a DUPLICATE usage receipt for the same attempt is idempotent: the
  // attempt stays ONE known-zero attempt.
  PrintCase("a10", AIncident(), ARow(true),
    [Cand(TaskAFact(), Prep1Fact(), [Attempt(Att1(), UsageKnown(0))])]);
  // a11 — a KNOWN NON-ZERO usage is conserved verbatim (never collapsed to a
  // boolean "has usage").
  PrintCase("a11", AIncident(), ARow(true),
    [Cand(TaskAFact(), Prep1Fact(), [Attempt(Att1(), UsageKnown(7))])]);
}

// ---------------------------------------------------------------------------
// X4 — RUNTIME REFUSAL / ARCHIVE ASSOCIATION CONSISTENCY.
//
// The archive association is at least as strict as the C7-C1 runtime guard: an
// invocation the runtime REFUSES can never be an eligible archive candidate
// (`Lemma_X4_RefusedByC7C1IsNeverEligible`). The a06 row is exactly that
// scenario observed through the archive consumer.
// ---------------------------------------------------------------------------

method EnumConsistency() {
  // a13 — a certified RETRY where BOTH attempts carry KNOWN usage: the known
  // population is conserved as known (KnownCount = 2, UnknownCount = 0).
  PrintCase("a13", AIncident(), ARow(true),
    [Cand(TaskAFact(), Prep1Fact(),
      [Attempt(Att1(), UsageKnown(0)), Attempt(Att2(), UsageKnown(0))])]);
}

method Main() {
  EnumExactScope();
  EnumCardinality();
  EnumConservation();
  EnumConsistency();
}
