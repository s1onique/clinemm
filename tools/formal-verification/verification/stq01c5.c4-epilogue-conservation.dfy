// ACT-CLINEMM-STQ-01-C5 — W3.2 SUPPLEMENTAL BOUNDED MODEL
// C4 SHARED TERMINAL-EVENT EPILOGUE CONSERVATION.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA = NONE. Independent iff-style contract
// over a closed finite domain; NOT a copy of the coordinator branch order.
//
// SCOPE: does an accepted, valid terminal occurrence reach EVERY applicable
// epilogue effect while WITHHOLDING the successful-completion commit; are
// normal completion and ordinary interruption unchanged; can a foreign / stale
// / duplicate occurrence acquire terminal authority or misattribute effects;
// and is the terminal accounting idempotent on a legitimate replay.
//
// No `assume`, no `{:axiom}`, no `verify false`.

// ---------------------------------------------------------------------------
// CLOSED DOMAIN
// ---------------------------------------------------------------------------

datatype Authority = Current | Foreign | Stale | Duplicate

datatype Terminality = AcceptedSuccess | AcceptedNonSuccess | Interruption

datatype Effects = Effects(
  reportRetained: bool,
  payloadRetained: bool,
  resumablePublished: bool,
  ledgerRecorded: bool,
  completedCommitted: bool,
  logicalTerminalCommits: nat
)

// ---------------------------------------------------------------------------
// THE EXECUTABLE MODEL — the shared terminal-event epilogue
// ---------------------------------------------------------------------------

function Step(auth: Authority, t: Terminality): Effects {
  if auth == Foreign || auth == Stale then
    Effects(false, false, false, false, false, 0)
  else if auth == Duplicate then
    Effects(true, true, false, true, false, 1)
  else
    Effects(
      true,
      true,
      t == AcceptedNonSuccess,
      true,
      t == AcceptedSuccess,
      1
    )
}

// ---------------------------------------------------------------------------
// THE INDEPENDENT SPECIFICATION
// ---------------------------------------------------------------------------

predicate Spec(auth: Authority, t: Terminality, e: Effects) {
  // Foreign / stale: no effect at all.
  ((auth == Foreign || auth == Stale) ==> (
    !e.reportRetained && !e.payloadRetained && !e.resumablePublished &&
    !e.ledgerRecorded && !e.completedCommitted && e.logicalTerminalCommits == 0
  )) &&
  // Any occurrence that HAS authority publishes the report, payload and ledger.
  ((auth == Current || auth == Duplicate) ==> (
    e.reportRetained && e.payloadRetained && e.ledgerRecorded &&
    e.logicalTerminalCommits == 1
  )) &&
  // Successful completion is committed IFF the occurrence is current AND the
  // terminality is an accepted success.
  (e.completedCommitted <==> (auth == Current && t == AcceptedSuccess)) &&
  // An accepted controlled non-success publishes the RESUMABLE phase.
  ((auth == Current && t == AcceptedNonSuccess) ==> e.resumablePublished) &&
  // A legitimate replay is a state publication, never a new terminal commit.
  ((auth == Duplicate) ==> (!e.completedCommitted && e.logicalTerminalCommits == 1))
}

// ---------------------------------------------------------------------------
// PROOFS
// ---------------------------------------------------------------------------

// TOTALITY
lemma StepMeetsSpec(auth: Authority, t: Terminality)
  ensures Spec(auth, t, Step(auth, t))
{
}

// Epilogue conservation: an accepted CURRENT occurrence always reaches every
// applicable epilogue effect.
lemma EpilogueReachedOnCurrent(t: Terminality)
  ensures Step(Current, t).reportRetained
  ensures Step(Current, t).payloadRetained
  ensures Step(Current, t).ledgerRecorded
  ensures Step(Current, t).logicalTerminalCommits == 1
{
}

// Successful completion is WITHHELD on an accepted controlled non-success.
lemma ControlledNonSuccessWithholdsCompletion()
  ensures !Step(Current, AcceptedNonSuccess).completedCommitted
  ensures Step(Current, AcceptedNonSuccess).resumablePublished
{
}

// Normal completion is unchanged: it DOES commit successful completion.
lemma NormalCompletionCommits()
  ensures Step(Current, AcceptedSuccess).completedCommitted
{
}

// Ordinary interruption does not acquire successful completion.
lemma InterruptionDoesNotCommit()
  ensures !Step(Current, Interruption).completedCommitted
{
}

// A foreign occurrence cannot acquire authority or misattribute effects.
lemma ForeignAcquiresNothing()
  ensures !Step(Foreign, AcceptedSuccess).completedCommitted
  ensures Step(Foreign, AcceptedSuccess) == Effects(false, false, false, false, false, 0)
{
}

// A stale occurrence cannot acquire authority.
lemma StaleAcquiresNothing()
  ensures !Step(Stale, AcceptedSuccess).completedCommitted
  ensures Step(Stale, AcceptedSuccess).logicalTerminalCommits == 0
{
}

// A duplicate replay is IDEMPOTENT in logical accounting: one logical terminal
// commit, no completion, even when the replay carries a success terminality.
lemma DuplicateIsIdempotent()
  ensures Step(Duplicate, AcceptedSuccess).logicalTerminalCommits == 1
  ensures !Step(Duplicate, AcceptedSuccess).completedCommitted
  ensures Step(Duplicate, AcceptedSuccess).logicalTerminalCommits ==
          Step(Duplicate, AcceptedNonSuccess).logicalTerminalCommits
{
}

// ---------------------------------------------------------------------------
// REQUIRED SEMANTIC MUTANTS. Each changes ONLY the executable effect semantics;
// Spec is fixed. Each is REJECTED by a proved lemma on legal facts.
// ---------------------------------------------------------------------------

// MUTANT E1 — skip the shared epilogue on an accepted controlled non-success.
function StepE1(auth: Authority, t: Terminality): Effects {
  if auth == Current && t == AcceptedNonSuccess then
    Effects(false, false, false, false, false, 0)
  else
    Step(auth, t)
}

lemma E1Rejected()
  ensures !Spec(Current, AcceptedNonSuccess, StepE1(Current, AcceptedNonSuccess))
{
}

// MUTANT E2 — incorrectly grant the successful-completion commit on a
// controlled non-success.
function StepE2(auth: Authority, t: Terminality): Effects {
  if auth == Current && t == AcceptedNonSuccess then
    Effects(true, true, true, true, true, 1)
  else
    Step(auth, t)
}

lemma E2Rejected()
  ensures !Spec(Current, AcceptedNonSuccess, StepE2(Current, AcceptedNonSuccess))
{
}

// MUTANT E3 — a foreign occurrence acquires effects and completion.
function StepE3(auth: Authority, t: Terminality): Effects {
  if auth == Foreign then
    Effects(true, true, false, true, t == AcceptedSuccess, 1)
  else
    Step(auth, t)
}

lemma E3Rejected()
  ensures !Spec(Foreign, AcceptedSuccess, StepE3(Foreign, AcceptedSuccess))
{
}

// MUTANT E4 — a duplicate replay is NOT idempotent: it creates a second logical
// terminal commit.
function StepE4(auth: Authority, t: Terminality): Effects {
  if auth == Duplicate then
    Effects(true, true, false, true, false, 2)
  else
    Step(auth, t)
}

lemma E4Rejected()
  ensures !Spec(Duplicate, AcceptedSuccess, StepE4(Duplicate, AcceptedSuccess))
{
}

// MUTANT E5 — a stale occurrence acquires completion.
function StepE5(auth: Authority, t: Terminality): Effects {
  if auth == Stale then
    Effects(true, true, false, true, t == AcceptedSuccess, 1)
  else
    Step(auth, t)
}

lemma E5Rejected()
  ensures !Spec(Stale, AcceptedSuccess, StepE5(Stale, AcceptedSuccess))
{
}

