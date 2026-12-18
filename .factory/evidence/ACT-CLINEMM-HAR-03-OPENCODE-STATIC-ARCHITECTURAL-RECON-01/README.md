# ACT-CLINEMM-HAR-03 — OpenCode Static Architectural Reconnaissance (Evidence Only)

Static, read-only architectural correspondence between the pinned OpenCode checkout and ClineMM (`0e0d1380ac3b6de5b60fe3e706e4eb400511e312`). This dossier is **evidence only**: `RUNTIME_EXECUTION=NOT_EXECUTED`, `FORMAL_VERIFICATION_EXECUTION=NOT_EXECUTED`, `LIVE_QUALIFICATION=NOT_EXECUTED`, `PRODUCTION_DELTA=NONE`, `OPENCODE_MUTATION=NONE`.

## Frozen subjects

- **ClineMM** (comparison subject, evidence target): HEAD `0e0d1380ac3b6de5b60fe3e706e4eb400511e312`, tree `4fcf74e87a7005737e9a4c75c2ef9d9856df8cbd`, branch `main`, clean. Protected stash untouched.
- **OpenCode** (read-only subject): origin `anomalyco/opencode`, HEAD `285ae0a4e7d11efa8591fed211fa4183957a5802`, tree `1e736a218845be0a2055469d2a782be3919485fb`, branch `dev`, version `2.6.4`, license MIT. All source inspected via pinned Git objects only.
- **Prior dossiers**: HAR-01 manifest verified (delivery HEAD `1e858c3f…` is an ancestor). HAR-02 delivery commit `4d09e045…` is not an ancestor, but its content-equivalent dossier is present in ENTRY_HEAD `0e0d1380a` and its manifest verifies; both parents preserved and D2 dispositions carried forward.

## Selected runtime

OpenCode's default-selected runtime is the Effect-based `packages/core` composition (CLI imports `./commands/handlers/default`; `packages/core/src/session.ts` composes the session services). Code Mode is an **opt-in / conditional** composite-tool path, not the default path.

## Artifacts

- `subjects.json` — pinned identity and license metadata.
- `source-index.json` — pinned OC-xx / CM-xx references (106 total: 85 OpenCode + 21 ClineMM), each with commit, blob, path, inclusive line range, symbol, role and semantic anchor; blobs and bounds validated against pinned commits.
- `mechanism-matrix.json` / `mechanism-matrix.md` — H01–H12 correspondence (validated deterministic rendering).
- `lifecycle-and-authority.md` — W1 authority/lifecycle graph, W2-A/B/C/D observations, and the issue #69433 discriminator.
- `falsification-register.md` — F01–F10, every row `RUNTIME_STATUS=NOT_EXECUTED`.
- `adoption-queue.md` — C1–C8 inherited crosswalk plus five selected findings.
- `qualification.json` — machine-readable qualification record and validation gates.
- `raw/` — bounded identity/custody/search/validation receipts.
- `SHA256SUMS` — deterministic manifest over regular files in this root (excluding itself).

## Headline findings

1. **Inbox conservation (C3, H02)**: OpenCode keeps a pending-only inbox; admission reconciles first-admission-wins and publishes a durable `InboxEnqueued` with a commit-hook doorbell; promotion deletes the pending row and inserts the visible message in one event transaction (`InboxDelivered`). Per-session `KeyedMutex` serializes promotion in-process.
2. **Write-ahead execution claim (C1, H08)**: a durable execution claim is recorded in the same transaction as `Execution.Started`; the two-column doorbell is moved in one SQLite transaction. SQLite is WAL + `synchronous=NORMAL` — transaction acknowledgement is logical atomicity, not proven physical durability or exactly-once external effects.
3. **Held background compaction (C8, H09)**: precomputed summaries carry `firstID`/`keepID`/`tailLimit`/`usage`/`fiber`; `usePrecomputed` discards stale/native/history-changed/tail-too-long summaries, cancels the held fiber, and bills held usage. No durable held-summary activation observed; prompt-cache reuse is a design comment, not measured savings.
4. **Structured job ownership (H07)**: durable SQLite job rows keyed by notification ID, scoped generations, `wait`/`block`/`backgroundAll`, cancel modes, rehydration, and per-session `blocking()` that keeps idle distinct from completion.
5. **Issue #69433 (`STILL_SOURCE_CANDIDATE`)**: a direct permission decline is a `die` defect recovered as typed `InteractionError` (user stop), but the nested Code Mode `failure()` converts non-interrupt causes into ordinary `ToolError`s and nested `executeTool` passes `cancel: undefined`. Denied effect is prevented, but turn-stop propagation is lost and continuation is possible. Static only; no runtime reproduction.

## Disposition

**D2 — OPENCODE_STATIC_ARCHITECTURAL_CORRESPONDENCE_PARTIAL**: meaningful pinned findings with honestly unresolved rows (H04/H11 transport/epoch, H10/C7 manifest capability, H12/C6, F04/F06/F09/F10, cross-process exclusion, per-tool checkpoint); validated evidence-only local commit.
