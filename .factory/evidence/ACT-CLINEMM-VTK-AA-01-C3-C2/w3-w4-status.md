# ACT-CLINEMM-VTK-AA-01-C3-C2 — W3 / W4 status (honest, partial)

## W3 — proof-mutant campaign (fresh, formal layer only)

Producer `tools/formal-verification/verification/aa01.mutants.ts` run freshly against the
frozen model (`fresh-proof-mutants.log`, receipt `receipts/aa01-mutants-receipt.json`):

- baseline verify PASS verified=106 errors=0 sha256=31a00ddc…
- M01–M20 + M20b + M21: 22/22 KILLED with named lemma failure (exit 4, `proof_failed`,
  expected lemma named) — no parse failure, no timeout.
- restoration PASS sha256=31a00ddc… verified=106 errors=0.
- Result: AA01_PROOF_MUTANTS=PASS killed=22/22.
- This is a PROOF-layer result. It is NOT a TypeScript production mutation kill.

## W3 — production-layer mutation families

- Executed and KILLED: M-CAUSAL (production source `apps/vscode/src/sdk/sdk-tool-policies.ts`,
  manual-base workspace/path context loss; `w1-mcausal-mutant.log`, patch
  `w1-mcausal.patch`; 5 ALL-path tests failed with named fast discriminator
  `UNEXPECTED_MANUAL_PENDING` and source `host_workspace_realpath_authority`; 10 controls
  passed; restored byte-identically).
- NOT EXECUTED: the mapping of proof-mutant families M01–M21 to production branches and
  the corresponding production-source mutations. No production mutation matrix has been
  produced. This is an unexecuted mandatory obligation.

## W4 — canonical VTK registration

- NOT ESTABLISHED. AA is NOT registered in `tools/formal-verification/gate/kernels.ts`
  (no AA kernel / overlay / receipt wiring exists in the manifest) and
  `tools/formal-verification/gate/vtk-qualify.ts` was not modified.
- No canonical AA negative controls were executed through the gate.
- `tools/formal-verification/qualify.sh --adversarial` was NOT run for AA; a global exit
  would not exercise AA because AA is not selected by the gate.
- Fresh reachable producers executed outside the gate (see `fresh-formal-verify.log`,
  `fresh-proof-mutants.log`) and their receipts are recorded under `receipts/`.

## W5 — source gates on the committed subject (`acec08dd2`, tree `b7b426d0`)

- `cd apps/vscode && bun x tsc --noEmit` → EXIT=0 (`w-final-typecheck.log`).
- `bun run verify:repository-hygiene` → PASS, 19296 tracked paths, 0 ephemeral root
  fixtures, EXIT=0 (`w-final-hygiene.log`) — run on the source/test commit before the
  evidence-only commit.
- Affected AA suites: 6 files / 79 tests PASS EXIT=0 (`w-final-aa-suite.log`).
- Baseline failures: none observed in the affected suites (`w1-aa-suite-baseline.log`
  69/69 pre-extension; `w-final-aa-suite.log` 79/79 after extension).
