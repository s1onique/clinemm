# ACT-CLINEMM-HAA-04-03-C4 — formal coverage map (HONEST PARTIAL)

Producer: Dafny 4.11.0 (`haa0403c4-dafny-version.txt`).
Subject identity: the source/test commit of this ACT (see REPORT.md).

## Predecessor obligations re-executed on this subject

| Set | Command | Result | Receipt |
| --- | --- | --- | --- |
| HAA-04-01 + HAA-04-02-C1 + HAA-04-02-C2 (176) | `dafny verify --verify-included-files haa0402c2.composed-omission-conservation.dfy` | 176 verified, 0 errors | `haa0403c4-dafny-c2-conservation.txt` |
| HAA-04-03 E1-E5 kernel (49) | `dafny verify haa0403.context-economics-attribution.dfy` | 49 verified, 0 errors | `haa0403c4-dafny-model.txt` |
| Audit | `dafny audit haa0403.context-economics-attribution.dfy` | 0 findings | `haa0403c4-dafny-audit.txt` |

225 predecessor obligations conserved. No parent model, harness, mutant or
evidence file was edited by this ACT.

## C4 obligations — RELEVANT FRAGMENTS NOT DELIVERED (D2)

| ID | Obligation | Status |
| --- | --- | --- |
| C3-A01 | dogfood activation decision (pure model) | **NOT DELIVERED as a proof.** Executed RUNTIME witness only (C3: 6/6; re-executed here unchanged, `haa0403c4-affected-suites.txt`). No Dafny theorem, no oracle. |
| C1-I1 / C4-B1 | preparation identity + E2 conservation | **NOT DELIVERED as a theorem.** EXECUTED correspondence: the real retained record carries the real runtime-minted `preparationRequestId` that equals the incumbent dispatch attribution logical key; E2 endpoints/nets unchanged (14000 -> 8000, net 6000); ablation RED -> restore GREEN (`haa0403c4-ablation-red.txt`, `haa0403c4-witness-restored-green.txt`). |
| C1-I2 | actual surface classification (E3 gating) | **NOT DELIVERED**; the full fresh/identical/append/replaced/model/scope-change comparator remains out of this slice. |
| C1-I3 / C4-B2 | submission / usage receipt composition | **NOT DELIVERED as a theorem.** EXECUTED: one certified physical attempt joined by exact preparation identity, provider-reported attempt-basis metrics with `cacheBasis=inclusive`, `basis=attempt`, `semantics=provider_reported`; logical `effective` stays null (no fan-out). Retry/duplicate-receipt/late/conflict/unknown-usage archive rows NOT exercised in this round. |
| C1-I4 / C4-B3 | boundary observation (observer non-interference) | **NOT DELIVERED as a proof.** EXECUTED runtime non-interference only: public profile OFF dispatches once and emits zero records; observation is failure-isolated. Explicit observer disabled/fault matrix on the archive route NOT exercised. |

## Executed (non-formal) evidence that exists

- Real dogfood beforeModel preparation -> real preparation identity -> incumbent
  dispatch attribution physical attempt + usage receipt -> ACTUAL incident ZIP
  member `cache-evidence-projection-attribution.jsonl` readback, joined by exact
  identity (`haa0403c4-affected-suites.txt`, C4-REAL-1).
- Controlled necessity ablation of the single preparation-identity forwarding:
  C4-REAL-1 RED; source restored; GREEN.
- No new negative discriminators, no new mutants, no translated Dafny oracle
  this round.

## Limits

No whole-runtime theorem, no wire-equivalence, no cache-hit/miss, no
token/cost claim. `HAA04_03_OVERALL` stays D2 until the remaining E3 final
comparable-surface and supersession/integration obligations are closed.
