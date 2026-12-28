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
	/** ACT-CLINEMM-STQ-01-C7 — outcome of the REAL dedupe priming request. */
	readonly primedKind?: string | undefined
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
	let activeSessionId = SESSION_ID
	const entitled = row.heldNonEmpty && perturb !== "dropEntitlement"
	let ownedRoster: string[] = entitled ? [OWNED_JOB] : []
	// ACT-CLINEMM-STQ-01-C6 W2.1 — the duplicate/dedupe dimension.
	// `phase` distinguishes the REAL priming accepted enqueue (which pins the
	// production dedupe slot through the coordinator's own accepted-enqueue
	// transition) from the row's OWN request. The priming state is an admitted
	// drain (no marker, positive entitlement, non-empty roster, both tools
	// registered); it is a legitimate production state, not a fabricated permit.
	let phase: "prime" | "row" = row.dup ? "prime" : "row"
	let capOkForRun = row.dup ? true : row.capOk

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent,
		sessions: {
			getActiveSession: () =>
				({
					sessionId: activeSessionId,
					sdkHost: {},
					unsubscribe: vi.fn(),
					startResult: { sessionId: activeSessionId },
					isRunning: false,
				}) as never,
			setRunning: () => undefined,
		},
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
		getUnconsumedOwnedTerminalResultCount: (sid: string | undefined) =>
			sid === activeSessionId ? (ownedRoster.length > 0 ? 1 : 0) : 0,
		getUnconsumedOwnedTerminalJobIds: (sid: string) => (sid === activeSessionId ? [...ownedRoster] : []),
		enqueueCompletionContinuation: async () => {
			enqueues += 1
			return { kind: "delivered" as const }
		},
		liveTools: () => (capOkForRun ? ["command_status", "submit_and_exit"] : []),
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	// Capture-time marker: marker_bound implies a marker is HELD at capture.
	if (row.src === "marker_bound") {
		coordinator.setDeferredCompletionBarrierForTesting({ sessionId: SESSION_ID, taskId: TASK_ID, epoch: 0 })
	}

	// Commit-time state change, applied AFTER the facts were captured.
	coordinator.setE31TestInvokeForProductionForTests(async (facts) => {
		if (phase === "row") {
			if (row.src === "marker_bound") {
				if (!row.markerPresent) {
					coordinator.setDeferredCompletionBarrierForTesting(undefined)
				} else if (!row.markerIdMatch) {
					coordinator.setDeferredCompletionBarrierForTesting({ sessionId: SESSION_ID, taskId: TASK_ID, epoch: 5 })
				}
			} else if (row.markerPresent) {
				coordinator.setDeferredCompletionBarrierForTesting({ sessionId: SESSION_ID, taskId: TASK_ID, epoch: 0 })
			}
			// Commit-time OWNER / ROSTER drift (after the facts were captured).
			if (!row.ownerMatch) activeSessionId = "c5-w33-foreign-session"
			if (!row.heldEqual) ownedRoster = [...ownedRoster, "c5-w33-job-2"]
		}
		const inner = await consultDeferredCompletionBarrierElmKernel(factsToInput(facts.facts))
		return inner.kind === "directive" ? { ...inner, requestId: facts.requestId } : inner
	})

	// C6 W2.1 — REAL DEDUPE PRIMING for the dup=true rows. The production
	// dedupe slot is written ONLY by an accepted enqueue (`lastCompletion-
	// ContinuationSessionEpoch = continuationSessionEpoch` together with the
	// held-set snapshot), so it is pinned here by running ONE genuinely
	// accepted request in an admitted state (no marker, positive entitlement,
	// non-empty equal roster, both tools registered). The row's OWN request is
	// then observed below, and only its own enqueue is counted.
	let primedKind: string | undefined
	if (row.dup) {
		// The priming request is run in an admitted drain state: a non-empty,
		// unchanged owned roster (the priming state is NOT the row's state; the
		// row's own capture state is restored immediately afterwards).
		ownedRoster = [OWNED_JOB]
		const primeOutcome = await coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, 1, TASK_ID)
		primedKind = (primeOutcome as { kind?: string }).kind
		if (primedKind !== "delivered") {
			throw new Error(`fixture requires the priming enqueue to be accepted, got ${String(primedKind)}`)
		}
		enqueues = 0
		phase = "row"
		capOkForRun = row.capOk
		ownedRoster = entitled ? [OWNED_JOB] : []
	}

	const outcome = await coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, 1, TASK_ID)
	try {
		return { kind: (outcome as { kind?: string }).kind, enqueues, primedKind }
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

		// Compared projection: this 256-key denominator is the C6 receipt, RETAINED
		// AS A PREDECESSOR RECEIPT ONLY. ACT-CLINEMM-STQ-01-C7 W1.1 measured that
		// the filter below is NOT a legitimate reachability exclusion: it reads a
		// COMMIT-time oracle label (`heldNonEmpty` applies to `now.held`) as the
		// CAPTURE-time entitlement, and the class it drops
		// (entCap=positive with an empty commit-time roster) is REACHABLE — an
		// owned result consumed while the asynchronous authority is in flight
		// (C5 R6; see task-work-ledger.c7.w1.1-two-snapshot-discriminator.test.ts).
		// The snapshot-accurate, 512-key correspondence over the SAME frozen model
		// is established by task-work-ledger.c7.w1.3-snapshot-accurate-correspondence.test.ts.
		const compared = all.filter((r) => (r.entCap === "positive") === r.heldNonEmpty)
		expect(compared.length).toBe(256)

		const mismatches: string[] = []
		const knownDivergence: { key: string; model: string; production: string }[] = []
		const partition: Record<string, number> = {}
		// Independently OBSERVED production kinds, split by the duplicate
		// dimension. For dup=true the production decision is reached at the
		// fifth-guard / pre-consult stall classifier (see the W2.1 receipt), so
		// the denial TAG is not observable there; the observed kinds are reported
		// honestly rather than mapped onto a model tag.
		const observedKinds: Record<string, Record<string, number>> = { nodup: {}, dup: {} }
		for (const row of compared) {
			const run = await runRow(row)
			const key = `${row.src}|${row.entCap}|mp=${row.markerPresent}|mid=${row.markerIdMatch}|owner=${row.ownerMatch}|held=${row.heldEqual}|cap=${row.capOk}`
			partition[row.outcome] = (partition[row.outcome] ?? 0) + 1
			const bucket = observedKinds[row.dup ? "dup" : "nodup"]
			const observed = String(run.kind)
			bucket[observed] = (bucket[observed] ?? 0) + 1
			if (row.dup && row.outcome === "admit") {
				mismatches.push(`${key}: a dup=true abstract row admits, which the reachable grid does not contain`)
			}

			// DOCUMENTED MODEL-VS-PRODUCTION DIVERGENCE (open finding, see the W3.3
			// receipt): on the `marker_bound` path the production commit-time
			// revalidation recomputes ONLY the marker identity
			// (`markerBoundDrifted`); the owner/roster/count revalidation
			// (`independentDrainDrifted`) runs ONLY for an independent drain. The
			// proved model denies an OWNER drift for BOTH authority sources, so the
			// marker-bound owner-drift arms deliver where the model says deny_stale.
			// Recorded, not asserted; every OTHER drift arm is still compared below.
			if (row.src === "marker_bound" && !row.ownerMatch && run.kind === "delivered" && row.outcome !== "admit") {
				knownDivergence.push({ key, model: row.outcome, production: String(run.kind) })
				continue
			}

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
				observedKinds,
				mismatches,
				knownDivergence,
			})}\n`,
		)
		expect(mismatches).toEqual([])
		// The dup=true half is a genuine denial-only half: no observed production
		// decision for it may be an accepted delivery.
		expect(observedKinds.dup.delivered ?? 0).toBe(0)
		// POST-REPAIR (commit "ACTC5 W3.3 marker-bound owner-drift revalidation"):
		// the commit-time revalidation now applies the ACTIVE OWNER / OCCURRENCE
		// check to BOTH authority sources, so the two previously divergent
		// marker-bound owner-drift arms are DENIED like every other drift arm.
		// No divergence may remain; if it reappears, this assertion fails.
		expect(knownDivergence).toEqual([])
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
