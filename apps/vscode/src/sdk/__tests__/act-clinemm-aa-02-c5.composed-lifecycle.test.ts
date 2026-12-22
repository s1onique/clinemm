/**
 * ACT-CLINEMM-AA-02-C5-BASELINE-RELATIVE-COMMAND-AUTHORITY-RECOVERY-01 — W3.
 *
 * Real composed-lifecycle closure of the two rows the parent C3-C4-C1 left
 * model-only:
 *
 *   L5  decision-to-dispatch invalidation (grant revocation / owner
 *       invalidation between the allow decision and executor entry)
 *   L6  duplicate / stale occurrence replay
 *
 * Drives the SAME established production chain as C3-C1 / C3-C2-C1 / C4-C1:
 *   real tool normalization / host authorization + policy evaluation ->
 *   SdkInteractionCoordinator -> runtime admission revalidation ->
 *   safely intercepted counted executor.
 *
 * The selected rows are the frozen C5 corpus rows: INC-I2 (genuine opaque
 * ASK) and READ-COMPOUND-CD-LS (independently authorized promoted ALLOW).
 * No shell is spawned; the executor is the intercepted counter.
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { CommandExecutionPlan } from "@cline/core"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { buildHostSeam } from "./fixtures/aa01-c3-c3-c2-host-response-seam"
import {
	buildShellRuntime,
	collectToolResultParts,
	composeAndObserve,
	createDisposableRepo,
	type DisposableRepo,
	LIVE_ALL,
	parserHelper,
	phaseProbe,
	runManual,
	waitForPendingOwner,
} from "./fixtures/aa02c3c1.composed-lifecycle-seam"

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/services/telemetry", () => ({ telemetryService: { captureGrpcResponseSize: () => {} } }))
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({ apiBaseUrl: "https://api.cline.bot", appBaseUrl: "https://app.cline.bot", environment: "test" }),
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

let repo: DisposableRepo
let repoRoot: string

beforeAll(() => {
	repo = createDisposableRepo()
	repoRoot = repo.repoRoot
	for (const [rel, content] of Object.entries({
		".factory/evidence/ACT-CLINEMM-DHP-01/SHA256SUMS": "deadbeef  subjects.json\n",
		".factory/acts/ACT-CLINEMM-DHP-02.md": "# DHP-02\n",
		".factory/acts/ACT-CLINEMM-HAR-01.md": "# HAR-01\n",
	})) {
		const p = join(repoRoot, rel)
		mkdirSync(join(p, ".."), { recursive: true })
		writeFileSync(p, content, "utf8")
	}
})

afterAll(() => repo.dispose())

/** Selected frozen corpus rows. */
const I2 = () => `cd ${repoRoot}/.factory/evidence/ACT-CLINEMM-DHP-01 && shasum -a 256 -c SHA256SUMS 2>&1 | tail -15`
const PROMOTED = () => `cat ${join(repoRoot, "package.json")}`

const SEATBELT = { sandboxMode: "seatbelt-experimental" as const }

describe("ACT-CLINEMM-AA-02-C5 W3 L5 — decision-to-dispatch invalidation", () => {
	it("L5 control: the authorized promoted row admits exactly once with a correlated terminal and containment attached", async () => {
		const toolCallId = "tc_c5_l5_control"
		const { observed, status } = await composeAndObserve(
			"task-aa02c5-l5-control",
			toolCallId,
			{ commands: [PROMOTED()] },
			LIVE_ALL,
			undefined,
			SEATBELT,
		)
		expect(status).toBe("completed")
		expect(observed.decision).toMatchObject({ toolCallId, approved: true, kind: "allow" })
		expect(observed.admissions).toHaveLength(1)
		expect(observed.admissions[0].toolCallId).toBe(toolCallId)
		const ctx = observed.admissions[0].context as unknown as {
			commandExecutionPlan?: CommandExecutionPlan
			mandatorySeatbeltExecution?: unknown
		}
		expect(ctx.commandExecutionPlan).toBeDefined()
		expect(ctx.mandatorySeatbeltExecution).toBeTruthy()
		expect(observed.terminalParts).toHaveLength(1)
		expect(observed.terminalParts[0].toolCallId).toBe(toolCallId)
		expect(observed.terminalParts[0].isError).toBeFalsy()
		expect(observed.publishedHits).toBe(0)
		console.log(
			`AA02C5_L5L6|L5_CONTROL|admissions=${observed.admissions.length}|terminals=${observed.terminalParts.length}|isError=${String(observed.terminalParts[0].isError)}|seatbelt=${String(Boolean(ctx.mandatorySeatbeltExecution))}|published=${observed.publishedHits}`,
		)
	})

	it("L5-a: grant revocation after the allow decision and before executor entry admits nothing (no stale admission)", async () => {
		const toolCallId = "tc_c5_l5_revoke"
		let scheduled = false
		const { observed } = await composeAndObserve(
			"task-aa02c5-l5-revoke",
			toolCallId,
			{ commands: [PROMOTED()] },
			LIVE_ALL,
			(sh, record) => {
				if (record.toolCallId === toolCallId && !scheduled) {
					scheduled = true
					queueMicrotask(() => {
						void sh.driveSessionAutoApprovalOverride("none")
					})
				}
			},
			SEATBELT,
		)
		expect(scheduled).toBe(true)
		console.log(
			`AA02C5_L5L6|L5_REVOKE|override=${String(observed.override)}|admissions=${observed.admissions.length}|terminals=${observed.terminalParts.length}|isError=${String(observed.terminalParts[0]?.isError)}|correlated=${String(observed.terminalParts[0]?.toolCallId === toolCallId)}`,
		)
		expect(observed.override).toBe("none")
		expect(observed.decision).toMatchObject({ toolCallId, approved: true, kind: "allow" })
		expect(observed.admissions).toHaveLength(0)
		expect(observed.terminalParts).toHaveLength(1)
		expect(observed.terminalParts[0].toolCallId).toBe(toolCallId)
		expect(observed.terminalParts[0].isError).toBeTruthy()
	})

	it("L5-b: owner invalidation after the allow decision and before executor entry admits nothing for the stale occurrence", async () => {
		const toolCallId = "tc_c5_l5_owner"
		let scheduled = false
		const { observed } = await composeAndObserve(
			"task-aa02c5-l5-owner",
			toolCallId,
			{ commands: [PROMOTED()] },
			LIVE_ALL,
			(sh, record) => {
				if (record.toolCallId === toolCallId && !scheduled) {
					scheduled = true
					queueMicrotask(() => {
						sh.switchActiveOwner("task-aa02c5-l5-owner-other")
					})
				}
			},
			SEATBELT,
		)
		expect(scheduled).toBe(true)
		console.log(
			`AA02C5_L5L6|L5_OWNER|admissions=${observed.admissions.length}|terminals=${observed.terminalParts.length}|isError=${String(observed.terminalParts[0]?.isError)}|correlated=${String(observed.terminalParts[0]?.toolCallId === toolCallId)}`,
		)
		expect(observed.decision).toMatchObject({ toolCallId, approved: true, kind: "allow" })
		expect(observed.admissions).toHaveLength(0)
		expect(observed.terminalParts).toHaveLength(1)
		expect(observed.terminalParts[0].toolCallId).toBe(toolCallId)
		expect(observed.terminalParts[0].isError).toBeTruthy()
	})
})

describe("ACT-CLINEMM-AA-02-C5 W3 L6 — duplicate / stale occurrence replay", () => {
	it("L6-a: a stale approval response replayed after an authorized occurrence settled adds no admission, no duplicate terminal and no publication", async () => {
		const toolCallId = "tc_c5_l6_stale_response"
		const captureDir = join(process.cwd(), ".factory/tmp")
		mkdirSync(captureDir, { recursive: true })
		const sh = await buildHostSeam("task-aa02c5-l6-a", { parserHelper, ...SEATBELT })
		try {
			await LIVE_ALL(sh)
			const phases = phaseProbe(sh)
			const route = buildShellRuntime(sh, [
				() => [
					{ type: "tool-call-delta", toolCallId, toolName: "run_commands", input: { commands: [PROMOTED()] } },
					{ type: "finish", reason: "tool-calls" },
				],
				() => [
					{ type: "text-delta", text: "done" },
					{ type: "finish", reason: "stop" },
				],
			])
			const result = await route.runtime.run("l6-a")
			expect(result.status).toBe("completed")
			expect(route.admissions).toHaveLength(1)
			expect(collectToolResultParts(route.runtime)).toHaveLength(1)
			const admissionsAfterFirst = route.admissions.length
			const terminalsAfterFirst = collectToolResultParts(route.runtime).length
			const publishedAfterFirst = phases.filter((p) => p.phase === "awaiting_approval").length

			// Replay the canonical approval response for the settled occurrence.
			const stale = sh.buildCanonicalResponse("yesButtonClicked")
			await sh.deliverIngressRequest(stale)

			expect(route.admissions).toHaveLength(admissionsAfterFirst)
			expect(collectToolResultParts(route.runtime)).toHaveLength(terminalsAfterFirst)
			console.log(
				`AA02C5_L5L6|L6_STALE_RESPONSE|admissionsBefore=${admissionsAfterFirst}|admissionsAfter=${route.admissions.length}|terminalsBefore=${terminalsAfterFirst}|terminalsAfter=${collectToolResultParts(route.runtime).length}|phaseWritesBefore=${publishedAfterFirst}|phaseWritesAfter=${phases.filter((p) => p.phase === "awaiting_approval").length}`,
			)
			expect(phases.filter((p) => p.phase === "awaiting_approval").length).toBe(publishedAfterFirst)
			expect(sh.pendingApprovalOwner()).toBeUndefined()
		} finally {
			sh.cleanup()
		}
	})

	it("L6-b: a genuine ASK occurrence answered NO, then replayed duplicate/stale approvals, admits nothing extra and publishes one card only", async () => {
		const toolCallId = "tc_c5_l6_duplicate_ask"
		const sh = await buildHostSeam("task-aa02c5-l6-b", { parserHelper, ...SEATBELT })
		try {
			await LIVE_ALL(sh)
			const phases = phaseProbe(sh)
			const route = buildShellRuntime(sh, [
				() => [
					{ type: "tool-call-delta", toolCallId, toolName: "run_commands", input: { commands: [I2()] } },
					{ type: "finish", reason: "tool-calls" },
				],
				() => [
					{ type: "text-delta", text: "done" },
					{ type: "finish", reason: "stop" },
				],
			])
			const run = route.runtime.run("l6-b")
			const owner = await waitForPendingOwner(sh)
			expect(owner.toolCallId).toBe(toolCallId)
			// Genuine ASK: zero admissions before any authorization.
			expect(route.admissions).toHaveLength(0)
			const canonicalNo = sh.buildCanonicalResponse("noButtonClicked")
			await sh.deliverIngressRequest(canonicalNo)
			const result = await run
			expect(result.status).toBe("completed")
			expect(route.admissions).toHaveLength(0)
			expect(collectToolResultParts(route.runtime)).toHaveLength(1)
			expect(collectToolResultParts(route.runtime)[0].isError).toBe(true)
			console.log(
				`AA02C5_L5L6|L6_DUPLICATE_ASK|admissions=${route.admissions.length}|terminals=${collectToolResultParts(route.runtime).length}|isError=${String(collectToolResultParts(route.runtime)[0].isError)}|phaseWrites=${phases.filter((p) => p.phase === "awaiting_approval").length}|distinctWaits=${new Set(phases.filter((p) => p.phase === "awaiting_approval").map((p) => String(p.messageTs))).size}`,
			)
			const beforeReplay = {
				admissions: route.admissions.length,
				terminals: collectToolResultParts(route.runtime).length,
				phaseWrites: phases.filter((p) => p.phase === "awaiting_approval").length,
			}

			// Duplicate/stale replay of the settled occurrence's own responses.
			await sh.deliverIngressRequest(canonicalNo)
			await sh.deliverIngressRequest(sh.buildCanonicalResponse("yesButtonClicked"))

			expect(route.admissions).toHaveLength(beforeReplay.admissions)
			expect(collectToolResultParts(route.runtime)).toHaveLength(beforeReplay.terminals)
			console.log(
				`AA02C5_L5L6|L6_DUPLICATE_ASK_AFTER_REPLAY|admissions=${route.admissions.length}|terminals=${collectToolResultParts(route.runtime).length}|phaseWrites=${phases.filter((p) => p.phase === "awaiting_approval").length}`,
			)
			expect(phases.filter((p) => p.phase === "awaiting_approval").length).toBe(beforeReplay.phaseWrites)
			expect(sh.pendingApprovalOwner()).toBeUndefined()
		} finally {
			sh.cleanup()
		}
	})
})

describe("ACT-CLINEMM-AA-02-C5 W3 conservation — retained legitimate ASK / NO / valid ALLOW", () => {
	it("I2 genuine ASK is retained with truthful refusal class, one published card, one distinct committed wait, zero admissions on NO", async () => {
		const toolCallId = "tc_c5_retained_ask"
		const outcome = await runManual("task-aa02c5-retained-ask", toolCallId, { commands: [I2()] }, "noButtonClicked", {
			sandboxMode: "seatbelt-experimental",
			liveAll: true,
		})
		expect(outcome.pendingOpened).toBe(true)
		expect(outcome.decisionKind).toBe("ask")
		expect(outcome.decisionSource).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(outcome.decisionReason ?? "").toContain("refusal class:")
		expect(outcome.beforeAuthorization.publishedHits).toBe(1)
		expect(outcome.beforeAuthorization.awaitingApprovalDistinct).toBe(1)
		expect(outcome.admissionsBeforeAuthorization).toBe(0)
		expect(outcome.admissionsAfterAuthorization).toBe(0)
		expect(outcome.terminalParts).toHaveLength(1)
		expect(outcome.terminalParts[0].toolCallId).toBe(toolCallId)
		expect(outcome.terminalParts[0].isError).toBe(true)
		console.log(
			`AA02C5_L5L6|RETAINED_ASK_I2|kind=${String(outcome.decisionKind)}|source=${String(outcome.decisionSource)}|published=${outcome.beforeAuthorization.publishedHits}|distinctWaits=${outcome.beforeAuthorization.awaitingApprovalDistinct}|admissionsOnNo=${outcome.admissionsAfterAuthorization}`,
		)
		expect(outcome.pendingOwnerAtEnd).toBeUndefined()
	})
})
