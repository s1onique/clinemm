# ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02

**Primary epistemic purpose:** `ACTIVATION-AUTHORITY-LIFETIME-CONSERVATION` (no TWL semantics change)

**Authorization:** operator ACT (CORRECTION-02), `main` @ `8e0d1d9db30d80c7317fbabd598b045dbc9576fa` (REVIEWED_HEAD)

**Verdict:** `PASS_ACTIVATION_AUTHORITY_LIFETIME_CONSERVED`
(source + connected witnesses GREEN, RED/GREEN bounded necessity measured)

> **Scope discipline.** REC-06 stays CLOSED. The accepted pending/settled lifecycle
> and every CORRECTION-01 repair are preserved: a pending decision is still replaced
> by the next activation's own resolution, and a settled decision is still conserved.
> Nothing here touches TWL correctness, quantum accounting, scheduling, the Elm
> kernel, assurance classes, permission infrastructure or durable TWL precedence.

---

## 1. Problem (measured, not inferred)

CORRECTION-01 made the activation decision's LIFECYCLE explicit but bounded the
handoff by **capacity**: one `Map` per session id with

```
PENDING_POLICY_LIMIT = 128
evictForCapacity():           # on every bind, at >= 128 records
    evict the OLDEST SETTLED record, else the OLDEST PENDING record
```

The victim is chosen by **insertion order**, so the authority that disappeared was
decided by *unrelated traffic*, not by the lifecycle that owns it. Two counterexamples
are sufficient, and both are reachable by the ordinary `bindSessionExecutionPolicy`
seam (`cline-session-factory.buildSessionConfig` for a rebuild, and
`sdk-task-start-coordinator.initTask` for a fresh allocation):

| # | Sequence | Outcome at REVIEWED_HEAD |
| --- | --- | --- |
| X | bind a PENDING decision for session S; allocate 128+ unrelated sessions | S's decision is gone — the activation loses its own unresolved authority, and the next ACT activation silently re-resolves |
| Y | bind + SETTLE an incumbent OFF decision for S; allocate 128+ unrelated sessions | S's ESTABLISHED authority is gone (settled records are evicted FIRST); a later model-default ON rebuild is then accepted, i.e. the session silently acquires an authority it was promised never to acquire |

`bindSessionExecutionPolicy`'s own contract — "an established authority is never
retro-actively re-decided mid-session" — was therefore falsifiable by traffic.

The reviewed production module is identified exactly:

```
REVIEWED_HEAD:                              8e0d1d9db30d80c7317fbabd598b045dbc9576fa
apps/vscode/src/sdk/task-work-ledger/activation-policy.ts  blob 832da365ef1095c6eb1738e3db2b90f7ff45e37a
```

(the same blob the independent review reconstructed).

## 2. W0 — discriminators against the REAL production module

No stand-in registry and no re-implementation: every witness imports
`apps/vscode/src/sdk/task-work-ledger/activation-policy.ts` directly.

| Witness | Subject |
| --- | --- |
| `X` | pending decision retained across 300 unrelated bindings (asserted BEFORE any rebuild or re-resolution) |
| `Y` | settled incumbent OFF retained across 300 unrelated bindings, and a model-default ON rebind returns the ESTABLISHED policy |
| `D` (corrected) | the connected PLAN activation's own pending decision is asserted **by identity, before** the ACT rebuild |
| `F` (extended) | the connected established incumbent OFF survives 300 bindings of intervening capacity pressure **and** the subsequent model-default ON rebuild |

Witness `D` is the correction the review demanded: the previous revision asserted only
the post-rebuild outcome, which **cannot discriminate**, because the ACT activation
resolves the *same* model default and would silently re-decide an evicted record with
an identical value. The witness now captures `peekSessionExecutionPolicy(sessionId)`
by object identity and asserts it is still that object after the pressure.


## 3. W1 — the bounded repair

**Rule:** neither pending nor established authority may disappear because unrelated
sessions were allocated. The lifetime of a decision is the lifetime of the session
that OWNS it.

1. **Removed arbitrary capacity eviction.** `PENDING_POLICY_LIMIT` and
   `evictForCapacity()` are deleted; `bindSessionExecutionPolicy` no longer inspects
   any other session and no longer refreshes insertion order for eviction purposes.
   Nothing else about the lifecycle changed: a `settled` record is still conserved,
   a `pending` record is still replaced by the next activation's own bind.
2. **Tied retention to the owning lifecycle with EXPLICIT release.** The existing
   `clearSessionExecutionPolicy` is now wired into the host's existing **terminal
   session-deletion** seam, `SdkTaskHistory.deleteSession` — the same method that
   already removes the session-owned TWL evidence directory, placed before the cloud
   branch because a deleted cloud session is equally terminal for the local
   activation. Release is per session id, idempotent, and never re-resolves.
3. **No new authority.** No second registry, no persistence subsystem, no TTL, no
   background collector, no new scheduling authority: one in-memory `Map`, one
   release seam that the host already runs.
4. **Not a replacement seam.** `SdkSessionLifecycle.replaceActiveSession` /
   `endActiveSession` are deliberately NOT wired: mode / provider / terminal-mode /
   MCP rebuilds reuse the SAME session id and must conserve the decision. That is the
   CORRECTION-01 conservation, and witnesses `E'` and `F` still hold it.
5. **Refusal, not silent re-resolution.** With no capacity eviction there is no path
   on which an authoritative pending decision is dropped, so no explicit refusal
   branch is needed. Nothing in the repair re-resolves a decision that exists:
   `settleSessionExecutionPolicy` consumes, `bindSessionExecutionPolicy` conserves,
   `peekSessionExecutionPolicy` observes.
6. **Durable TWL precedence untouched.** The durable ledger snapshot still decides a
   RESTORED session and its persisted completion policy still wins
   (`attachTaskWorkLedgerForStartedSession` unchanged).

**Fresh-task duplicate-resolution path — checked, no divergence reproduced.**
`sdk-task-start-coordinator.initTask` resolves the policy ONCE from the built
config's effective identity and consumes the value returned by
`bindSessionExecutionPolicy`; `cline-session-factory.buildSessionConfig` binds only
when it was handed an existing `sessionId` (the rebuild path), so a fresh task has
exactly one resolution and one bind. No second resolution exists to diverge, so
nothing was changed there.

## 4. W2 — qualification (executed, not asserted)

Subjects: `apps/vscode`, `node v26.0.0`, `bun 1.4.4`, `vitest 4.1.10`,
REVIEWED_HEAD `8e0d1d9db` plus this correction in the working tree.

| Required property | Witness | Result |
| --- | --- | --- |
| Pending decision survives capacity pressure | `X` (and connected `D`) | GREEN |
| Settled incumbent OFF survives pressure **and** a subsequent model-default ON rebuild | `Y` (and connected `F`) | GREEN |
| Pending PLAN decision remains replaceable by the legitimate ACT activation | `X` tail, `E`, `A`, `B`, `C` | GREEN |
| Explicit lifecycle release removes obsolete decisions | `SdkTaskHistory` release witness (real `deleteTaskFromState`) | GREEN |
| Ordinary sessions do not accumulate unowned handoffs indefinitely | release witness + teardown controls | GREEN |
| All existing activation-authority witnesses remain green | correction01 (8) + model-defaults01 (15) | GREEN |
| No R2/TWL coexistence | `expectOneRecoveryArchitecture` on every connected witness | GREEN |
| No Elm or scheduling change | `git diff --stat` touches no `elm/` and no scheduling module | confirmed |

Suites executed: `task-work-ledger.activation-policy.correction02.test.ts`,
`task-work-ledger.activation-authority.correction01.test.ts`,
`task-work-ledger.model-defaults01.test.ts`, `sdk-task-history.test.ts`
→ `4 files / 67 tests passed`.

Full base suite (`vitest run --config vitest.config.ts`): the failing set is
**identical** with and without the correction (182 tests / 68 files, pre-existing
machine/environment class); the test count moves `6716 → 6721`, exactly the 5 new
witnesses.

Typecheck `tsc --noEmit` → exit 0. Lint (biome, touched files) → exit 0.
No baseline was refreshed.

## 5. Bounded necessity (RED then GREEN)

| Receipt | Reverted thing only | Result |
| --- | --- | --- |
| `02-necessity-reverted.log` | the production module only (`activation-policy.ts` → reviewed blob) | `4 failed / 8 passed` — exactly `X`, `Y`, `D`, `F` RED, every other activation witness GREEN |
| `03-necessity-release.log` | the single `clearSessionExecutionPolicy(sessionId)` call only | the release witness RED (`expected {…} to be undefined`), 39 skipped |
| `01-witnesses-green.log` | nothing | `67 passed` |

The outcome is therefore attributable: removing the capacity eviction turns exactly
the four retention witnesses GREEN, and removing the release wiring turns exactly the
release witness RED.

## 6. W3 — receipts and handoff

`.factory/evidence/ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02/` holds the raw
output of every gate, each bound by digest to the work item:

| Receipt | Subject |
| --- | --- |
| `01-witnesses-green.log` | correction02 + correction01 + model-defaults01 + sdk-task-history WITH the correction (`67 passed`) |
| `02-necessity-reverted.log` | the same witnesses with ONLY the production module reverted (bounded necessity) |
| `03-necessity-release.log` | the release witness with ONLY the release call ablated |
| `04-typecheck.log` | `tsc --noEmit` → exit 0 |
| `05-lint.log` | biome lint on the touched files → exit 0 |
| `06-base-suite-comparison.log` | base suite WITH vs BASELINE (identical failing set) |
| `07-source-identity.log` | HEAD, reviewed blob, working-tree digests, diffstat |

**No sandbox packaging was performed by this session.** The canonical packaging
command is owned by the operator and is used verbatim:

```bash
python3 scripts/build-dogfood-vsix.py --force
```

No ad hoc packaging pipeline, no `vsce` invocation and no substituted script.

### LIVE operator qualification (short, unchanged)

One fresh MiniMax M3.1 Flash task with BOTH TWL environment switches unset; then a
PLAN→ACT switch on the same session. Verify: the durable sidecar appears with
`completionPolicy === semantic_attestation_authorized`; the TWL tool is registered; no
`boundedObjectivePolicy` request appears for that activation; and the decision survives
unrelated session allocation (open a few other tasks first). No repetition of Round C.

## 7. Out of scope (untouched)

Elm, scheduling authority, quantum accounting, assurance relaxation, permission
infrastructure, context ceiling, per-objective reasoning effort, global default-on
rollout, durable TWL precedence, REC-06.

## 8. Ledger binding

Work item: `EPIC-CLINEMM-IECR/TWL-ACTIVATION-AUTHORITY-CORRECTION01` (still `open` /
acceptance `pending`; this correction satisfies its retention criterion).

| Ledger record | Identity |
| --- | --- |
| ACT | `ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02` |
| Evidence | `EVIDENCE-ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02-CLOSURE-WITNESSES`, `-NECESSITY`, `-NECESSITY-RELEASE`, `-TYPECHECK`, `-LINT`, `-BASE-SUITE-COMPARISON`, `-SOURCE-IDENTITY`, `-REPORT` |
| Decision | `DECISION-ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02-LIFETIME-NOT-CAPACITY` |
| Knowledge | `KNOWLEDGE-ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02-RELEASE-SEAM` |

**Terminal disposition:** `PASS_ACTIVATION_AUTHORITY_LIFETIME_CONSERVED`.

release witness RED.

---

# ADDENDUM A — terminal addendum (CORRECTION-02)

**Authorization:** operator review of `6383d398b76c3a151aac338cc8944804d7cf67d8`
(the entry head named by the review). The capacity-eviction repair above is
**accepted and was not reopened**: this addendum measures it, it does not redesign it.
No new lifecycle subsystem was introduced.

## A.1 The defect (measured, not inferred)

`clearSessionExecutionPolicy(sessionId)` was placed as the **first statement** of
`SdkTaskHistory.deleteSession`, i.e. it ran *before* the asynchronous deletion was
attempted. A settled decision is an ESTABLISHED execution authority that
`bindSessionExecutionPolicy` promises to conserve; a deletion that **rejects**
leaves the session — and therefore its resume path — alive, but the authority was
already gone, so the resumed session silently re-acquired an authority by
re-resolution.

Reproduced through the real `SdkTaskHistory.deleteTaskFromState` seam (no stand-in):
bind → settle an incumbent OFF decision → make the underlying deletion reject →
observe the authority.

| Path | Underlying deletion | At the entry head |
| --- | --- | --- |
| local | `host.delete(sessionId)` rejects | settled decision **destroyed** |
| cloud | `cloud.delete(sessionId)` rejects | settled decision **destroyed** |

Receipts: `01-ordering-red.log` (RED against the entry production blob
`5d4038c72`), `03-necessity-ordering-ablation.log`.

## A.2 The repair

Release is now a **post-condition of a SUCCESSFUL deletion**, in every terminal
branch:

```
cloud branch:  await cloud.delete(id)     → clearSessionExecutionPolicy(id) → invalidate
local branch:  await host.delete(id)      → legacy cleanup → evidence disposal
                                          → clearSessionExecutionPolicy(id) → invalidate
```

No new subsystem: the same single release function, the same seam, the same
in-memory handoff. Preserved properties:

- **successful deletion still releases** (the GREEN half of the ordering property);
- **per-session isolation** (release is by session id; a neighbour's decision is untouched);
- **idempotency** (a repeated deletion of an already-gone session is a no-op for the release);
- **rebuild conservation** (mode / provider / terminal / MCP rebuilds call neither branch);
- **no capacity eviction**, no TTL, no background collector, no second registry.

Receipts: `02-ordering-green.log` (4 affected files / 70 witnesses GREEN),
`03-necessity-ordering-ablation.log` (reverting ONLY the ordering REDs exactly the
two ordering witnesses and leaves the success-boundary release witness GREEN).

## A.3 B — execution-subject reconciliation

The predecessor GREEN receipts named working-tree digests, not committed blobs.
Measured file-by-file against the entry head (`06-subject-reconciliation.log`):

| Recorded | Committed at `6383d398b` | Status |
| --- | --- | --- |
| `596fb7ca` activation-policy.ts | `596fb7ca` | EQUAL |
| `5d4038c7` sdk-task-history.ts | `5d4038c7` | EQUAL |
| `aa0b7378` sdk-task-history.test.ts | `aa0b7378` | EQUAL |
| `947948ef` activation-authority.correction01.test.ts | `947948ef` | EQUAL |
| `2150d321` activation-policy.correction02.test.ts | `4fe2bbb3` | **DIVERGES** |

The divergence is a biome format reformat of a single `expect(...)` call — same
assertions, same witnesses, same order, **no semantic difference** — but byte
equivalence nevertheless **fails**, so the affected witnesses were re-executed
against the corrected committed source:

- `02-ordering-green.log` — the committed discriminator blob `4fe2bbb3` plus the
  corrected production source: 70/70 GREEN;
- `08-necessity-capacity-committed-subject.log` — with ONLY `activation-policy.ts`
  reverted to the reviewed module, on the **committed** discriminator: exactly
  `X` and `Y` RED, both release witnesses GREEN. The accepted capacity repair is
  *measured*, not reopened.

Subject classes are kept distinct (`07-source-identity.log`): **corrected
execution** (content digests `c897d540`, `be9ab270`, `895cb911`, `4fe2bbb3`,
`947948ef`, `1f8e6a34`), **ablation** (`cc170d52` ordering ablation;
`832da365` capacity ablation) and **publication** (the commit whose tree carries
exactly the corrected-execution digests).

The predecessor receipts `01..07` of
`.factory/evidence/ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02/` were **not**
rewritten: their bytes are historical. Their incorrect criterion associations were
withdrawn with the native ledger operation and re-bound under
`...-CORRECTION-02-A-*` identities.

## A.4 C — gates and handoff

| Gate | Result | Receipt |
| --- | --- | --- |
| affected tests (4 files) | 70 passed | `02-ordering-green.log` |
| ordering necessity | exactly 2 RED, release witness GREEN | `03-necessity-ordering-ablation.log` |
| capacity necessity on committed subject | exactly X/Y RED | `08-necessity-capacity-committed-subject.log` |
| `bun x tsc --noEmit` | exit 0 | `04-typecheck.log` |
| biome lint + format, 4 touched files | exit 0 | `05-lint.log` |
| subject reconciliation | 4 EQUAL / 1 DIVERGES (format only) | `06-subject-reconciliation.log` |
| ledger validation | PASSED | terminal handoff |
| board drift | no drift | terminal handoff |

No baseline refresh. No sandbox packaging. No Elm or scheduling change.
REC-06 remains CLOSED.

**Terminal disposition (unchanged):** `PASS_ACTIVATION_AUTHORITY_LIFETIME_CONSERVED`.

