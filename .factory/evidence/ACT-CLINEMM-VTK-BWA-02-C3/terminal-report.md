# ACT-CLINEMM-VTK-BWA-02-C3 — Terminal report

## Mandatory decision fields

- **ENTRY_HEAD**: `903ac2ba94f3bfe4c02b988645b25703cfa8b4f1` (tree `1eb6d29521d997663fc768c8aba7544d70c7dee8`), branch `main`, clean tree at entry.
- **Protected stash**: `stash@{0}: On main: SEP01-baseline-vscode` (OID `2419b000f`) intact.
- **Inherited anchors**: C2 source anchor `ba33b4d03` / evidence anchor `903ac2ba9` confirmed ancestors; C1/C2 frozen evidence preserved untouched.
- **QUALIFICATION_SUBJECT_HEAD**: `b40003b1d02e08ebc8da9b4a3c72c4618c027f28` (tree `1309aa10ba26ef1503fc3aacef87064e96181eb8`).
- **FINAL_HEAD/TREE**: the source/test/gate inputs are identical to QUALIFICATION_SUBJECT_HEAD; only evidence was added afterwards (evidence-only commit).
- **U01 observed**: injected `{ok:false, code:"unknown_job"}` at the real `CommandJobManager.awaitTerminal` seam admits ONE error-recovery provider request carrying the explicit `Structured command join outcome unavailable`; no running envelope, no `success:true`, one launch, ownership still reachable then released on fixture exit. Success/cancel controls truthful. (`receipts/u01-runtime-discriminator.log`)
- **U02 projection scope**: decision-CLASS correspondence only. Renamed `yield_running` -> neutral `not_joined`; 5-way `path_class`; `settled=IsSettled`; `local_continuation=EnablesContinuation` separated from runtime completion; real `isStructuredJoinAdmitted` guard bound. Model sha `2da75493dff1` unchanged; canonical target 32/32, 19 controls, 7 proof mutants rejected. (`receipts/u02-*.log`)
- **Actual runtime authority**: real `AgentRuntime` + real `createVscodeRunCommandsTool` (`backgroundExec`) + real `CommandJobManager` + real `BackgroundNotifyCoordinator` + `command_status`/`cancel_command`; controlled `spawnFactory` supervisor seam.
- **SJ/mutant status**: SJ01–SJ09 preserved (dafny 23 verified 0 errors); 7 proof mutants rejected in canonical gate.
- **Matched baseline**: C1/C2 matched scripted runtime evidence re-executed green (24/24); six background-state spawn failures remain NOT_QUALIFIED per inherited receipt.
- **Feature reachability / effective mode**: dogfood profile -> `structured-command-join` ON with no env var -> `backgroundExec` joins; stable/unknown/unresolved -> yield; explicit override OFF in dogfood / ON in stable wins; `vscodeTerminal` clamped to yield (300s auto-proceed unchanged). (`receipts/w3-reachability.log`)
- **Exact gates**: canonical BWA-inclusive VTK gate `QUALIFICATION_VERDICT=PASS`, `GATE_EXIT=0` (incl `[14.correspondence] 32/32 ... model 2da75493dff1 reference bef24600eec6`, BASE_PROOF/EXECUTABLE/FINAL_COMPOSED receipts PASS); gate test 37/37; typecheck EXIT=0; hygiene PASS; dogfood conservation OK; profile test 9/9.
- **Toolchain**: dafny 4.11.0, node v26.0.0, bun 1.3.14.
- **HISTORICAL_INCIDENT_CAUSALITY**: CAPTURE_INSUFFICIENT (no new historical capture prerequisite for constructive qualification).
- **LIVE_QUALIFICATION**: NOT_EXECUTED (operator-only; build VSIX, verify effective dogfood profile/backgroundExec, ordinary finite + long VTK command, explicit detach, user cancel/timeout, one launch/no waiting-related provider requests/one correlated continuation).

## Disposition

**D1 STRUCTURED_JOIN_FORMAL_AND_RUNTIME_SOURCE_QUALIFIED_DOGFOOD_ENABLED** — for the
mandatory safety/correspondence/activation-gating properties: U01 semantic
discrepancy resolved, U02 formal correspondence honestly bounded, SJ01–SJ09 +
7 proof mutants preserved, Q14 executable necessity established, production
authority + profile reachability proven, exact integrated gates PASS.
Operator live qualification pending (LIVE_QUALIFICATION=NOT_EXECUTED).

Genuine residual gaps disclosed in `q-sj-mutant-matrix.md`: Q15 fresh C3
join-specific TOCA/TWL/RID/composition witness not authored (covered by
canonical composition/RID gate + re-executed C1 C02/C07); Q06/Q07
target-terminal-eviction arm not separately authored; Q09 C1 wrapper-execution
gap persists.

## Disclosures

- **Stray file**: `/Volumes/UserData/Projects/SPbNIX/clinemm-fourth/apps/vscode/src/sdk/structured-command-join-policy.ts` — accidental write to wrong path (missing `Users/chistyakov`); read-only mount prevented deletion; outside repo workspace, not tracked.
- **BUILD_EXIT=3**: isolated temp `dafny build --target:js` reported exit 3 (bignumber.js resolution) though `corr.js` built and ran and the gate target passed; not blocking.
- **Exempt untracked**: `tools/formal-verification/verification/harness_vtk05_correspondence-py/` untouched, not executed.
- **Residual scope**: explicitly detached polling and `vscodeTerminal` auto-proceed remain out of scope / unchanged.

## Operator next action

Build exact source from QUALIFICATION_SUBJECT_HEAD, bind VSIX path/version/size/
SHA-256 and installed identity, verify effective dogfood profile and
`backgroundExec`, then run ordinary finite + representative long VTK commands,
explicit detach control, user cancel and timeout; observe one launch, no
waiting-related provider requests/polling jobs, exactly one correlated terminal
continuation (or truthful unavailable recovery), no duplicate completion.
