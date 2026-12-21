/**
 * ACT-CLINEMM-AA-02-C3-C1-COMPOSED-LIFECYCLE-FORMAL-QUALIFICATION-01
 * W1 — COMPOSED EXECUTABLE LIFECYCLE WITNESS on the REAL production seam.
 *
 * SUBJECT (single missing source claim from the AA-02-C3 parent):
 *   an authorized compound repository inspection traverses the actual host,
 *   coordinator and executor boundaries with ZERO unnecessary manual approval
 *   publication / phase transitions and ONE admitted lifecycle per request.
 *
 * PRODUCTION CHAIN (real production functions; the ONLY substitutions are
 * declared and non-authority):
 *   buildSdkControllerResolveHostAuthorization        (REAL)
 *     -> buildSdkControllerPathAuthorityEvidence      (REAL, real filesystem)
 *     -> getCommandHostAuthorization / resolveSessionHostAuthorization /
 *        stripRequiresApproval / applySeatbeltAuthorityEnvelope (REAL)
 *   -> buildSdkControllerEvaluateCommandToolApproval   (REAL)
 *     -> evaluateCommandToolApprovalWithPlan           (REAL)
 *     -> MvdanShHelper.invoke (REAL parser-helper binary; the load-bearing
 *        source-bound structured determination of the AA-02-C3 repair)
 *   -> SdkInteractionCoordinator.handleRequestToolApproval (REAL)
 *   -> AgentRuntime.run (REAL)
 *     -> createShellTool.execute (REAL normalizer + zod validator)
 *     -> counted executor (the ONLY effect sink; spawns nothing)
 *
 * The seam's task-scoped ALL grant is bound through the REAL host ingress
 * (`driveSessionAutoApprovalOverride("all")` -> the webview RPC handler ->
 * `SdkController.prototype.setSessionAutoApprovalOverride` ->
 * `SessionAutoApprovalStore`).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 * No OS process launch, no live extension behavior, no real user data.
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
	waitForPendingOwner,
} from "./fixtures/aa02c3c1.composed-lifecycle-seam"

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
// The infrastructure surface modules the real publishing path touches at
// import time (identical set the AA-01-C3-C3-C2 / HAA-01-C1 host witnesses
// declare). None of these is an authority surface.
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
		get: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		initialize: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		reset: vi.fn(),
	},
}))

// ---------------------------------------------------------------------------
// Disposable repository with nonsensitive contents (shared seam fixture).
// ---------------------------------------------------------------------------
let repo: DisposableRepo
let repoRoot: string
let repoDafnyFile: string

beforeAll(() => {
	repo = createDisposableRepo()
	repoRoot = repo.repoRoot
	repoDafnyFile = repo.repoDafnyFile
})

afterAll(() => {
	repo.dispose()
})

/** S1/S2/S3: the AA-02-C3 qualified repository-inspection families. */
const S1 = () => s1(repoRoot)
const S2 = () => s2(repoDafnyFile)
const S3 = () => s3(repoRoot)

describe("ACT-CLINEMM-AA-02-C3-C1 W1 — composed lifecycle on the real host/coordinator/executor seam", () => {
	for (const [id, cmd] of [
		["S1", S1],
		["S2", S2],
		["S3", S3],
	] as const) {
		it(`${id}: authorized compound inspection under the live bound task ALL grant — ALLOW, 0 manual publications, 0 awaiting-approval commits, 1 admitted lifecycle, 1 terminal result`, async () => {
			const toolCallId = `tc_c3c1_${id.toLowerCase()}`
			const { observed, status } = await composeAndObserve(
				`task-aa02c3c1-${id.toLowerCase()}`,
				toolCallId,
				{ commands: [cmd()] },
				LIVE_ALL,
			)
			expect(status).toBe("completed")

			// Occurrent identity + source binding + effective grant.
			expect(observed.override).toBe("all")
			expect(observed.decisions).toBe(1)
			expect(observed.decision).toMatchObject({
				toolCallId,
				approved: true,
				kind: "allow",
				source: "risk_v2_structured_promotion",
			})

			// Zero unnecessary manual interaction.
			expect(observed.branchHits, "manual ask branch entered").toBe(0)
			expect(observed.publishedHits, "manual approval card published").toBe(0)
			expect(observed.awaitingApprovalCommits, "committed awaiting_approval phase").toBe(0)
			expect(observed.pendingOwnerAtEnd).toBeUndefined()

			// Exactly one admitted lifecycle for THIS occurrence.
			expect(observed.admissions).toHaveLength(1)
			expect(observed.admissions[0].toolCallId).toBe(toolCallId)
			expect(typeof observed.admissions[0].command).toBe("string")

			// Execution plan reaches the actual executor boundary.
			const ctx = observed.admissions[0].context as unknown as {
				commandExecutionPlan?: { transformedInput?: unknown }
				mandatorySeatbeltExecution?: unknown
			}
			expect(ctx.commandExecutionPlan).toBeDefined()
			expect(ctx.commandExecutionPlan?.transformedInput).toBeDefined()

			// Exactly one terminal tool result, occurrence-correlated.
			expect(observed.terminalParts).toHaveLength(1)
			expect(observed.terminalParts[0].toolCallId).toBe(toolCallId)
			expect(observed.terminalParts[0].isError).toBeFalsy()
		})
	}

	it("POSITIVE CONTROL: ordinary single in-workspace read under the same grant is unchanged", async () => {
		const toolCallId = "tc_c3c1_single"
		const { observed, status } = await composeAndObserve(
			"task-aa02c3c1-single",
			toolCallId,
			{ commands: [`cat ${join(repoRoot, "package.json")}`] },
			LIVE_ALL,
		)
		expect(status).toBe("completed")
		expect(observed.decision).toMatchObject({ toolCallId, approved: true, kind: "allow" })
		expect(observed.branchHits + observed.publishedHits).toBe(0)
		expect(observed.awaitingApprovalCommits).toBe(0)
		expect(observed.admissions).toHaveLength(1)
		expect(observed.terminalParts).toHaveLength(1)
		expect(observed.terminalParts[0].toolCallId).toBe(toolCallId)
	})
})

describe("ACT-CLINEMM-AA-02-C3-C1 W1 — conservation controls", () => {
	it("MISSING AUTHORITY: the same compound with NO task ALL grant is a genuine manual ASK — 0 admissions before the real authorization event, 1 admission after own YES", async () => {
		const toolCallId = "tc_c3c1_manual_yes"
		const outcome = await runManual("task-aa02c3c1-manual", toolCallId, { commands: [S1()] }, "yesButtonClicked")
		expect(outcome.pendingOpened).toBe(true)
		expect(outcome.admissionsBeforeAuthorization).toBe(0)
		expect(outcome.approvedByIdentity).toBe(true)
		expect(outcome.admissionsAfterAuthorization).toBe(1)
		expect(outcome.terminalParts).toHaveLength(1)
		expect(outcome.terminalParts[0].toolCallId).toBe(toolCallId)
		expect(outcome.terminalParts[0].isError).toBeFalsy()
		expect(outcome.pendingOwnerAtEnd).toBeUndefined()
	})

	it("MANUAL NO: a genuine manual ASK answered NO admits zero executions and returns an error-flagged terminal result", async () => {
		const toolCallId = "tc_c3c1_manual_no"
		const outcome = await runManual("task-aa02c3c1-manual-no", toolCallId, { commands: [S1()] }, "noButtonClicked")
		expect(outcome.admissionsBeforeAuthorization).toBe(0)
		expect(outcome.admissionsAfterAuthorization).toBe(0)
		expect(outcome.terminalParts).toHaveLength(1)
		expect(outcome.terminalParts[0].toolCallId).toBe(toolCallId)
		expect(outcome.terminalParts[0].isError).toBe(true)
	})

	it("GENUINE ASK reason: the manual ASK decision carries a non-empty authoritative reason and is not ALLOW", async () => {
		const sh = await buildHostSeam("task-aa02c3c1-manual-reason", { parserHelper })
		try {
			const route = buildShellRuntime(sh, [toolCallStep("tc_c3c1_reason", { commands: [S1()] }), finishStep])
			const run = route.runtime.run("reason")
			const owner = await waitForPendingOwner(sh)
			expect(owner.toolCallId).toBe("tc_c3c1_reason")
			expect(sh.decisions).toHaveLength(1)
			expect(sh.decisions[0]).toMatchObject({ approved: false, kind: "ask" })
			expect(String(sh.decisions[0].reason ?? "").length).toBeGreaterThan(0)
			expect(route.admissions).toHaveLength(0)
			// Settle honestly so the runtime promise does not leak.
			await sh.deliverIngressRequest(sh.buildCanonicalResponse("noButtonClicked"))
			expect((await run).status).toBe("completed")
			expect(route.admissions).toHaveLength(0)
		} finally {
			sh.cleanup()
		}
	})

	it("HARD DENY: a canonical DENY never claims an executor admission and never opens an overridable approval card", async () => {
		// Real hard-deny route: the production callback routes cancel_command
		// through evaluateCancelCommandToolApproval, which DENIES malformed
		// input (unknown_input). The coordinator DENY short-circuit must then
		// return without an approval UI and without an executor admission.
		const sh = await buildHostSeam("task-aa02c3c1-deny", { parserHelper })
		try {
			await LIVE_ALL(sh)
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
			const route = buildShellRuntime(
				sh,
				[toolCallStep("tc_c3c1_deny", { notAJobId: true }, "cancel_command"), finishStep],
				[cancelTool],
			)
			const result = await route.runtime.run("deny")
			expect(result.status).toBe("completed")
			expect(sh.decisions).toHaveLength(1)
			expect(sh.decisions[0]).toMatchObject({ approved: false, kind: "deny" })
			expect(cancelAdmissions).toHaveLength(0)
			expect(route.admissions).toHaveLength(0)
			expect(sh.pendingApprovalOwner()).toBeUndefined()
		} finally {
			sh.cleanup()
		}
	})

	it("REVOCATION BEFORE DISPATCH: an ALL grant removed after the allow decision but before executor entry admits nothing", async () => {
		const toolCallId = "tc_c3c1_revoke"
		let scheduled = false
		const { observed } = await composeAndObserve(
			"task-aa02c3c1-revoke",
			toolCallId,
			{ commands: [S1()] },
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
		expect(observed.admissions).toHaveLength(0)
	})

	it("OWNER CHANGE BEFORE DISPATCH: an owner switch between the decision and executor entry admits nothing for the stale occurrence", async () => {
		const toolCallId = "tc_c3c1_owner_switch"
		let scheduled = false
		const { observed } = await composeAndObserve(
			"task-aa02c3c1-owner-switch",
			toolCallId,
			{ commands: [S1()] },
			LIVE_ALL,
			(sh, record) => {
				if (record.toolCallId === toolCallId && !scheduled) {
					scheduled = true
					queueMicrotask(() => {
						sh.switchActiveOwner("task-aa02c3c1-owner-switch-other")
					})
				}
			},
		)
		expect(scheduled).toBe(true)
		expect(observed.admissions).toHaveLength(0)
	})

	it("DUPLICATE / STALE: a replayed approval response after settlement admits nothing extra and creates no duplicate terminal result", async () => {
		const toolCallId = "tc_c3c1_replay"
		const sh = await buildHostSeam("task-aa02c3c1-replay", { parserHelper })
		try {
			await LIVE_ALL(sh)
			const route = buildShellRuntime(sh, [toolCallStep(toolCallId, { commands: [S1()] }), finishStep])
			const result = await route.runtime.run("replay")
			expect(result.status).toBe("completed")
			expect(route.admissions).toHaveLength(1)
			expect(collectToolResultParts(route.runtime)).toHaveLength(1)

			const stale = sh.buildCanonicalResponse("yesButtonClicked")
			await sh.deliverIngressRequest(stale)

			expect(route.admissions).toHaveLength(1)
			expect(collectToolResultParts(route.runtime)).toHaveLength(1)
			expect(sh.pendingApprovalOwner()).toBeUndefined()
		} finally {
			sh.cleanup()
		}
	})

	it("CONSTRAINT CONSERVATION: the execution plan reaching the real executor carries the admitted command and the obligation flag is not dropped", async () => {
		const toolCallId = "tc_c3c1_constraints"
		const { observed } = await composeAndObserve(
			"task-aa02c3c1-constraints",
			toolCallId,
			{ commands: [S1()] },
			LIVE_ALL,
		)
		expect(observed.admissions).toHaveLength(1)
		const ctx = observed.admissions[0].context as unknown as {
			commandExecutionPlan?: { transformedInput?: { commands?: string[] } }
			mandatorySeatbeltExecution?: unknown
		}
		// Runtime contract (`agent-runtime.ts:13458`): the context slot is
		// stamped ONLY when the approval carried `mandatorySeatbeltExecution ===
		// true`. The C3 promotion path is not seatbelt-conditional, so the flag
		// is absent rather than dropped: absence cannot be read as a triggered
		// obligation and nothing in the plan was replaced.
		expect(ctx.mandatorySeatbeltExecution).not.toBe(true)
		const transformed = ctx.commandExecutionPlan?.transformedInput
		expect(transformed).toBeDefined()
		expect(Array.isArray(transformed?.commands)).toBe(true)
		expect(transformed?.commands?.[0]).toBe(observed.admissions[0].command)
	})
})
