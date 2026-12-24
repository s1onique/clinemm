# Q2 — 32/32 executable correspondence row mapping

Test file: `apps/vscode/src/sdk/sdt02c2c1c1.final-correspondence.witness.test.ts` (2 tests green).
Oracle: consumed from freshly executed harness log `raw/q3-dafny-harness-oracle.log`
(`dafny run --target:py …/sdt02c2c1.correspondence-harness.dfy`, exit 0), NOT a copied static array.
32-row content SHA-256 = `638cb78c90d314387c4c1e736f872048985a4d32689c6fb6ea2fc17a02e47fff`.
Observed rows come from REAL production seams; exact row-set equality (mismatch/missing/duplicate/extra=0).

Family counts: GNT6 / ADM7 / EFF6 / LIFE8 / ING3 / OPT2 = 32. Evidence class SYNTHETIC_REAL.

## Observation boundaries
| Family | Production producer / entrypoint | Measured value |
|--------|----------------------------------|----------------|
| GNT (6) | `NativeFormatterApprovalGrantStore.isApproved(call,path)` after `grant(...)` | `approved=` |
| ADM (7) | `executeNativeFormatter` pre-provider admission gates (activation/trust/approvalBound/subject/cancel) via `baseDeps`/deferred promises | `admitted=` (provider call correlated to the gate) |
| EFF (6) | guarded effect admission in `applyRevisionConditionalEdit` (version/activation/trust/version/cancel/deadline) | `admitted=` guarded effect, not later readback |
| LIFE (8) | `NativeFormatterInvocationRegistry` reserve/terminal/stop transitions + observer `observeState(op)` | `provider=`/`mutation=`/`terminal=`/`stopped=` |
| ING (3) | `strictTextFieldEdits` | `admitted=` |
| OPT (2) | `resolveEffectiveFormattingOptions` | `preserved=` |

## Comparator discrimination
`compareRows(oracle, observed)` rejects missing, duplicate, extra and mismatched keys/values;
self-test confirms missing=1, duplicate=1, mismatch=1 (ADM all-ok flip), extra=1.

## Historical lineage
- 98/117/24/22 historical oracle lineage and the parent 32-row successor oracle preserved.
- 11 GNT/ING/OPT direct comparisons from predecessor conserved; 21 ADM/EFF/LIFE added.
- No new model, no supplemental rows required, original 32-row denominator unchanged.
