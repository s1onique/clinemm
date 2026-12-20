# CQ-06-C2 W1 — ACT-owned bootstrap source (reviewed, committed)

Changed paths (all ACT-owned; no proof model, no registration, no accepted receipt
or index byte changed):

| Path | Role |
| --- | --- |
| `.github/workflows/vtk-qualification-freshness.yml` | `workflow_dispatch` inputs `mode` (choice `diagnose`/`runner-admission`) + `expected_head`; new bounded READ-ONLY job `runner-admission` (macos-15, 55 min, no `permissions`, trusted dispatch on main, refuses revision mismatch); enrolled-check/enrolled-candidate moved to `macos-15` with the SAME pinned bootstrap (check bootstraps only in trusted context, NOT on pull_request); enrolled-candidate `if` excludes the admission mode. Existing jobs' policy unchanged. |
| `tools/formal-verification/status/ci-runner-bootstrap.sh` | Deterministic pinned toolchain/dependency bootstrap. Reads pin constants from `registrations.ts` (no hard-coded copies), verifies the tracked Elm 0.19.2 binary against `elm.version` + `elm.sha256`, installs the official nix distribution if absent, resolves the pinned flake (`path:./tools/formal-verification`, `flake.lock` narHash), verifies effective dafny/z3/node versions equal the pins, runs `npm ci` (tools/formal-verification lock) and `bun install --frozen-lockfile` (root bun.lock), warms `$ELM_HOME` via a disposable clean build of the committed elm.json. Fails closed (`CQ06_BOOTSTRAP_REFUSED`). |
| `tools/formal-verification/status/ci-admitted-command.sh` | Runs a repo-owned CLI inside the pinned devShell when the bootstrap marker is set; otherwise runs it directly (no substitution — the canonical preflight then reports missing-toolchain reasons honestly). Missing nix with the marker set is a hard refusal. |
| `tools/formal-verification/status/ci-runner-admission.ts` | Bounded READ-ONLY admission probe (`cq06c2-runner-admission-v1`): records subject HEAD/tree, runner image/OS/arch/github env, setup identity (bootstrap script, flake.lock, bun.lock, package-lock sha256), effective toolchain, `preflightCanonicalEnvironment`, a disposable clean build from `git archive HEAD`, the production loader correspondence (`loadTaskWorkLedgerKernel`: admitted, kernel methods, tampered-copy refusal, byte/size equality), and canonical vendor/node_modules conservation. No publication, no campaign, no repository write. |
| `tools/formal-verification/status/ci-runner-admission.test.ts` | C2/A01–A04 fixture/seam controls over the committed workflow contract and the bootstrap/probe sources (no remote, no hosted claim). |

## Local validation performed in the sandbox (NOT hosted admission)

- `bun test tools/formal-verification/status/ci-runner-admission.test.ts` → 4 pass / 0 fail (`w1-test-admission-contract.log`).
- `bun test tools/formal-verification/status/ci-unattended-qualification.test.ts` → 7 pass / 0 fail (`w1-test-unattended-qualification.log`).
- Pinned flake resolves locally: dafny 4.11.0, z3 4.16.0, nodejs 22.22.3 (`w1-local-pinned-devshell.txt`).
- Admission probe executed on the operator workstation inside the pinned devShell
  (`w1-local-admission-probe.json`): `admitted=true`, `reasons=[]`,
  `preflight.ok=true`, disposable clean build `ok=true`, artifact sha256
  `79e2529c7e7def8160a84cf65e819a0c300a72c6e9cbe7bf50374f1f8c7b14cf` (256124 bytes — the
  exact digest C1's genuine two-build campaign produced), loader admitted with 10
  kernel methods, tampered copy refused, canonical outputs conserved.
  Local host: darwin-arm64, bun 1.4.4 (workstation; the workflow pins bun 1.4.2).
- A defect was found and fixed by running: the probe originally wrote its report
  with an async stream before `process.exit`, losing the file. Now synchronous.

## What is NOT established here

No GitHub-hosted runner was admitted; no hosted run, activation, publication or
A08 witness was observed. The sandbox cannot authenticate to origin (SSH denied,
`gh` token invalid), so the operator handoff (`operator-handoff.md`) carries the
hosted observation into the ACT.
