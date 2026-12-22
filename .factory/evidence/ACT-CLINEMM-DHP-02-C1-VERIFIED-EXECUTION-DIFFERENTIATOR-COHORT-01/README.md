# ACT-CLINEMM-DHP-02-C1 — Verified Execution differentiator cohort (cohort A)

Epic: EPIC-DHP — DeepSeek Harness Parity
Parent: ACT-CLINEMM-DHP-02 (accepted D2 DHP02_SEMANTIC_COMPARISON_PARTIAL)
Epistemic purpose: STATIC_SEMANTIC_COMPARISON_COHORT
Mode: PINNED_SOURCE_ONLY / UPSTREAM_READ_ONLY / COMPARISON_DATA_AND_EVIDENCE_ONLY

TERMINAL_DISPOSITION: **D1 DHP02_C1_COHORT_A_SOURCE_REVIEW_CLOSED**

## What this epoch establishes

Cohort A (nine differentiator contracts around completion authority, Verified
Execution, work-ledger accounting and qualification) is substantively reviewed
against the frozen DHP-02 comparison pins, and the four carried REACHABLE_GATED
rows are scope-corrected from a product-level claim to a component-level source
contract at the shipped DSH `headless` profile composition. The successor
snapshot is `factory/inventories/harness-parity/dsh/semantic.dsh02c1.json`,
validated by the incumbent pure validator and rendered to a distinct successor
projection `docs/upstream-parity/dhp-dsh-semantic-c1.md` / `.csv`. The parent
DHP-02 bytes and evidence are conserved unchanged; the overall DHP-02 population
stays D2 (96 PENDING ids remain across cohorts B–F).

## Pins (frozen; no pin advance)

| Side | Commit | Tree |
|---|---|---|
| ClineMM comparison | `f53b976a1c92ebdb8b5c46627863230267dfefa2` | `106c808d43845e331a75b7d0e705dd6e63db909b` |
| DSH | `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` | `50ec9a28326696d59225d524c65c8470f795f14d` |

ENTRY (work/evidence commit baseline, not a comparison pin):
`a9cf95e7120d65677ff7c7d07b1ffd7af708e53b` / tree `d505a0d9ab35b012a3d69737faed44cf3b026814`.

## Cohort A decisions (all nine reviewed)

| ID | Comparison | Verdict basis |
|---|---|---|
| `cm.verification.verifiedexecution` | CLINEMM_ONLY | ClineMM host TWL executable-qualification mandate/predicate/committed-subject validator (REACHABLE_GATED) vs DSH bounded absence (agent-loop turn end) |
| `cm.completion.elm` | DIFFERENT_SEMANTICS | ClineMM separate compiled Elm completion-authority kernel (fail-closed) vs DSH inline agent-loop turn-end predicate (no Elm bridge) |
| `cm.verification.twl` | DIFFERENT_SEMANTICS | ClineMM Elm task-work-ledger obligations constrain admission/composition/completion vs DSH advisory todo + goal round scheduling |
| `cm.continuation.cardinality` | DIFFERENT_SEMANTICS | ClineMM Elm completion-continuation-control kernel (P0..P8) vs DSH goal-round-driver RoundIdentity reservation + replay fold |
| `cm.resource.admission` | DIFFERENT_SEMANTICS | ClineMM operator-owned task envelope (PRAA-01 default 512) vs DSH goal maxGoalRounds + usage accounting, no operator envelope found |
| `cm.verification.formal` | CLINEMM_ONLY | ClineMM Dafny models + correspondence + Factory gate (REACHABLE_GATED) vs no formal/proof file in DSH packages/apps/scripts/.github |
| `cm.qualification.cq` | DIFFERENT_SEMANTICS | ClineMM qualification substrate (freshness-status/selective-requalify/receipts) vs DSH change-scope + CI/build automation |
| `cm.sdk.freshness` | DIFFERENT_SEMANTICS | ClineMM source-input+output-identity freshness receipt gate vs DSH incremental project-referenced build ordering |
| `cm.verification.baseline` | PARTIAL_OVERLAP | DSH lint-gate recorded-inventory baseline vs ClineMM baseline-relative decision relation + typed receipts + host-gated settlement (CODE_PRESENT_UNREACHABLE) |

## Carried-row scope corrections (W1)

Four parent rows reported a positive product availability (`REACHABLE_GATED`)
while the effective profile was null. In the successor they are scoped to a
component-level source contract at the shipped `headless` profile composition
(`headless` = `dsh-base` + `dsh-headless`), with `profile: "headless"` and the
bundle-composition anchors added:

- `dsh.session.format.migration` — DSH_STRONGER narrowed to the component-level
  codec/migration chain (v0..v4) + newer-version refusal + read-open vs
  write-open publication boundary; the parent read/rewrite overclaim is removed
  (a read open takes no write ownership; publication requires an explicit write
  open).
- `dsh.extensibility.profile.layers` — DIFFERENT_SEMANTICS, scoped to the base
  bundle patch composition (config-editor/typert-loader).
- `dsh.agent.preset.registry` — DIFFERENT_SEMANTICS, scoped to base (disabled) +
  headless (enabled) bundle composition of agent-preset-registry.
- `dsh.context.spill` — remains REVIEWED_UNRESOLVED / UNQUALIFIED (spill is out
  of scope); DSH availability scoped to headless composition and the shipped
  `maxInlineTokens: 12500` base-patch config recorded.

## Cumulative counts (109 conserved)

| Cohort | STATIC_REVIEWED | REVIEWED_UNRESOLVED | PENDING |
|---|---|---|---|
| A | 9 | 0 | 0 |
| B | 1 | 0 | 17 |
| C | 0 | 1 | 21 |
| D | 0 | 0 | 24 |
| E | 2 | 0 | 14 |
| F | 0 | 0 | 20 |
| **Total** | **12** | **1** | **96** |

## Limitations (honest)

- No DSH code, CLI, service, test, plugin or installer was executed; no network
  operation or dependency install. Static source comparison is not runtime
  qualification and awards no LIVE / TEST_EXECUTED / REAL_PRODUCTION_SEAM /
  FORMAL_* evidence.
- DSH cohort-A rows are scoped at component level to the shipped headless
  profile composition; no effective DSH runtime profile was exercised.
- CLINEMM_ONLY rows rest on bounded negative searches of the DSH pinned tree;
  they are not universal absence claims.
- Adoption intent is `UNREVIEWED` on every row (validator `INTENT_GUARD`).
- No new fixture suite was added: the incumbent validator accepted the honest
  successor data and no blocking validator defect was reproduced. The only
  tooling change is optional additive path parameters (`--sidecar`, `--rendered`,
  `--md`, `--csv`, optional canonicalPath) with defaults unchanged.

## Evidence files

- `subjects.json`, `qualification.json` — frozen subjects/custody and executed commands.
- `raw/dsh02c1-validator-receipt.json` — production validator output.
- `raw/harness-parity-tests.log` — parity suite (115 pass, 0 fail, 8 files).
- `raw/render-hashes-run1.txt`, `raw/render-hashes-run2.txt` — determinism.
- `raw/canonical-hashes.txt` — successor snapshot + projection + frozen inputs.
- `raw/dhp02-custody-sha256.txt`, `raw/dhp01-custody-sha256.txt` — parent custody.
- `raw/gate-repository-hygiene.log`, `raw/gate-extension-typecheck.log` — gates.
- `SHA256SUMS` — manifest of this evidence root.

NOT_LIVE / NO_DSH_RUNTIME_EXECUTION / NO_PRODUCT_DELTA / NO_PUSH_RELEASE_VSIX.
