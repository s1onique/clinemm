# ACT-CLINEMM-MPS-03 — SELECTIVE REPOSITORY SKILL ADOPTION AND FACTORY RETROSPECTIVE

Date: 2026-12-27
Epic: MPS — portable skills interoperability and selective engineering-practice adoption
Outcome: **D1 — MPS03_SELECTIVE_REPOSITORY_SKILLS_ADOPTED_AND_SOURCE_QUALIFIED**

Source-only handoff labels:
`ARTIFACT=NOT_EXECUTED`, `INSTALLED_EXTENSION=NOT_EXECUTED`,
`LIVE_MODEL_SELECTION=NOT_EXECUTED`, `LIVE_DOGFOOD=NOT_EXECUTED`,
`PRODUCTION_RUNTIME_DELTA=NONE`, `FORMAL_MODEL_DELTA=NONE`.

---

## 1. W0 — custody and admission

| Fact | Value |
| --- | --- |
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| Entry HEAD | `b5b7d68e4adf089e925e4950f4cb50d22d25ec87` |
| Entry tree | `325336717a5ca69d2711311bd9cc789707e18b7a` |
| Working tree at entry | clean; no operation markers, no stash entry, one worktree |

**Predecessor admission.** The C2 delivery commit
`0a5bd2f342c0dc98622a4a42678e7b43b9376275` is a real object but
`git merge-base --is-ancestor 0a5bd2f3… HEAD` exits **1** — it is not an ancestor
of this HEAD (the checkout has moved on). The predecessor is therefore reconfirmed
at **path level**, which the ACT permits as the "equivalent path-level
source/evidence identity":

| C2 subject path | blob at C2 delivery | blob at entry HEAD | conserved |
| --- | --- | --- | --- |
| `sdk/packages/core/src/extensions/tools/__tests__/mps02-skill-invocation-mode-and-discovery.test.ts` | `52ed778f…` | `52ed778f287d655016f6dbfa33f78c50561fd735` | yes |
| `…/__tests__/mps02c1-identity-hub-disclosure-and-catalogue.test.ts` | `5a4f1766…` | `5a4f1766b1fa28f8d0e14f5fffbf0b3168caa0ff` | yes |
| `…/__tests__/mps02c2-hub-identity-conservation.test.ts` | `f75a30dd…` | `f75a30ddb33b4a6b7d55bacc357fa90ac3932a19` | yes |
| `…/__tests__/mps02c2.receiver-observations.produce.test.ts` | `9c44e423…` | `9c44e42316d9b86f5324f4b5dcd2f01ae40e4ab5` | yes |

C2 evidence directory present and read:
`.factory/evidence/ACT-CLINEMM-MPS-02-C2-HUB-IDENTITY-CONSERVATION-AND-DIRECT-EXECUTABLE-CORRESPONDENCE-01/MANIFEST.md`
(plus its two mutant receipts).

`tools/formal-verification/verification/mps02.skill-invocation-mode.dfy` and
`mps02c2.compare.ts` have diverged from the C2 delivery (later ACTs); no formal
model is touched by this ACT (`FORMAL_MODEL_DELTA=NONE`).

## 2. W0 — upstream freeze

| Fact | Value |
| --- | --- |
| Upstream | `https://github.com/mattpocock/skills` |
| `UPSTREAM_HEAD` | `a4351dd7ce7ab86cc94a183efb05abaccbae2470` |
| Upstream tree | `65e64e077887b86c934be8ecd816e1cd0180a8f1` |
| Commit date | 2026-12-27T21:33:39Z (GitHub-verified signature) |
| License | MIT, `Copyright (c) 2026 Matt Pocock`, LICENSE sha256 `0e7ac423bf2c6e223b7c5b156f8cf72da49d748e56a1641402c31f22ad07dbb5` |

Resolved from the pin (raw content at that commit), and frozen by SHA-256:

| Upstream path | SHA-256 | Used |
| --- | --- | --- |
| `LICENSE` | `0e7ac423…` (see above) | yes — reproduced in each skill dir |
| `skills/productivity/writing-for-agents/SKILL.md` | `551adca942227b44192edba88acd4e8db911f0121ce58ad16944ccf6a896a74a` | yes — adapted |
| `skills/productivity/writing-for-agents/SKILL-MECHANICS.md` | `c768e6307c7c10728c401c213f2c4ba71c542127eeb7ad2956aabd15a0fa0059` | yes — verbatim |
| `skills/engineering/codebase-design/SKILL.md` | `2c20617f87ec8af6a434859f381b2f061a69b530444e74eb39e78bb016a6d1e2` | yes — adapted |
| `skills/engineering/codebase-design/DEEPENING.md` | `f3dd099ce99289bd213914d8ee3e2429b78309c3957ca4583f7659551b1d53c1` | yes — verbatim |
| `skills/engineering/retro/SKILL.md` | `627dbb53d8d985bac9c0b13013e0f343ae975edd8ab0a213f6a18c649f2ff0e1` | yes — original adaptation |
| `skills/engineering/codebase-design/DESIGN-IT-TWICE.md` | `c222ab5a82e0405672eb9062d62496139a08828e45d07fc5f18e4952c10fac1a` | **no** — see §3 |

Nothing else was retrieved: no scripts, no `package.json`/`package-lock.json`, no
`.claude-plugin` manifest, no upstream `AGENTS.md`/`CLAUDE.md`, no issue-tracker
configuration, no user-global installation. No upstream text was executed.

## 3. W0/W1 — content review decisions and scope

Canonical location: `.agents/skills/<id>/SKILL.md` (one SKILL.md per id, no
duplicate copy in `.cline/skills`). The default resolver is
`resolveSkillsConfigSearchPaths(workspacePath)` →
`[<ws>/.clinerules/skills, <ws>/.cline/skills, <ws>/.claude/skills,
<ws>/.agents/skills, ~/.cline/skills, ~/.agents/skills]`, so `.agents/skills` is
in the real default scope (exercised in Q01).

Incumbent roster (13 ids) had no collision with the three new ids, so no
incumbent skill was overwritten: `cline-sdk`, `clinemm-architecture`,
`clinemm-extension-platform`, `clinemm-repo-operations`, `create-pull-request`,
`desktop-whats-new`, `factory-work-ledger`, `opentui`, `publish-cli`,
`publish-desktop`, `publish-extension`, `tuistory`, `verify-clinemm`.

| Skill | Classification | Decision |
| --- | --- | --- |
| `writing-for-agents` | vendored, adapted | Body from `## Context pointers` onward kept verbatim; description rewritten and scoped (plus "not ordinary implementation work"); `license: MIT` added; a block-quoted local adoption note added (pinned provenance, operator authority / L0-L1 precedence, no automatic instruction rewrite). Reference `SKILL-MECHANICS.md` is a sibling file, copied verbatim. |
| `codebase-design` | vendored, adapted | Body kept verbatim except: description rewritten (activation surface + "not bug repair"); `license: MIT`; local adoption note (advice only; precedence of `clinemm-architecture`, the qualification model and the authorizing ACT; no refactoring authority; a seam protecting a proof, an authority boundary or the host/adapter composition must not be deleted on a metric, adapter count or style preference alone). `DEEPENING.md` copied verbatim. The single `## Going deeper` bullet pointing at `DESIGN-IT-TWICE.md` was removed. |
| `DESIGN-IT-TWICE.md` | **not vendored** | It prescribes spawning 3+ parallel sub-agents and depends on upstream `GLOSSARY.md` (the non-adopted `domain-modeling` vocabulary) — importing an orchestration pattern and a dangling reference. Recorded in the `codebase-design` PROVENANCE.md. |
| `factory-retro` | **original adaptation** (not byte-identical) | Concise ClineMM rewrite of upstream `retro`, attributed with a delta table in its PROVENANCE.md. `disable-model-invocation: true` as a YAML Boolean, never `disabled: true`. Session-log hunting replaced by read-authorized Factory evidence; the upstream "call the Skill tool with writing-for-agents" chain removed; output contract made explicit; an explicit boundaries section added. |

No always-loaded rule, no `AGENTS.md` L0/L1/L2 change (the L2 inventory table was
deliberately left unchanged: the skill catalogue is the single source of the
descriptions, and the user-only id must not appear in an always-loaded pointer),
no production/runtime change, no dependency/lockfile change, no package script,
no config activation, no upstream plugin or workflow, no global skill folder.

## 4. W1 — installed files and exact hashes

| Path | SHA-256 | Upstream sha256 | Classification |
| --- | --- | --- | --- |
| `.agents/skills/writing-for-agents/SKILL.md` | `13c8309959bce210ae1bc58c4032ae1544f3492d0abd72a7007ae924ced672b7` | `551adca9…` | adapted |
| `.agents/skills/writing-for-agents/SKILL-MECHANICS.md` | `c768e6307c7c10728c401c213f2c4ba71c542127eeb7ad2956aabd15a0fa0059` | same | verbatim |
| `.agents/skills/writing-for-agents/LICENSE` | `0e7ac423bf2c6e223b7c5b156f8cf72da49d748e56a1641402c31f22ad07dbb5` | same | verbatim |
| `.agents/skills/writing-for-agents/PROVENANCE.md` | `767a589c95261295af63ba83ae8f7b0e4b10e85f942778cf031d233344cc9d3e` | — | new record |
| `.agents/skills/codebase-design/SKILL.md` | `370a5ba2c1e1a972b3076ce9d088cee5033d3181e0f6e650c089ce4478104ca5` | `2c20617f…` | adapted |
| `.agents/skills/codebase-design/DEEPENING.md` | `f3dd099ce99289bd213914d8ee3e2429b78309c3957ca4583f7659551b1d53c1` | same | verbatim |
| `.agents/skills/codebase-design/LICENSE` | `0e7ac423bf2c6e223b7c5b156f8cf72da49d748e56a1641402c31f22ad07dbb5` | same | verbatim |
| `.agents/skills/codebase-design/PROVENANCE.md` | `fc44ccd35b44cd8e8bae77902c94b9068ffe963f590a150a71f07ba00ee5a5e6` | — | new record |
| `.agents/skills/factory-retro/SKILL.md` | `7e5f44099b35f8ff327b4bf296922d0f34f426cc4cb9e1d10d2c1d200073310a` | `627dbb53…` (derived) | **original adaptation** |
| `.agents/skills/factory-retro/LICENSE` | `0e7ac423bf2c6e223b7c5b156f8cf72da49d748e56a1641402c31f22ad07dbb5` | same | verbatim |
| `.agents/skills/factory-retro/PROVENANCE.md` | `d082b32abc47f510017e3093f736dcc72956d7c73424bc24f7fb39fea51d61bb` | — | new record |
| `sdk/packages/core/src/extensions/tools/__tests__/mps03-selective-repository-skill-adoption.test.ts` | `0ab06aec8bdf1d5444c16e4eb55fc98d7b796cf4727a63021edf64ec3db9a627` | — | test-only witness |

No file was changed outside: `.agents/skills/{writing-for-agents,codebase-design,factory-retro}/`,
the new witness, and this evidence directory.

## 5. W2 — executable qualification (Q01–Q07)

Witness: `sdk/packages/core/src/extensions/tools/__tests__/mps03-selective-repository-skill-adoption.test.ts`

Command (cwd `sdk/packages/core`):

```
~/.bun/bin/bun run test:unit src/extensions/tools/__tests__/mps03-selective-repository-skill-adoption.test.ts
```

Result: **exit 0 — 22 passed / 22** (re-run after `biome check --write`: 22 passed).

| ID | Obligation | Observation (real seam) |
| --- | --- | --- |
| Q01 Paths and custody | default resolver includes canonical scope; roster inventory; real discovery of the exact bytes; roster conserved | `resolveSkillsConfigSearchPaths("/tmp/mps03-resolver-probe")` contains `<ws>/.agents/skills` and `<ws>/.cline/skills`. Inventory over `.agents/skills` + `.cline/skills`: 16 ids = 13 incumbent + 3 new, zero duplicates, each target once, none in `.cline/skills`. `createUserInstructionConfigWatcher` over the resolver-supplied directories discovers exactly the 3 ids from a disposable `.agents/skills` copy; per record: `name == dir`, `description ==` parsed frontmatter, `disabled === undefined`, `invocationMode` `ordinary` / `ordinary` / `user-only`, instructions sha256 == parsed body sha256, and the copied file sha256 == the committed file sha256. Real `createUserInstructionPlugin` registers exactly **one** tool (`skills`) and one command per configured skill (16). |
| Q02 References and attribution | independent validator over the three dirs | Validator checks: no symlink; one SKILL.md; YAML frontmatter name == directory; `disable-model-invocation` is a YAML **boolean** when present (only `factory-retro`, `true`); `parseSkillConfigFromMarkdown` accepts the file; PROVENANCE.md names the pinned commit `a4351dd7…` and the upstream URL; every declared row's recorded installed SHA-256 equals the actual file bytes; MIT text + `Copyright (c) 2026 Matt Pocock` present; every markdown link resolves INSIDE the skill directory and is readable. Result: **zero issues** for all three directories; declared local references are exactly `SKILL-MECHANICS.md` (writing-for-agents) and `DEEPENING.md` (codebase-design), none for factory-retro. |
| Q03 Ordinary discovery | both ordinary skills listed once, truthful description, in budget; factory-retro never offered | Isolated 3-skill roster: `formatSkillsCatalogue(configuredSkills)` lists `codebase-design` and `writing-for-agents` exactly once each and `factory-retro` zero times; the tool description carries both descriptions; no instruction body is projected. Full local repo roster (16 ids): every 13 incumbents + 2 ordinary appears exactly once as a catalogue address, `factory-retro` zero times. `createSkillsTool(executor).description` and `(executor.configuredSkills ?? [])` exclude `factory-retro`; `(executor.resolutionSkills ?? [])` still contains it (internal view only); the unknown-skill refusal names the ordinary skills and never `factory-retro`. |
| Q04 Ordinary invocation | real tool + executor return the exact body and args once, same identity, no sibling | `tool.execute({skill, args})` for both ordinary skills returns exactly `formatSkillInvocation(parsed, args)`; body occurrence count 1; args occurrence count 1; `<command-name>` carries the requested id; neither body contains the sibling's body. Both user slash registrations exist with `invocationMode: "ordinary"`; `expandSkillCommands:false` returns the input unchanged, `true` expands the body once; an unknown slash command is unchanged. Unknown skill refusal contains `not found` + the ordinary skills; the `["writing-for-agents"]` allowlist keeps only that id and denies `codebase-design` without a body. |
| Q05 User-only boundary | model cannot obtain body/description; explicit slash expands; hub snapshot parity | Model tool requests for `factory-retro` with `undefined`/`/factory-retro`/`origin=user`/`user-invoked=true` return no body and no description, and report the explicit-user refusal. Explicit `/factory-retro ACT-CLINEMM-MPS-02-C2` expands the exact installed body **once** + args in both `expandSkillCommands:false` and `true`; the id stays on the user command list with `invocationMode: "user-only"`. Hub snapshot proxy (`createHubClientContributionRuntime` + `HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY`, snapshot payload built from the **real installed bytes** → `SYNTHETIC_REAL` transport substitution only): model executor refuses without a body; `configuredSkills` and the catalogue exclude the id; both slash modes expand the body once; ordinary false-mode stays pass-through; the expansion equals `${installedBody} ACT-X`. |
| Q06 Discrimination controls | wrong pin / wrong hash / missing reference / duplicate id / malformed flag; flip and disable the flag | See §6. |
| Q07 Scope and conservation | changed paths, no new tools/policies, existing witnesses, hygiene, lint, typecheck | See §7. |

## 6. W2 — Q06 discrimination controls (all in disposable copies)

| Control (disposable copy) | Detection observed |
| --- | --- |
| wrong pinned commit | PROVENANCE.md pin replaced with `0…0` → validator reports the pinned-commit issue |
| wrong installed hash | SKILL.md content edited after the manifest → `installed hash mismatch for SKILL.md` |
| missing required local reference | `SKILL-MECHANICS.md` removed → `unresolved reference: SKILL-MECHANICS.md` |
| duplicate skill id | `codebase-design` also copied into the disposable `.cline/skills` → the real watcher collapses to one addressable record (1) while the independent inventory finds 2 copies |
| quoted (malformed) invocation flag | `disable-model-invocation: "true"` → validator reports `must be a YAML Boolean`; the real parser rejects the file |
| flag flipped to ordinary | `disable-model-invocation: false` → real parser normalizes `invocationMode: "ordinary"`; the **model catalogue now lists `factory-retro`** (the Q03 assertion would fail) and the model executor **returns the body** (the Q05 assertion would fail) |
| `disabled: true` added | both slash modes return the input unchanged and the id disappears from the user command list (the Q05 user-reachability assertion would fail) |

Every control ran in a `mkdtemp` disposable directory removed by `afterEach`; no
test in the default suite is intentionally failing; no production file and no
committed skill byte was mutated.

## 7. W2 — Q07 gates on the committed subject

| Gate | Command | Result |
| --- | --- | --- |
| MPS-03 witness | `bun run test:unit src/extensions/tools/__tests__/mps03-selective-repository-skill-adoption.test.ts` (sdk/packages/core) | exit 0 — **22 passed / 22** |
| config loader | `bun run test:unit src/extensions/config/user-instruction-config-loader.test.ts` | exit 0 — 14 passed |
| MPS-02 witness | `bun run test:unit src/extensions/tools/__tests__/mps02-skill-invocation-mode-and-discovery.test.ts` | exit 0 — 19 passed |
| MPS-02-C1 witness | `bun run test:unit src/extensions/tools/__tests__/mps02c1-identity-hub-disclosure-and-catalogue.test.ts` | exit 0 — 12 passed |
| MPS-02-C2 witness | `bun run test:unit src/extensions/tools/__tests__/mps02c2-hub-identity-conservation.test.ts` | exit 0 — 7 passed |
| all four together | one `test:unit` invocation | exit 0 — **52 passed / 52** (4 files) |
| scoped Biome | `bun x --bun @biomejs/biome check --diagnostic-level=error <witness>` | exit 0 (after `--write` applied import order + formatting) |
| `git diff --check` | repo root | exit 0 — no whitespace faults |
| repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | exit 0 — `29412 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths` |
| dogfood feature conservation | `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | exit 0 — 10 runtime capability switches inventoried |
| extension typecheck | `cd apps/vscode && bun run check-types` | exit 0 (protos + `tsc --noEmit` + compat + webview) |

Formal/CQ applicability: this ACT changes **no** formal model and **no** production
source (`FORMAL_MODEL_DELTA=NONE`, `PRODUCTION_RUNTIME_DELTA=NONE`), adds no
runtime capability switch and enrolls no new canonical CQ subject — no new formal
qualification is claimed. No proof subsystem, no full build.

## 8. W3 — bounded retrospective walkthrough

**`AUTHOR_WALKTHROUGH / NOT_LIVE_MODEL_ADHERENCE`** — the author applying the
adapted `factory-retro` output contract by hand to one already-committed ACT
report. It is **not** a run of an installed `factory-retro` by a model, not proof
of model adherence, and no live model selection was observed.

Subject (read-only): `.factory/evidence/ACT-CLINEMM-MPS-02-C2-HUB-IDENTITY-CONSERVATION-AND-DIRECT-EXECUTABLE-CORRESPONDENCE-01/MANIFEST.md`
(§6 gate table lines 122–132; §5 honest disclosure line 106).

Ranked observations (maximum three), each anchored to an existing pointer:

### O1 — `check-types:c2-4-d-hub` wrapper cannot run in the sandbox (P1)
- **Observation / evidence pointer**: C2 §6 row "extension typecheck": "The
  `check-types:c2-4-d-hub` wrapper could not run: its child spawns `bunx`, which
  is not resolvable in this sandbox PATH." The ACT substituted a raw
  `bun x tsc --project tsconfig.c2-4-d-hub.json --noEmit`, bypassing the
  frozen-baseline enforcement. **Reconfirmed this session**:
  `~/.bun/bin/bun apps/vscode/scripts/check-types-d-hub-with-baseline.ts` exits
  **2** with `tsc spawn failed: Executable not found in $PATH: "bunx"` — the
  failure is the script's own spawn branch, `spawnSync("bunx", …)` at
  `apps/vscode/scripts/check-types-d-hub-with-baseline.ts:72`.
- **Category**: toolchain prerequisite / mechanical gate.
- **Causal confidence**: high (reproduced verbatim; the script's own failure
  branch fired, so this is not a diagnostic-set mismatch).
- **Minimal proposed change**: resolve the executable from the runtime already
  running the script (`process.execPath` with `["x", "tsc", …]`), or the existing
  bun-resolution route, instead of the bare `bunx` PATH name.
- **Owner / seam**: `apps/vscode/scripts/check-types-d-hub-with-baseline.ts`;
  no new infrastructure.
- **Effort**: small — one spawn call.
- **Acceptance discriminator**: in this sandbox the wrapper no longer prints
  `tsc spawn failed`; it reaches a parsed diagnostic set and reports either the
  baseline match or a diagnostic-set mismatch.
- **Unknowns**: whether other wrappers under `apps/vscode/scripts/` share the
  same `bunx` spawn (not surveyed).

### O2 — the frozen C2.4-D-HUB baseline is stale at the current HEAD (P1)
- **Observation / evidence pointer**: `apps/vscode/baselines/c2-4-d-hub-ts-baseline.json`
  declares exactly one entry — `src/sdk/task-state-shadow.ts:169:19 TS2304 Cannot
  find name 'TaskModel'` — while C2 §6 recorded the only diagnostic emitted at its
  HEAD as `src/sdk/__tests__/hub-runtime-host.provenance-epoch.c24-d3.test.ts(217,35) TS2307`,
  noting "that baseline file is stale at this HEAD (reported, not repaired — out
  of scope)".
- **Category**: mechanical gate / evidence custody.
- **Causal confidence**: medium-high (baseline file read at HEAD; the emitted
  diagnostic is quoted from the C2 receipt and was not re-derived here because O1
  blocks the wrapper in this sandbox).
- **Minimal proposed change**: refresh via the wrapper's own documented route —
  `D2_BASELINE_UPDATE=1 bun run check-types:c2-4-d-hub:refresh-baseline` — with
  the commit-message justification the script header already requires. No new
  script, no new baseline format.
- **Owner / seam**: the baseline file plus the refresh script already declared in
  `apps/vscode/package.json`.
- **Effort**: small (one command + one committed baseline line), gated by O1.
- **Acceptance discriminator**: at the refreshed subject the wrapper exits 0
  (observed diagnostic set equals the baseline exactly) with a non-empty list.
- **Unknowns**: whether the `TS2307` test-file diagnostic is itself intended to be
  fixable; this retrospective does not assume it is.

### O3 — a mutant "kill" was first claimed on the harness, not the model (P2)
- **Observation / evidence pointer**: C2 §5 "Honest disclosure" (line 106): "a
  first attempt verified only the *harness* copy (8 verified declarations) and did
  NOT discriminate these mutants, because the harness proves nothing; the kill is
  established only when `dafny verify` runs on the mutated **model**".
- **Category**: navigation / skill clarity (formal verification target).
- **Causal confidence**: high (self-disclosed; one round was spent on a
  non-discriminating verify).
- **Minimal proposed change**: state the verify target explicitly in the
  formal-verification guidance — the mutated **model** carries the invariants; a
  harness-only verify is not a kill.
- **Owner / seam**: the formal-verification guidance consumed by formal ACTs; no
  new tooling.
- **Effort**: small — one clarifying sentence.
- **Acceptance discriminator**: a mutant-kill driver whose verify step names the
  model path and fails closed when the emitted verified-declaration set is
  harness-only.
- **Unknowns**: whether the project's formal ACT template already carries such a
  pointer elsewhere (not surveyed here).

**No-change note**: nothing above is implemented by this ACT. If the operator
adopts a proposal it is separate authority/ACT, not part of this retrospective.
`factory-retro` output contract honoured: ranked ≤3, evidence pointer, confidence,
category, minimal change, owner/seam, effort, acceptance discriminator, unknowns —
and no measured savings invented (no round count, provider-call count or timing is
claimed).

## 9. W3 — usefulness checks (bounded)

| Check | Observation |
| --- | --- |
| `writing-for-agents` stays focused, does not duplicate Factory mandates | Covers activation descriptions, progressive disclosure, context pointers, completion criteria and pruning. It does not restate Factory Lean, the ledger or delivery gates. Its local adoption note states operator authority and L0/L1 precedence and forbids automatic instruction rewriting. |
| `codebase-design` stays focused and advisory | Interface depth / seam / locality heuristics only. Its local adoption note states that `clinemm-architecture`, the qualification model and the authorizing ACT take precedence and that the skill grants no refactoring authority. `DESIGN-IT-TWICE.md` (sub-agent fan-out + dangling `GLOSSARY.md`) was excluded. |
| `factory-retro` stays advisory and bounded | `disable-model-invocation: true`; ranked ≤3 advisory with `NO_CHANGE_RECOMMENDED` permitted; forbids automatic production edit / new ACT / policy change / ledger settlement / branch-push / issue creation; reads only read-authorized Factory evidence. |
| No new process, architecture review, glossary migration or implementation ACT | Confirmed by §3 scope and §7 gates: only three skill directories, one test-only witness and this evidence directory changed. |

Live utility is **not** assumed: no measured speed or correctness improvement from
skill adherence is claimed (`LIVE_MODEL_SELECTION=NOT_EXECUTED`).

## 10. W4 — seal, subject identity and limits

**Commit scope** (this ACT's only tracked delta):

- `.agents/skills/writing-for-agents/{SKILL.md,SKILL-MECHANICS.md,LICENSE,PROVENANCE.md}`
- `.agents/skills/codebase-design/{SKILL.md,DEEPENING.md,LICENSE,PROVENANCE.md}`
- `.agents/skills/factory-retro/{SKILL.md,LICENSE,PROVENANCE.md}`
- `sdk/packages/core/src/extensions/tools/__tests__/mps03-selective-repository-skill-adoption.test.ts`
- `.factory/evidence/ACT-CLINEMM-MPS-03-SELECTIVE-REPOSITORY-SKILL-ADOPTION-AND-FACTORY-RETROSPECTIVE-01/MANIFEST.md`

Base (parent) commit of the sealed subject: `b5b7d68e4adf089e925e4950f4cb50d22d25ec87`
(tree `325336717a5ca69d2711311bd9cc789707e18b7a`). The sealed commit's own
SHA-1/tree cannot be recorded inside a file that commit introduces; the exact
committed identity is reported in the ledger attestation and the operator
handoff. Subject file SHA-256 values are listed in §4 and are the binding content
identity. No push was performed; no other tracked path was modified; no
`AGENTS.md`, no production source, no formal model, no dependency or lockfile was
touched.

**Status labels (unchanged from the ACT authority):**

`ARTIFACT=NOT_EXECUTED`, `INSTALLED_EXTENSION=NOT_EXECUTED`,
`LIVE_MODEL_SELECTION=NOT_EXECUTED`, `LIVE_DOGFOOD=NOT_EXECUTED`,
`PRODUCTION_RUNTIME_DELTA=NONE`, `FORMAL_MODEL_DELTA=NONE`.

**Evidence class of the qualification:** source-qualified. Every Q01–Q06
assertion ran through the real incumbent seams (default path resolver, real
watcher, real config parser, real `createSkillsTool`/executor, real
`formatSkillsCatalogue`, real runtime slash resolution, real
`createUserInstructionPlugin` registration, real hub snapshot contribution
runtime). The **hub snapshot receiving proxy** used the real installed skill bytes
as its snapshot payload — that transport substitution is `SYNTHETIC_REAL`, and it
is the only substituted element; no stub loader, no dedicated testbed, no
user/global config mutation. The isolated disposable fixture copies exact bytes
and is removed after each test.

**Honest limits:**

1. No live model selection, invocation or adherence was observed. Nothing here
   shows that a model *chooses* `writing-for-agents` or `codebase-design`, nor
   that it *refrains* from requesting `factory-retro` — only that the receiving
   routes refuse it (a model can still read a repository file by other means;
   the boundary qualified is the **invocation** boundary, not file read access).
2. No VSIX was built, installed or launched, and no other harness was loaded; no
   claim is made that any currently installed extension has discovered these
   files.
3. The W3 walkthrough is `AUTHOR_WALKTHROUGH / NOT_LIVE_MODEL_ADHERENCE` — the
   adapted procedure's report shape applied by hand, not model behaviour and not
   a measured saving.
4. The ACT changed no runtime code, so no formal qualification or CQ subject
   enrollment is claimed (`FORMAL_MODEL_DELTA=NONE`).
5. The `check-types:c2-4-d-hub` wrapper remains unrunnable in this sandbox
   (`bunx` not on PATH); the extension typecheck gate used
   `bun run check-types`, which exited 0. The wrapper observation is recorded as
   retrospective finding O1 only — it was not repaired here.

**Operator handoff.** Three canonical skill names, discoverable on demand in a
qualified checkout that resolves `.agents/skills`:

- `writing-for-agents` — use when authoring or revising a skill, ACT
  instructions, `AGENTS.md` or other model-consumed operational documentation;
  not for ordinary implementation work.
- `codebase-design` — use for interface design, simplification review,
  module-depth/seam reasoning, dependency injection and testability; design
  advice only, no refactoring authority; not for ordinary bug repair on an
  already-frozen seam.
- `/factory-retro <ACT ID or session reference>` — **explicit user-only**; the
  operator types the slash command. Never model-invoked, never a model-facing
  catalogue entry. It returns a bounded advisory retrospective.

Both ordinary skills are already available on demand through the existing
receiving routes; no installation outside the repository is required. If the
operator's active checkout lacks this integration, the qualified commit reported
in the ledger attestation is where it exists; no merge or install is performed
here. There is no automatic update: a future pin change is a deliberate,
separately reviewed step.







