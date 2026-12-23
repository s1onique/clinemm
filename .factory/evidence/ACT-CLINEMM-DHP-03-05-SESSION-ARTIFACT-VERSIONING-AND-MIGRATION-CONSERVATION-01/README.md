# ACT-CLINEMM-DHP-03-05-SESSION-ARTIFACT-VERSIONING-AND-MIGRATION-CONSERVATION-01

Terminal disposition: **D1 DHP03_05_VERSION_BOUNDARY_SOURCE_QUALIFIED_NO_LEGACY_TRANSITION**

## Scope

One canonical session-artifact family: the persisted session messages artifact
`<sessionId>.messages.json` (contract `sdk/packages/core/docs/messages-contract-v1.md`).

- Writer: `buildMessagesFilePayload` / `writeEmptyMessagesFile`
  (`sdk/packages/core/src/services/session-data.ts`), invoked by
  `SessionManifestStore.persistSessionMessages`
  (`sdk/packages/core/src/session/stores/session-manifest-store.ts`).
- Reader / codec boundary: `readPersistedMessagesFile` and
  `decodePersistedMessagesFile`
  (`sdk/packages/core/src/runtime/host/runtime-host-support.ts`).

## Custody

- ENTRY: branch `main`, HEAD `a558ba9bd25d090b793723c2f4c189c71af2040d`,
  tree `e0f97920c9894f3a48cf90c7a502e2281a5e42e8`, tracked worktree CLEAN,
  stashes preserved, foreign prunable worktrees untouched, no active Git mutation.
- DHP-02-C6 evidence manifest verified 16/16 (`shasum -a 256 -c SHA256SUMS`),
  manifest sha256 `504616c36a2fa26b6cd897edf18154d84c345bd47021b8cacec79b5646656309`.
- Canonical snapshot `factory/inventories/harness-parity/dsh/semantic.dsh02c6.json`
  sha256 `88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a`,
  git blob `2fdb981aacb805f9c90e07da4072096baf6818fb`.
- DSH pin `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` / tree
  `50ec9a28326696d59225d524c65c8470f795f14d`; ClineMM pin
  `f53b976a1c92ebdb8b5c46627863230267dfefa2` / tree
  `106c808d43845e331a75b7d0e705dd6e63db909b`.
- Predecessor evidence (DHP-03-02/C1, DHP-03-04/C3) preserved byte-for-byte.

## Adoption branch: VERSION_BOUNDARY_GAP

W1 reproduced a concrete version-classification defect at the real reader seam:
`readPersistedMessagesFile` had no version dispatch and accepted a future
`version: 2` artifact (and `version: "1"`, and unversioned objects) as the
current representation.

W2 bounded repair (`sdk/packages/core/src/runtime/host/runtime-host-support.ts`):

- added `decodePersistedMessagesFile(raw)` — explicit version/shape dispatch:
  - `current-v1` (object with `version: 1` and a `messages` array),
  - `legacy-bare-array` (pre-versioned bare JSON array — preserved incumbent policy),
  - `refused`: `unsupported-version`, `unversioned-object`, `unknown-shape`, `malformed`.
- rewired `readPersistedMessagesFile` to use the decoder; read-only (never rewrites).

No gratuitous version bump: the current format stays version `1`.
Historical migration chain: **NOT_APPLICABLE** within bounded evidence (the writer
has emitted literal `version: 1` throughout observed history; the only earlier
supported shape — bare array — is interpreted without a format advance).

## Witnesses R1–R6

`sdk/packages/core/src/runtime/host/dhp0305.version-boundary.witness.test.ts`
(7 tests, PASS; raw/witness-r1-r6-vitest.json).

## Formal qualification (Dafny 4.11.0)

- Model: `tools/formal-verification/verification/dhp0305.session-artifact-version.model.dfy`
  (F1–F6), sha256 `d1d2bb889bdcb18f1c80e3f027f91ae40406f80cd3102794a5774faa8e806756`.
- Harness: `tools/formal-verification/verification/dhp0305.correspondence-harness.dfy`,
  sha256 `462db904f33801bd4468a5fdb9ef1134e6a6e70a818b6d25f2b099f56aa7aed4`.
- Runner: `tools/formal-verification/verification/dhp0305.formal-correspondence.ts`.
- Verify: `39 verified, 0 errors` (model + harness). No `assume`/`axiom`/`verify false`/`extern`/`expect`.
- Compiled oracle: 21 rows, artifact sha256
  `cbbeaf8138fe00cf052e05c160720232a99a7ae2ea42927ce8ca8446b6cd273b`.
- Correspondence test: `sdk/packages/core/src/runtime/host/dhp0305.formal-correspondence.test.ts`
  6 tests, PASS, 0 skipped (raw/03-correspondence-vitest.json).

## Gates

- repository-hygiene: PASS (raw/gate-repository-hygiene.log)
- extension-typecheck: PASS, EXIT=0 (raw/gate-extension-typecheck.log)
- incumbent regressions: runtime-host-support.test.ts, history.test.ts,
  session-data.test.ts PASS (raw/incumbent-regression-vitest.json)

## Unobserved boundaries

Physical durability, fsync, power loss, native process restart and
interprocess atomicity are NOT claimed. No multi-file atomicity is claimed.

## Non-actions

No authority expansion, no automatic replay, no live migration, no DSH runtime,
no network, no provider call, no push/release/VSIX.
