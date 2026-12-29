# W4 — qualification, gates, exact-subject commit and seal (ALM-02)

Date: 2026-12-30.

* ENTRY_HEAD: `a8e2032c7e1d8456515883d69c6ba7bf7d37b461`
* Final source subject: `cbd4785427ab9b8a0bd3f8ade503253068ea9ecf`
  (tree `c562a6d7ed4b92962c26a3af8ab4bb257835b760`)

## ACT commits (all with normal hooks; gitleaks clean)

| Commit | Content |
| --- | --- |
| `f660ca702` | W1 bounded implementation: persistent global Learn preference |
| `0c1c0d613` | W1c: LEARN_OVERRIDE import; host-level binding/revocation witness |
| `e3818fcd0` | W1 persistence round-trip witness (real ClineFileStorage + updateSettings) |
| `098c044b6` | W2 panel (12 rows) |
| `829a1a851` | W2 remaining rows (P03, N02/N04/N08/N09, F02/F04) |
| `b4dce34e9` | W3a/b successor contract + harness (50/19 verified, 0 audit findings, 12/12 mutants) |
| `060a53058` | W3c correspondence oracle, comparator runner, frozen manifest |
| `18c64c95f` | style: F01 keys into constants + root-biome format of the runner |
| `cbd478542` | fix: panel fixture tool typed as AgentTool; UpdateSettingsRequest.create in the global Learn toggle |

## Gates on the final subject `cbd478542`

| Gate | Result | Observation |
| --- | --- | --- |
| Focused ALM-02 tests (`alm02.w1.global-learn`, `w1.host-binding`, `w1.persistence`, `w2.panel`) | 4 files, **30 tests passed** | `cmd_my9apo9f7e5sfik9` |
| Incumbent ALM C1/C2/C3 (`alm01c1.w2.learn-admission`, `w2.receiving`, `w4.paired-panel`, `alm01c2.w2.consent.red`, `w3.correspondence`) | 5 files, **73 tests passed** | `cmd_my9aqebhb9p5lkms` |
| `bun run --cwd apps/vscode check-types` (protos → tsc → compat → webview) | **exit 0** | `cmd_my9anwab8g10kc7o` |
| `bun run verify:repository-hygiene` | **PASS** (30545 tracked paths) | `cmd_my9apo9fz7k62a7p` |
| W3c correspondence campaign | **GREEN** exact_match; 17 oracle keys; 13/13 controls; ablation necessity | `cmd_my9aoaap7vy5j37e` |
| `bun run --cwd apps/vscode lint` (biome lint apps/vscode + proto lint) | exit 1 — **7 biome errors, all in gitignored `tmp/` scratch** (see note) | `cmd_my9aguty4m6oj3kj` |
| proto lint (`lint:proto`) | exit 0 with **baseline** field-naming findings only (see note) | `cmd_my9afj1r82g5vm1n` |
| root biome check on the tools runner | clean | `cmd_my9aj3tjy27jw8ng` |

### Baseline attribution (no ACT widening)

* **biome**: the 7 errors are in `apps/vscode/.factory/tmp/aar01c1-*.ts` and
  `apps/vscode/tmp/c5-*.ts` — gitignored scratch (`git check-ignore`: `.gitignore:5
  tmp`, job `cmd_my9ah4jnbpyrgdzz`), not ACT-owned and not committed. Every
  ACT-owned file in the commit closure passed `lint-staged` biome check on
  commit and the scoped checks; zero owned diagnostics.
* **proto lint**: the 12 findings are `state.proto` lines 699–721 on PRE-EXISTING
  fields (`proposalId`, `taskId`, `ownerId`, `repositoryLabel`, `expectedEpoch`,
  `consentState`, `admitsExecution`, `admitsResourceAccess`), verified present at
  ENTRY_HEAD `a8e2032c7` (`git show a8e2032c7:...state.proto` grep, job
  `cmd_my9agdw44ww6gwfu`). This ACT's two added fields
  (`clinemm_approval_learning_enabled = 197` in `Settings`, `= 55` in
  `UpdateSettingsRequest`) are lower_snake_case and were NOT flagged. This ACT
  does not fix the separately reported C2 field-naming defect and does not
  claim packaging readiness.
* **`@cline/core` dist stale declarations**: `host_mode_all_argv_projection_indeterminate`
  existed in core source (`command-policy-types.ts:120`) but not in the gitignored
  `sdk/packages/core/dist/index.d.ts` (grep count 0), producing a baseline TS2678 in
  the unrelated `darwin-seatbelt-yolo-approval-friction-recon01.c1-inventory.test.ts`.
  Rebuilt `@cline/core` (`bun --production -F @cline/core build`, job
  `cmd_my9alml7yqlxvj5q`, 6.4s) per the ACT contract; no tracked source changed
  (`dist/` is gitignored).

### check-types repair trace (honest)

* First run failed (exit 2) on 3 errors: two in ACT-owned `alm02.w2.panel.test.ts`
  (fixture tool typed as `{execute}` not full `AgentTool`; 3-arg `setOverride`) and
  the baseline darwin TS2678 above — job `cmd_my9ajmuuo6zirm45`.
* Second run failed (exit 2) on one webview error: `SessionAutoApprovalToggle.tsx`
  passed a bare `{clinemmApprovalLearningEnabled}` object; `metadata` is required on
  `UpdateSettingsRequest` — job `cmd_my9alti6h94dgzv1`.
* Repaired with the incumbent patterns (full `AgentTool` typing; 2-arg `setOverride`;
  `UpdateSettingsRequest.create({...})` as in FeatureSettingsSection/RemoteConfigToggle),
  then **exit 0** (`cmd_my9anwab8g10kc7o`).

## Seal

The evidence root is committed as an evidence-only commit on top of the source
subject; `SHA256SUMS` (in the evidence root, non-self-referential) is verified
against BOTH the worktree (`sha256sum -c`) and the committed Git blobs
(`git show HEAD:<path> | sha256sum`). The evidence-only commit changes no bound
source file, so the qualified source subject stays `cbd478542`.
