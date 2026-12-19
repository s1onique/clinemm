# ACT-CLINEMM-TDP-00 — Outcome-Oriented Decomposition Prompt Guidance

Terminal disposition: **D1 TDP00_OUTCOME_GUIDANCE_SOURCE_QUALIFIED**.
LIVE_EFFICACY = PENDING_OPERATOR (operator-owned live A/B NOT EXECUTED by this ACT).
Incident disposition unchanged: **TWL_DECOMPOSITION_CAPTURE_INSUFFICIENT**. This is an
experimental guidance treatment, not a causal repair and not a claim that wording improves
work quality.

## 1. Custody and subject identity

| Fact | Value |
| --- | --- |
| Repository / branch | `s1onique/clinemm` / `main` |
| ENTRY_HEAD | `01e2a4f9b7e86e9cea634406b20ad62eb491a8d0` |
| ENTRY_TREE | `c55187107e7e96c70d87b1868ddfe23477dd85a0` |
| Tracked baseline | clean (0 tracked changes at entry) |
| Active git operation | none |
| Stashes preserved | `stash@{0}` daf01-wip, `stash@{1}` WIP (untouched, not popped) |
| SUBJECT_HEAD | `124b32c7ea7c661bd2d8fc713377e7ac354a4b21` |
| SUBJECT_TREE | `29a5ed36f8895830ee20595d86ca84604387dbe4` |
| FINAL_HEAD | evidence commit built directly on SUBJECT_HEAD; recorded in terminal attestation / `git log` |

Receipts: `receipts/subject-identity.txt`, `receipts/subject-diff.txt`.

## 2. Changed seam and frozen contract delta

Single production seam: `apps/vscode/src/sdk/task-work-ledger/request-instruction.ts` — two
module-private constants only. Renderer logic, shape branches, `DECOMPOSITION_INTENT`,
`TWL_ACTIVE_OBJECTIVE_MAX_CHARS = 1200`, field-aware budget/degradation, `session-host.ts`,
`before-model-composition.ts`, Elm kernel, tool schema and admission authority are UNCHANGED.

Baseline `DECOMPOSITION_OPPORTUNITY` (263 chars):

> If this objective contains multiple independently actionable or verifiable obligations, propose a breakdown before continuing broad execution. Preserve the original objective, constraints and acquired evidence. For an atomic task, direct execution is appropriate.

Treatment `DECOMPOSITION_OPPORTUNITY` (258 chars, −5):

> If multiple independently actionable or verifiable obligations exist, propose a breakdown before broad execution. Prefer verifiable outcomes over phases; settle each when qualified. Preserve objective, constraints and evidence. Execute atomic tasks directly.

Baseline `SCOPED_CHILD_DECOMPOSITION` suffix (94 chars incl. leading space):

> " A breakdown of this item is still permitted if it genuinely contains independent obligations."

Treatment `SCOPED_CHILD_DECOMPOSITION` suffix (94 chars, ±0):

> " Further breakdown permitted for genuine independent obligations; prefer outcomes over phases."

Both replacements are in-place and within incumbent clause lengths, so the 1,200-character
budget contract and its mandatory-core fallback are unchanged (no new over-budget case).

## 3. Before/after request evidence (REAL_PRODUCTION_SEAM, deterministic/mock; no live provider calls)

- Renderer witnesses (real `renderActiveObjectiveInstruction` + real tool/ledger):
  `task-work-ledger.active-objective-delivery.test.ts` — undecomposed root, scoped child,
  decomposed parent, budget, atomic, ownerless, TWL-disabled.
- Real provider-request assembly witness:
  `twl-live-request-delivery.discriminator01.test.ts` LIVE-RD-09 drives the REAL effective
  hook bag from `SdkSessionConfigBuilder.build` -> `beforeModel` and asserts the final
  message list carries the amended treatment exactly once, prefix byte-identical, no extra
  model invocation (fetch spy not called); LIVE-RD-03/06/07 are inactive/irrelevant controls.
- Decomposed-parent byte-identity (Q03/Q04): golden equality in
  `task-work-ledger.decomposed-parent-guidance01.production-seam.test.ts`.
- Ownerless (Q05): `task-work-ledger.initial-allocation-affordance01.iwa01.test.ts`.
- Terminal/suspended/missing/dispositioned/malformed (Q06): production-seam test.
- No claim of cache-hit benefit or live model behaviour is made from deterministic fixtures.

## 4. Coverage table Q01–Q09

| ID | Witness | Result |
| --- | --- | --- |
| Q01 | Undecomposed root: treatment present exactly once; breakdown-before-broad-execution, outcome preference, settlement, preservation, atomic execution; real intent + token intact; no forced breakdown | PASS |
| Q02 | Scoped child: updated suffix once; focus/scope + authorized completion conserved; genuine further decomposition; no sibling invitation | PASS |
| Q03 | Decomposed parent host-verified: byte-identical incumbent; request_verification route intact; no outcome hint | PASS |
| Q04 | Decomposed parent semantic: byte-identical incumbent; attest_completion route intact; no host-verification-only advice | PASS |
| Q05 | Ownerless: allocation prerequisite unchanged; no decomposition statement added; eligibility handling conserved | PASS |
| Q06 | Terminal/suspended/missing/dispositioned/malformed: null preserved, fail-closed; TWL-disabled unchanged | PASS |
| Q07 | Max-length objective/condition/title/next action + many siblings: bound <=1200, mandatory tail + single token + retrieval preserved | PASS |
| Q08 | Real provider-request assembly (effective beforeModel bag): ONE instruction, no duplicate, prefix unchanged, inactive controls | PASS |
| Q09 | Authority/projection conservation: pure renderer, no state mutation, no extra model invocation; advertised intents dispatchable; admission tests green | PASS |

## 5. Gates and receipts

| Gate | Command | Result | Receipt |
| --- | --- | --- | --- |
| Focused tests (4 suites) | `bun x vitest run ...` | 47 passed, VITEST_EXIT=0 | `receipts/tests-focused.txt` |
| Regression tests (5 suites) | `bun x vitest run ...` | 34 passed, VITEST_EXIT=0 | `receipts/tests-regression.txt` |
| Repository hygiene | `bun run verify:repository-hygiene` | PASS, EXIT=0, 20685 tracked paths, 0 ephemeral root fixtures | `receipts/repository-hygiene.txt` |
| Extension typecheck | `cd apps/vscode && bun run check-types` | EXIT=0 | `receipts/extension-typecheck.txt` |
| Scoped lint | `bun x biome lint` on the 5 changed files | LINT_EXIT=0, no fixes | `receipts/lint-and-diff-audit.txt` |
| Diff audit | `git diff --check` | DIFF_CHECK_EXIT=0 | `receipts/lint-and-diff-audit.txt` |

## 6. Operator-owned live A/B procedure (NOT EXECUTED)

- Baseline arm source: ENTRY_HEAD `01e2a4f9b7e86e9cea634406b20ad62eb491a8d0`
  (tree `c55187107e7e96c70d87b1868ddfe23477dd85a0`).
- Treatment arm source: SUBJECT_HEAD `124b32c7ea7c661bd2d8fc713377e7ac354a4b21`
  (tree `29a5ed36f8895830ee20595d86ca84604387dbe4`).
- Same Round C task/repo subject, frozen model/serving parameters, identical harness and
  instructions apart from the treatment text, same effective TWL/HEP/provider config,
  equal limits, fresh sessions and comparable cache conditions; alternate order. Start with
  one paired feasibility run. Record right-censored no-settlement honestly; freeze any
  build artifact identity/size/SHA-256; label live conclusions separately
  (LIVE_FEASIBILITY_OBSERVED / LIVE_COMPARISON_INCONCLUSIVE / LIVE_IMPROVEMENT_SUPPORTED /
  NOT_EXECUTED). Record any uncontrolled confound.

## 7. Limitations

- Source qualification only; NOT model-behaviour qualification and NOT a causal repair of
  the Flint incident (TWL_DECOMPOSITION_CAPTURE_INSUFFICIENT stands).
- Deterministic/mock provider boundary; no live provider calls, no cache-hit or billing claim.
- Wording-only treatment; no telemetry, scheduler, policy, kernel or schema change.
- Experimental hypothesis offered to the operator; efficacy pending matched live evaluation.
