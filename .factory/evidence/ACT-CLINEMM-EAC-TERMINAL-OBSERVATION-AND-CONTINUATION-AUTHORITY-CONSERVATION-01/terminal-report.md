# ACT-CLINEMM-EAC-TERMINAL-OBSERVATION-AND-CONTINUATION-AUTHORITY-CONSERVATION-01

TERMINAL REPORT (bounded / partial — D2).

## Identities

- ENTRY_HEAD = e4d60f958b5bfa5bb1c2dd0751391d7feb6eb0ad ; tree b1712059e9763e274edd3af72b6c9154ba20f603
- INCIDENT_SOURCE_HEAD = 0b8e1670b95ab1e25cf70c67865271253244c0a7 (NOT present in this repo; `git cat-file -e` and
  `git merge-base --is-ancestor` both exit non-zero). Historical causal attribution on the incident-era source is
  therefore NOT established here; the current-subject seam was exercised instead.
- INCIDENT_ANCESTRY_DISPOSITION = INCIDENT_OBJECT_UNAVAILABLE_RECON (recorded as recon, not proof of absence).
- Incident ZIPs verified byte-identical to operator SHA-256:
  - clinemm-incident-manual-incident-mxrelx8j-1-l5pywd.zip = d05c23ba9eb9cc6a9296ae533c44c07541ff2657e415e33efbd0bd42d4e837b1
  - clinemm-incident-manual-incident-mxren8wb-2-vw04v5.zip = bda737148e650fc2a3df74fd7bcc4bda9df3a5e9a9d8c721b4d50ae3a451e44d
- Protected stash: stash@{0} = 2419b000f533af247bce3477bbfa29118e96eb35 (SEP01-baseline-vscode) — untouched.

## Defect B — authority divergence (REPAIRED this session)

Red (current subject, pre-fix): a delayed `stalled_no_progress` verdict committed `streaming -> error`
(`session-event-bcb-blocked-stalled-no-progress`) over an ADMITTED successor.
Evidence: failing baseline test
`apps/vscode/src/sdk/__tests__/execution-authority-convergence-terminal-observation-continuation-authority.eac-toca.test.ts`
RED-B-01 — pre-fix "expected 'streaming' received 'error'".

Root cause (source-derived): `applyBlockedCompletionContinuationOutcome` ownership fence
(`apps/vscode/src/sdk/sdk-session-event-coordinator.ts` ~L5125-5137) only refused when the committed phase was
`resumable` and not the BCB hold (the operator-cancel case, DV-01). When the host-owned continuation successor
advanced the committed phase to `streaming` (writer `session-event-pending-prompt-submitted`, same epoch), the
`=== "resumable"` predicate was false, so the obsolete disposition was not refused and overwrote the successor.

Bounded repair: coordinator-local admission signal `bcbContinuationSuccessorAdmitted`, set ONLY at the host-owned
continuation admission branch, cleared on an independent-prompt streaming write, and enforced at the stalled
disposition commit boundary. Fence is at effect/commit, not entry.

GREEN: `eac-toca.test.ts` RED-B-01 passes; existing `bcb-blocked-terminal-liveness01-c1` (4/4) passes; eac02 (7/7)
passes. Pre-existing failures: 9 tests in hbop01/ctqc01 fail identically at baseline (confirmed by stashing the
change) — NOT caused by this repair.

## Defect A — observation non-discharge (NOT ESTABLISHED this session)

NOT reproduced, NOT repaired, NOT disproven here. No speculative patch applied.

## Gates run on current working copy (pre-commit)

- repository-hygiene: PASS (`bun run verify:repository-hygiene`, exit 0).
- extension typecheck: PASS (`apps/vscode bunx tsc --noEmit`, exit 0).
- biome lint on changed files: PASS (exit 0).
- Q01-Q22 / FQ01-FQ08 / CP01-CP10 / canonical VTK gate: NOT RUN this session.

## Terminal disposition

D2 EAC_AUTHORITY_COMPOSITION_PARTIAL — branch B causally established and repaired; branch A and the full
qualification/formal/composition campaign not established. No joint D1 claim. No live/VSIX/dogfood action taken.

FIRST_UNESTABLISHED_BOUNDARY = defect A reproduction + full W4-W8 qualification campaign.
REOPEN_CONDITION = reproduction of defect A at the real observation/receipt/BCB seam on source availability, plus the
Q/FQ/CP mandatory gates on the frozen subject.
