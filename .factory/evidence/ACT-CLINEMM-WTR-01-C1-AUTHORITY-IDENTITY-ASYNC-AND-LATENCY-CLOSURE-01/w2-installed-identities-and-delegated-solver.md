# W2 — Installed tool identities, provenance, and the DELEGATED solver

ACT: `ACT-CLINEMM-WTR-01-C1-AUTHORITY-IDENTITY-ASYNC-AND-LATENCY-CLOSURE-01`
Subject: working tree on top of `b98b06a2ce0ffe2a3f99d3aebde579028739fa73` (ENTRY_HEAD).
No installation, no upgrade, no global PATH write, no disk sweep, no home sweep.

## 1. Observed installed identities (NOT fixture identities)

Each location was recovered from TRACKED repository evidence — the repository
toolchain pins and the incumbent gate's own receipts — never from a filesystem
search. Each version below is the tool's own `--version` output observed in this
session.

| tool | observed identity | canonical path | provenance of the location |
| --- | --- | --- | --- |
| bun | `1.4.4` | `<repo>/node_modules/.bin/bun` | `.tool-versions` `bun 1.4.4`; root `package.json` `packageManager: bun@1.4.4`, `engines.bun 1.4.4` |
| node | `v22.22.3` | `/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node` → resolves to `/nix/store/kxh0486km1qyc5xs63y0ps8d30psp7pg-nodejs-slim-22.22.3/bin/node` | `.nvmrc 22`, `.tool-versions node 22`, `engines.node >=22`, `GATE_PINNED_NODE_MAJOR 22`; path from `tools/formal-verification/verification/tdi01.c3-w6-native-route-evidence.md` |
| z3 | `Z3 version 4.16.0 - 64 bit` | `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3` | `GATE_PINNED_SOLVER_VERSION 4.16.0`, `ALM05_PINNED_Z3_VERSION 4.16.0`; path from the same incumbent evidence file |
| dafny | `4.11.0` | `/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny` | `tools/formal-verification/flake.nix` pins the nixpkgs rev `8c91a71d13451abc40eb9dae8910f972f979852f` (Dafny 4.11.0 + nodejs_22 + z3); path from the same incumbent evidence file |

The node store path is a SYMLINK CHAIN: the declared `.../bin/node` resolves into
a different store directory (`nodejs-slim-22.22.3`). This is a real instance of
the R3 canonical-target-vs-declared-path situation, and it is why the operator
admits the CANONICAL executable directory.

**Fixture identities are a different evidence class.** The witnesses
(`wtr01c1.authority-identity-async.witness.test.ts`,
`wtr01.workspace-toolchain-resolution.*.test.ts`) use INERT shell shims that print
`v26.0.0`, `1.4.4`, `AMBIENT-SUBSTITUTE`, `v0.0.0-unintended`. Those are synthetic
identities and are never presented as installed-tool execution.

## 2. Dafny's delegated solver — OBSERVED, not inferred

The selected Dafny distribution was inspected (bounded inspection of the selected
distribution, as the ACT permits):

- `/nix/store/n51w75...-Dafny-4.11.0/` contains only `bin/` and `lib/`.
- `lib/Dafny/z3` does NOT exist (`test -d` → absent): this distribution carries
  **no bundled z3 directory**.
- `dafny verify --help` exposes `--solver-path <solver-path>` ("Can be used to
  specify a custom SMT solver to use for verifying Dafny proofs") and
  `--solver-plugin`, i.e. the effective solver is external to the distribution.

So the solver was read out of **Boogie's own trace**, independently of the
verifier exit status:

```
$ PATH=/usr/bin:/bin /nix/store/n51w75...-Dafny-4.11.0/bin/dafny verify \
      --boogie /trace tools/formal-verification/verification/mcp-static-connection-routing.dfy
[TRACE] Using prover: /nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3
[TRACE] Using prover: /nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3
[TRACE] Using prover: /nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3
[TRACE] Using prover: /nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3
[TRACE] Using prover: /nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3

Dafny program verifier finished with 5 verified, 0 errors
```

**Discriminating detail:** the `PATH` in that run is `/usr/bin:/bin` — it contains
NO `z3` at all. A prior run with the same model and
`PATH=<z3-4.16.0>/bin:/usr/bin:/bin` produced the identical result, so a
PATH-only comparison was NOT decisive; the decisive observation is the trace line
naming the exact absolute prover path pointing into the pinned
`z3-4.16.0` store directory. This is the nix-propagated `pkgs.z3` build input of
the pinned Dafny package, i.e. **delegated, not embedded** and **not a standalone
PATH capability**.

Answering the ACT's question directly: the absence of `z3` on the ambient PATH is
**not** proof of a missing solver. The effective solver is
`/nix/store/0zi7...-z3-4.16.0/bin/z3` (Z3 4.16.0), the same build the repository
pins, reached by delegation from Dafny 4.11.0.

## 3. Real receiving launch outcomes

`apps/vscode/src/sdk/wtr01c1.real-tool-identity.witness.test.ts` drives the
CORRECTED managed-launch receiving seam (`CommandJobManager` with an operator
authority context that pins each installed executable's exact version AND exact
sha256 content identity, plus the admitted canonical directory). Result: **6/6
passed**.

| realised launch | outcome |
| --- | --- |
| `node --version` | exit 0, stdout `v22.22.3` |
| `bun --version` | exit 0, stdout `1.4.4` |
| `z3 --version` | exit 0, stdout `Z3 version 4.16.0 - 64 bit` |
| `dafny --version` | exit 0, stdout `4.11.0` |
| `dafny verify --boogie /trace <existing model>` | exit 0, stdout contains `5 verified, 0 errors` AND `Using prover: /nix/store/0zi7...-z3-4.16.0/bin/z3` |

The model verified is an EXISTING legitimate model delivered by the repository
(`tools/formal-verification/verification/mcp-static-connection-routing.dfy`); no
new formal model was introduced.

One real refusal was also observed on the way and fixed at the TEST level (not by
widening authority): admitting `realpath(dirname(executable))` instead of
`dirname(realpath(executable))` produced the typed refusal
`workspace-toolchain-unavailable: code=NOT_AUTHORIZED reason=tool_directory_not_admitted:node`,
which is the authority gate correctly refusing an unadmitted canonical directory.
