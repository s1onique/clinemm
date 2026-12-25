# W1 — minimal bounded repair, necessity and scoped delta

Production changes are restricted to the two C1 OWNER files. No other
production file was changed. `vscode-session-host.ts` and
`vscode-runtime-builder.ts` were NOT modified: the new host options are
optional and default fail-closed, so the existing production wiring now
withholds the route without a speculative subsystem.

## A — independent publication authorization (P0)  [repairs the A RED]
New `RepositoryCustodyPublicationGrantSnapshot` + `REPOSITORY_CUSTODY_PUBLICATION_PURPOSE`.
`RepositoryCustodyPublicationHost` gains `resolvePublicationGrantRevision()` and
`resolvePublicationGrant(epoch)`. The tool requires a SEPARATE host-owned
authorization bound to session/task/owner, repositoryId, destination
incarnation and the ONE fixed purpose, carrying its OWN revision (never the
observation read identity), checked at entry AND revalidated at the commit
boundary. New refusals: `publication_grant_unavailable`,
`publication_grant_stale`, `publication_grant_scope_mismatch`.

NECESSITY: at entry the seam had NO publication-permission ingress; a live
observation grant plus the pinned observation-only evidence location minted a
writer (W0 RED A).

## C — destination confinement, FAIL-CLOSED (P0)
New `RepositoryCustodyStorageContainment = "supported" | "unsupported"`. The
tool's containment gate refuses `destination_containment_unsupported` BEFORE
resolving any authority and BEFORE producing any byte.
`createVscodeRepositoryCustodyPublicationHost` defaults to `unsupported`, which
withholds BOTH the new-write path and the existing-receipt read/replay path.
`grantCovers()` requires a SUPPORTED containment boundary as well as a valid
grant.

NECESSITY: no incumbent directory-relative handle primitive exists and Node
exposes no `openat` (W0 C structural finding). A pre/post pathname check is NOT
confinement. Per the ACT's mandatory fail-closed rule the unsupported route is
WITHHELD; positive publication therefore stays OPEN and the disposition is D2.

## B — receipt integrity and genuine idempotence (P0)  [repairs the B RED]
New exported `validatePersistedRepositoryCustodyReceipt()`. It refuses an
oversize candidate BEFORE parsing; enforces the EXACT key set of every typed
object; validates every required type and the derived identities
(`publicationId`/`observationId` must be the host derivations of the invocation
key); RECOMPUTES the payload text/digest/size from the VALIDATED persisted
content and compares it against BOTH the persisted claim and the EXPECTED
host-produced payload; requires the candidate to be the canonical
serialization of its own validated content; and requires
schema/kind/assurance/session/task/repository/invocation identity to match.

`commitReceipt` (EEXIST branch) now validates the persisted candidate against
`hostProducedExpectation(input.bytes)` and returns the validated existing
receipt. The tool's duplicate branch INDEPENDENTLY revalidates and binds the
result to the PERSISTED receipt (its subject and its ORIGINAL recorded epochs),
never to the fresh observation. New refusal `receipt_integrity_invalid`.

New `logicalInvocationKeyFor()` separates the STABLE LOGICAL invocation
identity (session, task, repository, operationId) from the payload-bound
invocation key. The receipt NAME is the logical identity, so ONE logical
invocation owns at most ONE name; a drifted re-run lands on the same name and
is refused as a conflict instead of minting a second receipt.

## D — retention and resource bounds (P1)
Removed the process-local `publicationsByIncarnation` map. `readExisting`
replaced `lstatSync`+unbounded `readFileSync` with ONE
`O_RDONLY|O_NOFOLLOW` descriptor, `fstat` type/nlink/size checks, an oversize
refusal up front, and a bounded read of at most MAX+1 bytes. Retention is now
derived from ACTUAL disk occupancy of the FIXED custody namespace (bounded
`opendir`, at most MAX+1 entries inspected, only receipt-grammar names counted,
per-name stat, `MAX_TOTAL_RETAINED_BYTES = 32 * 8192`). Added an in-flight
reservation set (single-flight per invocation identity) released in `finally`;
leftover owned partials consume disk-derived capacity and are never deleted.

## Scoped delta
- apps/vscode/src/sdk/repository-custody-publication.ts
- apps/vscode/src/sdk/repository-custody-publication-host.ts
- apps/vscode/src/sdk/aa0529c1.bounded-session-evidence-publication.witness.test.ts (parent witness, necessary minimal supersession)
- apps/vscode/src/sdk/aa0529c2.publication-authority-and-receipt-integrity.witness.test.ts (new W2 witness)

## Conservation
`inspect_git`, the existing read/evidence-location grant semantics, shell/editor
policies, TWL verification/completion and the feature profiles are UNCHANGED.
No new feature bit, no native dependency, no second publication tool, no public
schema change beyond additive internal/result fields.
