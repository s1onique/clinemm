/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W0) — THE CONNECTED PRODUCTION
 * WITNESS.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  -> the REAL session attach path
 *     -> the REAL TWL coordinator             -> the compiled Elm kernel
 *   the REAL `task_work_ledger` model tool   -> the PRODUCTION proposal seam
 *   feedTaskWorkLedgerRuntimeRound()         -> the PRODUCTION round-feed seam
 *   the REAL packaged policy host             -> the REAL bounded CEL evaluator
 *   the CONSOLIDATED Flight Recorder          -> the REAL evidence carrier
 *
 * WHAT IS NOT SUBSTITUTED
 * -----------------------
 *   - the observer is NEVER installed by the test: the shadow is installed by
 *     the PRODUCTION attach path itself, so the env var alone arms it;
 *   - the runtime is NEVER invoked directly: it is reached only through the
 *     real coordinator's allocation boundary;
 *   - the policy is the PACKAGED policy, admitted by the PACKAGED admission
 *     record, evaluated by the REAL bounded child process.
 *
 * THE CHAIN THIS FILE PROVES
 * --------------------------
 *   real session attachment
 *     -> real model tool
 *     -> committed quantum expiry
 *     -> renewal proposal
 *     -> real shadow runtime (installed by the PRODUCTION attach path)
 *     -> real CEL evaluator
 *     -> consolidated Flight Recorder export
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	getCompletionIncidentRecords,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "../../shared/completion-incident-flight-recorder"
import {
	getHepTwlAllocationShadowInstallState,
	HEP_TWL_ALLOCATION_SHADOW_ENV_VAR,
	setHepTwlAllocationShadowAssets,
} from "../hep-twl-allocation-shadow"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	setTaskWorkLedgerSessionEpochResolver,
} from "../task-work-ledger/session-host"

const OBJECTIVE = "Observe the real production allocation boundary with the packaged shadow policy"

let root = ""
let sessionsDir = ""
let workspace = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR]: process.env[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR],
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-allocation-production-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	setHepTwlAllocationShadowAssets(undefined)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	for (const key of ["CLINEMM_TASK_WORK_LEDGER", HEP_TWL_ALLOCATION_SHADOW_ENV_VAR] as const) {
		if (envSnapshot[key] === undefined) delete process.env[key]
		else process.env[key] = envSnapshot[key]
	}
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(false)
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>
	readonly tool: ReturnType<typeof createTaskWorkLedgerTool>
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

const ITEM_ID = "w0"
const ITEM_CONDITION = "exists:reports/w0.txt"

async function attach(sessionId: string): Promise<Attached> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	return {
		binding,
		tool,
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

async function modelToken(attached: Attached): Promise<number> {
	const result = await attached.call({ operation: "inspect" })
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

/** Drive rounds until the quantum of the CURRENT owner expires. */
async function chargeUntilExpiry(attached: Attached, sessionId: string, iteration: number): Promise<number> {
	let current = iteration
	while (attached.binding.coordinator.model().activeItemId !== null) {
		await feedTaskWorkLedgerRuntimeRound(sessionId, current)
		current += 1
	}
	return current
}

// ---------------------------------------------------------------------------
// W0 — THE CONNECTED PRODUCTION WITNESS
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W0) — the production attachment", () => {
	it("is DISARMED and installs NOTHING when the env var is absent", async () => {
		delete process.env[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR]
		const sessionId = "SESSION-W0-DISARMED"
		await attach(sessionId)
		// The attach path ran, and NO shadow was installed by it.
		expect(getHepTwlAllocationShadowInstallState().armed).toBe(false)
		// And NO receipt was produced for this session.
		const records = getCompletionIncidentRecords().filter((record) => record.stage === "twl_allocation_shadow")
		expect(records).toHaveLength(0)
	})

	it("installs the REAL shadow from the PRODUCTION attach path and exports to the Flight Recorder", async () => {
		// ARM the shadow the way an OPERATOR arms it: with the env var only.
		process.env[HEP_TWL_ALLOCATION_SHADOW_ENV_VAR] = "1"
		// The PACKAGED assets are the ones the PACKAGE ships. The witness
		// resolves them from the INSTALLED extension layout, exactly as the
		// extension activation does.
		const { resolveInstalledHepTwlAllocationShadowAssets } = await import("../hep-twl-allocation-shadow")
		// The packaged layout is the INSTALLED layout: the assets sit under
		// <extension>/dist/runtime-assets/hep-twl-allocation-shadow, where
		// <extension> is the apps/vscode package root.
		const extensionRoot = join(import.meta.dirname, "..", "..", "..")
		const installedAssets = resolveInstalledHepTwlAllocationShadowAssets(extensionRoot)
		expect(installedAssets).toBeDefined()
		setHepTwlAllocationShadowAssets(installedAssets)
		// The AUTHORITATIVE epoch resolver is wired by the host that owns the
		// epoch authority (SdkController wires it in production). The
		// witness wires the same seam, because the consolidated Flight
		// Recorder never records a receipt under a stand-in epoch: a
		// receipt whose epoch was not resolved is simply not recorded.
		setTaskWorkLedgerSessionEpochResolver(() => 7)

		const sessionId = "SESSION-W0-CONNECTED"
		const attached = await attach(sessionId)

		// THE PRODUCTION ATTACH PATH INSTALLED THE REAL SHADOW: the env var
		// alone armed it, with no observer injected by the test.
		expect(getHepTwlAllocationShadowInstallState().armed).toBe(true)
		expect(getHepTwlAllocationShadowInstallState().reason).toContain("installed from the packaged")

		// The REAL model tool creates the obligation.
		const created = await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: ITEM_ID, title: `the obligation ${ITEM_ID}`, verificationCondition: ITEM_CONDITION }],
		})
		expect(created.disposition).toBe("committed")

		// The REAL model tool selects it, and the quantum EXPIRES.
		const selected = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(selected.disposition).toBe("committed")
		await chargeUntilExpiry(attached, sessionId, 1)
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()

		// The RENEWAL PROPOSAL through the REAL model tool.
		const renewed = await attached.call({
			operation: "select",
			itemId: ITEM_ID,
			expectedRevision: await modelToken(attached),
		})
		expect(renewed.disposition).toBe("committed")

		// The REAL shadow runtime evaluated the REAL CEL policy and the
		// CONSOLIDATED Flight Recorder received the export. The shadow
		// evaluation is deferred to a macrotask, so the witness waits for
		// it to land rather than assuming it is synchronous.
		let records = getCompletionIncidentRecords().filter((record) => record.stage === "twl_allocation_shadow")
		for (let attempt = 0; attempt < 200 && records.length === 0; attempt += 1) {
			await new Promise((resolve) => setTimeout(resolve, 25))
			records = getCompletionIncidentRecords().filter((record) => record.stage === "twl_allocation_shadow")
		}
		expect(records).toHaveLength(1)
		const record = records[0]
		// The record carries the REAL session identity and the REAL hook.
		expect(record.sessionId).toBe(sessionId)
		expect(record.detail?.hook).toBe("twlAllocationProduction")
		// The REAL policy produced a REAL candidate through the REAL
		// evaluator: the advisory is one of the declared outputs.
		expect([
			"CONTINUE",
			"RECOMMEND_YIELD",
			"RECOMMEND_DECOMPOSITION",
			"RECOMMEND_BLOCKER_ESCALATION",
			"USE_DEFAULT",
		]).toContain(record.detail?.candidate)
		// The CONSERVATION invariant: the effective decision equals the
		// proposal ONLY when the proposal committed, and the shadow never
		// changed the incumbent allocation.
		expect(record.predicates?.effectiveDecisionEqualsProposal).toBe(false)
		// The PACKAGED identities are carried, so the receipt is bound to
		// the reviewed policy and closure.
		expect(String(record.detail?.policySourceSha256)).toHaveLength(64)
		expect(String(record.detail?.evaluatorClosureDigest)).toHaveLength(64)
	})
})
