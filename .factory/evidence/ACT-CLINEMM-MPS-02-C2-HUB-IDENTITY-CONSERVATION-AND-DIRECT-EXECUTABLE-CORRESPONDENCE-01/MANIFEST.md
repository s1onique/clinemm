# ACT-CLINEMM-MPS-02-C2 — HUB IDENTITY CONSERVATION AND DIRECT EXECUTABLE CORRESPONDENCE

Date: 2026-12-27
Epic: MPS — portable skill-loading and invocation interoperability
Outcome: **D1 — MPS02_C2_HUB_IDENTITY_AND_DIRECT_CORRESPONDENCE_SOURCE_QUALIFIED**
FORMAL_MODEL_DELTA=NONE

Source-only handoff labels (unchanged):
`ARTIFACT=NOT_EXECUTED`, `INSTALLED_EXTENSION=NOT_EXECUTED`, `LIVE_MODEL_SELECTION=NOT_EXECUTED`, `LIVE_DOGFOOD=NOT_EXECUTED`.

---

## 1. Custody at entry (W0)

| Fact | Value |
| --- | --- |
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| HEAD | `1f2b0d604f2007e94565a4edf6ab05bd4f44a6ed` |
| Tree | `9121763c2d7cd1464c8618420fec3ebc65df186a` |
| Working tree at entry | clean; no operation markers, no stash, no extra worktree |
| Predecessor C1 commit | `7ed893c64…` is **not** an object/ancestor of this HEAD; C1 delivery reconfirmed by path-level SHA-256 byte identity for the 9 C1 subject files; C1 MANIFEST preserved untouched |

`FORMAL_MODEL_DELTA=NONE`: `tools/formal-verification/verification/mps02.skill-invocation-mode.dfy` is byte-identical to the C1 delivery:
`b54aa5906d5c7314b5cd7f03d3660836144ff7e0ce1896447a937b398fc22d72`.
Formal mutants were executed **only** in disposable copies and never edited the committed model.

## 2. W0 RED (entry subject, before any production change)

`mps02c2-hub-identity-conservation.test.ts` at the entry subject: **4 failed / 3 passed**.

- H1 — disabled ordinary exact `shared` + enabled ordinary `review.public:shared`, request `shared` → delivered `WRONG_SUFFIX_BODY`.
- H2 — enabled ordinary exact `shared` + user-only `review.private:shared` → refused as explicit-user-only.
- H3 — user-only `review.private:shared` + ordinary `review.public:shared` → user-only refusal instead of ambiguity.
- Disabled-only exact → reported not found.

Cause (already confirmed in the review): `createSnapshotSkillsExecutor` matched exact/id/name/suffix in ONE union, filtered disabled, then refused if any user-only candidate survived.

## 3. W1 bounded production repair

Only production file changed:
`sdk/packages/core/src/hub/server/hub-client-contributions.ts` (`createSnapshotSkillsExecutor`)
SHA-256 (final): `8208144f0e0a42b64dc41bfaf21fbd1c1589ff80a2e8eaf0c9aac28b024d9a40`

Semantics: exact canonical identity resolved first; bare/name suffix matches formed only when no exact match exists; admission evaluated AFTER resolution (disabled refusal, user-only refusal); ambiguity preserved over the complete matched set, offering only model-admissible ids sorted deterministically; not-found unchanged; explicit ordinary namespaced address unchanged; imports `isSkillModelAdmissible`.

No loader, combined service, CLI, extension, catalogue formatter or authorization-policy change.

GREEN: `mps02c2-hub-identity-conservation.test.ts` **7 passed / 7** (run on the final formatted subject).

## 4. W2 executable correspondence (no new model)

Formal side (Dafny 4.11.0, `/run/current-system/sw/bin/dafny`):
model verify exit 0 / **57 verified**; harness verify exit 0 / **8 verified**; `dafny audit` model exit 0 / **0 findings**, harness exit 0 / **0 findings**; `translate js --include-runtime` exit 0; compiled artifact executed under Bun exit 0 / **88 rows**.
`auditGate` requires BOTH a zero process exit AND zero findings (exercised by NC-A).

Harness `mps02.correspondence-harness.dfy` extended with the H1/H2 cases and `res=` from `Resolve`; final SHA-256 `9e9f0515f35c3186fb5a1f6079a6357c052b661e0e70fa91432e760a1e7f3cdb`.
Candidate roster = prior 9 + 2 new = **11 distinct semantic keys**. The 64-row panel is labelled `NORMALIZER/MODEL-ADMISSIBILITY (not full receiving dispatch)`; the snapshot transport substitution is `SYNTHETIC_REAL`, not LIVE.

Production side (`mps02c2.receiver-observations.produce.test.ts`): executes the same 11 candidate cases across both real routes — `combined` (`combineUserInstructionConfigServices` + `createSkillsTool`) and `hub` (`createHubClientContributionRuntime` → `service.createSkillsExecutor` → tool AND direct executor), plus reversed-order production-only controls — and the 2 modes × skill/workflow × `false/true` expansion rows through the real `service.resolveRuntimeSlashCommand`, plus 2 expansion controls, all under one exclusive export with a declared injective token→identity map.

### Final clean positive run (post-format, exact current subject)

`~/.bun/bin/bun tools/formal-verification/verification/mps02.formal-correspondence.ts` → exit 0, `status: PASS`, `mismatches: 0`, `failures: []`.

| Panel | Result |
| --- | --- |
| verify | model 57 / harness 8, both exit 0 |
| audit | model exit 0 findings 0; harness exit 0 findings 0 |
| harness compile | translate 0, execute 0, 88 rows |
| normalizer population | 64 rows, 64 compared (10 invoke / 54 refuse) — NORMALIZER/MODEL-ADMISSIBILITY scope |
| exporter | exit 0, fresh run token `mps02c2-79561-1798399241922-811a16513474`, 49 rows, sha256 `9e39aec702ce68de10cc5f504329aa595d12fa0c890080e4d579d27033181c20` |
| candidate | 11 model rows, 39 observed, 39 compared, 0 mismatches (combined 13 / hub 26; tool 26 / direct 13) |
| expansion | 8 model rows, 8 observed, 8 compared, 0 mismatches |
| expansion controls | 2 rows |
| budget | 5 model rows bound to the real `formatSkillsCatalogue` (798 name floor, 1107 described, flood 1678 names-only) |
| witness | exit 0 |

Comparator extracted to the pure module `mps02c2.compare.ts`; the runner imports it. Comparison input is compiled model output vs actually exported receiver observations only — no handwritten matching/admission re-derivation (`expectC1`) serves as production comparator input.

## 5. W3 mutation-first discrimination

### Production mutants — all killed (receipt: `w3-production-mutants-receipt.json`)

| ID | Mutation | Witness | Correspondence runner | Kill evidence |
| --- | --- | --- | --- | --- |
| HR01 | restore union exact+suffix, filter disabled before selection | exit 1, 3 failed | exit 1, `FAIL`, 66 failures | `H1_disabled_exact_with_ordinary_suffix\|hub\|direct`: refusal delivered body `review.public:shared` |
| HR02 | veto enabled ordinary exact when any user-only suffix exists | exit 1, 2 failed | exit 1, `FAIL`, 28 failures | `H2_ordinary_exact_with_user_only_suffix\|hub\|direct`: invoked body null != model-resolved `shared` |
| HR03a | filter model-ineligible candidates before ambiguity | exit 1, 1 failed | exit 1, `FAIL`, 26 failures | `R1_disabled_shadow_ambiguity\|hub\|direct`: resolution resolved != model ambiguous |
| HR03b | emit restricted candidate as offered choice | exit 1, 2 failed | exit 1, `FAIL`, 16 failures | `R1_all_restricted_collision\|hub\|direct`: offered `[review.hidden:shared,review.private:shared]` != model `[]` |
| HR04 | remove hub user-only false-mode expansion exception | exit 0 (witness does not cover expansion) | exit 1, `FAIL`, 3 failures | `expansion row user-only/skill/false: expanded false != model true` |
| HR05 | admit denied exact user-only body | exit 1, 2 failed | exit 1, `FAIL`, 18 failures | `R1_exact_native_user_only_with_plugin_ordinary\|hub\|direct`: refusal delivered body `shared` |

Every mutation landed exactly once, ran against the real hub snapshot receiving route and the real correspondence runner, and restored the original bytes with a verified SHA-256 match (`restoredShaMatches: true` for all six; hub subject SHA-256 `8208144f0e0a42b64dc41bfaf21fbd1c1589ff80a2e8eaf0c9aac28b024d9a40`).

### Formal mutants — all killed (receipt: `w3-formal-mutants-receipt.json`)

Baseline unmutated copy: `dafny verify` exit 0, “57 verified, 0 errors”.

| ID | Mutation (disposable copy of the model only) | Result |
| --- | --- | --- |
| FM-C2a | invert exact precedence in `Resolve` (suffix first) | exit 4, “56 verified, 1 error”; `FC1_2_OfferedChoicesAreAdmissibleAndOriginal` assertion fails (line 505) |
| FM-C2b | allow fallback after a selected refusal in `DecideModelAt` | exit 4, “53 verified, 5 errors”; `FC1_1_DeniedSelectionIsTerminal`, `FC1_1_AmbiguityNeverBecomesInvocation`, `FC1_1_AdmittedSelectionIsReachable` postconditions fail |
| FM-C2c | offer a restricted ambiguity candidate (skip admissible filter) | exit 4, “54 verified, 3 errors”; `FC1_2_Witness_MixedAmbiguityOffersOnlyOrdinary`, `FC1_2_Witness_AllRestrictedCollisionOffersNothing`, `FC1_2_OfferedChoicesAreAdmissibleAndOriginal` fail |

Honest disclosure: a first attempt verified only the *harness* copy (8 verified declarations) and did NOT discriminate these mutants, because the harness proves nothing; the kill is established only when `dafny verify` runs on the mutated **model**, where the FC1 invariants live. `dafny audit` on each mutant exited 0 with no findings. The committed model was never modified (`restoredShaMatches: true`).

### Negative controls

- `mps02c2.negative-controls.ts` (NC-A) — **12/12 PASS**: the audit gate rejects non-zero exit with a clean summary AND zero exit with findings AND a missing findings count; the verify gate rejects non-zero exit and a missing clean count; the generic exit gate rejects non-zero compile / execute / production-exporter exits; a null process result is rejected.
- `mps02c2.comparator-controls.ts` (NC-B) — exit 0, **15/15 PASS**: baseline 0 failures; missing / duplicate / foreign / malformed / mixed-run rows rejected; changed declared input rejected; changed body identity on a hub receiving row and a restricted offered choice reported as candidate **mismatches**; duplicate offered choice rejected; changed expansion count and changed expansion decision reported as expansion **mismatches**; empty candidate and empty expansion panels rejected; duplicate body markers reported as a mismatch.

## 6. W4 exact-current gates

| Gate | Command (cwd) | Result |
| --- | --- | --- |
| C2 witness | `bun run test:unit src/extensions/tools/__tests__/mps02c2-hub-identity-conservation.test.ts` (sdk/packages/core) | exit 0 — **7 passed / 7** |
| C1 witness (incl. H1–H3) | `bun run test:unit src/extensions/tools/__tests__/mps02c1-identity-hub-disclosure-and-catalogue.test.ts` | exit 0 — **12 passed / 12** |
| MPS-02 witness | `bun run test:unit src/extensions/tools/__tests__/mps02-skill-invocation-mode-and-discovery.test.ts` | exit 0 — **19 passed / 19** |
| MPS-01 witness | `bun run test:unit src/extensions/tools/__tests__/mps01-incumbent-skill-loading-invocation.characterization.test.ts` | exit 0 — **15 passed / 15** |
| hub user-instruction rules + runtime commands + user-instruction config loader + frontmatter toggle | `bun run test:unit src/hub/server/hub-user-instruction-rules.test.ts src/extensions/config/runtime-commands.test.ts src/extensions/config/user-instruction-config-loader.test.ts src/extensions/config/skill-frontmatter-toggle.test.ts` | exit 0 — **32 passed / 32** (4 files) |
| SW-CM01 / SW-CM03 | `bun run test:unit src/extensions/tools/__tests__/guide-sufficiency-progressive-disclosure01.swcm03.test.ts src/extensions/tools/__tests__/skill-trigger-evals01.swcm01.test.ts` | exit 0 — **46 passed / 46** (2 files) |
| core typecheck | `bun run typecheck` (sdk/packages/core) | exit 2 — pre-existing diagnostics in unrelated files; **zero diagnostics in any C2-touched file** (the complete emitted list was inspected) |
| extension typecheck | `bun x tsc --project tsconfig.c2-4-d-hub.json --noEmit` (apps/vscode) | exit 2 — 1 diagnostic, unrelated and pre-existing: `src/sdk/__tests__/hub-runtime-host.provenance-epoch.c24-d3.test.ts(217,35) TS2307`. It differs from the frozen baseline entry (`src/sdk/task-state-shadow.ts(169) TS2304`), i.e. that baseline file is stale at this HEAD (reported, not repaired — out of scope). The `check-types:c2-4-d-hub` wrapper could not run: its child spawns `bunx`, which is not resolvable in this sandbox PATH. |
| scoped Biome | `bun x --bun @biomejs/biome check --diagnostic-level=error <8 touched files>` | formatting and import order applied with `--write`; residual findings are warnings/infos only (non-blocking at `--diagnostic-level=error`) |
| `git diff --check` | (repo root) | exit 0 — no whitespace faults |
| dogfood feature conservation | `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | exit 0 — 10 runtime capability switches inventoried, every one enabled in dogfood or explicitly justified |

Canonical formal/CQ registry: MPS-02-C2 introduces **no** new runtime capability switch and **no** new formal model (`FORMAL_MODEL_DELTA=NONE`), so no new canonical CQ enrollment receipt is claimed; the applicable formal qualification is the freshly executed model/harness verify + audit + compile/run recorded in §4.

## 7. Subject hashes (exact current, post-format)

| Path | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/mps02.skill-invocation-mode.dfy` (unchanged) | `b54aa5906d5c7314b5cd7f03d3660836144ff7e0ce1896447a937b398fc22d72` |
| `tools/formal-verification/verification/mps02.correspondence-harness.dfy` | `9e9f0515f35c3186fb5a1f6079a6357c052b661e0e70fa91432e760a1e7f3cdb` |
| `tools/formal-verification/verification/mps02.formal-correspondence.ts` | `5fa5d61b42d5c683e86296f90888c0fc5c1f0d099e01e959ec73ca7a48dcfde2` |
| `tools/formal-verification/verification/mps02c2.compare.ts` | `14d140352730498be3131fc8c2a2b4e695773801090bc6fa3c5a7caaead19bc1` |
| `tools/formal-verification/verification/mps02c2.gate.ts` | `08579106a4e329b36994f84de2258a0f0c15a61ac0a94f9d4e56b1a957261204` |
| `tools/formal-verification/verification/mps02c2.negative-controls.ts` | `f9f9c165985a573bb9a58282db9b242ce6cce34eecf246f4188274a51373aaf3` |
| `tools/formal-verification/verification/mps02c2.comparator-controls.ts` | `a2909bc52419c04126a3ea7025e8c0aa2d6a4a6797965da894b4afef761d7f1a` |
| `sdk/packages/core/src/hub/server/hub-client-contributions.ts` (**only production change**) | `8208144f0e0a42b64dc41bfaf21fbd1c1589ff80a2e8eaf0c9aac28b024d9a40` |
| `sdk/packages/core/src/extensions/tools/__tests__/mps02c2-hub-identity-conservation.test.ts` | `1706df3084de30f90171fbae95aaa5ee9a8b848b42b758708481b921a066d70b` |
| `sdk/packages/core/src/extensions/tools/__tests__/mps02c2.receiver-observations.produce.test.ts` | `5533bb1f28b8f58e86ca135b63fbb35efe0eb2e2a76aed6656a9a60a7e582a5f` |
| `sdk/packages/core/src/extensions/config/skill-invocation-mode.ts` (unchanged) | `3b97ff03f6720693fe46f5e1edc0dc43b6f22edf34d2979f9fd93c7000e4b11a` |
| `sdk/packages/core/src/extensions/tools/definitions.ts` (unchanged) | `bf1c29ceb22118b5d3b49e91ca9a7349b2da8f09408b1b5d91c7d443538135b4` |
| `sdk/packages/core/src/extensions/config/user-instruction-service.ts` (unchanged) | `1a544167ce09a37b64eab57673cb46db1e6d53a3796e52ecdefd3540d69381ca` |
| `sdk/packages/core/src/extensions/config/user-instruction-plugin.ts` (unchanged) | `f9e1c71b36891a36d7e574a09adc95256996db3e608e8784443a4d052d5de244` |
| `sdk/packages/core/src/extensions/tools/types.ts` (unchanged) | `9041570f7f3a082a1dbaa72b46764436bf461e617ae0596e7e08078e4acbc749` |

## 8. Evidence artifacts in this directory

- `MANIFEST.md` — this file.
- `w3-production-mutants-receipt.json` — HR01, HR02, HR03a, HR03b, HR04, HR05 (landed count, mutant SHA-256, witness and runner outcomes, restore check).
- `w3-formal-mutants-receipt.json` — baseline plus FM-C2a/b/c (verify exit, Dafny error lines, audit exit, restore check).

## 9. Limitations and honest classification

- Snapshot transport substitution is `SYNTHETIC_REAL`: only the upstream `HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY` response is fabricated; the real proxy, snapshot resolver, executor, tool adapter and slash-command resolver are executed.
- The 64-row population is `NORMALIZER/MODEL-ADMISSIBILITY`, not full receiving dispatch.
- The mutation campaign is bounded to the C2 invariants (HR01–HR05, FM-C2a–c); C1's M01–M09 / CM1–CM4 / FM01–FM09 records remain inherited evidence on unchanged subjects.
- The extension typecheck baseline file is stale at this HEAD (unrelated, pre-existing); it is reported, not repaired (out of scope).
- Dispatch format: two temporary mutation drivers were created inside the repository, used, and deleted before commit; their receipts are retained as the two JSON artifacts above.
- No artifact build, VSIX, installation, launch, live model selection or dogfood was executed.
