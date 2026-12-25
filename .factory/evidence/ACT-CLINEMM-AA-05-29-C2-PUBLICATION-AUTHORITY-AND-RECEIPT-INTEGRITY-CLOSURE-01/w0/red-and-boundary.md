# W0 — RED reproduction and structural boundary (ACT-CLINEMM-AA-05-29-C2)

Entry checkout: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
Entry HEAD: e63756ebc089ab62c930e0294ca3d0c558488e70 (tree 02067f72b4bd65d9d4232501e2278ca5247d6740)
Branch: main. Origin: git@github.com:s1onique/clinemm.git.
Single worktree, no stashes, no MERGE_HEAD/CHERRY_PICK_HEAD/REVERT_HEAD/rebase markers,
`git status --short` EMPTY (no tracked dirt, no staged dirt).

## A — P0  RED REPRODUCED (executed)
Actual production host adapter + actual tool execution over a REAL disposable Git
repo and a REAL TWL evidence-location grant, with NO publication authorization
supplied at all.

Observed (w0/w0-red-observed-rows.txt, key `w0-a-observation-grant-only`):
  separatePublicationGrantSupplied=false
  capabilityMinted=true
  firstStatus=published
  firstDuplicate=false
  artifactsBefore=0
  artifactsAfter=1
  auditedWorkspaceUnchanged=true

CAUSE (entry source): `createVscodeRepositoryCustodyPublicationHost` derived the
writer capability ONLY from `authority.isLive()+identity`, `resolveActiveOwner()`
and `resolveEvidenceLocation()` (the observation-only TWL evidence-location
grant) + `incarnationOf(location)`. There was no publication-permission ingress
of any kind in the seam.

## B — P0  RED REPRODUCED (executed)
The tool first published a clean fixture. The persisted fixture receipt's
`subject.dirty` was then independently flipped to `true` while the claimed
`payload.sha256` and identity fields were left untouched. The same operation was
repeated on the still-clean fixture.

Observed (key `w0-b-tampered-duplicate`):
  initialDirty=false
  replayStatus=published
  replayDuplicate=true
  reportedDirty=false
  persistedDirty=true
  claimedDigestPreserved=true
  gitStillClean=true
  artifactsBeforeReplay=1
  artifactsAfterReplay=1

CAUSE (entry source): `receiptBindingOf()` returned the persisted receipt's
`invocationKey` and `payload.sha256` AT FACE VALUE and never recomputed the
digest from the validated persisted content, never validated schema/identity/
assurance/subject. `commitReceipt` therefore reported an idempotent duplicate,
and the tool reported the FRESH observation's subject while the persisted bytes
said otherwise.

These facts reproduce the independent review's probe facts EXACTLY
(separatePublicationGrantSupplied=false, firstStatus=published, initialDirty=false,
replayStatus=published, replayDuplicate=true, reportedDirty=false,
persistedDirty=true).

## C — P0  STRUCTURAL (not a live escape claim)
Entry storage primitive: `commitReceipt` used path-based
`openSync(join(destination,name), O_WRONLY|O_CREAT|O_EXCL|O_NOFOLLOW)`;
`readExisting` used `lstatSync(path)` followed by an UNBOUNDED `readFileSync(path)`
(lstat-then-unbounded-path-read); readback was path-resolved after lstat.

Search evidence: grep for `openat|O_DIRECTORY|dirfd|rootFd` across
apps/vscode/src found only the explanatory comment in the C1 host file and an
unrelated TWL `fsync(dirfd)` for DIRECTORY SYNCHRONISATION. No directory-relative
create/inspect/readback primitive exists anywhere in the incumbent host.
Node.js exposes no `openat`. Therefore, under the permitted threat model (an
out-of-band actor with write access to the session-data directory may retarget an
ancestor between a pathname check and the path-based open/read), NO supported
incumbent mechanism can ensure containment.
This is STRUCTURAL evidence, NOT an executed race. No live escape is asserted.

`REPOSITORY_CUSTODY_TRUSTED_BOUNDARY` in the entry C1 module already declared
`concurrent_ancestor_retarget: NOT prevented by the sequential checks`.

## D — P1  RED REPRODUCED (structural + witnessed)
Entry: `publicationsByIncarnation` was a process-local `Map` keyed by destination
PATHNAME string; `readExisting` used an unbounded `readFileSync`.
Conserved-invariant failures recorded: (i) the retention bound was resettable by
process recreation; (ii) an oversized persisted candidate was read in full before
any check; (iii) the same operationId with a changed observation minted a SECOND
receipt under a different name (derived from the payload-bound key).

## E — P1  CORRESPONDENCE (status)
C1 evidence reported 26 observed rows, 20 model rows, matchedCorrespondence=15 and
18 negative controls — three distinct quantities. The C1 authority abstraction
assumed a publication capability without testing real grant ingress. The C2
successor direct roster is 33 cases (w2/case-roster.md). C2 W3 formal receipts are
NOT delivered in this ACT (see w3/FORMAL-STATUS.md); disposition D2.
