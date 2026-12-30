# ACT-CLINEMM-ALM-02-C4 — W1 observed trace receipt

ENTRY = 3ee17d8ffb7bdaa6e5145e72d98e27d62db9c337 (tree 60f12d4f894cea60cf07535f7d95badf32bcf42e), branch main.
W0 admission observed: host task-work ledger holds `root` (semantic) plus the two HOST-created
executable children `repository-hygiene` and `extension-typecheck`, both mandatory outstanding.
Selector echo is NOT used as authority; the ledger items are the observed admission.

## Additive C4 inputs (ACT-owned, no production delta)

- tools/formal-verification/verification/alm02c4.correspondence.manifest.json
  frozen BEFORE the qualifying run: 16-parent roster (13 C2 + 3 C3), 3 separately declared extra
  controls, per-field E/V/T applicability with reasons, predeclared relations.
- apps/vscode/src/sdk/__tests__/alm02c4.w1.observed-trace.test.ts
  additive witness on the SAME incumbent seam as the frozen C2/C3 witnesses (frozen bytes untouched).
- tools/formal-verification/verification/alm02c4.c3-projection-red.ts
  reads the frozen C3 harness bytes and the E3 observed rows; never edits either.

## C3 projection RED (reproduced, source/trace premise discriminator)

C3_PROJECTION_RED_CONFIRMED prepares=["C3-AP2.decline","C3-AP3.foreign"]
reserved-unmeasured=["C3-AP1.approve","C3-AP2.decline","C3-AP3.foreign"] (see c3-projection-red.txt).
The frozen C3 harness feeds `prepares := 1` for AP2/AP3 where the E3 observed rows record prepares=0,
and `reserved := true` where no reservation observation exists at all. The old emitted equality hid
the wrong input projection. Retained as a discriminator, NOT an unauthorized-start claim.

## Preliminary working-tree capture (19 rows: 16 parents + 3 extra controls)

rows-c4-w1.preliminary.jsonl — captured on the working tree BEFORE the qualifying commit; the
qualifying capture is re-run on the committed subject (W5). Measured highlights:
- 13 C2 parent rows and 3 C3 parent rows emitted with actual occurrence identity
  (sessionId/taskId/toolCallId/publishedApprovalRequestId) and measured event ordinals.
- C3-AP1.approve: interactions 1, explicitApprovals 1, prepareAttempts 1, startCalls 1, starts 1,
  deliveredMarker true, reservations [] (Learn protected → reservation inapplicable, NOT true).
- C3-AP2.decline: interactions 1, explicitApprovals 0, prepareAttempts 0, starts 0.
- C3-AP3.foreign: foreign attempt refused-as-noop (matchedPublishedCard false), later matched
  decline handled, interactions 1, explicitApprovals 0, starts 0.
- Measured chronology: manager.start is entered BEFORE prepare (startSeq < prepareSeq) because the
  prepare happens inside start; prepare COMPLETION precedes the fixture spawn (prepareSeq < spawnSeq).
  Chronology relations must use prepare-completion-before-spawn, not start-call-before-prepare.
- C4-EX1.human-learn-off: Learn OFF, carded ASK approved → 1 card, 1 interaction,
  explicitApprovals 1, prepares 1, starts 1, delivered. Learn OFF does not forbid ordinary
  operator-authorized starts.
- C4-EX2.learn-reserve-refused: reserve() ATTEMPTED and returned false (null record),
  learnDisposition no_intervention / evidence_not_reserved → no suppression, cards 0, starts 0.
- C4-EX3.prepare-failure: approved card, prepareAttempts 1 / prepareFailures 1, startCalls 1,
  starts 0, delivered false (no start on a failed preparation).

Remaining for this item: re-capture on the committed qualifying subject after the ACT-owned inputs
are committed (W5 step 2).

## Qualifying capture on the committed subject

ACT-owned inputs committed (normal hooks, gitleaks reviewed false-positive dispositions only):
- c618184ab784268a2f8cb522808bad73e7d8a40c (tree fb8560d51b35b58575a333623945ae8779596abf)
- 007b6ef9ef9cdb0f513745da46ef517044223218 (tree 08e668869a4eae34f07fddcecd69a0183d99a21e)

Witness re-run on the clean committed working tree at 007b6ef9: exit 0, 4 tests passed.
rows-c4-w1.jsonl — 19 rows emitted exactly once; parentCoverage 16/16 (13 C2 + 3 C3),
extrasCovered 3/3, zero duplicates, every row carries sessionId/taskId/toolCallId identity.

