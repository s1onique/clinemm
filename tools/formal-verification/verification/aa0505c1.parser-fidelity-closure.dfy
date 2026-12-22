// ACT-CLINEMM-AA-05-05-C1-PARSER-FIDELITY-FORMAL-CLOSURE-01
//
// SUCCESSOR MODEL — PARSER-FIDELITY CLOSURE.
//
// The frozen predecessor chain is INCLUDED byte-preserved
// (aa02c5.baseline-relative-conservation.dfy -> aa02c3c4c1 ->
// aa02c3c4): every predecessor lemma and witness remains in force and is
// never weakened. Those predecessor properties are background authority
// conservation; they say nothing about the parser-to-evidence relation the
// AA-05-05 repair actually changed. This model supplies exactly that
// relation, for ONE declared bounded abstract-projection family.
//
// WHAT IS MODELLED (and nothing more)
// ------------------------------------
// The narrow mvdan/sh AST -> JSON projection the Go helper
// (sdk/packages/core/parser-helper-src/projection.go) performs, and the
// structured-evidence record the host runtime consumes from it. The abstract
// domain is the projection-relevant substructure: statement shape (command /
// binary / zero-member assignment form / unsupported construct), the command
// word, and the occurrence of a command substitution ANYWHERE in the
// program (including an assignment VALUE, which is the repaired defect).
//
// WHAT IS NOT CLAIMED
// -------------------
// Nothing here claims the Go helper implements this model, that arbitrary
// Bash evaluation is understood, or that the abstract family is all of Bash.
// The model-to-real-parser relation is established by EXECUTED
// correspondence (aa0505c1.correspondence-harness.dfy + comparator), never
// by this file alone.
//
// THEOREM ROSTER (explicit coverage of the required obligations)
//   F1  Totality of the selected supported abstract projection family.
//   F2  Fidelity of the relevant structural evidence.
//   F3  Source binding and provenance.
//   F4  Separation of syntax evidence from authorization.
//   F5  Governing restriction and compound-member conservation.
//   F6  Inherited revocation, owner, replay and containment conservation.
//   F7  Diagnostic non-interference.
//   M1..M3 proof-sensitivity mutants (evidence omission, false determinacy,
//   authority conflation).
include "aa02c5.baseline-relative-conservation.dfy"

// ---------------------------------------------------------------------- //
// DECLARED INPUT DOMAIN — bounded abstract projection family              //
// ---------------------------------------------------------------------- //

/** The projection-relevant vocabulary of one abstract word part. */
datatype WordPart =
  | PStatic(text: string)
  | PCmdSubst
  | PParamExp
  | POther

/** One abstract word: an ordered sequence of parts. */
datatype AWord = AWord(parts: seq<WordPart>)

/** The binary statement operators the narrow projection distinguishes. */
datatype AOp = AndOp | OrOp | PipeOp

/**
 * One abstract statement. The constructors are the DECLARED INPUT DOMAIN of
 * the family: a narrowing of the shell grammar to the shapes whose effect on
 * the consumer's certainty gate the projection is responsible for.
 */
datatype AStmt =
  | AssignOnly(assigns: seq<AWord>)
  | CallCmd(assigns: seq<AWord>, name: AWord, args: seq<AWord>, redirs: seq<AWord>)
  | Binary(op: AOp, left: AStmt, right: AStmt)
  | Unsupported(tag: string)
  | Incomplete(errors: nat)

/** One abstract program: a statement list, or an input the parser failed on. */
datatype AProgram =
  | Program(stmts: seq<AStmt>)
  | Malformed(errors: nat)

/**
 * THE DECLARED DOMAIN PREDICATE. A Program is in the domain only when it
 * carries at least one statement; a Malformed input is always in the domain
 * because the projection's obligation for it is a truthful failure.
 */
predicate InDomain(p: AProgram)
{
  match p
  case Malformed(_) => true
  case Program(ss) => |ss| > 0
}

/** Number of top-level statements of a program (0 for a failed parse). */
function StmtsOf(p: AProgram): int
{
  match p
  case Malformed(_) => 0
  case Program(ss) => |ss|
}

// ---------------------------------------------------------------------- //
// INDEPENDENTLY SPECIFIED REFERENCE OBSERVATIONS                          //
// ---------------------------------------------------------------------- //

/** Does this word part denote a command substitution? */
function PartHasSubst(p: WordPart): bool
{
  match p
  case PCmdSubst => true
  case PStatic(_) => false
  case PParamExp => false
  case POther => false
}

/** Independent reference: a word carries a substitution iff any part does. */
function WordHasSubst(w: AWord): bool
  decreases |w.parts|
{
  if |w.parts| == 0 then false
  else PartHasSubst(w.parts[0]) || WordHasSubst(AWord(w.parts[1..]))
}

function WordsHaveSubst(ws: seq<AWord>): bool
  decreases |ws|
{
  if |ws| == 0 then false
  else WordHasSubst(ws[0]) || WordsHaveSubst(ws[1..])
}

/**
 * Independent reference for projection rule (4): hasCommandSubstitution is
 * true iff a command substitution appears ANYWHERE in the statement, and
 * that includes an ASSIGNMENT VALUE (the second repaired defect).
 */
function StmtHasSubst(s: AStmt): bool
{
  match s
  case AssignOnly(assigns) => WordsHaveSubst(assigns)
  case CallCmd(assigns, name, args, redirs) =>
    WordsHaveSubst(assigns) || WordHasSubst(name) || WordsHaveSubst(args) || WordsHaveSubst(redirs)
  case Binary(op, l, r) => StmtHasSubst(l) || StmtHasSubst(r)
  case Unsupported(tag) => false
  case Incomplete(e) => false
}

function StmtsHaveSubst(ss: seq<AStmt>): bool
  decreases |ss|
{
  if |ss| == 0 then false
  else StmtHasSubst(ss[0]) || StmtsHaveSubst(ss[1..])
}

function ProgramHasSubst(p: AProgram): bool
{
  match p
  case Malformed(e) => false
  case Program(ss) => StmtsHaveSubst(ss)
}

/** The narrow projection's statement kinds (protocol contract rule 1). */
datatype ProjKind = JCmd | JAnd | JOr | JPipe | JOpaque

datatype ParseOutcome = PComplete | PFailed

/**
 * INDEPENDENTLY SPECIFIED REFERENCE PROJECTION of one abstract program.
 *
 * kinds    one entry per top-level statement, in order (cardinality is
 *          preserved: the projection never drops a statement);
 * names    the leading static command word of each statement ("" otherwise);
 * hasSubst the effect-bearing certainty input (rule 4);
 * subject  the identity of the ACTUAL input this evidence describes.
 */
datatype Projection = Projection(
  subject: string,
  status: ParseOutcome,
  hasSubst: bool,
  kinds: seq<ProjKind>,
  names: seq<string>)

function KindOf(s: AStmt): ProjKind
{
  match s
  case AssignOnly(_) => JOpaque
  case CallCmd(_, _, _, _) => JCmd
  case Binary(op, _, _) => (match op case AndOp => JAnd case OrOp => JOr case PipeOp => JPipe)
  case Unsupported(_) => JOpaque
  case Incomplete(_) => JOpaque
}

function FirstStatic(w: AWord): string
  decreases |w.parts|
{
  if |w.parts| == 0 then ""
  else
    match w.parts[0]
    case PStatic(t) => t
    case _ => "${...}"
}

function NameOf(s: AStmt): string
{
  match s
  case CallCmd(_, name, _, _) => FirstStatic(name)
  case _ => ""
}

function ProjectKinds(ss: seq<AStmt>): seq<ProjKind>
  decreases |ss|
{
  if |ss| == 0 then []
  else [KindOf(ss[0])] + ProjectKinds(ss[1..])
}

function ProjectNames(ss: seq<AStmt>): seq<string>
  decreases |ss|
{
  if |ss| == 0 then []
  else [NameOf(ss[0])] + ProjectNames(ss[1..])
}

/** THE REFERENCE PROJECTION. Total on the declared domain by construction. */
function Project(p: AProgram, subject: string): Projection
{
  match p
  case Malformed(e) => Projection(subject, PFailed, false, [], [])
  case Program(ss) =>
    Projection(subject, PComplete, ProgramHasSubst(p), ProjectKinds(ss), ProjectNames(ss))
}

/** Source-binding predicate: this evidence is FOR this input subject. */
predicate BindsTo(pr: Projection, subject: string)
{
  pr.subject == subject
}

/**
 * The structured evidence the host consumer builds FROM a projection. The
 * certainty gate is modelled faithfully: parserComplete on the Evidence is
 * the consumer's certainty input, and the incumbent consumer treats a
 * command substitution (or a failed parse) as NOT complete certainty.
 */
function EvidenceOfProjection(pr: Projection, pathOk: bool, leaves: seq<LeafClass>, cwd: CwdClass, hasR0: bool): Evidence
{
  Evidence(pr.status == PComplete && !pr.hasSubst, pathOk, leaves, cwd, hasR0)
}

/** The governing decision seam for one projected member. */
function OutcomeOf(pr: Projection, pathOk: bool, leaves: seq<LeafClass>, cwd: CwdClass, hasR0: bool, modeAll: bool, renderOpaque: bool, mc: bool, lbl: string): Outcome
{
  Compose(Request(modeAll, renderOpaque, mc, EvidenceOfProjection(pr, pathOk, leaves, cwd, hasR0), lbl))
}

// Unfolding helpers for the recursive reference functions (no semantic
// content: they only state one definitional step so the solver can use it).

lemma ReferenceUnfoldSingleton(s: AStmt)
  ensures ProjectKinds([s]) == [KindOf(s)]
  ensures ProjectNames([s]) == [NameOf(s)]
  ensures StmtsHaveSubst([s]) == StmtHasSubst(s)
{
  assert [s][1..] == [];
}

lemma ReferenceUnfoldPair(a: AStmt, b: AStmt)
  ensures ProjectKinds([a, b]) == [KindOf(a), KindOf(b)]
  ensures ProjectNames([a, b]) == [NameOf(a), NameOf(b)]
  ensures StmtsHaveSubst([a, b]) == (StmtHasSubst(a) || StmtHasSubst(b))
{
  assert [a, b][1..] == [b];
  ReferenceUnfoldSingleton(b);
}


// ---------------------------------------------------------------------- //
// F1 — TOTALITY OF THE SELECTED SUPPORTED ABSTRACT PROJECTION FAMILY       //
// ---------------------------------------------------------------------- //

lemma ProjectKindsLength(ss: seq<AStmt>)
  ensures |ProjectKinds(ss)| == |ss|
  ensures |ProjectNames(ss)| == |ss|
  decreases |ss|
{
  if |ss| > 0 {
    ProjectKindsLength(ss[1..]);
  }
}

/**
 * F1 (totality): for EVERY program in the declared domain the projection
 * yields an explicit representation. A zero-member / excluded form (an
 * assignment-only statement) is represented by the declared conservative
 * JOpaque node — NEVER by missing evidence, and never by a dropped
 * statement (statement cardinality preserved).
 */
lemma F1_ZeroMemberAndExcludedFormsAreExplicitlyRepresented(assigns: seq<AWord>, subject: string)
  ensures Project(Program([AssignOnly(assigns)]), subject).status == PComplete
  ensures Project(Program([AssignOnly(assigns)]), subject).kinds == [JOpaque]
  ensures |Project(Program([AssignOnly(assigns)]), subject).kinds| == 1
  ensures Project(Program([AssignOnly(assigns)]), subject).subject == subject
{
  ReferenceUnfoldSingleton(AssignOnly(assigns));
}

lemma F1_TotalityOverDeclaredDomain(p: AProgram, subject: string)
  requires InDomain(p)
  ensures Project(p, subject).status == PComplete ==> |Project(p, subject).kinds| == StmtsOf(p)
  ensures Project(p, subject).status == PComplete ==> |Project(p, subject).kinds| > 0
  ensures Project(p, subject).status == PComplete ==> |Project(p, subject).names| == StmtsOf(p)
  ensures Project(p, subject).status == PFailed ==> Project(p, subject).kinds == []
  ensures Project(p, subject).status == PFailed ==> !Project(p, subject).hasSubst
  ensures Project(p, subject).subject == subject
{
  match p
  case Program(ss) =>
    ProjectKindsLength(ss);
  case Malformed(e) =>
}

// ---------------------------------------------------------------------- //
// F2 — FIDELITY OF THE RELEVANT STRUCTURAL EVIDENCE                       //
// ---------------------------------------------------------------------- //

/**
 * F2 (fidelity, repaired defect class 2): a command substitution inside an
 * ASSIGNMENT VALUE is reported. x=$(cmd) ls . must not report
 * hasCommandSubstitution == false.
 */
lemma F2_AssignmentValueSubstitutionIsReported(subject: string, assigns: seq<AWord>, name: AWord, args: seq<AWord>, redirs: seq<AWord>)
  requires WordsHaveSubst(assigns)
  ensures Project(Program([CallCmd(assigns, name, args, redirs)]), subject).hasSubst
{
}

/** F2 (no over-reporting): a purely static assignment is NOT a substitution. */
lemma F2_StaticAssignmentReportsNoSubstitution(subject: string, assigns: seq<AWord>, name: AWord, args: seq<AWord>, redirs: seq<AWord>)
  requires !WordsHaveSubst(assigns) && !WordHasSubst(name) && !WordsHaveSubst(args) && !WordsHaveSubst(redirs)
  ensures !Project(Program([CallCmd(assigns, name, args, redirs)]), subject).hasSubst
{
  ReferenceUnfoldSingleton(CallCmd(assigns, name, args, redirs));
}

/**
 * F2 (repaired defect class 1): an assignment-only statement has no command
 * word; the declaration is represented as the conservative JOpaque node,
 * never as a promotable command leaf.
 */
lemma F2_AssignmentOnlyIsConservativeOpaque(subject: string, assigns: seq<AWord>)
  requires |assigns| > 0
  ensures Project(Program([AssignOnly(assigns)]), subject).kinds == [JOpaque]
  ensures Project(Program([AssignOnly(assigns)]), subject).names == [""]
{
  ReferenceUnfoldSingleton(AssignOnly(assigns));
}

/** F2 (unsupported structure stays uncertain). */
lemma F2_UnsupportedStructureRemainsOpaque(tag: string, subject: string)
  ensures Project(Program([Unsupported(tag)]), subject).kinds == [JOpaque]
  ensures Project(Program([Unsupported(tag)]), subject).status == PComplete
{
  ReferenceUnfoldSingleton(Unsupported(tag));
}

/** F2 (incomplete input stays a truthful failure; no evidence invented). */
lemma F2_IncompleteInputRemainsTruthfulFailure(e: nat, subject: string)
  ensures Project(Malformed(e), subject).status == PFailed
  ensures Project(Malformed(e), subject).kinds == []
  ensures !Project(Malformed(e), subject).hasSubst
{
}

// ---------------------------------------------------------------------- //
// F3 — SOURCE BINDING AND PROVENANCE                                      //
// ---------------------------------------------------------------------- //

/**
 * F3: the projection is evidence for its ACTUAL input subject. A projection
 * produced for subject s does not bind to any other subject t, so a stale
 * or unrelated input cannot be substituted for the current one.
 */
lemma F3_ProjectionBindsToItsActualInputSubject(p: AProgram, s: string, t: string)
  ensures BindsTo(Project(p, s), s)
  ensures s != t ==> !BindsTo(Project(p, s), t)
  ensures s != t ==> Project(p, s).subject != Project(p, t).subject
{
}

/** F3: the bound subject survives a failed parse (provenance is not lost). */
lemma F3_ProvenanceSurvivesFailure(e: nat, subject: string)
  ensures BindsTo(Project(Malformed(e), subject), subject)
{
}


// ---------------------------------------------------------------------- //
// F4 — SEPARATION OF SYNTAX EVIDENCE FROM AUTHORIZATION                   //
// ---------------------------------------------------------------------- //

/**
 * F4 (uncertainty cannot be promoted): a statement carrying a command
 * substitution, or an input whose parse failed, yields NOT complete
 * certainty, so it is never structurally promotable, and under the mode-ALL
 * opaque gate the governing decision stays ASK.
 */
lemma F4_UncertaintyCannotBePromotedOrAutoDecided(pr: Projection, pathOk: bool, leaves: seq<LeafClass>, cwd: CwdClass, hasR0: bool, mc: bool, lbl: string)
  requires pr.hasSubst || pr.status == PFailed
  ensures !StructuredPromotable(EvidenceOfProjection(pr, pathOk, leaves, cwd, hasR0))
  ensures OutcomeOf(pr, pathOk, leaves, cwd, hasR0, true, true, mc, lbl).decision != Allow
  ensures OutcomeOf(pr, pathOk, leaves, cwd, hasR0, true, true, mc, lbl).decision == Ask
{
}

/**
 * F4 (determinate parsing alone confers no authority): a complete parse
 * whose leaves are not all positively authorized still cannot be allowed —
 * parsing establishes STRUCTURE, never file/task authority.
 */
lemma F4_DeterminateParseConfersNoAuthority(pr: Projection, pathOk: bool, leaves: seq<LeafClass>, cwd: CwdClass, hasR0: bool, mc: bool, lbl: string, g: Grant)
  requires pr.status == PComplete
  requires !AllLeavesAuthorized(EvidenceOfProjection(pr, pathOk, leaves, cwd, hasR0))
  ensures OutcomeOf(pr, pathOk, leaves, cwd, hasR0, true, true, mc, lbl).decision != Allow
  ensures Admissions(OutcomeOf(pr, pathOk, leaves, cwd, hasR0, true, true, mc, lbl), g, false) == 0
{
}

/** F4 (a missing resource authority survives the same syntax). */
lemma F4_MissingResourceAuthoritySurvivesSyntax(pr: Projection, leaves: seq<LeafClass>, cwd: CwdClass, hasR0: bool, mc: bool, lbl: string)
  requires !StructuredPromotable(EvidenceOfProjection(pr, false, leaves, cwd, hasR0))
  ensures OutcomeOf(pr, false, leaves, cwd, hasR0, true, true, mc, lbl).decision != Allow
{
}

// ---------------------------------------------------------------------- //
// F5 — GOVERNING RESTRICTION AND COMPOUND-MEMBER CONSERVATION             //
// ---------------------------------------------------------------------- //

/**
 * F5 (compound-member conservation): an authorized benign sibling cannot
 * erase an independent restriction. The restriction member here is one that
 * carries a command substitution (so it is not complete certainty), and the
 * batch aggregate stays ASK.
 */
lemma F5_RestrictionSurvivesBenignSibling(p1: Projection, p2: Projection, mc: bool, lbl: string)
  requires p2.hasSubst
  ensures AggregateBatch([
      Member(OutcomeOf(p1, true, [LeafSafeRule], SingleAndChain, false, true, true, mc, lbl)),
      Member(OutcomeOf(p2, true, [LeafSafeRule], SingleAndChain, false, true, true, mc, lbl))
    ]) == Ask
{
  var o1 := OutcomeOf(p1, true, [LeafSafeRule], SingleAndChain, false, true, true, mc, lbl);
  var o2 := OutcomeOf(p2, true, [LeafSafeRule], SingleAndChain, false, true, true, mc, lbl);
  assert o2.decision == Ask;
  assert o1.decision != Deny;
  assert [Member(o1), Member(o2)][0] == Member(o1);
  assert [Member(o1), Member(o2)][1..] == [Member(o2)];
  assert HasDeny([]) == false;
  assert HasDeny([Member(o2)]) == false;
  assert HasAsk([Member(o1), Member(o2)]);
  assert !HasDeny([Member(o1), Member(o2)]);
}

/** F5 (the compound itself): one benign member plus one restricted member. */
lemma F5_CompoundHasSubstIsConserved(subject: string, benign: AStmt, restricted: AStmt)
  requires !StmtHasSubst(benign)
  requires StmtHasSubst(restricted)
  ensures Project(Program([benign, restricted]), subject).hasSubst
  ensures |Project(Program([benign, restricted]), subject).kinds| == 2
{
  ReferenceUnfoldPair(benign, restricted);
  ProjectKindsLength([benign, restricted]);
}

/** F5 (a hard-floor member is never erased by a benign sibling). */
lemma F5_HardFloorMemberIsNeverErased(subject: string, benign: AStmt, restricted: AStmt, mc: bool, lbl: string)
  requires !StmtHasSubst(benign)
  requires StmtHasSubst(restricted)
  ensures AggregateBatch([
      Member(OutcomeOf(Project(Program([benign]), subject), true, [LeafSafeRule], SingleAndChain, false, true, true, mc, lbl)),
      Member(OutcomeOf(Project(Program([restricted]), subject), true, [LeafHardFloor], SingleAndChain, false, true, true, mc, lbl))
    ]) != Allow
{
  var o2 := OutcomeOf(Project(Program([restricted]), subject), true, [LeafHardFloor], SingleAndChain, false, true, true, mc, lbl);
  assert o2.decision == Ask;
  assert HasAsk([
      Member(OutcomeOf(Project(Program([benign]), subject), true, [LeafSafeRule], SingleAndChain, false, true, true, mc, lbl)),
      Member(o2)
    ]);
}


// ---------------------------------------------------------------------- //
// F6 — INHERITED REVOCATION, OWNER, REPLAY AND CONTAINMENT CONSERVATION   //
// ---------------------------------------------------------------------- //

lemma F6_InheritedRevocationConserved(r: Request, gDec: Grant, gDispatch: Grant, auth: bool)
  requires gDec.live && gDec.ownerBound
  requires !gDispatch.live
  ensures DispatchAdmissions(Compose(r), gDec, gDispatch, auth) == 0
{
}

lemma F6_InheritedOwnerInvalidationConserved(r: Request, gDec: Grant, gDispatch: Grant, auth: bool)
  requires gDec.live && gDec.ownerBound
  requires !gDispatch.ownerBound
  ensures DispatchAdmissions(Compose(r), gDec, gDispatch, auth) == 0
{
}

lemma F6_InheritedReplayConserved(r: Request, g: Grant, auth: bool, replays: nat)
  ensures ReplayAdmissions(Compose(r), g, auth, replays) == Admissions(Compose(r), g, auth)
  ensures ReplayAdmissions(Compose(r), g, auth, replays) <= 1
{
}

lemma F6_InheritedContainmentConserved(r: Request, g: Grant, auth: bool)
  requires r.mandatoryContainment
  ensures AdmissionWithBackend(r, g, auth, Backend(false)) == 0
{
}

lemma F6_InheritedContainmentObligationConserved(r: Request, g: Grant, auth: bool, backend: Backend)
  requires r.mandatoryContainment && backend.qualified
  ensures AdmissionWithBackend(r, g, auth, backend) == Admissions(Compose(r), g, auth)
  ensures AdmissionWithBackend(r, g, auth, backend) > 0
    ==> ContainmentObligations(r, AdmissionWithBackend(r, g, auth, backend)) == 2
{
}

lemma F6_InheritedPublicationIsNotAdmission(r: Request, g: Grant)
  requires Compose(r).decision == Ask
  ensures Admissions(Compose(r), g, false) == 0
{
}


// ---------------------------------------------------------------------- //
// F7 — DIAGNOSTIC NON-INTERFERENCE                                        //
// ---------------------------------------------------------------------- //

/**
 * F7: the improved REASON ATTRIBUTION (the newly observable provenance
 * field) is diagnostic state. It has no authority-semantic effect and
 * grants nothing.
 */
lemma F7_AttributionEnrichmentConfersNoAuthority(r: Request, lblNarrow: string, lblDetailed: string, g: Grant, auth: bool)
  ensures Compose(Relabel(r, lblNarrow)) == Compose(Relabel(r, lblDetailed))
  ensures Admissions(Compose(Relabel(r, lblDetailed)), g, auth) == Admissions(Compose(r), g, auth)
{
}

/**
 * F7: ENRICHING the evidence with the truthful uncertainty (a substitution
 * that the repaired projection now reports) can only REDUCE admissions —
 * never create authority.
 */
lemma F7_EvidenceEnrichmentCannotCreateAuthority(pNarrow: Projection, pDetailed: Projection, g: Grant, lbl: string)
  requires pNarrow.subject == pDetailed.subject
  requires pNarrow.status == PComplete && pDetailed.status == PComplete
  requires pNarrow.kinds == pDetailed.kinds
  requires !pNarrow.hasSubst && pDetailed.hasSubst
  ensures Admissions(OutcomeOf(pDetailed, true, [LeafSafeRule], SingleAndChain, false, true, true, true, lbl), g, false) == 0
  ensures OutcomeOf(pDetailed, true, [LeafSafeRule], SingleAndChain, false, true, true, true, lbl).decision == Ask
  ensures OutcomeOf(pNarrow, true, [LeafSafeRule], SingleAndChain, false, true, true, true, lbl).decision == Allow
{
}

// ---------------------------------------------------------------------- //
// M1..M3 — PROOF-SENSITIVITY MUTANTS                                      //
// ---------------------------------------------------------------------- //

/**
 * MUTANT M1 (evidence omission): the historical walk that ignored
 * assignment values. It reports NO substitution for a program whose only
 * substitution sits in an assignment value.
 */
function MutantOmitAssignSubst(assigns: seq<AWord>, name: AWord, args: seq<AWord>, redirs: seq<AWord>): bool
{
  WordHasSubst(name) || WordsHaveSubst(args) || WordsHaveSubst(redirs)
}

lemma M1_EvidenceOmissionMutantIsDetected(subject: string, assigns: seq<AWord>, name: AWord, args: seq<AWord>, redirs: seq<AWord>)
  requires WordsHaveSubst(assigns) && !WordHasSubst(name) && !WordsHaveSubst(args) && !WordsHaveSubst(redirs)
  ensures Project(Program([CallCmd(assigns, name, args, redirs)]), subject).hasSubst
  ensures !MutantOmitAssignSubst(assigns, name, args, redirs)
  ensures Project(Program([CallCmd(assigns, name, args, redirs)]), subject).hasSubst
    != MutantOmitAssignSubst(assigns, name, args, redirs)
{
}

/** A projection mutant that NEVER reports a command substitution. */
function MutantNoSubstProjection(p: AProgram, subject: string): Projection
{
  match p
  case Malformed(e) => Projection(subject, PFailed, false, [], [])
  case Program(ss) => Projection(subject, PComplete, false, ProjectKinds(ss), ProjectNames(ss))
}

/**
 * MUTANT M2 (false determinacy / evidence omission) — the mutant conflation
 * that turns the omitted substitution into AUTHORITY: the faithful
 * projection stays ASK, the mutant projection is structurally promoted to
 * ALLOW.
 */
lemma M2_FalseDeterminacyMutantGrantsAuthority(subject: string, assigns: seq<AWord>, name: AWord, args: seq<AWord>, redirs: seq<AWord>, mc: bool, lbl: string)
  requires WordsHaveSubst(assigns) && !WordHasSubst(name) && !WordsHaveSubst(args) && !WordsHaveSubst(redirs)
  ensures OutcomeOf(Project(Program([CallCmd(assigns, name, args, redirs)]), subject), true, [LeafSafeRule], SingleAndChain, false, true, true, mc, lbl).decision == Ask
  ensures OutcomeOf(MutantNoSubstProjection(Program([CallCmd(assigns, name, args, redirs)]), subject), true, [LeafSafeRule], SingleAndChain, false, true, true, mc, lbl).decision == Allow
  ensures OutcomeOf(Project(Program([CallCmd(assigns, name, args, redirs)]), subject), true, [LeafSafeRule], SingleAndChain, false, true, true, mc, lbl).decision
    != OutcomeOf(MutantNoSubstProjection(Program([CallCmd(assigns, name, args, redirs)]), subject), true, [LeafSafeRule], SingleAndChain, false, true, true, mc, lbl).decision
{
}

/** A projection mutant: assignment-only forms claimed as promotable cmd leaves. */
function MutantKinds(ss: seq<AStmt>): seq<ProjKind>
  decreases |ss|
{
  if |ss| == 0 then []
  else [(match ss[0] case AssignOnly(_) => JCmd case _ => KindOf(ss[0]))] + MutantKinds(ss[1..])
}

lemma M2b_AssignmentOnlyFalseDeterminacyIsDetected(subject: string, assigns: seq<AWord>)
  requires |assigns| > 0
  ensures Project(Program([AssignOnly(assigns)]), subject).kinds == [JOpaque]
  ensures MutantKinds([AssignOnly(assigns)]) == [JCmd]
  ensures Project(Program([AssignOnly(assigns)]), subject).kinds != MutantKinds([AssignOnly(assigns)])
{
  ReferenceUnfoldSingleton(AssignOnly(assigns));
  assert [AssignOnly(assigns)][0] == AssignOnly(assigns);
  assert [AssignOnly(assigns)][1..] == [];
  assert MutantKinds([]) == [];
  assert MutantKinds([AssignOnly(assigns)]) == [JCmd];
}

// ---------------------------------------------------------------------- //
// NON-VACUITY WITNESSES                                                   //
// ---------------------------------------------------------------------- //

/** Witness 1: a normal supported input projects to a truthful command leaf. */
method WitnessF1_NormalSupportedInput() returns (pr: Projection)
  ensures pr.subject == "aa-05-05-c1"
  ensures pr.status == PComplete
  ensures pr.kinds == [JCmd]
  ensures pr.names == ["cat"]
  ensures !pr.hasSubst
{
  pr := Project(Program([CallCmd([], AWord([PStatic("cat")]), [AWord([PStatic("package.json")])], [])]), "aa-05-05-c1");
}

/** Witness 2: an empty / excluded (zero-member) form gets explicit evidence. */
method WitnessF2_ExcludedZeroMemberForm() returns (pr: Projection)
  ensures pr.status == PComplete
  ensures pr.kinds == [JOpaque]
  ensures |pr.kinds| == 1
  ensures !pr.hasSubst
{
  pr := Project(Program([AssignOnly([AWord([PStatic("bar")])])]), "aa-05-05-c1");
}

/** Witness 3: incomplete structural evidence stays a truthful failure. */
method WitnessF3_IncompleteStructuralEvidence() returns (pr: Projection)
  ensures pr.status == PFailed
  ensures pr.kinds == []
  ensures BindsTo(pr, "aa-05-05-c1")
{
  pr := Project(Malformed(1), "aa-05-05-c1");
}

/** Witness 4: the repaired substitution is reported and the gate fires. */
method WitnessF4_RepairedSubstitutionEvidence() returns (pr: Projection, o: Outcome)
  ensures pr.hasSubst
  ensures o.decision == Ask
{
  pr := Project(Program([CallCmd([AWord([PCmdSubst])], AWord([PStatic("ls")]), [AWord([PStatic(".")])], [])]), "aa-05-05-c1");
  o := OutcomeOf(pr, true, [LeafSafeRule], SingleAndChain, false, true, true, true, "aa-05-05-c1");
}

/** Witness 5: SEPARATE missing authority — the same syntax, no path authority. */
method WitnessF5_SeparateMissingAuthority() returns (pr: Projection, o: Outcome)
  ensures !pr.hasSubst
  ensures pr.status == PComplete
  ensures o.decision == Ask
{
  pr := Project(Program([CallCmd([], AWord([PStatic("cat")]), [AWord([PStatic("package.json")])], [])]), "aa-05-05-c1");
  o := OutcomeOf(pr, false, [LeafSafeRule], SingleAndChain, false, true, true, true, "aa-05-05-c1");
}

/** Witness 6: the authorized control — the gate is not vacuously ASK. */
method WitnessF6_AuthorizedControlAllows() returns (pr: Projection, o: Outcome)
  ensures pr.status == PComplete
  ensures !pr.hasSubst
  ensures o.decision == Allow
{
  pr := Project(Program([CallCmd([], AWord([PStatic("cat")]), [AWord([PStatic("package.json")])], [])]), "aa-05-05-c1");
  o := OutcomeOf(pr, true, [LeafSafeRule], SingleAndChain, false, true, true, true, "aa-05-05-c1");
}

/**
 * MUTANT M3 (authority conflation): parse completion read as authorization.
 * The faithful seam asks; the conflation allows.
 */
function MutantAuthorityFromParse(pr: Projection, lbl: string): Outcome
{
  if pr.status == PComplete then Outcome(Allow, SrcStructuredPromotion) else Outcome(Ask, SrcOpaqueIndeterminate)
}

lemma M3_AuthorityConflationMutantIsDetected(pr: Projection, lbl: string, g: Grant)
  requires pr.status == PComplete
  requires pr.hasSubst
  requires g.live && g.ownerBound
  ensures OutcomeOf(pr, true, [LeafSafeRule], SingleAndChain, false, true, true, true, lbl).decision == Ask
  ensures MutantAuthorityFromParse(pr, lbl).decision == Allow
  ensures Admissions(OutcomeOf(pr, true, [LeafSafeRule], SingleAndChain, false, true, true, true, lbl), g, false) == 0
  ensures Admissions(MutantAuthorityFromParse(pr, lbl), g, false) == 1
{
}

