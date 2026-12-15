/**
 * ACT-CLINEMM-DEV-02C-03 (W4) — THE ORDINARY PRODUCT COMPLETION JOURNEY.
 *
 * WHAT THIS SUITE ESTABLISHES (one target product session)
 * -------------------------------------------------------
 *   1. TARGET_COMMITTED_EXECUTABLE_OBLIGATIONS = 2  (repository-hygiene AND
 *      extension-typecheck, committed by the real session-creation boundary);
 *   2. TWO genuinely bound, DISTINCT receipts from the real
 *      `CommandJobManager` (the canonical typecheck composition included);
 *   3. TWO currently applicable ELM `verified` settlements;
 *   4. INDEPENDENT TASK-LEVEL QUALIFICATION: the incumbent completion gate
 *      (`taskWorkLedgerCompletionGate`) executes the host-authorized LOCAL
 *      check contract through the real local producer and consumes the genuine
 *      receipt through the same kernel transition — it is NOT discharged by the
 *      two individual settlements;
 *   5. THE ACTUAL ELM COMPLETION EFFECT: `authorize_parent_completion`, with
 *      `MANDATORY_OUTSTANDING = 0`.
 *
 * THE INTEGRATION GAP THIS SUITE DISCRIMINATES (measured at entry): the
 * production composition resolves the PLURAL obligation set from the operator's
 * capability selection through `readLocalQualificationCapabilitySelection`, but
 * the TASK-LEVEL contract composition read the SINGULAR override, which
 * recognises ONLY `repository-hygiene`. A lawful
 * `CLINEMM_TWL_LOCAL_QUALIFICATION=repository-hygiene,extension-typecheck`
 * selection was therefore classified as an explicit OPT-OUT: the session
 * committed two mandatory executable obligations and NO task-level requirement
 * or contract at all, so task qualification could never be satisfied.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Only `ClineCore.create`,
 * `StateManager`, `getDistinctId` and the incumbent `@/hosts/host-provider`
 * external-UI adapter are substituted — the same substitutions the incumbent
 * host suites use. No receipt, no settlement and no qualification evidence is
 * injected.
 *
 * QUALIFIED OPERATING MODE: `CLINEMM_EXPERIMENTAL_SANDBOX=off` (the incumbent
 * documented break-glass opt-out). This environment denies a nested
 * `sandbox_apply`, so containment cannot initialize; execution stays REAL and
 * this suite does NOT claim sandbox-enabled containment qualification.
 */

import { execFileSync } from "node:child_process"
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { ClineCoreStartInput } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

const clineCore = vi.hoisted(() => {
	const state: { prepare?: () => Promise<{ applyToStartSessionInput: (input: unknown) => Promise<unknown> }> } = {}
	const fakeInner = {
		runtimeAddress: undefined,
		subscribe: () => () => {},
		start: async (input: { config: { sessionId: string } }) => ({ sessionId: input.config.sessionId }),
		stop: async () => undefined,
		dispose: async () => undefined,
		send: async () => undefined,
		updateSessionModel: async () => undefined,
		getAccumulatedUsage: async () => ({ usage: {} }),
		abort: async () => undefined,
		captureHostOwnershipFacts: () => null,
		get: () => undefined,
	}
	return {
		state,
		create: (options: { prepare?: () => Promise<never> }) => {
			if (options.prepare) state.prepare = options.prepare as never
			return Promise.resolve(fakeInner)
		},
		latestPrepare: () => state.prepare,
	}
})

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, ClineCore: { create: clineCore.create } }
})

vi.mock("@/services/logging/distinctId", () => ({ getDistinctId: () => "distinct-id" }))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalStateKey: () => undefined, getGlobalSettingsKey: () => "act" }),
	},
}))

/** THE REPOSITORY SUBJECT — derived from this module, never an absolute path. */
export const REPOSITORY_ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], {
	cwd: resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.."),
	encoding: "utf8",
}).trim()

let adapterPaths: readonly string[] = [REPOSITORY_ROOT]

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => true,
		workspace: { getWorkspacePaths: async () => ({ paths: [...adapterPaths] }) },
	},
}))

import {
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { VscodeSessionHost } from "../vscode-session-host"

const HYGIENE_ID = "repository-hygiene"
const TYPECHECK_ID = "extension-typecheck"

const ENV_KEYS = [
	"HOME",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_TWL_EXECUTABLE_QUALIFICATION",
	"CLINEMM_TWL_LOCAL_QUALIFICATION",
	"CLINEMM_RUNTIME_PROFILE",
	"CLINEMM_EXPERIMENTAL_SANDBOX",
] as const

const envSnapshot: Record<string, string | undefined> = {}
let isolatedStateRoot = ""
let isolatedToolchainDir = ""
const ownedSessionIds: string[] = []

/**
 * The canonical `apps/vscode` dispatch runs `bunx tsc ...`. On this host the
 * operator's `<bun>/bin/bunx` shim exists but is NOT executable, so the
 * canonical dispatch would exit 126. Operator-owned HOME is never modified: the
 * harness supplies a TEST-OWNED, disposable shim on PATH instead, which changes
 * no authorization (executable, argv, cwd, deadline, subject and oracle all
 * stay exactly as the host catalog declares).
 */
function installTrustedToolchainShim(): void {
	const bunExecutable = process.execPath
	isolatedToolchainDir = mkdtempSync(join(isolatedStateRoot, "toolchain-"))
	const shim = join(isolatedToolchainDir, "bunx")
	writeFileSync(shim, `#!/usr/bin/env bash\nexec "${bunExecutable}" x "$@"\n`, { mode: 0o755 })
	chmodSync(shim, 0o755)
	process.env.PATH = `${isolatedToolchainDir}:${process.env.PATH ?? ""}`
}

/** Install the REAL `VscodeSessionHost.create` start-input seam. */
async function installProductSeam(): Promise<StartSeam> {
	clineCore.state.prepare = undefined
	await VscodeSessionHost.create({
		// biome-ignore lint/suspicious/noExplicitAny: minimal MCP hub surface for the tool builder
		mcpHub: { getServers: () => [] } as any,
		// biome-ignore lint/suspicious/noExplicitAny: the SDK boundary is stubbed above
		telemetry: {} as any,
	})
	const prepare = clineCore.latestPrepare()
	if (!prepare) throw new Error("VscodeSessionHost.create did not install the start-input seam")
	const bootstrap = await prepare()
	return bootstrap.applyToStartSessionInput as StartSeam
}

/** One ordinary product activation on its own session identity. */
async function activate(seam: StartSeam, sessionId: string): Promise<ClineCoreStartInput> {
	ownedSessionIds.push(sessionId)
	return (await seam({
		prompt: "Establish and settle the mandatory executable engineering obligations of this subject.",
		config: { sessionId, cwd: REPOSITORY_ROOT, providerId: "anthropic", modelId: "claude-sonnet-4-6" },
	} as unknown as ClineCoreStartInput)) as ClineCoreStartInput
}

/** The model-facing ledger surface the runtime hands the model. */
function ledgerTool(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error(`no durable ledger for session ${sessionId}`)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const tool = createTaskWorkLedgerTool(binding) as any
	return {
		binding,
		call: async (input: Record<string, unknown>): Promise<Record<string, unknown>> => {
			const output = (await tool.execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

function verificationOf(result: Record<string, unknown>): { verdict?: string; receiptId?: string; cause?: string } {
	return (result.verification ?? {}) as { verdict?: string; receiptId?: string; cause?: string }
}

function itemState(sessionId: string, itemId: string): string | undefined {
	return getTaskWorkLedgerBinding(sessionId)
		?.coordinator.model()
		.items.find((item) => item.itemId === itemId)?.state
}

beforeEach(async () => {
	isolatedStateRoot = mkdtempSync(join(tmpdir(), "dev02c03-ordinary-completion-"))
	mkdirSync(isolatedStateRoot, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]

	process.env.HOME = isolatedStateRoot
	process.env.CLINE_DIR = join(isolatedStateRoot, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	// QUALIFIED OPERATING MODE — see the file header.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	adapterPaths = [REPOSITORY_ROOT]
	installTrustedToolchainShim()
})

afterEach(async () => {
	for (const sessionId of ownedSessionIds) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that failed closed must not mask the assertion.
		}
	}
	ownedSessionIds.length = 0
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	if (isolatedStateRoot.length > 0) rmSync(isolatedStateRoot, { recursive: true, force: true })
})

describe("DEV-02C-03 — ordinary product completion", () => {
	/**
	 * THE LOAD-BEARING W4 JOURNEY. Strict everywhere: `unavailable` is never an
	 * admitted outcome, and the task-level qualification is driven through the
	 * INCUMBENT completion gate rather than inferred from the settlements.
	 */
	it("reaches the ELM completion effect through two verified obligations and independent task qualification", async () => {
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${HYGIENE_ID},${TYPECHECK_ID}`
		const seam = await installProductSeam()
		const sessionId = "dev02c03-target-session"
		await activate(seam, sessionId)

		// --- 1. TWO COMMITTED EXECUTABLE OBLIGATIONS + the task requirement ----
		const model = getTaskWorkLedgerBinding(sessionId)?.coordinator.model()
		const committed = (model?.items ?? [])
			.filter((item) => item.assuranceRequirement === "executable_verification")
			.map((item) => item.itemId)
			.sort()
		expect(committed).toEqual([TYPECHECK_ID, HYGIENE_ID].sort())
		// The TASK-LEVEL requirement must be COMMITTED for this session. It is the
		// measured integration gap: with a lawful capability SET selected, the
		// predecessor composition committed the two obligations and NO task-level
		// requirement at all.
		expect(model?.qualificationRequirement).toBe("executable_qualification_required")

		const { call, binding } = ledgerTool(sessionId)

		// --- 2. TWO GENUINE, DISTINCT, BOUND RECEIPTS -------------------------
		const hygieneRequest = await call({
			operation: "request_verification",
			itemId: HYGIENE_ID,
			expectedRevision: (await call({ operation: "inspect" })).revision,
		})
		const hygiene = verificationOf(hygieneRequest)
		expect(hygieneRequest.ok).toBe(true)
		expect(hygiene.verdict).toBe("verified")
		expect(hygiene.cause).toBe("executed_check")
		expect((hygiene.receiptId ?? "").length).toBeGreaterThan(0)
		expect(itemState(sessionId, HYGIENE_ID)).toBe("verified")
		// The second obligation is untouched by the first request.
		expect(itemState(sessionId, TYPECHECK_ID)).not.toBe("verified")

		const typecheckRequest = await call({
			operation: "request_verification",
			itemId: TYPECHECK_ID,
			expectedRevision: (await call({ operation: "inspect" })).revision,
		})
		const typecheck = verificationOf(typecheckRequest)
		console.log(`DEV02C03_TYPECHECK_DIAG ${JSON.stringify(typecheckRequest.verification ?? typecheckRequest)}`)
		expect(typecheckRequest.ok).toBe(true)
		expect(typecheck.verdict).toBe("verified")
		expect(typecheck.cause).toBe("executed_check")
		expect((typecheck.receiptId ?? "").length).toBeGreaterThan(0)
		expect(itemState(sessionId, TYPECHECK_ID)).toBe("verified")
		expect(typecheck.receiptId).not.toBe(hygiene.receiptId)

		// --- 3. INDEPENDENT TASK-LEVEL QUALIFICATION --------------------------
		// The INCUMBENT completion gate executes the host-authorized LOCAL check
		// contract through the real local producer and consumes the genuine
		// receipt through the same kernel transition.
		const firstHold = await taskWorkLedgerCompletionGate(sessionId)
		// THE TASK-LEVEL QUALIFICATION IS ESTABLISHED BY THAT PATH — independently
		// of the two individual settlements, which are NOT its discharge.
		const qualified = getTaskWorkLedgerBinding(sessionId)?.coordinator.model() as
			| { qualificationAuthority?: { outcome?: string } | null }
			| undefined
		expect(qualified?.qualificationAuthority?.outcome).toBe("pass")
		// The gate still holds, because the SEMANTIC root remains outstanding.
		expect(firstHold).toBeDefined()

		// --- 4. THE SEMANTIC WORK SETTLED THROUGH THE INCUMBENT AUTHORITY -----
		// The evidence references are the TERMINAL COMMAND OBSERVATIONS the host
		// itself holds for the two executed predicates (RER-01 form). The receipt
		// identity embeds the job id, so the mapping is the receipt's own.
		const jobRef = (receiptId?: string): string =>
			`command-job:${String(receiptId ?? "").replace(/^executable-evidence:/, "")}`
		const attestation = await call({
			operation: "attest_completion",
			itemId: "root",
			expectedRevision: (await call({ operation: "inspect" })).revision,
			account:
				"Both mandatory executable obligations were settled by genuine host-observed executions, and the task-level qualification was established independently through the incumbent local check contract.",
			evidenceRefs: [jobRef(hygiene.receiptId), jobRef(typecheck.receiptId)],
		})
		console.log(`DEV02C03_ATTEST ${JSON.stringify(attestation).slice(0, 400)}`)
		expect(attestation.ok).toBe(true)
		const released = await taskWorkLedgerCompletionGate(sessionId)
		expect(released).toBeUndefined()

		// --- 4. THE ACTUAL ELM COMPLETION EFFECT -------------------------------
		const outcome = await binding.coordinator.evaluateCompletion()
		const projection = binding.projection()
		const effectKind = outcome.kind === "committed" ? outcome.effect.kind : outcome.kind
		console.log(
			`DEV02C03_COMPLETION ${JSON.stringify({
				SESSION_ID: sessionId,
				OUTCOME_KIND: outcome.kind,
				EFFECT_KIND: effectKind,
				VERIFIED_COUNT: projection.verifiedCount,
				MANDATORY_OUTSTANDING: projection.mandatoryOutstanding,
				HYGIENE_RECEIPT: hygiene.receiptId,
				TYPECHECK_RECEIPT: typecheck.receiptId,
			})}`,
		)
		expect(projection.mandatoryOutstanding).toHaveLength(0)
		expect(projection.verifiedCount).toBe(2)
		// NO HOLD AND NO REFUSAL: the kernel COMMITTED a transition...
		expect(outcome.kind).toBe("committed")
		// ... and the effect it committed IS the completion authorization.
		if (outcome.kind !== "committed") throw new Error(`the kernel did not commit a completion transition: ${outcome.kind}`)
		expect(outcome.effect.kind).toBe("authorize_parent_completion")
	}, 1_800_000)
})
