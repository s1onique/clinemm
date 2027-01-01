# W3 — pinned native toolchain admission (observed)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`
**Determination: NOT READY — blocked on the pinned environment.** No
environment variable was invented, no pin/lock was changed, no solver path was
set by hand, and no version was substituted.

## 1. Repository pin contract (read, not modified)

| Pin | Observed value |
| --- | --- |
| `.tool-versions` | `bun 1.4.4`, `node 22` |
| `tools/formal-verification/flake.nix` | nixpkgs pinned to `github:NixOS/nixpkgs/8c91a71d13451abc40eb9dae8910f972f979852f` ("carries a Dafny 4.11.0 package definition … Do not float it") |
| flake devShell packages | `pkgs.dafny`, `pkgs.nodejs_22`, `pkgs.z3` |
| flake shellHook | exports `VTK_DAFNY_VERSION`, `VTK_Z3_PATH`, `VTK_Z3_VERSION` |
| `tools/formal-verification/flake.lock` | sha256 `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8` |
| `tools/formal-verification/package.json` | dev-only manifest (`lemmascript 0.6.21`, `bignumber.js 9.3.1`) |
| campaign pin constants | `ALM05_PINNED_DAFNY_VERSION = "4.11.0"`, `ALM05_PINNED_NODE_MAJOR = 22`, `ALM05_PINNED_Z3_VERSION = "4.16.0"` |
| driver pinned-env observation | `alm05.composed.driver.ts` line 439 reads `VTK_DAFNY_BIN`, line 441 reads `VTK_Z3_PATH` |

## 2. Actual executables and versions (observed this quantum)

| Tool | Resolved on PATH | Version | Verdict |
| --- | --- | --- | --- |
| dafny | `/run/current-system/sw/bin/dafny` | `4.11.0` | version matches the pin, but this is the AMBIENT system installation — NOT the pinned nixpkgs derivation of the flake devShell |
| z3 | **ABSENT** (`command -v z3` → absent) | — | the pinned solver (4.16.0) is NOT observable |
| node | `/opt/homebrew/bin/node` | `v26.0.0` | **DRIFT**: `ALM05_PINNED_NODE_MAJOR = 22`, `.tool-versions` `node 22` |
| bun | `~/.bun/bin/bun` | `1.4.4` | matches `.tool-versions` |

Pinned environment variables: `VTK_DAFNY_BIN`, `VTK_Z3_PATH`, `VTK_DAFNY_VERSION`
are all **empty** — the flake devShell has not been entered in this context.

## 3. Readiness determination (truthful)

**NOT READY for native pinned qualification.** The exact missing premises:

1. `VTK_Z3_PATH` is unset and no `z3` executable exists on PATH, so the solver
   identity actually consumed by `dafny verify` cannot be shown to be the
   repository's pinned Z3 4.16.0 — "Dafny's bundled default solver" is NOT the
   pin.
2. Node resolves to `v26.0.0`, not the pinned major 22.
3. The available `dafny` is the ambient system binary, not the pinned flake
   derivation; the pinned devShell (`nix develop`) was NOT attempted in this
   quantum, so the historically observed C9 blockers (flake-registry symlink
   `Operation not permitted`, read-only fetcher-cache DB) are **historical, not
   re-verified** and are not claimed as current blockers.

Consequence: W4 (fresh `dafny verify`/`audit`, oracle rows, 14 mutants) and W6
(native `CURRENT`) cannot be qualified on the pinned toolchain. A locally
available Dafny 4.11.0 could produce explicitly-labelled LOCAL evidence, but it
cannot establish native pinned qualification and was not run here.

## 4. Exact operator action required

Provision the repository's pinned environment through its own contract — enter
the `tools/formal-verification` flake devShell (`dafny` 4.11.0 + `z3` 4.16.0 +
`nodejs_22`), or provide an equivalent provisioned pinned environment — and
export `VTK_DAFNY_BIN` / `VTK_Z3_PATH` from it. No pin, lock file, solver
setting or policy was changed to obtain readiness.
