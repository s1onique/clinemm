// ACT-CLINEMM-AA-05-34-C8 -- VERSIONED EXECUTABLE CORRESPONDENCE ORACLE HARNESS.
//
// VERSIONED CORRECTION OF THE C5 EXECUTABLE HARNESS ONLY. Not a new formal
// model: the include, adapter, functions, key roster/order, line grammar and
// the executable oracle semantics for every other case are byte-for-byte the
// frozen C5 harness. The ONLY semantic change is the E08 emission (and its
// comment), which now reuses the existing verified model-derived emitter
// instead of a hard-coded typed-absence literal.
//
// ADDITIVE, qualification-only. Includes the verified C5 adapter (which includes
// the byte-identical C4 model). Every emitted field is computed by the ACTUAL C5
// adapter functions (C5Project/C5StatusReason/C5OutcomeReason/etc.) from DECLARED
// premises. No runtime value is copied; no row is hand-written.
//
// Line grammar: AA0534C5_W3|<key>|<field>=<value>|<field>=<value>...
include "aa0534c5.correspondence-adapter.dfy"

function DigitStr(d: nat): string {
  if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2"
  else if d == 3 then "3" else if d == 4 then "4" else if d == 5 then "5"
  else if d == 6 then "6" else if d == 7 then "7" else if d == 8 then "8"
  else "9"
}

// EXACT non-negative integer rendering (no 2+ saturation). 6 renders "6".
function NatStr(n: nat): string
  decreases n
{
  if n < 10 then DigitStr(n) else NatStr(n / 10) + DigitStr(n % 10)
}

function BoolToken(b: bool): string { if b then "true" else "false" }

function HostLabel(): CbContext {
  CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")
}
function HostOwner(): string { "owner-1" }
function HostState(): C1ProviderState {
  C1ProviderState(HostOwner(), "profile:dogfood", false, [])
}
function HostGrant(): C2Grant { C2Grant(DCatalog(), HostLabel()) }
function BoundRecord(tool: string, available: bool, binding: string): DRecord {
  DRecord(
    C1Record(CbObservation(tool, available, HostLabel(), 1000, CbTrustedHost), HostOwner(), true),
    binding,
    DAccepted)
}
function BoundEff(binding: string): C5Effective { C5FromC4(DE_Bound(binding)) }

method Emit(key: string, fields: string) {
  print "AA0534C5_W3|", key, "|", fields, "\n";
}

method EmitIdentityRow(key: string, tool: string) {
  var req := DLaunchRequest(tool, ["--version"], false, tool, true, true);
  Emit(key,
    "catalogued=" + BoolToken(DCatalogued(tool)) +
    "|argv=" + (if DArgvFor(tool) == ["--version"] then "--version" else "OTHER") +
    "|shell=" + BoolToken(DShellFor(tool)) +
    "|launch_allowed=" + BoolToken(DLaunchAllowed(req)));
}

method EmitProjC5(key: string, tool: string, labels: CbContext, eff: C5Effective,
                  r: DRecord, state: C1ProviderState, now: int) {
  var st := C5Project(tool, C5RequestContext(labels, eff), r, state, now);
  var frame := DFrameOfStatus(st);
  Emit(key,
    "readiness=" + C5StatusToken(st) +
    "|reason=" + C5StatusReason(st) +
    "|attempts=" + NatStr(frame.attempts) +
    "|starts=" + NatStr(frame.starts));
}

method EmitOutcomeC5(key: string, o: C2Outcome) {
  Emit(key,
    "outcome=" + C5OutcomeToken(o) +
    "|reason=" + C5OutcomeReason(o));
}

method Main() {
  // ---------------- D01..D05: inherited five identities --------------------
  EmitIdentityRow("D01", "bun");
  EmitIdentityRow("D02", "bunx");
  EmitIdentityRow("D03", "node");
  EmitIdentityRow("D04", "npx");
  EmitIdentityRow("D05", "nix");

  // ---------------- D06: sixth identity, exact cardinality -----------------
  var d06st := C5Project("dafny", C5RequestContext(HostLabel(), BoundEff("ee:7")),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);
  Emit("D06",
    "catalogued=" + BoolToken(DCatalogued("dafny")) +
    "|catalog_size=" + NatStr(|DCatalog()|) +
    "|old_five_inherited=" + BoolToken(
        DCatalogued("bun") && DCatalogued("bunx") && DCatalogued("node") &&
        DCatalogued("npx") && DCatalogued("nix")) +
    "|outcome=" + C5OutcomeToken(DClassifyInvocation(
        C2OperatorMinted, HostGrant(), "dafny", HostLabel(), SInvoked(true, true),
        HostLabel(), "4.11.0")) +
    "|readiness=" + C5StatusToken(d06st));

  // ---------------- D07: exact roster --------------------------------------
  Emit("D07",
    "roster_size=" + NatStr(|DCatalogConsent().consented|) +
    "|roster_includes_dafny=" + BoolToken("dafny" in DCatalogConsent().consented) +
    "|roster_equals_catalog=" + BoolToken(DCatalogConsent().consented == DCatalog()) +
    "|roster_equals_old_five=" + BoolToken(DCatalogConsent().consented == SCatalog()));

  // ---------------- N01: old subset / forged roster grant ------------------
  var oldGrantEnv := SStartEnv(C2OperatorMinted, SConsent(DCatalog()),
    C2Grant(SCatalog(), HostLabel()), HostLabel(), HostLabel(), true,
    C2OperatorAction, false, "dafny");
  var oldRosterEnv := SStartEnv(C2OperatorMinted, SConsent(SCatalog()),
    C2Grant(DCatalog(), HostLabel()), HostLabel(), HostLabel(), true,
    C2OperatorAction, false, "dafny");
  Emit("N01",
    "old_five_grant_start_allowed=" + BoolToken(DStartAllowed(oldGrantEnv)) +
    "|old_five_roster_start_allowed=" + BoolToken(DStartAllowed(oldRosterEnv)));

  // ---------------- N02: forged / non-operator -----------------------------
  var modelEnv := SStartEnv(C2ModelRequest, SConsent(DCatalog()),
    C2Grant(DCatalog(), HostLabel()), HostLabel(), HostLabel(), true,
    C2OperatorAction, false, "dafny");
  var readinessEnv := SStartEnv(C2ReadinessResult, SConsent(DCatalog()),
    C2Grant(DCatalog(), HostLabel()), HostLabel(), HostLabel(), true,
    C2OperatorAction, false, "dafny");
  Emit("N02",
    "model_request_start_allowed=" + BoolToken(DStartAllowed(modelEnv)) +
    "|readiness_derived_start_allowed=" + BoolToken(DStartAllowed(readinessEnv)));

  // ---------------- N03: foreign identity -----------------------------------
  EmitOutcomeC5("N03", DClassifyInvocation(C2OperatorMinted,
    C2Grant({"sh", "rm"}, HostLabel()), "sh", HostLabel(), SInvoked(true, true),
    HostLabel(), "sh"));

  // ---------------- N04: nonfixed argv / shell / arbitrary path ------------
  var argvReq := DLaunchRequest("dafny", ["--help"], false, "dafny", true, true);
  var shellReq := DLaunchRequest("dafny", ["--version"], true, "dafny", true, true);
  var pathReq := DLaunchRequest("dafny", ["--version"], false, "/usr/bin/dafny", true, true);
  Emit("N04",
    "nonfixed_argv_allowed=" + BoolToken(DLaunchAllowed(argvReq)) +
    "|shell_allowed=" + BoolToken(DLaunchAllowed(shellReq)) +
    "|arbitrary_path_allowed=" + BoolToken(DLaunchAllowed(pathReq)));

  // ---------------- N05a..N05e: malformed version subcases -----------------
  EmitOutcomeC5("N05a", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvoked(true, true), HostLabel(), "dafny 4.11.0"));
  EmitOutcomeC5("N05b", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvoked(true, true), HostLabel(), "v4.11.0"));
  EmitOutcomeC5("N05c", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvoked(true, true), HostLabel(), "4.11"));
  EmitOutcomeC5("N05d", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvoked(true, true), HostLabel(), ""));
  EmitOutcomeC5("N05e", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvoked(true, true), HostLabel(), "4.11.0usage"));

  // ---------------- N06: nonzero exit --------------------------------------
  EmitOutcomeC5("N06", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvoked(true, false), HostLabel(), "4.11.0"));

  // ---------------- N07: timeout / unavailable -----------------------------
  EmitOutcomeC5("N07a", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvocationAmbiguous, HostLabel(), "4.11.0"));
  EmitOutcomeC5("N07b", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    HostLabel(), SInvocationAbsent, HostLabel(), "4.11.0"));

  // ---------------- N08: provider acceptance failure -----------------------
  var rejectedRecord := DRecord(
    C1Record(CbObservation("dafny", true, HostLabel(), 1000, CbTrustedHost), HostOwner(), true),
    "ee:7", DRejected("intake_rejected"));
  EmitProjC5("N08", "dafny", HostLabel(), BoundEff("ee:7"), rejectedRecord, HostState(), 2000);

  // ---------------- N09: context mismatch ----------------------------------
  var otherLabel := CbContext("standaloneTerminal", "workspace", "profile:dogfood");
  EmitOutcomeC5("N09a", DClassifyInvocation(C2OperatorMinted, HostGrant(), "dafny",
    otherLabel, SInvoked(true, true), HostLabel(), "4.11.0"));
  var foreignLabelRecord := DRecord(
    C1Record(CbObservation("dafny", true, otherLabel, 1000, CbTrustedHost), HostOwner(), true),
    "ee:7", DAccepted);
  EmitProjC5("N09b", "dafny", HostLabel(), BoundEff("ee:7"), foreignLabelRecord, HostState(), 2000);

  // ---------------- N10: revision / material changed -----------------------
  var movedRevision := C1ProviderState(HostOwner(), "profile:changed", false, []);
  EmitProjC5("N10a", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:7"), movedRevision, 2000);
  EmitProjC5("N10b", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:7-material-changed"), HostState(), 2000);

  // ---------------- N11: revoked / disposed / foreign owner ----------------
  var disposed := C1ProviderState(HostOwner(), "profile:dogfood", true, []);
  var revoked := C1RevokeOwner(HostState(), HostOwner());
  var foreignOwner := C1ProviderState("owner-2", "profile:dogfood", false, []);
  EmitProjC5("N11a", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:7"), disposed, 2000);
  EmitProjC5("N11b", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:7"), revoked, 2000);
  EmitProjC5("N11c", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:7"), foreignOwner, 2000);

  // ---------------- N12: unestablished terminal context --------------------
  EmitProjC5("N12", "dafny", HostLabel(), C5FromC4(DE_Unestablished),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);

  // ---------------- N13: status read / activation --------------------------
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

  // ---------------- N14: readiness confers no authority --------------------
  Emit("N14",
    "authority_from_known_available=" + NatStr(|DAuthorityFromStatus(DS_KnownAvailable)|) +
    "|authority_from_unknown=" +
      NatStr(|DAuthorityFromStatus(DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED"))|) +
    "|diagnostic_grants=" + NatStr(|DiagnosticGrants(CbVerifiedReady)|));

  // ---------------- N15: refusal 0 / authorised <= 1 -----------------------
  var refusedFrame := DFrameOfStatus(DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED"));
  var authorisedFrame := DFrame(DS_KnownAvailable, 1, 1, 1, "EFFECTIVE_BINDING_PROJECTED");
  Emit("N15",
    "refused_attempts=" + NatStr(refusedFrame.attempts) +
    "|refused_starts=" + NatStr(refusedFrame.starts) +
    "|authorised_starts_le_one=" + BoolToken(authorisedFrame.starts <= 1) +
    "|refused_starts_le_one=" + BoolToken(refusedFrame.starts <= 1));

  // ---------------- N16: repeated status performs no new probe -------------
  var repeatStatus := C5Project("dafny", C5RequestContext(HostLabel(), BoundEff("ee:7")),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);
  Emit("N16",
    "repeated_readiness=" + C5StatusToken(repeatStatus) +
    "|probe_starts=" + NatStr(DProjectionStarts(repeatStatus)) +
    "|bounded_reads=" + NatStr(DProjectionReads(repeatStatus)));

  // ---------------- E01: matched independent binding -----------------------
  EmitProjC5("E01", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);

  // ---------------- E01_BASELINE: C2-equivalent label-only arm (C5 succ.) ---
  var e01b := C5Project("dafny", C5RequestContext(HostLabel(), C5_LabelOnly),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);
  Emit("E01_BASELINE",
    "arm=CONTROLLED_C2_EQUIVALENT_LABEL_ONLY" +
    "|readiness=" + C5StatusToken(e01b) +
    "|reason=" + C5StatusReason(e01b));

  // ---------------- E02: foreign binding, EQUAL labels ---------------------
  EmitProjC5("E02", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:9"), HostState(), 2000);

  // ---------------- E03 / E03b: absent / unavailable / invalid / throwing ---
  Emit("E03",
    "absent=" + BoolToken(DResolveEffective(DR_Absent) == DE_Unestablished) +
    "|unavailable=" + BoolToken(DResolveEffective(DR_Unavailable) == DE_Unestablished) +
    "|invalid=" + BoolToken(DResolveEffective(DR_Invalid) == DE_Unestablished) +
    "|empty_binding=" + BoolToken(DResolveEffective(DR_Resolved("")) == DE_Unestablished));
  EmitProjC5("E03b", "dafny", HostLabel(), C5FromC4(DResolveEffective(DR_Throwing)),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);

  // ---------------- E04: post-registration revocation / disposal -----------
  EmitProjC5("E04a", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:7"), revoked, 2000);
  EmitProjC5("E04b", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:7"), disposed, 2000);

  // ---------------- E05: owner / revision / material / age -----------------
  var agedNow := 1000000;
  EmitProjC5("E05a", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:7"), foreignOwner, 2000);
  EmitProjC5("E05b", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:7"), movedRevision, 2000);
  EmitProjC5("E05c", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:7"), HostState(), agedNow);

  // ---------------- E06: no accepted observation / malformed ---------------
  EmitProjC5("E06a", "dafny", HostLabel(), BoundEff("ee:7"), rejectedRecord, HostState(), 2000);
  var unminted := DRecord(
    C1Record(CbObservation("dafny", true, HostLabel(), 1000, CbTrustedHost), HostOwner(), false),
    "ee:7", DAccepted);
  EmitProjC5("E06b", "dafny", HostLabel(), BoundEff("ee:7"), unminted, HostState(), 2000);

  // ---------------- E07: repeated same bound status ------------------------
  EmitProjC5("E07", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);

  // ---------------- E08: native nonzero-exit receiving diagnostic ----------
  // E08: native nonzero-exit receiving diagnostic; effective context unestablished.
  // The native receiving path appends the readiness diagnostic on an observed
  // nonzero exit, so the emitted fields are the model's own projection over the
  // already-declared unestablished-context state (no hard-coded token).
  EmitProjC5("E08", "dafny", HostLabel(), C5FromC4(DE_Unestablished),
    BoundRecord("dafny", true, "ee:7"), HostState(), 2000);

  // ---------------- E09: trusted bound negative ----------------------------
  EmitProjC5("E09", "dafny", HostLabel(), BoundEff("ee:7"),
    BoundRecord("dafny", false, "ee:7"), HostState(), 2000);
}

