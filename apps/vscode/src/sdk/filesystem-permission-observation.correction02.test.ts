/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (F2) —
 * OBSERVATION CONSERVATION witnesses.
 *
 * They drive the REAL production seams:
 *   - `FilesystemPermissionObservationRuntime` (the HOST-owned capture owner),
 *   - `FilesystemPermissionObservationStore` (the retention authority),
 *   - the completion-report builder (coverage rendering).
 *
 * THE DEFECTS UNDER TEST
 * ----------------------
 *   O1 SAME EXACTLY-ONCE FORWARDING BOUNDARY — the structured capture path
 *      and the textual capture path must hand observations to the SAME
 *      forwarding boundary, exactly once per newly retained observation.
 *      Pre-repair the structured path's retained set was DROPPED at the call
 *      site (`captureStructuredExecutionError(...)` return value discarded),
 *      so a structured denial reached the completion report but never the
 *      Flight Recorder — the two disagreed.
 *   O2 NO AUTHORITY FROM ERRNO ALONE — `EACCES`/`EPERM` cannot discriminate a
 *      ClineMM sandbox denial from a host restriction (Seatbelt surfaces a
 *      denial as `EPERM`). Naming an authority from the errno alone names the
 *      WRONG responsible authority.
 *   O3 RECEIPT EVICTION ≠ OBSERVATION OMISSION — evicting a receipt from the
 *      bounded receipt set must be accounted SEPARATELY from omitting an
 *      observation, and must not let a replay duplicate an observation.
 *   O4 LATE DELIVERY CANNOT RESURRECT — a command delivered AFTER its task was
 *      cleared must not recreate the cleared task state unless an AUTHORIZED
 *      lifecycle (a new admission) re-opens that task.
 *   O5 COVERAGE CONSERVATION — `partial` and `unavailable` stay EXPLICIT.
 */

import {
	FILESYSTEM_PERMISSION_MAX_RETAINED_IDENTITIES,
	type FilesystemPermissionObservation,
	FilesystemPermissionObservationStore,
} from "@cline/core"
import { describe, expect, it } from "vitest"
import { FilesystemPermissionObservationRuntime } from "./filesystem-permission-observation-runtime"

const TASK = "task-f2"

function permissionError(code: string): Error {
	return Object.assign(new Error(`${code}: operation not permitted, open '/canary/probe'`), {
		code,
		syscall: "open",
		path: "/canary/probe",
	})
}

const TEXT_DENIAL = "open '/canary/a': Permission denied\n"

describe("O1: structured and textual observations share ONE exactly-once forwarding boundary", () => {
	it("the textual path forwards every newly retained observation exactly once", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		const forwarded: FilesystemPermissionObservation[] = []
		const forward = (observation: FilesystemPermissionObservation) => {
			forwarded.push(observation)
		}
		runtime.captureCommandOutput({ taskId: TASK, commandId: "cmd-1", output: TEXT_DENIAL, forward })
		expect(forwarded.length).toBe(1)
		// A REPLAYED delivery forwards nothing: the receipt is already
		// accounted for.
		runtime.captureCommandOutput({ taskId: TASK, commandId: "cmd-1", output: TEXT_DENIAL, forward })
		expect(forwarded.length).toBe(1)
	})

	it("the structured path forwards through the SAME boundary, exactly once", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		const forwarded: FilesystemPermissionObservation[] = []
		const forward = (observation: FilesystemPermissionObservation) => {
			forwarded.push(observation)
		}
		const retained = runtime.captureStructuredExecutionError({
			taskId: TASK,
			commandId: "cmd-s1",
			error: permissionError("EPERM"),
			forward,
		})
		expect(retained.length).toBe(1)
		// The structured observation must REACH the forwarding boundary —
		// otherwise the recorder and the completion report disagree.
		expect(forwarded.length).toBe(1)
		expect(forwarded[0]?.commandId).toBe("cmd-s1")

		// ...and a replay forwards nothing.
		runtime.captureStructuredExecutionError({
			taskId: TASK,
			commandId: "cmd-s1",
			error: permissionError("EPERM"),
			forward,
		})
		expect(forwarded.length).toBe(1)
	})

	it("what is forwarded is exactly what the completion report carries", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		const forwarded: FilesystemPermissionObservation[] = []
		const forward = (observation: FilesystemPermissionObservation) => {
			forwarded.push(observation)
		}
		runtime.captureCommandOutput({ taskId: TASK, commandId: "cmd-a", output: TEXT_DENIAL, forward })
		runtime.captureStructuredExecutionError({
			taskId: TASK,
			commandId: "cmd-b",
			error: permissionError("EROFS"),
			forward,
		})
		const carried = runtime.observationsFor(TASK)
		expect(forwarded.length).toBe(carried.length)
		expect(forwarded.map((o) => o.commandId).sort()).toEqual(carried.map((o) => o.commandId).sort())
	})
})

describe("O2: the responsible security authority is never inferred from errno alone", () => {
	it("an EPERM structured error does NOT claim the host as the responsible authority", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		runtime.captureStructuredExecutionError({
			taskId: TASK,
			commandId: "cmd-eperm",
			error: permissionError("EPERM"),
		})
		const observation = runtime.observationsFor(TASK)[0]
		// Seatbelt surfaces a SANDBOX denial as EPERM, and a host restriction
		// also yields EPERM. The errno cannot discriminate, so the authority
		// is honestly `unknown`.
		expect(observation?.attribution).toBe("unknown")
		// The evidence IS structured (a real error object) — that claim is
		// about the evidence, not about the authority.
		expect(observation?.evidence).toBe("structured")
	})

	it("an EACCES structured error does NOT claim the host as the responsible authority", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		runtime.captureStructuredExecutionError({
			taskId: TASK,
			commandId: "cmd-eacces",
			error: permissionError("EACCES"),
		})
		expect(runtime.observationsFor(TASK)[0]?.attribution).toBe("unknown")
	})

	it("a read-only filesystem IS established by its own errno", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		runtime.captureStructuredExecutionError({
			taskId: TASK,
			commandId: "cmd-erofs",
			error: permissionError("EROFS"),
		})
		// EROFS states a property of the mounted filesystem, not a policy
		// authority, so it remains a positive attribution.
		expect(runtime.observationsFor(TASK)[0]?.attribution).toBe("read_only_filesystem")
	})

	it("a caller MAY still assert an authority, but only as structured evidence", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		runtime.captureStructuredError({
			taskId: TASK,
			commandId: "cmd-sandbox",
			error: permissionError("EPERM"),
			attribution: "sandbox_confirmed",
		})
		const observation = runtime.observationsFor(TASK)[0]
		expect(observation?.attribution).toBe("sandbox_confirmed")
		expect(observation?.evidence).toBe("structured")
	})
})

describe("O3: receipt eviction is accounted separately from observation omission", () => {
	it("evicting a receipt is NOT counted as omitting an observation", () => {
		const store = new FilesystemPermissionObservationStore()
		let retained = 0
		for (let i = 0; i < 513; i++) {
			retained += store.record([
				{
					taskId: TASK,
					commandId: `cmd-${i}`,
					observedAt: i,
					errno: "EPERM",
					operation: "open",
					path: `/canary/${i}`,
					attribution: "unknown",
					evidence: "structured",
					excerpt: `EPERM /canary/${i}`,
				},
			]).length
		}
		// 513 distinct observations, at most 200 retained.
		expect(retained).toBe(200)
		expect(store.omittedCountFor(TASK)).toBe(313)
		// Exactly ONE receipt was evicted from the bounded receipt set, and
		// that eviction is its OWN fact — not an observation omission.
		expect(store.evictedReceiptCountFor(TASK)).toBe(1)
	})

	it("a replay of an EVICTED receipt does not duplicate or re-account", () => {
		const store = new FilesystemPermissionObservationStore()
		for (let i = 0; i < 513; i++) {
			store.record([
				{
					taskId: TASK,
					commandId: `cmd-${i}`,
					observedAt: i,
					errno: "EPERM",
					operation: "open",
					path: `/canary/${i}`,
					attribution: "unknown",
					evidence: "structured",
					excerpt: `EPERM /canary/${i}`,
				},
			])
		}
		const omittedBefore = store.omittedCountFor(TASK)
		const evictedBefore = store.evictedReceiptCountFor(TASK)
		const retainedBefore = store.observationsFor(TASK).length

		// Replay the FIRST receipt, which has already been evicted.
		const replay = store.record([
			{
				taskId: TASK,
				commandId: "cmd-0",
				observedAt: 0,
				errno: "EPERM",
				operation: "open",
				path: "/canary/0",
				attribution: "unknown",
				evidence: "structured",
				excerpt: "EPERM /canary/0",
			},
		])

		expect(replay.length).toBe(0)
		expect(store.observationsFor(TASK).length).toBe(retainedBefore)
		expect(store.omittedCountFor(TASK)).toBe(omittedBefore)
		expect(store.evictedReceiptCountFor(TASK)).toBe(evictedBefore)
	})
})

describe("O4: a late delivery cannot recreate already-cleared task state", () => {
	it("a capture for a CLEARED task is refused and does not resurrect its state", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		runtime.captureCommandOutput({ taskId: TASK, commandId: "cmd-1", output: TEXT_DENIAL })
		expect(runtime.observationsFor(TASK).length).toBe(1)

		// The task ends: its state is cleared through the EXISTING lifecycle.
		runtime.clearTask(TASK)
		expect(runtime.observationsFor(TASK).length).toBe(0)
		expect(runtime.coverageFor(TASK)).toBe("unavailable")

		// A LATE delivery of a command admitted before the clear arrives.
		const late = runtime.captureCommandOutput({
			taskId: TASK,
			commandId: "cmd-late",
			output: "mkdir '/canary/late': Permission denied\n",
		})
		expect(late.length).toBe(0)
		expect(runtime.observationsFor(TASK).length).toBe(0)
		// Coverage must stay EXPLICITLY unavailable — a resurrected bucket
		// would silently report `available` for a task that no longer exists.
		expect(runtime.coverageFor(TASK)).toBe("unavailable")
	})

	it("a late STRUCTURED delivery is refused too", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		runtime.captureStructuredExecutionError({
			taskId: TASK,
			commandId: "cmd-s1",
			error: permissionError("EPERM"),
		})
		runtime.clearTask(TASK)
		const late = runtime.captureStructuredExecutionError({
			taskId: TASK,
			commandId: "cmd-s2",
			error: permissionError("EPERM"),
		})
		expect(late.length).toBe(0)
		expect(runtime.observationsFor(TASK).length).toBe(0)
		expect(runtime.coverageFor(TASK)).toBe("unavailable")
	})

	it("an AUTHORIZED lifecycle re-opens the task and capture resumes", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		runtime.captureCommandOutput({ taskId: TASK, commandId: "cmd-1", output: TEXT_DENIAL })
		runtime.clearTask(TASK)

		// The authorized lifecycle: a new admission re-opens the task.
		runtime.beginTask(TASK)
		const fresh = runtime.captureCommandOutput({
			taskId: TASK,
			commandId: "cmd-2",
			output: TEXT_DENIAL,
		})
		expect(fresh.length).toBe(1)
		expect(runtime.observationsFor(TASK).length).toBe(1)
		// The cleared task's earlier observations are NOT restored.
		expect(runtime.observationsFor(TASK)[0]?.commandId).toBe("cmd-2")
	})
})

describe("O5: explicit partial and unavailable coverage", () => {
	it("no observed command is EXPLICITLY unavailable, never 'no failures found'", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		expect(runtime.coverageFor(TASK)).toBe("unavailable")
	})

	it("observed output with nothing lost is available", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		runtime.captureCommandOutput({ taskId: TASK, commandId: "cmd-1", output: "all good\n" })
		expect(runtime.coverageFor(TASK)).toBe("available")
	})

	it("dropped output is partial", () => {
		const runtime = new FilesystemPermissionObservationRuntime()
		runtime.captureCommandOutput({
			taskId: TASK,
			commandId: "cmd-1",
			output: "all good\n",
			outputDropped: true,
		})
		expect(runtime.coverageFor(TASK)).toBe("partial")
	})

	it("evicted receipts make the coverage partial, separately from omission", () => {
		const store = new FilesystemPermissionObservationStore()
		for (let i = 0; i < 513; i++) {
			store.record([
				{
					taskId: TASK,
					commandId: `cmd-${i}`,
					observedAt: i,
					errno: "EPERM",
					attribution: "unknown",
					evidence: "structured",
					excerpt: "EPERM",
				},
			])
		}
		expect(store.evictedReceiptCountFor(TASK)).toBeGreaterThan(0)
		expect(store.coverageFor(TASK, { observedCommands: 1, lostOutput: false })).toBe("partial")
	})
	/**
	 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (F2 continuation)
	 *
	 * BOUNDED STATE + EXPLICIT PARTIAL COVERAGE.
	 *
	 * THE GAP
	 * -------
	 * The predecessor's correction bounded the RECEIPT set but left three
	 * structures growing without a bound:
	 *
	 *   - `retiredTasks` (the identities cleared through `clearTask`) grew once
	 *     per cleared task for the whole extension-host lifetime, because a
	 *     retired identity never comes back on its own;
	 *   - `observedCommands` / `lostOutput` were only released by `clearTask`;
	 *   - the store's `retainedIdentities` (the DEDUPLICATION authority) was
	 *     unbounded per task.
	 *
	 * Bounding them is only acceptable if the loss is never silent: once the
	 * runtime can no longer PROVE that a re-delivered command is a duplicate — or
	 * that an unknown task id was never retired and evicted — the coverage must
	 * be reported as `partial`, not `available`.
	 *
	 * These witnesses drive the REAL runtime and the REAL store.
	 */
	describe("F2: retired-task and deduplication memories are BOUNDED", () => {
		/** Retire more identities than the runtime is allowed to remember. */
		function retireMany(runtime: FilesystemPermissionObservationRuntime, count: number): string[] {
			const ids: string[] = []
			for (let i = 0; i < count; i++) {
				const taskId = `retired-${i}`
				runtime.captureCommandOutput({ taskId, commandId: "cmd-1", output: TEXT_DENIAL })
				runtime.clearTask(taskId)
				ids.push(taskId)
			}
			return ids
		}

		it("the retired-task memory is bounded and the eviction is EXPOSED", () => {
			const runtime = new FilesystemPermissionObservationRuntime()
			const ids = retireMany(runtime, 130)

			expect(runtime.evictedRetiredTaskCountForDiagnostics()).toBeGreaterThan(0)
			// The OLDEST retired identity is what the FIFO bound dropped.
			const oldest = ids[0]!
			expect(runtime.isRetired(oldest)).toBe(false)

			// The delivery is ACCEPTED — a live task must keep working — but the
			// runtime cannot prove the id was never retired, so coverage is
			// EXPOSED as partial rather than claimed available.
			const accepted = runtime.captureCommandOutput({
				taskId: oldest,
				commandId: "cmd-late",
				output: TEXT_DENIAL,
			})
			expect(accepted.length).toBe(1)
			expect(runtime.coverageFor(oldest)).toBe("partial")
		})

		it("the MOST RECENT retired identity is still refused", () => {
			const runtime = new FilesystemPermissionObservationRuntime()
			retireMany(runtime, 130)

			const newest = "retired-129"
			expect(runtime.isRetired(newest)).toBe(true)
			const late = runtime.captureCommandOutput({
				taskId: newest,
				commandId: "cmd-late",
				output: TEXT_DENIAL,
			})
			expect(late.length).toBe(0)
			expect(runtime.observationsFor(newest).length).toBe(0)
			expect(runtime.coverageFor(newest)).toBe("unavailable")
		})

		it("beginTask re-opens a retired identity as a first-class task", () => {
			const runtime = new FilesystemPermissionObservationRuntime()
			const ids = retireMany(runtime, 130)
			const oldest = ids[0]!
			// The bound already forgot it; the AUTHORIZED lifecycle re-establishes
			// it, and the fresh accounting is exact again.
			runtime.beginTask(oldest)
			expect(runtime.isRetired(oldest)).toBe(false)
			expect(runtime.captureCommandOutput({ taskId: oldest, commandId: "cmd-2", output: TEXT_DENIAL }).length).toBe(1)
			expect(runtime.coverageFor(oldest)).toBe("available")
		})

		it("the deduplication memory is bounded, keeps its observations and EXPOSES the loss", () => {
			const store = new FilesystemPermissionObservationStore()
			const total = FILESYSTEM_PERMISSION_MAX_RETAINED_IDENTITIES + 5
			for (let i = 0; i < total; i++) {
				store.record([
					{
						taskId: TASK,
						commandId: `cmd-${i}`,
						observedAt: i,
						errno: "EPERM",
						attribution: "unknown",
						evidence: "structured",
						excerpt: "EPERM",
					},
				])
			}

			// Exactly the overflow was evicted from the DEDUPLICATION memory...
			expect(store.evictedIdentityCountFor(TASK)).toBe(5)
			// ...no RETAINED observation was discarded by that eviction...
			expect(store.observationsFor(TASK).length).toBeGreaterThan(0)
			// ...and the resulting inability to recognise a replay is exposed.
			expect(store.coverageFor(TASK, { observedCommands: total, lostOutput: false })).toBe("partial")
		})
	})
})
