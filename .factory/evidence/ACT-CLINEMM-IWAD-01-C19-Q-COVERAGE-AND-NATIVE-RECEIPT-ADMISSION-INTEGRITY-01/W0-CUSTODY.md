# ACT-CLINEMM-IWAD-01-C19 — W0 custody record

Date: 2026-12-30. Owner: ACT-CLINEMM-IWAD-01-C19-Q-COVERAGE-AND-NATIVE-RECEIPT-ADMISSION-INTEGRITY-01.

## Repository custody (observed, never rewritten)

- origin: `git@github.com:s1onique/clinemm.git`
- branch: `main`
- ENTRY_HEAD: `6688dd3edffce476c0fceb292190ea961585947a`
- ENTRY_TREE: `f138cc39c741f658c52d9f8c04c7d7c184ec5747`
- `git stash list`: 0 entries; `git worktree list`: 1 worktree (assigned root only)
- tracked/staged working tree clean at entry; no push/fetch/reset/rebase/clean/pop/branch switch performed in C19.

## C18 predecessor custody (read-only, sealed)

- C18 qualifying source: `76ae63277a7b7f07d05d7ed61821c6ce8c576d68`
- C18 evidence commit `c70f72b9ab17e5e15bb33cf4980cd7935a94439d` /
  tree `1010716ee56fdd53a18a63a3398253af9dd1d054`
- `.factory/evidence/ACT-CLINEMM-IWAD-01-C18-NATIVE-ORACLE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01/SHA256SUMS`
  verified with `shasum -a 256 -c`: **49 of 49 entries OK**, 0 failures.
- C18 evidence root appended to `IWAD01_SEALED_EXECUTION_ROOTS` (read-only custody);
  no historical evidence file was edited.

## C19 subject identities (actual, never predicted)

- First native invocation (receiver refuted it, kept as the observed P1 refusal):
  SUBJECT_HEAD `7a707581ae26100357c42f4ff5af595341964cbd`,
  SUBJECT_TREE `f89165e71518742fd6f047ac6de547488e69d4b1`,
  invocation `invocation-7a707581ae26/`.
- Corrected native invocation (the C19 candidate):
  SUBJECT_HEAD `9870cd95d2acd8d425229144fa2b39b1e8da349d`,
  SUBJECT_TREE `56525cdd1a58a3e408307889b46ef8a617eebf60`,
  invocation `invocation-9870cd95d2ac/`.

## Toolchain identity (pinned Nix dev shell; no standalone proof baseline)

dafny 4.11.0 (`/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny`),
z3 4.16.0 (`/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3`),
node v22.22.3 (`/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node`),
bun 1.4.4 (`~/.bun/bin/bun`), `tools/formal-verification/flake.lock`
sha256 `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`.

## Read-only status (after execution)

`selective-requalify.ts --ref 9870cd95d2acd8d425229144fa2b39b1e8da349d --human`
plan only: `iwad01.initial-work-allocation-determinism ... supported=true ready=REGISTERED`
(not CURRENT). No accepted index change; mandatory policy files byte-identical
(the C19 source delta is limited to `tools/formal-verification/status/iwad01.composed.receipt.ts`,
`.../status/selective-requalify.iwad01.test.ts`, `.../status/selective-requalify.ts`,
`.../verification/iwad01.composed.campaign.ts`, `.../verification/iwad01.composed.roster.ts`).
