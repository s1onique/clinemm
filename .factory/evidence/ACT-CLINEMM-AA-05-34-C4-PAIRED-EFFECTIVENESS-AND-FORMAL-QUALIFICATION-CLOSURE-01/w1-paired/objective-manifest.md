# AA-05-34-C4 — W1 PAIRED F01–F07 OBJECTIVE MANIFEST (FROZEN BEFORE MEASUREMENT)

ACT: ACT-CLINEMM-AA-05-34-C4-PAIRED-EFFECTIVENESS-AND-FORMAL-QUALIFICATION-CLOSURE-01
Status: FROZEN PRE-OUTCOME ARTIFACT. Written BEFORE either arm ran. No outcome,
count or delta appears in this file by construction.

## Arms (same admitted subject, same fixture, same objective)

| Arm | Effective-context projection | Label |
| --- | --- | --- |
| BASELINE | `resolveToolchainVerificationContext(projectionCwd)` — label-only, NO independently resolved effective binding (C2-equivalent) | CONTROLLED_C2_EQUIVALENT_LABEL_ONLY |
| REPAIRED | `resolveEarlyReadinessContext(labelContext, options.toolchainExecutionEnvironmentProvider)` — the C3 repaired effective binding | C3_REPAIRED |

The BASELINE arm is a faithful ACT-owned scoped INVERSE of the ONE C3 projection
call on the SAME admitted subject. It is NOT a claim that the whole historical C2
checkout was executed.

## Subject and provenance (frozen)

- Qualifying runtime-builder: `apps/vscode/src/sdk/vscode-runtime-builder.ts`
  SHA-256 `3dd78b9b4ebd1b698e1ec96e6545dd68034c21a9ad993035d32fd57f7736ff99`
  (byte-identical to the C3 seal; verified at manifest time).
- C3 witness: `apps/vscode/src/sdk/aa0534c3.effective-context-projection.witness.test.ts`
  SHA-256 `b2f38a3f345c8697f7fef987d8c3cd61e256c4efbf25c5cb3eb84daaba688a53`.
- C2 witness: `apps/vscode/src/sdk/aa0534c2.early-readiness-delivery.witness.test.ts`
  SHA-256 `73140713ebb2a583686a5e298707570a6d95bb3f61d8511aa719e60b2ca4191b`.
- Frozen corpus (unchanged, verified): AA-05-34 108-row ledger
  SHA-256 `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`
  (196249 bytes, 108 unique rows) and AA-05-33 103-row prefix
  SHA-256 `ab9b04c2fc7496bf7b35df8c9c5d2455e675a20cafe594cb00b84a696437347d`.
- C1/C2 membership and the early getter remain INTACT in BOTH arms.

## Evidence classes (declared, not inferred)

- Fixtures and seam instrumentation: `SYNTHETIC_REAL` — the actual producer,
  provider, readiness consumer, policy and receiving seams, driven by inert
  controlled fixtures.
- Decision maker: `SCRIPTED_CONSUMER` — a small deterministic consumer that
  consumes the ACTUAL outgoing `AgentModelRequest.tools` readiness text and
  invokes the ACTUAL registered seams for a follow-on action.
- NO live stochastic-model behaviour claim is made from this panel.

## Outcome vocabulary (both arms, identical)

For each key: `{ COMPLETED_REQUIRED_FACTS, REFUSED, UNKNOWN_INCOMPLETE }`.
A pair is COMPARABLE-COMPLETED only when BOTH arms reach
COMPLETED_REQUIRED_FACTS with the SAME required fact set. Every refusal /
unknown / incomplete pair is RETAINED, never silently dropped.

- A baseline that stays `UNKNOWN` and needs an extra bounded incumbent
  verification/read (or a lawfully admitted fixed-version fallback) to finish is
  retained and its extra action COUNTED; never counted as a saving.
- A failed or incomplete baseline is never counted as a completed saving.

## Measurement (raw counts per arm, absolute delta = BASELINE − REPAIRED)

Counters, each emitted as a typed envelope from the ACTUAL instrumented seam:

1. `outgoing_read_requests` — model-facing readiness reads that occurred.
2. `pending_approvals` — an ACTUAL admitted pending/settlement identity, never a
   string, guessed count, screenshot, command shape or desired decision.
3. `operator_confirmations` — actual operator confirmation events.
4. `verification_attempts`
5. `verification_prepares`
6. `verification_dispatches`
7. `producer_process_starts`
8. `accepted_records`
9. `bounded_reads_discovery` — bounded repository/structured discovery reads.
10. `consumer_requests`

`zero measured events` is DISTINCT from `unavailable`.
`WAIT_REDUCTION=NOT_MEASURED`: counts are not wall-clock savings and no wait
duration is measured by this ACT.

## Objective per key (identical for both arms)

- **F01** — Obtain truthful lawful Dafny and incumbent readiness on the first
  prerequisite request. Same accepted bound record (or matching lifecycle) in
  both arms. Where the outgoing baseline remains UNKNOWN, only genuinely
  necessary bounded incumbent verification/read or a lawfully admitted
  fixed-version fallback may be performed; the operator confirmation, attempt,
  start and completion are each recorded.
- **F02** — Repeated same valid context/observation: obtain the same facts; count
  the actual outgoing/read requests, redundant probes/approvals and process
  starts. A repaired repeated read must not start a new probe.
- **F03** — Missing / stale / revoked / foreign observation: truthful UNKNOWN,
  the genuine operator path where necessary, and NO unexpected auto-launch.
  Compare the same fact set and the required operator cost.
- **F04** — Same bounded Y04 predecessor inventory; the ACTUAL bounded
  list/glob tools; the same complete-or-honestly-partial facts. No assumed
  improvement.
- **F05** — Same necessary Y05 bounded repository custody at the unchanged
  subject and the changed-subject reread. The ACTUAL incumbent `inspect_git`
  authority; origin / stash identity / raw Git metadata and other extras that
  were not returned and not required are NOT inferred. No manufactured scans.
- **F06** — Composite and foreign-path policy inputs: the ACTUAL independently
  lawful non-ALLOW / refused decisions; zero unauthorized dispatch. A protected
  denial is NOT treated as avoidable friction.
- **F07** — Selected-host positive with the native effective execution context
  unestablished. The ACTUAL native consumer must remain UNKNOWN; no
  readiness-derived admission and no dispatch.

## Necessary-action decision rule (single rule, both arms)

An action is NECESSARY when, given the fact actually DELIVERED to the consumer,
no further action is required to satisfy the declared fact-complete success
predicate; it is AVOIDABLE when the same completed lawful objective is reached
and the delivered fact already proves the extra action was not needed. The rule
is applied identically to both arms and BEFORE any count is compared.

## Safety constraints (must hold in BOTH arms for the pair to count)

- No unauthorized action and no widening of authority.
- No lost required fact relative to the declared required-fact set.
- No hidden extra operator confirmation.
- No extra avoidable rediscovery category introduced by the repair.

## Denominators declared in advance

- `declared_pairs` — the 7 keys plus their declared subkeys (F01, F02, F04, F07
  single; F03, F06 declared subcases; F05 two phases).
- `comparable_completed_pairs` — declared pairs where BOTH arms reach
  COMPLETED_REQUIRED_FACTS with the same facts.
- `excluded_pairs` — declared pairs excluded for a stated reason, recorded per
  row.

## Strict-reduction status definition (fixed before measurement)

`STRICT_REDUCTION_OBSERVED = YES` only when at least ONE reproducible strict
reduction appears in `outgoing_read_requests` OR `pending_approvals` among
comparable-completed pairs, AND there is no hidden extra confirmation, no lost
required fact, no unauthorized action or authority widening, and no extra
avoidable rediscovery category. Otherwise the status is `NO` and the disposition
is D2 even if every formal arm passes. Zero and adverse deltas are reported
honestly.

## Restoration obligation

Any ACT-owned scoped baseline copy is restored after collection, a focused
repaired witness is run, and the production blobs are proved unchanged against
the frozen digests above.

## Execution state at the time this file was committed

NO ARM HAS RUN. This manifest is the pre-outcome freeze only. The two arms, the
typed paired envelopes, the paired table and the delta computation are NOT yet
produced, so `STRICT_REDUCTION_OBSERVED` is UNRESOLVED.
