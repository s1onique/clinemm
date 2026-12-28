// ACT-CLINEMM-ACE-02-C2-AUTHORIZATION-LATTICE-AND-CAUSAL-RECEIVING-QUALIFICATION-01
//
// ADDITIVE ACE-02-C2 contract. It models the BOUNDED implementation that W1
// actually shipped, not hypothetical complete safe execution:
//   * Q1  command-policy.ts evaluateOne `case "all"`: the ALL fallback now
//          requires the C1 argv-faithful projection; a non-faithful typed
//          subject is ASK (host_mode_all_argv_projection_indeterminate).
//   * Q2  command-risk.ts: ALL THREE V2 promotion branches additionally
//          require `parserSubjectFaithful`.
//   * Q3  the received verdict + returned plan must belong to the SAME
//          invocation occurrence that dispatches (toolCallId/revision/plan
//          digest), prepare must succeed, and dispatch is at-most-once.
//
// EXPLICIT LIMITED DOMAIN: string content is modelled by the Token faithful
// flag (an abstract classification computed by the trusted projection
// predicate, not re-derived here); commands are not modelled below the
// executable/argv/operand boundary; no OS isolation or complete executability
// claim is made.
//
// No assume / axiom / verify-false statement is used anywhere in this file.

datatype Mode = ModeAll | ModeSafeOnly | ModeManual

datatype Decision = Allow | Ask | Deny

datatype Reason =
  RDeny
| RRuleMatched
| RHostModeAll
| RHostModeAllIndeterminate
| RHostWorkspaceAsk

// A typed token carries the trusted faithful-projection classification of the
// C1 predicate isArgvFaithfulProjection (`text` nonempty and boundary-clean).
datatype Token = Token(text: string, faithful: bool)

// A typed subject: exact ordered executable + argv.
datatype Subject = Subject(executable: string, argv: seq<Token>)

datatype EvidenceEntry = EvidenceEntry(operand: string, resolved: bool, contained: bool)

datatype Snapshot = Snapshot(
  mode: Mode,
  grantLive: bool,
  subjectMatches: bool,
  revision: int
)

function Join(ts: seq<string>): string
  decreases |ts|
{
  if |ts| == 0 then ""
  else if |ts| == 1 then ts[0]
  else ts[0] + " " + Join(ts[1..])
}

function ArgvTexts(s: Subject): seq<string> {
  seq(|s.argv|, i requires 0 <= i < |s.argv| => s.argv[i].text)
}

function ArgvFaithFlags(s: Subject): seq<bool> {
  seq(|s.argv|, i requires 0 <= i < |s.argv| => s.argv[i].faithful)
}

// Rendered display (the flattened string the V2 parser receives). It is a
// LOSSY projection: distinct argv vectors can render identically.
function Display(s: Subject): string {
  s.executable + " " + Join(ArgvTexts(s))
}

// Exact identity: ordered executable + argv texts + per-token faithfulness.
function SubjectIdentity(s: Subject): (string, seq<string>, seq<bool>) {
  (s.executable, ArgvTexts(s), ArgvFaithFlags(s))
}

predicate ArgvFaithful(s: Subject) {
  forall i :: 0 <= i < |s.argv| ==> s.argv[i].faithful
}

// Positional exact evidence: index i must be evidenced by entry i.
function BoundAll(s: Subject, ev: seq<EvidenceEntry>): bool {
  |ev| == |s.argv| &&
  forall i :: 0 <= i < |s.argv| ==>
    ev[i].operand == s.argv[i].text && ev[i].resolved && ev[i].contained
}

// ---------------------------------------------------------------------------
// FQ01 / FQ03(Q1) — the V1 authorization lattice
// ---------------------------------------------------------------------------

function EvaluateOne(snap: Snapshot, s: Subject, denyMatched: bool, ruleMatched: bool,
                     ev: seq<EvidenceEntry>): (Decision, Reason) {
  if denyMatched then (Deny, RDeny)
  else if !snap.grantLive || !snap.subjectMatches || snap.revision < 0 then (Ask, RHostWorkspaceAsk)
  else if ruleMatched && ArgvFaithful(s) && BoundAll(s, ev) then (Allow, RRuleMatched)
  else if snap.mode == ModeAll then
    if ArgvFaithful(s) && BoundAll(s, ev) then (Allow, RHostModeAll)
    else (Ask, RHostModeAllIndeterminate)
  else (Ask, RHostWorkspaceAsk)
}

// FQ01 — model fields cannot grant authority: a stale/foreign/revoked snapshot
// yields ASK.
lemma FQ01_StaleForeignRevokedNeverAllow(snap: Snapshot, s: Subject, denyMatched: bool,
                                         ruleMatched: bool, ev: seq<EvidenceEntry>)
  requires !denyMatched
  requires !snap.grantLive || !snap.subjectMatches || snap.revision < 0
  ensures EvaluateOne(snap, s, denyMatched, ruleMatched, ev).0 == Ask
{
}

// FQ03(Q1) — deny precedence is unconditional.
lemma FQ03_DenyPrecedence(snap: Snapshot, s: Subject, ruleMatched: bool, ev: seq<EvidenceEntry>)
  ensures EvaluateOne(snap, s, true, ruleMatched, ev) == (Deny, RDeny)
{
}

// FQ03(Q1) — the COMPLETE lattice, including the ALL fallback, cannot turn a
// missing/indeterminate delegation premise into automatic authority.
lemma FQ03_ModeAllRequiresFaithfulAndBound(snap: Snapshot, s: Subject, ruleMatched: bool,
                                           ev: seq<EvidenceEntry>)
  requires snap.mode == ModeAll
  requires !(ArgvFaithful(s) && BoundAll(s, ev))
  ensures EvaluateOne(snap, s, false, ruleMatched, ev).0 != Allow
{
  if snap.grantLive && snap.subjectMatches && snap.revision >= 0 {
    if ruleMatched && ArgvFaithful(s) && BoundAll(s, ev) {
      assert false;
    }
  }
}

// FQ03(Q1) — a non-token-faithful typed subject never reaches ALLOW on the ALL
// path even with a complete positional evidence vector.
lemma FQ03_NonFaithfulNeverAllow(snap: Snapshot, s: Subject, ruleMatched: bool, ev: seq<EvidenceEntry>)
  requires !ArgvFaithful(s)
  ensures EvaluateOne(snap, s, false, ruleMatched, ev).0 != Allow
{
  if snap.grantLive && snap.subjectMatches && snap.revision >= 0 {
    assert !(ruleMatched && ArgvFaithful(s) && BoundAll(s, ev));
    assert !(ArgvFaithful(s) && BoundAll(s, ev));
  }
}

// FQ03(Q1) — the conserved ordinary faithful case on the ALL path.
lemma FQ03_FaithfulBoundShellConserved(snap: Snapshot, s: Subject, ev: seq<EvidenceEntry>)
  requires snap.mode == ModeAll && snap.grantLive && snap.subjectMatches && snap.revision >= 0
  requires ArgvFaithful(s) && BoundAll(s, ev)
  ensures EvaluateOne(snap, s, false, false, ev) == (Allow, RHostModeAll)
{
  assert !(false && ArgvFaithful(s) && BoundAll(s, ev));
}

// ---------------------------------------------------------------------------
// FQ02 / FQ03(Q2) — V2 promotion from a flattened rendering
// ---------------------------------------------------------------------------

datatype Band = BandAllow | BandAsk | BandDeny

// The parser/promotion evidence available to V2 in the implementation.
// `sourceDigest` authenticates ONLY the flattened rendering; `subjectDigest`
// binds the ACTUAL typed subject; `parserSubjectFaithful` is the shipped
// `parserSubjectFaithful` guard (normalized.every(isArgvFaithfulProjection)).
datatype ParserEvidence = ParserEvidence(
  parseComplete: bool,
  sourceDigest: string,
  subjectDigest: string,
  parserSubjectFaithful: bool,
  hardFloor: bool
)

function FlagText(b: bool): string {
  if b then "F" else "N"
}

function SubjectDigest(s: Subject): string {
  Display(s) + "|" + s.executable + "|" + Join(ArgvTexts(s)) + "|" +
    Join(seq(|s.argv|, i requires 0 <= i < |s.argv| => FlagText(s.argv[i].faithful)))
}

// The shipped V2 disposition: withhold promotion unless the parser subject is
// faithful to the actual typed subject, the subject digest binds it, and the
// exact per-position evidence binds every token. Hard floor and DENY are prior.
function PromoteV2(band: Band, s: Subject, ev: seq<EvidenceEntry>, pe: ParserEvidence): Band {
  if pe.hardFloor then BandAsk
  else if band == BandDeny then BandDeny
  else if !pe.parserSubjectFaithful then band
  else if pe.subjectDigest != SubjectDigest(s) then band
  else if !BoundAll(s, ev) then band
  else BandAllow
}

// FQ02 — a positive parser projection requires sound subject equivalence: the
// verdict can only be BandAllow when the parsed subject IS the actual subject.
lemma FQ02_PromotionRequiresTokensAndDigest(s: Subject, ev: seq<EvidenceEntry>, pe: ParserEvidence)
  requires PromoteV2(BandAsk, s, ev, pe) == BandAllow
  ensures pe.parserSubjectFaithful && pe.subjectDigest == SubjectDigest(s) &&
          BoundAll(s, ev)
{
}

// FQ02 — different vectors may share the DISPLAY but not the IDENTITY.
lemma FQ02_SameDisplayDistinctIdentity()
  ensures Display(Subject("ls", [Token("apps/cli apps/vscode", false)])) ==
          Display(Subject("ls", [Token("apps/cli", true), Token("apps/vscode", true)]))
  ensures SubjectIdentity(Subject("ls", [Token("apps/cli apps/vscode", false)])) !=
          SubjectIdentity(Subject("ls", [Token("apps/cli", true), Token("apps/vscode", true)]))
  ensures SubjectDigest(Subject("ls", [Token("apps/cli apps/vscode", false)])) !=
          SubjectDigest(Subject("ls", [Token("apps/cli", true), Token("apps/vscode", true)]))
{
}

// FQ03(Q2) — rendered source-digest agreement ALONE is insufficient: a complete
// parse whose subject is not faithful to the actual typed subject cannot promote
// an ASK reason.
lemma FQ03_RenderedDigestAloneDoesNotPromote(s: Subject, ev: seq<EvidenceEntry>, pe: ParserEvidence)
  requires pe.parseComplete
  requires pe.sourceDigest == Display(s)
  requires !pe.parserSubjectFaithful
  ensures PromoteV2(BandAsk, s, ev, pe) == BandAsk
{
}

// FQ03(Q2) — no promotion of a prohibited/authority-bearing refusal.
lemma FQ03_HardFloorNeverPromoted(s: Subject, ev: seq<EvidenceEntry>, pe: ParserEvidence)
  requires pe.hardFloor
  ensures PromoteV2(BandAllow, s, ev, pe) != BandAllow
  ensures PromoteV2(BandAsk, s, ev, pe) != BandAllow
{
}

lemma FQ03_DenyNeverPromoted(s: Subject, ev: seq<EvidenceEntry>, pe: ParserEvidence)
  requires !pe.hardFloor
  ensures PromoteV2(BandDeny, s, ev, pe) == BandDeny
{
}

// FQ03(Q2) — the conserved ordinary shell case.
lemma FQ03_OrdinaryFaithfulPromotionConserved(s: Subject, ev: seq<EvidenceEntry>, pe: ParserEvidence)
  requires !pe.hardFloor && pe.parserSubjectFaithful && pe.subjectDigest == SubjectDigest(s)
  requires BoundAll(s, ev)
  ensures PromoteV2(BandAsk, s, ev, pe) == BandAllow
{
}

// ---------------------------------------------------------------------------
// FQ04 — route binding and mandatory prepare/backend prerequisites
// ---------------------------------------------------------------------------

datatype Route = RouteBackgroundDirect | RouteBackgroundShell | RouteForeground | RouteUnknown

datatype Invocation = Invocation(
  toolCallId: string,
  subjectDigest: string,
  planDigest: string,
  revision: int
)

datatype Plan = Plan(
  invocation: Invocation,
  route: Route,
  prepareOk: bool,
  backendAvailable: bool
)

// The registered route admits a typed subject ONLY on the direct background
// route. No typed-to-shell conversion route exists in this lattice.
function RouteAdmitsTyped(route: Route): bool {
  route == RouteBackgroundDirect
}

function PlanUsable(plan: Plan, inv: Invocation): bool {
  plan.invocation == inv &&
  RouteAdmitsTyped(plan.route) &&
  plan.prepareOk && plan.backendAvailable
}

lemma FQ04_TypedSubjectNeedsDirectRoute(route: Route, inv: Invocation, prepareOk: bool, backend: bool)
  requires route != RouteBackgroundDirect
  ensures !PlanUsable(Plan(inv, route, prepareOk, backend), inv)
{
}

// The positive direction: the direct background route DOES admit a typed plan
// whose prepare/backend prerequisites succeeded (non-vacuity of the gate).
lemma FQ04_DirectRouteAdmitsPreparedPlan(inv: Invocation)
  ensures PlanUsable(Plan(inv, RouteBackgroundDirect, true, true), inv)
{
}

lemma FQ04_MissingPrepareOrBackendRefuses(inv: Invocation, route: Route, prepareOk: bool,
                                          backend: bool)
  requires !prepareOk || !backend
  ensures !PlanUsable(Plan(inv, route, prepareOk, backend), inv)
{
}

lemma FQ04_ForeignPlanRefuses(inv: Invocation, other: Invocation, route: Route, prepareOk: bool,
                              backend: bool)
  requires other != inv
  ensures !PlanUsable(Plan(other, route, prepareOk, backend), inv)
{
}

// ---------------------------------------------------------------------------
// FQ05 — batch member/order/evidence binding
// ---------------------------------------------------------------------------

function BatchAuthorized(members: seq<Subject>, slices: seq<seq<EvidenceEntry>>,
                         perMember: seq<bool>): bool {
  |perMember| == |members| && |slices| == |members| &&
  (forall i :: 0 <= i < |members| ==> perMember[i] && BoundAll(members[i], slices[i]))
}

lemma FQ05_BatchRequiresEveryMember(members: seq<Subject>, slices: seq<seq<EvidenceEntry>>,
                                    perMember: seq<bool>, k: int)
  requires BatchAuthorized(members, slices, perMember)
  requires 0 <= k < |members|
  ensures perMember[k] && BoundAll(members[k], slices[k])
{
}

lemma FQ05_PartialMemberCannotAuthorize(members: seq<Subject>, slices: seq<seq<EvidenceEntry>>,
                                        perMember: seq<bool>, k: int)
  requires 0 <= k < |members|
  requires |perMember| == |members| && |slices| == |members|
  requires !perMember[k]
  ensures !BatchAuthorized(members, slices, perMember)
{
}

lemma FQ05_MismatchedEvidenceSliceRefuses(members: seq<Subject>, slices: seq<seq<EvidenceEntry>>,
                                          perMember: seq<bool>)
  requires |slices| != |members|
  ensures !BatchAuthorized(members, slices, perMember)
{
}

// ---------------------------------------------------------------------------
// FQ06 — Q3 causal authorization/settlement belongs to the SAME invocation
// ---------------------------------------------------------------------------

datatype Receipt = Receipt(
  decision: Decision,
  decidee: Invocation,       // the invocation the verdict/plan was computed for
  dispatching: Invocation,   // the invocation that actually reaches the receiver
  admissionGuard: bool,      // session/context/revision revalidation passed
  prepareOk: bool,
  alreadyDispatched: bool,
  revocation: bool
)

// AT-MOST-ONCE: the dispatch predicate is evaluated per invocation occurrence;
// `alreadyDispatched` records an earlier dispatch of the same occurrence.
function Dispatches(r: Receipt): bool {
  r.decision == Allow &&
  r.admissionGuard &&
  !r.revocation &&
  r.decidee == r.dispatching &&
  r.prepareOk &&
  !r.alreadyDispatched
}

lemma FQ06_UnboundVerdictCannotDispatch(r: Receipt)
  requires r.decidee != r.dispatching
  ensures !Dispatches(r)
{
}

lemma FQ06_RefusedOrRevokedCannotDispatch(r: Receipt)
  requires r.decision != Allow || r.revocation || !r.admissionGuard
  ensures !Dispatches(r)
{
}

lemma FQ06_FailedPrepareCannotDispatch(r: Receipt)
  requires !r.prepareOk
  ensures !Dispatches(r)
{
}

lemma FQ06_DuplicateCannotDispatch(r: Receipt)
  requires r.alreadyDispatched
  ensures !Dispatches(r)
{
}

lemma FQ06_SameInvocationAuthorizedDispatches(r: Receipt)
  requires r.decision == Allow && r.admissionGuard && !r.revocation &&
           r.decidee == r.dispatching && r.prepareOk && !r.alreadyDispatched
  ensures Dispatches(r)
{
}

// ---------------------------------------------------------------------------
// FQ07 — objective success and causal R
// ---------------------------------------------------------------------------

datatype Terminal = Exited(code: int) | Failed | NoTerminal

function FactsDelivered(delivered: seq<string>, required: seq<string>): bool {
  forall i :: 0 <= i < |required| ==> exists k :: 0 <= k < |delivered| && delivered[k] == required[i]
}

function ObjectiveComplete(delivered: seq<string>, required: seq<string>, term: Terminal): bool {
  |required| > 0 && FactsDelivered(delivered, required) && term.Exited? && term.code == 0
}

lemma FQ07_ApprovalOrStartAloneIsNotSuccess(delivered: seq<string>, required: seq<string>,
                                            term: Terminal)
  requires |required| > 0
  requires !FactsDelivered(delivered, required) || !(term.Exited? && term.code == 0)
  ensures !ObjectiveComplete(delivered, required, term)
{
}

lemma FQ07_NonZeroExitIsNotSuccess(delivered: seq<string>, required: seq<string>, code: int)
  requires |required| > 0 && code != 0
  ensures !ObjectiveComplete(delivered, required, Exited(code))
{
}

// Primary R: one episode ONLY when an actually delivered non-admission feedback
// caused a DISTINCT subsequently submitted request (causal follow-up).
function ReformulationEpisodes(nonAdmissionDelivered: bool, followUpLinked: bool): nat {
  if nonAdmissionDelivered && followUpLinked then 1 else 0
}

lemma FQ07_RRequiresCausalFollowUp(nonAdmissionDelivered: bool)
  requires !nonAdmissionDelivered
  ensures ReformulationEpisodes(nonAdmissionDelivered, true) == 0
{
}

lemma FQ07_RCountsOnceWithCausalFollowUp()
  ensures ReformulationEpisodes(true, true) == 1
  ensures ReformulationEpisodes(true, false) == 0
{
}



