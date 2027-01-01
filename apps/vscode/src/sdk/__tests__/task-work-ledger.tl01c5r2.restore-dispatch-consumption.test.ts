/**
 * ACT-CLINEMM-TWL-TL01-C5-R2 (W1) — ACTUAL DISPATCH AND RESULT CONSUMPTION AT THE
 * RESTORE RECEIVING BOUNDARY.
 *
 * QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
 *
 * The route observer answers "is a route applicable". This witness answers the
 * stronger question W1 step 2 demands: at a genuine same-session RESTORE whose
 * route is inherited from the disposed occurrence, does the REAL completion gate
 * actually DISPATCH the authorized check and actually CONSUME its result?
 *
 * Dispatch is measured by the check's own side effect (a real file appended to by
 * the real child process), never inferred from a binding or a route flag.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
} from "../task-work-ledger/activation-policy"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { declareAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	hasApplicableAuthorizedQualificationRoute,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const ROW_PREFIX = "TL01C5R2D"
const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const opened = new Set<string>()

function emit(fields: Record<string, string | number | boolean>) {
	const body = Object.entries(fields)
		.map(([k, v]) => `${k}=${typeof v === "boolean" ? (v ? "true" : "false") : String(v)}`)
		.join(";")
	console.log(`${ROW_PREFIX}|${body}`)
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

/** A REAL git working copy with a TRACKED check script that records each run. */
function makeWorkspace(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-"))
	tempRoots.push(root)
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "tl01c5r2@example.invalid"])
	gitIn(root, ["config", "user.name", "TL01 C5 R2"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(
		path.join(root, "check.js"),
		'require("node:fs").appendFileSync("executions.log", "ran\\n")\nprocess.exit(0)\n',
	)
	fs.writeFileSync(path.join(root, "subject.txt"), "subject\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

function executions(workspace: string): number {
	try {
		return fs
			.readFileSync(path.join(workspace, "executions.log"), "utf8")
			.split("\n")
			.filter((line) => line.length > 0).length
	} catch {
		return 0
	}
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function localCheck() {
	return declareAuthorizedLocalCheck({
		checkId: "tl01c5r2-dispatch-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
	})
}

function authorityOutcome(binding: { coordinator: { model(): unknown } }): string | undefined {
	const model = binding.coordinator.model() as unknown as Record<string, unknown>
	const authority = model.qualificationAuthority as { outcome?: string } | null | undefined
	return authority?.outcome
}

afterEach(() => {
	for (const sessionId of opened) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// a failed fixture must not mask the assertion
		}
		try {
			clearSessionExecutionPolicy(sessionId)
		} catch {
			// the policy binding is already gone
		}
	}
	opened.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	delete process.env.CLINE_DIR
})

/**
 * C5-R3 W1b — settle the root obligation through the REAL attestation path.
 *
 * The C5-R2 helper cited `evidenceRefs: []`, which the kernel refuses with
 * `attestation_evidence_unresolved:<item>` (an empty citation set names no
 * observation). This helper cites a REAL artifact that the fixture actually
 * writes into the SESSION-OWNED observation root the production boundary
 * itself grants.
 *
 * Why the session-owned root and not the workspace: `attachTaskWorkLedgerForStartedSession`
 * opens a live evidence location at `join(sessionsDir, `${sessionId}.evidence`)`
 * BEFORE the ledger opens (session-host.ts `openTWLEvidenceLocation`), and that
 * location's `roots()` is the observation authority (`evidence-location.ts:801`).
 * The twelve restore histories deliberately include keys whose restore supplies
 * NO workspace root (`ws=false`), where a workspace path therefore resolves to
 * nothing. The session-owned root is the ONE authorized observation root that is
 * granted for every key.
 *
 * Nothing is forged: no synthetic success flag, no bypass, no hand-set ledger
 * state, no fake host receipt. If the evidence does not resolve, settlement
 * REFUSES and the scenario that assumes settlement fails loudly.
 */
function receivingEvidence(sessionsDir: string, sessionId: string): string {
	const dir = path.join(sessionsDir, `${sessionId}.evidence`)
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, "receiving-boundary-subject.txt")
	fs.writeFileSync(file, `session=${sessionId}\nsubject=restore-receiving-boundary\n`)
	return file
}

async function settleItem(binding: { coordinator: any }, evidenceRef: string, itemId: string, label: string): Promise<string> {
	const evidenceRefs = [evidenceRef]
	const requested = await binding.coordinator.requestVerification(itemId)
	if (requested.kind !== "committed") {
		return `requestRefused:${String((requested as { violation?: unknown })?.violation ?? "unknown")}`
	}
	const attested = await binding.coordinator.attestSemanticCompletion({
		itemId,
		attestationId: `att-tl01c5r2-${label}`,
		account: "the requested engineering work was carried out and the result reported",
		evidenceRefs,
	} as never)
	if (attested.kind !== "committed") {
		return `attestRefused:${String((attested as { violation?: unknown })?.violation ?? "unknown")}`
	}
	return "settled"
}

/**
 * C5-R3 W1b — THE FROZEN TWELVE RESTORE HISTORIES.
 *
 * The twelve original C3 keys: `local=true` with (requested executor absent OR
 * requested workspace absent), crossed with REQUIRED/NOT_REQUIRED and the
 * demonstration flag. Identities are preserved exactly; the roster is declared
 * here so an omission, duplicate or substitution is detectable rather than
 * silently absorbed by a loop.
 */
interface KeySpec {
	readonly req: "required" | "not_required"
	readonly exec: boolean
	readonly ws: boolean
	readonly demo: boolean
}

const keyTag = (k: KeySpec): string => `${k.req}-e${k.exec ? 1 : 0}-w${k.ws ? 1 : 0}-d${k.demo ? 1 : 0}`

const TWELVE_KEYS: readonly KeySpec[] = (() => {
	const keys: KeySpec[] = []
	for (const req of ["required", "not_required"] as const) {
		for (const exec of [false, true]) {
			for (const ws of [false, true]) {
				if (!(exec === false || ws === false)) continue
				for (const demo of [false, true]) keys.push({ req, exec, ws, demo })
			}
		}
	}
	return keys
})()

/** One observed key row, bound to its session and case. */
interface KeyRow extends KeySpec {
	readonly sessionId: string
	readonly firstRoute: boolean
	readonly restoreRoute: boolean
	readonly execBeforeGate: number
	readonly execAfterGate: number
	readonly dispatched: boolean
	readonly consumedOutcome: string
	readonly settleOutcome: string
	readonly gatePermitted: boolean
}

/**
 * THE RECEIVING-BOUNDARY COMPARATOR (fail-closed).
 *
 * Returns every violated receiving-boundary expectation for one key row. An
 * empty array is the ONLY accepted outcome: the real assertions below require
 * it, so a wrong route, a zero or extra dispatch, a wrong consumed result, an
 * unsettled obligation or a false held/stop classification is REJECTED by the
 * consumer rather than merely logged.
 */
function receivingBoundaryProblems(row: KeyRow): string[] {
	const problems: string[] = []
	const key = `${keyTag(row)}@${row.sessionId}`

	// The obligation must be LAWULLY settled. The C5-R2 unresolved-attestation
	// refusal (`attestRefused:attestation_evidence_unresolved:root`) fails here.
	if (row.settleOutcome !== "settled") {
		problems.push(`${key}: root obligation was not lawfully settled (${row.settleOutcome})`)
	}
	// The retained route must be genuinely applicable at the restore boundary.
	if (!row.restoreRoute) {
		problems.push(`${key}: no applicable authorized qualification route at restore`)
	}

	if (row.req === "required") {
		if (!row.firstRoute) {
			problems.push(`${key}: REQUIRED key lost its first-occurrence route`)
		}
		if (row.execBeforeGate !== 0) {
			problems.push(`${key}: unexpected dispatch before the gate (${row.execBeforeGate})`)
		}
		if (row.execAfterGate !== row.execBeforeGate + 1) {
			problems.push(`${key}: expected exactly ONE authorized dispatch, observed ${row.execAfterGate - row.execBeforeGate}`)
		}
		if (!row.dispatched) {
			problems.push(`${key}: REQUIRED key dispatched nothing`)
		}
		if (row.consumedOutcome !== "pass") {
			problems.push(`${key}: consumed result ${row.consumedOutcome} is not the passing qualification result`)
		}
		if (!row.gatePermitted) {
			problems.push(`${key}: gate did not permit completion after lawful settlement`)
		}
	} else {
		if (row.firstRoute) {
			problems.push(`${key}: NOT_REQUIRED key must not hold a first-occurrence route`)
		}
		if (row.execBeforeGate !== 0 || row.execAfterGate !== 0) {
			problems.push(`${key}: NOT_REQUIRED key must dispatch nothing`)
		}
		if (row.dispatched) {
			problems.push(`${key}: NOT_REQUIRED key dispatched a check`)
		}
		if (row.consumedOutcome !== "unavailable") {
			problems.push(`${key}: NOT_REQUIRED key minted an executable result (${row.consumedOutcome})`)
		}
		if (!row.gatePermitted) {
			problems.push(`${key}: gate did not permit completion for the NOT_REQUIRED scenario`)
		}
	}
	return problems
}

describe("TL01-C5-R2 W1 — actual dispatch and result consumption at the restore boundary", () => {
	it("REQUIRED restore with inherited route: the real completion gate dispatches the check and consumes the result", async () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		process.env.CLINE_DIR = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-cline-")), ".cline")
		const workspace = makeWorkspace()
		const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-sessions-"))
		const sessionId = "tl01c5r2d-required-restore-dispatch"
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))

		// (1) LAWFUL FIRST OCCURRENCE with executor + workspace + local contract.
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Carry out the requested engineering task and report what was observed.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager(),
			taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
			localQualificationContract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
		})
		if (!first) throw new Error("the witness requires the lawful first admission")
		opened.add(sessionId)
		const firstRoute = hasApplicableAuthorizedQualificationRoute(sessionId)
		const beforeFirst = executions(workspace)

		// (2) ACTUAL DISPOSE — the real release boundary.
		disposeTaskWorkLedgerBinding(sessionId)
		const afterDisposeRoute = hasApplicableAuthorizedQualificationRoute(sessionId)

		// (3) GENUINE SAME-SESSION RESTORE with NO supplied executor and NO supplied
		// workspace root — the route can only come from the retained registration.
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Carry out the requested engineering task and report what was observed.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [],
			localQualificationContract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
		})
		if (!restored) throw new Error("the witness requires the genuine restore")
		opened.add(sessionId)
		const restoreRoute = hasApplicableAuthorizedQualificationRoute(sessionId)

		// (4) SETTLE the obligation, then drive the REAL completion gate.
		const settleOutcome = await settleItem(restored, receivingEvidence(sessionsDir, sessionId), "root", "root")
		const beforeGate = executions(workspace)
		const decision = await taskWorkLedgerCompletionGate(sessionId)
		const afterGate = executions(workspace)
		const outcome = authorityOutcome(restored)

		emit({
			case: "required-restore-dispatch",
			firstAttached: true,
			firstRoute,
			afterDisposeRoute,
			restoredAttached: true,
			restoreRoute,
			execBeforeFirst: beforeFirst,
			execBeforeGate: beforeGate,
			execAfterGate: afterGate,
			dispatched: afterGate > beforeGate,
			consumedOutcome: String(outcome ?? "unavailable"),
			settleOutcome,
			gatePermitted: decision === undefined,
			gateText:
				typeof decision === "string"
					? decision.slice(0, 120)
					: String((decision as { reason?: string })?.reason ?? "").slice(0, 120),
		})

		// C5-R3 W1b — EXACT ASSERTIONS AT THE RECEIVING BOUNDARY.
		// The restore history must be the genuine one, the obligation must settle
		// LAWFULLY, the gate must dispatch exactly ONE authorized check, consume
		// its passing result, and reach the accepted terminal decision.
		expect(firstRoute).toBe(true)
		expect(afterDisposeRoute).toBe(false)
		expect(restoreRoute).toBe(true)
		expect(settleOutcome).toBe("settled")
		expect(beforeGate).toBe(0)
		expect(afterGate).toBe(beforeGate + 1)
		expect(outcome).toBe("pass")
		// `undefined` IS the accepted terminal decision (the gate permits
		// completion). A generic held result is NOT accepted as success.
		expect(decision).toBeUndefined()
	}, 300_000)

	it("CONTROL — NOT_REQUIRED restore: the real completion gate dispatches NOTHING", async () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		process.env.CLINE_DIR = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-cline-")), ".cline")
		const workspace = makeWorkspace()
		const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-sessions-"))
		const sessionId = "tl01c5r2d-notrequired-restore-dispatch"
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))

		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Carry out the requested engineering task and report what was observed.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager(),
		})
		if (!first) throw new Error("the control requires the lawful first admission")
		opened.add(sessionId)
		disposeTaskWorkLedgerBinding(sessionId)

		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Carry out the requested engineering task and report what was observed.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [],
			localQualificationContract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
		})
		if (!restored) throw new Error("the control requires the genuine restore")
		opened.add(sessionId)
		const settleOutcome = await settleItem(restored, receivingEvidence(sessionsDir, sessionId), "root", "root")
		const beforeGate = executions(workspace)
		await taskWorkLedgerCompletionGate(sessionId)
		const afterGate = executions(workspace)
		emit({
			case: "notrequired-restore-dispatch",
			restoreRoute: hasApplicableAuthorizedQualificationRoute(sessionId),
			settleOutcome,
			execBeforeGate: beforeGate,
			execAfterGate: afterGate,
			dispatched: afterGate > beforeGate,
		})

		// C5-R3 W1b — the NOT_REQUIRED scenario: the requirement is conserved, the
		// gate dispatches NOTHING, and no executable authority or result is minted
		// by this check.
		expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(true)
		expect(settleOutcome).toBe("settled")
		expect(beforeGate).toBe(0)
		expect(afterGate).toBe(beforeGate)
		expect(afterGate > beforeGate).toBe(false)
		expect(authorityOutcome(restored) ?? "unavailable").toBe("unavailable")
	}, 300_000)

	it("ADVERSE — a RESTORED session with NO usable route stops LATE and truthfully (never a false fresh refusal)", async () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		process.env.CLINE_DIR = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-cline-")), ".cline")
		const workspace = makeWorkspace()
		const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-sessions-"))
		const sessionId = "tl01c5r2d-adverse-restore-no-route"
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))

		// (1) LAWFUL FIRST OCCURRENCE — the durable ledger and the requirement exist.
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Carry out the requested engineering task and report what was observed.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager(),
			taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
			localQualificationContract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
		})
		if (!first) throw new Error("the adverse control requires the lawful first admission")
		opened.add(sessionId)
		const firstRoute = hasApplicableAuthorizedQualificationRoute(sessionId)

		// (2) ACTUAL DISPOSE — the local contract is released (4260/4320).
		disposeTaskWorkLedgerBinding(sessionId)

		// (3) GENUINE RESTORE that supplies NO local contract and NO demonstration
		// profile: the inherited executor/workspace remain, so the session is NOT
		// freshly refused — but NO authorization channel exists, so no route does.
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Carry out the requested engineering task and report what was observed.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [],
		})
		if (!restored) throw new Error("a restored session must not be falsely refused as a FRESH unroutable admission")
		opened.add(sessionId)
		const restoreRoute = hasApplicableAuthorizedQualificationRoute(sessionId)

		// (4) the REAL completion gate must produce the truthful LATE stop.
		await settleItem(restored, receivingEvidence(sessionsDir, sessionId), "root", "root")
		const beforeGate = executions(workspace)
		const decision = await taskWorkLedgerCompletionGate(sessionId)
		const afterGate = executions(workspace)
		const reason =
			typeof decision === "string" ? decision : String((decision as { reason?: string } | undefined)?.reason ?? "")

		emit({
			case: "adverse-restore-no-route-late-stop",
			firstRoute,
			restoreAttached: true,
			restoreRoute,
			execBeforeGate: beforeGate,
			execAfterGate: afterGate,
			dispatched: afterGate > beforeGate,
			gateStopped: decision !== undefined,
			gateReason: reason.slice(0, 160),
		})

		// C5-R3 W1b — an UNAVAILABLE required route with otherwise settled
		// prerequisites: zero dispatch and the TYPED qualification dead-end at the
		// established production seam. A generic `hold_parent_completion` is NOT
		// late termination and is rejected here.
		expect(firstRoute).toBe(true)
		expect(restoreRoute).toBe(false)
		expect(afterGate).toBe(beforeGate)
		expect(afterGate).toBe(0)
		expect(decision).toBeDefined()
		expect(reason).toContain("twl_qualification_unproven")
		expect(reason).not.toContain("hold_parent_completion")
	}, 300_000)

	it("ADVERSE — COLD restore (a fresh host process): the durable ledger survives, every in-memory registration does not", async () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		process.env.CLINE_DIR = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-cline-")), ".cline")
		const workspace = makeWorkspace()
		const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-sessions-"))
		const sessionId = "tl01c5r2d-adverse-cold-restore-required"
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))

		// PROCESS A — the lawful admission that writes the DURABLE ledger.
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Carry out the requested engineering task and report what was observed.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager(),
			taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
			localQualificationContract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
		})
		if (!first) throw new Error("the cold-restore control requires the lawful first admission")
		opened.add(sessionId)
		const processARoute = hasApplicableAuthorizedQualificationRoute(sessionId)
		// PROCESS A ENDS: the binding is released, which closes the durable
		// ledger's writer lock exactly as a process exit does. The durable ledger
		// itself stays on disk — only the in-process state is gone.
		disposeTaskWorkLedgerBinding(sessionId)

		// PROCESS B — a FRESH module instance: the incumbent session-keyed maps
		// (qualificationExecutors / qualificationWorkspaceRoots) are EMPTY, exactly
		// as in a restarted host. Nothing is cleared or forged here; this is a new
		// process reading the SAME durable ledger from disk.
		vi.resetModules()
		const cold = await import("../task-work-ledger/session-host")
		const coldRouteBeforeAttach = cold.hasApplicableAuthorizedQualificationRoute(sessionId)
		const coldExecutor = cold.hasAuthorizedQualificationExecutor(sessionId)
		const coldWorkspace = cold.getAuthorizedQualificationWorkspaceRoot(sessionId) !== undefined

		const restored = await cold.attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Carry out the requested engineering task and report what was observed.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [],
		})
		const coldAttached = restored !== null
		const coldRouteAfterAttach = cold.hasApplicableAuthorizedQualificationRoute(sessionId)
		const coldRefusal = cold.observeTaskWorkLedgerAdmissionRefusal(sessionId) ?? ""

		// THE REAL COMPLETION GATE, in the RESTARTED host: a required session
		// with NO effective executor and NO effective workspace must stop LATE and
		// truthfully (never a false fresh refusal) and must dispatch NOTHING.
		let settleOutcome = "unsettled"
		let gateStopped = false
		let gateReason = ""
		let beforeGate = 0
		let afterGate = 0
		if (restored) {
			settleOutcome = await settleItem(
				restored as never,
				receivingEvidence(sessionsDir, sessionId),
				"root",
				"cold-required",
			)
			beforeGate = executions(workspace)
			const decision = await cold.taskWorkLedgerCompletionGate(sessionId)
			afterGate = executions(workspace)
			gateStopped = decision !== undefined
			gateReason =
				typeof decision === "string" ? decision : String((decision as { reason?: string } | undefined)?.reason ?? "")
		}

		emit({
			case: "adverse-cold-restore-required",
			processARoute,
			coldExecutor,
			coldWorkspace,
			coldRouteBeforeAttach,
			coldAttached,
			coldRouteAfterAttach,
			coldRefusal,
			settleOutcome,
			execBeforeGate: beforeGate,
			execAfterGate: afterGate,
			dispatched: afterGate > beforeGate,
			gateStopped,
			gateReason: gateReason.slice(0, 160),
		})

		// C5-R3 W1b — a COLD restore: the durable ledger survives, every in-memory
		// registration does not, the session is NOT falsely refused as a fresh
		// admission, and the REAL gate stops LATE with the typed dead-end and zero
		// dispatch.
		expect(processARoute).toBe(true)
		expect(coldExecutor).toBe(false)
		expect(coldWorkspace).toBe(false)
		expect(coldRouteBeforeAttach).toBe(false)
		expect(coldAttached).toBe(true)
		expect(coldRouteAfterAttach).toBe(false)
		expect(coldRefusal).toBe("durable_ledger_present")
		expect(settleOutcome).toBe("settled")
		expect(afterGate).toBe(0)
		expect(afterGate).toBe(beforeGate)
		expect(gateStopped).toBe(true)
		expect(gateReason).toContain("twl_qualification_unproven")
	}, 300_000)

	it("ADVERSE — a restore with an INVALID (non-host) local contract: no route and the REAL gate stops LATE with zero dispatch", async () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		process.env.CLINE_DIR = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-cline-")), ".cline")
		const workspace = makeWorkspace()
		const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-sessions-"))
		const sessionId = "tl01c5r2d-adverse-invalid-contract"
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))

		// (1) LAWFUL routed first occurrence: required, so the admission needs a
		// REAL route — a host-authorized local contract on a real executor and
		// authorized workspace root.
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Carry out the requested engineering task and report what was observed.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager(),
			taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
			localQualificationContract: {
				check: localCheck(),
				requiredAssurance: "LOCAL_ENGINEERING_CHECK",
			},
		})
		if (!first) throw new Error("the invalid-contract control requires the lawful first admission")
		opened.add(sessionId)
		disposeTaskWorkLedgerBinding(sessionId)

		// (2) GENUINE RESTORE that carries a LOOK-ALIKE contract: it has no host
		// authority, so it must create no contract and confer no route.
		const lookAlike = {
			checkId: "tl01c5r2d-lookalike",
			executable: process.execPath,
			argv: ["check.js"],
			cwdRelative: "",
			executionDeadlineMs: 30_000,
			successCriterion: "exit_status_zero",
			relevantPaths: ["subject.txt"],
			definitionDigest: `sha256:${"0".repeat(64)}`,
		}
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Carry out the requested engineering task and report what was observed.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [],
			localQualificationContract: {
				check: lookAlike as never,
				requiredAssurance: "LOCAL_ENGINEERING_CHECK",
			},
		})
		if (!restored) throw new Error("an invalid local contract must not turn a restore into a fresh refusal")
		opened.add(sessionId)
		const route = hasApplicableAuthorizedQualificationRoute(sessionId)

		// (3) the REAL gate must stop LATE and dispatch NOTHING.
		await settleItem(restored, receivingEvidence(sessionsDir, sessionId), "root", "invalid-contract")
		const beforeGate = executions(workspace)
		const decision = await taskWorkLedgerCompletionGate(sessionId)
		const afterGate = executions(workspace)
		const reason =
			typeof decision === "string" ? decision : String((decision as { reason?: string } | undefined)?.reason ?? "")

		emit({
			case: "adverse-invalid-contract-late-stop",
			restoreAttached: true,
			route,
			consumedOutcome: String(authorityOutcome(restored) ?? "unavailable"),
			execBeforeGate: beforeGate,
			execAfterGate: afterGate,
			dispatched: afterGate > beforeGate,
			gateStopped: decision !== undefined,
			gateReason: reason.slice(0, 160),
		})

		// C5-R3 W1b — a LOOK-ALIKE (non-host) local contract confers NO route: it
		// mints no executable authority, dispatches nothing, and the REAL gate
		// stops late with the typed dead-end.
		expect(route).toBe(false)
		expect(authorityOutcome(restored) ?? "unavailable").toBe("unavailable")
		expect(afterGate).toBe(beforeGate)
		expect(afterGate).toBe(0)
		expect(decision).toBeDefined()
		expect(reason).toContain("twl_qualification_unproven")
	}, 300_000)

	it("TWELVE KEYS — each original C3 key gets its OWN real dispatch counter and result consumption", async () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
		const DEMONSTRATION_SWITCH = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION"
		const keyRows: KeyRow[] = []
		for (const req of ["required", "not_required"] as const) {
			for (const exec of [false, true]) {
				for (const ws of [false, true]) {
					// THE TWELVE C3 KEYS: local=true with (exec=false OR ws=false).
					if (!(exec === false || ws === false)) continue
					for (const demo of [false, true]) {
						const tag = `${req}-e${exec ? 1 : 0}-w${ws ? 1 : 0}-d${demo ? 1 : 0}`
						const workspace = makeWorkspace()
						const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-key-sessions-"))
						const sessionId = `tl01c5r2d-key-${tag}`
						process.env.CLINE_DIR = path.join(
							fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-key-cline-")),
							".cline",
						)
						opened.add(sessionId)

						// (1) LAWFUL FIRST OCCURRENCE with executor + workspace.
						if (req === "required") process.env[QUALIFICATION_SWITCH] = "1"
						else delete process.env[QUALIFICATION_SWITCH]
						process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
						// The session execution policy is resolved from the CURRENT
						// environment, so it is bound AFTER this key's requirement is set.
						bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
						const first = await attachTaskWorkLedgerForStartedSession({
							sessionId,
							objective: "Carry out the requested engineering task and report what was observed.",
							mode: "act",
							sessionsDir,
							workspaceRoots: [workspace],
							qualificationExecutor: manager(),
							...(req === "required"
								? { taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never }
								: {}),
						})
						if (!first) throw new Error(`the key witness requires the lawful first admission (${tag})`)
						const firstRoute = hasApplicableAuthorizedQualificationRoute(sessionId)

						// (2) ACTUAL DISPOSE.
						disposeTaskWorkLedgerBinding(sessionId)

						// (3) GENUINE RESTORE with THIS key's inputs.
						if (req === "required") process.env[QUALIFICATION_SWITCH] = "1"
						else delete process.env[QUALIFICATION_SWITCH]
						if (demo) process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
						else delete process.env[DEMONSTRATION_SWITCH]
						const restored = await attachTaskWorkLedgerForStartedSession({
							sessionId,
							objective: "Carry out the requested engineering task and report what was observed.",
							mode: "act",
							sessionsDir,
							workspaceRoots: ws ? [workspace] : [],
							...(exec ? { qualificationExecutor: manager() } : {}),
							localQualificationContract: {
								check: localCheck(),
								requiredAssurance: "LOCAL_ENGINEERING_CHECK",
							},
						})
						if (!restored) throw new Error(`a restored session must attach (${tag})`)
						const restoreRoute = hasApplicableAuthorizedQualificationRoute(sessionId)

						// (4) SETTLE and drive the REAL completion gate, counting ACTUAL
						// child-process executions (the check appends to executions.log).
						const settleOutcome = await settleItem(restored, receivingEvidence(sessionsDir, sessionId), "root", tag)
						const beforeGate = executions(workspace)
						const decision = await taskWorkLedgerCompletionGate(sessionId)
						const afterGate = executions(workspace)

						const consumedOutcome = String(authorityOutcome(restored) ?? "unavailable")
						const gatePermitted = decision === undefined
						emit({
							case: "key-dispatch",
							req,
							exec,
							ws,
							demo,
							firstRoute,
							restoreRoute,
							execBeforeGate: beforeGate,
							execAfterGate: afterGate,
							dispatched: afterGate > beforeGate,
							consumedOutcome,
							settleOutcome,
							gatePermitted,
						})
						keyRows.push({
							req,
							exec,
							ws,
							demo,
							sessionId,
							firstRoute,
							restoreRoute,
							execBeforeGate: beforeGate,
							execAfterGate: afterGate,
							dispatched: afterGate > beforeGate,
							consumedOutcome,
							settleOutcome,
							gatePermitted,
						})
					}
				}
			}
		}
		emit({ case: "key-dispatch-total", rows: keyRows.length })

		// C5-R3 W1b — ROSTER INTEGRITY: exactly twelve unique keys, no omission,
		// no duplicate and no substitution.
		const observedTags = keyRows.map((row) => keyTag(row))
		const expectedTags = TWELVE_KEYS.map((key) => keyTag(key))
		expect(observedTags).toHaveLength(12)
		expect(new Set(observedTags).size).toBe(12)
		expect([...observedTags].sort()).toEqual([...expectedTags].sort())
		expect(new Set(keyRows.map((row) => row.sessionId)).size).toBe(12)

		// C5-R3 W1b — THE RECEIVING-BOUNDARY ASSERTIONS. Every key's route,
		// dispatch count, consumed result and completion decision must be exactly
		// what the receiving boundary requires; one violated expectation fails.
		const problems = keyRows.flatMap((row) => receivingBoundaryProblems(row))
		expect(problems).toEqual([])

		// The six REQUIRED keys dispatched exactly one check each and consumed its
		// passing result; the six NOT_REQUIRED keys dispatched nothing and minted
		// no executable authority.
		expect(keyRows.filter((row) => row.req === "required" && row.dispatched)).toHaveLength(6)
		expect(keyRows.filter((row) => row.req === "required" && row.consumedOutcome === "pass")).toHaveLength(6)
		expect(keyRows.filter((row) => row.req === "not_required" && row.dispatched)).toHaveLength(0)
		expect(keyRows.filter((row) => row.req === "not_required" && row.consumedOutcome === "unavailable")).toHaveLength(6)

		delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
		delete process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION
	}, 900_000)
})

it("HOLD CONTROL — a pending retained route with an UNPAID obligation HOLDS, which is distinct from unavailable-route termination", async () => {
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env.CLINE_DIR = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-hold-cline-")), ".cline")
	const workspace = makeWorkspace()
	const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "tl01c5r2d-hold-sessions-"))
	const sessionId = "tl01c5r2d-pending-route-hold"
	bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
	const first = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
		localQualificationContract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
	})
	if (!first) throw new Error("the hold control requires the lawful first admission")
	opened.add(sessionId)
	disposeTaskWorkLedgerBinding(sessionId)
	const restored = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [],
		localQualificationContract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
	})
	if (!restored) throw new Error("the hold control requires the genuine restore")
	opened.add(sessionId)
	const pendingRoute = hasApplicableAuthorizedQualificationRoute(sessionId)
	// The obligation is DELIBERATELY left unpaid: no settlement is performed.
	const decision = await taskWorkLedgerCompletionGate(sessionId)
	const reason = typeof decision === "string" ? decision : String((decision as { reason?: string } | undefined)?.reason ?? "")
	emit({
		case: "pending-route-hold-control",
		pendingRoute,
		gatePermitted: decision === undefined,
		gateReason: reason.slice(0, 160),
	})
	// A PENDING route HOLDS on the unpaid obligation...
	expect(pendingRoute).toBe(true)
	expect(decision).toBeDefined()
	expect(reason).toContain("hold_parent_completion")
	// ...and that HOLD is DISTINCT from the unavailable-route termination.
	expect(reason).not.toContain("twl_qualification_unproven")
}, 300_000)

describe("C5-R3 W1b — NECESSITY CONTROLS on the receiving-boundary comparator", () => {
	const genuineRequired: KeyRow = {
		req: "required",
		exec: false,
		ws: false,
		demo: false,
		sessionId: "tl01c5r2d-key-required-e0-w0-d0",
		firstRoute: true,
		restoreRoute: true,
		execBeforeGate: 0,
		execAfterGate: 1,
		dispatched: true,
		consumedOutcome: "pass",
		settleOutcome: "settled",
		gatePermitted: true,
	}
	const genuineNotRequired: KeyRow = {
		req: "not_required",
		exec: false,
		ws: false,
		demo: false,
		sessionId: "tl01c5r2d-key-not_required-e0-w0-d0",
		firstRoute: false,
		restoreRoute: true,
		execBeforeGate: 0,
		execAfterGate: 0,
		dispatched: false,
		consumedOutcome: "unavailable",
		settleOutcome: "settled",
		gatePermitted: true,
	}

	it("accepts the genuine REQUIRED and NOT_REQUIRED rows", () => {
		expect(receivingBoundaryProblems(genuineRequired)).toEqual([])
		expect(receivingBoundaryProblems(genuineNotRequired)).toEqual([])
	})

	it("REJECTS the C5-R2 unresolved-attestation path", () => {
		const refused: KeyRow = {
			...genuineRequired,
			settleOutcome: "attestRefused:attestation_evidence_unresolved:root",
			gatePermitted: false,
		}
		const problems = receivingBoundaryProblems(refused)
		expect(problems.length).toBeGreaterThan(0)
		expect(problems.join(" ")).toContain("not lawfully settled")
	})

	it("REJECTS route falsification", () => {
		expect(receivingBoundaryProblems({ ...genuineRequired, restoreRoute: false }).length).toBeGreaterThan(0)
		expect(receivingBoundaryProblems({ ...genuineRequired, firstRoute: false }).length).toBeGreaterThan(0)
	})

	it("REJECTS a zero-dispatch REQUIRED key and an extra dispatch", () => {
		expect(receivingBoundaryProblems({ ...genuineRequired, dispatched: false, execAfterGate: 0 }).length).toBeGreaterThan(0)
		expect(receivingBoundaryProblems({ ...genuineRequired, execAfterGate: 2 }).length).toBeGreaterThan(0)
	})

	it("REJECTS a wrong consumed result", () => {
		expect(receivingBoundaryProblems({ ...genuineRequired, consumedOutcome: "fail" }).length).toBeGreaterThan(0)
		expect(receivingBoundaryProblems({ ...genuineRequired, consumedOutcome: "unavailable" }).length).toBeGreaterThan(0)
	})

	it("REJECTS a false held/stop classification", () => {
		expect(receivingBoundaryProblems({ ...genuineRequired, gatePermitted: false }).length).toBeGreaterThan(0)
	})

	it("REJECTS a NOT_REQUIRED key that dispatched or minted authority", () => {
		expect(receivingBoundaryProblems({ ...genuineNotRequired, dispatched: true, execAfterGate: 1 }).length).toBeGreaterThan(0)
		expect(receivingBoundaryProblems({ ...genuineNotRequired, consumedOutcome: "pass" }).length).toBeGreaterThan(0)
		expect(receivingBoundaryProblems({ ...genuineNotRequired, firstRoute: true }).length).toBeGreaterThan(0)
	})
})
