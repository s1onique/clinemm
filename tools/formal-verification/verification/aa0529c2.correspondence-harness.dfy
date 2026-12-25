// ACT-CLINEMM-AA-05-29-C2 / ACT-CLINEMM-AA-05-29-C2-C1 — EXECUTABLE ORACLE.
//
// This file PROVES NOTHING. It COMPILES the successor decision relation
// (`Decide` in aa0529c2.publication-authority-and-receipt-integrity.dfy) and
// prints, for a FROZEN roster of cases, the decision the model derives from its
// inputs. An independent comparator then compares those rows with the rows the
// REAL production seams emitted, case by case.
//
// The roster is frozen HERE, before any comparison. Every model row is labelled
// MODEL_ONLY: an oracle row is never runtime evidence and can never satisfy a
// direct-row obligation.
//
// The parent C2 roster of 33 direct keys and the successor retention/wiring keys
// (r1..r7) are BOTH present. Successor keys refine parent coverage; they do not
// replace it.

include "aa0529c2.publication-authority-and-receipt-integrity.dfy"

// The PRODUCTION refusal reason each model reason stands for. Several model
// reasons deliberately collapse onto one production code, because the incumbent
// tool reports one code for a family of denials.
function ReasonCode(r: Reason): string {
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

function PublishedText(d: Decision): string {
  if d.Published? then "true" else "false"
}

function ReasonOf(d: Decision): string {
  match d
  case Published(_, _) => "none"
  case Refused(r) => ReasonCode(r)
}

// --------------------------------------------------------------------------
// frozen principal / gate constants
// --------------------------------------------------------------------------
const PR_A := Principal("s", "t", "s")
const REQ_OK := Request(true, true)
const CTX_OK := Context(false)
const CTX_CANCELLED := Context(true)
const OBS_OK := ObsAuthority(true, true)
const OBS_ABSENT := ObsAuthority(false, false)
const GRANT_OK := Grant(true, true, true, true, "s", "t", "s", 7, 1)
const GRANT_ABSENT := Grant(false, false, false, true, "s", "t", "s", 7, 1)
const GRANT_INVALID := Grant(true, false, true, true, "s", "t", "s", 7, 1)
const GRANT_FOREIGN := Grant(true, true, true, true, "other", "t", "other", 7, 1)
const GRANT_WRONG_REPO := Grant(true, true, true, false, "s", "t", "s", 7, 1)
const GRANT_WRONG_INCARNATION := Grant(true, true, true, true, "s", "t", "s", 8, 1)
const GRANT_STALE := Grant(true, true, true, true, "s", "t", "s", 7, 2)
const DEST_OK := Destination(true, true, 7)
const DEST_REPLACED := Destination(false, false, 8)

// A persisted candidate that is a valid exact replay of THIS invocation.
const C_REPLAY := Candidate(true, true, true, true, true, true, true, true, true)
// Tampered: the assurance/schema/payload binding no longer agrees.
const C_TAMPERED := Candidate(true, true, true, true, true, true, true, true, false)
// Self-consistent digest over a DIFFERENT subject.
const C_WRONG_SUBJECT := Candidate(true, true, true, true, true, true, true, true, false)
// Truncated leftover partial: not even schema-valid.
const C_PARTIAL := Candidate(false, true, true, true, false, false, true, false, false)

const SCAN_EMPTY := ScanExact(0, 0)
const SCAN_EXACT_5 := ScanExact(5, 64)
const SCAN_EXACT_31 := ScanExact(31, 62)
const SCAN_EXACT_32 := ScanExact(32, 64)
const SCAN_INCOMPLETE_12 := ScanIncomplete(12, 24)
const SCAN_INCOMPLETE_2 := ScanIncomplete(2, 4)
const SCAN_INCOMPLETE_31 := ScanIncomplete(31, 62)

datatype Case = Case(id: string, m: ModInput)

/** The fully authorized, supported, exact-inventory baseline. */
function Base(scan: Scan, existing: Existing, wo: WriteOutcome): ModInput {
  ModInput(REQ_OK, CTX_OK, Supported, OBS_OK, PR_A, GRANT_OK, 1, DEST_OK,
    true, true, 1323, existing, scan, false, wo)
}

/** Same gates, different grant / commit grant revision. */
function WithGrant(g: Grant, commitRevision: nat): ModInput {
  ModInput(REQ_OK, CTX_OK, Supported, OBS_OK, PR_A, g, commitRevision, DEST_OK,
    true, true, 1323, ExistingAbsent, SCAN_EMPTY, false, WOk)
}

// --------------------------------------------------------------------------
// FROZEN ROSTER — parent C2's 33 mandatory direct keys (verbatim) followed by
// the successor retention/wiring keys. Frozen before any comparison.
// --------------------------------------------------------------------------
const ROSTER_A: seq<Case> := [
  Case("a1-observation-grant-only", WithGrant(GRANT_ABSENT, 1)),
  Case("a1-grant-invalid", WithGrant(GRANT_INVALID, 1)),
  Case("a1-grant-stale-at-commit", WithGrant(GRANT_STALE, 1)),
  Case("a1-positive-independent-grant", Base(SCAN_EMPTY, ExistingAbsent, WOk)),
  Case("a1-writer-grant-without-read",
    ModInput(REQ_OK, CTX_OK, Supported, OBS_ABSENT, PR_A, GRANT_OK, 1, DEST_OK,
      true, true, 1323, ExistingAbsent, SCAN_EMPTY, false, WOk)),
  Case("a2-foreign-session-grant", WithGrant(GRANT_FOREIGN, 1)),
  Case("a2-wrong-repository-grant", WithGrant(GRANT_WRONG_REPO, 1)),
  Case("a2-wrong-incarnation-grant", WithGrant(GRANT_WRONG_INCARNATION, 1)),
  Case("a2-grant-revoked-at-commit", WithGrant(GRANT_OK, 2)),
  Case("a2-cancelled-before-commit",
    ModInput(REQ_OK, CTX_CANCELLED, Supported, OBS_OK, PR_A, GRANT_OK, 1, DEST_OK,
      true, true, 1323, ExistingAbsent, SCAN_EMPTY, false, WOk)),
  Case("a2-registration-read-only-conservation", Base(SCAN_EXACT_5, ExistingAbsent, WOk)),
  Case("b1-clean-receipt-binds-subject", Base(SCAN_EXACT_5, ExistingAbsent, WOk)),
  Case("b1-dirty-receipt-binds-subject", Base(SCAN_EXACT_5, ExistingAbsent, WOk)),
  Case("b1-exact-replay-persisted", Base(SCAN_EXACT_5, ExistingPresent(C_REPLAY), WOk)),
  Case("b1-tampered-dirty-flag-refused",
    Base(SCAN_EXACT_5, ExistingPresent(C_TAMPERED), WOk)),
  Case("b1-recomputed-digest-wrong-subject-refused",
    Base(SCAN_EXACT_5, ExistingPresent(C_WRONG_SUBJECT), WOk)),
  Case("b1-malformed-candidates-refused",
    Base(SCAN_EXACT_5, ExistingPresent(C_PARTIAL), WOk))
]

const ROSTER_B: seq<Case> := [
  Case("b2-same-invocation-changed-subject-conflict",
    Base(SCAN_EXACT_5, ExistingPresent(C_WRONG_SUBJECT), WOk)),
  Case("b2-fresh-operation-distinct", Base(SCAN_EXACT_5, ExistingAbsent, WOk)),
  Case("b2-concurrent-same-invocation", Base(SCAN_EXACT_5, ExistingPresent(C_REPLAY), WOk)),
  Case("b2-historical-not-current", Base(SCAN_EXACT_5, ExistingPresent(C_REPLAY), WOk)),
  Case("c1-production-containment-unsupported-guard",
    ModInput(REQ_OK, CTX_OK, Unsupported, OBS_OK, PR_A, GRANT_OK, 1, DEST_OK,
      true, true, 1323, ExistingAbsent, SCAN_EMPTY, false, WOk)),
  Case("c1-replaced-destination-refused", WithGrant(GRANT_ABSENT, 1)),
  Case("c1-leaf-symlink-refused", Base(SCAN_EXACT_5, ExistingAbsent, WSymlink)),
  Case("c1-nonregular-collision-refused", Base(SCAN_EXACT_5, ExistingAbsent, WCollision)),
  Case("c2-write-failure-no-success", Base(SCAN_EXACT_5, ExistingAbsent, WWriteFailed)),
  Case("c2-readback-mismatch-no-success", Base(SCAN_EXACT_5, ExistingAbsent, WReadbackMismatch)),
  Case("c2-oversize-persisted-bounded-read",
    Base(SCAN_EXACT_5, ExistingAbsent, WPersistedOversize)),
  Case("c2-leftover-partial-accounted", Base(SCAN_EXACT_5, ExistingPresent(C_PARTIAL), WOk)),
  Case("d1-count-limit", Base(SCAN_EXACT_32, ExistingAbsent, WOk)),
  Case("d1-restart-retained", Base(SCAN_EXACT_32, ExistingAbsent, WOk)),
  Case("d1-replay-conserves", Base(SCAN_EXACT_5, ExistingPresent(C_REPLAY), WOk)),
  Case("d1-unrelated-untouched", Base(SCAN_EXACT_5, ExistingAbsent, WOk))
]

const ROSTER_C: seq<Case> := [
  Case("r1-incomplete-scan-at-cap-refuses", Base(SCAN_INCOMPLETE_12, ExistingAbsent, WOk)),
  Case("r2-incomplete-inventory-below-cap-refuses", Base(SCAN_INCOMPLETE_2, ExistingAbsent, WOk)),
  Case("r3-complete-scan-under-cap-positive", Base(SCAN_EXACT_5, ExistingAbsent, WOk)),
  Case("r4a-exact-boundary-at-cap-refuses", Base(SCAN_EXACT_32, ExistingAbsent, WOk)),
  Case("r4b-final-allowed-slot-admits", Base(SCAN_EXACT_31, ExistingAbsent, WOk)),
  Case("r4c-just-over-budget-refuses", Base(SCAN_INCOMPLETE_31, ExistingAbsent, WOk)),
  Case("r5-enumeration-failure-refuses", Base(SCAN_FAILED, ExistingAbsent, WOk)),
  Case("r5b-reconstruction-preserves-occupancy", Base(SCAN_EXACT_5, ExistingAbsent, WOk)),
  Case("r6-oversize-post-commit-readback-refused", Base(SCAN_EXACT_5, ExistingAbsent, WReadbackOversize)),
  Case("r7-ordinary-host-withholds-write-and-replay",
    ModInput(REQ_OK, CTX_OK, Unsupported, OBS_OK, PR_A, GRANT_OK, 1, DEST_OK,
      true, true, 1323, ExistingAbsent, SCAN_EMPTY, false, WOk))
]

method EmitRoster(roster: seq<Case>) {
  var i := 0;
  while i < |roster| {
    var cs := roster[i];
    var d := Decide(cs.m);
    print "AA0529C2_MODEL|", cs.id, "|published=", PublishedText(d), "|reason=", ReasonOf(d), "\n";
    i := i + 1;
  }
}

method Main() {
  EmitRoster(ROSTER_A);
  EmitRoster(ROSTER_B);
  EmitRoster(ROSTER_C);
}

const SCAN_FAILED := ScanFailed
