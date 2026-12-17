# ACT-CLINEMM-VTK-BWA-02-C4 — Terminal report

## Identity

- **ENTRY_HEAD**: `d84c5b08aabf35b6848624bc21bb07314959dcec` (tree `d3396507898e3f0fdcaaa0dac026dc9967865102`), branch `main`, clean tree at entry.
- **C3 admission**: source `b40003b1d02e08ebc8da9b4a3c72c4618c027f28` (tree `1309aa10ba26ef1503fc3aacef87064e96181eb8`) = entry HEAD's parent; evidence `d84c5b08aabf35b6848624bc21bb07314959dcec` = entry HEAD. C3 `SHA256SUMS`: `shasum -a 256 -c` → 24/24 OK.
- **Protected stash**: `stash@{0}` OID `2419b000f533af247bce3457bbfa29118e96eb35` "On main: SEP01-baseline-vscode" — intact.
- **SUBJECT_HEAD**: `4f46a10f0e86c8a984127c8ea9ec840c22ce6286` (tree `90f4fa37a87f89730f42d400b72487bf0b915840`) — C3 source + the four new C4 runtime witness files. NO production source was modified.
- **FINAL_HEAD/TREE**: source/test/gate inputs are identical to SUBJECT_HEAD; only `.factory/evidence/ACT-CLINEMM-VTK-BWA-02-C4/` was added afterwards (evidence-only commit).
- **Toolchain**: dafny 4.11.0 (`/run/current-system/sw/bin/dafny`), bun 1.3.x (`/opt/homebrew/bin/bun`), node from `/nix/store/…-nodejs-24.19.0/bin` for the canonical gate, vitest v4.1.10.

## W1 — executed campaign (all on SUBJECT_HEAD's source/test inputs)

| Command | Exit | Observed counters / test names | Receipt |
| --- | --- | --- | --- |
| `bunx vitest run structured-command-join01.bwa02c4.{q15,q09,q06q07,q13}.test.ts` | 0 | 4 files / **9 tests PASS** (37.49s) | `receipts/c4-runtime-campaign.log` |
| `bun factory/scripts/check-repository-hygiene.ts` | 0 | `18750 tracked paths, 0 ephemeral root fixtures` | `receipts/repository-hygiene.log` |
| `bash tools/formal-verification/qualify.sh` (PATH + node) | 0 | `QUALIFICATION_VERDICT=PASS`, `GATE_EXIT=0`, 63 PASS lines; `[14.correspondence] 32/32 … model 2da75493dff1 reference bef24600eec6`, `RID_PROOF_VERIFICATION verified=230` | `receipts/canonical-vtk-gate.log` |
| `cd apps/vscode && bunx tsc --noEmit` | 0 | `TYPECHECK_EXIT=0` | `receipts/extension-typecheck.log` |
| `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | 0 | 9 runtime capability switches inventoried, join enabled in dogfood | `receipts/dogfood-conservation.log` |
| `bunx vitest run src/sdk/__tests__/dogfood-feature-profile.test.ts` | 0 | 9/9 PASS | `receipts/dogfood-feature-profile-test.log` |
| `bunx vitest run …bwa02c1.w1.test.ts …pwaor01.test.ts` | 0 | 8/8 PASS (C1 w1 7/7, PWAOR 1/1) | `receipts/c4-incumbent-q10-q12.log` |
| `bunx vitest run …bwa02c3.u01.test.ts` | 0 | 3/3 PASS | `receipts/c4-u01.log` |
| `bunx vitest run …terminal-recovery-and-intervention-c5.probe.test.ts` | 0 | 5/5 PASS | `receipts/c4-c5-probe.log` |

### Headline observed counters

- **C4-01 / Q15** (`q15.test.ts`, 1/1 PASS): dogfood profile → `resolveStructuredCommandJoinMode("backgroundExec") === "join"` → REAL `createVscodeExtraTools` → REAL `CommandJobManager` (controlled supervisor, soft budget clamped to 50 ms) → REAL `BackgroundNotifyCoordinator` (consumption-authority + wake-transport hooks) → REAL `AgentRuntime` (scripted transport). J starts from provider dispatch #1 and stays pending; detached K returns the running envelope with a distinct job id; K terminalizes FIRST → 1 wake reaches the transport, provider dispatches stay **1**, 0 consumption-authority events for J, 0 wakes for J, no relaunch; J terminalizes → **exactly 2 dispatches total** (one correlated continuation carrying `c4-j-done`), **1 J publication**, **1 K consumption decision (0 for J)**, **1 wake total**, K status `exited/0/c4-k-done`, `wasWakeDelivered(K)=true`, `isWakeAuthoritySettled(K)=true`, `wasWakeDelivered(J)=false`, `activeNotifyCountForOwner=0`, `unconsumedTerminalCountForOwner=0`, 2 launches total.
- **C4-02 / Q09** (`q09.test.ts`, 4/4 PASS): declared join wrapper ceiling `timeoutMs=1320000` (2× `DEFAULT_EXECUTION_DEADLINE_MS+60_000`) > `MAX_STATUS_WAIT_MS=30000`; TARGET arm ran a REAL detached `sleep 33; printf …` subprocess through builder → wrapper → manager: `elapsed_ms=33028` (> 30 s), `provider_dispatches=2`, truthful output delivered, no running envelope, no active job left. TIMEOUT arm (manager deadline 1 s) → truthful host-deadline failure in 1013 ms. CANCEL arm (caller abort) → truthful `cancelled`, one disposition, no surviving job. STABLE control → `60_000` wrapper ceiling and running-envelope semantics preserved.
- **C4-03 / Q06+Q07** (`q06q07.test.ts`, 2/2 PASS): REAL producers, no injected `unknown_job`. DISPOSAL: `manager.dispose("extension_shutdown")` during an admitted join → one truthful `cancelled` disposition, no running envelope, one launch, 0 wakes, 0 consumption-authority events, later `awaitTerminal` → `unknown_job`. EVICTION: `maxTerminalJobs=1`; a second terminal job pushes J's OWN terminal record out of the bounded FIFO — the join consumed J's own output (not the pressure job's), post-eviction `manager.status` / `awaitTerminal` → truthfully unavailable (`unknown_job`); 3 launches total, 0 wakes for J, 0 detached-notify consumption events for J.
- **C4-04 / Q13** (`q13.test.ts`, 2/2 PASS): JOIN → `provider_dispatches=2, admitted_ledger_debits=2, denied_debits=0, monitoring_executions=0`; YIELD control → `provider_dispatches=3, admitted_ledger_debits=3, denied_debits=0, monitoring_executions=1` (live job id). Ledger debits measured at the REAL `ResourceAdmissionEnvelope` receipts (`modelBehaviorTraceSink.onLogicalAdmission`), not inferred from zero tool observations.
- **C4-05 / Q10–Q12**: see `q10-q12-admission.md` — Q10 cancellation/intervention and Q11/Q12 recovery claims ADMITTED from re-executed production-seam harnesses; compaction/replacement-while-joined and restart durability NOT ADMITTED (residual, not fabricated).
- **Q14** guard necessity and **Q01/Q03** monitoring-proposal discrimination remain C3 evidence: production source and those test files are byte-identical between the C3 subject and SUBJECT_HEAD (C4 changed no production file and no inherited test).
- **Inherited six matched background-state spawn failures** remain **NOT_QUALIFIED** per the inherited receipt; no new green is claimed for them.

## Disposition

**D1 STRUCTURED_JOIN_RUNTIME_COMPOSITION_SOURCE_QUALIFIED** — the mandatory runtime
claims are now supported by executed, production-seam evidence on the frozen
subject: Q15 composed terminal authority (dogfood join + competing detached wake),
Q09 real builder→wrapper→managed-job crossing of the 30 s transport limit with
timeout/cancel/stable controls, Q06/Q07 real disposal and target-record eviction,
Q13 measured ledger debits, Q10–Q12 admitted from re-executed production-seam
harnesses. Activation is conserved (dogfood default-on, stable/disabled and
`vscodeTerminal` unchanged); all gates PASS on SUBJECT_HEAD.

Residuals (honest, non-blocking for D1): compaction/replacement-while-joined and
restart durability are NOT ADMITTED; inherited six matched background-state
failures stay NOT_QUALIFIED; Q14/Q01/Q03 are reused C3 evidence (unchanged source).

- **HISTORICAL_INCIDENT_CAUSALITY**: CAPTURE_INSUFFICIENT (no new historical capture prerequisite).
- **LIVE_QUALIFICATION**: NOT_EXECUTED (operator-only).
- Abstract Dafny proofs do not independently establish asynchronous TypeScript runtime composition; the runtime claims rest on the executed witnesses above.

## Disclosures

- `nix develop path:./tools/formal-verification` failed in this environment (read-only nix fetcher cache); the gate entry point was executed directly with `dafny` from the system profile and a `node` binary from the nix store on `PATH` — same entry point, same fail-closed logic.
- The exempt untracked directory `tools/formal-verification/verification/harness_vtk05_correspondence-py/` appeared in the worktree and was left untouched/untracked.
- The reported external stray file was not read or modified.
- **Branch-advance disclosure (correction)**: ENTRY_HEAD `d84c5b08a` was observed at entry (`git rev-parse HEAD`), but during the session the branch advanced to `0121f93eef56960a4b4e1a4b0fe6f2af835a67be` (an external VTK-TOCA C3-W4 variant commit, 52 files: `.factory/evidence/ACT-CLINEMM-VTK-TOCA-01*`, `tools/formal-verification/verification/*`, and one added test `vtk-toca-correspondence.c2.bridge.test.ts`; no production source change under `apps/vscode/src` other than that test). SUBJECT_HEAD `4f46a10f0` has `0121f93ee` as its parent. All gates and witnesses reported above were executed AFTER that advance (20:08–20:15) against exactly the content committed as SUBJECT_HEAD, so the PASS evidence corresponds to SUBJECT_HEAD, not to the superseded C3-evidence-insertion tree. C3's frozen evidence directory was not modified (its `SHA256SUMS` verified at entry and is untouched).

## Operator next action

Build the exact qualified source from SUBJECT_HEAD, bind VSIX path/version/size/SHA-256
and installed identity, verify the effective dogfood profile and `backgroundExec`,
then run live finite and long VTK commands, explicit detach, and cancel/timeout;
require one launch, no waiting-related provider requests during an admitted join,
exactly one correlated terminal continuation (or truthful unavailable recovery),
and no duplicate completion. Detached polling and `vscodeTerminal` auto-proceed
remain out of scope.
