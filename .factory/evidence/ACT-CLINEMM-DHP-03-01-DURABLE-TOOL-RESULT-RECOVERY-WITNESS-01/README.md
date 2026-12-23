# ACT-CLINEMM-DHP-03-01 — durable tool-result recovery witness

Terminal disposition: **D1 DHP03_01_RECOVERY_DISCRIMINATOR_QUALIFIED**
Decision: **MATERIAL_GAP** (bounded to the tested scope)
Parent: `ACT-CLINEMM-DHP-02-C6` (D1), cohort-F source review, 109/109 rows reviewed.
No adoption and no product delta is authorized by this ACT.

## Purpose

Decide whether durable recovery of externalized tool results is a real, current ClineMM
capability gap, using ONE bounded executable discriminator on the production
result-storage / retrieval / persistence seam — not implementation, not a behavioural DSH
benchmark. The 109-row matrix was not reopened.

## Entry custody (W0)

- ENTRY_HEAD `7c3a5ea33c66cb9ce7ef2f61b91ff0e98d2ca06a` / ENTRY_TREE
  `9e142d48490fc6df10bacb1cb6f41288ef82ae46`, branch `main`, index clean on first
  observation, no active Git mutation, protected stash `stash@{0}`
  (`SEP01-baseline-vscode`) preserved, four prunable foreign tmp worktrees untouched.
  (`raw/w0-custody.txt`, `raw/entry-git-status.txt`)
- Parent evidence root `.factory/evidence/ACT-CLINEMM-DHP-02-C6-.../` verified **16/16 OK**.
- Canonical snapshot `factory/inventories/harness-parity/dsh/semantic.dsh02c6.json`:
  blob OID `2fdb981aacb805f9c90e07da4072096baf6818fb` (matches the accepted pin), SHA-256 at
  the committed C6 subject == the current working-tree copy ==
  `88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a`. Conserved.
- Accepted comparison pins treated as reference only; no epoch advance.

## Source correspondence (frozen pin vs ENTRY)

All seven seam files are **byte-identical** to the frozen ClineMM pin
`f53b976a1c92ebdb8b5c46627863230267dfefa2` (blob OID equality; empty `git diff --stat`):
`tool-result-cache.ts`, `message-builder.ts`, `file-read.ts`,
`session-runtime-orchestrator.ts`, `persistence-service.ts`, `session-manifest-store.ts`,
`persisted-tool-result-content.ts`. (`raw/source-correspondence.txt`)

Actual chain at ENTRY:

1. A tool declares `resultPolicy: "cache-oversized"` → `SessionRuntime.cacheableToolNames`.
2. `afterTool` stores `prepareToolResultRecovery(output)` via `ToolResultCache.store(id, text)`
   only when the preview exceeds the 8 000-char cap.
3. `MessageBuilder` truncates the middle and appends the notice
   `Full result is temporarily saved to <cline://cache/...>` — **only when `uriFor()` returns a
   URI**, and `uriFor()` is an in-memory, per-`SessionRuntime` map.
4. Retrieval is `read_files` → the `cline://` branch of `createFileReadExecutor` →
   `ToolResultCache.read(uri)`; absent entry → `TOOL_RESULT_CACHE_MISS`.
5. Volatility: in-memory `Map` keyed by `randomUUID`; `restore()` and `shutdown()` clear it;
   five idle iterations or the 16 MiB byte cap evict entries.
6. Persistence: the canonical session messages are written verbatim (full result) by
   `FileSessionService`/`SessionManifestStore.persistSessionMessages` to
   `<sessionsDir>/<id>/<id>.messages.json` and read back by `readPersistedMessagesFile`.

## Witness (W1)

Fixture: `sdk/packages/core/src/runtime/orchestration/session-runtime-result-cache.durable-recovery.dhp0301.witness.test.ts`
Label: **SYNTHETIC_REAL / REAL_PRODUCTION_SEAM** — deterministic model double, real
`SessionRuntime`, real `ToolResultCache`, real `MessageBuilder`, real `read_files` executor,
real `FileSessionService` over a `mkdtemp` directory. Never LIVE, no provider, no network.
Synthetic payload: 900 generated rows, **43 199 bytes**, SHA-256
`60619d196e5a7634c3ed26a7d5d348ecd60bd684f460c8f745bd0fc0fac3c4c8`.

| Witness | Observation |
|---|---|
| **W1A** in-lifetime positive control | Projection **8 457 bytes** carries `cline://cache/dhp0301-durable-recovery/<uuid>.result.txt`; the omitted interior (row 450) is genuinely absent; `read_files` lines 700–701 returns **exact expected bytes** (range SHA-256 `1d24a849…dd04` == expected); producer called **once**. |
| **W1B** persistence / re-entry | Canonical transcript persisted to a real temp dir and read back with a **fresh** `FileSessionService`; the persisted content is **43 199 bytes / same SHA-256** — the complete bytes ARE durably conserved. A **fresh `SessionRuntime`** (new `ToolResultCache`) resumes from that on-disk data: resumed projection **8 194 bytes** with **no `cline://` reference at all**, and reading the previously emitted URI returns `TOOL_RESULT_CACHE_MISS`. Producer still called **once**. |
| **W1C** bounded negative | A well-formed but never-stored URI in the same session returns `TOOL_RESULT_CACHE_MISS` and fabricates nothing. Intended retention boundaries (5 idle iterations, 16 MiB cap, `restore()`/`shutdown()` clear) are documented separately and are NOT the loss witnessed here. |

Lifecycle label: **RECONSTRUCTED_SERVICE_ONLY** — fresh service/runtime in the same process
over real on-disk session artifacts. No OS process restart was performed or claimed.

## Decision and causal discriminator

**MATERIAL_GAP.** The causal discriminator is the recovery reference's lifetime binding:
`ToolResultCache` is a per-`SessionRuntime` in-memory map, so a reference emitted in one
service lifetime cannot resolve after reconstruction (`uriFor()` is undefined → no notice is
emitted either). The complete bytes remain durably available in the canonical transcript, so
the omission is a **model-facing recovery** gap, not a retention loss, and it is not the
incumbent's intended 5-iteration / byte-cap expiry.

### Candidate contract (NOT an implementation plan; no adoption authorized)

- Retain a recoverable result reference across supported resume/restart, re-binding it to the
  already-persisted canonical result instead of a process-local map.
- Account explicitly for expected retention/lifetime (the existing idle-iteration and byte
  bounds) so intended expiry is distinguishable from premature loss.
- Preserve exact content fidelity (byte-for-byte for the requested range) and producer
  invocation conservation (no re-run of the original tool).
- Respect session ownership boundaries (a URI for another session must not resolve) and honest
  unavailable results (a miss must not fabricate data).
- Preserve the existing result/context budget (bounded preview, notice, aggregate budget).
- Crosswalk with HAA-04 context economics, CCC cancel/resume continuity and the fact-authority
  / storage tracks. A later adoption should be a small change in the existing storage seam, not
  a copy of the DSH spill architecture.

## Evidence files

| File | Content |
|---|---|
| `subjects.json` | entry/pin identity, parent custody, seam map, witness identity |
| `qualification.json` | executed receipts, W1 results, decision, limits |
| `raw/w0-custody.txt` | ENTRY identity, C6 manifest verification, canonical hashes, family custody |
| `raw/entry-git-status.txt` | first-observation index status, stash list, worktree list |
| `raw/source-correspondence.txt` | pin-vs-ENTRY blob identity for the seam files |
| `raw/w1-witness-observations.json` | observations extracted verbatim from the run log |
| `raw/incumbent-and-witness-vitest.log` | 4 files / 20 tests passed |
| `raw/gate-repository-hygiene.log` | hygiene gate PASS |
| `raw/gate-extension-typecheck.log` | `tsc --noEmit` clean |
| `SHA256SUMS` | manifest over this evidence root |

## Limits of this evidence

RECONSTRUCTED_SERVICE_ONLY (no OS process restart); deterministic model double (no provider
request, never LIVE); sdk core `SessionRuntime` seam only (the VS Code host resume path was
read, not executed); no DSH runtime, no behavioural DSH equivalence claimed; no token estimate
was available at this seam, so none is reported; no timing, monetary or cache-hit prediction is
manufactured.

## Next (not authorized by this ACT)

If adopted, one narrowly scoped durable-recovery contract ACT with executed tests. The
context-pressure projection and durable admission candidates stay independent. Do not run any
DSH or ClineMM live harness, push, release, package a VSIX, or begin successor work here.
