# ACT-CLINEMM-MPS-01 — Incumbent skill loading and invocation qualification

Epic: MPS — Matt Pocock Skills interoperability and engineering-practice adoption
Disposition: **D1 — MPS01_INCUMBENT_SKILL_LOADING_AND_INVOCATION_SOURCE_CHARACTERIZED**

## Terminal statements

- PRODUCTION_DELTA=NONE
- ARTIFACT=NOT_EXECUTED
- INSTALLED_EXTENSION=NOT_EXECUTED
- LIVE_MODEL_SELECTION=NOT_EXECUTED
- LIVE_DOGFOOD=NOT_EXECUTED

## 1. Custody

- REPO_ROOT: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- ORIGIN: `git@github.com:s1onique/clinemm.git` (upstream `cline/cline`)
- BRANCH: `main`
- ENTRY_HEAD: `b0763d4a448c873cf6a5bdd392ea42475b01938d`
- ENTRY_TREE: `19243bc55b1f6daff123aa86643663c64e4560ec`
- Entry `git status --porcelain`: empty (clean)
- Toolchain: bun 1.3.14 (`/opt/homebrew/bin/bun`), node 26.0.0. Default PATH lacks bun.
- Protected stashes preserved untouched: `stash@{0} daf01-wip`, `stash@{1} WIP on main b2bf0c6c1`.
- Worktrees: primary + 15 historical prunable entries (untouched).

## 2. Changed path set (test-only + this evidence)

| Path | Class |
| --- | --- |
| `sdk/packages/core/src/extensions/tools/__tests__/mps01-incumbent-skill-loading-invocation.characterization.test.ts` | NEW test-only characterization witness |
| `.factory/evidence/ACT-CLINEMM-MPS-01-INCUMBENT-SKILL-LOADING-AND-INVOCATION-QUALIFICATION-01/MANIFEST.md` | NEW ACT evidence |

No production source, formal model, config, skill, gate, dependency manifest or lockfile changed (PRODUCTION_DELTA=NONE).

## 3. Source seam map (SHA-256, at entry HEAD)

- `agent-plugin/agent-skill.ts` `92e8e129…392ba` — strict `parseAgentSkillMarkdown`; allowlist `name,description,license,compatibility,metadata,allowed-tools` (NO `disable-model-invocation`).
- `config/user-instruction-config-loader.ts` `b47be676…cbad8` — native `parseSkillConfigFromMarkdown` (permissive; retains raw `frontmatter`, reads only `disabled`/`enabled`), `createSkillsConfigDefinition` (resolveId `plugin:skill` vs bare), watcher.
- `config/user-instruction-plugin.ts` `099c3df4…d6a02` — `createUserInstructionSkillsExecutor` (allowlist filter, `resolveSkillRecord`), `createUserInstructionPlugin` (registers skills tool + commands).
- `config/user-instruction-service.ts` `eead4f2a…7b8d5` — combined service (`combineUserInstructionConfigServices`).
- `config/runtime-commands.ts` `55e8e89c…899dc` — `listAvailableRuntimeCommandsFromWatcher`, `resolveRuntimeSlashCommandFromWatcher(expandSkillCommands)`.
- `tools/definitions.ts` `687c27ea…6e384` — `createSkillsTool` (descriptor `Available skills: <enabled names>`).
- `apps/vscode/src/sdk/slash-command-expansion.ts` `3acc98ea…ca79` — extension `expandSlashCommands` (skill pass-through guard; covered by its own suite).
- `apps/cli/src/runtime/prompt.ts` `5fc3561f…ca2f` — CLI `buildUserInputMessage` → `resolveRuntimeSlashCommand` with `shouldExpandSkillSlashCommands(mode)`.

Static decisive fact: `disable-model-invocation` has **zero** occurrences in the repository (22450 files searched).

## 4. Executable receipts (commands + exit)

Runner: vitest 4.1.10 via package-local scripts. Invoked with absolute bun (`/opt/homebrew/bin/bun run --cwd=<pkg> <script> <file...>`).

| Command (cwd) | Result |
| --- | --- |
| core `test:unit src/extensions/agent-plugin/loader.test.ts` | exit 0 — 6 passed |
| core `test:unit src/extensions/config/user-instruction-config-loader.test.ts src/extensions/config/runtime-commands.test.ts src/extensions/config/skill-frontmatter-toggle.test.ts src/extensions/tools/definitions.test.ts` | exit 0 — 14/10/7/87 passed |
| core `test:unit src/extensions/tools/__tests__/skill-trigger-evals01.swcm01.test.ts` | exit 1 — 22 passed, **1 pre-existing failure** (sort-order assertion; unrelated to MPS-01, present at clean entry HEAD; reproducible) |
| core `test:unit src/extensions/tools/__tests__/mps01-incumbent-skill-loading-invocation.characterization.test.ts` | exit 0 — **15 passed** (the MPS-01 witness) |
| core `typecheck` | exit 2 — pre-existing repo-wide errors; **0 errors from the MPS-01 witness file** after removing a cross-`rootDir` import |
| root `verify:repository-hygiene` | exit 0 — PASS (28710 tracked paths) |
| apps/cli `test:unit src/runtime/prompt.test.ts` | exit 1 — **pre-existing** zod resolution failure (`undefined is not an object (evaluating 'z.enum')` in `sdk/packages/shared/src/llms/reasoning-options.ts`); apps/cli vitest config lacks the zod pre-bundle the core config has; unrelated to MPS-01 |
| apps/cli `test:unit src/tui/utils/skill-command-input.test.ts` | exit 0 — 4 passed (helper only, not the host caller) |
| apps/vscode `test:vitest src/sdk/slash-command-expansion.test.ts` | exit 0 — **27 passed** (extension receiving seam) |

MPS-01 witness SHA-256: `555faaf5a6f5a8b4412017ac97171bcbd6a833557f72068572fbee13a91abc90`.

## 5. Q01–Q08 verdict table

| ID | Fixture variant | Expected discriminator | Actual result | Class | Verdict |
| --- | --- | --- | --- | --- | --- |
| Q01 | native baseline / `true` / `false` / `disabled:true` | field accepted permissively; retained in `frontmatter`; NOT interpreted | `frontmatter["disable-model-invocation"]` = true/false retained; `disabled` stays undefined; discovery+refresh conserve field; `disabled:true` still disables | REAL_PRODUCTION_SEAM | MATCHES_TARGET (retained, not enforced) |
| Q02 | strict plugin baseline/`true`/`false` + unknown-field + valid sibling | strict parser rejects field; loader isolates | `parseAgentSkillMarkdown` throws `Unexpected frontmatter field: disable-model-invocation.` (both true/false); `loadAgentPluginPackages` admits baseline sibling only, emits skill diagnostics, plugin still loads; config service namespaced id `mps.plugin:skill` | REAL_PRODUCTION_SEAM | **GAP_REPRODUCED** (plugin route rejects the convention) |
| Q03 | discovery | names-only descriptor; no description/body/flag leak; disabled excluded; freshness | tool.description shows enabled names only; no descriptions/body/`disable-model-invocation`; disabled excluded from descriptor + slash list; refresh updates | REAL_PRODUCTION_SEAM | MATCHES_TARGET |
| Q04 | same-name native+plugin; two plugin sources same bare name | distinct identities; ambiguity; source-correct body | bare→native id, namespaced→plugin body; two plugins ambiguous; unknown "not found" | REAL_PRODUCTION_SEAM | MATCHES_TARGET |
| Q05 | direct model tool | user-only must block model invocation | `disable-model-invocation:true` variant **still invocable** and returns body (not hidden, not enforced); disabled/unknown refused; allowlist honoured; plugin true-variant NOT_APPLICABLE | REAL_PRODUCTION_SEAM | **GAP_REPRODUCED** (convention not enforced on native) |
| Q06 | user slash (expandSkillCommands false/true) | text preserved vs expanded | false→typed text unchanged; true→expands incl. true-variant; disabled/unknown unchanged; SYNTHETIC_REAL composition resolves body | REAL_PRODUCTION_SEAM | MATCHES_TARGET (provenance note below) |
| Q07 | CLI + extension receiving | both branches exercised or UNAVAILABLE | extension `expandSlashCommands` 27 pass (skill typed pass-through); core witness asserts shared `kind=skill`, non-builtin id precondition. CLI host caller `buildUserInputMessage` **UNAVAILABLE**: pre-existing zod import failure blocks apps/cli suite; reopen = run `apps/cli test:unit src/runtime/prompt.test.ts` after that pre-existing zod resolution defect is addressed | REAL_PRODUCTION_SEAM (extension) / CAPTURE_INSUFFICIENT (CLI) | extension MATCHES_TARGET; CLI UNAVAILABLE |
| Q08 | authority conservation | tool set/allowlist conserved across refused invocation | plugin registers exactly `["skills"]`; allowlist filters tool executor; slash-command registration NOT allowlist-filtered (characterized); tool set/commands conserved after disabled/unknown refusal; baseline positive resolves | REAL_PRODUCTION_SEAM | MATCHES_TARGET (with noted allowlist scope) |

## 6. Compatibility matrix (from results)

| Route | Accepted | Metadata preserved | Descriptor name/desc/body | Identity/ambiguity | Invocation outcome | Provenance | Allowlist/disabled |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Native/legacy | accepts field | retained in `frontmatter`, NOT interpreted | name only; no desc/body; no flag | bare name; native vs `plugin:skill` | true-variant STILL invocable | user slash preserved as text w/ skills tool | disabled filters; allowlist filters tool executor |
| Strict Agent Plugin | **rejects field** | n/a (rejected) | n/a | `pluginName:skill` namespaced | NOT_APPLICABLE (loader rejected) | n/a | disabled n/a |
| Combined service | merges executors | same as native | same | exact→name/suffix | dispatches enabled | same | allowlist applied to executor |
| Model discovery | — | — | names only, no leak | — | — | — | disabled excluded |
| Direct model tool | — | — | — | exact/bare/namespaced/ambiguous | disabled/unknown refused | model-initiated | allowlist honoured |
| User slash (expand=false) | — | — | — | matched→typed text | stays typed (model must call tool) | shared `AvailableRuntimeCommand` shape | disabled/unknown unchanged |
| User slash (expand=true) | — | — | — | matched→expanded | expands incl. true-variant | typed user command | disabled/unknown unchanged |
| CLI host caller | — | — | — | — | UNAVAILABLE (pre-existing zod block) | — | — |
| Extension receiving | — | — | — | skill pass-through guard | skill typed, workflow expands | — | — |

## 7. Recommendations (bounded; NOT executed)

Reproduced compatibility gaps relative to the named target ("`disable-model-invocation: true` must be a user-only policy separable from model-initiated activation"):

1. **GAP_REPRODUCED — native route does not enforce the convention** (Q01/Q05). A skill carrying `disable-model-invocation: true` on the native `.cline/skills` path is admitted as ordinary, appears in the model-facing skills tool description, and is invocable by the model tool. Minimum receiving seam: `parseSkillConfigFromMarkdown` → `getConfiguredSkillsFromWatcher`/`resolveSkillRecord` → `createSkillsTool`. No enforcement exists.
2. **GAP_REPRODUCED — strict Agent Plugin route rejects the field outright** (Q02). `parseAgentSkillMarkdown` allowlist rejects `disable-model-invocation` as an unexpected field, so an upstream skill using it cannot be admitted as a plugin skill at all. Minimum receiving seam: the strict allowlist in `agent-skill.ts`.
3. **Provenance note** (Q06/Q07): with the skills tool available, the typed `/skill args` is preserved as user text and resolution is deferred to a model tool call; the only distinction from raw/model text is the host's own slash handling. Hiding a description is not enforcement; blocking discovery without blocking invocation is not a user-only policy.

Existing behaviour that already suffices: names-only discovery descriptor (no premature body/description leak), disabled filtering, allowlist enforcement on the tool executor, namespaced identity/ambiguity handling, token-budgeted description (`truncateSplit`).

Suggested MPS-02 scope (only if operator authorizes): decide an invocation-mode contract for the native route and whether the strict plugin allowlist should admit `disable-model-invocation`; do not implement here. No unobserved gap is prescribed.

## 8. Conservation / verification summary

- `git rev-parse HEAD` still `b0763d4a448c873cf6a5bdd392ea42475b01938d`; tree `19243bc55b1f6daff123aa86643663c64e4560ec`.
- Working tree adds only the test witness + this manifest (both new, untracked before commit).
- `repository-hygiene` PASS (exit 0); core typecheck has 0 MPS-01-file errors.
- No production blob differs from entry (PRODUCTION_DELTA=NONE).

## 9. Omissions / limitations

- LIVE_MODEL_SELECTION, LIVE_DOGFOOD, ARTIFACT, INSTALLED_EXTENSION: NOT_EXECUTED (out of scope by construction).
- CLI host-caller branch: UNAVAILABLE due to pre-existing zod resolution failure in apps/cli vitest config; reopen condition stated above.
- Unit/source composition with inert fixtures is not live autonomous activation.
- Third-party upstream skill texts were not fetched/vendored (no external retrieval needed for the metadata convention already evidenced by the local convention contrast).


