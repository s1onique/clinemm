/**
 * ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 (W3) — the HOST
 * PUBLICATION-BOUNDARY qualification.
 *
 * WHAT IS EXERCISED HERE. The REAL production publication seam:
 *
 *   openTaskWorkLedgerBinding(...)        [REAL — attaches a ledger to a session]
 *     -> the REAL compiled Elm kernel      [REAL — the SOLE transition authority]
 *       -> taskWorkLedgerProgressForSession(...)  [REAL — what the controller publishes]
 *
 * `taskWorkLedgerProgressForSession` is the exact function the production
 * state publication calls
 * (`SdkController.getStateToPostToWebview()`), so the value these witnesses
 * observe IS the value that reaches the webview. No part of the production
 * publication path is re-implemented here.
 *
 * WHAT IS PROVEN.
 *
 *   PUB-01  a COMMITTED revision reaches the published value: the published
 *           progress reports the revision the ledger actually committed.
 *   PUB-02  TASK ISOLATION: task A's progress can never appear for task B.
 *   PUB-03  SWITCHING TO A NON-TWL TASK removes the previous progress: the
 *           publication seam reports NO value for a session without a ledger
 *           (it never falls back to another session's value).
 *   PUB-04  a QUANTUM transition does not manufacture engineering settlement:
 *           charging a round moves the quantum and nothing else.
 *   PUB-05  RESTORATION is independent of runtime completion: a reopened
 *           ledger conserves its engineering accounting and reports the
 *           suspended phase.
 *   PUB-06  a TERMINAL DISPOSITION is published independently of runtime
 *           completion: the terminal phase and disposition reach the wire.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { getStateToPostToWebviewSignature } from "../__tests__/sdk-controller-signature-probes"
import { defaultVerificationDeps } from "./host-verification"
import { disposeTaskWorkLedgerBinding, openTaskWorkLedgerBinding, taskWorkLedgerProgressForSession } from "./session-host"
import { SidecarTWLSnapshotStore } from "./snapshot-store"

let root = ""
let sessionsDir = ""
let workspace = ""

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-publication-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	writeFileSync(join(workspace, "report.md"), "| R1 | ok |\n")
})

afterEach(() => {
	disposeTaskWorkLedgerBinding("session-a")
	disposeTaskWorkLedgerBinding("session-b")
	rmSync(root, { recursive: true, force: true })
})

/** The machine-checkable condition the fixture's report satisfies. */
const structureCondition = () => `structure:${join(workspace, "report.md")}:| R1 |`

/**
 * Attach a REAL ledger to a session through the production seam.
 */
async function attachLedger(sessionId: string, taskId: string) {
	const binding = await openTaskWorkLedgerBinding({
		sessionId,
		taskId,
		objective: "deliver the report",
		completionCondition: structureCondition(),
		roundLimit: 8,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		verificationDeps: defaultVerificationDeps([workspace]),
		enabled: true,
	})
	if (!binding) throw new Error("the production seam did not attach a ledger")
	return binding
}

describe("ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 (W3) / host publication boundary", () => {
	it("PUB-01: a COMMITTED revision reaches the published value", async () => {
		const binding = await attachLedger("session-a", "task-a")
		try {
			await binding.coordinator.proposeBreakdown("root", [
				{ itemId: "child", title: "write the report", verificationCondition: structureCondition() },
			])
			await binding.coordinator.selectItem("child")
			await binding.coordinator.verifyItem("child")
			const published = taskWorkLedgerProgressForSession("session-a")
			// The published value reports the revision the ledger COMMITTED.
			expect(published).toBeDefined()
			expect(published?.revision).toBe(binding.coordinator.committedRevision())
			expect(published?.taskId).toBe("task-a")
			expect(published?.sessionId).toBe("session-a")
			// ...and the settlement reflects the host-verified disposition.
			expect(published?.settlement.status).toBe("known")
		} finally {
			disposeTaskWorkLedgerBinding("session-a")
		}
	})

	it("PUB-02: task A's progress can NEVER appear for task B", async () => {
		const a = await attachLedger("session-a", "task-a")
		const b = await attachLedger("session-b", "task-b")
		try {
			await a.coordinator.proposeBreakdown("root", [
				{ itemId: "child", title: "write the report", verificationCondition: structureCondition() },
			])
			await a.coordinator.selectItem("child")
			await a.coordinator.verifyItem("child")
			const publishedA = taskWorkLedgerProgressForSession("session-a")
			const publishedB = taskWorkLedgerProgressForSession("session-b")
			expect(publishedA?.taskId).toBe("task-a")
			expect(publishedB?.taskId).toBe("task-b")
			// Task B's publication is B's own — never task A's numbers.
			expect(publishedB?.sessionId).not.toBe(publishedA?.sessionId)
			const settledA = publishedA?.obligations.settled
			const settledB = publishedB?.obligations.settled
			expect(settledA?.status).toBe("known")
			expect(settledB?.status).toBe("known")
			if (settledA?.status === "known" && settledB?.status === "known") {
				expect(settledB.value).toBe(0)
				expect(settledA.value).toBeGreaterThan(0)
			}
		} finally {
			disposeTaskWorkLedgerBinding("session-a")
			disposeTaskWorkLedgerBinding("session-b")
		}
	})

	it("PUB-03: switching to a NON-TWL task removes the previous progress", async () => {
		await attachLedger("session-a", "task-a")
		try {
			// Task A has a ledger: the publication seam reports its progress.
			expect(taskWorkLedgerProgressForSession("session-a")).toBeDefined()
			// The NEXT task has NO ledger (TWL is not in use for it): the
			// publication seam reports NO value — it never falls back to the
			// previous task's progress.
			expect(taskWorkLedgerProgressForSession("session-b")).toBeUndefined()
			expect(taskWorkLedgerProgressForSession(undefined)).toBeUndefined()
		} finally {
			disposeTaskWorkLedgerBinding("session-a")
		}
	})

	it("PUB-04: a QUANTUM transition does not manufacture engineering settlement", async () => {
		const binding = await attachLedger("session-a", "task-a")
		try {
			await binding.coordinator.proposeBreakdown("root", [{ itemId: "child", title: "write the report" }])
			await binding.coordinator.selectItem("child")
			const before = taskWorkLedgerProgressForSession("session-a")
			await binding.coordinator.recordRound("child", "round-1")
			const after = taskWorkLedgerProgressForSession("session-a")
			// The SCHEDULING accounting moved...
			expect(after?.quantum.roundsUsed.status).toBe("known")
			if (before?.quantum.roundsUsed.status === "known" && after?.quantum.roundsUsed.status === "known") {
				expect(after.quantum.roundsUsed.value).toBe(before.quantum.roundsUsed.value + 1)
			}
			// ...and the ENGINEERING settlement did not.
			expect(after?.obligations).toEqual(before?.obligations)
			expect(after?.settlement).toEqual(before?.settlement)
		} finally {
			disposeTaskWorkLedgerBinding("session-a")
		}
	})

	it("PUB-05: RESTORATION is independent of runtime completion", async () => {
		const binding = await attachLedger("session-a", "task-a")
		let before: ReturnType<typeof taskWorkLedgerProgressForSession>
		try {
			await binding.coordinator.proposeBreakdown("root", [
				{ itemId: "child", title: "write the report", verificationCondition: structureCondition() },
			])
			await binding.coordinator.selectItem("child")
			await binding.coordinator.verifyItem("child")
			before = taskWorkLedgerProgressForSession("session-a")
		} finally {
			disposeTaskWorkLedgerBinding("session-a")
		}
		// Reopen the SAME durable sidecar through the PRODUCTION seam.
		const restored = await attachLedger("session-a", "task-a")
		try {
			expect(restored.restored).toBe(true)
			const after = taskWorkLedgerProgressForSession("session-a")
			// The ENGINEERING accounting is conserved across the restart...
			expect(after?.obligations).toEqual(before?.obligations)
			expect(after?.revision).toBe(before?.revision)
			// ...but the EXECUTION view is deliberately NOT restored: the
			// kernel suspends the ledger, because resuming execution must be
			// its own explicit transition.
			expect(after?.phase).toBe("suspended")
			expect(after?.currentItem).toBeNull()
		} finally {
			disposeTaskWorkLedgerBinding("session-a")
		}
	})

	it("PUB-06: a TERMINAL DISPOSITION is published independently of runtime completion", async () => {
		const binding = await attachLedger("session-a", "task-a")
		try {
			await binding.coordinator.proposeBreakdown("root", [{ itemId: "child", title: "write the report" }])
			await binding.coordinator.cancel("the operator cancelled the task")
			const published = taskWorkLedgerProgressForSession("session-a")
			// The terminal disposition reaches the published value.
			expect(published?.phase).toBe("terminal")
			expect(published?.terminal).toBeTruthy()
		} finally {
			disposeTaskWorkLedgerBinding("session-a")
		}
	})

	it("PUB-07: the production state publication reads the ACTIVE session's ledger", () => {
		// The publication trigger itself: the canonical state producer must
		// derive the progress from the ACTIVE session, so the published
		// value can never be another task's progress. This pins the
		// existing publication trigger (it is NOT changed by this ACT) and
		// proves there is no second, independently maintained progress
		// channel.
		const source = readFileSync(resolve(__dirname, "../SdkController.ts"), "utf8")
		const start = source.indexOf(getStateToPostToWebviewSignature())
		expect(start).toBeGreaterThanOrEqual(0)
		const body = source.slice(start)
		expect(body).toMatch(
			/twlProgress:\s*taskWorkLedgerProgressForSession\(this\.sessions\.getActiveSession\(\)\?\.sessionId\)/,
		)
		// The publication is a plain read of the live binding: there is no
		// event bus, no polling and no timer for the progress field.
		expect(body).not.toMatch(/setInterval\([^)]*twl/i)
		expect(body).not.toMatch(/twlProgress\s*=\s*this\./)
	})
})
