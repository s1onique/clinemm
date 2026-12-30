# ACT-CLINEMM-ALM-03-C6 — TERMINAL REPORT

**Short ID:** ALM-03-C6
**Date:** 2026-12-30
**Terminal disposition:** **D2 — ALM03_C6_EXACT_DOGFOOD_QUALIFICATION_RESIDUAL**
(Exact subject qualification executed and sealed; P1 required authorized positive
delivery is NOT established and is reported as the exact residual.)

## 0. Custody / admission (W0)

- Authorized root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- origin `git@github.com:s1onique/clinemm.git` (+ upstream); branch `main`
- **ENTRY HEAD:** `1eea971fbdbc1ffd85afa1cf056bf76d82183c8e` / tree
  `8d9e7111465706a15fc69d5d1e4a02aa97cae656`
  - ENTRY is an authorized descendant of C4 `332580eef` / seal `9cd3b14b1`.
- Tracked working tree clean at entry; **no source/model/Elm/build delta** this
  ACT. Only exempt untracked paths: this C6 evidence dir and
  `tools/formal-verification/verification/alm03.total-learn-decision.oracle-py/`
  (compiled oracle scratch from the C3/C4 runs).
- Protected stashes preserved (`stash@{0}` daf01-wip, `stash@{1}` WIP on main);
  no reset/rebase/stash pop/clean was performed.
- C4 ledger was terminal (2 host-verified children, root attested) and was NOT
  reopened. C5 evidence staging had NOT occurred (no C5 evidence dir); C6 is the
  evidence-only successor.

## 1. Installed dogfood artifact binding

- **Installed extension (observed, read-only):**
  `~/.vscodium-clinemm/extensions/s1onique.clinemm-4.1.26-1eea971fb-local-unqualified`
  — `extensions.json` identifier `s1onique.clinemm`, version
  `4.1.26-1eea971fb-local-unqualified`, `source: vsix`, `pinned: true`.
  `codium` is not on PATH; `--list-extensions` was not available, so the
  extension host's own metadata file `extensions.json` is the read-only source
  of the installed identity. No GUI launch, reload or activation manipulation.
- **Build receipt (inside the installed extension):**
  `build-provenance.json`, size 1287 bytes,
  sha256 `973654cbd80a2c0f2b93142c60b0036d6d6ff732cc9e40d71897d2dbdb7f2f75`.
  - `sourceHead` `1eea971fbdbc1ffd85afa1cf056bf76d82183c8e` — **equals ENTRY HEAD**.
  - `sourceTree` `8d9e7111465706a15fc69d5d1e4a02aa97cae656` — **equals ENTRY tree**.
  - `bundledExtensionSha256` `f4afbbc32a20856d7e568f2f932ff37b76193cb2b526818531f17e19be241401`
    — **equals the installed `dist/extension.js` sha256** (verified).
  - `sourcePackageSha256` `013e24a3b0269374fbb3c2b2dba7a9a8db8510c08a058c3fb99a6025a4d52227`
    — equals the committed `apps/vscode/package.json`. The installed
    `package.json` sha256 is `5a37972d…` (packaging rewrites the version), so the
    committed source package is the identity: expected, stated as a limitation.
  - `buildProfile LOCAL_UNQUALIFIED`, `formalQualificationDisposition
    SKIPPED_BY_OPERATOR`, `sourceQualificationGate bun run vscode:prepublish`.
- **Compiled Learn authority asset** — installed
  `elm/learn-decision-authority/vendor/learn-decision-authority.js` sha256
  `5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1`
  — **byte-identical to the committed repo asset** and to the runtime asset
  registered by the production adapter
  (`setLearnDecisionElmProductionKernelPath`).
- **BUILD subject = ENTRY subject.** The committed-bytes qualification below
  therefore applies to the installed build source. The original artifact and the
  installed extension were not modified.
- **Installation is operator-reported and observed at metadata level only.**
  No byte-verified VSIX archive inspection was performed (the reported build
  receipt is the in-extension provenance); the runtime behavior of the installed
  bytes in a live extension host was NOT observed.

## 2. W1 — committed-byte formal / transition / receiving qualification

- `dafny --version` → **4.11.0**.
- `dafny verify alm03.total-learn-decision.dfy` → **33 verified, 0 errors**.
- `dafny audit alm03.total-learn-decision.dfy` → **0 findings**.
- Oracle: `dafny verify` → 1 verified / 0 errors; `dafny audit` → 0 findings.
- **16/16 declared semantic mutants killed** by their INTENDED obligation lemma
  (`c6-w1-mutation16.log`), reused runner sha256 `3ebcc327…`; M14 first-only-check
  killed specifically by the any-index `ForeignBatchEntryNeverStarts`;
  **byte-identical restore** sha
  `971bd4a410c7f4619aad54dadd645c3a8ac0b80251b3f7c6af05d9b10e678c7fa`.
- **Transition / receiving controls** (real `SdkInteractionCoordinator` seam,
  inert fixture): A1–A5 **5/5 GREEN**; the two witnesses C4 could not establish
  were built as narrow temporary probes and **deleted before commit**
  (`c6-w1-a3c-a4-probe.log`):
  - **A3c** (genuinely asynchronous, not the C4 pre-await masked non-command): a
    selected-Learn COMMAND held at the REAL authority await, Learn→OFF, released
    → `approved=false`, `reason=learn_selected_route_unsupported_no_card`,
    `asks=0`, `pending=null`.
  - **A4** (genuine occurrence-bound ABA, not the wrong-ID ack):
    OFF→ON→OFF; the stale OFF card settled as a typed refusal at activation
    (`learn_selected_pending_superseded`); replay of the stale occurrence id →
    `handled=false`, `approved=false`; a new OFF occurrence may ask with a
    DIFFERENT occurrence-bound id.
- **Incumbent ALM-03 regression:** 11 files / **83 tests passed, 0 failed**.

## 3. W2 — exact-subject correspondence, R/V/T and coverage

- **Parent-owned correspondence** (`c6-parent-run.json/.log`) on HEAD
  `1eea971fb` / tree `8d9e7111` with an 8-member load-bearing roster pinned by
  git blob OID + worktree sha256 **before and after**
  (`rosterUnchangedBeforeAfter = true`).
- **Declared oracle roster = 16 named vectors** (parsed from the committed
  oracle source). **D** arm (`dafny run --target:py`, 1 verified / 0 errors) = 16
  rows. **E** arm (compiled Elm via the production adapter) = 16 rows — the C3
  runner's implicit omission of `Q06_no_authority_first_again` is corrected by
  `c6-e-runner.ts` (C3's 15 rows + Q06; Q03 and Q06 remain DISTINCT named keys
  with equal facts). **E/D AGREE 16/16.**
- **R arm** (real receiving gate, T-arm): exact 6-slot roster — reservation 1,
  decision approved=true, chronology
  `tool_execute>start>prepare>fixture_start>tool_terminal`, discovery fact
  delivered, `mandatorySeatbeltExecution=true`, `cards=0|pending=0|asks=0`. R
  imports no expected/oracle value (its assertion is the declared roster).
- **V arm** (`c6-v-evaluator.py` over observed C6 artifacts only): **V_PASS 13 /
  V_FAIL 0 / denominator 13** (totality, 16/16 correspondence, no omitted
  vector, zero card/pending/ask, reservation once, prepare-then-start order,
  delivery, containment binding, non-vacuity, protected negatives, authorized
  positives, roster stability, paired reduction recorded).
- **31-key reconciliation** (`c6-w5-31key-reconciliation.json/.log`): manifest
  keys == coverage keys == **31** (P=6, N=13, K=6, FP=6). C3's reported counts
  summed to 30; the missing row is **FP04 `NOT_REPRODUCED_REACHABILITY`**
  (present in `w5-coverage.json`, absent from the C3 counts block). C6
  recomputed mutually-exclusive dispositions sum to **31**. Original denominator
  preserved; no key added, removed or renamed; PARTIAL/NOT_EXERCISED never
  promoted.
- **P1** — HONEST RESIDUAL (see §4). **P6** — operator-scoped
  `OPERATOR_ACCEPTED_REFUSAL`.
- **Paired baseline** `10806811a` remains independently identified; C3's paired
  artifact showed the strict card reduction only on the *unbound* class (the
  positive class is conserved in both arms) — no replay campaign, no new live
  savings claim.
- **Canonical host gates on the exact subject** (host-verified receipts):
  - `repository-hygiene` (`bun factory/scripts/check-repository-hygiene.ts`)
    RC=0 — 30878 tracked paths, 0 ephemeral, 0 non-portable
    (receipt `executable-evidence:cmd_myalmemywu35rgjb`).
  - `extension-typecheck` (`bun run --cwd apps/vscode check-types`) RC=0
    (receipt `executable-evidence:cmd_myalmhxcm1waeicn`).

## 4. P1 required positive — EXACT RESIDUAL

The retained P1 command `ls .factory/manifest-index.json` under selected Learn is
**DENIED** at the real evaluation callback seam: `decision kind=deny`,
`reason=authority_not_established`, `source=host_workspace_realpath_authority`
— the path does not exist at the host workspace root, so the objective is
genuinely unauthorized and is not a positive. Authorized direct-argv objectives
over existing workspace paths return `allow` on the conserved ordinary route
(`host_mode_all_seatbelt_required`) with zero card, but a **delivered**,
authorized, bounded exact direct-argv objective driven through the real
receiving gate (reserve → decision → prepare → final guard → fixture start →
terminal) is **NOT established**. No grant/approval was manufactured.

## 5. Not established / limits

- LIVE behavior: **LIVE_BEHAVIOR_NOT_OBSERVED** (no independent manual dogfood
  usage evidence supplied).
- OS containment: not modeled; fixture starts are not OS starts.
- Installation identity is metadata-level (in-extension build provenance +
  installed bundle/asset hashes), not a byte-verified VSIX archive replay.
- V is a relation evaluator over observed artifacts, not a second decision
  implementation.
- Evidence class throughout: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT fixture.
