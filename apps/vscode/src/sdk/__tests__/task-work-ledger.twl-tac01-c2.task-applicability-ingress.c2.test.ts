/**
 * ACT-CLINEMM-TWL-TAC-01-C2 (R01a/R01b) — THE TRUSTED TASK-APPLICABILITY INGRESS
 * AND DURABLE OCCURRENCE BINDING, AT THE REAL PRODUCT ATTACH SEAM.
 *
 * REAL SEAMS (nothing re-implemented):
 *   per-request scope (operatorTaskScope | hostEngineeringAuthorization)
 *     -> resolveAndBindTaskApplicability            <-- REAL ingress
 *     -> VscodeSessionHost.create -> prepare -> applyToStartSessionInput  <-- REAL
 *          -> resolveLocalQualificationActivation   <-- REAL
 *          -> resolveProductExecutableObligationsActivation <-- REAL
 *          -> attachTaskWorkLedgerForStartedSession <-- REAL consumer
 *
 * A01 ordinary task -> no automatic obligation; armed operator ENGINEERING ->
 * committed mandatory spec; armed host engineering authorization -> same; armed
 * ANSWER_ONLY -> no obligation.
 * A02 committed decision conserved across live-cache loss + env drift; a NEW
 * occurrence never inherits an old grant; a late release cannot clear a newer
 * binding.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT a live installed-extension trace.
 */

import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { ClineCoreStartInput } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

const SUBJECT_ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], {
	cwd: resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.."),
	encoding: "utf8",
}).trim()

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

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => true,
		workspace: { getWorkspacePaths: async () => ({ paths: [SUBJECT_ROOT] }) },
	},
}))

import { disposeTaskWorkLedgerBinding, getTaskWorkLedgerBinding } from "../task-work-ledger/session-host"
import { peekTaskApplicability } from "../task-work-ledger/task-applicability"
import {
	forgetTaskApplicabilityBinding,
	releaseTaskApplicabilityBinding,
	resolveAndBindTaskApplicability,
	resolveAndBindTaskApplicabilityOwned,
	restoreTaskApplicabilityBinding,
} from "../task-work-ledger/task-applicability-intent"
import { VscodeSessionHost } from "../vscode-session-host"

const ENV_KEYS = [
	"HOME",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_TWL_EXECUTABLE_QUALIFICATION",
	"CLINEMM_TWL_LOCAL_QUALIFICATION",
	"CLINEMM_TWL_TASK_SCOPE",
	"CLINEMM_RUNTIME_PROFILE",
] as const

const envSnapshot: Record<string, string | undefined> = {}

let root = ""
let startSeam: StartSeam | undefined
const sessionIds: string[] = []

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

async function activate(sessionId: string, cwd: string = SUBJECT_ROOT): Promise<ClineCoreStartInput> {
	const seam = startSeam
	if (!seam) throw new Error("the product seam was not installed")
	sessionIds.push(sessionId)
	return (await seam({
		prompt: "Establish the mandatory executable engineering obligations of this subject.",
		config: { sessionId, cwd, providerId: "anthropic", modelId: "claude-sonnet-4-6" },
	} as unknown as ClineCoreStartInput)) as ClineCoreStartInput
}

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
	root = mkdtempSync(join(tmpdir(), "twl-tac01-c2-applicability-"))
	mkdirSync(root, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]

	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
	delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION
	delete process.env.CLINEMM_TWL_TASK_SCOPE

	startSeam = await installProductSeam()
})

afterEach(() => {
	for (const sessionId of sessionIds) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// a fixture that failed closed must not mask the assertion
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

describe("A01 — the real task-start ingress reaches the actual attach seam", () => {
	it("ordinary task (no armed intent, no env override) commits NO automatic engineering obligation", async () => {
		const sessionId = "c2-ordinary"
		resolveAndBindTaskApplicability(sessionId)
		await activate(sessionId)

		expect(committedExecutableObligations(sessionId)).toEqual([])
		expect(getTaskWorkLedgerBinding(sessionId)?.coordinator.model().qualificationRequirement).not.toBe(
			"executable_qualification_required",
		)
	})

	it("operator per-task ENGINEERING scope commits the dogfood default mandatory spec", async () => {
		const sessionId = "c2-operator-engineering"
		const decision = resolveAndBindTaskApplicability(sessionId, { operatorTaskScope: "ENGINEERING" })
		expect(decision.kind).toBe("ENGINEERING")
		expect(decision.source).toBe("operator_task_scope")

		await activate(sessionId)
		expect(committedExecutableObligations(sessionId)).toContain("repository-hygiene")
		expect(getTaskWorkLedgerBinding(sessionId)?.coordinator.model().qualificationRequirement).toBe(
			"executable_qualification_required",
		)
	})

	it("trusted host engineering authorization commits the same mandatory spec", async () => {
		const sessionId = "c2-host-engineering"
		const decision = resolveAndBindTaskApplicability(sessionId, { hostEngineeringAuthorization: true })
		expect(decision.kind).toBe("ENGINEERING")
		expect(decision.source).toBe("host_task_authorization")

		await activate(sessionId)
		expect(committedExecutableObligations(sessionId)).toContain("repository-hygiene")
	})

	it("operator ANSWER_ONLY scope commits no engineering obligation", async () => {
		const sessionId = "c2-answer-only"
		expect(resolveAndBindTaskApplicability(sessionId, { operatorTaskScope: "ANSWER_ONLY" }).kind).toBe("ANSWER_ONLY")
		await activate(sessionId)
		expect(committedExecutableObligations(sessionId)).toEqual([])
	})
})

describe("A02 — occurrence fencing and durable conservation", () => {
	it("conserves the committed decision across live-cache loss and env drift", () => {
		const sessionId = "c2-restore"
		// ACT-CLINEMM-TWL-TAC-01-C4 (R01b-1): the release presents the CAPTURED
		// OCCURRENCE OWNERSHIP taken at creation, never the decision value.
		const owned = resolveAndBindTaskApplicabilityOwned(sessionId, { operatorTaskScope: "ENGINEERING" })
		const committed = owned.decision
		expect(committed.kind).toBe("ENGINEERING")

		// Live cache loss at a real disposal boundary.
		releaseTaskApplicabilityBinding(sessionId, owned.ownership)
		expect(peekTaskApplicability(sessionId)).toBeUndefined()

		// Environment drifts to an explicit contradiction.
		process.env.CLINEMM_TWL_TASK_SCOPE = "answer-only"

		const restored = restoreTaskApplicabilityBinding(sessionId)
		expect(restored?.kind).toBe("ENGINEERING")
		const rebound = resolveAndBindTaskApplicability(sessionId)
		expect(rebound.kind).toBe("ENGINEERING")
		expect(rebound.source).toBe("operator_task_scope")
	})

	it("a NEW occurrence never inherits an old grant", () => {
		const first = resolveAndBindTaskApplicability("c2-old-occurrence", { operatorTaskScope: "ENGINEERING" })
		expect(first.kind).toBe("ENGINEERING")

		const second = resolveAndBindTaskApplicability("c2-new-occurrence")
		expect(second.kind).toBe("UNESTABLISHED")
		expect(second.source).toBe("unestablished_default")
	})

	it("a late release of an old occurrence cannot clear a newer binding", () => {
		// ACT-CLINEMM-TWL-TAC-01-C4 (R01b-1): the fence is the CAPTURED OWNERSHIP
		// of the old occurrence, not the decision value it held.
		const old = resolveAndBindTaskApplicabilityOwned("c2-reused-id", { operatorTaskScope: "ENGINEERING" })
		expect(old.decision.kind).toBe("ENGINEERING")
		// The old occurrence reaches its own disposal boundary and releases its
		// own binding; its terminal release also ends its durable record, so the
		// id is free for a NEW occurrence's own choice.
		releaseTaskApplicabilityBinding("c2-reused-id", old.ownership)
		expect(peekTaskApplicability("c2-reused-id")).toBeUndefined()
		forgetTaskApplicabilityBinding("c2-reused-id")

		const current = resolveAndBindTaskApplicability("c2-reused-id", { operatorTaskScope: "ANSWER_ONLY" })
		expect(current.kind).toBe("ANSWER_ONLY")

		// A LATE cleanup of the old occurrence — presenting the handle it owned —
		// cannot clear the newer binding.
		releaseTaskApplicabilityBinding("c2-reused-id", old.ownership)
		expect(peekTaskApplicability("c2-reused-id")?.kind).toBe("ANSWER_ONLY")
	})
})
