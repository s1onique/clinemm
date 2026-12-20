# ACT-CLINEMM-TDP-02 — Committed Decomposition Evolution Timeline

ACT_ID: ACT-CLINEMM-TDP-02-COMMITTED-DECOMPOSITION-EVOLUTION-TIMELINE-01
Terminal disposition: **D2 — TDP02_EVOLUTION_TIMELINE_PARTIAL** (bounded, truthful subset delivered)
LIVE_QUALIFICATION = PENDING_OPERATOR (operator-owned; not executed here)
PUSH/RELEASE/VSIX/GUI/LIVE = NOT_EXECUTED

## W0 custody (observed)

- ENTRY_HEAD = `ccbfe40233dbcbfe849b7ce33f0c360591aa3ed3`
- ENTRY_TREE = `aa2fc497e9c2eaab243d7d12fe5dc07eec9ce12a`
- Branch `main`, clean working tree at entry, no active git operation.
- Protected stashes: **none present** (`git stash list` empty).
- Parent TDP-01 / TDP-01-C1 evidence: **NOT PRESENT in this checkout**.
  - No `.factory/evidence/ACT-CLINEMM-TDP-01*` directory.
  - C1 reported SHAs `c10afcb9…` / `df55a7d4…` are not in the local object store.
  - No C1 decomposition-graph source exists (`graphSchema`, `structuralPrivacy`, decomposition-graph module absent).
  - Consequence: graph-join is reported **unavailable** (permitted by §5.5); no splice by guessed alias.

## W0 publication / recovery seams (source-verified)

Coordinator `apps/vscode/src/sdk/task-work-ledger/coordinator.ts`:
- `commitCandidate` — acknowledged publication after ack matches session/task/revision/transitionId → `this.committed = candidate`.
- `reconcileExclusive` — `durable.revision === previous.revision && sameSnapshot` → `not_applied`; exact-candidate adoption → `this.committed = durable` (one commit); conflicting durable state → fail closed.
- `markAmbiguous` — ack mismatch / write exception → `ambiguousOutcome = "unresolved"`.
- `runExclusive` — kernel `refused` and `not_persisted` boundaries.
- `openClaimed` restore — a restore is **not** a new commit.

Incumbent TEL-03 `allocation-evidence.ts` (schemaVersion 1) carries only terminal counters, not the committed event sequence. No incumbent transition journal with committed publication identity was found → chose a strictly observational, failure-isolated `TwlEvolutionTimelineRecorder` attached at the coordinator publication boundary (`observeTimeline`, try/catch swallow; on throw marks `observer_failed`; never alters authority).

## W0 discriminator (Q01) — EXECUTED

Two real histories reaching a structurally equivalent terminal breakdown but differing in committed sequence:
- History A (initial breakdown): `decompose(root → [doc-a, doc-b])` in **one** commit → 2 acknowledged commits (initialize + one decompose).
- History B (additive breakdown): `decompose(root → [doc-a])`, then `decompose(root → [doc-b])` → 3 acknowledged commits (initialize + two decomposes).
- EVIDENCE CLASS = SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (real coordinator + real compiled Elm kernel + real durable sidecar).
- Receipt: `receipts/tests-focused.txt`.

## Observed operation families / unavailable families

Allowlisted families mirrored from real operation tags: `initialize`, `restore_snapshot`, `propose_breakdown`, `decompose_item`, `admit_relative_obligation`, `select_item`, `yield_quantum`, `block_item`, `unblock_item`, `withdraw_item`, `observe_progress`, `checkpoint_item`, `request_verification`, `consume_verification`, `record_qualification_evidence`, `invalidate_qualification_evidence`, `attest_semantic_completion`, `record_round`, `suspend`, `resume`, `evaluate_completion`, `cancel`, `other`.
- Exercised in witnesses: `initialize` (ack), `decompose_item` (ack), `decompose_item` (unresolved), `decompose_item` (reconciled); pure-module taxonomy covers `select_item`/`record_round`/`checkpoint_item`/`propose_breakdown`/refused/not_persisted.
- UNAVAILABLE (not exercised end-to-end here): `attest_semantic_completion`, `withdraw_item`, `consume_verification` settlement, `admit_relative_obligation` at the timeline seam — explicit gaps, not fabricated zeros.

## Commit certification / attempt correlation / dedup scope

- Certified commit classes (only two): `committed_acknowledged`, `committed_reconciled`. All others (`refused`, `not_persisted`, `commit_unresolved`, `reconciliation_not_applied`, `baseline_loaded`) are disjoint and never count as a commit.
- Transition identity = the ack's committed `transitionId`; exported only as a capture-local opaque alias `tr-<n>` (never raw id, never the recovery operation key).
- Dedup = exact transition-identity equality within the bounded retained ring (**window-scoped**); repeat delivery is idempotent; conflicting identity at one transition is `conflicting` (invalid evidence, never merged).

## Coverage / limits / budget / privacy

- Retained ring: default 256, hard ceiling 1024 (configured cap clamps to ceiling).
- Export whole-record UTF-8 budget: default 32 KiB, absolute ceiling 128 KiB; deterministic oldest-event drop with explicit `omittedForExport`; fails closed to typed `unavailable` when even the minimum envelope does not fit.
- Coverage: `known_empty`, `complete_window`, `partial_history`, `retention_truncated`, `conflicting`, `observer_failed`, `unavailable`.
- `graphJoin: "unavailable"` (no C1 graph in checkout).
- Privacy: no raw model text, item ids, transition ids, payloads or error strings; families allowlisted; unknown/free-form tags → `other`.

## Schema / legacy / capture origins

- `TWL_EVOLUTION_TIMELINE_SCHEMA_VERSION = 1` (dedicated subrecord).
- Capture origins: `live` / `retained` / `unavailable`.
- Legacy TEL-03 allocation evidence (schema 1) untouched; a record with no timeline is timeline-unavailable, not an empty timeline.

## Executable qualification (observed)

| ID | Result | Notes |
|----|--------|-------|
| Q01 | PASS (partial) | Two-history committed-sequence discriminator + acknowledged breakdown |
| Q02 | PARTIAL | `initialize`/`decompose_item` acknowledged commits; selection/checkpoint/verification/settlement families not all exercised |
| Q03 | PASS | `commit_unresolved` on ack mismatch; no commit counted |
| Q04 | PASS | lost-ack → exact adoption → exactly one `committed_reconciled`; uniqueCommits=2 |
| Q05 | PARTIAL | pure-module dedup/conflict; not tested at serialized coordinator replay |
| Q06 | PASS (module) | retention eviction, known_empty vs unavailable, conflict; not at session level |
| Q07 | PASS (module) | privacy allowlist, exact UTF-8 budget, minimum-envelope fail-closed; no ZIP export scan |
| Q08 | FAILED/UNAVAILABLE | incident-export wiring + retained-disposal capture NOT implemented/tested |
| Q09 | PARTIAL | failure-isolation structure present; no enabled/disabled/failing equivalence run |
| Q10 | NOT_EXECUTED | no Dafny abstraction/correspondence implemented |

Observed test counts: pure module 10 passed; production-seam 4 passed; persistence-recovery W3 regression 15 passed.

## Formal qualification

- FORMAL_QUALIFICATION = UNAVAILABLE (no Dafny abstraction or proof produced).
- RUNTIME_CORRESPONDENCE = NOT_EXECUTED.
- Dafny toolchain present (`dafny 4.11.0`) but no proof file authored for this ACT.

## Gates (observed; subject identity in MANIFEST)

- repository-hygiene: PASS (22952 tracked paths, 0 ephemeral root fixtures) — `receipts/repository-hygiene.txt`
- extension typecheck: EXIT 0 (`bun run check-types`) — `receipts/extension-typecheck.txt`
- focused tests: 14 passed — `receipts/tests-focused.txt`
- regression persistence-recovery W3: 15 passed — `receipts/regression-persistence-recovery.txt`

## Limitations (honest)

- C1 graph absent → graph joins unavailable; no C1-alias compatibility proof.
- Incident export integration (Q08) not implemented; capture seam (`captureTwlEvolutionTimelineForSession`, disposal retention) exists but is not wired into the incident inventory/export path.
- No Dafny formal abstraction/correspondence (Q10).
- Optional operation families not exercised end-to-end.

## Reopen condition for D1

1. Reconcile/merge TDP-01-C1 committed-graph source into this checkout; prove graph-join or explicit unavailability.
2. Wire the timeline window into the TEL-03 incident inventory/export with immutable snapshot cut; qualify Q08 (manual + automatic export, retained disposal, legacy-without-timeline).
3. Complete Q02/Q05/Q09 end-to-end witnesses and Q07 ZIP/export scan.
4. Author the small Dafny abstraction + correspondence harness (Q10) and run the pinned verifier.

## Minimal operator live-validation instructions (NOT_EXECUTED here)

After independently deploying an artifact bound to the committed source:
1. Run a benign neutral task to completion; capture its existing incident bundle.
2. Verify the versioned timeline subrecord: `schemaVersion`, scope (sessionId/taskId/observationEpoch), before/after committed revisions, certified `committed_acknowledged` events, and that a recovery/restore is not counted as a commit.
3. Confirm coverage status and that no raw model text appears.


