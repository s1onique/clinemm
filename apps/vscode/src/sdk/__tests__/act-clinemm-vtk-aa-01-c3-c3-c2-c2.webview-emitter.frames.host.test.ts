/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2 (W1) — host frame producer for the real
 * webview emitter witness. Runs the real host seam and writes exact
 * host-produced `stateJson` frames + occurrence identity joins to the
 * env-provided run directory. Skipped on the ordinary default run when no
 * run directory is provided (the paired qualification route provides one).
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import type { AgentModelEvent } from "@cline/shared"
import { validateEmitterFramesArtifact } from "@shared/aa01-c3c3c2-projection-artifact"
import { approvalRequestIdFields } from "@shared/approval-response-emission"
import type { ClineMessage } from "@shared/ExtensionMessage"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildHostSeam, finishStep, toolCallStep } from "./fixtures/aa01-c3-c3-c2-host-response-seam"

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	// The production background run_commands path consults the sandbox feature
	// flag; the C3-C3-C4 witness turns it off so the controlled supervisor is used.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))
vi.mock("@/services/telemetry", () => ({
	telemetryService: {
		captureGrpcResponseSize: () => {},
		captureTerminalExecution: () => {},
		captureTerminalUserIntervention: () => {},
	},
	TerminalUserInteractionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
}))
vi.mock("@core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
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

const REPO_ROOT = resolve(__dirname, "../../../../..")

// ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W3): bind the emitted host frames
// artifact to the exact committed source subject (SUBJECT_HEAD/TREE + clean
// tracked worktree) so the consumer rejects a stale/wrong-subject artifact
// before any assertion runs.
function testedSourceIdentity(): { head: string; tree: string; trackedClean: boolean } {
	const exec = (args: string[]): string => execFileSync("git", args, { cwd: REPO_ROOT, encoding: "utf8" }).trim()
	const porcelain = exec(["status", "--porcelain", "--untracked-files=no"])
	return {
		head: exec(["rev-parse", "HEAD"]),
		tree: exec(["rev-parse", "HEAD^{tree}"]),
		trackedClean: porcelain.length === 0,
	}
}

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
			if (!askB) throw new Error("W3 producer: E4 B ask row missing")
			expect(askB.approvalRequestId).not.toBe(ask?.approvalRequestId)

			// Settle the pending B occurrence through its own bound decision (a
			// matching NO), so the committed turn state is no longer
			// awaiting_approval anchored on B before the C4 scenario starts.
			await seam.deliverIngressRequest(
				AskResponseRequest.create({
					responseType: "noButtonClicked",
					...approvalRequestIdFields(askB.approvalRequestId),
				}),
			)
			await runB

			// ACT-CLINEMM-VTK-AA-01-C3-C3-C4 (W3): authentic background terminal
			// ingress frames through the production background composition.
			const bg = await seam.initBackground({ backgroundJoinMode: "yield" })
			const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
			const waitFor = async (predicate: () => boolean, what: string): Promise<void> => {
				for (let i = 0; i < 1000; i++) {
					if (predicate()) return
					await sleep(5)
				}
				throw new Error(`C4 W3 producer: timed out waiting for ${what}`)
			}
			const runCommandsStep =
				(toolCallId: string, input: Record<string, unknown>): (() => AgentModelEvent[]) =>
				() =>
					[
						{ type: "tool-call-delta", toolCallId, toolName: "run_commands", input: input as never },
						{ type: "finish", reason: "tool-calls" },
					] as AgentModelEvent[]

			await seam.driveSessionAutoApprovalOverride("all")
			const runtimeJ = bg.buildBackgroundRuntime([
				runCommandsStep("tc_c4_w3_J", { commands: ["echo c3c3c4-w3-j"] }),
				finishStep,
			])
			const runJ = runtimeJ.run("launch W3 J")
			await waitFor(() => bg.spawnedSupervisors.length >= 1, "J supervisor spawned")
			const jHandle = bg.spawnedSupervisors[bg.spawnedSupervisors.length - 1]!
			await waitFor(() => bg.manager.getActiveJobIds().length >= 1, "J active in manager")
			const jId = bg.manager.getActiveJobIds()[bg.manager.getActiveJobIds().length - 1]!
			await waitFor(() => bg.backgroundProjection()[jId] === "running", "J running projection")
			await runJ
			jHandle.stdout = "c3c3c4-w3-j-done\n"
			jHandle.resolveExit(0)
			await waitFor(() => bg.backgroundProjection()[jId] === "exited", "J terminal publication")

			const runtimeA = seam.buildRuntime([
				toolCallStep("tc_c4_w3_A", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			await runtimeA.run("auto A after J terminal")
			const frameB12Auto = await seam.publish("B12_A_auto_after_J_terminal")

			// Detached notify J2 started under ALL, then M is opened manually.
			const runtimeJ2 = bg.buildBackgroundRuntime([
				runCommandsStep("tc_c4_w3_J2", { commands: ["echo c3c3c4-w3-j2"], notifyOnCompletion: true }),
				finishStep,
			])
			const runJ2 = runtimeJ2.run("launch W3 J2")
			await waitFor(() => bg.spawnedSupervisors.length >= 2, "J2 supervisor spawned")
			const j2Handle = bg.spawnedSupervisors[bg.spawnedSupervisors.length - 1]!
			await waitFor(() => bg.manager.getActiveJobIds().length >= 1, "J2 active in manager")
			const j2Id = bg.manager.getActiveJobIds()[bg.manager.getActiveJobIds().length - 1]!
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j2Id), "J2 notify marker")
			await runJ2

			await seam.driveSessionAutoApprovalOverride("none")
			const mCommand = `head -20 ${seam.pkgPath}`
			const runtimeM = seam.buildRuntime([
				toolCallStep("tc_c4_w3_M", { command: mCommand, requires_approval: false }),
				finishStep,
			])
			const runM = runtimeM.run("manual M pending")
			let pendingM: { toolCallId: string; messageTs: number; approvalRequestId?: string } | undefined
			for (let guard = 0; guard < 400 && !pendingM; guard++) {
				const owner = seam.pendingApprovalOwner()
				if (owner && owner.toolCallId === "tc_c4_w3_M") pendingM = owner
				else await sleep(5)
			}
			if (!pendingM?.approvalRequestId) throw new Error("C4 W3 producer: manual M pending did not open")

			// Independent auto-granted X while lawful M is pending (ALL enabled).
			await seam.driveSessionAutoApprovalOverride("all")
			const runtimeX = seam.buildRuntime([
				toolCallStep("tc_c4_w3_X", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			await runtimeX.run("auto X while M pending")
			const frameB12WhileM = await seam.publish("B12_A_auto_while_M_pending")

			// J2 terminalizes while M is pending.
			j2Handle.stdout = "c3c3c4-w3-j2-done\n"
			j2Handle.resolveExit(0)
			await waitFor(() => bg.backgroundProjection()[j2Id] === "exited", "J2 terminal publication")
			await waitFor(() => bg.wakeDecisionRecords.some((r) => r.jobId === j2Id), "J2 terminal consumption decision")
			const frameB13Pending = await seam.publish("B13_M_pending_after_J_terminal")

			// M settles by its own bound decision; stale replay cannot resurrect it.
			await seam.deliverIngressRequest(
				AskResponseRequest.create({
					responseType: "yesButtonClicked",
					...approvalRequestIdFields(pendingM.approvalRequestId),
				}),
			)
			await runM
			const frameB13Settled = await seam.publish("B13_M_settled")
			await seam.deliverIngressRequest(
				AskResponseRequest.create({
					responseType: "yesButtonClicked",
					...approvalRequestIdFields(pendingM.approvalRequestId),
				}),
			)
			await sleep(30)
			const frameB13Stale = await seam.publish("B13_M_settled_stale_replay")

			const artifact = {
				runId: RUN_ID,
				source: testedSourceIdentity(),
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
					occurrenceM: {
						toolCallId: "tc_c4_w3_M",
						messageTs: pendingM.messageTs,
						command: mCommand,
						approvalRequestId: pendingM.approvalRequestId,
					},
				},
				frames: [
					{ label: frameE1.label, stateJson: frameE1.stateJson, sha256: sha256(frameE1.stateJson) },
					{ label: frameE3.label, stateJson: frameE3.stateJson, sha256: sha256(frameE3.stateJson) },
					{ label: frameB.label, stateJson: frameB.stateJson, sha256: sha256(frameB.stateJson) },
					{
						label: "B12_A_auto_after_J_terminal",
						stateJson: frameB12Auto.stateJson,
						sha256: sha256(frameB12Auto.stateJson),
					},
					{
						label: "B12_A_auto_while_M_pending",
						stateJson: frameB12WhileM.stateJson,
						sha256: sha256(frameB12WhileM.stateJson),
					},
					{
						label: "B13_M_pending_after_J_terminal",
						stateJson: frameB13Pending.stateJson,
						sha256: sha256(frameB13Pending.stateJson),
					},
					{ label: "B13_M_settled", stateJson: frameB13Settled.stateJson, sha256: sha256(frameB13Settled.stateJson) },
					{
						label: "B13_M_settled_stale_replay",
						stateJson: frameB13Stale.stateJson,
						sha256: sha256(frameB13Stale.stateJson),
					},
				],
			}
			// Self-validate the producer output through the SAME shared contract the
			// consumer + paired runner read, so a malformed/partial frame or a broken
			// occurrence join can never be written as a "qualified" artifact.
			validateEmitterFramesArtifact(artifact, { runId: RUN_ID!, source: artifact.source })
			mkdirSync(RUN_DIR!, { recursive: true })
			writeFileSync(join(RUN_DIR!, "c2-w1-frames.json"), JSON.stringify(artifact, null, 2), "utf8")
			// leave the pending run unresolved; cleanup removes the temp workspace
			void run
			void runB
			await bg.dispose()
		} finally {
			seam.cleanup()
		}
	})
})
