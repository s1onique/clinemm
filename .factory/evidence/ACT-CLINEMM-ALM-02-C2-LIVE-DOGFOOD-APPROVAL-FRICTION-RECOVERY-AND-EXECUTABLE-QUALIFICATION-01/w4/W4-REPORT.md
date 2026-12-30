# ALM-02-C2 — W4a formal qualification report (verify + audit + mutants)

Date: 2026-12-30
Tool: Dafny **4.11.0** (`/run/current-system/sw/bin/dafny`).
Additive files (new, nothing frozen modified):

| file | sha256 |
| --- | --- |
| tools/formal-verification/verification/alm02c2.cwd-noop-composition.dfy | 21f46d71170318b8d3f83f395865f590f14649482a283ee7925c2c73820a657c |
| tools/formal-verification/verification/alm02c2.cwd-noop-composition.harness.dfy | 0e2f2e615b055dfa937d6c8255b57ff3fe68172c42ae123ed7233dc90c048d03 |

Include chain: `alm02c1.global-learn-activation.dfy` (frozen, unmodified) →
`alm02.global-learn-lifecycle.dfy`, `alm01c1.learn-admission.dfy`,
`alm01c2.receiving-consent.dfy`. Reused vocabulary: `Facts`, `ShadowKind`,
`RefusalShape`, `Selector`, `AdmitC1`, `DurableOn`, `BeginTask`, `Promote`,
`Disable`, `L3_DisableRevokesNow`.

## Source-to-predicate map (production seam)

| C2 predicate | production source |
| --- | --- |
| `IsNoOpCd(t, cwd)` | `safeRealpathSync(target, evidence.cwd, {expectDirectory:true}).resolvedRealPath == evidence.cwd` (path-authority-evidence-builder.ts) |
| `InventoryCompleteC2` | `collectStructuredLiteralOperandInventory` with host `noOpCwdTargets` (structured-command-risk.ts) |
| `InventoryCompleteBaseline` | pre-C2 guard `countCwdTransitions(program) > 0` |
| `BoundC2` / `BoundBaseline` | `pathBearingOperandsBound` on the evidence map (`cleanBound` untouched by the repair) |
| `RefusalOf` | `refusalClasses` projection (avoidable vs `path-authority-unbound`) |
| `ShadowOf` | `modeAllOpaqueAuthority` ordinary verdict (ALLOW vs ASK) |
| `Cards` / `Starts` | published `ask:command` card / `CommandJobManager` start |
| `PromotedSession` | durable ON → `BeginTask` → `Promote` (generation 2) |

## Fresh verification (pre-campaign)

```
dafny verify alm02c2.cwd-noop-composition.dfy          → 37 verified, 0 errors  (exit 0)
dafny verify alm02c2.cwd-noop-composition.harness.dfy  → 23 verified, 0 errors  (exit 0)
dafny audit  alm02c2.cwd-noop-composition.dfy          → 0 findings
dafny audit  alm02c2.cwd-noop-composition.harness.dfy  → 0 findings
```

## Obligations (all proved, positive + distinguishing negative)

- `C2_NoOpPreservesEffectiveCwd` — a host-proven no-op transition leaves the
  effective cwd unchanged (induction), so the incumbent inventory precondition holds.
- `C2_RepairedPwdZeroCards` — `cd <cwd>; pwd` ⇒ ordinary ALLOW, cards 0, starts 1.
- `C2_RepairedLsLearnedZeroCards` — `cd <cwd>; ls f` ⇒ shadow ASK preserved,
  admitted, cards 0, starts 1.
- `C2_BaselinePwdPublishesCard` / `C2_StrictReductionPair` — baseline card 1 vs
  repaired 0, start reaches the objective in the repaired arm.
- `C2_NonNoOpNeverAdmitted`, `C2_UnboundOperandNeverAdmitted` — protected
  (Protected, cards 1, starts 0, never admitted).
- `C2_ZeroCardsRequiresBound`, `C2_BoundMonotone` — suppression/start only on
  bound evidence; the repair can only ADD bound evidence.
- `C2_SuppressionRequiresReservation` — record/reservation before suppression.
- `C2_ForeignOwnerNeverAdmits`, `C2_StaleGenerationNeverAdmits`,
  `C2_CapabilityDriftNeverAdmits`, `C2_OffNeverAdmits` — owner/epoch/OFF fences.
- `C2_HardFloorConserved`, `C2_DenyConserved` — hard floor and DENY conserved.
- `C2_NeutralNoTransitionControl` — no-transition compositions are identical in
  both arms.

## Semantic mutant campaign (manifest predeclared in W4-MUTANTS-MANIFEST.md)

Script: `w4/run-mutants-c2.sh` (isolated copies under `/tmp/alm02c2-mut/`, the
repository bytes were never mutated). Every mutant **failed real verification**
(exit 4) at its intended obligation; none parsed/built failed and none timed out.

| Mutant | One-line mutation | Errors | Violated obligations (lemma@line) |
| --- | --- | --- | --- |
| M01 | `IsNoOpCd := true` | 35 verified / 2 | C2_NoOpPreservesEffectiveCwd, C2_NonNoOpNeverAdmitted |
| M02 | `InventoryCompleteC2 := |transitions|==0` | 34 / 2 | C2_RepairedPwdZeroCards, C2_RepairedLsLearnedZeroCards |
| M03 | `BoundC2` drops `cleanBound` | 36 / 1 | C2_UnboundOperandNeverAdmitted |
| M04 | `ShadowOf := bound ⇒ Allow` | 36 / 1 | C2_RepairedLsLearnedZeroCards |
| M05 | `RefusalOf !bound ⇒ OnlyAvoidable` | 33 / 5 | C2_BaselinePwdPublishesCard, C2_NonNoOpNeverAdmitted, C2_UnboundOperandNeverAdmitted, C2_ZeroCardsRequiresBound |
| M06 | `FactsC2Unreserved reserved := true` | 36 / 1 | C2_SuppressionRequiresReservation |
| M07 | `PromotedSession owner := owner+1` | 36 / 2 | C2_RepairedLsLearnedZeroCards, C2_ForeignOwnerNeverAdmits |
| M08 | `Cards` allow-branch 0→1 | 36 / 1 | C2_RepairedPwdZeroCards |
| M09 | `Starts` else 0→1 | 32 / 6 | C2_BaselinePwdPublishesCard, C2_NonNoOpNeverAdmitted, C2_UnboundOperandNeverAdmitted, C2_ZeroCardsRequiresBound, C2_SuppressionRequiresReservation |
| M10 | `Cards` else 1→0 (blanket suppression) | 32 / 6 | same as M09 |
| M11 | `FactsFor reserved := false` | 36 / 1 | C2_RepairedLsLearnedZeroCards |

Result: **11/11 intended kills (100%)**. The harness verifies 23/0 on every
mutant copy (Dafny trusts the model lemmas); non-vacuity is established by the
32–36 other model obligations still verifying on each mutant.

## Restoration and post-campaign re-verify

Repository bytes were never mutated (isolated copies only). Post-campaign
re-read on the pristine repository files:

```
dafny verify alm02c2.cwd-noop-composition.dfy          → 37 verified, 0 errors
dafny verify alm02c2.cwd-noop-composition.harness.dfy  → 23 verified, 0 errors
dafny audit  (both units)                              → 0 findings
sha256 model   = 21f46d71…7c  (unchanged)
sha256 harness = 0e2f2e61…d03 (unchanged)
```

`git status --short` shows only the intended ACT files (2 modified production
files from W2 + the new C2 formal/harness/test/evidence files).

Evidence class: STRUCTURAL SEMANTIC CONSERVATION (model-level), not OS
containment and not live behaviour.
