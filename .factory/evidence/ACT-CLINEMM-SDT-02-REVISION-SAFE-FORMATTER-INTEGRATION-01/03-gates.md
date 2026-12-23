# Mandatory host gates — recorded attempts

## Subject

| Fact | Value |
| --- | --- |
| ENTRY_HEAD | `765c235a7bb68dd9d85223a793284785e8c3650c` |
| SUBJECT_HEAD | `765c235a7bb68dd9d85223a793284785e8c3650c` (no production delta; only this ACT's evidence root was added) |
| Production delta | none |

Because this ACT produced **no production source change**, both mandatory gates
were attempted against the unchanged subject (ENTRY_HEAD). Neither could be
executed — see below.

## Repository hygiene

Command attempted (canonical, single command, no composition):

```
bun factory/scripts/check-repository-hygiene.ts
```

Result: **EXIT 127 — `zsh:1: command not found: bun`**
(job `cmd_my0pqeb6x49zpwpk`). Host toolchain diagnostic: readiness UNKNOWN;
no alternate execution is performed automatically.

## Extension typecheck

Process step attempted: discover the canonical command
(`grep -n 'typecheck' apps/vscode/package.json`) — exited 1 with no match, and
the toolchain probe `which -a bun bunx node` returned **exit 1 / all three not
found**. The canonical extension-typecheck gate therefore could not be
invoked.

## Environment observation

`echo "$PATH"` returned
`/Volumes/UserData/Users/chistyakov/.nix-profile/bin:/etc/profiles/per-user//bin:/run/current-system/sw/bin:/nix/var/nix/profiles/default/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin`
(job `cmd_my0pqgmtktzsq42t`). No `bun`, `bunx` or `node` binary resolves on
this PATH, and no package manager or dependency installation was attempted
(forbidden by the ACT: "Do not install dependencies or tools without separate
admission").

## Consequence

Both mandatory gates are **NOT_EXECUTED (toolchain unavailable)**. This is an
environment limitation, not a passing receipt. It is reported honestly and is
NOT claimed as a green gate. Per the ACT, "A failed gate is not a successful
terminal receipt"; here the gate did not run at all, and the terminal
disposition is already HALT on an independent, source-established blocker
(see `02-frozen-disposition.md`), so the gate could not change the outcome.

## Focused new suites / Dafny qualification / correspondence

Not run and not required to be run: W2 (production composition) and W3
(mandatory Dafny qualification and correspondence) are unreachable because the
W0 disposition is HALT_SCOPE_OR_AUTHORITY_UNAVAILABLE. No formal model was
written and no production decision path was changed to correspond to one.
