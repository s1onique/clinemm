# W0-A custody and W0-B toolchain observation

## Custody (observed at entry and re-observed before commit)

| Fact | Value |
| --- | --- |
| repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| origin | `git@github.com:s1onique/clinemm.git` (expected s1onique/clinemm) |
| branch | `main` |
| ENTRY_HEAD | `c8c02a165b21c19eed40c113d579e3b0db0652a0` |
| ENTRY_TREE | `55feceafa6118448d6f01ab7ebb5706170e31006` |
| tracked/staged status | clean (no dirt) |
| active git operation | none (no MERGE/CHERRY_PICK/REBASE markers) |
| protected stashes | present (2: `daf01-wip`; `durable-job-observation` WIP) — untouched |
| foreign worktrees | present (prunable temp worktrees) — untouched |

Prior evidence preserved unmodified: SDT-01 / SDT-01-C1 / SDT-01-C2, SDT-02,
editor-write-scope, HAA-03 evidence. The frozen SDT-02 gate report was NOT
rewritten and its unexecuted gates are not claimed to have passed.

## Toolchain (context-bound)

| Observation | Meaning |
| --- | --- |
| cold-start `which bun node` | failed → **NOT_DETECTED_IN_CONTEXT** through the default PATH |
| PATH | `/Volumes/UserData/Users/chistyakov/.nix-profile/bin:/etc/profiles/per-user//bin:/run/current-system/sw/bin:/nix/var/nix/profiles/default/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin` |
| `dafny` | `/run/current-system/sw/bin/dafny` → **RESOLVED_AND_VERIFIED** 4.11.0 (on PATH) |
| `bun` | `/Volumes/UserData/Users/chistyakov/.bun/bin/bun` → **RESOLVED_AND_VERIFIED** 1.4.4 (operator-confirmed toolchain; absolute path, no PATH mutation) |
| `node` | `/opt/homebrew/bin/node` → **RESOLVED_AND_VERIFIED** v26.0.0 |

No package/tool install, no credential access, no PATH mutation, no recursive
home search. Absolute executable paths were used per command; the environment
was never widened. This is the successor toolchain correction (SDT-02 recorded
NOT_DETECTED_IN_CONTEXT and did not execute gates).
