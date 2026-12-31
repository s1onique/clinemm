// ACT-CLINEMM-CTX-01-C1 — EXECUTABLE CORRESPONDENCE HARNESS (CTX-01 model).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// accounting functions (`Project`, `Admit`, `Fold`, `Cut`, `Peek`,
// `RecordCompaction`, `OccupancyPercentage`, `BarFill`, `OverWindow`) over a
// REGISTERED, FINITE case population, so every emitted row is a PRODUCED value
// from the verified contract — not a value restated in TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/ctx01c1.correspondence-harness.dfy \
//     -o <disposable-dir>/ctx01oracle
//   ~/.bun/bin/bun <disposable-dir>/ctx01oracle.js
//
// `Main` asserts NOTHING: the correspondence runner compares these rows against
// the REAL production accumulator observed through production functions
// (`recordContextAccountingObservation`, `cutHostContextAccountingReportForSession`,
// `resolveContextAccountingReportForSession`, `recordContextAccountingCompaction`,
// `occupancyPercentage`, `renderBar`).
//
// CANONICAL ROW GRAMMAR (one line per step):
//   name|step|coverage|overflow|logicalRequests|logicalRequestsCoverage|
//   reportedInputPresent|reportedInputTotal|occupancyCoverage|finalValue|lastValue|
//   peakValue|peakKey|knownOccupancy|unknownOccupancy|capacityCoverage|capacityValue|
//   compositionPresent|compositionTokens|compactionCoverage|committedCount|
//   finalCapacity|finalModelId|lastModelId|lastCapacity|peakModelId|peakCapacity|
//   capacityModelId
//
// `OptNat` prints as `null` when the fact is NOT known (never as 0).
// `modelId`/`peakKey` are decimal strings on the production side; the fixtures
// use numeric strings so identical identities compare by exact string equality.
//
// ABSTRACTION BOUNDARY (documented, not a proof): the bounded model does not
// model the CACHE planes (`cacheRead`/`cacheWrite`) nor the `stage` provenance
// labels; those are covered by the production regression witness. The model
// does model the composition estimate plane, which is compared here.
include "ctx01c1.context-accounting.dfy"

function BoolToken(b: bool): string {
  if b then "true" else "false"
}

function CompletenessToken(c: Completeness): string {
  match c
  case CvgComplete => "complete"
  case CvgPartial => "partial"
  case CvgUnavailable => "unavailable"
}

function CoverageToken(c: Coverage): string {
  match c
  case CovAvailable => "available"
  case CovPartial => "partial"
  case CovUnavailable => "unavailable"
}

/** Print ONE optional fact: `null` when NOT known, else its decimal value. */
method PrintOpt(x: OptNat) {
  match x {
    case NoNat => print "null";
    case SomeNat(v) => print v;
  }
}

/**
 * Emit ONE canonical projection row for the accumulator `a`.
 *
 * The model's OWN `Project`, `ScanOrder` and `FinalKey` produce every value;
 * the row only serializes them into the compared grammar.
 */
method EmitRow(name: string, step: nat, a: Acc) {
  var p := Project(a);
  var s := ScanOrder(a.order, a.occurrences);
  var fk := FinalKey(a);
  var hasFinal := fk != NoNat && Val(fk) in a.occurrences;
  var finalCap: OptNat := if hasFinal then a.occurrences[Val(fk)].capacity else NoNat;
  var finalModel: OptNat := if hasFinal then a.occurrences[Val(fk)].modelId else NoNat;
  print name, "|", step, "|", CompletenessToken(p.coverage), "|", p.overflow, "|",
    p.logicalRequests, "|", CoverageToken(p.logicalRequestsCoverage), "|",
    BoolToken(p.reportedInputPresent), "|";
  if p.reportedInputPresent { print p.reportedInputTotal; } else { print "null"; }
  print "|", CoverageToken(p.occupancyCoverage), "|";
  PrintOpt(p.finalValue); print "|";
  PrintOpt(p.lastValue); print "|";
  PrintOpt(p.peakValue); print "|";
  PrintOpt(p.peakKey); print "|";
  print p.knownOccupancy, "|", p.unknownOccupancy, "|", CoverageToken(p.capacityCoverage), "|";
  PrintOpt(p.capacityValue); print "|";
  print BoolToken(p.compositionPresent), "|";
  if p.compositionPresent { print p.compositionTokens; } else { print "null"; }
  print "|", CoverageToken(p.compactionCoverage), "|";
  PrintOpt(p.committedCount); print "|";
  PrintOpt(finalCap); print "|";
  PrintOpt(finalModel); print "|";
  PrintOpt(s.lastKnownModel); print "|";
  PrintOpt(s.lastKnownCap); print "|";
  PrintOpt(s.peakModel); print "|";
  PrintOpt(s.peakCap); print "|";
  PrintOpt(s.lastCapModel); print "\n";
}

/** Emit a TRACE: the initial projection plus ONE row after every admission. */
method EmitTrace(name: string, log: seq<Observation>) {
  var a := EmptyAcc();
  EmitRow(name, 0, a);
  var i := 0;
  while i < |log| {
    a := Admit(a, log[i]);
    i := i + 1;
    EmitRow(name, i, a);
  }
}

/** Emit ONLY the final projection of a folded trace (bounded cases). */
method EmitFoldRow(name: string, log: seq<Observation>) {
  var a := Fold(EmptyAcc(), log);
  EmitRow(name, |log|, a);
}

/**
 * Emit a CUT trace (R02): fold the log, CUT once, deliver a LATE observation
 * into the RETIRED subject, then CUT again. Retirement is sticky, so steps 1..3
 * must be the same projection.
 */
method EmitCutTrace(name: string, log: seq<Observation>, late: Observation) {
  var a := Fold(EmptyAcc(), log);
  var c1 := Cut(Live(a));
  var a1 := match c1.life case Live(x) => x case Retired(x) => x;
  EmitRow(name, 1, a1);
  var l2 := Intake(c1.life, late);
  var a2 := match l2 case Live(x) => x case Retired(x) => x;
  EmitRow(name, 2, a2);
  var c2 := Cut(l2);
  var a3 := match c2.life case Live(x) => x case Retired(x) => x;
  EmitRow(name, 3, a3);
}

/** Emit the projection of a trace that also receives committed compactions. */
method EmitCompactionRow(name: string, log: seq<Observation>, compIds: seq<nat>) {
  var a := Fold(EmptyAcc(), log);
  var i := 0;
  while i < |compIds| {
    a := RecordCompaction(a, compIds[i]);
    i := i + 1;
  }
  EmitRow(name, |log|, a);
}

/** Emit ONE deterministic renderer-arithmetic row (Q19 family). */
method EmitArithmetic(name: string, value: nat, capacity: nat) {
  var pct := OccupancyPercentage(value, capacity);
  print name, "|", value, "|", capacity, "|", pct, "|", BarFill(pct), "|",
    BoolToken(OverWindow(value, capacity)), "\n";
}

/** Valid CMP09 authority state codes (mirror production `PhysicalRequestOccupancy.state`). */
const AUTH_ABSENT: nat := 0
const AUTH_SINGLE: nat := 1
const AUTH_KNOWN: nat := 2
const AUTH_UNKNOWN: nat := 3

/** Compact observation builder: NO cache plane, identified=true by default. */
function Ob(key: nat, reportedInput: OptNat, authState: nat, authAttempts: nat,
  authValue: OptNat, capacity: OptNat, modelId: OptNat, composition: OptNat,
  isFinal: bool): Observation
{
  Observation(key, reportedInput, NoNat, NoNat, composition, authState, authAttempts,
    authValue, capacity, modelId, true, isFinal)
}

/** An UNIDENTIFIED delivery: retained for the planes, never a logical request. */
function ObUnidentified(key: nat, reportedInput: OptNat, authState: nat,
  authAttempts: nat, authValue: OptNat, capacity: OptNat, modelId: OptNat): Observation
{
  Observation(key, reportedInput, NoNat, NoNat, NoNat, authState, authAttempts,
    authValue, capacity, modelId, false, false)
}

/**
 * R03: add, PEEK (nominally non-consuming), add, terminal CUT. The PEEK row is
 * the same projection as before the peek — a pure read never freezes — and the
 * final row includes the SECOND observation.
 */
method EmitPeekTrace(name: string, o1: Observation, o2: Observation) {
  var a := EmptyAcc();
  a := Admit(a, o1);
  EmitRow(name, 1, a);
  var p := Peek(Live(a));
  EmitRow(name, 2, a);
  a := Admit(a, o2);
  EmitRow(name, 3, a);
  var c := Cut(Live(a));
  var af := match c.life case Live(x) => x case Retired(x) => x;
  EmitRow(name, 4, af);
}

/** N distinct admissible occurrences with complete-looking facts (Q06/Q15). */
function Many(n: nat): seq<Observation> {
  seq(n, i requires 0 <= i < n => Ob(i + 1, SomeNat(10), AUTH_SINGLE, 1, SomeNat(90),
    SomeNat(500), SomeNat(7), NoNat, false))
}

/**
 * Q16: intake into TWO subjects of the same session stays ISOLATED — each
 * subject is emitted under its own registered case name.
 */
method EmitRegistryTrace(nameA: string, nameB: string, sA: ScopeId, sB: ScopeId,
  oA: Observation, oB: Observation)
{
  var reg: Registry := map[];
  reg := ScopeIntake(reg, sA, oA);
  reg := ScopeIntake(reg, sB, oB);
  var aA := match reg[sA] case Live(x) => x case Retired(x) => x;
  EmitRow(nameA, 1, aA);
  var aB := match reg[sB] case Live(x) => x case Retired(x) => x;
  EmitRow(nameB, 1, aB);
}

/**
 * Q16E/Q16F — a CUT subject is RETIRED and RECREATION IS IMPOSSIBLE (R02/R10).
 * Subject sA is cut and then receives a LATE observation; its projection must
 * stay the CUT projection (never a fresh, apparently-complete subject). The
 * sibling subject sB is untouched.
 */
method EmitCutLateTrace(nameA: string, nameB: string, sA: ScopeId, sB: ScopeId,
  oA: Observation, oLate: Observation, oB: Observation)
{
  var reg: Registry := map[];
  reg := ScopeIntake(reg, sA, oA);
  reg := ScopeIntake(reg, sB, oB);
  reg := ScopeCut(reg, sA);
  reg := ScopeIntake(reg, sA, oLate);
  var aA := match reg[sA] case Live(x) => x case Retired(x) => x;
  EmitRow(nameA, 1, aA);
  var aB := match reg[sB] case Live(x) => x case Retired(x) => x;
  EmitRow(nameB, 1, aB);
}


/** The registered observation used throughout the roster (known 90 / 500). */
function Good(key: nat): Observation {
  Ob(key, SomeNat(100), AUTH_SINGLE, 1, SomeNat(90), SomeNat(500), SomeNat(7), NoNat, false)
}

/** The registered observation with an EXPLICIT DENIAL of occupancy. */
function Denied(key: nat): Observation {
  Ob(key, SomeNat(100), AUTH_UNKNOWN, 0, NoNat, SomeNat(500), SomeNat(7), NoNat, false)
}

/** An observation with NO authority at all (absent), expenditure only. */
function Absent(key: nat, reported: OptNat): Observation {
  Ob(key, reported, AUTH_ABSENT, 0, NoNat, NoNat, NoNat, NoNat, false)
}

method Main() {
  // ---------------------------------------------------------------------
  // Q01 — R01: an OLD known request then a FINAL request with no occupancy.
  // ---------------------------------------------------------------------
  EmitTrace("Q01", [
    Ob(1, SomeNat(100), AUTH_SINGLE, 1, SomeNat(90), SomeNat(500), SomeNat(7), NoNat, false),
    Ob(2, SomeNat(200), AUTH_ABSENT, 0, NoNat, NoNat, NoNat, NoNat, false)
  ]);

  // ---------------------------------------------------------------------
  // Q02 — R02: cut retires the subject; a LATE delivery cannot reopen it,
  // and a repeat cut returns the same frozen snapshot.
  // ---------------------------------------------------------------------
  EmitCutTrace("Q02", [
    Ob(1, SomeNat(100), AUTH_SINGLE, 1, SomeNat(90), SomeNat(500), SomeNat(7), NoNat, false)
  ], Ob(2, SomeNat(999), AUTH_SINGLE, 1, SomeNat(90), SomeNat(500), SomeNat(7), NoNat, false));

  // ---------------------------------------------------------------------
  // Q03 — R03: peek never freezes; the terminal cut includes the later add.
  // ---------------------------------------------------------------------
  EmitPeekTrace("Q03",
    Ob(1, SomeNat(100), AUTH_SINGLE, 1, SomeNat(90), SomeNat(500), SomeNat(7), NoNat, false),
    Ob(2, SomeNat(999), AUTH_SINGLE, 1, SomeNat(90), SomeNat(500), SomeNat(7), NoNat, false));

  // ---------------------------------------------------------------------
  // Q04 — R04: same occurrence receives lawful COMPLEMENTARY enrichment.
  // ---------------------------------------------------------------------
  EmitTrace("Q04", [
    Ob(1, SomeNat(100), AUTH_ABSENT, 0, NoNat, NoNat, NoNat, NoNat, false),
    Ob(1, NoNat, AUTH_SINGLE, 1, SomeNat(90), SomeNat(500), SomeNat(7), NoNat, false)
  ]);

  // ---------------------------------------------------------------------
  // Q05 — R05: an unobserved scope renders `unavailable`, never a zero.
  // ---------------------------------------------------------------------
  EmitCutTrace("Q05", [], Good(1));

  // ---------------------------------------------------------------------
  // Q06 — R06: 4,097 distinct keys hit the 4,096 bound -> honest overflow.
  // ---------------------------------------------------------------------
  EmitFoldRow("Q06", Many(4097));

  // ---------------------------------------------------------------------
  // Q09 — R09: an UNIDENTIFIED delivery never establishes a request count.
  // ---------------------------------------------------------------------
  EmitTrace("Q09", [ObUnidentified(1, SomeNat(100), AUTH_SINGLE, 1, SomeNat(90),
    SomeNat(500), SomeNat(7))]);

  // ---------------------------------------------------------------------
  // Q11 — R11: compaction identity/idempotence and honest unavailability.
  // ---------------------------------------------------------------------
  EmitCompactionRow("Q11A", [Good(1)], [7, 7, 8]);
  EmitCompactionRow("Q11B", [Good(1)], [0]);

  // ---------------------------------------------------------------------
  // Q12 — CMP09 authority readings: absent / single / known / denied /
  // contradictory cardinality / invalid value / NO aggregate fallback.
  // ---------------------------------------------------------------------
  EmitTrace("Q12A", [Good(1)]);
  EmitTrace("Q12B", [Ob(1, SomeNat(100), AUTH_KNOWN, 2, SomeNat(90), SomeNat(500),
    SomeNat(7), NoNat, false)]);
  EmitTrace("Q12C", [Absent(1, SomeNat(100))]);
  EmitTrace("Q12D", [Denied(1)]);
  EmitTrace("Q12E", [Ob(1, SomeNat(100), AUTH_SINGLE, 2, SomeNat(90), SomeNat(500),
    SomeNat(7), NoNat, false)]);
  EmitTrace("Q12F", [Ob(1, SomeNat(100), AUTH_SINGLE, 1, SomeNat(0), SomeNat(500),
    SomeNat(7), NoNat, false)]);
  EmitTrace("Q12G", [Absent(1, SomeNat(170))]);

  // ---------------------------------------------------------------------
  // Q13 — distinct real occurrences with IDENTICAL content stay distinct;
  // a repeated delivery of the SAME identity is idempotent.
  // ---------------------------------------------------------------------
  EmitTrace("Q13A", [Good(1), Good(2)]);
  EmitTrace("Q13B", [Good(1), Good(1)]);

  // ---------------------------------------------------------------------
  // Q14 — complementary out-of-order stages enrich ONE occurrence; a
  // CONFLICTING duplicate never promotes coverage.
  // ---------------------------------------------------------------------
  EmitTrace("Q14A", [
    Ob(1, NoNat, AUTH_ABSENT, 0, NoNat, SomeNat(500), SomeNat(7), NoNat, false),
    Ob(1, NoNat, AUTH_SINGLE, 1, SomeNat(90), NoNat, NoNat, NoNat, false)
  ]);
  EmitTrace("Q14B", [
    Good(1),
    Ob(1, NoNat, AUTH_SINGLE, 1, SomeNat(95), NoNat, NoNat, NoNat, false)
  ]);

  // ---------------------------------------------------------------------
  // Q15 — the occurrence bound transitions: 4,095 / 4,096 / 4,097.
  // ---------------------------------------------------------------------
  EmitFoldRow("Q15A", Many(4095));
  EmitFoldRow("Q15B", Many(4096));
  EmitFoldRow("Q15C", Many(4097));

  // ---------------------------------------------------------------------
  // Q16 — two subjects (incarnations) of the same session stay ISOLATED.
  // ---------------------------------------------------------------------
  EmitRegistryTrace("Q16A", "Q16B", 11, 12, Good(1),
    Ob(2, SomeNat(200), AUTH_SINGLE, 1, SomeNat(80), SomeNat(400), SomeNat(9), NoNat, false));

  // ---------------------------------------------------------------------
  // Q16C/Q16D — the SAME session, TWO DIFFERENT incarnations. The subject
  // key is computed through `ScopeKey`, so a mutant that DROPS the
  // incarnation collapses the two subjects into one and changes these rows.
  // ---------------------------------------------------------------------
  EmitRegistryTrace("Q16C", "Q16D", ScopeKey(31, 1), ScopeKey(31, 2), Good(1),
    Ob(2, SomeNat(200), AUTH_SINGLE, 1, SomeNat(80), SomeNat(400), SomeNat(9), NoNat, false));

  // ---------------------------------------------------------------------
  // Q16E/Q16F — a CUT subject is RETIRED: a late delivery CANNOT reopen it
  // (R02/R10/F06). A mutant that recreates the closed subject with a reset
  // accumulator changes Q16E.
  // ---------------------------------------------------------------------
  EmitCutLateTrace("Q16E", "Q16F", ScopeKey(32, 1), ScopeKey(32, 2), Good(1),
    Ob(2, SomeNat(999), AUTH_SINGLE, 1, SomeNat(90), SomeNat(500), SomeNat(7), NoNat, false),
    Ob(3, SomeNat(300), AUTH_SINGLE, 1, SomeNat(70), SomeNat(350), SomeNat(8), NoNat, false));

  // ---------------------------------------------------------------------
  // Q17 — cumulative reported expenditure, retry aggregate, genuine zero.
  // ---------------------------------------------------------------------
  EmitTrace("Q17A", [Absent(1, SomeNat(100)), Absent(2, SomeNat(150)),
    Absent(3, SomeNat(200))]);
  EmitTrace("Q17B", [Ob(1, SomeNat(170), AUTH_SINGLE, 1, SomeNat(90), SomeNat(500),
    SomeNat(7), NoNat, false)]);
  EmitTrace("Q17C", [Ob(1, SomeNat(170), AUTH_KNOWN, 2, SomeNat(90), SomeNat(500),
    SomeNat(7), NoNat, false)]);
  EmitTrace("Q17D", [Absent(1, SomeNat(0))]);

  // ---------------------------------------------------------------------
  // Q18 — same-request model/capacity association, model switch, capacity
  // uncertainty, final request unknown after known.
  // ---------------------------------------------------------------------
  EmitTrace("Q18A", [Good(1)]);
  EmitTrace("Q18B", [
    Ob(1, SomeNat(100), AUTH_SINGLE, 1, SomeNat(80), SomeNat(500), SomeNat(7), NoNat, false),
    Ob(2, SomeNat(150), AUTH_SINGLE, 1, SomeNat(90), SomeNat(1000), SomeNat(8), NoNat, false)
  ]);
  EmitTrace("Q18C", [Ob(1, SomeNat(100), AUTH_SINGLE, 1, SomeNat(90), NoNat, NoNat,
    NoNat, false)]);
  EmitTrace("Q18D", [Good(1), Denied(2)]);

  // ---------------------------------------------------------------------
  // Q19 — deterministic renderer arithmetic (value|capacity|pct|bar|over).
  // ---------------------------------------------------------------------
  EmitArithmetic("Q19A", 90, 500);
  EmitArithmetic("Q19B", 500, 500);
  EmitArithmetic("Q19C", 1000, 500);
  EmitArithmetic("Q19D", 90, 0);
  EmitArithmetic("Q19E", 1, 3);
  EmitArithmetic("Q19F", 0, 500);
  EmitArithmetic("Q19G", 9007199254740991, 9007199254740991);
  EmitArithmetic("Q19H", 499, 500);
  EmitArithmetic("Q19I", 500, 499);

  // ---------------------------------------------------------------------
  // Q20 — compaction coverage: unique, duplicated, never-observed.
  // ---------------------------------------------------------------------
  EmitCompactionRow("Q20A", [Good(1)], [5]);
  EmitCompactionRow("Q20B", [Good(1)], [5, 5]);
  EmitTrace("Q20C", [Good(1)]);

  // ---------------------------------------------------------------------
  // Q23 — the composition estimate plane is SEPARATE and never a category.
  // ---------------------------------------------------------------------
  EmitTrace("Q23A", [Ob(1, SomeNat(100), AUTH_ABSENT, 0, NoNat, NoNat, NoNat,
    SomeNat(120), false)]);
  EmitTrace("Q23B", [Good(1)]);

  // ---------------------------------------------------------------------
  // Q24 — fully-covered baseline: every plane observed on the final request.
  // ---------------------------------------------------------------------
  EmitTrace("Q24", [Ob(1, SomeNat(100), AUTH_SINGLE, 1, SomeNat(90), SomeNat(500),
    SomeNat(7), NoNat, true)]);
}


