# ACT-CLINEMM-TDP-01-C1 — Admission and custody

Scope: `ACT-CLINEMM-TDP-01-C1-PROJECTION-CONTRACT-AND-FORMAL-QUALIFICATION`.
Parent: `ACT-CLINEMM-TDP-01-COMMITTED-DECOMPOSITION-EVIDENCE-01` (immutable; no historical report or disposition rewritten).
Admission: GO for W0 (parent default structural-privacy claim remains under correction).
Delivery boundary: source qualification and repository delivery only; no VSIX packaging/install, GUI, live provider calls, live campaign, push or release.

## Actual checkout

- Repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Origin: `s1onique/clinemm`, branch `main`
- Delivery base observed: `dbd649458ecb53c5a018ae42f92d78e7f8b9ce22` (tree `e113e412de4c518ed67d97440e730df528ee34fa`)
- Parent TDP-01 subject `8265e30ab24a044d47ab8f8ca2eef884544d14a7` is an ancestor; its 5 TDP-01 files are byte-identical at the delivery base (`git diff 8265e30ab..HEAD -- <5 paths>` empty).
- Concurrent unrelated commits `d0f4a3bdf` and `dbd649458` (ACT-CLINEMM-AA-02) were preserved; they do not touch the C1 source paths.
- Protected stash `stash@{0}: On main: SEP01-baseline-vscode` is preserved.

## W0 reproduction status

R01 (model-authored token-like identifier survives), R02 (complete record exceeds byte cap), and R03 (duplicate identity returns complete) were reproduced RED in the new public-projection test before the W1 repair in the parent working sequence. The current v2 source is GREEN on the same R01–R03 assertions in `committed-decomposition.tdp01-c1.test.ts`.

## Delivery blocker at W4 (resolved in the delivery session)

The first execution session was denied writes to `clinemm-fourth/.git` (`index.lock` -> `Operation not permitted`), so W0–W3 stayed in the working tree. That session fabricated no commit.

The delivery session re-established the same checkout with `.git` writable and committed the exact ACT-owned set:

- ENTRY (delivery base) `dbd649458ecb53c5a018ae42f92d78e7f8b9ce22`, tree `e113e412de4c518ed67d97440e730df528ee34fa`
- SUBJECT (source/tests/proof) `c10afcb9aa4a59135a0827974776f7889e663f30`, tree `9aad88ae2ee9fb09bc53cd4e0737b405dc573b84`
- FINAL HEAD/TREE reported in the delivery report and in `raw/01-subject-custody.txt`
- Protected stash `stash@{0}: On main: SEP01-baseline-vscode` still present after delivery
- No push, no VSIX build/install, no GUI, no live provider call.
