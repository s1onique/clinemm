# ACT-CLINEMM-DHP-03-03 — predictive context-pressure projection

Terminal disposition: **D1 DHP03_03_PREDICTIVE_CONTEXT_PRESSURE_SOURCE_QUALIFIED**
(scope: bounded source qualification of a shadow-only coarse predictive projection, not exact
tokenization truth, not a cost/optimization guarantee, not compaction actuation).
Parent: `ACT-CLINEMM-DHP-02-C6-SURFACES-OBSERVABILITY-AND-UX-COHORT-01` (D1); DHP-03-02-C1 left
untouched.

## Purpose

Deliver a distinct, correctly scoped estimate of the next prepared provider request's context
pressure at the real ClineMM request-preparation seam, WITHOUT conflating it with:

- the provider-OBSERVED input occupancy of the already-submitted previous attempt,
- the incumbent estimate of the next prepared candidate, or
- the accumulated SESSION usage/cost totals.

First use is observation/shadow only: no automatic compaction, admission or renewal policy change.
The existing qualified dogfood observation profile is reused; public-stable behavior is unchanged.

## Entry custody (W0)

- ENTRY_HEAD `d688bbf6bdc1bb42df51056a9e090edc0b5cbd8e` / ENTRY_TREE
  `0fbcf2f9d21fb35dbeff4d7de65bbac867f3ff9c`, branch `main`; protected stash `stash@{0}`
  (`SEP01-baseline-vscode`) preserved; foreign prunable worktrees untouched.
- Parent C6 evidence verified **16/16 OK**; canonical snapshot
  `factory/inventories/harness-parity/dsh/semantic.dsh02c6.json` blob OID
  `2fdb981aacb805f9c90e07da4072096baf6818fb` and SHA-256
  `88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a` conserved. C6 final
  `6e794628…`/`82a546ec…`. No pin advance, no DSH execution.

## Real seam and contract

Real preparation seam: `sdk/packages/core/src/extensions/context/compaction.ts`
(`createContextCompactionPrepareTurn` / `publishCompactionShadowObservation`).
Incumbent estimator: `estimateRequestInputTokens` (`CHARS_PER_TOKEN=3`, per-image flat `1600`).
Observation contract: `CompactionShadowObservation` (`sdk/packages/shared/src/runtime/compaction-shadow.ts`).

Three quantities, no silent equivalence:

| Quantity | Meaning |
| --- | --- |
| **observed** | provider-reported input occupancy of the prior submitted attempt (`PROVIDER_REPORTED_PREVIOUS_REQUEST`); KNOWN/UNKNOWN/INVALID; absent is UNKNOWN never known zero; no output/cumulative folded in |
| **projected** | incumbent estimate over the prepared model-facing surface (`CHARS_PER_TOKEN_3_PLUS_IMAGE_FLAT_1600`, coverage `PREPARED_SURFACE_SYSTEM_PROMPT_MESSAGES_TOOLS`); never provider usage; never exact tokenizer truth |
| **session accounting** | existing accumulated token/cost totals preserved untouched; not used as current-window occupancy |

### Reproduced gap and bounded change (W1/W2)

The incumbent shadow observation exposed the projection only as `requestInputTokens` and carried no
separately scoped provider-observed prior prompt, no estimate basis/coverage, and no identity-bound
predictive projection (W1 probe = RED against desired contract).

Bounded additive change:
- `sdk/packages/shared/src/runtime/predictive-context-pressure.ts` — pure function
  `projectPredictiveContextPressure` over normalized scoped inputs; `shadowOnly: true`;
  numeric/status/identity metadata ONLY (no prompt/tool text, no new sink, no persistent payload).
- additive-optional `predictivePressureProjection` field on `CompactionShadowObservation`
  (existing readers/exports conserved).
- wired at the seam from already-computed operands ONLY (raw `previousRequestInputTokens`,
  `requestInputTokens`, `maxInputTokens`, `requestTriggerTokens`, request's actual `context.model`).

Two genuine wiring defects were reproduced by the R1–R8 witness suite and fixed:
1. an ABSENT prior observation was 0-coerced via the incumbent `actualPreviousInputTokens` floor
   operand — feeding it to the projection would have turned UNKNOWN into a known zero (F1). Now
   the RAW `context.previousRequestInputTokens` is fed.
2. the route/model scope initially used the static seam config; now binds to the request's actual
   selected route/model (`context.model.provider` / `context.model.id`) so a route/model switch
   yields a distinct scope identity (F2).

### Capacity / reservation / threshold arithmetic

`B = max(0, W − R − H)` in the exact safe-integer domain, with `R = 0` at this seam (the incumbent
input budget carries no independent completion reservation) and optional distinct `H` (absent in
production at this seam). Unknown required operand → UNKNOWN (never fabricated). No unsigned
underflow. The load-bearing comparison is the exact integer test `P >= T`
(`ABOVE_OR_EQUAL_THRESHOLD` / `BELOW_THRESHOLD` / `UNKNOWN`); `pressureRatioPermille = floor(P*1000/B)`
is separately labelled, non-load-bearing, and unavailable when the denominator is invalid/unknown.
Signed-delta anchoring is explicitly UNSUPPORTED (direct-estimate path only).

## Executable qualification (W3)

Label: **SYNTHETIC_REAL / REAL_PRODUCTION_SEAM** (deterministic local fixtures/doubles; no live
provider, no network, no external tool execution).

- W1 probe + R1–R8 witness suite = **10/10 passed** (`raw/r1-r8-dhp0303-witness-vitest.log`).
- Incumbent compaction suites = **130/130 passed** (`raw/incumbent-suites-vitest.log`).
- HEP compaction-shadow budget-observability back-compat = **4/4 passed**
  (`raw/hep-shadow-budget-observability-vitest.log`).
- Repository hygiene gate PASS (`raw/gate-repository-hygiene.log`).
- Extension typecheck EXIT=0 (`raw/gate-extension-typecheck.log`).

## Formal model and compiled correspondence (W2F)

- Model: `tools/formal-verification/verification/dhp0303.predictive-pressure.model.dfy`
  (obligations F1–F6; assumptions A1–A5; direct-estimate path only; R=0 at this seam; single shared
  estimator basis; upstream provider normalization conserved; exact safe-integer domain).
- Harness: `tools/formal-verification/verification/dhp0303.correspondence-harness.dfy` — 17-row
  roster compiled to an executable oracle (`dafny translate js --include-runtime`).
- Toolchain: Dafny 4.11.0. Result: **38 verified / 0 errors**; compile exit 0; run exit 0.
- Correspondence runner: `tools/formal-verification/verification/dhp0303.formal-correspondence.ts`
  — **DHP0303_CORRESPONDENCE=PASS**, oracle rows 17, vitest **18/18 passed, 0 failed, 0 skipped**.
  Exact field-by-field normalized comparison (NOT a boolean reduction).
- Receipt: `raw/formal-correspondence/dhp0303-correspondence-receipt.txt`.

## Source limitations / unobserved boundaries

- Direct-estimate path only; signed-delta anchoring across two exact surfaces is UNSUPPORTED.
- `R = 0` and no distinct production `H` at this seam (modeled explicitly).
- Estimator basis is the incumbent character ratio (`CHARS_PER_TOKEN=3` + image flat `1600`); not
  exact tokenization truth and not an optimization/cost guarantee.
- Provider usage normalization is an upstream validated boundary; conserved, not re-proved here.
- No live provider call or empirical calibration against later joined receipts (separate future
  authorization).

## Constraints

No actuation, no DSH runtime, no provider call, no network, no dependency install, no push, no
release, no VSIX packaging. No automatic compaction/admission/renewal policy change. Public-stable
behavior and existing capture gates unchanged.
