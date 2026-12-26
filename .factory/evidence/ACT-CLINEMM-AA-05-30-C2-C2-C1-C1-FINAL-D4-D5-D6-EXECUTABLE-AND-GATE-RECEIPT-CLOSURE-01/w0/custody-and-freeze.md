# W0 — custody, freeze and preflight

## 1. Repository custody (read-only observation)

| fact | value |
| --- | --- |
| repo / root | `s1onique/clinemm`, `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| branch | `main` |
| ENTRY HEAD | `659693e13c964d14ad3cc67a03dbefc187e74150` |
| ENTRY tree | `c11a9d93065e7f1f1bf85ab4c547a777bac4f48c` |
| `git status --short` | empty (clean) |
| protected stashes | preserved, untouched: `stash@{0}` `daf01-wip`, `stash@{1}` `WIP on main: b2bf0c6c1` |

No fetch / push / switch / reset / rebase / merge / stash / clean was performed.
No unexpected tracked or staged dirt was observed.

## 2. Predecessor manifest — 11/11 verified on committed bytes

`shasum -a 256` of the eleven files named in
`.factory/evidence/ACT-CLINEMM-AA-05-30-C2-C2-C1-DIRECT-AUTHORITY-CORRESPONDENCE-CLOSURE-01/SHA256SUMS`
reproduced every recorded digest exactly (11/11 MATCH).

Predecessor scope preserved and NOT reopened: production repair R1/R2, D1/D2/D3/D7
direct observations, Q1/Q3a comparator corrections, 19/19 semantic mutation receipt,
22/22 predecessor sensitivity controls.

## 3. Toolchain discovered at use

| tool | result |
| --- | --- |
| `dafny --version` | `4.11.0` at `/run/current-system/sw/bin/dafny` |
| `bun` | **NOT on PATH** (`which bun` → not found) |
| `node` | **NOT on PATH**; nix node 24.19.0 available at `/nix/store/rzlg53qzyy6965hlgk65y7ymk7wd1g1k-nodejs-24.19.0/bin` |
| vitest | `apps/vscode/node_modules/.bin/vitest` v4.1.10 |

No installation and no speculative tooling change was performed.

## 4. Frozen formal subjects at ENTRY

Both the C2-C2 model and the C2-C2-C1 harness are byte-identical to the
predecessor receipt (the model digest frozen by the predecessor is reproduced by
the unchanged file). No model, harness, comparator or witness byte was modified
inside this ACT except the ADDITIVE successor comparator and the ADDITIVE
witness named in W1/W2.
