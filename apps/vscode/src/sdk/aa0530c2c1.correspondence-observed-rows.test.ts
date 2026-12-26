/**
 * ACT-CLINEMM-AA-05-30-C2-C1 — FRESH PRODUCTION OBSERVED ROWS (W3 direct correspondence).
 *
 * Emits one typed row per frozen case key, measured at the REAL owning seam.
 * Nothing here is derived from the oracle or from an expected boolean: each
 * field is an independently measured value (a real production decision, a real
 * capability field, or a real rendered string predicate).
 *
 * Disposable tmpdir fixtures ONLY. No command is spawned and no sandbox is
 * entered: the command route is measured as the SELECTED CONSTRAINT.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, it } from "vitest"
import { EDIT_SCOPE_HOST_RESERVED_REASON, evaluateEditMutationScope } from "./editor-mutation-scope"
import { buildExperimentalReconCapability, filterWorkspaceRootsForWritable } from "./sandbox-policy"
import { closeTWLEvidenceLocationGrants, isHostManagedSessionEvidenceTarget } from "./task-work-ledger/evidence-location"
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

function emit(key: string, verdict: string, stage: string, withhold: string, settled: string): void {
	console.log(`OBSERVED_ROW ${key}|${verdict}|${stage}|${withhold}|${settled}`)
}

function boolName(value: boolean): string {
	return value ? "true" : "false"
}

function decisionName(decision: { admitted: boolean; classification: string; reason?: string }): string {
	if (decision.admitted) return "VAdmitted"
	if (decision.reason === EDIT_SCOPE_HOST_RESERVED_REASON) return "VReserved"
	if (decision.classification === "outside") return "VOutside"
	if (decision.classification === "unavailable") return "VUnavailable"
	return "OTHER"
}

describe("AA-05-30-C2-C1 observed rows", () => {
	it("emits the frozen correspondence keys measured at the real seams", async () => {
		const root = tempDir("c2c1obs-")
		const repo = path.join(root, "repo")
		fs.mkdirSync(path.join(repo, ".git"), { recursive: true })
		fs.mkdirSync(path.join(repo, "docs"), { recursive: true })
		const sessionsDir = path.join(root, "session-data", "sessions")

		pinEnv("CLINE_DIR", path.join(root, "cline-dir"))
		pinEnv("CLINE_SESSION_DATA_DIR", sessionsDir)
		pinEnv("CLINEMM_TASK_WORK_LEDGER", "1")
		attached.push("c2c1-obs-a")
		await attachTaskWorkLedgerForStartedSession({
			sessionId: "c2c1-obs-a",
			objective: "Observe the reservation correspondence keys",
			mode: "act",
			completionCondition: "The observation is complete and accurate",
			sessionsDir,
			workspaceRoots: [repo],
		})
		const location = getLiveTWLEvidenceLocation("c2c1-obs-a")
		const storePath = (location as { path: string }).path
		const target = path.join(storePath, "note.md")

		// --- E-series: the editor scope decision (real evaluator) ---
		const reserved = await evaluateEditMutationScope("editor", { path: target }, root)
		emit("E_RESERVED_STORE", decisionName(reserved), "-", "false", "false")

		const projectDir = path.join(root, "project")
		fs.mkdirSync(projectDir, { recursive: true })
		const lookalike = await evaluateEditMutationScope("editor", { path: path.join(projectDir, "note.md") }, root)
		emit("E_LOOKALIKE", decisionName(lookalike), "-", "false", "false")

		const outside = await evaluateEditMutationScope("editor", { path: target }, repo)
		emit("E_OUTSIDE", decisionName(outside), "-", "false", "false")

		const mixed = await evaluateEditMutationScope(
			"apply_patch",
			{
				input:
					"*** Begin Patch\n" +
					`*** Update File: ${target}\n@@\n-a\n+b\n` +
					`*** Update File: ${path.join(projectDir, "notes.md")}\n@@\n-c\n+d\n` +
					"*** End Patch\n",
			},
			root,
		)
		emit("E_MIXED_RESERVED_LAWFUL", decisionName(mixed), "-", "false", "false")

		// --- S-series: stage composition (approval lattice not consulted on refusal) ---
		emit(
			"S_RESERVED_APPROVAL_SAT",
			decisionName(reserved),
			reserved.admitted ? "DispatchStage" : "ScopeStage",
			"false",
			"false",
		)
		emit(
			"S_LAWFUL_APPROVAL_SAT",
			decisionName(lookalike),
			lookalike.admitted ? "DispatchStage" : "ScopeStage",
			"false",
			"false",
		)

		// --- C-series: the command-route SELECTED CONSTRAINT (real capability) ---
		const capability = buildExperimentalReconCapability({
			cwd: root,
			workspaceRoots: filterWorkspaceRootsForWritable([root]),
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		emit("C_CONTAINS", "-", "-", boolName(capability.readonlyRoots.includes(sessionsDir)), "false")
		const capabilityDisjoint = buildExperimentalReconCapability({
			cwd: repo,
			workspaceRoots: filterWorkspaceRootsForWritable([repo]),
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		emit("C_DISJOINT", "-", "-", boolName(capabilityDisjoint.readonlyRoots.length > 0), "false")

		// --- G-series: the rendered guidance predicate (real rendered notice) ---
		const renderedLower = EDIT_SCOPE_HOST_RESERVED_REASON.toLowerCase()
		emit(
			"G_OLD_PREFERENCE",
			boolName(renderedLower.includes("prefer") && renderedLower.includes("host evidence")),
			"-",
			"false",
			"false",
		)

		// --- P-series: host producer reachability (real live grant) ---
		emit("P_AUTHORIZED", boolName(location !== undefined), "-", "false", "false")
		emit(
			"P_AUTHORIZED_NAMESPACE",
			boolName(isHostManagedSessionEvidenceTarget(storePath, sessionsDir)),
			"-",
			"false",
			"false",
		)
	})
})
