# W4 — formal model, verify/audit and semantic mutation campaign

ACT: ACT-CLINEMM-AA-05-32-C3-C2-DIVERGENT-IMPLEMENTATION-CONVERGENCE-AND-ACTUAL-EXECUTION-CONTEXT-QUALIFICATION-01
Subject: CONVERGENCE_BASE 8ec9d953e76e4eeb7052a883f66132af753d66ac + commit ce007dcff (W2 bounded correction).
Toolchain: pinned Dafny **4.11.0**, real path `/run/current-system/sw/bin/dafny` (measured; `dafny --version`).
This CORRECTS the earlier W1/STATUS statement that Dafny is not installed: `dafny` IS on PATH and
reports the pinned version. No silent substitution was made.

Classification: **MODEL_ONLY** (abstract relation). It proves nothing about the OS/process API, the
real terminal, the host clock or any credential. Native OS behaviour and terminal observability are
external premises, not proved by this relation.

## Artifacts (all under tools/formal-verification/verification/)

- `aa0532c3c2.actual-execution-context-composition.dfy` — ADDITIVE self-contained relation model
  (no predecessor model modified). SHA-256 `a9717153109b636278c94b90be4453caf9508ae5c0cf8b30e97212ed9e51d786`.
- `aa0532c3c2.correspondence-harness.dfy` — compiled harness (`include` of the model, `Main()`
  emits `AA0532C3C2_W4|key|readiness=...|reason=...` rows computed by the verified relation).
  SHA-256 `5acd25b7d50c7e20d8027af7f9318868f2d1ad4d1026b3513c527f8de510c309`.
- `aa0532c3c2-mutation-campaign.sh` — the campaign driver: one-site semantic mutation on an
  ISOLATED TEMP COPY, `dafny verify`, mapped-lemma check, baseline restore + hash comparison.

## Receipts observed in this session

| gate | command | observed |
| --- | --- | --- |
| model verify | `dafny verify aa0532c3c2.actual-execution-context-composition.dfy` | **25 verified, 0 errors** (exit 0) |
| model audit | `dafny audit aa0532c3c2.actual-execution-context-composition.dfy` | **0 findings** |
| harness verify | `dafny verify aa0532c3c2.correspondence-harness.dfy` | **1 verified, 0 errors** (exit 0) |
| harness audit | `dafny audit aa0532c3c2.correspondence-harness.dfy` | **0 findings** |
| mutation campaign | `bash aa0532c3c2-mutation-campaign.sh` | **18 cases / 18 killed** at the mapped intended lemma |
| baseline restore | inside the campaign (`RESTORE`) | model+harness sha256 UNCHANGED; verify/audit/harness-verify/harness-audit exits 0; `25 verified, 0 errors`; `0 findings` |

No bypass, no `assume`, no `axiom`, no `extern`, no `{:verify false}` appears in the model; the
audit is clean.

## F1–F6 refinement (measured W1/W2 facts encoded)

- F1 `F1_ConfiguredFailureCannotLaunchOrRecord` (configured failure: `!Launches && !RecordsEligible`)
  and `F1_DeliberateDefaultIsReachable` (deliberate `P_DefaultAmbient` resolution IS launchable).
- F2 `F2_UnobservableRouteMayNotInheritPositive` and `F2_CompletionSnapshotIsNotTheLaunchCapture`
  (an unestablished/unbound launch context is WITHHELD — the foreground terminal receives no
  environment, so `unestablished = true`); `F2_EquivalentControlIsReachable` (the equivalent bound
  control IS reachable — non-vacuous positive); `F2_CaptureWithoutObservableRouteIsWithheld`
  (a capture that is not the resolved material cannot establish a binding).
- F3 `F3_LabelOnlyCannotMatchBound` (labels only: no binding cannot match); `F3_Independent-
  ContextsWithIdenticalLabelsAreIsolated` (identical labels, distinct bindings are isolated — a
  shared/declared token is NOT sufficient); `F3_SameContextPositiveAndAbsenceAreDistinct`.
- F4 `F4_RevisionChangeRefuses`, `F4_StaleObservationRefuses`, `F4_FutureObservationRefuses`,
  `F4_OwnerChangeRefuses`, `F4_RevokedGrantRefuses` (originating owner/revision/grant/lifetime).
- F5 `F5_AttemptIsNotStart`, `F5_RefusalCountersAreZero`, `F5_ReadinessIsSeparateFromCounters`
  (attempt, start, acceptedDelta, outcome token and readiness are separate frame fields).
- F6 `F6_ReadinessGrantsNothing` (`GrantsAuthority` is false for every `Readiness`, so no
  readiness-to-authority transfer); `F6_ReadStatusLaunchesNothing`; `F6_CompleteNotMerged`
  (complete launch material, not an ambient merge).

## Semantic mutation campaign (isolated temp copies; raw rows W4-mutation-rows.txt)

18 cases, **18 killed** at the mapped intended lemma, each `exit=4 kind=VERIFICATION`
(verification failure, never parser/type/timeout/crash). No mutant touched the frozen parent.

| # | mutation (one site) | killed at (mapped intended lemma) |
| --- | --- | --- |
| M01 | absent-binding fallback removed (label-only equality) | F3_LabelOnlyCannotMatchBound |
| M02 | divergent/re-read launch: capture ignores material | F2_CaptureWithoutObservableRouteIsWithheld |
| M03 | ignore cwd and material (route-only material equality) | F2_CaptureWithoutObservableRouteIsWithheld |
| M04 | stale receipt re-stamp (freshness check removed) | F4_StaleObservationRefuses |
| M05 | future observation accepted (clock skew check removed) | F4_FutureObservationRefuses |
| M06 | owner omission (receipt owner not checked) | F4_OwnerChangeRefuses |
| M07 | revocation omission (grant flag not checked) | F4_RevokedGrantRefuses |
| M08 | attempts == starts (start counted as attempt) | F5_AttemptIsNotStart |
| M09 | failed/absent becomes available | F3_SameContextPositiveAndAbsenceAreDistinct |
| M10 | sanitized complete becomes ambient merge | F6_CompleteNotMerged |
| M11 | readiness grants admission/write authority | F6_ReadinessGrantsNothing |
| M12 | shared/declared token falsely sufficient (any binding matches) | F3_IndependentContextsWithIdenticalLabelsAreIsolated |
| M13 | unobservable context accepted (no withholding) | F2_UnobservableRouteMayNotInheritPositive |
| M14 | configured resolution failure falls back to a launch | F1_ConfiguredFailureCannotLaunchOrRecord |
| X01 | revision ignored (stale revision accepted) | F4_RevisionChangeRefuses |
| X02 | equivalent valid control always withheld | F2_EquivalentControlIsReachable |
| X03 | read/status frame launches | F6_ReadStatusLaunchesNothing |
| X04 | absent capture accepted (no capture required) | F2_CaptureWithoutObservableRouteIsWithheld |

Route-provenance extras required by the ACT are covered: shared/declaration token falsely
sufficient (M12), unobservable context accepted (M13), completion substitutes current capture
(M13 + X04), equivalent valid control always withheld (X02), configured-failure fallback (M14).

## Honesty classification and limits

- MODEL_ONLY qualification of the relation. No claim of native/OS/terminal behaviour.
- The model encodes the MEASURED W1/W2 fact that the ordinary foreground terminal launch receives
  no environment; therefore the withheld-route rows are non-vacuous.
- Compiled-harness EXECUTION (`dafny run --target:py`) and the strict comparator/negative
  controls belong to the separate `executable-correspondence` item; only verify/audit of the
  harness is claimed here.
- Not attested here: C1–C7 direct families (direct-regressions), comparator (executable-
  correspondence), W5 seal (evidence-seal).

