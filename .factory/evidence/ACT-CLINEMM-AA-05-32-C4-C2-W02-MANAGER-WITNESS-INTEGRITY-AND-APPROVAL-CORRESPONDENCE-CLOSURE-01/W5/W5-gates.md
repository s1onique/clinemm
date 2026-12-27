# W5 — gates on the qualifying subject

Subject measured before commit: HEAD `cf5ab2ddb61bbc54ce1c65655b6ab36937e8a6b7`, tree
`aad79c9a46113e938904c0dea029b4cefb9dc5f9` (W0). All ACT-owned deltas are additive new files;
no predecessor, production, config, gate or corpus byte was edited (PRODUCTION_DELTA=NONE).

## 1. Targeted witness executions (vitest 4.1.10, /opt/homebrew/bin/node v26.0.0)

| Witness | Result |
| --- | --- |
| `apps/vscode/src/sdk/aa0532c4c2.w02-manager-integrity.witness.test.ts` (new, W1) | `Test Files 1 passed (1) / Tests 9 passed (9)` — 3 discriminators + 6 panel keys (7 rows) |
| `apps/vscode/src/sdk/aa0532c4c2.w02-approval-composition.witness.test.ts` (new, W2) | `Test Files 1 passed (1) / Tests 3 passed (3)` — A01/A02/A03 only |
| `apps/vscode/src/sdk/aa0532c4c1.w02-residual-manager.witness.test.ts` (C4-C1 regression, unchanged bytes) | `Test Files 1 passed (1) / Tests 2 passed (2)` |
| `apps/vscode/src/sdk/aa0532c4.w02.admission.witness.test.ts` (C4 family A regression, unchanged bytes) | `Test Files 1 passed (1) / Tests 5 passed (5)` |

No filter was skipped or emptied; every invocation named its file explicitly and reported its
own test counts. No pre-existing failure is claimed green or hidden: the C4-C1 record's
pre-existing HTEC01 failures were NOT rerun in this campaign and are neither claimed green nor
counted as newly introduced.

## 2. Formal gates (fresh on this subject; dafny 4.11.0)

- frozen C4 model `28 verified, 0 errors`, audit `0 findings`; frozen C4 harness `1 verified, 0 errors`, audit `0 findings`
- new residual model `54 verified, 0 errors`, audit `0 findings`; new executable harness `1 verified, 0 errors`, audit `0 findings`; `dafny run --target:py` exit 0 with 7 oracle rows
- new one-site mutant campaign: 17 arms, 17 killed, 0 survivors, baseline restored byte-identical and re-verified GREEN

## 3. Focused Biome lint — ATTEMPTED, BLOCKED BY AN INCUMBENT CONFIGURATION CONDITION

Commands attempted (both raw exits recorded):

- `./node_modules/.bin/biome lint <2 ACT-owned witnesses>` → exit 127 (`env: node: No such file or directory`: `node` is not on the runner PATH; approved provider path is `/opt/homebrew/bin/node`).
- `/opt/homebrew/bin/node node_modules/@biomejs/biome/bin/biome lint <2 ACT-owned witnesses>` → exit 1, `Found a nested root configuration, but there's already a root configuration … apps/vscode/biome.jsonc … other configuration was found in <repo root>`.
- `/opt/homebrew/bin/node node_modules/@biomejs/biome/bin/biome lint --config-path=apps/vscode/biome.jsonc <2 ACT-owned witnesses>` → exit 1, the same nested-root configuration error.

The repository's own `biome` / `lint` package scripts invoke `bunx --bun @biomejs/biome` from the
repository root, so they hit the same incumbent nested-root conflict. No ACT-owned workaround
was invented: the config files were NOT edited, `biome migrate` was NOT run, and no `--`
suppression flag was added. This is a pre-existing repository configuration condition, not a
defect introduced by this ACT's files, and it is reported rather than worked around.

## 4. Host-verified children (repository-hygiene, extension-typecheck)

Both remain on the committed delivery subject for host execution (`executable_verification`
assurance). They were NOT self-attested and no receipt is fabricated here. `bun`/`node` are not
on the runner PATH, so an ordinary runner-shell invocation of the canonical `bun run
verify:repository-hygiene` script is not available without the approved provider path.
