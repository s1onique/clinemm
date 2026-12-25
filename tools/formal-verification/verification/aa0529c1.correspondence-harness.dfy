// ACT-CLINEMM-AA-05-29-C1 — EXECUTABLE ORACLE / HARNESS.
//
// This file PROVES NOTHING. It COMPILES the successor decision relation
// (`Decide` in aa0529c1.bounded-session-evidence-publication.dfy) and prints, for
// a FROZEN roster of cases, the decision the model derives from the inputs. The
// independent comparator then compares those oracle rows with the rows the REAL
// production seams emitted, case by case.
//
// The roster is frozen HERE, before any comparison, and is deliberately keyed by
// the SAME case keys the production witness emits. Every model row is labelled
// MODEL_ONLY: an oracle row is never runtime evidence and can never satisfy a
// direct-row obligation.

include "aa0529c1.bounded-session-evidence-publication.dfy"

function ReasonCode(r: RealReason): string {
  match r
  case RRequestInvalid => "request_invalid"
  case RCancelled => "cancelled"
  case RObsAuthorityUnavailable => "observation_authority_unavailable"
  case RObsNotComplete => "observation_not_complete"
  case RObsSubjectInvalid => "observation_subject_invalid"
  case RPUbAuthorityUnavailable => "publication_authority_unavailable"
  case RPUbAuthorityStale => "publication_authority_stale"
  case RPrincipalMismatch => "publication_principal_mismatch"
  case RDestinationUnavailable => "destination_unavailable"
  case RIncarnationLost => "destination_incarnation_lost"
  case RCollision => "collision"
  case RSymlink => "symbolic_link_refused"
  case RHArdlink => "hard_link_refused"
  case RCapacityExceeded => "capacity_exceeded"
  case RWriteFailed => "write_failed"
  case RReadbackMismatch => "readback_mismatch"
  case RAuthorityLostAtCommit => "authority_lost_at_commit"
}

function PublishedText(d: Decision): string {
  if d == DPublishSuccess then "true" else "false"
}

function ReasonOf(d: Decision): string {
  match d
  case DPublishSuccess => "none"
  case DRefused(r) => ReasonCode(r)
}

datatype Case = Case(
  id: string,
  r: Request,
  c: Context,
  o: ObsAuthority,
  p: PubAuthority,
  i: Inspection,
  capacityOk: bool,
  adapter: AdapterOutcome,
  readbackOk: bool)

const PR_A := Principal("s", "t", "s")
const PR_B := Principal("other", "other", "other")
const R_OK := Request(true, true)
const R_BAD := Request(false, true)
const C_OK := Context(false)
const C_CANCELLED := Context(true)
const OBS_OK := ObsAuthority(true, true, PR_A)
const OBS_ABSENT := ObsAuthority(false, false, PR_A)
const PUB_OK := PubAuthority(true, true, PR_A, true, true)
const PUB_NOCAP := PubAuthority(true, true, PR_A, false, true)
const PUB_ABSENT := PubAuthority(false, false, PR_A, true, true)
const PUB_OTHER := PubAuthority(true, true, PR_B, true, true)
const PUB_DEAD_DEST := PubAuthority(true, true, PR_A, true, false)
const INSP_CLEAN := Inspection(Complete, Subject(true, true, false, false, false))
const INSP_DIRTY := Inspection(Complete, Subject(true, true, true, false, false))
const INSP_PARTIAL := Inspection(Partial, Subject(true, true, false, false, false))
const INSP_BADSUBJ := Inspection(Complete, Subject(false, true, false, false, false))
const INSP_CANCELLED := Inspection(CCancelled, Subject(true, true, false, false, false))

const ROSTER: seq<Case> := [
  Case("entry-green", R_OK, C_OK, OBS_OK, PUB_OK, INSP_CLEAN, true, AdapterNone, true),
  Case("entry-ablation", R_OK, C_OK, OBS_OK, PUB_ABSENT, INSP_CLEAN, true, AdapterNone, true),
  Case("positive-dirty", R_OK, C_OK, OBS_OK, PUB_OK, INSP_DIRTY, true, AdapterNone, true),
  Case("authority-observation-not-publication", R_OK, C_OK, OBS_OK, PUB_NOCAP, INSP_CLEAN, true, AdapterNone, true),
  Case("authority-wrong-principal", R_OK, C_OK, OBS_OK, PUB_OTHER, INSP_CLEAN, true, AdapterNone, true),
  Case("authority-absent-observation", R_OK, C_OK, OBS_ABSENT, PUB_OK, INSP_CLEAN, true, AdapterNone, true),
  Case("authority-cancelled", R_OK, C_CANCELLED, OBS_OK, PUB_OK, INSP_CLEAN, true, AdapterNone, true),
  Case("closed-refused-observation", R_OK, C_OK, OBS_OK, PUB_OK, INSP_PARTIAL, true, AdapterNone, true),
  // A replaced/re-pinned destination yields NO live publication capability in
  // the production adapter (roots() resolves to nothing), so the truthful model
  // input is an ABSENT capability. The capability-present-but-dead path is the
  // revoked-at-commit case below.
  Case("lifecycle-replaced-destination", R_OK, C_OK, OBS_OK, PUB_ABSENT, INSP_CLEAN, true, AdapterNone, true),
  Case("authority-revoked-at-commit", R_OK, C_OK, OBS_OK, PUB_DEAD_DEST, INSP_CLEAN, true, AdapterNone, true),
  Case("lifecycle-collision-regular", R_OK, C_OK, OBS_OK, PUB_OK, INSP_CLEAN, true, AdapterFault(RCollision), true),
  Case("lifecycle-symlink", R_OK, C_OK, OBS_OK, PUB_OK, INSP_CLEAN, true, AdapterFault(RSymlink), true),
  Case("lifecycle-hardlink", R_OK, C_OK, OBS_OK, PUB_OK, INSP_CLEAN, true, AdapterFault(RHArdlink), true),
  Case("lifecycle-readback-mismatch", R_OK, C_OK, OBS_OK, PUB_OK, INSP_CLEAN, true, AdapterNone, false),
  Case("conservation-bounds", R_OK, C_OK, OBS_OK, PUB_OK, INSP_CLEAN, false, AdapterNone, true),
  Case("model-invalid-subject", R_OK, C_OK, OBS_OK, PUB_OK, INSP_BADSUBJ, true, AdapterNone, true),
  Case("model-cancelled-observation", R_OK, C_OK, OBS_OK, PUB_OK, INSP_CANCELLED, true, AdapterNone, true),
  Case("model-request-invalid", R_BAD, C_OK, OBS_OK, PUB_OK, INSP_CLEAN, true, AdapterNone, true),
  Case("model-authority-lost-at-commit", R_OK, C_OK, OBS_OK, PUB_OK, INSP_CLEAN, true, AdapterFault(RAuthorityLostAtCommit), true),
  Case("model-stale-publication", R_OK, C_OK, OBS_OK, PUB_OK, INSP_CLEAN, true, AdapterFault(RPUbAuthorityStale), true)
]

method Main() {
  var i := 0;
  while i < |ROSTER| {
    var cs := ROSTER[i];
    var d := Decide(cs.r, cs.c, cs.o, cs.p, cs.i, cs.capacityOk, cs.adapter, cs.readbackOk);
    print "AA0529C1_MODEL|", cs.id, "|published=", PublishedText(d), "|reason=", ReasonOf(d), "\n";
    i := i + 1;
  }
}
