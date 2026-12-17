# C5-C3-C1 — four-way composed forwarding ablation (W2 / Q02)

Single source subject (QUALIFICATION_SUBJECT_HEAD) with ONLY the two forwarding
statements removed in the working tree (temporarily, restored afterwards; no
mutation shipped):

- A host forwarding: `sdk/packages/core/src/runtime/host/local-runtime-host.ts`
  `onToolResultCommitted: configWithProvider.onToolResultCommitted,`
- B builder forwarding: `sdk/packages/core/src/runtime/config/agent-runtime-config-builder.ts`
  `onToolResultCommitted: agentConfig.onToolResultCommitted,`

Same fixture, callback, provider script and oracle in every row. Patches and raw logs
in `raw/c5c3c1-ablation-{00,01,10,11}.{patch,log}` and `raw/c5c3c1-ablation-diag-*.log`.

| A host | B builder | Patch sha256 | Witness exit | Seam identity | Downstream state (no-assert diagnostic) |
| --- | --- | --- | --- | --- | --- |
| OFF | OFF | f55052320a51aa0d07b1935cf41432fc8c31176948e56ebf7c06196200c9aea8 | 1 (2 failed) | hostHook absent (fails `expected undefined to be defined`) | hostHookPresent=false runtimeHookPresent=false observedHandoffs=0 deferredObservations=1 outstandingAfterRun=[J] completionCommitsAfter2ndSubmit=0 phaseAfter2ndSubmit=resumable |
| ON | OFF | 9961972ae75a5deec8a60fea6f01bc3e3ca24e81fa740ea7e758b08e9f91776f | 1 (2 failed) | runtimeHook undefined (fails `expected undefined to be [Function configuredHook]`) | hostHookPresent=true runtimeHookPresent=false observedHandoffs=0 deferredObservations=1 outstandingAfterRun=[J] completionCommitsAfter2ndSubmit=0 phaseAfter2ndSubmit=resumable |
| OFF | ON | d0ef849d24838163d933c9567178c3282d263a1e7f01dc1a0a4dbaf1a8999e30 | 1 (2 failed) | hostHook absent (fails `expected undefined to be defined`) | hostHookPresent=false runtimeHookPresent=false observedHandoffs=0 deferredObservations=1 outstandingAfterRun=[J] completionCommitsAfter2ndSubmit=0 phaseAfter2ndSubmit=resumable |
| ON | ON | e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 (empty = restored canonical source) | 0 (2 passed) | hooks present and identical | hostHookPresent=true runtimeHookPresent=true observedHandoffs=1 deferredObservations=0 outstandingAfterRun=[] completionCommitsAfter2ndSubmit=1 phaseAfter2ndSubmit=completed |

Causal reading:

- With either single forwarding dropped, the real tool result IS produced and the deferred
  observation IS registered (deferredObservations=1) and the tool result IS committed to the
  transcript, but the callback never reaches settlement: J stays retained (outstanding=[J]) and
  the completion stays held (phase `resumable`, 0 completed publications) even after a second
  valid completion request.
- Both single-drop rows fail the positive composed oracle at the corresponding seam identity
  assertion and, in the diagnostic, show the downstream hold; neither fails for compile reasons.
- Only ON/ON yields one eligible settlement for J, J discharged, and one admitted completion.
- After the matrix, files were restored with `git checkout --` and the witness re-ran GREEN
  (see `composed-witness-trace.md`).
