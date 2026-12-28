# ACE-02-C1 — W3 formal and executable qualification: NOT EXECUTED

## Status

`W3 = NOT_PERFORMED`.

- No `ace02c1.exact-argv-authority.dfy` model was authored.
- No `ace02c1.correspondence-harness.dfy` harness was authored.
- No `ace02c1.correspondence-check.ts` strict comparator was authored.
- No fresh `dafny verify` / `dafny audit` was run.
- No compiled-oracle correspondence (`dafny run --target:py`) capture was
  produced.
- No comparator sensitivity controls (missing/extra key, duplicate row,
  duplicate JSON property, absent-vs-false, wrong type, changed exact argv
  with same joined display, changed operand/decision/route/start/causal value,
  stale/foreign subject, substituted run/invocation/digest, unsuccessful
  child, incomplete/multiple emission) were executed.
- **0 mutants run.** The parent M01–M09 roster was not re-instituted and no
  C1 mutant was run. `killed = 0`, `survived = 0`, `invalid = 0`,
  `not-run = 9`.

## Toolchain observed but not exercised

`dafny --version` = **4.11.0** on PATH — matches the ACT baseline. It was
NOT invoked for verification, auditing or compilation in this session.
No `CONTAINMENT_UNAVAILABLE` diagnostic was produced (nothing was run); no
containment PASS is inferred.

## Consequence

`SOURCE_QUALIFICATION` CANNOT be `CLOSED`: the ACT requires mandatory
executable qualification (fresh verify/audit, 9/9 semantic kills, complete
strict compiled correspondence and its controls) for D1. None of it exists.
This is recorded as a REQUIRED RESIDUAL, not as a harmless P2.

## What the formal scope WOULD have had to cover (for the reopen condition)

Q01 strict shape; Q02 exact subject (ordered argv with exact item boundaries
as the policy subject — the property this ACT's W1a/W1b actually implements);
Q03 authority (typed shape never creates authority, deny/hard-floor preserved);
Q04 route (direct typed execution only on the host-selected compatible route);
Q05 batch (every dispatched member independently admitted/bound, correct
order/identity/evidence offsets); Q06 dispatch (receiving authorization /
freshness / prepare success / one-time settlement govern starts); Q07
measurement (approval / prepare / start / terminal / completion distinct).

The real TS producers/consumers exist and were read: `renderNormalizedCommand`,
`isArgvFaithfulProjection`, `findSafeRuleMatch`, `extractPathOperands`,
`extractR0PathOperands`, `commandArgvTokens`, `evaluateCommandPolicy`,
`CommandJobManager.start`. The mapping work was started (see w1 receipt §2–3)
but not formalized.
