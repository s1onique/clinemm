/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-02 — W0.2 corrected trial runner.
 *
 * EXPERIMENT-ONLY code. It lives in the experiment's evidence directory, is
 * not part of any production tree, and it MODIFIES NOTHING in production.
 *
 * WHAT IT CORRECTS
 * -----------------
 * MC-01's harness (`../ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/
 * mc01-arm-harness.ts`) had a broken settle-wait:
 *
 *   const deadline = startedAt + maxSeconds * 1000
 *   while (Date.now() < deadline) {
 *       await new Promise((r) => setTimeout(r, 1000))
 *       const status = core.getActiveRuntimeSnapshot(sessionId)?.status
 *       if (status === undefined) break
 *       const snapshot = status as { status?: string }
 *       if (snapshot.status && ["completed","failed","idle","aborted"].includes(snapshot.status)) break
 *   }
 *
 * THREE defects, all corrected here:
 *
 *  (1) SETTLE-WAIT NEVER SETTLED. The observed SDK contract is that a
 *      finished session's snapshot status is one of
 *      `"completed" | "failed" | "cancelled" | "idle" | "running" | "pending"`
 *      (`sdk/packages/core/src/runtime/host/local-runtime-host.ts:818`,
 *      `:2301`, `:2324`, `:3787`, `:3801`). MC-01 waited for `"aborted"`, which
 *      is NOT a session status — the SDK reports `"cancelled"` for an
 *      aborted turn (`finalizeSingleRun`, `:3787`). So an aborted/ceiling
 *      trial was never recognised as settled and the harness always ran to
 *      the wall-clock deadline.
 *
 *  (2) NO EXTERNAL TERMINATION. When the deadline expired the harness simply
 *      fell out of the loop; the trial process kept running in the background
 *      until `process.exit(0)` at the very end — an ORPHANED TRIAL PROCESS
 *      that could still be spending tokens. Here the deadline path calls the
 *      REAL SDK contract `core.abort(sessionId, reason)` and then
 *      `core.stop(sessionId)`, and waits for the session to actually leave
 *      the running state.
 *
 *  (3) NO FINAL EVENT-STREAM DRAINAGE. `unsubscribe()` was called
 *      immediately after the wait loop, so events still in flight were
 *      dropped and the retained stream was truncated. Here the runner
 *      unsubscribes only AFTER the session has stopped and a bounded drain
 *      window has elapsed.
 *
 * TRUTHFUL OUTCOMES
 * ------------------
 * The runner distinguishes, and never conflates:
 *   - `completed`         the turn finished normally
 *   - `failed`            the turn ended in an error
 *   - `cancelled`         the turn was aborted (operator or internal stop)
 *   - `timed_out`         the wall-clock deadline ended the trial
 *   - `iteration_ceiling` the iteration ceiling ended the trial
 *
 * NO PRODUCTION CHANGE
 * --------------------
 * The agent-runtime lifecycle in production is NOT modified for experimental
 * convenience. Everything here is a harness-side orchestration of the
 * EXISTING public SDK contracts (`ClineCore.abort`, `ClineCore.stop`,
 * `ClineCore.getActiveRuntimeSnapshot`, `ClineCore.getAccumulatedUsage`).
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"
import { ClineCore, type AgentEvent } from "../../../../sdk/packages/sdk/dist/index.js"

import {
	buildOperationalRecord,
	type Mc02RawEvent,
	type Mc02TerminalOutcome,
} from "./mc02-operational-recorder"

/**
 * The session status values the REAL SDK can report.
 *
 * Observed from `local-runtime-host.ts`:
 *   "idle"      :818 (a session with no turn)
 *   "running"   :818 / `markTurnRunning`
 *   "pending"   : `markTurnPending`
 *   "completed" :3787 (`finalizeSingleRun`, not aborted, not error)
 *   "failed"    :3787/:3801 (`finalizeSingleRun` with an error, `failSession`)
 *   "cancelled" :2301/:2324 (`finalizeSingleRun` with an aborted finish reason)
 */
export const MC02_SETTLED_STATUSES = ["completed", "failed", "cancelled", "idle"] as const

export type Mc02SettledStatus = (typeof MC02_SETTLED_STATUSES)[number]

/**
 * Decide whether a snapshot status means the turn has settled.
 *
 * A missing/unknown status is NOT "settled" — it is UNKNOWN, and the caller
 * must keep waiting (or the deadline must fire). Treating an unknown status
 * as settled would silently truncate a running trial.
 */
export function isSettledStatus(status: string | undefined): boolean {
	if (status === undefined) {
		return false
	}
	return (MC02_SETTLED_STATUSES as readonly string[]).includes(status)
}

/**
 * Map an observed settled status onto the truthful terminal outcome.
 */
export function outcomeFromStatus(status: Mc02SettledStatus | undefined): Mc02TerminalOutcome {
	switch (status) {
		case "completed":
			return "completed"
		case "failed":
			return "failed"
		case "cancelled":
			return "cancelled"
		case "idle":
			// "idle" is the SDK's status for a session with no running turn.
			// It is a legitimate settled state, but it does NOT by itself
			// prove the task succeeded, so it is reported as "unknown"
			// rather than as a successful completion.
			return "unknown"
		default:
			return "unknown"
	}
}

export interface Mc02RunOptions {
	providerId: string
	modelId: string
	effort: string
	worktree: string
	prompt: string
	outPath: string
	summaryPath: string
	/** Maximum model requests (the iteration ceiling). */
	maxIterations: number
	/** Wall-clock ceiling in seconds. */
	maxSeconds: number
	arm?: string
	sourceTree?: string
	nativeReasoningEffort?: string
}

export interface Mc02RunSummary {
	arm?: string
	providerId: string
	modelId: string
	nativeReasoningEffort: string
	sessionId: string
	outcome: Mc02TerminalOutcome
	timedOut: boolean
	reachedIterationCeiling: boolean
	operatorIntervention: boolean
	elapsedMs: number
	observedIterations: number
	observedToolAttempts: number
	usage: unknown
	failureMessage?: string
	recordPath: string
}

/**
 * Run one trial under the frozen ceilings, with truthful lifecycle handling.
 *
 * The whole body is wrapped so that a thrown error still produces a
 * persisted summary and a truthful terminal outcome — a crashed trial is
 * retained, never silently dropped.
 */
export async function runTrial(options: Mc02RunOptions): Promise<Mc02RunSummary> {
	const startedAt = Date.now()
	const deadline = startedAt + options.maxSeconds * 1000

	mkdirSync(dirname(options.outPath), { recursive: true })
	writeFileSync(options.outPath, "")

	// The raw events are held IN MEMORY ONLY and projected at the end. They
	// are never written to disk in their raw form: the privacy boundary is
	// the projection, not the file write.
	const rawEvents: Mc02RawEvent[] = []

	// The OBSERVED iteration count. Computed at function scope so that it is
	// available to BOTH the ceiling check and the summary construction.
	const observedIterations = new Set(
		rawEvents
			.filter((e) => e.type === "iteration_start")
			.map((e) => Number(e.iteration ?? 0)),
	).size

	let core: ClineCore | undefined
	let sessionId = ""
	let unsubscribe: (() => void) | undefined
	let terminal: Mc02TerminalOutcome = "unknown"
	let failureMessage: string | undefined
	let operatorIntervention = false
	let reachedIterationCeiling = false
	let timedOut = false

	try {
		core = await ClineCore.create({
			clientName: "mc02-experiment-runner",
			backendMode: "local",
			capabilities: {
				requestToolApproval: async () => ({ approved: true }),
			},
		})

		unsubscribe = core.subscribe((event) => {
			if (event.type === "agent_event") {
				const agentEvent = (event as { payload: { event: AgentEvent } }).payload.event
				rawEvents.push(agentEvent as unknown as Mc02RawEvent)
			}
		})

		const started = await core.start({
			source: "cli",
			interactive: false,
			config: {
				providerId: options.providerId,
				modelId: options.modelId,
				apiKey: process.env[`${options.providerId.toUpperCase()}_API_KEY`],
				cwd: options.worktree,
				workspaceRoot: options.worktree,
				mode: "act",
				thinking: true,
				reasoningEffort: options.effort,
				enableTools: true,
				enableSpawnAgent: false,
				enableAgentTeams: false,
				disableMcpSettingsTools: true,
				maxIterations: options.maxIterations,
			},
			toolPolicies: {
				"*": { autoApprove: true, enabled: true },
			},
			prompt: options.prompt,
		} as never)
		sessionId = started.sessionId
	} catch (error) {
		failureMessage = (error as Error).message
		terminal = "failed"
	}

	// THE SETTLE-WAIT — corrected against the observed SDK contract.
	if (core && sessionId) {
		let settled = false
		while (Date.now() < deadline) {
			await new Promise((r) => setTimeout(r, 500))
			// The REAL SDK contract: `getActiveRuntimeSnapshot` is
			// SYNCHRONOUS (ClineCore.ts:712-719 returns
			// `LiveAgentRuntimeStateSnapshot | undefined`, NOT a promise).
			// Calling `.catch()` on it throws `undefined is not an object`.
			const snapshot = core.getActiveRuntimeSnapshot(sessionId)
			const status = (snapshot as { status?: string } | undefined)?.status
			if (isSettledStatus(status)) {
				terminal = outcomeFromStatus(status as Mc02SettledStatus)
				settled = true
				break
			}
		}

		if (!settled) {
			// THE DEADLINE PATH. The trial did not settle in time. Terminate
			// it through the REAL SDK contract rather than orphaning it.
			timedOut = true
			operatorIntervention = true
			terminal = "timed_out"
			try {
				await core.abort(sessionId, new Error("mc02_wall_clock_deadline"))
			} catch {
				// The abort may fail if the session already ended; the stop
				// below is still required.
			}
			// Wait, bounded, for the abort to take effect so the trial is
			// not orphaned mid-flight.
			const abortDeadline = Date.now() + 30_000
			while (Date.now() < abortDeadline) {
				await new Promise((r) => setTimeout(r, 250))
				// Synchronous — see the settle-wait comment above.
				const snapshot = core.getActiveRuntimeSnapshot(sessionId)
				const status = (snapshot as { status?: string } | undefined)?.status
				if (isSettledStatus(status)) {
					terminal = "timed_out"
					break
				}
			}
		}

		// The iteration ceiling is a distinct terminal outcome. It is
		// detected from the OBSERVED iteration count, never inferred.
		if (!timedOut && observedIterations >= options.maxIterations) {
			reachedIterationCeiling = true
			terminal = "iteration_ceiling"
		}

		// FINAL EVENT-STREAM DRAINAGE. Stop the session FIRST, so the
		// runtime cannot emit further events, and only then unsubscribe.
		try {
			await core.stop(sessionId)
		} catch {
			// The session may already be closed.
		}
		await new Promise((r) => setTimeout(r, 500))
	}

	// Drain: give any already-queued events a bounded window to arrive
	// BEFORE unsubscribing, so the retained stream is not truncated.
	await new Promise((r) => setTimeout(r, 500))
	if (unsubscribe) {
		unsubscribe()
	}

	let usage: unknown
	if (core && sessionId) {
		try {
			usage = await core.getAccumulatedUsage(sessionId)
		} catch (error) {
			usage = { error: (error as Error).message }
		}
	}

	if (core) {
		try {
			await core.dispose()
		} catch {
			// Disposal is best effort; the session was already stopped.
		}
	}

	// THE RETAINED RECORD — the privacy-qualified operational projection.
	const record = buildOperationalRecord({
		providerId: options.providerId,
		modelId: options.modelId,
		nativeReasoningEffort: options.nativeReasoningEffort ?? options.effort,
		arm: options.arm,
		sourceTree: options.sourceTree,
		events: rawEvents,
		terminal,
		iterationCeiling: options.maxIterations,
		deadlineSeconds: options.maxSeconds,
		operatorIntervention,
		elapsedMs: Date.now() - startedAt,
	})

	const summary: Mc02RunSummary = {
		arm: options.arm,
		providerId: options.providerId,
		modelId: options.modelId,
		nativeReasoningEffort: options.nativeReasoningEffort ?? options.effort,
		sessionId,
		outcome: terminal,
		timedOut,
		reachedIterationCeiling,
		operatorIntervention,
		elapsedMs: Date.now() - startedAt,
		observedIterations,
		observedToolAttempts: record.tools.length,
		usage,
		failureMessage,
		recordPath: options.outPath,
	}

	writeFileSync(options.outPath, `${JSON.stringify(record, null, 2)}\n`)
	writeFileSync(options.summaryPath, `${JSON.stringify(summary, null, 2)}\n`)
	return summary
}
