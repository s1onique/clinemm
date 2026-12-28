# MPS-04-C3 — I4 PARTIAL receiving/copy tranche

**Status: PARTIAL. This is NOT the I4 completion witness.**
`.factory/evidence/mps04-c3/I4.md` is deliberately NOT written: the I4 exit
witness requires the real I1→I2→I3 host coordinator to publish a POPULATED
`skillExposureReport` into the actual terminal message, plus TWL on/off,
failed/cancelled receiving and history restore cases. I3 is not implemented yet,
so that connected witness cannot run.

Markers delivered by this note:
`I4-RECEIVING-WIRING-COMMITTED`, `WEBVIEW-TEST-28-PASSED`.

## Commit

`8ab775190` — feat(mps04c3): I4 receive, render and copy the host skill-exposure
report in the terminal completion row

Files (3 files, +116 / -2):
- `apps/vscode/webview-ui/src/components/chat/CompletionOutputRow.tsx`
- `apps/vscode/webview-ui/src/components/chat/ChatRow.tsx`
- `apps/vscode/webview-ui/src/components/chat/CompletionOutputRow.test.tsx`

## What was implemented

- `CompletionOutputRow` accepts a new optional `skillExposureReport` prop typed by
  the incumbent shared carrier `ClineSkillExposureReport` (ExtensionMessage.ts
  line 1662). The section is an INDEPENDENT optional sibling of the incumbent
  `telemetryReport`; neither is nested inside the other.
- Deterministic host footer rendered BELOW the model's report, outside
  `.completion-output-content`, under `data-testid="skill-exposure-footer"`.
  The model-authored `text` is never rewritten.
- Copy/export: `textToCopyWithSkillExposure` builds `text + "\n\n" + markdown`
  ONLY when a non-empty `markdown` is present, so the exported bytes begin with
  the unmodified model report and contain the host section exactly once. The
  incumbent `CopyButton` uses it.
- `ChatRow` passes `skillExposureReport={message.skillExposureReport}` from the
  existing terminal message carrier, so the field is no longer an unread stamp.

## Executable evidence

- `~/.bun/bin/bunx tsc -p apps/vscode/webview-ui/tsconfig.app.json --noEmit`
  → exit 0.
- `~/.bun/bin/bunx vitest run --root apps/vscode/webview-ui src/components/chat/CompletionOutputRow.test.tsx`
  → 28/28 passed (command job `cmd_my6xozvxqa64o3zv`), including two new
  witnesses:
  1. renders the skill-exposure footer outside the model text and exports it
     exactly once (exported text === `All done!\n\n<markdown>`, one occurrence of
     `**Skill exposure**`, model text byte-identical);
  2. absence of the prop AND an empty/legacy `markdown` both leave the row, the
     text and the copy byte-unchanged (no footer, copy === `All done!`).

## Honest limitations (still open for I4)

- These are component-level receiving witnesses with an INJECTED report. They
  are not the connected host→webview witness; they do not claim a populated
  report was produced by the real coordinator.
- Still open: (B) remaining routes — hub receiving composition, trusted user-only
  slash expansion, effective model-facing catalogue vs trusted discovery, no
  double counting on slash pass-through; and the incumbent failed/cancelled
  receiving paths plus history persistence/restore of the report.
- Still open: (C) R02/R06 bounded accounting closure (id validity/saturation →
  coverage degradation, per-event traversal/temp-set bounds, checked aggregates
  and omission overflow, freeze + generation fencing through
  retirement/eviction/restart, reject late events, distinguish observed-empty vs
  partial/unavailable/disabled/legacy).
