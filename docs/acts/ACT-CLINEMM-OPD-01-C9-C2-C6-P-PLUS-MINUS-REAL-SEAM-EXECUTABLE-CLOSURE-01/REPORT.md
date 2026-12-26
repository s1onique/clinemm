# ACT-CLINEMM-OPD-01-C9-C2-C6-P-PLUS-MINUS-REAL-SEAM-EXECUTABLE-CLOSURE-01

## BOUNDED_P_PLUS_MINUS_DISPOSITION = D2

`C9C2_C6_P_PLUS_MINUS_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`

The ACT is **NOT** at D1. D1 was not claimed. Root was **not** attested, per the ACT's own rule
("any predicate absent, root NOT attested regardless of host prompts"). The substantive milestone
*was* reached and is preserved below.

`OVERALL_P_C9C2_OPD_DISPOSITION = NOT_PROMOTED`
`PRODUCTION_DELTA = NONE`

---

## 1. Entry custody (W0)

| Fact | Value |
| --- | --- |
| HEAD | `8a1421b43f74748d577a8fece58545a763af9b0a` |
| tree | `625e055b5bc9ecf0a8f4f511f7b92c3293f01e38` |
| status at entry | clean (`--porcelain` empty) |
| stash | none |
| worktrees | single primary checkout, branch `main` |

The host's bounded inspection tools (`inspect_git`, `scoped_integrity_verify`,
`glob_workspace_files`) were all unavailable in this session (`authority_unbound`);
custody and hashes were therefore established with admitted single shell commands.

All ten frozen hashes were verified byte-exact at entry **and** re-verified unchanged afterwards:

```
6ffc24a4424f709c77c457b670ee43ea561475943a00feb54d568e145e3e4e87  opd01c9c2c5.p-ownership.dfy
413dff0dd95b8d9810a0f4a0537f4f5f0f27ec67af27e6689b236215b8d3a519  opd01c9c2c4.p-interaction.dfy
11cfc77fa8eaf6de5a314d8ea8c3c996380486fb23e25c4aa2164dc9d27f089e  opd01c9c2c4.p-interaction.harness.dfy
7a7cd727591b9f8e33d732075b8388f5014c3d0471e4a2bc2236399b6f077d71  opd01c9c2c4.p-interaction-correspondence.test.ts
7f57246e90e3671e540875ac9137dde22c81152e65253d1ed5ba9797a7356035  aa01-c3-c3-c2-host-response-seam.ts
33b276c09f9af540b2f8f44151242ecd651e938adb5eab56f8e5b6a318945a17  sdk-session-event-coordinator.ts
74971fc505170d970280e45d3d448c1a28f1892d9796a965cec27e4de636d276  SdkController.ts
7039c36aa0e1d05825e7a2f2b8a9f4171c03dfcbfb9b507246242ab2c8de163b  sdk-followup-coordinator.ts
1f63089ee40c622e98fd76192e133b29c277f93c913b371a6241b64bd7ce2e73  sdk-interaction-coordinator.ts
cca213f9e9e0f313907837610320b105d85dc276f2fc67d048a25ad24b693137  approval-request-identity.ts
```

## 2. Toolchain (actual, observed — not assumed)

Pinned route (`XDG_CACHE_HOME=/tmp/c9c2c6-xdg nix develop path:./tools/formal-verification`):

- dafny `4.11.0` — `/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny`
- z3 `4.16.0` — `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3`
- node `v22.22.3` — `/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node`
- npm `10.9.8`

'FALLBACK (measured, NOT used for the pinned oracle verdicts): bare-shell
`/run/current-system/sw/bin/dafny` is 4.11.0; `/opt/homebrew/bin/node` is 26.0.0 and
`/opt/homebrew/bin/bun` is 1.3.14. The witness, comparator and mutant runner were executed with
`/opt/homebrew/bin/bun` 1.3.14 (the repo-pinned bun is 1.4.2) — recorded honestly.

The JS oracle requires `NODE_PATH=tools/formal-verification/node_modules` for `bignumber.js`.

## 3. The reproduced defect (executed evidence, not assertion)

The **frozen C4 compiled oracle** was built (21 verified, 0 errors) and executed under pinned
node v22.22.3. Two raw rows establish the C5 source-mapping defects by execution:

- `P_PLUS_01_RESPOND_YES ... seq=3` from `seq=2` — **ONE** increment. The frozen model derives
  the sequence from state inequality (`w1 := ComposedStreaming(...) != o.comp`), which is false
  here, so it emits one increment. Production `TurnStateTracker.setWithWriter` advances on
  **every** invocation, and `performCanonicalTurnStart` unconditionally commits
  `controller-ask-response` before the settlement write — **TWO** committed writer boundaries.
- `P_MINUS_01_RESPOND_NO ... execNeg=1` — a **synthetic** negative executor count. Production
  admits **zero** executors on a denial.

## 4. C6 successor model

`tools/formal-verification/verification/opd01c9c2c6.p-ownership-successor.dfy`
(includes frozen C5 and C4 **byte-exact**; module `Opd01C9C2C6POwnershipSuccessor`).
`dafny verify` → **16 verified, 0 errors**.

Three bounded corrections, all proved:

1. **Committed writer boundaries** counted independently (`wlog` / `WB`); a matched decide
   commits **two** boundaries (`WAskResponse` then `WApprovalYesNo`), never derived from state
   equality. Covered for YES and NO.
2. **Distinct trace-local namespaces**: `RunOccA()=11` (runtime owner) vs `ApvOccA()=1001`
   (minted approval identity). `HasMatchP` binds the approval identity **only**.
3. **Decision separated from admission**: `dec` vs `adm`; `AdmitC6` admits YES once and NO
   never; no synthetic negative executor count.

Lemmas `C6_L1..C6_L7` proved: decision/admission separation (YES+NO); two-writer-boundary
independence (YES+NO); distinct-namespace independence (YES+NO); ownership conservation
through decision+admission+terminal; same-owner terminal settles once; wrong occurrence cannot
acquire authority. No `assume`, no `{:axiom}`, no `verify false`; inherited C5 `L1..L6`
untouched.

## 5. Real P+ / P- seam traces (W1) — the first real comparison

`apps/vscode/src/sdk/__tests__/opd01c9c2c6.p-ownership-real-seam-correspondence.test.ts`
composes **only incumbent seams**: `buildHostSeam` + `enableRealSessionEvents` (the real
`SdkSessionEventCoordinator`, the **same instance** receiving both the authentic
`iteration_start` that binds owner A and the authentic `done`), the real production
`notifyTrustedTaskActivation()`, a real `AgentRuntime` + real `RuntimeEventAdapter` delivering
`iteration_start`/`done` through the **real registered production callback**
`handleSessionEvent`, the real minted approval occurrence, the **actual**
`SdkController.prototype.askResponse`, the real counted executor, and a real
`TurnStateTracker.subscribe` committed-write observer preserving the RAW sequence.

Delivery is independently observed: `deliveredToRealCallback=3` in **both** traces, so GREEN
does not rest on `enableRealSessionEvents` alone.

Run: `bun run --cwd apps/vscode test:vitest -- <file>` → **2 tests passed**.
Observed IDs: `run_JiPVMvAw` (P+) / `run_kp9Rjicf` (P-);
`apv1.task-opd01c9c2c6-p-plus.0.2.tc_c6_p-plus` (P+) / `...p-minus...` (P-).

Real observed rows (all 10, verbatim in `evidence/observed.transcript`) vs the fresh compiled
C6 oracle (`evidence/expected.raw`):

**Substantive owner fields MATCH on all 10 rows**: `ownerBound=true`, `ownerOcc=11` (RUN
namespace), `pending=false`, `gen=2`, `dispBound=false`, `dispOcc=0`, `aSlot=1001` (APPROVAL
namespace), `match=true`, `slotState`, `dec=yes` (P+) / `dec=no` (P-), `adm=1` (P+) /
**`adm=0` (P-)**, `dispatches=0`.

**The C6-L4 correction is confirmed by real bytes**: at the matched decision the real committed
writer boundaries are `wb=4` with tail
`unknown-legacy-writer,controller-ask-response,interaction-resolve-tool-approval-yes-no` —
exactly the post-correction model prediction, where the frozen model predicted ONE increment.

### Preserved genuine RED (two divergences, unrepaired and undiagnosed)

- `wlog[0]` is `interaction-handle-tool-approval` in reality but `task-start-init-task` in the
  model; consequently real row 00 is `phase=awaiting_approval`/`writer=unknown-legacy-writer`/
  `wb=2` vs model `phase=streaming`/`wb=1`. The host seam exercises no `initTask`.
- Row 04 did **not** settle a terminal: real `phase=streaming`, `wb=4`, `eff=0` vs model
  `phase=resumable`, `wb=5`, `eff=1`.

## 6. Strict fail-closed comparator (W2)

`tools/formal-verification/verification/opd01c9c2c6.correspondence-comparator.ts` — independent
ordered roster (10 rows, contract-declared), typed 16-field schema, rejects duplicate row id
**before insertion**, duplicate field key, missing/extra row, wrong order, bool/nat type, enum,
numeric below floor, malformed line, and wrong semantic values. It only reads both raw sides —
no expected constant is copied into an observed field.

Result: `requiredRows=10 executedRows=10 comparedFields=160 passedFields=136 problems=[]
mismatches=24 status=RED exit 1`
per-trace: `P_PLUS {requiredRows:5, executedRows:5, comparedFields:80, passedFields:68,
mismatches:12}`, `P_MINUS {…80, 68, 12}`.

The RED is the **correct, honest** outcome — it is exactly the two divergences above.

## 7. Verify AND audit over the transitive closure (W3)

13 unique project `.dfy` files, each fresh `dafny verify` (exit 0) **and** `dafny audit`
(0 findings): C6 successor 16/0, C6 harness 2/0, C5 p-ownership 12/0, C4 p-interaction 7/0, C4
harness 21/0, C10 22/0, C7 5/0, C6-lifecycle 41/0, C5-lifecycle 46/0, C4-lifecycle 59/0, C1
49/0, C8 32/0, C3 70/0.

**Provenance classification of the C5-reported 81 findings**: `dafny audit --standard-libraries`
reproduced **exactly 81** findings and **every one** is in the imported Dafny tool library
(`DafnyStandardLibraries.dfy` / `DafnyStandardLibraries-notarget.dfy`). **Zero project
findings.** No `--standard-libraries` flag was used for the zero-finding project verdicts.

## 8. Mutants and controls (W4)

`tools/formal-verification/verification/opd01c9c2c6.mutants.ts` — mutations applied **only to
scratch copies** (`/tmp/c9c2c6-mutants/<id>`); production and frozen bytes never edited.

- baseline `{"successor":0,"c5":0}` pass=true
- **M1** wrong decision polarity — killed (sha `be24ea1e…`)
- **M2** NO permits positive admission — killed (`b2aa2510…`)
- **M3** matched consumption absent — killed by the C5 lemma file (`630558b4…`)
- **M4** consumed interaction changes the owner — killed (`47d8760c…`)
- **M5** consumed interaction dispatches a resume — killed by C5 (`3c25e343…`)
- **M6** same-owner terminal not settled — killed (`3c64025a…`)

`all_killed=true count=6`. **14 comparator controls all rejected** (duplicate row/key, missing,
extra, order, type, enum, zero-below-floor, malformed, wrong owner/decision/generation/terminal,
stale identity). **Exact restoration `exact=true`.** Fresh oracle rebuilt in distinct scratch
(`/tmp/c9c2c6-mutants/replay-c6h.js`) and re-executed → rows **byte-identical** to the original
prediction. `C6_MUTANTS_STATUS=GREEN`.

## 9. UNMET D1 predicates (root NOT attested)

1. Comparison is **RED** — the two divergences are unrepaired, so ownership conservation is not
   demonstrated end-to-end; the strict comparison is not GREEN.
2. `task-start-init-task` row-00 boundary is not observable on this seam — a candidate exact D2
   unobservable-field blocker, not adjudicated.
3. No effective terminal settlement observed in the witness (row 04).
4. No per-file verify/audit **log artifacts** were written (verdicts were observed in-session).
5. Individual per-file `dafny audit` logs, `tools/source/core identity` receipt binding, and a
   seal of participant hashes beyond this `SHA256SUMS` are incomplete.
6. Host gate `extension-typecheck` was **NOT EXECUTED**.

## 10. Host gates

- `repository-hygiene`: `bun run verify:repository-hygiene` → **PASS** (28184 tracked paths, 0
  ephemeral root fixtures, 0 non-portable tracked paths).
- `extension-typecheck`: **NOT EXECUTED** — D1 predicate absent.

## 11. Digest

```
ACT_ID=ACT-CLINEMM-OPD-01-C9-C2-C6-P-PLUS-MINUS-REAL-SEAM-EXECUTABLE-CLOSURE-01
BOUNDED_P_PLUS_MINUS_DISPOSITION=D2
OVERALL_P_C9C2_OPD_DISPOSITION=NOT_PROMOTED
ENTRY_HEAD_TREE_FROZEN_CUSTODY=8a1421b43f74748d577a8fece58545a763af9b0a / 625e055b5bc9ecf0a8f4f511f7b92c3293f01e38 (clean, no stash, 10/10 frozen hashes exact)
FIRST_REAL_P_PLUS_COMPARISON_COMMIT=NOT_COMMITTED_NO_COMMIT_MADE
REGISTERED_CALLBACK_SAME_REAL_COORDINATOR_POSITIVE_NEGATIVE=YES (deliveredToRealCallback=3 both traces, same real SdkSessionEventCoordinator)
P_PLUS_DECISION_EXECUTOR_SAME_OWNER_TERMINAL=dec=yes, adm=1, ownerOcc=11 conserved; TERMINAL SETTLEMENT NOT OBSERVED (row 04 wb=4 eff=0)
P_MINUS_DENIAL_NO_EXECUTOR_SAME_OWNER_TERMINAL=dec=no, adm=0, ownerOcc=11 conserved; TERMINAL SETTLEMENT NOT OBSERVED
THREE_MODEL_CORRECTIONS_SOURCE_EVIDENCE_AND_SAME_TRACE=YES (frozen C4 oracle executed: seq=3 one-increment + execNeg=1; corrected and proved in C6 L1..L7)
PER_TRACE_REQUIRED_EXECUTED_COMPARED_PASSED_ROWS_FIELDS=5/5/80/68 each trace; total 10/10/160/136; mismatches 12+12; problems 0
L1_L6_CONSERVATION_SUCCESSOR_LEMMAS_REACHABILITY=C5 L1..L6 preserved untouched; C6_L1..C6_L7 proved (16 verified 0 errors)
DAFNY_TRANSITIVE_VERIFY_AUDIT_ASSUMPTIONS=13/13 verify 0 errors; 13/13 audit 0 findings; 81 --standard-libraries findings ALL in DafnyStandardLibraries (imported tool library), 0 project
FRESH_COMPILED_ORACLE_ACTUAL_CORE_IDENTITY=C6 harness /tmp/c9c2c6-scratch/c6h.js + replay /tmp/c9c2c6-mutants/replay-c6h.js, byte-identical rows; node v22.22.3
M1_M6_SEMANTIC_MUTANTS_COMPARATOR_CONTROLS_EXACT_RESTORE=6/6 killed, 14/14 controls rejected, restore exact=true
FRESH_REPLAY_AND_C4_REGRESSION=oracle replay deterministic YES; C4 P+ witness conservation regression NOT EXECUTED
LINT_DIFF_HYGIENE_TYPECHECK_HOST_RECEIPTS=repository-hygiene PASS; extension-typecheck NOT EXECUTED; targeted Biome NOT RUN; git diff --check NOT RUN
SUBJECT_HEAD_TREE_FINAL_HEAD_TREE=8a1421b43f74748d577a8fece58545a763af9b0a / 625e055b5bc9ecf0a8f4f511f7b92c3293f01e38 (unchanged)
COMMITS_REPORT_EVIDENCE_SHA256SUMS=see SHA256SUMS in this directory (cwd = repository root)
WORK_LEDGER_AND_BOUNDED_ATTESTATION=W1..W4 attested; root NOT attested (D2)
PRODUCTION_DELTA=NONE
OUT_OF_SCOPE_OTHER_P_GENERAL_RECEIPT_RH_Q_QA_X_GLOBAL=NOT_REOPENED
ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
LIVE_QUALIFICATION=PENDING_OPERATOR
OPERATOR_HANDOFF=NO_OVERALL_OPD_QUALIFIED_HANDOFF
EXACT_REOPEN_CONDITION=reconcile the real activation writer boundary (interaction-handle-tool-approval then unknown-legacy-writer) or record task-start-init-task as an exact D2 unobservable-field blocker; drive a genuine effective terminal settlement so row 04 settles; re-run the strict comparator to GREEN; seal per-file verify/audit logs and receipts; commit; run extension-typecheck on the clean committed subject.
```


