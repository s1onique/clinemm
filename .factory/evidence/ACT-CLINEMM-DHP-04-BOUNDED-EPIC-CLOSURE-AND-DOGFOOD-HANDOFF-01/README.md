# ACT-CLINEMM-DHP-04 — bounded DHP epic closure and dogfood handoff

Terminal disposition candidate: **D1 DHP04_BOUNDED_EPIC_SOURCE_CLOSED_DOGFOOD_HANDOFF_READY**
(evidence-only; **production delta: NONE**).

Purpose: close the delivered DHP scope on one coherent current subject and give the
operator an honest, read-only inventory of what is source-qualified today, what is
historical, what is shadow-only, what is deferred, and what remains unobserved.
DHP-03-06 stays D2 and is explicitly outside the delivered guarantees.

## W0 — custody

| Item | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| ENTRY_HEAD / TREE | `1db2bfd2a07457f64efcfe43a15d36e4e7f02a49` / `e368aec49c4ba7b3b941d8c7382ed327322efd31` |
| QUALIFYING_HEAD / TREE | `5208c6b504f5a35591b5ddd28f8011d19ca9f73e` / `d99e68faef2b303e974f6557470fdecd1b3e5b7e` |
| Branch | `main` |
| Tracked/staged dirt | none (`git status --porcelain --untracked-files=no` empty) |
| Active Git mutation | none |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` preserved, untouched |
| Foreign worktrees | 4 prunable detached worktrees under `/private/tmp` untouched, not adopted |
| Raw receipt | `raw/w0-custody.txt` |

**Custody observation (recorded, not hidden).** During this session an *external*
`git pull` fast-forwarded `main` from ENTRY (`1db2bfd2a`, reflog
`2026-12-23 18:41:16 +0300`) to QUALIFYING (`5208c6b50`, reflog
`2026-12-23 23:12:04 +0300`, `pull: Fast-forward`). This ACT performed no fetch,
switch, merge, checkout or stash mutation; ENTRY is an ancestor of QUALIFYING.

Delta `ENTRY..QUALIFYING` (87 files): it touches **none** of the delivered DHP-03
load-bearing production files, none of the DHP formal models/harnesses/runners, and
no comparison-pin or matrix file. It adds unrelated AA-05-21-C3 / AA-05-22 /
EDITOR-WRITE-SCOPE-AUTHORITY-01 work, changes
`apps/vscode/src/sdk/dogfood-feature-profile.ts` (repository-inspection
EXPLICIT_OPT_IN → DOGFOOD_DEFAULT_ON_QUALIFIED — unrelated to every DHP
capability), and **adds the DHP-03-07 formal subject** (model, harness, runner,
`dhp0307.history-cut.witness.test.ts`, `dhp0307.formal-correspondence.test.ts`),
which was **ABSENT at ENTRY_HEAD** (introduced by commit `959204d97` that entered
via the pull). The closure subject is therefore QUALIFYING, not ENTRY.

Frozen matrix custody (conserved, verified):

| Item | Value |
| --- | --- |
| Canonical snapshot | `factory/inventories/harness-parity/dsh/semantic.dsh02c6.json` |
| SHA-256 | `88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a` |
| Git blob | `2fdb981aacb805f9c90e07da4072096baf6818fb` |
| Population | **109 rows / 109 unique ids** (109 STATIC_REVIEWED, 0 unresolved, 0 pending) |
| Validator | `ok=true rows 109 reviewed 109 unresolved 0 pending 0 failures []` (`raw/matrix-validator.log`) |
| Rendered C6 projections | csv `938b44d7…f362`, md `59d99111…b753d` — match the accepted C6 receipts |
| Frozen pins | DSH `9e7a0955…120b` / tree `50ec9a28…f14d` (PREVIEW_PINNED); ClineMM `f53b976a…efa2` / tree `106c808d…909b` |
| Raw receipt | `raw/matrix-population.json` |

Predecessor evidence conservation (`sha256sum -c SHA256SUMS`, 0 non-OK in every root):
DHP-01 11, DHP-02 10, DHP-02-C1 12, C2 13, C3 12, C4 13, C5 13, C6 16, HAR-01 15,
DHP-03-01 10, 03-02 21, 03-02-C1 19, 03-03 16, 03-03-C1 25, 03-04 9, 03-04-C1 13,
03-04-C2 15, 03-04-C3 16, 03-05 14, 03-06 6, 03-07 14. Nothing rewritten or
re-promoted; no pin advanced.

Toolchain actually present: **Dafny 4.11.0** (`/run/current-system/sw/bin/dafny`),
**bun 1.4.4**, vitest 4.1.10. No install, no network.

## W1/W2 — what was re-established on the qualifying subject

Full roster and evidence map: `guarantee-ledger.md`; machine record:
`qualification.json` / `subjects.json`.

| Closure unit | Implementation status | Current correspondence |
| --- | --- | --- |
| DHP-03-01 | HISTORICAL | historical counterexample only; not re-run as a current expectation |
| DHP-03-02 + C1 | REPAIR | CURRENT_CORRESPONDENT — 65 verified/0 errors, 20-row oracle, 6/6 correspondence, 4+7 witness tests |
| DHP-03-03 + C1 | ADDITIVE_SHADOW | CURRENT_CORRESPONDENT — 49 verified/0 errors, 23-row oracle, 24/24 correspondence, 4+8+2 witness tests |
| DHP-03-04 + C1 | REPAIR | CURRENT_CORRESPONDENT — 106 verified/0 errors, 37-row oracle, 15+8 tests |
| DHP-03-04 C2 | REPAIR | CURRENT_CORRESPONDENT — 39 verified/0 errors, 13-row oracle, 2+4+1 tests |
| DHP-03-04 C3 | REPAIR | CURRENT_CORRESPONDENT — 47 verified/0 errors, 16 rows (14 mandatory + 2 historical), 9+1 tests |
| DHP-03-05 | REPAIR | CURRENT_CORRESPONDENT — 39 verified/0 errors, 21-row oracle, 6/6 correspondence, 7 witness tests |
| DHP-03-06 | DEFERRED (D2) | outside delivered scope — NO_MODEL / NO_PROOFS |
| DHP-03-07 | INCUMBENT_REUSE (READ_ONLY_PROJECTION) | CURRENT_CORRESPONDENT — 80 verified/0 errors, 12-row oracle, 7/7 correspondence, 19 witness tests |

Every Dafny verification in this ACT ran on QUALIFYING with zero errors, no `assume`,
no axiom, no `{:verify false}`, no `extern`, no `expect` (runner no-bypass scan
passed for 0302/0303/0305/0307; proof-audit scans recorded in the predecessors for
0304 C1/C2/C3).

Executed witnesses at QUALIFYING: core 7 files / **51 passed**; vscode DHP suite
**54 passed** across 10 files (the parent `dhp0304.oracle-correspondence` file needs
`DHP0304_ORACLE_PATH`; re-run with the freshly compiled parent oracle: 6/6).
Incumbent core regressions: 13 files, 224 tests, 222 passed, **2 failed** —
`checkpoint-restore.test.ts` `applyCheckpointToWorktree` snapshot cases, **identical
to the baseline disclosed by DHP-03-07** (environmental, pre-existing).

Mandatory gates at QUALIFYING: `verify:repository-hygiene` **PASS** (exit 0);
extension typecheck `bunx tsc --noEmit` (apps/vscode) **exit 0, 0 diagnostics**.

## W3 — handoff and residuals

`dogfood-handoff.md` (read-only classification, no activation steps) and
`deferred-backlog.md` (deferred candidates with prerequisites). HANDOFF_READY means
only that the source-qualified scope and operator boundaries are accurately recorded
— it does **not** mean installed, activated, live-qualified, packaged or released.

Explicit non-claims: no OS/native restart or crash durability, no arbitrary
compaction, no cross-session entitlement or producer reexecution, no tokenizer
accuracy / cost claim, no automatic actuation or replay, no external simultaneous
writer or OS crash consistency, no invented legacy migration chain, no
delegation-depth limit, no active fork publication, no provider calibration, no
whole-system theorem, no "total proofs" aggregate (rosters overlap).

## Non-actions

No new feature, no production source / proof model / harness / test / predecessor
change; no activation or default change; no authority expansion; no automatic
replay; no live agent/tool execution; no DSH runtime; no network; no provider; no
push, release or VSIX packaging.
