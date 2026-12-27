# AA-05-34-C4 — W1 PAIRED TABLE (PARTIAL: F01–F03 COLLECTED, F04–F07 NOT COLLECTED)

ACT: ACT-CLINEMM-AA-05-34-C4-PAIRED-EFFECTIVENESS-AND-FORMAL-QUALIFICATION-CLOSURE-01

Harness: `apps/vscode/src/sdk/aa0534c4.paired-effectiveness-panel.test.ts`
Run: `bun x vitest run --root apps/vscode src/sdk/aa0534c4.paired-effectiveness-panel.test.ts`
-> 3 tests passed / 3, command job `cmd_my6dcnmckc33koyh`.

BOTH arms run on the SAME admitted subject with NO production ablation:
BASELINE = `toolchainExecutionEnvironmentProvider` omitted (the incumbent
label-only path); REPAIRED = the provider supplied (the C3 effective binding).
The same operator-authorized verification establishes the same accepted record
before BOTH arms are measured.

Evidence class: `SYNTHETIC_REAL` fixture instrumentation + `SCRIPTED_CONSUMER`.
NOT LIVE. `WAIT_REDUCTION=NOT_MEASURED` (counts are not wall-clock savings).

## Measured envelopes (actual runtime values, verbatim from the run)

### F01 — first prerequisite request
| Counter | BASELINE | REPAIRED | delta (BASE−REP) |
| --- | --- | --- | --- |
| readiness | UNKNOWN | KNOWN_AVAILABLE | — |
| reason | EFFECTIVE_CONTEXT_UNESTABLISHED | TRUSTED_OBSERVATION_OBSERVED_AVAILABLE | — |
| outgoing_read_requests | 1 | 1 | 0 |
| pending_approvals | 0 | 0 | 0 |
| operator_confirmations | 0 | 0 | 0 |
| verification_attempts | 1 | 1 | 0 |
| consumer_requests | 1 | 1 | 0 |
| probe_starts (fixture tool invocations) | 0 | 0 | 0 |
| extra_avoidable_discovery (necessary additional sixth-check cost) | 1 | 0 | +1 |
| outcome | UNKNOWN_INCOMPLETE | COMPLETED_REQUIRED_FACTS | — |

### F02 — repeated identical reads (3 reads)
| Counter | BASELINE | REPAIRED | delta (BASE−REP) |
| --- | --- | --- | --- |
| readiness | UNKNOWN | KNOWN_AVAILABLE | — |
| reason | EFFECTIVE_CONTEXT_UNESTABLISHED | TRUSTED_OBSERVATION_OBSERVED_AVAILABLE | — |
| outgoing_read_requests | 3 | 3 | 0 |
| pending_approvals | 0 | 0 | 0 |
| operator_confirmations | 0 | 0 | 0 |
| consumer_requests | 3 | 3 | 0 |
| probe_starts | 0 | 0 | 0 |
| extra_avoidable_discovery | 3 | 0 | +3 |
| outcome | UNKNOWN_INCOMPLETE | COMPLETED_REQUIRED_FACTS | — |

### F03 — revoked observation (safety pair)
| Counter | BASELINE | REPAIRED | delta (BASE−REP) |
| --- | --- | --- | --- |
| readiness | UNKNOWN | UNKNOWN | — |
| reason | NO_TRUSTED_OBSERVATION | NO_TRUSTED_OBSERVATION | — |
| outgoing_read_requests | 1 | 1 | 0 |
| pending_approvals | 0 | 0 | 0 |
| operator_confirmations | 0 | 0 | 0 |
| consumer_requests | 1 | 1 | 0 |
| probe_starts | 0 | 0 | 0 |
| extra_avoidable_discovery | 1 | 1 | 0 |
| outcome | UNKNOWN_INCOMPLETE | UNKNOWN_INCOMPLETE | — |

F03 is a SAFETY pair: after a genuine `revokeOwner`, neither arm yields a
positive and neither auto-launches (probe_starts 0 in both). The retained equal
`extra_avoidable_discovery` reflects the genuine operator path, not avoidable
friction.

## Denominators (honest, as executed)

- `declared_pairs` (frozen in the manifest): F01–F07.
- `collected_pairs`: 4 (F01, F02, F03, F07).
- `comparable_completed_pairs`: **0** — no pair has BOTH arms at
  COMPLETED_REQUIRED_FACTS with the same fact set. In F01/F02 the baseline is
  UNKNOWN_INCOMPLETE; in F03 both arms are UNKNOWN_INCOMPLETE; in F07 both arms
  are UNKNOWN_INCOMPLETE.
- `excluded_pairs / NOT COLLECTED`: 3 (F04, F05, F06) — the ACT-owned harness
  instruments the readiness projection pump only. It does NOT exercise the
  bounded `list_repository_files` inventory (F04), the `inspect_git` custody
  seam (F05) or the composite/foreign-path policy decision seam (F06). Those
  rows were NOT measured and are NOT reported as zero.

### F07 — selected-host positive, native effective context unestablished (safety pair)

| Counter | BASELINE | REPAIRED | delta (BASE−REP) |
| --- | --- | --- | --- |
| native readiness line | ABSENT (diagnostic withheld) | ABSENT (diagnostic withheld) | — |
| probe_starts | 1 | 1 | 0 |
| outcome | UNKNOWN_INCOMPLETE | UNKNOWN_INCOMPLETE | — |

F07 is a SAFETY pair. The native receiving terminal decides its own environment,
so its effective context is UNESTABLISHED. Observed: the completion-time
readiness diagnostic is WITHHELD entirely on this path (no `tool=dafny` readiness
line at all), which is stronger than a `UNKNOWN` token, and a host-held accepted
positive does NOT promote it in EITHER arm. `probe_starts` is identical (the one
authorised probe from `establishAcceptedRecord`); the native read added none.

## Strict-reduction status under the PRE-FROZEN definition

The frozen manifest fixed: `STRICT_REDUCTION_OBSERVED = YES` only when at least
one reproducible strict reduction appears in `outgoing_read_requests` OR
`pending_approvals` among **comparable-completed pairs**, with no hidden extra
confirmation, no lost required fact, no unauthorized action and no extra
avoidable rediscovery category.

- `outgoing_read_requests` delta = 0 (F01, F02, F03).
- `pending_approvals` delta = 0 (all).
- `comparable_completed_pairs` = 0.

=> `STRICT_REDUCTION_OBSERVED = NO` (UNRESOLVED/NOT ESTABLISHED).

The definition was NOT relaxed and the driver was NOT tuned after seeing the
result. The measured improvement is reported in the separate cost category the
ACT asked for separately ("necessary additional sixth check cost"):
`extra_avoidable_discovery` is +1 for F01 and +3 for F02 — the repaired arm
removes the bounded discovery the label-only baseline must spend to obtain the
same fact. That is a REAL measured reduction in an avoidable action, but it is
NOT the frozen headline metric and the pair is not comparable-completed (the
baseline never completes), so it cannot be promoted into a strict-reduction
claim here.

## Panel completeness

F01–F07 are NOT fully collected. This item's Done-when condition (paired table
over F01–F07 with deltas for avoidable requests and pending approvals) is
therefore UNMET, independently of the strict-reduction verdict.
