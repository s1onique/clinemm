# ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — Authorization

**Status:** AUTHORIZED (bounded, discovery-first). **Not implemented.**
**Authorized by:** ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 (TOC01) CORRECTION-01 closure.
**Predecessor:** `docs/acts/ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01/` (see
`artifact-binding.md` §2.5 item 2 — "Abort ORIGIN classification — still
unclassified at this boundary").

---

## 1. Why this ACT exists

TOC01 closed the **projection** defect: an interrupted run is no longer handed
to the operator as "Your turn". It deliberately published a truthful **stopped**
state (`resumable`) and authorized **no automatic resume**, because an
explicit operator cancellation and an internal runtime interruption must not
produce the same recovery behaviour.

The **origin** of an abort is still unclassified at the turn-ownership
boundary. This ACT exists to classify it — and only then, subject to the
containment authorization below, to consider a successor decision.

## 2. Starting seam (existing — no new seam is authorized)

The starting point is the **existing** abort-cause retention seam:

| Item | Value |
|---|---|
| Module | `sdk/packages/core/src/runtime/observability/sdk-abort-cause-retention.ts` |
| Existing seam | `run_abort_requested` — the **ORIGIN** boundary of a termination |
| Existing retained fact | `abortOrigin` (`sdk-abort-cause-retention.ts:152`, populated at `:388-391` from the `run_abort_requested` payload) |
| Existing terminal boundary | `run_terminated` |
| Existing tests | `sdk-abort-cause-retention.green01.test.ts`, `sdk-abort-cause-correlation.red01.test.ts` |
| Existing live producer | `sdk/packages/core/src/runtime/observability/live-preflight-abort-cause-retention.ts:114` |

**Constraint:** this ACT starts from that existing seam. It does **not**
introduce a second recorder, a second tracing framework, or a parallel
emitter. The abort origin is already **retained**; the work is to make it
**reachable and classifiable at the turn-ownership boundary**.

## 3. Authorized scope

1. **Classify the abort origin** at the turn-ownership boundary, from the
   already-retained `abortOrigin` fact — distinguishing at least:
   * an **operator-explicit** abort (explicit cancellation / intentional pause),
   * an **internal runtime** abort (the runtime abandoned the run),
   * any other origin the retained evidence actually exhibits.
2. **Establish the containment authorization** as a separate, explicit gate:
   whether a successor may be dispatched at all for a given origin and
   containment state.
3. **Only after (1) and (2) are established**, propose — as a separate,
   explicitly authorized step — the successor behaviour for each class.

## 4. Explicitly NOT authorized

* **Automatic resume must NOT be implemented** until BOTH the abort origin is
  established AND the containment authorization is established. Until then,
  the truthful stopped state published by TOC01 stands.
* No new production recorder, no new wire field, no new state machine, no new
  dispatch mechanism, and no architecture work beyond the bounded
  classification at the existing seam.
* No repackaging of the extension solely to serve this ACT.

## 5. Preconditions for any successor-dispatch proposal

| # | Precondition | Status at authorization |
|---|---|---|
| P1 | Abort origin is classified at the turn-ownership boundary from the existing retained fact | **OPEN** |
| P2 | Containment authorization is established (a successor may/may not be dispatched per origin + containment state) | **OPEN** |
| P3 | The TOC01 production repair at `fb2de599` remains un-reopened and un-invalidated | **HELD** — `fb2de599` is an ancestor of the bound candidate HEAD `faf9ad9e`; no production file was modified by TOC01 CORRECTION-01 |
| P4 | The operator-cancel path stays safe (`controller-cancel-task` commits `resumable`; the straggler guard preserves it) | **HELD** — proven by matrix T08 / RED-A |

## 6. Relationship to the TOC01 correction

TOC01 CORRECTION-01 established that the historical **site A versus site B**
attribution is **UNRESOLVED** (the BCB `markerPresent`/`markerMissing` counters
observe `this.deferredCompletionBarrier`, not the Q5
`this.deferredContinuation` marker). This ACT inherits that honesty: it must
not assume which production site committed the historical incident, and it must
not build a successor decision on that withdrawn discriminator. The
current-source RED/GREEN result for **both** sites stands
(`causality-report.md` CORRECTION-01 §0.3).

## 7. Evidence expectations

* Every classification must be established by an **executable witness** at the
  real seam, in the established `SYNTHETIC_REAL` / `REAL_PROCESS` /
  `packaged-artifact SYNTHETIC_REAL` classes.
* Coverage descriptions must match the actual assertions. Claims of
  manual-resume containment safety, exact continuation-dispatch cardinality,
  two-job ordering, dropped-publication coverage or waiting-clock
  qualification are **not** admissible unless independently witnessed (this is
  the TOC01 CORRECTION-01 §3 rule and it carries forward).
* The aggregate disposition remains subject to the honest
  `SOURCE_QUALIFIED_LIVE_PENDING` standard: a packaged-artifact
  qualification is **not** provider-driven LIVE execution.
