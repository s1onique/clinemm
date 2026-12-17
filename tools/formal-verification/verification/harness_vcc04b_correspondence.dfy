// ACT-CLINEMM-VCC-04B — EXECUTABLE CORRESPONDENCE HARNESS.
//
// This file PROVES NOTHING. It EXECUTES the verified lifecycle transition
// functions in `vcc04b.completion-intent-lifecycle.dfy` over the fixed
// production-reachable event roster and prints ONE canonical line per case.
// `vcc04b.differential.ts` drives the ACTUAL production coordinator seam over
// the identical event roster and prints the identical line format, so the two
// streams are compared case-key by case-key.
//
// Run with:
//   dafny run --no-verify tools/formal-verification/verification/harness_vcc04b_correspondence.dfy

include "vcc04b.completion-intent-lifecycle.dfy"

/** One driveable lifecycle event (the adapter maps each to the production seam). */
datatype Ev =
    ESubmit(id: nat, payload: nat)
  | EEndTurn
  | EContinuation
  | EReevaluate
  | EBlock(blocked: bool)
  | ETerminal(blocked: bool)
  | EOwner(session: nat, task: nat, epoch: nat)
  | EInvalidate(id: nat)   // MODEL-ONLY: no production validity authority exists
  | ERevalidate(id: nat)   // MODEL-ONLY: no production validity authority exists
  | EElm(authorized: bool) // MODEL-ONLY: adapter derives this from the real Elm kernel

/** Apply one roster event to the model state. */
function Step(s: State, e: Ev): State {
    match e
    case ESubmit(id, payload) => Accept(s, id, payload)
    case EEndTurn => EndTurn(s, 1)
    case EContinuation => Continuation(s)
    case EReevaluate => Reevaluate(s)
    case EBlock(b) => SetBlocked(s, b)
    case ETerminal(b) => SetBlocked(s, b)
    case EOwner(a, b, c) => OwnerChange(s, Owner(a, b, c))
    case EInvalidate(id) => Invalidate(s, id)
    case ERevalidate(id) => Revalidate(s, id)
    case EElm(a) => SetElm(s, a)
}

function RunEvents(s: State, events: seq<Ev>): State
    decreases |events|
{
    if |events| == 0 then s
    else RunEvents(Step(s, events[0]), events[1..])
}

/** Canonical event-roster precondition: every fresh identity is un-superseded. */
predicate RosterOk(events: seq<Ev>) {
    forall k :: 0 <= k < |events| ==>
        (events[k].ESubmit? ==> forall j :: 0 <= j < k ==> !(events[j].ESubmit? && events[j].id == events[k].id))
}

function Digit(d: nat): string {
    if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2"
    else if d == 3 then "3" else if d == 4 then "4" else if d == 5 then "5"
    else if d == 6 then "6" else if d == 7 then "7" else if d == 8 then "8"
    else "9"
}

function Int(n: nat): string {
    if n < 10 then Digit(n)
    else Int(n / 10) + Digit(n % 10)
}

/** The observable state the case comparison uses (identical on both sides). */
function Observe(s: State): string {
    var promo :=
        if |s.promotions| == 0 then ""
        else
            Int(s.promotions[0].id) + ":" + Int(s.promotions[0].payload) +
            (if |s.promotions| > 1 then ";" + Int(s.promotions[1].id) + ":" + Int(s.promotions[1].payload) else "");
    var barrierStr :=
        match s.barrier
        case NoBarrier => "none"
        case Barrier(o, hh, rr) => Int(o.sessionId) + "." + Int(o.taskId) + "." + Int(o.epoch);
    var heldStr :=
        match s.barrier
        case NoBarrier => "none"
        case Barrier(oo, h, rr) =>
            match h
            case NoCandidate => "none"
            case CandidateOf(c) => Int(c.id) + ":" + Int(c.payload);
    var turnStr :=
        match s.turn
        case NoCandidate => "none"
        case CandidateOf(c) => Int(c.id) + ":" + Int(c.payload);
    var sup := SupersededString(s.superseded);
    var completed := if s.committed then "true" else "false";
    "promotions=" + promo + "|completed=" + completed + "|barrier=" + barrierStr +
        "|held=" + heldStr + "|turn=" + turnStr + "|superseded=" + sup
}

function SupersededString(ids: seq<nat>): string
    decreases |ids|
{
    if |ids| == 0 then ""
    else if |ids| == 1 then Int(ids[0])
    else Int(ids[0]) + "," + SupersededString(ids[1..])
}

/** Execute ONE case and print `caseId|canonical observation`. */
method Case(caseId: string, events: seq<Ev>) {
    var s := InitialState(Owner(1, 1, 0));
    if RosterOk(events) {
        s := RunEvents(s, events);
    }
    print caseId, "|", Observe(s), "\n";
}

method Main() {
    // ---- production-reachable roster (compared against the actual seam) ----
    Case("A-immediate-valid", [ESubmit(1, 101), EEndTurn]);
    Case("B-held-continue-release", [
        EBlock(true), ESubmit(1, 101), EEndTurn,
        EBlock(false), EContinuation, EEndTurn, EReevaluate
    ]);
    Case("C-held-withheld-then-release", [
        EBlock(true), ESubmit(1, 101), EEndTurn,
        EBlock(false), EContinuation, EEndTurn,
        EBlock(true), EReevaluate, EBlock(false), EReevaluate
    ]);
    Case("D-fresh-replacement-supersedes", [
        EBlock(true), ESubmit(1, 101), EEndTurn,
        EBlock(false), EContinuation, EEndTurn,
        ESubmit(2, 202), EBlock(true), EEndTurn, EBlock(false), EReevaluate
    ]);
    Case("E-identity-epoch", [
        EBlock(true), ESubmit(1, 101), EEndTurn,
        EBlock(false), EContinuation, EEndTurn,
        EOwner(1, 1, 1), EReevaluate
    ]);
    Case("F-identity-task", [
        EBlock(true), ESubmit(1, 101), EEndTurn,
        EBlock(false), EContinuation, EEndTurn,
        EOwner(1, 2, 0), EReevaluate
    ]);
    Case("G-identity-session", [
        EBlock(true), ESubmit(1, 101), EEndTurn,
        EBlock(false), EContinuation, EEndTurn,
        EOwner(2, 1, 0), EReevaluate
    ]);
    Case("H-terminal-blocker-withholds", [
        EBlock(true), ESubmit(1, 101), EEndTurn,
        EBlock(false), EContinuation, EEndTurn,
        ETerminal(true), EReevaluate, ETerminal(false), EReevaluate
    ]);
    Case("I-duplicate-reevaluation", [
        EBlock(true), ESubmit(1, 101), EEndTurn,
        EBlock(false), EContinuation, EEndTurn,
        EReevaluate, EReevaluate, EReevaluate
    ]);
    Case("J-model-only-candidate-less-barrier", [
        EBlock(true), EEndTurn, EBlock(false), EReevaluate
    ]);
    Case("K-candidate-less-no-blocker", [EEndTurn]);
    Case("L-late-turn-complete-after-commit", [
        EBlock(true), ESubmit(1, 101), EEndTurn,
        EBlock(false), EContinuation, EEndTurn, EReevaluate, EEndTurn
    ]);
    Case("M-same-text-replacement", [
        EBlock(true), ESubmit(1, 101), EEndTurn,
        EBlock(false), EContinuation, EEndTurn,
        ESubmit(2, 101), EBlock(true), EEndTurn, EBlock(false), EReevaluate
    ]);
    // ---- model-only roster (declared exclusion: no production authority) ----
    Case("N-model-only-independent-invalidation", [
        ESubmit(1, 101), EBlock(true), EEndTurn,
        EBlock(false), EContinuation, EEndTurn,
        EInvalidate(1), EReevaluate,
        ERevalidate(1), EReevaluate
    ]);
    Case("O-model-only-negative-elm", [
        ESubmit(1, 101), EBlock(true), EEndTurn,
        EBlock(false), EContinuation, EEndTurn,
        EElm(false), EReevaluate,
        EElm(true), EReevaluate
    ]);
}

