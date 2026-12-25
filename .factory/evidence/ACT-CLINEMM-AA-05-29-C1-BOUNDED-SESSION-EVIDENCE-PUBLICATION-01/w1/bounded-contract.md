# W1 — bounded implementation contract (frozen)

## A. Explicit purpose and authority

Request schema (closed, strict): `z.object({ operationId: z.string().min(1) }).strict()`,
JSON schema `required: ["operationId"]`, `additionalProperties: false`.

NO path, filename, root, session/task/subject selector, command, byte content,
template, arbitrary kind, overwrite/append flag or shell redirection can be expressed.

Two SEPARATE capabilities are required at entry AND re-checked at the commit boundary:

1. the live OBSERVATION authority (`RepositoryInspectionHost`, the incumbent host the
   read tools already use), resolved at use;
2. the live host-owned PUBLICATION capability (`RepositoryCustodyPublicationHost`),
   a distinct object carrying `sessionId`, `taskId`, `ownerId`,
   `destinationIncarnation`, `stillLive()` and a single bounded `commit`.

Read authority, task ALL, `readFiles` approval, `evidenceLocations` visibility,
registration, toolchain readiness, a model assertion, a prior failed write or a
successful observation alone confer NOTHING: none appears in the admission relation.
The two capabilities must name the SAME session and task
(`publication_principal_mismatch` otherwise).

No side effect on ordinary Git inspection, TWL inspect, diagnostics, task startup,
verification/status polling or read-view query. No automatic retry, no destination
switch, no command launch, no shell authority, no re-admission of a revoked operation.

Registration: `createCaptureRepositoryCustodyTool` is pushed by
`createVscodeExtraTools` behind the SAME `resolveRepositoryInspectionEnabled()` gate
and requires `options.repositoryInspectionHost` AND
`options.repositoryCustodyPublicationHost`. No new feature bit, no new env var;
an absent publication host leaves the tool set byte-identical.

## B. Observation and receipt

The receipt is built from the ACTUAL `runInspectGit` result of THIS invocation.
`subjectFromInspectGitResult` requires `status === "complete"`, 40-hex `headSha` and
`treeSha`, and defined `dirty/staged/unstaged/untracked` booleans; `branch` absent is
represented as `null` with `detached: true` (never fabricated), and an unknown
custody fact stays `"unavailable"`.

Versioned canonical receipt `cline.custody-observation.receipt.v1`, kind
`repository_custody_observation`, assurance
`non_authoritative_shared_workload_filesystem`:

```
schema, receiptKind, assurance,
publicationId (pub-<32 hex>), observationId (obs-<32 hex>), invocationKey (sha256),
session { sessionId, taskId },
repository { repositoryId (sha256 of the authorized root), pathDisclosure: "withheld" },
subject { headSha, treeSha, branch|null, detached, dirty, staged, unstaged, untracked,
          stashCount, worktreeCount, isPrimaryWorktree, markers{...}, unavailableFields },
observation { completeness: "complete", hostObservationEpochMs, hostDecisionEpoch },
payload { canonicalisation, sha256, sizeBytes },   // digest of the OBSERVATION payload
publication { hostPublicationEpochMs, result: "published", destination }
```

`payload.sha256` binds the observation payload and is NOT self-referential; it is NOT
a signature, an anchor or a truth claim. The file-level digest is computed over the
exact bytes and compared with the independent READBACK.

A SUCCESS result means "an observation was published". It is not verification,
qualification, settlement, an installed artifact, a current-clean guarantee, an
atomic snapshot, native containment or a historical command admission.

## C. Destination, durability and bounds

- Destination: ONLY the incumbent session evidence directory
  (`<sessions dir>/<sessionId>.evidence`) obtained from the SAME live pinned grant
  (`getLiveTWLEvidenceLocation`) whose `roots()` revalidates the incarnation. Not a
  frozen pathname, not a model value, not a second resolved directory.
- Fixed host basename grammar: `custody-observation-<32 hex>.json`; the adapter
  rejects anything else before touching the filesystem.
- Exclusive create: `O_WRONLY|O_CREAT|O_EXCL|O_NOFOLLOW`, mode 0o600; `nlink > 1`
  refused; `fsyncSync`; fresh-descriptor readback with sha256 + size equality.
- No enumerate/read/overwrite/append/rename/delete of any other artifact; no change
  to session metadata, other owners' data, source contents or stashes.
- Refusals: `collision` (different entry at the name), `symbolic_link_refused`,
  `hard_link_refused`, `capacity_exceeded`, `destination_incarnation_lost`,
  `write_failed`, `readback_mismatch`, `unsupported` -> fail closed.
- Commit point: complete bounded bytes written, fsynced, read back and matched, live
  authority re-checked, and only then reported as published. Before it nothing is
  promoted. Nothing is deleted (no deletion authority is claimed).
- Recovery/restart: a later process derives the same receipt name for the same
  invocation; an identical logical receipt is an idempotent success, a different one
  is a conflict. No crash/power-loss durability is claimed beyond `fsync`.
- Bounds: receipt <= 8192 bytes; <= 32 publications per destination incarnation
  (process-local budget; truthful refusal at the limit; no deletion of unrelated
  files; no unbounded append).

## D. Ordinary wiring

`vscode-session-host.ts` constructs the publication host from the SAME live
`SessionCodeIntelligenceReadAuthority` and the SAME live session evidence grant;
`vscode-runtime-builder.ts` registers the tool; the tool resolves both capabilities
at use. No test-only success path, no mock-only authority provider, no disconnected
helper. `inspect_git` and its schema/return contract are byte-identical.

## TRUSTED EXTERNAL BOUNDARY (declared, NOT proved)

- filesystem/kernel: O_CREAT|O_EXCL refuses an existing entry; lstat mode bits,
  nlink and device/inode identity are truthful;
- filesystem/kernel: fsync durability of the written bytes;
- host clock: the reported epochs are the host's own;
- hash: sha256 is collision-resistant;
- **concurrent ancestor retarget is NOT prevented** by the sequential incarnation
  checks (Node exposes no `openat`). An out-of-band actor with write access to the
  session-data directory can race a rename between the check and the write. This is
  recorded as a BOUNDARY, not claimed as prevention.
