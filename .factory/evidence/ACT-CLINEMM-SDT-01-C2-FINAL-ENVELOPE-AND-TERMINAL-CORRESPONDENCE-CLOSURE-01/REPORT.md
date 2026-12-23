# ACT-CLINEMM-SDT-01-C2 — Final-Envelope & Terminal Correspondence Closure

Terminal disposition: **D1 `SDT01_C2_FINAL_ENVELOPE_TERMINAL_CORRESPONDENCE_SOURCE_QUALIFIED`**.

Narrow fix-forward on the existing `glob_workspace_files` operation. No new
features, no new authority, no feature flag, no generic tool wire redesign, no
other tool changes. No push, release, packaging, VSIX or live dogfood.

## 1. Custody

| Item | Observed value |
| --- | --- |
| Origin | `s1onique/clinemm` |
| Branch | `main` |
| ENTRY_HEAD | `8bce83c951ef5a0ddd9d28c148d4a67e23642d3a` (C1 FINAL) |
| ENTRY_TREE | `d9b2c8579a7d82ab2d3827829ac4dd3ffeccd286` |
| Worktrees | 1 (single) |
| Protected stashes | 0 |
| Active git op | none |
| Parent C1 manifest | present, 9 entries (unchanged) |
| Parent SDT-01 manifest | present (unchanged) |
| C1 Dafny model SHA-256 | `2c1274…5288` (unchanged, retained) |

ENTRY_HEAD equals the C1 FINAL identity; the worktree was clean at start and
only ACT-owned glob/formal/evidence paths were modified.

## 2. W0 — RED reproduced (all three findings)

Probe: `apps/vscode/src/sdk/sdt01c2.red-baseline.probe.test.ts`
at C1 FINAL `8bce83c95…`. RED receipt: `w0/red-baseline.log` → **10 failed / 6
positive-controls passed (16)**.

- **P0 — total final-output envelope**: early-return envelopes were assembled
  outside the final size check. Observed at a reduced host cap (120 B):
  `unsupported_input` 301 B, `cancelled` 288 B, `request_invalid` 287 B,
  zero-match 421 B — all over cap; an over-long `operationId` produced 4409 B
  against a 512 B cap. Reproduced.
- **P1-A — exhaustion not an absorbing terminal**: `classifyGlobDiscovery(INITIAL)`
  returned `no_matches`; `isGlobTerminal(exhausted) === false` admitted a
  post-success `match_found`; a late `enumeration_error` re-classified a
  committed outcome. Reproduced.
- **P1-B — post-await deadline**: a deadline crossed during an awaited entry
  read still charged `consideredEntryCount`; a deadline crossed on an awaited
  EOF of an empty directory reported `no_matches`. Reproduced.

After repair the same probe is **17/17 GREEN**.

## 3. W1 — Authoritative serialized bound & feasible-envelope contract

Single authoritative finalizer: `finalizeGlobModelResult(result, maxOutputChars)`
in `apps/vscode/src/sdk/repository-inspection.ts`, applied **only** at the tool
boundary (`repository-inspection-tool.ts`), wrapping the schema refusal,
pre-abort, authority refusal and the awaited kernel result. The competing kernel
trim loop was removed — no duplicate finalizer.

- Bounded layer: the **JSON serialization of `GlobWorkspaceFilesResult`**, measured
  in UTF-8 bytes via `Buffer.byteLength(JSON.stringify(result), "utf8")` — names,
  escaping, correlation labels, counters, notes and the terminal envelope.
  Framing outside that layer (transport/HTTP) is not claimed.
- Feasible budget: host-owned `maxOutputChars` (parent default 65536 B preserved).
  Minimum admissible cap `GLOB_MIN_MODEL_OUTPUT_BYTES = 277` (measured size of the
  absolute minimal legal envelope — empty entries, zero counters, empty labels,
  `status: refused`, `reason: request_invalid`). A cap below the floor returns
  that minimal typed refusal before any validation/traversal; the cap is **never
  silently raised**.
- Escalation order: unchanged if fits (exact fit included) → drop **whole**
  entries (terminal cause preserved, counters keep meaning) → elide the optional
  `note` → minimal typed refusal when echoed identity cannot fit (no unbounded
  copy of caller-supplied metadata).

All-outcome byte-bound witnesses (`w4`, probe + correspondence): normal success,
empty success, partial/truncated, refused (authority/out-of-scope/request_invalid),
cancelled, missing base, enumeration error, zero matches and unexpected bounded
failure all traverse the one contract; UTF-8 and escaped strings measured; no
over-limit path bypasses finalization.

## 4. W2 — Exhaustion observation & post-await observation

- Successful exhaustion is an **observation**, not an inference:
  `frontierObservedExhausted = queue.length === 0 && lastDirectoryEofObserved &&
  !isGlobTerminal(state) && state.truncatedBy === undefined`. The empty-frontier
  path records `exhausted` through `stepGlobDiscovery`.
- `isGlobTerminal` now includes `state.exhausted`; `classifyGlobDiscovery`
  requires `state.exhausted` for `complete`/`no_matches`. An unfinished state
  finalizes to `truncated` with the new cause `"incomplete"` (honest non-success).
  A finalizer never manufactures exhaustion.
- All terminals (success exhaustion and non-success) absorb later events without
  further admission or disclosure. Policy exclusions are intentional, not
  incomplete (excluded-scope vector still `complete`).
- Post-await observation inserted after `await handle.read()`: cancel/deadline is
  observed **before** admitting an entry and **before** treating a returned EOF as
  complete; a post-`finally` (post-cleanup) observation closes acquired handles
  via protected cleanup. Cooperative cancellation/deadline only — no claim of
  interrupting in-flight OS I/O, no retry loop.
- Work counter: `consideredEntryCount` counts successfully considered entries; an
  EOF lookahead is bounded and named; a charged result admission is never used as
  proof that no native read was attempted. C1 logical bound preserved.

## 5. W3 — Dafny extension, theorem lineage, production correspondence

Model: `tools/formal-verification/verification/sdt01c2.final-envelope-and-terminal.dfy`
(narrow successor of the C1 model; C1 file retained unmodified).

- Model SHA-256: `0a561f1efb12d5fa1026604ae575e6fc2d735fade9a0c76006901e8db52ad50d`.
- Toolchain: Dafny `4.11.0` (matches parent).
- `dafny verify` → **43 verified, 0 errors** (exit 0).
- `dafny audit` → **0 findings** (exit 0).
- `dafny run --target:py` → **20** model-derived `SDT01C2_ROW` oracle rows.

Theorem map (C1 F1–F6 retained; C2 obligations):

| Obligation | Lemma(s) |
| --- | --- |
| C2-F1 Feasible envelope | `Feasible`, `ReserveFits`, infeasible-cap refusal |
| C2-F2 Total final-output conservation | `FinalizeFitsCap` (whole-entry selection + bounded envelope fits cap; never promotes failure to success) |
| C2-F3 Exhaustion soundness | `ClassifyNeedsExhaustion`; unfinished → `truncated/incomplete` |
| C2-F4 All-terminal absorption | absorption for exhausted + non-success terminals; cancel/authority conserved |
| C2-F5 Stop observation | deadline/cancel before return; EOF before vs after observation |

Nonvacuous positive/negative witnesses cover normal success (`W_CompleteTraversal`),
ordinary empty (`W_NoMatches`), unfinished (`W_UnfinishedIsNotSuccess`),
enumeration error (`W_EnumerationErrorBeforeMatch`), exclusion
(`W_ExclusionDoesNotInvalidate`), late events after success/failure
(`W_LateEventAfterSuccessAbsorbed`, `W_LateEventAfterFailureAbsorbed`),
output-budget cut (`W_OutputBudgetCut`), deadline before returned EOF
(`W_DeadlineBeforeReturnedEof`), cancel before returned value
(`W_CancelBeforeReturnedValue`) and EOF-before-stop positive control
(`W_EofBeforeStopCommits`). No axiom / `assume` / `verify false` shortcuts.

Production correspondence: `apps/vscode/src/sdk/sdt01c2.final-envelope-and-terminal.correspondence.test.ts`
binds the 20 verified-model oracle rows to the **real** production relation
(`stepGlobDiscovery` / `classifyGlobDiscovery` / `isGlobTerminal`). **23 tests
passed** (20 row bindings + 3 structural checks: all frozen statuses and all
truncation causes incl. `incomplete`; unfinished never success; successful
exhaustion absorbs late events).

Negative control (isolated, not in the GREEN suite):
`apps/vscode/src/sdk/sdt01c2.correspondence-mismatch.mutation.ts` mutates the
relation to assert exhaustion unconditionally (the exact C2-F3 defect) →
`CORRESPONDENCE_MISMATCH_DETECTED`, **EXIT=1** (`w3/mutation-mismatch.log`).

## 6. W4 — Regression tests & mandatory host gates

| Gate | Command | Result |
| --- | --- | --- |
| Focused SDT-01 C1+C2 suites | `vitest run` (5 files) | **75/75 passed**, EXIT=0 (`gates/focused-suites.log`) |
| Repository hygiene | `bun run verify:repository-hygiene` | **PASS**, EXIT=0 (`gates/repository-hygiene.log`) |
| apps/vscode extension typecheck | `bunx tsc --noEmit` | **EXIT=0** (`gates/extension-typecheck.log`) |
| C2 W0 probe | `vitest run sdt01c2.red-baseline.probe.test.ts` | **17/17 passed** |

The extension-typecheck gate caught one real type error (`TS2488` at
`repository-inspection.ts:1351`, object-spread in a positional argument), which
was fixed (now `emptyGlobResult(...)` with an object literal); typecheck then
returned EXIT=0. C1 baseline fixtures/tests are conserved (64 parent focused
tests still pass within the 75).

## 7. Production delta

Narrow `glob_workspace_files` correction only:
- `apps/vscode/src/sdk/glob-discovery-decision.ts` (terminal predicate + exhaustion)
- `apps/vscode/src/sdk/repository-inspection.ts` (finalizer, empty-frontier, post-await)
- `apps/vscode/src/sdk/repository-inspection-tool.ts` (single tool-boundary finalizer)

…plus the C2 probe/correspondence/mutation tests and the C2 Dafny model.

## 8. Handoff, activation & limits

- `DOGFOOD_HANDOFF_AND_ACTIVATION`: no new runtime capability/flag was introduced;
  the existing repository-inspection dogfood gate/defaults are conserved. No new
  registry entry is required by this narrow correction.
- `LIVE_QUALIFICATION=NOT_EXECUTED`
- `ECONOMIC_EFFECT=UNMEASURED`
- `NO_PUSH_NO_RELEASE_NO_VSIX=true`

## 9. Unresolved dimensions / exact reopen

- Cooperative cancellation/deadline cannot interrupt an in-flight native OS read;
  no guarantee beyond the observation boundaries is claimed (already-scoped
  limitation, not a new defect).
- No wall-clock claim beyond cooperative observation; the model proves the finite
  event contract, not physical time or the JSON encoder implementation. Actual
  serialization and frontier/exhaustion observation are covered by executable
  correspondence, not by the proof.
- Live dogfood handoff and economic measurement were not executed.
