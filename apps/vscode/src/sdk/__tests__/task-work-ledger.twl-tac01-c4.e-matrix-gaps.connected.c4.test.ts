/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (c4-connected-e) — THE CONNECTED E-MATRIX GAPS.
 *
 * Three E-IDs had no dedicated connected witness on the committed subject:
 *   E01 — the TWL-OFF incumbent control for the answer-delivery prompt;
 *   E03 — a READ_ONLY repository inquiry: no automatic build/check, and the
 *         transcript is NOT a substitute for repository-fact evidence;
 *   E05 — an EXPLICIT mandatory qualifier against a no-command scope: the
 *         committed requirement is CONSERVED, no verifier is launched by an
 *         answer, and no completion is falsely qualified.
 *
 * REAL SEAMS: `attachTaskWorkLedgerForStartedSession`, `createTaskWorkLedgerTool`,
 * the accepted-answer authority and `taskWorkLedgerCompletionGate`.
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (NOT a live installed-extension trace).
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	acceptedAnswerAuthorityForSession,
	clearAcceptedAnswersForSession,
	recordAcceptedAnswerFromEvent,
} from "../task-work-ledger/accepted-answer-authority"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const SESSION = "SESSION-C4-E-GAPS"
const ACCEPTED_TEXT = "200 OK carries a body. 201 Created means a new resource was made. 204 No Content carries no body."

let root = ""
let sessionsDir = ""
let workspace = ""

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-c4-e-gaps-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	delete process.env.CLINEMM_TWL_TASK_SCOPE
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION)
	clearAcceptedAnswersForSession(SESSION)
	delete process.env.CLINEMM_TWL_TASK_SCOPE
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	rmSync(root, { recursive: true, force: true })
})

type AttachInput = Parameters<typeof attachTaskWorkLedgerForStartedSession>[0]

function attachInput(sessionId: string, completionCondition: string, extra: Partial<AttachInput> = {}): AttachInput {
	return {
		sessionId,
		objective: "Explain the difference between HTTP status codes 200, 201 and 204.",
		mode: "act",
		completionCondition,
		sessionsDir,
		workspaceRoots: [workspace],
		answerOccurrences: acceptedAnswerAuthorityForSession(sessionId),
		...extra,
	}
}

async function attach(sessionId: string, completionCondition: string, extra: Partial<AttachInput> = {}) {
	return attachTaskWorkLedgerForStartedSession(attachInput(sessionId, completionCondition, extra))
}

function recordAccepted(occurrenceId: string, sessionId = SESSION): void {
	recordAcceptedAnswerFromEvent({
		sessionId,
		occurrenceId,
		event: { message: { content: [{ type: "text", text: ACCEPTED_TEXT }] as never }, finishReason: "stop" },
	})
}

async function call(
	binding: NonNullable<Awaited<ReturnType<typeof attach>>>,
	input: Record<string, unknown>,
): Promise<Array<Record<string, unknown>>> {
	const tool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	return (await (tool as any).execute(input)) as Array<Record<string, unknown>>
}

describe("E01 — TWL-OFF incumbent control", () => {
	it("with the ledger carrier OFF there is no TWL binding and no TWL completion gate", async () => {
		delete process.env.CLINEMM_TASK_WORK_LEDGER
		const binding = await attach(SESSION, "answer-delivery")
		expect(binding).toBeNull()
		expect(getTaskWorkLedgerBinding(SESSION)).toBeUndefined()
		expect(await taskWorkLedgerCompletionGate(SESSION)).toBeUndefined()
	})
})

describe("E03 — READ_ONLY repository inquiry", () => {
	it("commits NO automatic engineering obligation, and the transcript cannot settle a repository-fact claim", async () => {
		process.env.CLINEMM_TWL_TASK_SCOPE = "read-only"
		writeFileSync(
			join(workspace, "package.json"),
			`${JSON.stringify({ name: "subject", scripts: { "verify:repository-hygiene": "bun run hygiene" } }, null, 2)}\n`,
		)
		const binding = await attach(SESSION, "the repository declares a verify:repository-hygiene script")
		if (!binding) throw new Error("E03 requires an attached TWL binding")

		const executable = binding.coordinator
			.model()
			.items.filter((item) => item.assuranceRequirement === "executable_verification")
			.map((item) => item.itemId)
		expect(executable).toEqual([])

		recordAccepted("occ-readonly")
		await call(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		const attested = await call(binding, {
			operation: "attest_completion",
			itemId: "root",
			account: "The answer says the repository declares the script.",
			evidenceRefs: ["answer-occurrence:occ-readonly"],
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		// A repository-fact claim is NOT the typed answer-delivery condition.
		expect(attested[0].disposition).toBe("refused")
		expect(String(attested[0].reason)).toContain("attestation_evidence_unresolved")
	})
})

describe("E05 — explicit mandatory qualifier vs no-command conflict", () => {
	it("conserves the explicit mandatory qualifier, launches NO verifier, and never falsely qualifies completion", async () => {
		process.env.CLINEMM_TWL_TASK_SCOPE = "answer-only"
		const binding = await attach(SESSION, "answer-delivery", {
			taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		})
		if (!binding) throw new Error("E05 requires an attached TWL binding")

		// The EXPLICIT mandatory qualifier is CONSERVED — the no-command scope
		// does not erase it.
		expect(binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		recordAccepted("occ-conflict")
		await call(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		await call(binding, {
			operation: "attest_completion",
			itemId: "root",
			account: "The answer was delivered.",
			evidenceRefs: ["answer-occurrence:occ-conflict"],
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})

		// NO falsely qualified completion: the task-level qualification is
		// UNSATISFIED, so the TWL completion gate STILL HOLDS and no terminal
		// `completed` disposition was committed.
		expect(await taskWorkLedgerCompletionGate(SESSION)).toBeDefined()
		const model = binding.coordinator.model()
		expect(model.status.kind).not.toBe("terminal")
		expect(model.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
	})
})
