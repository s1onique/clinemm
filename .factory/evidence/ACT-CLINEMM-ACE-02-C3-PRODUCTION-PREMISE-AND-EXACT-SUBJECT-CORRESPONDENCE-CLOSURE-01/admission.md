# ACE-02-C3 W0 — admission

ACT: ACT-CLINEMM-ACE-02-C3-PRODUCTION-PREMISE-AND-EXACT-SUBJECT-CORRESPONDENCE-CLOSURE-01
Discovered root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
Branch: `main` — origin `git@github.com:s1onique/clinemm.git`

## ENTRY identity

- ENTRY_HEAD = 1abd1e4462fc80ee1b99e3ca066015973569b8db
- ENTRY_TREE = ad2b39a20619efe5c44cc0071de8596538e60e9b
- Parent ACE-02-C2 seal lineage present in the first-parent chain
  (09bbabb39, 8cec35fca, aaadd57d4, 65184cefc, 1abd1e446).

## Worktree custody at admission

- `git status --short` — clean (no tracked dirt, no untracked files).
- Protected stash preserved: `stash@{0}: On main: SEP01-baseline-vscode`.
- Foreign prunable worktrees left untouched (`/private/tmp/acos-base-0f9`,
  `/private/tmp/ci03-absence`, `/private/tmp/ci03-red`, `/private/tmp/wt-bjcc04c1`).
- No reset, clean, stash/pop, rebase, checkout or fetch was performed.

## Parent manifest verification

`shasum -a 256 -c` over
`.factory/evidence/ACT-CLINEMM-ACE-02-C2-AUTHORIZATION-LATTICE-AND-CAUSAL-RECEIVING-QUALIFICATION-01/SHA256SUMS`
(32 entries) — all 32 OK. Worktree was clean at verification time, so the
admitted bytes are the committed Git blobs. Key frozen parent digests confirmed:
command-policy.ts 3256d795…, command-risk.ts d742189b…,
command-policy-types.ts 251c4c06…, ace02c2.argv-authorization.dfy 664ead11…,
ace02c2.correspondence-harness.dfy 913eeb7a…,
ace02c2.correspondence.manifest.json ea0f00a6…,
ace02c2.correspondence-check.ts f4040bd0…, ace02c2.mutants.ts 53ca81e2…,
ace02c2.oracle-run.ts 60321ea0….

Frozen corpus copies were NOT imported, appended or rewritten:
CORPUS_DELTA=NONE. Existing formal models are unchanged:
EXISTING_FORMAL_MODEL_DELTA=NONE.

## Ledger obligations allocated

root (semantic attestation), repository-hygiene, extension-typecheck,
c3-capture → c3-correspondence → c3-seal, plus c3-formal. Child completion
conditions were declared with machine-checkable `structure:` markers under this
evidence root.

## Toolchain

Bun was already verified in this environment (1.4.4) and used as
`~/.bun/bin/bun` for every command. Dafny was NOT invoked: no fresh formal
verify/audit and no fresh compiled oracle run were performed in this ACT, and
that limitation is recorded in `w4/report.md`.

## Production delta

PRODUCTION_DELTA=NONE. No production guard, policy, parser or route was changed.
The E2 premise mismatch was measured at the real seams and the shipped guard was
found CONSERVATIVE for the reproduced class (`w1/premise-map.md` P2), so no
corrective production edit and no causal ablation were required or performed.
