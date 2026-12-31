# ACT-CLINEMM-IWAD-01-C20 — W0 custody record

Date: 2026-12-31. Owner: ACT-CLINEMM-IWAD-01-C20-Q03-Q11-ADVERSE-AND-NATIVE-CURRENT-CLOSURE-01.

## Repository custody (observed, never rewritten)

- origin: `git@github.com:s1onique/clinemm.git`
- branch: `main`
- ENTRY_HEAD: `dd183f79e12d69450119138677001930f0c38c29` (C19 W3 close)
- ENTRY_TREE: `2a267dad595fc59c801f14f39bbf4e9538d879f6`
- `git stash list`: 0 entries; `git worktree list`: 1 worktree (assigned root only)
- tracked/staged working tree clean at entry; no push/fetch/reset/rebase/clean/pop/branch
  switch performed in C20.

## C19 predecessor custody (read-only, sealed)

- C19 qualifying subject `9870cd95d2acd8d425229144fa2b39b1e8da349d` / tree
  `56525cdd1a58a3e408307889b46ef8a617eebf60`; C19 final evidence commit
  `24bb02493c8fa4f5ed6882d4d4c52ec60ca078a3`.
- The C19 evidence root
  `.factory/evidence/ACT-CLINEMM-IWAD-01-C19-Q-COVERAGE-AND-NATIVE-RECEIPT-ADMISSION-INTEGRITY-01`
  was appended to `IWAD01_SEALED_EXECUTION_ROOTS` (read-only custody) and removed
  from the native allowed IWAD evidence root
  (`SELECTIVE_IWAD01_C19_HISTORICAL_EVIDENCE_ROOT`); no historical evidence file
  was edited.

## C20 subject identities (actual, never predicted)

- W1/W2 qualification adapter + Q03/Q11 assertions:
  `8ffe0d10446ce4e5862256b5d962ce314e256aee` / tree `b7e296bce062f21aab51ad13e505649300869fcc`
- native IWAD evidence-root rebind to C20:
  `22e1822d9931723837011943194c79b0963d0def` / tree `fb93de09ae913dd4e4f9500ece5aa569ec3b0e4c`
- First native candidate (receiver REFUSED it — preserved P1 refusal evidence):
  subject `22e1822d9931723837011943194c79b0963d0def`, invocation
  `invocation-22e1822d9931/`, refusal reasons `PHASE_COMMAND_ARGS ADVERSE:9` and
  `PHASE_COMMAND_ARGS ADVERSE:13` (the two ablated C7 admission arms: the runner
  appends `--receipt` LAST, the source-owned descriptors listed `--receipt` first).
- P1 descriptor fix: `19b9f7be532b4043862adc56c98e4be078091593` / tree
  `480d8f51dd85b017c99a9cbe65bd45a1ff3359b5`
- P1 refusal evidence + descriptor fix committed:
  `4008db3b0686d371511bf515dd11d242b6b680c6` / tree `a3cdb2949207c611136c972b76937829fbd21cd7`
  ← **QUALIFYING SUBJECT**
- Native candidate + canonical accepted-index row:
  `eca5f4e380e7bf483d8b7ba958a3202f100fd6c8` / tree `664da44001b188082dca0a8a7062aba38b813cbe`

## Toolchain identity (pinned Nix dev shell; no standalone proof baseline)

dafny 4.11.0 (`/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny`),
z3 4.16.0 (`/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3`),
node v22.22.3 (`/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node`),
bun 1.4.4 (`~/.bun/bin/bun`), `tools/formal-verification/flake.lock`
sha256 `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`.
The user Nix cache is read-only in this host, so the pinned-environment preflight
used the authorized fresh `XDG_CACHE_HOME=/tmp/c20-xdg-cache`; the first attempt
without it was refused by the native preflight (`PINNED_ENVIRONMENT_NOT_RESOLVED`,
zero invocations, no evidence written).
