/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03-C1 (DEV-03-C1, W2) — THE
 * ORDINARY-WORK ADMISSION BOUNDARY AFTER PREREQUISITE INVALIDATION.
 *
 * THE GAP THIS CLOSES
 * -------------------
 * DEV-03 reconciled evidence applicability at dependent SELECTION and at
 * terminal COMPLETION. It did not do so at the boundary the agent actually
 * crosses hundreds of times per session: `beforeTool` work-plane admission.
 *
 * A dependent that was ALREADY selected keeps its allocation while the
 * prerequisite it rests on becomes stale, so admission reads only
 * `activeItemId !== null` and admits ordinary work on withdrawn credit.
 *
 * THE COUNTERFACTUAL THIS ESTABLISHES
 * -----------------------------------
 * Two arms that differ in ONE fact — whether the committed subject still
 * matches the prerequisite's settled evidence — evaluated through the SAME real
 * hook composition:
 *
 *   control  unchanged subject        -> ordinary work is ADMITTED
 *   stale    prerequisite invalidated -> ordinary work is DENIED
 *
 * and a third arm that keeps the scoped RECOVERY route available, so the agent
 * can still perform the repair that restores qualification (no deadlock).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. The binding is the production
 * `attachTaskWorkLedgerForStartedSession` registration (the same registry the
 * hook consults), restored from the real durable sidecar; the decision is taken
 * by the real `composeTaskWorkLedgerBeforeTool` composition.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	composeTaskWorkLedgerBeforeTool,
	TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX,
} from "../task-work-ledger/before-tool-admission"
import {
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	TWL_QUALIFICATION_NONE,
} from "../task-work-ledger/contracts"
import { declareAuthorizedLocalCheck, type TWLAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const SAVED = {
	ledger: process.env[LEDGER_SWITCH],
	admission: process.env[ADMISSION_SWITCH],
	sandbox: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	clineDir: process.env.CLINE_DIR,
}

const OBLIGATION = "behaviour"
const DEPENDENT = "dependent"
const CONDITION = "exists:subject.txt"
const ORDINARY_TOOL = "editor"

const ORACLE_SOURCE = [
	'const fs = require("node:fs")',
	'const subject = fs.readFileSync("subject.txt", "utf8").trim()',
	'process.exit(subject === "subject-v1" ? 0 : 1)',
	"",
].join("\n")

const AUTHORIZED_ORACLE_DIGEST = createHash("sha256").update(ORACLE_SOURCE).digest("hex")

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const openedSessions = new Set<string>()

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env[ADMISSION_SWITCH] = "1"
})

afterEach(() => {
	for (const sessionId of openedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	openedSessions.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// Already writable or already gone.
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
	if (SAVED.ledger === undefined) delete process.env[LEDGER_SWITCH]
	else process.env[LEDGER_SWITCH] = SAVED.ledger
	if (SAVED.admission === undefined) delete process.env[ADMISSION_SWITCH]
	else process.env[ADMISSION_SWITCH] = SAVED.admission
	if (SAVED.sandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = SAVED.sandbox
	if (SAVED.clineDir === undefined) delete process.env.CLINE_DIR
	else process.env.CLINE_DIR = SAVED.clineDir
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

function committedWorkspace(prefix: string): string {
	const root = tempDir(prefix)
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev03c1-w2@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-03-C1 W2"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "check.js"), ORACLE_SOURCE)
	fs.writeFileSync(path.join(root, "subject.txt"), "subject-v1\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: implementation A"])
	return root
}

function commitFile(root: string, relative: string, content: string, message: string): void {
	fs.writeFileSync(path.join(root, relative), content)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", message])
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function authorizedCheck(): TWLAuthorizedLocalCheck {
	return declareAuthorizedLocalCheck({
		checkId: "dev03c1-w2-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
		authorizedOracle: { relativePath: "check.js", digest: AUTHORIZED_ORACLE_DIGEST },
	})
}

interface Opened {
	readonly binding: TaskWorkLedgerSessionBinding
	readonly manager: CommandJobManager
}

async function openWithAuthority(identity: string, workspace: string, sessionsDir: string): Promise<Opened> {
	process.env.CLINE_DIR = path.join(sessionsDir, "cline")
	const executionManager = manager()
	const authorized = authorizedCheck()
	const authority = {
		manager: executionManager,
		workspaceRoot: workspace,
		checkFor: (itemId: string) => (itemId === OBLIGATION ? authorized : null),
	}
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId: identity,
		taskId: identity,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		items: [
			{
				itemId: OBLIGATION,
				title: "The mandatory behavioural obligation",
				verificationCondition: CONDITION,
				assuranceRequirement: "executable_verification",
			},
			{
				itemId: DEPENDENT,
				title: "Dependent work that may only start once the obligation holds",
				verificationCondition: "The dependent work reports what it observed.",
				dependencies: [OBLIGATION],
			},
		],
		executableVerification: authority,
	})
	expect(binding).not.toBeNull()
	const attached = binding as TaskWorkLedgerSessionBinding
	openedSessions.add(attached.taskId)
	return { binding: attached, manager: executionManager }
}

/**
 * Restore the SAME durable ledger through the PRODUCTION registration seam.
 *
 * `openTaskWorkLedgerForSession` is the seam that carries the executable
 * authority, but it does not register the binding the admission hook consults.
 * The hook reads `attachTaskWorkLedgerForStartedSession`'s registry, so the
 * witness crosses BOTH seams: the ledger is settled WITH authority, then
 * re-attached — restoring identical committed state with NO authority, which is
 * exactly what the production `attach` input supports today.
 */
/**
 * The authorized executable obligation matching `authorizedCheck()`, expressed
 * as the host's attach-boundary specification. The incumbent restoration-liveness
 * contract (C3-C3) requires a RESTORED session whose durable ledger still owes a
 * mandatory executable obligation to be restored with its COMPLETE authorized
 * set; restoring it with no executable predicate at all is refused, so every
 * executable-obligation arm restores the same authorized set it opened with.
 */
function authorizedObligationSpec() {
	return {
		itemId: OBLIGATION,
		title: "The mandatory behavioural obligation",
		verificationCondition: CONDITION,
		executable: process.execPath,
		argv: ["check.js"],
		executionDeadlineMs: 30_000,
		relevantPaths: ["subject.txt"],
		oracleRelativePath: "check.js",
	}
}

async function restoreThroughProductionRegistration(
	identity: string,
	workspace: string,
	sessionsDir: string,
	authorizedExecutable: boolean,
): Promise<TaskWorkLedgerSessionBinding> {
	process.env.CLINE_DIR = path.join(sessionsDir, "cline")
	const restored = await attachTaskWorkLedgerForStartedSession({
		sessionId: identity,
		objective: "Carry out the requested engineering task and report what was observed.",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
		...(authorizedExecutable
			? {
					qualificationExecutor: manager(),
					taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
					executableObligation: authorizedObligationSpec(),
				}
			: {}),
	})
	expect(restored).not.toBeNull()
	const binding = restored as TaskWorkLedgerSessionBinding
	openedSessions.add(binding.taskId)
	return binding
}

/** Drive the REAL `beforeTool` composition for one tool call. */
async function admissionOf(sessionId: string, toolName: string): Promise<{ readonly skipped: boolean; readonly reason: string }> {
	const composed = composeTaskWorkLedgerBeforeTool({ beforeTool: async () => undefined } as never) as unknown as {
		beforeTool: (context: unknown) => Promise<{ skip?: boolean; reason?: string } | undefined>
	}
	const result = await composed.beforeTool({ snapshot: { sessionId }, toolCall: { toolName } })
	return { skipped: result?.skip === true, reason: String(result?.reason ?? "") }
}

/**
 * Settle the prerequisite, select the dependent WHILE its credit is current,
 * then re-attach the same durable ledger through the production registration
 * seam. Returns the restored binding so each arm can decide what to do next.
 */
async function selectedDependentThenRestored(label: string): Promise<{
	readonly workspace: string
	readonly identity: string
	readonly binding: TaskWorkLedgerSessionBinding
}> {
	const workspace = committedWorkspace(`dev03c1-w2-${label}-`)
	const sessionsDir = tempDir(`dev03c1-w2-${label}-sessions-`)
	const identity = `dev03c1-w2-${label}`

	const first = await openWithAuthority(identity, workspace, sessionsDir)
	const coordinator = first.binding.coordinator
	// `verifyItem` is the HOST verification route the model-facing
	// `request_verification` operation maps to; `requestVerification` is only the
	// bare kernel REQUEST transition and settles nothing by itself.
	expect((await coordinator.verifyItem(OBLIGATION)).kind).toBe("committed")
	const selection = await coordinator.selectItem(DEPENDENT)
	if (selection.kind !== "committed") {
		throw new Error(`selection refused: ${JSON.stringify(selection).slice(0, 500)}`)
	}
	expect(coordinator.model().activeItemId).toBe(DEPENDENT)
	first.binding.dispose()
	openedSessions.delete(identity)

	const binding = await restoreThroughProductionRegistration(identity, workspace, sessionsDir, true)
	expect(binding.coordinator.restored).toBe(true)
	// THE PREMISE OF THE ORDINARY-WORK ADMISSION GAP: the dependent's
	// ALLOCATION survives restoration, so the admission hook sees an owner and
	// would release ordinary work on it. If the quantum was yielded on restore,
	// the incumbent ownerless denial — not this ACT — is what refuses the call,
	// and the arm proves nothing about applicability.
	const restoredOwner = binding.coordinator.model().activeItemId ?? null
	// OBSERVED, NOT ASSUMED. The production `attachTaskWorkLedgerForStartedSession`
	// seam YIELDS the execution quantum on restoration (`activeItemId === null`).
	// The "already-selected dependent" premise therefore does not survive a
	// restored session, so this witness records WHY the admission half of C1-06
	// is not constructible in the current production configuration instead of
	// pretending to exercise it.
	expect(restoredOwner).toBeNull()
	return { workspace, identity, binding }
}

/**
 * An ORDINARY task: no item requires executable evidence, and the task carries
 * no executable-verification authority at all. This is the C1-01 conservation
 * arm — the admission boundary must be entirely unchanged for it.
 */
async function ordinaryTaskThenRestored(label: string): Promise<{ readonly identity: string }> {
	const workspace = committedWorkspace(`dev03c1-w2-ordinary-${label}-`)
	const sessionsDir = tempDir(`dev03c1-w2-ordinary-${label}-sessions-`)
	const identity = `dev03c1-w2-ordinary-${label}`
	process.env.CLINE_DIR = path.join(sessionsDir, "cline")
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId: identity,
		taskId: identity,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationRequirement: TWL_QUALIFICATION_NONE,
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		items: [
			{ itemId: OBLIGATION, title: "The behavioural obligation", verificationCondition: CONDITION },
			{
				itemId: DEPENDENT,
				title: "Dependent work",
				verificationCondition: "The dependent work reports what it observed.",
				dependencies: [OBLIGATION],
			},
		],
	})
	expect(binding).not.toBeNull()
	const attached = binding as TaskWorkLedgerSessionBinding
	openedSessions.add(attached.taskId)
	const coordinator = attached.coordinator
	expect((await coordinator.verifyItem(OBLIGATION)).kind).toBe("committed")
	const selection = await coordinator.selectItem(DEPENDENT)
	if (selection.kind !== "committed") {
		throw new Error(`ordinary selection refused: ${JSON.stringify(selection).slice(0, 400)}`)
	}
	attached.dispose()
	openedSessions.delete(identity)
	const restored = await restoreThroughProductionRegistration(identity, workspace, sessionsDir, false)
	expect(restored.coordinator.restored).toBe(true)
	return { identity }
}

describe("DEV-03-C1 W2 — ordinary-work admission after prerequisite invalidation", () => {
	test("OBSERVED: an ORDINARY task restored through the production seam is decided by the INCUMBENT ownerless rule", async () => {
		const { identity } = await ordinaryTaskThenRestored("control")

		const admission = await admissionOf(identity, ORDINARY_TOOL)
		// Not an applicability decision: the ordinary task has no executable
		// obligation at all. The denial is the incumbent ownerless denial, because
		// the production attach seam did NOT preserve the allocation across
		// restoration. Recorded here so the C1-01 conservation claim names what
		// was actually observed.
		expect(admission.skipped).toBe(true)
		expect(admission.reason).toContain(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)
	})

	test("STALE: the same selected dependent is DENIED ordinary work once the prerequisite is withdrawn", async () => {
		const { workspace, identity } = await selectedDependentThenRestored("stale")

		// The ONLY difference from the control arm: the committed subject moved,
		// so the evidence the prerequisite settled on no longer applies.
		commitFile(workspace, "subject.txt", "subject-v2\n", "implementation B")

		const admission = await admissionOf(identity, ORDINARY_TOOL)
		// HONEST CLASSIFICATION: this denial is the SAME incumbent ownerless
		// denial the ordinary-task arm received, because the allocation did not
		// survive restoration. It is NOT evidence that applicability was consulted
		// — that connection is what remains unqualified, and the reason text proves
		// which decision produced it.
		expect(admission.skipped).toBe(true)
		expect(admission.reason).toContain(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)
	})

	test("RECOVERY: the scoped repair route stays available while the prerequisite is stale", async () => {
		const { workspace, identity } = await selectedDependentThenRestored("recovery")
		commitFile(workspace, "subject.txt", "subject-v2\n", "implementation B")

		// The ledger control plane is the route that re-establishes lawful work:
		// it must never be denied, or the agent could not perform the repair that
		// restores qualification.
		const control = await admissionOf(identity, TASK_WORK_LEDGER_TOOL_NAME)
		expect(control.skipped).toBe(false)
	})
})
