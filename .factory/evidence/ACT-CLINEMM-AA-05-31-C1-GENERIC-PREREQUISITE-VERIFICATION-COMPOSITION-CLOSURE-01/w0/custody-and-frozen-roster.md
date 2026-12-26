# W0 — custody, conserved subjects, frozen roster and field schema

ACT: ACT-CLINEMM-AA-05-31-C1-GENERIC-PREREQUISITE-VERIFICATION-COMPOSITION-CLOSURE-01
Mode: bounded qualification-only continuation. PRODUCTION_DELTA=NONE.

## Custody (observed, not assumed)

- Repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Origin: `git@github.com:s1onique/clinemm.git`, branch `main`
- ENTRY HEAD: `bb485e2836908c43c93d9c4431916e53f0d28ad3`
- ENTRY tree: `3fda9332bcb69772cabb9df26f3db0368aa2d72c`
- ENTRY tracked/staged dirt: none. The only entry-tree additions are this ACT's own
  additions (witness, successor model, successor harness, this evidence directory).
- Protected unrelated state untouched: `stash@{0} SEP01-baseline-vscode` and the
  prunable `/private/tmp` worktrees were not read, modified, applied or dropped.
  No merge/rebase operation was in progress. No push/fetch/reset/merge/switch/stash
  mutation was performed.

## Conserved predecessor subjects

- Parent ACT evidence: `.factory/evidence/ACT-CLINEMM-AA-05-31-GENERIC-DEPENDENCY-INSPECTION-AND-EXECUTION-CONTEXT-SIX-OCCURRENCE-CORPUS-01/`
  — not amended by this ACT.
- Frozen parent model `tools/formal-verification/verification/aa0531.generic-dependency-context-workload.dfy`
  SHA-256 `6f0bb227e5fb8da482c5abe05ee9239310e5fb1a0d96a2d2d4cb5e0aa205ca37`
  — unchanged before and after the mutation campaign (`PARENT_UNCHANGED=True`
  recorded in `w2/mutants.log`).
- Frozen parent harness `tools/formal-verification/verification/aa0531.correspondence-harness.dfy`
  — unchanged; no ACT file write targets it.
- FROZEN_DENOMINATOR=96 corpus ledger bytes unchanged (parent
  `w0/workload-ledger.json`, sha256
  `4cb237ff8ce73261481f2bada2d747b77589f0cc90ac0655675e45c84ab6c66d`) — this ACT
  performs no corpus append.
- No predecessor model/harness/witness/evidence byte is modified; the successor
  model IMPORTS the parent model via `include`, and the successor harness imports
  the successor model the same way.

## Owning production seam (read-only inspection)

- `apps/vscode/src/sdk/toolchain-verification-producer.ts` — host-minted
  capability (`mintOperatorToolchainVerificationAuthorization`), closed catalog
  (5 identities), fixed benign argv, `shell: false`, bounded `execFile`, truthful
  per-tool outcome.
- `apps/vscode/src/sdk/toolchain-readiness-observation-provider.ts` — host-owned
  acceptance, tool/owner/context/observedAt binding, revoke/replace/dispose.
- `apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts` — the readiness
  classification relation (`Classify` / `deriveContextBoundToolchainReadiness`)
  and the ordinary diagnostic line.
- `apps/vscode/src/sdk/vscode-run-commands-tool.ts` — the ordinary registered
  consumer (`run_commands`), its FIXED host-owned readiness request list
  (`TOOLCHAIN_READINESS_REQUIRED_TOOLS = bun, bunx, node, npx, nix`) and the
  `toolchainReadinessObservationProvider` hook plumbing.
- `apps/vscode/src/sdk/vscode-runtime-builder.ts` — the host-owned provider input
  boundary (`getToolchainReadinessObservations`).
- Source-only, NOT executed in this ACT: the `VerifyConfiguredToolchain` modal
  operator-consent registration in `apps/vscode/src/extension.ts` and the live
  `verifyConfiguredToolchain` mint path in `vscode-session-host.ts`. Those are a
  source trace plus an explicit EXTERNAL operator-consent premise; no live UI was
  clicked and no new UI harness was built.

## Frozen direct case roster (29 mandatory keys, fixed BEFORE new comparison)

- C1-P1 authorized positive: `p1-authorized-positive`, `p1-independent-identity`
- C1-P2 authorized negative/uncertainty: `p2-absence-isolated`,
  `p2-exit0-missing-identity`, `p2-nonzero-failed`, `p2-timeout`, `p2-preaborted`
- C1-P3 refusal/authorization: `p3-forged-capability`, `p3-untrusted-workspace`,
  `p3-undefined-trust`, `p3-context-changed`, `p3-provider-disposed`,
  `p3-unknown-identity`, `p3-subset-excludes-identity`,
  `p3-authorized-positive-control`
- C1-P4 context/lifetime: `p4-wrong-environment`, `p4-wrong-tool`,
  `p4-stale-receipt`, `p4-revoked-owner`, `p4-config-revision-changed`,
  `p4-read-no-new-launch`
- C1-P5 automatic/recovery boundary: `p5-construction-no-launch`,
  `p5-status-read-no-launch`, `p5-unrelated-failing-command`,
  `p5-readiness-not-admission`
- C1-P6 sensitivity/conservation: `p6-positive-counters`, `p6-refusal-counters`,
  `p6-absence-counters`, `p6-repeat-read-conserved`

## Frozen typed field schema

Every mandatory key carries the eight composed fields:
`outcome`, `reason`, `recorded`, `attempted`, `started`, `acceptedDelta`,
`readiness`, `readinessReason`.
`ordinaryExit` is required for exactly the two keys where the SEPARATE ordinary
terminal fixture reports its own exit code: `p1-authorized-positive`,
`p5-readiness-not-admission`.
Types: `attempted`/`started`/`acceptedDelta` are bare integers, `recorded` is a
bare boolean, the rest are non-empty tokens.

## Frozen MODEL_ONLY keys (never satisfy a mandatory case)

`m-omitted-not-refused`, `m-preabort-not-refusal`, `m-unknown-no-alternate`,
`m-readiness-not-admission`, `m-registration-no-attempt`,
`m-counter-collapse-rejected`. Each is derived only by the model; the reasons are
frozen in `w3/receipt.json` under `model_only_reasons`.

## Toolchain pin and approved commands

- Pinned Dafny: **4.11.0** (`dafny --version`), the checked-in pin.
- Model verify: `dafny verify aa0531c1.generic-prerequisite-verification-composition.dfy`
- Audit: `dafny audit aa0531c1.generic-prerequisite-verification-composition.dfy`
- Oracle compile/run: `dafny run --target:py aa0531c1.correspondence-harness.dfy`
- Witness: `node node_modules/.bin/vitest run --config vitest.config.ts
  src/sdk/aa0531c1...witness.test.ts` from `apps/vscode` with `AA0531C1_OUT` set
  (Node v22.23.2; `bun`/`bunx` are not on this host's default PATH, so the
  checked-in `node_modules/.bin/vitest` entry point was used directly).
