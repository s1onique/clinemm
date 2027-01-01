# C10 W0 — observed custody, frozen inputs, DAG readback, probe inventory

Status: PARTIAL ACT EVIDENCE (not a final D1 seal, not a partial bookend gate).
Classification: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM observation only. No LIVE claim.

## 1. Actual checkout custody (observed, read-only)

| Fact | Observed value |
| --- | --- |
| repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| origin | `git@github.com:s1onique/clinemm.git` |
| branch | `main` |
| HEAD | `4d40b36750e557b81aef657889b9fe1f8255d04f` |
| HEAD tree | `247e173219be4fe21314cbf7dfd13545737a3a93` |
| porcelain (`--porcelain=v1`) | exactly 1 entry, untracked only: `.factory/evidence/ACT-CLINEMM-CTX-01-C8-EMPTY-DIAGNOSTIC-ARTIFACT-AND-NATIVE-CURRENT-CLOSURE-01/` |
| in-progress git state | none: no `MERGE_HEAD`, `REBASE_HEAD`, `CHERRY_PICK_HEAD`, `rebase-merge`, `rebase-apply`, no `index.lock` |
| stashes | `stash@{0}: On main: SEP01-baseline-vscode` (protected, untouched) |
| foreign worktrees | 4 detached, all `prunable`, under `/private/tmp/…` (foreign, untouched) |

Preparation identities were **not** re-attained and not required. The live HEAD
advanced beyond the preparation pin: `91eb6f1e4ea32731d5c8176d670d1495cf21fcf5`
(C9 partial D2 delivery) **is** an ancestor of the live HEAD (`git merge-base
--is-ancestor` exit 0), while C9's reported
`81f87c07d5b212382d0c5cacd1bb2ccb27d190b5` is **not** an ancestor (exit 1).
No reset/rebase/pull/cherry-pick/stash was used.

Intervening commits on the live subject (newest first, first 12 observed):

```
4d40b3675 fix(ctx01c8): admit a PRESENT EMPTY diagnostic stderr at the typed roles and bind the fresh C8 execution identity
771e96544 evidence(ctx01c7): historical NOT_ACCEPTED ZERO_CREDIT failed-attempt custody
24a99dca5 OPD-03-C6 SEAL: sealed terminal report and SHA256SUMS for the C6 subject
4d3d39209 OPD-03-C6 NATIVE: bind the frozen E01-E26 disposition roster and the loaded Elm artifact digest into the receipt
e083ec567 NEGATIVE CONTROL RESTORE: restore the C6 native closure manifest byte-exact
840c99921 NEGATIVE CONTROL (temporary): forge the recorded digest of the C6 model while the file stays correct
76216289a NEGATIVE CONTROL RESTORE: restore the C6 native closure manifest byte-exact
a2280d056 NEGATIVE CONTROL (temporary): omit the load-bearing C6 model from the native closure manifest
370b7547a NEGATIVE CONTROL RESTORE: restore the C6 oracle roster byte-exact
ffae5113f NEGATIVE CONTROL (temporary): tamper a bound C6 input
ddac32147 OPD-03-C6 NATIVE: register the versioned full C6 successor native subject with an explicit solver identity
9cbbaf85d OPD-03-C6 FORMAL: bind the loaded artifact bytes and the roster order
```

The untracked CTX-01-C8 evidence root is **foreign untracked data** (a different
ACT's evidence root, not produced by C10). It is recorded here and left
completely untouched (no add, no clean, no modification).

## 2. Frozen C9 evidence (committed blobs, manifest verified)

Evidence root
`.factory/evidence/ACT-CLINEMM-OPD-02-C9-RECEIPT-BINDING-INDEPENDENT-QUALIFICATION-AND-NATIVE-CURRENT-01/`
members observed: `REPORT.md`, `SHA256SUMS`, `W0-custody-and-readiness.md`,
`W1-drift-controls-and-environment-regression.md`,
`W1-receipt-binding-and-complete-dispatch.md`, `W4-ctx-owner-segment-absence.md`.

`SHA256SUMS` declares paths relative to its own evidence root and excludes
itself. Verified in place: `shasum -a 256 -c SHA256SUMS` → all 5 entries `OK`,
exit 0. No artifact beyond the 6 files actually present is expected.

## 3. Frozen input byte identities (observed, sha256)

Formal-verification environment manifests (all committed, none edited by C10):

```
45dc9b93ea5c1a9abcadb8c9fe4a9ed8d1c6812c495e5329906d61955c65505b  tools/formal-verification/flake.nix
28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8  tools/formal-verification/flake.lock
bc4941ed93b4556f8a255c25e9116ca00c9290b6888ce1a29fab1063c5776df6  tools/formal-verification/package.json
2cff087794adce98b917143c84d034c36b2802dc755dbf624f27ce0317dbbf7e  tools/formal-verification/package-lock.json
1a812c345253e738eea27d30c98ba41419bc664674ecbc9bd287c97045ad679b  tools/formal-verification/qualify.sh
```

C9 qualification sources (frozen, must not be edited by C10):

```
e599eae7fe28df457eb82a71055b740305b0414d28cb5cd7b84965ce0a027a75  verification/opd02c9.receipt-binding.ts
b92d2daece6f2c47f9082dd8fbf111fd2efac5c758a9cba5fb6561d7e0b5d53a  verification/opd02c9.trusted-invocation.ts
c5c02a8f167daf1688e638757d4a7ecc54982eee19b6fec3b67e8c84e2e563cc  verification/opd02c9.controls.ts
2f108eec708a896c717a6f7790a37c287afb4b0522987875fe7770ed0dc82ab8  verification/opd02c9.replay.ts
66f17d9851fc2610f4a605bd8430ad555a96446ca41657466c8b7100246f64a7  verification/opd02c9.drift-controls.ts
```

Observed C7/C8/C9 evidence roots present in the working tree (all committed):
`ACT-CLINEMM-OPD-02-C7-…`, `…-C8-…`, `…-C9-…` (plus C1–C5 and the TOTAL root).
Frozen formal model (no C10 edit is permitted): `opd02.pause-authority.dfy`,
`opd02c1.compiled-oracle.harness.dfy`, `opd02c4.transport.dfy`,
`opd02c6.transport.harness.dfy`; their byte hashes are recorded in the
PROOF-AUDIT phase receipts together with fresh per-file verify/audit.

## 4. Fresh independent C10 DAG (read back from the ledger)

Root `root` children proposed in one additive breakdown. Each independent lane
has its own allocation and acceptance predicate, and no independent lane is
serialized behind drift completion except where the honest prerequisite exists:

```
c10-w0-custody            (—)
c10-env-locked-deps       (W0)
c10-drift-executable      (ENV)
c10-registration          (W0)
c10-native-env            (W0)
c10-proof-audit           (W0)
c10-executable-mutants    (ENV, DRIFT)
c10-ctx-consume           (W0)
c10-integrated-native     (ENV, DRIFT, REGISTRATION, NATIVE-ENV, PROOF-AUDIT, EXECUTABLE-MUTANTS, CTX)
c10-accept-current        (INTEGRATED-NATIVE)
c10-final-seal            (ACCEPT-CURRENT)
repository-hygiene        (host predefined; scheduled last)
extension-typecheck       (host predefined; scheduled last)
root                      (bounded D1 conjunction)
```

Acyclic by construction: every edge points forward from W0, and the only joins
are at `c10-integrated-native` and after. A refusal of ENV or CTX cannot block
REGISTRATION or PROOF-AUDIT.

## 5. Short probe inventory

* `tools/formal-verification/node_modules` currently exists as a **real
  directory** (observed `drwxr-xr-x`, 69 entries) — not the C9 dangling symlink.
  This is a presence/type observation only, **not** a resolution or build
  success.
* Frozen C9 drift script roster **rediscovered from the frozen bytes**
  (`opd02c9.drift-controls.ts`): exactly **14** `check()` invocations, not 16.
  The 16-labelled figure includes two mixed guard/proof-of-change labels the
  script does not itself label as arms. Actual roster:
  `baseline_green`, `driver_real_bytes_retained`, `driver_clean_passes_guard`,
  `driver_bytes_really_changed`, `driver_drift_detected`,
  `artifact_replaced_same_path`, `artifact_replacement_detected`,
  `artifact_disappearance_detected`, `closure_self_consistent`,
  `closure_drift_detected`, `closure_absence_detected`,
  `fresh_rerun_still_green_after_scratch_mutation`,
  `fresh_rerun_semantics_unchanged`, `tracked_closure_unmutated`.
  The script header states honestly that these are real byte-level checks whose
  mutation happens **after** the runner completed — NOT mid-invocation injected
  drift inside a running dispatch. C10 preserves that distinction.
* The two C9 RED residuals are exactly the two fresh-rerun arms
  (`fresh_rerun_still_green_after_scratch_mutation`,
  `fresh_rerun_semantics_unchanged`). C9's runner reported an actual
  `C9_TRANSPORT_BUILD_EXIT:3` caused by a missing `bignumber.js`, i.e. a
  dependency-availability failure, not a demonstrated semantic defect.

## 6. Custody conclusion

Frozen C7/C8/C9 qualification sources, production and Elm policy inputs and the
formal model are unmodified on the live subject; the C9 evidence manifest
verifies from its committed blobs; the working tree carries only one foreign
untracked evidence directory that is left untouched. W0 admits the independent
lanes ENV, REGISTRATION, NATIVE-ENV, PROOF-AUDIT and CTX-CONSUME.
