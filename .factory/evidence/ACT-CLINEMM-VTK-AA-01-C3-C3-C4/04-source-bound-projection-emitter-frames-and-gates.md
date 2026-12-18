# ACT-CLINEMM-VTK-AA-01-C3-C3-C4 — W3 Source-Bound Projection/Emitter Frames and W4 Gates

## 1. Source-bound paired run (frozen subject)

`bun apps/vscode/scripts/run-aa01-c3c3c2-committed-projection-pair.ts`
Raw receipt: `w3-paired-runner.log` (EXIT 0).

```
source head=318c5b54ff0b11a1e96a9253e02d03292eb732c4 tree=a2046447a3b06fea387ac21fe619e1d82b26ba23 trackedClean=true
producer status=0 passed=1 ; consumer status=0 passed=4 skipped=0 ; artifactValidated=true
negatives rejected (projection): missing, wrong-subject-head, wrong-subject-tree, altered-bytes, wrong-run-id (5/5, status=1)
emitter producer status=0 passed=1 ; emitter consumer status=0 passed=10 skipped=0 ; emitterValidated=true
negatives rejected (emitter): missing, wrong-subject-head, wrong-subject-tree, altered-bytes, wrong-run-id (5/5, status=1)
```

### Emitter frame roster (8 labels, exact committed bytes, same HEAD/TREE/run)

Existing, preserved: `E1_A_pending`, `E3_A_pending_trailing`, `E4_B_pending`.
Added for C3-C3-C4:

| Frame label | Host-committed state assertion (shared validator + consumer) |
| --- | --- |
| `B12_A_auto_after_J_terminal` | Emitted after authentic J terminal publication + auto-granted A: committed `turnState.phase` is NOT `awaiting_approval` — no inherited actionable pending approval. |
| `B12_A_auto_while_M_pending` | Independent auto X emitted while lawful M pending: M's own ask row with exact `approvalRequestId`/`messageTs`/command is present and `turnState` remains `awaiting_approval` anchored on M's `messageTs`. |
| `B13_M_pending_after_J_terminal` | After J's authentic terminal publication (real wake decision), M's ask row and M-anchored `awaiting_approval` are unchanged. |
| `B13_M_settled` | M settled by its own bound decision: M's transcript row retained, `turnState.phase` no longer `awaiting_approval`. |
| `B13_M_settled_stale_replay` | After stale bound YES replay: M's row retained, `turnState.phase` still not `awaiting_approval` (stale replay cannot resurrect M). |

Shared contract also records M occurrence identity (`occurrenceM`: `toolCallId`, `messageTs`, `command`, `approvalRequestId`) and enforces A/B/M distinctness.

### Real webview consumer cases (committed state, no skipped counts in qualified run)

- `B12-1`: host state emitted after authentic J terminal + auto A has no inherited actionable pending approval (checked against real committed receiver state and button config actionability).
- `B13-4`: lawful M remains actionable and bound while auto-admitted X is emitted; emitting M's decision carries M identity.
- `B13-1/B13-2`: current M stays actionable and bound after J's authentic terminal publication.
- `B13-3`: settled M is not actionable and a stale replay frame cannot resurrect M.

All 10 emitter consumer cases passed with `skipped=0`. (Running the webview file without the artifact env skips 14 tests as designed — `w4-webview-no-env.log`; the qualified receipt is the paired runner above.)

## 2. Frozen-subject gates (subject `318c5b54...` / tree `a2046447...`)

| Gate | Command | Result | Receipt |
| --- | --- | --- | --- |
| Repository hygiene | root `bun run verify:repository-hygiene` | EXIT 0 — `PASS: 19714 tracked paths, 0 ephemeral root fixtures` | `gates-hygiene.log` |
| Extension lint (incl. proto) | `apps/vscode` `bun run lint` | EXIT 0 — biome 4282 files + `proto-lint.sh` | `gates-lint.log` |
| Extension tsc | `apps/vscode` `bun x tsc --noEmit` | EXIT 0 | `gates-tsc.log` |
| check-types (proto build + compat + webview) | `apps/vscode` `bun run check-types` | EXIT 0 | `gates-check-types.log` |
| C4 witness | vitest `act-...c3-c3-c4.background-terminal-ingress.host.test.ts` | 1 file, **11/11 passed**, exit 0 | `w1-w2-c4-witness.log` |
| Affected AA runtime/host/coordinator/identity + BWA Q15 | vitest 8 files (c3-c3-c1 committed-projection, c2-c2 approval-lifecycle, c2 response-ownership, c3-c3 host-authority-revocation, c3-c1 p09, c3-c1 r11p, c4 witness, structured-command-join01.bwa02c4.q15) | **8 files, 64/64 passed**, exit 0 | `w1-w2-aa-affected.log` |
| Affected background notify/receipt/continuation/terminal-projection suites | vitest 13 files | **9 files passed / 4 failed; 122 passed / 4 failed** (126 total). 4 failures are PRE-EXISTING and NOT ACT-owned (see below) | `w4-background-affected.log`, `w4-background-retry.log` |
| Pre-existing baseline corroboration | same 4 suites at ENTRY_HEAD `1a7ee51b` in a full APFS clone with installed deps | Identical 4 failures, 50 passed / 54 | `w4-background-baseline-at-entry.log` |

### Pre-existing background-suite failures (honest classification)

Reproduced identically at ENTRY_HEAD before any ACT delta; the 4 source files are byte-unchanged from ENTRY_HEAD, import none of the changed AA fixture/artifact, and no production source changed:

1. `terminal-completion-discriminator01.tcd01.c24-c-bridge.test.ts` — suite import error: `Cannot find package '@cline-internal/core/runtime/host/local-runtime-host'` (bridge-only alias environment).
2. `background-command-agent-continuation01.agcont01.test.ts` — `AGCONT-CTL-03` asserts phase `streaming`, receives `resumable`.
3. `background-command-notify-on-terminal01.bcnt01.test.ts` — `BCNT-RED-01` (`SyntaxError: Unexpected end of JSON input` on tool result), `BCNT-05` (`owner_mismatch` decision absent). 22 other BCNT01 tests pass, including natural-terminal wake, deadline wake, wire send, owner-mismatch drop, duplicate-terminal.
4. `background-notify-authority-cutover04.bnacut04.test.ts` — `SEQ-6` containment failure `diagnosticMarkerCount()` expected 0, received 1.

No new ACT-owned diagnostic failures; no baseline omission hidden.

## 3. Frozen formal model

`shasum -a 256 tools/formal-verification/verification/aa01.auto-approval-authority.dfy` = `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` — unchanged. No proof/mutant run performed in this ACT.
