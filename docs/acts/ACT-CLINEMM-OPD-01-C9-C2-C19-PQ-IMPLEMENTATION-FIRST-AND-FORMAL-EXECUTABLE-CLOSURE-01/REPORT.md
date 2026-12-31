# ACT-CLINEMM-OPD-01-C9-C2-C19 — Pq pending question → ordinary text answer → same-owner continuation

`PRODUCTION_DELTA=NONE`
`EXISTING_FORMAL_MODEL_DELTA=NONE`
`OTHER_P_R_H_Q_QA_X_GLOBAL_OPD=NOT_REOPENED`
`OVERALL_P_C9C2_OPD_DISPOSITION=NOT_PROMOTED`

## 1. Entry custody (W0)

Entry checkout `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`,
origin `git@github.com:s1onique/clinemm.git`, branch `main`.

| identity | value |
| --- | --- |
| ENTRY_HEAD | `0278b9f97e4575987913592e1f0a4dc0786e8944` |
| ENTRY_TREE | `ccdb90c1e2efc82cc82c31cfb140c6c30c47b5d9` |
| worktree | clean at entry |

The C18 evidence directory is preserved byte-exact (no change to any C18, C17,
C16, C15, C14 file; the only delta from ENTRY is five new qualification-only
files plus this ACT directory). Toolchain: Dafny 4.11.0, Z3 4.16.0, node
v22.22.3 inside `nix develop path:./tools/formal-verification`; approved Bun at
`~/.bun/bin/bun`.

## 2. W1 — the real Pq route (commit `da442c4ef`)

New qualification-only files (no production edit):

* `apps/vscode/src/sdk/__tests__/opd01c9c2c19.pq-question-answer-correspondence.test.ts`
  — emits the eleven mandatory checkpoints `PQ_00_INITIAL` …
  `PQ_10_SETTLED` over the REAL seam: the real `createAskQuestionTool` from the
  compiled `@cline/core`, the real `SdkController` host binding
  (`askQuestion` → `interactions.handleAskQuestion`), the real
  `SdkController.askResponse` → `performCanonicalTurnStart` prelude, the real
  `sdk-followup-coordinator` resolver branch, the real runtime `tool-finished`
  event and the real second `AgentModelRequest` consumer, then the incumbent
  terminal admission gate.
* `apps/vscode/vitest.config.opd01c9c2c19.ts` — versioned route config that
  aliases `@cline/core` to the compiled dist (not the base stub) and includes
  only the C19 witness.

Observed write chord: `controller-epoch-transition-reseed`(idle) →
`task-start-init-task`(streaming) → `interaction-handle-ask-question`
(awaiting_followup, the interactive anchor) → `controller-ask-response`
(streaming) → `interaction-resolve-ask-question`(streaming) →
`session-event-turn-complete-resumable-straggler-preserve`(awaiting_followup,
the ONE effective settlement). Generation 1→2, ownerOcc 11, askSlot 1 at
PQ_03..PQ_05 and 0 from PQ_06, askResolutions 0 at PQ_06 and 1 at PQ_07
(source-mapped `setTurnPhase` before `resolve`), approvalSlot /
approvalRequests / approvalResolutions / executorAdmissions all 0,
dispatchStart / dispatchSend 1 / 1 conserved. Normalized write counts per
checkpoint: 0/2/2/3/3/4/5/5/5/5/6.

## 3. W2 — versioned model, compiled oracle, strict comparator

* `tools/formal-verification/verification/opd01c9c2c19.pq-question-answer-successor.dfy`
  — `Pq` state machine composing the frozen C4 interaction relation and the
  C10/C12/C17 owner transition closure (no second ownership machine), a genuine
  tagged answer parameter, ghost/diagnostic quantities declared separately,
  lemmas `PQ_L1`..`PQ_L7` and reachable adverse witnesses.
* `…c19.pq-question-answer-successor.harness.dfy` — executes the model and emits
  the expected rows from the very transitions the lemmas prove.
* `…c19.pq-correspondence-comparator.ts` — strict ordered 11-row roster, 37
  typed fields per row, closed vocabularies, duplicate raw-JSON-key refusal
  (`findDuplicateJsonKey`, hardening commit `ff9873e40`) BEFORE any row
  consumption, no sorting, no tolerances.

First strict compiled comparison (commit `081e0776a`):
required/executed/compared/passed rows **11/11/11/11**, required/compared/passed
fields **407/407/407**, mismatches **0**, problems **[]**.

Raw artifacts: `evidence/w2-expected-rows.raw` (compiled oracle),
`evidence/w2-observed.raw` (real witness).

## 4. W3 — executable qualification

**W3b (fresh verify + audit, commit `b4a589110`).** The ACTUAL deduplicated
transitive include closure was derived from the C19 harness: **15 members**
(`evidence/w3b/w3b-roster.json`). Each member verified and audited separately:
30 commands, 15 verify + 15 audit, all exit 0, `allVerifySuccess=true`,
`allAuditSuccess=true`, `anyAssumptionHit=false`, audit findings empty.
Recorded finding: the C19 successor verify at the implicit 30 s per-lemma limit
returns exit 4 with two timeouts (`PQ_L4`, `PQ_L6`); it is NOT counted as
success. The accepted receipt uses the explicitly recorded
`--verification-time-limit:300` → `12 verified, 0 errors`.

**W3a (trusted invocation, commit `08264b0eb`).** Thin C19 adapter
(`evidence/c19_admission.py`) over the FROZEN C14/C17 trust anchor — the SAME
in-process `A.TrustedInvocation`/`A._MINT`, the SAME `A.Dispatcher`, the C15
strict duplicate-key refusal. `evidence/run-c19.py` mints the invocation
in-process, owns unique outside-repo scratch, stages the exact committed
closure, binds HEAD/tree, participant + executable digests, argv/cwd/exits and
the incumbent AFV loaded-module observation.

| run | subject | result |
| --- | --- | --- |
| `c19-positive-baseline` | `1e93b0718` | admitted, closure 15, **1 dispatch**, qualifyingGreen, LOADED core+agents dist |
| `c19-positive-replay` | `08264b0eb` | admitted, closure 15, **1 dispatch**, qualifyingGreen, fresh run identity |

`evidence/w3a-controls/w3a-controls-summary.json`: **24/24** admission refusal
controls pass with `totalComparatorDispatches=0` (no live token, forged seal,
missing/stub executable, wrong root, stale subject, dirty worktree, missing /
extra / changed / absent closure member, step reorder / missing / nonzero,
kind relabel, raw-identity and executable-identity mismatches, cross-run raw
pair, symlink executable, foreign-comparator argv, duplicate serialized key,
serialized "green" claim, loaded-module observation).

**W3d (commit `b4a589110`).** `evidence/w3d/w3d-controls-summary.json`: **44/44**
strict-comparator controls on the genuine raw baseline — duplicate row / field /
raw JSON key (same and different value), missing / extra / order / zero rows,
unknown field, bad type, wrong owner / generation / writer / anchor / phase,
double / missing resolution, positive approval or executor count, extra
send / queue / activation, wrong answer, wrong producer run / tool identity,
consumer mismatch, copied / missing result, duplicate settlement, wrong raw
identity with unchanged row payload — all refused BEFORE any row/field
consumption (`consumedRows=0`, `consumedFields=0` pre-comparison).

**W3c (commit `b4a589110`).** 16 mutants across PQ-M1..PQ-M7 staged on a
byte-exact clone of the 15-file closure with one intended anchor each
(`anchorOccurrences=1`, distinct `mutatedSha256`), real mutated `dafny verify`
with `--verification-time-limit:300`:

| id | verify exit | failing obligation(s) |
| --- | --- | --- |
| PQ-M1a publish-before-install | 4 | PQ_L1, PQ_L7 |
| PQ-M1b wait-counted-as-settlement | 4 | PQ_L3, PQ_L4, PQ_L6, PQ_L7 |
| PQ-M2a resolve-without-live-question | 4 | PQ_L2 |
| PQ-M2b slot-not-consumed | 4 | PQ_L2, PQ_L4, PQ_L5, PQ_L7 |
| PQ-M2c duplicate-actual-resolution | 4 | PQ_L2 |
| PQ-M3a text-answer-as-matched-approval | 4 | PQ_L2, PQ_L3, PQ_L4, PQ_L6, PQ_L7 |
| PQ-M3b executor-admitted-without-approval | 4 | PQ_L4, PQ_L7 |
| PQ-M4a consumed-answer-extra-send | 4 | PQ_L4 |
| PQ-M4b continuation-reactivates-owner | 4 | PQ_L5, PQ_L6, PQ_L7 |
| PQ-M5a prelude-write-dropped | 4 | PQ_L2, PQ_L3, PQ_L7 |
| PQ-M5b interactive-write-terminal-authority | 4 | PQ_L1, PQ_L3, PQ_L6, PQ_L7 |
| PQ-M6a outcome-before-resolution | 4 | PQ_L5 |
| PQ-M6b answer-value-corrupted | 4 | PQ_L2, PQ_L5, PQ_L7 |
| PQ-M6c consumer-accepts-any-outcome | 4 | PQ_L5, PQ_L7 |
| PQ-M7a foreign-terminal-admitted | 4 | PQ_L6, PQ_L7 |
| PQ-M7b duplicate-settlement-allowed | 4 | PQ_L6, PQ_L7 |

Baseline verify exit 0 (`12 verified, 0 errors`); 16/16 killed at proof, zero
survivors, zero parser/type/tool failures counted as kills. No compiled-mutant
kill is claimed or required where the proof already rejects the mutant; the
staged scratch was restored and the production repository was never mutated
(`evidence/w3c/w3c-mutants-summary.json`).

**W3e.** Fresh independent replay GREEN (see table above). Inherited
unfiltered combined C16 route: **3 files / 5 tests passed**. Targeted Pq
selection `sdk-interaction-coordinator.test.ts -t ask_question`: **7 passed |
49 skipped**. The five pre-existing approval/edit-tool failures of the base
configuration are `NONBLOCKING_OUT_OF_SCOPE` and were not repaired or re-run.
See `evidence/w3e-route/w3e-route-conservation.md`.

## 5. Honest classification and limitations

* Every semantic mutant kill is PROOF-level (verifier RED with named failing
  obligations). No compiled-mutant kill is claimed.
* The trusted boundary is process-local (in-process token, not cryptographic
  external attestation); serialized receipts are `HISTORICAL_INTEGRITY_ONLY`.
* The module-consumption observation is the incumbent env-gated AFV hook; the
  positive runs show LOADED for the compiled `sdk/packages/core/dist/index.js`
  and `sdk/packages/agents/dist/index.js`.
* `git diff --check` reports only "new blank line at EOF" (P2 cosmetic EOF
  residue, nonblocking). Targeted Biome lint on the two changed `apps/vscode`
  qualification files exits 0 at error level; `biome check` reports only
  warnings/infos; the comparator file has the same broken-format diagnostic
  profile as the frozen C17 comparator (class-parity, nonblocking).
* The five pre-existing approval/edit-tool failures of the base
  interaction-coordinator configuration are `NONBLOCKING_OUT_OF_SCOPE`.
* This ACT qualifies a bounded Pq qualification only. It does NOT promote the
  overall P/C9C2 OPD disposition, and no operator handoff is claimed.

## 6. Evidence map

`evidence/w2-*` raw expected/observed · `evidence/w3b/` per-file verify+audit
receipts · `evidence/w3a-positive-baseline/`, `evidence/w3e-replay/` trusted
invocation receipts · `evidence/w3a-controls/` 24/24 admission refusals ·
`evidence/w3d/` 44/44 comparator controls · `evidence/w3c/` semantic mutant
campaign · `evidence/w3e-route/` inherited route conservation ·
`evidence/c19_admission.py`, `evidence/run-c19.py` the versioned C19 adapter and
runner.

`SHA256SUMS` is the single authoritative manifest over `REPORT.md` and the
evidence tree.
