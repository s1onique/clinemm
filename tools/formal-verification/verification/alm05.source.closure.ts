/**
 * ALM-05 typed policy refusal — CANONICAL SOURCE-INPUT CLOSURE (C9/R3).
 *
 * ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
 *
 * ONE canonical whole-file closure of every LOAD-BEARING input the ALM-05
 * qualification actually reads. Both consumers derive from this single list so
 * the two rosters can never disagree and no observation is relabelled:
 *
 *   - `ALM05_COMPOSED_SOURCE_INPUTS`  (verification/alm05.composed.campaign.ts)
 *   - `ALM05_CORRESPONDENCE_INPUT_ROSTER` (verification/alm05.correspondence.manifest.ts)
 *
 * The C8 rosters omitted load-bearing inputs (the receiving controller and its
 * auto-approval owner, the shared agent runtime and shared LLM tool projection,
 * the chat renderer, the whole correspondence engine and the observation
 * emitter / remaining-receiving witness). Every previously omitted entry is
 * covered here by an explicit role; a digest drift on ANY entry must refuse a
 * stale binding.
 *
 * Declarations only: this module reads nothing, writes nothing and asserts
 * nothing. Digests are computed by the caller from the ACTUAL committed bytes.
 */
import { createHash } from "node:crypto"

export interface Alm05SourceClosureEntry {
	readonly path: string
	readonly role: string
}

/** The canonical, ordered ALM-05 source-input closure. */
export const ALM05_SOURCE_CLOSURE: readonly Alm05SourceClosureEntry[] = [
	// ---- formal model, oracle and its runner configuration ----------------
	{ path: "tools/formal-verification/verification/alm05.typed-policy-refusal.dfy", role: "dafny-model:typed-policy-refusal" },
	{ path: "tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy", role: "dafny-oracle:typed-policy-refusal" },
	{ path: "tools/formal-verification/flake.nix", role: "toolchain-pin-devshell" },
	{ path: "tools/formal-verification/flake.lock", role: "toolchain-pin" },
	{ path: "tools/formal-verification/package.json", role: "formal-verification-manifest" },

	// ---- campaign declaration, native reader/registry/selector ------------
	{ path: "tools/formal-verification/verification/alm05.source.closure.ts", role: "source-closure" },
	{ path: "tools/formal-verification/verification/alm05.composed.campaign.ts", role: "campaign-declaration" },
	{ path: "tools/formal-verification/status/alm05.composed.receipt.ts", role: "receipt-parser" },
	{ path: "tools/formal-verification/status/composed-proof-family.ts", role: "composed-family-dispatch" },
	{ path: "tools/formal-verification/status/registrations.ts", role: "canonical-registration" },
	{ path: "tools/formal-verification/status/selective-requalify.ts", role: "native-selector" },
	{ path: "tools/formal-verification/status/freshness-status.ts", role: "native-freshness-gate" },

	// ---- correspondence engine (manifest, collectors, run, comparator) ---
	{ path: "tools/formal-verification/verification/alm05.correspondence.manifest.ts", role: "correspondence-manifest" },
	{ path: "tools/formal-verification/verification/alm05.correspondence.collectors.ts", role: "correspondence-collectors" },
	{ path: "tools/formal-verification/status/alm05.correspondence.joined-run.ts", role: "correspondence-joined-run" },
	{ path: "tools/formal-verification/status/alm05.correspondence.validator.ts", role: "correspondence-validator" },
	{ path: "tools/formal-verification/status/alm05.correspondence.conservation.ts", role: "correspondence-conservation" },

	// ---- receiving / settlement / identity owners -------------------------
	{ path: "apps/vscode/src/sdk/message-translator.ts", role: "receiving-settlement-owner" },
	{ path: "apps/vscode/src/sdk/sdk-session-event-coordinator.ts", role: "receiving-coordinator" },
	{ path: "apps/vscode/src/sdk/sdk-message-coordinator.ts", role: "message-coordinator" },
	{ path: "apps/vscode/src/sdk/message-id-minter.ts", role: "identity-minter" },
	{ path: "apps/vscode/src/sdk/SdkController.ts", role: "receiving-controller" },
	{ path: "apps/vscode/src/sdk/session-auto-approval.ts", role: "receiving-auto-approval-owner" },
	{ path: "sdk/packages/agents/src/agent-runtime.ts", role: "shared-agent-runtime" },
	{ path: "sdk/packages/shared/src/llms/tools.ts", role: "shared-llm-tool-projection" },
	{ path: "sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts", role: "shared-runtime-event-adapter" },
	{ path: "apps/vscode/webview-ui/src/components/chat/ChatRow.tsx", role: "presentation-renderer" },

	// ---- compiled Elm authority asset + its sources -----------------------
	{ path: "apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js", role: "elm-compiled-asset" },
	{ path: "apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js.sha256", role: "elm-asset-checksum" },
	{ path: "apps/vscode/elm/learn-decision-authority/src/Domain.elm", role: "elm-source:domain" },
	{ path: "apps/vscode/elm/learn-decision-authority/src/Policy.elm", role: "elm-source:policy" },
	{ path: "apps/vscode/elm/learn-decision-authority/src/Codec.elm", role: "elm-source:codec" },
	{ path: "apps/vscode/elm/learn-decision-authority/src/Main.elm", role: "elm-source:main" },

	// ---- frozen corpus ----------------------------------------------------
	{ path: ".factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json", role: "frozen-corpus" },

	// ---- registered ALM-05 receiving witnesses + observation emitter ------
	{ path: "apps/vscode/src/sdk/__tests__/alm05.observations.emitter.ts", role: "observation-emitter" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c8.q-remaining-receiving.test.ts", role: "receiving-witness:c8-q-remaining" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c8.q08-replay-idempotence.test.ts", role: "receiving-witness:c8-q08" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c7.q08-terminal-replay-receiving.test.ts", role: "receiving-witness:c7-q08" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c7.q06-mixed-batch-dispatch.test.ts", role: "receiving-witness:c7-q06" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c7.q07-q11-recovery-controlplane.test.ts", role: "receiving-witness:c7-q07-q11" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q01-real-host-decision.test.ts", role: "receiving-witness:c6-q01" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q02-q16-controls.test.ts", role: "receiving-witness:c6-q02-q16" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q04-executed-untrusted-envelope.test.ts", role: "receiving-witness:c6-q04" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q05-q13-authority-freshness.test.ts", role: "receiving-witness:c6-q05-q13" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q13-admission-guard-aba.test.ts", role: "receiving-witness:c6-q13-aba" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q13-held-learn-off.test.ts", role: "receiving-witness:c6-q13-held" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q13-stale-receiving.test.ts", role: "receiving-witness:c6-q13-stale" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c5.authority-vocabulary.test.ts", role: "receiving-witness:c5-vocabulary" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c5.command-refusal-presentation.test.ts", role: "receiving-witness:c5-presentation" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c5.q15-full-composition.test.ts", role: "receiving-witness:c5-q15-full" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c5.q15-host-gate-composition.test.ts", role: "receiving-witness:c5-q15-host-gate" },

	// ---- correspondence / receipt control witnesses -----------------------
	{ path: "tools/formal-verification/status/alm05.correspondence.provenance.test.ts", role: "correspondence-controls:provenance" },
	{ path: "tools/formal-verification/status/alm05.correspondence.validator.test.ts", role: "correspondence-controls:validator" },
	{ path: "tools/formal-verification/status/alm05.composed.receipt.test.ts", role: "receipt-controls" },
	{ path: "tools/formal-verification/status/alm05.composed.collector.test.ts", role: "receipt-collector-controls" },

	// ---- C10/R1 — the C9 omissions: the ACTUAL campaign execution children -----
	{ path: "tools/formal-verification/verification/alm05.composed.driver.ts", role: "campaign-driver" },
	{ path: "tools/formal-verification/verification/alm05.mutation.roster.ts", role: "mutant-roster-runner" },
	{ path: "tools/formal-verification/verification/alm05.oracle.runner.ts", role: "oracle-runner" },
	{ path: "tools/formal-verification/verification/alm05.adverse.controls.ts", role: "adverse-control-runner" },
	{ path: "tools/formal-verification/verification/alm05.model.summary.ts", role: "model-verify-audit-summary" },
	{ path: "tools/formal-verification/verification/alm05.correspondence.witness.ts", role: "correspondence-witness-child" },
	{ path: "tools/formal-verification/status/alm05.composed.content.ts", role: "receipt-content-validator" },
	{ path: "tools/formal-verification/verification/alm05.composed.driver.test.ts", role: "driver-controls" },
	{ path: "tools/formal-verification/status/alm05.composed.content.test.ts", role: "content-controls" },
	{ path: "tools/formal-verification/status/alm05.source.closure.test.ts", role: "closure-controls" },

	// ---- C10/R1 — remaining registered ALM-05 receiving/renderer witnesses -----
	{ path: "apps/vscode/src/sdk/__tests__/alm05c9.q08-replay-lifecycle.test.ts", role: "receiving-witness:c9-q08-lifecycle" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c4.trust-recovery-witnesses.test.ts", role: "receiving-witness:c4-trust-recovery" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c4.q15-command-route.red-witness.ts", role: "red-witness:c4-q15-command-route" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q08-q09-replay.probe.ts", role: "red-witness:c6-q08-q09-replay" },
	{ path: "apps/vscode/webview-ui/src/components/chat/__tests__/alm05c3.policy-refused-presentation.test.tsx", role: "renderer-witness:c3-presentation" },
	{ path: "apps/vscode/webview-ui/src/components/chat/__tests__/alm05c4.renderer-expansion-conservation.test.tsx", role: "renderer-witness:c4-expansion-conservation" },
	{ path: "apps/vscode/webview-ui/src/components/chat/__tests__/alm05c5.command-row-policy-refusal.test.tsx", role: "renderer-witness:c5-command-row" },
	{ path: "apps/vscode/webview-ui/src/components/chat/__tests__/alm05c5.translated-refused-command-row.json", role: "renderer-fixture:c5-translated-row" },
	{ path: "apps/vscode/webview-ui/src/components/chat/__tests__/alm05c6.genuine-host-decision-refused-row.json", role: "renderer-fixture:c6-genuine-row" },
	{ path: "apps/vscode/webview-ui/src/components/chat/__tests__/alm05c6.genuine-host-decision-renderer.test.tsx", role: "renderer-witness:c6-genuine-renderer" },
	{ path: "sdk/packages/agents/src/alm05.policy-refusal.test.ts", role: "shared-runtime-witness:policy-refusal" },

	// ---- C10/W2 — the executed C10 witness, fixture and producer inputs --------
	// These are load-bearing inputs of the joined correspondence run: the W1d
	// observation producer and its controls, and the W2a-W2f witnesses that
	// actually emit the per-cell observations. C9 declared 55 paths and C10/R1
	// widened that to 76 without these, so the closure was not yet complete.
	{ path: "tools/formal-verification/verification/alm05.observation.producer.ts", role: "observation-producer" },
	{ path: "tools/formal-verification/status/alm05.observation.producer.test.ts", role: "observation-producer-controls" },
	{ path: "tools/formal-verification/status/alm05c10.e-q05.witness.test.ts", role: "qualification-witness:c10-e-q05" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c10.w2b.q06b-c.witness.test.ts", role: "qualification-witness:c10-r-q06b-q06c" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c10.w2e.q14-admitted-unknown-exec.witness.test.ts", role: "qualification-witness:c10-r-q14" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c10.w2f.q15-refusal-renderer.witness.test.ts", role: "qualification-witness:c10-r-q15" },
	{ path: "apps/vscode/webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-renderer.test.tsx", role: "renderer-witness:c10-r-q15" },
	{ path: "apps/vscode/webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-row.run_commands.json", role: "renderer-fixture:c10-r-q15-run-commands" },
	{ path: "apps/vscode/webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-row.execute_command.json", role: "renderer-fixture:c10-r-q15-execute-command" },
] as const

/** The canonical closure paths, in order. */
export const ALM05_SOURCE_CLOSURE_PATHS: readonly string[] = ALM05_SOURCE_CLOSURE.map((entry) => entry.path)

export type Alm05SourceClosurePath = (typeof ALM05_SOURCE_CLOSURE)[number]["path"]

export function sha256Hex(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

/**
 * Canonical closure fingerprint: sha256 over `path:digest` lines in CLOSURE
 * ORDER (never caller order, never a caller-supplied label).
 */
export function alm05ClosureFingerprint(members: Readonly<Record<string, string>>): string {
	const parts: string[] = []
	for (const path of ALM05_SOURCE_CLOSURE_PATHS) {
		const digest = members[path]
		if (digest === undefined) return `MISSING_CLOSURE_MEMBER:${path}`
		parts.push(`${path}:${digest}`)
	}
	return sha256Hex(parts.join("\n"))
}

/**
 * The C8 composed roster (36 entries) as it stood BEFORE this closure. Retained
 * only to record the exact delta; it is NOT a roster any consumer may bind.
 */
export const ALM05_C8_COMPOSED_ROSTER_PATHS: readonly string[] = [
	"tools/formal-verification/verification/alm05.typed-policy-refusal.dfy",
	"tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy",
	"tools/formal-verification/verification/alm05.composed.campaign.ts",
	"tools/formal-verification/status/alm05.composed.receipt.ts",
	"tools/formal-verification/status/composed-proof-family.ts",
	"tools/formal-verification/status/registrations.ts",
	"tools/formal-verification/status/selective-requalify.ts",
	"tools/formal-verification/flake.lock",
	"apps/vscode/src/sdk/message-translator.ts",
	"apps/vscode/src/sdk/sdk-session-event-coordinator.ts",
	"apps/vscode/src/sdk/sdk-message-coordinator.ts",
	"apps/vscode/src/sdk/message-id-minter.ts",
	"apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js",
	"apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js.sha256",
	"apps/vscode/elm/learn-decision-authority/src/Domain.elm",
	"apps/vscode/elm/learn-decision-authority/src/Policy.elm",
	"apps/vscode/elm/learn-decision-authority/src/Codec.elm",
	"apps/vscode/elm/learn-decision-authority/src/Main.elm",
	"sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
	".factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json",
	"apps/vscode/src/sdk/__tests__/alm05c8.q08-replay-idempotence.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c7.q08-terminal-replay-receiving.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c7.q06-mixed-batch-dispatch.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c7.q07-q11-recovery-controlplane.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c6.q01-real-host-decision.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c6.q02-q16-controls.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c6.q04-executed-untrusted-envelope.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c6.q05-q13-authority-freshness.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c6.q13-admission-guard-aba.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c6.q13-held-learn-off.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c6.q13-stale-receiving.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c5.authority-vocabulary.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c5.command-refusal-presentation.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c5.q15-full-composition.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c5.q15-host-gate-composition.test.ts",
]

/** The C8 correspondence roster (6 entries), retained to record the delta. */
export const ALM05_C8_CORRESPONDENCE_ROSTER_PATHS: readonly string[] = [
	"tools/formal-verification/verification/alm05.typed-policy-refusal.dfy",
	"tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy",
	"tools/formal-verification/verification/alm05.correspondence.manifest.ts",
	"tools/formal-verification/verification/alm05.correspondence.collectors.ts",
	"tools/formal-verification/status/alm05.correspondence.validator.ts",
	"apps/vscode/elm/learn-decision-authority/src/Domain.elm",
]

/** Paths in the canonical closure that were NOT in the C8 composed roster. */
export function alm05AddedSinceC8ComposedRoster(): readonly string[] {
	const previous = new Set(ALM05_C8_COMPOSED_ROSTER_PATHS)
	return ALM05_SOURCE_CLOSURE_PATHS.filter((path) => !previous.has(path))
}

/** Paths in the canonical closure that were NOT in the C8 correspondence roster. */
export function alm05AddedSinceC8CorrespondenceRoster(): readonly string[] {
	const previous = new Set(ALM05_C8_CORRESPONDENCE_ROSTER_PATHS)
	return ALM05_SOURCE_CLOSURE_PATHS.filter((path) => !previous.has(path))
}
