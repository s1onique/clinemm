# MPS-04-C3 — I4d legacy `ask: completion_result` receiving path

`I4D-LEGACY-ASK-PATH|WITNESS-EXECUTED`

Commit: `3170becd0` — feat(mps04c3): I4d pass the optional skill-exposure
report into the legacy ask:completion_result terminal row

## Defect found on the real receiving seam

`apps/vscode/webview-ui/src/components/chat/ChatRow.tsx` had three
`CompletionOutputRow` call sites. The I4a commit wired the `say` path (line
~1215, `skillExposureReport={message.skillExposureReport}`) but the LEGACY
`ask: completion_result` path (line ~1327) still passed only
`framing` / `handleQuoteClick` / `quoteButtonState` / `text`. Legacy tasks reach
the terminal row ONLY through this branch (no SDK translator), so the host
section would have been stamped on the message but never rendered or copied
there.

## Repair

The legacy branch now passes `skillExposureReport={message.skillExposureReport}`
into `CompletionOutputRow`, exactly like the `say` path. No change to framing
resolution, row identity, model-authored text or `telemetryReport`.

## Executable evidence

Command: `~/.bun/bin/bunx vitest run --root apps/vscode/webview-ui
src/components/chat/CompletionOutputRow.test.tsx`
Result: **29/29 passed** (command job `cmd_my6xssfe62lhyqpl`), i.e. the previous
28 plus the new witness:

- "a non-completed presentation renders and copies the host section exactly once
  with the model text unchanged": with `presentation="pending"` and a populated
  report, the host footer renders under `data-testid="skill-exposure-footer"`,
  the model-authored content (`.completion-output-content`) does NOT contain the
  section, and the copy action exports the original text followed by the section
  EXACTLY ONCE (`exported.split("**Skill exposure**").length - 1 === 1`), with
  `exported.startsWith("Stopped before finishing.")` true.

## Honest limitations

- This is a component-level receiving witness with an INJECTED report, not the
  connected host→webview populated-report witness (that needs I3's terminal cut
  and publication, which is not implemented).
- `TerminalReportFraming` only defines `kind: "completed"`
  (`terminalReportFraming.ts:54`), and `CompletionReportPresentation` is
  `"streaming" | "pending" | "superseded" | "authoritative"` (line 184). Only
  `"superseded"` takes a special render branch, so `"pending"` exercises the
  ordinary non-completed row. A dedicated failed/cancelled terminal row path was
  NOT separately located/wired: that remains open under I4b.
- History persistence/restore of the section was NOT exercised by an executable
  witness in this tranche; it remains open under I4b.
- The remaining routes (hub receiving composition, trusted user-only slash
  expansion, model-facing catalogue vs trusted discovery, slash pass-through
  non-double-count) are untouched and remain open.
