# ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C6 — SDT-02 native execution and canonical CURRENT closure

Date: 2026-12-27
Type: execution-first, terminal residual source qualification
Production delta: NONE
Formal-model delta: NONE
Disposition: D1 `TWL_TERMINAL_DURATION_TELEMETRY_C6_NATIVE_CQ_CURRENT_AND_SOURCE_QUALIFICATION_CLOSED`
Scope: feature source-only handoff. Not global CQ CURRENT, not a release admission.

## 1. Committed identity chain (HEAD + tree)

| Role | Commit | Tree |
| --- | --- | --- |
| ENTRY (review observation) | `3f5ec104df22bf727696ea47071b3944e4d0f73f` | `7000aada891d2b98ff23fb1e5bf65ffe81131fa5` |
| C6 metadata renewal (bounded, pre-run) | `7c93d0658c61f5aa92548efdba2b502039407df3` | `6f18cc506f25e218950c1038667df03f4505ff58` |
| QUALIFYING / FINAL qualified subject | `59e33e0b19dcbc8db98e3621383c478e993c126d` | `3a1f67064094001907927f115b60db5f1414f5dd` |

This index is added by an **evidence-only** commit whose parent is the QUALIFYING
commit. No file that participates in the native 774-input binding is touched by
it; the native checker re-run at the post-index commit is the authority for that
statement (see §7). Branch `main`, origin `git@github.com:s1onique/clinemm.git`.

## 2. Native SDT-02 composed execution (direct, incumbent native authority)

- Command: `nix develop path:./tools/formal-verification --command env XDG_CACHE_HOME=<tmp> CLINEMM_SDT02_EXECUTION_OWNER_ACT=<native CQ-06-C4-C3-C3 owner> CLINEMM_SDT02_EVIDENCE_ROOT=<native authorized root> bun tools/formal-verification/verification/sdt02.composed.campaign.ts --ref 3f5ec104df22bf727696ea47071b3944e4d0f73f --out-dir <fresh confined subdir>`
- Exit 0, ~61 s. Invocation `sdt02-composed-1798380999755-e4bd0cd06a39`, verdict `COMPOSED_PASS`.
- Output (referenced, not duplicated):
  `.factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01/invocation-3f5ec104df22/`
  (`campaign-receipt.json` + `phases/`).

| Phase | Result | Native command count |
| --- | --- | --- |
| MODEL_VERIFY_AUDIT | PASS | 20 |
| ORACLE_GENERATION | PASS | 5 |
| CORRESPONDENCE_WITNESS | PASS | 1 |
| ADVERSE | PASS | 12 |
| FINAL_COMPOSED_QUALIFICATION | PASS (native receipt) | — |

0 phase failures. Closure roster denominator 774 (whole-file, complete), before ==
after source fingerprint `1cdec04b…`, `preflightFailures=[]`,
`productionRuntimeDelta=NONE`, `acceptedCurrentClaimed=false` at that point, 7
sealed historical custody roots intact, no drift, no permanent mutant residue.

## 3. Canonical acceptance (native selective authority)

- Diagnosis at ENTRY: `freshness-status.ts --subject sdt02.revision-safe-formatter`
  → `LEGACY_PARTIAL/UNKNOWN`, `inspectedInputs=773`, `requiredInputCount 774 vs
  recordedInputCount 773`, unrecorded `apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts`;
  codes `ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE`, `SDT02_BINDING_ACCEPTANCE_NOT_INDEXED`,
  `RECEIPT_ROSTER_MISMATCH`, `RECEIPT_SOURCE_INPUT_POPULATION`, `RECEIPT_SOURCE_INPUT_MISSING`.
  Cause: prior acceptance `ad168a93d6b5` used the genuine 773 roster, but native
  read binding only carried 772 historical contexts and the receipt parser used a
  literal 772.
- Bounded native qualification-metadata renewal (`7c93d0658`): immutable
  `SDT02_HISTORICAL_SOURCE_INPUTS_773` = 772 + `apps/vscode/src/sdk/repository-custody-publication.ts`;
  exact-match-only roster resolver; read-only historical context for
  `ad168a93d6b5`; parser resolves 773 instead of literal 772. 772 conserved,
  774 denominator/order unchanged, `RECEIPT_HISTORICAL_ROSTER_UNTRUSTED` still
  refuses closed, unknown roster ids still return null.
- Native selective re-run at `7c93d0658`: exit 0 (~167 s), SDT-02 STALE,
  `willExecute=true`, `SELECTION_STALE_CANDIDATE` + `SELECTION_RUN_SELECTED_STALE`.
- Acceptance tuple:
  - Acceptance ID: `ACC-CQ03-SDT02-REVISION-SAFE-FORMATTER-ad2470ec8abd`
  - Supersedes: `ACC-CQ03-SDT02-REVISION-SAFE-FORMATTER-ad168a93d6b5`
  - acceptedBy: `ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION`
  - Native receipt: `.factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01/invocation-7c93d0658c61/campaign-receipt.json`
    sha256 `7af50ad56c3042f23f67d05adea0932b193bf380b2ca844f07cf7156892a94d9`
  - inputFingerprint: `c488fb31e38cf08cc50e84989dd80c0814e81c7bf8c88601c6aad59f2fe046e8`
  - Qualified subject: `7c93d0658c61f5aa92548efdba2b502039407df3` / tree `6f18cc506f25e218950c1038667df03f4505ff58`
  - Index: `tools/formal-verification/status/accepted-receipts.index.json` (one successor row; every unrelated row unchanged)
  - Committed as `59e33e0b19dcbc8db98e3621383c478e993c126d` (51 files).

## 4. Strict committed CURRENT

At `59e33e0b1`:
`freshness-status.ts --strict --require sdt02.revision-safe-formatter --human`
exit 0 →
`sdt02.revision-safe-formatter | PARTIAL | MATCHED/COMPLETE_WHOLE_FILE | REGISTERED | CURRENT | REUSE`,
`subjects=25`, `inspectedInputs=1683`. Fleet observation CURRENT/STALE/UNKNOWN/NOT_QUALIFIED = 2/15/6/2.
The frozen 11-subject mandatory cohort was neither repaired, re-enrolled nor waived.

## 5. Final scoped gates (committed subject `59e33e0b1`)

| Gate | Command | Result |
| --- | --- | --- |
| Extension vitest (timing group) | `bun run --cwd apps/vscode test:vitest src/sdk/__tests__/terminal-telemetry src/sdk/task-work-ledger/terminal --reporter=dot` | 12 files / 114 tests passed |
| Webview vitest | `bun run --cwd apps/vscode/webview-ui test src/components/chat/TerminalTelemetryFooter.timing.c4.test.tsx src/components/chat/CompletionOutputRow.test.tsx` | 2 files / 33 tests passed |
| Native receipt / campaign / selection tests | `bun test` on `sdt02.composed.receipt.test.ts`, `sdt02.composed.campaign.test.ts`, `selective-requalify.sdt02.test.ts` | 14/14, 23/23, 10/11 |
| Repository hygiene | `bun run verify:repository-hygiene` | PASS — 28784 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (blobs 28783, tree entries 33116) |
| Extension typecheck | `bun run --cwd apps/vscode check-types` (with bun bin dir on PATH) | exit 0 — `protos` regeneration byte-identical to committed blobs, `tsc --noEmit`, `check-types:compat`, `check-types:webview` all PASS |

`selective-requalify.sdt02.test.ts` sole failure `SDT02-W1-07` asserts 9 cohort
members against the committed 11. Verified pre-existing at ENTRY, out of C6 scope,
deliberately not repaired.

### 5.1 Scoped Biome classification (honest limits)

The repository's Biome gate scope is `sdk/`, `apps/cli/`, `apps/cline-hub/`,
`apps/examples/` (`package.json` scripts `format` / `lint` / `check`). The four
C6-touched native metadata files live under `tools/formal-verification/` and are
**outside** that recorded gate scope, so there is no zero-selection scoped gate
to claim for them. A direct `biome check` (default repo config) on the **pre-C6
baseline blobs** at ENTRY already fails for `sdt02.composed.roster.ts` and
`sdt02.composed.campaign.ts` ("The contents aren't fixed"); the baseline
`selective-requalify.sdt02.test.ts` blob is clean. Hence the format-class
findings on the metadata files are pre-existing, not introduced by C6. Any style
finding inside newly added lines is recorded as a known, out-of-scope
diagnostic: it was **deliberately not fixed**, because those files are members of
the accepted 774-input binding and editing them after acceptance would invalidate
the canonical CURRENT.

## 6. Conservation and custody

- W0 → FINAL diff: production and formal-model bytes unchanged (`productionRuntimeDelta=NONE`);
  changes are the bounded native qualification metadata + their native regression
  tests + genuine native receipt/index outputs + this evidence index only.
- Protected stashes and foreign worktrees untouched (W0: no stashes, single worktree).
- Predecessor evidence roots (C3/C4/C5) preserved byte-for-byte, including the
  sealed historical custody roots; C5 root and CQ child left as recorded (not
  rewritten).
- No new runtime capability was delivered, so no dogfood-profile registration was due.
- Working tree clean (`git status --porcelain=v1 --untracked-files=all` empty) at the
  committed subject; regenerated protobuf outputs were byte-identical to the committed blobs.

## 7. Re-evaluation at the post-index commit

The evidence-only commit that adds this index is
`71b947f2c888203b7100b176cb458dc9231357c6` (tree `12e6559d33ce807ea1d852a98568e078c1efff4f`,
parent `59e33e0b19dcbc8db98e3621383c478e993c126d`). At that commit:

`nix develop path:./tools/formal-verification --command env XDG_CACHE_HOME=<tmp> bun tools/formal-verification/status/freshness-status.ts --strict --require sdt02.revision-safe-formatter --human`

exit 0, evaluated commit `71b947f2…` tree `12e6559d…` →
`sdt02.revision-safe-formatter | PARTIAL | MATCHED/COMPLETE_WHOLE_FILE | REGISTERED | CURRENT | REUSE`,
`subjects=25 inspectedInputs=1683`, fleet applicability CURRENT/STALE/UNKNOWN/NOT_QUALIFIED = 2/15/6/2,
binding complete/legacy/none = 11/6/8. The evidence-only commit did not alter the
774-input binding, so the canonical CURRENT survived it.

The same check is re-run once more at the final evidence commit (the one that adds
the typecheck result above); that final observation is recorded in the C6 terminal
report and the work-ledger attestation for this ACT.
