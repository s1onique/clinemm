// ACT-CLINEMM-E8-LEGACY-WRITER-RETIREMENT-01 (CTIWR01)
//
// =============================================================================
// PERMANENT REGRESSION WITNESS for the WR-018 retirement
// =============================================================================
//
// WHAT WR-018 WAS
//
//   `SdkController.clearTask()` wrote the SAME `idle` phase TWICE for ONE
//   lifecycle event:
//
//     (1) SdkController.ts  tagged write
//         turnStateTracker.setWithWriter("idle", undefined,
//             this.writerIdentity("controller-clear-task"))
//         -> WR-017, the CANONICAL transition request
//
//     (2) SdkController.ts  legacy untagged alias          <- WR-018
//         turnStateTracker.set("idle")
//         -> `set()` is a legacy alias for
//            setWithWriter(phase, anchorTs, { writerId: "unknown-legacy-writer" })
//
//   WR-018 was not merely redundant work. `set()` REPLACES the committed
//   identity in the same mutation as the phase (see TurnStateTracker.set), so
//   the duplicate DEMOTED the canonical provenance to the
//   `unknown-legacy-writer` sentinel and ERASED the committed epoch. Writer
//   provenance is consumed by real control decisions (the cancellation vs.
//   background-completion hold distinction reads `currentWriterId`), so the
//   erasure destroyed information a consumer legitimately reads.
//
// WHY THIS FILE HAS TWO OBSERVATION BOUNDARIES
//
//   The original qualification probe composed clearTask() against
//   dependency-injected collaborators and froze the assertion
//
//     await controller.clearTask()
//     expect(tracker.currentWriterId).toBe("controller-clear-task")
//
//   That assertion is NOT a valid invariant for the whole normal production
//   lifecycle. `clearTask()` delegates teardown to
//   `SdkTaskControlCoordinator.clearTask()` -> `clearTaskForOperation()`, whose
//   FINAL act is `options.resetMessageTranslator()`, wired in production to
//   `SdkController.resetMessageTranslatorAndFence()`. That method bumps the
//   conversation epoch and RE-SEEDS the tracker with the
//   `controller-epoch-transition-reseed` writer (WR-024). The reseed is
//   load-bearing: it is what stops a stale epoch-E `streaming` from surviving
//   into epoch E+1 alongside the canonical `idle` runtime/shadow state.
//
//   So this witness observes BOTH boundaries:
//
//     BOUNDARY A  entry to the DELEGATED teardown (SdkController -> coordinator)
//                 writer MUST be `controller-clear-task`, epoch MUST be the
//                 PRIOR epoch, commit count MUST be exactly 1.
//                 Pre-retirement this boundary saw `unknown-legacy-writer`,
//                 `undefined` epoch and 2 commits — that is the RED.
//
//     BOUNDARY B  normal completed teardown, BEFORE postStateToWebview()
//                 writer MUST be `controller-epoch-transition-reseed`, epoch
//                 MUST be the NEWLY BUMPED epoch. WR-024 MUST survive.
//
//   The normal-path commit sequences are:
//
//     BEFORE retirement:  tagged idle -> untagged idle -> epoch reseed   3 commits
//     AFTER  retirement:  tagged idle -> epoch reseed                    2 commits
//
// HONEST CLASSIFICATION
//
//   EXECUTED PRODUCTION METHODS, DI'd COLLABORATORS. This file executes the
//   REAL `SdkController.prototype.clearTask` and the REAL
//   `SdkController.prototype.resetMessageTranslatorAndFence` (the latter
//   through the coordinator's production callback wiring), against the REAL
//   `SdkTaskControlCoordinator`, `TurnStateTracker`, `MessageTranslatorState`
//   and `MessageIdMinter`. The collaborators (session lifecycle, interactions,
//   messages, publication) are dependency-injected stubs: this is the
//   controller's own teardown composition, NOT the full extension host.
//   That is exactly the seam the duplicate lives in.
//
// DO NOT "fix" a failure here by removing the epoch reseed. WR-024 is
// load-bearing; CTIWR01-F is the structural guard against precisely that
// shortcut.

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import type { TurnPhase } from "@shared/ExtensionMessage"
import type { TurnStateWriterId } from "@shared/turn-state-writer-provenance"
import { describe, expect, it } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { Controller as SdkController } from "../SdkController"
import { SdkTaskControlCoordinator } from "../sdk-task-control-coordinator"
import { TaskOperationFence } from "../task-operation-fence"
import { TurnStateTracker } from "../turn-state-tracker"

const SDK_CONTROLLER_PATH = resolve(__dirname, "../SdkController.ts")

const WRITER_CLEAR_TASK: TurnStateWriterId = "controller-clear-task"
const WRITER_EPOCH_RESEED: TurnStateWriterId = "controller-epoch-transition-reseed"
/** The `set()` alias stamps this sentinel: TurnStateTracker.set(). */
const LEGACY_UNTAGGED_WRITER = "unknown-legacy-writer"

/** The epoch the clear happens INSIDE: a live conversation epoch with real provenance. */
const PRIOR_EPOCH = 2
const PRIOR_TASK_ID = "task-ctiwr01"

interface CommitRecord {
	phase: TurnPhase
	writerId: string
	epoch: number | undefined
}

interface TrackerSnapshot extends CommitRecord {
	/** Number of tracker commits observed so far (NOT webview publications). */
	commitCount: number
}

interface Composition {
	tracker: TurnStateTracker
	minter: MessageIdMinter
	/** Every tracker commit in the clearTask lifecycle, in commit order. */
	commits: CommitRecord[]
	/** BOUNDARY A: tracker state at entry to the delegated teardown. */
	delegationEntry: TrackerSnapshot[]
	/** BOUNDARY B: tracker state after teardown returned, before publication. */
	postTeardown: TrackerSnapshot[]
	/** Tracker commit count observed at each webview publication. */
	posts: number[]
	runClearTask: () => Promise<void>
}

/**
 * Build the controller's own teardown composition.
 *
 * The two REAL production methods under test are reached exactly as production
 * reaches them:
 *
 *   SdkController.prototype.clearTask
 *     -> this.taskControl.clearTask()
 *     -> SdkTaskControlCoordinator.clearTask()
 *     -> clearTaskForOperation()
 *     -> options.resetMessageTranslator()
 *     -> SdkController.prototype.resetMessageTranslatorAndFence   (SdkController.ts wiring)
 */
function createComposition(): Composition {
	const minter = new MessageIdMinter()
	const messageTranslatorState = new MessageTranslatorState(minter)
	const tracker = new TurnStateTracker(minter)

	// PRIOR EPOCH: the clear happens inside a live conversation epoch, so the
	// tagged write and the epoch it stamps carry MEANINGFUL provenance that a
	// duplicate untagged write would destroy.
	minter.bumpEpoch()
	minter.bumpEpoch()
	tracker.setWithWriter("streaming", undefined, {
		writerId: "controller-ask-response",
		taskId: PRIOR_TASK_ID,
		epoch: minter.epoch,
	})

	const commits: CommitRecord[] = []
	tracker.subscribe((phase, _anchorTs, epoch) => {
		// `currentWriterId` is committed in the SAME mutation as the phase and
		// epoch, so this records the committed identity of THIS commit.
		commits.push({ phase, writerId: tracker.currentWriterId, epoch })
	})

	const snapshot = (): TrackerSnapshot => ({
		phase: tracker.currentPhase,
		writerId: tracker.currentWriterId,
		epoch: tracker.currentEpoch,
		commitCount: commits.length,
	})

	const posts: number[] = []

	// Hand-built `this` for the REAL SdkController methods. This is the
	// documented plain-object-harness composition (see the defensive optional
	// calls in clearTask / resetMessageTranslatorAndFence, which exist exactly
	// so these methods stay executable outside the constructor).
	const controller: Record<string, unknown> = {
		turnStateTracker: tracker,
		messageTranslatorState,
		// No active session and no task: `clearTask` then touches only the
		// lifecycle seams under test, not task-scoped observation state.
		sessions: { getActiveSession: () => undefined },
		sessionAutoApproval: { clearActiveOverride: () => {} },
		publishedTaskState: { invalidate: () => {} },
		cloud: { cancelPendingStart: () => {} },
		// Production shape (SdkController.writerIdentity): epoch comes from the
		// conversation minter.
		writerIdentity: (writerId: TurnStateWriterId) => ({
			writerId,
			taskId: undefined,
			epoch: messageTranslatorState.getMinter().epoch,
		}),
	}
	controller.postStateToWebview = async () => {
		// Record how many tracker commits were visible AT publication time.
		posts.push(commits.length)
	}

	const coordinator = new SdkTaskControlCoordinator({
		sessions: { endActiveSession: async () => {} } as never,
		interactions: { clearPending: () => {} } as never,
		messages: { cancelPendingSave: () => {} } as never,
		taskHistory: {} as never,
		taskOperationFence: new TaskOperationFence(),
		getTask: () => undefined,
		setTask: () => {},
		onAskResponse: async () => {},
		// PRODUCTION WIRING FIDELITY (SdkController.ts): the task-control
		// resolver injects `resetMessageTranslatorAndFence`, so the epoch
		// reseed (WR-024) runs inside the normal clearTask lifecycle.
		resetMessageTranslator: () =>
			(SdkController.prototype.resetMessageTranslatorAndFence as unknown as () => void).call(controller as never),
		postStateToWebview: async () => {
			await (controller.postStateToWebview as () => Promise<void>)()
		},
		rebuilds: { runTaskTransition: (fn: () => Promise<void>) => fn() } as never,
		clearTaskSettings: async () => {},
		setTurnPhase: () => {},
	})

	const delegationEntry: TrackerSnapshot[] = []
	const postTeardown: TrackerSnapshot[] = []

	// The controller's delegation seam. `clearTask` calls
	// `this.taskControl.clearTask()`; wrapping it lets the witness observe
	// BOUNDARY A (entry to delegated teardown) and BOUNDARY B (teardown
	// returned, before publication) without altering either side.
	controller.taskControl = {
		clearTask: async () => {
			delegationEntry.push(snapshot())
			await coordinator.clearTask()
			postTeardown.push(snapshot())
		},
	}

	const runClearTask = async () => {
		await (SdkController.prototype.clearTask as unknown as () => Promise<void>).call(controller as never)
	}

	return { tracker, minter, commits, delegationEntry, postTeardown, posts, runClearTask }
}

/** Extract a method body by walking the parameter list and brace depth. */
function extractMethodBody(source: string, header: string): string {
	const idx = source.indexOf(header)
	if (idx < 0) {
		throw new Error(`method header not found: ${header}`)
	}
	const parenStart = source.indexOf("(", idx)
	if (parenStart < 0) {
		throw new Error(`opening paren not found for: ${header}`)
	}
	let parenDepth = 0
	let braceStart = -1
	for (let i = parenStart; i < source.length; i++) {
		const ch = source[i]
		if (ch === "(") parenDepth++
		else if (ch === ")") {
			parenDepth--
			if (parenDepth === 0) {
				const bodyBrace = source.indexOf("{", i)
				if (bodyBrace < 0) {
					throw new Error(`opening brace not found for: ${header}`)
				}
				braceStart = bodyBrace
				break
			}
		}
	}
	if (braceStart < 0) {
		throw new Error(`opening brace not found for: ${header}`)
	}
	let depth = 0
	for (let i = braceStart; i < source.length; i++) {
		const ch = source[i]
		if (ch === "{") depth++
		else if (ch === "}") {
			depth--
			if (depth === 0) {
				return source.slice(braceStart, i + 1)
			}
		}
	}
	throw new Error(`matching closing brace not found for: ${header}`)
}

describe("ACT-CLINEMM-E8-LEGACY-WRITER-RETIREMENT-01 / WR-018 retirement witness", () => {
	// -------------------------------------------------------------------------
	// BOUNDARY A — the controller's own lifecycle transition, observed at the
	// moment it DELEGATES teardown. This is the boundary the retired duplicate
	// corrupted: WR-018 ran between the canonical tagged write and the
	// delegation, so the delegated teardown saw the `unknown-legacy-writer`
	// sentinel and an ERASED epoch.
	// -------------------------------------------------------------------------
	it("CTIWR01-A: the delegated teardown is entered with the canonical tagged idle commit and exactly one commit", async () => {
		const c = createComposition()
		await c.runClearTask()

		expect(c.delegationEntry).toHaveLength(1)
		expect(c.delegationEntry[0]).toEqual({
			phase: "idle",
			writerId: WRITER_CLEAR_TASK,
			epoch: PRIOR_EPOCH,
			commitCount: 1,
		})
	})

	// -------------------------------------------------------------------------
	// The duplicate itself: an untagged `set()` commit anywhere in the clearTask
	// lifecycle demotes the committed provenance to the legacy sentinel.
	// -------------------------------------------------------------------------
	it("CTIWR01-B: no untagged legacy commit survives the clearTask lifecycle", async () => {
		const c = createComposition()
		await c.runClearTask()

		expect(c.commits.map((commit) => commit.writerId)).not.toContain(LEGACY_UNTAGGED_WRITER)
	})

	it("CTIWR01-C: the normal-path sequence is tagged idle -> epoch reseed (TWO commits, was THREE)", async () => {
		const c = createComposition()
		await c.runClearTask()

		expect(c.commits).toEqual([
			{ phase: "idle", writerId: WRITER_CLEAR_TASK, epoch: PRIOR_EPOCH },
			{ phase: "idle", writerId: WRITER_EPOCH_RESEED, epoch: PRIOR_EPOCH + 1 },
		])
	})

	// -------------------------------------------------------------------------
	// BOUNDARY B — the load-bearing successor transition MUST survive. The epoch
	// reseed (WR-024) is what prevents a stale epoch-E `streaming` from
	// surviving into epoch E+1; the duplicate was retired to stop it
	// DESTROYING that, never to stop it happening.
	// -------------------------------------------------------------------------
	it("CTIWR01-D: the epoch reseed is preserved, bumps the epoch and precedes publication", async () => {
		const c = createComposition()
		await c.runClearTask()

		expect(c.postTeardown).toHaveLength(1)
		expect(c.postTeardown[0]).toEqual({
			phase: "idle",
			writerId: WRITER_EPOCH_RESEED,
			epoch: PRIOR_EPOCH + 1,
			commitCount: 2,
		})
		// The tracker commit and the conversation epoch agree after the reseed.
		expect(c.minter.epoch).toBe(PRIOR_EPOCH + 1)
		expect(c.tracker.currentPhase).toBe("idle")
		expect(c.tracker.currentWriterId).toBe(WRITER_EPOCH_RESEED)
		expect(c.tracker.currentEpoch).toBe(PRIOR_EPOCH + 1)
	})

	// -------------------------------------------------------------------------
	// HONEST OBSERVABILITY: tracker commits are NOT webview publications. The
	// publisher runs ONCE and observes the post-reseed tracker, so the retired
	// duplicate never bought the webview anything.
	// -------------------------------------------------------------------------
	it("CTIWR01-E: two tracker commits produce exactly one webview publication, observing the reseed", async () => {
		const c = createComposition()
		await c.runClearTask()

		expect(c.commits).toHaveLength(2)
		expect(c.posts).toHaveLength(1)
		expect(c.posts[0]).toBe(2)
	})

	// -------------------------------------------------------------------------
	// STRUCTURAL GUARD — do NOT remove the epoch reseed to make a writer
	// assertion pass, and do NOT reintroduce the untagged alias.
	// -------------------------------------------------------------------------
	it("CTIWR01-F: clearTask declares exactly one tagged idle write, and resetMessageTranslatorAndFence still reseeds", () => {
		const source = readFileSync(SDK_CONTROLLER_PATH, "utf8")

		const clearTaskBody = extractMethodBody(source, "async clearTask(): Promise<void> {")
		// Exactly ONE tracker write in the whole lifecycle transition.
		const idleWrites = clearTaskBody.match(/turnStateTracker\.(?:set|setWithWriter)\(/g) ?? []
		expect(idleWrites).toHaveLength(1)
		// ... and it is the TAGGED one.
		expect(clearTaskBody).toMatch(
			/turnStateTracker\.setWithWriter\(\s*"idle"\s*,\s*undefined\s*,\s*this\.writerIdentity\(\s*"controller-clear-task"\s*\)\s*,?\s*\)/,
		)
		// The legacy untagged alias MUST NOT come back.
		expect(clearTaskBody).not.toMatch(/turnStateTracker\.set\(\s*"idle"\s*\)/)

		// WR-024 is load-bearing: the epoch transition must still bump the epoch
		// AND reseed the tracker with the dedicated writer identity.
		const fenceBody = extractMethodBody(source, 'resetMessageTranslatorAndFence(requestedPhase: TurnPhase = "idle"): void {')
		expect(fenceBody).toMatch(/getMinter\(\)\.bumpEpoch\(\)/)
		expect(fenceBody).toMatch(
			/turnStateTracker\.setWithWriter\(\s*requestedPhase\s*,\s*undefined\s*,\s*this\.writerIdentity\(\s*"controller-epoch-transition-reseed"\s*\)\s*,?\s*\)/,
		)
	})
})
