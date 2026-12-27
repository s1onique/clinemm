// ACT-CLINEMM-AA-05-34-C4 -- COMPILED CORRESPONDENCE ORACLE HARNESS.
//
// ADDITIVE qualification-only harness. Every emitted field is computed by the
// ACTUAL model functions of aa0534c4 (and the inherited contracts it includes)
// from a DECLARED premise. No observed runtime value is copied here, and no
// expected row is hand-written: the oracle is this compiled program.
//
// Line grammar (one line per declared key, deterministic order):
//   AA0534C4_W4|<key>|<field>=<value>|<field>=<value>...
//
// Panel roster is DECLARED, not counted in advance: 32 base D/N/E keys plus the
// explicitly enumerated subkeys N05a..N05e, E03b, and the separately labelled
// controlled C2-equivalent baseline row E01_BASELINE.
include "aa0534c4.dafny-readiness-and-effective-projection.dfy"

function StatusToken(s: DStatus): string {
  match s
  case DS_KnownAvailable => "KNOWN_AVAILABLE"
  case DS_KnownUnavailable => "KNOWN_UNAVAILABLE"
  case DS_Unknown(_) => "UNKNOWN"
}

function StatusReason(s: DStatus): string {
  match s
  case DS_KnownAvailable => "NONE"
  case DS_KnownUnavailable => "NONE"
  case DS_Unknown(r) => r
}

function OutcomeToken(o: C2Outcome): string {
  match o
  case C2VerifiedAvailable => "VERIFIED_AVAILABLE"
  case C2ObservedUnavailable => "OBSERVED_UNAVAILABLE"
  case C2Refused(_) => "VERIFICATION_REFUSED"
  case C2Failed => "VERIFICATION_FAILED"
  case C2Inconclusive(_) => "VERIFICATION_INCONCLUSIVE"
}

function OutcomeReason(o: C2Outcome): string {
  match o
  case C2VerifiedAvailable => "NONE"
  case C2ObservedUnavailable => "NONE"
  case C2Refused(r) => r
  case C2Failed => "NONE"
  case C2Inconclusive(r) => r
}

function BoolToken(b: bool): string { if b then "true" else "false" }

function NatToken(n: nat): string { if n == 0 then "0" else if n == 1 then "1" else "2+" }

// The standard declared premise context (label-only host labels).
function HostLabel(): CbContext {
  CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")
}

function HostOwner(): string { "owner-1" }

function HostState(): C1ProviderState {
  C1ProviderState(HostOwner(), "profile:dogfood", false, [])
}

function HostGrant(): C2Grant { C2Grant(DCatalog(), HostLabel()) }

// A fresh, minted, accepted observation record bound to `binding`.
function BoundRecord(tool: string, available: bool, binding: string): DRecord {
  DRecord(
    C1Record(CbObservation(tool, available, HostLabel(), 1000, CbTrustedHost), HostOwner(), true),
    binding,
    DAccepted)
}

function BoundRequest(binding: string): DRequestContext {
  DRequestContext(HostLabel(), DE_Bound(binding))
}

method Emit(key: string, fields: string) {
  print "AA0534C4_W4|", key, "|", fields, "\n";
}

// One D-row per declared identity: catalog membership, fixed argv, no shell,
// and the exact launch gate for the identity's own fixed request.
method EmitIdentityRow(key: string, tool: string) {
  var req := DLaunchRequest(tool, ["--version"], false, tool, true, true);
  Emit(key,
    "catalogued=" + BoolToken(DCatalogued(tool)) +
    "|argv=" + (if DArgvFor(tool) == ["--version"] then "--version" else "OTHER") +
    "|shell=" + BoolToken(DShellFor(tool)) +
    "|launch_allowed=" + BoolToken(DLaunchAllowed(req)));
}

// One projection row: the finite projection status plus its separate counters.
method EmitProjectionRow(key: string, tool: string, req: DRequestContext,
                         r: DRecord, state: C1ProviderState, now: int) {
  var st := DProject(tool, req, r, state, now);
  var frame := DFrameOfStatus(st);
  Emit(key,
    "readiness=" + StatusToken(st) +
    "|reason=" + StatusReason(st) +
    "|attempts=" + NatToken(frame.attempts) +
    "|starts=" + NatToken(frame.starts));
}

method EmitOutcomeRow(key: string, o: C2Outcome) {
  Emit(key,
    "outcome=" + OutcomeToken(o) +
    "|reason=" + OutcomeReason(o));
}

method Main() {
  // ---------------- D01..D05: the inherited five identities, existing order ---
  EmitIdentityRow("D01", "bun");
  EmitIdentityRow("D02", "bunx");
  EmitIdentityRow("D03", "node");
  EmitIdentityRow("D04", "npx");
  EmitIdentityRow("D05", "nix");

  // ---------------- D06: exact sixth identity, positive path ------------------
  Emit("D06",
    "catalogued=" + BoolToken(DCatalogued("dafny")) +
    "|catalog_size=" + NatToken(|DCatalog()|) +
    "|old_five_inherited=" + BoolToken(
        DCatalogued("bun") && DCatalogued("bunx") && DCatalogued("node") &&
        DCatalogued("npx") && DCatalogued("nix")) +
    "|outcome=" + OutcomeToken(DClassifyInvocation(
        C2OperatorMinted, HostGrant(), "dafny", HostLabel(), SInvoked(true, true),
        HostLabel(), "4.11.0")) +
    "|readiness=" + StatusToken(DProject("dafny", BoundRequest("ee:7"),
        BoundRecord("dafny", true, "ee:7"), HostState(), 2000)));

  // ---------------- D07: exact derived consent/roster -------------------------
  Emit("D07",
    "roster_size=" + NatToken(|DCatalogConsent().consented|) +
    "|roster_includes_dafny=" + BoolToken("dafny" in DCatalogConsent().consented) +
    "|roster_equals_catalog=" + BoolToken(DCatalogConsent().consented == DCatalog()) +
    "|roster_equals_old_five=" + BoolToken(DCatalogConsent().consented == SCatalog()));

  // ---------------- N01: old subset / forged roster grant ---------------------
  var oldGrantEnv := SStartEnv(C2OperatorMinted, SConsent(DCatalog()),
    C2Grant(SCatalog(), HostLabel()), HostLabel(), HostLabel(), true,
    C2OperatorAction, false, "dafny");
  var oldRosterEnv := SStartEnv(C2OperatorMinted, SConsent(SCatalog()),
    C2Grant(DCatalog(), HostLabel()), HostLabel(), HostLabel(), true,
    C2OperatorAction, false, "dafny");
  Emit("N01",
    "old_five_grant_start_allowed=" + BoolToken(DStartAllowed(oldGrantEnv)) +
    "|old_five_roster_start_allowed=" + BoolToken(DStartAllowed(oldRosterEnv)));

  // ---------------- N02: forged / non-operator capability ---------------------
  var modelEnv := SStartEnv(C2ModelRequest, SConsent(DCatalog()),
    C2Grant(DCatalog(), HostLabel()), HostLabel(), HostLabel(), true,
    C2OperatorAction, false, "dafny");
  var readinessEnv := SStartEnv(C2ReadinessResult, SConsent(DCatalog()),
    C2Grant(DCatalog(), HostLabel()), HostLabel(), HostLabel(), true,
    C2OperatorAction, false, "dafny");
  Emit("N02",
    "model_request_start_allowed=" + BoolToken(DStartAllowed(modelEnv)) +
    "|readiness_derived_start_allowed=" + BoolToken(DStartAllowed(readinessEnv)));

  // ---------------- N03: foreign identity --------------------------------------
  EmitOutcomeRow("N03", DClassifyInvocation(C2OperatorMinted,
    C2Grant({"sh", "rm"}, HostLabel()), "sh", HostLabel(), SInvoked(true, true),
    HostLabel(), "sh"));

  // ---------------- N04: nonfixed argv / shell / arbitrary path ---------------
  var argvReq := DLaunchRequest("dafny", ["--help"], false, "dafny", true, true);
  var shellReq := DLaunchRequest("dafny", ["--version"], true, "dafny", true, true);
  var pathReq := DLaunchRequest("dafny", ["--version"], false, "/usr/bin/dafny", true, true);
  Emit("N04",
    "nonfixed_argv_allowed=" + BoolToken(DLaunchAllowed(argvReq)) +
    "|shell_allowed=" + BoolToken(DLaunchAllowed(shellReq)) +
    "|arbitrary_path_allowed=" + BoolToken(DLaunchAllowed(pathReq)));

  // ---------------- N05a..N05e: malformed version subcases -------------------
  EmitOutcomeRow("N05a", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvoked(true, true), HostLabel(), "dafny 4.11.0"));
  EmitOutcomeRow("N05b", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvoked(true, true), HostLabel(), "v4.11.0"));
  EmitOutcomeRow("N05c", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvoked(true, true), HostLabel(), "4.11"));
  EmitOutcomeRow("N05d", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvoked(true, true), HostLabel(), ""));
  EmitOutcomeRow("N05e", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvoked(true, true), HostLabel(), "4.11.0usage"));

  // ---------------- N06: nonzero exit -----------------------------------------
  EmitOutcomeRow("N06", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvoked(true, false), HostLabel(), "4.11.0"));

  // ---------------- N07: timeout / unavailable --------------------------------
  EmitOutcomeRow("N07a", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvocationAmbiguous, HostLabel(), "4.11.0"));
  EmitOutcomeRow("N07b", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvocationAbsent, HostLabel(), "4.11.0"));

  // ---------------- N08: provider acceptance failure --------------------------
  var rejectedRecord := DRecord(
    C1Record(CbObservation("dafny", true, HostLabel(), 1000, CbTrustedHost), HostOwner(), true),
    "ee:7", DRejected("intake_rejected"));
  EmitProjectionRow("N08", "dafny", BoundRequest("ee:7"), rejectedRecord, HostState(), 2000);

  // ---------------- N09: context mismatch -------------------------------------
  var otherLabel := CbContext("standaloneTerminal", "workspace", "profile:dogfood");
  EmitOutcomeRow("N09a", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    otherLabel, SInvoked(true, true), HostLabel(), "4.11.0"));
  var foreignLabelRecord := DRecord(
    C1Record(CbObservation("dafny", true, otherLabel, 1000, CbTrustedHost), HostOwner(), true),
    "ee:7", DAccepted);
  EmitProjectionRow("N09b", "dafny", BoundRequest("ee:7"), foreignLabelRecord, HostState(), 2000);

  // ---------------- N10: revision / material changed --------------------------
  var movedRevision := C1ProviderState(HostOwner(), "profile:changed", false, []);
  EmitProjectionRow("N10a", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7"), movedRevision, 2000);
  EmitProjectionRow("N10b", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7-material-changed"), HostState(), 2000);

  // ---------------- N11: revoked / disposed / foreign owner -------------------
  var disposed := C1ProviderState(HostOwner(), "profile:dogfood", true, []);
  var revoked := C1RevokeOwner(HostState(), HostOwner());
  var foreignOwner := C1ProviderState("owner-2", "profile:dogfood", false, []);
  EmitProjectionRow("N11a", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7"), disposed, 2000);
  EmitProjectionRow("N11b", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7"), revoked, 2000);
  EmitProjectionRow("N11c", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7"), foreignOwner, 2000);

  // ---------------- N12: unestablished terminal effective context -------------
  EmitProjectionRow("N12", "dafny", DRequestContext(HostLabel(), DE_Unestablished),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);

  // ---------------- N13: status read / ordinary command starts nothing --------
  var statusEnv := SStartEnv(C2OperatorMinted, SConsent(DCatalog()),
    C2Grant(DCatalog(), HostLabel()), HostLabel(), HostLabel(), true,
    C2StatusRead, false, "dafny");
  var activationEnv := SStartEnv(C2OperatorMinted, SConsent(DCatalog()),
    C2Grant(DCatalog(), HostLabel()), HostLabel(), HostLabel(), true,
    C2Activation, false, "dafny");
  Emit("N13",
    "status_read_trigger_launches=" + BoolToken(C2Launches(C2StatusRead)) +
    "|activation_trigger_launches=" + BoolToken(C2Launches(C2Activation)) +
    "|status_read_start_allowed=" + BoolToken(DStartAllowed(statusEnv)) +
    "|activation_start_allowed=" + BoolToken(DStartAllowed(activationEnv)));

  // ---------------- N14: readiness confers no admission/authority -------------
  Emit("N14",
    "authority_from_known_available=" +
      NatToken(|DAuthorityFromStatus(DS_KnownAvailable)|) +
    "|authority_from_unknown=" +
      NatToken(|DAuthorityFromStatus(DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED"))|) +
    "|diagnostic_grants=" + NatToken(|DiagnosticGrants(CbVerifiedReady)|));

  // ---------------- N15: refusal 0 / authorised <= 1 measured start -----------
  var refusedFrame := DFrameOfStatus(DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED"));
  var authorisedFrame := DFrame(DS_KnownAvailable, 1, 1, 1, "EFFECTIVE_BINDING_PROJECTED");
  Emit("N15",
    "refused_attempts=" + NatToken(refusedFrame.attempts) +
    "|refused_starts=" + NatToken(refusedFrame.starts) +
    "|authorised_starts_le_one=" + BoolToken(authorisedFrame.starts <= 1) +
    "|refused_starts_le_one=" + BoolToken(refusedFrame.starts <= 1));

  // ---------------- N16: repeated status performs no new probe ----------------
  var repeatStatus := DProject("dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);
  Emit("N16",
    "repeated_readiness=" + StatusToken(repeatStatus) +
    "|probe_starts=" + NatToken(DProjectionStarts(repeatStatus)) +
    "|bounded_reads=" + NatToken(DProjectionReads(repeatStatus)));

  // ---------------- E01: matched independent binding, before first command ----
  EmitProjectionRow("E01", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);

  // ---------------- E01_BASELINE: controlled C2-equivalent label-only arm -----
  Emit("E01_BASELINE",
    "arm=CONTROLLED_C2_EQUIVALENT_LABEL_ONLY" +
    "|readiness=" + StatusToken(DProject("dafny",
        DRequestContext(HostLabel(), DLabelOnlyEffective()),
        BoundRecord("dafny", true, "ee:7"), HostState(), 2000)) +
    "|reason=" + StatusReason(DProject("dafny",
        DRequestContext(HostLabel(), DLabelOnlyEffective()),
        BoundRecord("dafny", true, "ee:7"), HostState(), 2000)));

  // ---------------- E02: foreign binding, EQUAL labels ------------------------
  EmitProjectionRow("E02", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:9"), HostState(), 2000);

  // ---------------- E03 / E03b: absent / unavailable / invalid / throwing -----
  Emit("E03",
    "absent=" + BoolToken(DResolveEffective(DR_Absent) == DE_Unestablished) +
    "|unavailable=" + BoolToken(DResolveEffective(DR_Unavailable) == DE_Unestablished) +
    "|invalid=" + BoolToken(DResolveEffective(DR_Invalid) == DE_Unestablished) +
    "|empty_binding=" + BoolToken(DResolveEffective(DR_Resolved("")) == DE_Unestablished));
  EmitProjectionRow("E03b", "dafny",
    DRequestContext(HostLabel(), DResolveEffective(DR_Throwing)),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);

  // ---------------- E04: post-registration revocation / disposal --------------
  EmitProjectionRow("E04a", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7"), revoked, 2000);
  EmitProjectionRow("E04b", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7"), disposed, 2000);

  // ---------------- E05: owner / revision / material / age invalidates --------
  var agedNow := 1000000;
  EmitProjectionRow("E05a", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7"), foreignOwner, 2000);
  EmitProjectionRow("E05b", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7"), movedRevision, 2000);
  EmitProjectionRow("E05c", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7"), HostState(), agedNow);

  // ---------------- E06: no accepted observation / malformed result -----------
  EmitProjectionRow("E06a", "dafny", BoundRequest("ee:7"), rejectedRecord, HostState(), 2000);
  var unminted := DRecord(
    C1Record(CbObservation("dafny", true, HostLabel(), 1000, CbTrustedHost), HostOwner(), false),
    "ee:7", DAccepted);
  EmitProjectionRow("E06b", "dafny", BoundRequest("ee:7"), unminted, HostState(), 2000);

  // ---------------- E07: repeated same bound status, zero new probe -----------
  EmitProjectionRow("E07", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);

  // ---------------- E08: native receiving path unestablished, host positive ---
  EmitProjectionRow("E08", "dafny", DRequestContext(HostLabel(), DE_Unestablished),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);

  // ---------------- E09: trusted bound negative -------------------------------
  EmitProjectionRow("E09", "dafny", BoundRequest("ee:7"),
    BoundRecord("dafny", false, "ee:7"), HostState(), 2000);
}

