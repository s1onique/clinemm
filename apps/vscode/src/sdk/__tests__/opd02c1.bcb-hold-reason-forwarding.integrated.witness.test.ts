/**
 * ACT-CLINEMM-OPD-02-C1 — INTEGRATED BCB HOLD-REASON FORWARDING WITNESS
 * (versioned qualification successor; OWN route `vitest.config.opd02c1.ts`;
 * EXCLUDED from the base stream and from the frozen OPD-02 24/24 route).
 *
 * WHY THIS EXISTS. The frozen OPD-02 matrix (family F3b) proves EACH canonical
 * hold reason reaches the Elm diagnosis, but it commits through the tracker's
 * `setWithWriter` helper directly. That is the TRACKER boundary, not the
 * COORDINATOR boundary: it never shows that `SdkSessionEventCoordinator`'s own
 * BCB-hold publication CARRIES its `c10HoldReason` into `setTurnPhase`. That
 * forwarding existed only as source text after the CTX integration rebase, so
 * it was not causally load-bearing evidence.
 *
 * WHAT THIS WITNESS DRIVES (all REAL production code):
 *   - the REAL `SdkSessionEventCoordinator` BCB-hold publication path,
 *   - the REAL `TurnStateTracker.setWithWriter` atomic commit seam,
 *   - the REAL compiled-Elm resolver `resolvePauseCauseForWriter`
 *     (compiled `apps/vscode/elm/pause-authority/vendor/pause-authority.js`),
 *   - the REAL `MessageTranslatorState` / `MessageIdMinter`.
 *
 * The `setTurnPhase` bridge below MIRRORS the production `SdkController`
 * wiring (writer identity carries `interruptionOccurrence` and `holdReason`).
 *
 * THE DISCRIMINATOR. Two DISTINCT canonical hold reasons are produced by the
 * coordinator ITSELF from two distinct hold-conjunct inputs (`held_obligation`
 * vs `owner_still_running`); both commit `resumable` through the SAME writer
 * with the SAME code path. If the coordinator did not forward `c10HoldReason`,
 * BOTH would degrade to the absent-hold-reason `unrecognized` diagnosis — so
 * the assertion on the two distinct typed diagnoses is CAUSALLY load-bearing.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for the coordinator, the tracker and
 * the compiled kernel; the hold-conjunct providers are test-supplied producers.
 * NOT LIVE.
 */
import type { TurnState } from "@shared/ExtensionMessage"
import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { resolvePauseCauseForWriter } from "../turn-abort-origin"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

const SESSION_ID = "1798900000000_opd02c1bcb"
const TASK_ID = "conv_opd02c1_bcb_task"
const BCB_WRITER = "session-event-bcb-hold-resumable"

/** The narrow shape the coordinator accepts (declared locally: no SDK import). */
type CoordinatorSessionEvent = Parameters<SdkSessionEventCoordinator["handleSessionEvent"]>[0]

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoordinatorSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as unknown as CoordinatorSessionEvent

interface ForwardedWrite {
	readonly phase: string
	readonly writerId: string | undefined
	readonly holdReason: string | undefined
}

interface HoldProviders {
	readonly unconsumedCount: number
	readonly unconsumedJobIds: readonly string[]
	readonly ownerStillRunning: boolean
}

/**
 * Drive ONE real BCB-hold publication from the coordinator with the supplied
 * hold-conjunct providers, and return the RAW observed state at the commit
 * boundary plus the RAW arguments the coordinator forwarded.
 */
async function driveBcbHold(providers: HoldProviders): Promise<{
	readonly forwarded: ForwardedWrite
	readonly committed: TurnState
	readonly committedPhase: string
	readonly committedWriter: string
}> {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter, (writerId, expectedOccurrence, holdReason) =>
		resolvePauseCauseForWriter(writerId, SESSION_ID, expectedOccurrence, holdReason),
	)
	const translatorState = new MessageTranslatorState(minter)
	const forwarded: ForwardedWrite[] = []
	let running = false

	// PRODUCTION-MIRRORING bridge: `SdkController.writerIdentity(...)` carries
	// BOTH the accepted interruption occurrence AND the canonical hold token.
	const setTurnPhase = ((
		phase: string,
		anchorTs: number | undefined,
		writerId: string | undefined,
		interruptionOccurrence: string | undefined,
		holdReason: string | undefined,
	) => {
		forwarded.push({ phase, writerId, holdReason })
		tracker.setWithWriter(phase as never, anchorTs, {
			writerId: (writerId ?? "unknown-legacy-writer") as never,
			taskId: SESSION_ID,
			epoch: minter.epoch,
			...(interruptionOccurrence !== undefined ? { interruptionOccurrence } : {}),
			...(holdReason !== undefined ? { holdReason } : {}),
		})
	}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: running,
			}),
			setRunning: (next: boolean) => {
				running = next
			},
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase,
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "opd02c1-bcb-injected" }),
		flushElmAuthorityForSession: async () => {},
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => 0,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		hasRunningBackgroundJobForOwner: () => providers.ownerStillRunning,
		getUnconsumedOwnedTerminalResultCount: () => providers.unconsumedCount,
		getUnconsumedOwnedTerminalJobIds: () => providers.unconsumedJobIds,
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		liveTools: () => ["run_commands", "command_status"],
	} as unknown as SdkSessionEventCoordinatorOptions)

	// The production pre-state for a completion attempt that will be HELD.
	// This is the INCUMBENT harness turn shape (the completion tool was
	// declared and its terminal response was committed): that is the branch
	// whose C10 completion-commit barrier owns the BCB-hold publication.
	tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" as never })
	translatorState.setAttemptCompletionSeen()
	translatorState.setTerminalResponseCommittedThisTurn()
	await coordinator.handleSessionEvent(
		agentEvent(SESSION_ID, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
	)

	const bcbWrites = forwarded.filter((w) => w.writerId === BCB_WRITER)
	expect(bcbWrites.length).toBe(1)
	return {
		forwarded: bcbWrites[0]!,
		committed: tracker.get(),
		committedPhase: tracker.currentPhase,
		committedWriter: tracker.currentWriterId,
	}
}

/** The typed holdReason the compiled Elm diagnosis carries (or a named marker). */
function diagnosisHoldReason(state: TurnState): string {
	const diagnosis = state.pauseReason?.diagnosis
	return diagnosis?.kind === "caused" ? (diagnosis.holdReason ?? "<absent>") : `<${diagnosis?.kind ?? "none"}>`
}

describe("ACT-CLINEMM-OPD-02-C1 — the coordinator's c10HoldReason forwarding is causally load-bearing", () => {
	it("C1-BCB-1: the coordinator's OWN BCB hold publishes `resumable` through the BCB writer and forwards its canonical hold reason", async () => {
		const observed = await driveBcbHold({
			unconsumedCount: 2,
			unconsumedJobIds: ["cmd_opd02c1_a", "cmd_opd02c1_b"],
			ownerStillRunning: false,
		})
		// The coordinator published the truthful non-running phase.
		expect(`${observed.committedPhase}`).toBe("resumable")
		expect(`${observed.committedWriter}`).toBe(BCB_WRITER)
		// The FORWARDED argument IS the canonical held-obligation token.
		expect(`forwarded:${observed.forwarded.holdReason}`).toBe("forwarded:held_obligation")
		// ... and the committed typed diagnosis CARRIES it (no collapse).
		expect(`diagnosisHold:${diagnosisHoldReason(observed.committed)}`).toBe("diagnosisHold:held_obligation")
	})

	it("C1-BCB-2: a DIFFERENT hold conjunct yields a DIFFERENT canonical hold reason on the SAME route", async () => {
		const observed = await driveBcbHold({
			unconsumedCount: 0,
			unconsumedJobIds: [],
			ownerStillRunning: true,
		})
		expect(`${observed.committedPhase}`).toBe("resumable")
		expect(`${observed.forwarded.holdReason}`).toBe("owner_still_running")
		expect(`diagnosisHold:${diagnosisHoldReason(observed.committed)}`).toBe("diagnosisHold:owner_still_running")
	})

	it("C1-BCB-3: the two coordinator-produced hold reasons are DISTINCT (forwarding, not a constant)", async () => {
		const heldObligation = await driveBcbHold({
			unconsumedCount: 1,
			unconsumedJobIds: ["cmd_opd02c1_c"],
			ownerStillRunning: false,
		})
		const ownerRunning = await driveBcbHold({
			unconsumedCount: 0,
			unconsumedJobIds: [],
			ownerStillRunning: true,
		})
		const a = diagnosisHoldReason(heldObligation.committed)
		const b = diagnosisHoldReason(ownerRunning.committed)
		expect(a).not.toBe(b)
		expect(`${a}|${b}`).toBe("held_obligation|owner_still_running")
	})

	it("C1-BCB-4: the compiled Elm kernel bridge is the actually loaded classification authority", async () => {
		const els = await import("../pause-authority-elm")
		expect(typeof els.classifyPauseAuthority).toBe("function")
		expect(typeof els.decodePauseAuthorityOutbound).toBe("function")
	})

	it("C1-ART-1: the ACTUALLY LOADED modules are the compiled artifacts, not the source stub", async () => {
		const { createHash } = await import("node:crypto")
		const { readFileSync } = await import("node:fs")

		// (a) The compiled Elm kernel bundle this witness's classifier runs on.
		//     Resolved the SAME way `pause-authority-elm.ts` resolves it
		//     (`../../elm/pause-authority/vendor/pause-authority.js` from
		//     `src/sdk/`), read here relative to this test file's own location.
		const vendorUrl = new URL("../../../elm/pause-authority/vendor/pause-authority.js", import.meta.url)
		const vendorSha = createHash("sha256").update(readFileSync(vendorUrl)).digest("hex")
		expect(`vendor:${vendorSha}`).toBe("vendor:1bbaef3968746c731a5a6c5c5cb71ea207949d705696b6c194e0e95adc2d0fd1")

		// (b) `@cline/core` on THIS route must be the COMPILED dist artifact.
		//     `ClineCore` is a dist-only export (the source stub does not
		//     provide it), so its presence proves the stub was NOT substituted.
		const core = (await import("@cline/core")) as unknown as Record<string, unknown>
		expect(`core.ClineCore:${typeof core.ClineCore}`).toBe("core.ClineCore:function")
		expect(`core._resetSdkAbortCauseRetention:${typeof core._resetSdkAbortCauseRetention}`).toBe(
			"core._resetSdkAbortCauseRetention:function",
		)
	})
})
