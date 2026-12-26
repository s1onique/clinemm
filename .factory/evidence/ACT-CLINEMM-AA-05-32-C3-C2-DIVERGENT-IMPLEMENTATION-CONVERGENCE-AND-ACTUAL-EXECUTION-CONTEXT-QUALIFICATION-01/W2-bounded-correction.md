# W2 — Bounded, RED-gated correction of the W1-reproduced defects

Subject: canonical CONVERGENCE_BASE 8ec9d953e76e4eeb7052a883f66132af753d66ac plus the bounded
correction below. No commit made yet (W5 owns the commit).

## Reproduced REDs being repaired (from W1)

| Key | W1 classification | Defect |
| --- | --- | --- |
| N1 | RED_REPRODUCED | A's trusted receipt promoted a label-identical DIFFERENT effective context (child b:1 started, a:0) to KNOWN_AVAILABLE |
| N2 | RED_REPRODUCED | An unobservable/unbound terminal launch (measured: `runCommand(terminalInfo, command)` = 2 args, no env) still reported KNOWN_AVAILABLE from the host provider's memoised snapshot |
| R04 | RED_REPRODUCED | A different-binding observation displaced a still-eligible one (afterB=1) so A's readiness collapsed to UNKNOWN |

Conserved / unrepaired (per W1): P, N3, C, R02, R03, E1.

## Correction 1 — launch provenance (site: request construction, vscode-run-commands-tool.ts)

The AA-05-32-C3-C1 ordinary side asserted `effectiveBinding` at COMPLETION time from the
host-owned execution-environment provider (`resolveToolchainEffectiveBinding`). W1 measured
that the foreground terminal launch receives NO environment and NO binding, so the asserted
binding was never the context the child consumed.

- `buildToolchainReadinessRequest` no longer consumes a provider binding; it takes
  `effectiveContextUnestablished?: boolean` and carries it into the request context.
- The foreground call site passes `effectiveContextUnestablished: true`.
- `toolchain-readiness-diagnostic.ts`: new additive context field
  `effectiveContextUnestablished`, new reason token `EFFECTIVE_CONTEXT_UNESTABLISHED` and
  its operator next step; sanitizeContext preserves the flag; `classifyToolReadiness`
  WITHHOLDS (UNKNOWN) after the empty-observation check when the flag is set — no
  observation, bound or label-only, can promote an unestablished launch context.
- Fail-closed configured resolution and cross-binding rejection are UNCHANGED (C3 conserved).

## Correction 2 — same-label displacement (site: supersession key, toolchain-readiness-observation-provider.ts)

`recordHostObservation` superseded by (tool, environment, packageIdentity,
configurationRevision) WITHOUT the effective binding, so a different effective context
removed a still-eligible observation. The supersession key now INCLUDES the effective
binding: same-binding supersession is conserved exactly, different bindings coexist.

## Changed production files (bounded) and hashes

| File | SHA-256 (after correction) |
| --- | --- |
| apps/vscode/src/sdk/vscode-run-commands-tool.ts | 32a6a4a9fc8bb17c8ec084b5da819f45b374e2b50abdae3145e9ce4d49d570f9 |
| apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts | 56eb2db2d6b88d671dc5c692481bb81dd585f1e3279ae4ac08a49f1e91f61d76 |
| apps/vscode/src/sdk/toolchain-readiness-observation-provider.ts | 2a411ee5901d527827732a505ba694a59cf29b12e2f0719a486808261b8b1112 |
| apps/vscode/src/sdk/aa0532c3c2.real-route-discriminator.witness.test.ts (witness) | 6c45e17f2268579c7df357eda96101c862f905a537358006ccf5f495e41ba545 |

## Same-case GREEN (corrected tree), raw rows W2-rows-raw.txt

Run: bun node_modules/vitest/vitest.mjs run --config vitest.config.ts
     src/sdk/aa0532c3c2.real-route-discriminator.witness.test.ts   (from apps/vscode)
Result: 9 tests passed, 9 passed (vitest 4.1.10, bun 1.4.4).

```
AA0532C3C2_W1|P|providerOutcome=VERIFIED_AVAILABLE|providerRecorded=true|providerStartsA=1|terminalStartsA=1|launchArgCount=2|readiness=UNKNOWN|reason=EFFECTIVE_CONTEXT_UNESTABLISHED
AA0532C3C2_W1|N1|providerOutcome=VERIFIED_AVAILABLE|actualLaunched=a:0,b:1|readiness=UNKNOWN|reason=EFFECTIVE_CONTEXT_UNESTABLISHED
AA0532C3C2_W1|N2|providerOutcome=VERIFIED_AVAILABLE|launchArgCount=2|launchCommandChars=22|readiness=UNKNOWN|reason=EFFECTIVE_CONTEXT_UNESTABLISHED
AA0532C3C2_W1|N3|providerOutcome=OBSERVED_UNAVAILABLE|providerRecorded=true|readiness=UNKNOWN|reason=EFFECTIVE_CONTEXT_UNESTABLISHED
AA0532C3C2_W1|C|providerOutcome=VERIFIED_AVAILABLE|readiness=KNOWN_AVAILABLE|startsDelta=0|intakeDelta=0|carriesPermissionField=false
AA0532C3C2_W1|R02|sameTokenAfterMaterialChange=true|materialStaleA=true|materialB=false|firstReason=configured_execution_environment_threw|secondKind=unavailable|recovered=false|identicalMaterialSameToken=false
AA0532C3C2_W1|R03|providerOutcome=VERIFIED_AVAILABLE|childStarted=true|completionRevisionInRequest=true|launchRevisionRetained=false|readiness=UNKNOWN|reason=EFFECTIVE_CONTEXT_UNESTABLISHED
AA0532C3C2_W1|R04|acceptedB=true|afterA=1|afterB=2|bindingsAfterB=ee:10,ee:11|readinessA=KNOWN_AVAILABLE|reasonA=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE|readinessB=KNOWN_UNAVAILABLE
AA0532C3C2_W1|E1|bindingShapeOpaque=true|bindingContainsCanary=false|bindingContainsPath=false|statusContainsCanary=false|statusContainsPath=false|launchCopyStillCarriesCanary=true|launchCopyPathEquals=true
```

(Rows appear twice in the raw file; the labelled case rows are identical.)

Per-case result vs W1:

| Key | W1 | W2 (corrected) | Disposition |
| --- | --- | --- | --- |
| N1 | KNOWN_AVAILABLE | UNKNOWN / EFFECTIVE_CONTEXT_UNESTABLISHED | REPAIRED, same case GREEN |
| N2 | KNOWN_AVAILABLE | UNKNOWN / EFFECTIVE_CONTEXT_UNESTABLISHED | REPAIRED, same case GREEN |
| R04 | afterB=1, statusA UNKNOWN | afterB=2, bindings ee:10+ee:11, readinessA KNOWN_AVAILABLE, readinessB KNOWN_UNAVAILABLE | REPAIRED, same case GREEN |
| C | KNOWN_AVAILABLE consumer | unchanged | CONSERVED (independently bound consumer positive control) |
| R02 | memoised snapshot/unavailable, distinct tokens | unchanged | CONSERVED |
| E1 | opaque ee:<n>, no canary/path | unchanged | CONSERVED |
| P | KNOWN_AVAILABLE | UNKNOWN / EFFECTIVE_CONTEXT_UNESTABLISHED | CHANGED to explicit ROUTE-WITHHOLDING control (receipt VERIFIED_AVAILABLE and terminal start 1 conserved) |
| N3 | KNOWN_UNAVAILABLE | UNKNOWN / EFFECTIVE_CONTEXT_UNESTABLISHED | CHANGED to withheld control (producer OBSERVED_UNAVAILABLE conserved) |
| R03/F07 | reason CONFIGURATION_CHANGED | request still built at completion time (header config=profile:other), entry withheld | F07 masked by withholding; no stale relabel possible |

The three changed expectations are the ACT-permitted "explicit route withholding control"
substitution for an obsolete declared-equivalence expectation: the foreground terminal
route's effective context is not established (measured, W1), so the route withholds.

## Isolated ablation (performed in an isolated copy; shared tracked files NEVER reverted)

Copy: .tmp-ablation/apps/vscode (rsync of apps/vscode excluding node_modules, node_modules
symlinked to the real one, sdk symlinked) — removed after the experiment.

| Ablation | Site reverted (in the copy ONLY) | Observed | Result |
| --- | --- | --- | --- |
| A1 | vscode-run-commands-tool.ts restored to git HEAD bytes | 9 tests, 5 failed (P, N1, N2, N3, R03); N1/N2 back to KNOWN_AVAILABLE / TRUSTED_OBSERVATION_OBSERVED_AVAILABLE | intended failure reproduced (semantic, not syntax/type) |
| A1 restore | corrected bytes copied back | 9/9 passed | byte-exact restore GREEN |
| A2 | toolchain-readiness-observation-provider.ts restored to git HEAD bytes | 9 tests, 1 failed (R04: statusA UNKNOWN, expected KNOWN_AVAILABLE) | intended failure reproduced |
| A2 restore | corrected bytes copied back | 9/9 passed | byte-exact restore GREEN |

## Open state handed to W3

The correction changes the ordinary foreground route's readiness from a fabricated positive
to withheld. Incumbent witnesses that assert a positive readiness through the same ordinary
route (aa0524c1, aa0524c2, aa0527c1, aa0531c1, aa0532c3, aa0532c2, aa0524) must be re-run in
W3 and each obsolete declared-equivalence expectation re-expressed as a route-withholding
control (producer/consumer positives retained) — NOT weakened silently.

