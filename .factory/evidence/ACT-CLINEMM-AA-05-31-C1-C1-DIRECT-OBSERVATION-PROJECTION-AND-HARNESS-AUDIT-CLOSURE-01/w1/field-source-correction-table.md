# W1 — field-source correction table (before → after)

ACT-CLINEMM-AA-05-31-C1-C1-DIRECT-OBSERVATION-PROJECTION-AND-HARNESS-AUDIT-CLOSURE-01

Entry witness: `apps/vscode/src/sdk/aa0531c1.generic-prerequisite-verification-composition.witness.test.ts`
at ENTRY `22c50adfb7339c9ee7f47b2642a7aa272c5a878a`
(sha256 `8d3999efdb7b659c16d00b1a25ba966a381be78cc07ce490de1a0fa0941ee769`).
Line numbers below are the ENTRY line numbers of the offending literal.

## Offending literals found at entry (source inspection)

| # | Case | Field | ENTRY literal | ENTRY line |
| --- | --- | --- | --- | --- |
| 1 | p4-wrong-environment | acceptedDelta | `1` | 816 |
| 2 | p4-wrong-environment | outcome / reason / recorded | `"VERIFIED_AVAILABLE"` / `"identity_observed"` / `true` | 811–813 |
| 3 | p4-wrong-tool | acceptedDelta | `1` | 841 |
| 4 | p4-wrong-tool | outcome / reason / recorded | literals | 836–838 |
| 5 | p4-stale-receipt | acceptedDelta | `1` | 867 |
| 6 | p4-stale-receipt | outcome / reason / recorded | literals | 862–864 |
| 7 | p4-revoked-owner | acceptedDelta | `1` | 890 |
| 8 | p4-revoked-owner | outcome / reason / recorded | literals | 885–887 |
| 9 | p4-config-revision-changed | acceptedDelta | `1` | 915 |
| 10 | p4-config-revision-changed | outcome / reason / recorded | literals | 910–912 |
| 11 | p4-read-no-new-launch | acceptedDelta | `0` | 945 |
| 12 | p5-construction-no-launch | acceptedDelta | `0` | 977 |
| 13 | p5-status-read-no-launch | acceptedDelta | `0` | 1009 |
| 14 | p5-unrelated-failing-command | acceptedDelta | `0` | 1037 |
| 15 | p5-readiness-not-admission | acceptedDelta | `1` | 1056 |
| 16 | p5-readiness-not-admission | outcome / reason / recorded | literals | 1051–1053 |
| 17 | p6-repeat-read-conserved | readiness / readinessReason | `"KNOWN_AVAILABLE"` / `"TRUSTED_OBSERVATION_OBSERVED_AVAILABLE"` | 1131–1132 |
| 18 | p4-read-no-new-launch, p5-construction/status/unrelated, p6-repeat-read | recorded | `false` with no supporting observation of absence | 942, 974, 1006, 1034, 1127 |
| 19 | p3-subset-excludes-identity | outcome / reason | `entry?.outcome ?? "OMITTED_FROM_ROSTER"` / `entry?.reason ?? "omitted_from_roster"` — a fallback that masked a real result absence | 680–681 |
| 20 | composedCase / gateRefusalCase / p1 / p3 / p6-positive | outcome / reason / recorded | `entry?.outcome ?? ""`, `entry?.recorded === true` — a missing mandatory producer result degraded silently | 468–470, 680–682, 388–390, 574–576, 602–604, 629–631, 1082–1084 |

## Corrected field sources, per field and per represented phase

Measurement precision kept exactly as C1 defined it: `acceptedDelta` is the NET change of
offered observation cardinality for the identity over the explicitly represented event
boundary — not a cumulative record-call count, not a durable acceptance receipt.

| Case(s) | Field | Corrected source | Represented phase |
| --- | --- | --- | --- |
| P4 wrong environment / wrong tool / stale receipt / revoked owner / config revision changed | acceptedDelta | `produceRealObservation()` reads `observationCountFor(provider, identity)` immediately BEFORE and immediately AFTER `producer.verify(...)`, returns `producerPhaseDelta` | producer invocation (the revocation/expiry/revision filter runs later and is a different phase, so the current offered count is never reported as the earlier delta) |
| same five cases | outcome / reason / recorded | the producer's OWN per-identity result (`requireIdentityResult(result, identity)`) | producer result |
| same five cases | attempted / started | `attemptsFor(identity)` (child-process call-through count) and `sentinelCount(sentinel)` (fixture launch sentinel) | invocation attempt vs fixture child start, independent |
| same five cases | readiness / readinessReason | real `deriveContextBoundToolchainReadiness` entry (wrong env/tool/stale) or the registered consumer's delivered tokens (revoked/revision) | consumer read after the context/lifecycle change |
| P4 read-no-new-launch | attempted / started / acceptedDelta | deltas measured across the whole represented read action against a baseline taken immediately before it, plus observation object identity conservation (`observationAfterRead === observationBeforeRead`) and a record-attempt count equality | read action |
| P5 construction-no-launch | attempted / started / acceptedDelta | deltas measured from the baseline taken at the real provider creation boundary across ordinary runtime construction (`createVscodeExtraTools`) AND the represented diagnostic read (`consumerReadiness`) | construction + diagnostic read |
| P5 status-read-no-launch | attempted / started / acceptedDelta | deltas measured across the represented `deriveContextBoundToolchainReadiness` read | status read |
| P5 unrelated-failing-command | attempted / started / acceptedDelta | deltas measured across `run_commands` execution with the separate ordinary terminal fixture | ordinary command |
| P5 readiness-not-admission | outcome / reason / recorded / acceptedDelta | producer result + `producerPhaseDelta` | producer invocation |
| P5 readiness-not-admission | readiness / readinessReason / ordinaryExit | delivered by the registered consumer with its separate terminal fixture | consumer read; exit code 127 is the fixture's own outcome and is NOT evidence of ordinary admission or native execution success |
| P6 repeat-read-conserved | readiness / readinessReason | the LAST REAL `consumerReadiness` read is retained and emitted | real status read |
| P6 repeat-read-conserved | attempted / started / acceptedDelta | independently measured before/after counters across both reads, plus observation identity conservation and record-attempt equality | two real reads |
| p4-read-no-new-launch; p5-construction / status-read / unrelated; p6-repeat-read-conserved | outcome / reason | categorical `NOT_APPLICABLE` / `not_applicable`: these actions perform NO producer check | action boundary |
| those five rows | recorded | `recordLog.length > recordsBefore` — `false` is SUPPORTED by the observed absence of any record attempt at the provider intake seam | the same represented action |
| p3-subset-excludes-identity | outcome / reason | `OMITTED_FROM_ROSTER` / `omitted_from_roster` derived from the ACTUAL CASE BOUNDARY (the identity is not in the granted roster) plus the OBSERVED absence of any producer result; a missing result for a GRANTED identity now throws | producer result absence |
| all rows | outcome / reason / recorded | `requireIdentityResult` requires the producer result explicitly; an absent result or wrong type fails instead of defaulting | producer result |

## TEST-ONLY call-through on the trusted intake seam

`makeProvider` now wraps `recordHostObservation` with a call-through counter that
delegates to the REAL intake unchanged (`recordLog`). It is used only to distinguish a
zero cardinality delta from a silent REPLACEMENT of an existing observation and to
support `recorded=false` from observed absence. No intake behaviour is altered, no
production instrumentation was added, and no production source was modified.

