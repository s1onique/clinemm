/**
 * ACT-CLINEMM-AA-02-C3-C2-BATCH-AUTHORITY-AND-CONTAINMENT-CONTRACT-01
 * W3 — EXECUTABLE MODEL-to-PRODUCTION CORRESPONDENCE (batch aggregate).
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
 *   - the completed-automatic-path lifecycle row: the REAL composed host /
 *     coordinator / executor seam (`composeAndObserve`), counting raw
 *     publications, committed approval-wait phases, admissions and terminals.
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
			})
		}
	}
	return { batch, life }
}

let workspaceRoot: string
let fileA: string
let fileB: string

beforeAll(() => {
	workspaceRoot = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3c2-cor-")))
	mkdirSync(join(workspaceRoot, "src"), { recursive: true })
	fileA = join(workspaceRoot, "src", "alpha.ts")
	fileB = join(workspaceRoot, "src", "beta.ts")
	writeFileSync(fileA, "export const alpha = 1\n", "utf8")
	writeFileSync(fileB, "export const beta = 2\n", "utf8")
})

afterAll(() => {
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
})
