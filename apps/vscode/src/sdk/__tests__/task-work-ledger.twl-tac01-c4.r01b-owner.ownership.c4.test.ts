/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-1) — CAPTURED OCCURRENCE OWNERSHIP GOVERNS
 * DISPOSAL.
 *
 * THE DEFECT THIS CLOSES (RED at C4 entry)
 *   releaseTaskApplicabilityBinding compared the DECISION VALUE
 *   (kind/source/detail), not OWNERSHIP, and the production disposal
 *   `disposeTaskWorkLedgerBinding(sessionId)` supplied no owned argument at all.
 *   Measured at C4 entry:
 *     {"equalValuedDifferentOwner":true,"lateReleasePreserved":false}
 *     {"unownedReleasePreserved":false}
 *
 * WHAT THIS PROVES
 *   The ownership minted at binding CREATION is the only thing that may release
 *   it. Equal-valued distinct owners differ; ownerless, stale, foreign and
 *   repeated releases are no-ops; a genuinely OWNED release still clears the
 *   live state; and the real disposal callback carries the ownership captured at
 *   its own attach boundary.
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

import { disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"
import {
	bindTaskApplicability,
	peekTaskApplicability,
	peekTaskApplicabilityOwnership,
	type TWLTaskApplicabilityDecision,
} from "../task-work-ledger/task-applicability"
import {
	captureTaskApplicabilityOwnership,
	releaseTaskApplicabilityBinding,
	resolveAndBindTaskApplicability,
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

const ENGINEERING: TWLTaskApplicabilityDecision = {
	kind: "ENGINEERING",
	source: "operator_task_scope",
	detail: "the operator selected the per-task scope ENGINEERING for this task",
}
const ANSWER_ONLY: TWLTaskApplicabilityDecision = {
	kind: "ANSWER_ONLY",
	source: "operator_task_scope",
	detail: "the operator selected the per-task scope ANSWER_ONLY for this task",
}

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

async function activate(sessionId: string): Promise<void> {
	const seam = startSeam
	if (!seam) throw new Error("the product seam was not installed")
	sessionIds.push(sessionId)
	await seam({
		prompt: "Establish the mandatory executable engineering obligations of this subject.",
		config: { sessionId, cwd: SUBJECT_ROOT, providerId: "anthropic", modelId: "claude-sonnet-4-6" },
	} as unknown as ClineCoreStartInput)
}

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "twl-tac01-c4-r01b-"))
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

describe("R01b-1 — captured ownership governs release (helper controls)", () => {
	it("EQUAL-VALUED DISTINCT OWNERS differ: a late release from the old owner cannot clear the new one", () => {
		const id = "r01b-equal-valued"
		// Occurrence 1 owns an ENGINEERING binding and is superseded.
		bindTaskApplicability(id, ENGINEERING)
		const owner1 = peekTaskApplicabilityOwnership(id)
		expect(owner1).toBeDefined()
		expect(releaseTaskApplicabilityBinding(id, owner1), "occurrence 1 is released by its own owner").toBeUndefined()
		expect(peekTaskApplicability(id)).toBeUndefined()

		// Occurrence 2 owns an EQUAL-VALUED binding on the reused id.
		bindTaskApplicability(id, { ...ENGINEERING })
		const owner2 = peekTaskApplicabilityOwnership(id)
		expect(owner2?.token).not.toBe(owner1?.token)

		// A LATE release carrying occurrence 1's captured handle must NOT clear it.
		releaseTaskApplicabilityBinding(id, owner1)
		expect(peekTaskApplicability(id)?.kind).toBe("ENGINEERING")
	})

	it("OWNERLESS release is a no-op (it cannot erase a live binding)", () => {
		const id = "r01b-ownerless"
		bindTaskApplicability(id, ENGINEERING)
		releaseTaskApplicabilityBinding(id)
		expect(peekTaskApplicability(id)?.kind).toBe("ENGINEERING")
	})

	it("STALE / FOREIGN ownership is a no-op", () => {
		const id = "r01b-stale"
		bindTaskApplicability(id, ENGINEERING)
		releaseTaskApplicabilityBinding(id, { sessionId: id, token: 987654 })
		expect(peekTaskApplicability(id)?.kind).toBe("ENGINEERING")
		// A handle minted for ANOTHER session id is foreign here.
		releaseTaskApplicabilityBinding(id, { sessionId: "some-other-session", token: 1 })
		expect(peekTaskApplicability(id)?.kind).toBe("ENGINEERING")
	})

	it("VALID OWNED release still clears the live state, and a repeated release is a no-op", () => {
		const id = "r01b-valid-owned"
		bindTaskApplicability(id, ENGINEERING)
		const owner = captureTaskApplicabilityOwnership(id)
		expect(owner).toBeDefined()
		releaseTaskApplicabilityBinding(id, owner)
		expect(peekTaskApplicability(id)).toBeUndefined()
		// Repeated release of the same handle: still a no-op, and it never
		// resurrects or clears anything else.
		releaseTaskApplicabilityBinding(id, owner)
		expect(peekTaskApplicability(id)).toBeUndefined()
	})

	it("a VALID owned release does NOT clear a DIFFERENT session's binding", () => {
		bindTaskApplicability("r01b-a", ENGINEERING)
		bindTaskApplicability("r01b-b", ANSWER_ONLY)
		const ownerA = captureTaskApplicabilityOwnership("r01b-a")
		releaseTaskApplicabilityBinding("r01b-a", ownerA)
		expect(peekTaskApplicability("r01b-a")).toBeUndefined()
		expect(peekTaskApplicability("r01b-b")?.kind).toBe("ANSWER_ONLY")
	})
})

describe("R01b-1 — the REAL attach + disposal callback carries the captured ownership", () => {
	it("the real disposal releases the live binding it owns (valid owned cleanup conserved)", async () => {
		const sessionId = "r01b-real-dispose"
		const decision = resolveAndBindTaskApplicability(sessionId, { operatorTaskScope: "ENGINEERING" })
		expect(decision.kind).toBe("ENGINEERING")
		expect(peekTaskApplicability(sessionId)?.kind).toBe("ENGINEERING")

		// REAL attach: registers the ledger binding and captures THIS occurrence's
		// ownership at that proven boundary.
		await activate(sessionId)

		// REAL disposal callback.
		disposeTaskWorkLedgerBinding(sessionId)
		expect(peekTaskApplicability(sessionId)).toBeUndefined()
	})

	it("a LATE disposal of the old occurrence cannot clear a NEWER occurrence's binding", async () => {
		const sessionId = "r01b-real-late"
		resolveAndBindTaskApplicability(sessionId, { operatorTaskScope: "ENGINEERING" })
		await activate(sessionId)

		// First (valid) disposal: releases the old occurrence's binding and consumes
		// the captured ownership handle.
		disposeTaskWorkLedgerBinding(sessionId)
		expect(peekTaskApplicability(sessionId)).toBeUndefined()

		// A NEW occurrence now owns this id (a fresh binding, equal value).
		bindTaskApplicability(sessionId, { ...ENGINEERING })
		expect(peekTaskApplicability(sessionId)?.kind).toBe("ENGINEERING")

		// The OLD occurrence's cleanup callback fires LATE. It has no captured
		// ownership left to present, so it must NOT clear the new binding.
		disposeTaskWorkLedgerBinding(sessionId)
		expect(peekTaskApplicability(sessionId)?.kind).toBe("ENGINEERING")
	})
})
