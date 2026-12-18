# Witness and ablation receipts

Runner: `~/.bun/bin/bun` (Bun 1.4.2), Vitest v4.1.10. cwd = `apps/vscode` for tests; repo root for hygiene.
Witness suite: `src/sdk/__tests__/containment-recovery-evidence-conservation01-c1c1.crlec01.test.ts` (new).
Stimuli are SYNTHETIC; no live incident, no live model behaviour, no live containment hold is asserted.

## GREEN (18/18) — `raw/c1c1-witness-green.log`, exit 0

A — same-boundary blocking-membership provenance
- A1 a count from the HOLD boundary + an identity set replaced by a LATER evaluation ⇒ `PARTIAL` (not `KNOWN_COMPLETE`); `blockingSetBoundary.blockingJobCount === "UNOBSERVED"`; summary and provenance agree through the hint.
- A2 ONE evaluation that supplied BOTH count and matching ids ⇒ `KNOWN_COMPLETE`.
- A3 count mismatch ⇒ `PARTIAL`; positive count with no ids ⇒ `UNKNOWN`; exact zero + empty ids ⇒ `KNOWN_EMPTY`; `classifyBlockingMembership(1,1,false) === "PARTIAL"`.
- A4 a boundary-less (historical/legacy) incident never claims `KNOWN_COMPLETE` from cardinality.

B — reconciliation acquisition availability (through real capture/export entry points)
- B1 `DISABLED` (manual capture, sink disarmed).
- B2 `ARMED_NO_MATCHING_EVENTS` (armed, nothing retained, nothing evicted, selection boundary named).
- B3 `ARMED_MATCHING_EVENTS`.
- B4 `ARMED_UNRELATED_EVENTS_ONLY` (retained records exist, none match the subject).
- B5 `ARMED_EVICTION_SUBJECT_LOSS_UNKNOWN` (`ringEvictedRecordCount > 0`, `subjectLoss === "UNKNOWN"`, reason present).
- B6 `ACQUISITION_FAILED` (matcher throws at the acquisition boundary; never an empty capture; failure dominates matching).
- B7 the snapshot carries the sink generation; re-arming bumps it.
- B8 the automatic capture boundary writes the same acquisition snapshot.
- B9 the classification survives the REAL export path into the DECOMPRESSED archive `manifest.json`
  (`sources[reconciliation-timeline.jsonl].acquisitionClassification === "ARMED_NO_MATCHING_EVENTS"`).

C — per-blocker causal capsule rather than the 16-newest source quota
- C1 an older blocker's causal rows survive 16 newer same-session noise rows under real byte pressure (`enforceManualIncidentByteBound`).
- C2 two blockers of different ages both conserved; the capsule NEVER prefers a foreign-session row even when its job id matches.
- C3 deterministic repeated selection (identical retained events); bounded persisted bytes; truncation/loss recorded.
- C4 excess blockers beyond the quota (20 > 16) report WHICH identities are missing (`omittedBlockerJobIds`, `membershipKnown === true`).
- C5 unknown blocking membership preserved as unknown (`membershipKnown === false`), no job identity invented.

## Ablations (each: mutate committed source → run witness suite → restore from backup; verified restored by `cmp`)

| Ablation | Mutation | Exit | Failing witnesses | Receipt |
| --- | --- | --- | --- | --- |
| A boundary validation | `buildAutomaticIncidentSummary` reverted to legacy `classifyBlockingMembership(holdCount, incident.blockingJobIds.length, true)` | 1 | A1, A4 (2 failed / 16 passed) | `raw/ablation-a-boundary.log` |
| B availability distinction | eviction branch disabled (`false && evicted > 0`) in `classifyReconciliationAcquisition` | 1 | B5 (1 failed / 17 passed) | `raw/ablation-b-availability.log` |
| C causal priority | `selectCausalCapsule` comparator reverted to newest-first (`b.index - a.index`) | 1 | C1, C2 (2 failed / 16 passed) | `raw/ablation-c-causal-priority.log` |

## Real gaps found by the witnesses during this ACT (fixed, not pre-designed)
1. The FIFO ring eviction (`ring.shift()`) never incremented `ringEvictedRecordCount`; only the test shrink setter did. Fixed so an unaccounted eviction cannot make a legitimate absence indistinguishable from an unknown one.
2. `clearReconciliationDiagnosticRecords` left the eviction counter behind (mirrors BJLA's clear reset).
3. `selectCausalCapsule` ranked a foreign-session row at priority 0 whenever its job id matched; now foreign-session rows are CONTEXT (priority 5).
