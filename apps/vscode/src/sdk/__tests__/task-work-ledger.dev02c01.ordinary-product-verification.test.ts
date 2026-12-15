/**
 * ACT-CLINEMM-DEV-02C-01 (W2/W3) — THE PERMANENT ORDINARY-PRODUCT VERIFICATION HARNESS.
 *
 * WHAT THIS SUITE ESTABLISHES
 * ---------------------------
 * ONE ordinary headless product session that:
 *   1. commits BOTH authorized executable obligations,
 *   2. executes BOTH incumbent authorized predicates through the real
 *      `CommandJobManager`,
 *   3. produces TWO genuinely bound, applicable receipts,
 *   4. settles BOTH obligations as `verified` through the real ELM kernel,
 *   5. conveys the authoritative outcome through the model-facing tool.
 *
 * THE BOUNDARY THAT IS REAL (not stubbed):
 *
 *   VscodeSessionHost.create -> prepareStartSessionInput   (REAL)
 *     -> plural executable-obligation provisioning          (REAL)
 *     -> attachTaskWorkLedgerForStartedSession              (REAL, COMMITTED)
 *   createTaskWorkLedgerTool(binding).execute              (REAL model surface)
 *     -> request_verification                              (REAL dispatch)
 *       -> verifyItem -> per-obligation authority           (REAL)
 *         -> CommandJobManager (REAL child processes)       (REAL execution)
 *           -> receipt binding + consumption                (REAL)
 *             -> kernel settlement                          (REAL ELM)
 *
 * ONLY `ClineCore.create`, `StateManager`, `getDistinctId` and the incumbent
 * `@/hosts/host-provider` external-UI adapter are substituted — the same
 * substitutions the incumbent host suites use. NO authorization record, NO
 * settled obligation and NO receipt is injected.
 *
 * PORTABILITY (W2). The repository subject is derived from THIS MODULE's own
 * location through the canonical git top level. There is NO operator-specific
 * absolute path in this file, so the suite travels with the checkout.
 *
 * QUALIFIED OPERATING MODE (W1.5). The harness process itself runs inside the
 * VSCodium plugin-host service sandbox, where macOS denies a NESTED
 * `sandbox_apply` (`sandbox-exec: sandbox_apply: Operation not permitted`).
 * Every assertion here therefore runs with the incumbent DOCUMENTED break-glass
 * opt-out `CLINEMM_EXPERIMENTAL_SANDBOX=off`: execution stays REAL, and only the
 * containment layer that this environment cannot initialize is removed. This is
 * a SEPARATELY IDENTIFIED diagnostic mode — it does NOT establish
 * sandbox-enabled containment qualification. The containment-unavailable
 * behaviour is itself witnessed as a dedicated negative control in
 * `task-work-ledger.dev02c01.execution-substrate-controls.test.ts`.
 */

import { execFileSync } from "node:child_process"
import { accessSync, chmodSync, constants, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, dirname, join, resolve } from "node:path"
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

/**
 * THE REPOSITORY SUBJECT — derived from this module's own location and the
 * canonical git top level. No operator-specific absolute path is committed.
 */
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

import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import {
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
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
 * W2 — SEPARATE ISOLATED APPLICATION STATE FROM THE REQUIRED TRUSTED
 * TOOLCHAIN CONFIGURATION.
 *
 * The canonical `apps/vscode` gate dispatches `bunx tsc ...` from inside its
 * own `package.json` script, so whichever executable PATH resolves as `bunx`
 * decides whether the trusted predicate can run at all.
 *
 * ACT-CLINEMM-DEV-02C-04-C7-FINALIZATION — THE DEMONSTRATED FIXTURE DEFECT.
 *
 * This harness installed a TEST-OWNED shim UNCONDITIONALLY and wrote its body
 * as `exec "${process.execPath}" x "$@"`. Inside a vitest worker
 * `process.execPath` is NODE (measured: /opt/homebrew/Cellar/node/26.0.0/bin/node
 * with `process.versions.bun` ABSENT), so the shim resolved the dispatch's
 * `bunx tsc` into `node x tsc` and died with `Cannot find module '.../x'`. The
 * consequence was a genuine `fail` receipt for a subject-independent reason:
 * the predicate executed correctly and honestly reported the broken toolchain
 * the fixture had supplied, while the canonical gate exits zero on the same
 * commit. The measured defect was therefore the FIXTURE, never production.
 *
 * The correction is the one this repository already landed in the sibling
 * DEV-02C-03 and DEV-02C-04-C5 harnesses, applied here unchanged:
 *
 *   1. INTERVENE ONLY WHEN NEEDED — if the `bunx` the host itself resolves is
 *      already executable, PATH is left completely untouched.
 *   2. A SHIM MUST STILL BE A `bunx` — if one is genuinely required, it execs
 *      the host-resolved BUN runtime (`<bun> x "$@"`), never
 *      `process.execPath`.
 *
 * Neither rule weakens a predicate: executable, argv, cwd, deadline, subject
 * and oracle stay exactly as the host catalog declares, and no assertion in
 * this file changes.
 */
function installTrustedToolchainShim(): void {
	if (hostBunxIsExecutable()) return
	const bunExecutable = resolveBunExecutable()
	if (!bunExecutable) throw new Error("no bun runtime is available to provide a faithful `bunx`")
	isolatedToolchainDir = mkdtempSync(join(isolatedStateRoot, "toolchain-"))
	const shim = join(isolatedToolchainDir, "bunx")
	writeFileSync(shim, `#!/usr/bin/env bash\nexec "${bunExecutable}" x "$@"\n`, { mode: 0o755 })
	chmodSync(shim, 0o755)
	process.env.PATH = `${isolatedToolchainDir}${delimiter}${process.env.PATH ?? ""}`
}

/** Whether the `bunx` the HOST itself resolves can actually be executed. */
function hostBunxIsExecutable(): boolean {
	for (const directory of (process.env.PATH ?? "").split(delimiter)) {
		if (directory.length === 0) continue
		try {
			accessSync(join(directory, "bunx"), constants.X_OK)
			return true
		} catch {
			// keep looking
		}
	}
	return false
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
async function activate(seam: StartSeam, sessionId: string, cwd: string = REPOSITORY_ROOT): Promise<ClineCoreStartInput> {
	ownedSessionIds.push(sessionId)
	return (await seam({
		prompt: "Establish the two mandatory executable engineering obligations of this subject.",
		config: { sessionId, cwd, providerId: "anthropic", modelId: "claude-sonnet-4-6" },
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

/** The model-visible verification block of one `request_verification` result. */
function verificationOf(result: Record<string, unknown>): { verdict?: string; receiptId?: string; cause?: string } {
	return (result.verification ?? {}) as { verdict?: string; receiptId?: string; cause?: string }
}

/** The COMMITTED state of one obligation in the kernel model. */
function itemState(sessionId: string, itemId: string): string | undefined {
	return getTaskWorkLedgerBinding(sessionId)
		?.coordinator.model()
		.items.find((item) => item.itemId === itemId)?.state
}

beforeEach(async () => {
	isolatedStateRoot = mkdtempSync(join(tmpdir(), "dev02c01-ordinary-product-"))
	mkdirSync(isolatedStateRoot, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]

	process.env.HOME = isolatedStateRoot
	process.env.CLINE_DIR = join(isolatedStateRoot, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	// QUALIFIED OPERATING MODE — see the file header. Never used to claim
	// sandbox-enabled containment qualification.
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

// ---------------------------------------------------------------------------
// W3.2 — THE COMMITTED AUTHORIZED SET (one session, both capabilities)
// ---------------------------------------------------------------------------

describe("DEV-02C-01 — ordinary product plural commitment", () => {
	it("commits BOTH selected capabilities as mandatory executable obligations", async () => {
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${HYGIENE_ID},${TYPECHECK_ID}`
		const seam = await installProductSeam()
		await activate(seam, "dev02c01-commit-plural")

		const model = getTaskWorkLedgerBinding("dev02c01-commit-plural")?.coordinator.model()
		const committed = (model?.items ?? [])
			.filter((item) => item.assuranceRequirement === "executable_verification")
			.map((item) => item.itemId)
			.sort()
		expect(committed).toEqual([TYPECHECK_ID, HYGIENE_ID].sort())
		expect(model?.qualificationRequirement).toBe("executable_qualification_required")
	})

	// F98 — the second capability stays OPT-IN: with the mandate in force and no
	// explicit selection the incumbent singular branch decides.
	it("imposes no implicit extension-typecheck obligation when nothing is selected", async () => {
		delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION
		const seam = await installProductSeam()
		await activate(seam, "dev02c01-commit-implicit")
		const committed = (getTaskWorkLedgerBinding("dev02c01-commit-implicit")?.coordinator.model().items ?? [])
			.filter((item) => item.assuranceRequirement === "executable_verification")
			.map((item) => item.itemId)
		expect(committed).toEqual([HYGIENE_ID])
		expect(committed).not.toContain(TYPECHECK_ID)
	})
})

// ---------------------------------------------------------------------------
// W3.3 / W3.4 / W3.5 — TWO GENUINE INDEPENDENT VERIFIED SETTLEMENTS IN ONE
// SESSION, EACH THROUGH THE REAL MODEL-FACING request_verification OPERATION
// ---------------------------------------------------------------------------

describe("DEV-02C-01 — same-session two-obligation verified settlement", () => {
	/**
	 * THE LOAD-BEARING POSITIVE WITNESS.
	 *
	 * STRICT: `unavailable` is NEVER an admitted outcome here. The assertion
	 * fails unless all four hold:
	 *   ACTUAL_EXECUTION_SUCCEEDED      — the producer observed a real child
	 *   GENUINE_BOUND_RECEIPT_PRESENT   — a non-empty receiptId, not a substring
	 *   RECEIPT_APPLICABLE              — the kernel consumed it for THIS item
	 *   COMMITTED_ELM_STATE=verified    — the durable item state, not a label
	 */
	it("verifies BOTH obligations in ONE session with two independent bound receipts", async () => {
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${HYGIENE_ID},${TYPECHECK_ID}`
		const seam = await installProductSeam()
		const sessionId = "dev02c01-positive-journey"
		await activate(seam, sessionId)
		const { call } = ledgerTool(sessionId)

		// --- 1. repository-hygiene --------------------------------------------
		const hygieneRequest = await call({
			operation: "request_verification",
			itemId: HYGIENE_ID,
			expectedRevision: (await call({ operation: "inspect" })).revision,
		})
		const hygieneVerification = verificationOf(hygieneRequest)
		expect(hygieneRequest.ok).toBe(true)
		expect(hygieneVerification.verdict).toBe("verified")
		expect(hygieneVerification.cause).toBe("executed_check")
		expect(typeof hygieneVerification.receiptId).toBe("string")
		expect((hygieneVerification.receiptId ?? "").length).toBeGreaterThan(0)
		expect(itemState(sessionId, HYGIENE_ID)).toBe("verified")
		// The second obligation is untouched by the first request.
		expect(itemState(sessionId, TYPECHECK_ID)).not.toBe("verified")

		// --- 2. extension-typecheck (SAME session) -----------------------------
		const typecheckRequest = await call({
			operation: "request_verification",
			itemId: TYPECHECK_ID,
			expectedRevision: (await call({ operation: "inspect" })).revision,
		})
		const typecheckVerification = verificationOf(typecheckRequest)
		console.log(`DEV02C01_TYPECHECK_DIAG ${JSON.stringify(typecheckRequest.verification ?? typecheckRequest)}`)
		expect(typecheckRequest.ok).toBe(true)
		expect(typecheckVerification.verdict).toBe("verified")
		expect(typecheckVerification.cause).toBe("executed_check")
		expect(typeof typecheckVerification.receiptId).toBe("string")
		expect((typecheckVerification.receiptId ?? "").length).toBeGreaterThan(0)
		expect(itemState(sessionId, TYPECHECK_ID)).toBe("verified")

		// --- 3. the conservation assertions -----------------------------------
		// TWO DISTINCT receipts bound to their RESPECTIVE independent obligations.
		expect(typecheckVerification.receiptId).not.toBe(hygieneVerification.receiptId)
		// ONE session, TWO verified settlements, NO mandatory outstanding work.
		const projection = getTaskWorkLedgerBinding(sessionId)?.projection()
		expect(projection?.verifiedCount).toBe(2)
		expect(projection?.mandatoryOutstanding).not.toContain(HYGIENE_ID)
		expect(projection?.mandatoryOutstanding).not.toContain(TYPECHECK_ID)

		console.log(
			`DEV02C01_POSITIVE ${JSON.stringify({
				SESSION_ID: sessionId,
				HYGIENE_RECEIPT: hygieneVerification.receiptId,
				TYPECHECK_RECEIPT: typecheckVerification.receiptId,
				VERIFIED_COUNT: projection?.verifiedCount,
				MANDATORY_OUTSTANDING: projection?.mandatoryOutstanding,
			})}`,
		)
	}, 1_800_000)
})

// ---------------------------------------------------------------------------
// W3.1 — THE NEGATIVE CONTROL (dedicated, separate from the positive witness)
// ---------------------------------------------------------------------------

describe("DEV-02C-01 — truthful unavailability negative control", () => {
	/**
	 * W1.5 MANDATORY CONTROL: `ACTUAL_CONTAINMENT_FAILURE_NO_RECEIPT`.
	 *
	 * The default darwin sandbox mode is restored for THIS test only. In this
	 * environment the Seatbelt backend cannot initialize (a nested
	 * `sandbox_apply` is denied by the host), so the manager fail-closes BEFORE
	 * any spawn. The required behaviour is a truthful `unavailable` with NO
	 * receipt, NO settlement and NO silent unsandboxed execution — never a
	 * false verification.
	 */
	it("refuses with the actual containment failure class and mints no receipt", async () => {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${HYGIENE_ID},${TYPECHECK_ID}`
		const seam = await installProductSeam()
		const sessionId = "dev02c01-containment-unavailable"
		await activate(seam, sessionId)
		const { call } = ledgerTool(sessionId)

		const request = await call({
			operation: "request_verification",
			itemId: HYGIENE_ID,
			expectedRevision: (await call({ operation: "inspect" })).revision,
		})
		const verification = verificationOf(request)

		expect(request.ok).toBe(false)
		expect(request.disposition).toBe("refused")
		expect(verification.verdict).toBe("unavailable")
		// The ACTUAL causal class, not a generic relabel.
		expect(verification.cause).toBe("executable_evidence_unavailable:execution_substrate_failed")
		expect(verification.receiptId).toBe("")
		expect(itemState(sessionId, HYGIENE_ID)).not.toBe("verified")
		expect(itemState(sessionId, TYPECHECK_ID)).not.toBe("verified")
	}, 900_000)
})
