# ACT-CLINEMM-STQ-01-C2 — W0 custody manifest for the nine inherited C1 artifacts

Parent: `ACT-CLINEMM-STQ-01-C1-CONNECTED-RUNTIME-AND-FORMAL-QUALIFICATION-CLOSURE-01`
Inherited disposition: D2 — `STQ01_C1_BOUNDED_QUALIFICATION_RESIDUAL`

## Entry custody

| Fact | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Origin | `git@github.com:s1onique/clinemm.git` (upstream `cline/cline`) |
| Branch | `main` |
| ENTRY HEAD | `6d56b1f54f8c19da29d8a221659c33d44532266b` |
| ENTRY tree | `716af8c38852cbadd863132e2ebc78abe9934041` |
| Tracked dirt | none (`git status --short` listed only the nine admitted untracked files) |
| Protected stashes | `stash@{0}` `daf01-wip`, `stash@{1}` `b2bf0c6c1` — untouched |
| Toolchain | bun 1.4.4 |

## Frozen STQ-01 production repair — blob checks (all IDENTICAL)

Verified with `git hash-object` at the entry checkout. Production delta: **NONE**.

| Path | Frozen blob | Observed |
| --- | --- | --- |
| `apps/vscode/src/sdk/task-work-ledger/completion-hold-dead-end.ts` | `ccf9a09bc408acf8b9a2e7a222e4df75e3aad589` | identical |
| `apps/vscode/src/sdk/task-work-ledger/session-host.ts` | `b9ce41e33027b2cbb450c254efed49ddbce774fb` | identical |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.stale-terminal-qualification-dead-end01.stq01.test.ts` | `69867cce022d7e457a76054d830f36d491a817b4` | identical |

## The nine inherited C1 artifacts — SHA-256 observed == inherited manifest

All nine verified byte-identical to the hash manifest inherited from C1
(`shasum -a 256`). No file was overwritten, deleted, stashed, re-created or
requalified.

| # | File (repository-relative) | SHA-256 |
| --- | --- | --- |
| 1 | `apps/vscode/src/sdk/__tests__/task-work-ledger.stale-terminal-qualification-dead-end01.c1.connected.test.ts` | `5c0413e0bf2e1900b77a31e501c74557ae75ef9c1d8b9aae21639e3ca8ef9815` |
| 2 | `tools/formal-verification/verification/stq01c1-js.dtr` | `8353c434868cce40cc78d926dac138aa30e68e77a29b8aaefb7ba2efd37e52ac` |
| 3 | `tools/formal-verification/verification/stq01c1.correspondence-check.ts` | `c1c74c278b0a23c780457bab537e4bf3e4460ae27b4ab2157f7264cdc96e2f6b` |
| 4 | `tools/formal-verification/verification/stq01c1.correspondence-receipt.json` | `5f8347ac911de85473acdfc31bca7aee2e002b2aef1803261f3f15dcd91d84cd` |
| 5 | `tools/formal-verification/verification/stq01c1.js` | `85021955146cda096c8734634deab8b9853bf902c79ce4869ed30ccb0707e9bd` |
| 6 | `tools/formal-verification/verification/stq01c1.oracle-harness.dfy` | `d4d51568289d1b7d95118c83c7ebcdff1c5100c9d81b602a03db1529ea2dbf72` |
| 7 | `tools/formal-verification/verification/stq01c1.oracle-rows.txt` | `76ffe98770b53bd4e0d68b862c6b90cee2b68775698a93fcd88c534d9822ee5f` |
| 8 | `tools/formal-verification/verification/stq01c1.semantic-mutants.dfy` | `c1ae2dc2295283b2b22305554ca3a5900a8979b5d4890f11ffcabdbb8636cad4` |
| 9 | `tools/formal-verification/verification/stq01c1.stale-terminal-qualification.dfy` | `5b1b8b612aa2e85f7d73886f7ab622f942b1bf30b4356a246502611d87ad978d` |

Artifacts 2–9 (the formal/artifact set) are admitted at their original
`tools/formal-verification/verification/` paths in the local custody commit.
Precedent for generated `.js`/`.dtr` inside `verification/` is incumbent:
`iwad01c10.runtime-correspondence.harness.js` and
`iwad01c10.runtime-correspondence.harness-js.dtr` are tracked there. The
repository-root hygiene gate restricts root-level ephemeral fixtures and
non-portable tracked paths only; these paths satisfy it.

## Artifact 1 — the intentionally failing connected harness

`apps/vscode/vitest.config.ts` sets `test.include = ["src/sdk/**/*.test.ts", ...]`
and does **not** exclude the C1 connected test, so committing it at that path
would place an intentionally failing test in the normally green default gate.
Per the ACT that is prohibited "merely for custody".

It is therefore preserved **byte-identically** as historical evidence at:

    .factory/evidence/ACT-CLINEMM-STQ-01-C2-PRODUCTION-AUTHORITY-DISCRIMINATION-AND-QUALIFICATION-CLOSURE-01/stq01c1.c1.connected.original.failing.test.ts

Verified SHA-256 of the preserved copy:
`5c0413e0bf2e1900b77a31e501c74557ae75ef9c1d8b9aae21639e3ca8ef9815` — identical to
artifact 1 above. The working-tree path is retained for the independently owned
W1/W2 corrective extension.

## Reproduced original boundary failure (preserved assertion result)

Command:

    cd apps/vscode && bunx vitest run \
      src/sdk/__tests__/task-work-ledger.stale-terminal-qualification-dead-end01.c1.connected.test.ts

Result: **EXIT 1 — 1 failed | 1 passed (2)**

- `C-TEXT: text-only completion consumes the terminating gate decision and aborts` — **PASS**
- `C-TOOL: the configured terminal completion tool reaches the same terminating gate decision` — **FAIL**

```
AssertionError: expected 'completed' to be 'resumable' // Object.is equality
Expected: "resumable"
Received: "completed"
 at task-work-ledger.stale-terminal-qualification-dead-end01.c1.connected.test.ts:552:34
  552 |   expect(h.tracker.currentPhase).toBe("resumable")
```

Preceding C-TOOL assertions all passed — the terminal tool executed with the
distinctive report, the runtime status was `aborted`, the reason contained both
`TWL_STALE_TERMINAL_QUALIFICATION_REASON` and
`TWL_QUALIFICATION_DEAD_END_PREFIX`, `modelRequests` was 1, `gateCalls >= 1`,
`delivered > 0`, `terminalReason` was `aborted` and `doneCount` was 1. The
divergence is therefore confined to the host phase writer on the C-TOOL arm.

**EVIDENCE CLASS: SUBSTITUTED_AUTHORITY.** The fixture substitutes both
load-bearing authorities:

1. `getElmCompletionAuthorityDecision: legacyHarnessElmProvider()` (line 262) —
   an unconditional explicit authorize provider.
2. A synthetic `AgentTool` named `submit_and_exit` with
   `lifecycle: { completesRun: true }` (lines 367-376) whose `execute()` returns
   a chosen string — not the production registration/executor.

This is the P0 **candidate**, not a proven production defect. Determining whether
it is a real production divergence is the gating W1 discriminator.
