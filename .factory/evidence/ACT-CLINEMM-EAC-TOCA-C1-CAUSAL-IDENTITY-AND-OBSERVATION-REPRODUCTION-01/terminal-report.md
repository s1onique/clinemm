# ACT-CLINEMM-EAC-TOCA-C1-CAUSAL-IDENTITY-AND-OBSERVATION-REPRODUCTION-01

TERMINAL REPORT (bounded / partial — D2).

## Identities

- ENTRY_HEAD = 0d40dd9f40e0e9dc3daee14a961f2c33c92699ad ; tree b42faedcaa3c6f76e6e89c4b21b3da8759355dee
  (matches PREDECESSOR_HEAD/PREDECESSOR_TREE; worktree clean at admission).
- Subject/FINAL repair commit = b77ee9424a71a1e0e6f999a2353f10da6b5db6c9 ; tree 569ac9bd6845b52501559611ff83601edbf7b698
  (source + witness tests). Evidence commit bound separately (see manifest).
- Predecessor ancestry: `git merge-base --is-ancestor 0d40dd9f4 HEAD` exit 0 (predecessor is ancestor of HEAD).
- INCIDENT_SOURCE_HEAD = 0b8e1670b95ab1e25cf70c67865271253244c0a7 — INCIDENT_OBJECT_UNAVAILABLE_RECON (not present in
  main or the checked worktrees; recon only, NOT proof of non-ancestry).
- Protected stash: stash@{0} = 2419b000f533af247bce3477bbfa29118e96eb35 (SEP01-baseline-vscode) — intact, untouched.
- Worktree after commit: clean (`git status --short` empty).

## Branch B — successor causal identity (REPAIRED / locally qualified)

Predecessor defect: the successor fence was a presence Boolean (`bcbContinuationSuccessorAdmitted`)
that was cleared by an independent-prompt streaming write and could not distinguish a stale verdict
from a current one. Two witnessed states have identical committed phase/writer/epoch
(`streaming` + `session-event-pending-prompt-submitted`):
  - stale A verdict over an admitted successor (under-fencing, **B07**);
  - current stalled verdict applied while the BCB hold suppressed `resumable` on a preserved
    `observation_unavailable` reason (eac02 R02 — must commit).

Repair (source-derived causal identity, no presence Boolean, no public/protocol change):
- coordinator-private monotonic `bcbSuccessorAdmissionGeneration` incremented in the
  `pending_prompt_submitted` streaming writer (BOTH host-owned continuation and independent prompt);
- captured at the three production decision fire sites alongside `(sessionId, taskId, enqueueEpoch)`;
- at commit (`applyBlockedCompletionContinuationOutcome`, `stalled_no_progress`): refuse when the live
  generation advanced since capture. DV-01 operator-cancel fence preserved; current committed verdicts
  (decided after admission) still commit.

Discriminator outcomes (executed):
- B01 (RED-B-01, stale over host continuation, same epoch): GREEN — eac-toca RED-B-01 passes.
- B03 (current failure accepted; no perpetual Generating): GREEN — eac02 R02/R03 commit
  `session-event-bcb-blocked-stalled-no-progress`; witness probe P5 (B's own stall) committed `error`.
- B07 (stale over independent-prompt successor): GREEN — new permanent eac-toca B07 test.
- B10 / ordinary completion / BCB-ELM denial: GREEN — bctl01 13/13.
- DV-01..DV-04 (operator cancel / successor episode / admitted-unstarted / gone session): GREEN — 4/4.
- eac02 R01..R05, X01: GREEN — 7/7.

Negative control (ablation): with the generation fence disabled (`false &&`), BOTH RED-B-01 and B07
fail (2 failed) — the discriminator is load-bearing for both successor origins. Source restored.

Witness suite on the committed subject: bctl01 (13) + bctl01-c1 (4) + eac-toca (2) + eac02 (7) = 26/26 GREEN.

## Branch A — terminal-observation non-discharge (NOT REPRODUCED this session)

Status: HALT_RED_NOT_REPRODUCED_A / bounded recon only. No RED-A established and no speculative
A repair applied. Bounded recon located the observation/receipt/discharge seam in
`apps/vscode/src/sdk/background-notify-coordinator.ts` (`settleTerminalObservation`, terminalReceipts
retention, `MAX_TERMINAL_RECEIPTS`, `command_status` Path B/C/C'). No production-seam A01..A09 experiment
was completed, so no A-side disposition is claimed. Existing hbop01/ctqc01 baseline failures are recorded
as baseline only (see below), not treated as a reproduced RED-A.

## Gates actually executed (on the committed subject)

- Repository hygiene: PASS — `bun run verify:repository-hygiene` (exit 0; 18381 tracked paths).
- Extension typecheck: PASS — `apps/vscode ./node_modules/.bin/tsc --noEmit` (exit 0).
- Biome (4 changed files): PASS (exit 0; `--semicolons=as-needed`).
- Witness/regression suites: 26/26 GREEN (see above).
- Baseline failures (pre-existing, NOT caused by this change): 9 — hbop01 (HBOP-01,02,10,11,20,30,31,60)
  and ctqc01 (CTQC-05), matching the predecessor's reported nine.
- Q01–Q22 / FQ01–FQ08 / CP01–CP10 (Appendix A) and canonical VTK gate: NOT RUN this session.

## Terminal disposition

D2 EAC_AUTHORITY_COMPOSITION_PARTIAL.

Branch status: B_CAUSAL_IDENTITY_QUALIFIED (bounded), HALT_RED_NOT_REPRODUCED_A (bounded recon only).
No joint D1. No live/VSIX/dogfood action (LIVE_QUALIFICATION=OPERATOR_PENDING). No release authorization.

FIRST_UNESTABLISHED_BOUNDARY = Branch A reproduction at the real observation/receipt/delivery/BCB
discharge seam, plus the mandatory Q/FQ/CP and canonical exact-subject VTK campaign.
REOPEN_CONDITION = reproduce defect A at the real production observation seam (A01–A09) on the frozen
subject, then execute the inherited Q/FQ/CP matrix (Q11–Q15 first for B, then the full Q16/Q22/FQ/CP
composition and canonical VTK gate) with exact-head receipts.
