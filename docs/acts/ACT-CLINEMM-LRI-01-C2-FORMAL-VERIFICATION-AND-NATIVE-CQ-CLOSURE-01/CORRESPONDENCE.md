# W3 — Part 1: FROZEN canonical scenario roster (BEFORE any outcome is read)

ACT: ACT-CLINEMM-LRI-01-C2-FORMAL-VERIFICATION-AND-NATIVE-CQ-CLOSURE-01

Status: **FROZEN — NOT EXECUTED.** The roster below is frozen before any observation.
It is the only admissible key space for the W3 strict comparator. No outcome has been
read, and no observed record exists.

## Frozen model / harness identity

| Item | Value |
| --- | --- |
| Model | `tools/formal-verification/verification/lri01.fleet-readonly-assurance.dfy` |
| Model sha256 | `1879288f586d285eddddc616b04a64624058e68f891053a319329a9646a1da94` |
| Mutant roster | `tools/formal-verification/verification/lri01.fleet.mutants.mjs` (16 rows, M01–M16) |
| Toolchain | dafny 4.11.0, z3 4.16.0, node v22.22.3 (pinned devshell) |
| Production subject | frozen control-seam closure, 54 blobs byte-identical to C7 `911f6aab…` |
| Roster schema version | `lri01.c2.correspondence/1` |

## Frozen record shape

Each record is a closed, typed keyed row:

```
{
  schemaVersion: "lri01.c2.correspondence/1",
  caseKey:       string        // one of the keys below
  fIds:          string[]      // F rows this key exercises
  mutantKeys:    string[]      // M ids this key is the discriminator for (may be [])
  evidenceClass: "REAL_FS" | "REAL_PROC" | "REAL_TRANSPORT" | "REAL_PRODUCTION_SEAM" | "SYNTHETIC_REAL"
  input:         object        // the scenario input facts ONLY
  outcome:       object        // closed typed outcome fields (below)
  provenance:    { collector, runtimeClass, commandArgv, sourceDigest, rosterDigest }
}
```

**Closed outcome fields (types fixed):**

| Field | Type | Meaning |
| --- | --- | --- |
| `result` | `"success" \| "failure"` | closed, never null |
| `failureKind` | `string \| null` | the exact `ControlSeamFleetFailureKind`; `null` iff `result=="success"` |
| `selectedIdentity` | `string \| null` | full incarnation id |
| `echoedIdentity` | `string \| null` | authenticated responder identity |
| `payloadPresent` | `boolean` | payload presence, never inferred |
| `projection` | `object \| null` | normalized shared projection facts |
| `sessionBound` | `boolean \| null` | session relation |
| `published` | `boolean \| null` | ownership/publication truth (C02/C07) |
| `completeness` | `"complete" \| "truncated" \| null` | scan/result coverage truth |
| `settlement` | `"settled" \| "expired" \| null` | deadline/queue settlement |
| `protectedStateBefore` / `protectedStateAfter` | `object` | independently observed, C06 only |
| `artifactFootprint` | `object \| null` | `{transportDirCreated, registrationPublished}` |

Missing is NEVER turned into `null`, `false` or empty. A field the scenario does not
observe is omitted from `outcome` and recorded in the key's declared field list.

## Frozen normative rules

**N1 — Roster equality.** The comparator requires exact set equality on `caseKey`:
no missing, no extra, no duplicate. Any divergence is a hard failure.

**N2 — Normalization (fixed BEFORE execution).** Normalization removes ONLY:
- the fleet-only transport envelope key `observedVia`;
- opaque per-run temp root prefixes (a single fixed rewrite `$TMPROOT -> <TMPROOT>`);
- opaque random incarnation ids where the scenario declares them nondeterministic
  (rewritten to `<ID#n>` preserving EQUALITY/INEQUALITY relations within a case).
Nothing else. Identity equality/inequality, failure kind, payload presence, session
relation, ownership truth, bound/settlement and protected-state differences are
PRESERVED. Normalizing away a failing value is prohibited.

**N3 — Oracle input discipline.** The compiled Dafny oracle receives ONLY the scenario
input facts and the declared environmental premise. It never receives the expected
production response, a production verdict Boolean, or any comparator-derived field.

**N4 — No mirror implementation.** The collector calls production entrypoints. It does
not duplicate branch decisions, forge authority projections or mock the internals it
compares.

**N5 — Evidence class honesty.** Rows that use a synthetic authority leaf are
`SYNTHETIC_REAL` and say so. No `INSTALLED_LIVE` and no `GUI` claim is made.


## Frozen roster — C01 identity (F01)

| caseKey | F | mutantKeys | input facts | expected outcome fields |
| --- | --- | --- | --- | --- |
| `C01.sameLabel.distinctIds.positive` | F01 | M01 | two incarnations, equal `workspaceLabel`, distinct full ids; request the exact one | `result=success`, `selectedIdentity==echoedIdentity`, `payloadPresent=true` |
| `C01.sameLabel.otherResponder.refused` | F01 | M01 | same label, distinct ids; responder authenticates the OTHER id | `result=failure`, `failureKind=IdentityMismatch` |
| `C01.unknownId.refused` | F01 | — | requested id absent from discovery | `result=failure`, `failureKind=UnknownInstance` |
| `C01.staleId.newLiveId.refused` | F01 | M02 | withdrawn/stale old id requested; a different live incarnation answers | `result=failure`, `failureKind=IdentityMismatch` |
| `C01.registrationIsNotAuth.refused` | F01 | M01 | registration present and advertised, responder echoes nothing | `result=failure`, `failureKind=IdentityMismatch` |
| `C01.noFallback.toSibling.refused` | F01 | M10 | target missing, healthy sibling discovered | `result=failure`, `failureKind=IdentityMismatch` |

## Frozen roster — C02 lifecycle / ownership (F02)

| caseKey | F | mutantKeys | input facts | expected outcome fields |
| --- | --- | --- | --- | --- |
| `C02.ownedSuccess.published` | F02 | — | acquire -> listen -> alias -> publish all succeed | `published=true` |
| `C02.failAfterListen.noReady` | F02 | M03 | acquisition+listen complete, alias/publish do not | `published=false` |
| `C02.unsafeBoundary.noUnlink` | F02 | M05 | boundary check refused; own + foreign sentinel in the discovery tree | `published=false`, foreign sentinel bytes unchanged |
| `C02.siblingConserved.afterWithdraw` | F02 | M05 | own record withdrawn; sibling sentinel observed | sibling bytes unchanged |
| `C02.disposeInterleave.noLatePublish` | F02 | M06 | queued start resumes after dispose / generation change | `published=false` |
| `C02.canonicalB.direct.stable` | F02 | M04 | direct roots, canonical B stable | bind pathname derived from B unchanged |
| `C02.discoveryP.redirected.bridgeSubstitution` | F02 | M04 | P redirected (bridge component substituted), B stable | bind pathname unchanged; foreign sentinel intact |

## Frozen roster — C03 permission / authority (F03)

| caseKey | F | mutantKeys | input facts | expected outcome fields |
| --- | --- | --- | --- | --- |
| `C03.unenrolled.dogfood.reachableNotPermitted` | F03 | M07 | profile=dogfood, no enrollment | permission denied, not enabled |
| `C03.enrolled.dogfood.enabled` | F03 | — | profile=dogfood, enrolled | enabled (permitted) |
| `C03.explicitOff.winsEitherProfile` | F03 | M07 | explicit disable override in both profiles | not reachable, client permission false |
| `C03.routeUnvalidated.beforeBearer` | F03 | — | unvalidated route, read bearer | `failureKind=Refused` (route), never credential load |
| `C03.writeBearer.deniedOnRead` | F03 | M08 | read status request with write/missing bearer | refused, `result=failure` |
| `C03.forbiddenMutation.denied` | F03 | M08 | authenticated mutation/approval route | refused, authority state unchanged |
| `C03.siblingInstance.denied` | F03 | M08 | request aimed at another instance's authority | refused, other-instance authority unchanged |


## Frozen roster — C04 routing / projection (F04, F05)

| caseKey | F | mutantKeys | input facts | expected outcome fields |
| --- | --- | --- | --- | --- |
| `C04.validTarget.validSession.routed` | F04 | — | protocol supported, echo=selected, same connection, session matches | `result=success`, provenance=selected |
| `C04.identityMismatch.refused` | F04 | M09 | same selected path, wrong incarnation echo | `failureKind=IdentityMismatch` |
| `C04.differentConnection.refused` | F04 | M09 | identity handshake and read on different connections | `failureKind=Refused` |
| `C04.unsupportedProtocol.refused` | F04 | — | protocol != supported | `failureKind=ProtocolUnsupported` |
| `C04.sessionMismatch.refused` | F04 | M10 | requested session != responder session | `failureKind=Refused` |
| `C04.stalePayload.refused` | F04 | M09 | payload provenance = another identity | `failureKind=IdentityMismatch` |
| `C04.fixedVsFleet.projectionEqual` | F05 | M12 | equal authoritative facts, fixed and fleet views | normalized projections exactly equal |
| `C04.coldAuthenticatedAbsence` | F05 | M11 | responder authenticated, reports no run | state=ColdAbsent, no invented active/terminal task |
| `C04.unavailableAuthority` | F05 | M11 | authority unreadable | state=UnavailableRes, distinguishable from cold |

## Frozen roster — C05 bounds (F06)

| caseKey | F | mutantKeys | input facts | expected outcome fields |
| --- | --- | --- | --- | --- |
| `C05.resultLimit.truncated` | F06 | M13 | more items than limit | `completeness=truncated`, result count <= limit |
| `C05.resultLimit.clampedToMax` | F06 | M13 | requested limit > 50 | clamped to 50 |
| `C05.candidateCap.truncated` | F06 | — | more candidates than 64 | scan capped at 64 |
| `C05.fileRead.overflowRefused` | F06 | — | leaf size > accepted byte bound | refused, never truncated into a plausible record |
| `C05.directKnownId.beyondScan` | F06 | — | scan truncated, known id requested directly | still resolved |
| `C05.poolWidth.bounded` | F06 | M14 | 10 pending peers, width 4 | max in-flight <= 4 |
| `C05.expiredQueue.noStart` | F06 | M15 | queued work whose deadline passed | `settlement=expired`, `failureKind=Timeout` |
| `C05.latePayload.rejected` | F06 | M15 | payload arrives after the deadline | `result=failure`, `failureKind=Timeout` |
| `C05.failureIsolated.perTarget` | F06 | — | one failing target beside a healthy one | healthy target still success |

## Frozen roster — C06 observation noninterference (F07)

| caseKey | F | mutantKeys | input facts | expected outcome fields |
| --- | --- | --- | --- | --- |
| `C06.listFleet.protectedStateConserved` | F07 | M16 | list fleet | `protectedStateBefore == protectedStateAfter` |
| `C06.inspectTarget.protectedStateConserved` | F07 | M16 | inspect target | identical |
| `C06.capabilities.noAuthorityGranted` | F07 | M16 | capabilities request | activation/approval unchanged |
| `C06.disabled.emptyArtifactFootprint` | F07 | — | disabled path | `artifactFootprint={transportDirCreated:false, registrationPublished:false}` |
| `C06.enabled.publishes.contrast` | F07 | — | enabled path | footprint true/true (contrast) |
| `C06.noPeerEviction` | F07 | — | list/inspect with peers present | peer records present after |

## Frozen roster — C07 transport lifetime premise (F02)

| caseKey | F | mutantKeys | input facts | expected outcome fields |
| --- | --- | --- | --- | --- |
| `C07.direct.bun.lifetime` | F02 | — | existing T1 direct row, Bun runtime | `listening=false`, native handle gone, foreign sentinel preserved |
| `C07.bridge.bun.lifetime` | F02 | — | existing T1 bridge row, Bun runtime | same |
| `C07.direct.electronAsNode.lifetime` | F02 | — | existing T1 direct row, installed extension-host run as Node | same |
| `C07.bridge.electronAsNode.lifetime` | F02 | — | existing T1 bridge row, Electron-as-Node | same |
| `C07.naturalExit.foreignSentinelIntact` | F02 | — | natural child exit with foreign sentinel present | sentinel bytes preserved before and after exit |

C07 is a PREMISE/correspondence row for F02, not another transport redesign. Existing O2
safety witnesses are conserved. Runtime classes are recorded as observed.

## Mutant-key coverage

Every mutant key M01–M16 appears as the discriminator of at least one frozen key:
M01 `C01.sameLabel.otherResponder.refused`; M02 `C01.staleId.newLiveId.refused`;
M03 `C02.failAfterListen.noReady`; M04 `C02.discoveryP.redirected.bridgeSubstitution`;
M05 `C02.siblingConserved.afterWithdraw`; M06 `C02.disposeInterleave.noLatePublish`;
M07 `C03.unenrolled.dogfood.reachableNotPermitted`;
M08 `C03.forbiddenMutation.denied`; M09 `C04.identityMismatch.refused`;
M10 `C04.sessionMismatch.refused`; M11 `C04.coldAuthenticatedAbsence`;
M12 `C04.fixedVsFleet.projectionEqual`; M13 `C05.resultLimit.truncated`;
M14 `C05.poolWidth.bounded`; M15 `C05.latePayload.rejected`;
M16 `C06.listFleet.protectedStateConserved`.

## Execution status — NOT EXECUTED

The collector, the compiled oracle and the strict comparator are NOT executed, and no
observed record exists. Cause: the W3 production observation path is bun-executed
(`bun run --cwd apps/vscode test:vitest -- src/sdk/control-seam`) and the
repository-pinned Bun 1.4.2 runtime is absent from this work plane (exit 127 in the host
shell and inside `nix develop path:./tools/formal-verification`); the only Bun in
`/nix/store` is 1.3.13, which is not the pinned packageManager and must not be
substituted. No observed-vs-expected comparison, no comparison counts and no comparator
adverse-control result are claimed.
