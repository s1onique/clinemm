# ACT-CLINEMM-DHP-03-04-C3-ATOMIC-COMMIT-ACKNOWLEDGEMENT-CONSERVATION-01

**Terminal disposition: D1 — DHP03_04_C3_ATOMIC_ACK_CONSERVATION_SOURCE_QUALIFIED.**

The C2 leftover defect is repaired with ONE bounded correction at the existing
serialized commit boundary. Acknowledgement publication of a successful commit
now happens INSIDE the exclusive section, before the exclusive section is handed
to a queued successor, so overlapping requests through the single incumbent
writer conserve every acknowledged retained fact in the authoritative committed
representation. Source qualification only; **NOT host activation, NOT LIVE**.

## Custody (W0)

- ENTRY_HEAD `ffc4b7aa1084297a6cb9053c32cb66a35c24fee6`, ENTRY tree
  `86d038321561c3f8bb20ecd6177ca2bca444df13`, branch `main`, tracked tree clean,
  protected stash `stash@{0} SEP01-baseline-vscode` preserved, 4 prunable
  detached worktrees under `/private/tmp` (not adopted). No fetch/switch/merge/stash mutation.
- C2 custody references verified as commits: SUBJECT_HEAD
  `7bdb3aa8d77dcda4040898b6e28074958815aaa7` / tree
  `f6e8228ea964c9f89eab4c4db21ada90bff88ffb`, FINAL_HEAD
  `794a4e951a739792a99b48d299c9045c4dc4b53f` / tree
  `4d71e9e1608051c5d14b9c1d6b52f922a593bdf1`.
- **Lineage note (load-bearing drift ABSENT):** C2's lineage diverged from this
  branch after merge-base `0c3ea1a5ab9161c1b615085e7806d57b767717ac` (a parallel
  HAA-04-04/05 settlement on main), so C2 FINAL_HEAD is **not** an ancestor of
  ENTRY_HEAD. The load-bearing production source is identical:
  `git diff --stat 7bdb3aa8d..ENTRY_HEAD -- apps/vscode/src/sdk/` is **empty**.
  Only `.factory/acts/ACT-CLINEMM-HAA-04-05/*`,
  `apps/vscode/src/observability/latency/latency-trace.ts` and
  `tools/formal-verification/verification/haa0404.*` differ.
- Frozen DHP-02-C6 canonical digest
  `88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a`
  reconciled. C1 (13/13), C2 (15/15) and parent (9/9) manifests conserved;
  predecessor evidence byte-for-byte untouched.

## The real seam (W0.3)

`apps/vscode/src/sdk/durable-job-lifecycle-store.ts`:

- `runExclusiveCommit` (`writeInFlight` + FIFO `writeWaiters`) — at most one
  commit in flight; an idle commit starts at the caller's own call site.
- `commitDurablyAsync` — awaits the sink promise and acknowledges only when it
  resolves `true` (an unverified/`void` sink is a failure).
- `snapshot()` / `admissionRecordsIncluding()` — the committed candidate carries
  every admission fact whose `admissionDurability` is `acknowledged_recorded`,
  plus the candidate; a pending admission is deliberately NOT projected.
- **The defect:** the acknowledgement flags (`admissionDurability`,
  `receiptSettled`, `delivered`, `evidenceUnavailable`) were recorded by the
  caller AFTER `commitDurablyAsync` resolved, i.e. after the exclusive section
  had already been handed off. A queued successor therefore built its snapshot
  from a state that did not yet carry the predecessor's acknowledged fact and
  silently dropped it from the committed representation.

## W1 — reproduction and necessity

- **STRICT RED** (`raw/c3-necessity-prefix-red.log`): the pre-fix source at
  ENTRY_HEAD, the C3 witness fixture unchanged → **6 failed | 3 passed**. The
  overlapping pair `jA`, `jB` both returned `kind=admitted`,
  `durability=acknowledged_recorded`, yet the independently read committed
  `globalState.json` carried only `["jB"]`.
- **GREEN** (`raw/c3-green-witness.log`): the same fixture on the corrected
  source → **9 passed**.
- Causal necessity: the same fixture, the same reader, the same test, with the
  single semantic delta of restoring the pre-fix
  `durable-job-lifecycle-store.ts`. Serialization of I/O alone was never the
  question — the pre-fix writer already had `maxInFlight=1` and still lost the
  acknowledged fact (asserted explicitly by `C3-R2-SERIALIZED`).

## W2 — one bounded correction

`commitDurablyAsync` gained an `onAcknowledged` callback executed **inside**
`runExclusiveCommit`'s exclusive section immediately when the incumbent sink
reports success (promise resolving `true`, synchronous `true`, and the no-sink
boundary). All five callers publish their acknowledgement / retained-record
promotion in that callback instead of after the `await`:

| Caller | published inside the serialized transition |
| --- | --- |
| `recordAdmissionAsync` (new fact) | `admissionDurability = acknowledged_recorded` + `enforceAdmissionRetention()` |
| `recordAdmissionAsync` (same-owner retry) | same |
| `settleReceiptAsync` | `existing.receiptSettled = true` |
| `recordEvidenceUnavailableAsync` | `evidenceUnavailable` + `evidenceUnavailableReason` + `receiptSettled` |
| `markDeliveredAsync` | `existing.delivered = true` + drop undelivered evidence |

No new store, ledger, scheduler, retry, transaction service, persistence key,
payload copy, locking or runtime activation. Admission, execution,
terminal-consumption, replay, completion and notification semantics unchanged.
Failure/unknown outcome publishes nothing (no rollback claim).

## W2F — formal qualification (Dafny 4.11.0)

`tools/formal-verification/verification/dhp0304c3.atomic-commit.model.dfy`
(`include`s the preserved C2 model) -> **44 verified, 0 errors**
(`raw/dafny-verify-model.log`). Harness
`dhp0304c3.atomic-commit-harness.dfy` -> **3 verified, 0 errors**
(`raw/dafny-verify-harness.log`).

Identity-bearing types: `AdmissionFact` (jobId, ownerSessionId, optional
ownerTaskId, optional admissionIdentity, admittedAtMs, reexecutionAllowed),
`TerminalFact` (the incumbent disposition fields), `Representation`
(committed admission + terminal sets). State: pending accepted facts,
acknowledged retained facts, retained terminals, committed representation,
`busy` ownership of the exclusive section, FIFO `queue`.

`WellFormed` is purely structural; `Conserved` is PROVED, never assumed.
Transitions: `Enqueue`, `Acquire`, `ResolveOk` (publication inside the section),
`ResolveFail`, `Release`, `SettleTerminalOk`, `Evict`, `Restore`, plus the
LEGACY `LegacyResolveOk`/`LegacyPublish` kept as a proved **violating**
discriminator.

| Obligation | Theorems |
| --- | --- |
| F1 exact commit lineage | `F1_success_certifies_exactly_the_candidate`, `F1_unrelated_ack_does_not_certify`, `F1_failed_commit_certifies_nothing`, `F1_identity_and_optionality_conserved` |
| F2 serialized publication/handoff | `F2_successor_snapshot_observes_predecessor_ack`, `F2_acquisition_is_exclusive`, `F2_release_hands_off`, `F2_corrected_overlap_conserves_both` |
| F3 conservation | `F3_success_conserves_acked`, `F3_success_conserves_terminals`, `F3_failed_commit_conserves`, `F3_terminal_settlement_conserves_admissions`, `F3_terminal_settlement_preserves_unrelated`, `F3_eviction_is_explicit_and_conserves_the_rest`, `F3_pending_not_projected_by_snapshot` |
| F4 failure / non-promotion | `F4_failed_commit_leaves_candidate_pending`, `F4_failed_commit_is_not_a_rollback_claim`, `F4_no_acknowledgement_from_a_pending_or_unrelated_operation`, `F4_legacy_ordering_violates_conservation` |
| F5 lifecycle / authority | `F5_no_reexecution_authority_ever_published`, `F5_restore_is_idempotent`, `F5_restore_conserves`, `F5_restore_creates_no_authority`, `F5_admission_commit_does_not_touch_terminal_decisions`, `F5_terminal_settlement_does_not_touch_admissions` |
| F6 nonvacuity / composition | `F6_wellformed_empty`, `F6_reachable_{pending_request,queued_successor,successful_commit,failed_commit,retained_removal,terminal_and_recovery,recovery}`, `F6_invariant_preserved_by_{enqueue,acquire,resolve_ok,resolve_fail,release,evict,settle_terminal}`, `F6_corrected_trace_is_conserved_and_wellformed`, `F6_legacy_state_violates_and_is_repaired_by_a_corrected_commit` |

### Proof audit

- No axioms, no unproved `assume`, no disabled verification (the
  `--verification-time-limit` flag bounds time only), no circular guarantees,
  no suppressed cases.
- The only environmental assumptions are stated at their named production
  boundaries: the sink's success report is honest at its completion boundary,
  and the independently read committed bytes are the authoritative
  representation of the committed artifact.
- C2's preserved model is `include`d unmodified, so the C2 classifier and the
  historical overlap-gap counterexample remain verified and byte-for-byte
  available.

## Mandatory compiled oracle (14 mandatory + 2 historical rows)

Compiled with `dafny translate js --include-runtime` (verification enabled),
executed under bun 1.4.4. Artifact sha256
`d495c7c5f9534adb3a16f955015b509756ac8030ebe3402cbd9381ba40b2c05f`.
Rows (`raw/dafny-oracle-rows.txt`), 8 columns
`tag|occ|identity|acked|committed|terminal|receiptSettled|conserved`.

`raw/c3-oracle-correspondence-vitest.log`:

```
oracleRows 16 | oracleMandatory 14 | oracleHistorical 2 | oracleOther 0
productionRows 14 | matched 14 | missing [] | extra [] | mismatched 0 | skipped 0
```

The two `C3_HIST_LEGACY_GAP_*` rows are the HISTORICAL counterexample
(`acked=true, committed=false, conserved=false`) and are NOT part of the
mandatory production roster; the corrected production observation of the same
scenario is the `C3_REQ_OVERLAP_CORRECTED_*` pair.

## W3 — executable qualification (R1–R6)

`apps/vscode/src/sdk/__tests__/dhp0304c3.atomic-commit-conservation.test.ts`,
9 tests, all passed on the corrected source; real incumbent writer + independent
committed-byte reader over an isolated temp data directory. NEVER LIVE.

| Witness | Case |
| --- | --- |
| R1 | `C3-R1-RED` — overlapping pair conserves both acknowledged facts (exact identities); pre-fix RED is `raw/c3-necessity-prefix-red.log` |
| R2 | `C3-R2-SERIALIZED` (deferred sink: `maxInFlight=1`, successor snapshot already carries the predecessor's acknowledged fact), `C3-R2-MULTI` (4 outstanding) |
| R3 | `C3-R3-FAILURE` — rejected commit certifies nothing, prior fact conserved, later valid opportunity commits |
| R4 | `C3-R4-TERMINAL`, `C3-R4-OVERLAP-SETTLEMENT` |
| R5 | `C3-R5-RETENTION` — bounded retention with protected guard |
| R6 | `C3-R6-RECONSTRUCTION` — independent readback, exact tuples, no authority |

## Regressions and gates

- Predecessor C1/C2/parent: 8 files, **44/44 passed**
  (`raw/prior-predecessor-regressions-vitest.log`). C2 oracle roster
  13 oracle / 13 prod, `missing=0 extra=0 mismatched=0 historical=2`;
  `C2_OVERLAP_GAP_A` now observed as `...|true|true` (corrected).
- Incumbent DJO-01: 5 files, **47/47 passed**
  (`raw/incumbent-lifecycle-djo01-regressions-vitest.log`).
- Incumbent HOTS-01: **baseline-relative** — 3 files, 5 failures identical on
  the pre-fix ENTRY_HEAD source, i.e. pre-existing, not ACT-attributable.

## Honest limitations

- No fsync/power-loss durability, native OS restart, external simultaneous
  writer, live delivery or exactly-once claim is made. "Acknowledged" is the
  incumbent commit acknowledgement, not OS durability.
- `persistSafely()` (advisory writes from `record()` /
  `retainUndeliveredEvidence()`) is not routed through `runExclusiveCommit`; a
  race between an advisory write and an in-flight commit is outside this ACT's
  scope and is recorded as a separate reopen condition.

## No authority expansion

No execution authority, automated replay, admission class, host binding,
scheduler, ledger, payload store, permission path, notification authority,
production switch, dogfood activation, network call, provider invocation, push,
release or VSIX packaging was introduced. No real command or background job ran.
