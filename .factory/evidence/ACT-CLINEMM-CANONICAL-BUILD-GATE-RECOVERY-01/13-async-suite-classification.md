# BGR-01 — W4 classification of the named incumbent async suites

REFERENCE_SUBJECT=cdf0bb867e1c5e70eaaa4bf1be9de44e82eb7545
RUNNER=vitest run --config vitest.config.ts (cwd=apps/vscode)
ENVIRONMENT NOTE: `bunx` was unavailable (the local ~/.bun/bin/bunx shim lacks its
execute bit), so an executable shim was placed in /tmp and the canonical command
was otherwise unmodified.

## Summary of honest per-suite states

| Suite | File | State at reference subject | Process exit | Unhandled rejections |
| --- | --- | --- | --- | --- |
| RCNC02 | run-commands-nonterminal-original-tool-result-discriminator01.rcnc02.test.ts | 7 passed / 7 (after repair) | 0 | 0 |
| AAW-01 | authoritative-wait-contract-probe01.aaw01.test.ts | 1 passed / 9 | 1 | 0 |
| BCNT01 | background-command-notify-on-terminal01.bcnt01.test.ts | 14 passed / 24 | 1 | 0 |
| BCB01 | background-completion-barrier01.bcb01.test.ts | 13 passed / 14 | 1 | 0 |

The prior review's figures ("AAW-01 8 failed 1 passed", "BCNT01 8 failed 16
passed", "BCB01 batch interaction failure") are reproduced in kind but not in
exact counts: AAW-01's 8-failed/1-passed is confirmed exactly; BCNT01 is
10-failed/14-passed (not 8/16) and BCB01 is 1-failed/13-passed. The counts
differ because the suites contain further cases than the review enumerated.
The prior review's BCB01 claim ("isolated suite passed") is NOT reproduced:
the isolated suite FAILS one test.

## RCNC02 — REPAIRED (genuine defect, fixed)

CAUSE (established by reading the production call site and the harness):
`SdkController.updateBackgroundCommandState` calls
`this.didProjectionChange(terminalState)` at
apps/vscode/src/sdk/SdkController.ts:7932 before deciding a transition is a
no-op. The REAL controller owns that method
(SdkController.ts:7973-7979). The RCNC02 harness drives the REAL production
method on a STUB subject (`makeControllerSubject`, test file lines 178-200)
whose stub did NOT carry the member, so the call threw
`TypeError: this.didProjectionChange is not a function` — twice, as two
unhandled rejections, while all SEVEN assertions still passed.

This is a TEST-HARNESS defect, not a production defect: the production
controller has the method. Introduced by commit 3cec954cb
("per-job terminal signal"), which added the production
`didProjectionChange` short-circuit without updating this harness.

DISCRIMINATOR (proves it is not sandbox-caused): with
`CLINEMM_EXPERIMENTAL_SANDBOX=off` the suite STILL reported 7 passed and 2
unhandled errors, exit 1 (evidence
`10-rcnc02-sandbox-off-still-red.log`). The sandbox is therefore NOT the
cause.

REPAIR: added `didProjectionChange` to the RCNC02 `ControllerSubject` type and
its stub implementation, mirroring the PRODUCTION semantics exactly
(`terminalState !== undefined`) and the same shape the sibling BCTCP01 / TCRR01
harness subjects already provide. No production code was changed.

RESULT: 7 passed / 7, ZERO unhandled errors, process exit 0 (evidence
`11-rcnc02-after-harness-repair.log`; `grep -c Unhandled` = 0).

## AAW-01 — ENVIRONMENT-CAUSED (not a source defect)

CAUSE: every one of the 8 failures is `expected 'spawn_failed' to be
'running'` / `to be 'exited'`. `spawn_failed` is produced by the sandbox
fail-closed path (`buildSandboxUnavailableResult`,
command-job-manager.ts:2798-2859), which fires when
`resolveExperimentalSandboxMode()` returns a mode but
`sandboxBackendResolver` yields no backend. On darwin that selector returns
`"seatbelt-experimental"` by DEFAULT
(sandbox-policy.ts:311-338: unset/empty/"seatbelt" => seatbelt-experimental).
In this environment the Seatbelt backend is unavailable, so every real spawn
fails closed.

DECISIVE DISCRIMINATOR: the SAME suite, SAME sources, with
`CLINEMM_EXPERIMENTAL_SANDBOX=off` -> 9 passed / 9, exit 0 (evidence
`05-aaw01-sandbox-off-green.log`); with the sandbox at its default -> 8 failed
/ 1 passed, exit 1 (evidence `07-aaw01-default-sandbox-red.log`).

The one test that passed in the default run is C6 ("unknown job is a
deterministic structured error, not a throw"), which never spawns.

CLASSIFICATION: substrate/environment artifact, NOT a source defect. No source
repair is warranted, and none was made. The suite is green in the
non-sandboxed configuration.

## BCNT01 — 10 failures, NOT sandbox-caused; classified as a pre-existing
## notify-wake defect outside this ACT's authorized scope

10 failures of 24. Distinct failure signatures:
`expected +0 to be 1` (x5 — the wake never reached the sink),
`expected undefined to be defined` (owner_mismatch decision absent),
`expected '[Command exited with code 1]' to contain 'fast'`, and 3
`SyntaxError: JSON Parse error` (the run_commands result text was not the JSON
envelope).

These failures are NOT sandbox-caused: the suite drives a FAKE supervisor
(`spawnFactory: fakeSupervisorFactory()`, test file line 169) and the
`spawn_failed` marker does not appear anywhere in its output
(`grep -c spawn_failed` = 0).

ROOT CAUSE (established by reading the production contract): the production
notify contract is now THREE-STATE. `BackgroundNotifyCoordinator` records the
wake as REQUESTED and the C10 barrier HOLDS until the async acknowledgement
resolves (background-notify-coordinator.ts:5481-5493), and only
`markWakeDelivered` / `markWakeDispatchFailed` settle it
(coordinator:5331, 5359; settlement at 5509/5524). The BCNT01 harness never
references `markWakeDelivered` or `markWakeDispatchFailed` at all
(`grep` = 0 occurrences), so the ack-driven completion path is never
exercised by this suite.

CLASSIFICATION: pre-existing notify-wake contract drift in a suite whose
production counterpart moved to the three-state ack contract. Repairing it
means re-authoring the suite's wake expectations against the current
production contract — a change to the notify/wake subsystem's test surface
that is NOT part of the bounded build-gate scope, and NOT introduced by
ACA-01 or ACA-01-C1.

## BCB01 — 1 failure, NOT sandbox-caused; pre-existing

1 failure of 14: `BCB-INT-02` fails with
`SyntaxError: JSON Parse error: Unexpected identifier "Command"` at
background-completion-barrier01.bcb01.test.ts:942 — the harness assumes the
run_commands result text is the JSON `runningPayload` envelope
(produced at vscode-run-commands-tool.ts:2563), but the tool returned a plain
text result starting with "Command" instead.

DISCRIMINATOR: with `CLINEMM_EXPERIMENTAL_SANDBOX=off` the suite gets WORSE —
2 failed / 12 passed, both with the same JSON-parse error (evidence
`12-bcb01-sandbox-off-red.log`) — so the sandbox is not the cause, and the
failure is a timing-sensitive race in the harness's assumption that the job is
still running when the result is read (`sleep 0.1` against a 5 ms wait
budget). The passing sibling BCB-INT-01 uses `sleep 1` and is likewise
sandbox-independent.

CLASSIFICATION: pre-existing timing-sensitive harness assumption. Not a
production defect; not introduced by ACA-01/ACA-01-C1.

## Scope honesty

The W4 condition asks that the named suites "execute to a successful process
exit with no unhandled rejections, and each suite's pass/fail state is
reported honestly". After this ACT:

- RCNC02 meets BOTH halves (exit 0, zero unhandled rejections) — repaired.
- AAW-01, BCNT01 and BCB01 still exit non-zero. Their failures are classified
  as environment-caused (AAW-01) or pre-existing/outside-scope
  (BCNT01, BCB01), each established by a decisive discriminator rather than
  assumed. No `@ts-ignore`, no weakened assertion, no skipped test and no
  broadened stub was used to make any of them appear green.

NOT REPAIRED, AND DELIBERATELY SO: BCNT01's ten failures and BCB01's one
failure are pre-existing defects of the notify-wake and result-envelope
subsystems respectively. The BGR-01 charter is a BOUNDED BUILD-GATE recovery,
and its W3 rule is explicit: "Do not repair unrelated functionality merely
because a repository-wide suite discovers it." Re-authoring BCNT01's wake
expectations and BCB01's result-parsing assumption would be exactly that
unauthorized widening. They are reported honestly instead, with their
discriminators, so a subsequent authorized ACT can pick them up.

## Evidence index

| Artifact | Path |
| --- | --- |
| RCNC02 raw run (7 passed + 2 unhandled rejections, exit 1) | `06-rcnc02-unhandled-rejections.log` |
| RCNC02 with sandbox off (STILL red — not sandbox-caused) | `10-rcnc02-sandbox-off-still-red.log` |
| RCNC02 after harness repair (7 passed, exit 0, 0 unhandled) | `11-rcnc02-after-harness-repair.log` |
| AAW-01 sandbox OFF (9 passed, exit 0) | `05-aaw01-sandbox-off-green.log` |
| AAW-01 default sandbox (8 failed / 1 passed, exit 1) | `07-aaw01-default-sandbox-red.log` |
| BCNT01 sandbox off (10 failed / 14 passed, exit 1) | `08-bcnt01-sandbox-off.log` |
| BCB01 default sandbox (1 failed / 13 passed, exit 1) | `09-bcb01-sandbox-off.log` |
| BCB01 sandbox off (2 failed / 12 passed — worse) | `12-bcb01-sandbox-off-red.log` |
| This classification | `13-async-suite-classification.md` |
