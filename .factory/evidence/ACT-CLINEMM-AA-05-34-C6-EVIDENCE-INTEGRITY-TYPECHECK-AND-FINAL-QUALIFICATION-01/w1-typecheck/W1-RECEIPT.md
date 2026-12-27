# AA-05-34-C6 W1 — Q4 test-only typecheck repair receipt

Subject (ENTRY): debcd33f5345c461702bb969855a5e146cf25890 (clean).
Authorized carve-out file: `apps/vscode/src/sdk/aa0534c4.paired-effectiveness-panel.test.ts`
only, for the two missing test symbols and their strictly necessary fixture typing/imports.

## RED (actual, before edit)

Canonical focused typecheck step `bunx tsc --noEmit` (the exact step inside
`bun run --cwd apps/vscode check-types`), captured to `tsc-red.log`:

```
src/sdk/aa0534c4.paired-effectiveness-panel.test.ts(331,31): error TS2304: Cannot find name 'createInertTerminalManager'.
src/sdk/aa0534c4.paired-effectiveness-panel.test.ts(342,26): error TS2304: Cannot find name 'CommandExitError'.
```

Exactly the two declared Q4 errors; no other diagnostics.

## Repair (minimal, test-only)

- `import { EventEmitter } from "node:events"`
- `import { CommandExitError } from "@cline/core"` (real class, as C5 does)
- `import type { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"`
- `import type { TerminalCompletionDetails } from "@/integrations/terminal/types"`
- `createInertTerminalManager(exitCode = 1): VscodeTerminalManager` — the existing
  C3/C5 inert fixture (EventEmitter + thenable completion), typed to the actual
  `getTerminalManager?: () => VscodeTerminalManager` boundary.

No production change, no `any`, no suppression, no tsconfig/gate/SDK edit.
C5 post-seal `node:events` import fix retained.

## GREEN (actual, after edit)

- `bunx tsc --noEmit` → 0 `error TS` lines (`tsc-green.log`, empty).
- `bunx vitest run --config vitest.config.ts src/sdk/aa0534c4.paired-effectiveness-panel.test.ts`
  → Test Files 1 passed, Tests 4 passed (4). F07 executed the real native
  receiving route and observed `readiness=UNKNOWN`,
  `reason=EFFECTIVE_CONTEXT_UNESTABLISHED`, `probeStarts=1`,
  `outcome=UNKNOWN_INCOMPLETE` in BOTH arms — no readiness positive appeared.

Minimal diff: `c4-fixture.diff`.
