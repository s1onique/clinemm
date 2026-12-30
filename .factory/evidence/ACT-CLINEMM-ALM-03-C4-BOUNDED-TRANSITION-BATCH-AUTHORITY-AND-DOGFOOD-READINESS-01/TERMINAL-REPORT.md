# ACT-CLINEMM-ALM-03-C4 — TERMINAL REPORT

**Short ID:** ALM-03-C4
**Date:** 2026-12-30
**Terminal disposition:** **D2 — ALM03_C4_BOUNDED_REPAIR_OR_QUALIFICATION_RESIDUAL**
(Source repairs delivered and gated; exact-subject formal/correspondence renewal, W5 31-key reconciliation, evidence seal and root settlement remain.)

## 0. Custody / admission (W0)

- Authorized root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- origin: `git@github.com:s1onique/clinemm.git`; branch `main`
- **ENTRY HEAD:** `3e9ada1be561826bae22fc6aee0a83a127103a03` / tree `4e52df998a0f7f1ea0b46bb24f047cfe97a583a9`
  - C4 expected ENTRY `f4addcbe9fc82e59c789ee98dbebcd46f1a2dfd0` is an **ancestor** of ENTRY.
  - ENTRY is an **authorized integrated descendant**: merge of C3 `f4addcbe` + PAG-01 `2163d9b9bd36fcd37a62106ac7ffadb334cc9548`.
  - **Load-bearing ALM-03 blobs byte-identical** between `f4addcbe` and ENTRY: `sdk-interaction-coordinator.ts`, `alm03c3.w3.transitions.test.ts`, `alm03.total-learn-decision.dfy`, `learn-decision-authority` Policy/Domain/Codec/vendor `.js`.
  - Tracked tree clean (only exempt untracked: ACT C2/C3 evidence dirs, `elm-stuff` cache, `alm03...oracle-py/.cs/.csproj`). Stashes preserved (2).
- Frozen corpus (108 entries) and Elm canonical compiled authority bytes unchanged.

## 1. W1.B — formal batch-authority defect (REPAIRED)

- **RED reproduced** (`dafny 4.11.0`, `alm03c4.batch-witness.dfy`): 4 errors against C3 first-entry-only `BatchStarts` — any-index foreign, middle, last, partial-binding.
- **Repair** (`alm03.total-learn-decision.dfy`):
  `BatchStarts(d,a) = |d| > 0 && (forall i :: 0 <= i < |d| ==> d[i] == a)`.
  Strengthened `ForeignBatchEntryNeverStarts` to any-index; added `ForeignFirstEntryNeverStarts`, `AllMatchingBatchStarts`, `EmptyBatchNeverStarts`.
- **GREEN:** witness 14–15 verified / 0 errors; model `dafny verify` **33 verified / 0 errors**; `dafny audit` **0 findings**.
- **16/16 semantic mutants KILLED** (`w4-mutation16-c4.log`), byte-identical restore (`sha=971bd4a1…`). **M14** is now a first-only-check mutation killed specifically by `ForeignBatchEntryNeverStarts` (any-index obligation), not syntax/type.

## 2. W1.A — Learn transition discriminators A1–A5 (REPAIRED)

- **Gap identified:** publication closure ran **before** the async preview await; no Learn re-read after await; no pending-settlement at Learn activation.
- **Repairs:**
  - `sdk-interaction-coordinator.ts`: `learnSelectionRefusalReason` helper; entry-captured `learnSelectionAtEntry`; closure refuses on `entry||current` non-off; post-preview-await revalidation before mint/publish; new `settlePendingToolApprovalForLearnActivation()` via incumbent `denyPendingToolApproval`.
  - `SdkController.ts`: wired settlement at both Learn-activation sites (`applyGlobalApprovalLearningPreference`, `setSessionAutoApprovalOverride` Learn branch).
- **A1–A5 discriminators** (`alm03c4.w1.transitions.test.ts`): **5/5 GREEN** (vitest 4.1.10). Fixture class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (no OS start, no live call).
  - A1 settlement, A2 post-await refusal, A3 selected→OFF stale refusal + new OFF asks, A4 stale-identity ack no-op, A5 stable OFF approve/decline + selected/unknown refusal.
- **Necessity (ablation, `w1a-ablation.log`):** neutralizing the C4 guards turns **A1 & A2 RED** (2 failed / 3 passed); byte-identical restore (`sha=26d7fafd…`). Honest note: A3 stays GREEN under ablation (non-command closure refuses synchronously before the preview await), so entry-capture is not uniquely discriminated by A3.
- **Incumbent ALM03 regression:** 7 files / **53 tests passed**.

## 3. Commits

- `0684fd745b9eb98bc20361f58f2343f7564bc168` — W1 model + coordinator + SdkController + discriminators + evidence.
- `332580eef557425c5bd5a24429b55cabfb86b344` / tree `412b16d057be8bd8e579b2472a55538334bd34af` — test type fix (`onToolApprovalAsk`).

## 4. Canonical host gates (on committed subject `332580eef`)

- `repository-hygiene` (`bun factory/scripts/check-repository-hygiene.ts`): **PASS** RC=0 — 30826 tracked paths, 0 ephemeral, 0 non-portable.
- `extension-typecheck` (`bun run --cwd apps/vscode check-types`): **RC=0**, no tsc errors (tsc + vscode-compat + webview).

## 5. Residual (why D2, not D1)

NOT yet performed on the exact committed C4 subject:
- Fresh committed-byte Dafny verify/audit + 16-mutant re-kill (ran on pre-commit working tree of identical model bytes, not pinned).
- E/D/R/V/T correspondence renewal (paired arms, evaluator, oracle compiler invocation).
- W5 **31-key** reconciliation (C3 reported 30) and P6 explicit disposition coverage table.
- Evidence-only FINAL_HEAD readback + SHA256SUMS seal (this file + `SHA256SUMS` are added but not yet committed).
- Root settlement.

**DOGFOOD_SOURCE_READY not declared**: substantive formal/correspondence qualification on the exact committed subject is incomplete.

**Exact reopen condition:** run fresh `dafny verify` + `dafny audit` + 16-mutant re-kill on committed `alm03.total-learn-decision.dfy`, renew E/D/R/V/T correspondence and 31-key W5 reconciliation, seal evidence with SHA256SUMS, then settle root as D1.

## 6. Not established

LIVE / OS_CONTAINMENT / VSIX / INSTALL: not established (no real evidence). No automatic VSIX build.
