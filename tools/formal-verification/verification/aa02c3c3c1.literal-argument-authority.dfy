// ACT-CLINEMM-AA-02-C3-C3-C1-STATIC-ARGUMENT-AUTHORITY-FORMAL-LIFECYCLE-CLOSURE-01
//
// LITERAL-ARGUMENT AUTHORITY CONSERVATION — the leaf-classification layer
// between the trusted parser AST and the AA-02-C2 / C3-C1 / C3-C2 decision and
// lifecycle contracts.
//
// SCOPE (bounded). The parent models decide ONE governed command
// (`aa02c2.authority-conservation.dfy`), follow ONE occurrence lifecycle
// (`aa02c3c1.composed-lifecycle.dfy`) and fold a multi-member batch
// (`aa02c3c2.batch-authority.dfy`, INCLUDED below — reused, never restated).
// This file models ONLY the layer the AA-02-C3-C3 correction touched:
// `classifyCmd` of
// sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts.
//
// THE MODELLED CORRECTION. `renderArgv` joins `name` + `args` with spaces and
// DROPS the shell quoting the parser already resolved, so a parser-proven
// STATIC argument literal that contains a shell metacharacter (the dominant
// live Factory shape is a grep BRE alternation `'a\|b'` / `"a\|b"`) renders as
// though the metacharacter were shell syntax. Post-correction the leaf keeps
// the conservative `rendered-opaque` ASK unless EVERY argv element is
// parser-proven static (protocol v3+, argProvenance present, length-matched,
// args.length > 0, every entry "static") AND the command NAME does not render
// opaque. The AST has already fixed the operator boundaries: a real operator
// became a pipe/and/or statement or a redirect, never a `cmd.args` element.
//
// HONEST RESTRICTION. Redirects, wrappers, `eval`, `cd` and the pre-rendered
// parser-proven families (echo / stdin-only readers / find) are separate
// branches of the same function that this correction does NOT touch. They are
// modelled as per-leaf inputs (`preRefusal`, `preRefusalHard`,
// `preRenderedAuto`, `emptyRendered`) whose conservative effect is PRESERVED,
// not re-derived. The R5 hard-floor matcher and the V1 safe-rule matcher still
// run on the same rendered argv; the R0 path-authority binding gate lives in
// `command-risk.ts` and is modelled as the `pathBound` fact of the promotion
// gate. This file is NOT a shell parser, an executor or an OS sandbox.
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, no bodyless
// declaration.

include "aa02c3c2.batch-authority.dfy"

/** Argument provenance class reported by the trusted parser helper (v3+). */
datatype Prov = ProvStatic | ProvDynamic | ProvUnknown

/**
 * The shell quoting the SOURCE used to produce an argv element. The parser
 * resolves it BEFORE the classifier sees the leaf: the classifier reads argv
 * DATA and provenance, never the quote style. It is modelled (and ignored by
 * classification) solely to state P6 representation equivalence.
 */
datatype Quote = QSingle | QDouble | QNone

/**
 * The governed facts of ONE simple-command leaf at the `classifyCmd` seam.
 * Trusted parser facts: protocolVersion, argsLen, provPresent, prov.
 * Rendered-argv facts: renderedOpaque, nameOpaque (from argv DATA, quoting
 * already resolved/dropped), hardFloorMatched, hardFloorHard, safeRuleMatched.
 * Pre-rendered branches: preRefusal, preRefusalHard, preRenderedAuto,
 * emptyRendered (unchanged conservative branches).
 * Representation only: quote (never consulted by classification).
 */
datatype Leaf = Leaf(
  protocolVersion: nat,
  argsLen: nat,
  provPresent: bool,
  prov: seq<Prov>,
  quote: Quote,
  renderedOpaque: bool,
  nameOpaque: bool,
  hardFloorMatched: bool,
  hardFloorHard: bool,
  safeRuleMatched: bool,
  preRefusal: bool,
  preRefusalHard: bool,
  preRenderedAuto: bool,
  emptyRendered: bool
)
/**
 * The parser-provenance gate of production `classifyCmd`: protocol v3 or
 * newer (the authoritative `argProvenance` array exists), the array is
 * present, its length equals `args.length`, and EVERY entry is "static".
 * `Prov` is a real alphabet, not an assumed Boolean: a single `ProvDynamic`
 * or `ProvUnknown` element, a missing array or a length mismatch fails it.
 */
function ProvGate(l: Leaf): bool {
  l.protocolVersion >= 3 &&
  l.provPresent &&
  |l.prov| == l.argsLen &&
  forall i :: 0 <= i < |l.prov| ==> l.prov[i] == ProvStatic
}

/**
 * THE CORRECTED LITERAL-ARGUMENT GATE. Production additionally requires
 * `cmd.args.length > 0` before it treats a rendered-opaque leaf as literal
 * argument DATA rather than shell syntax.
 */
function ArgsParserProvenStatic(l: Leaf): bool {
  ProvGate(l) && l.argsLen > 0
}

/**
 * Leaf well-formedness — the real boundaries of the layer:
 *  (1) `renderArgv` includes the command NAME as a prefix, so an opaque name
 *      makes the rendered argv opaque too;
 *  (2) the canonical safe-rule matcher short-circuits on an opaque rendering
 *      (`findSafeRuleMatch` returns undefined), so a matched rule is never
 *      reported for an opaque render;
 *  (3) a hard floor class presupposes a hard-floor match;
 *  (4) the pre-rendered parser-proven branch (echo / stdin-only / find) is
 *      itself provenance-gated by the SAME `ProvGate`;
 *  (5) an empty rendering has no name and no argv;
 *  (6) the conservative pre-rendered refusals are disjoint from the
 *      parser-proven auto family and from the empty rendering.
 */
predicate LeafWF(l: Leaf) {
  (l.nameOpaque ==> l.renderedOpaque) &&
  (l.safeRuleMatched ==> !l.renderedOpaque) &&
  (l.hardFloorHard ==> l.hardFloorMatched) &&
  (l.preRenderedAuto ==> ProvGate(l)) &&
  (l.emptyRendered ==> (!l.renderedOpaque && !l.nameOpaque && !l.safeRuleMatched && l.argsLen == 0)) &&
  (l.preRefusal ==> !l.preRenderedAuto) &&
  (l.preRefusalHard ==> l.preRefusal) &&
  (l.preRefusal ==> !l.emptyRendered)
}

/** The leaf-classification outcome alphabet of `classifyCmd`. */
datatype LeafRisk =
  /** risk: never-auto-approve (hard floor hard / sensitive write redirect) */
  | RNeverAuto
  /** risk: auto-approve-eligible (safe rule / parser-proven family) */
  | RAuto
  /** risk: ask, source risk:hard-floor:<family> (non-hard floor) */
  | RAskHardFloor
  /** risk: ask, source rendered-opaque (unproven shell-syntax suspicion) */
  | RAskRenderedOpaque
  /** risk: ask, source no-rule-match (determinate, no positive rule) */
  | RAskNoRuleMatch
  /** risk: ask from another structural branch (wrapper/eval/redirect/cd/empty) */
  | RAskOther

function LeafRiskName(r: LeafRisk): string {
  match r
  case RNeverAuto => "never-auto-approve"
  case RAuto => "auto-approve-eligible"
  case RAskHardFloor => "risk-hard-floor"
  case RAskRenderedOpaque => "rendered-opaque"
  case RAskNoRuleMatch => "no-rule-match"
  case RAskOther => "other-ask"
}
/**
 * The post-opacity gates of `classifyCmd`: the canonical R5 hard-floor matcher
 * runs FIRST on the SAME rendered argv, then the canonical V1 safe-rule
 * matcher, then the determinate no-rule-match ASK. Unchanged by the correction.
 */
function ClassifyAfterOpacity(l: Leaf): LeafRisk {
  if l.hardFloorMatched then
    if l.hardFloorHard then RNeverAuto else RAskHardFloor
  else if l.safeRuleMatched then RAuto
  else RAskNoRuleMatch
}

/**
 * THE CORRECTED CLASSIFIER (`classifyCmd`, post C3-C3). Branch order is the
 * production order: pre-rendered structural branches -> parser-proven families
 * -> empty render -> rendered-opaque gate (CORRECTED) -> hard floor -> safe
 * rule -> no-rule-match.
 *
 * The corrected gate: when the rendered argv is opaque, the leaf is refused as
 * `rendered-opaque` UNLESS every argv element is parser-proven static AND the
 * command NAME is not opaque. Under that condition any metacharacter inside an
 * argument is DATA (the AST already fixed operator boundaries), so only the
 * NAME can still carry shell syntax — and the hard-floor / safe-rule matchers
 * still run on the same rendered argv below.
 */
function ClassifyLeaf(l: Leaf): LeafRisk {
  if l.preRefusalHard then RNeverAuto
  else if l.preRefusal then RAskOther
  else if l.preRenderedAuto then RAuto
  else if l.emptyRendered then RAskOther
  else if l.renderedOpaque then
    if !ArgsParserProvenStatic(l) || l.nameOpaque then RAskRenderedOpaque
    else ClassifyAfterOpacity(l)
  else ClassifyAfterOpacity(l)
}

/**
 * THE PRE-CORRECTION CLASSIFIER (the parent commit `451846b` behaviour): a
 * rendered-opaque argv was ALWAYS refused as `rendered-opaque`, provenance
 * ignored. Defined only for the negative controls (proof sensitivity).
 */
function ClassifyLeafPreFix(l: Leaf): LeafRisk {
  if l.preRefusalHard then RNeverAuto
  else if l.preRefusal then RAskOther
  else if l.preRenderedAuto then RAuto
  else if l.emptyRendered then RAskOther
  else if l.renderedOpaque then RAskRenderedOpaque
  else ClassifyAfterOpacity(l)
}

/**
 * `stmtModeAllAuthorized` for a cmd leaf: an `auto-approve-eligible` leaf is
 * authorized; an ASK leaf is admissible ONLY when its source is exactly
 * `no-rule-match` (the determinate command the mode-ALL delegation covers).
 * Every other ASK reason (rendered-opaque, hard-floor, wrapper, redirect,
 * cd-not-eligible) and never-auto-approve is a structural refusal.
 */
function LeafRiskModeAllAuthorized(r: LeafRisk): bool {
  match r
  case RAuto => true
  case RAskNoRuleMatch => true
  case RNeverAuto => false
  case RAskHardFloor => false
  case RAskRenderedOpaque => false
  case RAskOther => false
}

function LeafModeAllAuthorized(l: Leaf): bool {
  LeafRiskModeAllAuthorized(ClassifyLeaf(l))
}

function LeafModeAllAuthorizedPreFix(l: Leaf): bool {
  LeafRiskModeAllAuthorized(ClassifyLeafPreFix(l))
}

/**
 * THE PROGRAM LEAF FOLD (`evaluateModeAllOpaqueAuthority` iterates every
 * statement of the parsed program). A fold over the sequence of leaf facts;
 * the empty sequence authorizes vacuously (no leaf to refuse).
 */
function FoldLeavesAuthorized(ls: seq<Leaf>, i: nat): bool
  decreases |ls| - i
{
  if i >= |ls| then true
  else LeafModeAllAuthorized(ls[i]) && FoldLeavesAuthorized(ls, i + 1)
}

function ProgramModeAllAuthorized(ls: seq<Leaf>): bool {
  FoldLeavesAuthorized(ls, 0)
}

/**
 * The caller-committed structured determination fact. Production promotes an
 * opaque composition ONLY when the caller (`command-risk.ts`) has (a) a
 * SOURCE-BOUND parser result (`v2SourceBound`), (b) the R0 path-authority
 * binding gate satisfied (`pathBearingEvidenceBound`), and (c) EVERY reachable
 * leaf authorized under mode ALL (`evaluateModeAllOpaqueAuthority`). It is
 * therefore COMPUTED from the model's own leaf fold and the two binding facts,
 * never an input Boolean assumed as authority.
 */
function Determination(ls: seq<Leaf>, pathBound: bool, sourceBound: bool): bool {
  ProgramModeAllAuthorized(ls) && pathBound && sourceBound
}

/** The single-leaf determination fact carried into the AA-02-C2 `Ctx`. */
function LeafDetermination(l: Leaf, pathBound: bool, sourceBound: bool): bool {
  LeafModeAllAuthorized(l) && pathBound && sourceBound
}

/**
 * The governed opaque context of ONE leaf at the AA-02-C2 decision seam
 * (`Decide`). `repr = Opaque` is the opaque single-string composition the
 * incident shape produces; the structured-determination fact is COMPUTED by
 * `LeafDetermination`, so the parent contract's `WellFormed` (determination
 * presupposes evidence binding) is satisfied by construction.
 */
function LeafCtx(l: Leaf, mode: Mode, denyRule: bool, pathBearing: bool, pathBound: bool, sourceBound: bool): Ctx {
  Ctx(mode, denyRule, Opaque, false, pathBearing, pathBound, LeafDetermination(l, pathBound, sourceBound))
}
/** Production source labels of the post-aggregate risk layer. */
datatype FinalSrc =
  | FSrcHardDeny
  | FSrcManual
  | FSrcMktempUnbound
  | FSrcWorkspaceRealpath
  | FSrcWorkspacePath
  | FSrcSafeOnlyFallthrough
  | FSrcOpaqueIndeterminate
  | FSrcSafeOnlyRule
  | FSrcAllSeatbeltRequired
  | FSrcAll
  | FSrcStructuredPromotion

function FinalSrcOf(s: Src): FinalSrc {
  match s
  case SrcHardDeny => FSrcHardDeny
  case SrcManual => FSrcManual
  case SrcMktempUnbound => FSrcMktempUnbound
  case SrcWorkspaceRealpath => FSrcWorkspaceRealpath
  case SrcWorkspacePath => FSrcWorkspacePath
  case SrcSafeOnlyFallthrough => FSrcSafeOnlyFallthrough
  case SrcOpaqueIndeterminate => FSrcOpaqueIndeterminate
  case SrcSafeOnlyRule => FSrcSafeOnlyRule
  case SrcAllSeatbeltRequired => FSrcAllSeatbeltRequired
  case SrcAll => FSrcAll
}

function FinalSrcName(s: FinalSrc): string {
  match s
  case FSrcHardDeny => "host_hard_deny"
  case FSrcManual => "host_mode_manual"
  case FSrcMktempUnbound => "host_mktemp_temp_authority_unbound"
  case FSrcWorkspaceRealpath => "host_workspace_realpath_authority"
  case FSrcWorkspacePath => "host_workspace_path_authority"
  case FSrcSafeOnlyFallthrough => "host_mode_safe_only_fallthrough"
  case FSrcOpaqueIndeterminate => "host_mode_all_opaque_authority_indeterminate"
  case FSrcSafeOnlyRule => "host_mode_safe_only_rule"
  case FSrcAllSeatbeltRequired => "host_mode_all_seatbelt_required"
  case FSrcAll => "host_mode_all"
  case FSrcStructuredPromotion => "risk_v2_structured_promotion"
}

/**
 * THE COMPOSED OUTCOME of one `run_commands` request at the corrected seam:
 * the AA-02-C3-C2 batch aggregate (`AggKind` / `AggSrc` over the per-command
 * member verdicts of `evaluateOne`) followed by the post-aggregate mode-ALL
 * opaque authority promotion of `command-risk.ts`.
 *
 * Promotion is EXACTLY:
 *   aggregate verdict ASK, governing source `host_mode_all_opaque_authority_
 *   indeterminate` (an opaque member with unestablished authority),
 *   effective host mode ALL, and the computed `Determination` (every reachable
 *   leaf authorized + R0 path evidence bound + source-bound parser result).
 * Otherwise the aggregate decision and its truthful source stand unchanged.
 */
function RequestOutcome(
  ms: seq<Member>,
  ls: seq<Leaf>,
  mode: Mode,
  seatbelt: bool,
  pathBound: bool,
  sourceBound: bool
): (Decision, FinalSrc) {
  var k := AggKind(ms);
  var s := AggSrc(ms, seatbelt);
  if k == Deny then (Deny, FSrcHardDeny)
  else if k == Ask && s == SrcOpaqueIndeterminate && mode == All &&
          Determination(ls, pathBound, sourceBound) then
    (Allow, FSrcStructuredPromotion)
  else (k, FinalSrcOf(s))
}

// ==========================================================================
// FOLD (INDUCTION) LAWS — the program leaf fold and the aggregate are folds;
// their laws are proved by induction over the fold as required.
// ==========================================================================

/** The fold never discards an unauthorized earlier leaf. */
lemma FoldLeavesAuthorizedPrefix(ls: seq<Leaf>, i: nat, j: nat)
  requires i <= j <= |ls|
  requires FoldLeavesAuthorized(ls, i)
  ensures forall k :: i <= k < j ==> LeafModeAllAuthorized(ls[k])
  decreases j - i
{
  if i < j {
    FoldLeavesAuthorizedPrefix(ls, i + 1, j);
  }
}

/** An unauthorized leaf anywhere in the folded range falsifies the fold. */
lemma FoldLeavesAuthorizedNegative(ls: seq<Leaf>, i: nat, j: nat)
  requires i <= j < |ls|
  requires !LeafModeAllAuthorized(ls[j])
  ensures !FoldLeavesAuthorized(ls, i)
  decreases j - i
{
  if i < j {
    FoldLeavesAuthorizedNegative(ls, i + 1, j);
  }
}

/** The fold of a one-element sequence is that element's authorization. */
lemma FoldLeavesAuthorizedSingle(l: Leaf)
  ensures FoldLeavesAuthorized([l], 0) == LeafModeAllAuthorized(l)
{
}

/** The aggregate of the single opaque-indeterminate member is ASK / that source. */
lemma OpaqueAskMemberAggregate(seatbelt: bool)
  ensures AggKind([OpaqueAskMember({7, 11})]) == Ask
  ensures AggSrc([OpaqueAskMember({7, 11})], seatbelt) == SrcOpaqueIndeterminate
{
  assert Rank(Ask) == 2;
}

/** Every-leaf-authorized implies the fold (induction on the fold index). */
lemma FoldLeavesAuthorizedFromAll(ls: seq<Leaf>, i: nat)
  requires forall j :: i <= j < |ls| ==> LeafModeAllAuthorized(ls[j])
  ensures FoldLeavesAuthorized(ls, i)
  decreases |ls| - i
{
  if i < |ls| {
    assert LeafModeAllAuthorized(ls[i]);
    FoldLeavesAuthorizedFromAll(ls, i + 1);
  }
}

/** The fold characterizes exactly "every leaf authorized". */
lemma P1_FoldAuthorizedAllLeaves(ls: seq<Leaf>)
  ensures FoldLeavesAuthorized(ls, 0) <==>
    (forall i :: 0 <= i < |ls| ==> LeafModeAllAuthorized(ls[i]))
{
  if FoldLeavesAuthorized(ls, 0) {
    FoldLeavesAuthorizedPrefix(ls, 0, |ls|);
  }
  if forall i :: 0 <= i < |ls| ==> LeafModeAllAuthorized(ls[i]) {
    FoldLeavesAuthorizedFromAll(ls, 0);
  }
}
// ==========================================================================
// P1 — PARSER-AUTHENTICATED LITERAL ARGUMENT INTERPRETATION.
//
// The corrected gate does NOT confuse a parser-proven static argument literal
// with shell syntax; and it grants NO authority from syntax/literal status
// alone (the subsequent hard-floor / safe-rule / R0-binding / delegated-ALL
// gates remain the only sources of authority).
// ==========================================================================

/**
 * P1 (a) — the corrected classifier distinguishes a parser-proven static
 * argument literal from a real shell operator: a rendered-opaque leaf whose
 * every argv element is parser-proven static and whose NAME is not opaque, in
 * an ordinary (non-structural) branch, is NOT refused as `rendered-opaque`.
 */
lemma P1_LiteralArgumentNotShellOperator(l: Leaf)
  requires LeafWF(l)
  requires l.renderedOpaque && ArgsParserProvenStatic(l) && !l.nameOpaque
  requires !l.preRefusal && !l.preRefusalHard && !l.preRenderedAuto && !l.emptyRendered
  ensures ClassifyLeaf(l) != RAskRenderedOpaque
  ensures ClassifyLeaf(l) == ClassifyAfterOpacity(l)
{
}

/**
 * P1 (b) — WITHOUT complete parser provenance the rendered-opaque refusal is
 * retained: a v2/missing/length-mismatched/`dynamic`/`unknown` provenance,
 * an opaque command NAME, or zero args keeps the conservative `rendered-opaque`
 * ASK. (Shell-syntax suspicion is not discharged by anything less.)
 */
lemma P1_MissingProvenanceKeepsShellOperatorRefusal(l: Leaf)
  requires LeafWF(l)
  requires l.renderedOpaque
  requires !l.preRefusal && !l.preRefusalHard && !l.preRenderedAuto && !l.emptyRendered
  requires !ArgsParserProvenStatic(l)
  ensures ClassifyLeaf(l) == RAskRenderedOpaque
  ensures !LeafModeAllAuthorized(l)
{
}

lemma P1_NameOpaqueKeepsShellOperatorRefusal(l: Leaf)
  requires LeafWF(l)
  requires l.renderedOpaque && l.nameOpaque
  requires !l.preRefusal && !l.preRefusalHard && !l.preRenderedAuto && !l.emptyRendered
  ensures ClassifyLeaf(l) == RAskRenderedOpaque
  ensures !LeafModeAllAuthorized(l)
{
}

/**
 * P1 (c) — NO AUTHORITY FOLLOWS FROM SYNTAX / LITERAL STATUS ALONE.
 * Under a non-ALL effective mode the opaque composition with a classified-
 * authorized literal leaf decides ASK at the AA-02-C2 seam: the literal
 * interpretation does not by itself authorize anything; the delegated ALL
 * grant is separately required (AA-02-C2 F1/F3).
 */
lemma P1_LiteralStatusAloneGrantsNoAuthority(l: Leaf, mode: Mode, denyRule: bool, pathBearing: bool, pathBound: bool, sourceBound: bool)
  requires LeafWF(l)
  requires mode != All
  ensures Decide(LeafCtx(l, mode, denyRule, pathBearing, pathBound, sourceBound)) != Allow
{
  if denyRule {
    assert Decide(LeafCtx(l, mode, denyRule, pathBearing, pathBound, sourceBound)) == Deny;
  } else {
    // opaque + not ALL -> the AA-02-C2 opaque gate decides ASK
    assert Decide(LeafCtx(l, mode, denyRule, pathBearing, pathBound, sourceBound)) == Ask;
  }
}

/**
 * P1 (d) — a literal leaf whose rendered argv matches the R5 hard floor is NOT
 * rescued by the literal-argument gate: the hard-floor matcher still runs on
 * the same rendered argv and keeps never-auto-approve / hard-floor ASK.
 */
lemma P1_HardFloorPrecedenceSurvivesLiteralConservation(l: Leaf)
  requires LeafWF(l)
  requires l.renderedOpaque && ArgsParserProvenStatic(l) && !l.nameOpaque
  requires !l.preRefusal && !l.preRefusalHard && !l.preRenderedAuto && !l.emptyRendered
  requires l.hardFloorMatched
  ensures ClassifyLeaf(l) == (if l.hardFloorHard then RNeverAuto else RAskHardFloor)
  ensures !LeafModeAllAuthorized(l)
{
}

/**
 * P1 (e) — a non-hard structural refusal (wrapper / eval / redirect / cd /
 * empty) is preserved unchanged; the literal gate never reaches it.
 */
lemma P1_StructuralRefusalPreserved(l: Leaf)
  requires LeafWF(l)
  requires l.preRefusal
  ensures ClassifyLeaf(l) == (if l.preRefusalHard then RNeverAuto else RAskOther)
  ensures !LeafModeAllAuthorized(l)
{
}

/**
 * P1 (f) — EVEN WHEN the literal gate opens and the leaf is mode-ALL
 * authorized, an OPAQUE occurrence is automatically admitted by the AA-02-C2
 * seam ONLY under the delegated ALL grant AND a bound R0 path-authority
 * determination (`WellFormed` presupposes `evidenceBound`); the determination
 * is COMPUTED, never assumed.
 */
lemma P1_QualifiedOpaqueAutoAdmissionRequiresBoundDetermination(l: Leaf, mode: Mode, denyRule: bool, pathBearing: bool, pathBound: bool, sourceBound: bool)
  requires LeafWF(l)
  ensures Decide(LeafCtx(l, mode, denyRule, pathBearing, pathBound, sourceBound)) == Allow ==>
    mode == All && LeafModeAllAuthorized(l) && pathBound && sourceBound
{
  if !(mode == All && LeafModeAllAuthorized(l) && pathBound && sourceBound) {
    // Decide is either Deny or Ask
    if denyRule {
      assert Decide(LeafCtx(l, mode, denyRule, pathBearing, pathBound, sourceBound)) == Deny;
    } else {
      assert Decide(LeafCtx(l, mode, denyRule, pathBearing, pathBound, sourceBound)) == Ask;
    }
  }
}
// ==========================================================================
// P2 — INCOMPLETE / UNAVAILABLE / STALE / INVALID / MISMATCHED PROVENANCE OR
// BINDING CANNOT JUSTIFY AN AUTOMATIC DECISION.
// ==========================================================================

/**
 * P2 (a) — a `dynamic` or `unknown` provenance element (an expansion,
 * command substitution, `$VAR`, unquoted glob) fails `ProvGate` and therefore
 * keeps the `rendered-opaque` refusal and the non-authorization.
 */
lemma P2_DynamicProvenanceRefuses(l: Leaf, k: nat)
  requires LeafWF(l)
  requires l.renderedOpaque
  requires !l.preRefusal && !l.preRefusalHard && !l.preRenderedAuto && !l.emptyRendered
  requires 0 <= k < |l.prov|
  requires l.prov[k] != ProvStatic
  ensures !ProvGate(l)
  ensures ClassifyLeaf(l) == RAskRenderedOpaque
  ensures !LeafModeAllAuthorized(l)
{
  assert !ProvGate(l);
}

/** P2 (b) — a legacy (protocol < 3) parser response can never justify. */
lemma P2_LegacyProtocolRefuses(l: Leaf)
  requires LeafWF(l)
  requires l.renderedOpaque
  requires !l.preRefusal && !l.preRefusalHard && !l.preRenderedAuto && !l.emptyRendered
  requires l.protocolVersion < 3
  ensures !ProvGate(l)
  ensures ClassifyLeaf(l) == RAskRenderedOpaque
  ensures !LeafModeAllAuthorized(l)
{
  assert !ProvGate(l);
}

/** P2 (c) — a provenance array length mismatch (missing / stale shape). */
lemma P2_ProvenanceLengthMismatchRefuses(l: Leaf)
  requires LeafWF(l)
  requires l.renderedOpaque
  requires !l.preRefusal && !l.preRefusalHard && !l.preRenderedAuto && !l.emptyRendered
  requires l.provPresent && |l.prov| != l.argsLen
  ensures !ProvGate(l)
  ensures ClassifyLeaf(l) == RAskRenderedOpaque
  ensures !LeafModeAllAuthorized(l)
{
  assert !ProvGate(l);
}

/** P2 (d) — a missing provenance array (unavailable helper / v2 shape). */
lemma P2_MissingProvenanceRefuses(l: Leaf)
  requires LeafWF(l)
  requires l.renderedOpaque
  requires !l.preRefusal && !l.preRefusalHard && !l.preRenderedAuto && !l.emptyRendered
  requires !l.provPresent
  ensures !ProvGate(l)
  ensures ClassifyLeaf(l) == RAskRenderedOpaque
  ensures !LeafModeAllAuthorized(l)
{
  assert !ProvGate(l);
}

/**
 * P2 (e) — incompatible binding facts block the promotion even when the leaf
 * classification itself is authorized: an unbound R0 evidence gate
 * (`!pathBound`) or an unbound parser result (`!sourceBound`) leaves the
 * aggregate ASK with its opaque-indeterminate source (the parent F6 identity
 * and B5 revocation lemmas cover the identity/grant binding).
 */
lemma P2_UnboundBindingBlocksPromotion(l: Leaf)
  requires LeafWF(l)
  ensures RequestOutcome([OpaqueAskMember({7})], [l], All, true, false, true) ==
    (Ask, FSrcOpaqueIndeterminate)
  ensures RequestOutcome([OpaqueAskMember({7})], [l], All, true, true, false) ==
    (Ask, FSrcOpaqueIndeterminate)
{
  assert AggKind([OpaqueAskMember({7})]) == Ask;
  assert AggSrc([OpaqueAskMember({7})], true) == SrcOpaqueIndeterminate;
}

/**
 * P2 (f) — an invalid task identity / absent delegation leaves the effective
 * mode at the base (parent F6): the opaque composition is refused even with a
 * fully authorized literal leaf and bound evidence.
 */
lemma P2_InvalidIdentityCannotJustifyAutomaticDecision(l: Leaf, d: Delegation, base: Mode, pathBound: bool, sourceBound: bool)
  requires LeafWF(l)
  requires base != All
  requires EffectiveMode(IdentityInvalid, d, base) != All
  ensures Decide(ComposedCtx(IdentityInvalid, d, base, false, Opaque, false, false, pathBound,
    LeafModeAllAuthorized(l) && pathBound && sourceBound)) != Allow
{
  F6_InvalidIdentityDelegationNotApplied(d, base, false, Opaque, false, false, pathBound,
    LeafModeAllAuthorized(l) && pathBound && sourceBound);
  if !(LeafModeAllAuthorized(l) && pathBound && sourceBound) || true {
    // Decide over an opaque ctx with mode != All is Ask
    assert Decide(Ctx(EffectiveMode(IdentityInvalid, d, base), false, Opaque, false, false, pathBound,
      LeafModeAllAuthorized(l) && pathBound && sourceBound)) == Ask;
  }
}

lemma P2_AbsentDelegationCannotJustifyAutomaticDecision(l: Leaf, base: Mode, pathBound: bool, sourceBound: bool)
  requires LeafWF(l)
  requires base != All
  ensures Decide(ComposedCtx(IdentityBound, DelegationNone, base, false, Opaque, false, false, pathBound,
    LeafModeAllAuthorized(l) && pathBound && sourceBound)) != Allow
{
  F6_AbsentDelegationBaseAuthority(base, false, Opaque, false, false, pathBound,
    LeafModeAllAuthorized(l) && pathBound && sourceBound);
  assert Decide(Ctx(base, false, Opaque, false, false, pathBound,
    LeafModeAllAuthorized(l) && pathBound && sourceBound)) == Ask;
}
// ==========================================================================
// P3 — MEMBER AND BATCH GOVERNING REFUSAL / DENIAL REMAIN TRUTHFUL; existing
// hard-deny and uncertainty precedence is preserved. (Reuses AA-02-C3-C2 B2
// `B2_SourceClassCoherent` AND `AggKindDenyImpliesHasDeny`.)
// ==========================================================================

/**
 * P3 (a) — a batch containing an opaque member with unestablished authority
 * (the unproven literal leaf, or the opaque-indeterminate member) stays ASK
 * with the governing opaque-indeterminate source — never an ALLOW-class label.
 */
lemma P3_UnprovenMemberBatchGovernsTruthfully(ms: seq<Member>, l: Leaf)
  requires LeafWF(l)
  requires !LeafModeAllAuthorized(l)
  requires |ms| > 0
  requires BatchWF(ms)
  requires (exists i :: 0 <= i < |ms| && (ms[i].kind == Ask && ms[i].src == SrcOpaqueIndeterminate))
  ensures AggKind(ms) != Allow
  ensures AggKind(ms) == Ask ==> AskClass(AggSrc(ms, true))
{
  var k :| 0 <= k < |ms| && ms[k].src == SrcOpaqueIndeterminate;
  B1_OpaqueIndeterminateMemberBlocksAutomaticAuthority(ms, k);
  B2_SourceClassCoherent(ms, true);
}

/**
 * P3 (b) — hard-deny precedence is preserved through the composed promotion
 * path: a batch with a hard-denied member is DENY with the hard-deny source,
 * regardless of any authorized literal leaf or bound evidence.
 */
lemma P3_HardDenyPrecedencePreserved(ms: seq<Member>, l: Leaf)
  requires LeafWF(l)
  requires BatchWF(ms)
  requires |ms| > 0
  requires exists i :: 0 <= i < |ms| && ms[i].kind == Deny
  ensures AggKind(ms) == Deny
  ensures AggSrc(ms, true) == SrcHardDeny
  ensures RequestOutcome(ms, [l], All, true, true, true) == (Deny, FSrcHardDeny)
{
  AggKindDenyImpliesHasDeny(ms);
  var k :| 0 <= k < |ms| && ms[k].kind == Deny;
  FoldRankGeMember(ms, 0, 0, k);
  var r := FoldRank(ms, 0, 0);
  FoldRankBounded(ms, 0, 0);
  assert r == 3;
  assert AggKind(ms) == Deny;
  assert HasDeny(ms);
  assert AggSrc(ms, true) == SrcHardDeny;
  assert FinalSrcOf(AggSrc(ms, true)) == FSrcHardDeny;
}

/**
 * P3 (c) — the correction never promotes an ASK whose governing source is not
 * the opaque-indeterminate gate: a batch asking for another reason keeps its
 * decision and source through `RequestOutcome` unchanged (no literal rescue).
 */
lemma P3_NonOpaqueAskNotPromotedByLiteralGate(ms: seq<Member>, l: Leaf)
  requires LeafWF(l)
  requires BatchWF(ms)
  requires |ms| > 0
  requires AggKind(ms) == Ask
  requires AggSrc(ms, true) != SrcOpaqueIndeterminate
  ensures RequestOutcome(ms, [l], All, true, true, true) ==
    (Ask, FinalSrcOf(AggSrc(ms, true)))
{
  assert AggSrc(ms, true) != SrcOpaqueIndeterminate;
}
// ==========================================================================
// P4 — REQUIRED EXECUTION PLAN, CONTAINMENT, OWNER/TASK GRANT AND
// REVALIDATION CONSTRAINTS SURVIVE QUALIFIED ADMISSION.
//
// Reuses AA-02-C3-C1 L1/L5/L6 + AA-02-C3-C2 B3/B5: the composed lifecycle is
// the parent `Life`/`Step`/`Run` transition system; this section extends the
// correspondence to the new literal-argument family and restates no parent
// proof.
// ==========================================================================

/** The new family's required obligations: hardened plan (7) + Seatbelt (11). */
function LiteralFamilyObligations(): set<int> {
  {7, 11}
}

/** The governed opaques facts of a qualified literal-family occurrence. */
function QualifiedLiteralFacts(): ReqFacts {
  ReqFacts(Manual, false, Opaque, false, true, true, true, LiteralFamilyObligations())
}

/** The same occurrence WITHOUT its structured determination (ablation). */
function UnprovenLiteralFacts(): ReqFacts {
  ReqFacts(Manual, false, Opaque, false, true, true, false, LiteralFamilyObligations())
}

/**
 * P4 (a) — a qualified literal-family occurrence conserves its required
 * execution obligations (hardened plan + mandatory Seatbelt containment) into
 * executor admission AND into the terminal disposition. (Composes B3 + L4.)
 */
lemma P4_QualifiedLiteralOccurrenceConservesObligations(evs: seq<(int, Ev)>)
  ensures
    var s := Initial(401);
    var d := Step(s, 401, EvDecide(QualifiedLiteralFacts()));
    var r := Run(d, evs);
    (r.admitted > 0 ==> r.admittedConstraints == LiteralFamilyObligations()) &&
    (r.terminal > 0 ==> r.terminalConstraints == LiteralFamilyObligations())
{
  var s := Initial(401);
  var d := Step(s, 401, EvDecide(QualifiedLiteralFacts()));
  assert Valid(d);
  assert d.constraints == LiteralFamilyObligations();
  RunKeepsConstraints(d, evs);
  TracePreservesValid(d, evs);
}

/**
 * P4 (b) — a revoked task grant after the ALLOW decision blocks automatic
 * dispatch of the literal-family occurrence (composition of B5 + L5).
 */
lemma P4_RevocationBlocksLiteralFamilyAdmission()
  ensures
    var s := Initial(402);
    var d := Step(s, 402, EvDecide(QualifiedLiteralFacts()));
    var r := Step(d, 402, EvRevoke);
    Step(r, 402, EvAdmitAuto).admitted == 0
{
  B5_RevocationBlocksBatchAutomaticAdmission([SafeRuleMember(LiteralFamilyObligations())], 402);
}

/** P4 (c) — an owner switch before dispatch blocks stale admission. */
lemma P4_OwnerSwitchBlocksLiteralFamilyAdmission()
  ensures
    var s := Initial(403);
    var d := Step(s, 403, EvDecide(QualifiedLiteralFacts()));
    var r := Step(d, 403, EvSwitchOwner);
    Step(r, 403, EvAdmitAuto).admitted == 0
{
  B5_OwnerSwitchBlocksBatchAutomaticAdmission([SafeRuleMember(LiteralFamilyObligations())], 403);
}

/**
 * P4 (d) — the unproven literal occurrence cannot auto-admit: the canonical
 * decision is ASK (the computed determination is false) and the automatic
 * admission transition does not admit (parent L1).
 */
lemma P4_UnprovenLiteralOccurrenceCannotAutoAdmit()
  ensures
    var s := Initial(404);
    var d := Step(s, 404, EvDecide(UnprovenLiteralFacts()));
    d.decision == Ask
  ensures
    var s := Initial(404);
    var d := Step(s, 404, EvDecide(UnprovenLiteralFacts()));
    Step(d, 404, EvAdmitAuto).admitted == 0
{
  var s := Initial(404);
  var d := Step(s, 404, EvDecide(UnprovenLiteralFacts()));
  assert Valid(d);
  L5_PendingAskWithoutAuthorizationNeverAdmits(d, 404);
}
// ==========================================================================
// P5 — COMPLETED QUALIFIED AUTOMATIC OCCURRENCE: zero manual publications /
// waits, exactly one admitted lifecycle, correctly bound terminal result.
// (Reuses AA-02-C3-C1 L2/L3/L4/L6; restates no parent proof.)
// ==========================================================================

/**
 * P5 (a) — a completed qualified automatic literal-family occurrence has ZERO
 * manual publications, ZERO committed approval waits, EXACTLY ONE admitted
 * lifecycle and EXACTLY ONE terminal disposition (conserving the execution
 * obligations).
 */
lemma P5_CompletedQualifiedAutomaticOccurrence()
  ensures
    var evs: seq<(int, Ev)> := [
      (501, EvDecide(QualifiedLiteralFacts())),
      (501, EvAdmitAuto),
      (501, EvTerminalize)
    ];
    var r := Run(Initial(501), evs);
    Valid(r) &&
    r.decided && r.decision == Allow &&
    r.manualPublished == 0 && r.approvalWaitCommitted == 0 &&
    r.admitted == 1 && r.terminal == 1 &&
    r.admittedConstraints == LiteralFamilyObligations() &&
    r.terminalConstraints == LiteralFamilyObligations()
{
  var evs: seq<(int, Ev)> := [
    (501, EvDecide(QualifiedLiteralFacts())),
    (501, EvAdmitAuto),
    (501, EvTerminalize)
  ];
  TraceFromInitialSatisfiesValid(501, evs);
  var r := Run(Initial(501), evs);
  L2_TransparentAutomaticPath(Initial(501), evs);
  L3_AtMostOnceAdmission(Initial(501), evs);
  L4_CompletedAdmittedCardinality(Initial(501), evs);
}

/**
 * P5 (b) — duplicate admission / terminal attempts for the qualified literal
 * occurrence do not create a second admitted lifecycle or a second terminal.
 */
lemma P5_DuplicateAdmissionDoesNotDuplicate()
  ensures
    var evs: seq<(int, Ev)> := [
      (502, EvDecide(QualifiedLiteralFacts())),
      (502, EvAdmitAuto),
      (502, EvAdmitAuto),
      (502, EvTerminalize),
      (502, EvTerminalize),
      (502, EvAdmitManual)
    ];
    var r := Run(Initial(502), evs);
    Valid(r) && r.admitted == 1 && r.terminal == 1 &&
    r.manualPublished == 0 && r.approvalWaitCommitted == 0
{
  var evs: seq<(int, Ev)> := [
    (502, EvDecide(QualifiedLiteralFacts())),
    (502, EvAdmitAuto),
    (502, EvAdmitAuto),
    (502, EvTerminalize),
    (502, EvTerminalize),
    (502, EvAdmitManual)
  ];
  TraceFromInitialSatisfiesValid(502, evs);
}

/**
 * P5 (c) — the terminal disposition is BOUND to the occurrence: a foreign
 * occurrence's events do not admit or terminalize this occurrence, the
 * occurrence identity is immutable across a trace, and a terminal disposition
 * exists only after an admission (parent L6 + `Valid`).
 */
lemma P5_TerminalBoundToOccurrence()
  ensures
    var evs: seq<(int, Ev)> := [
      (503, EvDecide(QualifiedLiteralFacts())),
      (999, EvAdmitAuto),
      (999, EvTerminalize),
      (503, EvAdmitAuto),
      (503, EvTerminalize)
    ];
    var r := Run(Initial(503), evs);
    r.occ == 503 && r.admitted == 1 && r.terminal == 1
  ensures
    var evs2: seq<(int, Ev)> := [
      (504, EvDecide(QualifiedLiteralFacts())),
      (999, EvAdmitAuto),
      (999, EvTerminalize)
    ];
    var r2 := Run(Initial(504), evs2);
    r2.admitted == 0 && r2.terminal == 0
{
  var evs: seq<(int, Ev)> := [
    (503, EvDecide(QualifiedLiteralFacts())),
    (999, EvAdmitAuto),
    (999, EvTerminalize),
    (503, EvAdmitAuto),
    (503, EvTerminalize)
  ];
  TraceFromInitialSatisfiesValid(503, evs);
  L6_OccurrenceIdentityImmutable(Initial(503), evs);
  var evs2: seq<(int, Ev)> := [
    (504, EvDecide(QualifiedLiteralFacts())),
    (999, EvAdmitAuto),
    (999, EvTerminalize)
  ];
  TraceFromInitialSatisfiesValid(504, evs2);
  L6_ForeignOccurrenceInert(Initial(504), 999, EvAdmitAuto);
  L6_ForeignOccurrenceInert(Initial(504), 999, EvTerminalize);
}
// ==========================================================================
// P6 — EQUIVALENT REPRESENTATIONS CANNOT AMPLIFY AUTHORITY.
//
// The classifier consumes argv DATA, provenance and derived facts — never the
// SOURCE QUOTING (`quote`). A quoting difference that leaves the parser-resolved
// argv data and provenance identical (the `'a\|b'` vs `"a\|b"` incident pair) is
// a semantically equivalent representation: it must produce the SAME
// classification, determination and decision/source. Any comparison denominated
// "equivalence" must conserve these governed facts; a different argument CONTENT
// is not an equivalence claim (see the non-equivalence discriminator below).
// ==========================================================================

/** The governed view of a leaf: every field the classifier consults. */
function GovernedLeafView(l: Leaf): (nat, nat, bool, seq<Prov>, bool, bool, bool, bool, bool, bool, bool, bool) {
  (l.protocolVersion, l.argsLen, l.provPresent, l.prov, l.renderedOpaque, l.nameOpaque,
   l.hardFloorMatched, l.hardFloorHard, l.safeRuleMatched, l.preRefusal, l.preRefusalHard,
   l.preRenderedAuto && l.emptyRendered)
}

/**
 * P6 (a) — quoting-representation equivalence: two leaves whose governed
 * facts agree (and which differ only in source quoting) classify identically
 * and have identical mode-ALL authorization. The classifier ignores `quote`.
 */
lemma P6_QuotingRepresentationDoesNotChangeClassification(a: Leaf, b: Leaf, qa: Quote, qb: Quote)
  requires LeafWF(a) && LeafWF(b)
  requires a == Leaf(b.protocolVersion, b.argsLen, b.provPresent, b.prov, qa, b.renderedOpaque,
    b.nameOpaque, b.hardFloorMatched, b.hardFloorHard, b.safeRuleMatched, b.preRefusal,
    b.preRefusalHard, b.preRenderedAuto, b.emptyRendered)
  ensures ClassifyLeaf(a) == ClassifyLeaf(b)
  ensures LeafModeAllAuthorized(a) == LeafModeAllAuthorized(b)
  ensures ClassifyLeafPreFix(a) == ClassifyLeafPreFix(b)
  ensures LeafModeAllAuthorizedPreFix(a) == LeafModeAllAuthorizedPreFix(b)
{
}

/**
 * P6 (b) — equivalent-representation non-amplification at the composed seam:
 * a quoting change with identical governed facts yields the SAME request
 * outcome (decision AND source). It cannot amplify authority.
 */
lemma P6_QuotingRepresentationDoesNotAmplifyAuthority(a: Leaf, b: Leaf, qa: Quote, qb: Quote,
  ms: seq<Member>, mode: Mode, seatbelt: bool, pathBound: bool, sourceBound: bool)
  requires LeafWF(a) && LeafWF(b)
  requires a == Leaf(b.protocolVersion, b.argsLen, b.provPresent, b.prov, qa, b.renderedOpaque,
    b.nameOpaque, b.hardFloorMatched, b.hardFloorHard, b.safeRuleMatched, b.preRefusal,
    b.preRefusalHard, b.preRenderedAuto, b.emptyRendered)
  ensures RequestOutcome(ms, [a], mode, seatbelt, pathBound, sourceBound) ==
    RequestOutcome(ms, [b], mode, seatbelt, pathBound, sourceBound)
{
  P6_QuotingRepresentationDoesNotChangeClassification(a, b, qa, qb);
  FoldLeavesAuthorizedSingle(a);
  FoldLeavesAuthorizedSingle(b);
  assert LeafModeAllAuthorized(a) == LeafModeAllAuthorized(b);
  assert Determination([a], pathBound, sourceBound) == Determination([b], pathBound, sourceBound);
}

/** The pre-fix (parent) classifier ignores quoting too; record it so the pair
 * comparison is homed on the SAME governed facts for both versions. */
lemma P6_PreFixQuotingRepresentationEquivalent(a: Leaf, b: Leaf, qa: Quote, qb: Quote)
  requires LeafWF(a) && LeafWF(b)
  requires a == Leaf(b.protocolVersion, b.argsLen, b.provPresent, b.prov, qa, b.renderedOpaque,
    b.nameOpaque, b.hardFloorMatched, b.hardFloorHard, b.safeRuleMatched, b.preRefusal,
    b.preRefusalHard, b.preRenderedAuto, b.emptyRendered)
  ensures ClassifyLeafPreFix(a) == ClassifyLeafPreFix(b)
{
}
// ------------------------------------------- counterfactual negative controls

/**
 * NEGATIVE CONTROL 1 — the correction is LOAD-BEARING for the incident
 * family. The incident-shaped leaf: rendered-opaque argv whose every element
 * is parser-proven static, non-opaque NAME, no hard floor, no safe rule.
 *   PRE-FIX: `rendered-opaque` -> NOT mode-ALL authorized -> no promotion
 *   POST-FIX: `no-rule-match`  -> mode-ALL authorized -> promotion
 */
lemma NegativeControl_PreFixLiteralAsOperatorLoadBearing(l: Leaf)
  requires LeafWF(l)
  requires l.renderedOpaque && ArgsParserProvenStatic(l) && !l.nameOpaque
  requires !l.preRefusal && !l.preRefusalHard && !l.preRenderedAuto && !l.emptyRendered
  requires !l.hardFloorMatched && !l.safeRuleMatched
  ensures ClassifyLeafPreFix(l) == RAskRenderedOpaque
  ensures !LeafModeAllAuthorizedPreFix(l)
  ensures ClassifyLeaf(l) == RAskNoRuleMatch
  ensures LeafModeAllAuthorized(l)
  ensures RequestOutcome([OpaqueAskMember({7, 11})], [l], All, true, true, true) ==
    (Allow, FSrcStructuredPromotion)
  ensures RequestOutcome([OpaqueAskMember({7, 11})], [l], Manual, true, true, true) ==
    (Ask, FSrcOpaqueIndeterminate)
{
  assert ClassifyLeafPreFix(l) == RAskRenderedOpaque;
  assert !LeafModeAllAuthorizedPreFix(l);
  assert ClassifyLeaf(l) == RAskNoRuleMatch;
  assert LeafModeAllAuthorized(l);
  FoldLeavesAuthorizedSingle(l);
  assert Determination([l], true, true);
  OpaqueAskMemberAggregate(true);
  assert RequestOutcome([OpaqueAskMember({7, 11})], [l], All, true, true, true) ==
    (Allow, FSrcStructuredPromotion);
  assert RequestOutcome([OpaqueAskMember({7, 11})], [l], Manual, true, true, true) ==
    (Ask, FSrcOpaqueIndeterminate);
}

/**
 * NEGATIVE CONTROL 2 — an UNPROVEN (dynamic/unknown) literal keeps the
 * conservative refusal and cannot be promoted, proving the provenance gate is
 * load-bearing and the correction is not a generic "literal means safe" flag.
 */
lemma NegativeControl_UnprovenLiteralStillRefuses(l: Leaf)
  requires LeafWF(l)
  requires l.renderedOpaque && !ArgsParserProvenStatic(l) && !l.nameOpaque
  requires !l.preRefusal && !l.preRefusalHard && !l.preRenderedAuto && !l.emptyRendered
  requires !l.hardFloorMatched && !l.safeRuleMatched
  ensures ClassifyLeaf(l) == RAskRenderedOpaque
  ensures !LeafModeAllAuthorized(l)
  ensures ClassifyLeafPreFix(l) == ClassifyLeaf(l)
  ensures RequestOutcome([OpaqueAskMember({7, 11})], [l], All, true, true, true) ==
    (Ask, FSrcOpaqueIndeterminate)
{
  assert ClassifyLeaf(l) == RAskRenderedOpaque;
  assert !LeafModeAllAuthorized(l);
}

/**
 * NEGATIVE CONTROL 3 — the literal gate does not bypass the R5 hard floor.
 */
lemma NegativeControl_HardFloorNotBypassedByLiteralGate(l: Leaf)
  requires LeafWF(l)
  requires l.renderedOpaque && ArgsParserProvenStatic(l) && !l.nameOpaque
  requires !l.preRefusal && !l.preRefusalHard && !l.preRenderedAuto && !l.emptyRendered
  requires l.hardFloorMatched
  ensures !LeafModeAllAuthorized(l)
  ensures RequestOutcome([OpaqueAskMember({7, 11})], [l], All, true, true, true) ==
    (Ask, FSrcOpaqueIndeterminate)
{
  assert !LeafModeAllAuthorized(l);
}

/**
 * NEGATIVE CONTROL 4 — NON-EQUIVALENCE discriminator. Two leaves with
 * DIFFERENT governed facts (one parser-proven static literal, one unproven)
 * are NOT an equivalent-representation pair: they classify differently and one
 * authorizes while the other does not. This bounds the P6 equivalence claim to
 * CONSERVED governed facts — different argument content is a positive control,
 * not an equivalence.
 */
lemma NegativeControl_NonEquivalentRepresentationsDiverge(lStatic: Leaf, lDynamic: Leaf)
  requires LeafWF(lStatic) && LeafWF(lDynamic)
  requires lStatic.renderedOpaque && ArgsParserProvenStatic(lStatic) && !lStatic.nameOpaque
  requires !lStatic.preRefusal && !lStatic.preRefusalHard && !lStatic.preRenderedAuto && !lStatic.emptyRendered
  requires !lStatic.hardFloorMatched && !lStatic.safeRuleMatched
  requires lDynamic.renderedOpaque && !ArgsParserProvenStatic(lDynamic) && !lDynamic.nameOpaque
  requires !lDynamic.preRefusal && !lDynamic.preRefusalHard && !lDynamic.preRenderedAuto && !lDynamic.emptyRendered
  ensures LeafModeAllAuthorized(lStatic)
  ensures !LeafModeAllAuthorized(lDynamic)
  ensures ClassifyLeaf(lStatic) != ClassifyLeaf(lDynamic)
{
  assert ClassifyLeaf(lStatic) == RAskNoRuleMatch;
  assert ClassifyLeaf(lDynamic) == RAskRenderedOpaque;
}

/**
 * NEGATIVE CONTROL 5 — the revocation guard remains load-bearing on the
 * literal-family composed path (parent L5 unchanged).
 */
lemma NegativeControl_RevocationGuardLoadBearing()
  ensures
    var s := Initial(601);
    var d := Step(s, 601, EvDecide(QualifiedLiteralFacts()));
    var r := Step(d, 601, EvRevoke);
    Step(r, 601, EvAdmitAuto).admitted == 0
{
  var s := Initial(601);
  var d := Step(s, 601, EvDecide(QualifiedLiteralFacts()));
  assert Valid(d);
  L5_RevocationBlocksAutomaticDispatch(d, 601);
}
// ==========================================================================
// NON-VACUITY WITNESSES (compiled and executed by the correspondence harness)
// ==========================================================================

/**
 * The incident-shaped literal leaf: rendered-opaque argv, every element
 * parser-proven static, opaque-free NAME, no hard floor, no safe rule.
 */
function QuotedAlternationLeaf(q: Quote): Leaf {
  Leaf(3, 4, true, [ProvStatic, ProvStatic, ProvStatic, ProvStatic], q,
    true, false, false, false, false, false, false, false, false)
}

/** A dynamic-argument rendering of the same shape (the ablation control). */
function DynamicAlternationLeaf(q: Quote): Leaf {
  Leaf(3, 4, true, [ProvStatic, ProvDynamic, ProvStatic, ProvStatic], q,
    true, false, false, false, false, false, false, false, false)
}

/** A safe-rule leaf (e.g. `head -40`): determinate, rule matched. */
function SafeRuleLeaf(): Leaf {
  Leaf(3, 1, true, [ProvStatic], QNone, false, false, false, false, true, false, false, false, false)
}

/** A legacy v2-protocol leaf (no authoritative provenance array). */
function LegacyProtocolLeaf(): Leaf {
  Leaf(2, 4, false, [], QNone, true, false, false, false, false, false, false, false, false)
}

/**
 * WITNESS P1 — the qualified literal leaf classifies as `no-rule-match`,
 * is mode-ALL authorized, and promotes an opaque request to ALLOW with the
 * structured-promotion source under the delegated ALL grant.
 */
method WitnessP1QualifiedLiteralFamily() returns (l: Leaf, out: (Decision, FinalSrc))
  ensures LeafWF(l)
  ensures ClassifyLeaf(l) == RAskNoRuleMatch
  ensures LeafModeAllAuthorized(l)
  ensures out == (Allow, FSrcStructuredPromotion)
{
  l := QuotedAlternationLeaf(QSingle);
  var ls: seq<Leaf> := [l, SafeRuleLeaf()];
  P1_FoldAuthorizedAllLeaves(ls);
  assert ProgramModeAllAuthorized(ls);
  assert Determination(ls, true, true);
  assert AggKind([OpaqueAskMember({7, 11})]) == Ask;
  assert AggSrc([OpaqueAskMember({7, 11})], true) == SrcOpaqueIndeterminate;
  out := RequestOutcome([OpaqueAskMember({7, 11})], ls, All, true, true, true);
  assert out == (Allow, FSrcStructuredPromotion);
}

/**
 * WITNESS P2 — the unproven (dynamic) leaf keeps the rendered-opaque refusal
 * and the composed request stays ASK.
 */
method WitnessP2UnprovenLiteralStaysAsk() returns (l: Leaf, out: (Decision, FinalSrc))
  ensures LeafWF(l)
  ensures ClassifyLeaf(l) == RAskRenderedOpaque
  ensures !LeafModeAllAuthorized(l)
  ensures out == (Ask, FSrcOpaqueIndeterminate)
{
  l := DynamicAlternationLeaf(QDouble);
  assert !ProvGate(l);
  out := RequestOutcome([OpaqueAskMember({7, 11})], [l], All, true, true, true);
  assert out == (Ask, FSrcOpaqueIndeterminate);
}
/**
 * WITNESS P3 — a multi-entry batch with one authorized member and one
 * unproven literal member is ASK with the opaque-indeterminate source; a
 * batch with a hard-denied member is DENY.
 */
method WitnessP3BatchGovernsTruthfully() returns (askOut: (Decision, FinalSrc), denyOut: (Decision, FinalSrc))
  ensures askOut == (Ask, FSrcOpaqueIndeterminate)
  ensures denyOut == (Deny, FSrcHardDeny)
{
  var l := DynamicAlternationLeaf(QNone);
  assert !ProvGate(l);
  assert ClassifyLeaf(l) == RAskRenderedOpaque;
  assert !LeafModeAllAuthorized(l);
  assert LeafWF(l);
  var ms: seq<Member> := [SafeRuleMember({7}), OpaqueAskMember({11})];
  assert |ms| > 0;
  assert BatchWF(ms);
  assert ms[1].kind == Ask && ms[1].src == SrcOpaqueIndeterminate;
  assert (exists i :: 0 <= i < |ms| && (ms[i].kind == Ask && ms[i].src == SrcOpaqueIndeterminate));
  P3_UnprovenMemberBatchGovernsTruthfully(ms, l);
  FoldLeavesAuthorizedSingle(l);
  assert !Determination([l], true, true);
  askOut := RequestOutcome(ms, [l], All, true, true, true);
  assert askOut == (Ask, FSrcOpaqueIndeterminate);

  var dm: seq<Member> := [SafeRuleMember({7}), Member(Deny, SrcHardDeny, {11})];
  assert |dm| > 0;
  assert BatchWF(dm);
  assert dm[1].kind == Deny;
  assert exists i :: 0 <= i < |dm| && dm[i].kind == Deny;
  P3_HardDenyPrecedencePreserved(dm, l);
  denyOut := RequestOutcome(dm, [l], All, true, true, true);
  assert denyOut == (Deny, FSrcHardDeny);
}

/**
 * WITNESS P4 — the qualified literal-family automatic occurrence conserves
 * the hardened-plan + Seatbelt obligations {7, 11} into admission and terminal.
 */
method WitnessP4QualifiedContainmentConserved() returns (r: Life)
  ensures Valid(r)
  ensures r.decided && r.decision == Allow
  ensures r.admitted == 1 && r.terminal == 1
  ensures r.admittedConstraints == {7, 11} && r.terminalConstraints == {7, 11}
{
  var evs: seq<(int, Ev)> := [
    (701, EvDecide(QualifiedLiteralFacts())),
    (701, EvAdmitAuto),
    (701, EvTerminalize)
  ];
  TraceFromInitialSatisfiesValid(701, evs);
  r := Run(Initial(701), evs);
  assert Valid(r);
}

/**
 * WITNESS P5 — the completed qualified automatic literal occurrence has zero
 * manual publications / waits, one admitted lifecycle and one terminal.
 */
method WitnessP5QualifiedAutomaticOccurrence() returns (r: Life)
  ensures Valid(r)
  ensures r.decided && r.decision == Allow
  ensures r.manualPublished == 0 && r.approvalWaitCommitted == 0
  ensures r.admitted == 1 && r.terminal == 1
{
  var evs: seq<(int, Ev)> := [
    (702, EvDecide(QualifiedLiteralFacts())),
    (702, EvAdmitAuto),
    (702, EvTerminalize)
  ];
  TraceFromInitialSatisfiesValid(702, evs);
  r := Run(Initial(702), evs);
  assert Valid(r);
}
/**
 * WITNESS P6 — the genuine semantically-equivalent representation pair: the
 * SAME parser-resolved argv data + provenance produced through single vs double
 * quoting classifies identically and yields the SAME composed outcome (no
 * authority amplification).
 */
method WitnessP6EquivalentQuotingRepresentation() returns (a: Leaf, b: Leaf,
  outA: (Decision, FinalSrc), outB: (Decision, FinalSrc))
  ensures LeafWF(a) && LeafWF(b)
  ensures outA == outB
  ensures outA == (Allow, FSrcStructuredPromotion)
{
  a := QuotedAlternationLeaf(QSingle);
  b := QuotedAlternationLeaf(QDouble);
  assert LeafWF(a) && LeafWF(b);
  P6_QuotingRepresentationDoesNotChangeClassification(a, b, QSingle, QDouble);
  P6_QuotingRepresentationDoesNotAmplifyAuthority(a, b, QSingle, QDouble,
    [OpaqueAskMember({7, 11})], All, true, true, true);
  assert ClassifyLeaf(a) == RAskNoRuleMatch;
  assert LeafModeAllAuthorized(a);
  FoldLeavesAuthorizedSingle(a);
  FoldLeavesAuthorizedSingle(b);
  assert ProgramModeAllAuthorized([a]);
  assert ProgramModeAllAuthorized([b]);
  assert Determination([a], true, true);
  OpaqueAskMemberAggregate(true);
  outA := RequestOutcome([OpaqueAskMember({7, 11})], [a], All, true, true, true);
  outB := RequestOutcome([OpaqueAskMember({7, 11})], [b], All, true, true, true);
  assert outA == outB;
  assert outA == (Allow, FSrcStructuredPromotion);
}

