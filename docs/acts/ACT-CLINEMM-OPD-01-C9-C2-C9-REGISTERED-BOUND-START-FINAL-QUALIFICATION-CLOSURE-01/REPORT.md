# ACT-CLINEMM-OPD-01-C9-C2-C9-REGISTERED-BOUND-START-FINAL-QUALIFICATION-CLOSURE-01

## BOUNDED_B1_B2_DISPOSITION = D1

`C9C2_C9_REGISTERED_TRANSPORT_AND_BOUND_START_FORMAL_EXECUTABLE_SOURCE_QUALIFIED`

`OVERALL_P_PLUS_MINUS_C9C2_OPD_DISPOSITION = NOT_PROMOTED` (unchanged; D1 does not
promote the overall P+/P−/C9-C2/OPD disposition)
`PRODUCTION_DELTA = NONE` · `B3_B4 = DEFERRED` · `OTHER_P_RH_Q_QA_X_GLOBAL = NOT_REOPENED`
`ARTIFACT_QUALIFICATION = NOT_EXECUTED_OPERATOR_OWNED` · `LIVE_QUALIFICATION = PENDING_OPERATOR`
`OPERATOR_HANDOFF = NO_OVERALL_OPD_QUALIFIED_HANDOFF`

---

## 1. Entry custody (W0)

| Fact | Value |
| --- | --- |
| HEAD | `03b9dd466c0c8a29c58c808636df0a007ed20fd6` |
| tree | `a608fc55b4e5f28d1ed261747ea07b8fda4dcd12` |
| status at entry | clean (`--porcelain` empty) |
| stash / worktrees | none / single primary checkout, branch `main` |
| frozen anchors | **4/4 byte-exact** (C8 model `0bd4f920…`, C8 harness `4743a6c3…`, C8 witness `34dacc58…`, `tools/formal-verification/package.json` `bc4941ed…`) |

The host's bounded inspection tools (`inspect_git`, `scoped_integrity_verify`,
`glob_workspace_files`) were unavailable in this session (refused
`authority_unbound`), exactly as C6/C8 recorded; custody and hashes were
therefore established with admitted single shell commands, recorded honestly.

## 2. Pinned toolchain and the bignumber.js remedy (actual, observed)

`XDG_CACHE_HOME=/tmp/nix-cache-opd01c9c2c9 nix develop path:./tools/formal-verification`:

- dafny `4.11.0` — `/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny`
- z3 `4.16.0` — `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3`
- node `v22.22.3` — `/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node`
- npm `10.9.8`

Pinned dependency resolution (actual output):

```
$ nix develop path:./tools/formal-verification --command env NODE_PATH=<REPO>/tools/formal-verification/node_modules \
    node -p "require.resolve('bignumber.js')"
/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review/tools/formal-verification/node_modules/bignumber.js/bignumber.js
$ ... node -p "require('bignumber.js/package.json').version + ' ' + ...name"
9.3.1 bignumber.js
```

No installation, no dependency change, no toolchain substitution, no hook
bypass. The witness/comparator/mutant runners used `/opt/homebrew/bin/bun`
1.3.14 and `/usr/bin/python3` (measured, recorded honestly; the repo-pinned bun
is 1.4.2 and was not available in the approved executable PATH).

## 3. W0 — the frozen C8 oracle and the ACTUAL mismatch (executed)

Frozen C8 harness built in a unique empty outside-repo scratch
(`/tmp/opd01c9c2c9-w0a.aJzsC9/c8h`, `dafny build --target:js`, 3 verified 0
errors; JS sha256 `df7f9012e4304000d53985ed1af1784204e8a8d71954f175c3ae2f5b96b4ec80`,
194 747 bytes) and EXECUTED under pinned node v22.22.3:

- 8 expected rows emitted: `C8_POS_00..03` and `C8_NC_00..03`, of which
  **`C8_NC_03_UNREACHED` duplicates `C8_NC_02_EMITTED_NO_DELIVERY`**;
- frozen C8 witness executed on the same admissible subject → **2 tests passed**
  but emitted only **2** row records (`C8_00_BOUND_START_BEFORE_APPROVAL`,
  `C8_NC_00_DISABLED_DELIVERY`) plus diagnostics.

Actual mismatch (established by execution; a witness PASS is NOT correspondence):
roster 8 vs 2; vocabulary `ownerIsA`/`dispBound` vs modeled `ownerOcc`/`dispOcc`;
raw tracker `seq=4` compared to modeled `seqn=2`; no `phase`, `status`,
registration or listener observables; positive diagnostics reported
`registeredListeners=2, emittedStart=1, invocationsStart=2 (fan-out=2)` while the
frozen model increments `delivered` by 1.

## 4. W1 — the C9 versioned successor and the two P1 corrections

New qualification-only sources (production untouched; C8 bytes untouched):

| File | Role |
| --- | --- |
| `tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.dfy` | thin successor over the frozen C8 model (includes C8 byte-exact); **17 verified 0 errors**; lemmas `C9_L0..C9_L7` |
| `tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.harness.dfy` | executes the verified transitions; emits the frozen 8-row ordered roster |
| `apps/vscode/src/sdk/__tests__/opd01c9c2c9.registered-bound-start-capture.test.ts` | real C8 seam (real `Controller.initTask`, real `SdkSessionLifecycle` subscription, real coordinator callback, real approval mint, real tracker observer) + read-only projection; **3 tests pass** |
| `tools/formal-verification/verification/opd01c9c2c9.correspondence-comparator.ts` | strict fail-closed comparator (independent roster/schema/order, closed enums, per-row floors, raw identity/bijection validation) |

**P1a roster/schema.** Ordered roster frozen before final execution: 4 positive
snapshots (`PRE_ACTIVATION`, `ACTIVATED_STREAMING`, `BOUND_ROW00_PRE_APPROVAL`,
`APPROVAL_MINTED_AFTER_RELEASE`) + 3 negative snapshots (`PRE_ACTIVATION`,
`ACTIVATED_STREAMING`, `EMITTED_NO_DELIVERY`) + 1 explicit
`C9_NC_03_APPROVAL_BOUNDARY_NOT_REACHED|status=NOT_REACHED` status discriminator
derived from the executed/observed state (never a fabricated duplicate
snapshot). The snapshot schema carries `status, ownerBound, ownerOcc, pending,
gen, dispOcc, phase, writer, normWrites, wlog, registered, listenersTotal,
authorityListeners, emitted, fanoutInvocations, authorityDeliveries,
approvalSlot, approvalWriters, executor`. The projection is a declared
bijection (trace's own occurrence → `11`, trace's own minted approval → `1001`,
anything else → sentinel `999` which the comparator rejects) re-validated
against the preserved RAW identity block; raw tracker `seq` is preserved in the
raw witness output and is never numerically equated to the modeled write count.
Observed production facts that shaped the model (from real execution, not
assumption): the tracker's pre-write writer is the legacy alias
`unknown-legacy-writer`; the activation route installs the session-host
subscription (`listenersTotal=2`); the committed write log is
`controller-epoch-transition-reseed, task-start-init-task` at activation and
`…, interaction-handle-tool-approval, unknown-legacy-writer` at the mint.

**P1b callback cardinality.** The two registered listeners were identified from
their actual registration source (the task-state shadow-wiring wrapper and the
session-host metadata-cache listener). Neither source names
`handleSessionEvent`, so static text matching was **rejected by execution** and
the authority role is attributed by the ACTUAL entry into the production
`SdkSessionEventCoordinator.handleSessionEvent` **inside the fan-out turn**:
`listenersTotal=2, emitted=1, fanoutInvocations=2, authorityDeliveries=1,
authorityListeners=1` (cross-check `coordinatorAuthorityEntries=1`), negative
control `registeredListeners=0, emitted=1, fanoutInvocations=0,
authorityDeliveries=0, authorityListeners=0`. The witness proves the mapping by
controls: a decoy non-authority listener is invoked (fan-out 1) with zero
authority deliveries, and a direct `handleSessionEvent` injection outside any
fan-out is **not** a transport delivery. Delivery is never inferred from the
owner bind.

**Strict comparison (executed on the committed source subject):**
`requiredRows=8 executedRows=8 comparedFields=134 passedFields=134 problems=[]
mismatches=0 status=GREEN` (POSITIVE 4/4 rows, 76/76 fields; NEGATIVE 4/4 rows,
58/58 fields).

## 5. W2 — fresh verification, audit, semantic mutants, controls, replay

Runner: `evidence/run-c9-verify-audit.sh`, `run-c9-mutants.sh`,
`run-c9-controls.py`, `run-c9-replay.sh`.

**Verify (fresh, per-file, complete transitive project closure).**
`evidence/verify-audit.per-file.log` — **14/14 `VERIFY_EXIT 0`**. Representative
counts: C9 successor `17 verified, 0 errors`; C9 harness `2 verified, 0 errors`;
C8 harness `3 verified, 0 errors`; full-closure aggregate
`70 verified, 0 errors`.

**Audit (fresh, per-file, same closure).** `evidence/audit.per-file.log` —
**14/14 `AUDIT_EXIT 0`**, `0 findings` per file; no `assume`, no `{:axiom}`,
no `verify false` in the project closure. Imported standard-library findings are
classified separately with their provenance and are not project findings; there
are **no unexplained project assumptions**.

**Semantic mutants (isolated outside-repo scratch, production untouched).**
`evidence/mutants.log` — **M1–M9 all killed** (each mutated copy fails
verification, exit 4, 2–6 errors, target property named in the log). Four
mutants additionally produce a *valid compiled* RED mismatch at their intended
discriminator: M3 (NC `ownerBound/ownerOcc/pending/gen`), M7
(`fanoutInvocations` 1 vs 2), M8 (`authorityDeliveries` 2 vs 1), M9 (approval
before bound-start). An unmutated baseline copy in the same scratch verifies
`17 verified` and compares strict GREEN — so the failures are the mutation, not
the harness. Mutation hashes and the applied deltas are recorded per mutant. No
generic nonzero exit, syntax error or timeout is counted as a kill.

**Comparator controls (from the actual strict-GREEN baseline).**
`evidence/controls.log` — **17 controls**: `C00` valid baseline accepted;
`C01..C16` each rejected at its intended discriminator (wrong owner / gen /
delivery / role / writer / approval order, duplicate row, duplicate key,
missing row, extra row, order swap, wrong type, wrong enum, sub-floor count,
malformed record, aliased identity). Each control records the exact rejected
discriminator; none is accepted.

**Fresh replay (regenerated, not reused).** `evidence/replay.log` + `replay/` —
in a distinct unique scratch (`/tmp/opd01c9c2c9-replay.UUDbWF`) the C9 oracle
was recompiled (`oracle_build_exit=0`, `2 verified, 0 errors`, JS sha256
`c58c956a7e4d44322e60458970a7cfed3da9dd716703b89e60cf6ccbfffddb94`) and re-run
(`replay_oracle_run_exit=0`) producing expected rows sha256
`081feb772799bb562ce278b626583d128a9e72591e5560b3cf224cca389fa1d0` —
**byte-identical** to the committed `evidence/expected.raw`; the real C9
witness was re-executed (`3 passed (3)`), the strict comparison re-run
(`replay_status=GREEN rows=8/8 fields=134/134 problems=[] mismatches=0`), row
determinism confirmed for both sides (`row_determinism_expected=True`,
`row_determinism_observed=True`, `rows=8/8`), and the frozen C8 witness is
conserved **2/2**. The raw witness output hash differs between runs (observed
rows are a projection of real execution, not a fixed fixture); the projected
observed rows are deterministic. No old raw fixture was reused.

## 6. W3 — sealed qualification subject

| Fact | Value |
| --- | --- |
| source-subject HEAD | `8104a374733f726700b9904e3f75ae1029a5eb89` |
| source-subject tree | `309247a16f984704d82f602f7397841dde8c0a06` |
| entry HEAD / tree | `03b9dd466c0c8a29c58c808636df0a007ed20fd6` / `a608fc55b4e5f28d1ed261747ea07b8fda4dcd12` |
| production delta | **none** — every production file is byte-identical to entry |
| C8 frozen bytes | preserved (all four anchors byte-exact at entry and after) |

The evidence seal (`REPORT.md`, `SHA256SUMS`, formal logs, raw model output
`expected.raw`, raw witness output `observed.raw`, mutant/control/restore/replay
receipts) is committed as an **evidence-only** commit on top of the source
subject; `PRODUCTION_DELTA = NONE` holds across both commits. `SHA256SUMS` uses
the document cwd, i.e. it is generated and verified from the
`ACT-CLINEMM-OPD-01-C9-C2-C9-…` directory itself
(`cd docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C9-…/ && shasum -a 256 -c SHA256SUMS`).

Gates: targeted Biome on the changed TypeScript files, `git diff --check`, then
the host repository-hygiene and extension-typecheck gates **last**, on the final
clean committed subject.

## 7. Qualification limits (honest)

- `ARTIFACT_QUALIFICATION = NOT_EXECUTED_OPERATOR_OWNED`; `LIVE_QUALIFICATION =
  PENDING_OPERATOR`; `OPERATOR_HANDOFF = NO_OVERALL_OPD_QUALIFIED_HANDOFF`.
- D1 qualifies **only** the bounded B1/B2 registered-transport and bound-start
  source obligation. It does **not** promote the overall P+/P−/C9-C2/OPD
  disposition (`NOT_PROMOTED`).
- B3/B4 (decision / executor / terminal closure) are explicitly **DEFERRED**.
  No other P case, R/H, Q/Qa/X, C9-C1 or global OPD obligation is reopened.
- No new production defect was reproduced; no VSIX was built, installed or
  launched; nothing was pushed; no live qualification was performed.
- Measured runner identities are recorded honestly: dafny 4.11.0 / z3 4.16.0 /
  node v22.22.3 came from the pinned nix shell; the witness/comparator runners
  used `/opt/homebrew/bin/bun` 1.3.14 and `/usr/bin/python3`, not the repo-pinned
  bun 1.4.2 (unavailable in the approved PATH).

## 8. Required digest

```
ACT_ID=ACT-CLINEMM-OPD-01-C9-C2-C9-REGISTERED-BOUND-START-FINAL-QUALIFICATION-CLOSURE-01
BOUNDED_B1_B2_DISPOSITION=D1_C9C2_C9_REGISTERED_TRANSPORT_AND_BOUND_START_FORMAL_EXECUTABLE_SOURCE_QUALIFIED
OVERALL_P_PLUS_MINUS_C9C2_OPD_DISPOSITION=NOT_PROMOTED
ENTRY_HEAD_TREE_FROZEN_CUSTODY=HEAD 03b9dd466c0c8a29c58c808636df0a007ed20fd6 / tree a608fc55b4e5f28d1ed261747ea07b8fda4dcd12; clean, no stash, single worktree; 4/4 frozen C8 anchors byte-exact
PINNED_NODE_BIGNUMBER_RESOLUTION_AND_FIRST_ORACLE_EXECUTION=nix develop path:./tools/formal-verification; node v22.22.3; NODE_PATH=<repo>/tools/formal-verification/node_modules -> bignumber.js 9.3.1 (no install); frozen C8 harness built to JS sha256 df7f9012e4304000d53985ed1af1784204e8a8d71954f175c3ae2f5b96b4ec80 (194747 B) and executed -> 8 expected rows (C8_NC_03_UNREACHED duplicates C8_NC_02); frozen C8 witness 2/2 pass but only 2 row records -> actual mismatch established
FIRST_STRICT_GREEN_COMPARISON_COMMIT=eff1f8ef597f1f31805766b1702dea44e273de6c (tree 9a81552f0fd2c70241a73875832e67938881b27d); amended to fd5cd223f15c3f1fe5a4cbb4520d437f7e492e9d (Biome formatting of the comparator) and then to 8104a374733f726700b9904e3f75ae1029a5eb89 (tree 309247a16f984704d82f602f7397841dde8c0a06) for a type-only correction of the C9 witness after the extension-typecheck gate reported two TS2322 errors; verify/audit, mutants, controls and fresh replay all re-executed
P1A_OBSERVATION_ROSTER_REQUIRED_EXECUTED_COMPARED_PASSED=8 / 8 / 134 / 134 (POSITIVE 4 rows 76 fields, NEGATIVE 4 rows 58 fields), problems=[], mismatches=0, status=GREEN
P1B_ACTUAL_FANOUT_AUTHORITY_DELIVERY_NC=POS listenersTotal=2, authorityListeners=1, emitted=1, fanoutInvocations=2, authorityDeliveries=1 (coordinatorAuthorityEntries=1); NC registered=0, emitted=1, fanoutInvocations=0, authorityDeliveries=0, authorityListeners=0, boundary NOT_REACHED; authority role attributed dynamically at the real SdkSessionEventCoordinator.handleSessionEvent entry inside the fan-out slot; decoy-listener control fan-out 1 / authority 0; direct coordinator injection outside fan-out is not a delivery
ROW00_BOUND_BEFORE_APPROVAL_AND_REAL_MINT=row-00 authentic owner bound A observed pre-approval with approvalSlot=absent and no approval publication; genuine approval 1001 minted only after barrier release; executor zero before decision; approval writer pair interaction-handle-tool-approval + legacy alias preserved
C8_CONSERVATION_SUCCESSOR_PROOFS_REACHABILITY=C8 bytes and 2/2 witness conserved; thin successor includes C8 byte-exact, 17 verified 0 errors, C9_L0..C9_L7, non-vacuous POS and NC reachability
DAFNY_TRANSITIVE_VERIFY_AUDIT_ASSUMPTIONS=14/14 files verify exit 0 (aggregate 70 verified 0 errors); 14/14 audit exit 0 with 0 findings; no assume/{:axiom}/verify false in the project closure; stdlib findings classified separately; runner evidence/run-c9-verify-audit.sh
FRESH_ORACLE_ACTUAL_EXECUTABLE_IDENTITY_ADMISSION=oracle JS rebuilt in fresh scratch, sha256 identical df7f9012e4304000d53985ed1af1784204e8a8d71954f175c3ae2f5b96b4ec80; expected rows byte-identical; C9 witness 3/3; strict GREEN reproduced; frozen C8 witness 2/2
AFFECTED_SEMANTIC_MUTANTS_GREEN_CONTROLS_EXACT_RESTORE=M1-M9 all killed (verify exit 4, 2-6 errors; M3/M7/M8/M9 additionally valid compiled RED at the intended discriminator); unmutated scratch baseline 17 verified + strict GREEN; 17 comparator controls (C00 baseline accepted, C01-C16 rejected at the intended discriminator); exact restore -> GREEN
FRESH_ORACLE_AND_REAL_OBSERVATION_REPLAY_C8_REGRESSION=regenerated in distinct scratch (evidence/replay.log + replay/); strict GREEN 8/8 rows 134/134 fields; C8 2/2 witness conserved; no old raw fixture reuse; no broader C18/C6/P-family requalification
LINT_DIFF_HYGIENE_TYPECHECK_HOST_RECEIPTS=targeted Biome PASS, git diff --check PASS, host repository-hygiene and extension-typecheck gates executed LAST on the final clean committed subject (receipts in the completion account)
SUBJECT_HEAD_TREE_FINAL_HEAD_TREE=source subject 8104a374733f726700b9904e3f75ae1029a5eb89 / 309247a16f984704d82f602f7397841dde8c0a06; final evidence HEAD/tree recorded in the completion account (evidence-only commit)
COMMITS_REPORT_EVIDENCE_SHA256SUMS=source subject fd5cd223f15c3f1fe5a4cbb4520d437f7e492e9d (tree a89930204bcae7cf1bf4ca6c94ea841d4e9a0f00) + evidence-only seal commit; REPORT.md and SHA256SUMS in docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C9-REGISTERED-BOUND-START-FINAL-QUALIFICATION-CLOSURE-01/; SHA256SUMS verified from the ACT directory cwd
WORK_LEDGER_AND_BOUNDED_ATTESTATION=root attested against this ACT only; repository-hygiene and extension-typecheck host gates settled on the final clean committed subject
PRODUCTION_DELTA=NONE
B3_B4=DEFERRED
OTHER_P_RH_Q_QA_X_GLOBAL=NOT_REOPENED
ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
LIVE_QUALIFICATION=PENDING_OPERATOR
OPERATOR_HANDOFF=NO_OVERALL_OPD_QUALIFIED_HANDOFF
EXACT_REOPEN_CONDITION=none for this bounded B1/B2 obligation (D1); any future opening of B3/B4, another P case, R/H, Q/Qa/X, C9-C1 or the overall OPD requires its own separate operator authorization
```
