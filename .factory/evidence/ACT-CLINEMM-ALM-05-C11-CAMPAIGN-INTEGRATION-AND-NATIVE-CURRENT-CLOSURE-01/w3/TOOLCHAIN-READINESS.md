# ACT-CLINEMM-ALM-05-C11 — W3 PIN CONTRACT AND ACTUAL TOOLCHAIN READINESS

Designation: **PARTIAL / D2**. Root UNATTESTED.

All facts below were observed on this host in this ACT session. No pin, lockfile
or global Nix state was modified.

## 1. Pin contract (read)

| Artifact | Bytes | SHA-256 |
| --- | --- | --- |
| `tools/formal-verification/flake.nix` | 1666 | `45dc9b93ea5c1a9abcadb8c9fe4a9ed8d1c6812c495e5329906d61955c65505b` |
| `tools/formal-verification/flake.lock` | 593 | `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8` |

`.tool-versions` (content exactly):

```
bun 1.4.4
node 22
```

The devShell in `flake.nix` provides `pkgs.dafny` and `pkgs.z3` and EXPORTS the
native binding variables the phases consume:

- `VTK_DAFNY_VERSION="$(…/bin/dafny --version)"`
- `VTK_Z3_PATH="${pkgs.z3}/bin/z3"`
- `VTK_Z3_VERSION="$(…/bin/z3 --version | head -1)"`

Declared pins in source (`alm05.composed.campaign.ts`): `ALM05_PINNED_DAFNY_VERSION = "4.11.0"`,
`ALM05_PINNED_Z3_VERSION = "4.16.0"`, `ALM05_PINNED_NODE_MAJOR = 22`.

## 2. Native selection / readiness code (read)

`selectAlm05PinnedEnvironment(hostEnv)` in `alm05.composed.driver.ts` (lines 449-471)
forwards a FIXED allow-list and records the rest as `"absent"`:

`PATH`, `VTK_DAFNY_BIN`, `VTK_DAFNY_VERSION`, `VTK_Z3_PATH`, `VTK_Z3_VERSION`,
`VTK_BUN_BIN`.

Consumers of `VTK_DAFNY_BIN` (observed by grep): `alm05.oracle.runner.ts`,
`alm05.mutation.roster.ts`, `alm05.composed.driver.ts`. The `MODEL_VERIFY_AUDIT`
phase children invoke `dafny` by bare name, so the pinned binary must be the one
resolving from the forwarded `PATH`.

## 3. Actual readiness observed on this host

| Probe | Observed | vs pin |
| --- | --- | --- |
| `dafny` | `/run/current-system/sw/bin/dafny`, `--version` → **4.11.0** | **MATCH** (pinned 4.11.0) |
| `z3` | **NOT on PATH** (`command -v z3` empty) | **MISSING** (pinned 4.16.0) |
| `nix` | `/run/current-system/sw/bin/nix`, `nix (Nix) 2.34.8+1` | present |
| `bun` | `~/.bun/bin/bun` → **1.4.4** | **MATCH** (`.tool-versions` 1.4.4) |
| `node` | `/opt/homebrew/bin/node` → **v26.0.0** | **MISMATCH** (pinned 22) |
| `VTK_DAFNY_BIN` | absent | not exported |
| `VTK_DAFNY_VERSION` | absent | not exported |
| `VTK_Z3_PATH` | absent | not exported |
| `VTK_Z3_VERSION` | absent | not exported |
| `VTK_BUN_BIN` | absent | not exported |

`PATH` = `…/.nix-profile/bin:/etc/profiles/per-user//bin:/run/current-system/sw/bin:/nix/var/nix/profiles/default/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin`.

## 4. Verdict — native readiness NOT established

The host is Nix-managed and its `dafny` happens to match the declared pin, but
native readiness is **NOT** established:

1. **`z3` is absent** and `VTK_Z3_PATH` / `VTK_Z3_VERSION` are not exported, so
   the pinned solver identity the native contract requires cannot be observed.
2. **Node is v26.0.0 against the declared pin 22** — a version mismatch, not a
   pin adjustment C11 may make.
3. **The flake devShell was not entered**, so no `VTK_DAFNY_BIN` /
   `VTK_DAFNY_VERSION` / `VTK_Z3_PATH` / `VTK_Z3_VERSION` binding exists for the
   phases to consume. Exporting guessed values is explicitly not readiness.
4. `selectAlm05PinnedEnvironment` would forward NONE of the VTK variables today
   and would record them all as `absent`.

Per the ACT: "If operator action required, precise prerequisite and independent
work continues" and "Do not claim readiness from exported guessed VTK paths."

## 5. Exact operator prerequisite (the lawful unblock)

Provide a pinned, authorized, executable environment in which all of the
following hold simultaneously, WITHOUT altering the repository pins, lockfiles,
solver or global Nix state:

1. the `tools/formal-verification` devShell (locked by `flake.lock`) is entered or
   equivalently provisioned, supplying `dafny 4.11.0` AND `z3 4.16.0`;
2. `VTK_DAFNY_BIN`, `VTK_DAFNY_VERSION`, `VTK_Z3_PATH`, `VTK_Z3_VERSION` and
   `VTK_BUN_BIN` are actually exported and point at those real executables;
3. `node` resolves to major **22**;
4. a writable per-user Nix cache is available if the locked store paths must be
   fetched (Nix supports `NIX_CACHE_HOME` / `XDG_CACHE_HOME`; this ACT did not
   alter global Nix state or access modes and performed no privilege escalation).

No disk-wide search was repeated and no `/nix/store` listing was performed.

## 6. Consequence for the other obligations

W4 (fresh verify/audit + 13-row oracle + 14 intended mutant kills), W5 (complete
joined D/E/R/V/T correspondence) and W6 (genuine native campaign, accepted
receipt/index, strict target `CURRENT`) all consume this pinned environment and
are therefore **blocked by this single external prerequisite**. W1a/W1b/W1d work
and the evidence account proceeded independently of it, as the ACT schedules.
