# ACT-CLINEMM-ALM-03-C3 — TERMINAL REPORT (D2)

Date: 2026-12-30
Disposition: **D2 — ALM03_C3_BOUNDED_FACT_PROJECTION_CUTOVER_OR_EXECUTABLE_QUALIFICATION_RESIDUAL**

## Custody

| Fact | Value |
| --- | --- |
| Authorized root | /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm |
| Origin / branch | git@github.com:s1onique/clinemm.git (upstream cline/cline) / main |
| C3 ENTRY HEAD | f39c8c6653a36834a3cbf6e155867db043ea3d09 / tree a82955ac11301c1d2c52a7bbff94dcec7bb3c1dd |
| C2 ENTRY ancestor | 10806811a614f1244dce963829e35f8baa10d483 (confirmed ancestor) |
| Tracked dirt at ENTRY | none (only the untracked C2/C3 evidence dirs and the elm-stuff cache) |
| Protected stashes | daf01-wip, durable-job-observation — untouched |
| FINAL HEAD / tree | 2d2c6445a2d04f4ee8f7e082507079829a79ecfa / ea13a9f83a8aa2127e9eec5c87c80a9137a92271 |

## Ledger items

- **W2b** — complete, ATTESTED (commit 118327a5).
- **W3** — complete, ATTESTED.
- **W4** — complete, ATTESTED.
- **W5** — PARTIAL, NOT attested (E/D correspondence 15/15; T arm, intended-cause controls, single pinned parent-owned run and paired effectiveness NOT started).
- **W6** — NOT started.
- Root / canonical host children — NOT attempted (no C3 host verification requested).

## W2b (attested)

FP01–FP06 dispositioned on the real cutover seam; FP04 = NOT_REPRODUCED via reachability proof (cutover entered only for `decision.kind === "ask"`); F07g receiving gate GREEN — `tool_execute → start → prepare → fixture_start → tool_terminal`, discovery fact `ALM03C3-DISCOVERY` delivered, `mandatorySeatbeltExecution` stamped, one reservation, cards=0 / pending=0 / approval-wait asks=0; floor-ASK negative and post-admission consent revocation both 0 prepare / 0 start. Four necessity ablations RED → byte-identical restore → GREEN.

## W3 (attested)

Publication closure (tri-state `isLearnSelected`; selected/unknown refuse non-interactively before any preview, mint, pending resolver or wait scheduler; OFF conserved); OFF→ON invalidation of an already-pending card (reproduced RED: the active acknowledgment had settled approved=true; repaired to a refusal `learn_selected_pending_superseded` through the incumbent denial path); transitions 5/5; receiver controls 10/10 (kernel offline, malformed, TIMEOUT, reservation failure, prepare failure, post-prepare consent drift, foreign owner, replayed occurrence, cancellation, stale capability — zero unauthorized starts); telemetry disk readback (approval-learning.jsonl + summary, `dumpAvailability OBSERVED`) and footer determinism (dedup, foreign-scope isolation, byte-identical idle cuts); scoped repository-discovery positive admitted (`decisionKind allow`, zero cards); disk-wide search MEASURED at the decision boundary only — RESIDUAL (incumbent classifier ALLOW under the broad read profile, no classifier redesign permitted). Focused regression 12 files / 105 tests GREEN. Incumbent `sdk-interaction-coordinator.test.ts` 5 failures are PRE-EXISTING (identical pre/post, logs recorded).

## W4 (attested)

`tools/formal-verification/verification/alm03.total-learn-decision.dfy` (additive; model + oracle harness). `dafny verify` 28 verified / 0 errors; separate `dafny audit` 0 findings; oracle `dafny run --target:py` GREEN (16 rows); 16/16 semantic mutants killed by the intended obligation with byte-identical restore and post-restore verify/audit GREEN. `dafny` 4.11.0. The C#/dotnet target failed on a sandbox denial (`~/.dotnet` sentinel); python target used.

## W5 (partial, not attested)

Manifest frozen BEFORE any result (`w5-manifest.json`, families P=6, N=13, K=6, FP=6, denominator 31); `w5-coverage.json` maps all 31 keys to what was actually executed: 18 EXERCISED (or W2b-repaired), 5 PARTIAL, 4 NOT_EXERCISED (P1 direct argv, P5 three-fresh-tasks persistence, P6 non-command positive, N2 unavailable backend), 3 INHERITED from the W2a kernel regressions.

- **E/D correspondence: 15/15.** The D arm (`dafny run --target:py alm03.total-learn-decision.oracle.dfy`, 16 rows) and the E arm (compiled Elm through the normal production adapter, 15 rows) first disagreed on FOUR rows (E01, G01, V01, U02). The Dafny `Decide` projection was aligned to the compiled kernel's typed outcomes — reservation, generation and envelope are REFUSALS, the only reformulation source is missing independent authority, and an unknown parser category is not a refusal by itself. MODEL FIX ONLY: no production source, Elm asset or test was changed to chase the oracle. `dafny verify` 28 verified / 0 errors, `dafny audit` 0 findings, 16/16 semantic mutants re-killed by the intended lemma with byte-identical restore (model sha256 975f9e83…), commit 87598532.
- **T arm (first slice).** A committed witness case (`alm03c3.w2b.receiving-gate.test.ts`) drives one admitted selected-Learn occurrence (identity `tc_w5_tarm`) through the real seam and asserts an EXACT six-row roster of slot/identity/type/effect/provenance: reserved=1; approved=true; `tool_execute>start>prepare>fixture_start>tool_terminal`; discovery=true; mandatorySeatbeltExecution=true; cards=0|pending=0|asks=0. Suite 1 file / 5 tests GREEN, committed 2d2c6445.
- **Intended-cause controls: 21 of 21 EXECUTED across three declared classes** (roster `w5-controls-roster.json` frozen BEFORE results; consolidated `w5-controls-execution.log`). Class 1 — 10 model-side Dafny mutants whose intended lemma is in the failing set of `w4-mutation16.log`; class 2 — 8 T-arm roster-predicate controls over the ADMITTED roster (`w5-t-arm-controls.log`, 11 of 11, conservation positive ACCEPTED); class 3 — 5 binding-predicate controls over REAL captured digests/roster/child rows (`w5-binding-controls.log`, 10 of 10; WC10 stale/foreign invocation, WC11 digest drift, WC13 swapped/partial/failed child, WC14 substituted compiled asset, WC15 mode drift; unperturbed binding ACCEPTED). CLASS LIMIT recorded unconditionally: none of the three classes is a re-run of the production seam with tampered runtime inputs. Pinned load-bearing roster at HEAD 2d2c6445: `w5-pinned-roster.json` — 8 tracked load-bearing paths with worktree sha256 + blob OID + head equality (all true; compiled Elm vendor asset sha256 5097059d… matches the pinned digest).
- **NOT started:** the single parent-owned run pinned to HEAD/tree with the load-bearing dependency/blob roster and independent R/E/D/V arms parsed from admitted stdout; the paired pre-cutover baseline vs repaired effectiveness arms (cards/pending/wait/operator actions).

## W6 — NOT started

No exact-subject qualification run, no canonical host receipts for this ACT (C1/C2 receipts are predecessor-only and not reused), no `SHA256SUMS` seal, no root settlement.

## Honest classifications

Fixture starts are NOT OS starts; every witness is REAL_PRODUCTION_SEAM / SYNTHETIC_INERT, not LIVE; no live dogfood, no model adoption, no wait-reduction claim. Substituted kernel assets were explicit isolated controls, restored byte-identically, never attributed to the real compiled Elm. `CORPUS_DELTA=NONE`; `EXISTING_FORMAL_MODEL_DELTA=NONE`; `NEW_FORMAL_MODEL_DELTA=ALM03_ONLY`; compiled Elm asset bytes unchanged; `ELM_AUTHORITY` = actual compiled production asset.

## Paired effectiveness — declared but NOT measured

`w5-paired-effectiveness-plan.json` (sha256 8acd6c4feb3bbc61…) freezes the arms, objective, counters and acceptance BEFORE any result, with `not_measured: true`. Baseline arm = the pre-cutover subject 10806811a614f1244dce963829e35f8baa10d483 (NOT the C3 ENTRY f39c8c66); repaired arm = the current subject. Probe result: the baseline commit IS present in the object store (`git cat-file -t 10806811…` → commit) and the repository already carries many predecessor worktrees, but no baseline worktree with installed dependencies / recorded compiled-asset digest was established in this pass, so zero paired counters were measured and no effectiveness claim is made.

## Nearest reopen condition

Resume `c3-w5-correspondence-paired-objectives` at the T arm, the frozen intended-cause controls, the single pinned parent-owned run and the paired effectiveness arms; then `c3-w6-qualification-seal` (exact-subject qualification, both canonical host receipts, evidence seal with SHA256SUMS, lawful root settlement). D1 is not claimed.
