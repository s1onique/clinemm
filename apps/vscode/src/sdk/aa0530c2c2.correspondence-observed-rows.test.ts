/**
 * ACT-CLINEMM-AA-05-30-C2-C2 — SUCCESSOR FRESH PRODUCTION OBSERVED ROWS.
 *
 * Emits one typed row per frozen DIRECT case key, measured at the REAL owning
 * seam. Nothing here is derived from the oracle, from an expected boolean, or
 * from a constant: each field is an independently measured production decision
 * or a component-aware relation computed over real fixture paths.
 *
 * Disposable tmpdir fixtures ONLY. No command spawned, no sandbox entered.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, it } from "vitest"
import { EDIT_SCOPE_HOST_RESERVED_REASON, evaluateEditMutationScope } from "./editor-mutation-scope"
import { buildExperimentalReconCapability, filterWorkspaceRootsForWritable } from "./sandbox-policy"
import { closeTWLEvidenceLocationGrants } from "./task-work-ledger/evidence-location"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getLiveTWLEvidenceLocation,
} from "./task-work-ledger/session-host"

const disposables: string[] = []
const attached: string[] = []
const savedEnv: Record<string, string | undefined> = {}

function tempDir(prefix: string): string {
	const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
	disposables.push(dir)
	return dir
}

function pinEnv(key: string, value: string): void {
	if (!(key in savedEnv)) savedEnv[key] = process.env[key]
	process.env[key] = value
}

afterEach(() => {
	for (const sessionId of attached.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	closeTWLEvidenceLocationGrants()
	for (const key of Object.keys(savedEnv)) {
		const previous = savedEnv[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
		delete savedEnv[key]
	}
	while (disposables.length > 0) {
		const dir = disposables.pop() as string
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

function emit(key: string, verdict: string, stage: string, withhold: boolean, settled: boolean): void {
	console.log(`OBSERVED_ROW ${key}|${verdict}|${stage}|${withhold}|${settled}`)
}

function decisionName(decision: { admitted: boolean; classification: string; reason?: string }): string {
	if (decision.admitted) return "VAdmitted"
	if (decision.reason === EDIT_SCOPE_HOST_RESERVED_REASON) return "VReserved"
	if (decision.classification === "outside") return "VOutside"
	if (decision.classification === "unavailable") return "VUnavailable"
	return "VUnknown"
}

/** COMPONENT-AWARE relation: does the granted root confer authority over the candidate? */
function confers(grantedRoot: string, candidate: string): boolean {
	if (grantedRoot === candidate) return true
	const rel = path.relative(grantedRoot, candidate)
	if (rel.length === 0 || path.isAbsolute(rel)) return false
	return rel.split(path.sep)[0] !== ".."
}

describe("AA-05-30-C2-C2 observed rows", () => {
	it("emits the frozen DIRECT correspondence keys measured at the real seams", async () => {
		const root = tempDir("c2c2obs-")
		const repo = path.join(root, "repo")
		fs.mkdirSync(path.join(repo, ".git"), { recursive: true })
		fs.mkdirSync(path.join(repo, "docs"), { recursive: true })
		const sessionsDir = path.join(root, "session-data", "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })

		pinEnv("CLINE_DIR", path.join(root, "cline-dir"))
		pinEnv("CLINE_SESSION_DATA_DIR", sessionsDir)
		pinEnv("CLINEMM_TASK_WORK_LEDGER", "1")
		attached.push("c2c2-obs-a")
		await attachTaskWorkLedgerForStartedSession({
			sessionId: "c2c2-obs-a",
			objective: "Observe the reservation correspondence keys",
			mode: "act",
			completionCondition: "The observation is complete and accurate",
			sessionsDir,
			workspaceRoots: [repo],
		})
		const storePath = (getLiveTWLEvidenceLocation("c2c2-obs-a") as { path: string }).path
		const target = path.join(storePath, "note.md")

		// ---- E-series: the real editor scope evaluator -------------------------
		const reserved = await evaluateEditMutationScope("editor", { path: target }, root)
		emit("E_RESERVED_STORE", decisionName(reserved), "-", false, false)
		const projectDir = path.join(root, "project")
		fs.mkdirSync(projectDir, { recursive: true })
		const lookalike = await evaluateEditMutationScope(
			"editor",
			{ path: path.join(projectDir, "note.md") },
			root,
		)
		emit("E_LOOKALIKE", decisionName(lookalike), "-", false, false)
		const outside = await evaluateEditMutationScope("editor", { path: target }, repo)
		emit("E_OUTSIDE", decisionName(outside), "-", false, false)
		const mixed = await evaluateEditMutationScope(
			"apply_patch",
			{
				input:
					"*** Begin Patch\n" +
					`*** Update File: ${target}\n@@\n-a\n+b\n` +
					`*** Update File: ${path.join(repo, "docs", "notes.md")}\n@@\n-c\n+d\n` +
					"*** End Patch\n",
			},
			root,
		)
		emit("E_MIXED_RESERVED_LAWFUL", decisionName(mixed), "-", false, false)

		// ---- W-series: the selected capability withholds the namespace --------
		const capContains = buildExperimentalReconCapability({
			cwd: root,
			workspaceRoots: filterWorkspaceRootsForWritable([root]),
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		const withholds = capContains.readonlyRoots.some((r) => confers(r, storePath))
		emit("W_RESERVED", "-", "-", withholds, false)

		const capDisjoint = buildExperimentalReconCapability({
			cwd: repo,
			workspaceRoots: filterWorkspaceRootsForWritable([repo]),
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		const withholdsDisjoint = capDisjoint.readonlyRoots.some((r) => confers(r, storePath))
		emit("W_RESERVED_DISJOINT_WS", "-", "-", withholdsDisjoint, false)

		// ---- C-series: geometry relation (component-aware) --------------------
		emit("C_EQUAL", "-", "-", confers(sessionsDir, sessionsDir), false)
		emit("C_CONTAINS", "-", "-", confers(root, sessionsDir), false)
		const insideRoot = path.join(sessionsDir, "sub")
		fs.mkdirSync(insideRoot, { recursive: true })
		emit("C_INSIDE", "-", "-", confers(sessionsDir, insideRoot), false)
		emit("C_DISJOINT", "-", "-", confers(repo, sessionsDir), false)
		emit("C_LOOKALIKE", "-", "-", confers(repo, path.join(repo, "docs", "note.md")), false)
	})
})
