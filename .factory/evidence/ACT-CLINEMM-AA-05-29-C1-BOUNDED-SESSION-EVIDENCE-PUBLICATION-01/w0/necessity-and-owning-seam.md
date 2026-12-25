# W0 — owning seam inventory and necessity RED

ACT-CLINEMM-AA-05-29-C1-BOUNDED-SESSION-EVIDENCE-PUBLICATION-01, 2026-12-25.

## Entry custody

| Fact | Value |
| --- | --- |
| checkout | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| origin | `git@github.com:s1onique/clinemm.git` |
| branch | `main` |
| ENTRY HEAD | `86889e6f8deafb392e21e48a3f89c8d3339da9b0` |
| ENTRY tree | `0cc33f315ec8cf13d529b1f37c9e58a9b2d02588` |
| active Git operation markers | none (`MERGE_HEAD`, `REBASE_HEAD`, `CHERRY_PICK_HEAD`, `BISECT_LOG` all absent) |
| tracked / staged dirt | none (`git status --short` clean, `git diff --cached --stat` empty) |
| stashes | none (`git stash list` empty) |
| worktrees | single worktree (this checkout) |

The entry HEAD/tree match the parent review's evidence-only successor exactly.

Frozen corpus conserved byte-for-byte:

```
b925dc3e635f3f95fc93d8db8112ad1eaa1e74f942c79ec54a60d2e28bdc8e20
  .factory/evidence/ACT-CLINEMM-AA-05-29-SESSION-EVIDENCE-PUBLICATION-TWO-OCCURRENCE-CORPUS-01/w0/workload-ledger.json
```

No predecessor evidence, model or manifest was modified.

## Incumbent owning seams inspected

1. `apps/vscode/src/sdk/repository-inspection-tool.ts`
   - `runInspectGitToolRequest` (closed `{ operationId }` schema, cancellation check,
     authority resolved at USE, then `runInspectGit`).
   - `createInspectGitTool` registered through `vscode-runtime-builder.ts`
     (`createVscodeExtraTools`), host constructed in `vscode-session-host.ts`
     through `createVscodeRepositoryInspectionHost`.
   - `repository-inspection.ts` provides the typed complete/partial/not_found/refused/
     cancelled custody facts. **Kept byte-identical**: its schema and return contract
     are unchanged and it performs NO mutation.
2. `apps/vscode/src/sdk/task-work-ledger/evidence-location.ts`
   - `openTWLEvidenceLocation` establishes `<sessions dir>/<sessionId>.evidence`
     outside audited workspace roots and PINS the entry with an open descriptor;
     `roots()` revalidates the live pinned incarnation.
   - Its notice states "Observation authority is not mutation authority"; the granted
     object exposes `sessionId`, `path`, `roots`, `dispose` only — **no writer**.
3. `apps/vscode/src/sdk/task-work-ledger/session-host.ts`
   - establishes the evidence location before the ledger opens, and disposes the
     grant at the session disposal seam.
4. `apps/vscode/src/sdk/task-work-ledger/committed-subject-qualification.ts`
   - a host publication mechanism, but it QUALIFIES A COMMITTED SUBJECT. Using it to
     obtain a custody receipt would misrepresent its qualification manifest and
     authority; it was NOT reused and NOT invoked.
5. `apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation.ts`
   - host-bound observation identities/validation. Its concepts were reuse-checked;
     no JUnit/check/settlement outcome was manufactured.
6. `inspect_task_evidence` — a closed read-only view with an explicit live grant;
   contract preserved byte-for-byte.
7. `scoped_integrity_verify` — verifies bytes that ALREADY exist; it creates nothing.
   Contract preserved.

## Necessity RED (reproduced at the real entry seam)

Witness `apps/vscode/src/sdk/aa0529c1.bounded-session-evidence-publication.witness.test.ts`:

- `entry-red-incumbent` — the incumbent `inspect_git` route returned
  `status=complete` with the actual observed HEAD and created **0** artifacts
  (`artifactsBefore=0`, `artifactsAfter=0`, `published=false`), and the audited
  fixture repository stayed clean.
- `entry-red-extra-field` — an attempt to make the read tool publish by supplying
  extra input (`path`, `publish`) was REFUSED (`request_invalid`) and created 0
  artifacts. The read route has no publication capability at all.
- `entry-ablation` — removing ONLY the publication capability (the owning change)
  makes the same material objective fail with `publication_authority_unavailable`,
  `receiptMinted=false`, 0 artifacts.

REQUIRED_PUBLICATION_ROUTE_ABSENT_AT_ENTRY = REPRODUCED.

The necessity claim is therefore not "the read tool rejects an extra field": the
real registered current path has NO authorized route for a typed repository custody
observation, and the only durable host-emitted facts are transient tool results.

## Chosen minimal route (frozen)

ONE new task-bound structured action, because no incumbent explicit action can carry
this closed purpose:

```
capture_repository_custody({ operationId })
```

- Owner/grant binding: the host-owned `RepositoryCustodyPublicationHost` capability,
  derived from the SAME live session read authority and the SAME live pinned
  evidence-location grant the TWL session host already holds. Never from input.
- Invocation identity: host-minted from (sessionId, taskId, repositoryId,
  operationId, payloadSha256) via sha256; the operationId is HASHED and never path
  material.
- Storage adapter: `apps/vscode/src/sdk/repository-custody-publication-host.ts`
  (O_CREAT|O_EXCL|O_NOFOLLOW leaf, nlink check, fsync, fresh-descriptor readback).
- Capacity: receipt <= 8192 bytes; <= 32 publications per destination incarnation.
- Exclusive commit/recovery: exclusive create only; an identical replay (same
  invocation key AND same observation payload digest) is an idempotent success, a
  different entry at the name is a refusal; nothing is ever renamed over or deleted.
- Readback boundary: the committed bytes are re-read through a fresh descriptor and
  compared by sha256 AND size before any success is reported.

## Why every changed production file is necessary

| File | Necessity |
| --- | --- |
| `apps/vscode/src/sdk/repository-custody-publication.ts` (NEW) | The ONE closed action, the versioned receipt, and the ordered fail-closed decision relation. No incumbent module can carry it. |
| `apps/vscode/src/sdk/repository-custody-publication-host.ts` (NEW) | The host-owned writer capability and the exclusive-create/readback adapter. Observation authority has no writer. |
| `apps/vscode/src/sdk/task-work-ledger/session-host.ts` | One accessor (`getLiveTWLEvidenceLocation`) so the writer derives from the SAME live pinned incarnation instead of a second resolved directory. |
| `apps/vscode/src/sdk/vscode-session-host.ts` | Constructs the publication host from the same live authority + live grant; absent any fact it stays `undefined` (fail closed). |
| `apps/vscode/src/sdk/vscode-runtime-builder.ts` | Registers the tool behind the SAME `resolveRepositoryInspectionEnabled()` gate plus the new optional publication host (no new feature bit, no new env var). |
