/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-2) — DURABLE RESTORE: GENUINE NEW START vs
 * RESTORE, AND FAIL-CLOSED INVALID/UNKNOWN RESTORATION.
 *
 * THE DEFECT THIS WITNESSES (C2 review, P0)
 * -----------------------------------------
 * The durable record was validated by testing `kind` and `source`
 * INDEPENDENTLY against their closed vocabularies, so a legal-looking but
 * IMPOSSIBLE pair (`ENGINEERING` + `unestablished_default`) was admitted as a
 * positive engineering grant. Every failure (missing, unreadable, malformed,
 * foreign identity, unknown vocabulary) returned `undefined`, and the caller
 * then FELL THROUGH to fresh resolution — including the current process
 * environment — so a restored occurrence with a broken record was RE-DECIDED
 * and a fresh engineering grant could be minted from `CLINEMM_TWL_TASK_SCOPE`.
 *
 * Measured on the C4 entry, before the repair:
 *   {"label":"illegal-kind-source","value":{"kind":"ENGINEERING","source":"unestablished_default"}}
 *   {"label":"malformed-record","value":{"kind":"ENGINEERING","source":"operator_task_scope"}}
 *   {"label":"foreign-identity-record","value":{"kind":"ENGINEERING","source":"operator_task_scope"}}
 *   {"label":"missing-record-committed-occurrence","value":{"kind":"ENGINEERING","source":"operator_task_scope"}}
 *
 * REAL SEAMS DRIVEN HERE (nothing re-implemented): the durable record file
 * beside the session data, the incumbent ledger sidecar initialization marker
 * (`<id>.work-ledger.init.json`), the real ingress
 * `resolveAndBindTaskApplicabilityOwned`, the real host disposal
 * `disposeTaskWorkLedgerBinding`, and the real product attach seam
 * (`VscodeSessionHost` start-input seam -> `attachTaskWorkLedgerForStartedSession`).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT a live installed-extension trace.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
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
import {
	isEngineeringTaskApplicability,
	peekTaskApplicability,
	peekTaskApplicabilityOwnership,
	taskApplicationScopeProhibitsEngineeringCheck,
} from "../task-work-ledger/task-applicability"
import {
	readTaskApplicabilityRestoreState,
	resolveAndBindTaskApplicabilityForStart,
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

function recordPathOf(id: string): string {
	return join(root, `${id}.task-applicability.json`)
}

function writeRecord(id: string, payload: unknown): void {
	writeFileSync(recordPathOf(id), typeof payload === "string" ? payload : JSON.stringify(payload), "utf8")
}

/** The incumbent ledger sidecar initialization marker: proof of a COMMITTED occurrence. */
function markCommittedLedger(id: string): void {
	writeFileSync(join(root, `${id}.work-ledger.init.json`), "{}", "utf8")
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

/** A REAL cache loss at the proven disposal boundary: the live binding is released. */
function loseLiveCache(sessionId: string): void {
	const ownership = peekTaskApplicabilityOwnership(sessionId)
	disposeTaskWorkLedgerBinding(sessionId, ownership)
	expect(peekTaskApplicability(sessionId)).toBeUndefined()
}

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "twl-tac01-c4-restore-"))
	mkdirSync(root, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]

	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	// One deterministic sessions directory for BOTH the record and the ledger marker.
	process.env.CLINE_SESSION_DATA_DIR = root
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

describe("R01b-2 — durable restore: fresh start vs restore, fail-closed invalid restore", () => {
	it("known-history restore with missing sidecars binds unknown despite a fresh engineering request", () => {
		const sessionId = "tac-c4-merge-known-history-no-sidecars"
		const result = resolveAndBindTaskApplicabilityForStart(
			sessionId,
			"restore_or_reattach",
			{ hostEngineeringAuthorization: true },
			{ CLINEMM_TWL_TASK_SCOPE: "engineering" },
		)
		expect(result.kind).toBe("UNESTABLISHED")
		expect(result.source).toBe("committed_scope_unavailable")
		expect(peekTaskApplicability(sessionId)).toEqual(result)
		loseLiveCache(sessionId)
	})

	it("RESTORE-1: a committed ENGINEERING scope is conserved across cache loss and env drift (converse ANSWER_ONLY too)", () => {
		const engineering = "c4-restore-engineering"
		const committed = resolveAndBindTaskApplicabilityOwned(engineering, { operatorTaskScope: "ENGINEERING" })
		expect(committed.decision.kind).toBe("ENGINEERING")
		loseLiveCache(engineering)

		// The environment drifts to the explicit contradiction.
		process.env.CLINEMM_TWL_TASK_SCOPE = "answer-only"
		const restored = resolveAndBindTaskApplicabilityOwned(engineering)
		expect(restored.decision.kind).toBe("ENGINEERING")
		expect(restored.decision.source).toBe("operator_task_scope")

		// CONVERSE: a committed ANSWER_ONLY scope is conserved under an engineering drift.
		const answerOnly = "c4-restore-answer-only"
		const committedAnswer = resolveAndBindTaskApplicabilityOwned(answerOnly, { operatorTaskScope: "ANSWER_ONLY" })
		expect(committedAnswer.decision.kind).toBe("ANSWER_ONLY")
		loseLiveCache(answerOnly)

		process.env.CLINEMM_TWL_TASK_SCOPE = "engineering"
		const restoredAnswer = resolveAndBindTaskApplicabilityOwned(answerOnly)
		expect(restoredAnswer.decision.kind).toBe("ANSWER_ONLY")
		expect(restoredAnswer.decision.source).toBe("operator_task_scope")
	})

	it("RESTORE-2: a genuine fresh start takes its OWN choice and inherits nothing stale", () => {
		// No record, no committed occurrence: the request decides.
		const own = "c4-fresh-own-choice"
		expect(existsSync(recordPathOf(own))).toBe(false)
		const decision = resolveAndBindTaskApplicabilityOwned(own, { operatorTaskScope: "ANSWER_ONLY" })
		expect(decision.decision.kind).toBe("ANSWER_ONLY")
		expect(decision.decision.source).toBe("operator_task_scope")

		// A trusted host engineering authorization is its own provenance.
		const host = "c4-fresh-host-engineering"
		const hostDecision = resolveAndBindTaskApplicabilityOwned(host, { hostEngineeringAuthorization: true })
		expect(hostDecision.decision.kind).toBe("ENGINEERING")
		expect(hostDecision.decision.source).toBe("host_task_authorization")

		// Nothing established → the unestablished default, NEVER a grant.
		const bare = "c4-fresh-unestablished"
		const bareDecision = resolveAndBindTaskApplicabilityOwned(bare)
		expect(bareDecision.decision.kind).toBe("UNESTABLISHED")
		expect(bareDecision.decision.source).toBe("unestablished_default")
		expect(isEngineeringTaskApplicability(bareDecision.decision)).toBe(false)
	})

	it("INVALID-1: a MISSING record for a committed ledger occurrence is an explicit unknown, not a fresh env grant", () => {
		const id = "c4-restore-missing-record"
		markCommittedLedger(id)
		process.env.CLINEMM_TWL_TASK_SCOPE = "engineering"

		const reading = readTaskApplicabilityRestoreState(id)
		expect(reading.status).toBe("invalid")
		if (reading.status === "invalid") expect(reading.reason).toBe("missing_for_committed_occurrence")

		const decision = resolveAndBindTaskApplicabilityOwned(id)
		expect(decision.decision.kind).toBe("UNESTABLISHED")
		expect(decision.decision.source).toBe("committed_scope_unavailable")
		expect(isEngineeringTaskApplicability(decision.decision)).toBe(false)
		expect(taskApplicationScopeProhibitsEngineeringCheck(decision.decision)).toBe(true)
	})

	it("INVALID-2..6: malformed, foreign-identity, illegal kind-source, stale and unknown-vocabulary records are refused", () => {
		process.env.CLINEMM_TWL_TASK_SCOPE = "engineering"
		const cases: Array<{ id: string; payload: unknown; reason: string }> = [
			{ id: "c4-invalid-malformed", payload: "{ not json", reason: "malformed" },
			{
				id: "c4-invalid-foreign",
				payload: {
					schemaVersion: 1,
					sessionId: "another-session",
					kind: "ENGINEERING",
					source: "operator_task_scope",
					detail: "x",
				},
				reason: "foreign_identity",
			},
			{
				id: "c4-invalid-illegal-pair",
				payload: {
					schemaVersion: 1,
					sessionId: "c4-invalid-illegal-pair",
					kind: "ENGINEERING",
					source: "unestablished_default",
					detail: "x",
				},
				reason: "illegal_kind_source",
			},
			{
				id: "c4-invalid-stale",
				payload: { sessionId: "c4-invalid-stale", kind: "ENGINEERING", source: "operator_task_scope", detail: "x" },
				reason: "stale_record",
			},
			{
				id: "c4-invalid-vocabulary",
				payload: {
					schemaVersion: 1,
					sessionId: "c4-invalid-vocabulary",
					kind: "SOMETHING_ELSE",
					source: "operator_task_scope",
					detail: "x",
				},
				reason: "unknown_vocabulary",
			},
		]
		for (const entry of cases) {
			writeRecord(entry.id, entry.payload)
			const reading = readTaskApplicabilityRestoreState(entry.id)
			expect(reading.status).toBe("invalid")
			if (reading.status === "invalid") expect(reading.reason).toBe(entry.reason)

			const decision = resolveAndBindTaskApplicabilityOwned(entry.id)
			expect(decision.decision.kind).toBe("UNESTABLISHED")
			expect(decision.decision.source).toBe("committed_scope_unavailable")
			expect(isEngineeringTaskApplicability(decision.decision)).toBe(false)
		}
	})

	it("LIFECYCLE-1: the REAL attach commits the mandatory spec from a restored scope and NOTHING from an invalid one", async () => {
		// A restored ENGINEERING occurrence: the committed record survives cache loss.
		const restored = "c4-restore-attach-engineering"
		resolveAndBindTaskApplicabilityOwned(restored, { operatorTaskScope: "ENGINEERING" })
		loseLiveCache(restored)
		await activate(restored)
		expect(committedExecutableObligations(restored)).toContain("repository-hygiene")

		// A broken record + an engineering environment override MUST NOT mint a grant.
		const broken = "c4-restore-attach-broken"
		writeRecord(broken, {
			schemaVersion: 1,
			sessionId: broken,
			kind: "ENGINEERING",
			source: "unestablished_default",
			detail: "an impossible provenance pair",
		})
		process.env.CLINEMM_TWL_TASK_SCOPE = "engineering"
		const brokenBytesBeforeAttach = readFileSync(recordPathOf(broken), "utf8")
		await activate(broken)
		expect(peekTaskApplicability(broken)?.source).toBe("committed_scope_unavailable")
		expect(committedExecutableObligations(broken)).toEqual([])
		// The broken record is NOT rewritten into a fresh decision: it stays as evidence.
		expect(readFileSync(recordPathOf(broken), "utf8")).toBe(brokenBytesBeforeAttach)
	})

	it("OWNERSHIP-1: the restored occurrence gets a NEW ownership the old handle cannot release", () => {
		const id = "c4-restore-ownership"
		const first = resolveAndBindTaskApplicabilityOwned(id, { operatorTaskScope: "ENGINEERING" })
		disposeTaskWorkLedgerBinding(id, first.ownership)
		expect(peekTaskApplicability(id)).toBeUndefined()

		const restored = resolveAndBindTaskApplicabilityOwned(id)
		expect(restored.decision.kind).toBe("ENGINEERING")
		expect(restored.ownership).not.toBe(first.ownership)
		// The previous occurrence's handle cannot release the restored binding.
		disposeTaskWorkLedgerBinding(id, first.ownership)
		expect(peekTaskApplicabilityOwnership(id)).toBe(restored.ownership)
		// Its own handle does.
		disposeTaskWorkLedgerBinding(id, restored.ownership)
		expect(peekTaskApplicability(id)).toBeUndefined()
		// Narrow view: only a valid record restores.
		expect(restoreTaskApplicabilityBinding(id)?.kind).toBe("ENGINEERING")
	})
})
