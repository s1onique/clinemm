# ACT-CLINEMM-MPS-02-C1-IDENTITY-AND-HUB-INVOCATION-REPAIR-AND-EXACT-QUALIFICATION-CLOSURE-01

Bounded C1 repair of the four defects reproduced at the MPS-02 predecessor subject
(`0ef43ea0516991e70fdc306496116600e0a7f10c`), plus renewed exact-current
qualification (Dafny model extension, executable correspondence, mutation roster,
gates).

**Terminal disposition: D1 — `MPS02_C1_IDENTITY_AND_HUB_REPAIR_AND_EXACT_QUALIFICATION_CLOSED`.**
Source-qualified closure only — NOT installation, release or live qualification.

Status labels: `REAL_PRODUCTION_SEAM` — observed through actual production
functions/routes. `SYNTHETIC_REAL` — inert fabricated fixtures driven through real
paths (a fake `requestCapability` callback stands for upstream wire data).
`STRUCTURAL` — source inspection. `NOT_EXECUTED` — not performed.

## 1. Custody (W0)

| Fact | Value |
| --- | --- |
| REPO_ROOT | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| BRANCH | `main` |
| ENTRY_HEAD | `915c703163a6afcd8f0c9dd4a4c509d76da51123` |
| ENTRY_TREE | `d168fea0fb54a2926d555216665c9fabfbb62729` |
| Entry status | clean tracked tree (0 porcelain entries), no git operation in progress |
| Protected stashes | 2, untouched; 15 historical prunable worktrees untouched |
| Toolchain | bun 1.4.4 (`~/.bun/bin/bun`, not on PATH), Dafny 4.11.0 (`/run/current-system/sw/bin/dafny`), node absent |
| Predecessor | MPS-02 `0ef43ea05` is an ancestor of ENTRY_HEAD (real ancestry, not a cherry-pick) |

## 2. W0 — four current REDs (reproduced before any production change)

Witness (new, test-only):
`sdk/packages/core/src/extensions/tools/__tests__/mps02c1-identity-hub-disclosure-and-catalogue.test.ts`

Command: `cd sdk/packages/core && ~/.bun/bin/bun run test:unit src/extensions/tools/__tests__/mps02c1-identity-hub-disclosure-and-catalogue.test.ts`
Result at ENTRY_HEAD: **12 tests — 7 failed / 5 passed, exit 1**.

| ID | Executed observation (RED, incumbent subject) | Expected |
| --- | --- | --- |
| C1-R1 | combined service, `{skill:"shared"}` returned `<command-name>shared</command-name> … MPS02C1_BODY_ORDINARY_PLUGIN` | terminal refusal, no substitution |
| C1-R1 (reversed) | same substitution with `[plugin, native]` order | same refusal |
| C1-R2 | `resolveRuntimeSlashCommand("/review-user-only ARG_MARKER", {expandSkillCommands:false})` → `/review-user-only ARG_MARKER` | expanded marker + args, exactly once |
| C1-R3 | `Skill "shared" is ambiguous. Use one of: review.private:shared, review.public:shared` | restricted id withheld |
| C1-R3 (all-restricted) | `… Use one of: review.hidden:shared, review.private:shared` | no restricted identity |
| C1-R4 | described catalogue render **1622** chars | `<= 1200` |
| C1-R4 (floor > budget) | first 8 entries got descriptions | names only |

Passing controls at ENTRY_HEAD (5): name-only floor exactly **798**; exact-budget
admission; overflow omits the description not the address; disabled /
description-less projection; hub disabled command unavailable.

## 3. W1/W2 — production delta (five spans, each mapped to R1–R4)

| Path | Change |
| --- | --- |
| `sdk/packages/core/src/extensions/tools/types.ts` | `SkillsExecutorWithMetadata.resolutionSkills` — INTERNAL resolution candidate view (complete set, incl. user-only). Documented as never a catalogue/suggestion/body; only `configuredSkills` feeds `formatSkillsCatalogue`. |
| `…/config/user-instruction-plugin.ts` | executor exposes `resolutionSkills`; R3 ambiguity emits only model-admissible choices (`describeModelChoices`); the all-disabled branch no longer names candidates |
| `…/config/user-instruction-service.ts` | combined executor resolves precedence/ambiguity over the complete candidate view, THEN evaluates admission; offered ambiguity choices are admissible only; `configuredSkills` still withholds user-only; exposes `resolutionSkills` |
| `…/hub/server/hub-client-contributions.ts` | snapshot executor exposes `resolutionSkills`; proxy slash resolver expands a user-only command when `expandSkillCommands === false` (mirrors the incumbent native route) |
| `…/tools/definitions.ts` | `formatSkillsCatalogue` reserves the addressable name floor + `", "` separators FIRST, then spends only the remainder on descriptions (soft name floor when names alone exceed 1200) |

**R3 no-leak of the internal view:** `executor.configuredSkills` is the only input
to `formatSkillsCatalogue` (definitions.ts:1469); `resolutionSkills` is consumed
solely by the composing executor's `resolveEntries`. The R1/R3 witness asserts the
catalogue, suggestion and ambiguity text contain no restricted id, description or
body.

### Subject hashes (SHA-256)

```
f9e1c71b36891a36d7e574a09adc95256996db3e608e8784443a4d052d5de244  user-instruction-plugin.ts
1a544167ce09a37b64eab57673cb46db1e6d53a3796e52ecdefd3540d69381ca  user-instruction-service.ts
bf1c29ceb22118b5d3b49e91ca9a7349b2da8f09408b1b5d91c7d443538135b4  definitions.ts
9041570f7f3a082a1dbaa72b46764436bf461e617ae0596e7e08078c4acbc749  tools/types.ts
5e40542b32d68f4fb988a35fefe01f80c6cbde681d17736fca8106f55da9b282  hub-client-contributions.ts
87865977bc032c51153f6e4f13e97bf19eb9106fdf625a29e98b79870ae73e1d  mps02c1 witness test
b54aa5906d5c7314b5cd7f03d3660836144ff7e0ce1896447a937b398fc22d72  mps02.skill-invocation-mode.dfy
2dd574559d0ada6be5970d7507bee8c96b0bfc17b9937bfe44f0fcac707df3c4  mps02.correspondence-harness.dfy
99ab04b3b3af1ea8a544bbb8a26ecf6fe759bca793c53b0c44f28af243fb7fe9  mps02.formal-correspondence.ts
```

## 4. W1/W2 — RED → GREEN (final subject)

`mps02c1-identity-hub-disclosure-and-catalogue.test.ts` **12/12 pass, exit 0**
(was 7 failed / 5 passed). Causal discriminator: the C1-R1/R2 cases fail when the
identity-filter timing is restored and when the hub user-only expansion exception is
removed — executed as mutants M07/CM1 and CM2 (§6).

### Conserved incumbent suites (executed on the final subject)

| Suite | Result |
| --- | --- |
| `mps02-skill-invocation-mode-and-discovery.test.ts` (P01–P08) | 19/19 pass |
| `extensions/config/runtime-commands.test.ts` | 10/10 |
| `extensions/tools/definitions.test.ts` | 87/87 |
| `hub/server/hub-user-instruction-rules.test.ts` | 1/1 |
| `skill-trigger-evals01.swcm01.test.ts` | 23/23 |
| `guide-sufficiency-progressive-disclosure01.swcm03.test.ts` | 23/23 |
| `mps01-incumbent-skill-loading-invocation.characterization.test.ts` | 15/15 |
| `extensions/config/user-instruction-config-loader.test.ts` | 14/14 |
| `extensions/config/skill-frontmatter-toggle.test.ts` | 7/7 |
| `apps/cli` `src/runtime/prompt.test.ts` | 6/6, exit 0 (host receiving) |
| `apps/vscode` `src/sdk/slash-command-expansion.test.ts` | 27/27, exit 0 (extension receiving) |

## 5. W3 — formal model extension, verification, audit, executed correspondence

`tools/formal-verification/verification/mps02.skill-invocation-mode.dfy` extended
(not replaced): FC1-1 resolution-before-eligibility over competing candidates
(`Candidate`, `ExactMatch`, `SuffixMatch`, `Resolve`, `DecideModelAt`), FC1-2
projection separation (`AdmissibleCandidates`, `OfferedChoices`,
`FC1_2_OfferedChoicesAreAdmissibleAndOriginal`, `FC1_2_RestrictedCandidateIsNeverOffered`),
FC1-3 host-route expansion policy (`CommandKind`, `ExpandAtHostEntry`,
`ExpansionCount`), FC1-4 abstract character budget (`BudgetItem`, `NameFloor`,
`DescriptionSpend`, `RenderedLength`). F01–F06 unchanged and still required.

| Command | Observed |
| --- | --- |
| `dafny verify --cores 1 …/mps02.skill-invocation-mode.dfy` | exit 0 — **57 verified, 0 errors** (was 18) |
| `dafny audit …/mps02.skill-invocation-mode.dfy` | exit 0 — **0 findings** |
| `dafny verify --cores 1 …/mps02.correspondence-harness.dfy` | exit 0 — 8 verified, 0 errors |

No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, no bodyless
declaration. Positive non-vacuity witnesses included (e.g.
`FC1_1_Witness_ExactDenialIsTerminalAndFilteringRedirects` asserts BOTH the
terminal refusal and the filtered-redirect outcome; `FC1_4_Witness_TwoEntryBudget`).

### Executed formal ↔ production correspondence

Command: `~/.bun/bin/bun tools/formal-verification/verification/mps02.formal-correspondence.ts`
Result: **`"status": "PASS"`, `mismatches: 0`, `failures: []`**, exit 0.

- verify exit 0 / 57 declarations; audit exit 0 / 0 findings (exit status checked,
  not only the summary text);
- ORIGINAL 64-row normalizer/model-admissibility population compared 64/64
  (invoke 10 / refuse 54) — labelled **normalizer/model-admissibility scope**;
- NEW C1 candidate roster: 9 unique case IDs, each asserting candidate identities,
  request, decision identity and offered choices against an independent oracle
  derived from the contract using the REAL production predicates
  (`parseSkillInvocationMode`, `isSkillModelAdmissible`);
- NEW expansion roster: 8 rows (mode × kind × `expandSkillCommands`), unique keys,
  decision + cardinality;
- NEW budget rows bound to the ACTUAL production renderer: model name floor 798 ==
  `formatSkillsCatalogue` name-only length; model rendered 1107 == actual described
  render (≤ 1200); flood floor 1678 == actual, names-only; all 20 addresses present
  exactly once.

The runner executes the COMPILED model (`dafny translate js --include-runtime` →
bun); no handwritten surrogate decision for the model rows.

## 6. W4 — mutation roster (executed at the final subject)

Disposable runner (temp, deleted before commit) applied one mutation at a time to a
production span (restoring exact bytes; SHA verified) or to a COPY of the model in a
temp dir. Each mutant landed exactly once.

| ID | Mutant | Route | Killed by |
| --- | --- | --- | --- |
| M01 | `parseSkillInvocationMode` → ordinary | `skill-invocation-mode.ts` | mps02 witness (4 tests) |
| M02 | malformed coerced to ordinary | `skill-invocation-mode.ts` | mps02 witness (4 tests) |
| M03 | disabled refusal omitted | `user-instruction-plugin.ts` | mps02 P02 |
| M04 | model call admitted for user-only | `user-instruction-plugin.ts` | mps02 P02/P04/P08 |
| M05 | model receiving seam trusts caller | `hub-client-contributions.ts` | C1 witness R2 |
| M06 | explicit user-only denied (reject-all) | `runtime-commands.ts` | mps02 P03 |
| M07 | stale eligibility over the model projection | `user-instruction-service.ts` | C1 witness R1 |
| M08 | restricted ambiguity choice disclosed | `user-instruction-plugin.ts` | C1 witness R3 |
| M09 | double expansion | `runtime-commands.ts` | mps02 P03 |
| CM1 | user-only identity discarded before aggregation | `user-instruction-service.ts` | C1 witness R1 |
| CM2 | hub pass-through ignores user-only mode | `hub-client-contributions.ts` | C1 witness R2 |
| CM3 | filter before resolution | `user-instruction-plugin.ts` | C1 witness R1+R3 |
| CM4 | greedy description budget without reserving names | `definitions.ts` | C1 witness R4 |
| FM01–FM09 | formal semantic mutants (normalization, disabled, catalogue, origin, reject-all, stale eligibility, disclosure, double emission) | `dafny verify` on a temp copy | exit 4 at the named obligation |

13 production + 9 formal mutants, **all killed**. CM3's first form was ineffective
(filtered only the exact lookup) and survived; it was corrected to a true
filter-before-resolution mutant and then killed — recorded honestly.

## 7. W5 — gates (exact current subject)

| Gate | Result |
| --- | --- |
| `git diff --check` | exit 0 (no whitespace errors) |
| `bun run verify:repository-hygiene` | PASS — 28827 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths |
| `bun run --cwd=sdk/packages/core typecheck` | exit 2 — **69 pre-existing diagnostics**, **0 ACT-owned** (0 hits in the five changed source files and the new witness) |
| `bunx tsc --noEmit --project tsconfig.json` (apps/vscode) | exit 0 |
| `bunx biome lint --diagnostic-level=error` (6 changed source/test files) | exit 0 — no error-level findings (warnings/infos are pre-existing repo baseline) |
| `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | OK — 10 capability switches inventoried, all enabled or justified |

The core typecheck baseline is conserved, not cleaned up; no unrelated diagnostic
remediation was performed.

## 8. Evidence labels (no promotion)

- ARTIFACT=NOT_EXECUTED
- INSTALLED_EXTENSION=NOT_EXECUTED
- LIVE_MODEL_SELECTION=NOT_EXECUTED
- LIVE_DOGFOOD=NOT_EXECUTED

No claim is made about live model adherence, descriptor efficacy in a live session,
inference economy, upstream installation or release. The hub R2 evidence is
SYNTHETIC_REAL: the `requestCapability` callback stands for upstream wire data; the
resolver, receiving proxy and model executor are REAL production code. Finite
correspondence is not a universal proof of TypeScript or host behaviour.
