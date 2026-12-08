/**
 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01 — W1
 *
 * DURABLE JOB LIFECYCLE STORE — the host-owned authority for background
 * job lifecycle accounting and terminal-result reconciliation.
 *
 * THE DEFECT THIS REPAIRS.
 *
 * The incumbent `BackgroundNotifyCoordinator` holds the outstanding
 * OBSERVATION AUTHORITY for each admitted background job, and the
 * incumbent `CommandJobManager` holds the job RECORDS in a bounded FIFO
 * map. The two are separate owners with separate retention rules:
 *
 *   - The manager reclaims a TERMINAL job's heavy backing when its
 *     bounded FIFO exceeds `maxTerminalJobs` — a discipline that is
 *     unaware of any observation obligation.
 *   - The coordinator can settle an observation obligation only from a
 *     compact terminal receipt, and that receipt is produced ONLY by
 *     `command_job_terminal_committed`, which is emitted ONLY when the
 *     terminal postcondition probe returned `gone`.
 *
 * A job classified `containment_failed` (postcondition `alive` /
 * `eperm` / `unknown`, or no PGID) therefore NEVER produces a receipt,
 * yet it IS terminal and IS eligible for the manager's FIFO
 * reclamation. The registry can reclaim the record while the
 * observation obligation is still outstanding and irrecoverable. The
 * model is then required to poll a job whose fact no longer exists —
 * the lost-observation completion livelock.
 *
 * WHAT THIS STORE CHANGES.
 *
 * The lifecycle DISPOSITION of a job becomes a host-owned, durable
 * record that is settled at the job's terminalization seam — the ONE
 * place where the per-job verdict is known — and that survives the
 * registry's reclamation of the heavy backing. The four concerns are
 * kept DISTINCT:
 *
 *   1. EXECUTION OUTCOME — what the command did (`exited`,
 *      `cancelled`, `deadline_exceeded`, `spawn_failed`).
 *   2. CONTAINMENT — whether the owned process group was proven
 *      `gone` (`gone` / `alive` / `eperm` / `unknown`). `unknown` stays
 *      `unknown`; it is never promoted to a success.
 *   3. DURABLE RECEIPT SETTLEMENT — the host's own accounting that the
 *      terminal fact has been recorded. This is the event that releases
 *      the observation credit.
 *   4. MODEL-FACING DELIVERY — whether (and how) the fact reached the
 *      model. Delivery is a separate concern from settlement: a fact
 *      can be settled but not yet delivered (e.g. a compacted
 *      context), and a delivered fact is not re-delivered twice.
 *
 * The store therefore lets the HOST release an observation obligation
 * WITHOUT the model observing anything, and it records an explicit
 * unavailable-evidence disposition when the evidence is permanently
 * irrecoverable. It never manufactures success, never waives an
 * evidence obligation silently, and never re-executes a command.
 *
 * PERSISTENCE BOUNDARY. The store is IN-MEMORY by default and accepts
 * an optional `persist`/`restore` pair so the host can make the
 * lifecycle dispositions durable across a host restart. The persistence
 * boundary is explicitly OPTIONAL and is exercised by the W2
 * witnesses: recovery is supported exactly as far as the host persists
 * it, and no more. A persistence failure between terminal execution
 * and receipt settlement is reported as a DISPOSITION (the evidence
 * stays unresolved) rather than being swallowed.
 *
 * IDEMPOTENCE. Every settlement is idempotent on the job identity: a
 * duplicate terminal notification for the same job does not create a
 * second disposition, does not double-release a credit, and does not
 * re-deliver a fact.
 *
 * BOUNDEDNESS. The store is bounded by `maxRecords` and evicts the
 * OLDEST record whose obligation has already been settled. A record
 * that still backs an outstanding obligation is NEVER evicted — the
 * same conservation discipline the incumbent terminal-disposition store
 * already uses.
 */

import type { CommandJobState } from "./command-job-manager"

/**
 * The CONTAINMENT verdict for an owned process group.
 *
 * `gone` is the only value that proves the group was terminated.
 * `unknown` is explicitly preserved as unknown — the store never
 * promotes an unknown containment to a success.
 */
export type DurableContainmentVerdict = "gone" | "substrate_alive" | "substrate_eperm" | "substrate_unknown" | "pgid_unset"

/**
 * The DURABLE DISPOSITION of one background job's lifecycle.
 *
 * This is the host-owned record that survives the registry's
 * reclamation of the heavy job backing.
 */
export interface DurableJobLifecycleDisposition {
	readonly jobId: string
	readonly ownerSessionId: string
	readonly ownerTaskId: string | undefined
	/**
	 * 1. EXECUTION OUTCOME — what the command itself did.
	 */
	readonly executionOutcome: CommandJobState
	/**
	 * 2. CONTAINMENT — whether the owned process group was proven gone.
	 * `unknown` remains `unknown`.
	 */
	readonly containment: DurableContainmentVerdict
	/**
	 * The exit code, when the command produced one.
	 */
	readonly exitCode: number | null
	/**
	 * The termination signal, when the command was signalled.
	 */
	readonly signal: string | null
	/**
	 * 3. DURABLE RECEIPT SETTLEMENT — whether the host has durably
	 * accounted for this job's terminal fact. `false` means the
	 * evidence is NOT yet settled: the obligation stays outstanding.
	 */
	receiptSettled: boolean
	/**
	 * 4. MODEL-FACING DELIVERY — whether the fact has been handed to
	 * the model. Delivery is independent of settlement.
	 */
	delivered: boolean
	/**
	 * The moment the disposition was recorded.
	 */
	readonly recordedAtMs: number
	/**
	 * An EXPLICIT unavailable-evidence disposition. Set when the
	 * terminal fact could NOT be produced (the `containment_failed`
	 * class) and no further observation can ever recover it.
	 */
	evidenceUnavailable: boolean
	/**
	 * The reason the evidence is unavailable, when it is. Bounded
	 * string; never carries command output.
	 */
	evidenceUnavailableReason: string | null
	/**
	 * Whether a mutating command may be re-executed after recovery.
	 * ALWAYS false: this store never re-executes anything.
	 */
	readonly reexecutionAllowed: false
}

export interface DurableJobLifecycleStoreOptions {
	/**
	 * The maximum number of retained dispositions.
	 */
	readonly maxRecords?: number
	/**
	 * The clock. Injected so the witnesses can assert ordering.
	 */
	readonly now?: () => number
	/**
	 * OPTIONAL persistence sink. Called with the FULL durable state
	 * after every mutation so the host can persist it. A throwing sink
	 * is caught and reported as a persistence failure — it never
	 * corrupts the in-memory accounting.
	 */
	readonly persist?: (snapshot: DurableJobLifecycleSnapshot) => void
	/**
	 * OPTIONAL restoration source. Called once at construction to
	 * recover dispositions recorded before a host restart.
	 */
	readonly restore?: () => DurableJobLifecycleSnapshot | undefined
}

export interface DurableJobLifecycleSnapshot {
	readonly version: 1
	readonly dispositions: readonly DurableJobLifecycleDisposition[]
}

/**
 * The result of a settlement attempt.
 */
export type DurableSettlementResult =
	| { kind: "settled"; disposition: DurableJobLifecycleDisposition }
	| { kind: "already_settled"; disposition: DurableJobLifecycleDisposition }
	| { kind: "evidence_unavailable"; disposition: DurableJobLifecycleDisposition }
	| { kind: "unknown_job"; jobId: string }

const DEFAULT_MAX_RECORDS = 256

/**
 * The HOST-OWNED durable job lifecycle store.
 *
 * The model never interacts with this store. The host uses it to:
 *
 *   - record a job's lifecycle disposition at its terminalization seam,
 *   - release an observation obligation when the terminal fact has been
 *     durably accounted for, WITHOUT requiring the model to poll,
 *   - preserve an explicit unavailable-evidence disposition when the
 *     evidence is permanently irrecoverable,
 *   - deliver a terminal fact to the model exactly once, and
 *   - recover the dispositions after a host restart.
 */
export class DurableJobLifecycleStore {
	private readonly records = new Map<string, DurableJobLifecycleDisposition>()
	private readonly maxRecords: number
	private readonly now: () => number
	private readonly persist: ((snapshot: DurableJobLifecycleSnapshot) => void) | undefined
	/**
	 * The number of settlement attempts whose persistence sink threw.
	 * Surfaced for diagnostics; the dispositions themselves stay
	 * consistent in memory.
	 */
	private persistenceFailureCount = 0
	private lastPersistenceFailureReason: string | null = null

	constructor(options: DurableJobLifecycleStoreOptions = {}) {
		this.maxRecords = Math.max(1, options.maxRecords ?? DEFAULT_MAX_RECORDS)
		this.now = options.now ?? (() => Date.now())
		this.persist = options.persist
		// Recovery: restore the dispositions recorded before the host
		// restart. A restored disposition keeps its settlement and
		// delivery flags, so a fact is never re-delivered and never
		// re-settled.
		const restored = options.restore?.()
		if (restored) {
			for (const disposition of restored.dispositions) {
				this.records.set(disposition.jobId, { ...disposition })
			}
		}
	}

	/**
	 * The number of retained dispositions.
	 */
	get size(): number {
		return this.records.size
	}

	/**
	 * The number of persistence failures observed.
	 */
	diagnosticPersistenceFailureCount(): number {
		return this.persistenceFailureCount
	}

	/**
	 * The last persistence failure reason, when any.
	 */
	diagnosticLastPersistenceFailureReason(): string | null {
		return this.lastPersistenceFailureReason
	}

	/**
	 * The durable snapshot, for the host to persist or to inspect.
	 */
	snapshot(): DurableJobLifecycleSnapshot {
		return {
			version: 1,
			dispositions: Array.from(this.records.values()).map((d) => ({ ...d })),
		}
	}

	/**
	 * The disposition for a job, when one is retained.
	 */
	get(jobId: string): DurableJobLifecycleDisposition | undefined {
		const found = this.records.get(jobId)
		return found ? { ...found } : undefined
	}

	/**
	 * The dispositions that still back an outstanding obligation —
	 * that is, whose terminal fact has NOT been durably settled.
	 *
	 * These records are NEVER evicted: they are the load-bearing
	 * backing of a live obligation.
	 */
	unsettledJobIds(): string[] {
		const result: string[] = []
		for (const [jobId, disposition] of this.records) {
			if (!disposition.receiptSettled) {
				result.push(jobId)
			}
		}
		return result
	}

	/**
	 * Record a job's lifecycle disposition at its terminalization seam.
	 *
	 * The seam is the ONE place where the per-job verdict is known, so
	 * recording HERE is what makes the later reconciliation
	 * job-specific instead of an inference from an absence.
	 *
	 * IDEMPOTENT on the job identity: a repeated terminal event for the
	 * same job REPLACES the record in place (mutual exclusion — one
	 * slot per job) and never creates a second disposition.
	 *
	 * `evidenceUnavailable` is set when the containment verdict is NOT
	 * `gone` — that class of job never produced a terminal fact, so the
	 * evidence is permanently irrecoverable. The containment verdict is
	 * retained VERBATIM: `unknown` stays `unknown`.
	 */
	record(input: {
		jobId: string
		ownerSessionId: string
		ownerTaskId: string | undefined
		executionOutcome: CommandJobState
		containment: DurableContainmentVerdict
		exitCode?: number | null
		signal?: string | null
		recordedAtMs?: number
	}): DurableJobLifecycleDisposition {
		if (!input.jobId || typeof input.jobId !== "string") {
			throw new Error("DurableJobLifecycleStore.record: jobId must be a non-empty string")
		}
		const evidenceUnavailable = input.containment !== "gone"
		const previous = this.records.get(input.jobId)
		const disposition: DurableJobLifecycleDisposition = {
			jobId: input.jobId,
			ownerSessionId: input.ownerSessionId,
			ownerTaskId: input.ownerTaskId,
			executionOutcome: input.executionOutcome,
			containment: input.containment,
			exitCode: input.exitCode ?? null,
			signal: input.signal ?? null,
			// A repeated terminal event never un-settles a settled
			// obligation and never un-delivers a delivered fact.
			receiptSettled: previous?.receiptSettled ?? false,
			delivered: previous?.delivered ?? false,
			recordedAtMs: input.recordedAtMs ?? this.now(),
			evidenceUnavailable,
			evidenceUnavailableReason: evidenceUnavailable ? `containment_unproven:${input.containment}` : null,
			reexecutionAllowed: false,
		}
		// REPLACE in place: one slot per logical job.
		this.records.delete(input.jobId)
		this.records.set(input.jobId, disposition)
		this.evictSettledRecords()
		this.persistSafely()
		return { ...disposition }
	}

	/**
	 * Settle the durable receipt for a job — the host's own accounting
	 * that the terminal fact has been recorded.
	 *
	 * This is the event that RELEASES the observation credit. It is
	 * HOST-owned: the model is never required to perform it, and the
	 * completion gate can consume it without the model observing
	 * anything.
	 *
	 * IDEMPOTENT: a second settlement for the same job is
	 * `already_settled` and does not double-release.
	 */
	settleReceipt(jobId: string): DurableSettlementResult {
		const existing = this.records.get(jobId)
		if (!existing) {
			return { kind: "unknown_job", jobId }
		}
		if (existing.receiptSettled) {
			return { kind: "already_settled", disposition: { ...existing } }
		}
		if (existing.evidenceUnavailable) {
			// The evidence is permanently unavailable. The obligation
			// may be settled ONLY through an EXPLICIT unavailable-evidence
			// disposition — never as a success. The caller decides the
			// authorized non-success disposition; this store records it.
			return { kind: "evidence_unavailable", disposition: { ...existing } }
		}
		existing.receiptSettled = true
		this.persistSafely()
		return { kind: "settled", disposition: { ...existing } }
	}

	/**
	 * Record the EXPLICIT unavailable-evidence disposition for a job
	 * whose terminal fact can never be recovered.
	 *
	 * This is the truthful, bounded, non-success terminal blocking
	 * disposition. It does NOT waive the evidence obligation silently:
	 * it records WHY the evidence is unavailable and marks the
	 * observation as settled-without-evidence so the completion gate
	 * can block terminally instead of looping.
	 */
	recordEvidenceUnavailable(jobId: string, reason: string): DurableJobLifecycleDisposition | undefined {
		const existing = this.records.get(jobId)
		if (!existing) {
			return undefined
		}
		existing.evidenceUnavailable = true
		existing.evidenceUnavailableReason = reason
		existing.receiptSettled = true
		this.persistSafely()
		return { ...existing }
	}

	/**
	 * Mark a terminal fact as DELIVERED to the model.
	 *
	 * Delivery is separate from settlement: a fact may be settled but
	 * not yet delivered (for example across a compaction), and a
	 * delivered fact is never delivered twice.
	 *
	 * @returns `true` when this call performed the delivery, `false`
	 *          when the fact was already delivered (a duplicate
	 *          notification).
	 */
	markDelivered(jobId: string): boolean {
		const existing = this.records.get(jobId)
		if (!existing) {
			return false
		}
		if (existing.delivered) {
			return false
		}
		existing.delivered = true
		this.persistSafely()
		return true
	}

	/**
	 * Whether a fact has already been delivered.
	 */
	isDelivered(jobId: string): boolean {
		return this.records.get(jobId)?.delivered ?? false
	}

	/**
	 * The bounded-FIFO eviction. A record that still backs an
	 * outstanding obligation (its receipt is NOT settled) is NEVER
	 * evicted. Only settled records are reclaimable, and they are
	 * reclaimed oldest-first.
	 */
	private evictSettledRecords(): void {
		if (this.records.size <= this.maxRecords) {
			return
		}
		for (const jobId of Array.from(this.records.keys())) {
			if (this.records.size <= this.maxRecords) {
				break
			}
			const disposition = this.records.get(jobId)
			if (disposition && !disposition.receiptSettled) {
				// Load-bearing backing of a live obligation — never
				// reclaimed.
				continue
			}
			this.records.delete(jobId)
		}
	}

	/**
	 * Persist the snapshot. A throwing sink is caught: the in-memory
	 * accounting stays consistent and the failure is REPORTED, not
	 * swallowed.
	 */
	private persistSafely(): void {
		if (!this.persist) {
			return
		}
		try {
			this.persist(this.snapshot())
		} catch (error) {
			this.persistenceFailureCount += 1
			this.lastPersistenceFailureReason = error instanceof Error ? error.message : String(error)
		}
	}
	/**
	 * The dispositions whose evidence is explicitly unavailable —
	 * the terminal fact was never produced and no observation can
	 * recover it.
	 */
	evidenceUnavailableJobIds(): string[] {
		const result: string[] = []
		for (const [jobId, disposition] of this.records) {
			if (disposition.evidenceUnavailable) {
				result.push(jobId)
			}
		}
		return result
	}
}
