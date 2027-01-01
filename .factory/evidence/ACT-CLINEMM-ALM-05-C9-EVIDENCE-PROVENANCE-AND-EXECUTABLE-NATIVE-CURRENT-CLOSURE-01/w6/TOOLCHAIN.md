# ALM-05 C9 W6 — pinned native environment and solver identity (observed)

ACT: `ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01`
Item: `c9-toolchain`
Class: **OBSERVED on the actual host** (direct invocations). Readiness is recorded
as **BLOCKED with exact premises**, not as ready. LIVE_BEHAVIOR_NOT_OBSERVED.
PUSH=NONE.

## 1. Pin contract (repository source, not assumed)

| Pin | Value | Source |
| --- | --- | --- |
| Dafny | `4.11.0` | `verification/alm05.composed.campaign.ts` `ALM05_PINNED_DAFNY_VERSION` |
| Node major | `22` | same file `ALM05_PINNED_NODE_MAJOR` |
| Z3 | `4.16.0` | same file `ALM05_PINNED_Z3_VERSION` |
| nixpkgs rev | `8c91a71d13451abc40eb9dae8910f972f979852f` | `tools/formal-verification/flake.lock` (observed lines 9 and 15) |
| Repo runtime | Bun `1.4.4`, Node >= 22 | repo `AGENTS.md` |

## 2. Actual observations (this host, direct commands)

| Probe | Observed | Verdict against pin |
| --- | --- | --- |
| `dafny --version` | `4.11.0`, at `/run/current-system/sw/bin/dafny` | **MATCH** |
| `dafny verify tools/formal-verification/verification/alm05.typed-policy-refusal.dfy` | `Dafny program verifier finished with 33 verified, 0 errors`, rc=0 | verification **works** — Dafny resolves its own bundled solver |
| `command -v z3` | `NO_Z3` | **NOT RESOLVED** on PATH |
| `printenv VTK_Z3_PATH` | UNSET | pinned devShell export absent |
| `printenv VTK_DAFNY_VERSION` / `VTK_Z3_VERSION` | UNSET | pinned devShell exports absent |
| `command -v node` | `NO_NODE_ON_PATH` | Node not on PATH |
| `/opt/homebrew/bin/node --version` | `v26.0.0` | **MISMATCH** (pin is major 22) |
| `~/.bun/bin/bun --version` | `1.4.4` | MATCH |
| `command -v nix` | `/run/current-system/sw/bin/nix` | present |
| `nix develop --offline tools/formal-verification -c sh -c '…versions…'` | `error: creating symlink "/Volumes/UserData/Users/chistyakov/.cache/nix/flake-registry.json.tmp-45420-16807" -> "/nix/store/1lkcg3fdn9ha9gww4nj6x0fxm58l0pdq-flake-registry.json": Operation not permitted` | pinned devShell **cannot be materialised** in this environment |

## 3. Readiness disposition

**Native toolchain readiness is BLOCKED**, with these exact unresolved premises:

1. The pinned devShell (`nix develop --offline tools/formal-verification`) cannot
   be entered: Nix fails creating the flake-registry symlink in
   `~/.cache/nix` (`Operation not permitted`). The pinned `VTK_*` exports are
   therefore unavailable (all three observed UNSET).
2. Z3 `4.16.0` is not resolved (`z3` absent from PATH, `VTK_Z3_PATH` unset); the
   solver identity used by Dafny is its own bundled solver — the pinned `4.16.0`
   solver is **not** independently observed.
3. Node major `22` is not available: no `node` on PATH and
   `/opt/homebrew/bin/node` reports `v26.0.0` (pin mismatch).

What IS established: Dafny `4.11.0` (the pinned version) is present and actually
verifies the frozen ALM-05 model green (`33 verified, 0 errors`, rc=0). Bare PATH
absence of `z3` is therefore explicitly **not** treated as "Dafny has no solver".

## 4. Consequence

- `c9-native-current` remains blocked (a genuine accepted ALM-05 receipt plus
  strict CQ `CURRENT` requires the observed tool/solver contract).
- Independent work proceeds; no toolchain downgrade, no unapproved cache
  redirection, no permission bypass and no unverified solver envvar was used to
  obtain these observations.
