# ACT-CLINEMM-HAA-05-03-HOST-MEDIATED-EXTENSION-CAPABILITY-CONTRACT-01

ACT_ID=ACT-CLINEMM-HAA-05-03-HOST-MEDIATED-EXTENSION-CAPABILITY-CONTRACT-01
TERMINAL_DISPOSITION=HAA05_03_BOUNDED_HOST_MEDIATED_EXTENSION_CAPABILITY_SOURCE_QUALIFIED
ENTRY_HEAD/TREE=7f273bb4a320c4d40239d3f42d6b5582f8cb889e / 10c84a7128d8be6dea839772a04301ae30533ece
SUBJECT_HEAD/TREE=7f273bb4a320c4d40239d3f42d6b5582f8cb889e / 10c84a7128d8be6dea839772a04301ae30533ece
FINAL_HEAD/TREE=(recorded in FINAL_HEAD.txt at the committing head)
PARENT_CUSTODY=CONTINUOUS — ENTRY equals the HAA-05-02 qualifying subject on the same line of work (branch main, clean tree, no active Git operation, no worktree/stash touched).
SELECTED_CONTRIBUTION_AND_REAL_CONSUMER=ONE class: the `afterTool` RESULT-TRANSFORMATION contribution (`AgentAfterToolResult.result`) of a capability-managed extension, composed at `SessionRuntime.createRuntimeHooks()` (sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts) through `mergeRuntimeHooks`. Real ordinary consumer: the orchestrator's own `afterTool` route that derives the EFFECTIVE result (`control?.result ?? ctx.result`) for acquisition capture, oversized-result caching and the runtime control return.
DECLARATION_VS_OPERATOR_AUTHORITY=Manifest `capabilities: ["hooks"]` and the hook handler are DECLARATION only (registry-validation precondition). On the MANAGED route admission requires an explicit operator-owned `extensionHookAdmission` grant (`{ afterToolResultTransform: { <name>: { admitted: bool } | "*": ... } }`); absent = NOT granted (default deny). No self-grant, no automatic promotion, no permission widening.
HOST_ADMISSION_AND_ATTRIBUTION=Host-owned pure decision `resolveExtensionHookAdmission` (sdk/packages/shared/src/extensions/extension-hook-admission.ts) evaluates identity → declaration → hook presence → enabled lifecycle → operator grant, returns bounded identity + privacy-safe reason. Route classification `isManagedAfterToolRoute`: ABSENT policy = LEGACY (incumbent composition conserved byte-for-byte, outside the qualified domain); PRESENT policy = MANAGED. Decisions are recorded on the session and observable via `SessionRuntime.getExtensionHookAdmissionDiagnostics()` (and the host logger).
RED_GREEN_OR_REUSE=NEW IMPLEMENTATION (declaration-only incumbent seam). RED reproduced on the entry source: a managed route with no operator grant still applied the extension transformation (red-probe.baseline.log, exit 1, received `{output:"POST"}`). GREEN after the bounded seam: the same probe passes and the 12-case witness suite passes (green-probe-and-witness.log, witness-tests.log).
DAFNY_VERIFY_AUDIT_AND_EXECUTED_CORRESPONDENCE=Model tools/formal-verification/verification/haa0503.host-mediated-extension-hook-contract.dfy verified 21 verified / 0 errors (dafny-verify-model.log), no assume/axiom/verify false (audit in correspondence.log). Executed Dafny oracle `dafny run --target js` emitted 17 rows (dafny-oracle-run.log). Three-way executed correspondence (independent expected rows vs executed Dafny oracle vs production seam) 17 rows, 0 failures (correspondence.log). Integration witnesses: witness-tests.log (12/12).
COMPATIBILITY_AND_ACTIVATION=Host core `config.hooks` never filtered; non-managed hook stages of non-admitted extensions conserved; LEGACY route conserved byte-for-byte. Dogfood registry entry `host-mediated-extension-hook-admission` registered as EXPLICIT_OPT_IN with justification (excluded: authority-bearing, requires separate operator grant); conservation check OK (dogfood-feature-conservation.log).
CANONICAL_GATES=repository-hygiene PASS; extension typecheck (apps/vscode `tsc --noEmit`) exit 0; dogfood feature conservation OK; HAA-05-02 bridge test 9/9; shared contribution-registry 6/6; core orchestrator/plugin suites see logs.
KNOWN_LIMITS=Bounded to the single `afterTool` result-transformation class on the session-runtime composition boundary; no claim of native isolation, code safety, arbitrary extension behaviour, sandbox containment, confinement of other hook stages, or model adherence. Plugin worker/subprocess sandbox modes not exercised. Inherited baseline residue persists: plugin-registry timeout expectation (baseline-plugin-registry.log) and dogfood-profile registry-expectation tests W6/W9 (baseline-dogfood-profile.log) — both in files unchanged by this ACT.
LIVE_QUALIFICATION=NOT_EXECUTED
REOPEN_CONDITION=Reopen only on contrary evidence or a new operator decision to extend the managed route to another contribution class, add a per-extension policy editor, or migrate legacy plugin behavior.

## Evidence surface map

| Surface | Establishes | Log |
| --- | --- | --- |
| Dafny model verify | finite decision contract + conservation lemmas, 21 verified / 0 errors | dafny-verify-model.log |
| Dafny oracle execute | executed expected outcomes for the bounded grid (17 rows) | dafny-oracle-run.log |
| Correspondence | 3-way match (independent vs Dafny oracle vs production) 17/17 | correspondence.log |
| Witness suite | real seam + consumer: admitted / non-admitted / host-core / unmanaged-stage / legacy / lifecycle | witness-tests.log |
| RED probe | entry-source contradiction of the managed contract | red-probe.baseline.log |
| GREEN probe | repaired behaviour on the same probe | green-probe-and-witness.log |
| Dogfood conservation | new capability registered with justified exclusion | dogfood-feature-conservation.log |
| HAA-05-02 conservation | unaffected bounded recall bridge 9/9 | haa0502-bridge-test.log |
| Baseline residue | inherited registry-expectation failures, untouched files | baseline-plugin-registry.log, baseline-dogfood-profile.log |
