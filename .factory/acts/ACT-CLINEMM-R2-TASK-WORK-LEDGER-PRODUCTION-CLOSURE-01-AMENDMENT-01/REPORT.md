# ACT-CLINEMM-R2-TASK-WORK-LEDGER-PRODUCTION-CLOSURE-01-AMENDMENT-01

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
AUTHORITY: `LEDGER_AUTHORITATIVE`
ENTRY_DISPOSITION: `PARTIAL_TWL_IMPLEMENTATION`
REVIEWED_HEAD: `cf703f6b47f13d055591bf329cde232e05adbbe9`

## Disposition

`PARTIAL_TWL_IMPLEMENTATION`.

Three concrete production authority defects were reproduced RED against the
unmodified entry head and then closed, with the production entry points (not
stand-ins) as the witness surface. The remaining authority blockers (W1 runtime
completion consumption, W4 scheduling-effect consumption, W5 activation /
compaction / lifecycle, W6 extended primary witness) are **NOT** closed and are
**NOT** claimed.

`TASK_WORK_LEDGER_ELM_READY_FOR_DOGFOOD` is **not** claimed. REC-02/05/06/09/10
acceptance stays `pending`.

## W0 — evidence classification correction

The prior run registered `EVIDENCE-ACT-CLINEMM-R2-TWL-PRODUCTION-RUNTIME-01` at
`class=live_qualification`. That overclaimed: the witness replaces the model
transport with scripted responses, so it exercises **real runtime components
against a synthetic model**. It is `SYNTHETIC_REAL`, not `LIVE`.

Correction applied through native FWL authority:

- `leamas ledger evidence withdraw` removed the `live_qualification`
  association from REC-06 (`correction_actor` recorded; history conserved).
- The same artifact was re-bound as
  `EVIDENCE-ACT-CLINEMM-R2-TWL-PRODUCTION-RUNTIME-01-SYNTHETIC-REAL` at
  `class=structural`, with `SYNTHETIC_REAL` stated in the title and criterion.

The artifact (`factory/acts/ACT-CLINEMM-R2-TASK-WORK-LEDGER-PRODUCTION-CLOSURE-01/REPORT.md`,
sha256 `fb7e337b…80a`, 11858 bytes) was **not** modified or deleted.

## W2 — filesystem authority (CLOSED)

Reproduced (`task-work-ledger.authority-closure.test.ts`, 4 RED before repair):

- `pathWithinRoots(candidate, [])` returned `true` — an **absent root set
  granted unrestricted observation**;
- an **in-workspace symlink to a directory outside the workspace** passed
  containment, because `path.resolve` is lexical and does not follow links.

Repair (`host-verification.ts`), reusing the existing boundary rather than a new
framework:

- containment is decided on **real** paths (`resolveRealPath`, following
  symlinks; non-existent trailing segments inherit their nearest existing
  ancestor's real path);
- an **absent or empty** authorized root set authorizes **nothing**.

Retained controls (all GREEN): legitimate reads inside the workspace, sibling
prefix (`/ws/app` vs `/ws/app-secret`) is not containment, traversal is refused,
and a symlink whose real target is inside the workspace stays readable.

## W2 — writer ownership (CLOSED)

Reproduced (same file, 2 RED before repair):

- an **empty** lock payload (the exclusive-create / payload-write race) was
  treated as a dead owner and the lock was **unlinked**, letting claim succeed;
- a **malformed** lock payload behaved identically.

Repair (`snapshot-store.ts`): the lock payload is now read into a three-way
`TWLLockOwner` — `absent` / `owner` / `unknown`. An `unknown` owner is
**UNKNOWN, not dead**: no contender unlinks it, and acquisition conservatively
refuses. Only a complete owner record whose pid is demonstrably not alive **on
this host** is reclaimed. `release()` likewise never unlinks an UNKNOWN owner.

Controls (all GREEN): unreadable payload refused and preserved; malformed
payload refused and preserved; live owner in this process refused; a **real
child process holding the lock** is refused cross-process; a lock owned by a
**real exited process** is reclaimed and re-owned.

No cross-host exclusivity is claimed.

## W3 — exact-candidate reconciliation (CLOSED)

Reproduced gap: `reconcile()` accepted whatever occupied `committed.revision + 1`
— revision arithmetic, not identity.

Repair (`coordinator.ts`, `contracts.ts`):

- the **exact attempted candidate** and whether it advanced the engineering
  revision are retained when an acknowledgement is ambiguous
  (`markAmbiguous` / `clearAmbiguous`);
- reconciliation now decides three exact states: exact previous snapshot
  (conserved), exact attempted candidate (committed, and the engineering
  baseline advances only if that candidate was an engineering transition), or
  **any other state at either revision → conflicting durable state, mutation
  remains blocked**;
- `snapshotValid` additionally validates verification receipts (receipt identity
  uniqueness, receipt→item identity, receipt→authorized-condition identity,
  revision bounds), item revision ordering, child-links, and execution
  ownership of the active item.

Witnesses (`task-work-ledger.reconciliation.test.ts`, 4 GREEN): exact previous
snapshot conserved; exact candidate adopted with the candidate's own checkpoint
and a consistent engineering revision; a different snapshot at the next revision
blocked; a different snapshot at the same revision blocked.

## Not closed (no claim)

- **W1** — the runtime completion path still does not consult the ledger's
  completion hold. `evaluateCompletion()` has no production caller. The
  completion authority lives inside a 6,241-line coordinator
  (`sdk-session-event-coordinator.ts`); the repair is a deliberate change, not a
  session-sized one. **W1 stays open.**
- **W4** — `yield_to_parent` is recorded and logged at the canonical event
  boundary, but the scheduling effect is still not consumed at the runtime
  scheduling boundary. **W4 stays open.**
- **W5** — no compaction/lifecycle witness through the production session
  factory and `VscodeSessionHost`. **W5 stays open.**
- **W6** — the single end-to-end witness that must additionally stop at
  completion-hold and reach authorized terminal completion is **not** produced.
  **W6 stays open.**
- Elm-native tests remain `NOT_EXECUTED` (no `elm-test` runner; Elm registry
  unreachable). Compiled-kernel results are not promoted to Elm-native.

## Verification actually executed

At the amended tree (2026-11-30):

| Check | Command | Result |
|---|---|---|
| TWL suites | `vitest run` over the 4 TWL files | **51/51 pass** |
| Typecheck | `bun run check-types` | exit **0** |
| Lint/format | `biome check` on the 7 touched files | **clean** |
| Compiled-kernel smoke | `bun elm/task-work-ledger/scripts/smoke-test.mjs` | **9/9 PASS** |
| Elm-native | `elm-test` | **NOT_EXECUTED** (missing prerequisite) |

Suite composition: authority-closure 11 (4 of them RED before repair),
reconciliation 4, elm01 27, production-runtime 9.

No existing assertion was weakened. Two elm01 fixtures were given an explicit
`workspaceRoots`/`verificationDeps` authority because the repaired production
boundary now refuses an absent authority — the assertions themselves are
unchanged.

## Scope preserved

Elm sources unchanged; stateless kernel, coordinator, sidecar and single
model-callable tool designs untouched; no Factory/Leamas development; no PCK,
Kurchatov, architecture expansion or VSIX work.

