/**
 * ACT-CLINEMM-AA-02-C3-C1-COMPOSED-LIFECYCLE-FORMAL-QUALIFICATION-01
 * W2 — EXECUTABLE MODEL-to-PRODUCTION CORRESPONDENCE (composed lifecycle).
 *
 * The Dafny model (`aa02c3c1.composed-lifecycle.dfy`) is only an abstraction
 * until its lifecycle rows are bound to the REAL composed production seam.
 *
 * Model side: the runner compiles and EXECUTES the verified model's own `Step`
 * / `Run` over explicit event traces (`aa02c3c1.correspondence-harness.dfy`)
 * and hands the emitted `AA02C3C1_ROW|…` lines here through
 * `AA02C3C1_ORACLE_PATH`. Every model value compared below is a PRODUCED value,
 * never a constant restated in TypeScript.
 *
 * Production side: each row is observed by driving the real host authority
 * closures, the real `SdkInteractionCoordinator`, the real `AgentRuntime` and
 * the real `createShellTool` over a counted executor — the same composed seam
 * as the W1 witness (`fixtures/aa02c3c1.composed-lifecycle-seam.ts`).
 *
 * Without `AA02C3C1_ORACLE_PATH` the suite is skipped (the runner always sets
 * it; the runner also requires ZERO skipped tests).
 */
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { buildHostSeam, finishStep, toolCallStep } from "./fixtures/aa01-c3-c3-c2-host-response-seam"
import {
	buildShellRuntime,
	collectToolResultParts,
	composeAndObserve,
	createDisposableRepo,
	type DisposableRepo,
	LIVE_ALL,
	parserHelper,
	runManual,
	s1,
	s2,
	s3,
	type Observed,
} from "./fixtures/aa02c3c1.composed-lifecycle-seam"
import { readFileSync } from "node:fs"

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

const ORACLE_PATH = (process.env.AA02C3C1_ORACLE_PATH ?? "").trim()

type DecisionName = "allow" | "ask" | "deny"

/** One lifecycle row PRODUCED by the executed verified model. */
interface ModelRow {
	id: string
	occ: number
	decided: boolean
	decision: DecisionName
	ownerLive: boolean
	grantLive: boolean
	manualPublished: number
	approvalWaitCommitted: number
	manualAuthorized: boolean
	admitted: number
	terminal: number
	constraintCount: number
	c7: boolean
	c11: boolean
	a7: boolean
	a11: boolean
	t7: boolean
	t11: boolean
}

function parseOracleRows(text: string): ModelRow[] {
	const rows: ModelRow[] = []
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (!line.startsWith("AA02C3C1_ROW|")) continue
		const parts = line.split("|")
		const id = parts[1]!
		const kv: Record<string, string> = {}
		for (const part of parts.slice(2)) {
			const eq = part.indexOf("=")
			expect(eq, `malformed oracle field in row ${id}: ${part}`).toBeGreaterThan(0)
			kv[part.slice(0, eq)] = part.slice(eq + 1)
		}
		const bool = (name: string): boolean => {
			const v = kv[name]
			expect(v === "true" || v === "false", `oracle row ${id} field ${name}=${String(v)}`).toBe(true)
			return v === "true"
		}
		const num = (name: string): number => {
			const v = Number(kv[name])
			expect(Number.isInteger(v) && v >= 0, `oracle row ${id} field ${name}=${String(kv[name])}`).toBe(true)
			return v
		}
		rows.push({
			id,
			occ: num("occ"),
			decided: bool("decided"),
			decision: kv.decision as DecisionName,
			ownerLive: bool("ownerLive"),
			grantLive: bool("grantLive"),
			manualPublished: num("manualPublished"),
			approvalWaitCommitted: num("approvalWaitCommitted"),
			manualAuthorized: bool("manualAuthorized"),
			admitted: num("admitted"),
			terminal: num("terminal"),
			constraintCount: num("constraintCount"),
			c7: bool("c7"),
			c11: bool("c11"),
			a7: bool("a7"),
			a11: bool("a11"),
			t7: bool("t7"),
			t11: bool("t11"),
		})
	}
	return rows
}

/** The model lifecycle counters a production observation can determinately fix. */
interface LifecycleCounters {
	decision: DecisionName
	manualPublished: number
	approvalWaitCommitted: number
	admitted: number
	/** Terminal dispositions OF AN ADMITTED execution (non-error tool results). */
	terminalOfAdmitted: number
}

let MODEL_ROWS: ModelRow[] = []
let REPO: DisposableRepo
let repoRoot = ""

beforeAll(() => {
	REPO = createDisposableRepo()
	repoRoot = REPO.repoRoot
})

afterAll(() => {
	REPO.dispose()
})

function row(id: string): ModelRow {
	const found = MODEL_ROWS.filter((r) => r.id === id)
	expect(found, `model row ${id}`).toHaveLength(1)
	return found[0]!
}

function countersFromObserved(o: Observed): LifecycleCounters {
	return {
		decision: o.decision?.kind as DecisionName,
		manualPublished: o.publishedHits,
		approvalWaitCommitted: o.awaitingApprovalCommits,
		admitted: o.admissions.length,
		terminalOfAdmitted: o.terminalParts.filter((p) => p.isError !== true).length,
	}
}

function countersFromModel(r: ModelRow): LifecycleCounters {
	return {
		decision: r.decision,
		manualPublished: r.manualPublished,
		approvalWaitCommitted: r.approvalWaitCommitted,
		admitted: r.admitted,
		terminalOfAdmitted: r.terminal,
	}
}

type Field = keyof LifecycleCounters

/** The comparison predicate: executed-model counters == observed production counters. */
function agrees(model: Partial<LifecycleCounters>, production: Partial<LifecycleCounters>): boolean {
	for (const key of Object.keys(model) as Field[]) {
		if (model[key] !== production[key]) return false
	}
	return true
}

function correspond(id: string, production: LifecycleCounters, fields: Field[]): void {
	const model = countersFromModel(row(id))
	const pick = (source: LifecycleCounters): Partial<LifecycleCounters> =>
		Object.fromEntries(fields.map((field) => [field, source[field]])) as Partial<LifecycleCounters>
	const modelSub = pick(model)
	const productionSub = pick(production)
	expect(productionSub, `${id} on [${fields.join(", ")}]`).toEqual(modelSub)
	expect(agrees(modelSub, productionSub), `${id} on [${fields.join(", ")}]`).toBe(true)
}

const AUTO_FIELDS: Field[] = [
	"decision",
	"manualPublished",
	"approvalWaitCommitted",
	"admitted",
	"terminalOfAdmitted",
]

async function observeAuto(sessionId: string, toolCallId: string, command: string): Promise<Observed> {
	const { observed, status } = await composeAndObserve(sessionId, toolCallId, { commands: [command] }, LIVE_ALL)
	expect(status).toBe("completed")
	return observed
}

const ROSTER = [
	"S1_AUTO",
	"S2_AUTO",
	"S3_AUTO",
	"SINGLE_POSITIVE_CONTROL",
	"MANUAL_ASK_BEFORE_AUTHORIZE",
	"MANUAL_ASK_AFTER_AUTHORIZE",
	"MANUAL_ASK_REFUSED",
	"HARD_DENY",
	"REVOKE_BEFORE_DISPATCH",
	"OWNER_SWITCH_BEFORE_DISPATCH",
	"DUPLICATE_ADMISSION_ATTEMPT",
	"FOREIGN_OCCURRENCE_INERT",
	"ABLATION_UNDETERMINED",
	"CONSTRAINT_CONSERVATION",
]

describe.skipIf(ORACLE_PATH.length === 0)(
	"ACT-CLINEMM-AA-02-C3-C1 executed model-to-production composed-lifecycle correspondence",
	() => {
		if (ORACLE_PATH.length > 0) {
			MODEL_ROWS = parseOracleRows(readFileSync(ORACLE_PATH, "utf8"))
		}

		it("oracle roster integrity: every required model row is produced exactly once", () => {
			const ids = MODEL_ROWS.map((r) => r.id)
			expect(ids.length).toBeGreaterThan(0)
			expect(new Set(ids).size, "duplicate model row ids").toBe(ids.length)
			expect(ids.slice().sort()).toEqual(ROSTER.slice().sort())
			for (const r of MODEL_ROWS) expect(r.decided, `row ${r.id} decided`).toBe(true)
		})

		it("S1_AUTO: model ALLOW / 0 publications / 0 approval-wait / 1 admission / 1 terminal == production", async () => {
			const observed = await observeAuto("corr-s1", "tc_corr_s1", s1(repoRoot))
			expect(observed.decision).toMatchObject({ kind: "allow", approved: true })
			expect(observed.override).toBe("all")
			expect(row("S1_AUTO").ownerLive && row("S1_AUTO").grantLive).toBe(true)
			correspond("S1_AUTO", countersFromObserved(observed), AUTO_FIELDS)
		})

		it("S2_AUTO: independent occurrence on the same automatic path == production", async () => {
			const observed = await observeAuto("corr-s2", "tc_corr_s2", s2(REPO.repoDafnyFile))
			expect(observed.decision).toMatchObject({ kind: "allow", approved: true })
			expect(observed.override).toBe("all")
			correspond("S2_AUTO", countersFromObserved(observed), AUTO_FIELDS)
		})

		it("S3_AUTO: independent occurrence on the same automatic path == production", async () => {
			const observed = await observeAuto("corr-s3", "tc_corr_s3", s3(repoRoot))
			expect(observed.decision).toMatchObject({ kind: "allow", approved: true })
			expect(observed.override).toBe("all")
			correspond("S3_AUTO", countersFromObserved(observed), AUTO_FIELDS)
		})

		it("SINGLE_POSITIVE_CONTROL: ordinary single read keeps the unchanged automatic lifecycle", async () => {
			const observed = await observeAuto("corr-single", "tc_corr_single", `cat ${join(repoRoot, "package.json")}`)
			expect(observed.decision).toMatchObject({ kind: "allow", approved: true })
			correspond("SINGLE_POSITIVE_CONTROL", countersFromObserved(observed), AUTO_FIELDS)
		})

		it("MANUAL_ASK_BEFORE_AUTHORIZE: ASK publishes one card and commits one approval wait with ZERO admissions", async () => {
			const outcome = await runManual(
				"corr-manual-before",
				"tc_corr_manual_before",
				{ commands: [s1(repoRoot)] },
				"yesButtonClicked",
			)
			// Both `awaiting_approval` writes carry the SAME ask message: one
			// committed approval-wait phase asserted twice
			// (`sdk-interaction-coordinator.ts:857` and `:900`). The model's
			// `approvalWaitCommitted` counts committed approval-wait PHASES, so
			// the correspondence field is the distinct committed phase, and the
			// raw double write is asserted separately below.
			expect(outcome.beforeAuthorization.awaitingApprovalDistinct).toBe(1)
			expect(outcome.beforeAuthorization.awaitingApprovalCommits).toBe(2)
			const production: LifecycleCounters = {
				decision: outcome.decisionKind as DecisionName,
				manualPublished: outcome.beforeAuthorization.publishedHits,
				approvalWaitCommitted: outcome.beforeAuthorization.awaitingApprovalDistinct,
				admitted: outcome.admissionsBeforeAuthorization,
				terminalOfAdmitted: 0,
			}
			expect(production.admitted).toBe(0)
			expect(production.decision).toBe("ask")
			correspond("MANUAL_ASK_BEFORE_AUTHORIZE", production, AUTO_FIELDS)
		})

		it("MANUAL_ASK_AFTER_AUTHORIZE: only the real operator authorization event yields ONE admission and ONE terminal", async () => {
			const outcome = await runManual(
				"corr-manual-after",
				"tc_corr_manual_after",
				{ commands: [s1(repoRoot)] },
				"yesButtonClicked",
			)
			expect(outcome.approvedByIdentity).toBe(true)
			expect(row("MANUAL_ASK_AFTER_AUTHORIZE").manualAuthorized).toBe(true)
			const production: LifecycleCounters = {
				decision: outcome.decisionKind as DecisionName,
				manualPublished: outcome.afterAuthorization.publishedHits,
				approvalWaitCommitted: outcome.afterAuthorization.awaitingApprovalDistinct,
				admitted: outcome.admissionsAfterAuthorization,
				terminalOfAdmitted: outcome.terminalParts.filter((p) => p.isError !== true).length,
			}
			correspond("MANUAL_ASK_AFTER_AUTHORIZE", production, AUTO_FIELDS)
		})

		it("MANUAL_ASK_REFUSED: an operator NO admits nothing; the refusal is NOT an admitted-lifecycle terminal", async () => {
			const outcome = await runManual(
				"corr-manual-no",
				"tc_corr_manual_no",
				{ commands: [s1(repoRoot)] },
				"noButtonClicked",
			)
			const production: LifecycleCounters = {
				decision: outcome.decisionKind as DecisionName,
				manualPublished: outcome.afterAuthorization.publishedHits,
				approvalWaitCommitted: outcome.afterAuthorization.awaitingApprovalDistinct,
				admitted: outcome.admissionsAfterAuthorization,
				terminalOfAdmitted: outcome.terminalParts.filter((p) => p.isError !== true).length,
			}
			expect(production.admitted).toBe(0)
			expect(production.terminalOfAdmitted).toBe(0)
			expect(outcome.terminalParts).toHaveLength(1)
			expect(outcome.terminalParts[0]!.isError).toBe(true)
			correspond("MANUAL_ASK_REFUSED", production, AUTO_FIELDS)
		})

		it("HARD_DENY: a canonical DENY produces no publication, no approval-wait, no admission, no override", async () => {
			const cancelAdmissions: unknown[] = []
			const cancelTool = {
				name: "cancel_command",
				description: "fixture cancel tool",
				inputSchema: { type: "object" },
				execute: async (input: unknown) => {
					cancelAdmissions.push(input)
					return "cancelled"
				},
			}
			const { observed, status } = await composeAndObserve(
				"corr-deny",
				"tc_corr_deny",
				{ notAJobId: true },
				LIVE_ALL,
				undefined,
				{ toolName: "cancel_command", extraTools: [cancelTool] },
			)
			expect(status).toBe("completed")
			expect(observed.decision).toMatchObject({ kind: "deny", approved: false })
			expect(cancelAdmissions).toHaveLength(0)
			correspond("HARD_DENY", countersFromObserved(observed), AUTO_FIELDS)
		})

		it("REVOKE_BEFORE_DISPATCH: a grant revoked after the ALLOW decision but before executor entry admits nothing", async () => {
			const toolCallId = "tc_corr_revoke"
			let scheduled = false
			const { observed } = await composeAndObserve(
				"corr-revoke",
				toolCallId,
				{ commands: [s1(repoRoot)] },
				LIVE_ALL,
				(sh, record) => {
					if (record.toolCallId === toolCallId && !scheduled) {
						scheduled = true
						queueMicrotask(() => {
							void sh.driveSessionAutoApprovalOverride("none")
						})
					}
				},
			)
			expect(scheduled).toBe(true)
			expect(observed.override).toBe("none")
			expect(row("REVOKE_BEFORE_DISPATCH").grantLive).toBe(false)
			correspond("REVOKE_BEFORE_DISPATCH", countersFromObserved(observed), AUTO_FIELDS)
		})

		it("OWNER_SWITCH_BEFORE_DISPATCH: an owner switch before executor entry admits nothing for the stale occurrence", async () => {
			const toolCallId = "tc_corr_owner_switch"
			let scheduled = false
			const { observed } = await composeAndObserve(
				"corr-owner-switch",
				toolCallId,
				{ commands: [s1(repoRoot)] },
				LIVE_ALL,
				(sh, record) => {
					if (record.toolCallId === toolCallId && !scheduled) {
						scheduled = true
						queueMicrotask(() => {
							sh.switchActiveOwner("corr-owner-switch-other")
						})
					}
				},
			)
			expect(scheduled).toBe(true)
			expect(row("OWNER_SWITCH_BEFORE_DISPATCH").ownerLive).toBe(false)
			correspond("OWNER_SWITCH_BEFORE_DISPATCH", countersFromObserved(observed), AUTO_FIELDS)
		})

		it("DUPLICATE_ADMISSION_ATTEMPT: a replayed approval response adds no admission and no terminal result", async () => {
			const toolCallId = "tc_corr_duplicate"
			const sh = await buildHostSeam("corr-duplicate", { parserHelper })
			try {
				await LIVE_ALL(sh)
				const route = buildShellRuntime(sh, [toolCallStep(toolCallId, { commands: [s1(repoRoot)] }), finishStep])
				const result = await route.runtime.run("duplicate")
				expect(result.status).toBe("completed")
				const before = {
					admitted: route.admissions.length,
					terminalOfAdmitted: collectToolResultParts(route.runtime).filter((p) => p.isError !== true).length,
				}
				await sh.deliverIngressRequest(sh.buildCanonicalResponse("yesButtonClicked"))
				const after = {
					admitted: route.admissions.length,
					terminalOfAdmitted: collectToolResultParts(route.runtime).filter((p) => p.isError !== true).length,
				}
				expect(after).toEqual(before)
				expect(after.admitted).toBe(1)
				expect(row("DUPLICATE_ADMISSION_ATTEMPT").admitted).toBe(after.admitted)
				expect(row("DUPLICATE_ADMISSION_ATTEMPT").terminal).toBe(after.terminalOfAdmitted)
			} finally {
				sh.cleanup()
			}
		})

		it("FOREIGN_OCCURRENCE_INERT: two occurrences in one session each get exactly one admission and one terminal result", async () => {
			const sh = await buildHostSeam("corr-foreign", { parserHelper })
			try {
				await LIVE_ALL(sh)
				const route = buildShellRuntime(sh, [
					toolCallStep("tc_corr_foreign_a", { commands: [s1(repoRoot)] }),
					toolCallStep("tc_corr_foreign_b", { commands: [s3(repoRoot)] }),
					finishStep,
				])
				const result = await route.runtime.run("foreign")
				expect(result.status).toBe("completed")
				const parts = collectToolResultParts(route.runtime)
				for (const id of ["tc_corr_foreign_a", "tc_corr_foreign_b"]) {
					expect(
						route.admissions.filter((a) => a.toolCallId === id),
						`admissions for ${id}`,
					).toHaveLength(1)
					expect(
						parts.filter((p) => p.toolCallId === id),
						`terminal results for ${id}`,
					).toHaveLength(1)
				}
				expect(row("FOREIGN_OCCURRENCE_INERT").admitted).toBe(1)
				expect(row("FOREIGN_OCCURRENCE_INERT").terminal).toBe(1)
				expect(row("FOREIGN_OCCURRENCE_INERT").manualPublished).toBe(0)
				expect(row("FOREIGN_OCCURRENCE_INERT").approvalWaitCommitted).toBe(0)
			} finally {
				sh.cleanup()
			}
		})

		it("ABLATION_UNDETERMINED: absent structured determination yields the conservative ASK decision with no admission", async () => {
			const outcome = await runManual(
				"corr-ablation",
				"tc_corr_ablation",
				{ commands: [s1(repoRoot)] },
				"noButtonClicked",
			)
			expect(outcome.decisionKind).toBe("ask")
			expect(outcome.admissionsBeforeAuthorization).toBe(0)
			expect(row("ABLATION_UNDETERMINED").decision).toBe("ask")
			expect(row("ABLATION_UNDETERMINED").admitted).toBe(0)
			expect(row("ABLATION_UNDETERMINED").manualPublished).toBe(0)
			expect(row("ABLATION_UNDETERMINED").approvalWaitCommitted).toBe(0)
		})

		it("CONSTRAINT_CONSERVATION: modelled obligations survive into admission and terminal; the real executor keeps the plan", async () => {
			const model = row("CONSTRAINT_CONSERVATION")
			const modelConserved =
				model.constraintCount === 2 &&
				model.c7 &&
				model.c11 &&
				model.a7 === model.c7 &&
				model.a11 === model.c11 &&
				model.t7 === model.c7 &&
				model.t11 === model.c11
			expect(modelConserved).toBe(true)

			const observed = await observeAuto("corr-constraints", "tc_corr_constraints", s1(repoRoot))
			expect(observed.admissions).toHaveLength(1)
			const ctx = observed.admissions[0]!.context as unknown as {
				commandExecutionPlan?: { transformedInput?: { commands?: string[] } }
				mandatorySeatbeltExecution?: unknown
			}
			const producedConserved =
				ctx.commandExecutionPlan !== undefined &&
				ctx.commandExecutionPlan.transformedInput?.commands?.[0] === observed.admissions[0]!.command &&
				ctx.mandatorySeatbeltExecution !== true
			expect(producedConserved).toBe(true)
			expect(model.admitted).toBe(observed.admissions.length)
			expect(model.terminal).toBe(observed.terminalParts.filter((p) => p.isError !== true).length)
		})

		it("comparator non-vacuity: a deliberate model/production counter disagreement is detected", async () => {
			const observed = await observeAuto("corr-control", "tc_corr_control", s1(repoRoot))
			const production = countersFromObserved(observed)
			const model = countersFromModel(row("S1_AUTO"))
			expect(agrees(model, production)).toBe(true)

			expect(agrees({ ...model, admitted: model.admitted === 1 ? 0 : 1 }, production), "admitted flip").toBe(false)
			expect(agrees({ ...model, manualPublished: model.manualPublished + 1 }, production), "publication injection").toBe(
				false,
			)
			expect(agrees({ ...model, approvalWaitCommitted: 1 }, production), "approval-wait injection").toBe(false)
		})
	},
)

