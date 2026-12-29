/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-1) — CAPTURED OCCURRENCE OWNERSHIP GOVERNS
 * DISPOSAL OF THE TASK-APPLICABILITY BINDING.
 *
 * THE DEFECT THIS WITNESSES (C2 review, P0)
 * -----------------------------------------
 * `releaseTaskApplicabilityBinding(sessionId, owned)` compared the DECISION
 * VALUE (`kind`/`source`/`detail`) and the real disposal
 * (`disposeTaskWorkLedgerBinding(sessionId)`) supplied NO owned argument at all.
 * Two different occurrences of the same restorable session id can hold an
 * EQUAL-VALUED decision (an activation restored from the same committed durable
 * record), so a late cleanup of occurrence A matched occurrence B's live binding
 * and erased it; and an OWNERLESS release cleared whatever was bound.
 *
 * Measured on the C4 entry, before the repair:
 *   {"differentIdentity":true,"equalValue":true,"lateReleasePreserved":false}
 *   {"unownedReleasePreserved":false}
 *
 * REAL SEAMS DRIVEN HERE (nothing re-implemented):
 *   resolveAndBindTaskApplicabilityOwned   <-- REAL ingress, ownership captured
 *     -> VscodeSessionHost start-input seam <-- REAL product seam
 *       -> attachTaskWorkLedgerForStartedSession <-- REAL consumer
 *   disposeTaskWorkLedgerBinding(sessionId, ownership) <-- REAL HOST DISPOSAL
 *     -> releaseTaskApplicabilityBinding(sessionId, ownership) <-- FENCED release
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
import { peekTaskApplicability, peekTaskApplicabilityOwnership } from "../task-work-ledger/task-applicability"
import {
	releaseTaskApplicabilityBinding,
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

/** Drive the REAL production attach seam for a session id allocation. */
async function activate(sessionId: string): Promise<void> {
	const seam = startSeam
	if (!seam) throw new Error("the product seam was not installed")
	sessionIds.push(sessionId)
	await seam({
		prompt: "Establish the mandatory executable engineering obligations of this subject.",
		config: { sessionId, cwd: SUBJECT_ROOT, providerId: "anthropic", modelId: "claude-sonnet-4-6" },
	} as unknown as ClineCoreStartInput)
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
	root = mkdtempSync(join(tmpdir(), "twl-tac01-c4-ownership-"))
	mkdirSync(root, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]

	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	delete process.env.CLINEMM_TWL_TASK_SCOPE
	delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
	delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION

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

describe("R01b-1 — captured occurrence ownership governs disposal of the task-applicability binding", () => {
	it("GREEN-1: valid OWNED cleanup releases the live binding and conserves the committed durable record", () => {
		const id = "c4-owner-g1"
		const owned = resolveAndBindTaskApplicabilityOwned(id, { operatorTaskScope: "ENGINEERING" })
		expect(owned.decision.kind).toBe("ENGINEERING")
		expect(owned.ownership).toBeDefined()
		expect(peekTaskApplicabilityOwnership(id)).toBe(owned.ownership)

		// THE REAL HOST DISPOSAL, presenting the captured handle.
		disposeTaskWorkLedgerBinding(id, owned.ownership)

		expect(peekTaskApplicability(id)).toBeUndefined()
		// The durable COMMITTED record is conserved: a restore of the SAME
		// occurrence still recovers the committed decision.
		expect(restoreTaskApplicabilityBinding(id)?.kind).toBe("ENGINEERING")
	})

	it("GREEN-2: equal-valued DISTINCT owner — a late disposal of activation A cannot clear activation B", () => {
		const id = "c4-owner-g2"
		const a = resolveAndBindTaskApplicabilityOwned(id, { operatorTaskScope: "ENGINEERING" })
		disposeTaskWorkLedgerBinding(id, a.ownership)
		expect(peekTaskApplicability(id)).toBeUndefined()

		// Activation B of the SAME restorable occurrence — an EQUAL-VALUED decision.
		const b = resolveAndBindTaskApplicabilityOwned(id, { operatorTaskScope: "ENGINEERING" })
		expect(JSON.stringify(b.decision)).toBe(JSON.stringify(a.decision))
		expect(b.ownership).toBeDefined()
		expect(b.ownership).not.toBe(a.ownership)

		// The LATE disposal of activation A, presenting A's own captured handle.
		disposeTaskWorkLedgerBinding(id, a.ownership)
		expect(peekTaskApplicability(id)?.kind).toBe("ENGINEERING")
		expect(peekTaskApplicabilityOwnership(id)).toBe(b.ownership)

		// B's OWN cleanup still releases the live state.
		disposeTaskWorkLedgerBinding(id, b.ownership)
		expect(peekTaskApplicability(id)).toBeUndefined()
	})

	it("GREEN-3: an OWNERLESS release cannot erase a live binding", () => {
		const id = "c4-owner-g3"
		const owned = resolveAndBindTaskApplicabilityOwned(id, { operatorTaskScope: "ENGINEERING" })
		// The production disposal with NO captured handle.
		disposeTaskWorkLedgerBinding(id)
		expect(peekTaskApplicability(id)?.kind).toBe("ENGINEERING")
		expect(peekTaskApplicabilityOwnership(id)).toBe(owned.ownership)

		// The owned cleanup still works.
		disposeTaskWorkLedgerBinding(id, owned.ownership)
		expect(peekTaskApplicability(id)).toBeUndefined()
	})

	it("GREEN-4: STALE, FOREIGN and DOUBLE release release nothing", () => {
		const first = "c4-owner-g4-a"
		const second = "c4-owner-g4-b"
		const a = resolveAndBindTaskApplicabilityOwned(first, { operatorTaskScope: "ENGINEERING" })
		const b = resolveAndBindTaskApplicabilityOwned(second, { operatorTaskScope: "ENGINEERING" })

		// FOREIGN handle against A's session id.
		disposeTaskWorkLedgerBinding(first, b.ownership)
		expect(peekTaskApplicability(first)?.kind).toBe("ENGINEERING")
		expect(peekTaskApplicabilityOwnership(first)).toBe(a.ownership)

		// Owned disposal of B releases B; a REPEATED disposal of B releases nothing.
		disposeTaskWorkLedgerBinding(second, b.ownership)
		expect(peekTaskApplicability(second)).toBeUndefined()
		disposeTaskWorkLedgerBinding(second, b.ownership)
		expect(peekTaskApplicability(second)).toBeUndefined()

		// A's own binding is untouched, and A's owned disposal ends it.
		expect(peekTaskApplicabilityOwnership(first)).toBe(a.ownership)
		disposeTaskWorkLedgerBinding(first, a.ownership)
		expect(peekTaskApplicability(first)).toBeUndefined()
	})

	it("GREEN-5: real lifecycle — attached ledger, owned disposal, conserved scope and a fresh owner for the next activation", async () => {
		const id = "c4-owner-g5"
		const owned = resolveAndBindTaskApplicabilityOwned(id, { operatorTaskScope: "ENGINEERING" })
		await activate(id)
		expect(committedExecutableObligations(id)).toContain("repository-hygiene")
		expect(getTaskWorkLedgerBinding(id)).toBeDefined()

		// THE REAL HOST DISPOSAL of this activation, presenting ITS captured handle.
		disposeTaskWorkLedgerBinding(id, owned.ownership)
		expect(peekTaskApplicability(id)).toBeUndefined()
		expect(getTaskWorkLedgerBinding(id)).toBeUndefined()
		// The COMMITTED scope is conserved for the same occurrence.
		expect(restoreTaskApplicabilityBinding(id)?.kind).toBe("ENGINEERING")

		// The next activation of that id binds the committed scope under a NEW
		// ownership, and the old handle cannot release it.
		const next = resolveAndBindTaskApplicabilityOwned(id)
		expect(next.decision.kind).toBe("ENGINEERING")
		expect(next.ownership).not.toBe(owned.ownership)
		disposeTaskWorkLedgerBinding(id, owned.ownership)
		expect(peekTaskApplicabilityOwnership(id)).toBe(next.ownership)
	})

	it("HELPER-1: the direct fenced release is by ownership identity, never by equal-valued decision", () => {
		const id = "c4-owner-h1"
		const a = resolveAndBindTaskApplicabilityOwned(id, { operatorTaskScope: "ENGINEERING" })
		releaseTaskApplicabilityBinding(id, a.ownership)
		expect(peekTaskApplicability(id)).toBeUndefined()

		// A second occurrence with an EQUAL-VALUED decision but its own owner.
		const b = resolveAndBindTaskApplicabilityOwned(id, { operatorTaskScope: "ENGINEERING" })
		expect(JSON.stringify(b.decision)).toBe(JSON.stringify(a.decision))
		// Ownerless release: nothing.
		releaseTaskApplicabilityBinding(id)
		expect(peekTaskApplicabilityOwnership(id)).toBe(b.ownership)
		// Stale handle (A's): nothing.
		releaseTaskApplicabilityBinding(id, a.ownership)
		expect(peekTaskApplicabilityOwnership(id)).toBe(b.ownership)
		// Current handle (B's): releases.
		releaseTaskApplicabilityBinding(id, b.ownership)
		expect(peekTaskApplicability(id)).toBeUndefined()
	})
})
