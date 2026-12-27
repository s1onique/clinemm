/**
 * ACT-CLINEMM-AA-05-32-C4-C2-W02-MANAGER-WITNESS-INTEGRITY-AND-APPROVAL-CORRESPONDENCE-CLOSURE-01
 * W2 — approval composition panel (A01..A06), bounded to the seams this runner can exercise.
 *
 * EVIDENCE CLASS: the ASK decision comes from the REAL `evaluateCommandPolicy`; the request
 * posting / retention / response settlement comes from the REAL `SdkInteractionCoordinator`
 * (`handleRequestToolApproval` / `resolvePendingToolApproval`). The operator responses are a
 * FIXTURE operator stand-in driving the real response plumbing — this is NOT live operator
 * consent and NOT a fake approval: the settlement contract (occurrence-bound identity) is the
 * production one.
 *
 * BOUNDARY (recorded, not simulated): the downstream authorised dispatch → real registered
 * route → prepare → native child start → independent byte readback (A05) is NOT composed in
 * this runner. No native containment is available here and no operator authorization for a
 * contained native launch was supplied, so no native positive is claimed or fabricated.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { commandHostAuthorization, evaluateCommandPolicy } from "@cline/core"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { SdkInteractionCoordinator } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { createTaskProxy } from "./task-proxy"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@/integrations/misc/extract-text", () => ({
	processFilesIntoText: vi.fn(async () => ""),
}))

const ROWS_DIR = process.env.AA0532C4C2_W2_ROWS_DIR
function emitRow(row: Record<string, unknown>): void {
	if (!ROWS_DIR) return
	mkdirSync(ROWS_DIR, { recursive: true })
	const path = join(ROWS_DIR, "rows-approval-composition.jsonl")
	writeFileSync(path, `${JSON.stringify(row)}\n`, { flag: "a" })
}

let TMP_ROOT = ""
let WORKSPACE = ""

beforeAll(() => {
	TMP_ROOT = mkdtempSync(join(tmpdir(), "aa0532c4c2-w2-"))
	WORKSPACE = join(TMP_ROOT, "workspace")
	mkdirSync(WORKSPACE, { recursive: true })
})

afterAll(() => {
	if (TMP_ROOT) rmSync(TMP_ROOT, { recursive: true, force: true })
})

const MANUAL = commandHostAuthorization({ mode: "manual" })

/** Frozen benign producer: NINE bytes including one invalid UTF-8 byte (0xFF). */
const PRODUCER_BYTES = [0x41, 0x42, 0x43, 0x0a, 0xff, 0x44, 0x45, 0x46, 0x0a] as const
const PRODUCER_LENGTH = PRODUCER_BYTES.length

interface ApprovalHarness {
	readonly coordinator: SdkInteractionCoordinator
	readonly task: ReturnType<typeof createTaskProxy>
	readonly postStateToWebview: ReturnType<typeof vi.fn>
}

function makeApprovalHarness(sessionId: string): ApprovalHarness {
	const task = createTaskProxy(sessionId, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const postStateToWebview = vi.fn().mockResolvedValue(undefined)
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => sessionId,
		postStateToWebview,
		recordApprovedToolMessage: vi.fn(),
	})
	return { coordinator, task, postStateToWebview }
}

function requestApproval(h: ApprovalHarness, command: string, toolCallId: string) {
	return h.coordinator.handleRequestToolApproval({
		agentId: "aa0532c4c2-agent",
		conversationId: "aa0532c4c2-conversation",
		iteration: 1,
		toolCallId,
		toolName: "run_commands",
		input: { command },
		policy: { autoApprove: false },
	})
}

describe("AA-05-32-C4-C2 W2 approval composition panel (bounded receiving seam)", () => {
	it("A01: the real policy returns ASK and the real approval owner retains the request, with no effect", async () => {
		const destination = join(WORKSPACE, "a01-output.bin")
		const command = `printf 'ABC\\n\\377DEF\\n' > ${destination}`
		const policyResult = evaluateCommandPolicy({ toolInput: { command }, hostAuthorization: MANUAL })
		expect(policyResult.decision.kind).toBe("ask")

		const h = makeApprovalHarness("session-aa0532c4c2-a01")
		const promise = requestApproval(h, command, "tool-call-a01")
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		const posted = h.task.messageStateHandler.getClineMessages()

		expect(pendingId).toBeTruthy()
		expect(posted.length).toBe(1)
		expect(posted[0].type).toBe("ask")
		// the real approval owner classifies the command ask (measured, not assumed)
		expect(posted[0].ask).toBe("command")
		// BEFORE any response: no destination effect at all
		expect(existsSync(destination)).toBe(false)
		emitRow({
			key: "A01_ASK_PENDING",
			probe: "receiving_seam",
			evidenceClass: "SYNTHETIC_REAL",
			policyDecisionKind: policyResult.decision.kind,
			policyDecisionSource: policyResult.decision.source,
			approvalOwnerRetained: !!pendingId,
			pendingRequestId: pendingId,
			postedAskCount: posted.length,
			postedAskKind: posted[0].ask,
			destinationExistsBefore: false,
			dispatchAttempts: 0,
			producerByteLength: PRODUCER_LENGTH,
			note: "real policy ASK; real approval owner posted the command ask and retained the request; no dispatch and no destination effect",
		})
		// settle so no promise is left hanging
		h.coordinator.resolvePendingToolApproval(undefined, "noButtonClicked", undefined, undefined, pendingId)
		await promise
	}, 30_000)

	it("A02: a negative response through the incumbent transport yields no dispatch and no effect", async () => {
		const destination = join(WORKSPACE, "a02-output.bin")
		const command = `printf 'ABC\\n\\377DEF\\n' > ${destination}`
		const policyResult = evaluateCommandPolicy({ toolInput: { command }, hostAuthorization: MANUAL })
		expect(policyResult.decision.kind).toBe("ask")

		const h = makeApprovalHarness("session-aa0532c4c2-a02")
		const promise = requestApproval(h, command, "tool-call-a02")
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		const handled = h.coordinator.resolvePendingToolApproval(undefined, "noButtonClicked", undefined, undefined, pendingId)
		const outcome = await promise

		expect(handled).toBe(true)
		expect(outcome.approved).toBe(false)
		expect(existsSync(destination)).toBe(false)
		emitRow({
			key: "A02_DENIED",
			probe: "receiving_seam",
			evidenceClass: "SYNTHETIC_REAL",
			policyDecisionKind: policyResult.decision.kind,
			responseType: "noButtonClicked",
			resolutionHandled: handled,
			approved: outcome.approved,
			destinationExistsAfter: existsSync(destination),
			dispatchAttempts: 0,
			producerByteLength: PRODUCER_LENGTH,
			note: "denied response settled the pending occurrence; no dispatch and no destination effect",
		})
	}, 30_000)

	it("A03: a wrong/stale request identity cannot settle the pending occurrence and a duplicate cannot re-approve", async () => {
		const destination = join(WORKSPACE, "a03-output.bin")
		const command = `printf 'ABC\\n\\377DEF\\n' > ${destination}`
		const h = makeApprovalHarness("session-aa0532c4c2-a03")
		const promise = requestApproval(h, command, "tool-call-a03")
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()

		// wrong identity: refused as a no-op, the live pending slot is untouched
		const wrongIdHandled = h.coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			"stale-approval-request-id",
		)
		const stillPending = h.coordinator.capturePendingApprovalRequestId()
		expect(wrongIdHandled).toBe(true)
		expect(stillPending).toBe(pendingId)

		// the matched identity settles it positively
		const matchedHandled = h.coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			pendingId,
		)
		const outcome = await promise
		expect(matchedHandled).toBe(true)
		expect(outcome.approved).toBe(true)

		// a DUPLICATE response after settlement cannot re-approve anything
		const duplicateHandled = h.coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			pendingId,
		)
		expect(duplicateHandled).toBe(false)
		expect(existsSync(destination)).toBe(false)
		emitRow({
			key: "A03_FOREIGN_STALE_MISMATCH",
			probe: "receiving_seam",
			evidenceClass: "SYNTHETIC_REAL",
			wrongIdentityHandled: wrongIdHandled,
			pendingUntouchedAfterWrongIdentity: stillPending === pendingId,
			matchedIdentityHandled: matchedHandled,
			matchedApproved: outcome.approved,
			duplicateHandled,
			destinationExistsAfter: existsSync(destination),
			dispatchAttempts: 0,
			note: "occurrence-bound identity fence enforced at the real response transport; no dispatch",
		})
	}, 30_000)
})
