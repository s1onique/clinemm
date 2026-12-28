# ACE-02-C2 W4 — exact-subject qualification, commit and seal

- ENTRY_HEAD `5a8f9d63f6ff4a49d5625e062c4029ffc00fb037`
- QUALIFYING_HEAD `1be2a70a982ed9a7ab64a34c7aabd32e88148a25`
  (tree `ce0b273cd53f69cde817c3ffc163e9832ff658b9`)

## Changed production paths (justified by the reproduced defects only)

| path | change |
| --- | --- |
| `sdk/packages/core/src/runtime/command-policy/command-policy.ts` | Q1: `evaluateOne` `case "all"` requires the C1 argv-faithful projection; otherwise ASK `host_mode_all_argv_projection_indeterminate` |
| `sdk/packages/core/src/runtime/command-policy/command-risk.ts` | Q2: `parserSubjectFaithful` required in ALL THREE V2 promotion branches |

`PRODUCTION_DELTA` = those two seams. `PRODUCTION_DELTA for Q3 = NONE`
(the causal receiving seam already existed; it is now exercised causally).
`CORPUS_DELTA = NONE`. `EXISTING_FORMAL_MODEL_DELTA = NONE`.
Generated ACT-owned output `ace02c2.correspondence-harness-py/` was removed
before the commit.

## Scoped tests (executed, on the committed subject)

```
bun x vitest run --root sdk/packages/core \
  src/extensions/tools/ace02c2.authorization-lattice.witness.test.ts \
  src/extensions/tools/ace02c1.exact-argv-authority.witness.test.ts
=> 2 files passed, 11 tests passed (C2 lattice 7, inherited C1 4)

bun x vitest run --root apps/vscode --config apps/vscode/vitest.config.ts \
  src/sdk/__tests__/ace02c2.causal-receiving.witness.test.ts \
  src/sdk/__tests__/ace02c1.exact-argv-authority-receiving.witness.test.ts
=> 2 files passed, 21 tests passed (C2 receiving+measurement 18, inherited C1 3)
```
No skips, no zero-selection.

## Scoped canonical Biome

```
bun x biome check --config-path biome.json \
  sdk/packages/core/src/runtime/command-policy/command-policy.ts \
  sdk/packages/core/src/runtime/command-policy/command-risk.ts \
  sdk/packages/core/src/extensions/tools/ace02c2.authorization-lattice.witness.test.ts \
  tools/formal-verification/verification/ace02c2.mutants.ts \
  tools/formal-verification/verification/ace02c2.correspondence-check.ts \
  tools/formal-verification/verification/ace02c2.oracle-run.ts
=> after `--write`: Checked 6 files, Fixed 6 files, Found 0 errors, 12 infos
```
The 12 remaining infos are `noNonNullAssertion` (pre-existing style notes in
`command-policy.ts` and two test assertions) and `noUselessSwitchCase` — P2,
nonblocking, unrelated to this ACT. Note: scoring the `apps/vscode` file under
the root config aborts on the pre-existing nested `apps/vscode/biome.jsonc`
configuration; that is a repository condition, not an ACT finding.

## Post-seal type-declaration fix (extension-typecheck failure, truthfully reported)

The host-gated `extension-typecheck` first returned `unverified / fail`. Diagnosis
(executed): `bun x tsc --project apps/vscode/tsconfig.vscode-compat.json --noEmit`
reported **one** error:

```
sdk/packages/core/src/runtime/command-policy/command-policy.ts(629,6): error TS2322:
  Type '"host_mode_all_argv_projection_indeterminate"' is not assignable to type
  'CommandDecisionSource'.
```

The Q1 repair introduced a new ASK source string that was not added to the
`CommandDecisionSource` union. Minimal type-only fix: the member was added to
`sdk/packages/core/src/runtime/command-policy/command-policy-types.ts`
(no behaviour change). After it: both `tsc --noEmit -p apps/vscode/tsconfig.json`
and `tsc --project apps/vscode/tsconfig.vscode-compat.json --noEmit` exit 0, and
the core C2/C1 witness suites still pass (11 tests). The seal was superseded for
this affected file: `SHA256SUMS` was regenerated and re-verified against the
worktree and committed blobs, and host verification was re-requested.

## Host-gated gates

`repository-hygiene` and `extension-typecheck` are HOST-VERIFICATION ledger
obligations on the committed subject; their receipts are requested through the
ledger (`request_verification`), not manufactured here.

## Evidence seal

`SHA256SUMS` lists every claimed artifact (source, tests, model, harness,
checker, runner, manifest, evidence). Hashes were verified against the WORKTREE
and against the COMMITTED Git blobs of the qualifying commit. Evidence files
added after the qualifying commit are committed in an evidence-only seal commit
with no qualified code delta.
