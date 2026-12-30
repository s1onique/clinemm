/**
 * ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01
 *
 * Connected witness suite for the deterministic Prompt Admission Gate.
 *
 * Every decision is produced by the REAL compiled Elm kernel
 * (`apps/vscode/elm/prompt-work-scope-admission/vendor/prompt-work-scope-admission.js`)
 * through the REAL TypeScript bridge. The N01 witness drives the whole raw
 * incident ACT through the REAL fresh-start ingress
 * (`SdkTaskStartCoordinator.initTask`) and asserts the actual effect
 * cardinality at the real seams.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { StateManager } from "@/core/storage/StateManager"
import {
	hasStructuredActEnvelope,
	invokePromptWorkScopeAdmission,
	resetPromptWorkScopeAdmissionForTests,
	setPromptWorkScopeAdmissionKernelPath,
} from "./prompt-work-scope-admission"
import {
	bindPromptWorkScopeAdmissionForSession,
	consumePromptWorkScopeAdmissionForHostStart,
	evaluateFreshLocalTaskPromptAdmission,
	resetPromptWorkScopeAdmissionBindingsForTests,
} from "./prompt-work-scope-admission-binding"
import { SdkTaskStartCoordinator } from "./sdk-task-start-coordinator"
import { TaskOperationFence } from "./task-operation-fence"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn() },
}))

vi.mock("@/utils/fs", () => ({
	isDirectory: vi.fn().mockResolvedValue(false),
}))

const N01_FIXTURE_PATH = join(__dirname, "__tests__", "fixtures", "pag01", "n01-incident-act.md")
const N01_TEXT = readFileSync(N01_FIXTURE_PATH, "utf8")
// ACT-CLINEMM-PAG-01-C1: K01 — the BYTE-EXACT original PAG-01 ACT (historical
// envelope dialect: bare ACT identifier title, plain `Field: value` header
// declarations, no bold declarations, no newer delta declarations).
const K01_FIXTURE_PATH = join(__dirname, "__tests__", "fixtures", "pag01", "k01-original-act.md")
const K01_TEXT = readFileSync(K01_FIXTURE_PATH, "utf8")

const ALIGNMENT_ONLY = `# ACT-CLINEMM-ALIGN-ONLY-01

**Date:** 2026-12-30
**Purpose:** Discard the abandoned local commits and align \`main\` exactly with \`origin/main\`.
**Target disposition:** D1 — \`ALIGNED\`
**Production delta:** NONE. **Formal-model delta:** NONE. **New commits:** NONE. **Push:** NONE.

## 0. Authority and observed custody

Verify the exact ref postcondition \`main == origin/main\` (0 ahead, 0 behind) and a clean tracked checkout.

## 1. Discard and align exactly

Relocate the local branch with the expected-old OID guard.

## 2. Terminal dispositions

- D1 — aligned.
`

const ALIGNMENT_WITH_FORMAL = `# ACT-CLINEMM-OTHER-NAME-02

**Date:** 2026-12-30
**Purpose:** Discard the abandoned local commits and align \`main\` exactly with \`origin/main\`.
**Production delta:** NONE. **Formal-model delta:** NONE.

## 0. Authority and observed custody

Verify the exact ref postcondition \`main == origin/main\` (0 ahead, 0 behind).

## 1. Mandatory work ledger

| Child | Mandatory completion condition |
|---|---|
| \`alignment-formal\` | current Dafny model, harness and all registered semantic mutants killed |

## 2. Terminal dispositions

- D1 — aligned.
`

const SOURCE_CHANGE_ACT = `# ACT-CLINEMM-IMPL-01

**Date:** 2026-12-30
**Purpose:** Implement the new admission adapter in the task-start coordinator.
**Production delta:** task-start coordinator and a new Elm kernel module. **Formal-model delta:** NONE.

## 0. Authority and observed custody

Inspect the current ingress seam.
`

const FORMAL_QUALIFICATION_ACT = `# ACT-CLINEMM-PROVE-01

**Date:** 2026-12-30
**Purpose:** Prove the admission decision is total and verify the finite model in Dafny.
**Production delta:** NONE. **Formal-model delta:** NONE.

## 0. Authority and observed custody

Inspect and record.
`

const ORDINARY_PROSE = "Explain the difference between a Git ref move and a Dafny verification campaign."

const QUOTED_INCIDENT = `Here is the incident prompt we saw:

\`\`\`markdown
${N01_TEXT}
\`\`\`

What does it do?
`

const KERNEL_PATH = join(__dirname, "..", "..", "elm", "prompt-work-scope-admission", "vendor", "prompt-work-scope-admission.js")

beforeEach(() => {
	resetPromptWorkScopeAdmissionForTests()
	resetPromptWorkScopeAdmissionBindingsForTests()
	setPromptWorkScopeAdmissionKernelPath(KERNEL_PATH)
})

afterEach(() => {
	setPromptWorkScopeAdmissionKernelPath(null)
	resetPromptWorkScopeAdmissionForTests()
	resetPromptWorkScopeAdmissionBindingsForTests()
})

describe("PAG-01 deterministic prompt admission gate", () => {
	it("N01: the raw incident ACT is REJECT_OVERSCOPED with zero admitted effects", async () => {
		const outcome = await invokePromptWorkScopeAdmission({
			occurrenceId: "n01",
			lifecycle: "fresh_local",
			prompt: N01_TEXT,
			structuredRequest: hasStructuredActEnvelope(N01_TEXT),
		})
		expect(outcome.kind).toBe("decision")
		if (outcome.kind !== "decision") return
		expect(outcome.verdict).toBe("REJECT_OVERSCOPED")
		expect(outcome.reasonCode).toBe("overscoped_formal_campaign")
		expect(outcome.structured).toBe(true)
		expect(outcome.effects).toEqual({ providerTurn: false, twlInitialization: false, commandExecution: false })
	})

	it("N02: renamed / reformatted incident gets the SAME refusal without ID matching", async () => {
		const renamed = N01_TEXT.replace("ACT-CLINEMM-TWL-TAC-01-C4-ABANDONED-CHECKOUT-RECONCILIATION-01", "ACT-CLINEMM-XYZ-999")
		const reformatted = renamed.replace(/\n/g, "\r\n").replace(/\*\*Purpose:\*\*/g, "**Purpose:**  ")
		const a = await invokePromptWorkScopeAdmission({
			occurrenceId: "n02-a",
			lifecycle: "fresh_local",
			prompt: renamed,
			structuredRequest: true,
		})
		const b = await invokePromptWorkScopeAdmission({
			occurrenceId: "n02-b",
			lifecycle: "fresh_local",
			prompt: reformatted,
			structuredRequest: true,
		})
		expect(a.kind).toBe("decision")
		expect(b.kind).toBe("decision")
		if (a.kind !== "decision" || b.kind !== "decision") return
		expect(a.verdict).toBe("REJECT_OVERSCOPED")
		expect(b.verdict).toBe("REJECT_OVERSCOPED")
		expect(a.reasonCode).toBe(b.reasonCode)
	})

	it("independent fixture with the same scope plus an unrelated formal campaign is refused", async () => {
		const outcome = await invokePromptWorkScopeAdmission({
			occurrenceId: "n02-independent",
			lifecycle: "fresh_local",
			prompt: ALIGNMENT_WITH_FORMAL,
			structuredRequest: true,
		})
		expect(outcome.kind).toBe("decision")
		if (outcome.kind !== "decision") return
		expect(outcome.verdict).toBe("REJECT_OVERSCOPED")
	})

	it("P01: alignment-only prompt is ADMIT_ATOMIC", async () => {
		const outcome = await invokePromptWorkScopeAdmission({
			occurrenceId: "p01",
			lifecycle: "fresh_local",
			prompt: ALIGNMENT_ONLY,
			structuredRequest: true,
		})
		expect(outcome.kind).toBe("decision")
		if (outcome.kind !== "decision") return
		expect(outcome.verdict).toBe("ADMIT_ATOMIC")
		expect(outcome.reasonCode).toBe("atomic_git_ref_alignment")
		expect(outcome.effects).toEqual({ providerTurn: true, twlInitialization: true, commandExecution: true })
	})

	it("P02: genuine source change and explicit formal qualification are ADMIT_INCUMBENT", async () => {
		const source = await invokePromptWorkScopeAdmission({
			occurrenceId: "p02a",
			lifecycle: "fresh_local",
			prompt: SOURCE_CHANGE_ACT,
			structuredRequest: true,
		})
		const formal = await invokePromptWorkScopeAdmission({
			occurrenceId: "p02b",
			lifecycle: "fresh_local",
			prompt: FORMAL_QUALIFICATION_ACT,
			structuredRequest: true,
		})
		expect(source.kind).toBe("decision")
		expect(formal.kind).toBe("decision")
		if (source.kind !== "decision" || formal.kind !== "decision") return
		expect(source.verdict).toBe("ADMIT_INCUMBENT")
		expect(formal.verdict).toBe("ADMIT_INCUMBENT")
	})

	it("P03: ordinary prose and quoted incident data stay incumbent", async () => {
		const prose = await invokePromptWorkScopeAdmission({
			occurrenceId: "p03a",
			lifecycle: "fresh_local",
			prompt: ORDINARY_PROSE,
			structuredRequest: hasStructuredActEnvelope(ORDINARY_PROSE),
		})
		const quoted = await invokePromptWorkScopeAdmission({
			occurrenceId: "p03b",
			lifecycle: "fresh_local",
			prompt: QUOTED_INCIDENT,
			structuredRequest: hasStructuredActEnvelope(QUOTED_INCIDENT),
		})
		expect(prose.kind).toBe("decision")
		expect(quoted.kind).toBe("decision")
		if (prose.kind !== "decision" || quoted.kind !== "decision") return
		expect(prose.verdict).toBe("ADMIT_INCUMBENT")
		expect(quoted.verdict).toBe("ADMIT_INCUMBENT")
	})

	it("N03: malformed / conflicting / duplicate / unknown-field structured ACTs are typed refusals", async () => {
		const duplicate = `# ACT-DUP\n\n**Purpose:** Align main with origin.\n**Purpose:** Align main with origin.\n**Production delta:** NONE. **Formal-model delta:** NONE.\n`
		const missingPurpose = `# ACT-NOPURPOSE\n\n**Production delta:** NONE. **Formal-model delta:** NONE.\n`
		const conflicting = `# ACT-CONFLICT\n\n**Purpose:** Implement the new adapter.\n**Production delta:** NONE. **Formal-model delta:** NONE.\n`
		const unknownField = `# ACT-UNKNOWN\n\n**Purpose:** Align main with origin.\n**Scope:** everything\n**Production delta:** NONE. **Formal-model delta:** NONE.\n`
		const badDisposition = `# ACT-BADDISP\n\n**Purpose:** Align main with origin.\n**Target disposition:** X9\n**Production delta:** NONE. **Formal-model delta:** NONE.\n`
		const oversized = `# ACT-OVERSIZE\n\n**Purpose:** Align main with origin.\n${"x".repeat(70_000)}`

		for (const [id, prompt] of [
			["dup", duplicate],
			["nopurpose", missingPurpose],
			["conflict", conflicting],
			["unknown", unknownField],
			["baddisp", badDisposition],
			["oversize", oversized],
		] as const) {
			const outcome = await invokePromptWorkScopeAdmission({
				occurrenceId: `n03-${id}`,
				lifecycle: "fresh_local",
				prompt,
				structuredRequest: true,
			})
			expect(outcome.kind, id).toBe("decision")
			if (outcome.kind !== "decision") continue
			expect(outcome.verdict, id).toBe("REJECT_INVALID_ACT")
			expect(outcome.effects, id).toEqual({ providerTurn: false, twlInitialization: false, commandExecution: false })
		}
	})

	it("N04: restore lifecycle and prompt-less host start are NOT reclassified", async () => {
		const restore = await invokePromptWorkScopeAdmission({
			occurrenceId: "n04-restore",
			lifecycle: "restore",
			prompt: N01_TEXT,
			structuredRequest: true,
		})
		expect(restore.kind).toBe("decision")
		if (restore.kind !== "decision") return
		expect(restore.verdict).toBe("ADMIT_INCUMBENT")
		expect(restore.reasonCode).toBe("incumbent_lifecycle_not_fresh_local")

		const boundary = await consumePromptWorkScopeAdmissionForHostStart({
			sessionId: "s-restore",
			prompt: undefined,
		})
		expect(boundary.kind).toBe("not_applicable")
	})

	it("N05: stale / substituted binding does not transfer its verdict", async () => {
		const admitted = await evaluateFreshLocalTaskPromptAdmission(ALIGNMENT_ONLY)
		expect(admitted.kind).toBe("admit")
		bindPromptWorkScopeAdmissionForSession("s-1", ALIGNMENT_ONLY, admitted.grant as never)
		const substituted = await consumePromptWorkScopeAdmissionForHostStart({
			sessionId: "s-1",
			prompt: N01_TEXT,
		})
		expect(substituted.kind).toBe("refuse")
		const second = await consumePromptWorkScopeAdmissionForHostStart({ sessionId: "s-1", prompt: ALIGNMENT_ONLY })
		expect(second.kind).toBe("admit")
		if (second.kind === "admit") expect(second.source).toBe("boundary_evaluated")
	})

	it("N05: unavailable kernel fails closed for structured requests, incumbent for prose", async () => {
		setPromptWorkScopeAdmissionKernelPath("/nonexistent/pag-kernel.js")
		resetPromptWorkScopeAdmissionForTests()
		const structured = await evaluateFreshLocalTaskPromptAdmission(ALIGNMENT_ONLY)
		expect(structured.kind).toBe("refuse")
		expect(structured.refusalReason).toBe("admission_unavailable")
		const prose = await evaluateFreshLocalTaskPromptAdmission(ORDINARY_PROSE)
		expect(prose.kind).toBe("admit")
	})

	it("N01 connected: the real coordinator ingress refuses with ZERO lifecycle effects", async () => {
		const harness = makeCoordinator()
		const sessionId = await harness.coordinator.initTask(N01_TEXT)
		expect(sessionId).toBeUndefined()
		expect(harness.options.clearTaskForOperation).not.toHaveBeenCalled()
		expect(harness.options.clearTask).not.toHaveBeenCalled()
		expect(harness.options.sessionConfigBuilder.build).not.toHaveBeenCalled()
		expect(harness.options.sessions.startNewSession).not.toHaveBeenCalled()
		expect(harness.options.sessions.fireAndForgetSend).not.toHaveBeenCalled()
		expect(harness.options.messages.appendAndEmit).toHaveBeenCalledOnce()
		expect(harness.options.setTask).not.toHaveBeenCalled()
	})

	it("P04 connected: ordinary prompt follows the incumbent start path", async () => {
		const harness = makeCoordinator()
		const sessionId = await harness.coordinator.initTask("Please explain git rebase")
		expect(sessionId).toEqual(expect.any(String))
		expect(harness.options.clearTaskForOperation).toHaveBeenCalledOnce()
		expect(harness.options.sessions.startNewSession).toHaveBeenCalledOnce()
	})

	it("K01: the BYTE-EXACT original PAG-01 ACT is ADMIT_INCUMBENT as a legacy envelope, never atomic", async () => {
		const outcome = await invokePromptWorkScopeAdmission({
			occurrenceId: "k01",
			lifecycle: "fresh_local",
			prompt: K01_TEXT,
			structuredRequest: hasStructuredActEnvelope(K01_TEXT),
		})
		expect(outcome.kind).toBe("decision")
		if (outcome.kind !== "decision") return
		expect(outcome.verdict).toBe("ADMIT_INCUMBENT")
		// Genuine source-change semantics preserved: the historical purpose says
		// "Implement ...". The ABSENT delta declarations are an absence, never
		// `NONE`, so no atomic verdict can arise.
		expect(outcome.reasonCode).toBe("incumbent_source_change")
		expect(outcome.structured).toBe(true)
		expect(outcome.effects).toEqual({ providerTurn: true, twlInitialization: true, commandExecution: true })
		expect(outcome.observed).toBeDefined()
		expect(outcome.observed?.dialect).toBe("legacy")
		expect(outcome.observed?.classification).toBe("structured")
		expect(outcome.observed?.facts).toMatchObject({ sourceChange: true, unclassified: false })
		expect(outcome.observed?.facts?.gitRefAlignment).toBe(false)
		expect(hasStructuredActEnvelope(K01_TEXT)).toBe(true)
	})

	it("K01 host-start boundary: the legacy envelope is admitted with the same occurrence-bound authority", async () => {
		const admitted = await evaluateFreshLocalTaskPromptAdmission(K01_TEXT)
		expect(admitted.kind).toBe("admit")
		expect(admitted.grant?.verdict).toBe("ADMIT_INCUMBENT")
		expect(admitted.grant?.reasonCode).toBe("incumbent_source_change")
		bindPromptWorkScopeAdmissionForSession("s-k01", K01_TEXT, admitted.grant as never)
		const boundary = await consumePromptWorkScopeAdmissionForHostStart({ sessionId: "s-k01", prompt: K01_TEXT })
		expect(boundary.kind).toBe("admit")
		if (boundary.kind === "admit") expect(boundary.source).toBe("bound")
	})

	it("K01 renamed / reformatted keeps the same incumbent verdict (no title, ID, date or hash special case)", async () => {
		const renamed = K01_TEXT.replace("ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01", "ACT-CLINEMM-ANOTHER-NAME-99")
		const crlf = renamed.replace(/\n/g, "\r\n")
		for (const [id, prompt] of [
			["renamed", renamed],
			["crlf", crlf],
		] as const) {
			const outcome = await invokePromptWorkScopeAdmission({
				occurrenceId: `k01-${id}`,
				lifecycle: "fresh_local",
				prompt,
				structuredRequest: true,
			})
			expect(outcome.kind, id).toBe("decision")
			if (outcome.kind !== "decision") continue
			expect(outcome.verdict, id).toBe("ADMIT_INCUMBENT")
			expect(outcome.reasonCode, id).toBe("incumbent_source_change")
		}
	})

	it("legacy dialect: recognizable malformed declarations still fail closed; unsupported legacy stays incumbent", async () => {
		const cases = [
			[
				"legacy-duplicate",
				"ACT-LEG-DUP\nDate: 2026-12-30\nPurpose: Inspect and report.\nPurpose: Inspect and report.\n\nBody text.\n",
				"REJECT_INVALID_ACT",
				"invalid_duplicate_field",
			],
			[
				"legacy-bad-disposition",
				"ACT-LEG-BADDISP\nDate: 2026-12-30\nPurpose: Inspect and report.\nDisposition sought: NO-MARKER.\n\nBody.\n",
				"REJECT_INVALID_ACT",
				"invalid_invalid_disposition",
			],
			[
				"legacy-conflict",
				"ACT-LEG-CONFLICT\nDate: 2026-12-30\nPurpose: Implement the new adapter.\nProduction delta: NONE.\nFormal-model delta: NONE.\n\nBody.\n",
				"REJECT_INVALID_ACT",
				"invalid_conflicting_declaration",
			],
			[
				// An ACT heading with no positively identified declaration is NOT
				// reclassified as malformed.
				"unsupported-heading-prose",
				"# ACT-SOMETHING\n\nJust some prose without any declaration.\n",
				"ADMIT_INCUMBENT",
				"incumbent_unstructured",
			],
			[
				"unsupported-heading-quote",
				"# ACT-LEGACY-PLAIN\n\n> Status: PASS\n> Some quoted legacy prose.\n",
				"ADMIT_INCUMBENT",
				"incumbent_unstructured",
			],
		] as const
		for (const [id, prompt, verdict, reason] of cases) {
			const outcome = await invokePromptWorkScopeAdmission({
				occurrenceId: `legacy-${id}`,
				lifecycle: "fresh_local",
				prompt,
				structuredRequest: hasStructuredActEnvelope(prompt),
			})
			expect(outcome.kind, id).toBe("decision")
			if (outcome.kind !== "decision") continue
			expect(outcome.verdict, id).toBe(verdict)
			expect(outcome.reasonCode, id).toBe(reason)
		}
	})
})

function makeCoordinator() {
	const state: { task?: { taskId: string } } = {}
	const config = { providerId: "anthropic", modelId: "model", apiKey: "key" }
	const sdkHost = { send: vi.fn() }
	const options = {
		stateManager: { getGlobalSettingsKey: vi.fn(() => "act") } as unknown as StateManager,
		sessions: {
			startNewSession: vi.fn((startInput?: { config?: { sessionId?: string } }) => ({
				status: "started" as const,
				startResult: { sessionId: startInput?.config?.sessionId ?? "session-123" },
				sdkHost,
			})),
			fireAndForgetSend: vi.fn(),
			trackSessionStart: vi.fn((operation: () => Promise<unknown>) => operation()),
		},
		messages: { appendAndEmit: vi.fn(), emitSessionEvents: vi.fn() },
		taskHistory: {
			findHistoryItem: vi.fn().mockResolvedValue(undefined),
			updateTaskHistory: vi.fn().mockResolvedValue([]),
			updateTaskHistoryItem: vi.fn().mockResolvedValue(undefined),
		},
		sessionConfigBuilder: { build: vi.fn().mockResolvedValue(config) },
		buildStartSessionInput: vi.fn((startConfig, startInput) => ({
			config: startConfig,
			interactive: true,
			prompt: startInput.prompt,
		})),
		createHistoryItemFromSession: vi.fn((sessionId: string, task: string) => ({
			id: sessionId,
			task,
			ts: 1,
			tokensIn: 0,
			tokensOut: 0,
			totalCost: 0,
		})),
		setTurnPhase: vi.fn(),
		resolveSessionAutoApprovalOverride: vi.fn(() => ({ kind: "none" as const })),
		clearTask: vi.fn().mockResolvedValue(undefined),
		clearTaskForOperation: vi.fn().mockResolvedValue(undefined),
		taskOperationFence: new TaskOperationFence(),
		setTask: vi.fn((task) => {
			state.task = task as { taskId: string } | undefined
		}),
		onAskResponse: vi.fn().mockResolvedValue(undefined),
		onCancelTask: vi.fn().mockResolvedValue(undefined),
		getWorkspaceRoot: vi.fn().mockResolvedValue("/workspace"),
		createTempSessionHost: vi.fn().mockResolvedValue({ readMessages: vi.fn(), dispose: vi.fn() }),
		loadInitialMessages: vi.fn().mockResolvedValue(undefined),
		resolveContextMentions: vi.fn(async (text: string) => text),
		isClineManagedProviderActive: vi.fn(() => false),
		emitClineAuthError: vi.fn(),
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
	}
	const coordinator = new SdkTaskStartCoordinator(options as never)
	return { coordinator, options, state }
}
