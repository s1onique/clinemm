# ACT-CLINEMM-VTK-BWA-02-C2 — Terminal Report

Disposition: **D2 — STRUCTURED_JOIN_FORMAL_CORE_QUALIFIED_RUNTIME_OR_ACTIVATION_PENDING**

## Mandatory decision fields
- ENTRY_HEAD = bcf46c5d82bc865317fa2761f84ca2b15a19911a
- ENTRY_TREE = 22dc2c4885d8249beffaf0e2a63b1b737adcf9e9
- Inherited anchors (byte-equivalent, not ancestors of HEAD):
  impl ad237001fdaa55f97278d38d396997020658cc0b; evidence 8758852fce1c4f9aff8227d7e790177c43f59d43.
  Manifest check: 3 C1 impl files + 15 C1 evidence files identical blob hashes at anchors vs HEAD.
- W1 new-target result: canonical gate PASSES new `bwa_correspondence` target:
  `PASS [14.correspondence] 32/32 cases compared (32 unique keys, outputs sha 0c97ba585d82); controls 19 verified; DM01–DM03 7 rejected; model 2da75493dff1 reference e8f0f33ea720`;
  overall `QUALIFICATION_VERDICT=PASS`, `EXIT=0` (receipts/vtk-gate-w1-bwa-target.log).
- Formal scope / assumptions: deterministic state-machine model of structured join
  (mode, invocation/job identity, phase, original deadline, owner/generation,
  observation outcome, publication/admission). Safety invariants SJ01–SJ09 proved
  (23 verified, 0 errors) + reachability/non-vacuity witnesses. Terminates at the
  deterministic decision policy; async runtime composition (provider dispatch,
  competing wake, subscription race, process timeout) is out of model scope and
  remains runtime-qualification work (W2).
- SJ/Q/mutant roster: SJ01–SJ09 proved; Q01–Q15 NOT executed (W2 pending);
  7 decision mutants proof-killed at intended lemmas (M01→SJ03_SoftThresholdNoDetach,
  M02→SJ03_NonOkAwaitNoDetach, M03→SJ02_PendingExcludesContinuation,
  M04→SJ05_ForeignIdentityInert, M05→SJ07_DeadlineNonExtension,
  M06→SJ08_UnrelatedAuthorityConserved, M07→SJ06_PublicationSingular).
  Executable-killed (Q14) discrimination NOT executed.
- Runtime authority used: production seam `createVscodeShellExecutor` /
  `structured-command-join-policy.ts` extracted and consumed; tsc EXIT=0.
  No new runtime-authority witness executed in W2.
- Baseline status: fresh incumbent canonical gate PASS (executed; 62 PASS) —
  receipts/vtk-gate-incumbent-baseline.log. Pre-existing background-state failures
  unchanged (not a C2 regression).
- Activation reachability: NOT activated. Structured-command-join NOT registered in
  dogfood profile; `activation-wiring-pending.patch` not applied; feature stays
  yield/default-off. dogfood-feature-conservation OK.
- QUALIFICATION_SUBJECT_HEAD = ba33b4d0308a7ce614e47fdd3b1e341902203c93
  QUALIFICATION_SUBJECT_TREE = 0332235bf1407a11c58624cef483d6b080e43a98
- Exact gates on subject: canonical gate PASS (EXIT=0); repository-hygiene PASS
  (18660 tracked paths, 0 ephemeral root fixtures); extension-typecheck EXIT=0;
  dogfood-feature-conservation OK.
- FINAL_HEAD = (this evidence commit) on top of ba33b4d03; source/tests/gate unchanged
  by this evidence-only commit (not re-claimed as newly tested).
- Stash/clean: `stash@{0}: On main: SEP01-baseline-vscode` untouched. One unexpected
  untracked artifact `tools/formal-verification/verification/harness_vtk05_correspondence-py/`
  (Dafny-generated Python build dir, owner/creation uncertainty) left untouched and
  NOT committed; reported, not deleted.
- HISTORICAL_INCIDENT_CAUSALITY = CAPTURE_INSUFFICIENT
- LIVE_QUALIFICATION = NOT_EXECUTED
- disposition = D2
- operator next action: (1) confirm W1 formal core acceptance; (2) authorize/rsume
  W2 runtime residuals Q01–Q15 and W3 dogfood activation (reconcile
  activation-wiring-pending.patch, wire registry, run positive+adversarial campaigns
  on a frozen QUALIFICATION_SUBJECT/HEAD); (3) operator live finite-job crossing soft
  threshold, explicit detach control, cancel/timeout, long VTK command after builder
  artifact produced (no VSIX build/install by agent).

## Residuals (named blockers / reopen condition for D1)
- W2 Q01–Q15 runtime composition witnesses NOT executed.
- W3 dogfood activation NOT landed (blocked by ACT rule: activation only after W1/W2
  pass).
- Q14 executable necessity NOT executed.
Reopen condition: complete W2 runtime witnesses (real production terminal-authority
consumption) and then W3 activation + integrated positive/adversarial gate on a frozen
subject. No enabled unqualified feature was landed.

## Decomposition
- Formal core + production policy binding + canonical target: QUALIFIED (W1).
- Runtime residuals W2: PENDING.
- Dogfood activation W3: PENDING (not landed).
