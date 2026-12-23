# ACT-CLINEMM-OPD-01-C8-C1-TERMINAL-OCCURRENCE-CAPTURE-01

Status: bounded causal evidence acquisition. No production repair.

## DE01 TRI

ACT_ID=ACT-CLINEMM-OPD-01-C8-C1-TERMINAL-OCCURRENCE-CAPTURE-01
TERMINAL_DISPOSITION=D2 TERMINAL_OCCURRENCE_CAPTURE_SOURCE_QUALIFIED_AWAITING_NATURAL_OCCURRENCE

ACTUAL_REPOSITORY_ROOT=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth

ENTRY_HEAD=5841c6322b7aa11f8acb4ae6c04ddb7f274d3a68
ENTRY_TREE=0e885c2e73d68d95f36b8da67c3196270c2dca3a
custody: branch main; git status --short EMPTY at admission; no active Git operation; 4 prunable foreign tmp worktrees left untouched; protected stash stash@{0} "On main: SEP01-baseline-vscode" preserved.

PARENT: final HEAD/tree equal to ENTRY; parent evidence .factory/evidence/ACT-CLINEMM-OPD-01-C8-ERROR-TERMINAL-LIFECYCLE-RECON-01/ bytes preserved frozen.
Parent accepted claims stand as reported (5 bridge checks + 3 C8 controls, no production change, not live RED-qualified).

## W0 — ORIGINAL INCIDENT EVIDENCE IS AVAILABLE (parent recorded UNAVAILABLE)

The parent recorded the manual incident ZIP as unavailable. The UNZIPPED incident directory EXISTS:

/Volumes/UserData/Users/chistyakov/.vscodium-clinemm/user-data/User/globalStorage/s1onique.clinemm/completion-incidents/manual-incident-my02553s-1-wkq9r1/
  incident.json        525209 bytes  sha256 c6911a67224fa8f41741150907d675ff873e7db375f05eefc10ffdf484054667
  evidence.json         sha256 39a719b5d96cca5cf8c28f992b74229e486689545b9ac80e2f5c306b24a96cc5
  coverage.json         sha256 c4ba848581303203e5aa50eb76c4e0fc6e4512d28a530258d0f458582a937a1e (exportOmissions 2)
  build-identity.json   sha256 22e348414305e5670c0093f70d5e51cff0eb8c062a9e6ba6a9f0fc98fa9f5442 (status UNOBSERVED)

Identity: sessionId/taskId 1798024910265_094ti, epoch 6, coordinatorInstanceId coord-1, extensionHostInstanceId extension-host-99133-mxzzeh90. sealedAt 2026-12-23T11:36:38.067Z. Original bytes unmodified (read-only inspection).

## W1 — STAGE-BY-STAGE CAPTURE CONTRACT RESULT

1) RUNTIME TERMINAL/ERROR OUTCOME — ACQUIRED. model_behavior_trace seq 2501 @2026-12-23T11:23:12.604Z run_abort_requested abortOrigin=runtime_controlled_stop stopAuthority=terminal_authority stopReason=execution_stagnation_recovery_exhausted; seq 2502 @2026-12-23T11:23:12.604Z run_terminated status=aborted runId=run_IGj_hbZF sessionId=1798024910265_094ti iteration=28. DISCRIMINATES the parent leading hypothesis: the terminal was a RUNTIME CONTROLLED STOP (identity-bound), not an identity-less host abort.

2) ADAPTER / LOCAL HOST TERMINAL PRODUCTION — MISSING. No record of the legacy done the adapter emitted (identity presence on each side); the producer of the terminal rejected at 11:23:12.635Z is not established from retained evidence.

3) C8 INGRESS/ADMISSION — MISSING. host_ownership_diagnostic was DISABLED (recordCount 0); no iteration_start/accepted-owner record; accepted owner occurrence, incoming occurrence, generation and phase at admission are unobserved. Verdict known from log only: REJECTED, category stale/unidentified.

4) HOST SETTLEMENT / PUBLICATION — PARTIAL. post_terminal_authority_diagnostic 64 stateVersion pushes (81537..82314, last 11:23:12.776Z). turn_state_writer_provenance: NO record at/after the 11:23:12.604Z terminal (last 11:23:06.746Z committedPhase=streaming seq 81927). task_header_selector_input is IDENTITY_UNBOUND (selectedPhase=streaming selectedSource=legacy vs canonicalShadowPhase=resumable in tail). Webview receipt / React commit: LIVE_UNOBSERVABLE.

## W2 — MINIMAL CAPTURE ENABLEMENT (bounded, DEFAULT_OFF)

Bounded-redacted incident extract: bounded-redacted-incident-extract.json (ACT-owned, redacted, bounded; no prompts/text/tool IO/credentials).

Reused the INCUMBENT completion-incident flight recorder (CIFR) rather than building a new ring: new stage "terminal_occurrence_admission" recorded at the C8 admission decision site in sdk-session-event-coordinator.ts. It records the already-decided admission verdict plus the independently accepted owner occurrence, the incoming terminal occurrence (each omitted when absent — absent stays absent, never backfilled) and the bounded boolean predicates. Read-only: cannot admit/refuse/bind/mutate. Zero new env var; DEFAULT_OFF via existing CIFR gate; bounded per-task capsule ring with explicit loss accounting; privacy projection allowlists the new keys (boolean predicates, count generation, opaque-identity occurrence tokens). No new public event protocol.

## W3 — EXECUTED WITNESSES (REAL_PRODUCTION_SEAM / SYNTHETIC_REAL; inert fixtures, no live agent/provider/tool)

C1-01 off/on conservation: PASS (OFF = no record, no refusal, phase unchanged; ON = same outcome/owner/phase/writer/publication + one bounded record)
C1-02 identity correspondence: PASS (acceptedOwnerOccurrence == incomingTerminalOccurrence == RUN_ID; MISSING identity stays explicitly missing/omitted, never backfilled from accepted owner)
C1-03 C8 negative controls: PASS (FOREIGN refused, no owner/phase/writer/publication mutation; UNIDENTIFIED refused; incumbent parent bridge + C4 controls conserved 8/8)
C1-04 budget and privacy: PASS (finite capsuleRecordCap honoured; sentinel raw text absent; no usage; no implicit enablement — fresh recorder produces no record)

## SOURCE GATES (manual evidence; not host oracle verification)
witness:         vitest run opd-01-c8-c1-terminal-occurrence-admission.capture.test.ts -> EXIT=0, 8 passed
regression:      vitest run parent bridge + c4.c01 + c4.c03 -> EXIT=0, 8 passed
repository-hygiene: bun factory/scripts/check-repository-hygiene.ts -> EXIT=0 (PASS, 25657 tracked paths)
extension-typecheck: apps/vscode tsc --noEmit -> EXIT=0 (0 lines output; witness excluded per incumbent bridge convention)
NOTE: these are locally executed evidence; the host-authorized typecheck oracle authorization remains unavailable (parent blocker), recorded once, not altered.

## LIVE OCCURRENCE
LIVE_OCCURRENCE_CAPTURED=NO. No live task, provider request, abort, denial or DHP-03-06 rerun was induced. The retained incident evidence is a prior live occurrence, not a new capture.

## OPERATOR ENABLE/RETRIEVE/DISABLE HANDOFF
Capture is DEFAULT_OFF. Enablement/disarm is owned by the existing CIFR gate (dogfood diagnostic profile / existing CIFR toggle); no new env var was added. Retrieve via the existing incident evidence export path (completion_incident_flight_recorder member) — expect evidence-completion-flight-recorder.jsonl records with stage=terminal_occurrence_admission. Minimum fields to verify at the next natural occurrence: outcome in {admitted,rejected}; predicates {acceptedOwnerBound,incomingOccurrencePresent,occurrenceMatchesAcceptedOwner,acceptedOwnerPendingStart,admissionAuthorized}; detail {acceptedOwnerGeneration, acceptedOwnerOccurrence?, incomingTerminalOccurrence?}; phase at admission. Disable: turn the CIFR gate off (default). Do not recreate an incident or weaken policy.

## TEMPORARY DIAGNOSTIC REMOVAL OBLIGATION
Removal trigger: causal boundary isolated, capture insufficient, or superseded evidence — then remove the terminal_occurrence_admission stage, the observeTerminalOccurrenceAdmission call site, the CIFR stage union entry, and the 6 allowlist entries added in incident-evidence-inventory.ts. Default remains OFF until then.

## REOPEN CONDITION / REMAINING GAP
A later NATURAL captured live occurrence with stage=terminal_occurrence_admission (identity-correlated producer/owner/admission/settlement) reopens the causal question. A synthetic fixture does not establish a live incident.

NO_PRODUCTION_REPAIR=YES  NO_AUTHORITY_EXPANSION=YES  NO_PROVIDER=YES  NO_REAL_TOOL_STIMULUS=YES  NO_LIVE_MUTATION=YES  NO_PUSH_RELEASE_VSIX=YES
