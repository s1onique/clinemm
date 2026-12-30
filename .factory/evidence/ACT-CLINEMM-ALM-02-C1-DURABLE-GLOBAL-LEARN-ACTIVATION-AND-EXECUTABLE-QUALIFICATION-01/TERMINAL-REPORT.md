# ACT-CLINEMM-ALM-02-C1 — TERMINAL REPORT

Short ID: ALM-02-C1 · Date: 2026-12-30

Terminal decision: **D2 — ALM02_C1_BOUNDED_PERSISTENCE_ACTIVATION_MEASUREMENT_OR_EXECUTABLE_RESIDUAL**

Not D1: both canonical gate children are **not host-verified** and the
`c1-terminal-seal` ledger child condition (which requires the gate children to
be actually host-verified before the root attestation) is not met. Valid
committed partials are preserved at the qualifying subject below and are not
claimed as technical success.

## Identity

* Checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`, branch `main`.
* ENTRY_HEAD (resumed): `21f8ee76bf547ffa0bd0fa66cf3ff7473c539366` (two prior C1
  commits `bf5cedc8b`, `21f8ee76b` on top of ALM-02 FINAL
  `5e0d8eeab781faea8c5d8c51c8d26168004f7850`) plus one uncommitted tracked change.
* Predecessor ALM-02 seal digest verified: `c2114fdba0e0c461a00c0cc669e124ccb87a6e63a04a6b1cec770737ae17241b`.
* QUALIFYING_HEAD: `e71763ba3bcd531f86e2d9aadd8c57526bc70c60`
  (tree `7095116c39118cc1f1ab42decd84182b8e01186e`).
* FINAL_HEAD: the evidence-only commit on top of `e71763ba3` (this evidence root
  only; no bound source delta).

## Scope / delta ledger (bounded, since ALM-02 FINAL)

* Production: `apps/vscode/src/core/controller/state/updateSettings.ts`,
  `apps/vscode/src/core/storage/StateManager.ts`,
  `apps/vscode/src/sdk/session-auto-approval.ts`,
  `apps/vscode/src/sdk/SdkController.ts`.
* Tests: `alm02c1.w1.durable-preference`, `alm02c1.w2.effective-activation`,
  `alm02c1.w3.measured-panel`, `alm02c1.correspondence-witness` and the
  in-place `C1 (P0-B)`/`C1 (P0-E)` corrections in `alm02.w1.*`, `alm02.w2.panel`.
* Formal (additive, ALM-02 bytes frozen): `alm02c1.global-learn-activation.dfy`,
  `alm02c1.global-learn-activation.harness.dfy`,
  `alm02c1.correspondence-harness.dfy`, `alm02c1.correspondence.manifest.json`,
  `alm02c1.correspondence-run.ts`.
* Session commits: `e71763ba3` — admits the uncommitted P0-E panel-witness
  correction (proved necessary: committed witness bytes FAIL at N05
  `expected 'all-learn', received 'none'`; corrected bytes restored
  byte-identically, sha256 `0186e10e83a974618248ba2626ff015bd0425ba16b4f4df29272a48efba81f03`)
  and root-Biome formatting of the C1 correspondence runner
  (`88d95b8996c417f3392f9c020c84bcd14101864b7334e677a4be2628f126c28f`). Committed
  with real hooks (gitleaks + husky + lint-staged, no skip).
* Frozen anchors unchanged: ALM-02 model `789d8ec1…4156`; corpus `CORPUS_DELTA=NONE`;
  `EXISTING_FORMAL_MODEL_DELTA=NONE`.

## P0/P1 RED, repair, necessity, conservation

* **W1 P0-A (real StateManager + ClineFileStorage)** — reproduced (D01–D04 FAILED,
  D05 conserved) on unchanged ALM-02 bytes; repaired in `updateSettings.ts`
  (revoke OFF immediately before awaits; commit through `await flushPendingState`;
  reconcile cache to last acknowledged value and rethrow on failure; acknowledge
  ON only after durable commit) and `StateManager.persistGlobalStateBatch`
  (awaits the backing `setBatch`). Three one-site necessity ablations restored
  byte-identically. Fresh on current bytes: witness 5/5.
* **W2 P0-B** — unsupported Learn route under global ON acquired implicit ALL
  (`all-learn` → ALL projection) reproduced and repaired: preference is a
  separate session fact, effective override promotes to `all-learn` only after
  a resolved envelope binds (`rebindGlobalLearnEnvelope`, generation bump);
  `ensureCurrentLearnBinding` now precedes `resolveHostAuthorization`.
* **W2 P0-E** — supported route with UNAVAILABLE sandbox backend still bound a
  non-empty envelope digest and promoted implicit ALL; repaired in
  `ensureGlobalLearnBinding` (requires `supportedRoute === true &&
  backendAvailable === true`); one-site ablation restored byte-identically.
* **W2 P1-C** — enable on an already ACTIVE task did not select the preference;
  repaired (`setGlobalLearnPreference` active-session selection branch; effective
  override unchanged until applicability); ablation restored byte-identically.
* **W2 P0-D (stale request around awaits)** — **NOT_REPRODUCED**: deterministic
  hold inside the real approval/receiving chain; stale owner absent, OFF during
  await absent, mixed batch conserves per-entry obligations. No speculative guard
  change.
* Conservation: ambient preference not settable by model/task/tool input; hard
  DENY, unsupported receiver, absent enforcement/reservation, stale/foreign
  receipt and invalidated owner remain refusals; shadow verdict independent;
  record-before-suppression intact; no classifier/capability/corpus change.

## Measured receiving boundary (fresh, frozen corpus)

* **F01** — paired over one applicable discretionary ASK: ordinary ALL cards 1,
  starts 1, delivered true, admissions 1, prepare 1, learnRecords 0; global Learn
  cards 0, starts 1, delivered true, admissions 1, prepare 1, learnRecords 1
  (cards 1 → 0 with identical delivered facts and recorded suppression).
  Negative control (unsupported route, global ON): cards 1, starts 0,
  learnRecords 0. Neutral control (ordinary ALLOW): identical in both arms.
* **F02** — three new tasks incl. one fresh StateManager reconstruction from real
  fixture bytes: baseline previews 3 + confirms 3 = 6 accepted operator actions;
  repaired settingsWrites 1, confirmations 0, transitions 3, delivered 3
  (hydrated true) → 6 → 1, zero per-task confirmations, conserved outcomes.
* Capture class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (fixture starts only).
  LIVE=NOT_OBSERVED; MODEL_ADOPTION=NOT_OBSERVED; OS_STARTS=NOT_OBSERVED;
  WAIT_REDUCTION=NOT_MEASURED; LIVE_RESTART=NOT_OBSERVED (a fresh StateManager
  reconstruction is not an extension-host restart); INSTALLED_ARTIFACT=UNBOUND.

## Formal verification, mutants, compiled correspondence (fresh, committed bytes)

* Dafny 4.11.0 fresh `verify`: ALM-02 model 50 verified / 0 errors (unchanged
  bytes `789d8ec1…4156`); ALM-02 harness 19 / 0; C1 contract
  `alm02c1.global-learn-activation.dfy` 38 / 0 (`e348236a…3354`); C1 harness
  28 / 0 (`739e5846…a930`). Separate `dafny audit` on each: **0 findings**.
  Observed wrapper diagnostic `CONTAINMENT_UNAVAILABLE` recorded as-is (not a
  qualified containment claim).
* Fresh semantic mutants M01–M08 on isolated copies of the unchanged v2 C1
  contract: all exit 4 with real postcondition failures at their intended
  obligations (M01 36/2, M02 36/2, M03 36/2, M04 35/2, M05 37/1, M06 37/1,
  M07 36/2, M08 35/3); harness non-vacuity 28/0 each; pristine digest re-read
  unchanged and no source mutation left behind.
* Fresh compiled correspondence (`alm02c1.correspondence-run.ts`
  `88d95b89…c28f`, receipt `w4/correspondence-receipt.json`, runId
  `alm02c1-1798617786553-17727`) bound to QUALIFYING_HEAD `e71763ba3` /
  tree `7095116c3`: compiled C1 oracle **22 keys** vs independently spawned
  real-seam vitest witness **22 occurrence-qualified rows**; `problems: []`;
  verdict `exact_match` (all E matches, all V relations true, all required T
  present); **21/21** intended-cause controls rejected with their intended
  causes (13 predecessor + 8 C1 sensitivity controls); guard-necessity ablation
  on `duplicate_json_property` demonstrated (`withGuardDisabled` exact_match →
  `withGuardRestored` duplicate_json_property); `receiptBinding` current/final
  `receipt_bound`, foreign `foreign_receipt`; receiptDigest
  `9190d416d2e89a1c0d5a279ecdb4c775a50194de5773357ea3fd617e3b1b041e`.
  Versioned N10 mapping (applicability supersession vs N13 capability drift) and
  the 21-family predecessor mapping are frozen in the manifest
  (`ca27e162…1be8`, manifestVersion 2).

## Canonical gates — LOCAL PASS, HOST VERIFICATION UNAVAILABLE (the D2 residual)

* Tests on committed bytes `e71763ba3`: 13 files / **140 tests GREEN** — 37
  focused ACT-owned (w1 5, w2 8, w3 4, correspondence-witness 20) + 30 predecessor
  ALM-02 + 73 incumbent ALM C1/C2/C3; `updateSettings` 16/16. Scoped Biome clean
  (12 apps/vscode files + tools runner).
* Local canonical predicates on committed bytes: `bun test
  ./factory/scripts/repository-hygiene.test.ts` → **9 pass / 0 fail**,
  EXIT=0 (`w5/raw/01-repository-hygiene.log`); `bun run check-types`
  (protos → tsc --noEmit → compat → webview) → **EXIT=0**
  (`w5/raw/02-extension-typecheck.log`).
* **Host verification was requested and returned `unavailable`** for both
  children: `host:repository-hygiene:semantic_claim:693c6ef8477321991c804e96:1`
  and `host:extension-typecheck:semantic_claim:08f491814a390305712f3486:1`,
  cause "no host authority establishes semantic correctness of …". The
  verification-pack predicates are not wired to the host verifier in this
  session and the host local qualification selector
  (`CLINEMM_TWL_LOCAL_QUALIFICATION=repository-hygiene,extension-typecheck`) is
  not provisioned. Both gate children are therefore **blocked**, and
  `c1-terminal-seal` condition (gate children host-verified before root
  attestation) is not met. Local PASS is **not** host verification.

## Nearest reopen condition

Operator provisions the host local qualification selector (or another
host-supported verification-pack route) so the host itself executes and verifies
both canonical predicates on committed subject `e71763ba3`; then the gate
children can be settled, the root attestation can be made for D1, and no source
delta is needed (the committed source is unchanged).

## Seal

`SHA256SUMS` (in this evidence root, non-self-referential) lists every evidence
member plus the bound production/test/formal source files, and is verified
against BOTH the worktree and the committed Git blobs. The evidence-only
`FINAL_HEAD` commit adds only this evidence root; the qualified source subject
stays `e71763ba3bcd531f86e2d9aadd8c57526bc70c60`.

## Known limitations

* Host-verified canonical gates not obtained (D2 residual above).
* Evidence class REAL_PRODUCTION_SEAM / SYNTHETIC_INERT; no live model adoption,
  no OS start, no extension-host restart observed.
* CONTAINMENT = existing policy + observed receiver obligation only;
  NO_PACKAGING/INSTALL/PUSH; INSTALLED_ARTIFACT=UNBOUND.
* Dafny proves the model/adapter obligations only, not storage or OS safety.
