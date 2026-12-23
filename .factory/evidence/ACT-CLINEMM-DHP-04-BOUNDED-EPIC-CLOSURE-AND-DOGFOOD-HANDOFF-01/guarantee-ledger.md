# W1 — canonical closure roster and scope crosswalk

Closing subject: QUALIFYING_HEAD `5208c6b504f5a35591b5ddd28f8011d19ca9f73e` /
tree `d99e68faef2b303e974f6557470fdecd1b3e5b7e` (branch `main`).
ENTRY_HEAD `1db2bfd2a07457f64efcfe43a15d36e4e7f02a49` / tree
`e368aec49c4ba7b3b941d8c7382ed327322efd31`.

Canonical comparison population (conserved, recomputed): 109 rows / 109 unique ids,
STATIC_REVIEWED 109, unresolved 0, pending 0. Semantic relation distribution:
DIFFERENT_SEMANTICS 59, PARTIAL_OVERLAP 22, CLINEMM_ONLY 7, DSH_ONLY 7,
EQUIVALENT 3, DSH_STRONGER 2, CLINEMM_STRONGER 1, UNQUALIFIED 8.
Lineage: INHERITED_CHP 97 + DSH_FIRST_CANDIDATE 12 = 109.
Confidence: MEDIUM 105, LOW 4. Cohorts: A 9, B 18, C 22, D 24, E 16, F 20.
Raw receipt: `raw/matrix-population.json`, `raw/matrix-validator.log`.

The 8 reviewed UNQUALIFIED rows (static review only — NOT a behavioural claim, and
NOT promoted): `tool.browser`, `obs.trace`, `ux.dictation`, `ux.review`,
`cm.semantic.navigation` (ClineMM-side), `dsh.im.connector`,
`dsh.remote.exec.host`, `dsh.plugin.market` (DSH-led). A closed epic does not mean
these rows are equivalent, adopted, available or live-tested.

Source correspondence used for every unit below: `raw/source-correspondence.json`
(SHA-256 + bytes + last-touch commit for 29 load-bearing production/formal files at
QUALIFYING). Classification: **CURRENT_CORRESPONDENT** everywhere the file's latest
touching commit is the accepted DHP-03 commit (03-02-C1 `6717bd855`, 03-03-C1
`030de647a`, 03-04-C3 `227a7d89a`, 03-04-C2 `2ec9d08d4`, 03-04-C1 `c6779b47d`,
03-05 `af90de9aa`, 03-07 `959204d97`), and the incumbent files
(`session-data.ts f79295ee…`, `checkpoint-restore.ts a1aa2fa0…`,
`fork-metadata.ts b6f68e12…`, `user-run-messages.ts 6b1ec829…`) are untouched since
before their accepted subjects.

Supersessions recorded explicitly (no claim repeated beyond a successor's scope):

- **DHP-03-01** is a *historical* reproduced gap ("persisted canonical bytes survived
  reconstruction but the volatile reference did not"). It is **not** a current
  negative expectation and is not re-run as one; its witness file is retained only as
  an incumbent regression anchor.
- **DHP-03-04 C2's overlapping-writer counterexample** is historical relative to the
  **C3** acknowledgement-before-handoff correction (the C3 harness keeps the pre-C3
  `Legacy*` trace as a proved *violating* discriminator: `C3_HIST_LEGACY_GAP_A/B`,
  2 historical rows).
- **DHP-03-07's** incumbent history-cut ordinal is a *user-run ordinal convention*,
  not a durable revision-stable historical point identity.

---

## DHP-03-01 — historical recovery discriminator

- Disposition: `D1 DHP03_01_RECOVERY_DISCRIMINATOR_QUALIFIED`, decision
  `MATERIAL_GAP` (historical).
- Evidence root: `.factory/evidence/ACT-CLINEMM-DHP-03-01-DURABLE-TOOL-RESULT-RECOVERY-WITNESS-01/`
  (10/10 SUMS OK); subject `57cbaad0…` (witness fixture only); final `--` (DHP-03-01
  is the founding witness, superseded by DHP-03-02).
- Implementation status: **HISTORICAL**. Current correspondence: superseded by
  DHP-03-02/C1 (the gap is repaired there); not re-executed as a failure here.
- Reopen condition: none for this epic — any re-investigation belongs to a new ACT.

## DHP-03-02 + DHP-03-02-C1 — occurrence-bound durable reference and retention

- Dispositions: `D1 DHP03_02_REFERENCE_RECOVERY_QUALIFIED` → `D1
  DHP03_02_C1_CONSERVATION_CORRESPONDENCE_CLOSED`.
- Evidence roots: `ACT-CLINEMM-DHP-03-02-…` (21 SUMS OK),
  `ACT-CLINEMM-DHP-03-02-C1-…` (19 SUMS OK); accepted subject `a807d2bd…` (C1),
  earlier `68b40366…` (03-02).
- Implementation status: **REPAIR** (one file,
  `sdk/packages/core/src/session/services/tool-result-cache.ts`; occurrence
  `bindingId` issued at `store()`, `uriForResult` requires the queried occurrence
  identity + exactly one authoritative canonical match, `read()` serves a resident
  copy only while still authoritatively retained).
- Replayed at QUALIFYING: Dafny 4.11.0 `dafny verify` model+harness **65 verified /
  0 errors** (`raw/dafny/verify-dhp0302.log`); runner
  `dhp0302.formal-correspondence.ts` **PASS** (`VERIFIED_COUNT=65`, `ORACLE_ROWS=20`,
  `VITEST_TOTAL=6`, passed 6, failed 0, skipped 0, artifact sha
  `874f73cb…9c5a`, `raw/formal-correspondence/dhp0302*`); witnesses:
  `dhp0302c1.correspondence-boundary` 4/4 + `session-runtime-result-cache.durable-recovery.dhp0302`
  7/7 (part of the 51-test core run).
- Scope / non-claim: source-qualified reconstructed-service seam only. **No**
  OS/native restart, crash durability, arbitrary compaction, cross-session
  entitlement or producer reexecution claim.
- Bounded guarantee confirmed: exact occurrence-bound durable reference and retained
  canonical payload correspondence; the same reference and content across a
  reconstructed service, a bounded optimization cache and honest unavailable results;
  authoritative retention filters stale residency.
- Reopen conditions: a changed occurrence-identity or retention boundary; any
  stronger durability claim; a different producer invocation contract.

## DHP-03-03 + DHP-03-03-C1 — predictive context pressure (shadow-only)

- Dispositions: `D1 DHP03_03_PREDICTIVE_CONTEXT_PRESSURE_QUALIFIED` → `D1
  DHP03_03_C1_PRESSURE_LINEAGE_CORRESPONDENCE_CLOSED`.
- Evidence roots: `ACT-CLINEMM-DHP-03-03-…` (16 SUMS OK),
  `ACT-CLINEMM-DHP-03-03-C1-…` (25 SUMS OK).
- Implementation status: **ADDITIVE_SHADOW**; **SHADOW_ONLY** activation
  classification. Files: `sdk/packages/shared/src/runtime/predictive-context-pressure.ts`,
  `sdk/packages/core/src/extensions/context/compaction.ts` (seam supplies NO
  `observedReceipt` ⇒ UNJOINED, fail-closed), `sdk/packages/shared/src/index.ts`.
- Replayed at QUALIFYING: `dafny verify` model+harness **49 verified / 0 errors**
  (`raw/dafny/verify-dhp0303.log`); runner `dhp0303.formal-correspondence.ts`
  **PASS** (`VERIFIED_COUNT=49`, `ORACLE_ROWS=23`, `VITEST_TOTAL=24`, passed 24,
  failed 0, skipped 0, artifact sha `dd7ec2ca…1bdb4a`,
  `raw/formal-correspondence/dhp0303*`); witnesses:
  `compaction.dhp0303c1.provenance.probe` 4/4, `compaction.dhp0303.witness` 8/8,
  `compaction.dhp0303c1.admission.witness` 2/2.
- Bounded guarantee: additive predictive context-pressure projection with explicit
  observation provenance (`CERTIFIED_PRIOR_RECEIPT | UNJOINED_PRIOR_OBSERVATION |
  UNKNOWN`), correct current preparation scope, exact threshold arithmetic
  (`B = max(0, W − R − H)`, R = 0 at the observed seam) and independently certified
  physical submission lineage.
- Scope / non-claim: shadow-only observation; the direct estimate and the incumbent
  basis are unchanged; unjoined observations never acquire current route identity;
  **no** automatic actuation, and no exact tokenizer/accuracy/economics claim.
- Reopen conditions: any move to actuation (needs a new ACT + separate authority);
  any provider estimate calibration; any tokenizer-exactness claim.

## DHP-03-04 + DHP-03-04-C1 / C2 / C3 — durable admission, classification, acknowledgement

- Dispositions: `D1 DHP03_04_ADMISSION_SETTLEMENT_CONSERVED` → C1 `D1` → C2
  **`D2`** (overlapping-writer conservation defect reproduced; superseded by C3) →
  C3 `D1 DHP03_04_C3_ACKNOWLEDGEMENT_CONSERVATION_CLOSED`.
- Evidence roots: `ACT-CLINEMM-DHP-03-04-…` (9 SUMS OK), `…-C1-…` (13 SUMS OK),
  `…-C2-…` (15 SUMS OK), `…-C3-…` (16 SUMS OK).
- Implementation status: **REPAIR** (`apps/vscode/src/sdk/durable-job-lifecycle-store.ts`).
- Replayed at QUALIFYING:
  - C1: `dafny verify` **106 verified / 0 errors** (model 104 + harness 2 combined
    in one invocation: `raw/dafny/verify-dhp0304c1.log`); compiled oracle
    re-translated (`raw/dafny-oracle-c1-*`), artifact sha `327cb8f2…1e88` (matches
    the accepted C1 artifact), **37 rows**; oracle correspondence 15/15 +
    c1 real-seam witness 8/8.
  - C2: `dafny verify` **39 verified / 0 errors** (model 38 + harness 1:
    `raw/dafny/verify-dhp0304c2.log`); artifact sha `6e658fcd…c71e` (matches
    accepted), **13 rows**; correspondence 1/1, classification probe 2/2,
    writer-scope probe 4/4.
  - C3: `dafny verify` **47 verified / 0 errors** (`raw/dafny/verify-dhp0304c3.log`);
    artifact sha `d495c7c5…2c05f` (matches accepted), **16 rows = 14 mandatory +
    2 historical** (`C3_HIST_LEGACY_GAP_A/B` are the pre-C3 counterexample, kept as a
    proved violating discriminator); correspondence 1/1, atomic-commit conservation
    9/9.
  - Parent DHP-03-04 oracle re-translated from current source: **22 rows,
    byte-identical** to the archived parent oracle, artifact sha `6b42c527…80b2`;
    parent oracle correspondence 6/6.
  - Parent durable-admission witness 7/7 and probe 1/1 also green.
- Bounded guarantee: bounded independent admission/terminal/settlement facts, the
  actual committed-reader boundary (independent `readFileSync` of the committed
  `globalState.json`), complete retained identity and Elm authority separation;
  C2 decoder classification repaired; the C2 overlapping-writer counterexample
  superseded by the C3 acknowledgement-before-handoff correction for the incumbent
  single serialized writer.
- Scope / non-claim: recorded facts confer **no** new execution authority; no
  automatic replay; no native durability. Retained, acknowledged facts are conserved
  within the witnessed writer scope only — advisory writes (`persistSafely()`),
  external writers, unknown commit outcomes and OS crash consistency are **not**
  generalized.
- Reopen conditions: routing advisory writes through the exclusive section;
  external/simultaneous writer interleavings; a stronger durability boundary; a
  different retention contract.

## DHP-03-05 — session-artifact version boundary

- Disposition: `D1 DHP03_05_VERSION_BOUNDARY_SOURCE_QUALIFIED_NO_LEGACY_TRANSITION`.
- Evidence root: `ACT-CLINEMM-DHP-03-05-…` (14 SUMS OK).
- Implementation status: **REPAIR** (`sdk/packages/core/src/services/session-data.ts`,
  `sdk/packages/core/src/session/stores/session-manifest-store.ts`,
  `sdk/packages/core/src/runtime/host/runtime-host-support.ts`).
- Replayed at QUALIFYING: `dafny verify` model+harness **39 verified / 0 errors**
  (`raw/dafny/verify-dhp0305.log`); runner `dhp0305.formal-correspondence.ts`
  **PASS** (`VERIFIED_COUNT=39`, `ORACLE_ROWS=21`, `VITEST_TOTAL=6`, passed 6,
  failed 0, skipped 0, artifact sha `cbbeaf81…d273b`,
  `raw/formal-correspondence/dhp0305*`); witness
  `dhp0305.version-boundary.witness` 7/7; incumbent regressions `session-data` 10/10,
  `runtime-host-support` 1/1, `history` 14/14.
- Bounded guarantee: version-1 messages decoder plus the supported bare-array legacy
  interpretation; unsupported/malformed data refused; the read path does not rewrite.
- Scope / non-claim: `VERSION_BOUNDARY_SOURCE_QUALIFIED_NO_LEGACY_TRANSITION` — **no**
  invented historical migration chain and no artifact-format rollout claim.
- Reopen conditions: any real legacy migration requirement or new artifact version.

## DHP-03-06 — subagent delegation-depth policy (DEFERRED, D2)

- Disposition: **`D2 DHP03_06_PARTIAL_OR_DEFERRED`**, branch
  `DEFER_UNESTABLISHED_RESTRICTION`; subject `5ce9e3bb…` (unchanged), bounded
  production change **NONE**.
- Evidence root: `ACT-CLINEMM-DHP-03-06-…` (6 SUMS OK).
- Implementation status: **DEFERRED**. Current correspondence: **NOT APPLICABLE** to
  the delivered scope — there is **NO_MODEL / NO_PROOFS** and no claimed safeguard;
  no limit was implemented or proven in this ACT either.
- Missing prerequisite (verbatim from the D2 record): no persisted delegation-depth
  field, no owner, no numeric domain, no compatible metadata contract, no depth
  enforcement decision boundary in the spawn/team/delegated seams.
- Reopen condition: a separately approved policy that establishes a persisted depth
  field with an owner, an effective max-depth cap and its arithmetic convention, a
  compatible metadata/persistence contract, and a decision boundary where the cap is
  enforced — only then can a successor ACT qualify it.

## DHP-03-07 — existing history cut (read-only projection)

- Disposition: `D1 DHP03_07_EXISTING_HISTORY_CUT_SOURCE_QUALIFIED`.
- Evidence root: `ACT-CLINEMM-DHP-03-07-…` (14 SUMS OK); subject `959204d97`
  (entered via the pull at QUALIFYING; ABSENT at ENTRY — recorded, not hidden).
- Implementation status: **INCUMBENT_REUSE** with **no product delta**
  (`READ_ONLY_PROJECTION`). Load-bearing anchors: `sdk/packages/core/src/session/checkpoint-restore.ts`,
  `sdk/packages/core/src/session/fork-metadata.ts`,
  `sdk/packages/core/src/session/user-run-messages.ts`.
- Replayed at QUALIFYING: `dafny verify` model+harness **80 verified / 0 errors**
  (`raw/dafny/verify-dhp0307.log`); runner `dhp0307.formal-correspondence.ts`
  **PASS** (`VERIFIED_COUNT=80`, `ORACLE_ROWS=12`, `VITEST_TOTAL=7`, passed 7,
  failed 0, skipped 0, artifact sha `7ac57b20…22a4`,
  `raw/formal-correspondence/dhp0307*`); witness
  `dhp0307.history-cut.witness` 19/19.
- Bounded guarantee: existing historical-cut helpers give an exact ordered history
  projection, the user-run ordinal convention, truthful refusal and an immutable
  source.
- Scope / non-claim: **READ_ONLY_PROJECTION** — no durable revision-stable point
  identity beyond the observed source (the ordinal is a convention, not a durable
  id), no non-actuating artifact publication/readback, no active fork functionality.
- Reopen conditions: any durable point identity requirement, any artifact
  publication/readback, any active fork feature.

## W2C — executed suites and baseline diagnostics at QUALIFYING

| Suite class | Files | Tests | Result | Receipt |
| --- | --- | --- | --- | --- |
| Core DHP witnesses | 7 | 51 | 51 passed | `raw/witness-core-dhp-witnesses.json` |
| vscode DHP oracle-correspondence + witnesses | 10 | 54 | 54 passed | `raw/witness-vscode-oracle-correspondence.json`, `raw/witness-vscode-parent-oracle-correspondence.json` |
| Incumbent core regressions | 13 | 224 | 222 passed, **2 failed** | `raw/incumbent-core-regressions.json` |

The 2 failures are `checkpoint-restore.test.ts` →
`applyCheckpointToWorktree fully rewinds a snapshot checkpoint…` and
`applyCheckpointToWorktree keeps .gitignored files…`. They are **the same two
failures disclosed as the pre-existing environmental baseline by DHP-03-07**
(`.factory/evidence/ACT-CLINEMM-DHP-03-07-…/raw/incumbent-regression-vitest.json`,
same test names, same file). No ACT-attributable new diagnostic.

Earlier disclosed baselines checked and **not** applicable to this ACT's selected
gate: C3 HOTS failures (baseline-relative incumbent suite, not part of the delivered
DHP invariant set run here) and earlier core typecheck diagnostics (the mandatory
typecheck gate here is the extension typecheck, which is clean 0 diagnostics).

## Mandatory gates at QUALIFYING

| Gate | Command | Result | Receipt |
| --- | --- | --- | --- |
| Repository hygiene | `bun run verify:repository-hygiene` | PASS, exit 0 | `raw/gate-repository-hygiene.log` |
| Extension typecheck | `bunx tsc --noEmit` (apps/vscode) | exit 0, 0 diagnostics | `raw/gate-extension-typecheck.log` |

No gate was waived, bypassed or disabled. No full rebuild was performed (the
required source qualification is narrower: the delivered seams are TS/Dafny files
typechecked and verified directly).


