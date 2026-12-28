/**
 * ACT-CLINEMM-STQ-01-C7 W1.3 — SNAPSHOT-ACCURATE E3.1 CORRESPONDENCE COMPARATOR.
 *
 * QUALIFICATION-ONLY. PRODUCTION_DELTA = NONE. The frozen model
 * `stq01c5.e31-entitlement-conservation.dfy` is NOT modified.
 *
 * WHAT CHANGED FROM C6
 * The C6 comparator compared a 256-key DENOMINATOR it had reduced with
 *
 *     (entCap === "positive") === heldNonEmpty
 *
 * and it initialized the CAPTURE-time `ownedRoster` from `heldNonEmpty`
 * (a COMMIT-time oracle label). C7 W1.1 measured that this drops a REACHABLE
 * class: an owned result positively entitled at capture and consumed before the
 * asynchronous authority returns (C5 R6; see
 * `task-work-ledger.c7.w1.1-two-snapshot-discriminator.test.ts`).
 *
 * This comparator therefore (1) keeps the ORIGINAL 512-key inventory as the
 * reported denominator, (2) realizes EVERY key as a concrete two-snapshot pair
 * using the production invariants at the capture and commit sites, and
 * (3) REJECTS a row whose OBSERVED capture/commit projection does not match the
 * labels of the key it was asked to realize.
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

const SESSION_ID = "c7-w13-s"
const TASK_ID = "c7-w13-t"
const OWNED_JOB = "c7-w13-job-1"
const DRIFT_JOB = "c7-w13-job-2"
const HERE = fileURLToPath(new URL(".", import.meta.url))
const EVIDENCE = "../../../../../.factory/evidence"
const ORIGINAL_ROWS = resolve(
	HERE,
	`${EVIDENCE}/ACT-CLINEMM-STQ-01-C6-FINAL-CONNECTED-CONSUMPTION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01/w3/stq01c5.e31.oracle-rows.fresh.txt`,
)
const REALIZED_ROWS = resolve(
	HERE,
	`${EVIDENCE}/ACT-CLINEMM-STQ-01-C7-SNAPSHOT-ACCURATE-CORRESPONDENCE-AND-TERMINAL-LIFECYCLE-CLOSURE-01/w1/stq01c5.e31.c7-realized-rows.fresh.txt`,
)
// W1.2 branch-composed realization: the marker_bound branch's held-set check is
// evaluated on the KERNEL facts snapshot (the only snapshot that branch has),
// the drain branch's on the HOST commit-time re-read.
const COMPOSED_ROWS = resolve(
	HERE,
	`${EVIDENCE}/ACT-CLINEMM-STQ-01-C7-SNAPSHOT-ACCURATE-CORRESPONDENCE-AND-TERMINAL-LIFECYCLE-CLOSURE-01/w1/stq01c5.e31.c7-composed-rows.fresh.txt`,
)

function parseComposedOutcomes(): Map<string, string> {
	const out = new Map<string, string>()
	for (const raw of readFileSync(COMPOSED_ROWS, "utf8").split("\n")) {
		const line = raw.trim()
		if (!line.startsWith("STQ01C7_E31_COMPOSED|")) continue
		const parts = line.split("|")
		out.set(parts[1]!, parts[parts.length - 1]!.slice("outcome=".length))
	}
	return out
}

interface Key {
	readonly src: string
	readonly entCap: string
	readonly markerPresent: boolean
	readonly markerIdMatch: boolean
	readonly ownerMatch: boolean
	readonly heldEqual: boolean
	readonly heldNonEmpty: boolean
	readonly dup: boolean
	readonly capOk: boolean
}

function keyString(k: Key): string {
	return [
		`src=${k.src}`,
		`entCap=${k.entCap}`,
		`markerPresent=${String(k.markerPresent)}`,
		`markerIdMatch=${String(k.markerIdMatch)}`,
		`ownerMatch=${String(k.ownerMatch)}`,
		`heldEqual=${String(k.heldEqual)}`,
		`heldNonEmpty=${String(k.heldNonEmpty)}`,
		`dup=${String(k.dup)}`,
		`capOk=${String(k.capOk)}`,
	].join(";")
}

function parseKey(text: string): Key {
	const kv: Record<string, string> = {}
	for (const seg of text.split(";")) {
		const eq = seg.indexOf("=")
		kv[seg.slice(0, eq)] = seg.slice(eq + 1)
	}
	return {
		src: kv.src!,
		entCap: kv.entCap!,
		markerPresent: kv.markerPresent === "true",
		markerIdMatch: kv.markerIdMatch === "true",
		ownerMatch: kv.ownerMatch === "true",
		heldEqual: kv.heldEqual === "true",
		heldNonEmpty: kv.heldNonEmpty === "true",
		dup: kv.dup === "true",
		capOk: kv.capOk === "true",
	}
}

interface RealizedRow extends Key {
	readonly key: string
	readonly capEnt: string
	readonly nowEnt: string
	readonly capHeldNonEmpty: boolean
	readonly nowHeldNonEmpty: boolean
	readonly heldEqualActual: boolean
	readonly outcome: string
}

function parseOriginalRows(): { key: string; outcome: string }[] {
	const rows: { key: string; outcome: string }[] = []
	for (const raw of readFileSync(ORIGINAL_ROWS, "utf8").split("\n")) {
		const line = raw.trim()
		if (!line.startsWith("STQ01C5_E31|")) continue
		const parts = line.split("|")
		rows.push({ key: parts[1]!, outcome: parts[2]!.slice("outcome=".length) })
	}
	return rows
}

function parseRealizedRows(): RealizedRow[] {
	const rows: RealizedRow[] = []
	for (const raw of readFileSync(REALIZED_ROWS, "utf8").split("\n")) {
		const line = raw.trim()
		if (!line.startsWith("STQ01C7_E31_REALIZED|")) continue
		const parts = line.split("|")
		const suffix: Record<string, string> = {}
		for (const seg of parts.slice(2)) {
			const eq = seg.indexOf("=")
			suffix[seg.slice(0, eq)] = seg.slice(eq + 1)
		}
		rows.push({
			key: parts[1]!,
			...parseKey(parts[1]!),
			capEnt: suffix.capEnt!,
			nowEnt: suffix.nowEnt!,
			capHeldNonEmpty: suffix.capHeldNonEmpty === "true",
			nowHeldNonEmpty: suffix.nowHeldNonEmpty === "true",
			heldEqualActual: suffix.heldEqualActual === "true",
			outcome: suffix.outcome!,
		})
	}
	return rows
}

interface Observed {
	readonly key: Key
	readonly kernelKind: string
	readonly kernelReason: string | undefined
	readonly outcome: string | undefined
	readonly enqueues: number
	readonly completedWrites: number
	readonly consulted: boolean
	readonly primedKind: string | undefined
	/** marker state observed AFTER the receiving decision (authority fence). */
	readonly markerAfter: string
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

/**
 * Drive the REAL coordinator for ONE realized key and INDEPENDENTLY observe the
 * capture snapshot (the facts the production coordinator itself built) and the
 * commit snapshot (a re-read of the SAME owner-scoped accessors the host
 * revalidates after the await).
 */
async function runRow(row: RealizedRow, perturb?: "swapRoster"): Promise<Observed> {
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
	let completedWrites = 0
	let activeSessionId = SESSION_ID
	// CAPTURE-TIME held set: production invariant — the captured entitlement is
	// positive iff the captured held set is non-empty (coordinator L5242).
	let ownedRoster: string[] = row.entCap === "positive" ? [OWNED_JOB] : []
	let phase: "prime" | "row" = row.dup ? "prime" : "row"
	let capOkForRun = row.dup ? true : row.capOk
	let consulted = false
	let kernelKind = "not_consulted"
	let kernelReason: string | undefined
	let observedKey: Key | undefined
	let commitObservations = 0
	let consultationsBeforeRow = 0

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
		setTurnPhase: ((p: string, anchorTs?: number, writerId?: string) => {
			if (p === "completed") completedWrites += 1
			tracker.setWithWriter(p as never, anchorTs, { writerId: (writerId ?? "unknown-legacy-writer") as never })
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
		getUnconsumedOwnedTerminalJobIds: (sid: string) => (sid === activeSessionId ? [...ownedRoster].sort() : []),
		enqueueCompletionContinuation: async () => {
			enqueues += 1
			return { kind: "delivered" as const }
		},
		liveTools: () => (capOkForRun ? ["command_status", "submit_and_exit"] : []),
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	// Capture-time authority closure: marker_bound implies a marker at capture.
	if (row.src === "marker_bound") {
		coordinator.setDeferredCompletionBarrierForTesting({ sessionId: SESSION_ID, taskId: TASK_ID, epoch: 0 })
	}

	coordinator.setE31TestInvokeForProductionForTests(async (facts) => {
		// ---- COMMIT-TIME state change (after the facts were captured) --------
		if (phase === "row") {
			if (row.src === "marker_bound") {
				if (!row.markerPresent) {
					coordinator.setDeferredCompletionBarrierForTesting(undefined)
				} else if (!row.markerIdMatch) {
					coordinator.setDeferredCompletionBarrierForTesting({ sessionId: SESSION_ID, taskId: TASK_ID, epoch: 5 })
				}
			} else if (row.markerPresent) {
				coordinator.setDeferredCompletionBarrierForTesting({ sessionId: SESSION_ID, taskId: TASK_ID, epoch: 5 })
			}
			if (!row.ownerMatch) activeSessionId = "c7-w13-foreign-session"
			// COMMIT-TIME held set (production invariant: commit entitlement
			// positive iff the commit held set is non-empty).
			if (row.heldNonEmpty) {
				// equality is only achievable when the captured set was itself
				// non-empty; otherwise the equal label is unachievable (alias).
				ownedRoster = row.heldEqual && row.entCap === "positive" ? [OWNED_JOB] : [DRIFT_JOB]
			} else {
				ownedRoster = []
			}
			// NEGATIVE CONTROL: an intentional snapshot swap (roster drift that
			// the requested key does NOT declare) must be DETECTED by the
			// observed-projection comparator.
			if (perturb === "swapRoster") ownedRoster = row.heldNonEmpty ? [] : [DRIFT_JOB]
		} else if (perturb === "swapRoster") {
			ownedRoster = []
		}
		// ---- INDEPENDENT observation of the COMMIT snapshot -------------------
		consulted = true
		commitObservations += 1
		const idsNow = [...ownedRoster].sort()
		const capturedSorted = [...facts.facts.currentHeldSetSorted].sort()
		const countNow = activeSessionId === facts.facts.sessionId ? ownedRoster.length : 0
		const commitEntitled = countNow > 0 && idsNow.length > 0
		const barrierNow = coordinator.getDeferredCompletionBarrierForTesting()
		observedKey = {
			src: facts.facts.authoritySource === "marker_bound" ? "marker_bound" : "drain",
			entCap: facts.facts.entitlementEvidence === "positive" ? "positive" : "absent",
			markerPresent: barrierNow !== undefined,
			markerIdMatch: barrierNow === undefined ? true : barrierNow.epoch === facts.facts.markerEpoch,
			ownerMatch: activeSessionId === facts.facts.sessionId,
			heldEqual: idsNow.length === capturedSorted.length && idsNow.every((id, i) => id === capturedSorted[i]),
			heldNonEmpty: commitEntitled,
			dup: row.dup,
			capOk: capOkForRun,
		}
		const inner = await consultDeferredCompletionBarrierElmKernel(factsToInput(facts.facts))
		kernelKind = inner.kind === "directive" ? inner.value.kind : inner.kind
		kernelReason =
			inner.kind === "directive" && inner.value.kind === "reject_stale_identity" ? inner.value.reason : undefined
		return inner.kind === "directive" ? { ...inner, requestId: facts.requestId } : inner
	})

	let primedKind: string | undefined
	if (row.dup) {
		ownedRoster = [OWNED_JOB]
		primedKind = ((await coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, 1, TASK_ID)) as { kind?: string })
			.kind
		if (primedKind !== "delivered") {
			throw new Error(`fixture requires the priming enqueue to be accepted, got ${String(primedKind)}`)
		}
		enqueues = 0
		consultationsBeforeRow = commitObservations
		phase = "row"
		capOkForRun = row.capOk
		ownedRoster = row.entCap === "positive" ? [OWNED_JOB] : []
		activeSessionId = SESSION_ID
	}

	const outcome = await coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, 1, TASK_ID)
	const barrierFinal = coordinator.getDeferredCompletionBarrierForTesting()
	const markerAfter = barrierFinal === undefined ? "absent" : `present:${barrierFinal.epoch}`
	notify.dispose()
	return {
		key: observedKey ?? row,
		kernelKind,
		kernelReason,
		outcome: (outcome as { kind?: string }).kind,
		enqueues,
		completedWrites,
		consulted: commitObservations > consultationsBeforeRow,
		primedKind,
		markerAfter,
	}
}

const LOAD_BEARING: (keyof Key)[] = [
	"src",
	"entCap",
	"markerPresent",
	"ownerMatch",
	"heldEqual",
	"heldNonEmpty",
	"capOk",
]

function matchingLabels(a: Key, b: Key): string[] {
	const diff: string[] = []
	for (const f of LOAD_BEARING) {
		if (a[f] !== b[f]) diff.push(`${f}: requested=${String(a[f])} observed=${String(b[f])}`)
	}
	return diff
}

describe("STQ-01-C7 W1.3 — snapshot-accurate E3.1 correspondence over the 512-key inventory", () => {
	it("realizes every reachable key as a concrete two-snapshot pair, rejects projection mismatch, and conserves effects", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()

		const original = parseOriginalRows()
		const realized = parseRealizedRows()
		expect(original.length).toBe(512)
		expect(realized.length).toBe(512)
		// the ORIGINAL 512-key inventory is preserved key-for-key.
		const originalKeys = new Set(original.map((r) => r.key))
		expect(new Set(realized.map((r) => r.key)).size).toBe(512)
		expect(realized.every((r) => originalKeys.has(r.key))).toBe(true)

		const realizedByKey = new Map(realized.map((r) => [r.key, r]))
		const composedOutcome = parseComposedOutcomes()
		expect(composedOutcome.size).toBe(512)
		const originalPartition: Record<string, number> = {}
		for (const r of original) originalPartition[r.outcome] = (originalPartition[r.outcome] ?? 0) + 1
		const composedPartition: Record<string, number> = {}
		for (const r of realized) {
			const co = composedOutcome.get(r.key)!
			composedPartition[co] = (composedPartition[co] ?? 0) + 1
		}
		// the branch-composed realization of the UNCHANGED model reproduces the
		// original partition too.
		expect(composedPartition).toEqual(originalPartition)
		// keys whose documented-commit-time reading and branch-composed reading differ
		const commitOnlyDivergence: string[] = []
		for (const r of realized) {
			if (composedOutcome.get(r.key) !== r.outcome) commitOnlyDivergence.push(r.key)
		}
		expect(commitOnlyDivergence.length).toBe(4)

		const projectionMismatch: string[] = []
		const admissionMismatch: string[] = []
		const effectMismatch: string[] = []
		const unresolved: string[] = []
		const partition: Record<string, number> = {}
		const observedOutcomes: Record<string, number> = {}
		const kernelDirectives: Record<string, number> = {}
		const inv: Record<string, number> = {}
		const observedKeyClass: Record<string, number> = {}
		const flipAliasProbe: { key: string; flipped: string; modelSame: boolean }[] = []

		for (const row of realized) {
			const run = await runRow(row)
			partition[row.outcome] = (partition[row.outcome] ?? 0) + 1
			observedOutcomes[String(run.outcome)] = (observedOutcomes[String(run.outcome)] ?? 0) + 1
			kernelDirectives[row.dup ? `dup:${run.kernelKind}` : `nodup:${run.kernelKind}`] =
				(kernelDirectives[row.dup ? `dup:${run.kernelKind}` : `nodup:${run.kernelKind}`] ?? 0) + 1

			const modelOutcome = composedOutcome.get(row.key)!
			const modelAdmits = modelOutcome === "admit"
			const productionAdmits = run.outcome === "delivered"

			// ---- 0. Was the ROW's OWN request consulted at all? ----------------
			if (!run.consulted) {
				// The requested key could not be realized at this boundary: an
				// EARLIER incumbent guard denied the request before the E3.1
				// consult (composed earlier denial). No effect may be produced.
				inv.composed_earlier_denial = (inv.composed_earlier_denial ?? 0) + 1
				observedKeyClass[`earlier:${String(run.outcome)}`] =
					(observedKeyClass[`earlier:${String(run.outcome)}`] ?? 0) + 1
			} else {
				// ---- 1. OBSERVED PROJECTION must match the requested key -------
				const diffs = matchingLabels(row, run.key)
				if (diffs.length > 0) {
					// Is the denied label DECISION-INVARIANT for the model? Probe the
					// corrected oracle for every single-label flip of this key.
					let allSame = true
					for (const f of LOAD_BEARING) {
						if (!diffs.some((d) => d.startsWith(`${f}:`))) continue
						const flipped: Key = { ...row, [f]: !(row[f] as boolean) } as Key
						const flippedKey = keyString(flipped)
						const alt = realizedByKey.get(flippedKey)
						if (!alt) {
							allSame = false
							continue
						}
						flipAliasProbe.push({ key: row.key, flipped: f, modelSame: alt.outcome === row.outcome })
						if (alt.outcome !== row.outcome) allSame = false
					}
					if (allSame) {
						inv.proven_alias = (inv.proven_alias ?? 0) + 1
						const cls = `alias:${diffs.map((d) => d.split(":")[0]).join("+")}`
						observedKeyClass[cls] = (observedKeyClass[cls] ?? 0) + 1
					} else {
						projectionMismatch.push(`${row.key} :: ${diffs.join(" | ")}`)
						inv.unresolved = (inv.unresolved ?? 0) + 1
						unresolved.push(row.key)
					}
				} else {
					inv.realized_direct = (inv.realized_direct ?? 0) + 1
				}
			}

			// ---- 2. ADMISSION PARITY ----------------------------------------
			if (modelAdmits !== productionAdmits) {
				admissionMismatch.push(`${row.key}: model=${row.outcome} production=${String(run.outcome)}`)
			}

			// ---- 3. EFFECT CONSERVATION -------------------------------------
			if (productionAdmits) {
				if (run.enqueues !== 1) effectMismatch.push(`${row.key}: admit but enqueues=${run.enqueues}`)
			} else {
				if (run.enqueues !== 0) effectMismatch.push(`${row.key}: deny but enqueues=${run.enqueues}`)
			}
			if (run.completedWrites !== 0) {
				effectMismatch.push(`${row.key}: a denied/completion-barrier path wrote completed=${run.completedWrites}`)
			}
		}

		const report = {
			originalInventory: original.length,
			originalPartition,
			correctedRealization: realized.length,
			correctedPartition: partition,
			inventory: inv,
			aliasClasses: observedKeyClass,
			observedOutcomes,
			kernelDirectives,
			projectionMismatch,
			admissionMismatch,
			effectMismatch,
			unresolved,
			flipAliasProbeCount: flipAliasProbe.length,
			flipAliasAllModelSame: flipAliasProbe.every((p) => p.modelSame),
		}
		process.stdout.write(`[C7-W1.3-CORRESPONDENCE] ${JSON.stringify(report)}\n`)

		expect(projectionMismatch).toEqual([])
		expect(admissionMismatch).toEqual([])
		expect(effectMismatch).toEqual([])
		expect(unresolved).toEqual([])
		expect(flipAliasProbe.every((p) => p.modelSame)).toBe(true)
		expect((inv.realized_direct ?? 0) + (inv.proven_alias ?? 0) + (inv.composed_earlier_denial ?? 0)).toBe(512)
		// The corrected realization REPRODUCES the unchanged model partition.
		expect(partition).toEqual(originalPartition)
	}, 900_000)

	it("NEGATIVE CONTROL: an intentional snapshot swap (undeclared roster drift) is DETECTED by the observed-projection comparator", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const realized = parseRealizedRows()
		// an ADMITTING row: the strongest possible witness that the comparator is
		// not silently accepting a bad realization.
		const admitRow = realized.find(
			(r) => r.outcome === "admit" && r.src === "drain" && r.entCap === "positive" && r.heldNonEmpty,
		)!
		const honest = await runRow(admitRow)
		expect(matchingLabels(admitRow, honest.key)).toEqual([])
		expect(honest.outcome).toBe("delivered")
		expect(honest.enqueues).toBe(1)

		// the SAME key, but the commit-time roster is swapped out underneath the
		// request. The requested key declares heldNonEmpty=true / heldEqual=true;
		// the observed commit snapshot does NOT. The comparator must detect it.
		const swapped = await runRow(admitRow, "swapRoster")
		const diffs = matchingLabels(admitRow, swapped.key)
		expect(diffs.length).toBeGreaterThan(0)
		expect(diffs.some((d) => d.startsWith("heldNonEmpty:"))).toBe(true)
		// and the production consequence is the safe supersession, not an admission.
		expect(swapped.outcome).toEqual("request_superseded")
		expect(swapped.enqueues).toBe(0)
		process.stdout.write(
			`[C7-W1.3-NEGATIVE-CONTROL] ${JSON.stringify({ admitKey: admitRow.key, detected: diffs, swappedOutcome: swapped.outcome, swappedEnqueues: swapped.enqueues })}\n`,
		)
	}, 120_000)
})



