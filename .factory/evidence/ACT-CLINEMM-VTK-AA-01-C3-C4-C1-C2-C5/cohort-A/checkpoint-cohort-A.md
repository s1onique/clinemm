# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 — W1 cohort A checkpoint

## Subject
- Head: `d44926d237af43842177be05356773f4c0642e9d`
- Tree: `207e3b6e7394146e128f6855158adf219a1cfe20`
- Suite: `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts`
- Roster: `tools/formal-verification/verification/aa01c3c4.production-mutants.roster.ts`
- Frozen model SHA-256 (unchanged): `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`

## What was added (source)
- Additive `onBeforeRawExecute` barrier hook on `buildW2Harness` (deterministic boundary AFTER the real SDK authorization/admission and BEFORE the real selected `createVscodeRunCommandsTool.execute`).
- `SP-S02-BARRIER (RP-15)` witness: availability is `seatbelt-experimental` at authorization; ONLY `CLINEMM_EXPERIMENTAL_SANDBOX=off` changes at the barrier; the real manager consumes the runtime-issued obligation and refuses `seatbelt-required-but-unavailable` with 0 prepare / 0 controlled supervisor.
- `RP-17` witness: the required hardened plan for `{commands:["git diff --stat"]}` reaches the real selected run_commands tool + real manager; transformed hardened argv observed at the admitted input, at `manager.start`, and at the controlled prepared supervisor argv.
- Extra-protection mutants registered with `families: []`: `PM-RP15-OBLIGATION`, `PM-RP15-UNAVAILABLE`, `PM-RP17-CONSUME`, `PM-RP17-VETO`.
- Additive opt-in observation writer (`AA01C5_SP_S02_BARRIER_OUT`) — no assertion relaxed, no production behaviour changed.

## Isolated production-mutation campaign (owned detached worktree `.worktrees/aa01c3c4-pm-c5arun3`)
- Run id `c5arun3`, variants `PM-M10,PM-RP15-OBLIGATION,PM-RP15-UNAVAILABLE,PM-RP17-CONSUME,PM-RP17-VETO`.
- Baseline: exit 0, failed 0, skipped 0 PASS. Restoration: exit 0, failed 0, skipped 0 PASS.
- Verdicts: 5/5 KILLED at the designated cases with the registered semantic tokens:
  - `PM-RP15-OBLIGATION` → `SP_S02_BARRIER_DECISION_OBLIGATION_TYPED: expected false to be true`
  - `PM-RP15-UNAVAILABLE` → `SP_S02_BARRIER_NO_HOST_SHELL_FALLBACK: expected [ { executable: '/bin/zsh', … } ] to have a length of +0 but got 1`
  - `PM-RP17-CONSUME` → `RP17_RAW_COMMAND_NOT_SUBSTITUTED: expected '{"commands":["git diff --stat"]}' not to contain '"git diff --stat"'`
  - `PM-RP17-VETO` → `RP17_INVALID_REQUIRED_PLAN_VETO: expected true to be false`
  - `PM-M10` (family M10, incumbent) → killed at `X14-4a`
- Scoped canonical replay through `validateAa01GateReceipt` (invocation-supplied subject/run/variant set): ACCEPTED `e7e61f5db7b1a5d2320e91bd0478c49488506c59f59443aaf553ab301235b7dc`.
- Full AA required-coverage guard: still fail-closed (`AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY`).

## Non-qualifying attempts preserved
- `pm-run1` (`c5arun1`): the four pure-extra variants alone. The receipt carries an EMPTY
  `AA01C3C4_PRODUCTION_MUTANT_FAMILIES` value, which the gate's strict receipt parser rejects
  (`RID_EXTERNAL_GATE_RECEIPT: empty receipt value for key ...`). All four variants were
  nevertheless KILLED. Preserved as a non-qualifying attempt; not a qualification receipt.
- `pm-run2` (`c5arun2`, subject `d9e700609e70591e2a853225c5f3529b0458d4bb` /
  `7cd117c75964f2074fa0b09717b384ab07e5a536`): 5/5 killed and scoped replay accepted
  `46c93cc6f5707228d6bf2895240103194b3193d4ae2abe1458c74fd5c5896d26`, superseded by the
  current-subject run `c5arun3` after the additive observation writer was added.

## SP-S02-BARRIER scope-local receipt (run `c5sps02run1`, same subject)
- Observation artifact records, in observer order: authorization decision
  (`allow` / `host_mode_all_seatbelt_required` / `mandatorySeatbeltExecution=true`),
  availability before write (`seatbelt-experimental`), availability after write (`null`),
  manager-start entry (`mandatorySeatbeltExecutionOnContext=true`, occurrence `tc_sp_s02_barrier`),
  manager outcome (prepares 0 / supervisors 0 / refusal signal present).
- Counts: 1 SDK admission, 1 manager start, 0 prepares, 0 controlled supervisors.
- Raw report: 51/51 passed, 0 failed, 0 pending/skipped.
- Receipt validator: positive ACCEPTED `9e2037f3c9f6c9121432d428a4f7a0d7945b45746b68e376a6a630c0c4a0ca76`;
  9/9 negative self-controls REJECTED at their expected semantic tokens (`SP_S02_BARRIER_SELF_CONTROLS=PASS`).

## Evidence class / limits
- REAL_PRODUCTION_SEAM with controlled backend (`SandboxBackend.prepare` injection) and controlled
  supervisor (`CommandJobManagerOptions.spawnFactory` injection). A controlled supervisor is NOT an
  OS spawn; a controlled backend prepare is NOT proof of Darwin native Seatbelt properties.
- No analyzed-command execution, no native Seatbelt enforcement claim, no VSIX/UI claim.
- Full AA remains D6; RP-03, machine joins and remaining local items outstanding.
