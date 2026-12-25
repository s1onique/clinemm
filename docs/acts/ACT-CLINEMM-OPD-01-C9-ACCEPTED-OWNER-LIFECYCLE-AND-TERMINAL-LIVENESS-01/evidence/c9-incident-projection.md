# OPD-01-C9 — Minimal incident projection (classified, no raw prompts/credentials)

Immutable original retained OUTSIDE the repository in operator custody:
`/Volumes/UserData/Users/chistyakov/Downloads/clinemm-incident-manual-incident-my2tbv14-1-e61j12.zip`

- size_bytes = 48735
- sha256 = `b3666f77b42432ece20a6214f462791d31e934a1a364baf1112acf83ebedd86d`
- incident_id = `manual-incident-my2tbv14-1-e61j12`
- Parsed without executing content; only the bounded record join below is retained.

## Build identity (verified installed source)

- extension = `4.1.26-c679458ae`
- sourceHead = `c679458ae7330e82ce7f0026e725a8bdeee9b8bf`
- sourceTree = `da3ccf479600808dca284e6a84f03db1a009b568`
- bundle sha256 = `4e53aba26d3bcb12d88b33349ebd7d46c167ffe62469a9e93b235fecca4d720b`
- VTK source qualification = PASS (build receipt); LIVE runtime qualification = NOT_CLAIMED

## Bounded record join

- task/session = `1798191233122_tdpap`, epoch = 8, coordinator = `coord-1`
- runtime occurrence = `run_5J-dE1gn`
- accepted owner at rejection = `run_h4Rmf4qW`, accepted-owner generation = 1

### evidence-completion-flight-recorder.jsonl — eventSeq 1897 (2026-12-25T09:50:57.011Z)

```
stage=terminal_occurrence_admission outcome=rejected
taskId=sessionId=1798191233122_tdpap epoch=8 coordinatorInstanceId=coord-1
phaseWriter=interaction-resolve-tool-approval-yes-no phase=streaming
predicates: acceptedOwnerBound=true incomingOccurrencePresent=true
  occurrenceMatchesAcceptedOwner=false acceptedOwnerPendingStart=false
  admissionAuthorized=false
detail: acceptedOwnerGeneration=1 acceptedOwnerOccurrence=run_h4Rmf4qW
  incomingTerminalOccurrence=run_5J-dE1gn terminalEventKind=done
  terminalReasonClass=aborted terminalProducerOrigin=RUNTIME_TERMINAL_RECORD
  terminalProducerIngressLinkage=BOUND_EXACT_OCCURRENCE
  runtimeTerminalStatusClass=aborted
  runtimeStopReasonClass=execution_stagnation_recovery_exhausted
  runtimeStagnationOutcomeClass=applied
```

### evidence-turn-state-writers.jsonl (task 1798191233122_tdpap, epoch 8)

First writer: `task-start-init-task` idle→streaming (seq 86→94) — i.e. the task
started fresh via the genuine `initTask` activation producer. Subsequent
writers are tool-approval / ask-response writers; NO terminal phase writer for
this task. This is the causal route: the predecessor accepted owner (gen 1)
survived a fresh-task `initTask` activation on the reused coordinator.

### Stagnation accounting (conserved, not altered)

5 consecutive unproductive rounds; episode recovery 2/2; total run recovery 4/4;
last accepted progress iteration 25; terminal evaluation 103. No completion hold
or continuation established. The runtime control stop was legitimate.

## Provenance limits (honest)

`run_h4Rmf4qW` appears only in event 1897 (prior owner origin CAPTURE_INSUFFICIENT).
Task-header selector rows are contextual, not exact-identity proof. The ZIP
reports CAPTURE_INSUFFICIENT for broad completion-incident coverage and no live
stagnation snapshot; the bounded causal record is usable.
