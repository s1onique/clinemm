# ACT-CLINEMM-ALM-05-C5 — W1 Q15 command-route policy-refusal repair

Date: 2027-01-01
ENTRY: `f91734c25446c3801a5a0fa7a51f9a4acb3b49d3`
W1 commit: `3758a30f4c80a15dd18306a4ce8c299b1e154ce6`
Classification: REAL_PRODUCTION_SEAM (real translator + real component), with a
shared frozen artifact binding the two separate test projects. No LIVE, no GUI.

## 1. Seams as re-located on the admitted subject

| Seam | Location on ENTRY (before repair) |
| --- | --- |
| Translator command branch | `apps/vscode/src/sdk/message-translator.ts` `if (toolName === "run_commands" \|\| toolName === "execute_command")` — pushed `say:"command"` with `commandCompleted` / `commandExecutionDisposition` only |
| Translator generic tool branch | same file, `const trustedPolicyRefused = event.policyRefusal !== undefined` → `...(trustedPolicyRefused ? { policyRefused: true } : {})` (the ONLY stamp site) |
| Renderer command branch | `apps/vscode/webview-ui/src/components/chat/ChatRow.tsx` `if (message.ask === "command" \|\| message.say === "command")` → `CommandOutputRow` |
| Renderer tool branch | same file, `getPolicyRefusedStatusLabel(message)` → neutral status line |
| Helper | `apps/vscode/webview-ui/src/components/chat/chat-view/utils/messageUtils.ts` `getPolicyRefusedStatusLabel` (strict `=== true`) |

## 2. W1a.1 — translator seam RED (before any production edit)

`apps/vscode/src/sdk/__tests__/alm05c5.command-refusal-presentation.test.ts`
(discovered by the default `src/sdk/**/*.test.ts` include — the C4 `.ts` witness
is preserved unmodified as predecessor evidence).

Observed on the unmodified ENTRY (job `cmd_myd5szwhn1cuye6d`):
`Tests 2 failed | 7 passed (9)`
- FAIL `projects the trusted typed refusal marker onto a refused run_commands command row`
- FAIL `... refused execute_command command row`
- `AssertionError: expected undefined to be true` at `expect(row?.policyRefused).toBe(true)`
- PASS: terminal-settlement, operator-decline, attempted-failure, free-text spoof,
  ordinary success, stale-marker isolation, generic-tool C3 conservation.

Both command-route names were separately evaluated; the terminal/no-start assertion
is a SEPARATE test, so it was actually reached (the C4 unreachable second assertion
is not being counted as a reproduced defect).

## 3. W1b — the bounded production repair (2 files)

1. `message-translator.ts` command branch: project the SAME existing trusted carrier
   the generic route uses — `const trustedPolicyRefused = event.policyRefusal !== undefined`
   and `...(trustedPolicyRefused ? { policyRefused: true } : {})` on the emitted
   command row. No new field, no parsing of command text / error / output, no
   runtime, authority, schema or formal-model change.
2. `ChatRow.tsx` command branch: consume the existing helper
   `getPolicyRefusedStatusLabel(message)` and render one neutral
   `data-testid="policy-refused-status"` status line above the unchanged
   `CommandOutputRow`. No policy logic, no classifier, no new approval action.

`commandCompleted` was NOT changed. It is the incumbent terminal-settlement
sentinel (`commandCompleted: !isBackgroundedEnvelope`); the visible "Completed"
pill is suppressed by the incumbent `isCommandCompleted && !isCommandRejected`.
The witnesses assert BOTH settlement and the absence of a false execution claim.

## 4. W1a.2 — renderer seam and cross-project composition

The webview project cannot import the extension translator (its `@/` alias resolves
to `webview-ui/src`; the import fails on `@/shared/utils/cline`), so the two seams
are composed through a SHARED FROZEN ARTIFACT
`apps/vscode/webview-ui/src/components/chat/__tests__/alm05c5.translated-refused-command-row.json`,
consumed by the real component witness
`.../__tests__/alm05c5.command-row-policy-refusal.test.tsx`, and BOUND by the
extension-side test
`emits EXACTLY the frozen shared artifact the real command component consumes`
(`expect({ ...row, ts: 1 }).toEqual(fixture)`). `ts` is the only per-run field.

Observed GREEN (job `cmd_myd5vtn5xpuiospt`): `Tests 4 passed (4)`
- exactly ONE `policy-refused-status` with text "Policy refused" for the actual
  translator-produced refused command row;
- "Command was rejected before execution" preserved;
- NO `Completed` pill; NO approval/ask/clarify control;
- operator-decline and successful controls unlabelled (success still shows Completed);
- free-text refusal prose with no marker is NOT promoted.

## 5. W1c — independent ablations (`w1/ablation.sh`, job `cmd_myd5wcnsm88exaya`)

Baseline committed hashes:
`message-translator.ts 8468b2c9859c17b55497720ecb04065cedc50948bd0f99c9c66fdc74c600d8e6`
`ChatRow.tsx a29a10077ce78f5d00302ac5273a137d1ee7bfc0fa65f1d375db21bce9d79f33`

| Ablation | Observed | Restoration |
| --- | --- | --- |
| 1 — remove ONLY the command-branch projection | `Tests 3 failed | 7 passed (10)`; both route tests plus the fixture-binding test fail | `git checkout` → hash identical `8468b2c9…` |
| 2 — remove ONLY the renderer consumer | `Tests 1 failed | 3 passed (4)`; `getAllByTestId("policy-refused-status")` finds none | `git checkout` → hash identical `a29a1007…` |

GREEN after byte-identical restore: 10/10 and 4/4. `git status --short` showed only
the untracked C5 evidence directory — no residual mutation.

## 6. Conservation and toolchain

- C3 tool-route presentation + C4 expansion contract: `Tests 9 passed (9)`
  (job `cmd_myd5v0n6gfbzi88z`).
- C4 vocabulary/decode witnesses: `Tests 7 passed (7)` (job `cmd_myd618azgu9851z3`).
- `messageUtils` helper roster: `Tests 15 passed (15)` (job `cmd_myd618aze27bu500`).
- `bun run --cwd apps/vscode check-types` GREEN (job `cmd_myd5z29a2skf5cg6`) after
  rebuilding the STALE IGNORED `sdk/packages/shared/dist` through the normal package
  route (`bun run build` in that package). The pre-existing failure was
  `AgentAppliedStopRecord` missing from that stale dist — an ENTRY-integrated
  OPD-03-C3 delta, unrelated to this repair. No tracked hack, no source edit.

## 7. Honest limits

The W1 witnesses run the real translator and the real component on the real
serialized row, but they are not the full host→runtime→provider→adapter→translator→
renderer composition, which remains mandatory in W3 (c5-trust-recovery and
c5-correspondence). No live provider call, no OS effect, no dogfood observation.

## 8. Changed-line inventory (commit `3758a30f`)

| File | Change |
| --- | --- |
| `apps/vscode/src/sdk/message-translator.ts` | command branch: trusted marker projection (+13 comment/code lines) |
| `apps/vscode/webview-ui/src/components/chat/ChatRow.tsx` | command branch: helper consumption + one neutral status line (+19) |
| `apps/vscode/src/sdk/__tests__/alm05c5.command-refusal-presentation.test.ts` | new discovered regression (10 tests) |
| `apps/vscode/webview-ui/src/components/chat/__tests__/alm05c5.command-row-policy-refusal.test.tsx` | new discovered component regression (4 tests) |
| `apps/vscode/webview-ui/src/components/chat/__tests__/alm05c5.translated-refused-command-row.json` | shared frozen serialization artifact |

No other production file was touched; the C4 witness and the frozen corpus are
byte-unchanged.
