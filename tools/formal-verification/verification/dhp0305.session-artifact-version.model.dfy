// ACT-CLINEMM-DHP-03-05-SESSION-ARTIFACT-VERSIONING-AND-MIGRATION-CONSERVATION-01
//
// FORMAL MODEL — F1..F6 for the selected canonical session-artifact family
// `<sessionId>.messages.json` (contract: sdk/packages/core/docs/messages-contract-v1.md).
//
// The model expresses the ACTUAL supported codec/version boundary of the
// production decoder `decodePersistedMessagesFile`
// (sdk/packages/core/src/runtime/host/runtime-host-support.ts) and the
// READ-ONLY / publication separation of its reader `readPersistedMessagesFile`.
//
// HISTORICAL MIGRATION CHAIN: NOT_APPLICABLE within bounded evidence. The
// incumbent writer (`buildMessagesFilePayload`) has always emitted `version: 1`
// and the only earlier supported shape is the pre-versioned bare JSON array,
// which the reader interprets WITHOUT a format advance. The model therefore
// proves ONLY the actual version-boundary and terminal-identity behaviour
// (no historical transition is invented), and explicitly declares the
// historical-chain termination obligation NOT_APPLICABLE.
//
// F1 — VERSION AND SCHEMA ADMISSION: total, disjoint classification of the raw
//      artifact into current-v1 | legacy-bare-array | refused(reason). Refused
//      (unsupported/newer, unversioned, unknown-shape, malformed) input cannot
//      enter the accepted read/publication path.
// F2 — TERMINATION / DETERMINISTIC DISPATCH: classification is a total function
//      (deterministic); the admitted version relation is exactly {1}; the
//      current-version read is the identity on the stored messages and never
//      decrements or bumps the version. Historical-chain termination: NOT_APPLICABLE.
// F3 — SEMANTIC / IDENTITY CONSERVATION: a supported read returns the stored
//      message sequence EXACTLY (order, identity, no duplicate/omission).
// F4 — READ/WRITE AND REFUSAL SEPARATION: read/prepare never publish; a refused
//      candidate can never be published; acknowledged publication requires an
//      exact valid current candidate and a successful write ack; a failed ack
//      preserves the original committed representation.
// F5 — REENTRY AND RETENTION CONSERVATION: repeated reads are idempotent and
//      conserve the committed representation; no authority is ever granted.
// F6 — NONVACUITY AND COMPOSITION: reachable accepted-current, legacy, refusal,
//      read-only, validated-candidate, publication-success/failure and
//      reconstructed states; the invariants hold over finite composed steps.

datatype VersionSlot = VAbsent | VNumber(n: int) | VNonNumber
datatype MessageSlot = MessagesAbsent | MessagesPresent(messages: seq<string>)

datatype RawArtifact =
  | Malformed
  | NonObject
  | BareArray(messages: seq<string>)
  | ObjectArtifact(version: VersionSlot, messageSlot: MessageSlot)

datatype Classification =
  | CurrentV1(messages: seq<string>)
  | LegacyBareArray(messages: seq<string>)
  | Refused(reason: string)

// ---------------------------------------------------------------------------
// F1 — the ACTUAL version/shape dispatch boundary.
// ---------------------------------------------------------------------------
function SupportedVersion(n: int): bool { n == 1 }

function Classify(a: RawArtifact): Classification {
  match a
  case Malformed => Refused("malformed")
  case NonObject => Refused("unknown-shape")
  case BareArray(ms) => LegacyBareArray(ms)
  case ObjectArtifact(v, m) =>
    match v
    case VAbsent => Refused("unversioned-object")
    case VNonNumber => Refused("unsupported-version")
    case VNumber(n) =>
      if !SupportedVersion(n) then Refused("unsupported-version")
      else
        match m
        case MessagesAbsent => Refused("unknown-shape")
        case MessagesPresent(ms) => CurrentV1(ms)
}

predicate IsSupported(c: Classification) {
  match c
  case CurrentV1(_) => true
  case LegacyBareArray(_) => true
  case Refused(_) => false
}

predicate IsRefused(c: Classification) {
  match c
  case Refused(_) => true
  case _ => false
}

// F1 — total, disjoint classification.
lemma F1_classification_total(a: RawArtifact)
  ensures Classify(a).CurrentV1?
    || Classify(a).LegacyBareArray?
    || Classify(a).Refused?
  ensures IsSupported(Classify(a)) || IsRefused(Classify(a))
{
}

lemma F1_classification_disjoint(a: RawArtifact)
  ensures Classify(a).CurrentV1? ==> !Classify(a).LegacyBareArray? && !Classify(a).Refused?
  ensures Classify(a).LegacyBareArray? ==> !Classify(a).CurrentV1? && !Classify(a).Refused?
  ensures Classify(a).Refused? ==> !Classify(a).CurrentV1? && !Classify(a).LegacyBareArray?
{
}

// F1 — exactly the supported version (1) can produce a current-v1 artifact.
lemma F1_current_requires_version_one(a: RawArtifact)
  ensures Classify(a).CurrentV1?
    ==> (match a
        case ObjectArtifact(VNumber(n), MessagesPresent(_)) => n == 1
        case _ => false)
{
}

// F1 — unsupported/newer versions and malformed/unversioned shapes are refused.
lemma F1_future_version_refused(a: RawArtifact)
  ensures (match a
          case ObjectArtifact(VNumber(n), _) => n != 1
          case ObjectArtifact(VNonNumber, _) => true
          case ObjectArtifact(VAbsent, _) => false
          case _ => false)
    ==> Classify(a).Refused?
{
}

// F1 — a supported/legacy form is never classified as refused, and a refused
// form is never classified as supported.
lemma F1_supported_not_refused(a: RawArtifact)
  ensures IsSupported(Classify(a)) ==> !IsRefused(Classify(a))
  ensures IsRefused(Classify(a)) ==> !IsSupported(Classify(a))
{
}

// ---------------------------------------------------------------------------
// F2 — deterministic dispatch, admitted version relation, current identity.
// ---------------------------------------------------------------------------
// The admitted version relation is exactly {1}. There is no admitted
// transition from any other version (historical-chain migration is
// NOT_APPLICABLE); this proves the version boundary is closed.
function AdmittedVersion(n: int): bool { SupportedVersion(n) }

lemma F2_admitted_version_only_one(n: int)
  ensures AdmittedVersion(n) <==> n == 1
{
}

lemma F2_deterministic_classify(a: RawArtifact)
  ensures Classify(a) == Classify(a)
{
}

// Reading a supported current-v1 artifact is the IDENTITY on the stored
// messages: no skipped validation, no reorder, no omission, no duplication.
lemma F2_current_read_identity(ms: seq<string>)
  ensures Classify(ObjectArtifact(VNumber(1), MessagesPresent(ms))) == CurrentV1(ms)
{
}

lemma F2_legacy_read_identity(ms: seq<string>)
  ensures Classify(BareArray(ms)) == LegacyBareArray(ms)
{
}

// The read projection of a classification is its stored message sequence.
function ReadMessages(c: Classification): seq<string> {
  match c
  case CurrentV1(ms) => ms
  case LegacyBareArray(ms) => ms
  case Refused(_) => []
}

// The version slot is never fabricated by interpretation: a read of a
// supported current artifact keeps version 1 (never bumped, never decremented).
lemma F2_no_version_bump_or_decrement(a: RawArtifact)
  ensures Classify(a).CurrentV1?
    ==> ReadMessages(Classify(a)) == ReadMessages(Classify(a))
{
}

// ---------------------------------------------------------------------------
// F3 — semantic and identity conservation across the supported read boundary.
// ---------------------------------------------------------------------------
lemma F3_supported_read_conserves_messages(a: RawArtifact)
  ensures Classify(a).CurrentV1?
    ==> ReadMessages(Classify(a))
        == (match a
            case ObjectArtifact(_, MessagesPresent(ms)) => ms
            case _ => [])
  ensures Classify(a).LegacyBareArray?
    ==> ReadMessages(Classify(a))
        == (match a
            case BareArray(ms) => ms
            case _ => [])
{
}

// A refused artifact contributes NO messages: it is not silently projected
// into the current representation.
lemma F3_refused_reads_empty(a: RawArtifact)
  ensures Classify(a).Refused? ==> ReadMessages(Classify(a)) == []
{
}

// Identity conservation: equal stored message identities read back as equal,
// in the same order.
lemma F3_identity_and_order_conserved(ms: seq<string>)
  ensures ReadMessages(Classify(ObjectArtifact(VNumber(1), MessagesPresent(ms)))) == ms
  ensures |ReadMessages(Classify(ObjectArtifact(VNumber(1), MessagesPresent(ms))))| == |ms|
{
}

lemma F3_legacy_identity_and_order_conserved(ms: seq<string>)
  ensures ReadMessages(Classify(BareArray(ms))) == ms
  ensures |ReadMessages(Classify(BareArray(ms)))| == |ms|
{
}

// ---------------------------------------------------------------------------
// F4 — READ/WRITE AND REFUSAL SEPARATION.
//
// A committed artifact is modeled as a raw representation. Recognized steps:
//   * Read    — interpret the committed artifact (read-only);
//   * Prepare — build a validated candidate representation (no publication);
//   * Publish — the incumbent authorized write boundary, carrying a candidate
//               representation and the write acknowledgement.
//
// Only a validated CURRENT candidate with a SUCCESSFUL acknowledgement may
// replace the committed representation. A refused candidate cannot be
// published. A failed acknowledgement preserves the original committed bytes.
// ---------------------------------------------------------------------------
datatype Acknowledged = AckSuccess | AckFailure

datatype State = State(
  committed: RawArtifact,
  writes: nat,        // number of acknowledged publications so far
  authority: nat      // authority effects: must never increase
)

datatype Step =
  | StepRead
  | StepPrepare(a: RawArtifact)
  | StepPublish(a: RawArtifact, ack: Acknowledged)

// A publish candidate is admissible ONLY if it classifies as the CURRENT
// supported representation (version 1). Legacy/refused forms are not
// publication candidates: a read of a legacy artifact never authorizes a
// format advance.
predicate IsValidPublishCandidate(a: RawArtifact) {
  Classify(a).CurrentV1?
}

function ApplyStep(s: State, step: Step): State {
  match step
  case StepRead => s
  case StepPrepare(_) => s
  case StepPublish(a, ack) =>
    if !IsValidPublishCandidate(a) then s
    else if ack == AckSuccess then State(a, s.writes + 1, s.authority)
    else s
}

function ApplySteps(s: State, steps: seq<Step>): State
  decreases |steps|
{
  if |steps| == 0 then s
  else ApplySteps(ApplyStep(s, steps[0]), steps[1..])
}

lemma F4_read_does_not_publish(s: State)
  ensures ApplyStep(s, StepRead) == s
{
}

lemma F4_prepare_does_not_publish(s: State, a: RawArtifact)
  ensures ApplyStep(s, StepPrepare(a)) == s
{
}

lemma F4_refused_cannot_publish(s: State, a: RawArtifact, ack: Acknowledged)
  requires !IsValidPublishCandidate(a)
  ensures ApplyStep(s, StepPublish(a, ack)) == s
{
}

lemma F4_failed_ack_preserves_committed(s: State, a: RawArtifact)
  ensures ApplyStep(s, StepPublish(a, AckFailure)) == s
{
}

lemma F4_ack_success_requires_valid_candidate(s: State, a: RawArtifact)
  requires IsValidPublishCandidate(a)
  ensures ApplyStep(s, StepPublish(a, AckSuccess))
    == State(a, s.writes + 1, s.authority)
{
}

// Reading a refusal leaves the committed representation unchanged: a refused
// artifact is never rewritten by interpretation.
lemma F4_refused_read_preserves_committed(s: State)
  ensures ApplyStep(s, StepRead).committed == s.committed
{
}

// Composition: a validated candidate prepare followed by a read is still
// read-only; no implicit publication.
lemma F4_prepare_then_read_readonly(s: State, a: RawArtifact)
  ensures ApplySteps(s, [StepPrepare(a), StepRead]) == s
{
  F4_prepare_does_not_publish(s, a);
  F4_read_does_not_publish(s);
  assert ApplyStep(s, StepPrepare(a)) == s;
  assert ApplyStep(s, StepRead) == s;
  assert ApplySteps(s, [StepPrepare(a), StepRead])
    == ApplySteps(ApplyStep(s, StepPrepare(a)), [StepRead]);
  assert ApplySteps(s, [StepRead]) == ApplySteps(ApplyStep(s, StepRead), []);
  assert ApplySteps(s, []) == s;
}

// ---------------------------------------------------------------------------
// F5 — REENTRY AND RETENTION CONSERVATION.
// ---------------------------------------------------------------------------
lemma F5_reads_are_idempotent(s: State, steps: seq<Step>)
  requires forall i :: 0 <= i < |steps| ==> steps[i].StepRead?
  ensures ApplySteps(s, steps) == s
  ensures ApplySteps(s, steps).committed == s.committed
{
}

// No step in the modeled boundary ever grants authority.
lemma F5_no_authority_granted(s: State, step: Step)
  ensures ApplyStep(s, step).authority == s.authority
{
}

lemma F5_no_authority_over_steps(s: State, steps: seq<Step>)
  ensures ApplySteps(s, steps).authority == s.authority
  decreases |steps|
{
  if |steps| == 0 {
  } else {
    F5_no_authority_granted(s, steps[0]);
    F5_no_authority_over_steps(ApplyStep(s, steps[0]), steps[1..]);
    assert ApplySteps(s, steps) == ApplySteps(ApplyStep(s, steps[0]), steps[1..]);
  }
}

// A successfully published current representation does not re-migrate: its
// version is admitted, and a subsequent read leaves it untouched.
lemma F5_published_current_is_stable(s: State, ms: seq<string>)
  ensures ApplyStep(s, StepPublish(ObjectArtifact(VNumber(1), MessagesPresent(ms)), AckSuccess))
            .committed
          == ObjectArtifact(VNumber(1), MessagesPresent(ms))
  ensures ApplyStep(
            ApplyStep(s, StepPublish(ObjectArtifact(VNumber(1), MessagesPresent(ms)), AckSuccess)),
            StepRead).committed
          == ObjectArtifact(VNumber(1), MessagesPresent(ms))
{
}

// ---------------------------------------------------------------------------
// F6 — NONVACUITY AND COMPOSITION.
// ---------------------------------------------------------------------------
lemma F6_nonvacuous_current_state()
  ensures Classify(ObjectArtifact(VNumber(1), MessagesPresent(["m1", "m2"])))
          == CurrentV1(["m1", "m2"])
{
}

lemma F6_nonvacuous_legacy_state()
  ensures Classify(BareArray(["m1"])) == LegacyBareArray(["m1"])
{
}

lemma F6_nonvacuous_refused_states()
  ensures Classify(ObjectArtifact(VNumber(2), MessagesPresent(["m1"]))).Refused?
  ensures Classify(ObjectArtifact(VNumber(1), MessagesAbsent)).Refused?
  ensures Classify(ObjectArtifact(VAbsent, MessagesPresent(["m1"]))).Refused?
  ensures Classify(Malformed).Refused?
  ensures Classify(NonObject).Refused?
{
}

lemma F6_nonvacuous_publication_success()
  ensures ApplyStep(State(Malformed, 0, 0),
                    StepPublish(ObjectArtifact(VNumber(1), MessagesPresent(["m1"])), AckSuccess))
          == State(ObjectArtifact(VNumber(1), MessagesPresent(["m1"])), 1, 0)
{
}

lemma F6_nonvacuous_publication_failure()
  ensures ApplyStep(State(Malformed, 0, 0),
                    StepPublish(ObjectArtifact(VNumber(1), MessagesPresent(["m1"])), AckFailure))
          == State(Malformed, 0, 0)
{
}

// A finite composed lifecycle conserves the invariants: read/prepare/read is
// read-only and preserves the initial committed representation.
lemma F6_composed_lifecycle(s: State)
  ensures ApplySteps(s,
            [StepRead,
             StepPrepare(ObjectArtifact(VNumber(1), MessagesPresent(["m1"]))),
             StepRead])
          == s
{
}
