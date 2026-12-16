/**
 * Companion vitest config for C2.4-C-CORRECTION01 bridge tests.
 *
 * The bridge test imports the REAL `LocalRuntimeHost` and
 * `FileSessionService` from `sdk/packages/core/src/...` via
 * `@cline-internal/core/...` aliases. This avoids:
 *   - the `@cline/core` bundle minifier name-collision
 *   - the `apps/vscode/vitest.config.ts` `@cline/core` stub alias
 *
 * The base config is modified only to exclude this bridge from
 * its alias-incompatible test stream; the dedicated bridge
 * configuration owns execution of this test. The bridge runs via
 * `bun run vitest --config vitest.config.c2-4-c-bridge.ts`. The
 * base config continues to run all 18 existing C2.4-B and
 * earlier witness files.
 *
 * NOTE: `setupFiles` is intentionally omitted. The base
 * `src/test/vitest-setup.ts` calls `resetModelsFileState`, which
 * depends on the model-catalog stub aliases. The bridge test
 * does not need those stubs (it uses the real `LocalRuntimeHost`).
 */
import path from "node:path"
import { defineConfig } from "vitest/config"

const repoRoot = path.resolve(__dirname, "../..")
const sdkCoreRoot = path.resolve(repoRoot, "sdk/packages/core/src")
const sdkCoreHost = path.resolve(sdkCoreRoot, "runtime/host/local-runtime-host")
const sdkCoreSessionService = path.resolve(sdkCoreRoot, "session/services/file-session-service")
const sdkCoreTypesEvents = path.resolve(sdkCoreRoot, "types/events")
// ACT-CLINEMM-BJCC-08 (W1): the REAL `PendingPromptsController` +
// `PendingPromptService` (including the incumbent coalescing
// `shiftCoalescedTerminalWakes`). The finalization-liveness witness drives the
// HOST'S OWN turn queue rather than a re-implementation of it.
const sdkCoreTurnQueue = path.resolve(sdkCoreRoot, "runtime/turn-queue/pending-prompt-service")
const sdkCoreAgentMessageCodec = path.resolve(sdkCoreRoot, "runtime/config/agent-message-codec")
const sdkCoreSessionRuntimeOrchestrator = path.resolve(sdkCoreRoot, "runtime/orchestration/session-runtime-orchestrator")
// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-02-PRODUCTION-RECOVERY
// (TCL-PR-02): the REAL SDK abort-cause RETENTION module. The witness
// observes the snapshot the INCUMBENT retention layer cut from the run's
// OWN abort event; it never constructs a retention event.
const sdkCoreSdkAbortCauseRetention = path.resolve(sdkCoreRoot, "runtime/observability/sdk-abort-cause-retention")
// ACT-CLINEMM-FACTORIZE-F1-WORKING-CONTEXT-CARRIER-AUTHORITY01
// (seventy-seventh-pass, CORRECTION02 real-producer-witness):
// resolves to the REAL `createContextCompactionPrepareTurn`
// factory so the bridge test can drive the FULL COMPOSITION
// (real factory -> real CoreCompactionResult -> real
// compactSessionMessages -> explicit W estimate) without
// the `@cline/core` bundle minifier name-collision or the
// apps/vscode base-config `@cline/core` stub alias.
const sdkCoreContextCompaction = path.resolve(sdkCoreRoot, "extensions/context/compaction")
// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01: the REAL adjudication
// continuity module (the acquisition seam, the session-scoped
// evidence-handle registry, the C1 acceptance gates and the C2 deterministic
// carry-forward), and the REAL production `MessageBuilder` (the
// provider-visible projection).
const sdkCoreAdjudicationContinuity = path.resolve(sdkCoreRoot, "extensions/context/adjudication-continuity")
const sdkCoreMessageBuilder = path.resolve(sdkCoreRoot, "session/services/message-builder")
// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION03-PROVIDER-BOUNDARY:
// The closed Symbol-keyed brand that the trusted host seam attaches to
// the runtime-control continuation envelope. Aliases the source path so
// the bridge test can drive the REAL producer->consumer chain (the
// `@cline/core` barrel does NOT export this module, so external
// consumers cannot reach the brand symbol).
const sdkCoreHostRuntimeControlBrand = path.resolve(sdkCoreRoot, "runtime/turn-queue/host-runtime-control-brand")
const appsVscodeRoot = path.resolve(__dirname)

export default defineConfig({
	test: {
		environment: "node",
		// Only the bridge test files. The base config does not
		// include these (and the bridge config does not include
		// the base tests), so the two streams are isolated.
		include: [
			// ACT-MYC-CLINEMM02-C-CORRECTION01 — RED witness for
			// prime model-visibility. Real buildAgentHooks + real
			// AgentRuntime + real myc-prime-echo fixture. Lives
			// here (bridge) because it imports `@cline/agents`
			// which the base `@cline/core` stub alias cannot
			// resolve.
			"src/sdk/__tests__/myc-prime-automation.model-visible.c24-c-bridge.test.ts",
			// ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W3):
			// the connected production TWL verification witness. It composes the
			// REAL `createShellTool` from the `@cline/core` bundle (the engineering
			// tool that writes the evidence artifact) with the REAL AgentRuntime and
			// the REAL Task Work Ledger tool, so it must run in this domain rather
			// than under the base config's `@cline/core` stub alias.
			"src/sdk/__tests__/task-work-ledger.verification-admissibility01-correction01.connected-witness.c24-c-bridge.test.ts",
			// ACT-MYC-CLINEMM02-C-CORRECTION02 — RED witness for
			// the host-sessionId → AgentRuntime identity-join bug.
			// Real buildAgentHooks + real AgentRuntime + real
			// myc-prime-echo fixture; uses DIFFERENT hostSessionId
			// and conversationId to mirror production.
			"src/sdk/__tests__/myc-prime-automation.identity-join.red.c24-c-bridge.test.ts",
			// ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01) —
			// C2 CONNECTED AUTHORITY WITNESS. Drives the REAL
			// `AgentRuntime` + the REAL `SessionRuntime` orchestrator (via
			// the deep-relative alias above) + the REAL production host
			// eligibility adapter (`observation-eligibility.ts`) + the REAL
			// `CommandJobManager` (real subprocesses) + the REAL production
			// `command_status` tool factory. Only the model transport is
			// scripted and the ablation switch is test-owned. Runs under this
			// bridge config because the test imports the REAL
			// `SessionRuntime` orchestrator via the
			// `@cline-internal/core/runtime/orchestration/session-runtime-orchestrator`
			// deep-relative alias.
			"src/sdk/__tests__/async-observation-connected-witness.aol01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01) — W3:
			// the loop-DECISION capture witness. Drives the REAL
			// `SessionRuntime` orchestrator (via the
			// `@cline-internal/core/runtime/orchestration/session-runtime-orchestrator`
			// deep-relative alias) with the REAL host eligibility predicate
			// (`observation-eligibility.ts` — the predicate under
			// investigation is NOT substituted) and the REAL
			// `CommandJobManager` (real subprocesses). Only the model
			// transport is scripted. Requires the same deep-relative alias,
			// so it runs under this bridge config.
			"src/sdk/__tests__/loop-decision-capture.ldc01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01
			// (C4): the RECORDER/EXPORT witness. Drives the INCUMBENT
			// model-behavior-trace recorder (the real
			// `recordModelBehaviorTrace` producer and the real
			// `loop_verdict` event kind) and asserts that the INCUMBENT
			// incident-export acquisition boundary
			// (`collectEvidenceInventory` -> the `model_behavior_trace`
			// member `evidence-model-behavior-trace.jsonl`) actually
			// exports the refusal classification and the invocation
			// identity. No new recorder, protocol, persistence mechanism
			// or operator switch is introduced.
			"src/sdk/__tests__/loop-decision-export-witness.ldc01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-AUTHORITATIVE-ASYNC-WAIT-01 (AAW-01): the W5
			// connected authoritative-wait witness. Drives the REAL
			// `AgentRuntime` + REAL `SessionRuntime` + REAL
			// `CommandJobManager` + REAL `command_status` tool + REAL
			// `BackgroundNotifyCoordinator` and measures the ACTUAL
			// model-request count for the authoritative wait against the
			// incumbent polling shape. Requires the
			// `@cline-internal/core/runtime/orchestration/session-runtime-orchestrator`
			// deep-relative alias, so it runs under this bridge config.
			"src/sdk/__tests__/authoritative-wait-connected-witness.aaw01.c24-c-bridge.test.ts",
			"src/sdk/__tests__/real-local-to-shadow-bridge.c24-c-correction01.test.ts",
			"src/sdk/__tests__/acl02-runtime-seam.c24-c-bridge.test.ts",
			// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01: the
			// runtime-chain witnesses (acquisition -> handle -> acceptance
			// -> compaction continuity -> session restoration). Drives the
			// REAL SDK adjudication continuity classes with the REAL VS
			// Code host adapters. The bridge aliases below resolve the
			// production SDK classes.
			"src/sdk/__tests__/adjudication-vscode-activation01.runtime-chain.c24-c-bridge.test.ts",
			"src/sdk/__tests__/async-command-ownership-discriminator.aco01.c24-c-bridge.test.ts",
			"src/sdk/__tests__/async-command-ownership-discriminator.aco01-correction03.c24-c-bridge.test.ts",
			"src/sdk/__tests__/application-ownership-projection-coherence.aopc01.c24-c-bridge.test.ts",
			"src/sdk/__tests__/application-ownership-projection-coherence.aopc02.c24-c-bridge.test.ts",
			"src/sdk/__tests__/application-ownership-projection-coherence.aopc02-phase-a-correction01.c24-c-bridge.test.ts",
			"src/sdk/__tests__/application-ownership-projection-coherence.aopc02-phase-a-correction02.c24-c-bridge.test.ts",
			"src/sdk/__tests__/application-ownership-projection-coherence.aopc02-phase-a-correction03.c24-c-bridge.test.ts",
			// ACT-CLINEMM-P0-BLOCKED-RECOVERY-PUBLICATION-AND-UI-AUTHORITY01-
			// CORRECTION02 — BRPU01-C2: real SdkController publication
			// discriminator. Mirrors the AOPC02 PHASE-A-CORRECTION02
			// harness pattern (real Controller via vi.mock on heavy
			// deps; real `controller.getStateToPostToWebview()`; real
			// `snapshot.blockedRecovery` read off the returned
			// `ExtensionState`; real coordinator + real
			// BackgroundNotifyCoordinator + real bounded host
			// correlation guard stamp and clear the BCB marker).
			"src/sdk/__tests__/host-blocked-recovery-publication-and-ui-authority01-correction02.brpu01-c2.c24-c-bridge.test.ts",
			// ACT-CLINEMM-APPLICATION-OWNERSHIP-CONTROL-COHERENCE01 / AOC02
			// §3: REAL SdkController producer-object discriminator. Uses
			// the same harness shape as AOPC02 PHASE-A-CORRECTION02 but
			// with FOUR captures (initial/active/waiting/post-clear) and
			// real canonical waiting -> idle via controller.clearTask().
			"src/sdk/__tests__/application-ownership-control-coherence.aoc02.c24-c-bridge.test.ts",
			// ACT-CLINEMM-SKIPPED-COMMAND-HOST-RECOVERY01-RESUME01 / SCHR01:
			// the host-layer causal discriminator drives the REAL
			// `LocalRuntimeHost` (production class via the
			// `@cline-internal/core/runtime/host/local-runtime-host`
			// alias) with a stub agent whose chronology mirrors the
			// SCTR01 GREEN AgentRuntime rejection outcome. It runs under
			// `vitest.config.c2-4-c-bridge.ts`.
			"src/sdk/__tests__/skipped-command-host-recovery.schr01.test.ts",
			// ACT-CLINEMM-SKIPPED-COMMAND-HOST-RECOVERY01-COMPOSITION01 / SHRC01:
			// the real composition discriminator: REAL LocalRuntimeHost
			// + REAL SessionRuntime + REAL AgentRuntime. The only seams
			// are the scripted model, the simulated user approval, and
			// the tool's `execute` mock. Closes the load-bearing P1 gap
			// from the SCHR01 review: that ACT proved the host's generic
			// post-completed-`AgentResult` finalization, but did NOT
			// exercise the real AgentRuntime inside the host.
			"src/sdk/__tests__/skipped-command-host-recovery.shrc01.test.ts",
			// ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01 (W3/W4): the primary
			// production lifecycle witness. Real buildSessionConfig +
			// DefaultRuntimeBuilder + SessionRuntime + AgentRuntime +
			// LocalRuntimeHost + FileSessionService + the real task_work_ledger /
			// editor tools + the compiled Elm kernel; only the model transport is
			// scripted. Requires the bridge aliases above (LocalRuntimeHost /
			// SessionRuntime / FileSessionService).
			"src/sdk/__tests__/twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01 (W1): the
			// CONNECTED production lifecycle witness. ONE durable task crosses
			// start -> artifact -> decompose -> quantum -> scheduling -> compaction
			// -> interrupt -> dispose -> restore in a SECOND real host -> real
			// post-restore runTurn -> premature-completion refusal -> host
			// verification -> attestation -> completion. Requires the bridge aliases
			// above (LocalRuntimeHost / SessionRuntime / FileSessionService).
			"src/sdk/__tests__/twl-connected-lifecycle.amendment01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-SW-CM04-CONTINUATION-PATHOLOGICAL-CORPUS01 BOUNDED CORRECTION:
			// real LocalRuntimeHost + real PendingPromptsController +
			// real drain + real runTurn re-entry. The companion
			// file (`continuation-pathological-corpus01.swcm04.test.ts`)
			// drives the completion-barrier boundary with a simulated
			// queue; this bridge file drives the queue-mechanics
			// scenarios (P3, P5, P6, A, B) against the real
			// production classes per HALT_PRODUCTION_SEAM_NOT_EXERCISED.
			"src/sdk/__tests__/continuation-pathological-corpus01.swcm04.c24-c-bridge.test.ts",
			// ACT-CLINEMM-QUEUED-PROMPT-STOP-RESUME-INTEGRITY01 / QPSR01:
			// real LocalRuntimeHost + real PendingPromptsController +
			// real FileSessionService + real SessionVersioningService;
			// synthetic stub agent (counter-backed run/continue/abort).
			// Discriminator for upstream `cline/cline#12975` —
			// Stop/Resume must not replay already-completed work.
			"src/sdk/__tests__/queued-prompt-stop-resume-integrity.qpsr01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 / ERL-01:
			// the connected RED discriminator for the interrupted-execution
			// Resume failure. Real LocalRuntimeHost + real AgentRuntime +
			// deterministic scripted model transport; proves whether an
			// explicit operator Resume after a REAL runtime controlled stop
			// initiates a subsequent model request or produces an explicit
			// refusal (a silent no-op is the defect). Requires the
			// `@cline-internal/core/...` aliases declared only here.
			"src/sdk/__tests__/execution-resume-liveness01.erl01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 / ERL-01 (P0):
			// the REPLACEMENT causal discriminator. Drives the REAL
			// task-work-ledger control-plane bound against a REAL exhausted
			// scheduling episode (real ledger attach, real Elm kernel, real
			// AgentRuntime, real canonical round feed) and discriminates the
			// authorized Resume baseline transition against the ablated arm.
			// Runs here because it imports `@cline/agents` (the base config
			// aliases `@cline/core` to a stub that cannot resolve it).
			"src/sdk/__tests__/execution-resume-liveness01.erl01.p0-discriminator.test.ts",
			// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / BCNT01:
			// Real production wire proof — drives the full
			// chain `coordinator.enqueueTerminalWake
			// -> sdkHost.send({ delivery: "queue" })
			// -> LocalRuntimeHost.runTurn
			// -> PendingPromptsController.enqueue`
			// and verifies the wake appears in
			// `host.pendingPrompts.list({sessionId})`.
			"src/sdk/__tests__/background-command-notify-on-terminal01.bcnt01-wire.c24-c-bridge.test.ts",
			// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / CORRECTION03:
			// real production SdkController callback factory witness.
			// Drives the actual
			// exported by  (the same factory the
			// Controller constructor calls). Closes the reviewer HALT
			// P0_REAL_SDKCONTROLLER_CALLBACK.
			"src/sdk/__tests__/background-command-notify-on-terminal01.bcnt01-wire-03-real-callback.c24-c-bridge.test.ts",
			// ACT-CLINEMM-TASK-INTERACTION-OWNERSHIP-PROJECTION01-RUNTIME-SHADOW-REACTIVATION01
			// / RSR01: production-seam RED at the canonical runtime-event ↔
			// shadow reactivation boundary. Real LocalRuntimeHost +
			// per-call fresh stub agent (resume creates a new agent) +
			// real TaskShadowHostWiring + real
			// subscribeCanonicalRuntimeEventsToShadow.
			"src/sdk/__tests__/runtime-shadow-reactivation.rsr01.test.ts",
			// ACT-CLINEMM-TASK-INTERACTION-OWNERSHIP-PROJECTION01-RUNTIME-SHADOW-REACTIVATION01-CORRECTION01
			// / RSR01-CORRECTION01: production-source RED at the reinit
			// attachment seam. Verifies the actual production body of
			// `attachCanonicalRuntimeEventSubscription` and
			// `reinitExistingTaskFromId` (extracted via brace-matching,
			// executed via `new Function(body)`) reaches the canonical
			// subscription with the correct (sdkHost, wiring, sessionId)
			// triple when the `sessionId === taskId` fence passes, and
			// skips when it fails. DOES NOT call
			// `subscribeCanonicalRuntimeEventsToShadow` on behalf of
			// production; production must earn the call.
			"src/sdk/__tests__/runtime-shadow-reactivation.rsr01-correction01.test.ts",
			// ACT-CLINEMM-FOLLOWUP-RESUME-SUBSCRIPTION-PARITY01 / FRSP01:
			// Phase 1 behavioral RED at the production follow-up resume
			// seam. Real LocalRuntimeHost + per-call fresh stub agent +
			// real SdkFollowupCoordinator + real
			// CanonicalRuntimeShadowSubscription. Drives
			// `coordinator.tryResumeSessionFromTask(task, prompt)` for
			// the SAME sessionId (not a manual re-attach); observes
			// whether the new agent's events reach the shadow. RED
			// confirms D2c_PATH_ASYMMETRY behaviorally. GREEN means
			// HALT_RED_NOT_REPRODUCED.
			"src/sdk/__tests__/runtime-followup-resume-subscription-parity.frsp01.test.ts",
			// ACT-CLINEMM-FOLLOWUP-RESUME-SUBSCRIPTION-PARITY01-CORRECTION01
			// / FRSP01-CORRECTION01: Phase 3 bounded repair +
			// Phase 4 ablation + Phase 5 conservation. Same harness as
			// FRSP01, but with the new `onCanonicalRuntimeRebind`
			// callback option injected to mimic production's
			// SdkController wiring. W1 (REPAIR GREEN), W2 (ABLATION
			// RED-shape restored), W3 (negative conservation: supersession
			// does NOT fire rebind), W4 (supersession conservation: rebind
			// resolves active session at call time), W5 (callback
			// called exactly once per successful resume).
			"src/sdk/__tests__/runtime-followup-resume-subscription-parity.frsp01-correction01.test.ts",
			// ACT-CLINEMM-FACTORIZE-F1-WORKING-CONTEXT-CARRIER-AUTHORITY01
			// (seventy-seventh-pass, CORRECTION02 real-producer-witness):
			// full-composition witness — REAL factory + REAL
			// `compactSessionMessages` + REAL W estimator. The
			// base config cannot host this test because the
			// `@cline/core` alias points at the stub.
			"src/sdk/__tests__/sdk-compaction-w-publish-red01-real-producer.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-FOUNDATION01-R1A-RED01
			// / PIIF01: real-production-seam DIAGNOSTIC current-seam
			// witness (reclassified ninety-sixth pass per eighth
			// reviewer). Drives the REAL LocalRuntimeHost.startSession
			// and the REAL SdkProviderChangeCoordinator
			// .handleApiConfigurationChanged; asserts that the
			// running session retains A's connection fields after a
			// same-provider coordinator mutation (because the
			// coordinator early-returns at line 48-50). This is a
			// diagnostic witness, NOT the GREEN contract. The base
			// config cannot host this test because the `@cline/core`
			// alias points at the stub (no LocalRuntimeHost).
			"src/sdk/__tests__/provider-instance-identity-r1a-red.piif01.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-FOUNDATION01-R2-STRATEGY-B
			// / PIIF01 (ninety-sixth pass, R2 GREEN contract): drives
			// the new SdkProviderChangeCoordinator
			// .applyProviderConfigurationInstance (the explicit
			// instance-apply seam added in this pass) and asserts
			// the Strategy B contract: explicit A→B apply ⇒
			// full reconstruction ⇒ resulting connection == B.
			// Same bridge alias requirement as the R1a witness.
			"src/sdk/__tests__/provider-instance-identity-r2-strategy-b.piif01.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-FOUNDATION01-R2P / PIIF01
			// (ninety-eighth pass, R2p real-projector characterization):
			// drives the REAL SdkSessionConfigBuilder.build +
			// REAL applyProviderConfigurationInstanceToConfig chain
			// against controlled baselines. Closes the tenth
			// reviewer's HALT_R2_REAL_PROJECTION_NOT_PROVEN. Stubs
			// only the underlying buildSessionConfig (returns
			// baseline A) and buildAgentHooks (no-op). Imports from
			// `@cline/core`, `@shared/api`, `@shared/storage/types`,
			// and `../sdk-session-config-builder` — all already
			// aliased by the bridge config.
			"src/sdk/__tests__/provider-instance-identity-r2p-real-projector.piif01.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R3-R5
			// (persistence phase): instance-store contract + typed
			// projector. Placed in the bridge config because the
			// base config's @cline/core stub alias strips zod (a
			// pre-existing infra issue surfaced by the eleventh
			// reviewer); the bridge config has the aliases needed
			// to exercise the REAL typed projector end-to-end.
			"src/sdk/instance-store/instances-store.test.ts",
			"src/sdk/instance-store/typed-projector.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R5
			// (thirteenth-reviewer halt witness,
			// HALT_MISSING_INSTANCE_SECRET_FAILS_OPEN):
			// drives the REAL SdkSessionConfigBuilder.build() with
			// providerConfigurationInstanceTyped. Asserts that
			// getInstanceSecret returning undefined => builder
			// REJECTS with MissingProviderInstanceCredentialError,
			// NOT silently projects cfg.apiKey=null. Closes the
			// P0 halt the thirteenth reviewer raised on
			// fa61ff5be (the previous R5-06 test froze the
			// wrong invariant).
			"src/sdk/__tests__/provider-instance-identity-r5-missing-credential-fails-closed.piif01.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R4
			// (instance-secret namespace): placed in the bridge
			// config alongside R3 / R5 for consistency with the
			// recon-phase pre-existing infra quirk.
			"src/shared/storage/__tests__/instance-secret.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R4
			// (durable): real StateManager.setInstanceSecret /
			// getInstanceSecret / flushPendingState roundtrip on
			// disk. Twelfth reviewer
			// HALT_TYPED_INSTANCE_CREDENTIAL_NOT_RESOLVED, follow-on
			// P1: the prior R4 suite exercised the schema but not
			// the durable layer.
			"src/core/storage/__tests__/state-manager-instance-secret-durable.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R-REPLACE
			// (fourteenth-reviewer C1 "GO TO R-REPLACE"): drives the
			// REAL SdkSessionConfigBuilder.build() + REAL
			// SdkSessionLifecycle.replaceActiveSession composition.
			// 4 witnesses:
			//   R_REPLACE_POSITIVE — composed A → B through the
			//     real lifecycle installs B and tears down A;
			//     COMPLETE_V1_CONNECTION_AT_HOST_START — the full
			//     B tuple (apiKey, baseUrl, headers, providerId,
			//     modelId) crosses the lifecycle boundary into
			//     sdkHost.start, asserting the second mock call
			//     arguments (this pass's predecessor reviewer
			//     flagged the prior positive witness only
			//     asserted { providerId, modelId } at the
			//     lifecycle layer).
			//   R_REPLACE_NEGATIVE_MISSING_CREDENTIAL — the builder
			//     throws MissingProviderInstanceCredentialError
			//     BEFORE replaceActiveSession; the lifecycle's
			//     active session is the SAME object reference as
			//     before the attempt (extends the R5 builder-level
			//     witness to the lifecycle seam — closes the
			//     reviewer-required "active session remains
			//     unchanged" invariant).
			//   R_REPLACE_RUNNING_SESSION_REFUSAL — replaceActiveSession
			//     returns undefined while isRunning=true; no
			//     replacement attempt reaches host.start.
			//   R_REPLACE_CONSERVATION_MODEL_ONLY — same-instance
			//     model swap (A.modelId A1 → A2) goes through
			//     updateActiveSessionModel (no host.start, no
			//     replacement) — pins the fast-lane conservation.
			"src/sdk/__tests__/provider-instance-identity-r-replace-real-lifecycle.piif01.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R4-RR
			// (fifteenth reviewer, C1 "GO TO FOUNDATION FINAL
			// QUALIFICATION", this pass): persisted instance-secret
			// RELOAD witness. Closes R4_RELOAD_READ that has been
			// carried as P1 for several passes. Tests the lowest
			// production reload seam BENEATH the StateManager
			// singleton: a fresh `ClineFileStorage` constructed
			// from the same secrets.json disk path that
			// createStorageContext() would use on restart, sweeping
			// `keys()` exactly the way StateManager.populateCache()
			// does. 4 witnesses:
			//   R4-RR-01 — on-disk secrets.json contains the
			//     entry under the namespaced key matching
			//     INSTANCE_SECRET_NAME_PATTERN.
			//   R4-RR-02 — fresh ClineFileStorage from the same
			//     path returns the physical secret via .get(name).
			//   R4-RR-03 — the full credential-resolution chain
			//     survives a restart: opaque reference name still
			//     resolves to the physical secret value.
			//   R4-RR-04 — deletion survives reload:
			//     setInstanceSecret(name, undefined) -> flush ->
			//     reloaded store no longer has the key.
			"src/sdk/__tests__/provider-instance-identity-r4-reload-read.piif01.test.ts",
			// ACT-CLINEMM-MODEL-PROFILES-QUICK-SWITCH-IMPLEMENTATION01 / Phase A
			// (Profile domain/store): real ProfilesStore + real
			// parseProfilesFile + real parseModelProfile. No SDK
			// collaboration — pure local-fs tests. Lives here for
			// consistency with the PIIF01 R3 / R4 / R5 tests, which
			// also import `@/shared/storage/instance-secret` and
			// cannot be reached under the base config's
			// `@cline/core` stub alias.
			"src/sdk/__tests__/model-profiles-store.mpqs01.test.ts",
			// ACT-CLINEMM-MODEL-PROFILES-QUICK-SWITCH-IMPLEMENTATION01 / Phase B
			// (session/default binding): pure binding-logic tests
			// over the canonical HistoryItem.activeProfileId seam
			// + global default key. Lives in the bridge config for
			// the same reason as Phase A (the test transitively
			// pulls in @/shared/storage/instance-secret through
			// future callers; keeping it here avoids config drift).
			"src/sdk/__tests__/model-profile-session-binding.mpqs01.test.ts",
			// ACT-CLINEMM-MODEL-PROFILES-QUICK-SWITCH-IMPLEMENTATION01 / Phase C
			// (application coordinator): drives REAL applyModelProfile
			// + REAL ProfilesStore; collaborators (sessions,
			// providerChange, writeTaskHistoryItem) are synthetic.
			"src/sdk/__tests__/model-profile-application.mpqs01.test.ts",
			// ACT-CLINEMM-MODEL-PROFILES-QUICK-SWITCH-IMPLEMENTATION01 / Phase D
			// (webview summary projection): real projection +
			// sentinel scan; synthetic readInstance.
			"src/sdk/__tests__/model-profile-webview-summary.mpqs01.test.ts",
			// ACT-CLINEMM-MODEL-PROFILES-QUICK-SWITCH-IMPLEMENTATION01 / MP-C1
			// (typed-foundation composition witness): drives the REAL
			// applyModelProfile → REAL SdkProviderChangeCoordinator.
			// applyTypedProviderConfigurationInstance → REAL builder
			// with `providerConfigurationInstanceTyped` → REAL typed
			// projector → REAL SdkSessionLifecycle.replaceActiveSession.
			// Closes the sixteenth reviewer's halt
			// `HALT_TYPED_INSTANCE_FOUNDATION_BYPASSED_BY_PRODUCT_APPLY`.
			"src/sdk/__tests__/model-profile-composition.mpqs01.test.ts",
			// ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01:
			// Production reachability witnesses. The RPC-seam test
			// exercises the generated protobus handlers against a
			// fake Controller; the lifecycle-composition test
			// exercises the precedence-algebraic helpers that the
			// `cline-session-factory` will consume.
			"src/sdk/__tests__/model-profile-rpc-seam.mpw01.test.ts",
			"src/sdk/__tests__/model-profile-lifecycle-composition.mpw01.test.ts",
			// ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01-CORRECTION01:
			// Real factory integration witnesses (P0-3 closes here).
			// C4 drives the REAL SdkSessionConfigBuilder with
			// `providerConfigurationInstanceTyped` and asserts the
			// effective tuple matches the resolved profile.
			"src/sdk/__tests__/save-current-identity-inversion.mpwc01.test.ts",
			"src/sdk/__tests__/factory-resume-effective-connection.mpwc01.test.ts",
			"src/sdk/__tests__/bound-profile-missing-instance.mpwc02.test.ts",
			// ACT-CLINEMM-CONTINUATION-CARDINALITY-CORRELATION-LOSS01 /
			// CCCL01: bounded RED discriminator for the live
			// qualification P4 failure. Drives the REAL
			// `BackgroundNotifyCoordinator.consumeTerminal` ->
			// REAL `buildSdkControllerEnqueueTerminalWake` ->
			// REAL `sdkHost.send` chain with a unique sentinel
			// jobId. PRE-FIX this assertion FAILS because the
			// enqueueTerminalWake callback contract at
			// `background-notify-coordinator.ts:281` does NOT
			// carry jobId.
			"src/sdk/__tests__/continuation-cardinality-correlation-loss01.cccl01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-CONTINUATION-CARDINALITY-CORRELATION-LOSS01 /
			// CCCL01-E2E: end-to-end REAL-host sentinel witness
			// closing the FACTORY reviewer gap on
			// HALT_CORRELATION_END_TO_END_NOT_PROVEN. Drives the
			// REAL LocalRuntimeHost with real capture hooks and
			// asserts the same SENTINEL jobId is observed at
			// C4 (onEnqueue), C5 (onBeforeDrain), C6
			// (onBeforeDispatch), C7 (onRunTurnStarted), C8
			// (onAgentTurnDone) -- i.e. from
			// PendingPromptsController.enqueue all the way
			// through drain and the agent_turn_done capture
			// fires -- with no manufactured cardinality growth
			// and an empty queue at settle.
			"src/sdk/__tests__/continuation-cardinality-correlation-loss01.cccl01-e2e-real-host.c24-c-bridge.test.ts",
			// ACT-CLINEMM-ELM-PENDING-PROMPT-CORRELATION-REPAIR01 / CPR01:
			// production-seam correlation-identity discriminator. Drives
			// the REAL LocalRuntimeHost + REAL SessionRuntime + REAL
			// AgentRuntime (scripted model boundary only) + the REAL
			// canonical subscription, with NO fabricated `run-started`
			// delivery, and asserts that each continuation turn is
			// correlated to the run that ACTUALLY executed it.
			"src/sdk/__tests__/elm-pending-prompt-correlation-repair01.cpr01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-PENDING-PROMPT-DRAIN-AFTER-COMPLETING-RUN01 / PPRD01:
			// real-host RED witness for the BCB finalization-prompt drain
			// defect. Drives the REAL LocalRuntimeHost + REAL
			// PendingPromptsController + real drain + real runTurn
			// re-entry chain. The held-completion prompt is enqueued
			// via the real queue/steer short-circuit and the test
			// asserts the post-turn drain microtask (line 1268)
			// actually dequeues and dispatches it.
			"src/sdk/__tests__/pending-prompt-drain-after-completing-run.pprd01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-PENDING-PROMPT-LOST-WAKEUP01 / PPLW01:
			// Real-host RED witness for the lost-wakeup race between
			// pending-prompt enqueue and run ownership release. Uses a
			// controllable AgentRuntime stub whose `run` BLOCKS until
			// signaled, so the test can deterministically force BOTH
			// orderings: enqueue-during-run and turn-done-then-enqueue.
			// Drives the REAL LocalRuntimeHost + REAL
			// PendingPromptsController + real drain + real runTurn
			// re-entry chain.
			"src/sdk/__tests__/pending-prompt-lost-wakeup.pplw01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-POST-CONTINUATION-RUN-STALL02-CORRECTION01 / PCRS02C01:
			// Real-host production-shape seam proof. Closes the
			// HALT_ACT_EVIDENCE_CONTRACT_MISMATCH raised against the
			// PCRS02 suite committed in 4a4359bd5: drives the REAL
			// `LocalRuntimeHost.runTurn` chain with the
			// `onExecuteTurnPreludeEnter` hook wired through the
			// production capture helper, then asserts the prelude
			// capture fires at the first executable line of
			// `executeTurn` (the corrected placement). Also asserts
			// the STALL fingerprint (prelude fires, agent_turn_done
			// absent when agent.run hangs), and ablations both with
			// and without the prelude hook. Runs only under this
			// bridge config because the test imports the REAL
			// `LocalRuntimeHost` via the
			// `@cline-internal/core/runtime/host/local-runtime-host`
			// alias declared only here.
			"src/sdk/__tests__/post-continuation-run-stall02-correction01.pcrs02c01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-COMPLETION-AUTHORITY-RUN-IDENTITY-LIVE-REPAIR01:
			// real `LocalRuntimeHost` + real canonical-event
			// subscription + real CCARD capture seam. Mirrors the
			// production `pendingPromptCapture` wiring and asserts
			// the run-identity invariants (single run_turn_started
			// authority, agent_turn_done correlates to its start).
			// Runs only under this bridge config because the test
			// imports the REAL `LocalRuntimeHost` via the
			// `@cline-internal/core/runtime/host/local-runtime-host`
			// alias declared only here.
			"src/sdk/__tests__/completion-authority-run-identity-live-repair01.test.ts",
			// ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-COMMIT-WHILE-RUN-ACTIVE-DISCRIMINATOR01:
			// Production-shape CWRA-01..06 discriminator. Real LocalRuntimeHost
			// + real SdkSessionEventCoordinator + real CCARD capture seam.
			// Runs only under this bridge config.
			"src/sdk/__tests__/completion-authority-commit-while-run-active-discriminator01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01 / CCDS01:
			// Production-shape RED witness for the LIVE failure where the
			// continuation callback is reached (PCRL01) but no observable
			// queue/continuation event reaches PendingPromptsController /
			// the model. Drives the REAL `LocalRuntimeHost` →
			// PendingPromptsController → drain → runTurn chain via the
			// REAL `buildSdkControllerEnqueueCompletionContinuation`
			// factory (the same factory wired into the production
			// SdkController at SdkController.ts:2508). Runs only under
			// this bridge config because the test uses the
			// `@cline-internal/core/runtime/host/local-runtime-host`
			// deep-relative alias.
			"src/sdk/__tests__/completion-continuation-delivery-seam01.ccds01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION03-PROVIDER-BOUNDARY:
			// Provider-boundary GREEN witness. Drives the REAL
			// `SessionRuntime` orchestrator with a capturing
			// `createAgentRuntimeImpl` and verifies the role distinction
			// (system vs user) survives the producer -> consumer chain at
			// the `state.messages` boundary. Also exercises the brand
			// (Symbol-keyed) authentication bit at the
			// `host-runtime-control-brand` module. Runs only under this
			// bridge config because the test uses the
			// `@cline-internal/core/runtime/orchestration/session-runtime-orchestrator`
			// and `@cline-internal/core/runtime/turn-queue/host-runtime-control-brand`
			// deep-relative aliases (the `@cline/core` barrel does not
			// export these symbols).
			"src/sdk/__tests__/completion-continuation-provider-boundary01.ccpb01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-P0-OBSERVATION-CAPABILITY-RUNTIME-REGISTRY-DISCRIMINATOR01 / OCRRD01:
			// REAL LocalRuntimeHost + REAL BackgroundNotifyCoordinator
			// + REAL CommandJobManager + REAL createCommandStatusTool
			// (production factory). The probe closes the BOCR01 P0
			// residue: the bounded BOCR01-03 path drained the held
			// set through harness helper calls, but the production
			// `command_status` tool's `.execute(J)` and the
			// post-drain completion eligibility boundary
			// (`task_completion_committed === 1` after a fresh
			// `submit_and_exit`) were not proven. This ACT runs
			// under the bridge config because it imports the REAL
			// `LocalRuntimeHost` via the
			// `@cline-internal/core/runtime/host/local-runtime-host`
			// deep-relative alias.
			"src/sdk/__tests__/observation-capability-runtime-registry-discriminator01.ocrrd01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-TERMINAL-COMPLETION-DRAIN-01 / TCD01: the connected
			// RED witness for the terminal-ledger completion drain. Drives the
			// REAL BackgroundNotifyCoordinator + the REAL compiled Elm
			// task-work-ledger kernel through the REAL
			// `taskWorkLedgerCompletionHold` production gate, and asserts the
			// terminal-ledger / held-observation coexistence. Runs under this
			// bridge config because it resolves the Elm kernel artifact and
			// the production TWL attachment seam.
			"src/sdk/__tests__/terminal-completion-drain01.tcd01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-P0-OCRRD01-PENDING-PROMPT-LIFECYCLE-DISCRIMINATOR01:
			// Real `LocalRuntimeHost` + real `PendingPromptsController`
			// + real `BackgroundNotifyCoordinator` + real
			// `CommandJobManager` + real `createCommandStatusTool`
			// (production factory) + real `SdkSessionEventCoordinator`
			// + real Elm authority kernel. Closes the OCRRD01-04
			// `pending_prompt` hold evidence gap by driving the real
			// queue lifecycle (C4 -> C5 -> C6 -> C7 -> C8) and
			// observing the Elm `pending_prompt` hold transition.
			"src/sdk/__tests__/pending-prompt-lifecycle-discriminator01.ocrrd01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-BJCC-08 (W1): the pending-prompt FINALIZATION LIVENESS
			// witness. Drives the REAL host turn queue (coalescing drain) through
			// the production capture seam into the REAL Elm completion authority.
			"src/sdk/__tests__/pending-prompt-coalescence-finalization-liveness.bjcc08.c24-c-bridge.test.ts",
			// production REACHABILITY of the R1 execution-stagnation recovery.
			// Drives the REAL `buildSessionConfig()` producer (ACT vs PLAN),
			// the REAL `LocalRuntimeHost` AgentConfig forwarding seam, and the
			// REAL `AgentRuntime` with the PRODUCED policy. Needs the
			// `@cline-internal/core/...` aliases declared only here.
			"src/sdk/__tests__/autonomous-execution-recovery.production-reachability01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01):
			// PRODUCTION ACTIVATION of the amended TWO-LIMIT
			// execution-stagnation policy. Drives the REAL
			// `buildSessionConfig()` producer and the REAL
			// `LocalRuntimeHost` AgentConfig forwarding seam, asserting
			// that the ACTUAL production host obtains the DISTINCT
			// effective limits 2/4 (a replenishable per-episode allowance
			// of TWO and a finite absolute ceiling of FOUR) and that the
			// terminal authority consumes the SAME effective policy.
			// Needs the `@cline-internal/core/...` aliases declared only
			// here.
			"src/sdk/__tests__/execution-stagnation.production-policy-activation.esfp01.test.ts",
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-R2-01: production
			// REACHABILITY of the R2 bounded-objective recovery. Drives the
			// REAL `buildSessionConfig()` producer (ACT vs PLAN), the REAL
			// `LocalRuntimeHost` AgentConfig forwarding seam, and the REAL
			// `AgentRuntime` with the PRODUCED policy, asserting that the
			// NEXT dispatched request carries the ACTIVE bounded objective.
			// Needs the `@cline-internal/core/...` aliases declared only
			// here.
			"src/sdk/__tests__/autonomous-execution-recovery-r2.production-reachability02.c24-c-bridge.test.ts",
			// ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01
			// (AMENDMENT-01): production REACHABILITY of the RECOVERY-ONLY
			// GENERATION OVERRIDE (D4). Drives the REAL
			// `buildSessionConfig()` producer (ACT vs PLAN, DEFAULT_OFF vs
			// the EXPLICIT operator opt-in), the REAL `LocalRuntimeHost`
			// AgentConfig forwarding seam, and the REAL `AgentRuntime`
			// with the PRODUCED policy. Needs the `@cline-internal/core/...`
			// aliases declared only here.
			"src/sdk/__tests__/recovery-output-override.production-reachability01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-01-PRODUCTION-CLOSURE
			// (TCL-PC-01): the W0 PRODUCTION REACHABILITY RED witness. Drives
			// the REAL `buildSessionConfig()` producer (ACT mode), the REAL
			// `LocalRuntimeHost` AgentConfig forwarding seam, and the REAL
			// `AgentRuntime` with the PRODUCED policy, to assert whether a
			// terminal authority is installed in production and whether the
			// incident-shaped recurrence remains reachable under it. Needs the
			// `@cline-internal/core/...` aliases declared only here.
			"src/sdk/__tests__/terminal-continuation-liveness01.production-closure.tclpc01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-02-PRODUCTION-RECOVERY
			// (TCL-PR-02): the INCIDENT-SHAPED RED + the ZERO-POLLING GREEN
			// witness. Drives the REAL `buildSessionConfig()` producer (ACT
			// mode), the REAL `LocalRuntimeHost` AgentConfig forwarding seam,
			// and the REAL `AgentRuntime` with the PRODUCED policy, to close
			// the two gaps the predecessor left open: (a) the fallback
			// witnesses asserted against a FIXTURE iteration cap rather than
			// the incumbent execution-budget authority, and (b) the
			// host-classification witness MANUALLY constructed the retention
			// events instead of letting the incumbent composition own and
			// retain them. Needs the `@cline-internal/core/...` aliases
			// declared only here.
			"src/sdk/__tests__/terminal-continuation-liveness02.production-recovery.tclpc02.c24-c-bridge.test.ts",
			// ACT-CLINEMM-HEP-LIVE-EPOCH-PROPAGATION-01 (W1/W2): the LIVE
			// epoch-propagation witness. It drives the REAL production
			// session wiring (SdkSessionLifecycle -> VscodeSessionHost
			// options), the REAL `@cline/core` compaction observation
			// seam, the REAL packaged shadow install and the REAL
			// epoch-scoped Flight Recorder. It needs the
			// `@cline-internal/core/extensions/context/compaction` alias
			// declared only here.
			"src/sdk/__tests__/hep-live-epoch-propagation01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-APPLICATION-VERIFICATION-04 / AVHC01: the
			// POSITIVE production-host background-wait + autonomous
			// continuation witness. Drives the REAL LocalRuntimeHost +
			// REAL PendingPromptsController + REAL
			// BackgroundNotifyCoordinator + REAL CommandJobManager +
			// REAL createVscodeRunCommandsTool + the REAL
			// buildSdkControllerEnqueueTerminalWake factory. Only the
			// model transport is scripted and the only test-owned timing
			// control is the child-process settle barrier. Needs the
			// `@cline-internal/core/runtime/host/local-runtime-host` alias
			// declared only here.
			"src/sdk/__tests__/application-host-continuation01.avhc01.c24-c-bridge.test.ts",
			// TCD-01: the bounded causal discriminator for the terminal/
			// completed TWL ledger vs the EXISTING host completion
			// continuation. Reuses the AVHC01 connected composition (REAL
			// LocalRuntimeHost + REAL PendingPromptsController + REAL
			// BackgroundNotifyCoordinator + REAL CommandJobManager + REAL
			// createVscodeRunCommandsTool + REAL createCommandStatusTool) and
			// compares the INCUMBENT arm against the REPAIRED arm (the TWL
			// completion hold in force). The terminal observation is
			// discharged by the AUTONOMOUS runtime path (the REAL
			// `command_status` dispatch) — the witness never calls
			// `consumeNonNotifyTerminalObservation` directly. Needs the
			// `@cline-internal/core/runtime/host/local-runtime-host` alias
			// declared only here.
			"src/sdk/__tests__/terminal-completion-discriminator01.tcd01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
			// — CORRECTION-02: the CONNECTED PRODUCTION-BINDING witness.
			// Drives the REAL `LocalRuntimeHost` (the trusted task owner),
			// the REAL committed Task Work Ledger (the compiled Elm kernel
			// over the durable sidecar), the REAL host-owned committed-
			// evidence and veto readers, and the REAL `ResourceAdmission
			// Envelope` admission seam the runtime calls before every
			// provider dispatch. Only the model transport is substituted.
			// Needs the `@cline-internal/core/...` aliases declared only
			// here.
			"src/sdk/__tests__/task-work-ledger.autonomous-execution-resource-grant.aer02c02.production-binding.test.ts",
			// ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — the PRINCIPAL
			// H1 connected witness. Real `AgentRuntime` + scripted `AgentModel` +
			// the REAL production `createVscodeRunCommandsTool` + REAL
			// `CommandJobManager` + REAL `BackgroundNotifyCoordinator`. Launches
			// two DEFAULT (non-notify) background jobs and asserts that both
			// terminal facts reach the ACTUAL model-facing request at the next
			// legitimate inference boundary, with zero model-originated
			// `command_status` calls. Needs the `@cline-internal/core/...`
			// aliases declared only here.
			"src/sdk/__tests__/host-owned-job-observation01.hojo01-principal-h1-red.c24-c-bridge.test.ts",
		],
		testTimeout: 30_000,
	},
	optimizeDeps: {
		// ACT-CLINEMM-POST-CONTINUATION-RUN-STALL02-CORRECTION02:
		// Pre-bundle zod so Vite's module runner correctly resolves
		// the named `import { z } from "zod"` for SDK source files
		// pulled in via the `@cline-internal/core/...` aliases.
		// Without this, Vite picks the CJS entry (`index.cjs`) and
		// the named `z` arrives as a namespace whose `.custom`
		// and `.object` properties are undefined under ESM-style
		// destructuring, breaking every test that touches real
		// SDK code (PCRS02C01 included).
		include: ["zod"],
		force: true,
	},
	ssr: {
		// ACT-CLINEMM-POST-CONTINUATION-RUN-STALL02-CORRECTION02:
		// Vite/Vitest test runs go through the SSR runtime; tell
		// SSR to externalize zod so the resolved path is the
		// package.json `import` ESM entry (not the `main` CJS).
		noExternal: ["zod"],
	},
	resolve: {
		alias: {
			"@cline-internal/core/runtime/host/local-runtime-host": sdkCoreHost,
			"@cline-internal/core/session/services/file-session-service": sdkCoreSessionService,
			"@cline-internal/core/types/events": sdkCoreTypesEvents,
			"@cline-internal/core/runtime/config/agent-message-codec": sdkCoreAgentMessageCodec,
			// ACT-CLINEMM-SKIPPED-COMMAND-HOST-RECOVERY01-COMPOSITION01 / SHRC01:
			// resolves to the REAL SessionRuntime orchestrator class
			// (sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts).
			"@cline-internal/core/runtime/orchestration/session-runtime-orchestrator": sdkCoreSessionRuntimeOrchestrator,
			// ACT-CLINEMM-TERMINAL-CONTINUATION-LIVENESS-02-PRODUCTION-RECOVERY
			// (TCL-PR-02): the REAL SDK abort-cause retention module, so the
			// witness observes the snapshot the INCUMBENT retention layer cut
			// from the run's OWN abort event.
			"@cline-internal/core/runtime/observability/sdk-abort-cause-retention": sdkCoreSdkAbortCauseRetention,
			// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION03-PROVIDER-BOUNDARY:
			"@cline-internal/core/runtime/turn-queue/host-runtime-control-brand": sdkCoreHostRuntimeControlBrand,
			// ACT-CLINEMM-BJCC-08 (W1): the REAL host turn queue
			// (`PendingPromptsController` + `PendingPromptService`, including
			// the incumbent coalescing `shiftCoalescedTerminalWakes`).
			"@cline-internal/core/runtime/turn-queue/pending-prompt-service": sdkCoreTurnQueue,
			// ACT-CLINEMM-FACTORIZE-F1-WORKING-CONTEXT-CARRIER-AUTHORITY01
			// (seventy-seventh-pass, CORRECTION02 real-producer-witness):
			// real `createContextCompactionPrepareTurn` factory,
			// bypassing the `@cline/core` stub alias and the
			// minifier name-collision in the bundled dist.
			"@cline-internal/core/extensions/context/compaction": sdkCoreContextCompaction,
			// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01: the REAL
			// adjudication continuity module and the REAL production
			// `MessageBuilder`.
			"@cline-internal/core/extensions/context/adjudication-continuity": sdkCoreAdjudicationContinuity,
			"@cline-internal/core/session/services/message-builder": sdkCoreMessageBuilder,
			// Apps/vscode alias surface needed by AOPC02 PHASE-A-CORRECTION01
			// to construct a real Controller via vi.mock on the heavy deps.
			// Same path resolution as the base apps/vscode/vitest.config.ts.
			vscode: path.resolve(appsVscodeRoot, "src/test/vscode-vitest-stub.ts"),
			"@": path.resolve(appsVscodeRoot, "src"),
			"@api": path.resolve(appsVscodeRoot, "src/core/api"),
			"@core": path.resolve(appsVscodeRoot, "src/core"),
			"@generated": path.resolve(appsVscodeRoot, "src/generated"),
			"@hosts": path.resolve(appsVscodeRoot, "src/hosts"),
			"@integrations": path.resolve(appsVscodeRoot, "src/integrations"),
			"@services": path.resolve(appsVscodeRoot, "src/services"),
			"@shared/proto/cline/common": path.resolve(appsVscodeRoot, "src/shared/proto/cline/common.ts"),
			"@shared/proto/cline/models": path.resolve(appsVscodeRoot, "src/shared/proto/cline/models.ts"),
			"@shared/proto": path.resolve(appsVscodeRoot, "src/shared/proto"),
			"@shared": path.resolve(appsVscodeRoot, "src/shared"),
			"@utils": path.resolve(appsVscodeRoot, "src/utils"),
			"@packages": path.resolve(appsVscodeRoot, "src/packages"),
		},
	},
	server: {
		fs: {
			allow: [path.resolve(__dirname), repoRoot, sdkCoreRoot],
		},
	},
})
