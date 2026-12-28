# ACE-02-C2 W3a/W3b — fresh Dafny verify, separate audit, mutation campaign

Toolchain: `dafny 4.11.0` (`/run/current-system/sw/bin/dafny`), `bun 1.4.4`.

## Artifacts (additive ACE-02-C2 files only; no predecessor model changed)

| file | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/ace02c2.argv-authorization.dfy` | `664ead11d2055c9273ae48a94c9de9903d92d5ba4108ce9954ccce83a9b1b1e2` |
| `tools/formal-verification/verification/ace02c2.correspondence-harness.dfy` | `3b32665bb99bd1c79c5b7affb9a5b1a32555d4740c9a673a0c0682a7e903d6e7` |
| `tools/formal-verification/verification/ace02c2.mutants.ts` | `ff41ef9497c4d6bc1ed8d1e3d80626d17e533a95c5193d8a22ecaa4599ddd802` |

EXISTING_FORMAL_MODEL_DELTA = NONE (AAR/AA/OPD contracts untouched;
`aar01c1.exact-parsed-operand-authority.dfy` read as inherited pattern only).

## Fresh verify (child exit observed)

```
$ dafny verify tools/formal-verification/verification/ace02c2.argv-authorization.dfy --cores 2
[Command exited with code 0]
Dafny program verifier finished with 40 verified, 0 errors
```

```
$ dafny verify tools/formal-verification/verification/ace02c2.correspondence-harness.dfy --cores 2
Dafny program verifier finished with 0 verified, 0 errors
```
(the harness contains only computable projections/Main — no proof obligation of
its own; it `include`s the model, which is verified by the command above).

## Separate audit (child exit observed)

```
$ dafny audit tools/formal-verification/verification/ace02c2.argv-authorization.dfy \
              tools/formal-verification/verification/ace02c2.correspondence-harness.dfy
Dafny auditor completed with 0 findings
Dafny program verifier did not attempt verification
```
No new unjustified audit finding. No `assume`, `axiom`, `verify false` or stub
exists in either file.

## Contract obligations (FQ01–FQ07) → proved lemmas

| FQ | proved lemmas |
| --- | --- |
| FQ01 strict shape/fields cannot grant authority | `FQ01_StaleForeignRevokedNeverAllow` |
| FQ02 exact ordered argv/operands; display≠identity; positive projection needs sound subject equivalence | `FQ02_PromotionRequiresTokensAndDigest`, `FQ02_SameDisplayDistinctIdentity` |
| FQ03(Q1) complete lattice incl. ALL fallback; deny precedence; ordinary faithful case conserved | `FQ03_DenyPrecedence`, `FQ03_ModeAllRequiresFaithfulAndBound`, `FQ03_NonFaithfulNeverAllow`, `FQ03_FaithfulBoundShellConserved` |
| FQ03(Q2) rendered digest alone insufficient; no promotion of hard-floor/deny; ordinary faithful promotion conserved | `FQ03_RenderedDigestAloneDoesNotPromote`, `FQ03_HardFloorNeverPromoted`, `FQ03_DenyNeverPromoted`, `FQ03_OrdinaryFaithfulPromotionConserved` |
| FQ04 route binding + mandatory prepare/backend, no typed-to-shell fallback | `FQ04_TypedSubjectNeedsDirectRoute`, `FQ04_DirectRouteAdmitsPreparedPlan`, `FQ04_MissingPrepareOrBackendRefuses`, `FQ04_ForeignPlanRefuses` |
| FQ05 batch member/order/evidence offsets | `FQ05_BatchRequiresEveryMember`, `FQ05_PartialMemberCannotAuthorize`, `FQ05_MismatchedEvidenceSliceRefuses` |
| FQ06 causal receiving/settlement, revocation/stale/foreign/duplicate refusal, failure before launch, at-most-once | `FQ06_UnboundVerdictCannotDispatch`, `FQ06_RefusedOrRevokedCannotDispatch`, `FQ06_FailedPrepareCannotDispatch`, `FQ06_DuplicateCannotDispatch`, `FQ06_SameInvocationAuthorizedDispatches` |
| FQ07 objective success requires terminal+facts; R requires causal follow-up | `FQ07_ApprovalOrStartAloneIsNotSuccess`, `FQ07_NonZeroExitIsNotSuccess`, `FQ07_RRequiresCausalFollowUp`, `FQ07_RCountsOnceWithCausalFollowUp` |

## W3b semantic mutation campaign — 13 sites, ≥10 required, M03a/M03b separate

Runner: `bun tools/formal-verification/verification/ace02c2.mutants.ts <receipt.json>`
Receipt: `w3/ace02c2-mutants.json` (per-mutant site, mutant digest, child status,
error lines mapped to the intended lemma, classification).

Observed child summary: `{"killed":13,"total":13,"baselineVerified":40,"restoreByteIdentical":true}`

| key | family | intended lemma | state |
| --- | --- | --- | --- |
| M01 | malformed authority-bearing shape | FQ03_NonFaithfulNeverAllow | killed |
| M02a | borrow identity from display (digest = display) | FQ02_SameDisplayDistinctIdentity | killed |
| M02b | borrow identity from display (skip faithful projection on rule path) | FQ03_NonFaithfulNeverAllow | killed |
| M03a | mode-ALL fallback without authority premise (Q1) | FQ03_ModeAllRequiresFaithfulAndBound | killed |
| M03b | V2 promotion on rendered digest alone (Q2) | FQ03_RenderedDigestAloneDoesNotPromote | killed |
| M03c | V2 promotion without subject-digest binding | FQ02_PromotionRequiresTokensAndDigest | killed |
| M04 | stale/foreign/revoked subject ignored | FQ01_StaleForeignRevokedNeverAllow | killed |
| M05 | wrong effective route / typed-to-shell fallback | FQ04_TypedSubjectNeedsDirectRoute | killed |
| M06 | batch authorized by only some members | FQ05_BatchRequiresEveryMember | killed |
| M07 | start despite failed prepare/backend | FQ04_MissingPrepareOrBackendRefuses | killed |
| M08 | decision unbound to the dispatching invocation (Q3) | FQ06_UnboundVerdictCannotDispatch | killed |
| M08b | duplicated settlement dispatch | FQ06_DuplicateCannotDispatch | killed |
| M09 | approval/start equated with objective completion | FQ07_NonZeroExitIsNotSuccess | killed |

Restoration: every mutant runs on its own scratch COPY under the OS temp dir;
the qualified model is never written. Receipt records
`originalDigest == postRestoreDigest` (`664ead11…`) and a post-restore
`dafny verify` of 40 verified / 0 errors (child exit 0).
(One earlier survivor M05 was a VACUOUS-precondition artifact of the model's
`!RouteAdmitsTyped(route)` requirement; the lemma was restated against the
explicit route value and a positive non-vacuity lemma `FQ04_DirectRouteAdmitsPreparedPlan`
was added before the campaign above was run. Recorded honestly.)
