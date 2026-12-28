/**
 * ACT-CLINEMM-STQ-01-C5 W3.3 — PRODUCTION CORRESPONDENCE COMPARATOR for the
 * supplemental bounded model stq01c5.e31-entitlement-conservation.dfy.
 *
 * QUALIFICATION-ONLY. Compares the FRESH compiled Dafny oracle rows (captured by
 * `stq01c5.e31-entitlement-conservation.oracle-harness.dfy`) against the REAL
 * production receiving seam: the real compiled E3.1 Elm kernel consulted by the
 * real SdkSessionEventCoordinator, driven per row.
 *
 * COMPARED PROJECTION (bounded, documented):
 *   ownerMatch=true, heldEqual=true, dup=false, and the reachable entitlement
 *   relation (entitlement positive <=> owned roster non-empty):
 *     src (2) x ent (2) x markerPresent (2) x markerIdMatch (2) x capOk (2)
 *   The drift dims (ownerMatch=false, heldEqual=false), the dedupe dim (dup) and
 *   the marker-appearance drift are covered by the W2 R6/R6b/R7 connected
 *   witnesses and by the model's proved lemmas.
 *
 * OUTCOME PROJECTION (production kind -> model outcome tag):
 *   delivered -> admit
 *   no_held_job_ids -> deny_empty_held
 *   already_sent | fail_closed -> deny_guard
 *   request_superseded | not_held -> deny_stale | deny_entitlement
 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import {
	consultDeferredCompletionBarrierElmKernel,
	type DeferredCompletionBarrierFactsInput,
	type DeferredCompletionBarrierFactsJson,
	resetDeferredCompletionBarrierElmAuthorityForTests,
	resetDeferredCompletionBarrierElmKernelForTests,
} from "../deferred-completion-barrier-elm"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

const SESSION_ID = "c5-w33-s"
const TASK_ID = "c5-w33-t"
const OWNED_JOB = "c5-w33-job-1"
const HERE = fileURLToPath(new URL(".", import.meta.url))
const ROWS_PATH = resolve(
	HERE,
	"../../../../../.factory/evidence/ACT-CLINEMM-STQ-01-C5-MARKER-INDEPENDENT-OWNED-RESULT-ENTITLEMENT-AND-QUALIFICATION-CLOSURE-01/w3/stq01c5.e31.oracle-rows.fresh.txt",
)

interface OracleRow {
	readonly src: string
	readonly entCap: string
	readonly markerPresent: boolean
	readonly markerIdMatch: boolean
	readonly ownerMatch: boolean
	readonly heldEqual: boolean
	readonly heldNonEmpty: boolean
	readonly dup: boolean
	readonly capOk: boolean
	readonly outcome: string
}

function parseRows(): OracleRow[] {
	const text = readFileSync(ROWS_PATH, "utf8")
	const rows: OracleRow[] = []
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (!line.startsWith("STQ01C5_E31|")) continue
		const parts = line.split("|")
		const kv: Record<string, string> = {}
		for (const seg of parts[1]!.split(";")) {
			const eq = seg.indexOf("=")
			kv[seg.slice(0, eq)] = seg.slice(eq + 1)
		}
		const outcomeField = parts[2]!
		rows.push({
			src: kv.src!,
			entCap: kv.entCap!,
			markerPresent: kv.markerPresent === "true",
			markerIdMatch: kv.markerIdMatch === "true",
			ownerMatch: kv.ownerMatch === "true",
			heldEqual: kv.heldEqual === "true",
			heldNonEmpty: kv.heldNonEmpty === "true",
			dup: kv.dup === "true",
			capOk: kv.capOk === "true",
			outcome: outcomeField.slice("outcome=".length),
		})
	}
	return rows
}

function mapKind(kind: string | undefined): readonly string[] {
	if (kind === "delivered") return ["admit"]
	if (kind === "no_held_job_ids") return ["deny_empty_held"]
	if (kind === "already_sent" || kind === "fail_closed") return ["deny_guard"]
	if (kind === "request_superseded" || kind === "not_held") return ["deny_stale", "deny_entitlement"]
	return [`UNMAPPED:${kind}`]
}

function factsToInput(f: DeferredCompletionBarrierFactsJson["facts"]): DeferredCompletionBarrierFactsInput {
	return {
		sessionId: f.sessionId,
		taskId: f.taskId ?? undefined,
		markerSessionId: f.markerSessionId,
		markerTaskId: f.markerTaskId ?? undefined,
		markerEpoch: f.markerEpoch,
		currentEpoch: f.currentEpoch,
		continuationSessionEpoch: f.continuationSessionEpoch,
		lastContinuationSessionEpoch: f.lastContinuationSessionEpoch ?? undefined,
		currentHeldSetSorted: f.currentHeldSetSorted,
		priorHeldSetSorted: f.priorHeldSetSorted ?? undefined,
		heldJobCount: f.heldJobCount,
		liveMarkerPresent: f.liveMarkerPresent,
		authoritySource: f.authoritySource,
		entitlementEvidence: f.entitlementEvidence,
	}
}

interface RowRun {
	readonly kind: string | undefined
	readonly enqueues: number
}

/** Drive the REAL coordinator for ONE oracle row. */
async function runRow(row: OracleRow, perturb?: "dropEntitlement"): Promise<RowRun> {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)

	const notify = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => Date.now(),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})

	let enqueues = 0
	const activeSession = {
		sessionId: SESSION_ID,
		sdkHost: {},
		unsubscribe: vi.fn(),
		startResult: { sessionId: SESSION_ID },
		isRunning: false,
	}
	const entitled = row.heldNonEmpty && perturb !== "dropEntitlement"
	const ownedIds = () => (entitled ? [OWNED_JOB] : [])

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent,
		sessions: { getActiveSession: () => activeSession as never, setRunning: () => undefined },
		messages: { appendAndEmit: (() => undefined) as never },
		taskHistory: { updateTaskUsage: () => undefined } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: () => Promise.resolve(undefined),
		setTurnPhase: ((phase: string, anchorTs?: number, writerId?: string) => {
			tracker.setWithWriter(phase as never, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: (sid: string | undefined) => (sid === SESSION_ID ? (entitled ? 1 : 0) : 0),
		getUnconsumedOwnedTerminalJobIds: (sid: string) => (sid === SESSION_ID ? ownedIds() : []),
		enqueueCompletionContinuation: async () => {
			enqueues += 1
			return { kind: "delivered" as const }
		},
		liveTools: () => (row.capOk ? ["command_status", "submit_and_exit"] : []),
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	// Capture-time marker: marker_bound implies a marker is HELD at capture.
	if (row.src === "marker_bound") {
		coordinator.setDeferredCompletionBarrierForTesting({ sessionId: SESSION_ID, taskId: TASK_ID, epoch: 0 })
	}

	// Commit-time state change, applied AFTER the facts were captured.
	coordinator.setE31TestInvokeForProductionForTests(async (facts) => {
		if (row.src === "marker_bound") {
			if (!row.markerPresent) {
				coordinator.setDeferredCompletionBarrierForTesting(undefined)
			} else if (!row.markerIdMatch) {
				coordinator.setDeferredCompletionBarrierForTesting({ sessionId: SESSION_ID, taskId: TASK_ID, epoch: 5 })
			}
		} else if (row.markerPresent) {
			coordinator.setDeferredCompletionBarrierForTesting({ sessionId: SESSION_ID, taskId: TASK_ID, epoch: 0 })
		}
		const inner = await consultDeferredCompletionBarrierElmKernel(factsToInput(facts.facts))
		return inner.kind === "directive" ? { ...inner, requestId: facts.requestId } : inner
	})

	const outcome = await coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, 1, TASK_ID)
	try {
		return { kind: (outcome as { kind?: string }).kind, enqueues }
	} finally {
		notify.dispose()
	}
}

const DENY_TAGS = ["deny_guard", "deny_stale", "deny_entitlement", "deny_empty_held"] as const

describe("STQ-01-C5 W3.3 — production correspondence for the E3.1 entitlement model", () => {
	it("compares the fresh Dafny oracle against the real compiled E3.1 kernel + receiving seam over the frozen compared projection", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()

		const all = parseRows()
		expect(all.length).toBe(512)

		const compared = all.filter((r) => r.ownerMatch && r.heldEqual && !r.dup && (r.entCap === "positive") === r.heldNonEmpty)
		expect(compared.length).toBe(32)

		const mismatches: string[] = []
		const partition: Record<string, number> = {}
		for (const row of compared) {
			const run = await runRow(row)
			const key = `${row.src}|${row.entCap}|mp=${row.markerPresent}|mid=${row.markerIdMatch}|cap=${row.capOk}`
			partition[row.outcome] = (partition[row.outcome] ?? 0) + 1

			const modelAdmits = row.outcome === "admit"
			const productionAdmits = run.kind === "delivered"
			if (modelAdmits !== productionAdmits) {
				mismatches.push(`${key}: model=${row.outcome} production=${String(run.kind)}`)
				continue
			}
			if (modelAdmits) {
				if (run.enqueues !== 1) mismatches.push(`${key}: admit but enqueues=${run.enqueues}`)
			} else {
				if (!DENY_TAGS.includes(row.outcome as (typeof DENY_TAGS)[number])) {
					mismatches.push(`${key}: unknown model outcome ${row.outcome}`)
				}
				if (run.enqueues !== 0) mismatches.push(`${key}: deny but enqueues=${run.enqueues}`)
			}
		}

		process.stdout.write(
			`[C5-W3.3-CORRESPONDENCE] ${JSON.stringify({
				oracleRows: all.length,
				compared: compared.length,
				partition,
				mismatches: mismatches.length,
			})}\n`,
		)
		expect(mismatches).toEqual([])
		expect(partition.admit).toBeGreaterThan(0)
		expect(partition.deny_stale).toBeGreaterThan(0)

		// NEGATIVE CONTROL: perturbing the production entitlement for a model-ADMIT
		// row must make the production deny it, so the comparator WOULD detect a
		// divergence.
		const admitRow = compared.find((r) => r.outcome === "admit")!
		const honest = await runRow(admitRow)
		expect(honest.kind).toBe("delivered")
		const perturbed = await runRow(admitRow, "dropEntitlement")
		expect(perturbed.kind).not.toBe("delivered")
		expect(perturbed.enqueues).toBe(0)
	}, 180_000)
})
