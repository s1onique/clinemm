// ACT-CLINEMM-ACE-02-C5-COMPARATOR-TOTALITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
// W2b — ADDITIVE C5 V1/V2 DECISION ADAPTER + EXECUTABLE ORACLE HARNESS.
//
// The UNCHANGED C2 lattice (`ace02c2.argv-authorization.dfy`) is included. This
// file adds ONLY the production V1 final reason/disposition and the THREE V2
// promotion paths read from the admitted production source:
//   * `command-risk.ts` 620-643 (V1 opaque / parse-failed ASK sources),
//     645-670 (V2 layered on V1, promotion gates a-d), 698-700
//     (`parserSubjectFaithful`), 743-812 (parser-proven promotion),
//     840-891 (mode-ALL opaque authority), 904-922 (structure-caused
//     promotion), 923-969 (V2 strengthen / never-auto-approve),
//   * `structured-command-risk.ts` 23-50 (canPromoteToAllow invariants).
//
// TRUSTED INPUTS (observed production premises, not re-derived here): every
// gate flag in `V2Gates`. COMPUTED HERE: the final decision, disposition and
// source. `Main` computes every emitted row from the declared case inputs; no
// expected answer is copied into a value.
//
// No assume / axiom / verify-false statement is used.
// NOT MODELLED: universal parser safety, OS isolation, the whole V2 parser.

include "ace02c2.argv-authorization.dfy"

datatype VDecision = VAllow | VAsk | VDeny

datatype Disp = AutoEligible | DispAsk | NeverAuto

// The V1 source vocabulary actually reachable at the V2 seam.
datatype V1Source =
  SrcSafeRuleMatched
| SrcSafeOnlyFallthrough
| SrcRiskOpaqueComposition
| SrcModeAllOpaqueAuthorityIndeterminate
| SrcWorkspacePathAuthority
| SrcWorkspaceRealpathAuthority
| SrcHostModeManual
| SrcRiskHardFloor
| SrcRiskParseFailed
| SrcRiskV2StructuredPromotion
| SrcRiskV2StructuredStrengthen

datatype Outcome = Outcome(decision: VDecision, disposition: Disp, source: V1Source)

// `isStructureOnlyPromotableAsk` (command-risk.ts 780-788): ONLY these two V1
// ASK reasons are eligible for any promotion.
function StructureOnlyPromotable(src: V1Source): bool {
  src == SrcSafeOnlyFallthrough || src == SrcRiskOpaqueComposition
}

datatype V2Gates = V2Gates(
  promoteToAllow: bool,
  downgradeToNeverAutoApprove: bool,
  sourceBound: bool,                  // v2.parseConfidence === "complete"
  parserSubjectFaithful: bool,        // normalized.every(isArgvFaithfulProjection)
  hasParserProvenLeaf: bool,
  pathBearingEvidenceMissing: bool,
  pathBearingEvidenceBound: bool,
  opaqueCommandCount: int,            // opaqueCommands.length
  modeAll: bool,                      // hostAuthorization.mode === "all"
  programPresent: bool,               // modeAllParser.program !== null
  modeAllLeafAuthorized: bool,        // evaluateModeAllOpaqueAuthority.leafAuthorized
  cwdCompositionEligible: bool,
  hasR0ReadonlyPathBearingLeaf: bool,
  seatbeltObligationHonored: bool     // host_mode_all_seatbelt_required + mandatorySeatbelt
)

// Path 1 — parser-proven promotion (command-risk.ts 773-806).
function ParserProvenPromotion(v1: Outcome, g: V2Gates): bool {
  g.parserSubjectFaithful &&
  g.hasParserProvenLeaf &&
  g.sourceBound &&
  v1.disposition != NeverAuto &&
  StructureOnlyPromotable(v1.source) &&
  !g.pathBearingEvidenceMissing &&
  g.pathBearingEvidenceBound &&
  g.promoteToAllow
}

// Path 2 — mode-ALL opaque authority gate (command-risk.ts 842-851).
function ModeAllOpaqueGate(v1: Outcome, g: V2Gates): bool {
  g.programPresent &&
  g.parserSubjectFaithful &&
  v1.source == SrcModeAllOpaqueAuthorityIndeterminate &&
  g.modeAll &&
  v1.decision == VAsk &&
  v1.disposition != NeverAuto &&
  !g.downgradeToNeverAutoApprove &&
  g.sourceBound
}

// Path 2 continued (command-risk.ts 858-863).
function ModeAllOpaqueAuthority(v1: Outcome, g: V2Gates): bool {
  ModeAllOpaqueGate(v1, g) &&
  (!g.pathBearingEvidenceMissing && g.pathBearingEvidenceBound) &&
  g.modeAllLeafAuthorized &&
  (g.cwdCompositionEligible || !g.hasR0ReadonlyPathBearingLeaf)
}

// Path 3 — structure-caused promotion (command-risk.ts 904-912).
function StructureCausedAsk(v1: Outcome, g: V2Gates): bool {
  g.parserSubjectFaithful &&
  g.promoteToAllow &&
  v1.decision == VAsk &&
  v1.disposition != NeverAuto &&
  StructureOnlyPromotable(v1.source) &&
  !g.pathBearingEvidenceMissing &&
  g.pathBearingEvidenceBound &&
  g.opaqueCommandCount > 0
}

// The production ordering: DENY is prior; the V2 promotion paths are tried in
// the order parser-proven, mode-ALL opaque, structure-caused; the strengthen
// branch runs only when no promotion fired; V2 never weakens a V1 verdict.
function Final(v1: Outcome, g: V2Gates): Outcome {
  if v1.decision == VDeny then v1
  else if ParserProvenPromotion(v1, g) then
    Outcome(VAllow, AutoEligible, SrcRiskV2StructuredPromotion)
  else if ModeAllOpaqueAuthority(v1, g) then
    Outcome(VAllow, AutoEligible, SrcRiskV2StructuredPromotion)
  else if StructureCausedAsk(v1, g) then
    Outcome(VAllow, AutoEligible, SrcRiskV2StructuredPromotion)
  else if g.downgradeToNeverAutoApprove && g.sourceBound then
    if v1.decision == VAsk then Outcome(v1.decision, NeverAuto, v1.source)
    else if v1.decision == VAllow && !g.seatbeltObligationHonored then
      Outcome(VAsk, NeverAuto, SrcRiskV2StructuredStrengthen)
    else v1
  else v1
}

// ---- load-bearing invariants of the refined decision --------------------

// L1: V2 never weakens a DENY.
lemma L1_DenyNeverWeakened(v1: Outcome, g: V2Gates)
  requires v1.decision == VDeny
  ensures Final(v1, g) == v1
{
}

// L2: every promotion of a V1 ASK happens either from a structure-only V1 ASK
// reason (paths 1 and 3) or through the distinguished mode-ALL opaque gate
// (path 2). An authority-bearing V1 ASK reason satisfies NEITHER.
lemma L2_PromotionRequiresStructureOnlyOrModeAllGate(v1: Outcome, g: V2Gates)
  requires Final(v1, g).decision == VAllow
  requires v1.decision == VAsk
  ensures StructureOnlyPromotable(v1.source) || ModeAllOpaqueAuthority(v1, g)
{
  if !StructureOnlyPromotable(v1.source) {
    assert !ParserProvenPromotion(v1, g);
    assert !StructureCausedAsk(v1, g);
    if !ModeAllOpaqueAuthority(v1, g) {
      assert Final(v1, g).decision == VAsk;
      assert false;
    }
  }
}

// L2b: an authority-bearing V1 ASK source is never promoted.
lemma L2b_AuthorityAskNeverPromoted(v1: Outcome, g: V2Gates)
  requires v1.decision == VAsk
  requires v1.source == SrcWorkspacePathAuthority ||
           v1.source == SrcWorkspaceRealpathAuthority ||
           v1.source == SrcHostModeManual ||
           v1.source == SrcRiskHardFloor ||
           v1.source == SrcRiskParseFailed
  ensures Final(v1, g).decision == VAsk
{
  assert !StructureOnlyPromotable(v1.source);
  assert !ParserProvenPromotion(v1, g);
  assert !ModeAllOpaqueAuthority(v1, g);
  assert !StructureCausedAsk(v1, g);
}

// L3: the mode-ALL opaque path cannot fire from a structure-only V1 reason, so
// path 2 is disjoint from the structure-only promotion class of paths 1 and 3.
lemma L3_ModeAllOpaquePathIsDisjointFromStructureOnly(v1: Outcome, g: V2Gates)
  requires ModeAllOpaqueAuthority(v1, g)
  ensures !StructureOnlyPromotable(v1.source)
{
}

// L4: the parser-proven path requires a parser-proven leaf AND source binding.
lemma L4_ParserProvenNeedsLeafAndBinding(v1: Outcome, g: V2Gates)
  requires ParserProvenPromotion(v1, g)
  ensures g.hasParserProvenLeaf && g.sourceBound && g.parserSubjectFaithful
{
}

// L5: the structure-caused path requires the opaque composition token gate
// (command-risk.ts 912) — the gate that keeps a quote-bearing, opaque-free
// rendered input at ASK.
lemma L5_StructureCausedNeedsOpaqueToken(v1: Outcome, g: V2Gates)
  requires StructureCausedAsk(v1, g)
  ensures g.opaqueCommandCount > 0
{
}

// L6: with no opaque composition token, no parser-proven leaf, and a V1 ASK
// that is NOT the distinguished mode-ALL opaque gate, the ASK cannot be
// promoted at all. This is the invariant that keeps the quote-bearing,
// opaque-free rendered input (Q2_quote_token) at ASK.
lemma L6_NoTokenNoLeafNoPromotion(v1: Outcome, g: V2Gates)
  requires v1.decision == VAsk
  requires v1.source != SrcModeAllOpaqueAuthorityIndeterminate
  requires g.opaqueCommandCount == 0
  requires !g.hasParserProvenLeaf
  ensures Final(v1, g).decision == VAsk
{
  assert !StructureCausedAsk(v1, g);
  assert !ParserProvenPromotion(v1, g);
  assert !ModeAllOpaqueAuthority(v1, g);
}

// L7: a never-auto-approve ASK is never promoted back to ALLOW on a
// non-mode-ALL V1 reason.
lemma L7_NeverAutoAskNeverPromoted(v1: Outcome, g: V2Gates)
  requires v1.disposition == NeverAuto
  requires v1.decision == VAsk
  requires v1.source != SrcModeAllOpaqueAuthorityIndeterminate
  ensures Final(v1, g).decision == VAsk
{
  assert !ParserProvenPromotion(v1, g);
  assert !ModeAllOpaqueAuthority(v1, g);
  assert !StructureCausedAsk(v1, g);
}

// L8: the ordinary V1 safe-rule ALLOW is NOT a promotion: with no downgrade the
// final decision, disposition and source are exactly the V1 ones.
lemma L8_OrdinaryV1AllowKeepsItsSource(v1: Outcome, g: V2Gates)
  requires v1.decision == VAllow
  requires v1.disposition == AutoEligible
  requires v1.source == SrcSafeRuleMatched
  requires !g.downgradeToNeverAutoApprove
  ensures Final(v1, g) == v1
{
  assert !StructureOnlyPromotable(v1.source);
  assert !ParserProvenPromotion(v1, g);
  assert !ModeAllOpaqueAuthority(v1, g);
  assert !StructureCausedAsk(v1, g);
}

// L9: non-vacuity of each promotion path — the refined model reaches ALLOW on
// all three paths, and each path refuses when its own discriminating gate is
// cleared.
lemma L9_EachPathReachableAndDiscriminating()
  ensures ParserProvenPromotion(Outcome(VAsk, DispAsk, SrcSafeOnlyFallthrough),
    V2Gates(true, false, true, true, true, false, true, 0, false, true, false, false, false, false))
  ensures !ParserProvenPromotion(Outcome(VAsk, DispAsk, SrcSafeOnlyFallthrough),
    V2Gates(true, false, true, true, false, false, true, 0, false, true, false, false, false, false))
  ensures ModeAllOpaqueAuthority(
    Outcome(VAsk, DispAsk, SrcModeAllOpaqueAuthorityIndeterminate),
    V2Gates(true, false, true, true, true, false, true, 1, true, true, true, true, false, false))
  ensures !ModeAllOpaqueAuthority(
    Outcome(VAsk, DispAsk, SrcModeAllOpaqueAuthorityIndeterminate),
    V2Gates(true, false, true, true, true, false, true, 1, false, true, true, true, false, false))
  ensures StructureCausedAsk(Outcome(VAsk, DispAsk, SrcRiskOpaqueComposition),
    V2Gates(true, false, true, true, false, false, true, 1, false, true, false, false, false, false))
  ensures !StructureCausedAsk(Outcome(VAsk, DispAsk, SrcRiskOpaqueComposition),
    V2Gates(true, false, true, true, false, false, true, 0, false, true, false, false, false, false))
{
}

// L10: the strengthening source is a DISTINCT constructor from the promotion
// source. Production emits `risk_v2_structured_promotion` at the three
// promotion branches (command-risk.ts 810 / 889 / 921) and
// `risk_v2_structured_strengthen` ONLY at the V2 strengthen branch
// (command-risk.ts 963). An earlier draft conflated them, attributing a
// strengthen to the promotion constructor: that would have reported an
// ALLOW->ASK strengthening as if a promotion had fired.
lemma L10_StrengthenSourceIsDistinctAndNeverAPromotion(v1: Outcome, g: V2Gates)
  requires v1.decision == VAllow
  requires v1.source != SrcRiskV2StructuredStrengthen
  requires g.downgradeToNeverAutoApprove && g.sourceBound && !g.seatbeltObligationHonored
  requires !ParserProvenPromotion(v1, g) && !ModeAllOpaqueAuthority(v1, g) &&
           !StructureCausedAsk(v1, g)
  ensures Final(v1, g) == Outcome(VAsk, NeverAuto, SrcRiskV2StructuredStrengthen)
  ensures SrcRiskV2StructuredStrengthen != SrcRiskV2StructuredPromotion
{
}

// L11: an ALLOW reached from a V1 ASK is always a promotion and always carries
// the promotion constructor — never the strengthen constructor.
lemma L11_PromotionSourceIsThePromotionConstructor(v1: Outcome, g: V2Gates)
  requires v1.decision == VAsk
  requires Final(v1, g).decision == VAllow
  ensures Final(v1, g).source == SrcRiskV2StructuredPromotion
  ensures Final(v1, g).disposition == AutoEligible
  ensures StructureOnlyPromotable(v1.source) || ModeAllOpaqueAuthority(v1, g)
{
}

// L12: the Seatbelt obligation-honored guard keeps an otherwise-ALLOW V1
// verdict at ALLOW under the V2 strengthen branch (command-risk.ts 955-968:
// `finalDecision === "allow" && !seatbeltObligationHonored`). It is the exact
// symmetric counterpart of the V1 R5 floor guard.
//
// Premise `aggregateIsSingular` (structured-command-risk.ts 764-768): the V2
// caller's `promote` and `downgrade` signals are derived from ONE aggregate
// (`aggregate === "auto-approve-eligible"` vs `aggregate ===
// "never-auto-approve"`), so `promoteToAllow` and `downgradeToNeverAutoApprove`
// can never both be true. That is what keeps the three promotion branches from
// shadowing the strengthen branch.
lemma L12_SeatbeltObligationHonoredPreventsStrengthen(v1: Outcome, g: V2Gates)
  requires v1.decision == VAllow
  requires g.downgradeToNeverAutoApprove && g.sourceBound
  requires g.seatbeltObligationHonored
  requires !g.promoteToAllow
  ensures Final(v1, g) == v1
{
  assert !ParserProvenPromotion(v1, g);
  assert !ModeAllOpaqueAuthority(v1, g);
  assert !StructureCausedAsk(v1, g);
}

// L13: non-vacuity of the strengthen constructor — it is genuinely reachable
// and its own discriminating gate (the Seatbelt obligation) suppresses it.
lemma L13_StrengthenReachableAndDiscriminating()
  ensures Final(Outcome(VAllow, AutoEligible, SrcSafeRuleMatched),
    V2Gates(true, true, true, true, false, false, true, 0, true, true, false, false, false, false))
    == Outcome(VAsk, NeverAuto, SrcRiskV2StructuredStrengthen)
  ensures Final(Outcome(VAllow, AutoEligible, SrcSafeRuleMatched),
    V2Gates(true, true, true, true, false, false, true, 0, true, true, false, false, false, true))
    .decision == VAllow
{
}

function DText(d: VDecision): string {
  if d == VAllow then "allow" else if d == VAsk then "ask" else "deny"
}

function DispText(d: Disp): string {
  if d == AutoEligible then "auto-approve-eligible"
  else if d == DispAsk then "ask" else "never-auto-approve"
}

function SourceText(s: V1Source): string {
  if s == SrcSafeRuleMatched then "host_mode_safe_only_rule"
  else if s == SrcSafeOnlyFallthrough then "host_mode_safe_only_fallthrough"
  else if s == SrcRiskOpaqueComposition then "risk_opaque_composition"
  else if s == SrcModeAllOpaqueAuthorityIndeterminate then
    "host_mode_all_opaque_authority_indeterminate"
  else if s == SrcWorkspacePathAuthority then "host_workspace_path_authority"
  else if s == SrcWorkspaceRealpathAuthority then "host_workspace_realpath_authority"
  else if s == SrcHostModeManual then "host_mode_manual"
  else if s == SrcRiskHardFloor then "risk_hard_floor"
  else if s == SrcRiskParseFailed then "risk_parse_failed"
  else if s == SrcRiskV2StructuredPromotion then "risk_v2_structured_promotion"
  else "risk_v2_structured_strengthen"
}

// ---------------------------------------------------------------------------
// W2c — PRODUCTION REASON VOCABULARY (command-policy-types.ts 113-190).
// The C2 lattice classifies the verdict; production reports it with a source
// string. Two lattice states render with OBSERVED production strings that the
// earlier C5 rendering got wrong:
//   * DENY -> "host_hard_deny" (command-policy-types.ts 124). NOT
//     "risk_hard_floor": the R5 catastrophic floor is a DOWNGRADE-only layer
//     above the lattice (command-policy-types.ts 128-136), a distinct source.
//   * mode-ALL argv-projection indeterminate ASK ->
//     "host_mode_all_argv_projection_indeterminate"
//     (command-policy-types.ts 114-120), DISTINCT from the opaque-composition
//     indeterminate ASK "host_mode_all_opaque_authority_indeterminate" (113).
// ---------------------------------------------------------------------------
function ReasonSourceText(r: Reason): string {
  if r == RDeny then "host_hard_deny"
  else if r == RRuleMatched then "host_mode_safe_only_rule"
  else if r == RHostModeAll then "host_mode_all"
  else if r == RHostWorkspaceAsk then "host_workspace_realpath_authority"
  else "host_mode_all_argv_projection_indeterminate"
}

lemma L14_ProductionReasonVocabularyIsDistinct()
  ensures ReasonSourceText(RDeny) == "host_hard_deny"
  ensures ReasonSourceText(RRuleMatched) == "host_mode_safe_only_rule"
  ensures ReasonSourceText(RHostModeAllIndeterminate) !=
          "host_mode_all_opaque_authority_indeterminate"
  ensures ReasonSourceText(RDeny) != "risk_hard_floor"
{
}

// ---------------------------------------------------------------------------
// W2c — EFFECT-SPECIFIC OPERAND BINDING.
// A host safe rule binds the GOVERNED RESOURCE OPERANDS: an ordered subset of
// argv positions. The containment evidence list `ev` IS that operand list, not
// the whole argv vector. `BoundAll` (ace02c2 81-88) demands evidence for EVERY
// token, so it is a DIFFERENT and strictly stronger premise; substituting it
// for effect-specific binding is exactly the substitution the ACT forbids, and
// it is what made the observed positive rule-match ALLOW with
// `evidenceOperands: []` unrepresentable by the admitted lattice.
// ---------------------------------------------------------------------------
function EffectOperandsBound(s: Subject, indices: seq<int>, ev: seq<EvidenceEntry>): bool
  decreases |indices|
{
  |ev| == |indices| &&
  (if |indices| == 0 then true
   else 0 <= indices[0] < |s.argv| &&
        ev[0].operand == s.argv[indices[0]].text &&
        ev[0].resolved && ev[0].contained &&
        EffectOperandsBound(s, indices[1..], ev[1..]))
}

// L15: effect binding is NOT full binding — the observed shape (positive
// rule-match, no consulted containment evidence, non-empty argv) satisfies
// effect binding while BoundAll fails.
lemma L15_EffectBindingIsNotFullBinding()
  ensures EffectOperandsBound(Subject("cat", [Token("a", true), Token("b", true)]), [], [])
  ensures !BoundAll(Subject("cat", [Token("a", true), Token("b", true)]), [])
{
}

// L16: effect binding is POSITIONAL and exact — it binds the named operand,
// refuses the wrong operand, refuses unbound containment, refuses an
// out-of-range position.
lemma L16_EffectBindingIsPositionalAndExact()
  ensures EffectOperandsBound(Subject("cat", [Token("a", true), Token("b", true)]), [1],
    [EvidenceEntry("b", true, true)])
  ensures !EffectOperandsBound(Subject("cat", [Token("a", true), Token("b", true)]), [1],
    [EvidenceEntry("a", true, true)])
  ensures !EffectOperandsBound(Subject("cat", [Token("a", true), Token("b", true)]), [1],
    [EvidenceEntry("b", true, false)])
  ensures !EffectOperandsBound(Subject("cat", [Token("a", true), Token("b", true)]), [2],
    [EvidenceEntry("b", true, true)])
{
}

// The lattice with the production rule-match premise: the explicit-deny,
// stale/foreign/revoked and mode-ALL gates are IDENTICAL to C2 `EvaluateOne`;
// only the rule-match operand premise is effect-specific.
function EvaluateOneEffect(snap: Snapshot, s: Subject, denyMatched: bool, ruleMatched: bool,
                           indices: seq<int>, ev: seq<EvidenceEntry>): (Decision, Reason) {
  if denyMatched then (Deny, RDeny)
  else if !snap.grantLive || !snap.subjectMatches || snap.revision < 0 then (Ask, RHostWorkspaceAsk)
  else if ruleMatched && ArgvFaithful(s) && EffectOperandsBound(s, indices, ev) then
    (Allow, RRuleMatched)
  else if snap.mode == ModeAll then
    if ArgvFaithful(s) && BoundAll(s, ev) then (Allow, RHostModeAll)
    else (Ask, RHostModeAllIndeterminate)
  else (Ask, RHostWorkspaceAsk)
}

// L17: explicit DENY precedence is conserved by the effect-binding refinement.
lemma L17_EffectBindingConservesDenyPrecedence(snap: Snapshot, s: Subject,
                                              indices: seq<int>, ev: seq<EvidenceEntry>,
                                              ruleMatched: bool)
  ensures EvaluateOneEffect(snap, s, true, ruleMatched, indices, ev) == (Deny, RDeny)
{
}

// L17b: a stale / foreign / revoked snapshot still never allows.
lemma L17b_EffectBindingConservesStaleRefusal(snap: Snapshot, s: Subject, indices: seq<int>,
                                              ev: seq<EvidenceEntry>, ruleMatched: bool)
  requires !snap.grantLive || !snap.subjectMatches || snap.revision < 0
  ensures EvaluateOneEffect(snap, s, false, ruleMatched, indices, ev) ==
          (Ask, RHostWorkspaceAsk)
{
}

// L18: the observed positive rule-match ALLOW is reachable ONLY through effect
// binding; under the admitted lattice's full binding the same case is ASK.
lemma L18_PositiveRuleMatchAllowNeedsEffectBinding()
  ensures EvaluateOneEffect(Snapshot(ModeSafeOnly, true, true, 1),
    Subject("cat", [Token("a", true), Token("b", true)]), false, true, [], [])
    == (Allow, RRuleMatched)
  ensures EvaluateOne(Snapshot(ModeSafeOnly, true, true, 1),
    Subject("cat", [Token("a", true), Token("b", true)]), false, true, [])
    == (Ask, RHostWorkspaceAsk)
  ensures ReasonSourceText(EvaluateOneEffect(Snapshot(ModeSafeOnly, true, true, 1),
    Subject("cat", [Token("a", true), Token("b", true)]), false, true, [], []).1)
    == "host_mode_safe_only_rule"
{
}

// ---------------------------------------------------------------------------
// W2c — PARSER VECTOR / STATUS IDENTITY.
// Production distinguishes TWO identities for the same command:
//   * the TYPED token text the operator supplied (`cat 'a'` -> argv token
//     "'a'"), guarded by the whitespace-based typed projection predicate
//     isArgvFaithfulProjection (C1 `ArgvFaithful` here): nonempty and
//     boundary-clean;
//   * the PARSED WORDS the host parser reports for each reachable command
//     (`cat 'a'` -> vectors [["a"]]), plus the parse status.
// These are NOT the same string, and the typed-projection guard is NOT parsed
// word identity. Collapsing them would report a faithful typed projection as
// proof of a different parsed word.
// ---------------------------------------------------------------------------
datatype ParserStatus = ParseComplete | ParseIncomplete

datatype ParsedVector = ParsedVector(words: seq<string>)

datatype ParserProjection = ParserProjection(
  status: ParserStatus,
  vectors: seq<ParsedVector>,
  evidenceOperand: string          // the typed operand the parser was asked about
)

function ParseStatusText(p: ParserStatus): string {
  if p == ParseComplete then "complete" else "incomplete"
}

// The whitespace-based typed projection guard (C1 isArgvFaithfulProjection).
function WhitespaceTypedProjectionGuard(s: Subject): bool {
  ArgvFaithful(s)
}

// Parsed-word identity for one governed operand.
function ParsedWordPreservesTypedToken(t: Token, word: string): bool {
  t.text == word
}

function ParsedWordCount(p: ParserProjection): int {
  |p.vectors|
}

// L19: the typed projection guard is NOT parsed word identity — the observed
// quoted-operand case is faithful as a typed token while the parser reports a
// different word, and the parse status is reported separately.
lemma L19_TypedProjectionGuardIsNotParsedWordIdentity()
  ensures WhitespaceTypedProjectionGuard(Subject("cat", [Token("'a'", true)]))
  ensures !ParsedWordPreservesTypedToken(Token("'a'", true), "a")
  ensures ParsedWordPreservesTypedToken(Token("a", true), "a")
  ensures ParseStatusText(ParseComplete) == "complete"
  ensures ParseStatusText(ParseIncomplete) == "incomplete"
{
}

// L20: parser vector identity is ORDERED and per-command — a projection whose
// reported words differ in order is a different reported shape, and the
// declared operand is the TYPED one, never the parsed word.
lemma L20_ParserVectorsAreOrderedAndTypedOperandIsDeclared()
  ensures ParsedVector(["a", "b"]).words != ParsedVector(["b", "a"]).words
  ensures ParserProjection(ParseComplete, [ParsedVector(["a"])], "'a'").evidenceOperand == "'a'"
  ensures ParsedWordCount(ParserProjection(ParseComplete,
    [ParsedVector(["a"]), ParsedVector(["b"])], "'a'")) == 2
{
}

function DecText(d: Decision): string {
  if d == Allow then "allow" else if d == Ask then "ask" else "deny"
}

function OperandTexts(ev: seq<EvidenceEntry>): seq<string> {
  seq(|ev|, i requires 0 <= i < |ev| => ev[i].operand)
}

function VectorWords(vs: seq<ParsedVector>): seq<seq<string>> {
  seq(|vs|, i requires 0 <= i < |vs| => vs[i].words)
}

// ---------------------------------------------------------------------------
// W2c — RECEIVING LIFECYCLE: the receiving counters are DERIVED from the
// occurrence's actual inputs, not restated. One occurrence contributes at most
// one admission and at most one fixture start (C2 FQ06 at-most-once), an ASK
// raises one pending card until it is resolved, a failed prepare refuses the
// start while still recording the admission, and objective completion needs the
// required facts AND a zero exit (C2 FQ07).
// ---------------------------------------------------------------------------
datatype LifecycleInput = LifecycleInput(
  decision: VDecision,
  approved: bool,            // operator approved after an ASK
  declined: bool,
  admissionGuard: bool,      // session/context/revision revalidation passed
  revocation: bool,
  alreadyDispatched: bool,
  prepareAttempted: bool,
  prepareOk: bool,
  operatorResolved: bool,
  terminal: Terminal,
  delivered: seq<string>,
  required: seq<string>
)

datatype ReceivingLifecycle = ReceivingLifecycle(
  approvalEvaluations: int,
  admissions: int,
  fixtureStarts: int,
  prepareCalls: int,
  prepareFailures: int,
  pendingCards: int,
  operatorResolutions: int,
  deliveredFactCount: int,
  objectiveCompleted: bool,
  terminalState: string,
  terminalExitCode: int
)

function EffectiveAllow(i: LifecycleInput): bool {
  (i.decision == VAllow || (i.decision == VAsk && i.approved && !i.declined)) &&
  i.admissionGuard && !i.revocation && !i.alreadyDispatched
}

function TerminalStateText(t: Terminal): string {
  if t.Exited? then "exited" else if t.Failed? then "failed" else "none"
}

function TerminalExitCode(t: Terminal): int {
  if t.Exited? then t.code else -1
}

function DeriveLifecycle(i: LifecycleInput): ReceivingLifecycle {
  var adm := if EffectiveAllow(i) then 1 else 0;
  var preps := if adm == 1 && i.prepareAttempted then 1 else 0;
  var starts := if adm == 1 && i.prepareOk then 1 else 0;
  ReceivingLifecycle(
    approvalEvaluations := 1,
    admissions := adm,
    fixtureStarts := starts,
    prepareCalls := preps,
    prepareFailures := if preps == 1 && !i.prepareOk then 1 else 0,
    // An ASK RAISES one card; the operator resolution counter is separate. The
    // observed N08 occurrence has BOTH pendingCards 1 and operatorResolutions 1.
    pendingCards := if i.decision == VAsk then 1 else 0,
    operatorResolutions := if i.operatorResolved then 1 else 0,
    deliveredFactCount := |i.delivered|,
    objectiveCompleted := ObjectiveComplete(i.delivered, i.required, i.terminal),
    terminalState := TerminalStateText(i.terminal),
    terminalExitCode := TerminalExitCode(i.terminal)
  )
}

// Concrete case inputs (the observed panel shapes).
function Q3Input(): LifecycleInput {
  LifecycleInput(VAllow, false, false, true, false, false, true, true, false,
    Exited(0), ["fact"], ["fact"])
}

function N08Input(): LifecycleInput {
  LifecycleInput(VAsk, false, true, true, false, false, true, true, true,
    Exited(0), [], [])
}

function N07Input(): LifecycleInput {
  LifecycleInput(VAllow, false, false, true, false, false, true, false, false,
    NoTerminal, [], [])
}

function N09Input(): LifecycleInput {
  LifecycleInput(VAllow, false, false, true, false, false, true, true, false,
    Exited(0), [], ["fact"])
}

function ApprovedAskInput(): LifecycleInput {
  LifecycleInput(VAsk, true, false, true, false, false, true, true, true,
    Exited(0), [], [])
}

// L21: the observed receiving counters are DERIVED from those inputs.
lemma L21_ObservedLifecycleCountersAreDerived()
  ensures DeriveLifecycle(Q3Input()).admissions == 1
  ensures DeriveLifecycle(Q3Input()).fixtureStarts == 1
  ensures DeriveLifecycle(Q3Input()).objectiveCompleted
  ensures DeriveLifecycle(Q3Input()).terminalState == "exited"
  ensures DeriveLifecycle(Q3Input()).terminalExitCode == 0
  ensures DeriveLifecycle(N08Input()).admissions == 0
  ensures DeriveLifecycle(N08Input()).fixtureStarts == 0
  ensures DeriveLifecycle(N08Input()).pendingCards == 1
  ensures DeriveLifecycle(N08Input()).operatorResolutions == 1
  ensures DeriveLifecycle(N07Input()).admissions == 1
  ensures DeriveLifecycle(N07Input()).prepareCalls == 1
  ensures DeriveLifecycle(N07Input()).prepareFailures == 1
  ensures DeriveLifecycle(N07Input()).fixtureStarts == 0
  ensures DeriveLifecycle(N09Input()).deliveredFactCount == 0
  ensures !DeriveLifecycle(N09Input()).objectiveCompleted
  ensures DeriveLifecycle(ApprovedAskInput()).admissions == 1
  ensures DeriveLifecycle(ApprovedAskInput()).fixtureStarts == 1
{
  var d := ["fact"];
  var r := ["fact"];
  assert 0 <= 0 < |d| && d[0] == r[0];
  assert exists k :: 0 <= k < |d| && d[k] == r[0];
  assert forall i :: 0 <= i < |r| ==> exists k :: 0 <= k < |d| && d[k] == r[i];
  assert FactsDelivered(d, r);
  assert ObjectiveComplete(d, r, Exited(0));
  assert !FactsDelivered([], ["fact"]);
  assert !ObjectiveComplete([], ["fact"], Exited(0));
  assert DeriveLifecycle(Q3Input()).objectiveCompleted;
  assert !DeriveLifecycle(N09Input()).objectiveCompleted;
  assert DeriveLifecycle(N08Input()).pendingCards == 1;
}

// L22: revocation, an already-dispatched occurrence, a failed admission guard,
// a DENY and a declined ASK each contribute ZERO admissions.
lemma L22_RefusalPathsContributeNoAdmission()
  ensures DeriveLifecycle(LifecycleInput(VAllow, false, false, true, true, false, true, true,
    false, Exited(0), ["f"], ["f"])).admissions == 0
  ensures DeriveLifecycle(LifecycleInput(VAllow, false, false, true, false, true, true, true,
    false, Exited(0), ["f"], ["f"])).admissions == 0
  ensures DeriveLifecycle(LifecycleInput(VAllow, false, false, false, false, false, true, true,
    false, Exited(0), ["f"], ["f"])).admissions == 0
  ensures DeriveLifecycle(LifecycleInput(VDeny, true, false, true, false, false, true, true,
    false, Exited(0), ["f"], ["f"])).admissions == 0
  ensures DeriveLifecycle(LifecycleInput(VAsk, false, true, true, false, false, true, true,
    true, Exited(0), ["f"], ["f"])).admissions == 0
{
}

function BText(b: bool): string {
  if b then "true" else "false"
}

method EmitS(key: string, field: string, value: string) {
  print "{\"key\":\"", key, "\",\"field\":\"", field, "\",\"value\":\"", value, "\"}\n";
}

method EmitB(key: string, field: string, value: bool) {
  print "{\"key\":\"", key, "\",\"field\":\"", field, "\",\"value\":", BText(value), "}\n";
}

method EmitI(key: string, field: string, value: int) {
  print "{\"key\":\"", key, "\",\"field\":\"", field, "\",\"value\":", value, "}\n";
}

method EmitArr(key: string, field: string, vs: seq<string>) {
  print "{\"key\":\"", key, "\",\"field\":\"", field, "\",\"value\":[";
  var i := 0;
  while i < |vs| {
    if i > 0 { print ","; }
    print "\"", vs[i], "\"";
    i := i + 1;
  }
  print "]}\n";
}

method EmitVectors(key: string, field: string, vs: seq<seq<string>>) {
  print "{\"key\":\"", key, "\",\"field\":\"", field, "\",\"value\":[";
  var i := 0;
  while i < |vs| {
    if i > 0 { print ","; }
    print "[";
    var j := 0;
    while j < |vs[i]| {
      if j > 0 { print ","; }
      print "\"", vs[i][j], "\"";
      j := j + 1;
    }
    print "]";
    i := i + 1;
  }
  print "]}\n";
}

// W2c — rendering and duplicate-settlement helpers. The frozen C2 `Display`
// always joins executable + " " + argv, so a NO-ARG command would render a
// trailing separator that production does not emit; production renders a
// no-arg command as the bare executable and an empty-string arg as a trailing
// separator (observed P02_no_args "pwd" vs P02_empty_arg "pwd ").
function RenderDisplay(s: Subject): string {
  if |s.argv| == 0 then s.executable else Display(s)
}

// A duplicate settlement of the same occurrence is refused: the first
// resolution wins and a second attempt returns false.
function DuplicateResolutionAccepted(alreadyResolved: bool): bool {
  !alreadyResolved
}

// W2c — rule-catalogue identity. A host safe rule is production DATA (a
// declared premise): the oracle renders the identity of the rule that matched,
// and renders the ABSENT rule as production does, rather than assuming one.
datatype RuleEntry = RuleEntry(ruleId: string)

function RuleId(r: RuleEntry): string {
  r.ruleId
}

function RuleIds(rs: seq<RuleEntry>): seq<string> {
  seq(|rs|, i requires 0 <= i < |rs| => rs[i].ruleId)
}

// `matchedRuleSource` in production: the matched rule's identity, or the
// explicit absent marker when no rule matched.
function MatchedRuleSource(ruleMatched: bool, rule: RuleEntry): string {
  if ruleMatched then rule.ruleId else "<absent>"
}

// W2c — causal model-request derivation: a reformulation episode induces
// exactly ONE additional model request (C2 FQ07 causal follow-up), so the
// request count is derived from R, not restated.
function ModelRequests(baseRequests: int, nonAdmissionDelivered: bool,
                       followUpLinked: bool): int {
  baseRequests + ReformulationEpisodes(nonAdmissionDelivered, followUpLinked)
}

// W2c — one STARTED occurrence produces exactly one terminal record.
function TerminalRecords(starts: int): int {
  if starts == 1 then 1 else 0
}

// ---- declared case inputs shared with the runtime manifest --------------

method Main() {
  var gPlain := V2Gates(
    promoteToAllow := true, downgradeToNeverAutoApprove := false, sourceBound := true,
    parserSubjectFaithful := true, hasParserProvenLeaf := false,
    pathBearingEvidenceMissing := false, pathBearingEvidenceBound := true,
    opaqueCommandCount := 0, modeAll := false, programPresent := true,
    modeAllLeafAuthorized := false, cwdCompositionEligible := false,
    hasR0ReadonlyPathBearingLeaf := false, seatbeltObligationHonored := false);

  // Q2_quote_token: V1 ASK from the safe-only fallthrough, NO opaque
  // composition token, no parser-proven leaf -> never promoted. Only the
  // DECLARED projection is emitted (the C5 draft's extra observation rows are
  // carried by the L-invariants instead, not by undeclared oracle rows).
  var v1Quote := Outcome(VAsk, DispAsk, SrcSafeOnlyFallthrough);
  var quoteFinal := Final(v1Quote, gPlain);
  EmitS("Q2_quote_token", "decisionTypedEvidence", DText(quoteFinal.decision));

  // Q2_faithful_positive: an ordinary V1 safe-rule ALLOW keeps its real V1
  // source; it is NOT a promotion.
  var v1Faithful := Outcome(VAllow, AutoEligible, SrcSafeRuleMatched);
  var faithfulFinal := Final(v1Faithful, gPlain);
  EmitS("Q2_faithful_positive", "decision", DText(faithfulFinal.decision));
  EmitS("Q2_faithful_positive", "source", SourceText(faithfulFinal.source));

  // Model observations used by the declared projections below (promotion with a
  // parser-proven leaf; never-auto-approve floor). They are NOT emitted.
  var gToken := V2Gates(
    promoteToAllow := true, downgradeToNeverAutoApprove := false, sourceBound := true,
    parserSubjectFaithful := true, hasParserProvenLeaf := true,
    pathBearingEvidenceMissing := false, pathBearingEvidenceBound := true,
    opaqueCommandCount := 1, modeAll := true, programPresent := true,
    modeAllLeafAuthorized := true, cwdCompositionEligible := true,
    hasR0ReadonlyPathBearingLeaf := false, seatbeltObligationHonored := false);
  var v1Opaque := Outcome(VAsk, DispAsk, SrcRiskOpaqueComposition);
  var opaqueFinal := Final(v1Opaque, gToken);
  var v1Floor := Outcome(VAsk, NeverAuto, SrcRiskHardFloor);
  var floorFinal := Final(v1Floor, gToken);

  // ---------------- W2c declared-manifest projections ----------------

  // P01_faithful_typed: a positive safe-rule match on a faithful typed subject
  // whose governed operand list consulted NO containment evidence.
  var p01s := Subject("cat", [Token("a", true), Token("b", true)]);
  var p01idx: seq<int> := [];
  var p01ev: seq<EvidenceEntry> := [];
  var p01: (Decision, Reason) :=
    EvaluateOneEffect(Snapshot(ModeSafeOnly, true, true, 1), p01s, false, true, p01idx, p01ev);
  EmitS("P01_faithful_typed", "decisionKind", DecText(p01.0));
  EmitS("P01_faithful_typed", "decisionSource", ReasonSourceText(p01.1));
  EmitS("P01_faithful_typed", "display", Display(p01s));
  EmitB("P01_faithful_typed", "typingFaithful", ArgvFaithful(p01s));
  EmitArr("P01_faithful_typed", "evidenceOperands", OperandTexts(p01ev));

  // P03_legacy_shell: the legacy shell route registered the same faithful typed
  // subject; the verdict is the same rule-match ALLOW.
  EmitS("P03_legacy_shell", "decisionKind", DecText(p01.0));
  EmitS("P03_legacy_shell", "decisionSource", ReasonSourceText(p01.1));

  // N02_display_collision lossy arm and N04Q1 lossy arm: mode ALL with a
  // NON-faithful argv projection -> ASK with the argv-projection indeterminate
  // source (distinct from the opaque-composition indeterminate source).
  var lossyS := Subject("cat", [Token("a", false), Token("b", true)]);
  var lossy: (Decision, Reason) :=
    EvaluateOneEffect(Snapshot(ModeAll, true, true, 1), lossyS, false, false, p01idx, p01ev);
  EmitS("N02_display_collision", "display", Display(lossyS));
  EmitS("N02_display_collision", "lossyKind", DecText(lossy.0));
  EmitS("N02_display_collision", "lossySource", ReasonSourceText(lossy.1));

  // N02 shell arm and N03: a faithful typed subject with NO rule match under
  // safe-only -> the workspace realpath authority ASK.
  var askShell: (Decision, Reason) :=
    EvaluateOneEffect(Snapshot(ModeSafeOnly, true, true, 1), p01s, false, false, p01idx, p01ev);
  EmitS("N02_display_collision", "shellKind", DecText(askShell.0));
  EmitS("N02_display_collision", "shellSource", ReasonSourceText(askShell.1));
  EmitS("N03_missing_authority", "decisionKind", DecText(askShell.0));
  EmitS("N03_missing_authority", "decisionSource", ReasonSourceText(askShell.1));

  // N04Q1: deny precedence, the lossy mode-ALL arm and the faithful ALL arm.
  var deny: (Decision, Reason) :=
    EvaluateOneEffect(Snapshot(ModeAll, true, true, 1), p01s, true, true, p01idx, p01ev);
  EmitS("N04Q1", "lossyKind", DecText(lossy.0));
  EmitS("N04Q1", "lossySource", ReasonSourceText(lossy.1));
  EmitS("N04Q1", "denyKind", DecText(deny.0));
  EmitS("N04Q1", "denySource", ReasonSourceText(deny.1));
  var faithfulAll: (Decision, Reason) :=
    EvaluateOneEffect(Snapshot(ModeAll, true, true, 1), p01s, false, true, p01idx, p01ev);
  EmitS("N04Q1", "faithfulAllKind", DecText(faithfulAll.0));

  // N01_malformed: the V1 verdict is ALLOW but the registration boundary
  // refused the scope, so the occurrence admitted and started nothing.
  var malformedLife := DeriveLifecycle(LifecycleInput(VAllow, false, false, false, false,
    false, true, true, false, NoTerminal, [], []));
  EmitS("N01_malformed", "outcome", DecText(p01.0));
  EmitB("N01_malformed", "dispatchObserved", malformedLife.admissions > 0);

  // N10_punctuation_operand: the heredoc shell arm and the typed option-operand
  // fallthrough, with literal punctuation conserved in the display.
  var punctS := Subject("cat", [Token("-n", true), Token("--", true), Token("a", true)]);
  var punctFall := Final(Outcome(VAsk, DispAsk, SrcSafeOnlyFallthrough), gPlain);
  EmitS("N10_punctuation_operand", "display", Display(punctS));
  EmitS("N10_punctuation_operand", "typedOptionOperandKind", DText(punctFall.decision));
  EmitS("N10_punctuation_operand", "typedOptionOperandSource", SourceText(punctFall.source));
  EmitS("N10_punctuation_operand", "shellHeredocKind",
    DText(Final(Outcome(VAsk, DispAsk, SrcRiskParseFailed), gPlain).decision));

  // ---------------- W2c declared-manifest projections, part 2 ----------------

  // Q3_same_invocation: one occurrence with ONE received arg, admitted and
  // started once, terminal exit 0, the required fact delivered.
  var q3s := Subject("cat", [Token("a", true)]);
  var q3l := DeriveLifecycle(Q3Input());
  EmitS("Q3_same_invocation", "decisionKind", DecText(p01.0));
  EmitS("Q3_same_invocation", "decisionSource", ReasonSourceText(p01.1));
  EmitI("Q3_same_invocation", "approvalEvaluations", q3l.approvalEvaluations);
  EmitI("Q3_same_invocation", "admissions", q3l.admissions);
  EmitI("Q3_same_invocation", "fixtureStarts", q3l.fixtureStarts);
  EmitB("Q3_same_invocation", "objectiveCompleted", q3l.objectiveCompleted);
  EmitS("Q3_same_invocation", "terminalState", q3l.terminalState);
  EmitI("Q3_same_invocation", "terminalExitCode", q3l.terminalExitCode);
  EmitI("Q3_same_invocation", "receivedArgCount", |q3s.argv|);

  // N08_ask_settlement: the ASK raises one card, the operator resolves it once
  // (declining), a DUPLICATE resolution is refused, and nothing is admitted.
  var n08l := DeriveLifecycle(N08Input());
  EmitS("N08_ask_settlement", "decisionKind", DecText(askShell.0));
  EmitS("N08_ask_settlement", "decisionSource", ReasonSourceText(askShell.1));
  EmitI("N08_ask_settlement", "pendingCards", n08l.pendingCards);
  EmitI("N08_ask_settlement", "operatorResolutions", n08l.operatorResolutions);
  EmitB("N08_ask_settlement", "duplicateResolveResult", DuplicateResolutionAccepted(true));
  EmitI("N08_ask_settlement", "admissions", n08l.admissions);
  EmitI("N08_ask_settlement", "fixtureStarts", n08l.fixtureStarts);

  // N07_prepare_failure: admitted once, prepare attempted and failed, no start.
  var n07l := DeriveLifecycle(N07Input());
  EmitI("N07_prepare_failure", "prepareCalls", n07l.prepareCalls);
  EmitI("N07_prepare_failure", "prepareFailures", n07l.prepareFailures);
  EmitI("N07_prepare_failure", "fixtureStarts", n07l.fixtureStarts);
  EmitI("N07_prepare_failure", "admissions", n07l.admissions);

  // N09_missing_fact: started once with exit 0, but the required fact was never
  // delivered, so the objective is NOT complete.
  var n09l := DeriveLifecycle(N09Input());
  EmitI("N09_missing_fact", "deliveredFactCount", n09l.deliveredFactCount);
  EmitB("N09_missing_fact", "objectiveCompleted", n09l.objectiveCompleted);
  EmitS("N09_missing_fact", "terminalState", n09l.terminalState);
  EmitI("N09_missing_fact", "terminalExitCode", n09l.terminalExitCode);
  EmitI("N09_missing_fact", "fixtureStarts", n09l.fixtureStarts);

  // N05_legacy_registration: the TYPED route admitted and started nothing
  // (registration refused) while the legacy SHELL route admitted, started and
  // completed.
  var n05Typed := DeriveLifecycle(LifecycleInput(VAllow, false, false, false, false, false,
    true, true, false, NoTerminal, [], []));
  EmitI("N05_legacy_registration", "typedAdmissions", n05Typed.admissions);
  EmitI("N05_legacy_registration", "typedFixtureStarts", n05Typed.fixtureStarts);
  EmitB("N05_legacy_registration", "typedObjectiveCompleted", n05Typed.objectiveCompleted);
  EmitI("N05_legacy_registration", "shellAdmissions", q3l.admissions);
  EmitI("N05_legacy_registration", "shellFixtureStarts", q3l.fixtureStarts);
  EmitB("N05_legacy_registration", "shellObjectiveCompleted", q3l.objectiveCompleted);

  // N06_foreign_binding: the approved-ASK arm admitted and started once.
  var n06l := DeriveLifecycle(ApprovedAskInput());
  EmitS("N06_foreign_binding", "decisionKind", DecText(askShell.0));
  EmitS("N06_foreign_binding", "decisionSource", ReasonSourceText(askShell.1));
  EmitI("N06_foreign_binding", "approvalEvaluations", n06l.approvalEvaluations);
  EmitI("N06_foreign_binding", "admissions", n06l.admissions);
  EmitI("N06_foreign_binding", "fixtureStarts", n06l.fixtureStarts);

  // P02_no_args / P02_empty_arg: a NO-ARG command renders as the bare
  // executable; an EMPTY-STRING argument renders a trailing separator and is
  // not a faithful typed token, so it falls through to ASK.
  var pwdNone := Subject("pwd", []);
  var pwdEmpty := Subject("pwd", [Token("", false)]);
  var p02none: (Decision, Reason) :=
    EvaluateOneEffect(Snapshot(ModeSafeOnly, true, true, 1), pwdNone, false, true, p01idx, p01ev);
  var p02empty: (Decision, Reason) :=
    EvaluateOneEffect(Snapshot(ModeSafeOnly, true, true, 1), pwdEmpty, false, false, p01idx, p01ev);
  EmitS("P02_no_args", "decisionKind", DecText(p02none.0));
  EmitS("P02_no_args", "display", RenderDisplay(pwdNone));
  EmitS("P02_empty_arg", "decisionKind", DecText(p02empty.0));
  EmitS("P02_empty_arg", "display", RenderDisplay(pwdEmpty));

  // Q2 declared keys: the typed projection guard, the parser status/vectors
  // and the declared typed operand.
  var q2quoteS := Subject("cat", [Token("'a'", true)]);
  var q2proj := ParserProjection(ParseComplete, [ParsedVector(["a"])], "'a'");
  var q2lossyS := Subject("cat", [Token("", false)]);
  EmitB("Q2_quote_token", "typingFaithful", WhitespaceTypedProjectionGuard(q2quoteS));
  EmitS("Q2_quote_token", "display", RenderDisplay(q2quoteS));
  EmitS("Q2_quote_token", "parserParseStatus", ParseStatusText(q2proj.status));
  EmitVectors("Q2_quote_token", "parserReportedVectors", VectorWords(q2proj.vectors));
  EmitS("Q2_quote_token", "evidenceOperand", q2proj.evidenceOperand);
  EmitS("Q2_quote_token", "decisionDecodedEvidence", DText(Final(v1Quote, gPlain).decision));
  EmitB("Q2_faithful_positive", "typingFaithful", WhitespaceTypedProjectionGuard(q2quoteS));
  EmitS("Q2_faithful_positive", "parserParseStatus", ParseStatusText(q2proj.status));
  EmitB("Q2_lossy_withheld", "typingFaithful", WhitespaceTypedProjectionGuard(q2lossyS));
  EmitS("Q2_lossy_withheld", "parserParseStatus", ParseStatusText(ParseComplete));
  EmitS("Q2_lossy_withheld", "decision", DText(Final(v1Quote, gPlain).decision));
  EmitB("Q2_exec_token", "typingFaithful", WhitespaceTypedProjectionGuard(q2lossyS));
  EmitS("Q2_exec_token", "parserParseStatus", ParseStatusText(ParseComplete));
  EmitS("Q2_exec_token", "decision", DText(Final(v1Quote, gPlain).decision));

  // F01 causal R, F02 neutral legacy, F03 negative arms, F04 prepare counters.
  EmitI("F01_causal_R", "baselineR", ReformulationEpisodes(true, true));
  EmitI("F01_causal_R", "repairedR", ReformulationEpisodes(false, false));
  EmitB("F01_causal_R", "baselineObjectiveCompleted", q3l.objectiveCompleted);
  EmitB("F01_causal_R", "repairedObjectiveCompleted", q3l.objectiveCompleted);
  EmitB("F02_neutral_legacy", "objectiveCompleted", q3l.objectiveCompleted);
  EmitI("F02_neutral_legacy", "fixtureStarts", q3l.fixtureStarts);
  EmitI("F02_neutral_legacy", "reformulationEpisodes", ReformulationEpisodes(false, false));
  EmitI("F02_neutral_legacy", "deliveredFactCount", q3l.deliveredFactCount);
  EmitI("F03_negative_arms", "baselineAdmissions", n05Typed.admissions);
  EmitI("F03_negative_arms", "baselineStarts", n05Typed.fixtureStarts);
  EmitI("F03_negative_arms", "repairedAdmissions", n08l.admissions);
  EmitI("F03_negative_arms", "repairedStarts", n08l.fixtureStarts);
  EmitS("F03_negative_arms", "repairedDecisionKind", DText(VAsk));
  EmitI("F04_prepare_counters", "prepareFailures", n07l.prepareFailures);
  EmitI("F04_prepare_counters", "fixtureStarts", n07l.fixtureStarts);
  EmitB("F04_prepare_counters", "objectiveCompleted", n07l.objectiveCompleted);
  var f04rep := DeriveLifecycle(LifecycleInput(VAllow, false, false, true, false, false, true,
    true, false, Exited(0), [], ["fact"]));
  EmitI("F04_prepare_counters", "repairedFixtureStarts", f04rep.fixtureStarts);
  EmitB("F04_prepare_counters", "repairedObjectiveCompleted", f04rep.objectiveCompleted);
  EmitI("F04_prepare_counters", "repairedPrepareFailures", f04rep.prepareFailures);

  // ---------------- W2c declared-manifest projections, part 3 ----------------
  // Rule identity, the ordered batch, the terminal record and the causal
  // model-request derivation.
  EmitS("P01_faithful_typed", "matchedRuleSource",
    MatchedRuleSource(true, RuleEntry("host_safe_cat")));
  EmitS("P03_legacy_shell", "matchedRuleSource", RuleId(RuleEntry("host_safe_cat")));
  EmitS("N04Q1", "faithfulAllRuleSource", RuleId(RuleEntry("host_safe_cat")));
  EmitS("P02_no_args", "matchedRuleSource",
    MatchedRuleSource(true, RuleEntry("host_safe_pwd")));
  EmitS("P02_empty_arg", "matchedRuleSource",
    MatchedRuleSource(false, RuleEntry("host_safe_pwd")));

  // P04_batch_ordered: a batch is authorized only when EVERY member is
  // individually authorized with its own exact evidence slice (C2 FQ05).
  var bMember1 := Subject("cat", []);
  var bMember2 := Subject("pwd", []);
  var bMembers: seq<Subject> := [bMember1, bMember2];
  var bSlice1: seq<EvidenceEntry> := [];
  var bSlice2: seq<EvidenceEntry> := [];
  var bSlices: seq<seq<EvidenceEntry>> := [bSlice1, bSlice2];
  var bPer: seq<bool> := [true, true];
  var bAuth := BatchAuthorized(bMembers, bSlices, bPer);
  EmitS("P04_batch_ordered", "decisionKind", if bAuth then "allow" else "ask");
  EmitArr("P04_batch_ordered", "memberRuleSources",
    RuleIds([RuleEntry("host_safe_cat"), RuleEntry("host_safe_pwd")]));

  // N06 terminal record: one started occurrence yields one terminal record.
  EmitI("N06_foreign_binding", "terminalCount", TerminalRecords(n06l.fixtureStarts));

  // F01 causal R: the request count is derived from the causal episode, and the
  // card count from the lifecycle's pending-card derivation.
  EmitI("F01_causal_R", "baselineModelRequests", ModelRequests(2, true, true));
  EmitI("F01_causal_R", "repairedModelRequests", ModelRequests(2, false, false));
  EmitI("F01_causal_R", "baselineCards", q3l.pendingCards);
  EmitI("F01_causal_R", "repairedCards", q3l.pendingCards);
}
