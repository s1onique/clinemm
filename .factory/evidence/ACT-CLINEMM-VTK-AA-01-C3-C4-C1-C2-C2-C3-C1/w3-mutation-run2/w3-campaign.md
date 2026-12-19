# W3 — isolated producer campaign `c3c4run2` and scoped canonical replay

Qualification subject: `a79237825a9a636580e60af5d1f601365625f64c` / `15c570eae5be93f21717ff9fc9c9adca8f39f93b`.
Run id: `c3c4run2` (fresh, distinct from the earlier masked run `c3c4run1`).
Selected variants: `PM-M06,PM-M06-ADMISSION,PM-M06-ABA` (family M06).

## Binding (from `production-mutants-detail.txt`)

- `AA01C3C4_PM_GATE=tools/formal-verification/verification/aa01c3c4.production-mutants.ts`
  sha256 `9dcadb2e1b1750cc6673691274304a06cf52a56d99951906e5e08b5e33ba61ea`
- `AA01C3C4_PM_ROSTER_SHA256=492af46b8322c3b27d781aabe7fe0af73216789b06394ff8c983181f3ff4ae9e`
- `AA01C3C4_PM_MODEL_SHA256=31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`
- Suite config for every phase: `apps/vscode/vitest.config.aa01-agents-source.ts`
  sha256 `d14e7b0e91ce1b9e6f7cdc47c739e1f9134e980598cac14daee6485df63d25ba`
- entry: `sdk/packages/agents/src/index.ts` (sha `4e96b3a1...`)
- baseline/restore runtime: `sdk/packages/agents/src/agent-runtime.ts`
  sha `d8597bd9a74e1de97a7346b2b4c9fa89b8d05feb269a8dc33f7a69a4fa17476f` (frozen original)
- `PM-M06-ADMISSION` mutant runtime sha `8dde0c304779fad7aeee3c39d77b303c9d4923a6fd99a0f16ba386b7b6d17bd5`
  (independently recomputed mutant digest)
- `PM-M06-ABA` mutates the coordinator generation comparison; `SOURCE_CONSERVED` rows after restore:
  coordinator `40c2170714a8f22a62cac191f46c1699a4daf8edf5971f7f6b233fc8fffca845`,
  agent-runtime `d8597bd9...`, SdkController `802d859517f481cdabb58f68dda3d5d35d370fae206d255bb9b23d2665c4acae`.
- Declared deep-import exception observed only as `sdk/packages/agents/dist/internal-w-trace.js`
  sha `329907ef154647336df5809b8e8c0b8f4f2b5fd3d77ee069ee300b09c8fc3d21` (existing scoped exception).
- Owned detached worktree `.worktrees/aa01c3c4-pm-c3c4run2` removed after the run; the
  authoritative checkout and its built `dist` were not mutated.

## Results (3/3 KILLED)

| Variant | Verdict | Designated case | Named token |
| --- | --- | --- | --- |
| PM-M06 | KILLED | R11-P5f | `RP06_BASE_AUTO_OWNER_INVALIDATED_ADMISSION` (expected 1 to be 0) |
| PM-M06-ADMISSION | KILLED | R11-P5a | `RP06_LATE_REVOKE_STALE_ADMISSION` (expected 1 to be 0) |
| PM-M06-ABA | KILLED | R11-P5d | `RP06_ABA_STALE_ADMISSION` (expected 1 to be 0) |

- Baseline: `act-clinemm-vtk-aa-01-c3-c4-c1-c2-c2-c3.r11p5-residual.host.test.ts` exit 0,
  failed 0, skipped 0, PASS.
- Restoration: same suite exit 0, failed 0, skipped 0, PASS.
- Receipt: `production-mutants-receipt.txt`
  (`AA01C3C4_PRODUCTION_MUTANTS_KILLED=3/3`, `AA01C3C4_PRODUCTION_MUTATION_LAYER=PASS`,
  `AA01C3C4_PRODUCTION_DETAIL_SHA256=21434a34ec0fef642c4cbfb3fa082dfd5e1b5bdc7095a1a8ac02905ca70f19c4`).
- Console log: `../gates/producer-console-run2.log`.

## Masking note (honest scope of PM-M06)

The earlier run `c3c4run1` (kept conserved under
`../w3-mutation-run1-masked-predecessor-subject/`) ran on the W2 subject `7d5ee183/bea0962d` and
found `PM-M06` NOT_KILLED on the historic `R11-P4b` case: under the source-bound composition the
composed admission guard (owner/epoch generation comparison + synchronous `admissionRevalidation`
consumption) subsumes that pre-admission branch, so removing only the earlier branch does not
re-admit. The historic `PM-M06` kill against `R11-P4b` was obtained against a stale prebuilt
`sdk/packages/agents/dist`, not against current runtime source. Resolution: same PM-M06 bytes
re-designated to the composed-guard witness `R11-P5f`, and two genuinely distinct source
transformations registered (`PM-M06-ADMISSION` in `agent-runtime.ts` synchronous consumption;
`PM-M06-ABA` in `sdk-interaction-coordinator.ts` generation equality).

## Scoped canonical replay

`replay-scoped-subset.ts` invoked the REAL `validateAa01GateReceipt` /
production-detail validator with independently supplied subject, run id and selected set
(`AA01_EXPECTED_SUBJECT_HEAD/TREE`, `AA01_EXPECTED_RUN_ID=c3c4run2`,
`AA01_EXPECTED_VARIANT_IDS=PM-M06,PM-M06-ADMISSION,PM-M06-ABA`). Result
(`scoped-replay-result.txt`):

```
DETAIL_RUN_ID_MATCH=true
DETAIL_VARIANT_IDS_MATCH=true
REPLAY_SCOPED_SUBSET_ACCEPTED=3b8b4614920f9f6694a9d69ba45fb7cbba1f1ecd39009442c5cd5ab21fda4504
FULL_AA_REQUIRED_COVERAGE_GUARD=AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY
```

Gate regression suite `tools/formal-verification/gate/vtk-qualify.test.ts` (`bun test`):
125 pass / 0 fail (see `../gates/gate-suite.log`, and re-run after the map commit in
`../gates/gate-suite-after-map.log`).
