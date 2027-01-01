# ACT-CLINEMM-ALM-05-C4 (W3b / Q15) — NEW PRODUCTION P0 REPRODUCED on the actual command route

Date: 2027-01-01
Subject: HEAD 845599bacc688e4321112f258fe99144d0c6c295 (ChatRow.tsx blob 92abfc24bad2d1340bb5c793b8c71a0bb06bbf46)
Disposition: HALT ON NEW P0 — bounded D2 residual; NO production repair performed in C4
(repairing it is a translator change, outside the ACT's bounded two-property scope).

## Defect

On the ACTUAL command presentation path, a command tool result that carries the
runtime-written, strictly-decoded typed `policyRefusal` does NOT receive the
trusted `policyRefused` marker on the emitted `say:"command"` row. The C3/C4
trusted marker is stamped ONLY in the generic `say:"tool"` branch of the
translator; the command branch returns before it.

Consequences (observed, not inferred):
* the emitted command row has NO `policyRefused` field, so the production helper
  `getPolicyRefusedStatusLabel(message)` returns `undefined` and the actual chat
  row cannot render the "Policy refused" status for a refused COMMAND;
* the row IS stamped `commandCompleted: true` even though the runtime supplied
  `executionDisposition: "rejected_before_execution"` and the typed refusal
  (`executed: false`). The incumbent webview mitigation
  (`isCommandCompleted && !isCommandRejected`, ChatRow.tsx:929/943) prevents the
  "Completed" pill and shows "Command was rejected before execution:", so the
  row is not relabelled "Completed" — but the trusted CLASSIFICATION is lost,
  and the row cannot distinguish a host policy refusal from an ordinary
  pre-execution rejection.

## Production source (exact locations)

* `apps/vscode/src/sdk/message-translator.ts:2530-2597` — command branch
  (`run_commands` / `execute_command`) pushes `say:"command"` with
  `commandCompleted: !isBackgroundedEnvelope` and `commandExecutionDisposition`,
  and NEVER stamps `policyRefused`, even when `event.policyRefusal` is present.
* `apps/vscode/src/sdk/message-translator.ts:2697-2705` — the generic tool branch
  is the ONLY place that stamps it:
  `const trustedPolicyRefused = event.policyRefusal !== undefined` … `...(trustedPolicyRefused ? { policyRefused: true } : {})`.
* `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts:431,445`
  — the trusted producer: `decodePolicyRefusal(result?.policyRefusal)` then
  `...(policyRefusal !== undefined ? { policyRefusal } : {})` on the `content_end`
  event. So the typed refusal DOES reach the translator for a command tool.
* `apps/vscode/webview-ui/src/components/chat/chat-view/utils/messageUtils.ts:671`
  — `getPolicyRefusedStatusLabel` reads `message.policyRefused === true`.
* `apps/vscode/webview-ui/src/components/chat/ChatRow.tsx:447-466,929,943` — the
  command row renders through `CommandOutputRow` with `isCommandRejected`; the
  "Policy refused" status line is only produced inside the `tool` branch
  (ChatRow.tsx:533-600 / 879-897).

## RED witness (actual, executed)

File (preserved in-repo, excluded from the default suite by extension):
`apps/vscode/src/sdk/__tests__/alm05c4.q15-command-route.red-witness.ts`
It drives the REAL `translateSessionEvent` (`MessageTranslatorState`) with a
command `content_end` carrying `policyRefusal` + `executionDisposition`.

Run (cwd apps/vscode):
`../../node_modules/.bin/vitest run --config vitest.config.ts src/sdk/__tests__/alm05c4.q15-command-route.red-witness.ts`

Observed (vitest 4.1.10, node v26.0.0): Tests 1 failed | 3 passed (4)
* FAIL "a refused command content_end carries the trusted marker and truthful no-start":
  `AssertionError: expected undefined to be true` at `expect(row?.policyRefused).toBe(true)`.
* PASS control "a genuine operator-denied command carries no trusted policy marker".
* PASS control "an ordinary successful command completes with no policy marker".

Actual emitted row (diagnostic capture):
```
[{"ts":1,"type":"say","say":"command","text":"rm -rf /tmp/x\nOutput:\nError: authority_not_established","partial":false,"commandCompleted":true,"commandExecutionDisposition":"rejected_before_execution"}]
```

## Adjacent positive (unchanged, verified elsewhere on this subject)

The trusted marker DOES work on the generic tool route (C1/C3/C4 witnesses): a
`policyRefused` tool row renders "Policy refused" (alm05c3 and
alm05c4.renderer-expansion-conservation tests, 9/9 GREEN).

## Why this is not repaired here

The ACT bounds production changes to the two unintended renderer property
changes (C4-P1-01, which was proven already-correct). Propagating the trusted
classification onto the command presentation path is a translator/renderer
change outside that bound; per the ACT a new reproducible P0 outside the two
props is captured precisely, execution HALTs on that premise, and D2 is
retained. No speculative source change was made.

## Lawful reopen condition for the residual

An authorized successor ACT may add the trusted marker propagation for the
command branch (and the command-row status presentation), with this RED witness
turning GREEN and the two adjacent controls still GREEN.
