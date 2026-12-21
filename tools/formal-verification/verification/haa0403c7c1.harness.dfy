// ACT-CLINEMM-HAA-04-03-C7-C1 — EXECUTABLE CROSS-CHECK HARNESS.
// Proves nothing. It EXECUTES the VERIFIED C7-C1 model over a bounded
// deterministic corpus and prints canonical rows so the TS correspondence
// runner can compare the REAL production seam
// (`observeSubmittedRequestLineage` in
// sdk/packages/core/src/observability/context-economics-preparation-capture.ts,
// driven through the ACTUAL TDP consumer ingress
// `observeDispatchFromProviderSubmission`) against the model decisions.
//
// Translate:
//   dafny translate js --include-runtime haa0403c7c1.harness.dfy -o <dir>/harness
//   bun <dir>/harness.js
include "haa0403c7c1.exact-submission-scope.dfy"

function B2(t: bool): string {
  if t then "T" else "F"
}

function TaskCode(t: TaskFact): string {
  match t
  case TaskAbsent => "absent"
  case TaskEstablished(id) => id
}

function EpochCode(e: EpochFact): string {
  match e
  case EpochAbsent => "absent"
  case EpochObserved(v) => if v == 1 then "1" else if v == 2 then "2" else "9"
}

function SeriesName(c: SeriesClass): string {
  match c
  case FirstObservation => "first-observation"
  case RetrySameSurface => "retry-same-surface"
  case FreshIdenticalSurface => "fresh-identical-surface"
  case FreshAppend => "fresh-append"
  case SurfaceReplaced => "surface-replaced"
  case ScopeChanged => "scope-changed"
  case Conflict => "conflict"
  case UnknownClass => "unknown"
}

function SurfaceName(s: Surface): string {
  match s
  case SEqual => "equal"
  case SAppend => "append"
  case SReplaced => "replaced"
  case SUnknown => "unknown"
}

function RelName(r: FinalRelation): string {
  match r
  case REqual => "equal"
  case RDiffers => "differs"
  case RUnknown => "unknown"
}

// SCOPE|<tag>|<subTask>|<pendTask>|<session>|<preparation>|<attempt>|<pending>|
//   <duplicate>|<capacity>|<alreadySubmitted>|<bindsExact>
method PrintScope(tag: string, f: BindingFactsEx) {
  print "SCOPE|", tag, "|", TaskCode(f.submissionTask), "|", TaskCode(f.pendingTask), "|",
    B2(f.sessionEstablished), "|", B2(f.preparationEstablished), "|",
    B2(f.attemptEstablished), "|",
    (if f.pending == PendingFound then "Found" else "Absent"), "|",
    B2(f.duplicateAttempt), "|", B2(f.attemptCapacityFull), "|",
    B2(f.alreadySubmitted), "|", B2(BindsExact(f)), "\n";
}

// EPOCH|<tag>|<subEpoch>|<pendEpoch>|<comparable>|<establishedEqual>
method PrintEpoch(tag: string, sub: EpochFact, pend: EpochFact) {
  print "EPOCH|", tag, "|", EpochCode(sub), "|", EpochCode(pend), "|",
    B2(EpochComparable(sub, pend)), "|", B2(EpochEstablishedEqual(sub, pend)), "\n";
}

// LIN2|<tag>|NoChange
// LIN2|<tag>|Bound|<submitted>|<classification>|<surface>|<relation>
method PrintLineage(tag: string, f: BindingFactsEx, h: LineageScratch,
  identity: LogicalIdentityRelation, scope: ScopeComparability, cur: RepresentationFact) {
  var step := StepExact(f, h, identity, scope, cur, "p1");
  match step
  case NoChange => print "LIN2|", tag, "|NoChange\n";
  case Bound(submitted, classification, relation, surface, _) =>
    print "LIN2|", tag, "|Bound|", B2(submitted), "|", SeriesName(classification), "|",
      SurfaceName(surface), "|", RelName(relation), "\n";
}

// A fully established binding fact set with the given task facts.
function ExactFacts(s: TaskFact, p: TaskFact): BindingFactsEx {
  BindingFactsEx(true, true, true, PendingFound, s, p, EpochObserved(1), EpochAbsent,
    false, false, false, false)
}

method EnumScope() {
  // s01..s14 — the exact task-scope corpus.
  PrintScope("s01", ExactFacts(TaskEstablished("task-A"), TaskEstablished("task-A")));
  PrintScope("s02", ExactFacts(TaskEstablished("task-B"), TaskEstablished("task-A")));
  PrintScope("s03", ExactFacts(TaskAbsent, TaskEstablished("task-A")));
  PrintScope("s04", ExactFacts(TaskEstablished("task-A"), TaskAbsent));
  PrintScope("s05", ExactFacts(TaskAbsent, TaskAbsent));
  PrintScope("s06", BindingFactsEx(false, true, true, PendingFound,
    TaskEstablished("task-A"), TaskEstablished("task-A"), EpochObserved(1), EpochAbsent,
    false, false, false, false));
  PrintScope("s07", BindingFactsEx(true, false, true, PendingFound,
    TaskEstablished("task-A"), TaskEstablished("task-A"), EpochObserved(1), EpochAbsent,
    false, false, false, false));
  PrintScope("s08", BindingFactsEx(true, true, false, PendingFound,
    TaskEstablished("task-A"), TaskEstablished("task-A"), EpochObserved(1), EpochAbsent,
    false, false, false, false));
  PrintScope("s09", BindingFactsEx(true, true, true, PendingAbsent,
    TaskEstablished("task-A"), TaskEstablished("task-A"), EpochObserved(1), EpochAbsent,
    false, false, false, false));
  PrintScope("s10", BindingFactsEx(true, true, true, PendingFound,
    TaskEstablished("task-A"), TaskEstablished("task-A"), EpochObserved(1), EpochAbsent,
    true, false, false, false));
  PrintScope("s11", BindingFactsEx(true, true, true, PendingFound,
    TaskEstablished("task-A"), TaskEstablished("task-A"), EpochObserved(1), EpochAbsent,
    false, true, false, false));
  PrintScope("s12", BindingFactsEx(true, true, true, PendingFound,
    TaskEstablished("task-A"), TaskEstablished("task-A"), EpochObserved(1), EpochAbsent,
    false, false, true, false));
  PrintScope("s13", BindingFactsEx(true, true, true, PendingFound,
    TaskEstablished("task-B"), TaskEstablished("task-A"), EpochObserved(1), EpochAbsent,
    false, false, true, false));
  PrintScope("s14", BindingFactsEx(true, true, true, PendingFound,
    TaskEstablished("task-B"), TaskEstablished("task-A"), EpochObserved(1), EpochObserved(1),
    true, false, false, false));
  // s15/s16 — the same session/preparation/attempt facts, ONLY the task differs.
  PrintScope("s15", ExactFacts(TaskEstablished("task-1"), TaskEstablished("task-10")));
  PrintScope("s16", ExactFacts(TaskEstablished("task-10"), TaskEstablished("task-10")));
  // s17/s18 — the INCUMBENT conflicting-fact condition (model / provider).
  PrintScope("s17", BindingFactsEx(true, true, true, PendingFound,
    TaskEstablished("task-A"), TaskEstablished("task-A"), EpochObserved(1), EpochAbsent,
    false, false, false, true));
  PrintScope("s18", BindingFactsEx(true, true, true, PendingFound,
    TaskEstablished("task-B"), TaskEstablished("task-A"), EpochObserved(1), EpochAbsent,
    false, false, false, true));
}

method EnumEpoch() {
  // The PRODUCTION-SHAPED epoch fact pair: the HAA preparation-side epoch is
  // NOT AVAILABLE and the observation contract carries no epoch field, so the
  // only reachable production pair is (absent, absent). The observed-epoch
  // pairs are proven by named lemmas, not by an oracle row.
  PrintEpoch("e5", EpochAbsent, EpochAbsent);
}

method EnumLineage() {
  // n1 — eligible task, no history: the FIRST SUBMISSION classifies first.
  PrintLineage("n1", ExactFacts(TaskEstablished("task-A"), TaskEstablished("task-A")),
    NoHistory, IdentityUnknown, ScopeUnknown, RepComplete("x", "final", 1));
  // n2 — foreign task, no history: NO transition.
  PrintLineage("n2", ExactFacts(TaskEstablished("task-B"), TaskEstablished("task-A")),
    NoHistory, IdentityUnknown, ScopeUnknown, RepComplete("x", "final", 1));
  // n3 — missing submission task, no history: NO transition.
  PrintLineage("n3", ExactFacts(TaskAbsent, TaskEstablished("task-A")),
    NoHistory, IdentityUnknown, ScopeUnknown, RepComplete("x", "final", 1));
  // h1 — eligible task, observed history, EQUAL final representation (scope
  // unknown in the production seam): relation equal, classification unknown.
  PrintLineage("h1", ExactFacts(TaskEstablished("task-A"), TaskEstablished("task-A")),
    HistoryObserved("p0", RepComplete("x", "final", 1)),
    IdentityDistinct, ScopeUnknown, RepComplete("x", "final", 1));
  // h2 — foreign task, observed history: NO transition, no history advance.
  PrintLineage("h2", ExactFacts(TaskEstablished("task-B"), TaskEstablished("task-A")),
    HistoryObserved("p0", RepComplete("x", "final", 1)),
    IdentityDistinct, ScopeUnknown, RepComplete("x", "final", 1));
  // h3 — eligible task, observed history, DIFFERING final representation.
  PrintLineage("h3", ExactFacts(TaskEstablished("task-A"), TaskEstablished("task-A")),
    HistoryObserved("p0", RepComplete("x", "final", 1)),
    IdentityDistinct, ScopeUnknown, RepComplete("y", "final", 1));
  // h4 — eligible task, LOST history: unknown, never first-observation.
  PrintLineage("h4", ExactFacts(TaskEstablished("task-A"), TaskEstablished("task-A")),
    HistoryLost, IdentityUnknown, ScopeUnknown, RepComplete("x", "final", 1));
  // h5 — eligible task but duplicate attempt: NO transition.
  PrintLineage("h5", BindingFactsEx(true, true, true, PendingFound,
    TaskEstablished("task-A"), TaskEstablished("task-A"), EpochObserved(1), EpochAbsent,
    true, false, false, false), NoHistory, IdentityUnknown, ScopeUnknown,
    RepComplete("x", "final", 1));
  // h6 — eligible task, already submitted (distinct retry): NO transition.
  PrintLineage("h6", BindingFactsEx(true, true, true, PendingFound,
    TaskEstablished("task-A"), TaskEstablished("task-A"), EpochObserved(1), EpochAbsent,
    false, false, true, false), HistoryObserved("p0", RepComplete("x", "final", 1)),
    IdentityDistinct, ScopeUnknown, RepComplete("x", "final", 1));
}

method Main() {
  EnumScope();
  EnumEpoch();
  EnumLineage();
}
