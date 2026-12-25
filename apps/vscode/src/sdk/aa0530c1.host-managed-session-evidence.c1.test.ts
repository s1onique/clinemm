/**
 * ACT-CLINEMM-AA-05-30-C1-HOST-MANAGED-SESSION-EVIDENCE-FORMAL-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01.
 *
 * W1 — PRODUCTION-SEAM QUALIFICATION WITNESSES (test-only; PRODUCTION_DELTA=NONE).
 *
 * This file changes NO production behaviour. It exercises the REAL incumbent
 * seams and records LITERAL observed values.
 *
 * The decisive question: is the host-managed session evidence store protected
 * because of its RESERVED IDENTITY, or only because it lies OUTSIDE the
 * authorized task repository?
 *
 * Disposable tmpdir fixtures ONLY.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { evaluateEditMutationScope } from "./editor-mutation-scope"
import { closeTWLEvidenceLocationGrants, openTWLEvidenceLocation } from "./task-work-ledger/evidence-location"
import { buildTaskWorkLedgerTool } from "./task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "./task-work-ledger/session-binding"

const disposables: string[] = []

function tempDir(prefix: string): string {
	const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
	disposables.push(dir)
	return dir
}

afterEach(() => {
	closeTWLEvidenceLocationGrants()
	while (disposables.length > 0) {
		const dir = disposables.pop() as string
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

function taskRepo(label: string): string {
	const repo = tempDir(`${label}-repo`)
	fs.mkdirSync(path.join(repo, ".git"), { recursive: true })
	fs.mkdirSync(path.join(repo, "docs"), { recursive: true })
	return repo
}

async function openLedger(label: string, workspaceRoots: readonly string[]): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${label}`,
		taskId: `session-${label}`,
		objective: "Qualify the host-managed session evidence contract",
		completionCondition: "The qualification is complete and accurate",
		items: [] as never,
		enabled: true,
		sessionsDir: tempDir(`${label}-sessions`),
		workspaceRoots,
	})
	expect(binding).not.toBeNull()
	return binding as TaskWorkLedgerSessionBinding
}

describe("AA-05-30-C1 P1 — structural premise: the store is never placed inside a workspace root", () => {
	it("P1a: a sessions dir INSIDE the workspace root is REFUSED a grant", () => {
		const repo = taskRepo("p1a")
		const sessionsInsideRepo = path.join(repo, ".host-sessions")
		fs.mkdirSync(sessionsInsideRepo, { recursive: true })
		const opened = openTWLEvidenceLocation({
			sessionId: "p1asession",
			sessionsDir: sessionsInsideRepo,
			workspaceRoots: [repo],
		})
		expect(opened.kind).not.toBe("granted")
	})

	it("P1b: a sessions dir OUTSIDE the workspace root is GRANTED", () => {
		const repo = taskRepo("p1b")
		const sessionsOutside = tempDir("p1b-sessions")
		const opened = openTWLEvidenceLocation({
			sessionId: "p1bsession",
			sessionsDir: sessionsOutside,
			workspaceRoots: [repo],
		})
		expect(opened.kind).toBe("granted")
		const storePath = opened.kind === "granted" ? opened.location.path : ""
		expect(storePath.startsWith(sessionsOutside)).toBe(true)
	})
})

describe("AA-05-30-C1 P2 — reservation premise: identity vs outside-repo scope", () => {
	it("P2a: a store-shaped directory INSIDE the authorized task repo is ADMITTED by the real edit route", async () => {
		const repo = taskRepo("p2a")
		// A host-managed-store-SHAPED entry that physically exists INSIDE the
		// authorized task repository — the geometry that obtains if the
		// session-data directory were configured inside a repo, or if a store
		// from an earlier session survived there.
		const storeShaped = path.join(repo, ".host-sessions", "p2a.evidence")
		fs.mkdirSync(storeShaped, { recursive: true })
		const probe = path.join(storeShaped, "note.md")

		const decision = await evaluateEditMutationScope("editor", { path: probe }, repo)
		expect(decision.admitted).toBe(true)
		expect(decision.classification).toBe("inside")
	})

	it("P2b: the SAME store shape outside the task repo is refused as external scope", async () => {
		const repo = taskRepo("p2b")
		const sessionsOutside = tempDir("p2b-sessions")
		const opened = openTWLEvidenceLocation({
			sessionId: "p2bsession",
			sessionsDir: sessionsOutside,
			workspaceRoots: [repo],
		})
		expect(opened.kind).toBe("granted")
		const storePath = opened.kind === "granted" ? opened.location.path : ""
		const decision = await evaluateEditMutationScope("editor", { path: path.join(storePath, "note.md") }, repo)
		expect(decision.admitted).toBe(false)
		expect(decision.classification).toBe("outside")
	})

	it("P2c: the refusal reason is the EXTERNAL-SCOPE reason, not a reserved-identity reason", async () => {
		const repo = taskRepo("p2c")
		const sessionsOutside = tempDir("p2c-sessions")
		const opened = openTWLEvidenceLocation({
			sessionId: "p2csession",
			sessionsDir: sessionsOutside,
			workspaceRoots: [repo],
		})
		const storePath = opened.kind === "granted" ? opened.location.path : ""
		const decision = await evaluateEditMutationScope("editor", { path: path.join(storePath, "x.md") }, repo)
		expect(decision.reason).toBe(
			"Edit refused: target is outside the task repository. Open or explicitly authorize that repository in a separate task.",
		)
		expect(decision.reason ?? "").not.toContain("session")
		expect(decision.reason ?? "").not.toContain("host-managed")
	})
})

describe("AA-05-30-C1 P3 — guidance flags rendered by the real inspect response", () => {
	it("P3a: the corrected reserved-store guidance is rendered and the old preference is absent", async () => {
		const repo = taskRepo("p3a")
		const binding = await openLedger("p3a", [repo])
		const tool = buildTaskWorkLedgerTool(binding, () => true)
		const raw = await tool.execute({ operation: "inspect", complete: true }, {} as never)
		const result = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown>
		const note = String(result.evidenceLocationsNote)

		// The corrected contract is present.
		expect(note).toContain("the session evidence store is HOST-MANAGED")
		expect(note).toContain("Do not list or probe it as a routine evidence workflow")
		expect(note).toContain("the task's designated project evidence location")
		expect(note).toContain("report the exact missing prerequisite")
		// The confirmed unwanted recommendation is GONE.
		expect(note).not.toContain("prefer the existing session-owned evidence directory")
		// Observation is not mutation authority.
		expect(note).toContain("Observation authority is not mutation authority")
	})
})
