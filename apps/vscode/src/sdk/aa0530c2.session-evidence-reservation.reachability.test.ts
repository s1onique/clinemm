/**
 * ACT-CLINEMM-AA-05-30-C2-SESSION-EVIDENCE-RESERVATION-REACHABILITY-AND-AUTHORITY-CLOSURE-01.
 *
 * W1 — GENUINE PROTECTED SUBJECT + ACTUAL REACHABILITY DISCRIMINATION.
 *
 * Disposable tmpdir fixtures ONLY. No real operator session store is read,
 * listed or written.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { EDIT_SCOPE_HOST_RESERVED_REASON, evaluateEditMutationScope } from "./editor-mutation-scope"
import { closeTWLEvidenceLocationGrants, openTWLEvidenceLocation } from "./task-work-ledger/evidence-location"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getLiveTWLEvidenceLocation,
} from "./task-work-ledger/session-host"

const disposables: string[] = []

function tempDir(prefix: string): string {
	const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
	disposables.push(dir)
	return dir
}

function makeRepo(dir: string): string {
	fs.mkdirSync(path.join(dir, ".git"), { recursive: true })
	fs.mkdirSync(path.join(dir, "docs"), { recursive: true })
	return dir
}

afterEach(() => {
	for (const sessionId of attachedSessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	closeTWLEvidenceLocationGrants()
	restoreEnv()
	while (disposables.length > 0) {
		const dir = disposables.pop() as string
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

const savedEnv: Record<string, string | undefined> = {}

function pinEnv(key: string, value: string): void {
	if (!(key in savedEnv)) savedEnv[key] = process.env[key]
	process.env[key] = value
}

const attachedSessions: string[] = []

function restoreEnv(): void {
	for (const key of Object.keys(savedEnv)) {
		const previous = savedEnv[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
		delete savedEnv[key]
	}
}

/**
 * The REAL host producer/binding seam (`attachTaskWorkLedgerForStartedSession`).
 *
 * `CLINE_SESSION_DATA_DIR` is pinned to the SAME disposable fixture directory, so
 * the fixture's session-data directory IS the host session-data namespace the
 * production resolver (`resolveSessionDataDir()`) answers for this process.
 */
async function attachLedger(sessionId: string, workspaceRoots: readonly string[], sessionsDir: string) {
	pinEnv("CLINE_DIR", path.join(path.dirname(sessionsDir), "cline-dir"))
	pinEnv("CLINE_SESSION_DATA_DIR", sessionsDir)
	pinEnv("CLINEMM_TASK_WORK_LEDGER", "1")
	attachedSessions.push(sessionId)
	return await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Qualify the host-managed session evidence contract",
		mode: "act",
		completionCondition: "The qualification is complete and accurate",
		sessionsDir,
		workspaceRoots,
	})
}

describe("AA-05-30-C2 W2 witness — host-managed session evidence reservation", () => {
	it("C1/C2: the real host producer establishes the genuine protected subject; an inside-root grant is refused", async () => {
		const root = tempDir("c2-c1-")
		const repo = makeRepo(path.join(root, "repo"))
		const sessionsDir = path.join(root, "session-data", "sessions")

		const bindingA = await attachLedger("c2-session-a", [repo], sessionsDir)
		expect(bindingA).not.toBeNull()
		const locationA = getLiveTWLEvidenceLocation("c2-session-a")
		expect(locationA).toBeDefined()
		const storePath = (locationA as { path: string }).path
		expect(storePath).toBe(path.join(sessionsDir, "c2-session-a.evidence"))
		expect(fs.statSync(storePath).isDirectory()).toBe(true)
		expect(locationA?.roots()).toEqual([storePath])
		expect(storePath.startsWith(repo + path.sep)).toBe(false)

		// P1a — a configuration that would place the store inside the audited root
		// is REFUSED a grant.
		const inside = openTWLEvidenceLocation({
			sessionId: "c2-session-a",
			sessionsDir: path.join(repo, ".host-sessions"),
			workspaceRoots: [repo],
		})
		expect(inside.kind).toBe("refused")
		expect(inside.kind === "refused" ? inside.cause : "").toBe("evidence_location_inside_audited_repository")
	})

	it("C3/C4/C5/C6/C7: the encompassing task scope is lawful, yet the host store is reserved; lookalikes stay lawful", async () => {
		const root = tempDir("c2-c4-")
		const repo = makeRepo(path.join(root, "repo"))
		const sessionsDir = path.join(root, "session-data", "sessions")

		await attachLedger("c2-session-a2", [repo], sessionsDir)
		const storePath = (getLiveTWLEvidenceLocation("c2-session-a2") as { path: string }).path
		const protectedTarget = path.join(storePath, "note.md")

		// C3 — disjoint root: refused as external scope (unchanged negative control).
		const disjoint = await evaluateEditMutationScope("editor", { path: protectedTarget }, repo)
		expect(disjoint.admitted).toBe(false)
		expect(disjoint.classification).toBe("outside")

		// The host ACCEPTS an ordinary distinct task whose configured root
		// encompasses the session-data namespace (the reachable authority state).
		const bindingB = await attachLedger("c2-session-b", [root], sessionsDir)
		expect(bindingB).not.toBeNull()
		// The host still refuses B's OWN store grant (inside an audited root).
		expect(getLiveTWLEvidenceLocation("c2-session-b")).toBeUndefined()
		// Session A's store is unchanged and still host-managed.
		expect(fs.existsSync(storePath)).toBe(true)
		expect(getLiveTWLEvidenceLocation("c2-session-a2")?.roots()).toEqual([storePath])

		// C4 — the RESERVED host namespace refuses the genuine protected target.
		const reserved = await evaluateEditMutationScope("editor", { path: protectedTarget }, root)
		expect(reserved.admitted).toBe(false)
		expect(reserved.reason).toBe(EDIT_SCOPE_HOST_RESERVED_REASON)

		// C5 — an ORDINARY project destination under the SAME encompassing root is
		// still lawfully admitted (no filename/suffix prohibition).
		const project = path.join(root, "project")
		fs.mkdirSync(path.join(project, ".host-sessions", "lookalike.evidence"), { recursive: true })
		const lawful = await evaluateEditMutationScope(
			"editor",
			{ path: path.join(project, ".host-sessions", "lookalike.evidence", "note.md") },
			root,
		)
		expect(lawful.admitted).toBe(true)
		expect(lawful.classification).toBe("inside")

		// C6 — a store-shaped lookalike inside an INDEPENDENT nested repository is
		// still refused by the incumbent nested-repository boundary.
		const nested = path.join(repo, ".host-sessions", "nested.evidence")
		fs.mkdirSync(nested, { recursive: true })
		const nestedDecision = await evaluateEditMutationScope("editor", { path: path.join(nested, "note.md") }, root)
		expect(nestedDecision.admitted).toBe(false)

		// C7 — a MIXED request (one reserved member + one lawful member) refuses the
		// WHOLE request: no partial effect.
		const mixed = await evaluateEditMutationScope(
			"apply_patch",
			{
				input:
					"*** Begin Patch\n" +
					`*** Update File: ${protectedTarget}\n@@\n-a\n+b\n` +
					`*** Update File: ${path.join(project, "notes.md")}\n@@\n-c\n+d\n` +
					"*** End Patch\n",
			},
			root,
		)
		expect(mixed.admitted).toBe(false)
		expect(mixed.reason).toBe(EDIT_SCOPE_HOST_RESERVED_REASON)
	})
})
