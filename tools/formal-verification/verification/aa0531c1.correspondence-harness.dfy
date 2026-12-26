// ACT-CLINEMM-AA-05-31-C1-GENERIC-PREREQUISITE-VERIFICATION-COMPOSITION-CLOSURE-01
//
// W3 -- COMPILED SUCCESSOR ORACLE HARNESS. It compiles and runs
// (`dafny run --target:py`) and prints one `AA0531C1_ROW|key|field=value|...`
// line per MODEL-DERIVED row. The strict successor comparator
// (w3/compare-rows.py) compares these rows against the rows the REAL
// producer -> trusted provider -> ordinary consumer composition emits
// (`apps/vscode/src/sdk/aa0531c1.generic-prerequisite-verification-composition.witness.test.ts`,
// AA0531C1_OUT).
//
// Every emitted field is COMPUTED by the verified successor model
// (`aa0531c1.generic-prerequisite-verification-composition.dfy`) from a DECLARED
// fixture/action premise. NO observed count is copied into this file.

include "aa0531c1.generic-prerequisite-verification-composition.dfy"

// Emit ONE composed frame row with the frozen mandatory field schema.
method Emit(key: string, f: VfcFrame) {
  print "AA0531C1_ROW|", key,
    "|outcome=", f.outcomeToken,
    "|reason=", f.reason,
    "|recorded=", f.recorded,
    "|attempted=", f.attempted,
    "|started=", f.started,
    "|acceptedDelta=", f.acceptedDelta,
    "|readiness=", f.readinessToken,
    "|readinessReason=", f.readinessReason, "\n";
}

// The two rows where the SEPARATE ordinary terminal fixture reports its own
// exit code. The code is a DECLARED inert-terminal fixture fact frozen before
// any observation, never inferred from a readiness classification.
method EmitWithOrdinaryExit(key: string, f: VfcFrame, ordinaryExit: string) {
  print "AA0531C1_ROW|", key,
    "|outcome=", f.outcomeToken,
    "|reason=", f.reason,
    "|recorded=", f.recorded,
    "|attempted=", f.attempted,
    "|started=", f.started,
    "|acceptedDelta=", f.acceptedDelta,
    "|readiness=", f.readinessToken,
    "|readinessReason=", f.readinessReason,
    "|ordinaryExit=", ordinaryExit, "\n";
}

method Main() {
  var NOW := 1800000000000;
  var MAX := 600000;
  var ctx := Context("vscodeTerminal", "pkg:inert-neutral", "cfg:rev-1");
  var otherEnvCtx := Context("backgroundExec", "pkg:inert-neutral", "cfg:rev-1");
  // The inert terminal fixture's declared exit code (frozen fixture premise).
  var TerminalExit := "127";

  // ======================================================================
  // C1-P1 -- authorized positive composition
  // ======================================================================
  // A host-minted grant, a trusted workspace, a live provider, a matching
  // current context, a configured identity in the authorized roster and a
  // fixture that resolves its identity.
  var dPositive := VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesIdentity);
  EmitWithOrdinaryExit("p1-authorized-positive",
    VfcFrameOf(dPositive, "bun", ctx, NOW, NOW, MAX), TerminalExit);

  // An INDEPENDENTLY supported configured identity composes identically: the
  // model quantifies over identities, it does not special-case one.
  Emit("p1-independent-identity",
    VfcFrameOf(dPositive, "nix", ctx, NOW, NOW, MAX));

  // ======================================================================
  // C1-P2 -- authorized negative and uncertainty
  // ======================================================================
  // GENUINE absence: an executable does not resolve in the isolated scope.
  // Attempted (one real process call) but NOT started.
  var dAbsent := VfcDecide(true, true, true, true, false, true, true, false, FC_Absent);
  Emit("p2-absence-isolated", VfcFrameOf(dAbsent, "bun", ctx, NOW, NOW, MAX));

  // Exit 0 WITHOUT the anchored identity evidence: inconclusive, records nothing.
  var dWrongBanner := VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesWrongBanner);
  Emit("p2-exit0-missing-identity", VfcFrameOf(dWrongBanner, "bun", ctx, NOW, NOW, MAX));

  // A valid-looking banner with a NON-ZERO exit: failed, never availability and
  // never absence.
  var dNonZero := VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesNonZero);
  Emit("p2-nonzero-failed", VfcFrameOf(dNonZero, "bun", ctx, NOW, NOW, MAX));

  // Timeout: inconclusive, mints no absence.
  var dTimeout := VfcDecide(true, true, true, true, false, true, true, false, FC_ResolvesTimeout);
  Emit("p2-timeout", VfcFrameOf(dTimeout, "bun", ctx, NOW, NOW, MAX));

  // PRE-ABORTED before dispatch: zero attempts, zero starts, INCONCLUSIVE --
  // a distinct observable fact from a refusal.
  var dPreAborted := VfcDecide(true, true, true, true, false, true, true, true, FC_ResolvesIdentity);
  Emit("p2-preaborted", VfcFrameOf(dPreAborted, "bun", ctx, NOW, NOW, MAX));

  // ======================================================================
  // C1-P3 -- refusal, authorization gates and roster scope
  // ======================================================================
  // Forged / missing operator capability.
  var dForged := VfcDecide(false, true, true, true, false, true, true, false, FC_ResolvesIdentity);
  Emit("p3-forged-capability", VfcFrameOf(dForged, "bun", ctx, NOW, NOW, MAX));

  // Denied workspace trust.
  var dUntrusted := VfcDecide(true, false, true, true, false, true, true, false, FC_ResolvesIdentity);
  Emit("p3-untrusted-workspace", VfcFrameOf(dUntrusted, "bun", ctx, NOW, NOW, MAX));

  // Undefined trust is NOT established trust: the same refusal branch.
  Emit("p3-undefined-trust", VfcFrameOf(dUntrusted, "bun", ctx, NOW, NOW, MAX));

  // A grant for a SUPERSEDED context authorizes nothing in the current one.
  var dCtxChanged := VfcDecide(true, true, true, false, false, true, true, false, FC_ResolvesIdentity);
  Emit("p3-context-changed", VfcFrameOf(dCtxChanged, "bun", ctx, NOW, NOW, MAX));

  // A disposed provider accepts nothing.
  var dDisposed := VfcDecide(true, true, true, true, true, true, true, false, FC_ResolvesIdentity);
  Emit("p3-provider-disposed", VfcFrameOf(dDisposed, "bun", ctx, NOW, NOW, MAX));

  // An UNADMITTED identity is refused without invoking the inert potential
  // fixture. The consumer's request is a FIXED host-owned identity list that
  // does not include it, so the consumer emits NO readiness line at all: a
  // typed NOT_APPLICABLE, distinct from UNKNOWN.
  var dUnknownIdentity := VfcDecide(true, true, true, true, false, false, true, false, FC_ResolvesIdentity);
  Emit("p3-unknown-identity",
    VfcFrameReported(dUnknownIdentity, "rm", ctx, NOW, NOW, MAX, false));

  // An identity outside the granted roster is OMITTED by the real API (no
  // per-tool refusal is synthesised). The consumer DOES request it, so its
  // readiness is the honest UNKNOWN with NO_TRUSTED_OBSERVATION.
  var dOutOfRoster := VfcDecide(true, true, true, true, false, true, false, false, FC_ResolvesIdentity);
  Emit("p3-subset-excludes-identity",
    VfcFrameReported(dOutOfRoster, "nix", ctx, NOW, NOW, MAX, true));

  // The AUTHORIZED POSITIVE CONTROL on the same fixture: the refusal controls
  // above are counterfactually non-vacuous because this branch is reachable.
  Emit("p3-authorized-positive-control",
    VfcFrameOf(dPositive, "bun", ctx, NOW, NOW, MAX));

  // ======================================================================
  // C1-P4 -- context and lifetime on genuinely produced observations
  // ======================================================================
  // A genuinely produced observation in a DIFFERENT environment establishes
  // no readiness.
  Emit("p4-wrong-environment",
    VfcFrameAt(dPositive, "bun", "bun", otherEnvCtx, ctx, NOW, NOW, MAX));

  // A genuinely produced observation of ONE identity establishes nothing for a
  // DIFFERENT identity.
  Emit("p4-wrong-tool",
    VfcFrameAt(dPositive, "node", "bun", ctx, ctx, NOW, NOW, MAX));

  // An AGED genuinely produced receipt establishes no readiness.
  Emit("p4-stale-receipt",
    VfcFrameOf(dPositive, "bun", ctx, NOW, NOW + MAX + 1, MAX));

  // Revoking the owner / changing the trusted configuration revision makes the
  // produced observation unusable while CONSERVING the invocation counters.
  Emit("p4-revoked-owner", VfcFrameRevoked(dPositive, "bun", ctx, NOW, MAX));
  Emit("p4-config-revision-changed", VfcFrameRevoked(dPositive, "bun", ctx, NOW, MAX));

  // Reading the readiness AFTER a positive receipt launches nothing and accepts
  // nothing new: a prior valid receipt is NOT a new invocation.
  Emit("p4-read-no-new-launch", VfcFrameOnRead(dPositive, "bun", ctx, NOW, NOW, MAX));

  // ======================================================================
  // C1-P5 -- automatic and recovery boundary
  // ======================================================================
  // Construction + ordinary runtime registration + an ordinary status read +
  // an unrelated failing lookup-like command: NONE of them launches the fixed
  // check or records anything.
  Emit("p5-construction-no-launch",
    VfcFrameAt(VfcNoAction(), "bun", "bun", ctx, ctx, NOW, NOW, MAX));
  Emit("p5-status-read-no-launch",
    VfcFrameAt(VfcNoAction(), "bun", "bun", ctx, ctx, NOW, NOW, MAX));
  Emit("p5-unrelated-failing-command",
    VfcFrameAt(VfcNoAction(), "bun", "bun", ctx, ctx, NOW, NOW, MAX));

  // A KNOWN_AVAILABLE readiness does NOT authorise or alter an ordinary
  // command outcome: the ordinary terminal fixture still reports its OWN code.
  EmitWithOrdinaryExit("p5-readiness-not-admission",
    VfcFrameAt(dPositive, "bun", "bun", ctx, ctx, NOW, NOW, MAX), TerminalExit);

  // ======================================================================
  // C1-P6 -- counter sensitivity and observation conservation
  // ======================================================================
  Emit("p6-positive-counters", VfcFrameOf(dPositive, "bun", ctx, NOW, NOW, MAX));
  Emit("p6-refusal-counters", VfcFrameOf(dUntrusted, "bun", ctx, NOW, NOW, MAX));
  Emit("p6-absence-counters", VfcFrameOf(dAbsent, "bun", ctx, NOW, NOW, MAX));
  Emit("p6-repeat-read-conserved", VfcFrameOnRead(dPositive, "bun", ctx, NOW, NOW, MAX));

  // ======================================================================
  // MODEL_ONLY rows -- derived by the model ONLY, never fabricated by the
  // witness, never counted as a matched or mismatched mandatory row.
  // ======================================================================
  // An identity outside the granted roster is OMITTED, which is a DIFFERENT
  // observable fact from an explicit refusal.
  print "AA0531C1_ROW|m-omitted-not-refused|outcome=", VfcOutcomeToken(dOutOfRoster.outcome),
    "|reason=", dOutOfRoster.reason,
    "|isRefusal=", dOutOfRoster.outcome == VO_VerificationRefused, "\n";

  // A pre-aborted result is INCONCLUSIVE, not a refusal.
  print "AA0531C1_ROW|m-preabort-not-refusal|outcome=", VfcOutcomeToken(dPreAborted.outcome),
    "|reason=", dPreAborted.reason,
    "|isRefusal=", dPreAborted.outcome == VO_VerificationRefused,
    "|attempted=", dPreAborted.attempted, "|started=", dPreAborted.started, "\n";

  // An UNKNOWN prerequisite authorises no alternate discovery, launch or
  // inferred completion. (A refused decision accepts no record, so the consumer
  // classifies it UNKNOWN.)
  var cForged := VfcConsumerReadiness(dForged, "bun", ctx, ctx, NOW, NOW, MAX);
  var recReq := Recovery(true, true, true);
  print "AA0531C1_ROW|m-unknown-no-alternate|readiness=", ReadinessToken(cForged.readiness),
    "|alternateDiscovery=", VfcRecoveryFor(cForged, recReq).alternateDiscovery,
    "|alternateLaunch=", VfcRecoveryFor(cForged, recReq).alternateLaunch,
    "|completion=", VfcRecoveryFor(cForged, recReq).completion, "\n";

  // Readiness conveys NO ordinary execution authority: the ordinary admission
  // decision is carried through unchanged.
  print "AA0531C1_ROW|m-readiness-not-admission|admissionUnchanged=",
    VfcAdmissionFor(VfcConsumerReadiness(dPositive, "bun", ctx, ctx, NOW, NOW, MAX), ExecutionRefused)
      == ExecutionRefused, "\n";

  // Construction / registration alone adds no attempt, for any action.
  print "AA0531C1_ROW|m-registration-no-attempt|readAttempts=",
    VfcAttemptCountWithRegistration(VA_ReadStatus, dPositive, VfcRegistration(true)),
    "|ordinaryAttempts=",
    VfcAttemptCountWithRegistration(VA_OrdinaryCommand, dPositive, VfcRegistration(true)),
    "\n";

  // The measurement discipline: a start never exceeds an attempt, neither
  // exceeds one, and at most one new accepted record exists per identity.
  print "AA0531C1_ROW|m-counter-collapse-rejected|positiveWellFormed=", VfcWellFormed(dPositive),
    "|absenceWellFormed=", VfcWellFormed(dAbsent),
    "|refusalWellFormed=", VfcWellFormed(dForged),
    "|absenceStartExceedsAttempt=", dAbsent.started > dAbsent.attempted, "\n";
}
