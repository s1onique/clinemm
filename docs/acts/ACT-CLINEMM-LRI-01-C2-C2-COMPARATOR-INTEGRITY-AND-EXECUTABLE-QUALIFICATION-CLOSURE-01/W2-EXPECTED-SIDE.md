# W2 — the expected side: real compiled-oracle capture and strict decoding

Scope: qualification-only. No production, model, roster, normalizer or proof change.

## 1. The verified compiled oracle actually executes

The frozen model + harness compile to a real executable oracle:

```
/run/current-system/sw/bin/dafny build --target:js \
  --output /tmp/lri01c2c2-oracle/lri01c2c2_oracle \
  tools/formal-verification/verification/lri01c2.correspondence-harness.dfy
```

Observed: `Dafny program verifier finished with 9 verified, 0 errors`;
artifact `lri01c2c2_oracle.js` (129,561 bytes) plus `lri01c2c2_oracle-js.dtr`.

Execution (the earlier `bignumber.js` blocker is RESOLVED — the package is in the
repository itself, at `tools/formal-verification/node_modules/bignumber.js`):

```
NODE_PATH=$PWD/tools/formal-verification/node_modules \
  /opt/homebrew/bin/node /tmp/lri01c2c2-oracle/lri01c2c2_oracle.js
```

Observed: exactly **49** `LRI01C2_ORACLE|<caseKey>|<fields>` lines, key set equal
to the frozen roster. Captured verbatim as `W2-oracle-actual-output.txt`
(sha256 `1c69d748638473eca4737938edd60b5a30ffd9f5e2008a76da9c4967dd885b75`).

## 2. The actual grammar is NOT flat

Four rows are compound, discovered by the strict parser refusing them:

- `C05.failureIsolated.perTarget` renders
  `failing=<ProbeOutcome>|healthy=<ProbeOutcome>` (a compound token carries its
  FIRST nested field inline: `failing=result=failure`).
- `C06.listFleet.protectedStateConserved`, `C06.inspectTarget.protectedStateConserved`,
  `C06.capabilities.noAuthorityGranted` render
  `before=task=active/approval=pending/mutation=owned|after=...`.

The parser distinguishes a compound token that OPENS a nested record (next token
is a plain `name=value`) from a leaf whose value merely contains `=`. Genuine
ambiguity is refused.

## 3. Strict decoder (W1b.5)

`tools/formal-verification/verification/lri01c2c2.oracle-output-decoder.ts`
decodes the ACTUAL text into frozen typed EXPECTED `CorrespondenceRow`s bound to
the trusted `RequiredSubject` and validated through the REAL repaired comparator
(`validateRow` + `assertCaseContractBoundToRoster`). It refuses — never invents:
missing/unknown/duplicate case keys, malformed pairs, duplicate names, non-oracle
lines, undeclared fields, and any required frozen outcome field the compiled
output does not emit.

`lri01c2c2.oracle-decoder-probe.ts` exercises the refusal semantics: 9/9 PASS.

## 4. One real comparator repair (commit 207edf6f5)

`validateRow` implemented required-vs-allowed TOO NARROWLY: it refused every
frozen closed-schema outcome field a key does not *require*. The actual oracle
proved this wrong — the frozen harness renders the uniform full closed
`ProbeOutcome` field set for every probe row. Repaired: the CONTRACT-derived set
is what a key MUST carry; the FROZEN CLOSED SCHEMA (`FROZEN_OUTCOME_TYPES`) is
what any key MAY carry; a field OUTSIDE the closed schema still refuses.

## 5. Measured progression (each count is an ACTUAL execution result)

| Step | Expected rows accepted | Commit |
| --- | --- | --- |
| First strict decode of the actual output | 0/49 | — |
| Required-vs-allowed admission repair | 12/49 | 207edf6f5 |
| `completeness` + `settlement` closed fields | 13/49 | 79e940493 |
| C07 lifetime evidence aligned | 18/49 | d2bc0b2ad |
| C02 lifecycle/ownership evidence aligned | 25/49 | d96875b7a |
| C03/C04 evidence aligned | 34/49 | fafe89183 |
| C05 bound evidence aligned | 40/49 | 3e1e1ef74 |
| F07 protected-state triple + artifact footprint mappings | 44/49 | a452b6346 |
| C06 peer/protected-state evidence | 46/49 | 2e44c0e6d |
| Nested-record inline field + declared binding | 47/49 | 1a0757560 |
| Bounded harness rendering adapter | **49/49** | 128ba57c2 |

W1 integrity re-verified after every step: witness controls
`witnesses=8 satisfied=8 failed=0`; adverse controls `controls=33 refused=33`.

## 6. Two EXACT residuals — frozen roster vs compiled oracle — NOW RESOLVED

Both were genuine incompatibilities between the frozen roster's required field
tokens and what the FROZEN HARNESS rendered. The roster was NOT broadened and
nothing was reinterpreted. Resolution (commit 128ba57c2) was a BOUNDED HARNESS
RENDERING ADAPTER that exposes ALREADY-EXISTING modeled semantics:

- `FailureKindOf(ProbeResult)` renders the model's existing probe failure kind.
  For `C03.routeUnvalidated.beforeBearer` the model already yields
  `Failure(Refused)` when `routeTrusted=false`, so `failureKind=Refused` is a
  faithful serialization of a modeled field, not a constant claim.
- `FleetResultName(FleetOutcome)` renders the closed result of the ACTUAL fleet
  decision (a refusal is a failure; the only permitted read-only decision is a
  success), giving `C03.writeBearer.deniedOnRead` its required `result=failure`.

Re-verified after the adapter: harness `9 verified, 0 errors`; oracle re-run
emitted 49 rows; decode accepted **49/49, refused 0**; witness controls 8/8;
adverse controls 33/33.

| Case key | Frozen roster requires | Actual compiled oracle emits |
| --- | --- | --- |
| `C03.routeUnvalidated.beforeBearer` | `failureKind=Refused` | `outcome=FleetRefusedRoute` only |
| `C03.writeBearer.deniedOnRead` | `result=failure` | `writeBearer=FleetRefusedCredential` + `noCredential=FleetRefusedCredential` |

Exact decoder refusals:

- `oracle row C03.routeUnvalidated.beforeBearer: actual compiled output does NOT emit the required frozen outcome field(s) failureKind`
- `oracle row C03.writeBearer.deniedOnRead: actual compiled output does NOT emit the required frozen outcome field(s) result`

Resolution requires a BOUNDED HARNESS RENDERING ADAPTER (expose the already
existing model `failureKind`/`result` fields for those two keys with
verified/audited code, no semantic change to the frozen model or roster). The
decoder must NOT be relaxed to accept their absence — that would be exactly the
"required evidence inferred from equal lack of fields" defect W1 closed.

## 7. What is NOT done

- Observed side: **0/49 real production records**; the C01–C07 production
  collector is not written; dual-runtime C07 (Bun 1.4.4 + Electron-as-Node) not
  executed.
- W3 (16 compiled mutant divergences), W4 (native composed CQ registration,
  execution, committed strict CURRENT), W5 (final canonical gates) untouched.

