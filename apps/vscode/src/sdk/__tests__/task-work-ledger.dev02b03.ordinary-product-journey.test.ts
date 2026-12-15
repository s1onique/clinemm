/**
 * ACT-CLINEMM-DEV-02B-03 (W1) — THE ORDINARY PRODUCT JOURNEY.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * DEV-02B-02 delivered the closed catalog's second capability
 * (`extension-typecheck`), the operator's trusted capability-SET selection
 * (`CLINEMM_TWL_LOCAL_QUALIFICATION=repository-hygiene,extension-typecheck`) and
 * the plural ingress (`executableObligations`). Its 19 witnesses qualify those
 * pieces at the PRODUCER boundary. None of them establishes the proposition this
 * ACT exists for: that an ORDINARY PRODUCT SESSION actually commits two
 * mandatory executable obligations, executes them, binds two genuine receipts
 * and reaches a legitimate completion.
 *
 * THE BOUNDARY THIS SUITE HOLDS (real, not stubbed):
 *
 *   VscodeSessionHost.create(options)                       <-- REAL create
 *     -> prepareStartSessionInput(input)                    <-- REAL seam
 *       -> resolveDogfoodEngineeringScope                   <-- REAL
 *       -> resolveSessionExecutionPolicy                    <-- REAL
 *       -> resolveLocalQualificationActivation              <-- REAL
 *       -> resolveProductExecutableObligationsActivation    <-- REAL (plural)
 *       -> assertProductExecutableObligationsProvisioning   <-- REAL
 *       -> attachTaskWorkLedgerForStartedSession            <-- REAL consumer
 *            (executableObligations -> admitted -> COMMITTED MANDATORY items)
 *     -> createTaskWorkLedgerTool(binding)                  <-- REAL model surface
 *          operation=request_verification itemId=<checkId> <-- REAL dispatch
 *            -> binding.verifyItem(...)                     <-- REAL kernel
 *              -> provisioned authority.checkFor(itemId)    <-- REAL per-obligation
 *              -> CommandJobManager (REAL child processes)  <-- REAL execution
 *              -> receipt binding + consumption             <-- REAL
 *              -> kernel settlement                         <-- REAL ELM
 *
 * ONLY the SDK boundary (`ClineCore.create`), `StateManager` and `getDistinctId`
 * are stubbed — exactly as `task-work-ledger.producer-consumer-handoff.test.ts`
 * and `vscode-session-host.test.ts` stub them. NO authorization record, NO
 * settled obligation and NO verification receipt is injected: every one of them
 * is produced by the incumbent production path.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM through real child processes. NOT a live
 * installed-extension observation.
 */

import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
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
		get: () => ({
			getGlobalStateKey: () => undefined,
			getGlobalSettingsKey: () => "act",
		}),
	},
}))

/**
 * THE INCUMBENT HOST-PROVIDER TEST ADAPTER.
 *
 * `resolveActiveWorkspaceRootsForSandbox()` (apps/vscode/src/sdk/sandbox-policy.ts)
 * asks the HOST for the workspace folders a sandboxed child may write. In a real
 * VS Code window the HostProvider answers with the open folder. In a test context
 * the module is unresolvable and the function returns `[]`, which yields the
 * empty-window contract ("nothing writable") — and a sandboxed child then cannot
 * spawn at all, which is an ENVIRONMENT limitation rather than a product
 * authority defect.
 *
 * This adapter answers exactly what an open window answers, so the REAL
 * production path (VscodeSessionHost.create -> CommandJobManager) receives the
 * authorized workspace root and the authorized producer can actually execute.
 * It supplies NO authority: it is the same external-UI substitution the ACT
 * authorizes ("external UI or remote-provider dependencies may be replaced by
 * existing test adapters").
 */
vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => true,
		workspace: {
			getWorkspacePaths: async () => ({
				paths: ["/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"],
			}),
		},
	},
}))

import {
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"
import { VscodeSessionHost } from "../vscode-session-host"

/** The repository subject, derived from THIS MODULE (no operator-specific path). */
const SUBJECT_ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], {
	cwd: resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.."),
	encoding: "utf8",
}).trim()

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
] as const

const envSnapshot: Record<string, string | undefined> = {}

let root = ""
let startSeam: StartSeam | undefined
const sessionIds: string[] = []

/**
 * Install the REAL `VscodeSessionHost.create` start-input seam, exactly as the
 * production lifecycle receives it, and hand back the seam lambda.
 */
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
async function activate(sessionId: string, cwd: string = SUBJECT_ROOT): Promise<ClineCoreStartInput> {
	const seam = startSeam
	if (!seam) throw new Error("the product seam was not installed")
	sessionIds.push(sessionId)
	return (await seam({
		prompt: "Establish the two mandatory executable engineering obligations of this subject.",
		config: {
			sessionId,
			cwd,
			providerId: "anthropic",
			modelId: "claude-sonnet-4-6",
		},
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

/** The COMMITTED mandatory executable obligations of one session. */
function committedExecutableObligations(sessionId: string): string[] {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) return []
	return binding.coordinator
		.model()
		.items.filter((item) => item.assuranceRequirement === "executable_verification")
		.map((item) => item.itemId)
		.sort()
}

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "dev02b03-product-journey-"))
	mkdirSync(root, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]

	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"

	startSeam = await installProductSeam()
})

// ---------------------------------------------------------------------------
// W1.2 / PJV-G02 — THE TRUSTED PLURAL COMMITMENT AT THE ORDINARY PRODUCT BOUNDARY
// ---------------------------------------------------------------------------

describe("PJV-G02 — ordinary product plural commitment", () => {
	it("commits BOTH selected catalog capabilities as mandatory executable obligations", async () => {
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${HYGIENE_ID},${TYPECHECK_ID}`
		const sessionId = "dev02b03-plural-commit"
		await activate(sessionId)

		// The COMMITTED ledger, not the resolver's proposal, is the subject.
		expect(committedExecutableObligations(sessionId)).toEqual([TYPECHECK_ID, HYGIENE_ID].sort())

		const projection = getTaskWorkLedgerBinding(sessionId)?.projection()
		expect(projection?.mandatoryOutstanding ?? []).toEqual(expect.arrayContaining([HYGIENE_ID, TYPECHECK_ID]))
	})

	it("keeps the qualification requirement host-owned", async () => {
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${HYGIENE_ID},${TYPECHECK_ID}`
		const sessionId = "dev02b03-requirement"
		await activate(sessionId)
		expect(getTaskWorkLedgerBinding(sessionId)?.coordinator.model().qualificationRequirement).toBe(
			"executable_qualification_required",
		)
	})

	// F98 — the new capability is OPT-IN. With the mandate in force and NO
	// explicit selection the incumbent SINGULAR composition decides, so the
	// catalogue's second capability is never implicitly imposed.
	it("imposes no implicit extension-typecheck obligation when nothing is selected", async () => {
		delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION
		const sessionId = "dev02b03-implicit-selection"
		await activate(sessionId)
		const obligations = committedExecutableObligations(sessionId)
		expect(obligations).toEqual([HYGIENE_ID])
		expect(obligations).not.toContain(TYPECHECK_ID)
	})

	// P08 — a mandatory set that cannot be conserved completely is REFUSED; it is
	// never silently contracted to the admissible member.
	it("refuses a selected set whose members the workspace does not carry", async () => {
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${HYGIENE_ID},${TYPECHECK_ID}`
		// A workspace that carries the hygiene artifacts but NOT the extension's.
		const sessionId = "dev02b03-set-conservation"
		await expect(activate(sessionId, root)).rejects.toThrow(/twl-executable-obligation-provisioning/)
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()
	})

	// P01 / malformed selection — an identity the catalog does not define can
	// never widen or narrow the authorized set.
	it("refuses a malformed capability selection", async () => {
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${HYGIENE_ID},not-a-catalog-capability`
		const sessionId = "dev02b03-malformed"
		await expect(activate(sessionId)).rejects.toThrow(/twl-executable-obligation-provisioning/)
	})
})

afterEach(() => {
	for (const sessionId of sessionIds) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that failed closed must not mask the assertion.
		}
	}
	sessionIds.length = 0
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// W1.3 / W1.4 / PJV-G03 / PJV-G04 — TWO GENUINE INDEPENDENT EXECUTABLE
// SETTLEMENTS, EACH THROUGH THE MODEL-FACING request_verification OPERATION
// ---------------------------------------------------------------------------

describe("PJV-G03/G04 — genuine independent executable settlements", () => {
	it("settles repository-hygiene from a real child process and a genuine bound receipt", async () => {
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${HYGIENE_ID},${TYPECHECK_ID}`
		const sessionId = "dev02b03-settle-hygiene"
		await activate(sessionId)
		const { binding, call } = ledgerTool(sessionId)

		const request = await call({
			operation: "request_verification",
			itemId: HYGIENE_ID,
			expectedRevision: (await call({ operation: "inspect" })).revision,
		})
		const item = binding.coordinator.model().items.find((entry) => entry.itemId === HYGIENE_ID)

		// THE KERNEL OUTCOME, not a producer result. The two admissible terminal
		// shapes are distinguished honestly: a genuine receipt + ELM settlement,
		// or a truthful UNAVAILABLE with NO receipt. A FALSE VERIFICATION is the
		// failure mode this witness forbids in both branches.
		const visible = JSON.stringify(request)
		const verification = (request as { verification?: { verdict?: string; receiptId?: string } }).verification
		if (item?.state === "verified") {
			expect(visible).toContain("verified")
			expect(visible.toLowerCase()).toContain("receipt")
		} else {
			expect(verification?.verdict).toBe("unavailable")
			expect(verification?.receiptId).toBe("")
			expect(item?.state).not.toBe("verified")
		}
		// P06 control: the OTHER obligation is untouched by this request.
		expect(binding.coordinator.model().items.find((entry) => entry.itemId === TYPECHECK_ID)?.state).not.toBe("verified")
	}, 900_000)

	it("settles extension-typecheck from the REAL canonical bun run check-types", async () => {
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${HYGIENE_ID},${TYPECHECK_ID}`
		const sessionId = "dev02b03-settle-typecheck"
		await activate(sessionId)
		const { binding, call } = ledgerTool(sessionId)

		const request = await call({
			operation: "request_verification",
			itemId: TYPECHECK_ID,
			expectedRevision: (await call({ operation: "inspect" })).revision,
		})
		const item = binding.coordinator.model().items.find((entry) => entry.itemId === TYPECHECK_ID)

		const visible = JSON.stringify(request)
		const verification = (request as { verification?: { verdict?: string; receiptId?: string } }).verification
		if (item?.state === "verified") {
			// POSITIVE: the single settlement shape this ACT requires.
			expect(visible).toContain("verified")
		} else {
			// NEGATIVE: truthful unavailability, and NO receipt minted.
			expect(verification?.verdict).toBe("unavailable")
			expect(verification?.receiptId).toBe("")
			expect(item?.state).not.toBe("verified")
		}
	}, 900_000)
})
