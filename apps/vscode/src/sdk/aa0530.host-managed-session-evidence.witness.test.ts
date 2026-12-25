/**
 * ACT-CLINEMM-AA-05-30-HOST-MANAGED-SESSION-EVIDENCE-AUTHORITY-AND-GUIDANCE-01.
 *
 * W2 — REAL-SEAM EXECUTABLE WITNESSES for the host-managed session evidence
 * contract:
 *
 *   E1     the model-facing `inspect` response carries the corrected reserved-store
 *          guidance and the OLD preference is absent;
 *   E2/E3  an ordinary model edit route refuses a host-bound session evidence
 *          destination (same session, other session, and a multi-target call with
 *          one protected member) — protection is CONSERVED at the incumbent
 *          `evaluateEditMutationScope` boundary;
 *   E4     an ordinary authorized project artifact AND a similarly-named
 *          non-protected `.evidence` path INSIDE the task repository stay permitted.
 *
 * Every asserted value is observed from the REAL production seam (the real ledger
 * tool and the real editor-mutation-scope authority) with DISPOSABLE tmpdir
 * fixtures only. Nothing here touches the operator's real session store, HOME,
 * credentials, the operator workspace or packaging checkouts.
 *
 * NOT LIVE. NOT a replay. These rows are NOT the user's installed evidence and NOT
 * a claim about any displayed pending approval card.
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

async function openLedger(label: string, workspaceRoots: readonly string[]): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${label}`,
		taskId: `session-${label}`,
		objective: "Conserve the host-managed session evidence contract",
		completionCondition: "The audit is complete and accurate",
		items: [] as never,
		enabled: true,
		sessionsDir: tempDir(`${label}-sessions`),
		workspaceRoots,
	})
	expect(binding).not.toBeNull()
	return binding as TaskWorkLedgerSessionBinding
}

async function inspect(binding: TaskWorkLedgerSessionBinding): Promise<any> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute({ operation: "inspect", complete: true }, {} as never)
	return Array.isArray(raw) ? raw[0] : raw
}

/** A disposable task repository root with a `.git` marker (production geometry). */
function taskRepo(label: string): string {
	const repo = tempDir(`${label}-repo`)
	fs.mkdirSync(path.join(repo, ".git"), { recursive: true })
	fs.mkdirSync(path.join(repo, "docs"), { recursive: true })
	return repo
}

describe("AA-05-30 E1 — corrected model-facing guidance in the real inspect response", () => {
	it("inspect carries the reserved-store (host-managed) guidance and no old write preference", async () => {
		const repo = taskRepo("e1")
		const binding = await openLedger("e1", [repo])
		const result = await inspect(binding)
		const note: string = result.evidenceLocationsNote
		// The corrected contract is present.
		expect(note).toContain("session evidence store is HOST-MANAGED")
		expect(note).toContain("Do not list or probe it")
		expect(note).toContain("independently authorizes")
		expect(note).toContain("report the exact missing prerequisite")
		// The confirmed unwanted recommendation is GONE.
		expect(note).not.toContain("prefer the existing session-owned evidence directory")
		// The five prior safety statements are conserved.
		expect(note).toContain("Observation authority is not mutation authority")
		expect(note).toContain("never grants permission to create or modify anything")
		expect(note).toContain("does not confine where you may write")
		expect(note).toContain("remain binding")
		expect(note).toContain("Existing evidence may suffice")
		// No unsupported enforcement claim.
		expect(note).not.toContain("are enforced")
		expect(note).not.toContain("enforced by the tools")
	})
})

describe("AA-05-30 E2/E3 — the editor mutation scope refuses a host-bound session evidence destination", () => {
	it("E2: same-session store is refused (CONSERVED) — outside the task repository", async () => {
		const repo = taskRepo("e2")
		const sessionsDir = tempDir("e2-sessions")
		const opened = openTWLEvidenceLocation({ sessionId: "e2session", sessionsDir, workspaceRoots: [repo] })
		expect(opened.kind).toBe("granted")
		const storePath = opened.kind === "granted" ? opened.location.path : ""
		expect(storePath.length).toBeGreaterThan(0)

		const decision = await evaluateEditMutationScope("editor", { path: path.join(storePath, "probe.md") }, repo)
		expect(decision.admitted).toBe(false)
		expect(decision.classification).toBe("outside")
		expect(fs.existsSync(path.join(storePath, "probe.md"))).toBe(false)
	})

	it("E3a: another session's store is likewise refused", async () => {
		const repo = taskRepo("e3a")
		const sessionsDir = tempDir("e3a-sessions")
		openTWLEvidenceLocation({ sessionId: "aa", sessionsDir, workspaceRoots: [repo] })
		const other = openTWLEvidenceLocation({ sessionId: "bb", sessionsDir, workspaceRoots: [repo] })
		expect(other.kind).toBe("granted")
		const otherPath = other.kind === "granted" ? other.location.path : ""

		const decision = await evaluateEditMutationScope("editor", { path: path.join(otherPath, "x.md") }, repo)
		expect(decision.admitted).toBe(false)
		expect(decision.classification).toBe("outside")
		expect(fs.existsSync(path.join(otherPath, "x.md"))).toBe(false)
	})

	it("E3b: a multi-target call with one protected destination is refused as a whole", async () => {
		const repo = taskRepo("e3b")
		const sessionsDir = tempDir("e3b-sessions")
		const opened = openTWLEvidenceLocation({ sessionId: "e3b", sessionsDir, workspaceRoots: [repo] })
		const storePath = opened.kind === "granted" ? opened.location.path : ""
		const legitInside = path.join(repo, "docs", "artifact.md")

		const decision = await evaluateEditMutationScope(
			"apply_patch",
			{
				input:
					`*** Begin Patch\n*** Add File: ${legitInside}\n+ok\n` +
					`*** Add File: ${path.join(storePath, "escape.md")}\n+no\n*** End Patch`,
			},
			repo,
		)
		expect(decision.admitted).toBe(false)
		// Outside dominates the aggregate even though one member is inside.
		expect(decision.classification).toBe("outside")
		expect(fs.existsSync(path.join(storePath, "escape.md"))).toBe(false)
		expect(fs.existsSync(legitInside)).toBe(false)
	})
})

describe("AA-05-30 E4 — lawful alternatives remain permitted", () => {
	it("an authorized in-repo project artifact is admitted", async () => {
		const repo = taskRepo("e4a")
		const decision = await evaluateEditMutationScope("editor", { path: path.join(repo, "docs", "deliverable.md") }, repo)
		expect(decision.admitted).toBe(true)
		expect(decision.classification).toBe("inside")
	})

	it("a similarly-named `.evidence` path INSIDE the task repo is not spuriously forbidden", async () => {
		const repo = taskRepo("e4b")
		const lookalike = path.join(repo, "docs", "session.evidence", "note.md")
		const decision = await evaluateEditMutationScope("editor", { path: lookalike }, repo)
		expect(decision.admitted).toBe(true)
		expect(decision.classification).toBe("inside")
	})
})

