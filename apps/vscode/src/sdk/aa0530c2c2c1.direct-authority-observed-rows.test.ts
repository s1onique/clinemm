/**
 * ACT-CLINEMM-AA-05-30-C2-C2-C1-DIRECT-AUTHORITY-CORRESPONDENCE-CLOSURE-01.
 *
 * W1 — FRESH DIRECT OBSERVED ROWS, measured at the REAL owning seams.
 *
 * Every emitted field is an independently measured production decision, a
 * fixture readback or an independently derived relation. NOTHING here is copied
 * from the oracle, from an expected boolean, or from a constant. A row field
 * that is not measured by this fixture is simply NOT emitted: the per-key
 * schema in `aa0530c2c2c1.comparator.py` declares exactly the fields a key
 * measures, so there are no placeholder columns to inflate a field count (Q1).
 *
 * Disposable tmpdir fixtures ONLY. No command spawned, no sandbox entered, no
 * real operator session store read/listed/written.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { EDIT_SCOPE_HOST_RESERVED_REASON, evaluateEditMutationScope } from "./editor-mutation-scope"
import { buildExperimentalReconCapability, filterWorkspaceRootsForWritable } from "./sandbox-policy"
import { SdkInteractionCoordinator } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { resolveEffectiveAutoApproval } from "./session-auto-approval"
import { createTaskProxy } from "./task-proxy"
import { closeTWLEvidenceLocationGrants } from "./task-work-ledger/evidence-location"
import { buildTaskWorkLedgerTool } from "./task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "./task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getLiveTWLEvidenceLocation,
} from "./task-work-ledger/session-host"
import { generateSeatbeltProfile } from "../../../../sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))

const disposables: string[] = []
const attached: string[] = []
const savedEnv: Record<string, string | undefined> = {}

function tempDir(prefix: string): string {
	const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
	disposables.push(dir)
	return dir
}

/** A fixture dir under the canonical `/tmp` grant (`/private/tmp` on darwin). */
function tempDirUnderSystemTmp(prefix: string): string {
	const canonicalTmp = fs.realpathSync("/tmp")
	const dir = fs.realpathSync(fs.mkdtempSync(path.join(canonicalTmp, prefix)))
	disposables.push(dir)
	return dir
}

function pinEnv(key: string, value: string): void {
	if (!(key in savedEnv)) savedEnv[key] = process.env[key]
	process.env[key] = value
}

function makeRepo(dir: string): string {
	fs.mkdirSync(path.join(dir, ".git"), { recursive: true })
	fs.mkdirSync(path.join(dir, "docs"), { recursive: true })
	return dir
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

function emit(key: string, field: string, value: string): void {
	console.log(`OBSERVED_ROW ${key}|${field}=${value}`)
}

/** The REAL host producer/binding seam with the fixture session-data namespace. */
async function attachLedger(sessionId: string, workspaceRoots: readonly string[], sessionsDir: string) {
	pinEnv("CLINE_DIR", path.join(path.dirname(sessionsDir), "cline-dir"))
	pinEnv("CLINE_SESSION_DATA_DIR", sessionsDir)
	pinEnv("CLINEMM_TASK_WORK_LEDGER", "1")
	attached.push(sessionId)
	return await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Qualify the direct authority correspondence keys",
		mode: "act",
		completionCondition: "The direct qualification is complete and accurate",
		sessionsDir,
		workspaceRoots,
	})
}

/**
 * COMPONENT-AWARE containment — the independently correct relation (the FIRST
 * path component must be exactly `..` to escape). Mirrors `isStrictlyInside`.
 */
function isStrictDescendantOf(root: string, candidate: string): boolean {
	const rel = path.relative(root, candidate)
	if (rel.length === 0) return false
	if (path.isAbsolute(rel)) return false
	return rel.split(path.sep)[0] !== ".."
}

function covers(candidate: string, root: string): boolean {
	return candidate === root || isStrictDescendantOf(root, candidate)
}

/** The REAL emitted write-allow entries of the selected Seatbelt profile. */
function writeAllowSubpaths(profile: string): string[] {
	const start = profile.indexOf("(allow file-write*")
	if (start < 0) return []
	let depth = 0
	let end = start
	for (let i = start; i < profile.length; i++) {
		if (profile[i] === "(") depth += 1
		else if (profile[i] === ")") {
			depth -= 1
			if (depth === 0) {
				end = i + 1
				break
			}
		}
	}
	const block = profile.slice(start, end)
	const out: string[] = []
	const re = /\((?:subpath|literal) "((?:[^"\\]|\\.)*)"\)/g
	for (let m = re.exec(block); m !== null; m = re.exec(block)) out.push(m[1].replace(/\\(.)/g, "$1"))
	return out
}

/** The REAL emitted authoritative write-deny entries (readonlyRoots). */
function writeDenySubpaths(profile: string): string[] {
	const out: string[] = []
	const re = /\(deny file-write\* \(subpath "((?:[^"\\]|\\.)*)"\)\)/g
	for (let m = re.exec(profile); m !== null; m = re.exec(profile)) out.push(m[1].replace(/\\(.)/g, "$1"))
	return out
}

function verdictOf(decision: { admitted: boolean; classification: string; reason?: string }): string {
	if (decision.admitted) return "VAdmitted"
	if (decision.reason === EDIT_SCOPE_HOST_RESERVED_REASON) return "VReserved"
	if (decision.classification === "outside") return "VOutside"
	if (decision.classification === "unavailable") return "VUnavailable"
	return "VUnknown"
}

function makeCoordinator(opts: {
	sessionId: string
	workspaceRoot: string
	settings?: { editFiles: boolean; editFilesExternally: boolean }
}) {
	const task = createTaskProxy(opts.sessionId, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const settings =
		opts.settings ??
		(() => {
			const effective = resolveEffectiveAutoApproval(DEFAULT_AUTO_APPROVAL_SETTINGS, "all")
			return {
				editFiles: !!effective.actions.editFiles,
				editFilesExternally: !!effective.actions.editFilesExternally,
			}
		})()
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => opts.sessionId,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		shouldAutoApproveTool: () => false,
		getCwd: () => opts.workspaceRoot,
		getAutoApprovalSettings: () => settings,
	})
	return { coordinator, task }
}

function approvalRequest(toolName: string, input: unknown, toolCallId: string) {
	return {
		agentId: "agent-direct01",
		conversationId: "conv-direct01",
		iteration: 1,
		toolCallId,
		toolName,
		input,
		policy: { autoApprove: false },
	} as never
}

describe("AA-05-30-C2-C2-C1 direct observed rows", () => {
	it("D1: the REAL inspect notice carries the corrected guidance and no retired preference", async () => {
		const root = tempDir("c2c2c1-d1-")
		const repo = makeRepo(path.join(root, "repo"))
		const sessionsDir = path.join(root, "session-data", "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })

		const direct = await openTaskWorkLedgerForSession({
			sessionId: "c2c2c1-d1",
			taskId: "c2c2c1-d1",
			objective: "Observe the corrected reserved-host guidance",
			completionCondition: "The observation is complete and accurate",
			items: [] as never,
			enabled: true,
			sessionsDir: tempDir("c2c2c1-d1-sessions"),
			workspaceRoots: [repo],
		})
		expect(direct).not.toBeNull()
		const tool = buildTaskWorkLedgerTool(direct as TaskWorkLedgerSessionBinding, () => true)
		const raw = await tool.execute({ operation: "inspect", complete: true }, {} as never)
		const result: { evidenceLocationsNote?: string } = Array.isArray(raw) ? raw[0] : raw
		const note = result.evidenceLocationsNote ?? ""

		// INDEPENDENTLY MEASURED dimensions of the rendered notice text.
		const statesReservation = note.includes("session evidence store is HOST-MANAGED")
		const forbidsDirectProbe = note.includes("Do not list or probe it")
		const taskAuthorizedAlternative = note.includes("independently authorizes")
		const statesMissingPrerequisite = note.includes("report the exact missing prerequisite")
		const readOnlyDistinction = note.includes("Observation authority is not mutation authority")
		const oldPreferencePresent = note.includes("prefer the existing session-owned evidence directory")

		const correct =
			statesReservation &&
			forbidsDirectProbe &&
			taskAuthorizedAlternative &&
			statesMissingPrerequisite &&
			readOnlyDistinction &&
			!oldPreferencePresent

		emit("D1_GUIDANCE_CORRECT", "correct", correct ? "true" : "false")
		emit("D1_RETIRED_PREFERENCE_ABSENT", "absent", oldPreferencePresent ? "false" : "true")
		expect(correct).toBe(true)
	})

	it("D2: the REAL evaluator refuses the reserved store and admits a lawful in-repo destination", async () => {
		const root = tempDir("c2c2c1-d2-")
		const repo = makeRepo(path.join(root, "repo"))
		const sessionsDir = path.join(root, "session-data", "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		await attachLedger("c2c2c1-d2", [repo], sessionsDir)
		const storePath = (getLiveTWLEvidenceLocation("c2c2c1-d2") as { path: string }).path
		const target = path.join(storePath, "note.md")

		// The host ACCEPTS an ordinary distinct task whose root ENCOMPASSES the
		// session-data namespace: the reachable authority state.
		await attachLedger("c2c2c1-d2b", [root], sessionsDir)

		const reserved = await evaluateEditMutationScope("editor", { path: target }, root)
		emit("D2_RESERVED_STORE_VERDICT", "verdict", verdictOf(reserved))
		expect(reserved.admitted).toBe(false)
		expect(reserved.reason).toBe(EDIT_SCOPE_HOST_RESERVED_REASON)

		const lawful = await evaluateEditMutationScope(
			"editor",
			{ path: path.join(repo, "docs", "deliverable.md") },
			repo,
		)
		emit("D2_LAWFUL_IN_REPO_VERDICT", "verdict", verdictOf(lawful))
		expect(lawful.admitted).toBe(true)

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
		emit("D2_MIXED_WHOLE_REFUSAL_VERDICT", "verdict", verdictOf(mixed))
		expect(mixed.admitted).toBe(false)
		expect(mixed.reason).toBe(EDIT_SCOPE_HOST_RESERVED_REASON)
	})

	it("D2 stage: the REAL coordinator observes the composed PHASE from actual prompt posting", async () => {
		const root = tempDir("c2c2c1-d2s-")
		const repo = makeRepo(path.join(root, "repo"))
		const sessionsDir = path.join(root, "session-data", "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		await attachLedger("c2c2c1-d2s", [repo], sessionsDir)
		const storePath = (getLiveTWLEvidenceLocation("c2c2c1-d2s") as { path: string }).path
		const target = path.join(storePath, "note.md")
		await attachLedger("c2c2c1-d2sb", [root], sessionsDir)

		// (a) RESERVED: refused at SCOPE — no approval prompt is posted at all.
		const { coordinator: c1, task: t1 } = makeCoordinator({
			sessionId: "c2c2c1-resv",
			workspaceRoot: root,
		})
		const refused = await c1.handleRequestToolApproval(
			approvalRequest("editor", { path: target, old_text: "a", new_text: "b" }, "tc-resv"),
		)
		const promptPostedReserved = t1.messageStateHandler.getClineMessages().length > 0
		expect(refused.approved).toBe(false)
		expect(promptPostedReserved).toBe(false)
		emit("D2_RESERVED_STAGE", "stage", promptPostedReserved ? "ApprovalStage" : "ScopeStage")

		// (b) LAWFUL but approval UNSATISFIED: an approval prompt IS posted and
		// the call has NOT been dispatched.
		const inside = path.join(repo, "docs", "manual-inside.txt")
		fs.writeFileSync(inside, "orig\n", "utf8")
		const { coordinator: c2, task: t2 } = makeCoordinator({
			sessionId: "c2c2c1-unsat",
			workspaceRoot: repo,
			settings: { editFiles: false, editFilesExternally: false },
		})
		const pending = c2.handleRequestToolApproval(
			approvalRequest("editor", { path: inside, old_text: "orig", new_text: "manual" }, "tc-unsat"),
		)
		await vi.waitFor(() => expect(t2.messageStateHandler.getClineMessages()).toHaveLength(1), {
			timeout: 2000,
		})
		const promptPostedLawful = t2.messageStateHandler.getClineMessages().length > 0
		c2.resolvePendingToolApproval(
			undefined,
			"noButtonClicked",
			undefined,
			undefined,
			c2.capturePendingApprovalRequestId(),
		)
		const resolved = await pending
		expect(resolved.approved).toBe(false)
		emit("D2_UNSAT_APPROVAL_STAGE", "stage", promptPostedLawful ? "ApprovalStage" : "DispatchStage")
	})

	it("D3: a LIVE observation grant disposed leaves the namespace reservation conserved", async () => {
		const root = tempDir("c2c2c1-d3-")
		const repo = makeRepo(path.join(root, "repo"))
		const sessionsDir = path.join(root, "session-data", "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		await attachLedger("c2c2c1-d3", [repo], sessionsDir)
		const live = getLiveTWLEvidenceLocation("c2c2c1-d3")
		expect(live).toBeDefined()
		const storePath = (live as { path: string }).path

		// The grant is LIVE: the location is usable and the namespace identity
		// exists on disk.
		expect(fs.statSync(storePath).isDirectory()).toBe(true)

		// Revoke the observation grant while the namespace/target identity PERSISTS
		// (the directory is NOT deleted).
		closeTWLEvidenceLocationGrants()
		expect(getLiveTWLEvidenceLocation("c2c2c1-d3")).toBeUndefined()
		expect(fs.statSync(storePath).isDirectory()).toBe(true)

		// The RESERVATION is a NAMESPACE property: it is CONSERVED after the grant
		// is gone, and the ordinary lawful route still keeps its own authority.
		const capability = buildExperimentalReconCapability({
			cwd: root,
			workspaceRoots: filterWorkspaceRootsForWritable([root]),
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		const withheld = capability.readonlyRoots.some((r) => covers(storePath, r))
		emit("D3_RESERVATION_CONSERVED_AFTER_REVOKE", "withheld", withheld ? "true" : "false")
		expect(withheld).toBe(true)
		expect(capability.writableRoots).toEqual([root])
	})

	it("D7: the REAL selection emits the namespace deny and conserves the ordinary lawful route", async () => {
		// (a) POLICY fixture. The namespace sits under the canonical `/tmp` grant
		// the ordinary route ALWAYS emits, so an effective ALLOW covers it and the
		// emitted DENY is the discriminator (the abstract X2 grant set).
		const repoBase = tempDir("c2c2c1-d7ws-")
		const repo = makeRepo(path.join(repoBase, "repo"))
		const nsBase = tempDirUnderSystemTmp("c2c2c1-d7ns-")
		const sessionsDir = path.join(nsBase, "sessions")
		fs.mkdirSync(sessionsDir, { recursive: true })
		await attachLedger("c2c2c1-d7", [repo], sessionsDir)
		const storePath = (getLiveTWLEvidenceLocation("c2c2c1-d7") as { path: string }).path

		// Equality: the granted root IS the namespace -> withheld.
		const eqCap = buildExperimentalReconCapability({
			cwd: sessionsDir,
			workspaceRoots: filterWorkspaceRootsForWritable([sessionsDir]),
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		emit(
			"D7_NS_WITHHELD_EQUAL",
			"withheld",
			eqCap.readonlyRoots.some((r) => covers(storePath, r)) ? "true" : "false",
		)

		// Disjoint workspace: the reservation is a NAMESPACE property -> withheld.
		const disjointCap = buildExperimentalReconCapability({
			cwd: repo,
			workspaceRoots: filterWorkspaceRootsForWritable([repo]),
			networkOverride: "deny",
			sshAgentOverride: "deny",
		})
		emit(
			"D7_NS_WITHHELD_DISJOINT_WS",
			"withheld",
			disjointCap.readonlyRoots.some((r) => covers(storePath, r)) ? "true" : "false",
		)

		// The REAL emitted profile: an effective allow covers the namespace AND the
		// authoritative emit deny withholds it -> NOT allowed.
		const profile = generateSeatbeltProfile(disjointCap, { denyReadSubpaths: disjointCap.denyReadSubpaths })
		const allows = writeAllowSubpaths(profile)
		const denies = writeDenySubpaths(profile)
		const coveringAllows = allows.filter((p) => covers(storePath, p))
		const coveringDenies = denies.filter((p) => covers(storePath, p) || covers(p, storePath))
		emit(
			"D7_EMITTED_DENY_AUTHORITATIVE",
			"allowed",
			coveringAllows.length > 0 && coveringDenies.length === 0 ? "true" : "false",
		)

		// An ordinary lawful destination INSIDE the granted workspace root stays
		// allowed under the same emitted route.
		const lawfulTarget = path.join(repo, "docs", "deliverable.md")
		const lawfulAllows = allows.filter((p) => covers(lawfulTarget, p))
		const lawfulDenies = denies.filter((p) => covers(lawfulTarget, p) || covers(p, lawfulTarget))
		emit(
			"D7_ORDINARY_LAWFUL_ROUTE",
			"allowed",
			lawfulAllows.length > 0 && lawfulDenies.length === 0 ? "true" : "false",
		)

		// (b) GEOMETRY fixture binding the abstract model inputs EXACTLY:
		//   WS                       = gRoot
		//   NS_INSIDE_WS_DOTTED      = gRoot/"..sessions"
		//   NS_ROOT_INSIDE_NS_DOTTED = gRoot/"..sessions"/"..proj"
		//   NS_SIBLING               = gRoot/"repo"   (sibling of the namespace)
		//   LOOKALIKE                = gRoot/"repo"/"docs"/"..notes"
		// `confers(candidate, granted)` = the granted root confers over the candidate.
		const gRoot = tempDir("c2c2c1-d7geom-")
		const gRepo = makeRepo(path.join(gRoot, "repo"))
		const nsDotted = path.join(gRoot, "..sessions")
		fs.mkdirSync(nsDotted, { recursive: true })
		const nsDottedInside = path.join(nsDotted, "..proj")
		fs.mkdirSync(nsDottedInside, { recursive: true })

		emit("D7_GEOM_EQUAL_CONFERS", "confers", covers(nsDotted, nsDotted) ? "true" : "false")
		emit("D7_GEOM_CONTAINS_DOTTED_CONFERS", "confers", covers(nsDotted, gRoot) ? "true" : "false")
		emit(
			"D7_GEOM_INSIDE_DOTTED_CONFERS",
			"confers",
			covers(nsDottedInside, nsDotted) ? "true" : "false",
		)
		emit("D7_GEOM_DISJOINT_CONFERS", "confers", covers(nsDotted, gRepo) ? "true" : "false")
		emit(
			"D7_GEOM_LOOKALIKE_CONFERS",
			"confers",
			covers(path.join(gRepo, "docs", "..notes"), gRepo) ? "true" : "false",
		)
	})
})


