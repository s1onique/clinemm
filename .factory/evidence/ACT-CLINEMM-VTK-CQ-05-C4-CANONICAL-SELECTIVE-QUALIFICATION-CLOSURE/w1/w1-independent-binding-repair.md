# W1 — Independent v2 canonical acceptance binding (bounded repair, source committed)

Repair commit: `41317d9cd5d1212c1ab73fdb34e106ee43e76123` (tree
`f8297926d9e4921a5b5410f054fae4879e8fe0ee`).

New module `tools/formal-verification/status/canonical-artifact-binding.ts`
(added to `VTK10_CANONICAL_BUILD_INPUTS` as role `independent-binding-recipe`,
so it is part of the committed required-input closure):

- `deriveElmSourceMembership`: exact Elm source membership derived from the
  COMMITTED `elm.json` `source-directories` + committed Git tree listing
  (recursive `*.elm`); an added or deleted `.elm` file changes the membership;
  an unresolvable membership returns `null` and refuses.
- `requiredBuildInputPaths`: static build roster UNION dynamic membership.
- `buildCanonicalObservation`: independent observation of the evaluated subject
  (subject commit/tree, committed blob digests, committed dependency commitment,
  committed `elm.json`, selected index entry, raw evidence digests).

`parseCanonicalArtifactReceipt` (v2 only) now refuses unless the independent
observation agrees:

- `DESCRIPTOR_INDEPENDENT_OBSERVATION_UNAVAILABLE` when no observation exists.
- `DESCRIPTOR_SUBJECT_COMMIT_NOT_OBSERVED` / `DESCRIPTOR_SUBJECT_TREE_NOT_OBSERVED`
  (descriptor provenance must equal the evaluated subject) and
  `DESCRIPTOR_INDEX_SUBJECT_MISMATCH` against the selected accepted-index entry.
- `DESCRIPTOR_ELM_MEMBERSHIP_UNOBSERVABLE`, `DESCRIPTOR_ELM_SOURCE_MEMBER_UNRECORDED`,
  `DESCRIPTOR_REQUIRED_INPUT_UNOBSERVABLE`, `DESCRIPTOR_INPUT_NOT_COMMITTED`.
- Closure fingerprints recomputed from the OBSERVED committed digests:
  `DESCRIPTOR_BUILD_CLOSURE_NOT_COMMITTED`, `DESCRIPTOR_PROOF_CONSUMER_CLOSURE_NOT_COMMITTED`.
- External dependency commitment independently parsed from the committed file:
  `DESCRIPTOR_EXTERNAL_COMMITMENT_UNOBSERVABLE`, `..._NOT_OBSERVED`,
  `DESCRIPTOR_EXTERNAL_PACKAGE_SET_MISMATCH`, `..._PACKAGE_NOT_COMMITTED`,
  `..._PACKAGE_DIFFERS_FROM_COMMITMENT`, `DESCRIPTOR_EXTERNAL_SET_FINGERPRINT_NOT_COMMITTED`,
  `DESCRIPTOR_RESOLVER_ELM_JSON_UNOBSERVABLE`, `DESCRIPTOR_RESOLVER_CORRESPONDENCE_MISMATCH`.
- Raw phase evidence roster (`VTK10_CANONICAL_RAW_EVIDENCE_PHASES`, 12 phases):
  exact membership, uniqueness, ACT-owned path confinement
  (`.factory/evidence/ACT-…`), whole-file digest observed at the subject:
  `DESCRIPTOR_RAW_EVIDENCE_MISSING`, `..._PHASE_UNKNOWN`, `..._PHASE_DUPLICATE`,
  `..._PATH_OUTSIDE_ACT_ROOT`, `..._IDENTITY_INVALID`, `..._NOT_OBSERVED`,
  `..._PHASE_MISSING`.

`Snapshot` gained optional `listBlobPaths(prefix)` (GitSnapshot: committed
`git ls-tree -r`; FixtureSnapshot: base listing + visible overrides).

Producer `vtk10.canonical-artifact.campaign.ts`: recorded closure + build
closure fingerprint now include the dynamic Elm membership; every required phase
writes a raw evidence artifact into the ACT-owned `CANONICAL_EVIDENCE_DIR`
(`adapter`, `theorems:model|spec|census`, `l1`, `l2`, `l3`, `adverse`,
`source-binding`, `build-1`, `build-2`, `loader-correspondence`) and records
`evidence.rawArtifacts` (path, sha256, byteSize) in the descriptor.

`selective-requalify.ts`: candidate validation builds the independent observation
from the candidate snapshot with the run's raw evidence overlaid (read from the
working tree), and the CLI passes `CANONICAL_EVIDENCE_DIR` = the confined
ACT-owned receipt directory to the runner.

Historical v1 refusal, accepted index and C1 receipt bytes were not modified.
No runtime authority, dependency or verification framework was added.
