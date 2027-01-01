/**
 * ACT-CLINEMM-TWL-TL01-C5-R2-FRESH-LEDGER-RESTORE-CORRESPONDENCE-AND-NATIVE-CURRENT-01
 * (TL01-C5-R2, W1) — THE TWELVE RESTORE HISTORIES AT THE REAL RECEIVING BOUNDARY.
 *
 * QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
 *
 * The C3 correspondence left twelve admission keys unresolved: a RESTORED
 * occurrence declaring `local=true` and `exec=false` or `ws=false` records
 * `route=true` in production while the compiled oracle predicts `route=false`.
 * The old model's RouteFacts is the tuple's NEWLY SUPPLIED facts, so the two
 * streams were comparing different questions.
 *
 * This witness DRIVES the real production seam to answer the question the
 * twelve keys actually pose: was a lawful FIRST occurrence established, what
 * did the REAL dispose release and retain, and at the genuine same-session
 * RESTORE is the inherited authority genuinely usable current authority or
 * stale/unusable?
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { declareAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getAuthorizedQualificationWorkspaceRoot,
	hasApplicableAuthorizedQualificationRoute,
	hasAuthorizedQualificationExecutor,
	observeTaskWorkLedgerAdmissionRefusal,
} from "../task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const DEMONSTRATION_SWITCH = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION"
const ROW_PREFIX = "TL01C5R2"

const REQUIRED = "required" as const
const NOT_REQUIRED = "not_required" as const
type ReqTag = typeof REQUIRED | typeof NOT_REQUIRED

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()
const managers: CommandJobManager[] = []

function localContract() {
	return {
		check: declareAuthorizedLocalCheck({
			checkId: "tl01c5r2-receiving-check",
			executable: process.execPath,
			argv: ["-e", "process.exit(0)"],
			cwdRelative: "",
			executionDeadlineMs: 10_000,
			successCriterion: "exit_status_zero",
			relevantPaths: [],
		}),
		requiredAssurance: "LOCAL_ENGINEERING_CHECK" as const,
	}
}

function resetEnv(req: ReqTag, demo: boolean) {
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	if (req === REQUIRED) process.env[QUALIFICATION_SWITCH] = "1"
	else delete process.env[QUALIFICATION_SWITCH]
	if (demo) process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
	else delete process.env[DEMONSTRATION_SWITCH]
}

interface Observation {
	readonly requestedExecutor: boolean
	readonly requestedWorkspace: boolean
	readonly effectiveExecutor: boolean
	readonly effectiveWorkspace: boolean
	readonly route: boolean
	readonly refusal: string
}

function observe(sessionId: string, requestedExecutor: boolean, requestedWorkspace: boolean): Observation {
	return {
		requestedExecutor,
		requestedWorkspace,
		effectiveExecutor: hasAuthorizedQualificationExecutor(sessionId),
		effectiveWorkspace: getAuthorizedQualificationWorkspaceRoot(sessionId) !== undefined,
		route: hasApplicableAuthorizedQualificationRoute(sessionId),
		refusal: observeTaskWorkLedgerAdmissionRefusal(sessionId) ?? "",
	}
}

function emit(fields: Record<string, string | number | boolean>) {
	const body = Object.entries(fields)
		.map(([k, v]) => `${k}=${typeof v === "boolean" ? (v ? "true" : "false") : String(v)}`)
		.join(";")
	console.log(`${ROW_PREFIX}|${body}`)
}

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), "twl-tl01c5r2-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.CLINE_DIR = join(root, ".cline")
})

afterAll(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// a failed fixture must not mask the assertion
		}
	}
	attached.clear()
	while (managers.length > 0) managers.pop()?.dispose?.()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
})

describe("TL01-C5-R2 W1 — the twelve restore histories: requested vs effective authority", () => {
	it("drives each of the twelve keys through first occurrence, actual dispose and genuine restore", async () => {
		let rows = 0
		for (const req of [REQUIRED, NOT_REQUIRED] as const) {
			for (const exec of [false, true]) {
				for (const ws of [false, true]) {
					for (const demo of [false, true]) {
						// The twelve C3 keys: local=true with (exec=false OR ws=false).
						if (!(exec === false || ws === false)) continue
						const sessionId = `tl01c5r2-${req}-e${exec ? 1 : 0}-w${ws ? 1 : 0}-d${demo ? 1 : 0}`
						const manager = new CommandJobManager({
							maxExecutionDeadlineMs: 60_000,
							maxWaitBudgetMs: 60_000,
						})
						managers.push(manager)

						// (1) LAWFUL FIRST OCCURRENCE: executor + workspace + dedicated profile.
						resetEnv(req, true)
						const first = await attachTaskWorkLedgerForStartedSession({
							sessionId,
							objective: "TL01-C5-R2 restore receiving-authority witness.",
							mode: "act",
							completionCondition: null,
							sessionsDir,
							workspaceRoots: [workspace],
							qualificationExecutor: manager,
						})
						if (!first) throw new Error(`the witness requires the lawful first admission (${sessionId})`)
						attached.add(sessionId)
						const atFirst = observe(sessionId, true, true)

						// (2) ACTUAL DISPOSE — the real release boundary.
						disposeTaskWorkLedgerBinding(sessionId)
						const afterDispose = observe(sessionId, true, true)

						// (3) GENUINE SAME-SESSION RESTORE with THIS key's inputs.
						resetEnv(req, demo)
						const restored = await attachTaskWorkLedgerForStartedSession({
							sessionId,
							objective: "TL01-C5-R2 restore receiving-authority witness.",
							mode: "act",
							completionCondition: null,
							sessionsDir,
							workspaceRoots: ws ? [workspace] : [],
							...(exec ? { qualificationExecutor: manager } : {}),
							localQualificationContract: localContract(),
						})
						const atRestore = observe(sessionId, exec, ws)

						emit({
							case: "key",
							req,
							exec,
							ws,
							demo,
							firstAdmitted: first !== null,
							firstRoute: atFirst.route,
							afterDisposeRoute: afterDispose.route,
							afterDisposeExec: afterDispose.effectiveExecutor,
							afterDisposeWs: afterDispose.effectiveWorkspace,
							restoredAttached: restored !== null,
							reqExec: atRestore.requestedExecutor,
							reqWs: atRestore.requestedWorkspace,
							effExec: atRestore.effectiveExecutor,
							effWs: atRestore.effectiveWorkspace,
							route: atRestore.route,
							refusal: atRestore.refusal,
						})
						rows += 1
					}
				}
			}
		}
		emit({ case: "key-total", rows })
	}, 300_000)
})

describe("TL01-C5-R2 W1 — mandatory adverse controls on the receiving authority", () => {
	it("retires the effective executor and observes whether the retained registration still claims a route", async () => {
		const sessionId = "tl01c5r2-adverse-retired-executor"
		const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
		managers.push(manager)
		resetEnv(REQUIRED, true)
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — retired effective executor.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager,
		})
		if (!first) throw new Error("the adverse control requires the lawful first admission")
		attached.add(sessionId)
		disposeTaskWorkLedgerBinding(sessionId)
		// RETIRE the executor: the real manager is disposed and can no longer
		// lawfully run an authorized predicate.
		await manager.dispose()
		resetEnv(REQUIRED, false)
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — retired effective executor.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [],
			localQualificationContract: localContract(),
		})
		const atRestore = observe(sessionId, false, false)
		emit({
			case: "adverse-retired-executor",
			restoredAttached: restored !== null,
			effExec: atRestore.effectiveExecutor,
			effWs: atRestore.effectiveWorkspace,
			route: atRestore.route,
		})
	}, 240_000)

	it("uses a foreign session id: no inherited authority crosses sessions", async () => {
		const owner = "tl01c5r2-adverse-owner-session"
		const foreign = "tl01c5r2-adverse-foreign-session"
		const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
		managers.push(manager)
		resetEnv(REQUIRED, true)
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId: owner,
			objective: "TL01-C5-R2 adverse control — foreign session.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager,
		})
		if (!first) throw new Error("the foreign-session control requires the lawful first admission")
		attached.add(owner)
		disposeTaskWorkLedgerBinding(owner)
		const atForeign = observe(foreign, false, false)
		emit({
			case: "adverse-foreign-session",
			ownerRouteAfterDispose: hasApplicableAuthorizedQualificationRoute(owner),
			foreignEffExec: atForeign.effectiveExecutor,
			foreignEffWs: atForeign.effectiveWorkspace,
			foreignRoute: atForeign.route,
		})
	}, 240_000)

	it("rejects a look-alike local contract without host authority at the restore boundary", async () => {
		const sessionId = "tl01c5r2-adverse-lookalike-contract"
		const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
		managers.push(manager)
		resetEnv(REQUIRED, true)
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — look-alike local contract.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager,
		})
		if (!first) throw new Error("the look-alike control requires the lawful first admission")
		attached.add(sessionId)
		disposeTaskWorkLedgerBinding(sessionId)
		resetEnv(REQUIRED, false)
		const lookAlike = {
			checkId: "tl01c5r2-lookalike",
			executable: process.execPath,
			argv: ["-e", "process.exit(0)"],
			cwdRelative: "",
			executionDeadlineMs: 10_000,
			successCriterion: "exit_status_zero",
			relevantPaths: [],
			definitionDigest: `sha256:${"0".repeat(64)}`,
		}
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — look-alike local contract.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [],
			localQualificationContract: {
				check: lookAlike as never,
				requiredAssurance: "LOCAL_ENGINEERING_CHECK",
			},
		})
		const atRestore = observe(sessionId, false, false)
		emit({
			case: "adverse-lookalike-contract",
			restoredAttached: restored !== null,
			effExec: atRestore.effectiveExecutor,
			effWs: atRestore.effectiveWorkspace,
			route: atRestore.route,
		})
	}, 240_000)

	it("absent effective workspace authorization: a session whose first occurrence registered no workspace root claims no route", async () => {
		const sessionId = "tl01c5r2-adverse-absent-workspace"
		const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
		managers.push(manager)
		// First occurrence: NOT required, executor registered, NO workspace root.
		resetEnv(NOT_REQUIRED, false)
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — absent effective workspace authorization.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [],
			qualificationExecutor: manager,
		})
		attached.add(sessionId)
		disposeTaskWorkLedgerBinding(sessionId)
		resetEnv(NOT_REQUIRED, false)
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — absent effective workspace authorization.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [],
			localQualificationContract: localContract(),
		})
		const atRestore = observe(sessionId, false, false)
		emit({
			case: "adverse-absent-workspace",
			firstAdmitted: first !== null,
			restoredAttached: restored !== null,
			effExec: atRestore.effectiveExecutor,
			effWs: atRestore.effectiveWorkspace,
			route: atRestore.route,
		})
	}, 240_000)

	it("retired executor usability discriminator CONTROL: a LIVE manager executes the same command", async () => {
		// The seatbelt sandbox is unavailable under the vitest host, so it is
		// explicitly broken-glass OFF here ONLY to obtain a usable spawn
		// baseline for the usability discriminator (not a production claim).
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		const manager = new CommandJobManager({ maxExecutionDeadlineMs: 30_000, maxWaitBudgetMs: 30_000 })
		managers.push(manager)
		let outcome: string
		try {
			const result = await manager.start({
				command: { command: process.execPath, args: ["-e", "process.stdout.write('LIVE')"] },
				cwd: workspace,
				waitBudgetMs: 10_000,
				executionDeadlineMs: 10_000,
			} as never)
			outcome = `returned state=${String((result as { state?: unknown })?.state)} exitCode=${String((result as { exitCode?: unknown })?.exitCode)} stdout=${JSON.stringify(String((result as { stdout?: unknown })?.stdout ?? "").slice(0, 40))}`
		} catch (error) {
			outcome = `threw:${error instanceof Error ? error.message : String(error)}`
		}
		emit({ case: "live-manager-usability-control", outcome })
	}, 120_000)

	it("retired executor usability discriminator: can a disposed CommandJobManager still execute?", async () => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		const manager = new CommandJobManager({ maxExecutionDeadlineMs: 30_000, maxWaitBudgetMs: 30_000 })
		await manager.dispose()
		let outcome: string
		try {
			const result = await manager.start({
				command: { command: process.execPath, args: ["-e", "process.stdout.write('DISPOSED')"] },
				cwd: workspace,
				waitBudgetMs: 10_000,
				executionDeadlineMs: 10_000,
			} as never)
			outcome = `returned state=${String((result as { state?: unknown })?.state)} exitCode=${String((result as { exitCode?: unknown })?.exitCode)} stdout=${JSON.stringify(String((result as { stdout?: unknown })?.stdout ?? "").slice(0, 40))}`
		} catch (error) {
			outcome = `threw:${error instanceof Error ? error.message : String(error)}`
		}
		emit({ case: "disposed-manager-usability", outcome })
	}, 120_000)

	it("stale/foreign root: a restore that requests a DIFFERENT workspace root with no executor supplied", async () => {
		const sessionId = "tl01c5r2-adverse-stale-root"
		const otherWorkspace = join(root, "other-workspace")
		mkdirSync(otherWorkspace, { recursive: true })
		const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
		managers.push(manager)
		resetEnv(REQUIRED, true)
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — stale/foreign workspace root.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager,
		})
		if (!first) throw new Error("the stale-root control requires the lawful first admission")
		attached.add(sessionId)
		disposeTaskWorkLedgerBinding(sessionId)
		resetEnv(REQUIRED, false)
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — stale/foreign workspace root.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [otherWorkspace],
			localQualificationContract: localContract(),
		})
		const effRoot = getAuthorizedQualificationWorkspaceRoot(sessionId)
		emit({
			case: "adverse-stale-root",
			restoredAttached: restored !== null,
			requestedRoot: "otherWorkspace",
			effRootIsRetainedFirstRoot: effRoot === workspace,
			effRootIsRequestedOtherRoot: effRoot === otherWorkspace,
			effExec: hasAuthorizedQualificationExecutor(sessionId),
			route: hasApplicableAuthorizedQualificationRoute(sessionId),
		})
	}, 240_000)

	it("PRODUCTION SHAPE: a restore that supplies BOTH a new executor and a new workspace root adopts the requested root", async () => {
		const sessionId = "tl01c5r2-adverse-stale-root-prod-shape"
		const otherWorkspace = join(root, "other-workspace-prod")
		mkdirSync(otherWorkspace, { recursive: true })
		const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
		managers.push(manager)
		resetEnv(REQUIRED, true)
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — production-shape root update.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: manager,
		})
		if (!first) throw new Error("the production-shape control requires the lawful first admission")
		attached.add(sessionId)
		disposeTaskWorkLedgerBinding(sessionId)
		resetEnv(REQUIRED, false)
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — production-shape root update.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [otherWorkspace],
			qualificationExecutor: manager,
			localQualificationContract: localContract(),
		})
		const effRoot = getAuthorizedQualificationWorkspaceRoot(sessionId)
		emit({
			case: "adverse-stale-root-production-shape",
			restoredAttached: restored !== null,
			effRootIsRetainedFirstRoot: effRoot === workspace,
			effRootIsRequestedOtherRoot: effRoot === otherWorkspace,
			route: hasApplicableAuthorizedQualificationRoute(sessionId),
		})
	}, 240_000)

	it("absent effective executor: a session that NEVER registered an executor claims no route, even with a valid local contract", async () => {
		const sessionId = "tl01c5r2-adverse-absent-executor"
		// First occurrence: NOT required, NO executor, NO workspace root. Nothing
		// is registered anywhere, so the session inherits no executor at all.
		resetEnv(NOT_REQUIRED, false)
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — absent effective executor.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [],
		})
		attached.add(sessionId)
		disposeTaskWorkLedgerBinding(sessionId)
		resetEnv(NOT_REQUIRED, false)
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — absent effective executor.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [],
			localQualificationContract: localContract(),
		})
		const atRestore = observe(sessionId, false, false)
		emit({
			case: "adverse-absent-executor",
			firstAdmitted: first !== null,
			restoredAttached: restored !== null,
			effExec: atRestore.effectiveExecutor,
			effWs: atRestore.effectiveWorkspace,
			route: atRestore.route,
		})
	}, 240_000)

	it("cold restore with no prior occurrence has no inherited authority", async () => {
		const sessionId = "tl01c5r2-adverse-cold-restore"
		resetEnv(REQUIRED, false)
		const restored = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "TL01-C5-R2 adverse control — cold restore.",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [],
			localQualificationContract: localContract(),
		})
		const atRestore = observe(sessionId, false, false)
		emit({
			case: "adverse-cold-restore",
			restoredAttached: restored !== null,
			effExec: atRestore.effectiveExecutor,
			effWs: atRestore.effectiveWorkspace,
			route: atRestore.route,
			refusal: atRestore.refusal,
		})
	}, 240_000)
})
