# ACT-CLINEMM-LRI-01-C2 — F01–F07 traceability table (frozen before mutant evaluation)

Model: `tools/formal-verification/verification/lri01.fleet-readonly-assurance.dfy`
sha256 `1879288f586d285eddddc616b04a64624058e68f891053a319329a9646a1da94`

Toolchain (pinned `nix develop path:./tools/formal-verification`,
`XDG_CACHE_HOME=/tmp/clinemm-c2-xdg`): dafny 4.11.0
(`/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny`),
z3 4.16.0 (`Z3 version 4.16.0 - 64 bit`), node v22.22.3, npm 10.9.8.

`dafny verify` → `Dafny program verifier finished with 90 verified, 0 errors`
(exit 0). `dafny audit` → `Dafny auditor completed with 0 findings` (exit 0).
Receipts: `evidence/w1-dafny-verify.log`, `evidence/w1-dafny-audit.log`.

## Non-vacuity witnesses

| F | Permitted witness | Refused witness |
| --- | --- | --- |
| F01 | `F01_SuccessReachable` | `F01_RefusedWitnessReachable`, `F01_SharedLabelNeverSelects`, `F01_RegistrationIsNotAuthentication`, `F01_StaleIdentityNotSatisfiedByNewIncarnation` |
| F02 | `F02_PublicationImpliesReadiness` (reachable start) | `F02_FailedStartNeverClaimsReady`, `F02_LateStartAfterDisposeNeverPublishes`, `F02_RefusedWithdrawalLeavesForeignBytesIntact` |
| F03 | `F03_EnrolledDogfoodEnabled` | `F03_RefusedWitnessReachable`, `F03_ExplicitDisableWins`, `F03_ReachabilityIsNotPermission`, `F03_ReachabilityIsNotPermission`, `F03_MutationNeverAdmitted`, `F03_ReadRequiresReadBearer`, `F03_RouteValidatedBeforeBearer` |
| F04 | `F04_RouteSuccessReachable` | `F04_SameConnectionRequired`, `F04_UnsupportedProtocolRefused`, `F04_SessionMismatchRefused`, `F04_StalePayloadRefused`, `F04_NoFallbackToSibling` |
| F05 | `F05_FixedFleetProjectionEqual`, `F05_AvailableFactsPreserved` | `F05_ColdAbsenceReachable`, `F05_ColdAbsenceIsNotInventedSuccess`, `F05_RunStatesDistinct` |
| F06 | `F06_AcceptedFileWithinBound`, `F06_DirectLookupSurvivesTruncation` | `F06_RefusedWitnessReachable`, `F06_ExpiredQueuedWorkCannotStart`, `F06_LatePayloadNotSuccess` |
| F07 | `F07_EnabledPathPublishes` | `F07_RefusedWitnessReachable`, `F07_DisabledPathCreatesNoArtifact`, `F07_ExternalProgressNotAttributedToObservation` |

## F-ID → seam → premise → theorem → observation keys → mutants

| F | Production seam (actual symbols) | Precondition / premise | Named theorem(s) | Observation keys | Mutants |
| --- | --- | --- | --- | --- | --- |
| F01 | `isControlSeamFleetInstanceId`, `controlSeamFleetIncarnationDirName`, `findControlSeamFleetRegistration`, `clinemm_capabilities` identity echo, `probeControlSeamFleetTarget` | Full identity is a NAME, never a path; a registration is an advertisement; the authenticated echo is authoritative | `F01_IdentityConservation`, `F01_RegistrationIsNotAuthentication`, `F01_SharedLabelNeverSelects`, `F01_StaleIdentityNotSatisfiedByNewIncarnation`, `F01_SuccessReachable` (non-vacuity) | `requested`, `registration`, `conn.echo`, `status`, `failureKind` | M01, M02 |
| F02 | `admitControlSeamFleetRoots`, `createControlSeamFleetTransportInstanceDir`, `startControlSeamFleetEndpoint`, publish/withdraw/remove/prune registry, `ControlSeamServer` start/dispose, `ControlSeamRuntime` | P (discovery) and B (admitted canonical physical transport root) canonically distinct and non-nested; B stable for the incarnation lifetime; exclusive mkdir refuses ambiguity | `F02_InitialWellFormed`, `F02_AcquirePreserves`, `F02_ListenPreserves`, `F02_AliasPreserves`, `F02_PublishPreserves`, `F02_DisposePreserves`, `F02_PublicationImpliesReadiness`, `F02_FailedStartNeverClaimsReady`, `F02_StartReadyImpliesReady`, `F02_LateStartAfterDisposeNeverPublishes`, `F02_BindPathIndependentOfDiscoverySubstitution`, `F02_RefusedWithdrawalLeavesForeignBytesIntact` | `published`, `listening`, `aliased`, `disposed`, `generation`, `bindPath`, `foreignSentinelBytes` | M03, M04, M05, M06 |
| F03 | `resolveControlSeamFleetActivation`, `resolveControlSeamFleetClientPermission`, fleet proxy tool handlers, route validation before bearer loading, forced read-only server dispatch, existing fixed approval boundary | Enrollment is the PERMISSION gate; reachability is only the profile default; the fleet carries a read bearer only | `F03_ExplicitDisableWins`, `F03_ReachabilityIsNotPermission`, `F03_EnrolledDogfoodEnabled` (non-vacuity), `F03_StableProfileNotReachable`, `F03_OnlyReadIsEverAllowed`, `F03_MutationNeverAdmitted`, `F03_ReadRequiresReadBearer`, `F03_RouteValidatedBeforeBearer` | `activation.source`, `permitted`, `reason`, `routeValidatedBeforeBearer`, `outcome` | M07, M08 |
| F04 | `probeControlSeamFleetTarget`, `isPublishedFleetRouteTrusted`, capabilities/read sequence, `createControlSeamFleetProxyServer`, explicit-instanceId handlers | Identity handshake and read share ONE connection and ONE budget; protocol version exact (no downgrade) | `F04_RoutingFidelity`, `F04_SameConnectionRequired`, `F04_UnsupportedProtocolRefused`, `F04_SessionMismatchRefused`, `F04_StalePayloadRefused`, `F04_NoFallbackToSibling`, `F04_RouteSuccessReachable` (non-vacuity) | `selected`, `handshakeConn` vs `readConn`, `protocol`, `echoed`, session match, `payloadProvenance` | M09, M10 |
| F05 | `createControlSeamAuthority`, `projectControlSeamTaskState`, `readControlSeamRunIdentity`, server read-only run-status dispatch, fixed/fleet comparators and response schema | Same authoritative facts in both views; normalization removes ONLY the transport envelope field (`observedVia`) | `F05_FixedFleetProjectionEqual`, `F05_AvailableFactsPreserved`, `F05_ColdAbsenceIsNotInventedSuccess`, `F05_RunStatesDistinct` | `state`, `facts`, normalized `instanceId`, `observedVia` | M11, M12 |
| F06 | `scanControlSeamFleetRegistrations`, `readControlSeamFleetPrivateFile`, proxy list/status scheduler, `probeControlSeamFleetTarget`, deadline connect/request settlement and response aggregation | Candidate cap 64, default result limit 10 / max 50, pool width 4, per-target 1500 ms / overall 6000 ms, descriptor cap 4096 B, owner record 1024 B, token 256 B | `F06_ResultLimitRespected`, `F06_ResultLimitClamped`, `F06_CandidateCapRespected`, `F06_FileByteBoundEnforced`, `F06_PoolWidthRespected`, `F06_DefaultPoolWidthIsProduction`, `F06_ExpiredQueuedWorkCannotStart`, `F06_LatePayloadNotSuccess`, `F06_FailureIsolated`, `F06_DirectLookupSurvivesTruncation` | `limit`, `inspected`, `truncated`, `inFlight`, `expired`, `failureKind`, direct-lookup result | M13, M14, M15 |
| F07 | fleet discovery, inspection/capabilities tool surface, `resolveControlSeamFleetActivation`, `ControlSeamRuntime`, authority closures and existing approval/task state | Observation is an authorized READ-ONLY transition; the disabled path has no artifact footprint | `F07_ObservationConservesProtectedState`, `F07_ObservationGrantsNoAuthority`, `F07_DisabledPathCreatesNoArtifact`, `F07_EnabledPathPublishes` (non-vacuity), `F07_ObservationDoesNotEvictPeers`, `F07_ExternalProgressNotAttributedToObservation` | `ProtectedState` before/after, `transportDirCreated`, `registrationPublished`, peer count | M16 |

## Frozen production constants bound by the model

Read from the frozen source; re-bound by the W3 collector.

| Constant | Value | Source |
| --- | --- | --- |
| `CONTROL_SEAM_MAX_SOCKET_PATH_LENGTH` | 100 | control-seam-paths.ts:38 |
| `CONTROL_SEAM_DIR_MODE` / `CONTROL_SEAM_FILE_MODE` | 0o700 / 0o600 | control-seam-paths.ts:53,56 |
| `CONTROL_SEAM_FLEET_MAX_INSTANCE_ID_LENGTH` | 64 | control-seam-fleet-paths.ts:107 |
| `INCARNATION_HASH_LENGTH` | 24 | control-seam-fleet-paths.ts:113 |
| `CONTROL_SEAM_FLEET_MAX_LABEL_LENGTH` | 64 | control-seam-fleet-registry.ts:72 |
| `CONTROL_SEAM_FLEET_MAX_DESCRIPTOR_BYTES` | 4096 | control-seam-fleet-registry.ts:58 |
| `CONTROL_SEAM_FLEET_MAX_OWNER_RECORD_BYTES` | 1024 | control-seam-fleet-registry.ts:66 |
| `CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES` | 64 | control-seam-fleet-registry.ts:69 |
| `CONTROL_SEAM_FLEET_DEFAULT_RESULT_LIMIT` | 10 | control-seam-fleet-client.ts:68 |
| `CONTROL_SEAM_FLEET_MAX_RESULT_LIMIT` | 50 | control-seam-fleet-client.ts:71 |
| `CONTROL_SEAM_FLEET_DEFAULT_CONCURRENCY` | 4 | control-seam-fleet-client.ts:74 |
| `CONTROL_SEAM_FLEET_PER_TARGET_TIMEOUT_MS` | 1500 | control-seam-fleet-client.ts:77 |
| `CONTROL_SEAM_FLEET_OVERALL_DEADLINE_MS` | 6000 | control-seam-fleet-client.ts:80 |
| `CONTROL_SEAM_FLEET_MAX_TOKEN_BYTES` | 256 | control-seam-fleet-client.ts:153 |
| `CONTROL_SEAM_FLEET_MAX_ENROLLMENT_BYTES` | 512 | control-seam-fleet-enrollment.ts:49 |

## Explicit assurance premises and exclusions

- Same-account POSIX boundary; owned private dirs (0700), private leaves
  (0600); no-follow and bounded reads. No proof about SHA-256: digest
  injectivity on the admitted owner set is an environment premise, not an
  axiom.
- P = discovery/publication tree; B = admitted canonical physical transport
  root. Admission rejects canonical equality and nesting. Deterministic
  discovery substitution is in scope; general check-to-use race immunity and
  malicious mutation of B are NOT proved.
- Atomic rename, filesystem classification, kernel token confidentiality,
  listener close and natural runtime exit are external operations with
  specified inputs/outcomes; the runtime consequences are bound by W3 (C07).
- Absolute deadlines use `Date.now()`; no unconditional wall-clock latency,
  timer fairness or monotonicity is proved.
- Not claimed: linearizable fleet-wide snapshots, content/event APIs, mutation,
  remote/other-UID security, live GUI qualification, universal OS/runtime
  compatibility.

