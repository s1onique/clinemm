# MPS-04-C3 — I3a host-owned terminal cut seam

`I3A-TERMINAL-CUT-SEAM|WITNESS-EXECUTED`

Commit: `1f8f3d76b` — feat(mps04c3): I3a host-owned terminal cut publishes the
frozen skill-exposure report (declare only on proven-complete scope)

## What was missing and why it blocked the vertical slice

The extension registry exposed feeds but NO terminal cut, so `declareCompleteWindow()`
was never called in production (a repo-wide grep showed it only in
`skill-exposure-telemetry.test.ts`). Therefore every real scope reported
`coverage: "unavailable"` with `totals: null`, and the exposure counts could not
be observed at all (recorded as the I2b7 blocker).

## Implemented

`apps/vscode/src/sdk/skill-exposure-report.ts`:

- `reportFromSnapshot(snapshot)` — one pure projection onto the shared
  `ClineSkillExposureReport` carrier; `totals` is NULL whenever coverage is
  `unavailable` (never a fabricated zero). `resolveSkillExposureReportForSession`
  now reuses it (no behaviour change).
- `cutSkillExposureReportForSession(sessionId, { windowComplete })` — the
  HOST-OWNED terminal cut:
  - completeness is NEVER inferred: `accumulator.declareCompleteWindow()` is
    called only when the caller passes `windowComplete === true`;
  - the snapshot is frozen ONCE (`accumulator.freeze()`), so a late event can
    neither change the emitted receipt nor reopen the scope;
  - the scope is RELEASED through the owner lifecycle after the cut
    (`registry.release`), so the bounded registry does not keep tombstones;
  - it never throws, never awaits, does no I/O, and an absent/blank/unobserved
    scope yields the explicit `unavailable` receipt.

`apps/vscode/src/test/cline-core-vitest-stub.ts` — re-exports the REAL
skill-exposure telemetry surface from live SDK source (same deep-relative
pattern as the incumbent re-exports). Without it `new SkillExposureRegistry()`
was `undefined` under the apps/vscode vitest `@cline/core` stub alias, so the
extension seam could not be imported at all.

## Executable witnesses (observed)

Command: `~/.bun/bin/bunx vitest run --root apps/vscode
src/sdk/__tests__/mps04c3-i3a-terminal-cut.test.ts`
Result: **5/5 passed** (job `cmd_my6xzegyo1idr91z`) driving the real exported
extension seam:

1. BEFORE the cut, with an exact-digest load + submission observed, the report
   is honestly `unavailable` with `totals === null` and the Markdown says
   "NOT zero";
2. a PROVEN-COMPLETE cut publishes populated counts: `loaded 1`,
   `distinctExposedVersions 1`, `uniqueRequestsWithSkillMaterial 1`, plus the
   version id and the full-digest prefix in the rendered section;
3. an UNPROVEN window (`windowComplete: false`) is NOT declared complete — the
   cut stays `unavailable` with null totals;
4. a LATE duplicate attempt and a genuine later attempt after the cut cannot
   change the emitted receipt (byte-identical JSON) and the released scope is
   not silently reconstructed as complete (subsequent resolve is `unavailable`);
5. an unobserved or blank scope yields an explicit `unavailable` receipt and
   never throws.

## Honest limitations

- The cut is implemented as a host-owned seam and is witnessed through the real
  extension module, but it is NOT yet WIRED at the incumbent coordinator's
  terminal publication point (`sdk-session-event-coordinator.ts` /
  `sdk-task-control-coordinator.ts`). No connected host→webview run exists, so
  `.factory/evidence/mps04-c3/I3.md` (markers
  `I3-TERMINAL-STRUCTURED-REPORT|WITNESS-EXECUTED`) is deliberately NOT written.
- Whether a given scope is genuinely `windowComplete` is a HOST fact that this
  ACT has not yet derived anywhere; passing `true` in the witness is an input,
  not a claim that production can assert it.
- `@cline/core` dist was rebuilt locally (`bun -F @cline/core build`, 16.58s) to
  run the extension witness; dist is gitignored, so the `extension-typecheck`
  blocker on committed source alone is unchanged.
