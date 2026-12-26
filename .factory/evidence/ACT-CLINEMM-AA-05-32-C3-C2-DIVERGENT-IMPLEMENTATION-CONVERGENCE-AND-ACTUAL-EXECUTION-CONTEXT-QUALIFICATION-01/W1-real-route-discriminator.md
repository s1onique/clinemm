# W1 — Real-route discriminator on CONVERGENCE_BASE 8ec9d953e

ACT: ACT-CLINEMM-AA-05-32-C3-C2-DIVERGENT-IMPLEMENTATION-CONVERGENCE-AND-ACTUAL-EXECUTION-CONTEXT-QUALIFICATION-01

Subject: canonical CONVERGENCE_BASE 8ec9d953e76e4eeb7052a883f66132af753d66ac (no production edit made).
Witness: apps/vscode/src/sdk/aa0532c3c2.real-route-discriminator.witness.test.ts (new WITNESS ONLY).
Run: AA0532C3C2_OUT=<evidence>/W1-rows-raw.txt bun apps/vscode/node_modules/vitest/vitest.mjs run
     --root apps/vscode --config apps/vscode/vitest.config.ts
     src/sdk/aa0532c3c2.real-route-discriminator.witness.test.ts
Runner observed: vitest/4.1.10 darwin-arm64 (bun 1.4.4 executing).
Run result: 9 tests, 6 passed, 3 failed (the 3 failures are the contract-violation reproducers).

## What is driven (real production seams; no testbed, no new API)

- ordinary route: createVscodeExtraTools(VscodeExtraToolsOptions) -> real `run_commands`
  (createVscodeRunCommandsTool) -> real foreground path executeForeground ->
  real launch boundary terminalManager.runCommand(terminalInfo, terminalCommand) ->
  real AA-05-24 consumer deriveContextBoundToolchainReadiness /
  formatToolchainReadinessStatusLines (lines appended to the terminal result).
- trusted receipt: real createToolchainVerificationProducer over the real fixed-check
  boundary (execFile shell:false) with createHostExecutionEnvironmentProvider.
- terminal transport substituted by a fixture that DRIVES the real launch boundary and
  MEASURES ACTUAL CHILD CONSUMPTION: it spawns the exact command text it received with
  an env IT chooses and records which inert fixture child actually started (append-only
  start sentinel per fixture directory).

MEASURED FACT (N2 row): production handed exactly 2 arguments to runCommand —
(terminalInfo, command). No environment and no binding cross the launch boundary.
The binding the ordinary request states comes from the host-owned provider's memoised
snapshot (extension-host process.env in production: provenance default-ambient).

## Raw rows (verbatim, W1-rows-raw.txt)

```
AA0532C3C2_W1|P|providerOutcome=VERIFIED_AVAILABLE|providerRecorded=true|providerStartsA=1|terminalStartsA=1|launchArgCount=2|readiness=KNOWN_AVAILABLE|reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE
AA0532C3C2_W1|N1|providerOutcome=VERIFIED_AVAILABLE|actualLaunched=a:0,b:1|readiness=KNOWN_AVAILABLE|reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE
AA0532C3C2_W1|N2|providerOutcome=VERIFIED_AVAILABLE|launchArgCount=2|launchCommandChars=22|readiness=KNOWN_AVAILABLE|reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE
AA0532C3C2_W1|N3|providerOutcome=OBSERVED_UNAVAILABLE|providerRecorded=true|readiness=KNOWN_UNAVAILABLE|reason=TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE
AA0532C3C2_W1|C|providerOutcome=VERIFIED_AVAILABLE|readiness=KNOWN_AVAILABLE|startsDelta=0|intakeDelta=0|carriesPermissionField=false
AA0532C3C2_W1|R02|sameTokenAfterMaterialChange=true|materialStaleA=true|materialB=false|firstReason=configured_execution_environment_threw|secondKind=unavailable|recovered=false|identicalMaterialSameToken=false
AA0532C3C2_W1|R03|providerOutcome=VERIFIED_AVAILABLE|childStarted=true|completionRevisionInRequest=true|launchRevisionRetained=false|readiness=UNKNOWN|reason=CONFIGURATION_CHANGED
AA0532C3C2_W1|R04|acceptedB=true|afterA=1|afterB=1|bindingsAfterB=ee:11|readinessA=UNKNOWN|reasonA=WRONG_EFFECTIVE_CONTEXT|readinessB=KNOWN_UNAVAILABLE
AA0532C3C2_W1|E1|bindingShapeOpaque=true|bindingContainsCanary=false|bindingContainsPath=false|statusContainsCanary=false|statusContainsPath=false|launchCopyStillCarriesCanary=true|launchCopyPathEquals=true
```

## Classification (per case)

| Key | Expectation | Measured | Classification |
| --- | --- | --- | --- |
| P | KNOWN_AVAILABLE when A-equivalent material actually launched | KNOWN_AVAILABLE; provider child started a:1, terminal child started a:1 | CONSERVED (positive control in a fixture-chosen equivalent context; the equivalence was chosen by the fixture, production did not bind it) |
| N1 | UNKNOWN for A receipt when B (same labels) actually launched | readiness=KNOWN_AVAILABLE; actualLaunched a:0,b:1 | RED_REPRODUCED |
| N2 | UNKNOWN when the actual terminal launch context is unobservable/unbound; no fabricated binding | readiness=KNOWN_AVAILABLE; launchArgCount=2 (production passes no env/binding) | RED_REPRODUCED |
| N3 | KNOWN_UNAVAILABLE for verified absence on a matching route | KNOWN_UNAVAILABLE | CONSERVED |
| C | no new execution/intake, no admission grant for status-only | startsDelta=0, intakeDelta=0, carriesPermissionField=false | CONSERVED |
| R02 | measure lifetime/refresh facts | memoised snapshot (stale after material change), memoised unavailable (no recovery), independent equivalent providers get distinct tokens | CONSERVED_NOT_REPRODUCED (design: one frozen snapshot per provider instance; recorded as observation) |
| R03/F07 | request built from completion-time state vs admitted launch capture | completionRevisionInRequest=true, launchRevisionRetained=false, reason=CONFIGURATION_CHANGED | DEMONSTRATED (F07): the request is constructed from completion-time current state; consequence is fail-closed here |
| R04 | B must not displace still-eligible A where labels match | afterA=1, afterB=1, bindingsAfterB=ee:11; readinessA=UNKNOWN reasonA=WRONG_EFFECTIVE_CONTEXT | RED_REPRODUCED |
| E1 | opaque identity, no raw env/path/canary in public rows | binding shape `ee:<n>`; no canary/path in binding or status; launch copy still carries the secret-canary string | CONSERVED (opaque token); the launch copy still carries string env values |

## Toolchain preflight (observed; no silent substitution)

| Tool | Declared | Observed | Note |
| --- | --- | --- | --- |
| Bun | 1.4.2 | 1.4.4 at /Volumes/UserData/Users/chistyakov/.bun/bin/bun (not on PATH) | MISMATCH (operator provisioning/exception required) |
| Node | 22 | v22.22.3 at /nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node (not on PATH) | major matches; vitest ran under bun |
| Dafny | 4.11.0 pinned | NOT FOUND (/nix/store has only fake-gradlew-for-dafny; no dafny/audit binary) | BLOCKED PREREQUISITE for W4 formal receipts |
| z3 | 4.16.0 pinned | not located in this preflight | BLOCKED PREREQUISITE for W4 |

Consequence: W4 formal verify/audit/mutation/oracle receipts cannot be produced on this
host without the pinned Dafny 4.11.0 (and solver) provisioned by the operator.

## Source identity of the W1 measurement

| Fact | Value |
| --- | --- |
| CONVERGENCE_BASE HEAD | 8ec9d953e76e4eeb7052a883f66132af753d66ac |
| HEAD tree | 4c301bfe84baec84f67b50932a5a9e823f0345a4 |
| Production edit during W1 | none (new witness only) |
| Witness SHA-256 | 15106e4f9db7431ffcfff8b83ef5d45783b7e6fdf70236998e75a3f670875470 |
| Witness path | apps/vscode/src/sdk/aa0532c3c2.real-route-discriminator.witness.test.ts |
| Raw rows | W1-rows-raw.txt (verbatim above) |
| Run exit | 1 (3 expected contract-violation reproducers FAIL) |

