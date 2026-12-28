# ACE-02 — W4 gates receipt

Subject under qualification: commit `28c037a69d26ce4d4b4870a0433cdea9f6eff29f`
on `main` (ENTRY_HEAD was `a55e5842232813b0110d270a990e54f0b36a0583`).

## Focused test rosters (all child exit 0)

| Roster | Command | Result |
| --- | --- | --- |
| ACE-02 witness | `~/.bun/bin/bun node_modules/vitest/vitest.mjs run --root sdk/packages/core src/extensions/tools/ace02.direct-argv-admission.witness.test.ts` | 1 file, 23 tests passed |
| ACE-02 + incumbent Round C runtime | same runner, + `src/extensions/tools/roundc-toolcall-runtime.test.ts` | 2 files, 36 tests passed |
| Core run_commands normalization/definition roster | same runner, `roundc-toolcall-runtime` + `helpers.run-commands` + `roundc-toolcall-normalization` + `roundc-toolcall-json-object-array` + `shell-contract` + `definitions` | 6 files, 164 tests passed |
| Extension route roster | `--root apps/vscode src/sdk/vscode-run-commands-tool.test.ts src/sdk/vscode-runtime-builder.test.ts` | 2 files, 58 tests passed |
| Baseline RED (unmodified HEAD, before repair) | `--root sdk/packages/core src/extensions/tools/roundc-toolcall-runtime.test.ts` | 1 file, 13 tests passed (asserts the structured-argv REFUSAL) |

Zero skips, zero no-selection runs in every roster above.

## Scoped lint / typecheck

The commit hook ran `biome check --write --staged --no-emit
--no-errors-on-unmatched --files-ignore-unknown=true --semicolons=as-needed`
over the staged ACT files at commit time and completed (`[COMPLETED]`); the
witness was re-run on the committed (post-format) bytes and passed 23/23.

`~/.bun/bin/bun node_modules/typescript/bin/tsc -p
sdk/packages/core/tsconfig.dev.json --noEmit` exits 2 with a large set of
PRE-EXISTING errors in unrelated test files (compaction, hub, session, parser
witnesses, …). No diagnostic in the emitted output names
`extensions/tools/schemas.ts`, `extensions/tools/definitions.ts` or the new
ACE-02 witness. This is a pre-existing package-wide state, not an ACT-caused
finding; it is recorded, not silently fixed.

## Host-verifiable gates

| Gate | Item | Status |
| --- | --- | --- |
| `verify:repository-hygiene` (`bun factory/scripts/check-repository-hygiene.ts`) | `repository-hygiene` | requested from the host verifier on the committed subject |
| extension typecheck (canonical host gate) | `extension-typecheck` | requested from the host verifier on the committed subject |

## Scope diff

`git show --stat 28c037a69` → 4 files, 571 insertions, 3 deletions:

- `sdk/packages/core/src/extensions/tools/schemas.ts` (additive schema + type)
- `sdk/packages/core/src/extensions/tools/definitions.ts` (registration selector)
- `apps/vscode/src/sdk/vscode-run-commands-tool.ts` (route binding)
- `sdk/packages/core/src/extensions/tools/ace02.direct-argv-admission.witness.test.ts` (new witness)

No production change outside the reproduced seams. No corpus delta
(AAR/AA-05-34 C8 corpus untouched). No frozen formal model delta. No
generated artifacts. Stashes and foreign worktrees preserved. No push.
