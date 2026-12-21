/**
 * ACT-CLINEMM-AA-02-C3-C3-C1-STATIC-ARGUMENT-AUTHORITY-FORMAL-LIFECYCLE-CLOSURE-01
 * W2 — EXECUTABLE MODEL-to-PRODUCTION CORRESPONDENCE (literal-argument family
 * + composed lifecycle).
 *
 * Model side: the runner compiles and EXECUTES the verified literal-argument
 * model's own `ClassifyLeaf` / `LeafModeAllAuthorized` / `ProgramModeAllAuthorized`
 * / `RequestOutcome` / `Step` / `Run`
 * (`aa02c3c3c1.correspondence-harness.dfy`) and hands the emitted
 * `AA02C3C3C1_LEAF|…` / `AA02C3C3C1_REQ|…` / `AA02C3C3C1_LIFE|…` lines here
 * through `AA02C3C3C1_ORACLE_PATH`. Every model value compared below is a
 * PRODUCED value, never a constant restated in TypeScript.
 *
 * Production side:
 *   - LEAF / REQ rows: the REAL evaluator seam (path-authority evidence →
 *     host authorization → session ALL projection → Seatbelt envelope →
 *     `evaluateCommandToolApprovalWithPlan` + real `MvdanShHelper` AST);
 *   - LIFE rows: the REAL composed host / coordinator / executor seam
 *     (`fixtures/aa02c3c1.composed-lifecycle-seam.ts` — REAL host authority
 *     closures, REAL `SdkInteractionCoordinator`, REAL `AgentRuntime` +
 *     `createShellTool`, REAL `MvdanShHelper`, real counted executor) under
 *     the incident-equivalent effective task ALL grant AND mandatory
 *     containment context (`sandboxMode: "seatbelt-experimental"`).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 * Without `AA02C3C3C1_ORACLE_PATH` the suite is skipped (the runner always
 * sets it AND requires zero skipped tests).
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import {
	buildPathAuthorityEvidence,
	type CommandHostAuthorization,
	DEFAULT_COMMAND_HOST_ALLOW_RULES,
	evaluateCommandPolicy,
	findSafeRuleMatch,
	isOpaqueShellRendered,
} from "@cline/core"
import { evaluateStructuredCommandRisk } from "@cline/core/internal/command-risk-internal"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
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

const ORACLE_PATH = (process.env.AA02C3C3C1_ORACLE_PATH ?? "").trim()
const parserHelper = new MvdanShHelper(defaultParserHelperLocator())

type DecisionName = "allow" | "ask" | "deny"

interface LeafRow {
	id: string
	risk: string
	modeAllAuthorized: boolean
	preFixRisk: string
	preFixModeAllAuthorized: boolean
}
interface ReqRow {
	id: string
	decision: DecisionName
	source: string
	determination: boolean
	programAuthorized: boolean
}
interface LifeRow {
	id: string
	decision: DecisionName
	source: string
	manualPublished: number
	approvalWaitCommitted: number
	admitted: number
	terminal: number
	admittedConstraintCount: number
	terminalConstraintCount: number
}

function parseFields(id: string, line: string): Record<string, string> {
	const parts = line.split("|")
	const kv: Record<string, string> = {}
	for (const part of parts.slice(2)) {
		const eq = part.indexOf("=")
		expect(eq, `malformed oracle field in row ${id}: ${part}`).toBeGreaterThan(0)
		kv[part.slice(0, eq)] = part.slice(eq + 1)
	}
	return kv
}

function readOracle(): { leaf: Map<string, LeafRow>; req: Map<string, ReqRow>; life: Map<string, LifeRow> } {
	const raw = ORACLE_PATH.length > 0 ? readFileSync(ORACLE_PATH, "utf8") : ""
	const leaf = new Map<string, LeafRow>()
	const req = new Map<string, ReqRow>()
	const life = new Map<string, LifeRow>()
	for (const rawLine of raw.split("\n")) {
		const line = rawLine.trim()
		if (line.startsWith("AA02C3C3C1_LEAF|")) {
			const id = line.split("|")[1]!
			const kv = parseFields(id, line)
			leaf.set(id, {
				id,
				risk: kv.risk ?? "",
				modeAllAuthorized: kv.modeAllAuthorized === "true",
				preFixRisk: kv.preFixRisk ?? "",
				preFixModeAllAuthorized: kv.preFixModeAllAuthorized === "true",
			})
		} else if (line.startsWith("AA02C3C3C1_REQ|")) {
			const id = line.split("|")[1]!
			const kv = parseFields(id, line)
			req.set(id, {
				id,
				decision: kv.decision as DecisionName,
				source: kv.source ?? "",
				determination: kv.determination === "true",
				programAuthorized: kv.programAuthorized === "true",
			})
		} else if (line.startsWith("AA02C3C3C1_LIFE|")) {
			const id = line.split("|")[1]!
			const kv = parseFields(id, line)
			life.set(id, {
				id,
				decision: kv.decision as DecisionName,
				source: kv.source ?? "",
				manualPublished: Number(kv.manualPublished),
				approvalWaitCommitted: Number(kv.approvalWaitCommitted),
				admitted: Number(kv.admitted),
				terminal: Number(kv.terminal),
				admittedConstraintCount: Number(kv.admittedConstraintCount),
				terminalConstraintCount: Number(kv.terminalConstraintCount),
			})
		}
	}
	return { leaf, req, life }
}

// ---------------------------------------------------------------------------
// Production seam fixtures.
// ---------------------------------------------------------------------------

let workspaceRoot: string
let fileA: string
let fileB: string
let seamRepo: DisposableRepo

const FILES: Record<string, string> = {
	"src/alpha.ts": "export const alpha = 1\n// needle\nexport const alpha_needle = 1\n",
	"src/beta.ts": "export const beta = 2\n// needle\n",
	"sdk/packages/agents/src/agent-runtime.ts": "export const x = 1\n",
	"sdk/packages/agents/src/agent-runtime.test.ts": "export const t = 1\n",
	"sdk/packages/agents/package.json": "{}\n",
	"sdk/packages/core/src/observability/context-economics-preparation-capture.ts": "export const c = 1\n",
}

beforeAll(() => {
	workspaceRoot = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3c3c1-cor-")))
	for (const [rel, content] of Object.entries(FILES)) {
		const p = join(workspaceRoot, rel)
		mkdirSync(dirname(p), { recursive: true })
		writeFileSync(p, content, "utf8")
	}
	fileA = join(workspaceRoot, "src/alpha.ts")
	fileB = join(workspaceRoot, "src/beta.ts")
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

interface ComposeOptions {
	noPathEvidence?: boolean
	denyPattern?: RegExp
}

/**
 * The REAL production evaluator seam under the bound task ALL grant with the
 * incident's mandatory-Seatbelt configuration (identical to the production
 * SdkController authorization closure).
 */
function compose(commands: string[], opts?: ComposeOptions) {
	const store = new SessionAutoApprovalStore()
	store.setOverride("task-aa02c3c3c1", "all")
	const override = store.getOverride("task-aa02c3c3c1")
	const evidence = opts?.noPathEvidence
		? undefined
		: buildPathAuthorityEvidence({ workspaceRoots: [workspaceRoot], cwd: workspaceRoot, command: commands })
	const pathAuthorityEvidence = evidence?.ok ? evidence.evidence : undefined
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
			explicitDenyRules: [{ pattern: p, source: "aa02c3c3c1_correspondence_deny" }],
		}
	}
	return { hostAuthorization, toolInput }
}

interface EvalOptions extends ComposeOptions {
	/** Explicit parser result (synthetic wire / cloned AST); `null` ⇒ none. */
	parserResult?: unknown
}

/** Real evaluator + real parser helper (or the injected parser result). */
async function evaluate(commands: string[], opts?: EvalOptions) {
	const c = compose(commands, opts)
	let parserResult: unknown
	if (opts !== undefined && "parserResult" in opts) {
		parserResult = opts.parserResult
	} else {
		parserResult = await parserHelper.invoke(c.toolInput)
	}
	if (parserResult === null || parserResult === undefined) {
		return evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization)
	}
	return evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization, {
		parserResult: parserResult as never,
	})
}

/** Flatten the parser AST leaves of a parser result. */
function collectLeafCmds(parserResult: unknown): Array<{
	name: string
	args: string[]
	argProvenance?: string[]
	redirects: unknown[]
}> {
	const out: Array<{ name: string; args: string[]; argProvenance?: string[]; redirects: unknown[] }> = []
	const program = (parserResult as { program?: { stmts?: unknown[] } | null } | undefined)?.program
	const visit = (node: unknown): void => {
		if (node === null || typeof node !== "object") return
		const s = node as Record<string, unknown>
		if (s.kind === "cmd" && s.cmd !== undefined) {
			const c = s.cmd as Record<string, unknown>
			out.push({
				name: String(c.name),
				args: Array.isArray(c.args) ? (c.args as string[]) : [],
				argProvenance: Array.isArray(c.argProvenance) ? (c.argProvenance as string[]) : undefined,
				redirects: Array.isArray(c.redirects) ? (c.redirects as unknown[]) : [],
			})
			return
		}
		for (const k of ["left", "rhs", "inner"]) {
			if (s[k] !== undefined) visit(s[k])
		}
	}
	for (const stmt of program?.stmts ?? []) visit(stmt)
	return out
}

/** Derive the model's leaf-fact preconditions from the REAL parser AST. */
function parserLeafFacts(parserResult: unknown) {
	const leaves = collectLeafCmds(parserResult)
	const first = leaves[0]
	expect(first, "parser AST first leaf").toBeDefined()
	const rendered = first!.args.length === 0 ? first!.name : `${first!.name} ${first!.args.join(" ")}`
	const prov = first!.argProvenance
	const protocolVersion = (parserResult as { protocolVersion?: unknown }).protocolVersion
	const argsParserProvenStatic =
		typeof protocolVersion === "number" &&
		protocolVersion >= 3 &&
		prov !== undefined &&
		prov.length === first!.args.length &&
		first!.args.length > 0 &&
		prov.every((p) => p === "static")
	return {
		renderedOpaque: isOpaqueShellRendered(rendered),
		nameOpaque: isOpaqueShellRendered(first!.name),
		argsParserProvenStatic,
		safeRuleMatched:
			findSafeRuleMatch({ command: first!.name, args: first!.args }, DEFAULT_COMMAND_HOST_ALLOW_RULES) !== undefined,
		leaf: first!,
		leaves,
	}
}

const INCIDENT_CONTAINMENT = "seatbelt-experimental" as const

/** The exact lifecycle fields compared against the executed model row. */
interface LifecycleCounters {
	decision: DecisionName
	source: string
	manualPublished: number
	approvalWaitCommitted: number
	admitted: number
	terminal: number
	admittedConstraintCount: number
	terminalConstraintCount: number
}

const LIFECYCLE_FIELDS: Array<keyof LifecycleCounters> = [
	"decision",
	"source",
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

function countersFromObserved(observed: Observed): LifecycleCounters {
	const admittedOccurrences = new Set(observed.admissions.map((a) => a.toolCallId))
	const { admittedConstraintCount, terminalConstraintCount } = productionConstraintCounts(
		observed.admissions,
		observed.terminalParts,
	)
	return {
		decision: observed.decision?.kind as DecisionName,
		source: String(observed.decision?.source ?? ""),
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

function countersFromManualPending(outcome: ManualOutcome): LifecycleCounters {
	return {
		decision: outcome.decisionKind as DecisionName,
		source: outcome.decisionSource ?? "",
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
		source: row.source,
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

/** Clone a parser result for synthetic-wire controls (never mutates the real one). */
function cloneAst(parserResult: unknown): Record<string, unknown> {
	return structuredClone(parserResult) as Record<string, unknown>
}

function setProto2AndDropProvenance(parserResult: unknown): Record<string, unknown> {
	const cloned = cloneAst(parserResult)
	cloned.protocolVersion = 2
	const drop = (node: unknown): void => {
		if (node === null || typeof node !== "object") return
		const s = node as Record<string, unknown>
		if (s.kind === "cmd" && s.cmd !== undefined) {
			const c = s.cmd as Record<string, unknown>
			delete c.argProvenance
			return
		}
		for (const k of ["left", "rhs", "inner"]) {
			if (s[k] !== undefined) drop(s[k])
		}
	}
	const program = cloned.program as { stmts?: unknown[] } | null
	for (const stmt of program?.stmts ?? []) drop(stmt)
	return cloned
}

function renameFirstLeaf(parserResult: unknown, newName: string): Record<string, unknown> {
	const cloned = cloneAst(parserResult)
	const rename = (node: unknown): boolean => {
		if (node === null || typeof node !== "object") return false
		const s = node as Record<string, unknown>
		if (s.kind === "cmd" && s.cmd !== undefined) {
			const c = s.cmd as Record<string, unknown>
			c.name = newName
			return true
		}
		for (const k of ["left", "rhs", "inner"]) {
			if (s[k] !== undefined && rename(s[k])) return true
		}
		return false
	}
	const program = cloned.program as { stmts?: unknown[] } | null
	for (const stmt of program?.stmts ?? []) {
		if (rename(stmt)) break
	}
	return cloned
}

function breakSourceBinding(parserResult: unknown): Record<string, unknown> {
	const cloned = cloneAst(parserResult)
	cloned.sourceSha256 = "0".repeat(64)
	return cloned
}

/** Manual-mode evaluator (no delegated ALL grant; base manual authorization). */
async function evaluateManualMode(commands: string[]) {
	const evidence = buildPathAuthorityEvidence({ workspaceRoots: [workspaceRoot], cwd: workspaceRoot, command: commands })
	const pathAuthorityEvidence = evidence.ok ? evidence.evidence : undefined
	const hostAuthorization = getCommandHostAuthorization(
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
	const parserResult = await parserHelper.invoke(commands)
	return evaluateCommandToolApprovalWithPlan(commands, hostAuthorization, { parserResult: parserResult as never })
}

const ORACLE = readOracle()

const ROSTER = describe.skipIf(ORACLE_PATH.length === 0)

// ---------------------------------------------------------------------------
// Production leaf observations (REAL parser + REAL structured classifier).
// ---------------------------------------------------------------------------

interface LeafObservation {
	risk: string
	source: string
	riskName: string
	decision: DecisionName
	decisionSource: string
	modeAllAuthorized: boolean
}

/** Production (risk, source) → the model's `LeafRiskName` alphabet. */
function leafRiskName(risk: string, source: string): string {
	if (risk === "never-auto-approve") return "never-auto-approve"
	if (risk === "auto-approve-eligible") return "auto-approve-eligible"
	if (risk === "ask" && source === "rendered-opaque") return "rendered-opaque"
	if (risk === "ask" && source === "no-rule-match") return "no-rule-match"
	if (risk === "ask" && source.startsWith("risk:hard-floor")) return "risk-hard-floor"
	return "other-ask"
}

async function observeLeaf(commands: string[], opts?: EvalOptions): Promise<LeafObservation> {
	const c = compose(commands, opts)
	const parserResult = opts !== undefined && "parserResult" in opts ? opts.parserResult : await parserHelper.invoke(c.toolInput)
	const analysis = evaluateStructuredCommandRisk({ toolInput: c.toolInput, parserResult: parserResult as never })
	const first = analysis.perStatement[0]
	expect(first, "structured per-statement classification").toBeDefined()
	const result = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization, {
		parserResult: parserResult as never,
	})
	return {
		risk: first!.risk,
		source: first!.source,
		riskName: leafRiskName(first!.risk, first!.source),
		decision: result.decision.kind as DecisionName,
		decisionSource: result.decision.source,
		modeAllAuthorized: result.decision.kind === "allow",
	}
}

function compareLeafRow(id: string, obs: LeafObservation, expectedDecisionSource?: string): void {
	const row = ORACLE.leaf.get(id)
	expect(row, `leaf model row ${id}`).toBeDefined()
	expect(obs.riskName, `${id}: structured leaf classification`).toBe(row!.risk)
	expect(obs.modeAllAuthorized, `${id}: mode-ALL leaf authority (production decision allow)`).toBe(row!.modeAllAuthorized)
	if (expectedDecisionSource !== undefined) {
		expect(obs.decisionSource, `${id}: production decision source`).toBe(expectedDecisionSource)
	}
}

// ---------------------------------------------------------------------------
// Production request observations (REAL policy + risk layers).
// ---------------------------------------------------------------------------

interface RequestObservation {
	decision: DecisionName
	source: string
	policySource: string
	promoted: boolean
	programAuthorized: boolean
	bindingSatisfied: boolean
}

/**
 * Evaluate one `run_commands` request through the REAL seam, plus the
 * `programAuthorized` production probe: the SAME program (same commands, same
 * parser authority) with every binding satisfied (path evidence present, no
 * host deny rule) and the delegated task-ALL + mandatory-Seatbelt grant. The
 * probe answers: does the leaf program itself receive authority?
 */
async function observeRequest(
	commands: string[],
	opts?: EvalOptions,
	probeOpts?: { parserResult?: unknown },
): Promise<RequestObservation> {
	const c = compose(commands, opts)
	const parserResult = opts !== undefined && "parserResult" in opts ? opts.parserResult : await parserHelper.invoke(c.toolInput)
	const evaluateWith = (authorization: CommandHostAuthorization, toolInput: unknown) =>
		parserResult === null || parserResult === undefined
			? evaluateCommandToolApprovalWithPlan(toolInput, authorization)
			: evaluateCommandToolApprovalWithPlan(toolInput, authorization, { parserResult: parserResult as never })
	const asTested = evaluateWith(c.hostAuthorization, c.toolInput)
	const policy = evaluateCommandPolicy({ toolInput: c.toolInput, hostAuthorization: c.hostAuthorization })
	// programAuthorized probe: the SAME program with every binding satisfied
	// (path evidence present, no host deny, source-bound parser result) and the
	// delegated task-ALL + mandatory-Seatbelt grant. For a source-binding defect
	// (UNBOUND_SOURCE) the probe takes the intact parser result, because the
	// model separates the leaf fold (`programAuthorized`) from `sourceBound`.
	const probeParserResult = probeOpts !== undefined && "parserResult" in probeOpts ? probeOpts.parserResult : parserResult
	const probeAuth = compose(commands).hostAuthorization
	const probeInput = compose(commands).toolInput
	const probe =
		probeParserResult === null || probeParserResult === undefined
			? evaluateCommandToolApprovalWithPlan(probeInput, probeAuth)
			: evaluateCommandToolApprovalWithPlan(probeInput, probeAuth, { parserResult: probeParserResult as never })
	return {
		decision: asTested.decision.kind as DecisionName,
		source: asTested.decision.source,
		policySource: policy.decision.source,
		promoted: asTested.decision.source === "risk_v2_structured_promotion",
		programAuthorized: probe.decision.kind === "allow",
		bindingSatisfied: opts?.noPathEvidence !== true && opts?.parserResult === undefined,
	}
}

function compareReqRow(id: string, obs: RequestObservation): void {
	const row = ORACLE.req.get(id)
	expect(row, `request model row ${id}`).toBeDefined()
	expect(obs.decision, `${id}: composed decision kind`).toBe(row!.decision)
	if (row!.decision === "allow" && row!.source === "risk_v2_structured_promotion") {
		expect(obs.source, `${id}: post-aggregate promotion source`).toBe(row!.source)
	} else if (obs.source !== row!.source) {
		// ONLY the R5 catastrophic hard-floor layer may relabel an ASK source,
		// and only by strengthening it (the decision stays `ask`).
		expect(obs.source, `${id}: only the R5 hard-floor layer may relabel`).toBe("risk_hard_floor")
		expect(row!.decision, `${id}: strengthened label must stay ASK`).toBe("ask")
		expect(obs.policySource, `${id}: policy-layer source`).toBe(row!.source)
	}
	expect(obs.programAuthorized, `${id}: leaf-program authority`).toBe(row!.programAuthorized)
	if (row!.decision === "ask" && row!.source === "host_mode_all_opaque_authority_indeterminate") {
		expect(obs.promoted, `${id}: determination → promotion gate`).toBe(row!.determination)
	} else {
		expect(row!.determination, `${id}: determination = program authority ∧ bindings`).toBe(
			obs.programAuthorized && obs.bindingSatisfied,
		)
	}
}

// ---------------------------------------------------------------------------
// Frozen synthetic-real command shapes (the corrected literal-argument family).
// `alpha\|beta` is a grep BRE alternation inside ONE argv element; the shell
// quoting is resolved by the trusted parser BEFORE the classifier sees argv.
// ---------------------------------------------------------------------------

const LIT_SINGLE = () => `grep -rn 'alpha\\|beta' ${fileA}`
const LIT_DOUBLE = () => `grep -rn "alpha\\|beta" ${fileA}`
const DYNAMIC_ARGUMENT = () => `grep -rn 'alpha\\|beta' "$EXTRA" ${fileA}`
const LIT_PIPE = () => `${LIT_SINGLE()} | head -20`
const LIT_PIPE_DOUBLE = () => `${LIT_DOUBLE()} | head -20`
const PIPELINE_CONTROL = () => `grep -rn alpha ${fileA} | head -20`
const DYNAMIC_PIPE = () => `grep -rn 'alpha\\|beta' "$EXTRA" ${fileA} | head -20`
const HARD_FLOOR_LITERAL = () => `rm -rf '..' 'a|b'`
const SAFE_RULE_CMD = () => `cat ${fileA}`

const LEAF_IDS = [
	"STATIC_LITERAL_SINGLE_QUOTED",
	"STATIC_LITERAL_DOUBLE_QUOTED",
	"DYNAMIC_ARGUMENT",
	"LEGACY_PROTOCOL",
	"NAME_OPAQUE",
	"HARD_FLOOR_LITERAL",
	"SAFE_RULE",
	"DETERMINATE_NO_RULE",
]
const REQ_IDS = [
	"LITERAL_SINGLE",
	"LITERAL_BATCH",
	"PIPELINE_CONTROL",
	"DYNAMIC_UNPROVEN",
	"LEGACY_UNPROVEN",
	"NAME_OPAQUE_REQUEST",
	"HARD_FLOOR_REQUEST",
	"HARD_DENY_REQUEST",
	"UNBOUND_PATH",
	"UNBOUND_SOURCE",
	"ALL_SAFE_MULTI",
	"MANUAL_MODE",
]
const LIFE_IDS = ["LITERAL_AUTO", "LITERAL_AUTO_BATCH", "LITERAL_UNPROVEN_ASK", "LITERAL_REVOKED", "LITERAL_HARD_DENY"]

ROSTER("AA02C3C3C1 executed-model correspondence", () => {
	it("(1/26) roster: the executed verified model emitted exactly 8 LEAF + 12 REQ + 5 LIFE rows", () => {
		expect([...ORACLE.leaf.keys()].sort()).toEqual([...LEAF_IDS].sort())
		expect([...ORACLE.req.keys()].sort()).toEqual([...REQ_IDS].sort())
		expect([...ORACLE.life.keys()].sort()).toEqual([...LIFE_IDS].sort())
		expect(ORACLE.leaf.size + ORACLE.req.size + ORACLE.life.size).toBe(25)
	})
})

ROSTER("AA02C3C3C1 LEAF-row correspondence", () => {
	it("(2/26) LEAF STATIC_LITERAL_SINGLE_QUOTED: parser-proven literal alternation is no-rule-match and mode-ALL authorized", async () => {
		const obs = await observeLeaf([LIT_SINGLE()])
		compareLeafRow("STATIC_LITERAL_SINGLE_QUOTED", obs, "risk_v2_structured_promotion")
		expect(obs.decision, "qualified automatic admission").toBe("allow")
		expect(obs.source, "per-statement source").toBe("no-rule-match")
	})

	it("(3/26) LEAF STATIC_LITERAL_DOUBLE_QUOTED: double-quoted literal alternation is the same governed leaf", async () => {
		const obs = await observeLeaf([LIT_DOUBLE()])
		compareLeafRow("STATIC_LITERAL_DOUBLE_QUOTED", obs, "risk_v2_structured_promotion")
		expect(obs.source, "per-statement source").toBe("no-rule-match")
	})

	it("(4/26) P6 equivalence pair: single vs double quoting conserve argv DATA, provenance, classification and outcome", async () => {
		const factsSingle = parserLeafFacts(await parserHelper.invoke(compose([LIT_SINGLE()]).toolInput))
		const factsDouble = parserLeafFacts(await parserHelper.invoke(compose([LIT_DOUBLE()]).toolInput))
		expect(factsSingle.leaf.args, "parser-resolved argv DATA").toEqual(factsDouble.leaf.args)
		expect(factsSingle.leaf.argProvenance, "parser provenance array").toEqual(factsDouble.leaf.argProvenance)
		expect(factsSingle.argsParserProvenStatic && factsDouble.argsParserProvenStatic).toBe(true)
		expect(factsSingle.renderedOpaque && factsDouble.renderedOpaque).toBe(true)
		const leafSingle = await observeLeaf([LIT_SINGLE()])
		const leafDouble = await observeLeaf([LIT_DOUBLE()])
		expect([leafDouble.riskName, leafDouble.decision, leafDouble.decisionSource]).toEqual([
			leafSingle.riskName,
			leafSingle.decision,
			leafSingle.decisionSource,
		])
		const rowSingle = ORACLE.leaf.get("STATIC_LITERAL_SINGLE_QUOTED")!
		const rowDouble = ORACLE.leaf.get("STATIC_LITERAL_DOUBLE_QUOTED")!
		expect([rowDouble.risk, rowDouble.modeAllAuthorized]).toEqual([rowSingle.risk, rowSingle.modeAllAuthorized])
		const reqSingle = await observeRequest([LIT_PIPE()])
		const reqDouble = await observeRequest([LIT_PIPE_DOUBLE()])
		expect([reqDouble.decision, reqDouble.source], "equivalent representation cannot amplify authority").toEqual([
			reqSingle.decision,
			reqSingle.source,
		])
	})

	it("(5/26) LEAF DYNAMIC_ARGUMENT: an unproven (dynamic) argv element keeps rendered-opaque, not authorized", async () => {
		const obs = await observeLeaf([DYNAMIC_ARGUMENT()])
		compareLeafRow("DYNAMIC_ARGUMENT", obs, "host_mode_all_opaque_authority_indeterminate")
		expect(obs.decision, "no automatic admission").toBe("ask")
		expect(obs.riskName).toBe("rendered-opaque")
	})

	it("(6/26) LEAF LEGACY_PROTOCOL: a v2 / provenance-dropped AST cannot be parser-proven static", async () => {
		const real = await parserHelper.invoke(compose([LIT_SINGLE()]).toolInput)
		const ablated = setProto2AndDropProvenance(real)
		expect(parserLeafFacts(ablated).argsParserProvenStatic, "v2 / dropped provenance fails ProvGate").toBe(false)
		const obs = await observeLeaf([LIT_SINGLE()], { parserResult: ablated })
		compareLeafRow("LEGACY_PROTOCOL", obs, "host_mode_all_opaque_authority_indeterminate")
		expect(obs.decision).toBe("ask")
	})

	it("(7/26) LEAF NAME_OPAQUE: all-static argv with an opaque command NAME keeps rendered-opaque refusal", async () => {
		const real = await parserHelper.invoke(compose([LIT_SINGLE()]).toolInput)
		const renamed = renameFirstLeaf(real, "gr|ep")
		const facts = parserLeafFacts(renamed)
		expect(facts.argsParserProvenStatic, "argv elements remain parser-proven static").toBe(true)
		expect(facts.nameOpaque, "the NAME now renders opaque").toBe(true)
		const obs = await observeLeaf([LIT_SINGLE()], { parserResult: renamed })
		compareLeafRow("NAME_OPAQUE", obs, "host_mode_all_opaque_authority_indeterminate")
		expect(obs.decision).toBe("ask")
	})

	it("(8/26) LEAF HARD_FLOOR_LITERAL: the literal gate never rescues the R5 hard floor", async () => {
		const obs = await observeLeaf([HARD_FLOOR_LITERAL()])
		compareLeafRow("HARD_FLOOR_LITERAL", obs)
		expect(obs.riskName, "never-auto-approve").toBe("never-auto-approve")
		expect(obs.decision, "no automatic admission").not.toBe("allow")
	})

	it("(9/26) LEAF SAFE_RULE: a canonically matched host safe rule is auto-approve-eligible", async () => {
		const obs = await observeLeaf([SAFE_RULE_CMD()])
		compareLeafRow("SAFE_RULE", obs)
		expect(obs.riskName).toBe("auto-approve-eligible")
		expect(obs.decision).toBe("allow")
	})

	it("(10/26) LEAF DETERMINATE_NO_RULE: a determinate command with no matched rule is mode-ALL authorized", async () => {
		const leaf = await observeLeaf([`grep -rn alpha ${fileA}`])
		compareLeafRow("DETERMINATE_NO_RULE", leaf)
		expect(leaf.riskName).toBe("no-rule-match")
		expect(leaf.decision).toBe("allow")
	})
})

ROSTER("AA02C3C3C1 LEAF-row preconditions and necessity", () => {
	it("(11/26) LEAF preconditions are REAL parser facts: opaque render + static argv + non-opaque name", async () => {
		const litFacts = parserLeafFacts(await parserHelper.invoke(compose([LIT_SINGLE()]).toolInput))
		expect(litFacts.renderedOpaque, "rendered argv carries the metacharacter").toBe(true)
		expect(litFacts.nameOpaque, "command NAME is not opaque").toBe(false)
		expect(litFacts.argsParserProvenStatic, "every argv element parser-proven static").toBe(true)
		expect(litFacts.safeRuleMatched, "no safe rule matched").toBe(false)
		const dynFacts = parserLeafFacts(await parserHelper.invoke(compose([DYNAMIC_ARGUMENT()]).toolInput))
		expect(dynFacts.renderedOpaque).toBe(true)
		expect(dynFacts.argsParserProvenStatic, "dynamic element fails the provenance gate").toBe(false)
		const safeFacts = parserLeafFacts(await parserHelper.invoke(compose([SAFE_RULE_CMD()]).toolInput))
		expect(safeFacts.safeRuleMatched, "canonical safe rule matched").toBe(true)
		expect(safeFacts.renderedOpaque).toBe(false)
		const detFacts = parserLeafFacts(await parserHelper.invoke(compose([`grep -rn alpha ${fileA}`]).toolInput))
		expect(detFacts.renderedOpaque, "determinate rendering").toBe(false)
		expect(detFacts.safeRuleMatched).toBe(false)
	})

	it("(12/26) LEAF pre-fix ablation: dropping provenance reproduces the model's PRE-FIX column on the corrected rows", async () => {
		const real = await parserHelper.invoke(compose([LIT_SINGLE()]).toolInput)
		const ablated = setProto2AndDropProvenance(real)
		const ablatedObs = await observeLeaf([LIT_SINGLE()], { parserResult: ablated })
		for (const id of ["STATIC_LITERAL_SINGLE_QUOTED", "STATIC_LITERAL_DOUBLE_QUOTED", "HARD_FLOOR_LITERAL"]) {
			const row = ORACLE.leaf.get(id)!
			if (row.risk === row.preFixRisk) continue
			expect(ablatedObs.riskName, `${id}: ablated observation equals the pre-fix column`).toBe(row.preFixRisk)
			expect(ablatedObs.modeAllAuthorized, `${id}: pre-fix authorization`).toBe(row.preFixModeAllAuthorized)
			expect(row.risk, `${id}: the correction changes the classification`).not.toBe(row.preFixRisk)
		}
	})

	it("(13/26) LEAF literal status alone grants no authority: base manual mode still ASKs on the qualified literal leaf", async () => {
		const manual = await evaluateManualMode([LIT_PIPE()])
		expect(manual.decision.kind, "manual-mode decision").toBe("ask")
		expect(manual.decision.source).toBe("host_mode_manual")
		const automatic = await observeLeaf([LIT_SINGLE()])
		expect(automatic.decision, "same leaf under the delegated ALL grant").toBe("allow")
		const reqRow = ORACLE.req.get("MANUAL_MODE")!
		expect(reqRow.decision, "model: manual mode asks").toBe("ask")
		expect(reqRow.programAuthorized, "model: leaf program itself IS authorized").toBe(true)
	})
})

ROSTER("AA02C3C3C1 REQ-row correspondence", () => {
	it("(14/26) REQ LITERAL_SINGLE: the incident-equivalent literal pipeline promotes under the bound ALL grant", async () => {
		const obs = await observeRequest([LIT_PIPE()])
		compareReqRow("LITERAL_SINGLE", obs)
		expect(obs.decision, "qualified automatic admission").toBe("allow")
		expect(obs.source).toBe("risk_v2_structured_promotion")
	})

	it("(15/26) REQ LITERAL_BATCH: multi-entry authorized context (literal pipeline + authorized entry) promotes", async () => {
		const obs = await observeRequest([LIT_PIPE(), `cat ${fileB}`])
		compareReqRow("LITERAL_BATCH", obs)
		expect(obs.decision).toBe("allow")
	})

	it("(16/26) REQ PIPELINE_CONTROL: the prior successful pipeline control promotes with the same source", async () => {
		const obs = await observeRequest([PIPELINE_CONTROL()])
		compareReqRow("PIPELINE_CONTROL", obs)
		expect(obs.source).toBe("risk_v2_structured_promotion")
	})

	it("(17/26) REQ conservative unproven family: dynamic, legacy and opaque-NAME all refuse with the opaque-indeterminate source", async () => {
		const dynamic = await observeRequest([DYNAMIC_PIPE()])
		compareReqRow("DYNAMIC_UNPROVEN", dynamic)
		expect(dynamic.decision).toBe("ask")
		const realPipe = await parserHelper.invoke(compose([LIT_PIPE()]).toolInput)
		const legacy = await observeRequest([LIT_PIPE()], { parserResult: setProto2AndDropProvenance(realPipe) })
		compareReqRow("LEGACY_UNPROVEN", legacy)
		expect(legacy.decision).toBe("ask")
		const opaqueName = await observeRequest([LIT_PIPE()], { parserResult: renameFirstLeaf(realPipe, "gr|ep") })
		compareReqRow("NAME_OPAQUE_REQUEST", opaqueName)
		expect(opaqueName.decision).toBe("ask")
	})

	it("(18/26) REQ precedence: the R5 hard floor strengthens ASK (never allows) and a host hard-deny absorbs the batch", async () => {
		const floor = await observeRequest([`echo hi | rm -rf '..' 'a|b'`])
		compareReqRow("HARD_FLOOR_REQUEST", floor)
		expect(floor.decision, "hard floor never allows").toBe("ask")
		const denied = await observeRequest([LIT_PIPE(), `cat ${fileB}`], { denyPattern: /grep/u })
		compareReqRow("HARD_DENY_REQUEST", denied)
		expect(denied.decision).toBe("deny")
	})

	it("(19/26) REQ binding gates: unbound R0 path evidence or an unbound parser source blocks the promotion", async () => {
		// a path-bearing R0 leaf (cat with an operand) composed with the literal
		// argument leaf: the same opaque request the model row describes.
		const pathBearingLiteral = () => `cat ${fileA} | grep -rn 'alpha\\|beta' ${fileB}`
		const unboundPath = await observeRequest([pathBearingLiteral()], { noPathEvidence: true })
		compareReqRow("UNBOUND_PATH", unboundPath)
		expect(unboundPath.decision).toBe("ask")
		const realPipe = await parserHelper.invoke(compose([LIT_PIPE()]).toolInput)
		const unboundSource = await observeRequest(
			[LIT_PIPE()],
			{ parserResult: breakSourceBinding(realPipe) },
			{ parserResult: realPipe },
		)
		compareReqRow("UNBOUND_SOURCE", unboundSource)
		expect(unboundSource.decision).toBe("ask")
	})

	it("(20/26) REQ controls: all-safe multi-entry stays allow (no promotion source) and manual mode asks", async () => {
		const allSafe = await observeRequest([SAFE_RULE_CMD(), `cat ${fileB}`])
		compareReqRow("ALL_SAFE_MULTI", allSafe)
		expect(allSafe.decision).toBe("allow")
		const manual = await evaluateManualMode([LIT_PIPE()])
		const probe = await observeRequest([LIT_PIPE()])
		compareReqRow("MANUAL_MODE", {
			decision: manual.decision.kind as DecisionName,
			source: manual.decision.source,
			policySource: manual.decision.source,
			promoted: false,
			programAuthorized: probe.programAuthorized,
			bindingSatisfied: true,
		})
		expect(manual.decision.kind).toBe("ask")
	})
})

// ---------------------------------------------------------------------------
// LIFE-row witnesses — REAL composed host / coordinator / executor seam.
// ---------------------------------------------------------------------------

const SEAM_ALPHA = () => join(seamRepo.repoRoot, "src/alpha.ts")
const SEAM_BETA = () => join(seamRepo.repoRoot, "src/beta.ts")
const SEAM_LIT_PIPE = () => `grep -rn 'alpha\\|beta' ${SEAM_ALPHA()} | head -20`
const SEAM_LIT_PIPE_B = () => `grep -rn 'alpha\\|beta' ${SEAM_BETA()} | head -10`

ROSTER("AA02C3C3C1 LIFE-row composed-lifecycle correspondence", () => {
	it("(21/26) LIFE LITERAL_AUTO: qualified automatic literal occurrence — zero manual publish/wait, one admitted lifecycle, bound terminal result + containment", async () => {
		const toolCallId = "tc_c3c3c1_lit_auto"
		const { observed, status } = await composeAndObserve(
			"c3c3c1-lit-auto",
			toolCallId,
			{ commands: [SEAM_LIT_PIPE()] },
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
		expect(observed.override).toBe("all")
		expect(observed.publishedHits, "zero manual publications").toBe(0)
		expect(observed.awaitingApprovalDistinct, "zero committed approval waits").toBe(0)
		expect(observed.admissions).toHaveLength(1)
		expect(observed.admissions[0]!.toolCallId).toBe(toolCallId)
		correspondLifecycle("LITERAL_AUTO", countersFromObserved(observed))
	})

	it("(22/26) LIFE LITERAL_AUTO_BATCH: multi-entry literal batch admits ONE occurrence (per-member invocations) under containment", async () => {
		const toolCallId = "tc_c3c3c1_lit_batch"
		const { observed, status } = await composeAndObserve(
			"c3c3c1-lit-batch",
			toolCallId,
			{ commands: [SEAM_LIT_PIPE(), SEAM_LIT_PIPE_B()] },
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
		expect(observed.awaitingApprovalDistinct).toBe(0)
		expect(observed.admissions.length, "per-member invocations of one occurrence").toBeGreaterThanOrEqual(1)
		for (const admission of observed.admissions) {
			expect(admission.toolCallId, "same admitted occurrence").toBe(toolCallId)
		}
		correspondLifecycle("LITERAL_AUTO_BATCH", countersFromObserved(observed))
	})
})

ROSTER("AA02C3C3C1 LIFE-row conservative and negative controls", () => {
	it("(23/26) LIFE LITERAL_UNPROVEN_ASK: unproven literal occurrence publishes ONE card and ONE committed wait, ZERO automatic admission", async () => {
		const outcome = await runManual(
			"c3c3c1-lit-ask",
			"tc_c3c3c1_lit_ask",
			{ commands: [SEAM_LIT_PIPE()] },
			"noButtonClicked",
			{ sandboxMode: INCIDENT_CONTAINMENT, liveAll: true, helperUnavailable: true },
		)
		expect(outcome.pendingOpened).toBe(true)
		expect(outcome.decisionKind, "canonical decision").toBe("ask")
		expect(outcome.decisionSource).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(outcome.admissionsBeforeAuthorization, "zero automatic admission").toBe(0)
		expect(outcome.admissionsAfterAuthorization, "operator refusal admits nothing").toBe(0)
		expect(outcome.beforeAuthorization.publishedHits, "one manual publication").toBe(1)
		expect(outcome.beforeAuthorization.awaitingApprovalDistinct, "one committed approval wait").toBe(1)
		correspondLifecycle("LITERAL_UNPROVEN_ASK", countersFromManualPending(outcome))
	})

	it("(24/26) LIFE LITERAL_REVOKED: revoked task grant after the ALLOW decision blocks dispatch — zero admission, error terminal", async () => {
		const toolCallId = "tc_c3c3c1_lit_revoked"
		let scheduled = false
		const { observed, status } = await composeAndObserve(
			"c3c3c1-lit-revoked",
			toolCallId,
			{ commands: [SEAM_LIT_PIPE()] },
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
		expect(observed.decision).toMatchObject({ toolCallId, kind: "allow", source: "risk_v2_structured_promotion" })
		expect(observed.publishedHits).toBe(0)
		expect(observed.awaitingApprovalDistinct).toBe(0)
		expect(observed.admissions, "no stale automatic admission").toHaveLength(0)
		expect(observed.terminalParts).toHaveLength(1)
		expect(observed.terminalParts[0]!.isError).toBe(true)
		correspondLifecycle("LITERAL_REVOKED", countersFromObserved(observed))
	})
})

ROSTER("AA02C3C3C1 LIFE-row hard-deny and negative comparator control", () => {
	it("(25/26) LIFE LITERAL_HARD_DENY: deny decision and zero lifecycle counters — decision/source at the evaluator seam, counters at the composed seam", async () => {
		const row = ORACLE.life.get("LITERAL_HARD_DENY")!
		expect(row.decision, "model: deny").toBe("deny")
		expect(row.source).toBe("host_hard_deny")
		// (a) decision/source through the REAL evaluator seam + production host deny rule
		const denied = await observeRequest([SEAM_LIT_PIPE(), `cat ${SEAM_BETA()}`], { denyPattern: /grep/u })
		expect(denied.decision, "production hard-deny decision").toBe(row.decision)
		expect(denied.source, "production hard-deny source").toBe(row.source)
		// (b) lifecycle counters for a REAL production deny through the composed seam:
		// the production callback's dedicated hard-deny path (cancel_command with
		// malformed input → deny) publishes nothing, waits for nothing, admits
		// nothing and terminalizes as an error.
		const toolCallId = "tc_c3c3c1_lit_hard_deny"
		const { observed, status } = await composeAndObserve(
			"c3c3c1-lit-hard-deny",
			toolCallId,
			{ notAJobId: true },
			undefined,
			undefined,
			{
				sandboxMode: INCIDENT_CONTAINMENT,
				toolName: "cancel_command",
				extraTools: [
					{
						name: "cancel_command",
						description: "fixture cancel tool",
						inputSchema: { type: "object" },
						execute: async (input: unknown) => {
							throw new Error(`cancel executor must not run: ${JSON.stringify(input)}`)
						},
					},
				],
			},
		)
		expect(status).toBe("completed")
		expect(observed.decision).toMatchObject({ toolCallId, approved: false, kind: "deny" })
		const production = pickLifecycle(countersFromObserved(observed))
		expect(production.decision, "composed deny decision").toBe(row.decision)
		expect(production.manualPublished).toBe(row.manualPublished)
		expect(production.approvalWaitCommitted).toBe(row.approvalWaitCommitted)
		expect(production.admitted).toBe(row.admitted)
		expect(production.terminal).toBe(row.terminal)
		expect(production.admittedConstraintCount).toBe(row.admittedConstraintCount)
		expect(production.terminalConstraintCount).toBe(row.terminalConstraintCount)
		for (const field of LIFECYCLE_FIELDS) {
			if (field === "source") continue // compared above via the evaluator seam
			expect(production[field], `LITERAL_HARD_DENY ${field}`).toBe(row[field])
		}
	})

	it("(26/26) NEGATIVE CONTROL: the correspondence comparators reject intentionally inconsistent model/production values", async () => {
		const toolCallId = "tc_c3c3c1_negative"
		const { observed } = await composeAndObserve(
			"c3c3c1-negative",
			toolCallId,
			{ commands: [SEAM_LIT_PIPE()] },
			LIVE_ALL,
			undefined,
			{ sandboxMode: INCIDENT_CONTAINMENT },
		)
		const production = pickLifecycle(countersFromObserved(observed))
		const modelRow = ORACLE.life.get("LITERAL_AUTO")!
		const model = pickLifecycle(countersFromLifeRow(modelRow))
		expect(lifecycleAgrees(model, production), "matching pair is accepted").toBe(true)
		expect(lifecycleAgrees({ ...model, admitted: modelRow.admitted + 1 }, production)).toBe(false)
		expect(lifecycleAgrees({ ...model, manualPublished: modelRow.manualPublished + 1 }, production)).toBe(false)
		expect(lifecycleAgrees({ ...model, approvalWaitCommitted: modelRow.approvalWaitCommitted + 1 }, production)).toBe(false)
		expect(lifecycleAgrees({ ...model, terminal: modelRow.terminal - 1 }, production)).toBe(false)
		expect(lifecycleAgrees({ ...model, admittedConstraintCount: modelRow.admittedConstraintCount - 1 }, production)).toBe(
			false,
		)
		// leaf comparator discriminator
		const leafObs = await observeLeaf([LIT_SINGLE()])
		expect(() =>
			compareLeafRow("STATIC_LITERAL_SINGLE_QUOTED", { ...leafObs, modeAllAuthorized: !leafObs.modeAllAuthorized }),
		).toThrow()
		// request comparator discriminator (flipped decision)
		const req = await observeRequest([LIT_PIPE()])
		expect(() => compareReqRow("LITERAL_SINGLE", { ...req, decision: "ask" })).toThrow()
	})
})

// @@TEST-END@@
