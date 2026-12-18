# Mechanism Matrix — ACT-CLINEMM-HAR-05 (Swamp, static)

Deterministically rendered from `mechanism-matrix.json` (no divergent claims). `RUNTIME_EXECUTION=NOT_EXECUTED`; source evidence is not executed behavior. Refs resolve in `source-index.json`.

Comparison scope: Swamp workflow/behavior execution + recovery + verification pipeline vs current ClineMM production seams (HAR-01..04 baseline). Static source only; a workflow step is not a model turn and a run is not a session.

## H01 — Workflow/run/step/invocation identities; definition revision, recorded input, start/result correlation, append vs notification ordering

- swamp_refs: SW-01, SW-19, SW-20, SW-04
- selected_path: DEFAULT_SELECTED: workflow run record (run.id) + per-step StepStart (workflowId,runId,jobName,stepName,startedAt, digest filename); definition fingerprint recorded on runPlan.
- swamp_guarantee: Every step start is a distinct content-addressed record (digest of job/step/startedAt) so one start never overwrites another (SW-01); run inputs recorded write-once (SW-20); definition shape fingerprinted (SW-19).
- limitations: Identity is application-record correlation, not a model turn/stream identity; the step start digest keys on startedAt (a re-run keeps its name but not start time); no provider request-series identity.
- clinemm_refs: CM-14, CM-15, CM-01, CM-04
- clinemm_correspondence: ClineMM has turn-phase claim (CM-14) and (sessionId,taskId,epoch) event identity (CM-15/CM-01) and durable job lifecycle store (CM-04); workflow step != model turn, so no 1:1.
- prior_candidates: HAR-04 H01, HAR-02 H01
- evidence_class: REAL_SOURCE
- disposition: REUSE_WITH_ADAPTATION

## H02 — Input admission, wait/signal/gate/continuation claim, idempotency, interruption and resume; conservation of admitted work

- swamp_refs: SW-18, SW-20, SW-37, SW-38, SW-39, SW-17
- selected_path: DEFAULT_SELECTED (CLI): resume is guarded by checkResumeInputOverrides (write-once inputs) and recovery by assessRecoveryForRun (fingerprint + guard); approval gates classified by gate_state; continuation claims acquire/release with liveness.
- swamp_guarantee: A run's admitted inputs are write-once (a new key may be added, an existing key cannot change; unrecorded keys refuse resume) (SW-20); an approval gate decision is allowed only under the run's claim (SW-37); input mutation is refused before work resumes.
- limitations: Resume input guard covers inputs, not definition mutation (that is SW-17 fingerprint); claim staleness is time/owner-based (OPERATOR_CLAIM_STALE_MS 5m); a claim takeover is not conservation of an in-flight effect; gate attempt identity is startedAt equality, not a cryptographic occurrence token.
- clinemm_refs: CM-03, CM-08, CM-02
- clinemm_correspondence: ClineMM has a host pending-prompts service boundary (CM-03) with pending event type (CM-08) and occurrence-bound approval identity (CM-02); durable pending-prompt promotion conservation is the open C3/HAA seam (not proven one-transaction here).
- prior_candidates: HAR-01 C3, HAR-03 inbox, HAR-04 C3
- evidence_class: REAL_SOURCE
- disposition: REUSE_WITH_ADAPTATION

## H03 — Workflow run/step terminal authority, error/abort/unknown, ownership/takeover, continuation vs completion; terminal cardinality

- swamp_refs: SW-17, SW-18, SW-22, SW-23, SW-38, SW-39
- selected_path: DEFAULT_SELECTED: unknown steps classified by assessRecoveryForRun; recover refuses fingerprint mismatch and unguarded unknown steps unless --acknowledge-unknown; a closed run write fence stops a late executor saving a stale record.
- swamp_guarantee: Interrupted/unknown steps are not reported succeeded; canAutoRecover requires no fingerprint mismatch and no unguarded unknown step (SW-17); a stale writer's run record is fenced (SW-22/23).
- limitations: Unknown is a workflow-step status, not a model-turn terminal; a run write fence protects the record, not an in-flight external effect; --acknowledge-unknown is operator risk acceptance, not proof of no effect; unguarded steps are 'unknown' by definition until acknowledged.
- clinemm_refs: CM-01, CM-06, CM-07
- clinemm_correspondence: ClineMM has host-owned ELM completion authority (CM-01/CM-07) and the deferred-completion barrier (CM-06); ClineMM terminal cardinality is governed by VTK-08/EAC/TOCA.
- prior_candidates: HAR-01 H03, HAR-04 H03
- evidence_class: REAL_SOURCE
- disposition: REUSE_WITH_ADAPTATION

## H04 — Frozen execution-plan identity, definition/input revision fencing; distinguish from provider request-series identity

- swamp_refs: SW-19, SW-17, SW-20
- selected_path: DEFAULT_SELECTED: runPlan carries a definitionFingerprint (computeWorkflowFingerprint); recovery compares the current workflow's fingerprint to the recorded one; legacy runs lacking definitionFingerprint are refused.
- swamp_guarantee: A changed workflow definition (name, jobs, inputs, concurrency, trigger) cannot silently resume a previous run; a run without a recorded definitionFingerprint is refused rather than resumed (drift cannot be told from evaluation).
- limitations: Fingerprint covers definition shape only (UUID excluded) — it is NOT a dependency/environment hash and NOT a provider request-series identity; input identity is separately write-once (SW-20).
- clinemm_refs: CM-15, CM-16
- clinemm_correspondence: ClineMM has completion-provenance (sessionId,taskId,completionId,episodeEpoch) and epoch identity (CM-15/16); a definition fingerprint is a different axis than a provider request-series/context-generation identity (HAR-01 C4).
- prior_candidates: HAR-01 C4, HAR-04 H04
- evidence_class: REAL_SOURCE
- disposition: REUSE_WITH_ADAPTATION

## H05 — Step attempt/result/log/receipt settlement, interrupted and retried attempts versus final result; model streaming if actually applicable

- swamp_refs: SW-01, SW-14, SW-16, SW-40
- selected_path: DEFAULT_SELECTED: each attempt records its own StepStart (startedAt in the digest); retry refuses non-terminal runs and re-opens no rejected approval; an unrecorded start fails the step before its method body.
- swamp_guarantee: A start that did not commit stops the step before the method (SW-11/14); a re-run's step keeps its name but not its start time (distinct start identity); retry selection refuses non-terminal state and rejected approvals (SW-40).
- limitations: Step attempt settlement is workflow-scope; does not map to model token streaming/usage; cumulative usage/economics not established; retry of a partial/unknown effect relies on the guard/recover path, not H05.
- clinemm_refs: CM-01, CM-06
- clinemm_correspondence: ClineMM per-attempt settlement is tool-call/stream scope (HAR-02/04); a workflow step attempt is a different unit. C1/C2 comparisons apply only at the abstract settlement level.
- prior_candidates: HAR-02 H05, HAR-04 H05
- evidence_class: REAL_SOURCE
- disposition: NOT_APPLICABLE

## H06 — Definition/argument validation; guard, approval and dispatch authorization; effects allowed by local/remote method; conflict and missing-result handling

- swamp_refs: SW-17, SW-37, SW-24, SW-33, SW-36
- selected_path: DEFAULT_SELECTED: step.guard presence gates auto-recovery (SW-17); approval gate state machine (SW-37); input provenance labels authored vs data (SW-24); placed steps dispatched via remote port, fail-not-local outside an orchestrator (SW-33).
- swamp_guarantee: Guard presence (not guard semantics) decides auto-recover vs operator acknowledgement; approval decisions allowed only under the run's claim; an explicit remote placement fails if no dispatch is available rather than running locally.
- limitations: A guard is a step property, NOT an approval/authorization; provenance is a byte-equality label, not permission; a target-pinned placement bypasses the unverified-worker filter (SW-36); the concrete DispatchService and method authorization are not fully read.
- clinemm_refs: CM-09, CM-02, CM-12
- clinemm_correspondence: ClineMM has before-tool hook adapter (CM-09 = HAA-01/C1 seam), occurrence-bound approval identity (CM-02, VTK-AA), and sandbox policy (CM-12); these are ClineMM's tool-effect authorization seam.
- prior_candidates: HAR-04 H06, HAR-03 C9
- evidence_class: REAL_SOURCE
- disposition: REUSE_WITH_ADAPTATION

## H07 — Structured jobs, DAG dependencies, wait/approval, claim/release, retry, worker ownership, interruption, cancellation and result joining

- swamp_refs: SW-37, SW-38, SW-39, SW-40, SW-36, SW-23
- selected_path: DEFAULT_SELECTED: jobs with dependsOn/dependency conditions (SW-31 workflow shape); approval gate state machine (SW-37); continuation claims with liveness (SW-38); owned run write fence (SW-23).
- swamp_guarantee: Approval gates have an explicit state (waiting/expired/decided/closed); a decision only under the run's claim; retry refuses non-terminal runs and disconnected-worker fan-out members; a worker disconnect fails a write-bearing dispatch instead of re-dispatching (SW-33 declaredWrites).
- limitations: DAG/joining is workflow-scope, not background-command ownership; worker ownership is the orchestrator's step lease (design doc, DOCUMENTED) — the concrete lease implementation and OS-level containment are not proven; a claim/lease is not containment.
- clinemm_refs: CM-04, CM-05, CM-02
- clinemm_correspondence: ClineMM BWA (background work authority) owns structured job ownership/continuation; durable job lifecycle store (CM-04) and containment verdict (CM-05) are the established seams. No new parallel authority introduced.
- prior_candidates: HAR-04 H07, HAR-01 C5
- evidence_class: REAL_SOURCE
- disposition: REUSE_WITH_ADAPTATION

## H08 — Recorded start, journal/checkpoint, write fence, physical durability, stale owner, interrupted effects and guarded recovery

- swamp_refs: SW-01, SW-02, SW-03, SW-04, SW-05, SW-07, SW-08, SW-09, SW-10, SW-11, SW-12, SW-13, SW-14, SW-15, SW-17, SW-18, SW-22, SW-23
- selected_path: DEFAULT_SELECTED: a step's start is recorded before its method (and before a vault read); the selected DefaultStepExecutor awaits startRecorded; a definitive start-record failure raises StepStartUnrecordedError and stops the run before the method body; progress checkpoints that fail are logged and the run goes on.
- swamp_guarantee: Key discriminator A: step dispatch orders recorded-start -> (vault/method); on a definitive start-commit failure, #awaitStart rejects StepStartUnrecordedError, the unrecorded start is reverted, and the run stops — no admitted method effect after failed required recording (for the selected executor, with a real checkpointer). Key discriminator B: unknown steps after interruption become 'unknown', and unguarded unknown steps require operator --acknowledge-unknown; guarded ones require a guard present.
- limitations: The no-op defaults (NO_RUN_CHECKPOINTS, OPEN_RUN_WRITE_FENCE, unclaimedRuns) mean required-start enforcement is only as strong as the injected checkpointer/fence; 'no-unit' outcome records no journal entry; a start is application-record persistence, not physical fsync durability; a fence protects the run record, not an in-flight external effect; a guard is not proof of no effect; --acknowledge-unknown is risk acceptance.
- clinemm_refs: CM-06, CM-09, CM-15, CM-16
- clinemm_correspondence: ClineMM deferred-completion barrier (CM-06), before-tool hook (CM-09), epoch/occurrence fencing (CM-15/CM-16/VTK-09) are the C1/C5/HAA seams; ClineMM does not have a workflow-step recorded-start journal by that name (bounded recon gap; HAA-01/C1 ongoing).
- prior_candidates: HAR-01 C1, HAR-04 H08/F07, HAR-03 C1
- evidence_class: REAL_SOURCE
- disposition: REUSE_WITH_ADAPTATION

## H09 — Versioned resources, artifacts, output/log provenance and limits; distinguish from model-window caps/compaction; no economics claim

- swamp_refs: SW-26, SW-31
- selected_path: CONDITIONAL/DOCUMENTED: data/output versions and resource specs are referenced by the workflow/remote step model (SW-33 resourceSpecs/fileSpecs, dataOutputOverrides); verification reports.require @swamp/verification-summary (SW-31).
- swamp_guarantee: None established for versioned resource/artifact provenance this pass; the workflow declares required reports and resource/file specs, but the output/version repository and its provenance/retention were not read in depth.
- limitations: Versioned resource/artifact output repositories were not read in depth this pass (bounded); no model-window cap/compaction analogue; no token-economics claim.
- clinemm_refs: CM-13
- clinemm_correspondence: ClineMM context compaction (CM-13) is model-window scope; Swamp versioned data versions are a different (non-transcript) resource axis. No economics comparison made.
- prior_candidates: HAR-02 C6, HAR-04 H09
- evidence_class: NOT_ESTABLISHED
- disposition: NOT_ESTABLISHED

## H10 — CLI/service composition; typed definitions and expression/data/credential/worker boundaries; configurable side-effect and extension capabilities

- swamp_refs: SW-24, SW-33, SW-34, SW-35, SW-36, SW-25, SW-15
- selected_path: DEFAULT_SELECTED (CLI): workflow commands via repoContext/execution_service with injected ports; serve registers the remote dispatcher; provenance labels inputs; placed steps route through the remote port.
- swamp_guarantee: Inputs are labeled authored vs data by byte equality with authored default/static trigger literal (SW-24); a placed step outside an orchestrator fails rather than running locally (SW-33); the orchestrator holds all state and the worker is pure compute (SW-35, DOCUMENTED).
- limitations: Provenance is a classification label (not permission or taint enforcement); the concrete DispatchService, method authorization and the credential reference-vs-resolved-value boundary were not fully read; the design doc is not proof of runtime containment; denied-machine/secret values not inspected.
- clinemm_refs: CM-02, CM-09, CM-12, CM-11
- clinemm_correspondence: ClineMM composition is extension-host/StateManager (CM-11) with hook adapter (CM-09) and sandbox policy (CM-12); Swamp's orchestrator/worker split has no direct ClineMM analogue (ClineMM MCP worker/containment is a separate seam).
- prior_candidates: HAR-04 H10, HAR-02 C7
- evidence_class: REAL_SOURCE
- disposition: REUSE_WITH_ADAPTATION

## H11 — Provider/model transport/capability/cache semantics only if a real provider harness is present; workflow remote dispatch is not inference

- swamp_refs: (none)
- selected_path: NOT ESTABLISHED: no model-provider transport/capability/cache harness was located in this pass; Swamp's remote dispatch is execution dispatch, not model inference.
- swamp_guarantee: None established.
- limitations: Bounded negative search for provider/model transport; remote step dispatch (SW-33) is explicitly NOT model inference and must not be mapped to provider protocol.
- clinemm_refs: (none)
- clinemm_correspondence: ClineMM provider protocol seam is out of scope this pass.
- prior_candidates: HAR-04 H11
- evidence_class: NOT_ESTABLISHED
- disposition: NOT_ESTABLISHED

## H12 — Executed verification workflow, affected check selection, exact-source attestation, gate consumers, adversarial non-vacuity and producer trust

- swamp_refs: SW-25, SW-26, SW-27, SW-28, SW-29, SW-30, SW-31, SW-32
- selected_path: DEFAULT_SELECTED (Swamp CI): verify-build/-reviews/-skills workflow runs -> scripts/build_attestation.ts produces attestation.json with subject.commit, gate.allPassed (failed===0 && all 3 workflow runs present), configIntegrity hashes -> .github/workflows/ci.yml validate-attestation consumes it (version/commit/allPassed errors; freshness + missing config hash warnings) -> Approve PR on success -> auto-merge gate.
- swamp_guarantee: Exact-source binding: subject.commit must equal PR head_sha, or validation errors (SW-28); non-vacuity: allPassed requires failed===0 AND a run for each of the three verification workflows (SW-26/27); machinery jobs excluded from counts (SW-25); unknown/running counts failed; a config digest mismatch is an error, but a MISSING config digest/hash is only a warning (SW-29); freshness>24h is only a warning (SW-28); review gate requires an explicit VERDICT marker (SW-32). auto-merge is fail-closed over required reviews + attestation with skip-only-when-not-required predicates, same-repo, no hold, --match-head-commit (SW-30).
- limitations: KEY DISCRIMINATOR D candidate: (1) downstream of the checks, allPassed is a self-asserted aggregate over recorded run step status, produced by a script (generatedBy:'script'), not authenticated proof; (2) missing config digest or missing file at commit is downgraded to a warning, and freshness>24h is a warning, so a receipt with absent binding can still pass validation (errors==0); (3) affected-check index (affectedCommands) is displayed, NOT checked/recomputed in CI; (4) source identity is env-passed to the script and only checked for equality by CI, not cryptographically authentic; (5) org branch-protection/deployment config was not inspected; (6) the generator runs deno --allow-run and index child --allow-ffi (not a sandbox). This is a static counterexample CANDIDATE, not a demonstrated runtime defect or bypass.
- clinemm_refs: CM-01, CM-02
- clinemm_correspondence: ClineMM has host-owned executable qualification/verification obligations (repository-hygiene, extension-typecheck) and semantic attestation (task_work_ledger) with a producer/consumer distinction (VTK/APPVERIF/Factory); Swamp's attestation is a script-asserted document validated by equality; Swamp confirms fail-closed merge predicates and exact-commit checks but also downgrades missing binding to warnings.
- prior_candidates: HAR-04 H12, HAR-03 H12
- evidence_class: REAL_SOURCE
- disposition: REUSE_WITH_ADAPTATION
