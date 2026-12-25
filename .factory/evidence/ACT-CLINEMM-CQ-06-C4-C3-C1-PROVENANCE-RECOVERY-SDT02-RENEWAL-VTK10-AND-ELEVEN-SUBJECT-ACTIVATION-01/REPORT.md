# ACT-CLINEMM-CQ-06-C4-C3-C1-PROVENANCE-RECOVERY-SDT02-RENEWAL-VTK10-AND-ELEVEN-SUBJECT-ACTIVATION-01

Terminal disposition: **D2 CQ06_C4_C3_C1_PROVENANCE_OR_RENEWAL_OR_ACTIVATION_PARTIAL**

Delivered and committed: W0, W1 (ESPC provenance recovery), W2a (SDT-02 narrow
supersession tooling), W2b (genuine selective SDT-02 renewal). BLOCKED at W3
(VTK-10) on an unchanged external prerequisite; W4 (eleven-subject activation)
deliberately NOT performed because the pre-activation 11/11 GREEN condition was
not reached — no stale subset was activated and no partial eleven-member claim is
made.

## W0 — admission and baseline (read-only)

- Authorized write root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- origin `git@github.com:s1onique/clinemm.git`; branch `main`
- entry HEAD `c679458ae7330e82ce7f0026e725a8bdeee9b8bf`, tree `da3ccf479600808dca284e6a84f03db1a009b568`; worktree clean (no tracked/staged dirt)
- sibling `clinemm-review` at the same HEAD/tree, clean
- preserved custody: `stash@{0}: daf01-wip`, `stash@{1}: WIP on main: b2bf0c6c1`; all pre-existing (prunable) worktrees preserved; nothing pruned, popped, reset or cleaned
- accepted index SHA-256 `9e7c548a4234c4389cd93cedd5de8945b3d68aa88d0248c3f884620c1c7b9dc9`, 11 entries; **all 11 indexed receipt digests verified byte-exact** against committed bytes
- execution commit/tree resolution at entry: `clinemm` resolved 10/11 — **ESPC `fc57a85f…` absent as an object** (missing object, not a byte mismatch); VTK07 and VTK10 already resolved
- strict incumbent nine-subject freshness at entry: CURRENT 8 / STALE 8 / UNKNOWN 7 / NOT_QUALIFIED 2 of 25 registrations; of the nine mandatory subjects 7 were CURRENT (ESPC UNKNOWN, SDT02 STALE)
- SDT-02 closure 772 recorded / 0 omissions; SDT-05 156 recorded; ESPC canonical roster 270. No roster growth justified.

## W1 — authentic provenance restored; VTK-07 and ESPC reused

Only the one missing object was recovered, by an exact local fetch from the
explicitly identified sibling repository:

- source `…/clinemm-review` → destination `…/clinemm`
- object: ESPC execution commit `fc57a85f61df3d42b9bda6775b36f0f6a1ba1427`, tree `d267d628acf69829dd6f21862d95fbbe4bbeb91f` (source tree verified before transfer)
- durable local provenance ref created: `refs/cq-provenance/espc02/fc57a85f61df3d42b9bda6775b36f0f6a1ba1427` (no pre-existing ref, nothing overwritten)
- destination HEAD before == after (`c679458ae…`), worktree clean, no source committed for provenance
- VTK-07 and VTK-10 objects already resolved locally → no transfer, no ref created

Post-restore measurement (unchanged tree): ESPC **CURRENT** / `ACCEPTED_INDEX_ENTRY` /
`MATCHED` / `COMPLETE_WHOLE_FILE` / zero reasons; VTK-07 CURRENT; SDT-05 CURRENT;
SDT-02 STALE (`INPUT_CHANGED`); VTK-10 STALE (`INPUT_CHANGED`). CURRENT 9 of 25.

## W2a — SDT-02 narrow supersession tooling (commit b9e0351f24b5369034c5e74751f4908a6d1b99d1)

- `tools/formal-verification/verification/sdt02.composed.campaign.ts`: fresh write identity rebound to this ACT (`SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID`, `SDT02_TRANSPORT_EVIDENCE_ROOT`); `SDT02_AUTHORIZED_HISTORICAL_READ_CONTEXTS` added with the exact predecessor tuple (acceptance `ACC-CQ03-SDT02-REVISION-SAFE-FORMATTER-07411289433e`, owner/root `ACT-CLINEMM-CQ-06-C3-C3-C2-SDT02-CQ-ENROLLMENT-AND-MANDATORY-ACTIVATION-01`, commit `b8db5d3668ded65e1179a8f5d66d306dc5946cd5`, tree `f085cf23e0efe5a1fdb1d0ddc8d9df7bc5318427`); the predecessor enrollment root appended to `SDT02_SEALED_EXECUTION_ROOTS`
- `tools/formal-verification/status/composed-proof-family.ts`: SDT-02 adapter gained `resolveAcceptedReadContext` mirroring the source-owned SDT-05 exact-tuple pattern (exact historical match required; mismatch/mixed refuses closed; a fresh acceptance must be confined to this ACT's root)
- `tools/formal-verification/status/selective-requalify.ts`: `SELECTIVE_SDT02_TRANSPORT_EVIDENCE_ROOT` moved to this ACT's root
- no historical-roster tag was introduced: the 772-path closure is complete at the observed HEAD

Discriminators added and green: `SDT02-W1-10` (predecessor readable only under its exact historical tuple; altered commit/tree, foreign root, traversal, root-itself, prefix-sibling, null acceptance/path and unknown acceptance all refuse closed; fresh acceptance admitted only inside this ACT's root under the fresh identity) and `SDT02-W1-11` (predecessor and standalone roots are sealed custody; fresh write pair is exactly this ACT's pair).

Pre-existing failures (NOT introduced here): `SDT02-W1-04`, `SDT02-W1-05`, `SDT02-W1-06` fail identically (6 pass / 3 fail) on a pristine detached worktree at `c679458ae` — verified by running the same suite in that worktree. They are state-dependent against the mutable live index and were not blanket-realigned.

## W2b — genuine selective SDT-02 renewal (commit 96df7bec3f1add7c414407919176b1f5db2a91ab)

One qualifying invocation on clean committed HEAD `b9e0351f…`, inside the pinned
offline devShell (`nix develop --offline path:./tools/formal-verification`), with
`bun` supplied from the ambient PATH (the pinned flake provides only dafny,
nodejs_22 and z3). Observed: Dafny 4.11.0, Z3 4.16.0, Node v22.22.3, Bun 1.4.4.

An earlier attempt returned `stage BLOCKED, executed=false, invocations=0`
(`PINNED_ENVIRONMENT_NOT_RESOLVED: 127`) because `bun` was absent from PATH in
the nested preflight; no execution and no artifacts resulted from it.

Receipt `invocation-b9e0351f24b5/campaign-receipt.json`:

- schema `SDT02_COMPOSED_PROOF_RECEIPT`, verdict `COMPOSED_PASS`
- phases: MODEL_VERIFY_AUDIT PASS (20 commands), ORACLE_GENERATION PASS (5), CORRESPONDENCE_WITNESS PASS (1), ADVERSE PASS (12) — **38 child commands, 49 phase artifacts**
- `FINAL_COMPOSED_QUALIFICATION` PASS, derived from the four required phases
- source inputs: 772 whole-file members before == after, zero drift, zero failures, closure fingerprint unchanged (`ffe3bfa24a9290cb91e63c87479355c5bb32a29bba0add63508a20f50a865691`)
- `worktreeCleanBefore`/`worktreeCleanAfter` true; qualifying subject head `b9e0351f…`, tree `6546070341622387cb7ffc8a931514178c59d240`
- receipt SHA-256 `83689621b5b8a4c1ab486e2fee4f7746b8d66f76729a6b0e91dd0b9001142ee1`
- new acceptance `ACC-CQ03-SDT02-REVISION-SAFE-FORMATTER-1214bf96a83e`, input fingerprint `771ca490bef31b7bbc67bccbac3ba9ffa6714153129ff26b2946a09b86a63864`, `supersedesAcceptanceId` = the predecessor acceptance
- accepted index 11 rows before and after; **only the SDT-02 row replaced**; the other ten rows and all their receipt bytes untouched

Post-acceptance strict nine-subject freshness on `96df7bec…` exits **0**:
CURRENT 10 / STALE 7 / UNKNOWN 6 / NOT_QUALIFIED 2 of 25; the incumbent nine
mandatory subjects are 9/9 CURRENT via `ACCEPTED_INDEX_ENTRY` with zero typed
reasons. VTK-10 is the only intended supported subject still STALE.

## W3 — VTK-10 NOT qualified (blocked external prerequisite)

The canonical compiled-artifact route requires the **Elm 0.19.2** compiler, a
resolved Node runner and compatible real writable Elm cache(s). Observed on this
host: `elm --version` = **0.19.1** (wrong version) and **no Elm cache** (`~/.elm`
absent). No cache substitution, no dependency downgrade and no repin were
performed, per the ACT. `vtk10.elm-obligation-eligibility` therefore remains
STALE with `INPUT_CHANGED`. No VTK-10 receipt, descriptor or artifact was
produced, and no installed-artifact claim is made.

## W4 — eleven-subject activation NOT performed

Pre-activation GREEN (strict 11/11 CURRENT) was never reached, so per the ACT the
11-member mandatory cohort policy was **not** changed. `ci-qualification.ts`
`CI_MANDATORY_COHORT_POLICY` remains the incumbent **nine** members, version
unchanged; no second roster, no auto-enrollment, no legacy-route change, no
gate/kernels or source-admission edit.

## W5 — verification actually executed

- `bun run verify:repository-hygiene` → PASS (27192 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths)
- `cd apps/vscode && bun run check-types` → exit 0
- focused SDT-02 suites: `selective-requalify.sdt02.test.ts` (new W1-10/W1-11 pass; three pre-existing state-dependent failures documented above)
- worktree clean at the recorded subjects
- no remote ref published, no push, no ruleset/required-check change, no VSIX build, no install, no live dogfood

## Reopen condition

Provide **Elm 0.19.2** plus compatible writable Elm cache(s) in the hosted
environment; then run the W3 canonical compiled-artifact qualification for
`vtk10.elm-obligation-eligibility` on a committed subject; then, on strict 11/11
CURRENT, perform W4 by appending exactly `VTK07_MULTI_TARGET_AGGREGATION_SUBJECT_ID`
/ `VTK07_MULTI_TARGET_AGGREGATION_CANONICAL_SCOPE` and `VTK10_CANONICAL_SUBJECT_ID`
/ `VTK10_CANONICAL_SCOPE` to `CI_MANDATORY_COHORT_POLICY` (version
`cq06-eleven-subject-mandatory-cohort-v1`) with focused load-bearing controls.
Remote provenance for the ESPC execution object and the hosted required status
check remain operator handoff.

