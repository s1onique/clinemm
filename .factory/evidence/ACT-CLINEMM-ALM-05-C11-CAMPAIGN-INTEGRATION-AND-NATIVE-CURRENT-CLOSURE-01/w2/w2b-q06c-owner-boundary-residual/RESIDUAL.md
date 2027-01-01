# ALM-05 C11 W2b — R:Q06c owning-boundary residual

R:Q06c's manifest relation remains `capture_insufficient` (declared in
`tools/formal-verification/verification/alm05.correspondence.manifest.ts`, unchanged
in this quantum). This file records the EXACT residual observed when attempting to
establish the ACT's required **real started/effect identity at the actual owning
boundary**.

## The owning boundary

A backgrounded occurrence's started identity is owned by the real
`run_commands` background path:

- `apps/vscode/src/sdk/vscode-run-commands-tool.ts` builds the running payload
  `{ status: "running", jobId: start.jobId, ... }` (the `runningPayload`) and
  fires `onBackgroundStateChange(true, start.jobId, ...)`;
- `apps/vscode/src/sdk/command-job-manager.ts` (`CommandJobManager.start`)
  allocates the `jobId`.

The C10 witness (`alm05c10.w2b.q06b-c.witness.test.ts`) drives a hand-made
backgrounded ENVELOPE through the receiving translator only — a proxy, which the
ACT says is not equivalence.

## What was executed, and what was observed

1. Default host environment — the owning path refuses BEFORE spawning:

   `result[0].result` was the empty string with `success:false` and the error

   `Command failed: sandbox-unavailable: opt-in seatbelt-experimental but no backend resolved`
   plus
   `[toolchain-diagnostic] outcome=START_FAILED reported=OTHER_COMMAND_FAILURE readiness=UNKNOWN`

   (this is `command-job-manager.ts:2394` —
   `buildSandboxUnavailableResult({ signal: "sandbox-unavailable: opt-in ${sandboxMode} but no backend resolved" })`).
   Observed command job: `cmd_mydlnz49e1x1kcg3`.

2. Seam's documented break-glass `CLINEMM_EXPERIMENTAL_SANDBOX=off` — the owning
   path still refuses BEFORE spawning:

   `[Command exited with code 1]` plus
   `[toolchain-diagnostic] outcome=CONTAINMENT_UNAVAILABLE reported=OTHER_COMMAND_FAILURE readiness=UNKNOWN ... the command did not run as an ordinary failure and must not be treated as a missing tool.`

   `success:false`. Observed command job: `cmd_mydlozd3v5krf2m1`.

3. The INCUMBENT owner-level suite for the same seam is RED in this host:

   `apps/vscode/src/sdk/vscode-run-commands-tool.background-state.test.ts`
   => **0 pass / 6 fail / 1 expect() call** across 1 file
   (raw output: `incumbent-owner-suite-run.txt`; command job `cmd_mydlp935gxu3r8ok`).
   Its failures are the same cause: the background start cannot allocate a job in
   this environment, so `result[0].result` is not the running payload.

## Conclusion (exact residual)

Real started/effect identity at the owning boundary CANNOT be executed in this
host: neither the default (seatbelt) route nor the documented break-glass route
resolves a containment/sandbox backend, so `CommandJobManager.start` never
allocates a live `jobId` and no `onBackgroundStateChange(true, jobId)` /
`runningPayload` pair can be observed from the real owner.

Unblock prerequisite: a host with a resolvable sandbox/containment backend (or a
host-sanctioned isolated execution environment) in which the real background path
can spawn. This is the same environment prerequisite recorded for W3.

## Disposition

- `R:Q06b`: closed by reclassification (commit `8ddaa35c4`), unchanged here.
- `R:Q06c`: REMAINS `capture_insufficient`; the ACT's alternative branch is used —
  the exact residual is recorded here.
- No production edit was made. The experimental owner-level test written while
  probing was reverted with `git checkout --` and the witness is GREEN at HEAD
  (1 pass / 0 fail / 5 expect() calls, command job `cmd_mydlp935gsfjka1a`).
