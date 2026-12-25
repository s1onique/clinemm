# ACT-CLINEMM-AA-05-26-C1-GENERIC-EXECUTION-AND-STRUCTURED-RESULT-CLOSURE-01 — Manifest

## Custody (W0)
- ENTRY HEAD 064028b1978970f091ec54b55b8817f41c61734e / tree e1c074bc4ff5f4dbd51a85886d8e10bd3ddfbf87; clean tracked state.
- Predecessor bundle SHA256SUMS 16/16 OK; frozen Dafny digests preserved; corpus denominator 85 unchanged.

## Source seams and scope
- A: apps/vscode/src/sdk/vscode-run-commands-tool.ts (run_commands, backgroundExec) + apps/vscode/src/sdk/command-status-tool.ts (command_status) + real CommandJobManager. PRODUCTION_DELTA=NONE (incumbent result fidelity sufficient).
- B: apps/vscode/src/sdk/structured-data-inspection.ts + structured-data-inspection-tool.ts (registered inspect_json). PRODUCTION_DELTA = minimal additive pure `project` mode + repaired record-scan one-hit-before-unscanned-suffix false uniqueness.

## Witness (real registered seams)
- apps/vscode/src/sdk/aa0526c1.generic-execution-and-structured-results.witness.test.ts — 18/18 pass.

## Formal (W3)
- tools/formal-verification/verification/aa0526c1.generic-execution-and-structured-results.dfy — includes immutable parent; 40 verified / 0 errors (dafny 4.11.0). Parent standalone 97 verified / 0 errors.
- tools/formal-verification/verification/aa0526c1.generic-execution-and-structured-results.oracle.dfy — compiled oracle (24 rows).
- w2/compare-rows.py — independent comparator: 13 production keys compared PASS; 11 model-only reported separately; 4/4 sensitivity controls reject perturbations.
- w2/make-mutants.py — base green; 7/7 one-change semantic mutants rejected.

## Gates (W4)
- repository-hygiene EXIT=0 (see w4/repository-hygiene.log).
- extension-typecheck TSC_EXIT=0 (see w4/extension-typecheck.log).

## Classification
MODEL_SELECTION NOT_EXECUTED; LIVE NOT_OBSERVED; ARTIFACT UNBOUND; UX_IMPROVEMENT UNMEASURED.
