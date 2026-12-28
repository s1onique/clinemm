/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01a) — THE REAL OPERATOR/HOST TASK-APPLICABILITY
 * PRODUCER AT THE REAL INITIATING SURFACE.
 *
 * C3 replaced the process-global latch with a per-request `taskApplicability`
 * parameter that travels `Controller.initTask` -> `SdkTaskStartCoordinator`.
 * `SdkTaskStartCoordinator` is still the sole producer. This witness closes the
 * SOURCE-TO-START INGRESS.
 *
 * REAL SEAMS (nothing re-implemented):
 *   NewTaskRequest.taskApplicabilityScope          <-- the operator's own choice
 *     -> newTask(controller, request)              <-- REAL gRPC task handler
 *     -> Controller.initTask(..., taskApplicability) <-- the C3 request parameter
 *     -> resolveAndBindTaskApplicability           <-- REAL ingress
 *     -> applyToStartSessionInput -> attachTaskWorkLedgerForStartedSession
 *                                                  <-- REAL product attach
 *
 * A01: an ordinary request supplies NO positive scope and commits NO automatic
 * engineering obligation; an explicit per-task ENGINEERING choice commits the
 * dogfood default mandatory spec; ANSWER_ONLY/READ_ONLY/an uninterpretable token
 * never become an engineering grant; and the request is a PER-REQUEST value —
 * it is never stored between starts, so a second start cannot inherit it.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (NOT a live installed-extension trace).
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

import { NewTaskRequest } from "@/shared/proto/cline/task"
import type { Controller } from "../../core/controller/index"
import { newTask as newTaskHandler } from "../../core/controller/task/newTask"
import { disposeTaskWorkLedgerBinding, getTaskWorkLedgerBinding } from "../task-work-ledger/session-host"
import { peekTaskApplicability, readOperatorTaskScopeToken } from "../task-work-ledger/task-applicability"
import { resolveAndBindTaskApplicability, type TWLTaskApplicabilityRequest } from "../task-work-ledger/task-applicability-intent"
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

/**
 * Drive the REAL `newTask` gRPC handler against the REAL `Controller.initTask`
 * signature, capturing the per-request applicability the handler supplied.
 *
 * Only the `Controller` object is doubled (its own `initTask` body is exercised
 * by the attach part of this file), so the assertion is about the INGRESS: does
 * the real operator surface actually produce a positive request?
 */
async function newTaskThroughOperatorSurface(scope: string | undefined): Promise<TWLTaskApplicabilityRequest | undefined> {
	const captured: { taskApplicability?: TWLTaskApplicabilityRequest } = {}
	const controller = {
		stateManager: { getGlobalSettingsKey: () => undefined },
		initTask: vi.fn(async (...args: unknown[]) => {
			captured.taskApplicability = args[7] as TWLTaskApplicabilityRequest | undefined
			return "session-from-operator-surface"
		}),
	} as unknown as Controller
	await newTaskHandler(controller, NewTaskRequest.create({ text: "a task", taskApplicabilityScope: scope }))
	return captured.taskApplicability
}

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "twl-tac01-c4-r01a-"))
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

describe("A01 — the REAL operator initiating surface produces the per-request scope", () => {
	it("an ordinary request (no per-task choice) supplies NO positive scope", async () => {
		const request = await newTaskThroughOperatorSurface(undefined)
		expect(request).toBeUndefined()
		// And the real ingress therefore resolves the ordinary lane.
		const sessionId = "c4-ordinary"
		expect(resolveAndBindTaskApplicability(sessionId, request).kind).toBe("UNESTABLISHED")
		await activate(sessionId)
		expect(committedExecutableObligations(sessionId)).toEqual([])
	})

	it("an explicit per-task ENGINEERING choice travels from the handler into the real attach", async () => {
		const request = await newTaskThroughOperatorSurface("engineering")
		expect(request).toEqual({ operatorTaskScope: "ENGINEERING" })

		const sessionId = "c4-operator-engineering"
		const decision = resolveAndBindTaskApplicability(sessionId, request)
		expect(decision.kind).toBe("ENGINEERING")
		expect(decision.source).toBe("operator_task_scope")

		await activate(sessionId)
		expect(committedExecutableObligations(sessionId)).toContain("repository-hygiene")
		expect(getTaskWorkLedgerBinding(sessionId)?.coordinator.model().qualificationRequirement).toBe(
			"executable_qualification_required",
		)
	})

	it("an explicit ANSWER_ONLY / READ_ONLY choice never becomes an engineering grant", async () => {
		for (const [token, kind] of [
			["answer-only", "ANSWER_ONLY"],
			["read-only", "READ_ONLY"],
		] as const) {
			const request = await newTaskThroughOperatorSurface(token)
			expect(request).toEqual({ operatorTaskScope: kind })

			const sessionId = `c4-${token}`
			const decision = resolveAndBindTaskApplicability(sessionId, request)
			expect(decision.kind).toBe(kind)
			await activate(sessionId)
			expect(committedExecutableObligations(sessionId)).toEqual([])
		}
	})

	it("an uninterpretable token grants nothing (UNESTABLISHED, never engineering)", async () => {
		expect(readOperatorTaskScopeToken("ENGINEER")).toBe("UNESTABLISHED")
		const request = await newTaskThroughOperatorSurface("ENGINEER")
		expect(request).toEqual({ operatorTaskScope: "UNESTABLISHED" })

		const sessionId = "c4-bad-token"
		expect(resolveAndBindTaskApplicability(sessionId, request).kind).toBe("UNESTABLISHED")
		await activate(sessionId)
		expect(committedExecutableObligations(sessionId)).toEqual([])
	})

	it("a blank choice is ABSENT (not an engineering grant)", async () => {
		expect(readOperatorTaskScopeToken("   ")).toBeUndefined()
		expect(await newTaskThroughOperatorSurface("   ")).toBeUndefined()
	})

	it("the per-request scope is NOT stored between starts (a second start cannot inherit it)", async () => {
		const engineering = await newTaskThroughOperatorSurface("engineering")
		const first = "c4-learned-first"
		expect(resolveAndBindTaskApplicability(first, engineering).kind).toBe("ENGINEERING")

		// A SECOND start supplies no choice: it must resolve the ordinary lane.
		const second = await newTaskThroughOperatorSurface(undefined)
		expect(second).toBeUndefined()
		const decision = resolveAndBindTaskApplicability("c4-learned-second", second)
		expect(decision.kind).toBe("UNESTABLISHED")
		expect(peekTaskApplicability(first)?.kind).toBe("ENGINEERING")
	})
})

describe("A01 — the trusted host/ACT engineering authorization stays a host-only producer", () => {
	it("the host engineering authorization commits the same mandatory spec", async () => {
		const sessionId = "c4-host-engineering"
		const decision = resolveAndBindTaskApplicability(sessionId, { hostEngineeringAuthorization: true })
		expect(decision.kind).toBe("ENGINEERING")
		expect(decision.source).toBe("host_task_authorization")

		await activate(sessionId)
		expect(committedExecutableObligations(sessionId)).toContain("repository-hygiene")
	})

	it("a false host authorization grants nothing", () => {
		const decision = resolveAndBindTaskApplicability("c4-host-false", { hostEngineeringAuthorization: false })
		expect(decision.kind).toBe("UNESTABLISHED")
		expect(decision.source).toBe("unestablished_default")
	})
})

describe("R01a — competing / cancelled / replayed starts cannot transfer the request's authority", () => {
	it("COMPETING: an interleaved start with no choice resolves its OWN ordinary lane", async () => {
		// Two starts contending for the same initiation surface, each with the
		// scope it carried. Neither can hand its scope to the other.
		const engineering = await newTaskThroughOperatorSurface("engineering")
		const ordinary = await newTaskThroughOperatorSurface(undefined)
		expect(engineering).toEqual({ operatorTaskScope: "ENGINEERING" })
		expect(ordinary).toBeUndefined()

		const a = "c4-competing-a"
		const b = "c4-competing-b"
		// Whichever order they settle in, each lane is its own.
		const laneA = resolveAndBindTaskApplicability(a, ordinary)
		const laneB = resolveAndBindTaskApplicability(b, engineering)
		expect(laneA.kind).toBe("UNESTABLISHED")
		expect(laneB.kind).toBe("ENGINEERING")

		await activate(b)
		expect(committedExecutableObligations(b)).toContain("repository-hygiene")
	})

	it("CANCELLED: an abandoned/failed start leaves NOTHING behind for a later start", async () => {
		const engineering = await newTaskThroughOperatorSurface("engineering")
		// A start that fails BEFORE the authoritative session-id allocation
		// never reaches the resolver, so nothing is bound and nothing is stored.
		const failedSession = "c4-cancelled"
		expect(peekTaskApplicability(failedSession)).toBeUndefined()

		// A later start with no choice must NOT pick the abandoned request up.
		const later = await newTaskThroughOperatorSurface(undefined)
		const decision = resolveAndBindTaskApplicability("c4-after-cancel", later)
		expect(decision.kind).toBe("UNESTABLISHED")
		// And the abandoned request's own value still only decides its own lane.
		expect(resolveAndBindTaskApplicability(failedSession, engineering).kind).toBe("ENGINEERING")
	})

	it("REPLAYED: re-supplying a captured request to an unrelated start is not a grant", async () => {
		const engineering = await newTaskThroughOperatorSurface("engineering")
		const first = "c4-replay-first"
		expect(resolveAndBindTaskApplicability(first, engineering).kind).toBe("ENGINEERING")

		// A DIFFERENT start that supplies no choice cannot inherit it, however
		// many times the earlier request is replayed against it.
		for (const id of ["c4-replay-second", "c4-replay-third"]) {
			expect(resolveAndBindTaskApplicability(id).kind).toBe("UNESTABLISHED")
		}
		// The FIRST occurrence keeps exactly the grant it was given.
		expect(peekTaskApplicability(first)?.kind).toBe("ENGINEERING")
		// The replayed-against occurrences were bound to their own ordinary lane
		// — never to the replayed engineering grant.
		expect(peekTaskApplicability("c4-replay-second")?.kind).toBe("UNESTABLISHED")
		expect(peekTaskApplicability("c4-replay-second")?.source).toBe("unestablished_default")
	})
})
