// ACT-CLINEMM-MPS-04-C3 — EXECUTABLE CORRESPONDENCE HARNESS (MPS-04 model).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// accounting functions (`Fold`, `ApplyOne`, `EmptyAcc`) over a REGISTERED,
// FINITE case population, so every emitted row is a PRODUCED value from the
// verified contract — not a value restated in TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/mps04c3.correspondence-harness.dfy \
//     -o <disposable-dir>/mps04oracle
//   bun <disposable-dir>/mps04oracle.js
//
// `Main` asserts NOTHING: the correspondence runner compares these rows against
// the REAL production accumulator observed through production functions.
include "mps04.skill-exposure-accounting.dfy"

/** The fixed scope every registered case is folded into. */
const S: ScopeId := 1

/** A foreign scope, used by the isolation case. */
const FOREIGN: ScopeId := 2

/** The three registered material versions. */
function V1(): Version { Version(11, 1, 111) }
function V2(): Version { Version(12, 1, 222) }
function V3(): Version { Version(13, 2, 333) }

/** Canonical projection names: ONE lowercase token per emitted field. */
function BoolName(b: bool): string
{
  if b then "true" else "false"
}

/**
 * Emit ONE canonical row for a registered case:
 *   case|attempts|selected|distinctLoadedVersions|distinctExposedVersions|uniqueRequests|discoveryObserved
 *
 * The projection is TOTAL over the model state, so a missing row can never be
 * confused with a zero row.
 */
method EmitCase(name: string, log: seq<Event>)
{
  var a := Fold(EmptyAcc(), S, log);
  var loaded := |a.loads|;
  var exposed := |a.exposedByVersion|;
  var requests := |a.exposedRequests|;
  print name, "|", a.attempts, "|", a.selected, "|", loaded, "|", exposed, "|", requests, "|",
    BoolName(a.discoveryObserved), "\n";
}

method Main()
{
  // C01 — the empty observation window: every count is zero and discovery was
  // NOT observed (an unobserved window is never a fabricated zero).
  EmitCase("C01", []);

  // C02 — one SELECTED attempt, no load.
  EmitCase("C02", [Attempt(S, 1, Selected, SomeVersion(V1()))]);

  // C03 — selected attempt + an admitted load of V1.
  EmitCase("C03", [Attempt(S, 1, Selected, SomeVersion(V1())), Load(S, V1())]);

  // C04 — the SAME attempt identity delivered twice: idempotent.
  EmitCase("C04", [Attempt(S, 1, Selected, SomeVersion(V1())),
                   Attempt(S, 1, Selected, SomeVersion(V1()))]);

  // C05 — ONE request exposure carrying V1.
  EmitCase("C05", [Exposure(S, 1, [V1()])]);

  // C06 — ONE request exposure carrying TWO distinct versions: the request is
  // counted ONCE and two distinct versions are exposed.
  EmitCase("C06", [Exposure(S, 1, [V1(), V2()])]);

  // C07 — TWO distinct requests carrying the SAME version: a TRUE UNION.
  EmitCase("C07", [Exposure(S, 1, [V1()]), Exposure(S, 2, [V1()])]);

  // C08 — the SAME request identity delivered twice: idempotent.
  EmitCase("C08", [Exposure(S, 1, [V1()]), Exposure(S, 1, [V1()])]);

  // C09 — an event for a FOREIGN scope is an identity.
  EmitCase("C09", [Attempt(FOREIGN, 1, Selected, SomeVersion(V1())),
                   Exposure(FOREIGN, 1, [V1()]), Load(FOREIGN, V1())]);

  // C10 — discovery (model-facing catalogue metadata) is NOT exposure and NOT
  // a load.
  EmitCase("C10", [Discover(S, {11, 12}, {13})]);

  // C11 — a REFUSED attempt (user-only denial) is an attempt but NOT a load.
  EmitCase("C11", [Attempt(S, 1, DeniedUserOnly, SomeVersion(V1()))]);

  // C12 — a LOAD alone: constructed material, never an exposure.
  EmitCase("C12", [Load(S, V3())]);

  // C13 — two loads of DIFFERENT versions, then a load of the SAME version.
  EmitCase("C13", [Load(S, V1()), Load(S, V2()), Load(S, V1())]);
}
