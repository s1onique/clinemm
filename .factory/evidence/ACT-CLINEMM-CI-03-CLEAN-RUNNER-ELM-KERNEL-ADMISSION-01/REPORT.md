# ACT-CLINEMM-CI-03-CLEAN-RUNNER-ELM-KERNEL-ADMISSION-01 — terminal report

**Disposition: D2 — CI03_KERNEL_ADMISSION_PARTIAL**

Bounded repair + source-level evidence delivered. Hosted GitHub run NOT EXECUTED.
Two independent pre-existing failures at ENTRY_HEAD (`ci:check-all` typecheck diagnostic;
bridge-suite test failures) and the absence of a clean Linux testbed leave the D1 conditions
unmet. See "Remaining proof obligation" below.

## Custody

| Fact | Value |
| --- | --- |
| Canonical checkout | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| ENTRY_HEAD / ENTRY_TREE | `580476706715f432e54e84f333623179d8fee5d9` / `2a3c2bac62c1f7df025ce888b048ade40ce36ad1` |
| Branch / origin | `main` / `git@github.com:s1onique/clinemm.git` (s1onique/clinemm) |
| Entry working tree / git op | clean, no active operation |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — preserved, untouched |
| Foreign worktrees | `/private/tmp/acos-base-0f9`, `/private/tmp/wt-bjcc04c1` (prunable) — preserved, untouched |
| Parent custody | CI-02 commit `580476706` present ("assert retired Plan/Act composer switch absent in chat E2E"); `b1e4f01c…` object present. No reset/rebase, no ancestry floor imposed. |

## Historical RED correspondence

Historical hosted RED: ext-vscode-test #1246, run 50644303597 at `0e59d0c3…`, Quality Checks
job 156271360195 (`Run Quality Checks (Parallel)`) — `check:elm-policy-kernels` reported missing
generated bundles, `ci:check-all` then failed after parallel sibling interruption (exit 130 is a
consequence, not the primary defect). Current source at ENTRY_HEAD has the same seam, the same
single gate and the same six-kernel inventory, so the historical cause corresponds exactly:
compiled kernels are gitignored build artifacts and nothing prepared them.

## Local RED (W1)

Fresh disposable worktrees `/tmp/ci03-absence` and `/tmp/ci03-red` at ENTRY_HEAD (no generated
kernel JS/sidecars, no `elm-stuff`, no `.elm-home`, no inherited package cache):

- `cd apps/vscode && bun run check:elm-policy-kernels` → **exit 1**, all six kernels
  `missing_bundle` (`receipts/00-w1-absence-red.log`).
- Cause is missing preparation: the gate resolves its root from its own realpath (not CWD),
  needs no `node_modules`, invokes no compiler, and is the first command of
  `test:vitest:c2-4-c-bridge` inside `ci:check-all`.

## Actual job / consumer graph (W0)

- `.github/workflows/ext-vscode-test.yml` → job **quality-checks** (`ubuntu-latest`):
  checkout@v4 → setup-bun 1.4.2 → root `bun install --frozen-lockfile` → `bun run build:sdk`
  → better-sqlite3 assertion → **`bun run ci:check-all`** (cwd `apps/vscode`).
- `ci:check-all` = `bun run --parallel check-types check-types:c2-4-c-bridge check-types:c2-4-d-hub check-types:c2-5-c4 check-types:b2po01 test:vitest test:vitest:c2-4-c-bridge test:vitest:c2-4-d-hub test:vitest:b2po01 lint format`.
- `test:vitest:c2-4-c-bridge` = `bun run check:elm-policy-kernels && vitest run --config vitest.config.c2-4-c-bridge.ts`.
- Gate inventory (`ELM_POLICY_KERNELS`, `apps/vscode/scripts/check-elm-policy-kernels.ts`):
  background-notify-authority, completion-authority, completion-continuation-control,
  deferred-completion-barrier, task-header-orchestration, task-work-ledger (6 — unchanged).
- Reusable callers of this workflow (`workflow_call`): ext-vscode-publish,
  ext-vscode-publish-stable, ext-vscode-publish-nightly, ext-vscode-ab-package (test-next).
  They keep the same job / check name / aggregate `test` + `qlty` gates; nothing renamed.
- `vscode-test` also runs `bun run test:vitest` (base config), whose `src/sdk/**/*.test.ts`
  include list contains tests that load the compiled kernels. Not repaired here: the historical
  RED job is `quality-checks` and its gate is the fail-closed one; treating the matrix job as a
  second preparation boundary is a separate workflow improvement (classify as **CI-05**), not a
  demonstrated dependency of the repaired RED.
- `vtk-qualification-freshness.yml` mentions Elm but uses its own macos-15 bootstrap; it is not
  a consumer of this gate.

## Compiler / platform authority and dependency provenance (W2)

`scripts/build_elm_policy_kernels.sh` (new, the only preparation seam):

- Pin read from the ONE existing authority: `ELM_REQUIRED_VERSION` in `scripts/elm_toolchain.sh`
  (0.19.2). No second resolver, no version relaxation.
- Official `elm/compiler` release assets, digests as reported by the GitHub release API for tag
  `0.19.2` (never invented; the downloaded archive is hashed and must equal the pinned value):
  - `linux-x64`: `elm-0.19.2-linux-x64.gz` sha256 `66320d27701654fa11bd0e8d84bdf9829694d5770c8dcee2dede6160fad58737`
  - `linux-arm64`: `elm-0.19.2-linux-arm.gz` sha256 `a2bb23e8af8c9874ed1f700fdba4d25636699313dff04695598c41055028c8f5`
  - `darwin-arm64`: `elm-0.19.2-mac-arm.gz` sha256 `8b02a7fac1643b39acb87ae2a8e10f0f1534fe61940ca08ab17dfc2ac98115c8`
    (equals the committed `apps/vscode/elm/completion-authority/vendor/elm.sha256` archive line)
  - `darwin-x64`: `elm-0.19.2-mac-x64.gz` sha256 `bcfbec1ee85bf87e29da23ea6cb597caa4613b74df77b4a3a40d881df1fa0410`
  - any other platform → `HALT_ELM_KERNEL_PREPARATION` (no unverified Homebrew/system default).
- The repo-tracked `vendor/elm` binaries (completion-authority, task-header-orchestration) are
  Mach-O arm64; on a Linux runner the shared resolver would exec-fail on that path, so the seam
  always sets an explicit `ELM_BIN` from the platform-appropriate asset.
- One explicit `ELM_BIN` + a fresh, isolated, writable `ELM_HOME` under a `mktemp -d` job-private
  root; inherited package caches are never reused. Optional `ELM_DEPENDENCY_CACHE` seeds a
  dependency-only cache for offline/TLS-intercepted hosts (not used in CI).
- Dependency identity verified with the repository's own commitment authority:
  `tools/formal-verification/status/external-dependency-commitment.ts` +
  `apps/vscode/elm/task-work-ledger/elm-external-packages.commitment.json` —
  observed `ELM_DEPENDENCY_COMMITMENT=VERIFIED packages=8`
  `set_fingerprint=sha256:68d78be1043b4b965dda9b38db93807beb0c7aab01c2e498f701cf24d200686f`.
- All six kernels are built SEQUENTIALLY with their own `build-elm.sh`; the first failure exits
  nonzero (fail-closed) so no consumer runs against a partial set. The kernel inventory is read
  mechanically from `ELM_POLICY_KERNELS` in the gate source (drift is impossible; unreadable
  inventory fails closed). The seam ends by running the UNCHANGED real gate.

## Changed files

| File | Change |
| --- | --- |
| `scripts/build_elm_policy_kernels.sh` | NEW — compact toolchain admission + kernel preparation seam |
| `.github/workflows/ext-vscode-test.yml` | quality-checks: new step "Build Elm policy kernels (pinned Elm 0.19.2)" before "Run Quality Checks (Parallel)" |
| `.factory/evidence/ACT-CLINEMM-CI-03-CLEAN-RUNNER-ELM-KERNEL-ADMISSION-01/**` | this evidence bundle |

No Elm policy source/semantics, no TS adapter, no compiler pin, no test assertion, no gate
definition, no trigger/permission/qlty change, no Windows filename repair.

## Clean build receipts (W3 GREEN/PREP, local darwin-arm64)

`bash scripts/build_elm_policy_kernels.sh` from a clean tree with absent outputs →
**exit 0** (`receipts/01-w3-green-prep.log`, rebuild after corruption `receipts/02-…`):

- `ELM_ADMITTED_PLATFORM=darwin-arm64`, asset `elm-0.19.2-mac-arm.gz`,
  observed archive sha256 `8b02a7fa…15c8` == pinned; `ELM_ADMITTED_VERSION=0.19.2`;
  `ELM_ADMITTED_BIN_SHA256=3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b`
  (== committed sidecar binary line); resolver `ELM_VERSION=0.19.2`.
- Six `Success! Compiled 4 modules.`; real gate
  `Elm policy kernels: OK (6 kernels present and hash-verified)`
  `ELM_POLICY_KERNEL_PROVENANCE=PUBLISHED kernels=6`.
- Per-kernel artifact digests (sidecar-verified, `receipts/07-…`):
  - background-notify-authority `b0fd250dcff001d1fc06f48cca5e74b039689f16978a528d048b0440aca82b40`
  - completion-authority `a65e3bc4fe84c56fb3d03933098c59907f2648ee2ff2f08b4c238709eae61dfa`
  - completion-continuation-control `89f9a36bcf9d1206a34e12fe9a108bfe4bbb9ab16c3b194bd7eaccbac63592aa`
  - deferred-completion-barrier `30dbf762b0ce1ba292f28fef186fac977903cc02837c457ed047dbfeb9d48bbb`
  - task-header-orchestration `f7bd1739beaf6aaeb0c51098787ff37cb9a3c1214c537d855d4c2c75a3e4eb91`
  - task-work-ledger `79e2529c7e7def8160a84cf65e819a0c300a72c6e9cbe7bf50374f1f8c7b14cf`
    (plus `vendor/task-work-ledger.js.build.json` build-input provenance emitted by its builder).
- Five of six digests are byte-identical to the operator checkout's artifacts; the sixth
  (task-header-orchestration) differs because tracked source commit `565340549` landed after that
  artifact was built — the fresh build is the source-true one, the canonical artifact is stale
  relative to tracked sources (unchanged; not this ACT's subject).

## Negative controls (W3)

| Control | Result |
| --- | --- |
| Corrupt `task-work-ledger.js` + remove `completion-authority.js` → real gate | **exit 1**, `hash_mismatch` + `missing_bundle` (`receipts/03-…`) |
| Restore | only by real rebuild (`receipts/02-…`, exit 0, same six digests) |
| Resolver with mismatched compiler (`ELM_BIN=/run/current-system/sw/bin/elm` 0.19.1) | **exit 2** `HALT_ELM_TOOLCHAIN_VERSION_MISMATCH` (`receipts/05-…`) |
| Resolver with unavailable compiler (no `ELM_BIN`, empty PATH, `HERE` unset) | **exit 1** `HALT_ELM_TOOLCHAIN_UNRESOLVED` (`receipts/06-…`) |
| Preparation failure → consumer control flow | preparation exit 1 (`HALT_ELM_KERNEL_PREPARATION`), `CONSUMER_RUN=SKIPPED_BY_FAILED_PREP` (`receipts/04-…`) |

## Consumer / aggregate commands (W3)

| Command (cwd `apps/vscode`, disposable checkout) | Exit | Counts |
| --- | --- | --- |
| `bun run check:elm-policy-kernels` | **0** | 6 kernels present + hash-verified |
| `bun run test:vitest:c2-4-c-bridge` | **1** | gate step passed; vitest `18 failed / 61 passed (79)` files, `30 failed / 408 passed / 44 skipped (482)` tests (`receipts/12-…`, `14-…`) |
| `bun run ci:check-all` | **2** | primary `check-types`: `src/sdk/__tests__/darwin-seatbelt-yolo-approval-friction-recon01.c1-inventory.test.ts(211,10): error TS2322`; siblings interrupted (SIGINT / exit 130) (`receipts/13-…`) |
| `bunx tsc --noEmit` | 2 | exactly 1 diagnostic, pre-existing (`receipts/08-…`) |
| `bunx tsc --project tsconfig.vscode-compat.json --noEmit` | 0 | clean (`receipts/09-…`) |
| `webview-ui: bunx tsc -p tsconfig.app.json --noEmit` | 0 | clean (`receipts/10-…`) |
| `shellcheck scripts/build_elm_policy_kernels.sh` | 0 | clean (`receipts/11-…`) |
| `bun run verify:repository-hygiene` | 0 | `repository-root hygiene gate PASS: 23274 tracked paths, 0 ephemeral root fixtures` |
| YAML `yaml.safe_load` of the edited workflow | ok | `YAML_OK` |
| `git diff --check` | 0 | clean |
| `actionlint` | — | **NOT_AVAILABLE** on this host (recorded honestly) |

Pre-existing classification: the same three representative failing bridge files fail identically
in the operator checkout at ENTRY_HEAD (3 failed files, 12 failed / 3 passed / 12 skipped), and
the TS diagnostic lives in committed source untouched by this ACT (`git show HEAD:…`).

Post-commit note (SUBJECT `9cf98b68…`): `bunx tsc --noEmit` in the operator checkout exits **0**
(0 diagnostics) because that checkout still carries OLDER gitignored generated protos; the clean
disposable checkout regenerates protos with `bun run protos` exactly as CI does and THEN reports
TS2322 — i.e. the diagnostic is a clean-checkout, pre-existing defect at ENTRY_HEAD (the switch in
`classifySource` lacks the `host_mode_all_opaque_authority_indeterminate` case) and it is not
caused by this ACT (the ACT touches no TS/proto file). `bun run check-types` also runs
`bun run protos`, so the real CI quality-checks will hit this same independent failure after the
Elm preparation succeeds.
Local note: the sandbox TLS interception blocks Elm's HTTP library (`certificate has unknown CA`),
so the local qualification seeded the explicitly qualified dependency-only cache
(`ELM_DEPENDENCY_CACHE=/tmp/elm-home`, identity verified above); CI leaves it unset and resolves
packages from the committed `elm.json` manifests into the fresh `ELM_HOME`.

## Durable evidence status

The session evidence directory (`…/sessions/1797835577475_oxyp1.evidence`) REFUSES writes
(`operation not permitted`). This bundle under `.factory/evidence/` is the authorized durable
location; full raw logs remain volatile in `/tmp` and are summarized/hashed here (`SHA256SUMS`).

## Hosted status and remaining proof obligation

- Hosted GitHub (`ext-vscode-test` #1246 / run 50644303597) status: **NOT_EXECUTED** — no push,
  no dispatch, no remote mutation. Hosted qualification needs a fresh operator-owned run against
  the repaired source.
- Remaining proof obligation for **D1**:
  1. a clean **Linux x64** runner (matching `ubuntu-latest`) observing absence RED + preparation
     GREEN with the admitted `linux-x64` compiler (only a darwin-arm64 testbed was available);
  2. a full consumer GREEN: the pre-existing `ci:check-all` typecheck diagnostic and the 30
     pre-existing bridge-suite test failures at ENTRY_HEAD must be resolved by their own ACTs
     before `test:vitest:c2-4-c-bridge` and `ci:check-all` can exit zero.
