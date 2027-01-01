# ALM-05 C8 W5a — pinned native toolchain / solver identity (observed)

ACT: ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
Item: `c8-native-toolchain`

## Pin contract (discovered from repository source)

- `tools/formal-verification/verification/alm05.composed.campaign.ts:200-202`
  - `ALM05_PINNED_DAFNY_VERSION = "4.11.0"`
  - `ALM05_PINNED_NODE_MAJOR = 22`
  - `ALM05_PINNED_Z3_VERSION = "4.16.0"`
- `tools/formal-verification/flake.nix:26-38` — the pinned dev shell provides
  `pkgs.dafny`, `pkgs.nodejs_22`, `pkgs.z3` and exports
  `VTK_DAFNY_VERSION`, `VTK_Z3_PATH` (`${pkgs.z3}/bin/z3`) and `VTK_Z3_VERSION`.
- `tools/formal-verification/flake.lock` — nixpkgs `rev`
  `8c91a71d13451abc40eb9dae8910f972f979852f`.
- Repository toolchain: Bun `1.4.4` (package manager / task runner), Node >= 22.

## Observed on this host (actual invocations)

| Probe | Observed |
| --- | --- |
| `dafny --version` | `4.11.0` at `/run/current-system/sw/bin/dafny` (matches the pin) |
| `node --version` | `node: command not found` on PATH |
| `/opt/homebrew/bin/node --version` | `v26.0.0` (pin is major 22 — MISMATCH) |
| `~/.bun/bin/bun --version` | `1.4.4` (matches the repo toolchain pin) |
| `command -v z3` | `Z3_NOT_ON_PATH` |
| `printenv VTK_Z3_PATH` | unset |
| `printenv VTK_DAFNY_VERSION` | unset |
| `nix --version` | `nix (Nix) 2.34.8+1` at `/run/current-system/sw/bin/nix` |

`dafny` needs no Node and no PATH `z3` for `verify` / `audit` /
`run --target py`: the local W4 execution used the observed Dafny 4.11.0 and its
bundled solver and finished 33/0 (model), 1/0 (oracle), 0 audit findings and
exit 0 on the Python oracle.

## Exact missing prerequisite / route (the reason the pin is NOT satisfied)

`nix develop --offline --command echo` run from
`tools/formal-verification` FAILS BEFORE evaluating the shell:

```
warning: Git tree '/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm' is dirty
error:
       … while fetching the input 'git+file:///Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm'
       error: executing SQLite statement 'insert or replace into Cache(domain, key, value, timestamp) values
              ('gitLastModified', '{"rev":"38f5dffbfbe6062eee668c1f97c179d3e39c8cd3"}', ...)':
              attempt to write a readonly database,
              attempt to write a readonly database (in '/Volumes/UserData/Users/chistyakov/.cache/nix/fetcher-cache-v4.sqlite')
```

So the pinned dev shell cannot be entered through the ordinary `nix develop`
route:

- missing ACCESS: the per-user Nix fetcher cache DB
  `~/.cache/nix/fetcher-cache-v4.sqlite` is read-only for this execution
  identity, so Nix cannot record the `gitLastModified` cache row while
  fetching the `git+file` flake input of the authorized checkout;
- therefore `VTK_Z3_PATH` / `VTK_DAFNY_VERSION` are never exported, the pinned
  `nodejs_22` is never provisioned, and the pinned `z3` 4.16.0 solver path is
  never observable;
- the only Node available is `/opt/homebrew/bin/node` v26.0.0, i.e. NOT the
  pinned major 22.

Lawful resume condition (per the ACT's W5a constraint, no permission or host
override performed here): the operator resolves writability of the per-user Nix
cache (Nix documents per-user cache directory configuration) or explicitly
provisions an authorized supported cache/environment; after that the pinned
dev shell exports `VTK_Z3_PATH`/`VTK_DAFNY_VERSION` and the ALM-05 native
campaign can observe the pinned solver identity.

## Not done / not claimed

- No Nix cache permission change, no cache redirect, no `VTK_Z3_PATH` pointing at
  an unverified solver, no tool download or package install.
- No pinned-solver observation: the Dafny bundled solver identity was not
  printed by `dafny verify` (it does not report the solver path on the default
  output), and the normal route to `VTK_Z3_PATH` is blocked above.
- `c8-native-current` therefore remains open; this item records the exact
  missing executable/version/access/route, which is the item's other accepted
  settlement branch.
