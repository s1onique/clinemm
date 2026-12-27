# ACT-CLINEMM-MPS-02-SKILL-INVOCATION-MODE-AND-DISCOVERY-INTEROPERABILITY-01

Portable skill invocation mode (`disable-model-invocation`) and description-based
model discovery — bounded production repair and source qualification.

**Terminal disposition: D2 — MPS02_BOUNDED_PARTIAL_QUALIFICATION_GAP.**
Production repair, executable RED/GREEN witnesses, Dafny verification + audit and
executed formal↔production correspondence are delivered. The mandatory semantic
mutant roster (M01–M09) and the remaining W5 gate receipts are NOT executed; see
§8 for the exact obligations and minimal reopen conditions.

Status labels: `REAL_PRODUCTION_SEAM` — observed through actual production
functions/routes. `SYNTHETIC_REAL` — inert fabricated fixtures driven through
real paths. `STRUCTURAL` — source inspection only. `NOT_EXECUTED` — not performed.

## 1. Custody (W0)

| Fact | Value |
| --- | --- |
| REPO_ROOT | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| ORIGIN | `git@github.com:s1onique/clinemm.git` |
| BRANCH | `main` |
| ENTRY_HEAD | `2c78a5400b147e540245f111b7ab976aecf743ac` |
| ENTRY_TREE | `9739ce368830ac06e6184cda585a7c38650d34d2` |
| Entry status | clean tracked tree, no active git operation, protected stashes preserved untouched |
| Toolchain | bun 1.4.4 (`~/.bun/bin/bun`, not on PATH), Dafny 4.11.0 (`/run/current-system/sw/bin/dafny`), node absent |
| Predecessor | ACT-CLINEMM-MPS-01; witness SHA-256 `555faaf5…` matched; MPS-01 commit `1bd22155f` is an ancestor of entry HEAD |

The predecessor ACT's stated delivery commit `44863c4c…` is absent from history;
predecessor semantics were therefore grounded at the current entry HEAD
(no invented future SHA).

## 2. W0 prerequisite closure — CLI Vitest blocker

`apps/cli` Vitest could not run at all (`TypeError: undefined is not an object
(evaluating 'z.enum')`, 0 tests collected). Reproduced, then fixed with a
bounded **test-only** config correction in `apps/cli/vitest.config.ts`
(`optimizeDeps.include: ["zod"]`, `force: true`, `ssr.noExternal: ["zod"]`),
reusing the incumbent treatment already present in the core and vscode configs.

- No dependency change, no lockfile change, no production import change, no mock
  of the production resolver, no runner replacement.
- Before: 0 tests, non-zero exit. After: `prompt.test.ts` 6 passed, exit 0.
- SHA-256 `apps/cli/vitest.config.ts`: `5e5da5bd6ff8c46fc271caa6cbc1340e00c0af6b23211f374acc6bbb3727ae4e`

## 3. W0 REDs (against entry HEAD, before any production change)

Witness `sdk/packages/core/src/extensions/tools/__tests__/mps02-skill-invocation-mode-and-discovery.test.ts`
captured **17 failed / 2 passed** at entry HEAD:

- R1 strict Agent Plugin parser rejected the Boolean flag (including `false`);
- R2 native admitted `true` appeared in the model catalogue and the model tool
  returned its body;
- R3 ordinary configured description absent from the actual model-facing
  descriptor (names/IDs only);
- R4 host explicit slash command with the tool registered stayed pass-through,
  with no attributable user-only receiving path;
- plus malformed-value admission and suggestion-leakage probes.

After the bounded repair: **19/19 passing**.

## 4. Production seam map and changes by path

| Path | Change |
| --- | --- |
| `…/config/skill-invocation-mode.ts` (**new**) | single normalized mode source of truth: `parseSkillInvocationMode`, `isUserOnlySkillInvocation`, `effectiveSkillInvocationMode`, `isSkillModelAdmissible` |
| `…/config/user-instruction-config-loader.ts` | native loader normalizes the recognized Boolean flag at the metadata boundary |
| `…/config/user-instruction-plugin.ts` | strict plugin loader admits the Boolean flag, preserves unknown-field rejection and per-skill isolation |
| `…/config/user-instruction-service.ts` | model-facing `configuredSkills` projection withholds user-only; raw snapshot/user list conserved |
| `…/config/runtime-commands.ts` | user-only expansion at the trusted host slash entry; `invocationMode` carried on skill commands only |
| `…/agent-plugin/agent-skill.ts` | strict parser accepts the recognized Boolean flag |
| `…/tools/definitions.ts` | description-bearing deterministic bounded catalogue (`formatSkillsCatalogue`); user-only/disabled absent; terminal refusal |
| `…/tools/types.ts` | `invocationMode?: SkillInvocationMode` on `SkillsExecutorSkillMetadata` |
| `…/hub/server/hub-client-contributions.ts` | independent snapshot executor applies the same shared contract |
| `apps/vscode/src/sdk/slash-command-expansion.ts` | extension receiving route expands user-only skills, conserves ordinary pass-through |
| `apps/cli/vitest.config.ts` | test-only zod pre-bundle correction (§2) |

Normalization happens ONCE at the metadata boundary; `disabled` is never
overloaded; `isSkillModelAdmissible = disabled !== true && !user-only`; refusal
is terminal (no fallthrough to a same-named record from another source);
`expandSkillCommands === false` still passes ordinary skills through but expands
user-only skills.

Descriptor: `<addressable id> — <compact description>`, sorted by addressable
id, per-description 100-char `truncateSplit`, 1200-char aggregate budget that
drops descriptions only — never names, never a body.

### Subject hashes (SHA-256)

```
3b97ff03f6720693fe46f5e1edc0dc43b6f22edf34d2979f9fd93c7000e4b11a  skill-invocation-mode.ts
ba435703c81a510e6e3780268c60d1494f2cadb378af5204970ad38084014a92  user-instruction-config-loader.ts
e2a32a16372537e3dea0e800a2e5285b38df071d29bb0ca150395e4cc64db05a  user-instruction-plugin.ts
4da960324afb1856f55ed47dd1e03819f57fb2f60f40f10006cc4c6f59481b6c  user-instruction-service.ts
fee47db717fbf71018d3bc8a8eb4b0554e662e0eb3c87384fd01cbc3bc125988  runtime-commands.ts
af256afeb44dc1760776376bd6cb8bb776f1d1258d93603bdb2d6ddf13808e61  agent-skill.ts
0029449a6d3547dc0b2510662ab8d354a3a333e85e5640f58a838ffd81362760  definitions.ts
496b2da13487465dfe1064eacb496cfd557f0d2a47331891c0de9b0ed35c4912  tools/types.ts
f8f760f14f48bbd04bb3e8619a16d1cd663c660f0e19f9dfdd34cf9e6136499f  hub-client-contributions.ts
b2e6939f73fb53d71c57d83450f39e655d2eeedefd6476661063ffbd1aa27c97  slash-command-expansion.ts
5e5da5bd6ff8c46fc271caa6cbc1340e00c0af6b23211f374acc6bbb3727ae4e  apps/cli/vitest.config.ts
a114ee53f8e2ec5d754b66bb4676e65d3ccac26b554a5ffa7aafb2b89daac747  mps02 witness test
4720f85eb62bb9defb0495cd73b6feaca0cb7596a4b80878eab0d5b6c1fa0bfc  mps02.skill-invocation-mode.dfy
0ff207b8755a8e7a3ff5e38dcae97a2f06637e67b7dc82d11e3fe3047c8b994e  mps02.correspondence-harness.dfy
3fccf7799344c88202d70dac36d2529d55e18f73866adc4e8d51ad540d3ac082  mps02.formal-correspondence.ts
```


## 5. Executable witness results (REAL_PRODUCTION_SEAM / SYNTHETIC_REAL)

| Suite | Result |
| --- | --- |
| `mps02-skill-invocation-mode-and-discovery.test.ts` (new witness, P01–P08) | 19/19 pass (was 17 failed / 2 passed at entry HEAD) |
| `extensions/config/runtime-commands.test.ts` | pass (superseded assertion migrated) |
| `extensions/tools/definitions.test.ts` | pass (superseded assertion migrated) |
| `skill-trigger-evals01.swcm01.test.ts` | pass (migrated; pre-existing sort-order failure repaired as part of the deterministic discovery contract) |
| `guide-sufficiency-progressive-disclosure01.swcm03.test.ts` | pass (D1 assertion migrated) |
| `mps01-incumbent-skill-loading-invocation.characterization.test.ts` | pass (7 superseded assertion groups migrated) |
| `apps/cli` `src/runtime/prompt.test.ts` | 6 passed, exit 0 — host `buildUserInputMessage` / `shouldExpandSkillSlashCommands` route GREEN |
| `apps/vscode` `src/sdk/slash-command-expansion.test.ts` | 27 passed, exit 0 — extension receiving seam |

Helper-only results, zero-test successes and hash helpers are NOT counted as
qualification.

## 6. W4 — formal qualification (executed)

Model: `tools/formal-verification/verification/mps02.skill-invocation-mode.dfy`
Dafny **4.11.0** (`/run/current-system/sw/bin/dafny`).

| Command | Observed |
| --- | --- |
| `dafny verify --cores 1 tools/formal-verification/verification/mps02.skill-invocation-mode.dfy` | exit 0 — `Dafny program verifier finished with 18 verified, 0 errors` |
| `dafny audit tools/formal-verification/verification/mps02.skill-invocation-mode.dfy` | exit 0 — `Dafny auditor completed with 0 findings` |

No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, no bodyless
declaration. Toolchain note: this Dafny build has no `Std.Wrappers`, so
normalization returns a local `NormResult` datatype instead of `Option<Mode>`.

F01–F06 obligations (all verified): `F01_NormalizationConservation`,
`F01_DisabledDominates`, `F01_MalformedUnusable`, `F02_UserOnlyModelRefusal`,
`F02_RefusalNeverSubstitutesIdentity`, `F03_ExplicitUserReachability`,
`F03_UserOnlyExplicitReachabilityWitness` (non-vacuity),
`F03_ModelControlledOriginCannotReachUserBranch`,
`F03_OrdinaryReachableOnBothChannels`,
`F04_ModelAdmissionIsIndependentAndRequired`,
`F04_RefreshPreservesNormalizedMode`,
`F04_ModelCatalogFiltersWithoutSubstitution`,
`F05_CatalogCoincidesWithModelDecision`, `F06_SingleActivationPerOccurrence`,
`F06_FormerExplicitDispatchDoesNotConferModelAuthority`.

### Executed formal ↔ production correspondence

`~/.bun/bin/bun tools/formal-verification/verification/mps02.formal-correspondence.ts`:

```
"verify": { "exit": 0, "verifiedDeclarations": 18 }
"audit": { "exit": 0, "findings": 0 }
"population": { "rows": 64, "compared": 64, "invoke": 10, "refuse": 54 }
"mismatches": 0

## 7. Gates and baselines

| Check | Result |
| --- | --- |
| `~/.bun/bin/bun run verify:repository-hygiene` | PASS — `28813 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths` |
| `~/.bun/bin/bun run --cwd=sdk/packages/core typecheck` | exit 2 — **pre-existing repo-wide baseline** (73 TS errors at entry, none in this ACT's changed files). The two type errors this ACT introduced (`SkillsExecutorSkillMetadata.invocationMode`; `setup()` arity in the new witness) were found and fixed; a re-run filtered to the changed subject files reports zero hits. |
| Scoped Biome / `git diff --check` | NOT_EXECUTED in this ACT (see §8) |
| Feature-conservation / CQ registry gate | NOT_EXECUTED in this ACT (see §8) |

The incumbent baseline is conserved, not cleaned up: no unrelated typecheck or
lint remediation was performed.

## 8. Terminal disposition and reopen conditions

**D2 — MPS02_BOUNDED_PARTIAL_QUALIFICATION_GAP.**

Delivered and qualified:

- W0 custody, entry HEAD grounding, CLI Vitest prerequisite closure with a
  test-only config correction (before/after receipts);
- W0 REDs (17 failed / 2 passed at entry HEAD) → 19/19 GREEN witness;
- bounded production delta across the shared contract, both loaders, the model
  catalogue, the combined service, the hub snapshot executor, the CLI host
  prompt route and the extension slash-expansion route;
- migrated superseded incumbent assertions (MPS-01 witness, SW-CM01, SW-CM03,
  runtime-commands, definitions) with controls retained;
- Dafny model verified (18 verified, 0 errors), audited (0 findings);
- executed formal↔production correspondence: 64/64 rows, 0 mismatches;
- repository-hygiene PASS; affected receiving suites GREEN.

**Unqualified mandatory obligations (why D1 is NOT claimed):**

1. **Semantic mutants M01–M09 NOT_EXECUTED.** No pre-frozen independent oracles
   were run against mutated model/source spans, so no mutant kill receipts
   exist. The entry-HEAD RED (17 failed / 2 passed) demonstrates that the
   witness suite discriminates the production defects, but it is NOT the
   mandatory mutant roster.
2. **Scoped Biome / `git diff --check` receipts NOT_EXECUTED.**
3. **Feature-conservation and applicable formal/CQ source-gate receipts
   NOT_EXECUTED** (no `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts`
   run; no CQ registry gate run).
4. **Extension typecheck NOT_EXECUTED** as a separate receipt (only the core
   package typecheck baseline was captured).

**Scoped delta safety:** the landed repair is additive and fail-closed — a
malformed recognized invocation-mode value now THROWS rather than being coerced,
user-only skills are withheld from every model-facing projection and refused at
every model-facing entry, and the user-facing list is unchanged. `disabled`
still dominates. No authority grant, sandbox change or policy override was
introduced.

**Minimal reopen condition:** run the frozen M01–M09 mutant roster with
independent oracles (formal mutants by `dafny verify` non-zero exit at the named
lemma; production mutants by the witness suite failing), plus `git diff --check`,
scoped Biome and the dogfood feature-conservation gate on this exact subject;
then D1 may be claimed.

## 9. Evidence labels (no promotion)

- ARTIFACT=NOT_EXECUTED
- INSTALLED_EXTENSION=NOT_EXECUTED
- LIVE_MODEL_SELECTION=NOT_EXECUTED
- LIVE_DOGFOOD=NOT_EXECUTED

No live model adherence, inference economy, upstream installation or
descriptor efficacy claim is made. Descriptions' effect on autonomous model
selection is not established by this ACT.

"failures": []
"status": "PASS"
```

The runner executes the compiled Dafny model (`dafny translate js
--include-runtime` → bun) and compares all 64 rows (4 raw modes × 2 enabled ×
2 model-admissible × 2 channels × 2 origins) against the ACTUAL production
functions `parseSkillInvocationMode` and `isSkillModelAdmissible`. Finite
correspondence is not a universal proof of TypeScript or host behaviour.

