/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R02) — THE ANSWER-DELIVERY JOURNEY.
 *
 * A root-only ANSWER-DELIVERY task (no artifact, no command) settles through
 * the incumbent semantic attestation path by citing the host-ACCEPTED answer
 * occurrence. No file is manufactured and no command is run.
 *
 * NEGATIVES: an answer reference cannot settle a machine/engineering condition
 * or a prose claim that is not the authorized answer-delivery condition, cannot
 * settle with unresolved children, and an unaccepted candidate does not resolve.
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
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const SESSION = "SESSION-C4-R02-JOURNEY"

let root = ""
let sessionsDir = ""
let workspace = ""

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-c4-r02-journey-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION)
	clearAcceptedAnswersForSession(SESSION)
	rmSync(root, { recursive: true, force: true })
})

async function attach(sessionId: string, completionCondition: string) {
	return attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Explain the difference between HTTP status codes 200, 201 and 204.",
		mode: "act",
		completionCondition,
		sessionsDir,
		workspaceRoots: [workspace],
		answerOccurrences: acceptedAnswerAuthorityForSession(sessionId),
	})
}

async function call(binding: NonNullable<Awaited<ReturnType<typeof attach>>>, input: Record<string, unknown>) {
	const tool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	return (await (tool as any).execute(input)) as Array<Record<string, unknown>>
}

const ACCEPTED_TEXT =
	"200 OK is a successful response with a body. 201 Created means a new resource was made. 204 No Content is success with no body."

function recordAccepted(occurrenceId: string, sessionId = SESSION): void {
	recordAcceptedAnswerFromEvent({
		sessionId,
		occurrenceId,
		event: { message: { content: [{ type: "text", text: ACCEPTED_TEXT }] as never }, finishReason: "stop" },
	})
}

describe("R02 JOURNEY — an answer-delivery root settles on the host-accepted answer", () => {
	it("settles the root by citing the accepted-answer occurrence (no file, no command)", async () => {
		const binding = await attach(SESSION, "answer-delivery")
		if (!binding) throw new Error("journey requires an attached TWL binding")
		expect(binding.coordinator.model().items.find((i) => i.itemId === "root")?.verificationCondition).toBe("answer-delivery")
		recordAccepted("occ-accepted")
		await call(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		// BEFORE settlement the C10 completion authority still HOLDS: the answer
		// is retained but the obligation is not yet discharged.
		expect(await taskWorkLedgerCompletionGate(SESSION)).toBeDefined()
		const attested = await call(binding, {
			operation: "attest_completion",
			itemId: "root",
			account: "The host accepted a nonempty final answer for this occurrence; the delivery condition holds.",
			evidenceRefs: ["answer-occurrence:occ-accepted"],
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		expect(attested[0].disposition).toBe("committed")
		const rootItem = binding.coordinator.model().items.find((i) => i.itemId === "root")
		expect(rootItem?.state).toBe("attested")
		// AFTER settlement the answer was the evidence that released C10 — the
		// completion authority is now satisfied (evidence precedes C10).
		expect(await taskWorkLedgerCompletionGate(SESSION)).toBeUndefined()
		const ledger = binding.coordinator.model()
		expect(ledger.status.kind).toBe("terminal")
		expect(ledger.status.disposition).toBe("completed")
	})
})

describe("R02 E07 NEGATIVES — an answer reference cannot discharge the wrong condition", () => {
	it("refuses an answer reference for a PROSE semantic condition that is not the typed answer-delivery condition", async () => {
		const binding = await attach(SESSION, "explain the rounding contract")
		if (!binding) throw new Error("negative requires an attached TWL binding")
		recordAccepted("occ-accepted")
		await call(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		const attested = await call(binding, {
			operation: "attest_completion",
			itemId: "root",
			account: "The answer was delivered so the rounding contract is explained.",
			evidenceRefs: ["answer-occurrence:occ-accepted"],
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		expect(attested[0].disposition).toBe("refused")
		expect(attested[0].reason).toBe("attestation_evidence_unresolved:root")
		expect(binding.coordinator.model().items.find((i) => i.itemId === "root")?.state).toBe("awaiting_verification")
	})

	it("refuses an answer reference for an artifact condition (no transcript substitution)", async () => {
		const artifact = join(workspace, "report.txt")
		writeFileSync(artifact, "ok")
		const binding = await attach(SESSION, `exists:${artifact}`)
		if (!binding) throw new Error("negative requires an attached TWL binding")
		recordAccepted("occ-accepted")
		await call(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		const attested = await call(binding, {
			operation: "attest_completion",
			itemId: "root",
			account: "The answer was delivered so the artifact condition holds.",
			evidenceRefs: ["answer-occurrence:occ-accepted"],
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		// The host-verification obligation is not attestable at all, and the
		// answer reference cannot resolve for it either.
		expect(attested[0].disposition).toBe("refused")
	})

	it("refuses with an unresolved mandatory child (answer cannot settle outstanding work)", async () => {
		const binding = await attach(SESSION, "answer-delivery")
		if (!binding) throw new Error("negative requires an attached TWL binding")
		await call(binding, {
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			items: [
				{
					itemId: "docs",
					title: "explain the rounding contract",
					verificationCondition: "the docs explain the rounding contract",
					assuranceRequirement: "semantic_attestation",
				},
			],
		})
		recordAccepted("occ-accepted")
		await call(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		const attested = await call(binding, {
			operation: "attest_completion",
			itemId: "root",
			account: "The answer was delivered so the whole task is complete.",
			evidenceRefs: ["answer-occurrence:occ-accepted"],
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		expect(attested[0].disposition).toBe("refused")
		expect(String(attested[0].reason)).toMatch(/^unresolved_children:root/)
	})

	it("an UNACCEPTED candidate (truncated stop) does not resolve", async () => {
		const binding = await attach(SESSION, "answer-delivery")
		if (!binding) throw new Error("negative requires an attached TWL binding")
		recordAcceptedAnswerFromEvent({
			sessionId: SESSION,
			occurrenceId: "occ-truncated",
			event: { message: { content: [{ type: "text", text: "partial..." }] as never }, finishReason: "max-tokens" },
		})
		await call(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		const attested = await call(binding, {
			operation: "attest_completion",
			itemId: "root",
			account: "A truncated answer was produced.",
			evidenceRefs: ["answer-occurrence:occ-truncated"],
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		expect(attested[0].disposition).toBe("refused")
		expect(attested[0].reason).toBe("attestation_evidence_unresolved:root")
	})
})
