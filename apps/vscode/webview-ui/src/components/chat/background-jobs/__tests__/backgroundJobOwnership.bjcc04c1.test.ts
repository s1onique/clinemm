/**
 * ACT-CLINEMM-BJCC-04-C1 (W0/W1/W2) — PURE-SELECTOR OWNERSHIP WITNESSES.
 *
 * Mandatory discriminators for the ownership/cancellation closure, exercised on
 * the REAL pure selector. The connected host→webview chain has its own witness
 * (`backgroundJobPanel.connected.bjcc04c1.test.tsx`) that does NOT mock the
 * state hook.
 */
import type { ClineMessage, QueuedPrompt } from "@shared/ExtensionMessage"
import { describe, expect, it } from "vitest"
import { projectBackgroundJobPanel } from "../backgroundJobPanelProjection"

const SESSION_A = "session-a"
const SESSION_B = "session-b"

/** The host's own structured command result envelope for a job. */
function commandRow(jobId: string): ClineMessage {
	return {
		ts: 1,
		type: "say",
		say: "command",
		text: `sleep 600\nOutput:\n{"status":"running","jobId":"${jobId}","elapsedMs":1,"stdout":""}`,
		commandCompleted: false,
		commandExecutionDisposition: "backgrounded",
	}
}

/** Ordinary prose that merely MENTIONS a job identity. */
function prose(jobId: string, say: "user_feedback" | "text"): ClineMessage {
	return { ts: 2, type: "say", say, text: `please look at {"jobId":"${jobId}"} when you get a chance` }
}

function wake(jobId: string): QueuedPrompt {
	return { id: `wake-${jobId}`, prompt: "terminal wake", delivery: "queue", attachmentCount: 0, jobId }
}

function project(input: Parameters<typeof projectBackgroundJobPanel>[0]) {
	return projectBackgroundJobPanel({
		backgroundCommandActiveSessionId: SESSION_A,
		...input,
	})
}

describe("BJCC-04-C1 / W1 — ownership decides scope, not `running`", () => {
	it("OWN_RUNNING_JOB_VISIBLE: a running job owned by THIS session is shown and cancellable", () => {
		const p = project({
			backgroundCommandJobStates: { cmd_own: "running" },
			backgroundCommandJobOwnerSessionIds: { cmd_own: SESSION_A },
			taskMessages: [],
		})
		expect(p.rows.map((r) => r.jobId)).toEqual(["cmd_own"])
		expect(p.runningRows[0]?.ownerScope).toBe("active_session")
		expect(p.rows[0]?.canCancel).toBe(true)
		expect(p.summary.foreignJobCount).toBe(0)
	})

	it("FOREIGN_RUNNING_JOB_CORRECTLY_SCOPED: a running job owned by ANOTHER session is excluded", () => {
		const p = project({
			backgroundCommandJobStates: { cmd_foreign: "running" },
			backgroundCommandJobOwnerSessionIds: { cmd_foreign: SESSION_B },
			taskMessages: [],
		})
		expect(p.rows).toEqual([])
		expect(p.summary.runningCount).toBe(0)
		expect(p.summary.foreignJobCount).toBe(1)
	})

	it("FOREIGN_UNAUTHORIZED_CANCEL_REJECTED: no cancellable row for a foreign identity, even when the transcript carries it", () => {
		const p = project({
			backgroundCommandJobStates: { cmd_foreign: "running" },
			backgroundCommandJobOwnerSessionIds: { cmd_foreign: SESSION_B },
			taskMessages: [commandRow("cmd_foreign")],
		})
		expect(p.rows.filter((r) => r.canCancel)).toEqual([])
		expect(p.summary.foreignJobCount).toBe(1)
	})

	it("an UNPUBLISHED owner stays visible but unclassified, preserving legitimate cancellation", () => {
		const p = project({
			backgroundCommandJobStates: { cmd_unowned: "running" },
			backgroundCommandJobOwnerSessionIds: {},
			taskMessages: [],
		})
		expect(p.rows[0]?.ownerScope).toBe("unknown")
		// The HOST mutation boundary is the cancellation authority.
		expect(p.rows[0]?.canCancel).toBe(true)
	})
})

describe("BJCC-04-C1 / W1 — transcript association", () => {
	it("FOREIGN_JOB_TEXT_REFERENCE_NOT_AUTHORITY: operator prose confers nothing", () => {
		const p = project({
			backgroundCommandJobStates: { cmd_mentioned: "exited" },
			backgroundCommandJobOwnerSessionIds: { cmd_mentioned: SESSION_A },
			taskMessages: [prose("cmd_mentioned", "user_feedback")],
		})
		expect(p.rows).toEqual([])
		expect(p.summary.terminalCount).toBe(0)
	})

	it("FOREIGN_JOB_TEXT_REFERENCE_NOT_AUTHORITY: assistant prose confers nothing", () => {
		const p = project({
			backgroundCommandJobStates: { cmd_mentioned: "exited" },
			backgroundCommandJobOwnerSessionIds: { cmd_mentioned: SESSION_A },
			taskMessages: [prose("cmd_mentioned", "text")],
		})
		expect(p.rows).toEqual([])
	})

	it("the STRUCTURED command envelope IS the legitimate correlation authority", () => {
		const p = project({
			backgroundCommandJobStates: { cmd_env: "exited" },
			backgroundCommandJobOwnerSessionIds: { cmd_env: SESSION_A },
			taskMessages: [commandRow("cmd_env")],
		})
		expect(p.rows.map((r) => r.jobId)).toEqual(["cmd_env"])
		expect(p.summary.terminalCount).toBe(1)
	})
})
