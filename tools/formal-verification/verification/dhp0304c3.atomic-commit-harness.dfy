// ACT-CLINEMM-DHP-03-04-C3-ATOMIC-COMMIT-ACKNOWLEDGEMENT-CONSERVATION-01
// EXECUTABLE CORRESPONDENCE HARNESS (SUCCESSOR).
//
// PROVES NOTHING. EXECUTES the verified C3 model over a FROZEN roster so each
// row is a PRODUCED value from the verified contract, compared by the
// correspondence test against the REAL production seam.
//
// Translation route (verification stays ENABLED):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/dhp0304c3.atomic-commit-harness.dfy \
//     -o <disposable-dir>/dhp0304c3oracle
//   bun <disposable-dir>/dhp0304c3oracle.js
//
// ROW = 8 EXACT SEMANTIC FIELDS:
//   tag | occ | identity | acked | committed | terminal | receiptSettled | conserved
include "dhp0304c3.atomic-commit.model.dfy"

function Digits(d: int): string {
  if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2"
  else if d == 3 then "3" else if d == 4 then "4" else if d == 5 then "5"
  else if d == 6 then "6" else if d == 7 then "7" else if d == 8 then "8"
  else "9"
}

function IntNameNonNeg(n: int): string
  requires n >= 0
  decreases n
{
  if n < 10 then Digits(n) else IntNameNonNeg(n / 10) + Digits(n % 10)
}

function IntName(n: int): string {
  if n < 0 then "-" + IntNameNonNeg(-n) else IntNameNonNeg(n)
}

function OptName(o: OptStr): string {
  match o
  case Absent => "-"
  case Present(v) => v
}

function BoolName(b: bool): string { if b then "true" else "false" }

// The EXACT identity rendering of an admission fact. Fields are joined with
// "/" (the row separator stays "|"). The production side renders the
// committed / in-memory record with the identical field order and the
// identical "absent -> -" convention, so a wrong identity is a MISMATCH, never
// a silent agreement.
function IdentName(f: AdmissionFact): string {
  f.jobId + "/" + f.ownerSessionId + "/" + OptName(f.ownerTaskId) + "/" +
  OptName(f.admissionIdentity) + "/" + IntName(f.admittedAtMs) + "/" +
  BoolName(f.reexecutionAllowed)
}

function TerminalIdent(t: TerminalFact): string {
  t.jobId + "/" + t.ownerSessionId + "/" + t.executionOutcome + "/" + t.containment + "/" +
  IntName(t.exitCode) + "/" + BoolName(t.receiptSettled) + "/" + BoolName(t.delivered) + "/" +
  BoolName(t.reexecutionAllowed) + "/" + BoolName(t.authorityOutstanding)
}

// An admission row: acked / committed are EXACT-IDENTITY membership, the
// terminal columns are about the same occurrence id.
function AdmRow(tag: string, probe: AdmissionFact, s: CState): string {
  tag + "|" + probe.jobId + "|" + IdentName(probe) + "|" +
  BoolName(probe in s.ackedAdm) + "|" +
  BoolName(probe in s.committed.rAdmissions) + "|" +
  BoolName(exists t :: t in s.committed.rTerminals && t.jobId == probe.jobId) + "|" +
  (if exists t :: t in s.committed.rTerminals && t.jobId == probe.jobId && t.receiptSettled then "true"
   else if exists t :: t in s.committed.rTerminals && t.jobId == probe.jobId then "false"
   else "na") + "|" +
  BoolName(Conserved(s))
}

// A terminal row: `terminal` is EXACT-IDENTITY membership of the committed
// terminal fact; receiptSettled is that fact's own settled flag.
function TermRow(tag: string, probe: TerminalFact, s: CState): string {
  tag + "|" + probe.jobId + "|" + TerminalIdent(probe) + "|" +
  BoolName(false) + "|" + BoolName(false) + "|" +
  BoolName(probe in s.committed.rTerminals) + "|" +
  (if probe in s.committed.rTerminals then BoolName(probe.receiptSettled) else "na") + "|" +
  BoolName(Conserved(s))
}

method Emit(s: string) {
  print s, "\n";
}

// A fact that SHARES the job id of FactA but has a DIFFERENT owner identity:
// the discriminating negative control for a "wrong fact identity despite equal
// presence/boolean results".
function FactAWrongIdentity(): AdmissionFact {
  AdmissionFact("jA", "sOTHER", Present("tA"), Present("permit-a"), 10, false)
}

method Main() {
  var empty := EmptyState();

  // ---- reachable states of the CORRECTED contract ---------------------
  var afterCommitA := ResolveOk(Acquire(Enqueue(empty, FactA())), FactA());
  var pendingC := Enqueue(CorrectedOverlapTrace(), FactC());
  var failedA := ResolveFail(Acquire(Enqueue(empty, FactA())), FactA());
  var overlap := CorrectedOverlapTrace();
  var afterEvict := Evict(overlap, FactA());
  var termOpenState := CState({}, {FactA()}, {TerminalOpen()}, Representation({FactA()}, {TerminalOpen()}), false, []);
  var termSettledState := SettleTerminalOk(termOpenState, TerminalSettled());
  var recovered := Restore(overlap.committed);
  var legacy := LegacyOverlapTrace();

  // ---- MANDATORY C3 ROSTER (14 rows) ----------------------------------
  Emit(AdmRow("C3_REQ_POSITIVE_COMMIT", FactA(), afterCommitA));
  Emit(AdmRow("C3_REQ_UNRELATED_NOT_CERTIFIED", FactB(), afterCommitA));
  Emit(AdmRow("C3_REQ_PENDING_NOT_COMMITTED", FactC(), pendingC));
  Emit(AdmRow("C3_REQ_FAILED_NOT_CERTIFIED", FactA(), failedA));
  Emit(AdmRow("C3_REQ_OVERLAP_CORRECTED_A", FactA(), overlap));
  Emit(AdmRow("C3_REQ_OVERLAP_CORRECTED_B", FactB(), overlap));
  Emit(AdmRow("C3_REQ_RETENTION_EVICTED", FactA(), afterEvict));
  Emit(AdmRow("C3_REQ_RETENTION_KEPT", FactB(), afterEvict));
  Emit(AdmRow("C3_REQ_IDENTITY_NEGATIVE_CONTROL", FactAWrongIdentity(), overlap));
  Emit(TermRow("C3_REQ_TERMINAL_INDEPENDENT", TerminalOpen(), termOpenState));
  Emit(TermRow("C3_REQ_TERMINAL_SETTLED", TerminalSettled(), termSettledState));
  Emit(AdmRow("C3_REQ_TERMINAL_SETTLED_ADMISSION_KEPT", FactA(), termSettledState));
  Emit(AdmRow("C3_REQ_RECOVERY_A", FactA(), recovered));
  Emit(AdmRow("C3_REQ_RECOVERY_B", FactB(), recovered));

  // ---- HISTORICAL (PRE-C3) COUNTEREXAMPLE — NOT a required passing row.
  // Emitted so the correspondence test records it explicitly as the historical
  // failing invariant, matched against the archived pre-fix production RED.
  Emit(AdmRow("C3_HIST_LEGACY_GAP_A", FactA(), legacy));
  Emit(AdmRow("C3_HIST_LEGACY_GAP_B", FactB(), legacy));
}
