// ACT-CLINEMM-AA-05-29-C2-C1-CONTINUATION-01 (W2/W3) — EXECUTABLE COMPOSED ORACLE.
//
// This file PROVES NOTHING. It COMPILES the composed relation `Compose` in
// aa0529c2c1.composed-decision-effect.dfy and prints, for a FROZEN roster of
// (ModInput, Phase) cases, the COMPOSED expected fields the model derives:
// status / reason / published / duplicate / createdCount / createdBytes.
//
// It supersedes the parent decision-only oracle (which printed only
// published/reason and could not express a refusal WITH a created residual).
// Every model row is MODEL_ONLY: an oracle row is never runtime evidence.

include "aa0529c2c1.composed-decision-effect.dfy"

function ReasonText(r: Reason): string {
  match r
  case RContainmentUnsupported => "destination_containment_unsupported"
  case RRequestInvalid => "request_invalid"
  case RCancelled => "cancelled"
  case RObsAuthorityUnavailable => "observation_authority_unavailable"
  case RPUbAuthorityUnavailable => "publication_authority_unavailable"
  case RGrantScopeMismatch => "publication_grant_scope_mismatch"
  case RGrantStale => "publication_grant_stale"
  case RDestinationUnavailable => "destination_unavailable"
  case RObsNotComplete => "observation_not_complete"
  case RObsSubjectInvalid => "observation_subject_invalid"
  case RReceiptOversize => "capacity_exceeded"
  case RScanIncomplete => "capacity_exceeded"
  case RScanUnavailable => "capacity_exceeded"
  case RCapacityCount => "capacity_exceeded"
  case RCapacityBytes => "capacity_exceeded"
  case RInflight => "collision"
  case RExistingIntegrity => "receipt_integrity_invalid"
  case RInvocationConflict => "receipt_integrity_invalid"
  case RSymlink => "symbolic_link_refused"
  case RHardlink => "hard_link_refused"
  case RNonRegular => "write_failed"
  case RWriteFailed => "write_failed"
  case RIncarnationLost => "destination_incarnation_lost"
  case RReadbackMismatch => "readback_mismatch"
  case RReadbackOversize => "readback_mismatch"
  case RPersistedOversize => "receipt_integrity_invalid"
}

/** Production status vocabulary: failed for write_failed / readback_mismatch /
 *  authority_lost_at_commit causes; cancelled for a cancelled signal. */
function StatusOfReason(r: Reason): string {
  match r
  case RCancelled => "cancelled"
  case RWriteFailed => "failed"
  case RReadbackMismatch => "failed"
  case RReadbackOversize => "failed"
  case RNonRegular => "failed"
  case RIncarnationLost => "refused"
  case _ => "refused"
}

function StatusText(d: Decision): string {
  match d
  case Published(_, _) => "published"
  case Refused(r) => StatusOfReason(r)
}

function PublishedText(d: Decision): string {
  if d.Published? then "true" else "false"
}

function DuplicateText(d: Decision): string {
  if d.Published? && d.duplicate then "true" else "false"
}

function ReasonOf(d: Decision): string {
  match d
  case Published(_, _) => "none"
  case Refused(r) => ReasonText(r)
}

function PhaseText(p: Phase): string {
  match p
  case PreMutation => "pre-mutation"
  case ReplayNoCreate => "replay-no-create"
  case CreatedLeaf(b) => "created-leaf"
}

datatype Case = Case(id: string, m: ModInput, p: Phase)

const REQ_OK := Request(true, true)
const CTX_OK := Context(false)
const CTX_CANCELLED := Context(true)
const OBS_OK := ObsAuthority(true, true)
const PR_A := Principal("s", "t", "s")
const GRANT_OK := Grant(true, true, true, true, "s", "t", "s", 7, 1)
const GRANT_ABSENT := Grant(false, false, false, true, "s", "t", "s", 7, 1)
const GRANT_FOREIGN := Grant(true, true, true, true, "other", "t", "other", 7, 1)
const GRANT_STALE := Grant(true, true, true, true, "s", "t", "s", 7, 2)
const DEST_OK := Destination(true, true, 7)
const C_REPLAY := Candidate(true, true, true, true, true, true, true, true, true)
const C_WRONG_SUBJECT := Candidate(true, true, true, true, true, true, true, true, false)
const C_PARTIAL := Candidate(false, true, true, true, false, false, true, false, false)
const SCAN_EMPTY := ScanExact(0, 0)
const SCAN_EXACT_5 := ScanExact(5, 64)
const SCAN_EXACT_31 := ScanExact(31, 62)
const SCAN_EXACT_32 := ScanExact(32, 64)
const SCAN_INCOMPLETE_2 := ScanIncomplete(2, 4)
const SCAN_INCOMPLETE_31 := ScanIncomplete(31, 62)
const SCAN_FAILED := ScanFailed

function Base(scan: Scan, existing: Existing, wo: WriteOutcome): ModInput {
  ModInput(REQ_OK, CTX_OK, Supported, OBS_OK, PR_A, GRANT_OK, 1, DEST_OK,
    true, true, 1323, existing, scan, false, wo)
}
function WithGrant(g: Grant, commitRevision: nat): ModInput {
  ModInput(REQ_OK, CTX_OK, Supported, OBS_OK, PR_A, g, commitRevision, DEST_OK,
    true, true, 1323, ExistingAbsent, SCAN_EMPTY, false, WOk)
}

// --------------------------------------------------------------------------
// FROZEN ROSTER — parent C2's 33 keys plus the successor retention/wiring keys
// (r1..r7) and the composed R6 counterexample. Frozen here BEFORE comparison.
// --------------------------------------------------------------------------
const ROSTER: seq<Case> := [
  // --- superseded/counterexample family (R6) ---
  Case("r6-oversize-post-commit-readback-refused",
    Base(SCAN_EXACT_5, ExistingAbsent, WReadbackOversize), CreatedLeaf(1323)),
  Case("comp-partial-write-failed-leaf",
    Base(SCAN_EXACT_5, ExistingAbsent, WWriteFailed), CreatedLeaf(700)),
  Case("comp-write-failed-pre-mutation",
    Base(SCAN_EXACT_5, ExistingAbsent, WWriteFailed), PreMutation),
  // --- A1 authority ---
  Case("a1-observation-grant-only", WithGrant(GRANT_ABSENT, 1), PreMutation),
  Case("a1-grant-stale-at-commit", WithGrant(GRANT_STALE, 1), PreMutation),
  Case("a1-positive-independent-grant",
    Base(SCAN_EMPTY, ExistingAbsent, WOk), CreatedLeaf(1323)),
  // --- A2 principal / revocation / cancellation ---
  Case("a2-foreign-session-grant", WithGrant(GRANT_FOREIGN, 1), PreMutation),
  Case("a2-grant-revoked-at-commit", WithGrant(GRANT_OK, 2), PreMutation),
  Case("a2-cancelled-before-commit",
    ModInput(REQ_OK, CTX_CANCELLED, Supported, OBS_OK, PR_A, GRANT_OK, 1, DEST_OK,
      true, true, 1323, ExistingAbsent, SCAN_EMPTY, false, WOk), PreMutation),
  // --- B1 receipt integrity ---
  Case("b1-exact-replay-persisted",
    Base(SCAN_EXACT_5, ExistingPresent(C_REPLAY), WOk), ReplayNoCreate),
  Case("b1-recomputed-digest-wrong-subject-refused",
    Base(SCAN_EXACT_5, ExistingPresent(C_WRONG_SUBJECT), WOk), ReplayNoCreate),
  Case("b1-malformed-candidates-refused",
    Base(SCAN_EXACT_5, ExistingPresent(C_PARTIAL), WOk), ReplayNoCreate),
  // --- B2 invocation identity ---
  Case("b2-same-invocation-changed-subject-conflict",
    Base(SCAN_EXACT_5, ExistingPresent(C_WRONG_SUBJECT), WOk), ReplayNoCreate),
  Case("b2-fresh-operation-distinct",
    Base(SCAN_EXACT_5, ExistingAbsent, WOk), CreatedLeaf(1323)),
  // --- C1 containment / confinement ---
  Case("c1-production-containment-unsupported-guard",
    ModInput(REQ_OK, CTX_OK, Unsupported, OBS_OK, PR_A, GRANT_OK, 1, DEST_OK,
      true, true, 1323, ExistingAbsent, SCAN_EMPTY, false, WOk), PreMutation),
  Case("c1-leaf-symlink-refused", Base(SCAN_EXACT_5, ExistingAbsent, WSymlink), PreMutation),
  Case("c1-nonregular-collision-refused",
    Base(SCAN_EXACT_5, ExistingAbsent, WCollision), PreMutation),
  // --- C2 fault handling ---
  Case("c2-readback-mismatch-no-success",
    Base(SCAN_EXACT_5, ExistingAbsent, WReadbackMismatch), CreatedLeaf(1323)),
  Case("c2-oversize-persisted-bounded-read",
    Base(SCAN_EXACT_5, ExistingAbsent, WPersistedOversize), PreMutation),
  // --- D1 retention bounds ---
  Case("d1-count-limit", Base(SCAN_EXACT_32, ExistingAbsent, WOk), PreMutation),
  Case("d1-replay-conserves",
    Base(SCAN_EXACT_5, ExistingPresent(C_REPLAY), WOk), ReplayNoCreate),
  // --- retention-exactness successor keys ---
  Case("r1-incomplete-scan-at-cap-refuses", Base(SCAN_INCOMPLETE_31, ExistingAbsent, WOk), PreMutation),
  Case("r2-incomplete-inventory-below-cap-refuses", Base(SCAN_INCOMPLETE_2, ExistingAbsent, WOk), PreMutation),
  Case("r3-complete-scan-under-cap-positive", Base(SCAN_EXACT_5, ExistingAbsent, WOk), CreatedLeaf(1323)),
  Case("r4a-exact-boundary-at-cap-refuses", Base(SCAN_EXACT_32, ExistingAbsent, WOk), PreMutation),
  Case("r4b-final-allowed-slot-admits", Base(SCAN_EXACT_31, ExistingAbsent, WOk), CreatedLeaf(1323)),
  Case("r5-enumeration-failure-refuses", Base(SCAN_FAILED, ExistingAbsent, WOk), PreMutation),
  Case("r7-ordinary-host-withholds-write-and-replay",
    ModInput(REQ_OK, CTX_OK, Unsupported, OBS_OK, PR_A, GRANT_OK, 1, DEST_OK,
      true, true, 1323, ExistingAbsent, SCAN_EMPTY, false, WOk), PreMutation)
]

method Emit() {
  var i := 0;
  while i < |ROSTER| {
    var cs := ROSTER[i];
    var c := Compose(cs.m, cs.p);
    print "AA0529C2C1_MODEL|", cs.id,
      "|status=", StatusText(c.decision),
      "|reason=", ReasonOf(c.decision),
      "|published=", PublishedText(c.decision),
      "|duplicate=", DuplicateText(c.decision),
      "|createdCount=", ResidueCount(c.residue),
      "|createdBytes=", ResidueBytes(c.residue),
      "|phase=", PhaseText(cs.p),
      "|phaseConsistent=", if PhaseConsistent(cs.m, cs.p) then "true" else "false",
      "\n";
    i := i + 1;
  }
}

method Main() {
  Emit();
}
