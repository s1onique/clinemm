/**
 * ACT-CLINEMM-AA-02-C3-C4-C1 — W2 real composed lifecycle correspondence.
 *
 * Drives the SAME established production chain as C3-C1 / C3-C2-C1:
 *   real tool normalization / host authorization + policy evaluation ->
 *   SdkInteractionCoordinator -> runtime admission revalidation ->
 *   safely intercepted counted executor.
 *
 * No shell is spawned; the executor is the intercepted counter. EVIDENCE CLASS:
 * REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { CommandExecutionPlan } from "@cline/core"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import {
	composeAndObserve,
	createDisposableRepo,
	type DisposableRepo,
	LIVE_ALL,
	runManual,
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
	})) {
		const p = join(repoRoot, rel)
		mkdirSync(join(p, ".."), { recursive: true })
		writeFileSync(p, content, "utf8")
	}
})

afterAll(() => repo.dispose())

/** I2 — single shell-sum-bundle member that redirects stderr (2>&1). */
const I2 = () => `cd ${repoRoot}/.factory/evidence/ACT-CLINEMM-DHP-01 && shasum -a 256 -c SHA256SUMS 2>&1 | tail -15`
/** I1 aggregate — the I2-style redirect member plus a two-command cwd chain. */
const I1 = () => [I2(), `cd ${repoRoot} && ls .factory/evidence/ ; ls .factory/acts/`]

const SEATBELT = { sandboxMode: "seatbelt-experimental" as const, liveAll: true }

describe("ACT-CLINEMM-AA-02-C3-C4-C1 W2 — I1/I2 composed lifecycle on the real seam", () => {
	for (const [id, commands] of [
		["I2", [I2()]],
		["I1", I1()],
	] as const) {
		it(`L1/L2/L3 ${id}: genuine ASK with refusal-class reason, one published card, one distinct committed wait, zero admissions on NO`, async () => {
			const toolCallId = `tc_c3c4c1_${id.toLowerCase()}`
			const outcome = await runManual(
				`task-aa02c3c4c1-${id.toLowerCase()}`,
				toolCallId,
				{ commands: [...commands] },
				"noButtonClicked",
				SEATBELT,
			)

			// Genuine ASK under the live bound task ALL grant (opaque-indeterminate).
			expect(outcome.pendingOpened).toBe(true)
			expect(outcome.decisionKind).toBe("ask")
			expect(outcome.decisionSource).toBe("host_mode_all_opaque_authority_indeterminate")

			// Truthful refusal attribution surfaced on the reason.
			expect(outcome.decisionReason ?? "").toContain("refusal class:")

			// One distinct approval card publication + one distinct committed wait (raw writes recorded).
			expect(outcome.beforeAuthorization.publishedHits).toBe(1)
			expect(outcome.beforeAuthorization.awaitingApprovalDistinct).toBe(1)
			expect(outcome.beforeAuthorization.awaitingApprovalCommits).toBeGreaterThanOrEqual(1)

			// L1/L2: zero executor admissions before operator authorization.
			expect(outcome.admissionsBeforeAuthorization).toBe(0)

			// L3: MANUAL NO -> zero admissions, error-flagged terminal, no false admitted terminal.
			expect(outcome.admissionsAfterAuthorization).toBe(0)
			expect(outcome.terminalParts).toHaveLength(1)
			expect(outcome.terminalParts[0].toolCallId).toBe(toolCallId)
			expect(outcome.terminalParts[0].isError).toBe(true)
			expect(outcome.pendingOwnerAtEnd).toBeUndefined()
		})
	}
})

describe("ACT-CLINEMM-AA-02-C3-C4-C1 W2 — L4/L7 authorized positive control + diagnostic non-interference", () => {
	it("L4: independently authorized promotable command -> no publication/wait, 1 admission, 1 correlated terminal, mandatory containment attached", async () => {
		const toolCallId = "tc_c3c4c1_l4"
		const { observed, status } = await composeAndObserve(
			"task-aa02c3c4c1-l4",
			toolCallId,
			{ commands: [`cat ${join(repoRoot, "package.json")}`] },
			LIVE_ALL,
			undefined,
			{ sandboxMode: "seatbelt-experimental" },
		)
		expect(status).toBe("completed")
		expect(observed.decision).toMatchObject({ toolCallId, approved: true, kind: "allow" })
		expect(observed.branchHits).toBe(0)
		expect(observed.publishedHits).toBe(0)
		expect(observed.awaitingApprovalCommits).toBe(0)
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
	})

	it("L7: the diagnostic reason clause does not change policy/admission outcome and the genuine approval remains visible", async () => {
		const toolCallId = "tc_c3c4c1_l7"
		const outcome = await runManual("task-aa02c3c4c1-l7", toolCallId, { commands: I1() }, "noButtonClicked", SEATBELT)
		// The genuine outstanding approval was published and visible before any answer.
		expect(outcome.beforeAuthorization.publishedHits).toBe(1)
		expect(outcome.pendingOpened).toBe(true)
		// Reason transport did not promote the decision or admit the executor.
		expect(outcome.decisionKind).toBe("ask")
		expect(outcome.decisionSource).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(outcome.admissionsBeforeAuthorization).toBe(0)
		expect(outcome.admissionsAfterAuthorization).toBe(0)
	})
})
