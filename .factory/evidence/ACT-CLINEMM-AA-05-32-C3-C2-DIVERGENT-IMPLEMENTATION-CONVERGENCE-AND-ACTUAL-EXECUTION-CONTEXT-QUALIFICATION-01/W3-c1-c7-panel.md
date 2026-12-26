# W3 — CONSOLIDATED FROZEN PER-KEY C1–C7 DIRECT PANEL

Subject: QUALIFYING_HEAD **ce007dcff** (CONVERGENCE_BASE 8ec9d953e + W2 bounded correction).
Runner: bun 1.4.4 (`/Volumes/UserData/Users/chistyakov/.bun/bin/bun`), vitest 4.1.10 darwin-arm64,
cwd `apps/vscode`, config `vitest.config.ts`.
This artifact freezes the per-key C1–C7 schema and the measured rows on the corrected subject.

## Per-key field schema (axes kept SEPARATE)

| axis | fields | meaning |
| --- | --- | --- |
| OUTCOME | providerOutcome / outcome, reason | the actual fixed-check child result (VERIFIED_AVAILABLE / OBSERVED_UNAVAILABLE / FAILED / INCONCLUSIVE / REFUSED) |
| INTAKE | acceptedDelta / intakeDelta, providerRecorded | whether the observed result was accepted into the readiness record |
| COUNTERS | attempted, started, providerStartsA / terminalStartsA | attempt != start (a refusal counts 0 starts) |
| DIAGNOSTIC | readiness, reason / readinessReason | the consumer classification (UNKNOWN / KNOWN_AVAILABLE / KNOWN_UNAVAILABLE) and its reason |
| AUTHORITY | carriesPermissionField, grantsAuthority, startsDelta | readiness conveys NO execution/write authority |

No raw environment value, path or secret appears in any observed record; canary/path presence is
recorded only as booleans.

## Per-key measured rows on the corrected subject

| Key | Witness rows (fresh, corrected subject) | Observed fields | Status |
| --- | --- | --- | --- |
| C1 | aa0524c2 (17), aa0527c1 (17), aa0531c1 (29: p1-authorized-positive, p2-absence-isolated); aa0532c3c2 P/N1/N2/N3 | P: providerOutcome=VERIFIED_AVAILABLE, providerRecorded=true, providerStartsA=1, terminalStartsA=1, launchArgCount=2, readiness=UNKNOWN, reason=EFFECTIVE_CONTEXT_UNESTABLISHED; N3: providerOutcome=OBSERVED_UNAVAILABLE, providerRecorded=true | MEASURED |
| C2 | aa0532c3c2 R02; aa0531c1 p3 refusal counters, p6 | R02: firstReason=configured_execution_environment_threw, secondKind=unavailable, recovered=false, identicalMaterialSameToken=false; p3: attempt=0, start=0, acceptedDelta=0 | MEASURED |
| C3 | aa0532c3 (8), aa0532c2 (33), aa0532c3c2 N1/R03 | N1: actualLaunched=a:0,b:1, readiness=UNKNOWN, reason=EFFECTIVE_CONTEXT_UNESTABLISHED; R03: completionRevisionInRequest=true, launchRevisionRetained=false, readiness=UNKNOWN | MEASURED |
| C4 | aa0532c3c2 E1 + C4 | E1: bindingShapeOpaque=true, bindingContainsCanary=false, bindingContainsPath=false, statusContainsCanary=false, statusContainsPath=false, launchCopyStillCarriesCanary=true, launchCopyPathEquals=true; C4: providerOutcome=VERIFIED_AVAILABLE, snapshotFrozen=true, snapshotKeyCount=2, childGotCanary=true, childGotAmbientHome=false, processPathUnchanged=true, ambientIsHostEnv=true | MEASURED |
| C5 | aa0531c1 p3-*/p4-*/p6, aa0524c2, aa0524c1, aa0532c3c2 R04 | R04: acceptedB=true, afterA=1, afterB=2, bindingsAfterB=ee:10,ee:11, readinessA=KNOWN_AVAILABLE, readinessB=KNOWN_UNAVAILABLE; stale/revoked/disposed/forged rows in p3/p4 | MEASURED |
| C6 | aa0532c3c2 C; aa0531c1 p5-readiness-not-admission, p4-read-no-new-launch; aa0527c1; **NEW: editor-write-scope-authority01 (12 tests)** | C: providerOutcome=VERIFIED_AVAILABLE, readiness=KNOWN_AVAILABLE, startsDelta=0, intakeDelta=0, carriesPermissionField=false; write-scope: Q03 sibling-repo edit REFUSED (approved=false, file unchanged), Q04 unrelated scratch external destination REFUSED (no dir created), Q05 symlink escape REFUSED, Q01/Q02 lawful in-scope edit/creation SUCCEED | MEASURED |
| C7 | aa0524c2 (exit0-without-identity, nonzero, timeout, already-aborted); aa0527c1 same family | outcome/reason/recorded distinct per class: INCONCLUSIVE, FAILED, INCONCLUSIVE, INCONCLUSIVE | MEASURED |

## C6 fresh measurement detail (the previously UNMEASURED part)

`editor-write-scope-authority01.test.ts` — `SdkInteractionCoordinator.handleRequestToolApproval` →
`evaluateEditMutationScope` → REAL executors. Run fresh on ce007dcff:

    RUN v4.1.10 /.../apps/vscode ; Test Files 1 passed (1) ; Tests 12 passed (12)

Contract: `may_mutate = valid_task_authority && every_effective_mutation_target_is_authorized &&
operation_approval_is_satisfied && existing_execution_constraints_are_satisfied`; Allow-all auto
approval is NOT repository authority; an out-of-scope or unresolvable destination is REFUSED before
any mutation and before any approval prompt.
This closes the "external/protected destination refusal and lawful in-scope control" obligation at
the INCUMBENT mutation-receiving boundary. The readiness status is not an admission authority
there either (it carries no permission field at all — C row above). No session evidence store was
read or written by any of these witnesses.
