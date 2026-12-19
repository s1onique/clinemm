# W1 — shared-suite @cline/agents source binding (one bounded integration correction)

## Conflict reproduced at the actual producer selection boundary

Predecessor source selected the same P09 witness suite for `PM-M05` and `PM-M09`, but only `PM-M09` selected the opt-in agents-source Vitest config.

Executed reproduction (pre-correction, at ENTRY_HEAD 31270ae6…):

```
AA01C3C4_EVIDENCE_OUT=/tmp/aa01-w1-repro AA01C3C4_PM_RUN_ID=w1repro \
AA01C3C4_PM_VARIANTS=PM-M05,PM-M09 \
bun tools/formal-verification/verification/aa01c3c4.production-mutants.ts
=> SUITE_CONFIG_CONFLICT on
   apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.p09-readmission.host.test.ts
   (PM-M05 declared no vitestConfig, PM-M09 declared apps/vscode/vitest.config.aa01-agents-source.ts)
```

## Correction (one coherent change, shared by producer and gate)

- Roster: added `AA01C3C4_SOURCE_BOUND_SUITES = [AA01C3C4_P09_SUITE]` and the single shared authority
  `aa01c3c4SuiteSourceBindingConfig(suite)`.
- Producer: rejects an unregistered suite binding config (`VARIANT_SUITE_BINDING_CONFLICT`), rejects a cross-package
  variant with an unbound suite, and derives `suiteConfigs` from the shared function so baseline / variant / restoration
  for a suite use ONE config. A single host-source variant in a bound suite is bound.
- Gate (`vtk-qualify.ts`): bound suites and per-variant declared config are derived from the SAME shared function;
  per-variant declared config must equal the suite binding; a host-source mutation in a bound suite expects the FROZEN
  original runtime digest, while a variant that mutates `AA01C3C4_AGENTS_SOURCE_RUNTIME` (PM-M09) expects its
  independently recomputed mutant runtime digest.
- Binding checks were NOT dropped: conflicting/unregistered configuration, absent/wrong runtime phase hash, and
  out-of-worktree paths are still refused.

## Regression (gate tests, 125 pass / 0 fail)

`tools/formal-verification/gate/vtk-qualify.test.ts` (canonical production-report join suite):

- GREEN: combined `PM-M05` + `PM-M09` accepted under one correct suite binding.
- RED: `PM-M05` with a wrong runtime digest is refused `AA01_SOURCE_BINDING`.

## Combined campaign confirmation (run c2run1)

In the executed cohort (`PM-M05,PM-M09,PM-M11,PM-M12,PM-M16`) the P09 suite ran under ONE bound config for all phases:

- `config=apps/vscode/vitest.config.aa01-agents-source.ts` (sha256 `d14e7b0e91ce1b9e6f7cdc47c739e1f9134e980598cac14daee6485df63d25ba`)
- `entry=sdk/packages/agents/src/index.ts` (sha256 `4e96b3a1d509d2a69e6d12eb28aff917f96b07933e00dcc283b09a0d86f919cd`)
- baseline / restore / host-source variants: runtime sha `42469c19ae468c5fdd10c6f6814106861082673906e15944bc7e31be4d158de5` (frozen original)
- `PM-M09` variant: runtime sha `5e8dada23b48211111511bb2ac41acfce8e89a9bc49779410c84a0e6a7627b17` (independently recomputed mutant)
- scoped deep-import escape observed only as `sdk/packages/agents/dist/internal-w-trace.js` (existing explicitly scoped exception)
- `SOURCE_CONSERVED` rows: coordinator `015d6d76…`, followup-coordinator `7c67e423…`, identity `cca213f9…`, agent-runtime `42469c19…`

Raw evidence: `w2-cohort-run1/production-mutants-detail.txt` (BINDING rows) and
`w2-cohort-run1/production-mutants-receipt.txt`.
