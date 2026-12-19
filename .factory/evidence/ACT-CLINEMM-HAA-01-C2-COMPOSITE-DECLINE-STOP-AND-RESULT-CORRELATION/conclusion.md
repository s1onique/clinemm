# ACT-CLINEMM-HAA-01-C2 — Conclusion

## Result
The selected composite route (AgentRuntime + createShellTool + SdkInteractionCoordinator +
real webview response ingress + SdkTaskControlCoordinator cancel ingress) was exercised
with executable REAL_PRODUCTION_SEAM witnesses (NOT_LIVE). All 11 focused C2 tests pass.

## Rows (all PASS, see raw/03-c2-witness-vitest.txt)
- C2-CHECKPOINT: real 2-occurrence batch, sequential mode, each admitted once in source
  order, distinguishable results correlated by toolCallId.
- C2-R09a: A pending ASK -> own NO => 0 A admissions + denied/error result; B own YES =>
  1 B admission + B's own correlated result; no A->B transfer.
- C2-R09b: own YES positive (1 admission, success) vs ordinary executor failure (1
  admission, structured success:false) vs policy denial (0 admissions, control_plane).
- C2-R09c: production serializes ASK (single pending slot); stale A YES inert while B pending;
  fresh own B YES admits once.
- C2-R10a: unstopped control — A admitted at barrier, B genuinely not-yet-admitted; release
  -> B executes once.
- C2-R10b: accepted stop while A admitted/running and B not-yet-admitted — observed guard
  A epoch0 true, B epoch1 false -> B fails closed (admission_authority_invalidated,
  control_plane), B never admitted; A already-admitted settles honestly.
- C2-R10c: stop while occurrence pending denies it; late YES for cleared identity inert
  (0 admissions).
- C2-R11a: parallel group ordered completion A then B; per-occurrence correlation.
- C2-R11b: controlled reverse completion B before A (barriers + observed hook); each result
  stays correlated to its own occurrence, no loss/duplication.
- C2-R11c: duplicate YES ingress -> admitted once, no duplicate result.

## C1 residue
- Audit correlation: PASS — C2-AUDIT: two distinguishable occurrences emit 2
  approval.entry.v2 with distinct correlationId+digest, 2 approval.terminal.v2 paired by
  correlationId, hostDecision.compose.v2 present.
- I3 persisted transcript readback: PARTIAL — fixture mocks @core/storage/disk.saveClineMessages;
  actual disk write/readback not observed on selected happy-path fixture.
- Exact-subject binding: PASS on frozen test-only subject 0fcf622 (focused gates re-run on
  the committed subject; clean tracked tree before/after).

## Disposition
LOCAL_ENGINEERING_DISPOSITION = C2-D1 for the selected R09/R10/R11 rows (source-qualified
control + result correlation; no invariant defect demonstrated). Consolidated HAA-01 remains
PARTIAL because I3 persisted readback is partial and incumbent VTK-AA/BWA/TOCA/storage suites
were not executed in this session; parent D3 preserved. Missing-result/durable-recovery
remains deferred to HAA-02.

## Limitations
- Incumbent VTK-AA/BWA/TOCA/storage gates NOT executed in this session.
- Stale gitignored dists had to be rebuilt (no tracked delta).
- Initial apparent R10b failure was the stale dist artifact, not a product defect.
