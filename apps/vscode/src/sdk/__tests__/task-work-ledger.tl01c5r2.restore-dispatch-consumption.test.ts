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
import { afterEach, describe, it, vi } from "vitest"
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

async function settleItem(binding: { coordinator: any }, itemId: string, label: string): Promise<string> {
	const requested = await binding.coordinator.requestVerification(itemId)
	if (requested.kind !== "committed") {
		return `requestRefused:${String((requested as { violation?: unknown })?.violation ?? "unknown")}`
	}
	const attested = await binding.coordinator.attestSemanticCompletion({
		itemId,
		attestationId: `att-tl01c5r2-${label}`,
		account: "the requested engineering work was carried out and the result reported",
		evidenceRefs: [],
	} as never)
	if (attested.kind !== "committed") {
		return `attestRefused:${String((attested as { violation?: unknown })?.violation ?? "unknown")}`
	}
	return "settled"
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
		const settleOutcome = await settleItem(restored, "root", "root")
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
		const settleOutcome = await settleItem(restored, "root", "root")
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
		await settleItem(restored, "root", "root")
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
			settleOutcome = await settleItem(restored as never, "root", "cold-required")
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
		await settleItem(restored, "root", "invalid-contract")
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
	}, 300_000)

	it("TWELVE KEYS — each original C3 key gets its OWN real dispatch counter and result consumption", async () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
		const DEMONSTRATION_SWITCH = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION"
		let rows = 0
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
						const settleOutcome = await settleItem(restored, "root", tag)
						const beforeGate = executions(workspace)
						const decision = await taskWorkLedgerCompletionGate(sessionId)
						const afterGate = executions(workspace)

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
							consumedOutcome: String(authorityOutcome(restored) ?? "unavailable"),
							settleOutcome,
							gatePermitted: decision === undefined,
						})
						rows += 1
					}
				}
			}
		}
		emit({ case: "key-dispatch-total", rows })
		delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
		delete process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION
	}, 900_000)
})
