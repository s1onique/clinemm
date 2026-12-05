/**
 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W2.3)
 *
 * The acknowledgement LIFETIME authority for the manual incident capture.
 *
 * WHY A STORE
 * -----------
 *
 * The predecessor held the acknowledgement in LOCAL React state inside
 * `ReportTaskProblemButton`, a component that is only MOUNTED while the
 * task header is EXPANDED. Collapsing the header therefore unmounted the
 * component and DESTROYED the presentation of a durable, persisted
 * incident — the operator lost the acknowledgement of a capture that had
 * actually been sealed and persisted on disk.
 *
 * The store is the SMALLEST scope that survives:
 *
 *   - task-header collapse / expansion (the component unmounts, the
 *     store does not),
 *   - a task switch (entries are keyed by the OBSERVED task id),
 *   - an in-flight capture whose response arrives after the header was
 *     collapsed (the request is owned by the store, not by a component).
 *
 * WHAT IT IS NOT
 * --------------
 *
 * This is TRANSIENT PRESENTATION STATE, not an incident store:
 *
 *   - it holds no evidence, no payload and no archive;
 *   - it is bounded (oldest entries are evicted);
 *   - it lives only for the webview session, so a webview RELOAD cannot
 *     reconstruct a "persisted" claim from UI-local state. The host
 *     remains the only authority for persistence.
 *
 * SUBJECT BINDING
 * ---------------
 *
 * Every entry is bound to the task that was OBSERVED AT CLICK TIME. A
 * response for task A can therefore never be rendered as task B's
 * response, and a late response can never overwrite a newer capture for
 * the same task (the request identity is checked on settle).
 */
import { useSyncExternalStore } from "react"

/** The maximum number of task-scoped acknowledgements kept in memory. */
const MAX_ENTRIES = 20

export type IncidentCaptureAcknowledgementState = "pending" | "settled"

export interface IncidentCaptureAcknowledgement {
	/** The task the operator OBSERVED when the capture was requested. */
	readonly taskId: string
	/** The identity of THIS capture request. */
	readonly requestId: string
	/** Monotonic sequence: a newer request always wins. */
	readonly seq: number
	/** `pending` while the host request is in flight. */
	readonly state: IncidentCaptureAcknowledgementState
	/** The HOST's response status, verbatim (e.g. `persisted`). */
	readonly status?: string
	/** The HOST's incident identity, verbatim. */
	readonly incidentId?: string
	/**
	 * ACT-CLINEMM-TEL-05 (W2.4): the number of capture gaps the HOST
	 * derived from the canonical evidence inventory. Absent when the host
	 * does not supply it — the webview then shows NO count rather than
	 * deriving one from the human-readable message.
	 */
	readonly gapCount?: number
	/** The HOST's own one-line statement. */
	readonly headline: string
	/** The HOST's complete report. */
	readonly details: string
}

interface StoreState {
	readonly entries: Map<string, IncidentCaptureAcknowledgement>
	readonly listeners: Set<() => void>
	/** Transient DISCLOSURE state, per task. Never persisted. */
	readonly disclosureOpen: Set<string>
	seq: number
}

const store: StoreState = {
	entries: new Map<string, IncidentCaptureAcknowledgement>(),
	listeners: new Set<() => void>(),
	disclosureOpen: new Set<string>(),
	seq: 0,
}

function emit(): void {
	for (const listener of Array.from(store.listeners)) {
		listener()
	}
}

function subscribe(listener: () => void): () => void {
	store.listeners.add(listener)
	return () => {
		store.listeners.delete(listener)
	}
}

/**
 * Evict the oldest entries until the store is bounded again.
 *
 * ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): THE DISCLOSURE STATE IS
 * EVICTED WITH ITS ACKNOWLEDGEMENT.
 *
 * The disclosure-open state is TRANSIENT PRESENTATION STATE for ONE
 * acknowledgement. When that acknowledgement is evicted, its disclosure
 * state must go with it: a disclosure that survives its subject is
 * presentation state with no subject — an unbounded leak that also
 * re-opens a panel for a capture the operator can no longer see.
 *
 * THE PENDING-REQUEST POLICY
 * --------------------------
 *
 * A PENDING request is evicted on exactly the same terms as a settled
 * one: oldest-first, by the same bound, with no special exemption. A
 * pending entry is the oldest presentation state the store holds, and
 * exempting it would let the bound be exceeded by requests alone.
 *
 * The consequence is stated, not hidden: an evicted pending request
 * LOSES ITS PRESENTATION. Its late response is then IGNORED (the entry
 * no longer carries its request identity), so the operator is not shown
 * an acknowledgement for a capture whose presentation was evicted. The
 * HOST remains the authority on what was captured — the webview only
 * stops presenting an entry it no longer holds.
 */
function evictIfNeeded(): void {
	while (store.entries.size > MAX_ENTRIES) {
		let oldestKey: string | undefined
		let oldestSeq = Number.POSITIVE_INFINITY
		for (const [key, entry] of store.entries) {
			if (entry.seq < oldestSeq) {
				oldestSeq = entry.seq
				oldestKey = key
			}
		}
		if (oldestKey === undefined) {
			return
		}
		store.entries.delete(oldestKey)
		// The disclosure state goes with the acknowledgement it belongs
		// to. The presentation memory therefore stays BOUNDED by the
		// same bound as the acknowledgements themselves.
		store.disclosureOpen.delete(oldestKey)
	}
}

/** The number of capture requests this store has started (witness aid). */
export function incidentCaptureRequestCount(): number {
	return store.seq
}

/** The acknowledgement recorded for a task, if any. */
export function getIncidentCaptureAcknowledgement(taskId: string | undefined): IncidentCaptureAcknowledgement | undefined {
	if (!taskId) {
		return undefined
	}
	return store.entries.get(taskId)
}

/**
 * Start a capture request for the OBSERVED task.
 *
 * The returned `requestId` identifies this attempt; only a settle with
 * the SAME identity may update the entry, so an older response can never
 * overwrite a newer capture.
 */
export function beginIncidentCapture(taskId: string): { requestId: string; seq: number } {
	store.seq += 1
	const seq = store.seq
	const requestId = `capture-request-${seq}`
	store.entries.set(taskId, {
		taskId,
		requestId,
		seq,
		state: "pending",
		headline: "Capturing…",
		details: "Capturing…",
	})
	evictIfNeeded()
	emit()
	return { requestId, seq }
}

/**
 * Settle a capture request.
 *
 * The settle is IGNORED when the entry no longer carries this request id
 * (a newer capture for the same task superseded it) — an out-of-order
 * response therefore cannot overwrite the newer authority.
 */
export function settleIncidentCapture(
	taskId: string,
	requestId: string,
	outcome: {
		status?: string
		incidentId?: string
		gapCount?: number
		headline: string
		details: string
	},
): void {
	const current = store.entries.get(taskId)
	if (!current || current.requestId !== requestId) {
		return
	}
	// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): the FIRST settlement of a
	// request wins.
	//
	// A request settles ONCE. A second settle for the same request id —
	// for example an error escaping the success path after the response
	// was already recorded — must never rewrite the outcome the operator
	// was already shown.
	if (current.state === "settled") {
		return
	}
	store.entries.set(taskId, {
		...current,
		state: "settled",
		status: outcome.status,
		incidentId: outcome.incidentId,
		gapCount: outcome.gapCount,
		headline: outcome.headline,
		details: outcome.details,
	})
	emit()
}

/** Test seam: forget every acknowledgement. */
export function resetIncidentCaptureAcknowledgements(): void {
	store.entries.clear()
	store.disclosureOpen.clear()
	store.seq = 0
	emit()
}

/** Whether the capture-details disclosure is open for a task. */
export function isIncidentCaptureDisclosureOpen(taskId: string | undefined): boolean {
	return taskId !== undefined && store.disclosureOpen.has(taskId)
}

/**
 * Open or close the capture-details disclosure for a task.
 *
 * This is TRANSIENT PRESENTATION STATE: it is never persisted, and it
 * never triggers a capture.
 *
 * ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): THE DISCLOSURE STATE IS
 * BOUNDED BY THE ACKNOWLEDGEMENTS IT BELONGS TO.
 *
 * The disclosure state exists FOR ONE acknowledgement. Opening it for
 * a task that holds no acknowledgement would be presentation state
 * with no subject — and, because such an entry has no acknowledgement
 * to be evicted WITH, it would never be reclaimed. The disclosure set
 * would then grow without bound.
 *
 * So the disclosure set is a SUBSET of the acknowledgement keys: it is
 * bounded by `MAX_ENTRIES`, exactly like the acknowledgements
 * themselves, and every disclosure entry is reclaimed together with
 * its acknowledgement (see `evictIfNeeded`).
 */
export function setIncidentCaptureDisclosureOpen(taskId: string, open: boolean): void {
	const changed = open ? !store.disclosureOpen.has(taskId) : store.disclosureOpen.has(taskId)
	if (!changed) {
		return
	}
	if (open) {
		// There is no subject to disclose without an acknowledgement.
		if (!store.entries.has(taskId)) {
			return
		}
		store.disclosureOpen.add(taskId)
	} else {
		store.disclosureOpen.delete(taskId)
	}
	emit()
}

/**
 * Subscribe a component to the acknowledgement of ONE task.
 *
 * The snapshot is the store entry itself (an immutable object), so React
 * only re-renders when the entry is actually replaced.
 */
export function useIncidentCaptureAcknowledgement(taskId: string | undefined): IncidentCaptureAcknowledgement | undefined {
	return useSyncExternalStore(
		subscribe,
		() => (taskId ? store.entries.get(taskId) : undefined),
		() => (taskId ? store.entries.get(taskId) : undefined),
	)
}

/**
 * Subscribe a component to the DISCLOSURE state of ONE task.
 *
 * The disclosure state is transient presentation state: it is never
 * persisted and it never triggers a capture.
 */
export function useIncidentCaptureDisclosureOpen(taskId: string | undefined): boolean {
	return useSyncExternalStore(
		subscribe,
		() => taskId !== undefined && store.disclosureOpen.has(taskId),
		() => taskId !== undefined && store.disclosureOpen.has(taskId),
	)
}
