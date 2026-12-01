/**
 * ACT-CLINEMM-TWL-MODEL-DEFAULTS-01 (W3) — executable qualification of
 * MODEL-SPECIFIC execution defaults.
 *
 * WHAT THIS EXERCISES (production seams only, nothing re-implemented):
 *
 *   resolveEffectiveExecutionPolicy()       <-- the single resolution authority
 *   attachTaskWorkLedgerForStartedSession() <-- the REAL identity boundary that
 *                                               VscodeSessionHost calls, now with
 *                                               the effective provider/model identity
 *   createTaskWorkLedgerTool()              <-- the real model-callable tool
 *   taskWorkLedgerActiveObjectiveInstruction() / composeTaskWorkLedgerBeforeModel()
 *                                           <-- the real request-instruction seam
 *   SidecarTWLSnapshotStore                 <-- the real durable ledger
 *
 * WITNESSES (ACT W3):
 *   A  fresh MiniMax M3.1 Flash, NO environment switches → ledger attaches with the
 *      authorized semantic policy;
 *   B  unconfigured model → incumbent behaviour unchanged (no ledger, no hold);
 *   C  explicit environment disable overrides the model default for a fresh task;
 *   D  explicit environment enable works for an otherwise unconfigured model;
 *   E  TWL enabled with semantic attestation disabled → host-verification-only;
 *   F  an existing ledger restored after a model/config change conserves durable
 *      authority and the persisted completion policy;
 *   I  two sessions on different model defaults do not interfere;
 *   J  malformed / unknown configuration fails safely (never enables silently).
 *
 * EVIDENCE CLASS: structural — production seams plus the real filesystem.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentRuntimeHooks } from "@cline/shared"
import { resolveSessionDataDir } from "@cline/shared/storage"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	findModelExecutionDefault,
	peekSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
	settleSessionExecutionPolicy,
} from "../task-work-ledger/activation-policy"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	taskWorkLedgerActiveObjectiveInstruction,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { twlSnapshotPath } from "../task-work-ledger/snapshot-store"

const TASK_TEXT = "Add the deterministic amount parser with its contract documentation"
const MINIMAX_MODEL = "MiniMax-M3.1-Flash"
const MINIMAX_PROVIDER = "minimax"
const UNCONFIGURED_PROVIDER = "anthropic"
const UNCONFIGURED_MODEL = "claude-sonnet-4-6"

const SESSION_A = "model-defaults01-a"
const SESSION_B = "model-defaults01-b"
const SESSION_C = "model-defaults01-c"
const SESSION_D = "model-defaults01-d"
const SESSION_E = "model-defaults01-e"
const SESSION_F = "model-defaults01-f"
const SESSION_I_MINIMAX = "model-defaults01-i-minimax"
const SESSION_I_OTHER = "model-defaults01-i-other"
const SESSION_J = "model-defaults01-j"
const SESSION_K = "model-defaults01-k"

const SWITCHES = ["CLINEMM_TASK_WORK_LEDGER", "CLINEMM_TWL_SEMANTIC_ATTESTATION"] as const

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINE_SESSION_DATA_DIR: process.env.CLINE_SESSION_DATA_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

const ALL_SESSIONS = [
	SESSION_A,
	SESSION_B,
	SESSION_C,
	SESSION_D,
	SESSION_E,
	SESSION_F,
	SESSION_I_MINIMAX,
	SESSION_I_OTHER,
	SESSION_J,
	SESSION_K,
]

let root = ""
let workspace = ""

function restoreSwitch(key: (typeof SWITCHES)[number]): void {
	const previous = envSnapshot[key]
	if (previous === undefined) delete process.env[key]
	else process.env[key] = previous
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-model-defaults-"))
	workspace = join(root, "workspace")
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINE_SESSION_DATA_DIR = join(root, ".cline", "data", "sessions")
	// The ACT's central precondition: NO environment switches.
	delete process.env.CLINEMM_TASK_WORK_LEDGER
	delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
})

afterEach(() => {
	for (const sessionId of ALL_SESSIONS) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
		clearSessionExecutionPolicy(sessionId)
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINE_SESSION_DATA_DIR === undefined) delete process.env.CLINE_SESSION_DATA_DIR
	else process.env.CLINE_SESSION_DATA_DIR = envSnapshot.CLINE_SESSION_DATA_DIR
	for (const key of SWITCHES) restoreSwitch(key)
})

describe("W1 — typed resolution authority", () => {
	it("resolves MiniMax M3.1 Flash to both activation defaults with no environment", () => {
		const policy = resolveEffectiveExecutionPolicy({ providerId: MINIMAX_PROVIDER, modelId: MINIMAX_MODEL })
		expect(policy.taskWorkLedger).toEqual({ enabled: true, source: "model_configuration_default" })
		expect(policy.semanticAttestation).toEqual({ enabled: true, source: "model_configuration_default" })
		expect(policy.providerId).toBe("minimax")
		expect(policy.modelId).toBe("minimax-m3.1-flash")
	})

	it("matches the exact identity, not a display name or a model family substring", () => {
		// Full MiniMax M3 is a DIFFERENT model and must not inherit the default.
		expect(findModelExecutionDefault(MINIMAX_PROVIDER, "MiniMax-M3")).toBeNull()
		expect(
			resolveEffectiveExecutionPolicy({ providerId: MINIMAX_PROVIDER, modelId: "MiniMax-M3" }).taskWorkLedger.enabled,
		).toBe(false)
		// A different provider serving a similarly named model is not configured.
		expect(findModelExecutionDefault("openrouter", MINIMAX_MODEL)).toBeNull()
		// The display name is not an identity.
		expect(findModelExecutionDefault("MiniMax (minimax.io)", MINIMAX_MODEL)).toBeNull()
	})

	it("distinguishes absent configuration from explicit false", () => {
		// ABSENT: falls through to the model default.
		expect(resolveEffectiveExecutionPolicy({ providerId: "minimax", modelId: MINIMAX_MODEL }).taskWorkLedger).toEqual({
			enabled: true,
			source: "model_configuration_default",
		})
		// EXPLICIT FALSE: wins over the model default.
		process.env.CLINEMM_TASK_WORK_LEDGER = "0"
		expect(resolveEffectiveExecutionPolicy({ providerId: "minimax", modelId: MINIMAX_MODEL }).taskWorkLedger).toEqual({
			enabled: false,
			source: "environment",
		})
		// BLANK is absent, not false.
		process.env.CLINEMM_TASK_WORK_LEDGER = "   "
		expect(resolveEffectiveExecutionPolicy({ providerId: "minimax", modelId: MINIMAX_MODEL }).taskWorkLedger).toEqual({
			enabled: true,
			source: "model_configuration_default",
		})
	})

	it("honours an explicit model-profile preference above the model default", () => {
		const policy = resolveEffectiveExecutionPolicy({
			providerId: "minimax",
			modelId: MINIMAX_MODEL,
			profilePreference: { taskWorkLedger: false },
		})
		expect(policy.taskWorkLedger).toEqual({ enabled: false, source: "model_profile" })
		// The two settings stay independent.
		expect(policy.semanticAttestation).toEqual({ enabled: true, source: "model_configuration_default" })
	})

	it("keeps the environment override above every other level", () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "0"
		const policy = resolveEffectiveExecutionPolicy({
			providerId: "minimax",
			modelId: MINIMAX_MODEL,
			profilePreference: { taskWorkLedger: false, semanticAttestation: true },
		})
		expect(policy.taskWorkLedger).toEqual({ enabled: true, source: "environment" })
		expect(policy.semanticAttestation).toEqual({ enabled: false, source: "environment" })
	})

	it("J — fails safe on malformed or unknown configuration", () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "yes-please"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "definitely"
		const policy = resolveEffectiveExecutionPolicy({ providerId: "minimax", modelId: MINIMAX_MODEL })
		// An uninterpretable value is an EXPLICIT DISABLE, never an implicit enable.
		expect(policy.taskWorkLedger).toEqual({ enabled: false, source: "environment" })
		expect(policy.semanticAttestation).toEqual({ enabled: false, source: "environment" })

		// With the malformed switches removed, an unknown identity can only reach the
		// disabled fallback — never a model default.
		delete process.env.CLINEMM_TASK_WORK_LEDGER
		delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
		// Unknown identity shapes resolve to the disabled fallback.
		for (const identity of [
			{},
			{ providerId: null, modelId: null },
			{ providerId: "   ", modelId: "\t" },
			{ providerId: MINIMAX_PROVIDER },
			{ providerId: MINIMAX_PROVIDER, modelId: "MiniMax-M3.1-Flash\0garbage" },
		]) {
			expect(resolveEffectiveExecutionPolicy(identity).taskWorkLedger).toEqual({
				enabled: false,
				source: "disabled_default",
			})
		}
	})

	it("a settled authority is conserved; an unestablished pending decision is replaced", () => {
		const minimax = resolveEffectiveExecutionPolicy({ providerId: MINIMAX_PROVIDER, modelId: MINIMAX_MODEL })
		const incumbent = resolveEffectiveExecutionPolicy({
			providerId: UNCONFIGURED_PROVIDER,
			modelId: UNCONFIGURED_MODEL,
		})

		// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-01 (W2).
		//
		// A decision that never reached the identity boundary is NOT execution
		// authority: the next activation's own resolution replaces it, so an
		// activation cannot be outvoted by a decision that established nothing.
		expect(bindSessionExecutionPolicy(SESSION_J, minimax)).toBe(minimax)
		expect(bindSessionExecutionPolicy(SESSION_J, incumbent)).toBe(incumbent)

		// Once an ACT activation's identity boundary CONSUMES the decision, the
		// session's execution authority is established and a later rebuild can no
		// longer replace it (the status quo the pre-correction "first binding wins"
		// rule was reaching for, now scoped to established authority).
		expect(settleSessionExecutionPolicy(SESSION_J)).toBe(incumbent)
		expect(bindSessionExecutionPolicy(SESSION_J, minimax)).toBe(incumbent)
		expect(peekSessionExecutionPolicy(SESSION_J)).toBe(incumbent)
	})
})

describe("W3 — production activation witnesses", () => {
	it("A — a fresh MiniMax M3.1 Flash task attaches the ledger with authorized semantic policy", async () => {
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_A,
			objective: TASK_TEXT,
			mode: "act",
			workspaceRoots: [workspace],
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
		})

		expect(binding).not.toBeNull()
		expect(getTaskWorkLedgerBinding(SESSION_A)).toBeDefined()
		expect(existsSync(twlSnapshotPath(resolveSessionDataDir(), SESSION_A))).toBe(true)
		// Both defaults really took effect — no environment switch was set.
		expect(binding?.projection().completionPolicy).toBe("semantic_attestation_authorized")
		// The attached ledger is the authority for completion: no fail-open hold.
		const hold = await taskWorkLedgerCompletionGate(SESSION_A)
		expect(hold ?? "").not.toContain("requested_without_objective")
		expect(hold ?? "").not.toContain("no ledger is attached")
	})

	it("B — an unconfigured model keeps the incumbent behaviour", async () => {
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_B,
			objective: TASK_TEXT,
			mode: "act",
			workspaceRoots: [workspace],
			providerId: UNCONFIGURED_PROVIDER,
			modelId: UNCONFIGURED_MODEL,
		})
		expect(binding).toBeNull()
		expect(getTaskWorkLedgerBinding(SESSION_B)).toBeUndefined()
		expect(existsSync(twlSnapshotPath(resolveSessionDataDir(), SESSION_B))).toBe(false)
		expect(await taskWorkLedgerCompletionGate(SESSION_B)).toBeUndefined()
	})

	it("C — an explicit environment disable overrides the model default", async () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "0"
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_C,
			objective: TASK_TEXT,
			mode: "act",
			workspaceRoots: [workspace],
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
		})
		expect(binding).toBeNull()
		expect(existsSync(twlSnapshotPath(resolveSessionDataDir(), SESSION_C))).toBe(false)
	})

	it("D — an explicit environment enable works for an otherwise unconfigured model", async () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_D,
			objective: TASK_TEXT,
			mode: "act",
			workspaceRoots: [workspace],
			providerId: UNCONFIGURED_PROVIDER,
			modelId: UNCONFIGURED_MODEL,
		})
		expect(binding).not.toBeNull()
		// Attestation was NOT authorized, so the strict policy still applies.
		expect(binding?.projection().completionPolicy).toBe("host_verification_only")
	})

	it("E — TWL on with semantic attestation off keeps the host-verification-only policy", async () => {
		// The model default would authorize attestation; the explicit disable must win.
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "0"
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_E,
			objective: TASK_TEXT,
			mode: "act",
			workspaceRoots: [workspace],
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
		})
		expect(binding).not.toBeNull()
		expect(binding?.projection().completionPolicy).toBe("host_verification_only")
	})

	it("F — restoring an existing ledger after a model change conserves authority and policy", async () => {
		// 1. Initialize the durable ledger under the MiniMax model default.
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_F,
			objective: TASK_TEXT,
			mode: "act",
			workspaceRoots: [workspace],
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
		})
		expect(first).not.toBeNull()
		expect(first?.projection().completionPolicy).toBe("semantic_attestation_authorized")
		disposeTaskWorkLedgerBinding(SESSION_F)

		// 2. The user switches to a model with NO execution defaults while the
		//    environment stays unset. The durable ledger is still this session's
		//    engineering authority.
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_F,
			objective: TASK_TEXT,
			mode: "act",
			workspaceRoots: [workspace],
			providerId: UNCONFIGURED_PROVIDER,
			modelId: UNCONFIGURED_MODEL,
		})
		expect(restored).not.toBeNull()
		expect(restored?.restored).toBe(true)
		// The PERSISTED completion policy wins over the new model's policy.
		expect(restored?.projection().completionPolicy).toBe("semantic_attestation_authorized")
	})

	it("I — two sessions on different model defaults do not interfere", async () => {
		const minimax = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_I_MINIMAX,
			objective: TASK_TEXT,
			mode: "act",
			workspaceRoots: [workspace],
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
		})
		const other = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_I_OTHER,
			objective: TASK_TEXT,
			mode: "act",
			workspaceRoots: [workspace],
			providerId: UNCONFIGURED_PROVIDER,
			modelId: UNCONFIGURED_MODEL,
		})
		expect(minimax).not.toBeNull()
		expect(other).toBeNull()
		// No process-wide state was mutated to achieve the per-model activation.
		expect(process.env.CLINEMM_TASK_WORK_LEDGER).toBeUndefined()
		expect(process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION).toBeUndefined()
		// The unconfigured session is untouched by the MiniMax default.
		expect(await taskWorkLedgerCompletionGate(SESSION_I_OTHER)).toBeUndefined()
	})

	it("K — the assigned objective reaches the request instruction without an inference call", async () => {
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_K,
			objective: TASK_TEXT,
			mode: "act",
			workspaceRoots: [workspace],
			providerId: MINIMAX_PROVIDER,
			modelId: MINIMAX_MODEL,
		})
		expect(binding).not.toBeNull()
		if (!binding) return

		// Select the root obligation through the REAL model-callable tool.
		const tool = createTaskWorkLedgerTool(binding)
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const result = (await (tool as any).execute({
			operation: "select",
			itemId: "root",
			expectedRevision: 1,
		})) as Array<Record<string, unknown>>
		expect(result.length).toBeGreaterThan(0)
		// The selection must be COMMITTED, not refused.
		expect(JSON.stringify(result)).not.toContain("refused")

		// The instruction is rendered from COMMITTED state — no model call involved.
		const instruction = taskWorkLedgerActiveObjectiveInstruction(SESSION_K)
		expect(instruction).not.toBeNull()

		// The production composition appends it to the outgoing request.
		const baseHooks: AgentRuntimeHooks = {}
		const composed = composeTaskWorkLedgerBeforeModel(baseHooks)
		expect(composed.beforeModel).toBeTypeOf("function")
		const request = { messages: [{ role: "user" as const, content: "continue" }] }
		const out = await composed.beforeModel?.({
			snapshot: { sessionId: SESSION_K },
			request,
			// biome-ignore lint/suspicious/noExplicitAny: the hook only reads snapshot/request
		} as any)
		const messages = out?.messages ?? []
		expect(messages.length).toBeGreaterThan(request.messages.length)
		const appended = JSON.stringify(messages.slice(request.messages.length))
		expect(appended).toContain("TWL ACTIVE OBJECTIVE")
		expect(appended).toContain("Active item: root")
		// The appended message is marked as the ledger's active-objective injection.
		expect(appended).toContain("taskWorkLedgerActiveObjective")
		// Exactly ONE message is appended: nothing is planned or inferred here.
		expect(messages.length - request.messages.length).toBe(1)
	})
})
