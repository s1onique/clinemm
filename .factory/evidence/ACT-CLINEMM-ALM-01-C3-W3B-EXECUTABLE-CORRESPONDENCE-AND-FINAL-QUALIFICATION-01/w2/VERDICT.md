# W2 — executable correspondence verdict (strict comparator)

Subject: `329751d740cd1e5370257bc8bcb82498bf0b5506` / tree `108be93b5d9f803c8ee52505726d131a627ce8bd`
Runner: `bun tools/formal-verification/verification/alm01c3.correspondence-run.ts`
Machine receipt: `correspondence-run.json` (source digests, children, controls, necessity).

## Fresh independent children

| Child | Command | Exit | Result |
| --- | --- | --- | --- |
| formal verify | `dafny verify …/alm01c2.receiving-consent.dfy` | 0 | **35 verified, 0 errors** |
| formal audit | `dafny audit …/alm01c2.receiving-consent.dfy` | 0 | **0 findings** (audit findings are distinct from child success) |
| oracle rows | `dafny run --target:py …/alm01c2.correspondence-harness.dfy` | 0 | **21 rows**, byte-identical to the sealed C2 oracle (`0008d781…`) |
| real-seam witness | `bun x vitest run --config vitest.config.ts src/sdk/__tests__/alm01c2.w3.correspondence.test.ts` (cwd `apps/vscode`) | 0 | **21 tests passed, 21 unique tagged emissions, one per frozen tag** |

Tool identity, raw stdout/stderr digests, per-child epoch/elapsed and exact
command lines are in `correspondence-run.json` → `toolchain`, `children`.
The Dafny Python translation emitted next to the harness
(`tools/formal-verification/verification/alm01c2.correspondence-harness-py`) is
C3-owned generated output; it was removed after capture (recorded as
`generatedOutputRemoved=true`) and is now cleaned by the runner itself.

## Comparator verdict — REJECTED (fail-closed), ONE named cause

```
verdict:  REJECTED
cause:    e_learn_starts_drift
detail:   E5.entry.learnStarts: oracle=false observed=true (1 mismatch(es) of 105)
```

| Family | Result |
| --- | --- |
| E (frozen oracle vs observed) | 21 keys, **105 comparisons, 104 matched, 1 mismatch** |
| V1 | applicable 5, cause null |
| V2 | applicable 21, cause null |
| V3 | applicable 7, cause null |
| V4 | applicable 4, cause null |
| T1–T4 | all clean |

`w2/comparator-receipt.json` is the full receipt; `w2/capture-stdout.txt` is the
raw child emission the comparison is decoded from.

## Mandatory frozen controls — 16/16 intended causes

All 14 frozen controls were driven through the SAME normal admission+comparison
path on ACT-owned copies (never on the stored capture), plus the two predeclared
additional sensitivity variants:

| Control | Detected by |
| --- | --- |
| `e_confirm_admitted_drift` | intended cause |
| `e_preview_authority_drift` | intended cause |
| `e_learn_starts_drift` | intended cause |
| `e_cleanup_required_drift` | intended cause |
| `v1_final_guard` | intended cause (V1 relation) |
| `v2_at_most_once` | intended cause (V2 relation) |
| `v3_start_after_refusal` | intended cause (V3 relation) |
| `v4_cleanup_missing` | intended cause (V4 relation) |
| `duplicate_json_key` | intended cause (strict decode, pre-parse) |
| `foreign_subject` | intended cause (subject admission) |
| `missing_field` | intended cause (strict row decode) |
| `extra_field` | intended cause (declared-fields-only decode) |
| `type_mismatch` | intended cause (no coercion) |
| `child_nonzero` | intended cause (child exit admission) |
| `entry_identity_foreign` (variant) | intended cause (entry-identity rule in T1) |
| `partial_emission` (variant) | intended cause (roster completeness) |

A control is credited only when a rule reports its intended cause
(`causes.includes(expectedCause)`), so a control can never be "passed" by an
unrelated parse failure. Because the qualifying capture carries the E residual,
several V/T controls also record `e_learn_starts_drift` first; the receipt keeps
both the full-path `cause` and the full `causes` list for every control.

## V3 necessity and restore

| Scope | With V3 | ONLY V3 disabled | After restore |
| --- | --- | --- | --- |
| isolated V3 relation | `v3_start_after_refusal` | `admitted` (V1/V2/V4 also clean) | `v3_start_after_refusal` |

`comparatorSourceUnchanged=true` — the comparator source digest
(`5e04d0dd7fe8b755add7721cadc9db8f20b14a26c2ecdffd1db1c34f9dae6601`) is identical
before and after every child: the guard is selected by the declared flag, never
removed from the source. `otherFamiliesMaskTheControl=true` is recorded
honestly: at full-path scope every CLI child reports the pre-existing E5.entry
residual first.

## The single residual (D2) — E5.entry

* Mismatched key/field/observable: **`E5.entry.learnStarts`**, oracle `false`, observed `true`.
* All other fields of the row match: `previewAuthority=false`, `confirmAdmitted=true`, `learnAdmission=true`, `cleanupRequired=false`.

Established cause (source, unchanged production):

* the per-command `filesystem-create-only` channel is produced only in
  `sdk/packages/core/src/runtime/command-policy/command-execution-plan.ts` when
  `evaluated.matchedRuleSource === "host_safe_mktemp_default_temp"`, and
  `matchedRuleSource` is set only on the safe-rule **ALLOW** branch
  (`command-policy.ts`);
* a Learn admission is composed only when the aggregate shadow verdict is an
  **ASK** with a discretionary source
  (`host_mode_all_opaque_authority_indeterminate` /
  `host_mode_all_argv_projection_indeterminate`, `alm01c1.learn-admission.ts`),
  i.e. the plan must contain a discretionary ASK member, which never carries
  `executionCapability`.

Two real captures (e5-entry fixture, one repair round) pin this down:

| Plan | Decision | learnAdmission | Drift refusal | learnStarts | fixtureStarts |
| --- | --- | --- | --- | --- | --- |
| `["/usr/bin/mktemp -d"]` | `allow/host_mode_all_seatbelt_required` | `false` | none (no Learn binding) | `false` | 1 (ordinary) |
| `["/usr/bin/mktemp -d", <opaque>]` | `ask/host_mode_all_opaque_authority_indeterminate` | `true` | entry 0 refused pre-prepare: `learn-receiving-refused: capability is not the authorized capability` | **`true`** | 1 (entry 1, conserved) |

The committed witness uses the second form: it is the only one that actually
exercises the per-entry capability addition, and it shows the receiving
conservation **refusing** the expanded entry before any prepare (no
unauthorized start). Its consequence is that the companion discretionary member —
which is capability-conserved and therefore legitimately starts — makes the
row-level `learnStarts` true. The frozen single-receiver oracle row
(`learnAdmission=true` **and** `learnStarts=false`) is therefore not jointly
realisable without a formal-model/harness/oracle or production change, which
this ACT forbids.

Nearest lawful reopening step (a separate, operator-authorized ACT):
either (a) a formal-model change that models the per-entry addition inside a
multi-entry Learn batch and emits a two-receiver row for `E5.entry` (like
`E9.multi`), or (b) a production change that lets a discretionary-ASK entry
carry the per-command capability so the whole admitted batch is refused
pre-prepare. Neither is a repair of an unauthorized start: no unauthorized
start was observed anywhere in this ACT.

