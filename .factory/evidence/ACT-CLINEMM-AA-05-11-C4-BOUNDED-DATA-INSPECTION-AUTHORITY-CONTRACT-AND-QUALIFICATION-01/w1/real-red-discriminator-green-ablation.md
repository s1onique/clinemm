# W1 — REAL RED → discriminator → necessity → GREEN (exact subject)

## Fresh RED (before any edit, exact subject 951a327f8)
`w0` focused runs: C3 witness 4/4 PASS (characterizing the mismatch),
C2 harness 14/14 PASS. Inconsistency reproduced at the real seam:
- `buildToolPolicies(DEFAULT_AUTO_APPROVAL_SETTINGS).inspect_json == { autoApprove: false }`
- `isReadTool("inspect_json") === false`, `isToolAutoApproved("inspect_json", DEFAULT) === false`
  while `read_files` and `scoped_integrity_verify` were `true`
- real coordinator composed route: 1 approval-card publication, 2 raw `awaiting_approval` phase writes.

## EXACT ELIGIBILITY AND PRODUCTION DELTA (one change, one file)
`apps/vscode/src/sdk/sdk-tool-policies.ts` — `isReadTool()` read-class list gains `"inspect_json"`.
No other production source change. No new authority field, no bypass, no alternate authorizer,
no change to any other tool class (edit/command/browser/unclassified), no permission-default change.

## Probe immediately after the single edit
- `aa0511c3` RED-1/RED-2/RED-3 flipped to FAIL (they characterized the old behaviour)
- `aa0511c2` N2 + N8 flipped to FAIL (they encoded the old behaviour)
- every other assertion stayed PASS (13 passed of 18 before supersession updates).

## ACT-owned contract witness (new, 10 tests)
`apps/vscode/src/sdk/aa0511c4.bounded-data-inspection-eligibility.witness.test.ts`
- G1 consistency: registered AND read-class; never edit/command.
- G2 decision: readFiles=true eligible; readFiles-only authority sufficient; readFiles=false refused;
  edit/browser/mcp-only authority refused.
- G3 composed route: 0 publications, 0 raw `awaiting_approval` writes, distinctCommittedWaits
  reported UNKNOWN (setTurnPhase carries no occurrence identity), terminal approved=true.
- C1 conservation: readFiles=false → 1 publication, approved=false (ASK preserved).
- C2 conservation: session invalidation → 0 publications (both with and without authority).
- C3 conservation: foreign approval id cannot settle a live wait; replay after settlement refused.
- B1 bounds: `path`/`url`/`ref`/`grant` refused `request_invalid` with emittedChars=0;
  lawful shape complete with exact 4 sorted keys; malformed/missing/oversized/ambiguous honest
  non-results; every result dataScope=caller_supplied_content_only and emittedChars<=4096.
- B2 equivalence: count=4, rows count=3, record complete, select bounded, excerpt bounded
  (kernel untouched by the eligibility correction).
- N-TARGET: unrelated `run_commands` still 1 publication + ASK; write/browser decisions unchanged;
  unknown tool refused; `read_files` refused when readFiles=false.
- NECESSITY discriminator: a non-member peer is refused while the member is eligible; the decision
  equals `settings.actions.readFiles` in both polarities, all other settings held fixed.

## Necessity ablation (executed, restored)
Removed the single `"inspect_json",` membership line (grep count 2 → 1) and re-ran C3+C4 witness:
- 7 FAILED: C3 RED-1/RED-2/RED-3 and C4 G1/G2/G3/NECESSITY.
Restored the file byte-exact from the ablation backup (grep count 1 → 2):
- 14/14 PASS across C3+C4.

## Superseded assertions updated to the corrected contract (with supersession notes)
- `aa0511c3.classification-consistency.witness.test.ts` RED-1/2/3 assert the corrected consistency.
- `aa0511c2.composed-workflow.test.ts` N2 (conservation exercised where a card IS prepared:
  readFiles=false) and N8 (only the readFiles decision is conferred; write/browser refusal and
  readFiles=false fail-closed).

## Focused result on the edited subject
`w1/w1-w2-focused-tests.log`: 3 files, 28/28 PASS
(C4 10/10, C3 4/4, C2 14/14).
