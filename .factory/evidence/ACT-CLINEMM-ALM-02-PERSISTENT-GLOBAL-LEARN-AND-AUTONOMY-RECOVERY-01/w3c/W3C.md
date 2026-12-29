# W3c — Compiled executable correspondence (ALM-02)

Date: 2026-12-30 · dafny 4.11.0 (`/run/current-system/sw/bin/dafny`).

Evidence class: **SYNTHETIC_REAL** — compiled Dafny oracle predictions compared
with an independent real-seam runtime capture (W2 panel child process). No
model/network calls, no OS command launches. LIVE/MODEL_ADOPTION/NOT_OBSERVED.

## Artifacts (canonical bytes, verified after the last edit)

| File | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/alm02.correspondence-harness.dfy` (compiled oracle) | `1ec4c4fd9ec49f59cfda088672a34489ddf4a7c17504e1e4bddd894b6eee1d9c` |
| `tools/formal-verification/verification/alm02.correspondence-run.ts` (comparator/runner) | `9427221558859bf5ce7dff879b32d79c224b6ac75b64f62f49f40aa5970f12b3` |
| `tools/formal-verification/verification/alm02.correspondence.manifest.json` (frozen roster) | `eff3021d7520ac098b2fa550459f7ed7d7ff796e4a87b2fe3d8b02ea7d1dfd56` |
| `tools/formal-verification/verification/alm02.global-learn-lifecycle.dfy` (included model, unchanged) | `789d8ec1d5a3ddad42b3fa51713541da670cd76ad34601dcd0c0896274bf4156` |
| `apps/vscode/src/sdk/__tests__/alm02.w2.panel.test.ts` (runtime capture child) | `607266795dabb695379984de67c983be284b37900c969b47113a5df633d0b413` |

## Manifest (frozen before any result was observed; `frozenBeforeResults: true`)

* **E roster (exact predictions)** — 10 runtime keys × 3 typed fields
  (`override`, `binding`, `learnAdmitted`): `F01.global-learn`, `F01.ordinary-all`,
  `N03.off-during-resolution`, `N05.no-backend`, `N06.deny`, `N07`, `P01`, `P02`,
  `P03`, `P05`.
* **Oracle-only keys (7, predeclared inapplicable at the W2 panel seam)** —
  `P07.rebind`, `N01`, `N09`, `N03.aba`, `N05.no-route`, `N06.hard-floor`, `N10`,
  each with its declared reason and its own W1/W3a witness. The runner asserts
  every such key really exists in the oracle output (no phantom exemptions).
* **V relations (runtime, independently measured)** — V1 admitted ⇒ cards==0 ∧
  starts==1; V2 refusal-without-card ⇒ no start; V3 paired arms identity
  (F01.ordinary-all cards 1 vs F01.global-learn cards 0, both start 1);
  V4 at-most-once first start per row.
* **T constraints** — T1 exact field types on every row; T2 decoded only from a
  raw tagged emission of the capture child whose exit status must be 0.

## Formal checks of the compiled oracle (fresh, canonical bytes)

```
$ dafny verify tools/formal-verification/verification/alm02.correspondence-harness.dfy
Dafny program verifier finished with 1 verified, 0 errors        (exit 0)
$ dafny audit  tools/formal-verification/verification/alm02.correspondence-harness.dfy
Dafny auditor completed with 0 findings
```

Note: the harness host wrapper attached a containment diagnostic to the verify
occurrence (`cmd_my9ac5a5jfsuusbs`); the verifier itself printed `1 verified,
0 errors` and exited 0. Reported as observed, not as a host-verified gate.

## Compiled oracle emissions (`dafny run --target:py …correspondence-harness.dfy`)

17 rows (one per declared key), observed in the run `cmd_my9ac5a5l0jd6yvx`:

```
ALM02_ROW|P01|all-learn|true|0|true|1
ALM02_ROW|P02|all-learn|true|0|true|1
ALM02_ROW|P03|all-learn|true|0|true|1
ALM02_ROW|F01.global-learn|all-learn|true|0|true|1
ALM02_ROW|P07.rebind|all-learn|true|0|true|1
ALM02_ROW|P05|none|false|0|false|0
ALM02_ROW|N01|none|false|0|false|0
ALM02_ROW|N09|none|false|0|false|0
ALM02_ROW|N03.aba|all-learn|false|0|false|0
ALM02_ROW|N03.off-during-resolution|none|false|0|false|0
ALM02_ROW|N05.no-route|all-learn|true|0|false|0
ALM02_ROW|N05.no-backend|all-learn|true|0|false|0
ALM02_ROW|N06.hard-floor|all-learn|true|0|false|0
ALM02_ROW|N06.deny|all-learn|false|0|false|0
ALM02_ROW|N07|all-learn|true|0|false|0
ALM02_ROW|N10|all-learn|true|0|false|0
ALM02_ROW|F01.ordinary-all|all|false|0|false|0
```

## Comparator / runner result (fresh run `cmd_my9aoaap7vy5j37e` on the FINAL bytes — after the check-types type fixes; identical result in every earlier run `cmd_my9aj3tjc5t7g35u`, `cmd_my9ah4jnytvx0e5v`, `cmd_my9aegwoqom65zbg`, `cmd_my9adxo9forvvbot`, `cmd_my9abiutab1rseat`)

Note: the runner bytes changed only in formatting/source form after the first
W3c commit (root-biome formatting `cmd_my9agutysmtrd2s4`; F01 key identifiers
factored into constants `ORDINARY_ALL_KEY`/`GLOBAL_LEARN_KEY`), and the capture
child changed only in TypeScript typing for the check-types gate (`countedTool`
typed as the full `AgentTool`; the 2-arg `setOverride` call). Semantics
unchanged; the campaign was re-run GREEN on the final bytes
(`cmd_my9aoaap7vy5j37e`) and the digests above are the final committed bytes.

Note: the two source files carry inline `gitleaks:allow` markers on the literal
correspondence key lines that the pre-commit `generic-api-key` rule flagged as
false positives (`"N06.hard-floor"` and `"N03.aba"` reason strings in the
manifest, `"F01.ordinary-all"` in the runner). The markers are comments/string
text only — no semantic change. The pre-commit lint-staged `biome check --write`
also removed one blank line in `alm02.w2.panel.test.ts` (699→698 inserted lines).
The campaign was re-run GREEN after the commit (`cmd_my9aegwoqom65zbg`) and the
digests above are the committed bytes (verified with `git show HEAD:<path> |
sha256sum`).

```json
{
  "oracleKeys": 17,
  "runtimeRows": 10,
  "captureExitCode": 0,
  "problems": [],
  "normal": { "ok": true, "cause": "exact_match" }
}
```

The comparator spawns the W2 panel child itself (`process.execPath` = bun,
`run --cwd apps/vscode test:vitest src/sdk/__tests__/alm02.w2.panel.test.ts`),
reads only tagged `[alm02-w2-row] <json>` emissions, decodes raw JSON with a
duplicate-property scanner, rejects any missing/extra/duplicate key, requires
child exit 0, then checks E/V/T. The oracle is read from the compiled Dafny
child; no runtime value is ever copied into the oracle.

## Sensitivity controls — 13/13 rejected for the declared intended cause

| Control | Expected cause | Observed cause |
| --- | --- | --- |
| missing_row | `missing_row:P02` | `missing_row:P02` |
| extra_row | `extra_row:ZZZ.extra` | `extra_row:ZZZ.extra` |
| duplicate_row | `duplicate_row` | `duplicate_row` |
| duplicate_json_property | `duplicate_json_property` | `duplicate_json_property` |
| wrong_type | `wrong_type` | `wrong_type` |
| wrong_value | `e_admission_mismatch:P05` | `e_admission_mismatch:P05` |
| swapped_arm | `e_admission_mismatch:F01.global-learn` | same |
| stale_override | `e_override_mismatch:N03.off-during-resolution` | same |
| child_nonzero_exit | `child_nonzero_exit` | `child_nonzero_exit` |
| partial_emission | `missing_row:N06.deny` | `missing_row:N06.deny` |
| swapped_start_identity | `v1_admitted_conservation:F01.global-learn` | same |
| fabricated_counter | `fabricated_counter` | `fabricated_counter` |
| failed_reservation_row | `e_admission_mismatch:N07` | `e_admission_mismatch:N07` |

## Guard-necessity ablation (one-site, in-memory, restored)

Guard `duplicate_json_property` (the raw duplicate-property scanner):

* with the guard **disabled**: the `duplicate_json_property` control
  **survives** (`ok: true`, `exact_match`) — the defect is masked by the guard
  alone;
* with the guard **restored** (no code change, fresh evaluation): rejected
  with `duplicate_json_property`.

`necessityDemonstrated: true`. No source file was modified for the ablation.

## Honest scope limits

* Structural semantic conservation of the declared finite roster only; the
  oracle predicts decisions/relations, physical counters are T-class runtime
  observations.
* The W2 capture child is a real-seam reconstruction (`SYNTHETIC_REAL`), not a
  live VS Code/VSCodium activation; extension restart is
  `LIVE_RESTART_NOT_OBSERVED`.
* Predecessor C1/C2/C3 formal models, harnesses, evidence and corpus bytes
  were not touched.
