# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1 — successor evidence custody

Scope: W0 predecessor evidence preservation (committed), W1 RP-19 production
mutant, W2 SP-X14-3D-REAL-PARSER scope receipt + validator, W3 combined
`{PM-M10,PM-M18,PM-RP19}` scoped replay + core trace verification + protections
map, W4 source gates. Stopped at source qualification. No new Dafny cycle, no
VSIX/UI/native execution, no analyzed-OS-command execution claim.

## Subject identities (actual)

- Entry main HEAD `27812282e1bfb60527ade84afa0dc93318a32a0d` / tree
  `c67182cd16efeda01c677178da25ecf89c082dfa` (predecessor evidence untracked).
- W0 predecessor evidence commit `60aab85f424ff62a6f57500386f98d0ca6e48675` /
  tree `b15f72a2fb9895f149da8fe0d52791439e9ead8a` (root
  `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4/` preserved and
  committed first; predecessor evidence commit conserved through this ACT).
- W1/W2 source subjects: `4b381523ca2c5803e8e981dc757273b019b3b2e3` (roster +
  observer), `f0d2ff4fddc1b1621a1265aaa96d95884a7c37e3` and
  `60401eb5817b52e63fb7213d41de2b9da3304993` (bounded X14-3p discriminator
  corrections). Campaign subject `60401eb5817b52e63fb7213d41de2b9da3304993` /
  tree `c881c775e66d0175a7a95ecebc5452536568343e`.
- W3 gate/map source subject `8debcfcb603e1e36585fcba9ceaf44001fca457f` / tree
  `e1c3413b95494ff01d171096fd4e7a2ab71fe70c` (bounded empty-FAMILIES allowance
  for a registered extra protection with `families: []`; RP-10/RP-19 map).

## W1 — PM-RP19 designated semantic kill (combined campaign run c1run3)

Evidence: `pm-combined-run3/` (raw receipt/detail/reports/logs/load traces).
Nonqualifying attempts preserved honestly: `pm-combined-run1/`,
`pm-combined-run2/` (masked NOT_KILLED attempts; superseded by the bounded
discriminator corrections, not claimed as kills).

- Variant `PM-RP19`, `families: []` (extra production protection, no invented
  proof family), file
  `sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts`,
  original `aa108c49bdb07592e4d03205bc2517a6a12b3face57ed0b6c296f7b94bc99e09`,
  mutant `1bf5b99c45294a1c1a2c4014db8964154eed9f74cfe6b60290746d4bb49be5c9`,
  designated `X14-3p:`, expected token
  `X14_3P_PROVENANCE_DIGEST_MISMATCH_MUST_NOT_GRANT`.
- Run `c1run3`: baseline 49/49 zero-skip PASS; PM-M10 KILLED at X14-4a
  (`X14_4A_OPERAND_SUBSTITUTION_MUST_NOT_GRANT`); PM-M18 KILLED at X14-4b
  (`X14_4B_ROOT_SUBSTITUTION_MUST_NOT_GRANT`); PM-RP19 KILLED at X14-3p
  (`expected 'kind=allow approved=true admissions=1' to be 'ask'`); restore
  49/49 zero-skip PASS. All in owned detached worktree
  `.worktrees/aa01c3c4-pm-c1run3`.
- Raw role=source trace custody verified by `verify-c1run3-core-traces.ts`
  (log `verify-c1run3-core-traces.log`): `command-policy.ts` original
  `808e64fa…` in baseline/restore/RP19 phases, `9d64496d…` in the M10 phase,
  `92aa8017…` in the M18 phase; `structured-command-risk.ts` original
  `aa108c49…` in baseline/M10/M18/restore phases, `1bf5b99c…` in the RP19
  phase; every source/runtime/entry record under the owned worktree, escape
  only at main-repo prebuilt dist. Only PM-RP19 is a NEW protection count;
  PM-M10/PM-M18 are exact-current-subject conservation of the predecessor
  RP-10 kills.

## W2 — SP-X14-3D-REAL-PARSER scope receipt

Evidence: `sp-x14-3d-real/` (producer script, receipt, raw JSON report,
observation JSON, probe request/response/stderr bytes, run log, validator,
positive + self-control logs).

- Subject `60401eb5…` / `c881c775…`, run `c1sprun1`.
- Real helper binary sha256
  `874741a388b621596b59cf75c7d59c62cf919931d7f164174a60b1920d7df1d3`.
- Exact command bytes sha256
  `bcf996cc2c0b7eb7e8ddcd15c1c22e596e11fd6556591a38ebc741509209e1a5`;
  protocol request sha256
  `80f46beac306ad07daad2780632b029686babc4c2b1a57e5f99a6d8ac7754d3a`.
- Decoded ParsedShell object canonical serialization sha256
  `407def37b709b17381394c84f7e07d65298e3dd258576c4fcec13017be917503`
  (protocolVersion 4, parseStatus complete, sourceSha256 matches), passed BY
  REFERENCE to the real selected callback (same-object transport, helper
  invoke count 1), profile `host_safe_git_diff_profile`, transformed command
  is NOT the raw command, exactly 1 counted executor admission.
- Boundary limitation recorded honestly: `MvdanShHelper.invoke` exposes only
  the decoded object at this test boundary; the raw stdout hash
  (`raw_probe_stdout_sha256`) is from a SEPARATE direct binary invocation with
  identical request bytes, and parses losslessly equal to the observed decoded
  object. Distinct from `decoded_object_canonical_sha256`.
- Validator (`validate-sp-x14-3d-real-receipt.ts`) with invocation-supplied
  expected proof context: positive accepted (`SP_SCOPE_RECEIPT_ACCEPTED=1`,
  receipt sha256
  `b7aaf4ff47302f812d6116ab98b089e67bc98c545535d8dacc9252a5bdce3ef1`).
- Negatives (`--self-controls`): 12/12 rejected at expected semantic boundary
  — missing artifact, wrong subject head, wrong subject tree, wrong run id,
  wrong helper fingerprint, wrong request digest, rehashed wrong provenance
  (source digest), rehashed altered output, invalid plan, invalid admission,
  omitted required case, skipped required case.

## W3 — combined scoped replay, map, full AA guard

- `pm-combined-run3/replay-scoped-subset-c1run3.log` and
  `replay-scoped-subset-c1run3-at-8debcfcb.log`: genuine
  receipt/detail/trace bytes replayed through `validateAa01GateReceipt` with
  invocation-supplied HEAD/TREE/run id and variant ids
  `PM-M10,PM-M18,PM-RP19` → `REPLAY_SCOPED_SUBSET_ACCEPTED=`
  `ade10b10ce2ebb9df8062e7159bb6423b0fd431042bcbe3db906388d49a36fd6` at both
  the campaign subject and the committed gate subject.
- Full AA required-coverage guard FAILS CLOSED:
  `AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY` (no loosening).
- One bounded gate change in `tools/formal-verification/gate/vtk-qualify.ts`:
  an empty `FAMILIES` value is well-formed ONLY when the registered variant
  spec has `families: []`; the exact equality check and required proof-family
  coverage are unchanged. The map
  (`tools/formal-verification/verification/aa01c3c4c1.required-coverage.ts`)
  records RP-10 (PM-M10 + PM-M18, conservation) and RP-19 (PM-RP19, extra
  protection, empty family) as local `KILLED_CONCRETE_MUTANT`; map/canonical
  integration status remains separate and RP-13/RP-08/RP-14 final integration
  is left for the final ACT.

## W4 — source gates at frozen subject `8debcfcb…` / `e1c3413b…`

Evidence: `gates/`.

- Full `apps/vscode` lint (incl. `lint:proto`): exit 0 (`gates-lint.log`).
- Full `apps/vscode` check-types (protos + tsc + compat + webview): exit 0
  (`gates-check-types.log`).
- Repository hygiene: PASS (`gates-repository-hygiene.log`).
- Canonical gate regression suite (`bun test
  tools/formal-verification/gate/vtk-qualify.test.ts`): 125 pass / 0 fail
  (`gates-canonical-gate-regression.log`).
- Affected parser/policy suites (structured-command-risk, real-binary
  structured-command-risk, parser-helper runtime.real-binary, command-policy):
  4 files, 109 tests, 0 failed (`gates-affected-core-suites.log`).
- Extension host authority suite (`act-clinemm-vtk-aa-01-c3-c3-c5…`): 49/49,
  zero failed/pending/todo (`gates-host-authority-suite.log`,
  `gates-host-authority-report.json`).
- Broad core `src/runtime/command-policy` directory run
  (`gates-core-command-policy-suite.log`): 32/34 files passed, 1052 passed /
  65 skipped; 2 pre-existing environment / test-file failures unrelated to
  this ACT's changes: (1)
  `structured-command-risk.phase2-provenance.test.ts` requires a host-built V3
  helper binary at
  `sdk/packages/core/parser-helper-src/dist/parser-helper/darwin-arm64/` which
  is absent in this environment (fails closed in `beforeAll`); (2)
  `path-authority.temporary-external.test.ts` references `mkdirSync` without
  importing it (file unchanged since `ad8f3094`, not touched by this ACT).
  Neither is claimed green.

## Frozen model conservation

Model SHA-256
`31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`
unchanged throughout (no Dafny cycle).
