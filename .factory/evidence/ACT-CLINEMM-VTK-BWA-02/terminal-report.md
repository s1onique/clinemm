# ACT-CLINEMM-VTK-BWA-02 — Terminal Report (partial qualification, honest D6)

**Date:** 2026-12-17
**Disposition: D6 — STRUCTURED_WAIT_CONTRACT_UNSAFE_OR_IMPLEMENTATION_INCOMPLETE
(evidence-preserving partial; NOT source-qualified).**
**First unresolved boundary:** W3 Dafny model / production correspondence
(SJ01–SJ09, differential binding, mutation controls) and the canonical VTK
gate were not executed; the full W4 Q01–Q15 roster (runtime provider-admission
scripts, necessity mutant, TWL/compaction/restart witnesses) is incomplete.
Per ACT §8 D6: "Do not mark source-qualified."

`HISTORICAL_INCIDENT_CAUSALITY=CAPTURE_INSUFFICIENT` (unchanged from BWA-01).
`LIVE_QUALIFICATION=NOT_EXECUTED`.
Detached-polling residual: a model may still explicitly detach a command
(`notifyOnCompletion: true`, or the unchanged default `"yield"` policy) and
poll it later; no universal polling-elimination claim is made.
Default-path residual: both the incumbent `backgroundExec` soft-yield at
`DEFAULT_WAIT_BUDGET_MS` (15 s) and the `vscodeTerminal` 300 s auto-proceed
policy are preserved unchanged; the qualified seam is the host-authorized
scoped `backgroundJoinMode: "join"` mode.

## What was established

1. **W0 freeze** (`recon.md`): boundary table, existing vs desired policy, arm
   evaluation (Arm B, scoped; default change incompatible with ACA-01 / 33
   test files / observation-obligation machinery). New optional host option
   `backgroundJoinMode?: "yield" | "join"` (default `"yield"`).
2. **W1 RED** (unchanged subject `22d4b4b44…`): real production-seam witness
   `structured-command-wait-authority02.bwa02.w1.test.ts` → `2 failed | 4 passed`.
   R01: a host-authorized joined ordinary invocation settled with a running
   envelope at the 50 ms soft wait budget (new-policy RED; not historical
   incident causality). R05 same policy assertion on cancellation across
   threshold. Positive controls R02–R04, R06 passed. Receipt:
   `receipts/w1-red.log`.
3. **W2 bounded implementation**: `backgroundJoinMode: "join"` joins its own
   job's terminal outcome via the incumbent HOBA machinery
   (`manager.awaitTerminal` / `terminalTransitionPromise`), bounded by the
   job's original execution deadline, one identity, no relaunch; explicit
   `notifyOnCompletion: true` keeps the running envelope. Abort ownership is
   retained. Host wiring in `vscode-runtime-builder.ts` supplies
   `bashTimeoutMs = DEFAULT_EXECUTION_DEADLINE_MS + 60_000` in join mode so the
   SDK shell-wrapper ceiling covers the command's own deadline (no hidden
   deadline extension). No new schema/wire field.
4. **W1/W2 GREEN**: `6 passed (6)` (`receipts/w1-green.log`).
5. **Targeted regressions**: ACA-01 (7 passed), `vscode-run-commands-tool.test.ts`
   (47 passed). `vscode-run-commands-tool.background-state.test.ts` has 6
   failures that reproduce identically on the unchanged `HEAD` source in the
   same environment (baseline pre-existing; command spawn failure in this
   host), not introduced by the diff.
6. **Gates run**: repository hygiene PASS (`receipts/hygiene.log`); extension
   `tsc --noEmit` PASS (exit 0, `receipts/extension-typecheck.log`).

## What was NOT established

- W3 Dafny SJ01–SJ09, differential oracle, mutation controls: **NOT_EXECUTED**.
- Canonical VTK gate (`tools/formal-verification/qualify.sh`): **NOT_EXECUTED**.
- Full W4 Q01–Q15: only the tool/manager-seam subset (R01–R06) executed;
  runtime provider-admission counting (Q01/Q03/Q13), necessity mutant (Q14),
  TWL/TOCA/RID conservation (Q15), compaction/restart (Q11/Q12), user
  intervention (Q10) are NOT_EXECUTED.
- Operator live qualification and VSIX packaging: not performed (operator-owned).

## Reopen condition

Author and bind the Dafny invocation-wait model (SJ01–SJ09) to the production
decision (`backgroundJoinMode === "join" && notifyOnCompletion !== true &&
start.state === "running"` → `awaitTerminal`), run the canonical VTK gate, then
execute the remaining W4 roster against the committed subject.
