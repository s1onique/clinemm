/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2 (W1) — host frame producer for the real
 * webview emitter witness. Runs the real host seam and writes exact
 * host-produced `stateJson` frames + occurrence identity joins to the
 * env-provided run directory. Skipped on the ordinary default run when no
 * run directory is provided (the paired qualification route provides one).
 */
import { createHash } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { ClineMessage } from "@shared/ExtensionMessage"
import { describe, expect, it, vi } from "vitest"
import { buildHostSeam, finishStep, toolCallStep } from "./fixtures/aa01-c3-c3-c2-host-response-seam"

vi.mock("@/services/telemetry", () => ({
	telemetryService: { captureGrpcResponseSize: () => {} },
}))
vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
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

const RUN_DIR = process.env.AA01_C2_FRAMES_DIR
const RUN_ID = process.env.AA01_C2_RUN_ID
const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex")

describe.skipIf(!RUN_DIR || !RUN_ID)("C2 W1 host frame producer", () => {
	it("produces exact host frames for E1 and E3 with occurrence identity joins", async () => {
		const seam = await buildHostSeam("task-c2-w1-producer")
		try {
			seam.setNextPostLabel("E1_A_pending")
			const before = seam.frames.length
			const runtime = seam.buildRuntime([
				toolCallStep("tc_c2_w1_A", { command: `cat ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			const run = runtime.run("pending E1 A").catch(() => undefined)
			await seam.waitForFrames(before + 1)
			const frameE1 = seam.frames[seam.frames.length - 1]!
			expect(frameE1.label).toBe("E1_A_pending")
			expect(frameE1.turnPhase).toBe("awaiting_approval")
			const state = JSON.parse(frameE1.stateJson) as { clineMessages?: ClineMessage[] }
			const ask = (state.clineMessages ?? []).find((m) => m.type === "ask" && m.ask === "command")
			expect(ask?.approvalRequestId).toBeTruthy()

			const frameE3 = await seam.appendUnrelatedTrailingRow("unrelated trailing status", "E3_A_pending_trailing")
			expect(frameE3.turnPhase).toBe("awaiting_approval")
			const stateE3 = JSON.parse(frameE3.stateJson) as { clineMessages?: ClineMessage[] }
			const last = (stateE3.clineMessages ?? []).at(-1)
			expect(last?.type).toBe("say")
			expect(last?.approvalRequestId).toBeUndefined()
			expect(last?.ts).not.toBe(ask?.ts)

			// occurrence A is torn down, then a fresh occurrence B opens its own
			// pending (for the delayed-emission / newer-pending E4 witness)
			seam.coordinator.clearPending("Task switched")
			await run
			seam.setNextPostLabel("E4_B_pending")
			const beforeB = seam.frames.length
			const runtimeB = seam.buildRuntime([
				toolCallStep("tc_c2_w1_B", { command: `head -5 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			const runB = runtimeB.run("pending E4 B").catch(() => undefined)
			await seam.waitForFrames(beforeB + 1)
			const frameB = seam.frames[seam.frames.length - 1]!
			expect(frameB.label).toBe("E4_B_pending")
			expect(frameB.turnPhase).toBe("awaiting_approval")
			const stateB = JSON.parse(frameB.stateJson) as { clineMessages?: ClineMessage[] }
			const askB = (stateB.clineMessages ?? []).find(
				(m) => m.type === "ask" && m.ask === "command" && m.text === `head -5 ${seam.pkgPath}`,
			)
			expect(askB?.approvalRequestId).toBeTruthy()
			expect(askB?.approvalRequestId).not.toBe(ask?.approvalRequestId)

			const artifact = {
				runId: RUN_ID,
				identities: {
					sessionId: "task-c2-w1-producer",
					occurrenceA: {
						toolCallId: "tc_c2_w1_A",
						messageTs: ask?.ts,
						command: `cat ${seam.pkgPath}`,
						approvalRequestId: ask?.approvalRequestId,
					},
					occurrenceB: {
						toolCallId: "tc_c2_w1_B",
						messageTs: askB?.ts,
						command: `head -5 ${seam.pkgPath}`,
						approvalRequestId: askB?.approvalRequestId,
					},
				},
				frames: [
					{ label: frameE1.label, stateJson: frameE1.stateJson, sha256: sha256(frameE1.stateJson) },
					{ label: frameE3.label, stateJson: frameE3.stateJson, sha256: sha256(frameE3.stateJson) },
					{ label: frameB.label, stateJson: frameB.stateJson, sha256: sha256(frameB.stateJson) },
				],
			}
			mkdirSync(RUN_DIR!, { recursive: true })
			writeFileSync(join(RUN_DIR!, "c2-w1-frames.json"), JSON.stringify(artifact, null, 2), "utf8")
			// leave the pending run unresolved; cleanup removes the temp workspace
			void run
			void runB
		} finally {
			seam.cleanup()
		}
	})
})
