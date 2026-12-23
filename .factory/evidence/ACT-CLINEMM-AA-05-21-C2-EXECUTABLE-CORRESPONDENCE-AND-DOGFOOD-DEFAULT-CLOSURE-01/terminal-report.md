# TERMINAL REPORT — ACT-CLINEMM-AA-05-21-C2-EXECUTABLE-CORRESPONDENCE-AND-DOGFOOD-DEFAULT-CLOSURE-01

Date: 2026-12-23
Result: **D2 — PARTIAL / D4 — BLOCKED (one externally-owned blocker)**.

The W1 correspondence defect is CLOSED with executable evidence. The mandatory
source-admission gate cannot PASS on this source for a **pre-existing,
out-of-scope** reason; the safe default is retained and the candidate
qualification is marked incomplete.

## ENTRY / QUALIFYING / FINAL identity

```
ENTRY_HEAD      = 67350f71096aaa952aa59d06aeff82277ab1dc93
ENTRY_TREE      = b847edc208ed1658c2d105bda07c36f9e56833c4
QUALIFYING_HEAD = 67350f71096aaa952aa59d06aeff82277ab1dc93 (+ this ACT's commit)
FINAL_HEAD / FINAL_TREE = the C2 delivery commit (see `w0/final-identity.txt`)
```

Worktree clean at entry; no protected stash; the operator's packaging checkout
was not inspected; no fetch/merge/switch/reset; no VSIX built/installed.

## 60-ROW IMMUTABLE CUSTODY

- AA-05-19 evidence manifest: `shasum -a 256 -c SHA256SUMS` → **29/29 OK**.
- AA-05-21-C1 evidence manifest: `shasum -a 256 -c SHA256SUMS` → **10/10 OK**.
- Historical denominator remains **60**; no new occurrence was manufactured.
- Subject bytes (`dogfood-feature-profile.ts`, the model, its 9 mutants, the
  repository-inspection modules, the C1 witness) are byte-unchanged since C1
  (`git diff ca3814cce..ENTRY` empty).

## INHERITED vs FRESH receipts

| receipt | class | value |
| --- | --- | --- |
| Dafny verify (model) | INHERITED (C1) + **FRESH** | 46 verified, 0 errors |
| Dafny audit (model) | INHERITED (C1) + **FRESH** | 0 findings |
| 9 semantic mutants | **INHERITED** (not re-run; model bytes unchanged, no load-bearing property/dependency changed) | 9/9 rejected |
| Compiled oracle | **FRESH** | 23 required rows + 13 MODEL-ONLY witnesses |
| Independent observations | **FRESH** | 23 observed rows via the real seam |
| Comparator + controls | **FRESH** | CORRESPONDENCE_PASS, 9/9 controls flip |

## W1 — COMPILED ORACLE CORRESPONDENCE: PASS

- `tools/formal-verification/verification/aa0521c1.correspondence-harness.dfy`
  includes the pinned verified model and emits every expected value by
  COMPUTING it from the model contract (`BoundedList`, `TruthfulList`,
  `TruthfulCustody`, `RegisteredCallable`, `AdmittedCall`,
  `RefusedBeforeTraversal`, `Disclosed`, `ApplyInspection`, `Successful`,
  `Activated`, `TruthfulActivationQualification`). Nothing is copied from an
  observed row.
- Compiled with the pinned backend (`dafny build --target:js`, Dafny 4.11.0,
  node 22.22.3) and executed → `w1/oracle-rows.txt`.
- Independent observed rows collected through the ordinary final
  provider-facing tool registration/dispatch, host authority and inspection
  kernel on a disposable inert fixture → `w1/observed-rows.txt`
  (`AA0521C2_OUT`; vitest 14/14 passed, EXIT 0, `w1/witness.log`).
- Comparator `w1/compare-rows.py` → **result CORRESPONDENCE_PASS**:
  `required_key_count=23`, `model_only_count=13`, `malformed_lines=[]`,
  resolution residue `{}` (missing / extra / duplicates / mismatches /
  missingFields / extraFields all EMPTY), `controls_pass=true`.
- **Perturbation controls (9/9 detected, every one flipped to
  CORRESPONDENCE_FAIL)**: missing key, extra key, duplicate key, field
  mismatch, missing field, fabricated completion, authority mislabelling,
  activation mislabelling, malformed row.
- MODEL-ONLY witnesses are labelled `AA0521C2_MODEL_ONLY` and are never counted
  as production matches.
- NOTE: the verified model and its compiled oracle do NOT by themselves prove
  the independently implemented TypeScript tool correct; the comparator binds
  them only for the frozen keyed roster. An abstract proof/fixture
  correspondence is not an OS guarantee.

## FIVE-ROW SCOREBOARD — 5/5 objectives, 15/15 material checks

| key | objective | checks |
| --- | --- | --- |
| O01 | Repository custody facts | 6/6 |
| O02 | DHP evidence directory and bounded artifact discovery | 3/3 |
| O03 | DHP-02-C6 evidence inventory | 3/3 |
| O04 | DHP-03 and related ACT/evidence directory discovery | 1/1 |
| O05 | Runtime-host test-file inventory | 2/2 |

Full per-key rows (counterfactual decision, invocation, authorization, admission,
executor count, terminal result, material comparison, publications, awaiting
writes, distinct committed waits, elapsed) are in `w1/scoreboard.md`.
Card publications and raw awaiting writes were NOT exercised by this fixture
harness (`NOT_OBSERVED_IN_THIS_HARNESS`); distinct committed waits remain
`UNKNOWN`; elapsed is reported only as the suite duration. No UX improvement is
inferred. All five rows are `complete` in the SOURCE domain only.

## W2 — ACTIVATION CANDIDATE: NOT QUALIFIED (safe default retained)

- Production/config delta: **NONE**. `dogfood-feature-profile.ts` stays
  `EXPLICIT_OPT_IN`, `dogfoodDefault: false` (the C1 correction is byte-preserved).
- Observed on the exact source configuration (real registration/dispatch):
  - both tool names (`list_repository_files`, `inspect_git`) register only under
    the separate operator consent `CLINEMM_REPOSITORY_INSPECTION`;
  - the dogfood profile ALONE leaves `resolveRepositoryInspectionEnabled()`
    `false` and both tools unregistered (`aq-dogfood-alone-inactive`);
  - explicit consent reaches them (`aq-explicit-consent-reachable`);
  - an explicit disable wins in dogfood too (`aq-explicit-disable-wins`);
  - a revoked authority refuses (fail-closed, `f1-activation-alone-no-authority`);
  - out-of-scope targets are refused before traversal; a `.clineignore`-protected
    entry is never disclosed; the legacy `list_files` alias is NOT registered.
- Feature conservation: `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts`
  → **EXIT 0** (10 runtime capability switches; every one enabled in dogfood or
  explicitly justified).
- The proposed qualified default remains a CANDIDATE ONLY: it was not activated,
  not deployed, and cannot be qualified on this source until the blocker below
  clears.

## W3 — MANDATORY SOURCE ADMISSION: BLOCKED (pre-existing, out of scope)

- `bun run verify:repository-hygiene` → **EXIT 0** (25731 tracked paths).
- Extension `bun run check-types` (protos + tsc + compat + webview) → **EXIT 0**
  (`CHECK_TYPES_EXIT=0`, 0 `error TS`).
- Focused witness `aa0521c1.repository-inspection.witness.test.ts` → 14/14 passed.
- Unmodified `tools/formal-verification/qualify.sh --adversarial` (pinned nix
  devshell) → **QUALIFICATION_VERDICT=FAIL**
  `boundary=OPD_A02_SOURCE_ADMISSION`: subject
  `production:sdk-session-event-coordinator` expected `d2802b7c7476914c…`
  actual `5ece08497a223c04…` (`w3/qualify-adversarial.log`).
- **Cause (established, not hypothesized)**: commit `9cd775b25`
  (ACT-CLINEMM-OPD-01-C8-C1) modified
  `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` (+78 lines) AFTER
  AA-05-19 FINAL `967c960d6`; `opd01c5c4.correspondence.manifest.json` was not
  superseded. AA-05-21 commits (`f7058291a`, `ca3814cce`, `67350f710`) never
  touched that file. The AA-05-19 gate PASS log (`w4/gate-vtk-qualify-adversarial.log`)
  shows `QUALIFICATION_VERDICT=PASS` was true at `967c960d6` (the sha then was
  `d2802b7c…`).
- **Reopen condition (single, practical)**: an ACT in the OPD-01 lineage lands an
  OPD successor correspondence manifest binding the current
  `sdk-session-event-coordinator.ts` bytes (or restores the admitted bytes);
  then re-run `qualify.sh --adversarial` on the AA-05-21-C2 source.
- Not circumvented, not rewritten, not scoped away.

## STATUS

```
MODEL_SELECTION = NOT_EXECUTED   (no model choice was made or claimed)
NATIVE          = NOT_PERFORMED  (no OS-level read-only enforcement claim)
LIVE            = NOT_OBSERVED    (no live provider call; no outside request)
ARTIFACT        = NOT_BUILT       (no VSIX; packaging is operator-owned)
UX_IMPROVEMENT  = NOT_MEASURED    (no paired authorized equivalent results)
DEFAULT_ACTIVATION = OFF (EXPLICIT_OPT_IN) — safe default retained
```

## OPERATOR DOGFOOD HANDOFF

The two read-only tools (`list_repository_files`, `inspect_git`) are delivered
and correspondence-qualified in the SOURCE domain. Dogfood exposure requires the
explicit consent `CLINEMM_REPOSITORY_INSPECTION=1`; the dogfood profile alone
confers nothing. Promoting the candidate to a qualified dogfood default waits on
the OPD manifest blocker above. Packaging/install remains operator-owned.

