# ACT-CLINEMM-HAA-04-03-C3 — formal coverage map (HONEST PARTIAL)

Producer: Dafny 4.11.0 (`haa0403c3-dafny-version.txt`).
Subject identity: the source/test commit of this ACT (see REPORT.md).

## Predecessor obligations re-executed on this subject

| Set | Command | Result | Receipt |
| --- | --- | --- | --- |
| HAA-04-01 + HAA-04-02-C1 + HAA-04-02-C2 (176) | `dafny verify --verify-included-files haa0402c2.composed-omission-conservation.dfy` | 176 verified, 0 errors | `haa0403c3-dafny-c2-conservation.txt` |
| HAA-04-03 E1-E5 kernel (49) | `dafny verify haa0403.context-economics-attribution.dfy` | 49 verified, 0 errors | `haa0403c3-dafny-model.txt` |
| Audit | `dafny audit haa0403.context-economics-attribution.dfy` | 0 findings | `haa0403c3-dafny-audit.txt` |

225 predecessor obligations conserved. No parent model, harness, mutant or
evidence file was edited by this ACT.

## C3 obligations — NOT DELIVERED (D2)

| ID | Obligation | Status |
| --- | --- | --- |
| C3-A01 | dogfood activation decision (pure model) | **NOT DELIVERED as a proof.** Executed RUNTIME witness only: 6/6 PASS incl. the negative controls (public/unset/unknown/malformed + attempted enable, explicit disable, unresolved authority) and the positive real dogfood activation. No Dafny theorem, no comparator, no oracle over emitted records. |
| C1-I1 | observation/preparation linkage | **NOT DELIVERED** (any model or proof). |
| C1-I2 | actual surface classification (E3 gating) | **NOT DELIVERED**; production E3 not emitted (logical identity UNKNOWN on the beforeModel path). |
| C1-I3 | outcome / receipt / retention | **NOT DELIVERED**; refusal/supersession not implemented. |
| C1-I4 | observer / no-op / bounds | **NOT DELIVERED** as a proof. Executed runtime non-interference witness only: the public-profile run dispatched exactly once and emitted zero records. |

## Executed (non-formal) evidence that exists

- Real dogfood activation + real beforeModel preparation -> one retained
  content-free record, `stageExact=true`, `stageNet=6000`
  (`haa0403c3-dogfood-activation-witness.txt`, C3-REAL-1).
- Controlled ablation of the single arming call -> 3/6 RED, restored -> 6/6
  GREEN (`haa0403c3-ablation-activation-red.txt`).
- No new negative discriminators, no new mutants, no model-to-runtime oracle
  this round.

## Limits

No whole-runtime theorem, no wire-equivalence, no cache-hit/miss, no
token/cost claim. The parent's declared provider scope limits are unchanged.
