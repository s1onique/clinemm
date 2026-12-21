/**
 * ACT-CLINEMM-AA-02-C3-C2-BATCH-AUTHORITY-AND-CONTAINMENT-CONTRACT-01
 * + ACT-CLINEMM-AA-02-C3-C2-C1-EXACT-SUBJECT-BATCH-LIFECYCLE-CORRESPONDENCE-01
 * W3 — EXECUTABLE MODEL-to-PRODUCTION CORRESPONDENCE (batch aggregate AND
 * lifecycle).
 *
 * Model side: the runner compiles and EXECUTES the verified batch model's own
 * `AggKind` / `AggSrc` / `AggObligations` / `Step` / `Run`
 * (`aa02c3c2.correspondence-harness.dfy`) and hands the emitted
 * `AA02C3C2_ROW|…` / `AA02C3C2_LIFE|…` lines here through
 * `AA02C3C2_ORACLE_PATH`. Every model value compared below is a PRODUCED value.
 *
 * Production side:
 *   - batch authority rows: the REAL evaluator seam (path-authority evidence →
 *     host authorization → session ALL projection → Seatbelt envelope →
 *     `evaluateCommandToolApprovalWithPlan`) over a disposable workspace;
 *   - lifecycle rows (BATCH_AUTO_PATH / BATCH_OPAQUE_ASK / BATCH_REVOKED): the
 *     REAL composed host / coordinator / executor seam
 *     (`fixtures/aa02c3c1.composed-lifecycle-seam.ts` — REAL host authority
 *     closures, REAL `SdkInteractionCoordinator`, REAL `AgentRuntime` +
 *     `createShellTool`, REAL `MvdanShHelper` where authority is established,
 *     real counted executor) under the incident's effective task ALL grant AND
 *     mandatory containment context (`sandboxMode: "seatbelt-experimental"`).
 *     Independent counters: card publications, raw vs distinct committed
 *     `awaiting_approval` phases, admitted OCCURRENCES vs underlying per-entry
 *     executor invocations, terminal results attributed to the admitted
 *     occurrence, and the required execution constraints (hardened plan +
 *     mandatory Seatbelt obligation) observed at executor admission.
 *
 * ACT-CLINEMM-AA-02-C3-C2-C1 fields COMPARED per lifecycle row (all of them):
 *   decision, manualPublished, approvalWaitCommitted (DISTINCT committed
 *   phases), admitted (occurrence lifecycles), terminal (terminal dispositions
 *   of an admitted execution), admittedConstraintCount, terminalConstraintCount.
 * Model obligation ids are an abstract constraint set; the production count is
 * the number of DISTINCT required execution-constraint kinds carried into
 * executor admission and conserved onto the admitted occurrence's terminal
 * result (the model's own vocabulary: hardened argv / containment obligation).
 *
 * Without `AA02C3C2_ORACLE_PATH` the suite is skipped (the runner always sets
 * it AND requires zero skipped tests).
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { buildPathAuthorityEvidence, type CommandHostAuthorization } from "@cline/core"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import {
	applySeatbeltAuthorityEnvelope,
	evaluateCommandToolApprovalWithPlan,
	getCommandHostAuthorization,
} from "../sdk-tool-policies"
import { resolveSessionHostAuthorization, SessionAutoApprovalStore, stripRequiresApproval } from "../session-auto-approval"
import {
	type Adm,
	composeAndObserve,
	createDisposableRepo,
	type DisposableRepo,
	LIVE_ALL,
	type ManualOutcome,
	type Observed,
	runManual,
} from "./fixtures/aa02c3c1.composed-lifecycle-seam"

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@/services/telemetry", () => ({
	telemetryService: { captureGrpcResponseSize: () => {} },
}))
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({
			apiBaseUrl: "https://api.cline.bot",
			appBaseUrl: "https://app.cline.bot",
			environment: "test",
		}),
	},
	ClineEndpoint: {
		initialize: vi.fn(),
		get instance() {
			return undefined
		},
		config: () => ({ isSelfHosted: () => false }),
		isSelfHosted: () => false,
	},
}))
vi.mock("../../services/banner/BannerService", () => ({
	BannerService: {
		get: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		initialize: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		reset: vi.fn(),
	},
}))

const ORACLE_PATH = (process.env.AA02C3C2_ORACLE_PATH ?? "").trim()

type DecisionName = "allow" | "ask" | "deny"

interface BatchRow {
	id: string
	kind: DecisionName
	source: string
	obligationCount: number
}
interface LifeRow {
	id: string
	decision: DecisionName
	manualPublished: number
	approvalWaitCommitted: number
	admitted: number
	terminal: number
	admittedConstraintCount: number
	terminalConstraintCount: number
}

function readOracle(): { batch: Map<string, BatchRow>; life: Map<string, LifeRow> } {
	const raw = ORACLE_PATH.length > 0 ? readFileSync(ORACLE_PATH, "utf8") : ""
	const batch = new Map<string, BatchRow>()
	const life = new Map<string, LifeRow>()
	for (const line of raw.split("\n")) {
		const t = line.trim()
		if (t.startsWith("AA02C3C2_ROW|")) {
			const f = t.split("|")
			const kv = (k: string) => f.find((x) => x.startsWith(`${k}=`))?.slice(k.length + 1) ?? ""
			batch.set(f[1]!, {
				id: f[1]!,
				kind: kv("kind") as DecisionName,
				source: kv("source"),
				obligationCount: Number(kv("obligationCount")),
			})
		} else if (t.startsWith("AA02C3C2_LIFE|")) {
			const f = t.split("|")
			const kv = (k: string) => f.find((x) => x.startsWith(`${k}=`))?.slice(k.length + 1) ?? ""
			life.set(f[1]!, {
				id: f[1]!,
				decision: kv("decision") as DecisionName,
				manualPublished: Number(kv("manualPublished")),
				approvalWaitCommitted: Number(kv("approvalWaitCommitted")),
				admitted: Number(kv("admitted")),
				terminal: Number(kv("terminal")),
				admittedConstraintCount: Number(kv("admittedConstraintCount")),
				terminalConstraintCount: Number(kv("terminalConstraintCount")),
			})
		}
	}
	return { batch, life }
}

let workspaceRoot: string
let fileA: string
let fileB: string
let seamRepo: DisposableRepo

beforeAll(() => {
	workspaceRoot = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3c2-cor-")))
	mkdirSync(join(workspaceRoot, "src"), { recursive: true })
	fileA = join(workspaceRoot, "src", "alpha.ts")
	fileB = join(workspaceRoot, "src", "beta.ts")
	writeFileSync(fileA, "export const alpha = 1\nexport const needle = 1\n", "utf8")
	writeFileSync(fileB, "export const beta = 2\nexport const needle = 2\n", "utf8")
	seamRepo = createDisposableRepo()
})

afterAll(() => {
	try {
		seamRepo.dispose()
	} catch {
		// best effort
	}
	try {
		rmSync(workspaceRoot, { recursive: true, force: true })
	} catch {
		// best effort
	}
})

/** The REAL production evaluator seam under the bound task ALL grant with the
 * incident's mandatory-Seatbelt configuration. */
function evalProduction(commands: string[], opts?: { denyPattern?: RegExp }) {
	const store = new SessionAutoApprovalStore()
	store.setOverride("task-c3c2-cor", "all")
	const override = store.getOverride("task-c3c2-cor")
	const evidence = buildPathAuthorityEvidence({
		workspaceRoots: [workspaceRoot],
		cwd: workspaceRoot,
		command: commands,
	})
	const pathAuthorityEvidence = evidence.ok ? evidence.evidence : undefined
	let hostAuthorization: CommandHostAuthorization = getCommandHostAuthorization(
		"run_commands",
		DEFAULT_AUTO_APPROVAL_SETTINGS,
		undefined,
		{
			workspaceRoots: pathAuthorityEvidence?.roots,
			cwd: pathAuthorityEvidence?.cwd ?? undefined,
			pathAuthorityEvidence,
		},
		commands,
	)
	let toolInput: unknown = commands
	if (override === "all") {
		const projected = resolveSessionHostAuthorization(hostAuthorization, override)
		if (projected) hostAuthorization = projected
		toolInput = stripRequiresApproval(commands)
		hostAuthorization = applySeatbeltAuthorityEnvelope(hostAuthorization, "seatbelt-experimental")
	}
	if (opts?.denyPattern) {
		const p = opts.denyPattern
		hostAuthorization = {
			...hostAuthorization,
			explicitDenyRules: [{ pattern: p, source: "aa02c3c2_correspondence_deny" }],
		}
	}
	return evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-AA-02-C3-C2-C1 — LIFECYCLE CORRESPONDENCE AT THE REAL COMPOSED
// HOST / COORDINATOR / EXECUTOR SEAM (incident containment context).
// ---------------------------------------------------------------------------

/** The incident's mandatory containment context (mode ALL + Seatbelt). */
const INCIDENT_CONTAINMENT = "seatbelt-experimental" as const

const ALL_SAFE_BATCH = (): string[] => [
	`cat ${join(seamRepo.repoRoot, "src/alpha.ts")}`,
	`cat ${join(seamRepo.repoRoot, "src/beta.ts")}`,
]
const MIXED_REPAIRED_BATCH = (): string[] => [
	`cat ${join(seamRepo.repoRoot, "src/alpha.ts")}`,
	`grep -n alpha ${join(seamRepo.repoRoot, "src/beta.ts")} | head -20`,
]
const UNSAFE_LEAF_BATCH = (): string[] => [`cat ${join(seamRepo.repoRoot, "src/alpha.ts")}`, `echo hi | rm -rf "$HOME"`]

/** The exact lifecycle fields compared against the executed model row. */
interface LifecycleCounters {
	decision: DecisionName
	manualPublished: number
	approvalWaitCommitted: number
	admitted: number
	terminal: number
	admittedConstraintCount: number
	terminalConstraintCount: number
}

const LIFECYCLE_FIELDS: Array<keyof LifecycleCounters> = [
	"decision",
	"manualPublished",
	"approvalWaitCommitted",
	"admitted",
	"terminal",
	"admittedConstraintCount",
	"terminalConstraintCount",
]

interface ExecutorContext {
	toolCallId?: string
	sessionId?: string
	runId?: string
	commandExecutionPlan?: { transformedInput?: { commands?: string[] } }
	mandatorySeatbeltExecution?: unknown
}

/**
 * Production observation of the required execution constraints carried into
 * executor admission, as DISTINCT obligation kinds:
 *   - `hardened-execution-plan`: the hardened plan + transformed input reached
 *     the real executor boundary;
 *   - `mandatory-seatbelt-containment`: the executor-side Seatbelt obligation
 *     (`context.mandatorySeatbeltExecution === true`) reached the boundary.
 * The count is 0 when nothing was admitted (no constraint reached an executor).
 * `terminalConstraintCount` counts the same kinds ONLY when a non-error
 * terminal tool result is attributed to the admitted occurrence.
 */
function productionConstraintCounts(
	occurrenceAdmissions: Adm[],
	terminalParts: Array<{ toolCallId?: string; isError?: boolean }>,
): { admittedConstraintCount: number; terminalConstraintCount: number } {
	if (occurrenceAdmissions.length === 0) {
		return { admittedConstraintCount: 0, terminalConstraintCount: 0 }
	}
	const kinds = new Set<string>()
	for (const admission of occurrenceAdmissions) {
		const ctx = admission.context as unknown as ExecutorContext
		if (ctx.commandExecutionPlan?.transformedInput !== undefined) kinds.add("hardened-execution-plan")
		if (ctx.mandatorySeatbeltExecution === true) kinds.add("mandatory-seatbelt-containment")
	}
	const admittedToolCallIds = new Set(occurrenceAdmissions.map((a) => a.toolCallId))
	const terminalOfAdmitted = terminalParts.filter(
		(p) => p.toolCallId !== undefined && admittedToolCallIds.has(p.toolCallId) && p.isError !== true,
	)
	return {
		admittedConstraintCount: kinds.size,
		terminalConstraintCount: terminalOfAdmitted.length > 0 ? kinds.size : 0,
	}
}

/** Production counters from a composed automatic occurrence. */
function countersFromObserved(observed: Observed): LifecycleCounters {
	const admittedOccurrences = new Set(observed.admissions.map((a) => a.toolCallId))
	const { admittedConstraintCount, terminalConstraintCount } = productionConstraintCounts(
		observed.admissions,
		observed.terminalParts,
	)
	return {
		decision: observed.decision?.kind as DecisionName,
		manualPublished: observed.publishedHits,
		approvalWaitCommitted: observed.awaitingApprovalDistinct,
		admitted: admittedOccurrences.size,
		terminal: observed.terminalParts.filter(
			(p) => p.toolCallId !== undefined && admittedOccurrences.has(p.toolCallId) && p.isError !== true,
		).length,
		admittedConstraintCount,
		terminalConstraintCount,
	}
}

/** Production counters for an unresolved manual ASK, BEFORE any operator answer. */
function countersFromManualPending(outcome: ManualOutcome): LifecycleCounters {
	return {
		decision: outcome.decisionKind as DecisionName,
		manualPublished: outcome.beforeAuthorization.publishedHits,
		approvalWaitCommitted: outcome.beforeAuthorization.awaitingApprovalDistinct,
		admitted: outcome.admissionsBeforeAuthorization,
		terminal: 0,
		admittedConstraintCount: 0,
		terminalConstraintCount: 0,
	}
}

function countersFromLifeRow(row: LifeRow): LifecycleCounters {
	return {
		decision: row.decision,
		manualPublished: row.manualPublished,
		approvalWaitCommitted: row.approvalWaitCommitted,
		admitted: row.admitted,
		terminal: row.terminal,
		admittedConstraintCount: row.admittedConstraintCount,
		terminalConstraintCount: row.terminalConstraintCount,
	}
}

function pickLifecycle(source: LifecycleCounters): Partial<LifecycleCounters> {
	return Object.fromEntries(LIFECYCLE_FIELDS.map((field) => [field, source[field]])) as Partial<LifecycleCounters>
}

/** The lifecycle comparator predicate: executed-model == observed production. */
function lifecycleAgrees(model: Partial<LifecycleCounters>, production: Partial<LifecycleCounters>): boolean {
	for (const key of Object.keys(model) as Array<keyof LifecycleCounters>) {
		if (model[key] !== production[key]) return false
	}
	return true
}

function correspondLifecycle(id: string, production: LifecycleCounters): void {
	const lifeRow = readOracle().life.get(id)
	expect(lifeRow, `lifecycle model row ${id}`).toBeDefined()
	const model = pickLifecycle(countersFromLifeRow(lifeRow!))
	const produced = pickLifecycle(production)
	expect(produced, `${id} lifecycle correspondence on [${LIFECYCLE_FIELDS.join(", ")}]`).toEqual(model)
	expect(lifecycleAgrees(model, produced), `${id} lifecycle comparator`).toBe(true)
}

const ROSTER = describe.skipIf(ORACLE_PATH.length === 0)

ROSTER("ACT-CLINEMM-AA-02-C3-C2 W3 — model-to-production batch correspondence", () => {
	it("oracle roster integrity: 6 batch rows + 3 lifecycle rows produced by the executed model", () => {
		const { batch, life } = readOracle()
		expect([...batch.keys()].sort()).toEqual(["OPAQUE_ONLY", "SAFE2", "SAFE3", "SAFE_ALL", "SAFE_DENY", "SAFE_OPAQUE"].sort())
		expect([...life.keys()].sort()).toEqual(["BATCH_AUTO_PATH", "BATCH_OPAQUE_ASK", "BATCH_REVOKED"].sort())
	})

	it("SAFE2: model allow/host_mode_all_seatbelt_required == production allow/host_mode_all_seatbelt_required", () => {
		const row = readOracle().batch.get("SAFE2")!
		const result = evalProduction([`cat ${fileA}`, `cat ${fileB}`])
		expect(row.kind).toBe("allow")
		expect(result.approved).toBe(true)
		expect(result.decision.kind).toBe(row.kind)
		expect(result.decision.source).toBe(row.source)
		expect(row.obligationCount).toBe(2)
	})

	it("SAFE3: three authorized members stay automatic and carry the Seatbelt obligation", () => {
		const row = readOracle().batch.get("SAFE3")!
		const result = evalProduction([`cat ${fileA}`, `cat ${fileB}`, `cat ${fileA}`])
		expect(result.decision.kind).toBe(row.kind)
		expect(result.decision.source).toBe(row.source)
		expect(result.mandatorySeatbeltExecution).toBe(true)
		// obligations are a SET: the repeated member dedupes to the same union
		expect(row.obligationCount).toBe(2)
	})

	it("SAFE_OPAQUE: an opaque member with unestablished resource authority is ASK with the opaque-indeterminate source (never an ALLOW-class label)", () => {
		const row = readOracle().batch.get("SAFE_OPAQUE")!
		const result = evalProduction([`cat ${fileA}`, `grep -n alpha ${fileB} | head -20`])
		expect(row.kind).toBe("ask")
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe(row.kind)
		expect(result.decision.source).toBe(row.source)
		expect(result.mandatorySeatbeltExecution).not.toBe(true)
	})

	it("OPAQUE_ONLY: single-entry control agrees with the model row", () => {
		const row = readOracle().batch.get("OPAQUE_ONLY")!
		const result = evalProduction([`grep -n alpha ${fileB} | head -20`])
		expect(result.decision.kind).toBe(row.kind)
		expect(result.decision.source).toBe(row.source)
	})

	it("SAFE_DENY: a hard-denied member absorbs the batch into DENY with no automatic obligation", () => {
		const row = readOracle().batch.get("SAFE_DENY")!
		const result = evalProduction([`cat ${fileA}`, `grep -n alpha ${fileB} | head -20`], {
			denyPattern: /grep/u,
		})
		expect(row.kind).toBe("deny")
		expect(result.decision.kind).toBe(row.kind)
		expect(result.decision.source).toBe(row.source)
		expect(result.mandatorySeatbeltExecution).toBe(false)
	})

	it("SAFE_ALL: a mode-ALL-allowed member mixed with a safe-rule member stays automatic under the Seatbelt obligation", () => {
		const row = readOracle().batch.get("SAFE_ALL")!
		const result = evalProduction([`cat ${fileA}`, "echo correspondence-control"])
		expect(result.decision.kind).toBe(row.kind)
		expect(result.decision.source).toBe(row.source)
	})

	// ---------------------------------------------------------------------
	// LIFECYCLE ROWS — REAL COMPOSED HOST / COORDINATOR / EXECUTOR SEAM
	// ---------------------------------------------------------------------

	it("BATCH_AUTO_PATH: all-safe multi-entry positive control under task ALL + mandatory containment — model row == production composed observation", async () => {
		const toolCallId = "tc_corr_batch_auto"
		const { observed, status } = await composeAndObserve(
			"corr-batch-auto",
			toolCallId,
			{ commands: ALL_SAFE_BATCH() },
			LIVE_ALL,
			undefined,
			{ sandboxMode: INCIDENT_CONTAINMENT },
		)
		expect(status).toBe("completed")
		expect(observed.decision).toMatchObject({
			toolCallId,
			approved: true,
			kind: "allow",
			source: "host_mode_all_seatbelt_required",
		})
		expect(observed.decisions).toBe(1)
		expect(observed.override).toBe("all")
		expect(observed.branchHits).toBe(0)
		expect(observed.publishedHits).toBe(0)
		expect(observed.awaitingApprovalCommits).toBe(0)
		expect(observed.awaitingApprovalDistinct).toBe(0)
		expect(observed.pendingOwnerAtEnd).toBeUndefined()
		// ONE admitted occurrence lifecycle (one toolCallId), TWO underlying
		// per-entry executor invocations (the batch has two members)
		expect(observed.admissions).toHaveLength(2)
		expect(new Set(observed.admissions.map((a) => a.toolCallId))).toEqual(new Set([toolCallId]))
		for (const admission of observed.admissions) {
			const ctx = admission.context as unknown as ExecutorContext
			expect(ctx.toolCallId).toBe(toolCallId)
			expect(ctx.sessionId).toBe("corr-batch-auto")
			expect(typeof ctx.runId).toBe("string")
			expect(ctx.commandExecutionPlan?.transformedInput?.commands).toHaveLength(2)
			// mandatory containment obligation is PRESENT at executor admission
			expect(ctx.mandatorySeatbeltExecution).toBe(true)
		}
		expect(observed.terminalParts).toHaveLength(1)
		expect(observed.terminalParts[0]!.toolCallId).toBe(toolCallId)
		expect(observed.terminalParts[0]!.isError).toBeFalsy()
		correspondLifecycle("BATCH_AUTO_PATH", countersFromObserved(observed))
	})

	it("BATCH_AUTO_PATH (parent repaired mixed-batch path): opaque member + complete parser authority under mandatory containment — automatic, plan + containment obligation conserved at executor admission", async () => {
		const toolCallId = "tc_corr_batch_repaired"
		const { observed, status } = await composeAndObserve(
			"corr-batch-repaired",
			toolCallId,
			{ commands: MIXED_REPAIRED_BATCH() },
			LIVE_ALL,
			undefined,
			{ sandboxMode: INCIDENT_CONTAINMENT },
		)
		expect(status).toBe("completed")
		expect(observed.decision).toMatchObject({
			toolCallId,
			approved: true,
			kind: "allow",
			source: "risk_v2_structured_promotion",
		})
		expect(observed.publishedHits).toBe(0)
		expect(observed.awaitingApprovalCommits).toBe(0)
		expect(observed.awaitingApprovalDistinct).toBe(0)
		expect(observed.pendingOwnerAtEnd).toBeUndefined()
		expect(observed.admissions).toHaveLength(2)
		expect(new Set(observed.admissions.map((a) => a.toolCallId))).toEqual(new Set([toolCallId]))
		for (const admission of observed.admissions) {
			const ctx = admission.context as unknown as ExecutorContext
			expect(ctx.toolCallId).toBe(toolCallId)
			expect(ctx.sessionId).toBe("corr-batch-repaired")
			expect(typeof ctx.runId).toBe("string")
			expect(ctx.commandExecutionPlan?.transformedInput?.commands).toHaveLength(2)
			// absence of the obligation is NOT successful containment
			expect(ctx.mandatorySeatbeltExecution).toBe(true)
		}
		expect(observed.terminalParts).toHaveLength(1)
		expect(observed.terminalParts[0]!.toolCallId).toBe(toolCallId)
		expect(observed.terminalParts[0]!.isError).toBeFalsy()
		correspondLifecycle("BATCH_AUTO_PATH", countersFromObserved(observed))
	})

	it("BATCH_OPAQUE_ASK: unestablished member authority under the same grant + containment retains a genuine ASK with the governing reason, one card + one committed wait, ZERO automatic admission", async () => {
		const toolCallId = "tc_corr_batch_ask"
		const outcome = await runManual("corr-batch-ask", toolCallId, { commands: MIXED_REPAIRED_BATCH() }, "noButtonClicked", {
			sandboxMode: INCIDENT_CONTAINMENT,
			liveAll: true,
			helperUnavailable: true,
		})
		expect(outcome.pendingOpened).toBe(true)
		expect(outcome.decisionKind).toBe("ask")
		// the ACTUAL governing reason is preserved (never an ALLOW-class label)
		const opaqueRow = readOracle().batch.get("SAFE_OPAQUE")!
		expect(opaqueRow.kind).toBe("ask")
		expect(outcome.decisionSource).toBe(opaqueRow.source)
		expect(outcome.decisionSource).not.toBe("host_mode_all_seatbelt_required")
		expect(outcome.decisionSource).not.toBe("host_mode_safe_only_rule")
		expect(String(outcome.decisionReason ?? "")).toContain("host_mode_all_opaque_authority_indeterminate")
		// ZERO automatic admission before operator authorization
		expect(outcome.admissionsBeforeAuthorization).toBe(0)
		// one card publication; ONE distinct committed approval-wait phase asserted twice
		expect(outcome.beforeAuthorization.publishedHits).toBe(1)
		expect(outcome.beforeAuthorization.awaitingApprovalDistinct).toBe(1)
		expect(outcome.beforeAuthorization.awaitingApprovalCommits).toBe(2)
		correspondLifecycle("BATCH_OPAQUE_ASK", countersFromManualPending(outcome))
		// operator refusal: still ZERO admission; the refusal terminal is an error result
		expect(outcome.admissionsAfterAuthorization).toBe(0)
		expect(outcome.terminalParts).toHaveLength(1)
		expect(outcome.terminalParts[0]!.isError).toBe(true)
	})

	it("BATCH_REVOKED: grant revoked after the ALLOW decision but before dispatch under containment — no stale automatic executor admission; model row == production composed observation", async () => {
		const toolCallId = "tc_corr_batch_revoked"
		let scheduled = false
		const { observed, status } = await composeAndObserve(
			"corr-batch-revoked",
			toolCallId,
			{ commands: MIXED_REPAIRED_BATCH() },
			LIVE_ALL,
			(sh, record) => {
				if (record.toolCallId === toolCallId && !scheduled) {
					scheduled = true
					queueMicrotask(() => {
						void sh.driveSessionAutoApprovalOverride("none")
					})
				}
			},
			{ sandboxMode: INCIDENT_CONTAINMENT },
		)
		expect(status).toBe("completed")
		expect(scheduled).toBe(true)
		expect(observed.override).toBe("none")
		expect(observed.decision).toMatchObject({
			toolCallId,
			approved: true,
			kind: "allow",
			source: "risk_v2_structured_promotion",
		})
		expect(observed.publishedHits).toBe(0)
		expect(observed.awaitingApprovalCommits).toBe(0)
		expect(observed.awaitingApprovalDistinct).toBe(0)
		expect(observed.admissions).toHaveLength(0)
		// the occurrence terminalizes as an ERROR (authority invalidated) — NOT an admitted terminal
		expect(observed.terminalParts).toHaveLength(1)
		expect(observed.terminalParts[0]!.isError).toBe(true)
		correspondLifecycle("BATCH_REVOKED", countersFromObserved(observed))
	})

	it("UNSAFE-LEAF CONTROL: the REAL parser helper does not promote an unestablished opaque leaf under the same grant + containment (genuine ASK, zero admissions before authorization)", async () => {
		const outcome = await runManual(
			"corr-batch-unsafe-leaf",
			"tc_corr_batch_unsafe_leaf",
			{ commands: UNSAFE_LEAF_BATCH() },
			"noButtonClicked",
			{ sandboxMode: INCIDENT_CONTAINMENT, liveAll: true },
		)
		expect(outcome.decisionKind).toBe("ask")
		expect(outcome.decisionSource).not.toBe("risk_v2_structured_promotion")
		expect(outcome.admissionsBeforeAuthorization).toBe(0)
		expect(outcome.admissionsAfterAuthorization).toBe(0)
		expect(outcome.beforeAuthorization.publishedHits).toBe(1)
		expect(outcome.beforeAuthorization.awaitingApprovalDistinct).toBe(1)
	})

	it("NEGATIVE CONTROL: the lifecycle comparator detects an intentionally inconsistent oracle/fixture observation", async () => {
		const { observed } = await composeAndObserve(
			"corr-batch-negative",
			"tc_corr_negative",
			{ commands: ALL_SAFE_BATCH() },
			LIVE_ALL,
			undefined,
			{ sandboxMode: INCIDENT_CONTAINMENT },
		)
		const production = pickLifecycle(countersFromObserved(observed))
		const modelFull = countersFromLifeRow(readOracle().life.get("BATCH_AUTO_PATH")!)
		const model = pickLifecycle(modelFull)
		expect(lifecycleAgrees(model, production)).toBe(true)
		// intentionally inconsistent MODEL/oracle observations
		expect(lifecycleAgrees({ ...model, admitted: modelFull.admitted === 1 ? 0 : 1 }, production)).toBe(false)
		expect(lifecycleAgrees({ ...model, manualPublished: modelFull.manualPublished + 1 }, production)).toBe(false)
		expect(lifecycleAgrees({ ...model, approvalWaitCommitted: modelFull.approvalWaitCommitted + 1 }, production)).toBe(false)
		expect(lifecycleAgrees({ ...model, admittedConstraintCount: modelFull.admittedConstraintCount - 1 }, production)).toBe(
			false,
		)
		expect(lifecycleAgrees({ ...model, terminalConstraintCount: modelFull.terminalConstraintCount - 1 }, production)).toBe(
			false,
		)
		// intentionally inconsistent FIXTURE/production observations
		expect(lifecycleAgrees(model, { ...production, decision: "ask" })).toBe(false)
		expect(lifecycleAgrees(model, { ...production, terminal: 0 })).toBe(false)
	})
})
