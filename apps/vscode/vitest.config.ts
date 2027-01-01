import { appendFileSync } from "node:fs"
import path from "node:path"
import { defineConfig } from "vitest/config"

// ACT-CLINEMM-SDK-AFV-01-C2 (W2) — QUALIFICATION-ONLY module-consumption
// observation seam. DEFAULT OFF: it is only active when the canonical launcher
// (`run-sdk-qualified-witness.ts`) sets AFV_C2_MODULE_OBSERVATION_FILE for a
// qualification invocation. Ordinary `vitest` runs carry no env var, so no
// plugin is added and no resolution/alias/selection/behaviour changes. It never
// alters resolution (every hook returns null) — it only records which selected
// module identities the ACTUAL Vitest module runner resolved / loaded /
// transformed during the witness process.
const AFV_OBSERVATION_FILE = process.env.AFV_C2_MODULE_OBSERVATION_FILE
const AFV_OBSERVATION_TARGETS = (() => {
	try {
		const raw = JSON.parse(process.env.AFV_C2_MODULE_OBSERVATION_TARGETS ?? "[]") as unknown
		return new Set(Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : [])
	} catch {
		return new Set<string>()
	}
})()

function afvRecordObservation(kind: string, id: string): void {
	if (!AFV_OBSERVATION_FILE) return
	const clean = id.split("?")[0]
	if (!AFV_OBSERVATION_TARGETS.has(clean)) return
	try {
		appendFileSync(AFV_OBSERVATION_FILE, `${JSON.stringify({ kind, id: clean, pid: process.pid })}\n`)
	} catch {
		/* best-effort observation only */
	}
}

const afvObservationPlugins = AFV_OBSERVATION_FILE
	? [
			{
				name: "afv-c2-module-consumption-observation",
				enforce: "pre" as const,
				resolveId(id: string) {
					afvRecordObservation("RESOLVED", id)
					return null
				},
				load(id: string) {
					afvRecordObservation("LOADED", id)
					return null
				},
				transform(_code: string, id: string) {
					afvRecordObservation("TRANSFORMED", id)
					return null
				},
			},
		]
	: []

// Vitest config for the VSCode extension's SDK-adapter and model-catalog
// unit tests. (The bulk of the extension's unit tests still run under mocha
// via `test:unit`; these suites are vitest-native.)
export default defineConfig({
	// Pin Vite's cache to a project-local directory. The default
	// `os.tmpdir()` is `private/tmp` on macOS, which is sometimes
	// a symlinked mount where the IDE's sandboxed-shell cannot
	// mkdir (EPERM). Project-local avoids the issue entirely.
	//
	// C1-CORRECTION03 reviewer note: "the digest still contains
	// the project-local cache modification introduced solely
	// because the authoring sandbox cannot write normal temp
	// locations." Decision: RETAIN. The IDE sandbox used by the
	// author blocks writes outside the repo (verified: even
	// `os.tmpdir()` and `node_modules/.cache` writes are EPERM),
	// and reverting would re-break this test in the same shell.
	// The pin is:
	//   (a) Documented
	//   (b) Project-local (never escapes the repo)
	//   (c) Not blocking CI / unconstrained developer shells
	//       (which would work fine without it; the pin is a
	//       no-op for them)
	cacheDir: path.resolve(__dirname, "node_modules/.vite"),
	// Default OFF (empty) unless AFV_C2_MODULE_OBSERVATION_FILE is set by the
	// canonical qualification launcher — see the seam comment above.
	plugins: afvObservationPlugins,
	test: {
		include: [
			"src/sdk/**/*.test.ts",
			"src/hosts/vscode/VscodeEditPreview.test.ts",
			"src/shared/vsCodeSelectorUtils.test.ts",
			// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01-C1: the Act-only
			// host-mode authority witness (mode normalization + the file-backed
			// load boundary). Was NOT_EXECUTED at the parent entry because this
			// config matches explicit include paths only.
			"src/shared/act-only-mode.test.ts",
			"src/shared/post-terminal-authority-diagnostic.test.ts",
			"src/shared/post-terminal-authority-diagnostic-aoc02-live-capture01.test.ts",
			// ACT-CLINEMM-TASK-INTERACTION-OWNERSHIP-PROJECTION01-LIVE-CAPTURE01
			"src/shared/host-ownership-diagnostic.live-capture01.test.ts",
			"src/shared/net.test.ts",
			"src/shared/proto-conversions/models/**/*.test.ts",
			// ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01 (validator unit
			// tests + cross-instance two-reader / one-backing-store tests):
			"src/shared/storage/__tests__/temporaryExternalPathAuthorities.test.ts",
			"src/core/storage/__tests__/temporaryExternalPathAuthorityCrossInstance.test.ts",
			"src/core/storage/remote-config/**/*.test.ts",
			"src/core/controller/account/setUserOrganization.test.ts",
			"src/services/cloud/workspace-cloud-defaults.test.ts",
			"src/core/controller/remoteConfig/**/*.test.ts",
			"src/core/controller/state/**/*.test.ts",
			"src/core/controller/slash/**/*.test.ts",
			"src/core/controller/task/newTask.test.ts",
			"src/services/ClineClientIdentity.test.ts",
			"src/services/mcp/__tests__/settingsLock.test.ts",
			// ACT-MYC-CLINEMM02-A2A-SESSION-BOUND-MCP-ENV01 Stage 5 HALT correction.
			// Production-shape tests driving VscodeSessionHost.prepareStartSessionInput,
			// McpHub.updateServerConnections, and SdkSessionLifecycle.endActiveSession.
			"src/services/mcp/__tests__/sessionIdEcho.productionShape.test.ts",
			// ACT-MYC-CLINEMM-MCP-SESSION-AUTOSTART01: RED-2 reproduction
			// driving the production session-start seam through real
			// VscodeSessionHost + prepareStartSessionInput →
			// createVscodeExtraTools → McpHubToolProvider →
			// ensureSessionConnection → spawn per-session child.
			"src/services/mcp/__tests__/mcpSessionAutostart01.test.ts",
			// ACT-CLINEMM-FINALIZATION-RUN-BOOTSTRAP-STALL01: RED reproduction
			// proving the post-connect discovery probe is bounded.
			"src/services/mcp/__tests__/finalizationRunBootstrapStall01.test.ts",
			"src/shared/model-catalog/provider-helpers.test.ts",
			"src/core/controller/models/__tests__/providerCatalogHandlers.test.ts",
			"src/core/controller/models/__tests__/providerSwitchNormalization.test.ts",
			"src/core/controller/models/__tests__/resolveModelInfo.test.ts",
			"src/core/controller/models/__tests__/providerCatalogSmoke.test.ts",
			"src/core/controller/models/__tests__/refreshClineRecommendedModels.test.ts",
			"src/core/controller/models/__tests__/refreshProviderModels.test.ts",
			"src/core/controller/models/__tests__/refreshOpenAiModels.test.ts",
			"src/core/controller/models/__tests__/getLmStudioModels.test.ts",
		],
		environment: "node",
		setupFiles: ["./src/test/vitest-setup.ts"],
		// The bridge test lives under apps/vscode/src/sdk/__tests__/ but
		// requires the `vitest.config.c2-4-c-bridge.ts` config (which
		// adds the resolve.alias for @cline-internal/core/...). Exclude
		// it from the base config so the alias-less base runs cleanly.
		// The C2.4-D Hub fallback-composition test (and its D3
		// extension, hub-runtime-host.provenance-epoch.c24-d3) similarly
		// live under src/sdk/__tests__/ but require the dedicated
		// `vitest.config.c2-4-d-hub.ts` config (which adds the
		// @cline-internal/core/hub/runtime-host/hub-runtime-host alias).
		// All three test files execute under their dedicated configs and
		// must be excluded from this base config to keep the two test
		// streams isolated.
		exclude: [
			// ACT-CLINEMM-OPD-03-C4 (R2) — the RED-ONLY witness for the
			// diagnose-only-Elm lifecycle-authority defect. It asserts the
			// DESIRED post-repair behaviour, so it is EXPECTED TO FAIL against
			// the current production tree and EXPECTED TO PASS once the R2
			// repair lands (the compiled Elm owns the closed lifecycle/outcome/
			// effect decision and every affected receiving writer consumes it).
			// It is therefore NOT part of the default gate: it is retained as
			// the executable R2 RED witness and can be run explicitly with
			// `bunx vitest run src/sdk/__tests__/opd03-c4-r2-lifecycle-authority.test.ts`.
			"src/sdk/__tests__/opd03-c4-r2-lifecycle-authority.test.ts",
			// ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W3): the
			// connected production TWL verification witness imports the REAL
			// `createShellTool` from `@cline/core`, which this base config aliases to
			// the vitest stub. It runs under `vitest.config.c2-4-c-bridge.ts`.
			"src/sdk/__tests__/task-work-ledger.verification-admissibility01-correction01.connected-witness.c24-c-bridge.test.ts",
			"src/sdk/__tests__/real-local-to-shadow-bridge.c24-c-correction01.test.ts",
			// ACT-CLINEMM-TRANSIENT-CONTAINMENT-RECONCILIATION-REPAIR01 (TCRR01):
			// the RED-ONLY witness. This file ASSERTS THE DEFECT (the
			// historical containment obligation stays stuck after the owned
			// PGID is independently observed gone). It is EXPECTED TO PASS
			// against the UNMODIFIED ENTRY_HEAD production code and
			// EXPECTED TO FAIL once the repair is applied - because the
			// repair closes the very defect it asserts. It is therefore
			// NOT part of the post-repair GREEN gate; it is retained as
			// the executable RED witness and can be run explicitly
			// against a reverted production tree (see the file's header).
			"src/sdk/__tests__/transient-containment-reconciliation-repair01.red-only.tcrr01.test.ts",
			// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W1):
			// the RED-ONLY COUNTEREXAMPLE witness for R1..R8. This file
			// ASSERTS THE DEFECTS (an empty incident store yields
			// `no_incident`; a persisted incident is not resolvable through
			// the operator path; the request carries no observed subject;
			// the export joins the LIVE ring). It is EXPECTED TO PASS
			// against the UNMODIFIED ENTRY_HEAD production code and
			// EXPECTED TO FAIL once the repair is applied - because the
			// repair closes the very defects it asserts. It is therefore
			// NOT part of the post-repair GREEN gate; it is retained as
			// the executable RED witness and can be run explicitly
			// against a reverted production tree (see the file's header).
			// The GREEN counterpart is
			// `flight-recorder-consolidation01.w2-capture.test.ts`.
			"src/sdk/__tests__/flight-recorder-consolidation01.w1-red.tel02.red-only.test.ts",
			// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
			// the RED-ONLY COUNTEREXAMPLE witness for R1..R6. This file
			// ASSERTS THE DEFECTS (the manual seal covers three collectors;
			// a manual export joins the LIVE rings; an explicit incident id
			// substitutes another incident; privacy is applied after
			// persistence; a nonempty global ring is reported AVAILABLE; the
			// byte bound is enforced on the retained copy only; the Quick
			// Pick's traces and settings entries invoke no command). It is
			// EXPECTED TO PASS against the UNMODIFIED production code and
			// EXPECTED TO FAIL once the repair is applied - because the
			// repair closes the very defects it asserts. It is therefore NOT
			// part of the post-repair GREEN gate; it is retained as the
			// executable RED witness and is run explicitly with:
			//   bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
			//     src/sdk/__tests__/flight-recorder-consolidation01.w1-red.correction01.test.ts
			"src/sdk/__tests__/flight-recorder-consolidation01.w1-red.correction01.test.ts",
			// ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W6):
			// RELEASE-ONLY ABLATION WITNESS. This file ASSERTS THE DEFECT (a
			// malformed reserved machine-verification condition commits as a
			// semantic_attestation obligation and is then attestation-dischargeable).
			// It is EXPECTED TO PASS against the UNMODIFIED ENTRY_HEAD production
			// code and EXPECTED TO FAIL once the admission correction is applied,
			// because that correction closes the very defect it asserts. It is
			// therefore NOT part of the post-correction GREEN gate; it is retained as
			// the executable ablation subject and is run explicitly against a
			// reverted production tree (see the file's header for the exact commands).
			// Same disposition as the TCRR01 red-only witness above.
			"src/sdk/__tests__/task-work-ledger.assurance-admission-intent01.ablation.red-only.test.ts",
			// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W1/W3): the
			// RED-ONLY witnesses for R1..R5.
			//
			// These files ASSERT the defects the correction closes: a distinct
			// incoming operation silently consumed by the interrupted one (R1),
			// an owed interrupted mutation silently discarded or misidentified
			// (R2), a terminal ambiguity latch after the automatic recovery
			// budget is exhausted (R3), a host-owned continuation that is never
			// actually re-driven (R4), and an external side effect replayed to
			// reconstruct a missing ledger receipt (R5).
			//
			// Each file is EXPECTED TO PASS against the UNMODIFIED ENTRY_HEAD
			// production code and EXPECTED TO FAIL once the correction is
			// applied, because the correction closes the very defects they
			// assert. They are therefore NOT part of the post-correction GREEN
			// gate; they are retained as the executable RED witnesses and are
			// run explicitly against a reverted production tree (see each
			// file's header for the exact command).
			//
			// The GREEN counterpart is the strengthened
			// `task-work-ledger.persistence-recovery01.w3-witnesses.twlpr01.test.ts`
			// suite plus the five correction witnesses themselves, which assert
			// the CORRECTED behaviour.
			"src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r1.twlprc01.test.ts",
			"src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r2.twlprc01.test.ts",
			"src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r3.twlprc01.test.ts",
			"src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r4.twlprc01.test.ts",
			"src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r5.twlprc01.test.ts",
			// ACT-CLINEMM-SW-CM04-CONTINUATION-PATHOLOGICAL-CORPUS01 BOUNDED CORRECTION:
			// real LocalRuntimeHost + real PendingPromptsController +
			// real drain + real runTurn re-entry for the queue-mechanics
			// scenarios (P3, P5, P6, A, B). Runs under
			// `vitest.config.c2-4-c-bridge.ts` per
			// HALT_PRODUCTION_SEAM_NOT_EXERCISED.
			"src/sdk/__tests__/continuation-pathological-corpus01.swcm04.c24-c-bridge.test.ts",
			// ACT-CLINEMM-PENDING-PROMPT-DRAIN-AFTER-COMPLETING-RUN01 / PPRD01:
			// real LocalRuntimeHost + real PendingPromptsController +
			// real drain + real runTurn re-entry for the
			// completesRun-then-drain invariant. Runs under
			// `vitest.config.c2-4-c-bridge.ts` because the test
			// uses the @cline-internal/core/.../local-runtime-host
			// deep-relative alias to bypass the @cline/core bundle
			// minifier name-collision.
			"src/sdk/__tests__/pending-prompt-drain-after-completing-run.pprd01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-PENDING-PROMPT-LOST-WAKEUP01 / PPLW01:
			// real LocalRuntimeHost + real PendingPromptsController +
			// real drain + real runTurn re-entry for the lost-wakeup
			// race between BCB enqueue and turn ownership release.
			// Runs under `vitest.config.c2-4-c-bridge.ts` because the
			// test uses the @cline-internal/core/.../local-runtime-host
			// deep-relative alias to bypass the @cline/core bundle
			// minifier name-collision.
			"src/sdk/__tests__/pending-prompt-lost-wakeup.pplw01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-POST-CONTINUATION-RUN-STALL02-CORRECTION01 / PCRS02C01:
			// Real-host production-shape seam proof for the
			// `execute_turn_prelude_enter` capture. Drives the REAL
			// `LocalRuntimeHost.runTurn` chain via the
			// `@cline-internal/core/runtime/host/local-runtime-host`
			// alias declared only in `vitest.config.c2-4-c-bridge.ts`.
			// Excluded here to keep the base config's `@cline/core`
			// stub alias in scope; runs under the dedicated bridge
			// config.
			"src/sdk/__tests__/post-continuation-run-stall02-correction01.pcrs02c01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-COMPLETION-AUTHORITY-RUN-IDENTITY-LIVE-REPAIR01:
			// real `LocalRuntimeHost` + real canonical-event
			// subscription + real CCARD capture seam. Runs under
			// `vitest.config.c2-4-c-bridge.ts` because the test uses
			// the `@cline-internal/core/runtime/host/local-runtime-host`
			// alias declared only there.
			"src/sdk/__tests__/completion-authority-run-identity-live-repair01.test.ts",
			// ACT-CLINEMM-EXTENSION-HOST-WEBVIEW-STATE-SESSION-LISTING-REENUMERATION-REPAIR01-CORRECTION02:
			// real production-class event bus (RuntimeHostEventBus)
			// composition witness. The deep-relative import is intentional
			// (resolves the real production class under bun:test), but the
			// base tsconfig rootDir and the missing @cline-internal/core
			// alias here make vitest's resolver fail. The file runs under
			// bun:test in the default suite. See
			// webview-state-session-listing-cache-coherence-real-production-composition.wvsl-compose-real.test.ts
			// for the full rationale and the equivalent of the
			// `real-local-to-shadow-bridge.c24-c-correction01` bridge
			// witness (which would also be unavailable under this base
			// config).
			"src/sdk/__tests__/webview-state-session-listing-cache-coherence-real-production-composition.wvsl-compose-real.test.ts",
			"src/sdk/__tests__/hub-runtime-host.fallback-composition.c24-d.test.ts",
			"src/sdk/__tests__/hub-runtime-host.provenance-epoch.c24-d3.test.ts",
			// ACT-CLINEMM-ASYNC-COMMAND-TURN-LIVENESS01-CORRECTION01:
			// the companion ACL02 bridge test uses the alias
			// `@cline-internal/core/runtime/host/local-runtime-host` which
			// the base config does not have. It runs under
			// `vitest.config.c2-4-c-bridge.ts` instead.
			"src/sdk/__tests__/acl02-runtime-seam.c24-c-bridge.test.ts",
			// ACT-CLINEMM-ASYNC-COMMAND-OWNERSHIP-DISCRIMINATOR01:
			// the causal-discriminator test imports `@cline/agents` (real
			// production class) and uses the c2-4-c-bridge fs.allow scope.
			// It runs under `vitest.config.c2-4-c-bridge.ts` instead.
			"src/sdk/__tests__/async-command-ownership-discriminator.aco01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-ASYNC-COMMAND-OWNERSHIP-DISCRIMINATOR01-CORRECTION01:
			// the host-layer causal discriminator drives the REAL
			// `LocalRuntimeHost` (production class via the
			// `@cline-internal/core/runtime/host/local-runtime-host`
			// alias). It runs under `vitest.config.c2-4-c-bridge.ts`.
			// ACT-CLINEMM-ASYNC-COMMAND-OWNERSHIP-DISCRIMINATOR01-CORRECTION02:
			// the corrected host-layer causal discriminator drives the
			// REAL `LocalRuntimeHost` with a REAL deferred RUNNING(jobId)
			// chronology (`sleep 5` vs `waitBudgetMs=50`). The `status`
			// field in the envelope is bound to the actual
			// `CommandJobManager.start().state` producer (not
			// synthesized). It uses the REAL `AgentRuntime` + REAL
			// `createShellTool` composition from row 15a. It runs under
			// `vitest.config.c2-4-c-bridge.ts`.
			"src/sdk/__tests__/async-command-ownership-discriminator.aco01-correction03.c24-c-bridge.test.ts",
			"src/sdk/__tests__/application-ownership-projection-coherence.aopc01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-APPLICATION-OWNERSHIP-PROJECTION-COHERENCE01:
			// AOPC02 PHASE-A and its three Phase-A-CORRECTION0N tests
			// require the `@cline-internal/core/...` aliases that the
			// BASE vitest config does not provide. They run under
			// `vitest.config.c2-4-c-bridge.ts` instead.
			"src/sdk/__tests__/application-ownership-projection-coherence.aopc02.c24-c-bridge.test.ts",
			"src/sdk/__tests__/application-ownership-projection-coherence.aopc02-phase-a-correction01.c24-c-bridge.test.ts",
			"src/sdk/__tests__/application-ownership-projection-coherence.aopc02-phase-a-correction02.c24-c-bridge.test.ts",
			"src/sdk/__tests__/application-ownership-projection-coherence.aopc02-phase-a-correction03.c24-c-bridge.test.ts",
			// ACT-CLINEMM-P0-BLOCKED-RECOVERY-PUBLICATION-AND-UI-AUTHORITY01-
			// CORRECTION02 — BRPU01-C2: real SdkController publication
			// discriminator. Lives under the c2-4-c-bridge config (not
			// this base config) because it imports the real Controller
			// via the bridge alias chain and exercises the real
			// getStateToPostToWebview() against the real coordinator.
			"src/sdk/__tests__/host-blocked-recovery-publication-and-ui-authority01-correction02.brpu01-c2.c24-c-bridge.test.ts",
			// ACT-CLINEMM-FACTORIZE-F1-WORKING-CONTEXT-CARRIER-AUTHORITY01
			// (seventy-seventh-pass, CORRECTION02 real-producer-witness):
			// full-composition witness — REAL factory + REAL
			// `compactSessionMessages` + REAL W estimator. Cannot
			// run under the base config because `@cline/core` is
			// aliased to the vitest stub. Runs under
			// `vitest.config.c2-4-c-bridge.ts` (with the real
			// `@cline-internal/core/extensions/context/compaction`
			// resolve alias).
			"src/sdk/__tests__/sdk-compaction-w-publish-red01-real-producer.test.ts",
			// ACT-CLINEMM-APPLICATION-OWNERSHIP-CONTROL-COHERENCE01 / AOC02
			// §3: REAL SdkController producer-object discriminator lives
			// under src/sdk/__tests__/ and shares the harness shape with
			// AOPC02 PHASE-A-CORRECTION02. It runs under the dedicated
			// `vitest.config.c2-4-c-bridge.ts` config and must be
			// excluded from this base config.
			"src/sdk/__tests__/application-ownership-control-coherence.aoc02.c24-c-bridge.test.ts",
			// ACT-CLINEMM-SKIPPED-COMMAND-HOST-RECOVERY01-RESUME01 / SCHR01:
			// the host-layer causal discriminator drives the REAL
			// `LocalRuntimeHost` (production class via the
			// `@cline-internal/core/runtime/host/local-runtime-host`
			// alias) with a stub agent whose chronology mirrors the
			// SCTR01 GREEN AgentRuntime rejection outcome. It runs
			// under `vitest.config.c2-4-c-bridge.ts` and must be
			// excluded from this base config.
			"src/sdk/__tests__/skipped-command-host-recovery.schr01.test.ts",
			// ACT-CLINEMM-SKIPPED-COMMAND-HOST-RECOVERY01-COMPOSITION01 / SHRC01:
			// the real composition discriminator. Same bridge-only
			// surface as SCHR01; excluded from this base config.
			"src/sdk/__tests__/skipped-command-host-recovery.shrc01.test.ts",
			// ACT-CLINEMM-QUEUED-PROMPT-STOP-RESUME-INTEGRITY01 / QPSR01:
			// Stop/Resume integrity discriminator (REAL LocalRuntimeHost +
			// REAL PendingPromptsController + REAL SessionVersioningService;
			// synthetic stub agent). Bridge-only — same alias
			// requirement as SCHR01/SHRC01.
			"src/sdk/__tests__/queued-prompt-stop-resume-integrity.qpsr01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 / ERL-01:
			// the connected RED/GREEN discriminator for the interrupted-
			// execution Resume failure. Real LocalRuntimeHost + real
			// SessionRuntime + real AgentRuntime + deterministic scripted
			// model transport. Requires the `@cline-internal/core/...`
			// resolve aliases that the BASE vitest config does not provide,
			// so it runs under `vitest.config.c2-4-c-bridge.ts` instead.
			"src/sdk/__tests__/execution-resume-liveness01.erl01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 / ERL-01 (P0):
			// the REPLACEMENT causal discriminator. It imports `@cline/agents`,
			// which the base `@cline/core` stub alias cannot resolve, so it is
			// owned by `vitest.config.c2-4-c-bridge.ts` and excluded here.
			"src/sdk/__tests__/execution-resume-liveness01.erl01.p0-discriminator.test.ts",
			// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / BCNT01:
			// Real production wire bridge test — runs under
			// vitest.config.c2-4-c-bridge.ts to bypass the
			// @cline/core stub alias and exercise the real
			// LocalRuntimeHost.
			"src/sdk/__tests__/background-command-notify-on-terminal01.bcnt01-wire.c24-c-bridge.test.ts",
			// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 / CORRECTION03:
			// real production SdkController callback factory witness.
			// Runs under vitest.config.c2-4-c-bridge.ts which has the
			// @/sdk/... aliases for SdkController.ts. The base config
			// does not need this test (it is a bridge-only witness).
			"src/sdk/__tests__/background-command-notify-on-terminal01.bcnt01-wire-03-real-callback.c24-c-bridge.test.ts",
			// ACT-CLINEMM-FOLLOWUP-RESUME-SUBSCRIPTION-PARITY01-CORRECTION03 /
			// FRSP01-C03: bounded P0 cleanup of the test-domain configuration
			// leak. The four files below are bridge-only (require the
			// `@cline-internal/core/...` resolve.aliases declared in
			// `vitest.config.c2-4-c-bridge.ts` only). They were added to
			// the dedicated bridge vitest config but the corresponding
			// BASE vitest excludes were left out, so the BASE vitest glob
			// (`src/sdk/**/*.test.ts`) discovers them and fails to load
			// (`Cannot find package '@cline-internal/core/...'`). They run
			// under `vitest.config.c2-4-c-bridge.ts` and are excluded from
			// the base vitest domain by this ACT. (Mirror entry in
			// `apps/vscode/tsconfig.json` `exclude` array — keep them in sync;
			// the RBE01 contract enforces this invariant.)
			"src/sdk/__tests__/runtime-shadow-reactivation.rsr01.test.ts",
			"src/sdk/__tests__/runtime-shadow-reactivation.rsr01-correction01.test.ts",
			"src/sdk/__tests__/runtime-followup-resume-subscription-parity.frsp01.test.ts",
			"src/sdk/__tests__/runtime-followup-resume-subscription-parity.frsp01-correction01.test.ts",
			// ACT-CLINEMM-P0-TERMINAL-WAKE-QUEUE-CONSUMER-PROBE01 / TWQC01:
			// the real-queue-consumer probe (real LocalRuntimeHost +
			// real PendingPromptsController + real runTurn). Runs under
			// `vitest.config.twqc01.ts` which adds the
			// `@cline-internal/core/.../pending-prompt-service` alias.
			// Excluded here to keep the base config's @cline/core stub
			// alias in scope (the bridge config owns this test).
			"src/sdk/__tests__/terminal-wake-queue-consumer-probe01.twqc01.test.ts",
			// ACT-CLINEMM-VTK-AA-01-C3-C3-C4-C1 (W1): the authentic queue-consumption
			// witness (real LocalRuntimeHost + real PendingPromptsController + real
			// drain). Runs under `vitest.config.aa01c3c3c4c1.ts` which adds the
			// `@cline-internal/core/...` aliases. Excluded here to keep the base
			// config's @cline/core stub alias in scope (mirror entry in
			// tsconfig.json; the RBE01 invariant).
			"src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts",
			// ACT-CLINEMM-ASYNC-TERMINAL-WAKE-RECONCILIATION-01 / ATWR-01:
			// the decisive async-terminal-wake discriminator (real
			// LocalRuntimeHost + real PendingPromptsController + the real
			// discardQueuedWakeForJobIdOnHost adapter). It runs under
			// `vitest.config.atwr01.ts`, which provides the
			// `@cline-internal/core/...` aliases this base config routes to
			// the vitest stub. Mirror of the tsconfig.json exclude entry —
			// the RBE01 contract enforces that these two lists stay in sync.
			"src/sdk/__tests__/async-terminal-wake-reconciliation01.atwr01.test.ts",
			// ACT-CLINEMM-TERMINAL-WAKE-SETTLEMENT-RACE-01 AMENDMENT A1
			// (TWSR-01/A1) W1-B: the real production host queue / dequeue seam
			// discriminator. Imports the REAL `PendingPromptsController` via
			// the `@cline-internal/core/.../pending-prompt-service` alias,
			// which this base config does not provide (the base `@cline/core`
			// alias points at the vitest stub). Runs under
			// `vitest.config.twsr01-a1.ts`. Excluded here to keep the base
			// config's @cline/core stub alias in scope (mirror entry in
			// `tsconfig.json`; the RBE01 invariant).
			"src/sdk/__tests__/terminal-wake-settlement-race01-a1-hostqueue.twsr01a1h.test.ts",
			// ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01
			// -PROMPT-ORIGIN01 / B2PO01: the B2 prompt-origin verification
			// probe. Drives the REAL `PendingPromptsController` (the real
			// queue consumer) against the REAL coordinator + tracker, to
			// settle whether the BCB-hold guard can distinguish a BCB
			// continuation from an INDEPENDENT user prompt. Runs under
			// `vitest.config.b2po01.ts` which adds the
			// `@cline-internal/core/.../pending-prompt-service` alias.
			// Excluded here to keep the base config's @cline/core stub
			// alias in scope (the dedicated config owns this test).
			"src/sdk/__tests__/post-terminal-working-cancel-b2-prompt-origin01.b2po01.test.ts",
			// ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01
			// -PROMPT-ORIGIN01 / B2PO01: the S4 cancellation-writer / fence
			// witness. Proves that a BCB-owned `resumable` cannot remain
			// classified as BCB-owned after an explicit user cancellation,
			// so a late completion cannot bypass the cancellation straggler
			// guard. Same alias surface as the B2 prompt-origin probe
			// above; the dedicated config owns it.
			"src/sdk/__tests__/post-terminal-working-cancel-b2po01-s4-cancel-fence.test.ts",
			// ACT-CLINEMM-P0-COMPLETION-REEVALUATION-CAPABILITY-DISCRIMINATOR01
			// / CRCD01: the reevaluation-trigger capability discriminator.
			// Real LocalRuntimeHost + real PendingPromptsController +
			// real `pickContinuationDirectiveForPublication` consult +
			// real `enqueueCompletionContinuationIfHeld` chain. Runs
			// under `vitest.config.crcd01.ts` which adds the
			// `@cline-internal/core/...` aliases. Excluded here to
			// keep the base config's @cline/core stub alias in scope.
			"src/sdk/__tests__/completion-reevaluation-capability-discriminator01.crcd01.test.ts",
			// ACT-CLINEMM-P0-OBSERVATION-CAPABILITY-RUNTIME-REGISTRY-DISCRIMINATOR01
			// / OCRRD01: the production-registry probe. Real
			// LocalRuntimeHost + real BackgroundNotifyCoordinator + real
			// CommandJobManager + real createCommandStatusTool
			// (production factory). Closes the BOCR01 P0 residue
			// (BCCR01's `command_status.execute` drain + the
			// post-drain `task_completion_committed === 1` boundary).
			// Runs under `vitest.config.c2-4-c-bridge.ts` which has the
			// `@cline-internal/core/...` aliases. Excluded here to
			// keep the base config's @cline/core stub alias in scope.
			"src/sdk/__tests__/observation-capability-runtime-registry-discriminator01.ocrrd01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-P0-OCRRD01-PENDING-PROMPT-LIFECYCLE-DISCRIMINATOR01
			// / PPLC01: real LocalRuntimeHost + real
			// PendingPromptsController + real BackgroundNotifyCoordinator
			// + real CommandJobManager + real createCommandStatusTool
			// (production factory) + real SdkSessionEventCoordinator +
			// real Elm authority kernel. Closes the OCRRD01-04
			// `pending_prompt` hold evidence gap by driving the real
			// queue lifecycle. Runs under
			// `vitest.config.c2-4-c-bridge.ts` which has the
			// `@cline-internal/core/...` aliases. Excluded here to
			// keep the base config's @cline/core stub alias in scope.
			// Mirrors the OCRRD01 sibling exclusion just above.
			"src/sdk/__tests__/pending-prompt-lifecycle-discriminator01.ocrrd01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-BJCC-08 (W1): the pending-prompt FINALIZATION LIVENESS
			// witness drives the REAL host turn queue and the REAL Elm completion
			// authority through `@cline-internal/core/...` aliases. It runs under
			// `vitest.config.c2-4-c-bridge.ts`. Excluded here so the base config's
			// `@cline/core` stub alias stays out of its resolution domain.
			"src/sdk/__tests__/pending-prompt-coalescence-finalization-liveness.bjcc08.c24-c-bridge.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R3-R5
			// (persistence phase): the instance-store + typed-projector
			// tests run under the dedicated
			// `vitest.config.c2-4-c-bridge.ts` config (which has the
			// @cline-internal/core/... aliases). Excluded here to
			// keep the base config's @cline/core stub alias in scope.
			"src/sdk/instance-store/instances-store.test.ts",
			"src/sdk/instance-store/typed-projector.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R5
			// (thirteenth-reviewer halt witness,
			// HALT_MISSING_INSTANCE_SECRET_FAILS_OPEN): the
			// builder-level fail-closed witness drives the REAL
			// SdkSessionConfigBuilder + REAL MissingProviderInstanceCredentialError.
			// Bridge-only (same alias requirement as R2p above).
			"src/sdk/__tests__/provider-instance-identity-r5-missing-credential-fails-closed.piif01.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R4
			// (instance-secret namespace): paired with R3 / R5 in
			// the bridge config (see vitest.config.c2-4-c-bridge.ts).
			"src/shared/storage/__tests__/instance-secret.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R4
			// (durable): real StateManager.setInstanceSecret /
			// getInstanceSecret / flushPendingState roundtrip. Runs
			// under the dedicated bridge config alongside the
			// schema tests for consistency with the recon-phase
			// pre-existing infra quirk.
			"src/core/storage/__tests__/state-manager-instance-secret-durable.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R-REPLACE
			// (fourteenth-reviewer C1 "GO TO R-REPLACE"): the real
			// composed-lifecycle witness drives
			// SdkSessionConfigBuilder.build + SdkSessionLifecycle.replaceActiveSession
			// together, with mocked VscodeSessionHost.create / StateManager.
			// Bridge-only (same alias requirement as R2p / R5).
			"src/sdk/__tests__/provider-instance-identity-r-replace-real-lifecycle.piif01.test.ts",
			// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R4-RR
			// (fifteenth reviewer, C1 "GO TO FOUNDATION FINAL
			// QUALIFICATION", this pass): persisted instance-secret
			// RELOAD witness. Tests the lowest production reload
			// seam beneath the StateManager singleton (fresh
			// ClineFileStorage from same secrets.json disk path).
			// Bridge-only for consistency with the prior R4-D
			// durable suite.
			"src/sdk/__tests__/provider-instance-identity-r4-reload-read.piif01.test.ts",
			// ACT-CLINEMM-MODEL-PROFILES-QUICK-SWITCH-IMPLEMENTATION01 / Phase A
			// (Profile domain/store): pure local-fs tests for the
			// ProfilesStore + parseProfilesFile. Lives in the
			// bridge config (see vitest.config.c2-4-c-bridge.ts)
			// because the test imports the Foundation's
			// `@/shared/storage/instance-secret` module which
			// transitively resolves through the same alias chain
			// the PIIF01 R3 / R4 / R5 tests need.
			"src/sdk/__tests__/model-profiles-store.mpqs01.test.ts",
			// ACT-CLINEMM-MODEL-PROFILES-QUICK-SWITCH-IMPLEMENTATION01 / Phase B
			// (session/default binding). Bridge-only for the same
			// alias-chain reason as Phase A.
			"src/sdk/__tests__/model-profile-session-binding.mpqs01.test.ts",
			// ACT-CLINEMM-MODEL-PROFILES-QUICK-SWITCH-IMPLEMENTATION01 / Phase C
			// (application coordinator). Bridge-only.
			"src/sdk/__tests__/model-profile-application.mpqs01.test.ts",
			// ACT-CLINEMM-MODEL-PROFILES-QUICK-SWITCH-IMPLEMENTATION01 / Phase D
			// (webview summary). Bridge-only.
			"src/sdk/__tests__/model-profile-webview-summary.mpqs01.test.ts",
			// ACT-CLINEMM-MODEL-PROFILES-QUICK-SWITCH-IMPLEMENTATION01 / MP-C1
			// (typed-foundation composition witness). Drives the REAL
			// applyModelProfile → REAL SdkProviderChangeCoordinator.
			// applyTypedProviderConfigurationInstance → REAL builder
			// with `providerConfigurationInstanceTyped` → REAL typed
			// projector → REAL SdkSessionLifecycle.replaceActiveSession.
			// Bridge-only: the chain pulls in `StateManager` which
			// transitively requires the `@cline/core` real bundle
			// aliasing not available under the base config.
			"src/sdk/__tests__/model-profile-composition.mpqs01.test.ts",
			// ACT-CLINEMM-CONTINUATION-CARDINALITY-CORRELATION-LOSS01
			// / CCCL01-E2E: end-to-end REAL-host sentinel witness.
			// Imports `@cline-internal/core/runtime/host/local-runtime-host`
			// to drive the REAL LocalRuntimeHost +
			// PendingPromptsController chain. The base config's
			// `@cline/core` stub alias cannot resolve this import;
			// the test runs under vitest.config.c2-4-c-bridge.ts
			// which has the alias.
			"src/sdk/__tests__/continuation-cardinality-correlation-loss01.cccl01-e2e-real-host.c24-c-bridge.test.ts",
			// ACT-CLINEMM-ELM-PENDING-PROMPT-CORRELATION-REPAIR01 / CPR01:
			// the production-seam correlation-identity discriminator. Imports
			// `@cline-internal/core/runtime/host/local-runtime-host` and
			// `@cline-internal/core/runtime/orchestration/session-runtime-orchestrator`
			// (aliases declared only in `vitest.config.c2-4-c-bridge.ts`).
			// Excluded here so the base config's `@cline/core` stub alias
			// stays in scope for other tests; runs under the dedicated bridge
			// config.
			"src/sdk/__tests__/elm-pending-prompt-correlation-repair01.cpr01.c24-c-bridge.test.ts",
			// ACT-MYC-CLINEMM02-C: session-start prime automation tests.
			// These are bun:test suites (run under `bun run test:unit`).
			// They cannot run under vitest because they `import from
			// "bun:test"` (vitest's transformer does not resolve that
			// module specifier). See
			// `.factory/evidence/ACT-MYC-CLINEMM02-C/04-bun-unit-gate.txt`
			// for the bun:test gate that proves the same code path
			// under the bun runtime.
			"src/sdk/__tests__/myc-prime-automation.lifecycle01.test.ts",
			"src/sdk/__tests__/myc-prime-automation.lifecycle02.test.ts",
			// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01: the
			// runtime-chain witnesses (acquisition -> handle -> acceptance
			// -> compaction continuity -> session restoration) drive the
			// REAL SDK adjudication continuity classes via the
			// `@cline-internal/core/extensions/context/adjudication-continuity`
			// deep alias, which the base config does not provide (the bare
			// `@cline/core` alias points at the vitest stub, which does not
			// export the adjudication classes). Runs under
			// `vitest.config.c2-4-c-bridge.ts` instead.
			"src/sdk/__tests__/adjudication-vscode-activation01.runtime-chain.c24-c-bridge.test.ts",
			// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01 / CCDS01:
			// Real production-chain RED probe. Imports
			// `@cline-internal/core/runtime/host/local-runtime-host`
			// (the alias declared only in the bridge config) and the
			// REAL `buildSdkControllerEnqueueCompletionContinuation`
			// factory. Excluded here so the base config's `@cline/core`
			// stub alias stays in scope for other tests.
			"src/sdk/__tests__/completion-continuation-delivery-seam01.ccds01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION03-PROVIDER-BOUNDARY:
			// Provider-boundary GREEN witness. Requires the
			// `@cline-internal/core/runtime/orchestration/session-runtime-orchestrator`
			// and `@cline-internal/core/runtime/turn-queue/host-runtime-control-brand`
			// aliases that the BASE vitest config does not provide. Runs
			// under `vitest.config.c2-4-c-bridge.ts` instead.
			"src/sdk/__tests__/completion-continuation-provider-boundary01.ccpb01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01
			// (AMENDMENT-01): the production REACHABILITY witness for the
			// RECOVERY-ONLY GENERATION OVERRIDE (D4). Requires the
			// `@cline-internal/core/runtime/host/local-runtime-host` and
			// `@cline-internal/core/session/services/file-session-service`
			// aliases that the BASE vitest config does not provide (the
			// bare `@cline/core` alias points at the vitest stub, which does
			// not export the real host). Runs under
			// `vitest.config.c2-4-c-bridge.ts` instead.
			"src/sdk/__tests__/recovery-output-override.production-reachability01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-BJCC-07-C1 (W2/W3/W4): the connected witness for
			// deferred completion-report publication conservation. It drives the
			// REAL translator + REAL coordinator + REAL Elm completion-authority
			// kernel + REAL webview reducer and asserts the invariant
			// ONE_LOGICAL_TASK_COMPLETION -> ONE_AUTHORITATIVE_VISIBLE_COMPLETION_REPORT
			// (a held report A superseded by an amended report B yields exactly
			// one visible terminal report, B's text, with A's text conserved).
			// It is part of the DEFAULT suite and is expected GREEN.
			// ACT-CLINEMM-HEP-LIVE-EPOCH-PROPAGATION-01 (W1/W2): the LIVE
			// epoch-propagation witness. It imports the REAL
			// `@cline/core` compaction observation seam through the
			// `@cline-internal/core/extensions/context/compaction`
			// alias, which resolves under
			// `vitest.config.c2-4-c-bridge.ts` only. Excluded here so the
			// base `@cline/core` stub alias stays in scope.
			"src/sdk/__tests__/hep-live-epoch-propagation01.c24-c-bridge.test.ts",
			// ACT-CLINEMM-OPD-01-C3-C4: the terminal-ingress/owner-authority
			// witness runs ONLY under its OWN dedicated route config
			// `vitest.config.opd01c3c4.ts`, which aliases `@cline/core` to the
			// COMPILED dist artifact (producer / sink / retention / resolver
			// must share ONE module instance) and imports the REAL
			// `RuntimeEventAdapter` by deep relative path. The base config's
			// `@cline/core` stub alias is a DIFFERENT module instance, so the
			// route-identity witness would fail here. Kept in sync with the
			// `apps/vscode/tsconfig.json` exclude entry.
			"src/sdk/__tests__/opd01c3c4.terminal-ingress-owner-authority.test.ts",
			// ACT-CLINEMM-OPD-01-C3-C5: the REAL SdkController witness runs ONLY
			// under its OWN dedicated route config `vitest.config.opd01c3c5.ts`
			// (compiled `@cline/core` dist alias — the producer/sink/retention/
			// resolver must share ONE module instance). Kept in sync with the
			// ACT-owned route config include list.
			"src/sdk/__tests__/opd01c3c5.controller-ui-authority.test.ts",
			// ACT-CLINEMM-OPD-01-C5-C4: the AA-05-09 SdkController semantic
			// conservation witness runs ONLY under its OWN dedicated route config
			// `vitest.config.opd01c5c4.ts` (compiled `@cline/core` dist alias —
			// producer / sink / retention / resolver must share ONE module
			// instance), the same posture as the OPD C3-C5 witness above.
			"src/sdk/__tests__/opd01c5c4.aa0509-non-interference.test.ts",
			// ACT-CLINEMM-OPD-01-C9: the accepted-owner lifecycle / terminal
			// liveness witness runs ONLY under its OWN dedicated route config
			// `vitest.config.opd01c9.ts` (compiled `@cline/core` dist alias —
			// producer / sink / retention / resolver must share ONE module
			// instance), the same posture as the OPD C3-C4/C3-C5/C5-C4 witnesses
			// above.
			"src/sdk/__tests__/opd01c9.accepted-owner-lifecycle.test.ts",
			// ACT-CLINEMM-STQ-01-C3: the exact-production-capture qualification
			// witness for the controlled non-success completion-commit
			// eligibility repair. It drives the REAL coordinator/Elm authority
			// whose import chain (`skill-exposure-report.ts`) needs the MPS-04
			// `@cline/core` names that the BASE stub alias does not export, so
			// it cannot load under this base config. It runs under
			// `vitest.config.stq01c3.ts` (base config + that one alias fix).
			// Excluded here to keep the base suite green, and mirrored in
			// `tsconfig.json` exclude (the RBE01 invariant).
			"src/sdk/__tests__/task-work-ledger.stale-terminal-qualification-dead-end01.c3.exact-capture.test.ts",
			// ACT-CLINEMM-STQ-01-C4: the terminal-event epilogue conservation
			// witness reuses the SAME real connected host as the C3
			// exact-production-capture witness (real coordinator / compiled Elm
			// authority whose import chain needs the MPS-04 `@cline/core` names
			// the BASE stub alias does not export), so it runs under
			// `vitest.config.stq01c3.ts` (base config + that one alias fix)
			// exactly as the C3 witness does. Mirrored in `tsconfig.json`
			// exclude (the RBE01 invariant).
			"src/sdk/__tests__/task-work-ledger.terminal-epilogue-conservation01.c4.w1.test.ts",
			// ACT-CLINEMM-STQ-01-C4 W2: the owned-result consumption witness
			// consults the REAL compiled E3.1 deferred-completion-barrier Elm
			// kernel through the same `@cline/core` alias route. Mirrored in
			// `tsconfig.json` exclude (the RBE01 invariant).
			"src/sdk/__tests__/task-work-ledger.owned-result-consumption01.c4.w2.test.ts",
			// ACT-CLINEMM-OPD-02 (W1): the RED-ONLY generic-fallback witness. It
			// ASSERTS THE DEFECT (every non-operator, non-runtime resumable writer
			// and every unmapped applied runtime stop resolve to the generic
			// `unavailable` cause on both operator surfaces). It is EXPECTED TO
			// PASS against the unmodified production tree and EXPECTED TO FAIL once
			// the repair lands, so it is NOT part of the post-repair GREEN gate; it
			// is the retained executable RED witness and runs ONLY under its own
			// route config `vitest.config.opd02.ts`.
			"src/sdk/__tests__/opd02.w1-red-seam.witness.test.ts",
			// ACT-CLINEMM-OPD-02-C3 (W1): the typed-stop-reason CONSERVATION
			// witness. It drives the REAL recorder (and therefore the REAL
			// sanitiser this ACT repairs), the REAL compiled-dist abort-cause
			// retention, the REAL host pause resolver, the REAL tracker commit
			// and the REAL operator projections — which requires the
			// `@cline/core` alias to the COMPILED workspace artifact. That
			// alias lives in its own ACT-owned route config
			// `vitest.config.opd02c3.ts`, so the file is excluded here.
			// Mirrored in `tsconfig.json` exclude (the RBE01 invariant).
			"src/sdk/__tests__/opd02c3.typed-stop-reason-conservation.witness.test.ts",
			// ACT-CLINEMM-OPD-02-C4 (W2a-1): the EXECUTABLE CORRESPONDENCE
			// witness. It drives the ACTUAL production ingestion wrapper
			// `recordModelBehaviorTrace` over the SINGLETON recorder and reads
			// the retained value back out of the REAL compiled-dist abort-cause
			// retention, then the REAL non-legacy selected-publication rule and
			// the REAL operator formatters. That requires the `@cline/core`
			// alias to the COMPILED workspace artifact — the alias lives ONLY in
			// its own ACT-owned route config `vitest.config.opd02c4.ts`, so the
			// file is excluded from this base route.
			"src/sdk/__tests__/opd02c4.executable-correspondence.witness.test.ts",
		],
		// Several suites lazily `await import()` their subject inside the first test
		// (needed so vi.mock factories apply first). That import pulls in heavy
		// workspace packages (@cline/core/@cline/llms/@cline/shared), and on loaded
		// CI runners the first test in a file can blow past the 5s default and flake
		// (seen in catalog.test.ts and resolveModelInfo.test.ts). Raise the per-test
		// timeout so import cost attributed to the first test doesn't cause flakes.
		testTimeout: 20000,
		// Some matched files are intentionally-empty placeholders that point to
		// where the real suite lives (e.g. sdk-control-plane.test.ts), so an
		// empty file should not fail the run.
		passWithNoTests: true,
		// Coverage configuration for the Vitest coverage baseline.
		// (Established by `ACT-CLINEMM-CODE-COVERAGE-BASELINE01`.)
		// - provider: v8 (matches Node runtime / @vitest/coverage-v8@4.1.10)
		// - include: explicit production source universe so untested
		//   files appear with 0% rather than being silently skipped
		//   (v4 default behavior is "only imported files" without an
		//   explicit include — see vitest#6956).
		// - exclude: by-design non-product categories (not excluded to
		//   inflate numbers; each is documented below).
		// - reporter: text (human), json-summary (compact CI),
		//   json (full istanbul for offline analysis).
		//   NOTE: Vitest v4 documents the singular `reporter` key; the
		//   plural `reporters` is silently ignored, which made the
		//   canonical `bun run test:coverage:ratchet` command exit
		//   with `coverage-summary.json not found`. Fixed in
		//   `ACT-CLINEMM-CODE-COVERAGE-REPORTER-KEY-CORRECTION01`.
		// - reportsDirectory: `coverage/` (gitignored).
		coverage: {
			provider: "v8",
			include: ["src/**/*.{ts,tsx}"],
			exclude: [
				// Tests and test fixtures
				"**/__tests__/**",
				"**/*.test.*",
				"**/*.spec.*",
				// Test infrastructure (vitest stubs, fixtures, helpers)
				"src/test/**",
				// Generated proto/gRPC code (auto-generated from proto/;
				// tested through the canonical schema, not source coverage)
				"src/generated/**",
				// Embedded host packages (bundled by esbuild into the
				// extension; covered by their own dedicated test process)
				"src/packages/**",
			],
			reporter: ["text", "json-summary", "json"],
			reportsDirectory: "./coverage",
		},
	},
	// ACT-CLINEMM-POST-CONTINUATION-RUN-STALL02-CORRECTION02:
	// PCRS02 module-level shape tests transitively pull zod
	// through `import { z } from "zod"` inside SDK source
	// modules they exercise (e.g. `@cline/shared` schema code).
	// Vite/Vitest 4.1.10's module runner picks the CJS entry
	// `index.cjs` over the `import` ESM entry, leaving
	// `z.custom`, `z.object`, etc. undefined. `optimizeDeps`
	// pre-bundles zod and `ssr.noExternal` forces the SSR
	// runtime to take the named-export ESM shape so the
	// destructured `z` works under ESM-style import.
	optimizeDeps: {
		include: ["zod"],
		force: true,
	},
	ssr: {
		noExternal: ["zod"],
	},
	resolve: {
		// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the alias table uses Vite's
		// ARRAY form. Upstream's regex `find` entries (the `zod` namespace
		// restore and the `@cline/core/cloud` subpath) require the array
		// form; the fork's plain string keys are expressible in the same
		// form. Keeping one form avoids the mixed object/array nesting that
		// the naive merge produced (which is a parse error).
		alias: [
			// Vite drops Zod's named namespace export on Windows while preserving
			// its default export. Restore the package's declared `z` export for tests.
			{ find: /^zod$/, replacement: path.resolve(__dirname, "src/test/zod-vitest-stub.ts") },
			{
				find: /^@cline\/core\/cloud$/,
				replacement: path.resolve(__dirname, "node_modules/@cline/core/dist/cloud/index.js"),
			},
			// ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-SHIPPING01:
			// the trusted-internal deep import path. Defined FIRST so
			// vite-resolve picks this exact match before the bare
			// `@cline/core` alias below redirects it to the stub.
			{
				find: "@cline/core/internal/command-risk-internal",
				replacement: path.resolve(
					__dirname,
					"../../sdk/packages/core/src/runtime/command-policy/command-risk-internal.ts",
				),
			},
			// ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-BINARY-SHIPPING01
			// CORRECTION02 Phase 2: the trusted parser helper module.
			// Same aliasing strategy as `command-risk-internal` —
			// resolve to the source path directly so vitest picks
			// up the live TypeScript rather than the dist bundle.
			{
				find: "@cline/core/internal/parser-helper-runtime",
				replacement: path.resolve(
					__dirname,
					"../../sdk/packages/core/src/runtime/command-policy/parser-helper/runtime.ts",
				),
			},
			// ACT-CLINEMM-COMMAND-SAFETY-REFORMULATION01:
			// The reformulation classifier is reachable through the
			// narrow `@cline/core/internal/reformulation-classifier`
			// deep import (mirroring the trusted-internal entrypoint
			// pattern established by `command-risk-internal` and
			// `parser-helper-runtime`). Same aliasing strategy as
			// those trusted-internal paths — resolve to the live
			// TypeScript source so vitest sees the current
			// classifier code rather than the bundled stub.
			{
				find: "@cline/core/internal/reformulation-classifier",
				replacement: path.resolve(
					__dirname,
					"../../sdk/packages/core/src/runtime/command-policy/reformulation-classifier-internal.ts",
				),
			},
			// ACT-CLINEMM-ROUND-C-DOGFOOD-TRACE01: the trusted-internal Round C
			// latency-trace entry point. Defined BEFORE the bare `@cline/core`
			// alias below so vite-resolve picks this exact match. Same
			// aliasing strategy as `command-risk-internal` — resolve to the
			// live TypeScript source so vitest sees the current sink rather
			// than the bundled dist.
			{
				find: "@cline/core/internal/latency-trace",
				replacement: path.resolve(
					__dirname,
					"../../sdk/packages/core/src/observability/latency/latency-trace-internal.ts",
				),
			},
			{ find: "@cline/core", replacement: path.resolve(__dirname, "src/test/cline-core-vitest-stub.ts") },
			{ find: "@cline/llms", replacement: path.resolve(__dirname, "node_modules/@cline/llms/dist/index.js") },
			// Map @cline/shared subpath exports explicitly. The bare "@cline/shared"
			// alias below does not cover subpaths (e.g. "@cline/shared/storage"), and
			// Vite's fallback Node resolution does not read the package `exports` map
			// here, so subpath imports fail with "Cannot find package". Keep the more
			// specific subpath alias(es) before the bare package alias.
			{
				find: "@cline/shared/storage",
				replacement: path.resolve(__dirname, "node_modules/@cline/shared/dist/storage/index.js"),
			},
			// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
			// The runtime-builder pulls in sqlite-team-store which imports
			// `@cline/shared/db` — alias the dist path so the load-bearing
			// integration test can drive DefaultRuntimeBuilder.build().
			{ find: "@cline/shared/db", replacement: path.resolve(__dirname, "node_modules/@cline/shared/dist/db/index.js") },
			{ find: "@cline/shared", replacement: path.resolve(__dirname, "node_modules/@cline/shared/dist/index.js") },
			{ find: "vscode", replacement: path.resolve(__dirname, "src/test/vscode-vitest-stub.ts") },
			{ find: "@", replacement: path.resolve(__dirname, "src") },
			{ find: "@api", replacement: path.resolve(__dirname, "src/core/api") },
			{ find: "@core", replacement: path.resolve(__dirname, "src/core") },
			{ find: "@generated", replacement: path.resolve(__dirname, "src/generated") },
			{ find: "@hosts", replacement: path.resolve(__dirname, "src/hosts") },
			{ find: "@integrations", replacement: path.resolve(__dirname, "src/integrations") },
			{ find: "@services", replacement: path.resolve(__dirname, "src/services") },
			{ find: "@shared/proto/cline/common", replacement: path.resolve(__dirname, "src/shared/proto/cline/common.ts") },
			{ find: "@shared/proto/cline/models", replacement: path.resolve(__dirname, "src/shared/proto/cline/models.ts") },
			{ find: "@shared/proto", replacement: path.resolve(__dirname, "src/shared/proto") },
			{ find: "@shared", replacement: path.resolve(__dirname, "src/shared") },
			{ find: "@utils", replacement: path.resolve(__dirname, "src/utils") },
			{ find: "@packages", replacement: path.resolve(__dirname, "src/packages") },
		],
	},
})
