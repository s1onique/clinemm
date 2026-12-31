# ACT-CLINEMM-IEBC-01-C9-C2 — W0 CUSTODY (local, authorized checkout)

Observed 2026-12-31 in the sole authorized execution root. Local observations only;
no sibling repository was inspected or executed.

## Authorized root and Git identity

- Authorized execution root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- `git rev-parse --show-toplevel` = `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Branch: `main`; remote `origin` = `git@github.com:s1onique/clinemm.git` (canonical equivalent accepted)
- ENTRY_HEAD = `cc0c2f863dac11ecf57f169914f06bf6e0b7f2d2`
- ENTRY_TREE = `c20f0d95595700dec7fd7268ce1d95a4ab13c2e3`
- `git status --porcelain=v1 --untracked-files=all` line count = **0** (clean tracked + index + untracked)
- `git stash list` = `stash@{0}: On main: SEP01-baseline-vscode` (protected stash **preserved**, no pop/reset/clean performed)
- `git worktree list` = this checkout at `cc0c2f863 [main]` plus four `prunable` entries under `/private/tmp/*` (not this root, untouched)
- Git operation markers: none (`MERGE_HEAD`, `REBASE*`, `CHERRY_PICK_HEAD`, `BISECT*`, `REVERT_HEAD`, `index.lock` all absent)

No unexpected tracked or staged dirt was present. `HALT_CUSTODY` was not triggered.

## Prior custody continuity (evidence only, not reconstructed)

- C9-C1 custody record preserved byte-exact and unmodified:
  `.factory/evidence/ACT-CLINEMM-IEBC-01-C9-C1-AUTHORIZED-CHECKOUT-NATIVE-QUALIFICATION-AND-CURRENT-CLOSURE-01/w0/CUSTODY.md`
- C9-C1 closed input manifest (34 paths) re-verified **byte-identical locally**:
  every path matched its recorded mode, blob, sha256 and size (`CONTINUITY_MISMATCH=0`).
- C9-C1 W1 registration commit `a5e4072a5292c07d52d4768239685ff4bbe83d1e` and W0 commit
  `bd1d12d3b` present in the preserved history; C9-C1 W2 never executed
  (no accepted receipt, no candidate, no CURRENT from C9-C1).
- C3/C6/C7/C8 IEBC evidence roots all present locally under `.factory/evidence/`
  (`ACT-CLINEMM-IEBC-01-C3-…/w4`, `…-C6-…/w2,w3`, `…-C7-…/w1,w2`, `…-C8-…/w0,w1,w2,w3`).
  No C7/C8 receipt was rewritten, duplicated or re-committed.

## Required canonical qualification inputs present as tracked files at ENTRY_HEAD

| path | mode | blob | sha256 | size |
| --- | --- | --- | --- | --- |
| tools/formal-verification/verification/iebc01c6.exact-subject.model.dfy | 100644 | 0886855c04fbee8f966dc47c1283bfe00b8aa6c5 | af645d1f2d8dc46f73959f9e1807a47564b64c0bf2c831c1a0db41e02e85da71 | 26335 |
| tools/formal-verification/verification/iebc01c6.oracle.harness.dfy | 100644 | 451aeb265f4442841fe1df8902f1b7d7e355e081 | 9d53380c7845d889ad804f78ab26202ded18ca83cfbd75aafc7ea8eb467d2b6b | 7245 |
| tools/formal-verification/verification/iebc01c6.semantic-mutants.ts | 100644 | edb191f0863ee34abb6eaeb59fd887886b052319 | 083f28d36b30d8454445904efa9d9a904287bfe5e1d042aeb2e20c31f8863013 | 17784 |
| tools/formal-verification/verification/iebc01c7.oracle.harness.dfy | 100644 | bea954db4955c973acd202965710e13a45d21178 | cf5bc6fed025b939a5615727c616e56c6c0768802cdc14a31a6e8461b91cc0c6 | 8697 |
| tools/formal-verification/verification/iebc01c7.x.roster.json | 100644 | f25486035d645e01e9b63ec7fe54d6038a2673e7 | dd11a25669d219c42c2254445730b701b45b8bff206e79d6ce0e4db8c7f24eff | 8542 |

Imported C3 model (tracked evidence object):

| path | mode | blob | sha256 | size |
| --- | --- | --- | --- | --- |
| .factory/evidence/ACT-CLINEMM-IEBC-01-C3-EXACT-BUDGET-AUTHORITY-AND-FORMAL-QUALIFICATION-CLOSURE-01/w4/iebc01c3.model.dfy | 100644 | fbae3b2babd8a820bc52148ac5a61926cf42f532 | aa6222df3723a831c0956f599f59cad664cde953682c199142ad04e4f65696cf | 16522 |

C8 scratch adverse generator (tracked):

| path | mode | blob | sha256 | size |
| --- | --- | --- | --- | --- |
| .factory/evidence/ACT-CLINEMM-IEBC-01-C8-SELECTIVE-CUSTODY-AND-NATIVE-CURRENT-CLOSURE-01/w3/scratch/make-mutants.ts | 100644 | 8d5f65360b1cb338d4adb64e4940c24287d55a91 | 5fc2e4d3208ff699a24cd588e5973c73a7ff472cd789597d3538e03ba398c479 | 3036 |

The complete closed input manifest (**43 paths**: `path|mode|blob|sha256|size`) is
`w0/input-manifest.txt` in this same directory. It is the C9-C1 manifest (34 paths,
all re-verified) plus the nine C9-C1-registered qualification artifacts this ACT is
authorized to repair: the campaign, roster, receipt parser, IEBC registration test,
`composed-proof-family.ts`, `registrations.ts`, `selective-requalify.ts`, the C3 model
and the C8 scratch generator.

## Frozen production authority modules (unchanged; PRODUCTION_DELTA=NONE)

| path | mode | blob |
| --- | --- | --- |
| apps/vscode/src/sdk/automatic-incident-persistence.ts | 100644 | d767e0bb835d974226ca358c5efdeea885d33480 |
| apps/vscode/src/sdk/incident-budget-policy.ts | 100644 | f59cadafd965167d9177a27febb9f9259472d2c8 |
| apps/vscode/src/sdk/automatic-incident-capture.ts | 100644 | 230d776c34dfc761d7d25b015716cf0ef717a0e3 |
| apps/vscode/src/sdk/automatic-incident-export.ts | 100644 | b95abed08c11a062b18b1831194d6af8275c692a |
| apps/vscode/src/sdk/automatic-incident-export-runtime.ts | 100644 | da37bc1c115cf1be98a4892af47cc60ba8721ec1 |
| apps/vscode/src/sdk/automatic-incident-export-sources.ts | 100644 | 7f628200be49496e5c9fa80b66505dc4ce0ee221 |
| apps/vscode/src/sdk/automatic-incident-build-identity.ts | 100644 | e70196f715bc3e8e427ab20da61583a9a0cd4d64 |
| apps/vscode/src/sdk/automatic-incident-consent.ts | 100644 | a76443af62022b163eb3f3e1489f5442a74f26af |
| apps/vscode/src/sdk/automatic-incident-containment-provenance.ts | 100644 | 7a1c285069fdd9f52cb545bf5ec49a97d306aedb |

## Existing subject (preserved, not rebuilt)

Registered sixth composed family `iebc01.c9.composed` is present in
`tools/formal-verification/status/composed-proof-family.ts`
(`COMPOSED_PROOF_FAMILY_ADAPTERS` = ESPC02, SDT05, SDT02, IWAD01, TWL_TL01,
IEBC01_C9_ADAPTER) and in `tools/formal-verification/status/registrations.ts`.
Binding kind `iebc01-c9-composed-proof-receipt`, scope
`IEBC01_C9_COMPOSED_SOURCE_QUALIFICATION`, schema
`IEBC01_C9_COMPOSED_QUALIFICATION_RECEIPT` v1.0.0, phases Q,F,M,X,ADVERSE with
derived FINAL. Prior registration tests passed; that establishes structural
registration only, not executable readiness or acceptance.

## Protected / LRI residue

The historical other-checkout LRI residue paths are absent from this checkout,
which is the expected local state. None was recreated, imported, staged or undone.
`git status` shows zero entries, so this checkout carries no unrelated working-tree
residue to snapshot.

## Toolchain observed (local only)

- `~/.bun/bin/bun --version` = `1.4.4`
- `/opt/homebrew/bin/node --version` = `v26.0.0`
- `dafny` resolves on PATH to `/run/current-system/sw/bin/dafny`
- `z3` is not on the bare PATH (resolved by the pinned environment, not by this ACT)

## Production / TWL delta

PRODUCTION_DELTA=NONE and TWL_DELTA=NONE at ENTRY_HEAD: no production module and no
TWL implementation/test/formal/binding/receipt file is modified by this ACT. The five
incumbent composed families, their campaign/roster/receipt modules and their accepted
receipts are conserved verbatim.
