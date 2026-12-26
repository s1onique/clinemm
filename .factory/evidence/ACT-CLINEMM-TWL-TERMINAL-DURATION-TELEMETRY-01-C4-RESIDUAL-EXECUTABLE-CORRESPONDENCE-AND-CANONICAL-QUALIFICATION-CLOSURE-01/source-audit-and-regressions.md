# C4 W3.1/W4 — bounded source audit, C3 receipt custody and D14 exact-source gates

ACT: ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C4-RESIDUAL-EXECUTABLE-CORRESPONDENCE-AND-CANONICAL-QUALIFICATION-CLOSURE-01
Reference: ENTRY_HEAD d8658a1aa9d78d3c2823aad3c65483b887e622e5 / tree fd06964b6bdae3e6e7edcfff476f8e00ce692e9d, branch main, origin git@github.com:s1onique/clinemm.git.
All results below are from commands actually executed in this session at that reference; no receipt is claimed unexecuted.

## 1. C4 delta is test-only — PRODUCTION_DELTA=NONE, FORMAL_MODEL_DELTA=NONE

`git status --short` at the time of the gate runs:

```
 M apps/vscode/webview-ui/src/components/chat/CompletionOutputRow.test.tsx
?? .factory/evidence/ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C4-...-CLOSURE-01/
?? apps/vscode/src/sdk/__tests__/terminal-telemetry-c4-completion-authority.c4.test.ts
?? apps/vscode/src/sdk/__tests__/terminal-telemetry-c4-provider-isolation.test.ts
?? apps/vscode/webview-ui/src/components/chat/TerminalTelemetryFooter.timing.c4.test.tsx
```

No file under `apps/vscode/src/sdk/task-work-ledger/`, the controller/coordinator/tracker/wire
paths, `tools/formal-verification/`, or any `*.proto`/generated path is modified or added.
The C4 delta is four test files (three new, one extended) plus this evidence root. The
intra-session `biome check --write` applied only import-order and whitespace safe fixes to
those four test files.

## 2. Frozen production subject custody (SHA-256, recomputed at this reference)

| File under apps/vscode/src/sdk/task-work-ledger/ | Frozen C3 | Observed | Verdict |
| --- | --- | --- | --- |
| terminal-task-timing.ts | ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb | identical | UNCHANGED |
| terminal-telemetry-report.ts | 26c20e96eecfe10dbb5a1dc602bcf5d896bf3dfb6dea47d48727688a7814fc6f | identical | UNCHANGED |
| session-host.ts | 045fe43fe14833143666cbb26317d2fccf5ba4c019415e8f83fbfed183bb6349 | bef2fdbc9e23a7b029c861a36c00d4aac5644945879ced702b38694a7569e658 | DRIFTED |

The `session-host.ts` drift pre-dates C4 and was recorded at W0 admission: it came from the
unrelated integrated commit `d8658a1aa` (ACT-CLINEMM-IWAD-01-C4, `isGenuineInitialLedgerState`
/ `initialLedgerTransitionId`), not from this feature and not from C4. C4 changed nothing in
it. Its qualification consequence is carried in the native CQ residual (see
`native-cq-applicability-observation.md`), not repaired here.

## 3. C3 receipt custody (protected, untouched)

`.factory/evidence/ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C3-MUTATION-FIRST-SEMANTIC-SENSITIVITY-CLOSURE-01/`
still contains the ten protected records: `README.md`, `M1a.md`, `M1b.md`, `M2.md`, `M3a.md`,
`M3b.md`, `M4a.md`, `M4b.md`, `M5a.md`, `M5b.md` (KILLED 9/9 recorded by C3).
`apps/vscode/src/sdk/__tests__/terminal-telemetry-timing-immutability.c3.test.ts` is
unmodified: SHA-256 `3ca71b17727bf30f645861315eb84fe966178c1332ee99e170ef64bcdd317beb`.
C4 did not re-run the nine mutants (no subject drift on the C3-frozen files, and the
contract forbids repeating the campaign on unchanged subjects); the M3b credit remains
limited to the receiving-resolver boundary exactly as C3 recorded it.
The C1 and C2 evidence roots and the original `.factory/evidence/ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01/`
root were not modified by C4.

## 4. Predecessor closed dispositions conserved (not relitigated)

D01/D04/D07/D08/D09 and the nine mutation classes stay closed on their unchanged production
subjects: the C4 delta contains no production change (section 1) and the two telemetry
production subjects are byte-identical to C3 (section 2). The affected regression baselines
were re-executed rather than re-argued (sections 5–6 below), and the C1/C2 witnesses
(`terminal-telemetry-resolver-subject-conservation.c1.test.ts`,
`terminal-telemetry-receiving-validation.c2.test.ts`) and the C3 witness are inside the
re-run group that passed (section 6).


## 5. D14 exact-source gates actually executed

| Gate | Command | Result |
| --- | --- | --- |
| repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | PASS — 28372 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (tree blobs 28371, tree entries 32606) |
| terminal-telemetry groups | `bun run --cwd apps/vscode test:vitest src/sdk/__tests__/terminal-telemetry src/sdk/task-work-ledger/terminal --reporter=dot` | **12 files / 113 tests PASS** (admission baseline was 10 files / 95 tests; +2 C4 files, +16 completion-authority tests, +2 provider-isolation tests) |
| scope: C4 witnesses | `bun run --cwd apps/vscode test:vitest src/sdk/__tests__/terminal-telemetry-c4-completion-authority.c4.test.ts src/sdk/__tests__/terminal-telemetry-c4-provider-isolation.test.ts --reporter=dot` | 2 files / 18 tests PASS (re-run after the biome reformat) |
| OBS05 / epoch / header regressions | `bun run --cwd apps/vscode test:vitest src/sdk/task-duration-accounting.obs05.test.ts src/sdk/task-duration-accounting.correction01.test.ts src/sdk/task-duration-accounting.amendment01.test.ts src/sdk/task-duration-accounting.amendment02.test.ts src/sdk/task-telemetry-tracker.test.ts --reporter=dot` | **5 files / 155 tests PASS** |
| webview consumers | `bun run --cwd apps/vscode/webview-ui test src/components/chat/TerminalTelemetryFooter.timing.c4.test.tsx src/components/chat/CompletionOutputRow.test.tsx` | 2 files / 33 tests PASS (re-run after the biome reformat; 7 + 26) |
| package lint (canonical) | `bun run --cwd apps/vscode lint` | 3 errors, **all** in untracked, git-ignored local scratch: `tmp/c5-default-probe.ts:47`, `tmp/c5-diffeval.ts:69`, `tmp/c5-diffeval.ts:247` (`.gitignore:5 tmp`; `git ls-files apps/vscode/tmp` → empty). No error in any C4 file; pre-existing, not ACT-owned |
| scoped biome check (C4 files) | `bun run --cwd apps/vscode biome check --config-path ./biome.jsonc --diagnostic-level=error <4 C4 test files>` | clean (exit 0) after the safe-fix write |
| biome safe-fix write | `… biome check --config-path ./biome.jsonc --write <4 C4 test files>` | fixed 4 files (import order + one trailing blank line); 252 unsafe suggestions skipped; remaining 141 items are info-level `lint/style/noNonNullAssertion`, below the canonical `--diagnostic-level=error` gate |
| package format | `bun run --cwd apps/vscode format` | `Checked 0 files` — EMPTY SELECTION, not evidence; recorded as unexecuted coverage rather than a pass |

Honest gate limitations:
- The two pre-existing failures in `TerminalTelemetryFooter.test.tsx` (inert `vi.mock("./MarkdownRow")`,
  last touched by commit `029668f7` 2026-12-01) still exist at ENTRY_HEAD and are unrelated to
  C4; C4 neither modified nor repaired that file. It is therefore excluded from the "green"
  claim above.
- `bun run format` produced an empty selection and is not counted as a pass.
- Extension typecheck is a separate host-verified obligation (`extension-typecheck`), not
  claimed here.

## 6. Audit conclusion (bounded to the C4 closure claims)

- **Production / OBS05 / Elm / wire / settlement semantics**: unchanged. Zero production bytes
  touched; no new clock, no phase-write reset or reorder, no header-publication side effect
  can originate from a test-only delta.
- **Source / capture / session / task / epoch / run identity, accept/cancel/failure branch
  correspondence, malformed-timing and unavailable semantics**: conserved — the C1/C2/C3
  witnesses and the C4 Panels A–G re-executed green inside the 12-file/113-test group.
- **Immutable accepted rows, real persistence/restore and consumer/export/provider
  isolation**: exercised by Panels G (real store → `finalizeMessagesForSave` → real
  `ui_messages.json` → real `readUiMessages` → real `SdkTaskControlCoordinator.showTaskWithId`
  restore) and the two new consumer files (real `TerminalTelemetryFooter` → `MarkdownRow` →
  `MarkdownBlock`; real `CompletionOutputRow` copy bytes; real `SdkSessionHistoryLoader`
  provider isolation with a positive control).
- **C3 mutation receipts**: custody verified (ten protected records present, C3 witness file
  hash `3ca71b17…` unchanged); the narrow M3b scope is respected and no historical mutation
  result is used outside its seam.
- **Evidence honesty**: everything above was executed in this session at ENTRY_HEAD; no
  Dafny, audit, correspondence, canonical acceptance or LIVE claim is made.

Verdict for this item's condition: zero C4 production/formal-model delta — CONFIRMED;
D01/D04/D07/D08/D09 and C3 9/9 custody — CONSERVED; regression, hygiene and lint gates at
the qualifying subject — PASS (with the pre-existing, non-ACT-owned `tmp/` lint residue and
the empty `format` selection reported as distinct classes). Typecheck is carried by its own
host-verified item.
