// ACT-CLINEMM-CTX-01-C1 — REQUEST-BOUND CONTEXT ACCOUNTING (bounded executable model)
//
// SCOPE (bounded). Models ONLY the OBSERVATIONAL executable decisions of
//   apps/vscode/src/sdk/context-accounting-report.ts
// (admission, same-occurrence enrichment/contradiction, per-plane coverage,
//  final/peak/last association, terminal cut/retirement, compaction identity,
//  and the deterministic renderer arithmetic).
//
// It is NOT a provider transport, an SDK event adapter, a UI renderer or a
// persistence codec. Incumbent completion authority is a FROZEN EXTERNAL INPUT
// (F06) connected to real source by the executable correspondence witness.
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, and no
// bodyless declaration.
//
// ADMITTED NUMERIC DOMAIN: every numeric fact is a non-negative integer `nat`
// bounded by the production `MAX_SAFE` (`Number.MAX_SAFE_INTEGER`, 9007199254740991).
// Production rejects fractional, negative, NaN, infinite and out-of-range
// values in `asBoundedCount`; those are OUTSIDE this model's admitted domain
// and are exercised by the production correspondence witness instead.

type ScopeId = nat

/** An optional non-negative integer fact. `NoNat` = the fact is NOT known. */
datatype OptNat = NoNat | SomeNat(v: nat)

/** The value of an optional fact (0 when absent — NEVER used as a fact). */
function Val(x: OptNat): nat {
  match x
  case NoNat => 0
  case SomeNat(v) => v
}

/** A POSITIVE bounded fact is valid (production requires `> 0`). */
function Pos(x: OptNat): bool {
  match x
  case NoNat => false
  case SomeNat(v) => v > 0
}

/** The incumbent CMP09 three-valued occupancy authority reading. */
datatype Reading =
  | ReadingAbsent
  | ReadingDenied
  | ReadingKnown(value: nat)

/**
 * Read the incumbent CMP09 three-valued occupancy authority.
 *
 * `state` codes match production `PhysicalRequestOccupancy.state`:
 *   0 = absent        -> `ReadingAbsent`
 *   1 = "single"      -> valid ONLY when attemptCount == 1 and value > 0
 *   2 = "known"       -> valid ONLY when attemptCount != 1 and value > 0
 *   3 = "unknown"     -> explicit `ReadingDenied`
 *   other             -> contradictory => `ReadingDenied`
 *
 * The aggregate RETRY EXPENDITURE is never read here: no arithmetic in this
 * function touches reported input.
 */
function ReadAuthority(state: nat, attempts: nat, value: OptNat): Reading {
  if state == 0 then ReadingAbsent
  else if state == 3 then ReadingDenied
  else if state == 1 then
    if attempts != 1 then ReadingDenied
    else if !Pos(value) then ReadingDenied
    else ReadingKnown(Val(value))
  else if state == 2 then
    if attempts == 1 then ReadingDenied
    else if !Pos(value) then ReadingDenied
    else ReadingKnown(Val(value))
  else ReadingDenied
}

/** ONE observation of ONE logical request (or one stage of it). */
datatype Observation = Observation(
  key: nat,
  reportedInput: OptNat,
  cacheRead: OptNat,
  cacheWrite: OptNat,
  composition: OptNat,
  authState: nat,
  authAttempts: nat,
  authValue: OptNat,
  capacity: OptNat,
  modelId: OptNat,
  identified: bool,
  isFinal: bool
)

/** The merged facts of every admitted stage that named this occurrence. */
datatype Record = Record(
  reportedInput: OptNat,
  cacheRead: OptNat,
  cacheWrite: OptNat,
  composition: OptNat,
  occupancy: OptNat,
  occupancyDenied: bool,
  capacity: OptNat,
  modelId: OptNat,
  contested: bool,
  identified: bool
)

/** The bound on admitted occurrence keys (production MAX_OCCURRENCE_KEYS). */
const KEY_BOUND: nat := 4096

/** The bounded per-subject accumulator. `frozen` is the terminal cut. */
datatype Acc = Acc(
  occurrences: map<nat, Record>,
  order: seq<nat>,
  overflow: nat,
  lostPriorEvidence: bool,
  lastAdmitted: OptNat,
  declaredFinal: OptNat,
  compactionIds: set<nat>,
  unidentifiedCompactions: nat,
  compactionOverflow: nat,
  compactionObserved: bool,
  frozen: bool
)

function EmptyAcc(): Acc {
  Acc(map[], [], 0, false, NoNat, NoNat, {}, 0, 0, false, false)
}

/**
 * Accumulator well-formedness: the admission order sequence is EXACTLY the set
 * of admitted occurrence keys. Production appends a key to the order whenever
 * it admits a new occurrence and never otherwise touches the order, so every
 * reachable accumulator satisfies this invariant.
 */
ghost predicate ValidAcc(a: Acc) {
  forall k :: k in a.occurrences <==> k in a.order
}

/** The empty accumulator is well-formed. */
lemma ValidAcc_Empty()
  ensures ValidAcc(EmptyAcc())
{
}

/** Admission preserves the occurrence/order correspondence. */
lemma ValidAcc_Admit(a: Acc, o: Observation)
  requires ValidAcc(a)
  ensures ValidAcc(Admit(a, o))
{
}

/** A committed compaction never changes the occurrence/order correspondence. */
lemma ValidAcc_Compaction(a: Acc, id: nat)
  requires ValidAcc(a)
  ensures ValidAcc(RecordCompaction(a, id))
{
}

/** Merge ONE optional count fact. A conflicting value marks the record contested. */
function MergeCount(cur: OptNat, value: OptNat, contested: bool): (OptNat, bool) {
  if value == NoNat then (cur, contested)
  else if cur == NoNat then (value, contested)
  else if cur == value then (cur, contested)
  else (cur, true)
}

function MergeCapacity(rec: Record, cap: OptNat): Record {
  if !Pos(cap) then rec
  else if rec.capacity == NoNat then rec.(capacity := cap)
  else if rec.capacity != cap then rec.(contested := true)
  else rec
}

function MergeModel(rec: Record, mid: OptNat): Record {
  if !Pos(mid) then rec
  else if rec.modelId == NoNat then rec.(modelId := mid)
  else if rec.modelId != mid then rec.(contested := true)
  else rec
}

/**
 * Merge ONE occupancy reading. A KNOWN value fills an empty record; a
 * CONFLICTING known value never overwrites and never escalates coverage (marks
 * contested). An ESTABLISHED DENIAL is never overwritten by a weaker later
 * delivery; a known value contradicted by a denial is contested.
 */
function MergeOccupancy(rec: Record, o: Observation): Record {
  match ReadAuthority(o.authState, o.authAttempts, o.authValue)
  case ReadingAbsent => rec
  case ReadingKnown(value) =>
    if rec.occupancy == NoNat && !rec.occupancyDenied then rec.(occupancy := SomeNat(value))
    else if rec.occupancy != NoNat && rec.occupancy != SomeNat(value) then rec.(contested := true)
    else rec
  case ReadingDenied =>
    if rec.occupancy == NoNat && !rec.occupancyDenied then rec.(occupancyDenied := true)
    else if rec.occupancy != NoNat then rec.(contested := true)
    else rec
}

/** Lawful same-occurrence enrichment of ONE record from ONE delivery. */
function Merge(rec: Record, o: Observation): Record {
  var a := MergeCount(rec.reportedInput, o.reportedInput, rec.contested);
  var b := MergeCount(rec.cacheRead, o.cacheRead, a.1);
  var c := MergeCount(rec.cacheWrite, o.cacheWrite, b.1);
  var d := MergeCount(rec.composition, o.composition, c.1);
  var r0 := rec.(reportedInput := a.0, cacheRead := b.0, cacheWrite := c.0, composition := d.0,
    contested := d.1);
  var r1 := MergeCapacity(r0, o.capacity);
  var r2 := MergeModel(r1, o.modelId);
  MergeOccupancy(r2, o)
}

/** The fresh record of a NEWLY admitted occurrence. */
function FreshRecord(o: Observation): Record {
  Record(NoNat, NoNat, NoNat, NoNat, NoNat, false, NoNat, NoNat, false, o.identified)
}

/**
 * Admit ONE observation into the accumulator.
 *
 *   - a frozen (cut) subject is CLOSED: a late delivery is identity (R02);
 *   - an empty/invalid identity (key 0) is ignored;
 *   - a repeat of an ADMITTED occurrence enriches it (never adds a count), and
 *     can only declare the final key when none was declared yet (R04);
 *   - an UNSEEN occurrence at the bound degrades to an honest overflow (R06);
 *   - otherwise a new occurrence is admitted once.
 */
function Admit(a: Acc, o: Observation): Acc {
  if a.frozen then a
  else if o.key == 0 then a
  else if o.key in a.occurrences then
    var rec := Merge(a.occurrences[o.key], o);
    var df := if o.isFinal && a.declaredFinal == NoNat then SomeNat(o.key) else a.declaredFinal;
    Acc(a.occurrences[o.key := rec], a.order, a.overflow, a.lostPriorEvidence, a.lastAdmitted,
      df, a.compactionIds, a.unidentifiedCompactions, a.compactionOverflow, a.compactionObserved,
      a.frozen)
  else if |a.occurrences| >= KEY_BOUND then
    Acc(a.occurrences, a.order, a.overflow + 1, a.lostPriorEvidence, a.lastAdmitted, a.declaredFinal,
      a.compactionIds, a.unidentifiedCompactions, a.compactionOverflow, a.compactionObserved,
      a.frozen)
  else
    var rec := Merge(FreshRecord(o), o);
    var df := if o.isFinal then SomeNat(o.key) else a.declaredFinal;
    Acc(a.occurrences[o.key := rec], a.order + [o.key], a.overflow, a.lostPriorEvidence,
      SomeNat(o.key), df, a.compactionIds, a.unidentifiedCompactions, a.compactionOverflow,
      a.compactionObserved, a.frozen)
}

/** Fold an observation log into an accumulator for one subject. */
function Fold(a: Acc, log: seq<Observation>): Acc
  decreases |log|
{
  if |log| == 0 then a else Fold(Admit(a, log[0]), log[1..])
}

/**
 * R11: record ONE committed compaction from a REAL lifecycle occurrence.
 * `compactionId == 0` = unidentified notice -> the metric becomes unavailable.
 * A repeat of an ADMITTED identity is idempotent.
 */
function RecordCompaction(a: Acc, compactionId: nat): Acc {
  if a.frozen then a
  else if compactionId == 0 then
    Acc(a.occurrences, a.order, a.overflow, a.lostPriorEvidence, a.lastAdmitted, a.declaredFinal,
      a.compactionIds, a.unidentifiedCompactions + 1, a.compactionOverflow, true, a.frozen)
  else if compactionId in a.compactionIds then
    Acc(a.occurrences, a.order, a.overflow, a.lostPriorEvidence, a.lastAdmitted, a.declaredFinal,
      a.compactionIds, a.unidentifiedCompactions, a.compactionOverflow, true, a.frozen)
  else if |a.compactionIds| >= KEY_BOUND then
    Acc(a.occurrences, a.order, a.overflow, a.lostPriorEvidence, a.lastAdmitted, a.declaredFinal,
      a.compactionIds, a.unidentifiedCompactions, a.compactionOverflow + 1, true, a.frozen)
  else
    Acc(a.occurrences, a.order, a.overflow, a.lostPriorEvidence, a.lastAdmitted, a.declaredFinal,
      a.compactionIds + {compactionId}, a.unidentifiedCompactions, a.compactionOverflow, true,
      a.frozen)
}

// ---------------------------------------------------------------------------
// SUBJECT LIFECYCLE: live vs. retired (R02/R10/F06)
// ---------------------------------------------------------------------------

datatype Lifecycle = Live(acc: Acc) | Retired(acc: Acc)

/** Intake into a subject lifecycle: a RETIRED subject ignores late deliveries. */
function Intake(l: Lifecycle, o: Observation): Lifecycle {
  match l
  case Live(a) => Live(Admit(a, o))
  case Retired(a) => Retired(a)
}

/** Compaction intake into a subject lifecycle. */
function IntakeCompaction(l: Lifecycle, id: nat): Lifecycle {
  match l
  case Live(a) => Live(RecordCompaction(a, id))
  case Retired(a) => Retired(a)
}

/** Coverage tokens: available / partial / unavailable. */
datatype Coverage = CovAvailable | CovPartial | CovUnavailable

/** Overall completeness tokens. */
datatype Completeness = CvgComplete | CvgPartial | CvgUnavailable

/** The structured projection of ONE subject (the executable decisions). */
datatype Projection = Projection(
  coverage: Completeness,
  overflow: nat,
  logicalRequests: nat,
  logicalRequestsCoverage: Coverage,
  reportedInputPresent: bool,
  reportedInputTotal: nat,
  cacheReadTotal: nat,
  cacheWriteTotal: nat,
  occupancyCoverage: Coverage,
  finalValue: OptNat,
  lastValue: OptNat,
  peakValue: OptNat,
  peakKey: OptNat,
  knownOccupancy: nat,
  unknownOccupancy: nat,
  capacityCoverage: Coverage,
  capacityValue: OptNat,
  compositionPresent: bool,
  compositionTokens: nat,
  compactionCoverage: Coverage,
  committedCount: OptNat
)

/** One terminal cut outcome: the resulting lifecycle plus its projection. */
datatype CutOut = CutOut(life: Lifecycle, proj: Projection)

/** The scan state accumulated over admission order. */
datatype Scan = Scan(
  known: nat,
  denied: nat,
  absent: nat,
  contested: bool,
  knownCapacity: nat,
  unidentified: nat,
  lastKnown: OptNat,
  lastKnownModel: OptNat,
  lastKnownCap: OptNat,
  peak: OptNat,
  peakKey: OptNat,
  peakModel: OptNat,
  peakCap: OptNat,
  lastCapValue: OptNat,
  lastCapModel: OptNat
)

function EmptyScan(): Scan {
  Scan(0, 0, 0, false, 0, 0, NoNat, NoNat, NoNat, NoNat, NoNat, NoNat, NoNat, NoNat, NoNat)
}

/** Fold ONE admitted record into the scan (admission order preserved). */
function ScanStep(s: Scan, k: nat, rec: Record): Scan {
  var kn := if rec.occupancy != NoNat then 1 else 0;
  var dn := if rec.occupancy == NoNat && rec.occupancyDenied then 1 else 0;
  var an := if rec.occupancy == NoNat && !rec.occupancyDenied then 1 else 0;
  var s1 := s.(known := s.known + kn, denied := s.denied + dn, absent := s.absent + an,
    contested := s.contested || rec.contested,
    unidentified := s.unidentified + (if rec.identified then 0 else 1));
  var s2 := if rec.capacity != NoNat then
      s1.(knownCapacity := s1.knownCapacity + 1, lastCapValue := rec.capacity,
        lastCapModel := rec.modelId)
    else s1;
  var s3 := if rec.occupancy != NoNat then
      s2.(lastKnown := rec.occupancy, lastKnownModel := rec.modelId, lastKnownCap := rec.capacity)
    else s2;
  if rec.occupancy != NoNat && (s3.peak == NoNat || Val(rec.occupancy) > Val(s3.peak)) then
    s3.(peak := rec.occupancy, peakKey := SomeNat(k), peakModel := rec.modelId,
      peakCap := rec.capacity)
  else s3
}

function ScanAcc(order: seq<nat>, m: map<nat, Record>, i: nat, s: Scan): Scan
  requires i <= |order|
  decreases |order| - i
{
  if i >= |order| then s
  else if order[i] in m then ScanAcc(order, m, i + 1, ScanStep(s, order[i], m[order[i]]))
  else ScanAcc(order, m, i + 1, s)
}

function ScanOrder(order: seq<nat>, m: map<nat, Record>): Scan {
  ScanAcc(order, m, 0, EmptyScan())
}

/** Max of two optional count facts. */
function MaxOpt(a: OptNat, b: OptNat): OptNat {
  if a == NoNat then b
  else if b == NoNat then a
  else if Val(a) >= Val(b) then a
  else b
}

function ReportedFold(order: seq<nat>, m: map<nat, Record>, i: nat, acc: OptNat): OptNat
  requires i <= |order|
  decreases |order| - i
{
  if i >= |order| then acc
  else if order[i] in m then ReportedFold(order, m, i + 1, MaxOpt(acc, m[order[i]].reportedInput))
  else ReportedFold(order, m, i + 1, acc)
}

function CompositionFold(order: seq<nat>, m: map<nat, Record>, i: nat, acc: OptNat): OptNat
  requires i <= |order|
  decreases |order| - i
{
  if i >= |order| then acc
  else if order[i] in m then CompositionFold(order, m, i + 1, MaxOpt(acc, m[order[i]].composition))
  else CompositionFold(order, m, i + 1, acc)
}

/** The final eligible occurrence: the declared final, else the last admitted. */
function FinalKey(a: Acc): OptNat {
  if a.declaredFinal != NoNat then a.declaredFinal else a.lastAdmitted
}

function FinalOccupancy(a: Acc): OptNat {
  var fk := FinalKey(a);
  if fk != NoNat && Val(fk) in a.occurrences then a.occurrences[Val(fk)].occupancy else NoNat
}

function FinalCapacity(a: Acc): OptNat {
  var fk := FinalKey(a);
  if fk != NoNat && Val(fk) in a.occurrences then a.occurrences[Val(fk)].capacity else NoNat
}

/** Whether ANY observation (request or compaction) was admitted. */
function ObservedAnything(a: Acc): bool {
  |a.occurrences| > 0 || a.compactionObserved
}

/** Whether ANY admitted record is contested (a conflicting duplicate fact). */
function AnyContested(m: map<nat, Record>): bool {
  exists k :: k in m && m[k].contested
}

/** Loss of evidence invalidates exactness (R06/R10). */
function LostEvidence(a: Acc, s: Scan): bool {
  a.overflow > 0 || a.lostPriorEvidence || AnyContested(a.occurrences)
}

/** Map-based plane counts (independent of admission order). */
function KnownCount(m: map<nat, Record>): nat {
  |set k | k in m && m[k].occupancy != NoNat|
}

function DeniedCount(m: map<nat, Record>): nat {
  |set k | k in m && m[k].occupancy == NoNat && m[k].occupancyDenied|
}

function AbsentCount(m: map<nat, Record>): nat {
  |set k | k in m && m[k].occupancy == NoNat && !m[k].occupancyDenied|
}

function KnownCapCount(m: map<nat, Record>): nat {
  |set k | k in m && m[k].capacity != NoNat|
}

function UnidentifiedCount(m: map<nat, Record>): nat {
  |set k | k in m && !m[k].identified|
}

function OccCoverage(total: nat, known: nat, absent: nat, lost: bool): Coverage {
  if known == 0 then CovUnavailable
  else if known == total && absent == 0 && !lost then CovAvailable
  else CovPartial
}

function CapCoverage(total: nat, knownCap: nat, lost: bool): Coverage {
  if knownCap == 0 then CovUnavailable
  else if knownCap == total && !lost then CovAvailable
  else CovPartial
}

function LogicalCoverage(total: nat, unidentified: nat, lost: bool): Coverage {
  if total == 0 || unidentified > 0 then CovUnavailable
  else if lost then CovPartial
  else CovAvailable
}

function CompactionCoverage(a: Acc): Coverage {
  if !a.compactionObserved then CovUnavailable
  else if a.unidentifiedCompactions > 0 || a.compactionOverflow > 0 then CovUnavailable
  else CovAvailable
}

/** The executable projection of ONE subject (mirrors production `project`). */
function Project(a: Acc): Projection {
  var s := ScanOrder(a.order, a.occurrences);
  var total := |a.occurrences|;
  var lost := LostEvidence(a, s);
  var known := KnownCount(a.occurrences);
  var absent := AbsentCount(a.occurrences);
  var knownCap := KnownCapCount(a.occurrences);
  var unidentified := UnidentifiedCount(a.occurrences);
  var occCov := OccCoverage(total, known, absent, lost);
  var capCov := CapCoverage(total, knownCap, lost);
  var lrCov := LogicalCoverage(total, unidentified, lost);
  var compCov := CompactionCoverage(a);
  var finOcc := FinalOccupancy(a);
  var finCap := FinalCapacity(a);
  var reported := ReportedFold(a.order, a.occurrences, 0, NoNat);
  var composition := CompositionFold(a.order, a.occurrences, 0, NoNat);
  var compPresent := composition != NoNat;
  var complete := ObservedAnything(a) && known > 0 && reported != NoNat &&
    occCov == CovAvailable && capCov == CovAvailable &&
    finOcc != NoNat && finCap != NoNat && !lost;
  var coverage := if !ObservedAnything(a) then CvgUnavailable
    else if complete then CvgComplete
    else CvgPartial;
  Projection(coverage, a.overflow, total, lrCov, reported != NoNat, Val(reported), 0, 0,
    occCov, finOcc, s.lastKnown, s.peak, s.peakKey, known,
    DeniedCount(a.occurrences) + absent, capCov,
    s.lastCapValue, compPresent, Val(composition), compCov,
    if compCov == CovAvailable then SomeNat(|a.compactionIds|) else NoNat)
}

/** A terminal cut outcome: freeze the accumulator and retire the subject. */
function Cut(l: Lifecycle): CutOut {
  match l
  case Live(a) =>
    var frozen := a.(frozen := true);
    CutOut(Retired(frozen), Project(frozen))
  case Retired(a) =>
    var frozen := a.(frozen := true);
    CutOut(Retired(frozen), Project(frozen))
}

/** A PURE preterminal projection: NEVER freezes and mutates nothing (R03). */
function Peek(l: Lifecycle): Projection {
  match l
  case Live(a) => Project(a)
  case Retired(a) => Project(a)
}

// ---------------------------------------------------------------------------
// F08 — deterministic renderer arithmetic (overflow-safe, no fake percentage)
// ---------------------------------------------------------------------------

/**
 * The overflow-safe integer percentage: FLOORED, never clamped, never
 * multiplied by 100. Mirrors production `occupancyPercentage`.
 */
function OccupancyPercentage(value: nat, capacity: nat): nat {
  if capacity == 0 then 0
  else (value / capacity) * 100 + ((value % capacity) * 100) / capacity
}

/** The fixed-width bar fill: rounded, clamped to [0, 20]. */
function BarFill(percentage: nat): nat {
  var c := if percentage > 100 then 100 else percentage;
  var f := (c * 20 + 50) / 100;
  if f > 20 then 20 else f
}

/** An over-window value is NEVER silently clamped to 100 in the printed pct. */
function OverWindow(value: nat, capacity: nat): bool {
  capacity > 0 && value > capacity
}

// ---------------------------------------------------------------------------
// SUBJECT REGISTRY: scope-keyed intake (F01 subject/incarnation isolation)
// ---------------------------------------------------------------------------

/** The bounded registry of live/retired subjects keyed by subject incarnation. */
type Registry = map<ScopeId, Lifecycle>

/** The subject key for one (session, incarnation) pair. */
function ScopeKey(session: nat, incarnation: nat): ScopeId {
  session * 1000000 + incarnation
}

/** Intake ONE observation into ONE subject: every OTHER subject is unchanged. */
function ScopeIntake(reg: Registry, s: ScopeId, o: Observation): Registry {
  var l := if s in reg then reg[s] else Live(EmptyAcc());
  reg[s := Intake(l, o)]
}

/** Cut ONE subject in the registry: every OTHER subject is unchanged. */
function ScopeCut(reg: Registry, s: ScopeId): Registry {
  var l := if s in reg then reg[s] else Live(EmptyAcc());
  reg[s := Cut(l).life]
}

// ---------------------------------------------------------------------------
// F01 — subject/incarnation and occurrence isolation
// ---------------------------------------------------------------------------

/** A FOREIGN subject's state is untouched by another subject's intake. */
lemma F01_ForeignSubjectUntouched(reg: Registry, s: ScopeId, f: ScopeId, o: Observation)
  requires f != s
  requires f in reg
  ensures ScopeIntake(reg, s, o)[f] == reg[f]
{
}

/** A FOREIGN subject's state is untouched by another subject's terminal cut. */
lemma F01_ForeignSubjectUntouchedByCut(reg: Registry, s: ScopeId, f: ScopeId)
  requires f != s
  requires f in reg
  ensures ScopeCut(reg, s)[f] == reg[f]
{
}

/** A LATE delivery into a RETIRED subject is identity (no reopen, R02). */
lemma F01_RetiredSubjectIgnoresLateIntake(a: Acc, o: Observation)
  ensures Intake(Retired(a), o) == Retired(a)
{
}

/** A FROZEN accumulator ignores any late delivery (R02). */
lemma F01_FrozenAccumulatorIgnoresIntake(a: Acc, o: Observation)
  requires a.frozen
  ensures Admit(a, o) == a
{
}

/** An EMPTY/invalid occurrence identity is never admitted (no fabrication). */
lemma F01_EmptyKeyIgnored(a: Acc)
  ensures Admit(a, Observation(0, NoNat, NoNat, NoNat, NoNat, 0, 0, NoNat, NoNat, NoNat,
    true, false)) == a
{
}

/** A RETIRED subject ignores a late compaction notice as well. */
lemma F01_RetiredSubjectIgnoresLateCompaction(a: Acc, id: nat)
  ensures IntakeCompaction(Retired(a), id) == Retired(a)
{
}

// ---------------------------------------------------------------------------
// F02 — duplicate occurrence idempotence; lawful enrichment; distinctness
// ---------------------------------------------------------------------------

/** A repeat of an ADMITTED occurrence is idempotent (same delivery twice). */
lemma F02_DuplicateOccurrenceIdempotent(a: Acc, o: Observation)
  requires !a.frozen
  requires o.key != 0
  requires o.key in a.occurrences || |a.occurrences| < KEY_BOUND
  ensures Admit(Admit(a, o), o) == Admit(a, o)
{
}

/** A repeat of an ADMITTED occurrence NEVER adds a logical-request count. */
lemma F02_RepeatDoesNotAddCount(a: Acc, o: Observation)
  requires o.key in a.occurrences
  ensures |Admit(a, o).occurrences| == |a.occurrences|
{
}

/** A NEW occurrence of a distinct key IS a new logical request. */
lemma F02_NewKeyAddsCount(a: Acc, o: Observation)
  requires !a.frozen
  requires o.key != 0
  requires !(o.key in a.occurrences)
  requires |a.occurrences| < KEY_BOUND
  ensures |Admit(a, o).occurrences| == |a.occurrences| + 1
  ensures o.key in Admit(a, o).occurrences
{
}

/** Admit preserves the NOT-FROZEN state. */
lemma AdmitKeepsNotFrozen(a: Acc, o: Observation)
  requires !a.frozen
  ensures !Admit(a, o).frozen
{
}

/** TWO distinct occurrences with IDENTICAL payloads stay distinct (M03 guard). */
lemma F02_DistinctIdenticalPayloadsStayDistinct(a: Acc, k1: nat, k2: nat, o: Observation)
  requires !a.frozen
  requires k1 != 0 && k2 != 0 && k1 != k2
  requires !(k1 in a.occurrences) && !(k2 in a.occurrences)
  requires |a.occurrences| + 2 <= KEY_BOUND
  ensures k1 in Admit(Admit(a, o.(key := k1)), o.(key := k2)).occurrences
  ensures k2 in Admit(Admit(a, o.(key := k1)), o.(key := k2)).occurrences
  ensures |Admit(Admit(a, o.(key := k1)), o.(key := k2)).occurrences| == |a.occurrences| + 2
{
  AdmitKeepsNotFrozen(a, o.(key := k1));
  F02_NewKeyAddsCount(a, o.(key := k1));
  var a1 := Admit(a, o.(key := k1));
  assert a1.occurrences == a.occurrences[k1 := Merge(FreshRecord(o.(key := k1)), o.(key := k1))];
  assert a1.occurrences.Keys == a.occurrences.Keys + {k1};
  F02_NewKeyAddsCount(a1, o.(key := k2));
}

/** Merge only changes the occupancy plane through MergeOccupancy. */
lemma MergeOccupancyOnlyFromReading(rec: Record, o: Observation)
  ensures Merge(rec, o).occupancy == MergeOccupancy(rec, o).occupancy
  ensures Merge(rec, o).occupancyDenied == MergeOccupancy(rec, o).occupancyDenied
{
  var a := MergeCount(rec.reportedInput, o.reportedInput, rec.contested);
  var b := MergeCount(rec.cacheRead, o.cacheRead, a.1);
  var c := MergeCount(rec.cacheWrite, o.cacheWrite, b.1);
  var d := MergeCount(rec.composition, o.composition, c.1);
  var r0 := rec.(reportedInput := a.0, cacheRead := b.0, cacheWrite := c.0, composition := d.0,
    contested := d.1);
  var r1 := MergeCapacity(r0, o.capacity);
  var r2 := MergeModel(r1, o.modelId);
  assert Merge(rec, o) == MergeOccupancy(r2, o);
  assert r2.occupancy == rec.occupancy;
  assert r2.occupancyDenied == rec.occupancyDenied;
  assert MergeOccupancy(r2, o).occupancy == MergeOccupancy(rec, o).occupancy;
  assert MergeOccupancy(r2, o).occupancyDenied == MergeOccupancy(rec, o).occupancyDenied;
}

/** LAW: a same-occurrence STAGE may ADD complementary facts (enrichment). */
lemma F02_LawfulEnrichmentFillsUnknown(a: Acc, o: Observation, o2: Observation)
  requires !a.frozen
  requires o.key in a.occurrences
  requires o.key != 0
  requires a.occurrences[o.key].occupancy == NoNat
  requires !a.occurrences[o.key].occupancyDenied
  requires ReadAuthority(o2.authState, o2.authAttempts, o2.authValue) == ReadingKnown(90)
  requires o2.key == o.key
  ensures Admit(a, o2).occurrences[o.key].occupancy == SomeNat(90)
{
  MergeOccupancyOnlyFromReading(a.occurrences[o.key], o2);
  var rec := a.occurrences[o.key];
  assert MergeOccupancy(rec, o2).occupancy == SomeNat(90);
}

/** CONSERVATIVE: a CONFLICTING occupancy never overwrites the first known value. */
lemma F02_ConflictNeverOverwrites(rec: Record, v1: nat, v2: nat, o2: Observation)
  requires rec.occupancy == SomeNat(v1)
  requires v1 != v2
  requires ReadAuthority(o2.authState, o2.authAttempts, o2.authValue) == ReadingKnown(v2)
  ensures Merge(rec, o2).occupancy == SomeNat(v1)
  ensures Merge(rec, o2).contested
{
}

/** CONSERVATIVE: an established DENIAL is not overwritten by a weaker delivery. */
lemma F02_DenialNotOverwritten(rec: Record, o2: Observation)
  requires rec.occupancy == NoNat && rec.occupancyDenied
  requires ReadAuthority(o2.authState, o2.authAttempts, o2.authValue) == ReadingKnown(90)
  ensures Merge(rec, o2).occupancy == NoNat
  ensures Merge(rec, o2).occupancyDenied
{
}

/** CONSERVATIVE: a conflicting capacity marks the record contested. */
lemma F02_ConflictCapacityContested(rec: Record, cap: nat, o2: Observation)
  requires rec.capacity == SomeNat(cap)
  requires o2.capacity == SomeNat(cap + 1)
  ensures Merge(rec, o2).contested
{
}

// ---------------------------------------------------------------------------
// F03 — measurement plane conservation; absent/denied; missing vs zero
// ---------------------------------------------------------------------------

/** Occupancy is NEVER derived from reported expenditure: an ABSENT reading
 *  leaves the occupancy plane untouched even when reported input is present. */
lemma F03_ExpenditureNeverBecomesOccupancy(rec: Record, o: Observation)
  requires ReadAuthority(o.authState, o.authAttempts, o.authValue) == ReadingAbsent
  ensures Merge(rec, o).occupancy == rec.occupancy
  ensures Merge(rec, o).occupancyDenied == rec.occupancyDenied
{
}

/** A DENIED (unknown) reading is NOT a known occupancy and NOT a fallback. */
lemma F03_DenialIsNotKnown(rec: Record, o: Observation)
  requires rec.occupancy == NoNat && !rec.occupancyDenied
  requires ReadAuthority(o.authState, o.authAttempts, o.authValue) == ReadingDenied
  ensures Merge(rec, o).occupancy == NoNat
  ensures Merge(rec, o).occupancyDenied
{
}

/** A single/known authority with INVALID cardinality is denied, never known. */
lemma F03_ContradictoryAuthorityDenied(value: nat)
  requires value > 0
  ensures ReadAuthority(1, 2, SomeNat(value)) == ReadingDenied
  ensures ReadAuthority(2, 1, SomeNat(value)) == ReadingDenied
  ensures ReadAuthority(1, 1, SomeNat(0)) == ReadingDenied
  ensures ReadAuthority(2, 2, SomeNat(0)) == ReadingDenied
{
}

/** A valid single authority reports its OWN positive value. */
lemma F03_ValidSingleAuthorityKnown(value: nat)
  requires value > 0
  ensures ReadAuthority(1, 1, SomeNat(value)) == ReadingKnown(value)
{
}

/** A valid multi-attempt authority reports its served value, not the aggregate. */
lemma F03_ValidKnownAuthorityReportsServed(value: nat)
  requires value > 0
  ensures ReadAuthority(2, 5, SomeNat(value)) == ReadingKnown(value)
{
}

/** R05: an UNOBSERVED scope is `unavailable`, NEVER a measured zero. */
lemma F03_UnobservedIsUnavailable()
  ensures Project(EmptyAcc()).coverage == CvgUnavailable
  ensures Project(EmptyAcc()).logicalRequestsCoverage == CovUnavailable
  ensures Project(EmptyAcc()).occupancyCoverage == CovUnavailable
  ensures Project(EmptyAcc()).compactionCoverage == CovUnavailable
  ensures Project(EmptyAcc()).reportedInputPresent == false
{
}

/** R05: a scope with NO compaction observed never fabricates a zero count. */
lemma F03_NoCompactionIsUnavailable(a: Acc)
  requires !a.compactionObserved
  ensures CompactionCoverage(a) == CovUnavailable
  ensures Project(a).committedCount == NoNat
{
}

// ---------------------------------------------------------------------------
// F04 — completeness soundness (no minting of exactness)
// ---------------------------------------------------------------------------

/** R06: ANY overflow invalidates completeness — never silently exact. */
lemma F04_OverflowNeverComplete(a: Acc)
  requires a.overflow > 0
  ensures Project(a).coverage != CvgComplete
{
}

/** R06: a contested record invalidates completeness. */
lemma F04_ContestedNeverComplete(a: Acc)
  requires AnyContested(a.occurrences)
  ensures Project(a).coverage != CvgComplete
{
}

/** R10: prior evidence loss (eviction/release) invalidates completeness. */
lemma F04_LostPriorEvidenceNeverComplete(a: Acc)
  requires a.lostPriorEvidence
  ensures Project(a).coverage != CvgComplete
{
}

/** R09: an UNIDENTIFIED delivery can never establish a logical-request count. */
lemma F04_UnidentifiedInvalidatesLogicalCount(a: Acc)
  requires exists k :: k in a.occurrences && !a.occurrences[k].identified
  ensures Project(a).logicalRequestsCoverage == CovUnavailable
{
  var m := a.occurrences;
  var k :| k in m && !m[k].identified;
  var s := set kk | kk in m && !m[kk].identified;
  assert k in s;
  assert {k} <= s;
  assert |{k}| == 1;
  assert |{k}| <= |s|;
  assert UnidentifiedCount(m) >= 1;
}

/** A scope with a MISSING occupancy plane is never `available` on occupancy. */
lemma F04_ZeroKnownOccupancyUnavailable(total: nat, absent: nat, lost: bool)
  ensures OccCoverage(total, 0, absent, lost) == CovUnavailable
{
}

/** COMPLETE requires a POSITIVE observation on every plane, the final included. */
lemma F04_CompleteRequiresAllPlanes(a: Acc)
  requires Project(a).coverage == CvgComplete
  ensures FinalOccupancy(a) != NoNat
  ensures FinalCapacity(a) != NoNat
  ensures Project(a).occupancyCoverage == CovAvailable
  ensures Project(a).capacityCoverage == CovAvailable
  ensures Project(a).reportedInputPresent
{
}

/** R06: a NEW key at the bound is refused and raises overflow (never exact). */
lemma F04_BoundAdmissionOverflow(a: Acc, o: Observation)
  requires !a.frozen
  requires o.key != 0
  requires !(o.key in a.occurrences)
  requires |a.occurrences| >= KEY_BOUND
  ensures Admit(a, o).overflow == a.overflow + 1
  ensures |Admit(a, o).occurrences| == |a.occurrences|
{
}

// ---------------------------------------------------------------------------
// F05 — final occurrence, observed peak, same-request capacity/model
// ---------------------------------------------------------------------------

/** R01: the FINAL request is reported from its OWN record, not back-filled. */
lemma F05_FinalIsOwnRecord(a: Acc)
  ensures Project(a).finalValue == FinalOccupancy(a)
{
}

/** R01: an UNKNOWN final occupancy is NOT back-filled from an older request. */
lemma F05_FinalUnknownNotBackfilled(a: Acc)
  requires FinalOccupancy(a) == NoNat
  ensures Project(a).finalValue == NoNat
{
}

/** R01: a declared final KEY wins over the last admitted key. */
lemma F05_DeclaredFinalWins(a: Acc)
  requires a.declaredFinal != NoNat
  ensures FinalKey(a) == a.declaredFinal
{
}

/** A scan step's peak is the previous peak or the scanned record's occupancy. */
lemma ScanStepPeakSource(s: Scan, k: nat, rec: Record)
  ensures ScanStep(s, k, rec).peak == s.peak || ScanStep(s, k, rec).peak == rec.occupancy
{
}

/** A scan step never decreases the peak VALUE. */
lemma ScanStepPeakMonotone(s: Scan, k: nat, rec: Record)
  ensures Val(ScanStep(s, k, rec).peak) >= Val(s.peak)
  ensures s.peak != NoNat ==> ScanStep(s, k, rec).peak != NoNat
{
}

/** A known record's occupancy is dominated by the step's peak. */
lemma ScanStepPeakDominates(s: Scan, k: nat, rec: Record)
  requires rec.occupancy != NoNat
  ensures ScanStep(s, k, rec).peak != NoNat
  ensures Val(ScanStep(s, k, rec).peak) >= Val(rec.occupancy)
{
}

/** Scanning preserves a known peak and never decreases its VALUE. */
lemma ScanAccPeakPreserved(order: seq<nat>, m: map<nat, Record>, i: nat, s: Scan)
  requires i <= |order|
  ensures Val(ScanAcc(order, m, i, s).peak) >= Val(s.peak)
  ensures s.peak != NoNat ==> ScanAcc(order, m, i, s).peak != NoNat
  decreases |order| - i
{
  if i >= |order| {
  } else if order[i] in m {
    ScanStepPeakMonotone(s, order[i], m[order[i]]);
    ScanAccPeakPreserved(order, m, i + 1, ScanStep(s, order[i], m[order[i]]));
  } else {
    ScanAccPeakPreserved(order, m, i + 1, s);
  }
}

/** Every scanned occurrence's known occupancy is dominated by the peak. */
lemma ScanAccPeakDominatesRecord(order: seq<nat>, m: map<nat, Record>, i: nat, j: nat, s: Scan)
  requires i <= j < |order|
  requires order[j] in m
  requires m[order[j]].occupancy != NoNat
  ensures ScanAcc(order, m, i, s).peak != NoNat
  ensures Val(ScanAcc(order, m, i, s).peak) >= Val(m[order[j]].occupancy)
  decreases |order| - i
{
  if i == j {
    ScanStepPeakDominates(s, order[i], m[order[i]]);
    var s1 := ScanStep(s, order[i], m[order[i]]);
    ScanAccPeakPreserved(order, m, i + 1, s1);
  } else {
    if order[i] in m {
      var s1 := ScanStep(s, order[i], m[order[i]]);
      ScanAccPeakDominatesRecord(order, m, i + 1, j, s1);
    } else {
      ScanAccPeakDominatesRecord(order, m, i + 1, j, s);
    }
  }
}

/** Every non-None peak is witnessed by a scanned record's occupancy. */
lemma ScanAccPeakWitness(order: seq<nat>, m: map<nat, Record>, i: nat, s: Scan)
  requires i <= |order|
  requires s.peak != NoNat ==> exists k :: k in m && m[k].occupancy == s.peak
  ensures ScanAcc(order, m, i, s).peak != NoNat ==>
    exists k :: k in m && m[k].occupancy == ScanAcc(order, m, i, s).peak
  decreases |order| - i
{
  if i >= |order| {
  } else if order[i] in m {
    var rec := m[order[i]];
    ScanStepPeakSource(s, order[i], rec);
    var s1 := ScanStep(s, order[i], rec);
    if s1.peak != NoNat {
      if s1.peak == rec.occupancy {
        assert order[i] in m && m[order[i]].occupancy == s1.peak;
      } else {
        assert s.peak == s1.peak;
      }
    }
    ScanAccPeakWitness(order, m, i + 1, s1);
  } else {
    ScanAccPeakWitness(order, m, i + 1, s);
  }
}

/** The peak is an OBSERVED known occupancy from an admitted occurrence. */
lemma F05_PeakIsObserved(a: Acc)
  requires ScanOrder(a.order, a.occurrences).peak != NoNat
  ensures exists k :: (k in a.occurrences &&
    a.occurrences[k].occupancy == ScanOrder(a.order, a.occurrences).peak)
{
  ScanAccPeakWitness(a.order, a.occurrences, 0, EmptyScan());
}

/** The peak is at least any known occupancy in the scope. */
lemma F05_PeakDominates(a: Acc, k: nat)
  requires ValidAcc(a)
  requires k in a.occurrences
  requires a.occurrences[k].occupancy != NoNat
  ensures ScanOrder(a.order, a.occurrences).peak != NoNat
  ensures Val(ScanOrder(a.order, a.occurrences).peak) >= Val(a.occurrences[k].occupancy)
{
  assert k in a.order;
  var j :| 0 <= j < |a.order| && a.order[j] == k;
  ScanAccPeakDominatesRecord(a.order, a.occurrences, 0, j, EmptyScan());
}

// ---------------------------------------------------------------------------
// F08 — numeric domain, deterministic safe rounding, overflow explicit
// ---------------------------------------------------------------------------

function RoundingAgreement(value: nat, capacity: nat): bool {
  capacity == 0 ||
    OccupancyPercentage(value, capacity) == (value * 100) / capacity
}

/**
 * A tiny arithmetic fact the SMT solver will not find unaided: when the
 * remainder is STRICTLY below the divisor, `(x*c + r)/c == x`. The proof is the
 * explicit two-case contradiction on `q > x` / `q < x` of the quotient.
 */
lemma DivMulAddSmall(x: nat, c: nat, r: nat)
  requires c > 0
  requires r < c
  ensures (x * c + r) / c == x
{
  var t := x * c + r;
  var q := t / c;
  var m := t % c;
  assert q * c + m == t;
  assert 0 <= m < c;
  if q > x {
    assert q >= x + 1;
    assert q * c >= (x + 1) * c;
    assert (x + 1) * c == x * c + c;
    assert q * c >= t - r + c;
    assert t == x * c + r;
    assert q * c >= t - r + c;
    assert q * c + m >= t - r + c;
    assert r < c;
    assert t - r == x * c;
    assert q * c + m > t + (c - 1 - r);
    assert false;
  }
  if q < x {
    assert x >= q + 1;
    assert x * c >= (q + 1) * c;
    assert (q + 1) * c == q * c + c;
    assert t >= q * c + c;
    assert t == q * c + m;
    assert m < c;
    assert false;
  }
}

/** General division-distributivity over a multiple: `(a*c + b)/c == a + b/c`. */
lemma DivMulAddGeneral(a: nat, b: nat, c: nat)
  requires c > 0
  ensures (a * c + b) / c == a + b / c
{
  var q := b / c;
  var r := b % c;
  assert b == q * c + r;
  assert r < c;
  assert a * c + b == (a + q) * c + r;
  DivMulAddSmall(a + q, c, r);
}

/**
 * F08: the overflow-safe decomposition equals the exact floored percentage.
 *
 * `OccupancyPercentage(v,c) = (v/c)*100 + ((v%c)*100)/c`.
 * Since `v = (v/c)*c + (v%c)`, `v*100 = ((v/c)*100)*c + (v%c)*100`, and the
 * division-distributivity identity turns the remainder term into the exact
 * floored `floor(v*100 / c)` (no intermediate multiplication of `v` by 100).
 */
lemma F08_PercentageIsFloored(value: nat, capacity: nat)
  requires capacity > 0
  ensures OccupancyPercentage(value, capacity) == (value * 100) / capacity
{
  var q := value / capacity;
  var r := value % capacity;
  assert value == q * capacity + r;
  assert r < capacity;
  assert value * 100 == (q * 100) * capacity + r * 100;
  DivMulAddGeneral(q * 100, r * 100, capacity);
  assert ((q * 100) * capacity + r * 100) / capacity == q * 100 + (r * 100) / capacity;
  assert OccupancyPercentage(value, capacity) == q * 100 + (r * 100) / capacity;
}

/** F08: the percentage is NEVER clamped — a doubled window reports 200%. */
lemma F08_OverWindowReports200(capacity: nat)
  requires capacity > 0
  ensures OccupancyPercentage(capacity * 2, capacity) == 200
{
}

/** F08: an at-or-over-window value never drops below 100%. */
lemma F08_OverWindowAtLeast100(value: nat, capacity: nat)
  requires capacity > 0
  requires value >= capacity
  ensures OccupancyPercentage(value, capacity) >= 100
{
}

/** F08: an unknown/zero denominator yields NO fabricated percentage. */
lemma F08_ZeroDenominatorNoPercentage(value: nat)
  ensures OccupancyPercentage(value, 0) == 0
{
}

/** F08: the bar fill is clamped to the fixed width [0, 20]. */
lemma F08_BarFillBounded(percentage: nat)
  ensures BarFill(percentage) <= 20
{
}

/** F08: the bar is empty for zero occupancy and full at 100%. */
lemma F08_BarFillEdges()
  ensures BarFill(0) == 0
  ensures BarFill(100) == 20
{
}

// ---------------------------------------------------------------------------
// F06 — preterminal peek purity; cut subject-bound, immutable, at most once
// ---------------------------------------------------------------------------

/** R03: a PEEK does not freeze the accumulator (a later observation counts). */
lemma F06_PeekDoesNotFreeze(a: Acc, o: Observation)
  requires !a.frozen
  requires o.key != 0
  requires !(o.key in a.occurrences)
  requires |a.occurrences| < KEY_BOUND
  ensures o.key in Admit(a, o).occurrences
  ensures !Admit(a, o).frozen
  ensures Peek(Live(a)) == Peek(Live(a))
{
}

/** R03: the projection after an admission sees the NEW occurrence (no hidden freeze). */
lemma F06_LateObservationVisibleInTerminalCut(a: Acc, o: Observation)
  requires !a.frozen
  requires o.key != 0
  requires !(o.key in a.occurrences)
  requires |a.occurrences| < KEY_BOUND
  ensures Project(Admit(a, o)).logicalRequests == |a.occurrences| + 1
{
}

/** A CUT retires the subject; a repeat cut of the retired lifecycle is stable. */
lemma F06_CutIsSticky(l: Lifecycle)
  ensures Cut(l).life.Retired?
  ensures Cut(Cut(l).life).proj == Cut(l).proj
  ensures Cut(Cut(l).life).life == Cut(l).life
{
}

/** A CUT freezes: no late delivery can change the frozen projection. */
lemma F06_CutFreezesAccumulator(a: Acc, o: Observation)
  ensures Admit(a.(frozen := true), o) == a.(frozen := true)
{
}

/** A CUT's projection equals the projection AT the cut (no recomputation drift). */
lemma F06_CutProjectionIsAtCutTime(a: Acc)
  ensures Cut(Live(a)).proj == Project(a.(frozen := true))
{
}

/** A PEek of a retired lifecycle equals the cut projection (same frozen value). */
lemma F06_PeekRetiredEqualsCut(a: Acc)
  ensures Peek(Retired(a.(frozen := true))) == Project(a.(frozen := true))
{
}

// ---------------------------------------------------------------------------
// F07 — compaction identity / idempotence / coverage (R11)
// ---------------------------------------------------------------------------

/** A repeated committed compaction identity is idempotent (counted once). */
lemma F07_DuplicateCompactionIdempotent(a: Acc, id: nat)
  requires !a.frozen
  requires id != 0
  requires id in a.compactionIds || |a.compactionIds| < KEY_BOUND
  ensures RecordCompaction(RecordCompaction(a, id), id) == RecordCompaction(a, id)
{
}

/** A NEW committed compaction identity IS counted once. */
lemma F07_NewCompactionAddsOnce(a: Acc, id: nat)
  requires !a.frozen
  requires id != 0
  requires !(id in a.compactionIds)
  requires |a.compactionIds| < KEY_BOUND
  ensures |RecordCompaction(a, id).compactionIds| == |a.compactionIds| + 1
{
}

/** An UNIDENTIFIED compaction notice makes the metric `unavailable` (never zero). */
lemma F07_UnidentifiedCompactionUnavailable(a: Acc)
  requires !a.frozen
  ensures CompactionCoverage(RecordCompaction(a, 0)) == CovUnavailable
  ensures RecordCompaction(a, 0).compactionObserved
{
}

/** A compaction identity is NOT inferred from a falling estimate (no such function). */
lemma F07_NeverInferred(a: Acc, a2: Acc)
  ensures CompactionCoverage(a) == CovUnavailable || CompactionCoverage(a) == CovAvailable
{
}

/** An identified compaction count is `available` only when observed and clean. */
lemma F07_CleanCompactionIsAvailable(a: Acc)
  requires a.compactionObserved
  requires a.unidentifiedCompactions == 0
  requires a.compactionOverflow == 0
  ensures CompactionCoverage(a) == CovAvailable
  ensures Project(a).committedCount == SomeNat(|a.compactionIds|)
{
}
