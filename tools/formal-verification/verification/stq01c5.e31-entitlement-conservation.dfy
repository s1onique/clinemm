// ACT-CLINEMM-STQ-01-C5 — W3.3 SUPPLEMENTAL BOUNDED MODEL
// E3.1 ENTITLEMENT + COMMIT-TIME CONSERVATION.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA = NONE. This model is independent of the
// implementation: it is an iff-style contract over a closed finite domain, not a
// copy of the Elm/TS branch order.
//
// SCOPE (bounded, frozen): the CAPTURE snapshot and the COMMIT snapshot of the
// E3.1 consult, and the resulting decision. The model proves the decision
// contract only (necessity/sufficiency/totality, fail-closed, conservation).
// Real host ownership, delivery and authoritative consumption are established by
// the connected W1/W2 witnesses, not here.
//
// Domain: 2 sources x 2 entitlements x 2 marker-present x 2 marker-id-match
//   x 2 owner-match x 2 held-set-equal x 2 non-empty x 2 dedupe x 2 capability.
// No `assume`, no `{:axiom}`, no `verify false`.

// ---------------------------------------------------------------------------
// CLOSED DOMAIN
// ---------------------------------------------------------------------------

datatype Source = MarkerBound | Drain

datatype Entitlement = EPos | EAbsent

datatype Outcome = Admit | DenyStale | DenyEntitlement | DenyEmptyHeld | DenyGuard

// A snapshot of the facts the authority sees. `capture` is the snapshot at the
// moment the request was formed; `now` is the snapshot AFTER the asynchronous
// consult (commit time). The two are compared by the authority.
datatype Snapshot = Snapshot(
  src: Source,
  ent: Entitlement,
  markerPresent: bool,
  markerId: nat,
  owner: nat,
  held: set<nat>,
  dupSuppressed: bool,
  capOk: bool
)

// ---------------------------------------------------------------------------
// THE EXECUTABLE MODEL (marker-bound branch verbatim-incumbent; drain branch
// the bounded repair)
// ---------------------------------------------------------------------------

function DecideMarkerBound(cap: Snapshot, now: Snapshot): Outcome {
  if !now.markerPresent || now.markerId != cap.markerId then DenyStale
  else if now.owner != cap.owner then DenyStale
  else if now.dupSuppressed || !now.capOk then DenyGuard
  else if |now.held| == 0 then DenyEmptyHeld
  else Admit
}

function DecideDrain(cap: Snapshot, now: Snapshot): Outcome {
  if cap.ent != EPos then DenyEntitlement
  else if now.markerPresent then DenyStale
  else if now.owner != cap.owner then DenyStale
  else if now.ent != EPos then DenyStale
  else if now.held != cap.held then DenyStale
  else if now.dupSuppressed || !now.capOk then DenyGuard
  else if |now.held| == 0 then DenyEmptyHeld
  else Admit
}

function Decide(cap: Snapshot, now: Snapshot): Outcome {
  if cap.src == MarkerBound then DecideMarkerBound(cap, now) else DecideDrain(cap, now)
}

// ---------------------------------------------------------------------------
// THE INDEPENDENT SPECIFICATION (iff-style)
// ---------------------------------------------------------------------------

// The NECESSARY-AND-SUFFICIENT admission condition.
predicate Admissible(cap: Snapshot, now: Snapshot) {
  (
    cap.src == MarkerBound &&
    now.markerPresent && now.markerId == cap.markerId &&
    now.owner == cap.owner &&
    !now.dupSuppressed && now.capOk && |now.held| > 0
  ) ||
  (
    cap.src == Drain &&
    cap.ent == EPos && now.ent == EPos &&
    !now.markerPresent &&
    now.owner == cap.owner && now.held == cap.held &&
    !now.dupSuppressed && now.capOk && |now.held| > 0
  )
}

predicate Spec(cap: Snapshot, now: Snapshot, out: Outcome) {
  (out == Admit <==> Admissible(cap, now)) &&
  (out == DenyEntitlement <==> (cap.src == Drain && cap.ent != EPos))
}

// Successful completion is grantable ONLY through the incumbent marker-bound
// authority. A drain can never grant successful completion.
predicate CompletionSpec(cap: Snapshot, grants: bool) {
  grants <==> (cap.src == MarkerBound)
}

// Settlement requires an authoritative consuming event.
predicate SettlementSpec(consumed: bool, settled: bool) {
  settled <==> consumed
}

// ---------------------------------------------------------------------------
// PROOFS — totality, necessity/sufficiency, fail-closed, conservation
// ---------------------------------------------------------------------------

// TOTALITY: every input in the closed domain is decided and satisfies Spec.
lemma DecideMeetsSpec(cap: Snapshot, now: Snapshot)
  ensures Spec(cap, now, Decide(cap, now))
{
}

// F1 — the incumbent marker-bound decision is UNCHANGED: admission requires the
// captured marker identity to still be present and matching, the same owner,
// no dedupe suppression, truthful capability and a non-empty held set.
lemma MarkerBoundUnchanged(cap: Snapshot, now: Snapshot)
  ensures cap.src == MarkerBound ==>
    (Decide(cap, now) == Admit <==>
      (now.markerPresent && now.markerId == cap.markerId &&
       now.owner == cap.owner && !now.dupSuppressed && now.capOk && |now.held| > 0))
{
}

// F2a — a VALID independent drain does NOT require a successful-completion
// marker.
lemma DrainAdmissibleWithoutMarker(cap: Snapshot, now: Snapshot)
  requires cap.src == Drain
  requires cap.ent == EPos && now.ent == EPos
  requires !now.markerPresent
  requires now.owner == cap.owner && now.held == cap.held
  requires !now.dupSuppressed && now.capOk && |now.held| > 0
  ensures Admissible(cap, now)
  ensures Decide(cap, now) == Admit
{
}

// F2b — lack of a marker does NOT by itself establish entitlement.
lemma MarkerAbsenceIsNotEntitlement(cap: Snapshot, now: Snapshot)
  requires cap.src == Drain
  requires cap.ent == EAbsent
  requires !now.markerPresent
  ensures !Admissible(cap, now)
  ensures Decide(cap, now) != Admit
{
}

// F3a — a foreign/stale owner can NEVER acquire admission.
lemma ForeignOwnerNoAdmission(cap: Snapshot, now: Snapshot)
  requires now.owner != cap.owner
  ensures !Admissible(cap, now)
  ensures Decide(cap, now) != Admit
{
}

// F3b — state that CHANGED while awaiting authority can never acquire admission
// through a drain: a marker that appeared, a disappeared entitlement, or a
// changed result set.
lemma DrainDriftNoAdmission(cap: Snapshot, now: Snapshot)
  requires cap.src == Drain
  requires now.markerPresent
  ensures !Admissible(cap, now)
  ensures Decide(cap, now) != Admit
{
}

lemma DrainEntitlementLossNoAdmission(cap: Snapshot, now: Snapshot)
  requires cap.src == Drain
  requires now.ent != EPos
  ensures !Admissible(cap, now)
  ensures Decide(cap, now) != Admit
{
}

lemma DrainResultChangeNoAdmission(cap: Snapshot, now: Snapshot)
  requires cap.src == Drain
  requires now.held != cap.held
  ensures !Admissible(cap, now)
  ensures Decide(cap, now) != Admit
{
}

// F3c — fail-closed: an unknown/absent entitlement is never a permit, and an
// empty owned roster is never a permit.
lemma EntitlementAbsentDenies(cap: Snapshot, now: Snapshot)
  requires cap.src == Drain && cap.ent != EPos
  ensures Decide(cap, now) == DenyEntitlement
  ensures Decide(cap, now) != Admit
{
}

lemma EmptyRosterNoAdmission(cap: Snapshot, now: Snapshot)
  requires |now.held| == 0
  ensures !Admissible(cap, now)
  ensures Decide(cap, now) != Admit
{
}

// F4 — the incumbent dedupe / capability guards are conserved on BOTH branches.
lemma GuardConservedMarkerBound(cap: Snapshot, now: Snapshot)
  requires cap.src == MarkerBound
  requires now.dupSuppressed || !now.capOk
  ensures Decide(cap, now) != Admit
{
}

lemma GuardConservedDrain(cap: Snapshot, now: Snapshot)
  requires cap.src == Drain
  requires now.dupSuppressed || !now.capOk
  ensures Decide(cap, now) != Admit
{
}

// F4b — settlement is DISTINCT from admission: no settlement without an
// authoritative consuming event.
lemma NoSettlementWithoutConsumption(settled: bool)
  requires settled
  ensures SettlementSpec(false, settled) == false
{
}

// F5 — a controlled non-success can never acquire successful completion through
// a drain, and an admitted drain never grants successful completion.
lemma DrainNeverGrantsCompletion(cap: Snapshot)
  requires cap.src == Drain
  ensures !CompletionSpec(cap, true)
{
}

// ---------------------------------------------------------------------------
// REQUIRED SEMANTIC MUTANTS (1–8). Each changes ONLY the executable decision
// semantics; Spec/Admissible/CompletionSpec are NOT mutated. Each is REJECTED
// by a proved lemma on LEGAL SATISFIABLE facts.
// ---------------------------------------------------------------------------

// MUTANT 1 — reject every marker-free request, including positively entitled drain.
function DecideM1(cap: Snapshot, now: Snapshot): Outcome {
  if cap.src == Drain then DenyStale else DecideMarkerBound(cap, now)
}

lemma M1Rejected(cap: Snapshot, now: Snapshot)
  requires cap.src == Drain
  requires cap.ent == EPos && now.ent == EPos && !now.markerPresent
  requires now.owner == cap.owner && now.held == cap.held
  requires !now.dupSuppressed && now.capOk && |now.held| > 0
  ensures !Spec(cap, now, DecideM1(cap, now))
{
}

// MUTANT 2 — permit solely on marker absence (entitlement not required).
function DecideM2(cap: Snapshot, now: Snapshot): Outcome {
  if cap.src == Drain && !now.markerPresent then Admit else Decide(cap, now)
}

lemma M2Rejected(cap: Snapshot, now: Snapshot)
  requires cap.src == Drain && cap.ent == EAbsent && !now.markerPresent
  ensures !Spec(cap, now, DecideM2(cap, now))
{
}

// MUTANT 3 — accept a foreign/stale owner on the drain branch.
function DecideM3(cap: Snapshot, now: Snapshot): Outcome {
  if cap.src == Drain then
    if cap.ent != EPos then DenyEntitlement
    else if now.markerPresent then DenyStale
    else if now.ent != EPos then DenyStale
    else if now.held != cap.held then DenyStale
    else if now.dupSuppressed || !now.capOk then DenyGuard
    else if |now.held| == 0 then DenyEmptyHeld
    else Admit
  else
    DecideMarkerBound(cap, now)
}

lemma M3Rejected(cap: Snapshot, now: Snapshot)
  requires cap.src == Drain
  requires cap.ent == EPos && now.ent == EPos && !now.markerPresent
  requires now.owner != cap.owner
  requires now.held == cap.held && !now.dupSuppressed && now.capOk && |now.held| > 0
  ensures !Spec(cap, now, DecideM3(cap, now))
{
}

// MUTANT 4 — apply CAPTURE-time authority only (ignore the commit snapshot).
function DecideM4(cap: Snapshot, now: Snapshot): Outcome {
  if cap.src == MarkerBound then Admit
  else if cap.ent == EPos then Admit
  else DenyEntitlement
}

lemma M4Rejected(cap: Snapshot, now: Snapshot)
  requires cap.src == Drain && cap.ent == EPos
  requires now.markerPresent
  ensures !Spec(cap, now, DecideM4(cap, now))
{
}

// MUTANT 5 — conflate a marker-bound request whose marker was CLEARED with a
// fresh independently entitled drain request.
function DecideM5(cap: Snapshot, now: Snapshot): Outcome {
  if cap.src == MarkerBound && !now.markerPresent then
    (if cap.ent == EPos && |now.held| > 0 then Admit else DenyStale)
  else
    Decide(cap, now)
}

lemma M5Rejected(cap: Snapshot, now: Snapshot)
  requires cap.src == MarkerBound && !now.markerPresent
  requires cap.ent == EPos && |now.held| > 0
  ensures !Spec(cap, now, DecideM5(cap, now))
{
}

// MUTANT 6 — ignore the incumbent dedupe / capability guard.
function DecideM6(cap: Snapshot, now: Snapshot): Outcome {
  if cap.src == Drain then
    if cap.ent != EPos then DenyEntitlement
    else if now.markerPresent then DenyStale
    else if now.owner != cap.owner then DenyStale
    else if now.ent != EPos then DenyStale
    else if now.held != cap.held then DenyStale
    else if |now.held| == 0 then DenyEmptyHeld
    else Admit
  else
    if !now.markerPresent || now.markerId != cap.markerId then DenyStale
    else if now.owner != cap.owner then DenyStale
    else if |now.held| == 0 then DenyEmptyHeld
    else Admit
}

lemma M6Rejected(cap: Snapshot, now: Snapshot)
  requires cap.src == Drain
  requires cap.ent == EPos && now.ent == EPos && !now.markerPresent
  requires now.owner == cap.owner && now.held == cap.held
  requires now.dupSuppressed && |now.held| > 0
  ensures !Spec(cap, now, DecideM6(cap, now))
{
}

// MUTANT 7 — mark consumed WITHOUT an authoritative consuming event.
function SettleM7(consumed: bool): bool { true }

lemma M7Rejected()
  ensures !SettlementSpec(false, SettleM7(false))
{
}

// MUTANT 8 — grant successful completion after a drain / controlled abort.
function GrantsCompletionM8(cap: Snapshot): bool { true }

lemma M8Rejected(cap: Snapshot)
  requires cap.src == Drain
  ensures !CompletionSpec(cap, GrantsCompletionM8(cap))
{
}


