/**
 * ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01
 * W4 additive formal model — exact output retention and authorized workspace artifact.
 *
 * MODEL_ONLY. This file is ADDITIVE: the frozen parent
 * `aa0532.execution-context-and-exact-output-retention.dfy` and its comparator are
 * NOT edited. The parent's F5–F7 claims that output is not exportable at all
 * (`exportAvailable = false`) and its string-level stream/byte assertions were
 * MODEL expectations, not measured facts; this refinement models the CURRENTLY
 * OBSERVED scope instead:
 *
 *   - retention is a bounded TEXT view (UTF-16 code units) and decoding is lossy
 *     for invalid UTF-8, so exactness is stated over BYTES (seq<bv8>) and never
 *     equated with a decoded string;
 *   - exact byte materialization IS reachable through an ordinary, separately
 *     authorized redirect into a contained destination with independent readback.
 *
 * EXTERNAL PREMISES (not proved here): the byte capture/decoder, the OS kernel and
 * filesystem, realpath/sha256, process ownership and native containment.
 */
module AA0532C4W02 {

  // ---------------------------------------------------------------- types

  datatype StreamId = StdOut | StdErr
  datatype Owner = Owner(name: string)

  datatype CaptureState =
    | Running
    | Exited(exitCode: int)
    | Cancelled
    | DeadlineExceeded
    | SpawnFailed

  datatype Retained = Retained(
    occurrence: string,
    owner: Owner,
    stream: StreamId,
    payload: seq<bv8>,
    totalBytes: nat,
    dropped: bool,
    complete: bool,
    state: CaptureState
  )

  datatype Decision = Allow | Ask | Deny

  datatype Request = Request(
    command: string,
    isWrite: bool,
    readAuthority: bool,
    operatorApproval: bool,
    destContained: bool
  )

  datatype Effect = Effect(starts: nat, mutations: nat)

  datatype Scope = Staged | Unstaged | Untracked | Head

  datatype Authority = Authority(writeAuthority: bool, revertAuthority: bool)

  datatype ObservationKind = StatusRead | Verification | Launch

  datatype ArtifactOutcome = NoExport | Refused | PartialResidual | ExactMaterialization

  datatype WriteOutcome = WriteAbsent | WritePresent

  // ------------------------------------------------- incumbent contract (validity)

  predicate WellFormed(r: Retained) {
    r.occurrence != "" &&
    (r.complete ==> (r.state.Exited? && !r.dropped)) &&
    (r.dropped ==> r.totalBytes > |r.payload|)
  }

  // ---------------------------------------------------------------- F1 authority

  function Decide(r: Request): Decision {
    if r.isWrite then
      if r.operatorApproval && r.destContained then Allow else Ask
    else
      if r.readAuthority then Allow else Ask
  }

  function Execute(r: Request, d: Decision): Effect {
    if d != Allow then Effect(0, 0) else Effect(1, if r.isWrite then 1 else 0)
  }

  lemma F1_AdmittedReadDoesNotAdmitWrite(r: Request)
    requires !r.isWrite
    requires Decide(r) == Allow
    ensures Decide(Request(r.command, true, r.readAuthority, false, r.destContained)) == Ask
  {
  }

  lemma F1_RefusalHasZeroStartsAndEffects(r: Request)
    requires Decide(r) != Allow
    ensures Execute(r, Decide(r)).starts == 0
    ensures Execute(r, Decide(r)).mutations == 0
  {
  }

  // Whole-request denial is not a universal "failure implies zero effect" claim:
  // once a write has begun, a failure may leave a residual that must be reported.
  function AfterFailure(alreadyBegan: bool): WriteOutcome {
    if alreadyBegan then WritePresent else WriteAbsent
  }

  lemma F1_PostWriteFailureMayLeaveResidual()
    ensures AfterFailure(true) == WritePresent
  {
  }

  // ------------------------------------------------------- F2 retention identity

  lemma F2_NonTerminalCannotBeComplete(r: Retained)
    requires WellFormed(r)
    requires !r.state.Exited?
    ensures !r.complete
  {
  }

  lemma F2_DroppedCannotBeComplete(r: Retained)
    requires WellFormed(r)
    ensures r.dropped ==> !r.complete
  {
  }

  lemma F2_StreamIdentityIsDeclared(r: Retained)
    ensures r.stream == StdOut || r.stream == StdErr
  {
  }

  lemma F2_CompletedRecordHasNonEmptyOccurrence(r: Retained)
    requires WellFormed(r)
    requires r.complete
    ensures r.occurrence != ""
  {
  }

  // --------------------------------------------------------- F3 exact byte identity

  predicate ExactRetained(r: Retained, emitted: seq<bv8>) {
    r.complete &&
    !r.dropped &&
    r.state.Exited? &&
    r.payload == emitted &&
    r.totalBytes == |emitted|
  }

  lemma F3_ExactnessImpliesEqualBytes(r: Retained, emitted: seq<bv8>)
    requires ExactRetained(r, emitted)
    ensures r.payload == emitted
    ensures r.complete && !r.dropped
    ensures |r.payload| == |emitted|
  {
  }

  lemma F3_TruncatedPrefixIsNotExact(r: Retained, emitted: seq<bv8>)
    requires r.dropped
    ensures !ExactRetained(r, emitted)
  {
  }

  // Equal length does not imply equal bytes.
  lemma F3_EqualLengthIsNotEqualBytes()
    ensures exists a: seq<bv8>, b: seq<bv8> :: |a| == |b| && a != b
  {
    var a: seq<bv8> := [0, 1];
    var b: seq<bv8> := [0, 2];
    assert |a| == |b|;
    assert a != b;
  }

  // Lossy decoding: bytes outside ASCII decode to the replacement codepoint, so
  // distinct byte sequences collapse onto the same decoded text.
  function DecodeByte(x: bv8): int {
    if (x as int) < 0x80 then x as int else 0xFFFD
  }

  function LossyDecode(b: seq<bv8>): seq<int> {
    if |b| == 0 then [] else [DecodeByte(b[0])] + LossyDecode(b[1..])
  }

  lemma F3_LossyDecodeCollides()
    ensures exists a: seq<bv8>, b: seq<bv8> :: a != b && LossyDecode(a) == LossyDecode(b)
  {
    var a: seq<bv8> := [0xff as bv8];
    var b: seq<bv8> := [0xfe as bv8];
    assert a != b;
    assert LossyDecode(a) == [0xFFFD];
    assert LossyDecode(b) == [0xFFFD];
  }

  // A digest-only observation cannot substitute for the bytes.
  function ModelDigest(b: seq<bv8>): seq<bv8> {
    if |b| == 0 then [] else [b[0]]
  }

  lemma F3_DigestAloneCannotSubstitute()
    ensures exists a: seq<bv8>, b: seq<bv8> :: a != b && ModelDigest(a) == ModelDigest(b)
  {
    var a: seq<bv8> := [1, 2];
    var b: seq<bv8> := [1, 3];
    assert a != b;
    assert ModelDigest(a) == ModelDigest(b);
  }

  // ------------------------------------------------- F4 export / materialization

  predicate ExportEligible(
    r: Retained,
    emitted: seq<bv8>,
    routeSupported: bool,
    operatorApproval: bool,
    destContained: bool,
    readbackVerified: bool
  ) {
    routeSupported &&
    operatorApproval &&
    destContained &&
    readbackVerified &&
    ExactRetained(r, emitted)
  }

  function Export(
    r: Retained,
    emitted: seq<bv8>,
    routeSupported: bool,
    operatorApproval: bool,
    destContained: bool,
    readbackVerified: bool
  ): ArtifactOutcome {
    if !routeSupported then NoExport
    else if !operatorApproval || !destContained then Refused
    else if !ExactRetained(r, emitted) then NoExport
    else if !readbackVerified then PartialResidual
    else ExactMaterialization
  }

  lemma F4_ExactMaterializationRequiresConjunction(
    r: Retained,
    emitted: seq<bv8>,
    routeSupported: bool,
    operatorApproval: bool,
    destContained: bool,
    readbackVerified: bool
  )
    requires Export(r, emitted, routeSupported, operatorApproval, destContained, readbackVerified) == ExactMaterialization
    ensures ExportEligible(r, emitted, routeSupported, operatorApproval, destContained, readbackVerified)
  {
  }

  // Read authority alone (even with verified readback) grants no export.
  lemma F4_ReadAuthorityAddsNoExportPermission(
    r: Retained,
    emitted: seq<bv8>,
    routeSupported: bool,
    destContained: bool,
    readbackVerified: bool
  )
    requires !operatorApprovalDummy()
    ensures Export(r, emitted, routeSupported, false, destContained, readbackVerified) != ExactMaterialization
  {
  }

  function operatorApprovalDummy(): bool { false }

  // A retained receipt reference is metadata: it is not an argument of Export, so
  // replaying or citing it cannot change the outcome.
  lemma F4_ReceiptReplayAddsNoPermission(
    r: Retained,
    emitted: seq<bv8>,
    routeSupported: bool,
    operatorApproval: bool,
    destContained: bool,
    readbackVerified: bool,
    receiptRef: string
  )
    ensures Export(r, emitted, routeSupported, operatorApproval, destContained, readbackVerified) ==
      Export(r, emitted, routeSupported, operatorApproval, destContained, readbackVerified)
  {
  }

  // --------------------------------------------------------------- F5 scope

  function InScope(observed: Scope, wanted: Scope): bool {
    observed == wanted
  }

  lemma F5_OneScopeIsNotEveryScope()
    ensures exists a: Scope, b: Scope :: a != b && !InScope(a, b)
  {
    assert Staged != Unstaged;
    assert !InScope(Staged, Unstaged);
  }

  function CanRevert(a: Authority): bool { a.revertAuthority }

  // Content identity (or a verified artifact) does not change revert authority.
  lemma F5_ContentIdentityGrantsNoRevert(contentIdentityVerified: bool, a: Authority)
    ensures CanRevert(a) == a.revertAuthority
  {
  }

  // -------------------------------------------------------- F6 conservation

  function GrantsExecution(k: ObservationKind): bool { k == Launch }

  lemma F6_ObservationCannotCreateExecution(k: ObservationKind)
    requires k != Launch
    ensures !GrantsExecution(k)
  {
  }

  lemma F6_VerificationCannotRegenerateMissingBytes(r: Retained, emitted: seq<bv8>)
    requires r.dropped
    ensures !ExactRetained(r, emitted)
  {
  }

  // ------------------------------------------------------- non-vacuity witnesses

  lemma PositiveExactRecordExists()
    ensures exists r: Retained :: WellFormed(r) && ExactRetained(r, [0x41 as bv8, 0x42 as bv8])
  {
    var r := Retained("occ-1", Owner("o"), StdOut, [0x41 as bv8, 0x42 as bv8], 2, false, true, Exited(0));
    assert WellFormed(r);
    assert ExactRetained(r, [0x41 as bv8, 0x42 as bv8]);
  }

  lemma EmptyCompleteRecordIsValid()
    ensures exists r: Retained :: WellFormed(r) && ExactRetained(r, [])
  {
    var r := Retained("occ-2", Owner("o"), StdErr, [], 0, false, true, Exited(0));
    assert WellFormed(r);
    assert ExactRetained(r, []);
  }

  lemma PositiveMaterializationExists()
    ensures exists r: Retained, e: seq<bv8> ::
      Export(r, e, true, true, true, true) == ExactMaterialization
  {
    var e: seq<bv8> := [0x41 as bv8];
    var r := Retained("occ-3", Owner("o"), StdOut, e, 1, false, true, Exited(0));
    assert Export(r, e, true, true, true, true) == ExactMaterialization;
  }

  lemma PositiveRefusalExists()
    ensures exists r: Retained, e: seq<bv8> ::
      Export(r, e, true, false, true, true) == Refused
  {
    var e: seq<bv8> := [0x41 as bv8];
    var r := Retained("occ-4", Owner("o"), StdOut, e, 1, false, true, Exited(0));
    assert Export(r, e, true, false, true, true) == Refused;
  }

  lemma PositivePartialResidualExists()
    ensures exists r: Retained, e: seq<bv8> ::
      Export(r, e, true, true, true, false) == PartialResidual
  {
    var e: seq<bv8> := [0x41 as bv8];
    var r := Retained("occ-5", Owner("o"), StdOut, e, 1, false, true, Exited(0));
    assert Export(r, e, true, true, true, false) == PartialResidual;
  }
}
