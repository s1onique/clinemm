# Adoption Queue — ACT-CLINEMM-HAR-04 (Pi + Oh-my-pi, static)

Input to a later operator decision only; implementation authority NONE. At most five selected findings/actions. `RUNTIME_EXECUTION=NOT_EXECUTED`; `PRODUCTION_DELTA=NONE`; `PI_MUTATION=NONE`; `OMP_MUTATION=NONE`. References resolve in `source-index.json`.

## Inherited backlog crosswalk (C1–C9)

| ID | Inherited mechanism | Pi refs / limitation | OMP refs / limitation | Paired lineage | H/F IDs | Disposition | Exact guarantee scope |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C1 | Pre-effect durability/checkpoints and transaction-bound execution claim | PI-03 hooks and abort checks are in-memory only; PI-26 appendFileSync no fsync; no pre-effect claim observed | OMP-23 software-crash safe not power-loss safe, never fsync; OMP-24 flush has no fsync; speculative launch is early effect, not a claim | SHARED_ADAPTED (in-memory/no-claim) | H08, F07 | NOT_ESTABLISHED | Neither subject shows a pre-effect durable claim; append is not physical durability. |
| C2 | Distinct failed/retried/cancelled settlement vs visible history and usage | PI-07 length stop fails all calls unexecuted; PI-01 error/aborted hard exit; PI-09 message_end final | OMP-02 result message events held to call order; OMP-22 parse error never lenient | SHARED_ADAPTED | H05, F02 | CORROBORATES | Failed/truncated settlement distinct from success; usage accounting for failed attempts NOT_ESTABLISHED. |
| C3 | Durable input admission idempotency, claim/promotion/return conservation and wakeup obligation | PI-13/14/15 in-memory queues; PI-22 streamingBehavior; no durable admission | OMP-21 queue drain modes; claim/restore line-adjacent, not fully read | SHARED_ADAPTED | H02, F01 | WEAKER_OR_CONTRADICTS | In-memory queues only; crash loss of queued input possible; no conservation evidence. |
| C4 | Context-generation-aware request series identity vs retry | PI-08 transformContext/convertToLlm per request; no series identity | OMP-34 same per-request transform; OMP-05/OMP-10 argument-equality reconciliation only | SHARED_ADAPTED | H04, F03, F04 | NOT_ESTABLISHED | No request-series/epoch identity observed in either subject. |
| C5 | Exclusive scheduling/revalidation and missing-result recovery (separate mechanisms) | PI-03 validate then before hook; PI-06/21 nested calls revalidated through hooks; no per-claim exclusivity | OMP-01 hook args revision revalidated and baked; OMP-10 final-args reconciliation; OMP-24 expectedSize write precondition; missing-result recovery not inspected | SHARED_ADAPTED | H06, H08, F05, F09 | ALTERNATIVE_MECHANISM | Dispatch-time revalidation exists in both (stronger in OMP: mandatory revalidation of a hook revision); exclusive scheduling and missing-result recovery NOT_ESTABLISHED. |
| C6 | Model-window-aware one-pass output cap, provenance, retained evidence | PI-07 truncated tool calls fail unexecuted; provider stopReason length path only | OMP-26 whole-file content-hash tag; OMP-25 seen-line provenance; read-path truncation not line-anchored | OMP_ONLY_AT_SUBJECT (hash anchors) / SHARED_ADAPTED | H09, F08 | ALTERNATIVE_MECHANISM | Hash-anchored read representation and provenance exist in OMP; one-pass model-window-aware output cap NOT_ESTABLISHED in either. |
| C7 | Manifest-scoped extension capabilities, audited host rejection | PI-30/31 extension handler iteration; no manifest capability validation observed | OMP-16 lifecycle/approval/interceptor veto; no manifest capability validation observed | SHARED_ADAPTED | H10, F10 | NOT_ESTABLISHED | Both have extension hooks and host error logging; manifest-scoped capability enforcement NOT_ESTABLISHED. |
| C8 | Fenced persist-before-activation context compaction and speculative valid summary precompute | PI-23/28/29/32 append compaction with firstKeptEntryId then projection refresh; no held summary staleness predicate | OMP compaction path not inspected (limitation) | DIFFERENT_MECHANISM / NOT_ESTABLISHED | H09, F03 | ALTERNATIVE_MECHANISM | Pi appends the compaction entry to the session before refreshing the projection, canonical entries retained; not a proven durable persist-before-activation; no held-summary staleness predicate or precompute observed. |
| C9 | Composite permission-decline control propagation, separate effect denial and turn stop | PI-03 block returns error result with optional terminate; PI-04 early stop only when every finalized result sets terminate; no typed decline | OMP-01 blocked per call at scheduled slot; OMP-16 veto before launch | SHARED_ADAPTED | H03, H06, F08 | ALTERNATIVE_MECHANISM | Separate effect denial (block) and batch turn stop (all-must-terminate predicate) exist; typed composite decline control propagation NOT_ESTABLISHED in either. |

Shared lineage counts once: Pi and OMP are not independent corroboration of a shared pi-mono mechanism. Each row's OMP refs are distinct pinned refs; the guarantee scope column states what each subject actually supports.

## Selected findings/actions (5)

### Finding 1 — NEW: single-version tool-call argument binding before publication, with mandatory hook-revision revalidation

- **Pinned subject refs and lineage**: OMP-01 (pre-dispatch prepare before `message_start`/`message_end`; hook `args` revision revalidated and baked into the message), OMP-02 (result messages held in call order), OMP-10 (discard when post-hook/transform final args differ); Pi counterpart PI-03/PI-11 (validate → beforeToolCall, no args rewrite channel), PI-05 (completion-order end events, source-order result messages), PI-16 (awaited listeners). Label SHARED_ADAPTED; the difference is OMP making the hook-revised argument the single authoritative version before publication plus its revalidation.
- **ClineMM seam and gap hypothesis**: before-tool hook adapter CM-11 and event coordinator CM-21 (blobs byte-identical at ENTRY_HEAD). Gap hypothesis: ClineMM may not bind a hook-revised tool argument back into the published assistant message with revalidation so that history, events, persistence and execution agree (not verified in ClineMM production this pass).
- **Invariant / payoff / cost / risk**: one version of a tool call everywhere; prevents a hook that revises args from diverging from what executes or persists. Cost: one prepare phase before publication; risk: ordering change to message publication and re-validation failure semantics.
- **Decisive future witness and RED**: a pre-tool hook rewrites arguments for a two-call batch; assert message_end, persisted entry and executed args are the identical validated revision and that an invalid revision is rejected. **RED**: message_end or execution carries the pre-hook arguments, or an unvalidated revision executes.
- **Recommendation**: adopt as candidate for a later operator decision (deferred implementation); not implementation authorization.

### Finding 2 — REFINES_C9: all-must-terminate batch predicate separates effect denial from turn stop

- **Pinned subject refs and lineage**: PI-03, PI-04, PI-11 (block result with `reason` and optional `terminate`; early termination only when every finalized result sets terminate true); Pi-only at subject for this exact predicate; OMP has per-call blocked records OMP-01 without the same batch predicate observed.
- **ClineMM seam and gap hypothesis**: tool pre-hook adapter CM-11 and approval identity CM-05; prior C9 (HAR-03) composite decline propagation. Gap hypothesis: ClineMM's batch termination semantics after a denial may not implement an explicit all-must-terminate predicate (not verified).
- **Invariant / payoff / cost / risk**: a denial prevents its own effect and can request turn stop without being confused with ordinary failure; cost minimal (one flag in the finalized outcome); risk: misclassifying blocked as error if the flag is dropped across composite boundaries.
- **Decisive future witness and RED**: two-call batch where one call is blocked with terminate and the other succeeds; assert denied effect never runs and the turn stops only under the stated predicate. **RED**: continuation after a stop-requesting denial, or stop on a single non-blocking denial.
- **Recommendation**: refine C9 scope; no new ACT now.

### Finding 3 — NEW: whole-file content-hash read tag as edit anchor with session-scoped seen-line provenance

- **Pinned subject refs and lineage**: OMP-25 (session-scoped `EditStore` with snapshots, hashline tags, seen lines), OMP-26 (tag = content hash of whole file; header emitted only for whole-line windows), OMP-27 (post-write expected-content compare). OMP_ONLY_AT_SUBJECT: no comparable anchor identity in the sampled Pi read/edit path. Public hashline performance numbers are not executable evidence and are not relied on.
- **ClineMM seam and gap hypothesis**: ALS/code-intelligence and editor host bridge are prior-epic surfaces; no current CM anchor re-derived this pass. Gap hypothesis: ClineMM read/edit path may not carry a content-hash anchor with seen-line provenance (bounded recon needed).
- **Invariant / payoff / cost / risk**: stale anchors reject before write; token-efficient model-facing representation. Cost: a per-conversation store and tag emission; risk: anchor mismatch detection is not protection against a change between verification and write (the observed post-write compare is after the write).
- **Decisive future witness and RED**: edit using a tag captured before an intervening external change; assert rejection before any write. **RED**: the edit writes despite the stale anchor, or a partial multi-file write is reported as success.
- **Recommendation**: candidate deferred pending a bounded ClineMM edit-path recon.

### Finding 4 — REFINES_C5: optimistic expected-size write precondition and per-launch serialization

- **Pinned subject refs and lineage**: OMP-24 (`SessionWriteConflictError` carrying `expectedSize`, append synchronous before promise settles, no fsync), OMP-15 (per-item launch serialized behind a promise queue so ids/permits stay in item order), OMP-14 (canonical-json equality for adoption). Pi counterpart PI-26/PI-27 (appendFileSync, full rewrite without precondition). Label SHARED_ADAPTED.
- **ClineMM seam and gap hypothesis**: StateManager/session persistence CM-13 and session host CM-15; prior C1/C5. Gap hypothesis: ClineMM session-file replace may not carry an optimistic size precondition against a stale writer (not verified).
- **Invariant / payoff / cost / risk**: a stale writer must not overwrite another writer's durable entries; cost one stat/size compare; risk false conflicts.
- **Decisive future witness and RED**: two writers load then replace a session with expectedSize precondition; assert one conflict rejection and no lost entries. **RED**: second writer silently discards the first's entries.
- **Recommendation**: refine C5 scope; not a cross-process lock proof (NOT_ESTABLISHED).

### Finding 5 — NEW (deferred): scoped memory backend trust boundary with default-off gating, approval-typed retain, and recall-as-session-entry

- **Pinned subject refs and lineage**: OMP-28 (default off; rpc/acp protocol default off), OMP-29 (recall read approval, scoped), OMP-30 (global retain requires write approval), OMP-31 (session_id/cwd/source/veracity metadata), OMP-32 (subagent aliases parent bank; auto-recall/retain stay with parent), OMP-33 (DOCUMENTED: recalled memory is background context, not instructions; first-turn recall stored as a `memory_recall` entry and re-sent unchanged on resume/fork). OMP_ONLY_AT_SUBJECT; no comparable memory backend in the sampled Pi.
- **ClineMM seam and gap hypothesis**: no ClineMM memory seam located this pass; prior myc/Hindsight investigations referenced only. Gap hypothesis: if a memory backend exists, recall injection might lack a background-not-instructions distinction or an approval boundary for global writes.
- **Invariant / payoff / cost / risk**: recalled data is background context, never authority; global writes require write approval. Cost: gating and an approval predicate; risk: external service contact (hindsight remote) and scope leakage if scoping misconfigured.
- **Decisive future witness and RED**: with a per-project scoped backend, recall from another project's corpus; assert no cross-project result and that recalled text cannot act as an instruction. **RED**: cross-project memory returned, or a recalled item treated as authority.
- **Recommendation**: deferred; needs bounded recon of any ClineMM memory seam before RED.

## Rejected patterns (with evidence)

1. **Speculative side effects / early subagent launch** (OMP-11…OMP-19): a child run can start from a partial streamed object before final validation, final hook/approval decision and argument reconciliation; abort/discard is a cancellation request and cannot revoke an already performed effect (see F02, F05, F06). Adopting speculative *effect* launch contradicts our VTK-AA/BWA authority (no pre-authorization side effect, no stale result admission, no cancellation-as-containment assumption). If the preparation/planning idea is interesting, only a bounded **pure preparation** investigation (prepare/validate with zero effect and zero provider dispatch) may be proposed later; not automatic speculative execution.
2. **Treating JSONL append / no-fsync writes as physical durability or exactly-once effects** (PI-26, PI-27, OMP-23, OMP-24).
3. **Treating an already-started child or an optimistic size precondition as containment or cross-process exclusion** (OMP-14, OMP-24).
4. **Wholesale adoption of the OMP agent-loop structure or native hashline implementation**: no source copying; design ideas only; MIT notices recorded.
5. **Using public hashline performance numbers as evidence**: not executed here.

## Unresolved rows, rejected ideas and reopen conditions

- **H11 / H12 (provider adapters and oracle/test harness)**: not inspected (bounded non-coverage). Reopen only as a dedicated provider-protocol or test-harness recon with its own authority.
- **#2113 (Pi/OMP)**: static classification only, no issue status/PR checked and no runtime reproduction. Pi default path: SOURCE_PATH_EXCLUDES_REPORTED_RACE (hooks in agent-core; message_end awaited; listeners awaited). OMP: excludes by pre-message_end hook ordering, but `#emit` does not await listeners. Reopen under an authorized runtime-reproduction ACT.
- **OMP speculative launch**: static only; no child launched. Reopen only for a bounded pure-preparation investigation with a falsifiable zero-effect witness.
- **Hash-anchored edit validation-to-write race**: OMP's compare is after write in the observed code; reopen with a narrow source read of the edit write path before any adoption.
- **Memory trust boundary**: cross-project leakage and external contact are backend/config dependent; no ClineMM memory seam located. Reopen only after bounded ClineMM recon.
- **Compaction held-summary staleness (C8)**: no held summary in Pi; OMP compaction not inspected; reopen if later source adds a held summary.
- **Cross-process writer exclusion**: not established in either subject.

## First-wave synthesis across HAR-01..04

- **Slice A — C3 durable input admission conservation (reliability/authority)**. HAR-01 (DSH) and HAR-03 (OpenCode inbox) both found durable pending-admission mechanisms; HAR-04 found neither Pi nor OMP keeps durable queued input, so no new corroboration from this window. ClineMM seam already identified: CM-14 `SessionPendingPromptsEvent` and CM-15 `SdkSessionHost` pending prompt admission/queue/projection. **Readiness: NEEDS_BOUNDED_RECON** — determine whether ClineMM pending-row removal and visible-message insertion are one durable transaction before building RED.
- **Slice B — C9/C5 tool-authority boundary witness (reliability/authority)**. HAR-03 C9 gave the composite permission-decline (#69433) discriminator; HAR-04 adds OMP's mandatory hook-args revalidation before publication and Pi's all-must-terminate predicate pointing at the tool pre-hook adapter CM-11 and approval identity CM-05 as the ClineMM seam. **Readiness: READY_FOR_PRODUCTION_SEAM_WITNESS** for a hook-revision/denial ordering witness against CM-11/CM-05; treat the composite-decline propagation part as NEEDS_BOUNDED_RECON.
- **Slice C — C6/H09 hash-anchored read/edit provenance (economics/experience)**. HAR-02 C6 (one-pass output cap with provenance) and OMP-25/OMP-26 whole-file hash anchors indicate an economics/experience slice on the ClineMM ALS/code-intelligence and editor host bridge read/edit path. No current ClineMM anchor was re-derived this pass. **Readiness: NEEDS_BOUNDED_RECON** — locate the ClineMM read/edit seam and check whether any anchor/provenance representation exists before RED.
- Deferred: OMP speculative launch (rejected for effects; only bounded pure-preparation investigation may be proposed later); memory trust boundary (no ClineMM seam found). No implementation ACT or epic board change is made now.
