# Adoption Queue — ACT-CLINEMM-HAR-05 (Swamp, static)

Input to a later operator decision only; implementation authority NONE. At most five selected candidate actions; <=3 first-wave slices. `RUNTIME_EXECUTION=NOT_EXECUTED`; `PRODUCTION_DELTA=NONE`; `SWAMP_MUTATION=NONE`. References resolve in `source-index.json`.

## Inherited backlog crosswalk (C1–C12)

| ID | Inherited mechanism | Swamp refs / limit | Related H/F | Prior HAR provenance | Current ClineMM seam (if established) | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| C1 | Pre-effect durability / checkpoint, transaction-bound execution claim | SW-01..SW-05, SW-07..SW-15 recorded start barrier; commit-log UoW; no-op default checkpointer; not fsync | H08, F07 | DSH, OpenCode, Pi/OMP (C1) | CM-06 deferred-completion barrier, CM-10 before-model checkpoint, CM-09 beforeTool | CORROBORATES (selected executor with real journal; scope-limited by no-op defaults) |
| C2 | Distinct failed/retried/cancelled settlement vs visible history and usage | SW-17 unknown status; SW-40 retry refusals; SW-01 per-attempt start identity | H03, H05, F02 | DSH, Sakana | CM-01/CM-07 ELM completion authority; EAC/TOCA | CORROBORATES (workflow-step scope; usage/economics not mapped) |
| C3 | Durable input admission idempotency, claim/promotion/return conservation and wakeup obligation | SW-20 write-once inputs; SW-37 gate state; SW-38 continuation claim | H02, F01 | DSH, Sakana, OpenCode | CM-03 pending-prompts boundary, CM-08 pending event; C3/HAA seam | ALTERNATIVE_MECHANISM (inputs write-once + claims; not a durable inbox) |
| C4 | Context-generation-aware request-series identity vs retry | SW-19 definition fingerprint; SW-17 mismatch refusal | H04, F03 | DSH | CM-15/CM-16 epoch/completion identity | ALTERNATIVE_MECHANISM (definition fingerprint != request-series identity) |
| C5 | Exclusive scheduling/revalidation and missing-result recovery; write preconditions | SW-22/23 run write fence; SW-38/39 claims; SW-17/18 recovery; SW-23 in-flight save | H03, H08, F04, F09 | DSH, OpenCode, OMP | CM-15/CM-16 epoch fencing; VTK-09 | ALTERNATIVE_MECHANISM (record fence, not containment of effect) |
| C6 | Model-window-aware one-pass output cap, provenance, retained evidence | not established (H09 NOT_ESTABLISHED) | H09 | Sakana | CM-13 compaction (different axis) | NOT_APPLICABLE |
| C7 | Manifest-scoped extension capabilities, audited host rejection | not established this pass | H10 | Sakana | CM-12 sandbox policy; CM-09 hook adapter | NOT_ESTABLISHED |
| C8 | Fenced persist-before-activation context compaction and held summary validity | not applicable (no model compaction) | — | Sakana, OpenCode | CM-13 | NOT_APPLICABLE |
| C9 | Composite permission-decline control propagation, effect denial vs turn stop | guard presence != approval (SW-17); approval gate (SW-37) | H06, F08 | OpenCode, Pi/OMP | CM-02 occurrence approval; CM-09 beforeTool | NOT_APPLICABLE (no model-turn composite decline analogue) |
| C10 | Single validated/authorized argument revision and ordered result identity; re-admission after rewrite | SW-20 write-once inputs; SW-24 provenance label | H04, H06, F03 | OMP; HAA-01/C1 | CM-09 beforeTool (HAA-01/C1 seam) | NOT_ESTABLISHED (argument revision authority not established in Swamp workflow path) |
| C11 | Whole-file content-hash read anchor, seen-line/edit provenance and stale write precondition | not applicable (no file-edit read anchor) | — | OMP | ALS/code-intelligence (prior epic) | NOT_APPLICABLE |
| C12 | Scoped memory trust/provenance and recall authority | not applicable (no memory backend) | — | OMP | no ClineMM memory seam located | NOT_APPLICABLE |

## Selected candidate actions (<=5)

### Candidate 1 — REFINES_C1/C5: recorded-start barrier + unknown-effect guarded recovery
- **Pinned refs**: SW-01, SW-02, SW-09..SW-15 (recorded-start barrier; StepStartUnrecordedError; no-op default checkpointer), SW-17/SW-18 (recovery: guarded vs unguarded, --acknowledge-unknown), SW-04/SW-05/SW-07 (commit-log UoW; progress errors logged).
- **Guarantee/limit**: for the selected `DefaultStepExecutor` with a real journal/commit checkpointer, a step's method cannot run until its start commits, and a definitive start-commit failure stops the run before the method body; progress checkpoints that fail are logged. A guard is only a presence-flag, not an evaluation; durability is application-record, not fsync; no-op defaults weaken the barrier.
- **ClineMM seam**: deferred-completion barrier CM-06 and beforeTool CM-09 (HAA-01/C1 ongoing). Bounded recon gap: ClineMM has no workflow-step recorded-start journal by that name; whether existing pre-effect barriers give equivalent record-before-effect ordering under a real (non-noop) authority is unverified.
- **Invariant/payoff/cost/risk**: an irreversible/credential-mediated effect must not begin unless its intent was durably recorded; payoff = a closed failure mode without a new orchestrator; cost = one pre-effect record write per step; risk = latency and a new failure mode if recording is slow/unavailable.
- **Decisive future witness + RED**: reject the start-record commit at the selected production boundary; assert dispatch count and effect count remain zero. **RED** = any method/effect dispatched after a definitive start-record failure, or a start falsely certified durable.
- **Recommendation**: ADOPT_FOR_FOLLOWUP_RECON (a C1/C5 refinement; no new generalized orchestrator; not implementation authorization).

### Candidate 2 — REFINES_C5/C3: claim/load/write-fence + immutable definition/input identity
- **Pinned refs**: SW-19 (definition fingerprint), SW-17 (legacy fingerprint refusal), SW-20 (write-once inputs), SW-22/SW-23 (run write fence, 2s in-flight wait), SW-38/SW-39 (continuation claim liveness, operator staleness).
- **Guarantee/limit**: a changed workflow definition or admitted input cannot silently resume a prior run; a stale owner's run-record write is fenced once closed/takenOver — but a save whose write had already begun still lands (2s bound), a fence is not containment of an in-flight external effect, and no-op defaults are open.
- **ClineMM seam**: epoch/occurrence fencing CM-15/CM-16 and VTK-09; HAA-01/C1 ongoing. Bounded gap: whether ClineMM's write boundary rejects a stale writer's commit after a successor's takeover is not re-derived here.
- **Invariant/payoff/cost/risk**: a successor's state must not be overwritten by a stale owner; a resume must revalidate the frozen definition/input identity. Cost = one fingerprint compare + fence check; risk = false conflicts and mistaking a fence for effect containment.
- **Decisive future witness + RED**: old owner challenges the write boundary after takeover — RED = stale owner commits successor-visible state. Separately: altered frozen input/definition tries to resume — RED = altered admitted value/definition initiates work without authorized re-admission.
- **Recommendation**: ADOPT_FOR_FOLLOWUP_RECON (a C5/C3 refinement, keeping a single canonical authority; not a new fence/claim subsystem).

### Candidate 3 — Factory/APPVERIF: exact-source, non-vacuous verification receipt consumer
- **Pinned refs**: SW-25/SW-26 (allPassed non-vacuity rule; machinery excluded; unknown counts failed), SW-27 (exactly one run per required workflow by name), SW-28/SW-29 (errors vs warnings: missing config hash and freshness downgraded to warnings), SW-30 (fail-closed merge predicate; --match-head-commit).
- **Guarantee/limit**: exact commit binding (subject.commit == PR head) and a fail-closed merge gate are strong; but receipt binding is equality-only (not authenticity), config-absent and stale are warning-only, and affectedCommands is unchecked.
- **ClineMM seam**: host-owned executable qualification (repository-hygiene/extension-typecheck) + semantic attestation, producer/consumer distinction (VTK/APPVERIF/Factory). Gap to check: does any ClineMM qualification consumer grant success when a required executed receipt is absent or a source/config binding is merely equal (self-asserted)?
- **Invariant/payoff/cost/risk**: a receipt for required executed checks must be present and bound to exact source; "missing binding" must fail closed rather than warn. Payoff = non-vacuity; cost = tightening predicate checks; risk = breaking accepted attestations if tightened carelessly.
- **Decisive future witness + RED**: feed a malformed/stale/wrong-subject/false-gate receipt into the real qualification consumer (offline, future ACT). **RED** = required execution or source identity can be missing while qualified success is granted.
- **Recommendation**: ADOPT_FOR_FOLLOWUP_RECON only if a real discriminating gap is found in the current ClineMM consumer; otherwise DEFER (existing Factory/APPVERIF may already subsume it). Not a new Factory project.

### Candidate 4 — C7/C12/worker: data provenance and remote placement boundary
- **Pinned refs**: SW-24 (provenance authored by byte equality), SW-33/SW-34 (fail-not-local outside orchestrator; dispatcher default null; declaredWrites), SW-36 (target bypasses unverified filter), SW-35 (DOCUMENTED orchestrator/worker split).
- **Guarantee/limit**: a placed step fails rather than running locally outside an orchestrator; but provenance is a byte-equality label (not permission), and target-pinned placement bypasses the unverified-worker filter.
- **ClineMM seam**: MCP independent worker / approval-security model / instruction provenance (prior epics); no single established ClineMM seam re-derived this pass.
- **Invariant/payoff/cost/risk**: external input must not gain authored authority by matching authored bytes; a placed worker must not silently fall back to local execution.
- **Decisive future witness + RED**: externally supplied value identical to authored default, or a placed-but-unavailable worker. **RED** = provenance/authority promotion by byte equality where it authorizes effect, or unapproved local dispatch after a remote placement failure.
- **Recommendation**: DEFER (bounded recon only; not a worker-containment change).

### Candidate 5 — versioned resource/artifact evidence (C6/H09)
- **Status**: NOT_ESTABLISHED; no model-window cap or token-economics analogue; no material improvement demonstrated. **Recommendation**: REJECT for now (no claim).

## Rejected patterns (with source-grounded reason)
- Rerunning unknown side effects on recovery: Swamp does not auto-retry unknown effects; it classifies unknown and requires operator --acknowledge-unknown (SW-17/SW-18). Automatic replay would be a regression.
- Treating a guard as approval: a guard is step-presence only (SW-17), not authorization.
- Treating a lease/claim/target-pin as containment: SW-23 fence / SW-36 filter protect records/selection, not an in-flight external effect (SW-35 DOCUMENTED).
- Accepting self-asserted green/digests as execution proof: allPassed is script-asserted (SW-26) and config-absent/freshness are warnings (SW-28/SW-29).
- Missing-required-field warning as a universal fail-closed guarantee: Swamp downgrades missing config binding to a warning; we must NOT copy that.
- Permissive local fallback after explicit authorization failure: Swamp fails-not-locally for a placed step (SW-33); we must NOT add a fallback.
- Wholesale event/workflow engine/CI rewrite; unnecessary central model/harness dependencies; copying AGPL core (LICENSE/COPYING-EXCEPTION recorded).

## First-wave synthesis across HAR-01..05 (<=3 slices)
- **Slice 1 — HAA / durable admission + guarded unknown-effect recovery (reliability/authority)**. Reuses ongoing HAA-01/C1 authority work (beforeTool CM-09; deferred-completion barrier CM-06). Swamp adds a concrete recorded-start-before-effect ordering (SW-09..SW-15) and a guarded-unknown recovery (SW-17/SW-18) that corroborate C1/C5. **Readiness: NEEDS_BOUNDED_RECON** — locate the ClineMM seam where a pre-effect barrier is enforced under a non-noop authority, then build the Candidate 1 witness. Preserve both request-time and dispatch-time authorization.
- **Slice 2 — Factory / APPVERIF non-vacuity witness (reliability/authority)**. Only if a specific exact-subject/executed-receipt/consumer non-vacuity gap in the current ClineMM qualification consumer is found (Candidate 3). Existing Factory/APPVERIF may subsume it. **Readiness: NEEDS_BOUNDED_RECON** (or ALREADY_SUBSUMED if no gap). Not a new Factory project.
- **Slice 3 — omitted**: no third independent slice has a concrete discriminating witness beyond the above; earlier HAR-04 economics/experience slice (hash-anchor read/edit) is not advanced by Swamp. **Readiness: DEFER**.

Ranking rationale: ranked by reliability/authority value with a concrete witness, not by number of corroborators. Swamp is a workflow substrate, so its corroboration is design-mechanism evidence, not independent proof of ClineMM guarantees. STOP at evidence delivery.
