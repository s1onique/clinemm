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
 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C1).
 *
 * The PERSISTED SHAPE of one durable job lifecycle disposition.
 *
 * This is the wire form that crosses the incumbent host persistence
 * boundary (the file-backed global state). It is deliberately a
 * structural, self-describing record: the persisted value must
 * survive a host restart and a schema drift without the host
 * mistaking a foreign record for its own.
 *
 * It carries exactly the four DISTINCT concerns of the lifecycle
 * disposition:
 *
 *   1. EXECUTION OUTCOME — what the command did.
 *   2. CONTAINMENT — whether the owned process group was proven gone.
 *      `unknown` stays `unknown`; it is never promoted to a success.
 *   3. DURABLE RECEIPT SETTLEMENT — whether the host has durably
 *      accounted for the terminal fact.
 *   4. MODEL-FACING DELIVERY — whether the fact reached the model.
 *
 * It also carries the LAUNCH-TIME OWNER IDENTITY (session + task),
 * the OUTSTANDING GUARD (whether the observation authority is still
 * outstanding) and the UNDELIVERED EVIDENCE (the terminal fact's
 * payload) so that a recovered record can still back a delivery or
 * containment obligation after the host restarts.
 */
export interface DurableJobLifecyclePersistedRecord {
	readonly jobId: string
	readonly ownerSessionId: string
	readonly ownerTaskId: string | undefined
	readonly executionOutcome: CommandJobState
	readonly containment: DurableContainmentVerdict
	readonly exitCode: number | null
	readonly signal: string | null
	readonly receiptSettled: boolean
	readonly delivered: boolean
	readonly recordedAtMs: number
	readonly evidenceUnavailable: boolean
	readonly evidenceUnavailableReason: string | null
	readonly reexecutionAllowed: false
	/**
	 * Whether the OUTSTANDING observation authority for this job is
	 * still outstanding. A record whose authority is still outstanding
	 * is NEVER evicted from the bounded retention set: it is the
	 * load-bearing backing of a live obligation.
	 */
	readonly authorityOutstanding: boolean
	/**
	 * The UNDELIVERED terminal evidence, when the fact has not yet
	 * been delivered to the model. Bounded; never carries command
	 * output beyond the incumbent evidence policy.
	 */
	readonly undeliveredEvidence: string | null
}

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
	 *
	 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2): the
	 * sink MUST report whether the commit actually SUCCEEDED. A sink
	 * that cannot report success (returns `void`) is treated as
	 * UNVERIFIED: the store refuses to report a successful durable
	 * settlement for it.
	 *
	 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1): the sink may return a
	 * PROMISE. The incumbent host persistence mechanism is
	 * ASYNCHRONOUS — its write path is debounced — so a synchronous
	 * boolean cannot express "the durable commit actually completed".
	 * A promise-returning sink is awaited to its ACTUAL COMPLETION
	 * BOUNDARY: the settlement is only reported successful when the
	 * promise RESOLVES. A promise that REJECTS is a failed commit.
	 *
	 * The asynchronous form is what the PRODUCTION adapter uses, so the
	 * durable acknowledgement is bound to the incumbent mechanism's
	 * real successful completion boundary rather than to the mere
	 * enqueue of a write.
	 */
	readonly persist?: (snapshot: DurableJobLifecycleSnapshot) => undefined | boolean | Promise<undefined | boolean>
	/**
	 * OPTIONAL restoration source. Called once at construction to
	 * recover dispositions recorded before a host restart.
	 */
	readonly restore?: () => DurableJobLifecycleSnapshot | undefined
}

export interface DurableJobLifecycleSnapshot {
	readonly version: 1
	readonly dispositions: readonly DurableJobLifecycleDisposition[]
	/**
	 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2).
	 *
	 * The PERSISTED records — the wire form that crosses the host
	 * persistence boundary. They carry the OUTSTANDING GUARD and the
	 * UNDELIVERED EVIDENCE alongside the disposition, so the boundary
	 * conserves the delivery and containment obligations and not just
	 * the terminal fact.
	 *
	 * OPTIONAL on read: a snapshot written by the predecessor carries
	 * only `dispositions`, and it restores without the guard/evidence
	 * fields.
	 */
	readonly records?: readonly DurableJobLifecyclePersistedRecord[]
}

/**
 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C1).
 *
 * The PERSISTENCE BOUNDARY of the durable job observation capability.
 *
 * This is the seam that binds the store to the INCUMBENT host
 * persistence mechanism — the file-backed global state owned by
 * `StateManager`. No external database and no new infrastructure is
 * introduced: the durable job lifecycle dispositions ride the same
 * authoritative store that already carries the host's global state,
 * so the capability has exactly ONE persistence authority.
 *
 * The bound seam reports COMMIT SUCCESS EXPLICITLY. `StateManager`'s
 * write is debounced and asynchronous, so a successful enqueue is NOT
 * proof of a durable commit. The bound sink therefore reports success
 * only when the write was accepted without error; a failure is
 * surfaced to the store, which then refuses to report a successful
 * durable settlement (C2).
 */
export interface DurableJobLifecyclePersistence {
	/**
	 * Persist the durable snapshot. Returns `true` when the commit
	 * SUCCEEDED, `false` when it did NOT.
	 */
	persist(snapshot: DurableJobLifecycleSnapshot): boolean
	/**
	 * Restore the durable snapshot, when one is present.
	 */
	restore(): DurableJobLifecycleSnapshot | undefined
}

/**
 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C1).
 *
 * Construct the PRODUCTION durable job lifecycle store, bound to the
 * INCUMBENT host persistence mechanism.
 *
 * This is the seam that makes the capability reachable in the real
 * production host. The predecessor introduced an OPTIONAL store on the
 * coordinator and every constructor call that supplied it lived in a
 * TEST file — so in production the store was never constructed, the
 * terminalization seams recorded nothing, and the whole durable
 * observation capability was dead code.
 *
 * The binding reuses the INCUMBENT file-backed global state owned by
 * `StateManager` — the same authoritative store that already carries
 * the host's global state. No external database and no new
 * infrastructure is introduced, so there is exactly ONE persistence
 * authority for the host's durable accounting.
 *
 * The COMMITTED state is what is restored after a host restart: the
 * dispositions, their launch-time owner identity, their containment
 * verdict, their outstanding observation guard and their undelivered
 * evidence.
 *
 * The bound sink reports COMMIT SUCCESS EXPLICITLY. `StateManager`'s
 * write path is debounced and asynchronous, so an accepted enqueue is
 * not by itself proof of a durable commit; the bound sink therefore
 * reports success only when the write was accepted without error, and
 * the store refuses to report a durable settlement it cannot verify
 * (C2).
 */
export function createDurableJobLifecycleStore(dependencies: {
	/**
	 * Read the persisted durable records. Returns `undefined` when
	 * nothing has been persisted yet.
	 */
	readPersisted: () => readonly DurableJobLifecyclePersistedRecord[] | undefined
	/**
	 * Persist the durable records. Returns `true` only when the commit
	 * SUCCEEDED.
	 *
	 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1): the writer may return a
	 * PROMISE. The PRODUCTION adapter is bound to the incumbent host
	 * persistence mechanism, whose write path is DEBOUNCED and therefore
	 * ASYNCHRONOUS — so the acknowledgement of a successful durable
	 * commit must be bound to the mechanism's ACTUAL successful
	 * completion boundary, not to the mere ENQUEUE of the write. A
	 * promise-returning writer is awaited to that boundary: the
	 * settlement is reported successful only when the promise RESOLVES.
	 */
	writePersisted: (records: readonly DurableJobLifecyclePersistedRecord[]) => boolean | Promise<boolean>
	/**
	 * The clock.
	 */
	now?: () => number
	/**
	 * The maximum number of retained dispositions.
	 */
	maxRecords?: number
}): DurableJobLifecycleStore {
	return new DurableJobLifecycleStore({
		maxRecords: dependencies.maxRecords,
		now: dependencies.now,
		persist: (snapshot) => {
			// The persisted wire form carries the disposition AND the
			// obligations that still depend on it.
			//
			// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1): the writer's
			// PROMISE is passed through unchanged, so the store awaits it
			// to the incumbent mechanism's ACTUAL successful completion
			// boundary instead of treating the enqueue of a debounced
			// write as a durable commit.
			const records: DurableJobLifecyclePersistedRecord[] = (snapshot.records ?? []).map((record) => ({ ...record }))
			return dependencies.writePersisted(records)
		},
		restore: () => {
			const persisted = dependencies.readPersisted()
			if (!persisted || persisted.length === 0) {
				return undefined
			}
			// Rebuild the snapshot shape from the persisted records so
			// the store's own restore path rehydrates the dispositions,
			// the outstanding guards and the undelivered evidence.
			return {
				version: 1,
				dispositions: persisted.map((record) => ({
					jobId: record.jobId,
					ownerSessionId: record.ownerSessionId,
					ownerTaskId: record.ownerTaskId,
					executionOutcome: record.executionOutcome,
					containment: record.containment,
					exitCode: record.exitCode ?? null,
					signal: record.signal ?? null,
					receiptSettled: record.receiptSettled,
					delivered: record.delivered,
					recordedAtMs: record.recordedAtMs,
					evidenceUnavailable: record.evidenceUnavailable,
					evidenceUnavailableReason: record.evidenceUnavailableReason ?? null,
					reexecutionAllowed: false as const,
				})),
				records: persisted.map((record) => ({ ...record })),
			}
		},
	})
}

/**
 * The result of a settlement attempt.
 */
export type DurableSettlementResult =
	| { kind: "settled"; disposition: DurableJobLifecycleDisposition }
	| { kind: "already_settled"; disposition: DurableJobLifecycleDisposition }
	| { kind: "evidence_unavailable"; disposition: DurableJobLifecycleDisposition }
	/**
	 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2).
	 *
	 * The durable commit FAILED (or could not be verified). The
	 * authoritative backing is conserved and the observation
	 * obligation stays outstanding. A failed persistence attempt is
	 * NOT a successful durable settlement.
	 */
	| { kind: "persistence_failed"; disposition: DurableJobLifecycleDisposition }
	| { kind: "unknown_job"; jobId: string }

const DEFAULT_MAX_RECORDS = 256

/**
 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1).
 *
 * Whether a persistence sink's outcome is a PROMISE.
 *
 * The incumbent host persistence mechanism is asynchronous: its write
 * path is debounced, so a synchronous boolean cannot express "the
 * durable commit actually completed". A promise-returning sink must be
 * awaited to its ACTUAL COMPLETION BOUNDARY before the settlement may
 * be reported as successful.
 */
function isPromiseLike(outcome: unknown): outcome is Promise<undefined | boolean> {
	return typeof (outcome as { then?: unknown } | undefined)?.then === "function"
}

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
	private readonly persist:
		| ((snapshot: DurableJobLifecycleSnapshot) => undefined | boolean | Promise<undefined | boolean>)
		| undefined
	/**
	 * The number of settlement attempts whose persistence sink threw.
	 * Surfaced for diagnostics; the dispositions themselves stay
	 * consistent in memory.
	 */
	private persistenceFailureCount = 0
	private lastPersistenceFailureReason: string | null = null
	/**
	 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2).
	 *
	 * The OUTSTANDING GUARD per job: whether the observation authority
	 * for this job is still outstanding.
	 *
	 * The authority guard is what the bounded retention set must never
	 * evict, and what the host consults when deciding whether the
	 * observation obligation may be released. It is conserved across
	 * the persistence boundary.
	 */
	private readonly outstandingGuards = new Set<string>()
	/**
	 * The UNDELIVERED terminal evidence per job, retained until the
	 * fact actually reaches the model through the production delivery
	 * path.
	 */
	private readonly undeliveredEvidence = new Map<string, string>()

	constructor(options: DurableJobLifecycleStoreOptions = {}) {
		this.maxRecords = Math.max(1, options.maxRecords ?? DEFAULT_MAX_RECORDS)
		this.now = options.now ?? (() => Date.now())
		this.persist = options.persist
		// Recovery: restore the dispositions recorded before the host
		// restart. A restored disposition keeps its settlement and
		// delivery flags, so a fact is never re-delivered and never
		// re-settled.
		//
		// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2):
		// the restored record ALSO restores its OWNER IDENTITY, its
		// OUTSTANDING GUARD and its UNDELIVERED EVIDENCE, so a
		// recovered pending state still backs its delivery and
		// containment obligations after a host restart.
		const restored = options.restore?.()
		if (restored) {
			for (const disposition of restored.dispositions) {
				this.records.set(disposition.jobId, { ...disposition })
			}
			for (const record of restored.records ?? []) {
				if (record.authorityOutstanding) {
					this.outstandingGuards.add(record.jobId)
				}
				if (record.undeliveredEvidence) {
					this.undeliveredEvidence.set(record.jobId, record.undeliveredEvidence)
				}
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
			// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2):
			// the PERSISTED shape carries the OUTSTANDING GUARD and the
			// UNDELIVERED EVIDENCE alongside the disposition, so the
			// persistence boundary conserves the delivery and containment
			// obligations — not just the fact.
			records: Array.from(this.records.values()).map((d) => ({
				jobId: d.jobId,
				ownerSessionId: d.ownerSessionId,
				ownerTaskId: d.ownerTaskId,
				executionOutcome: d.executionOutcome,
				containment: d.containment,
				exitCode: d.exitCode,
				signal: d.signal,
				receiptSettled: d.receiptSettled,
				delivered: d.delivered,
				recordedAtMs: d.recordedAtMs,
				evidenceUnavailable: d.evidenceUnavailable,
				evidenceUnavailableReason: d.evidenceUnavailableReason,
				reexecutionAllowed: false as const,
				authorityOutstanding: this.outstandingGuards.has(d.jobId),
				undeliveredEvidence: this.undeliveredEvidence.get(d.jobId) ?? null,
			})),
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
			// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2):
			// the LAUNCH-TIME OWNER IDENTITY is conserved. A conflicting
			// duplicate event for the same job MUST NOT overwrite the
			// owner that already holds the obligation — otherwise a late
			// or foreign terminal event could steal the job's ownership
			// and release another owner's authority.
			ownerSessionId: previous?.ownerSessionId ?? input.ownerSessionId,
			ownerTaskId: previous?.ownerTaskId ?? input.ownerTaskId,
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
		// The observation authority for a job is OUTSTANDING from the
		// moment the job is admitted, and it stays outstanding until an
		// authorized reconciliation releases it. Recording the terminal
		// fact does NOT release it.
		this.outstandingGuards.add(input.jobId)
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
	 *
	 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2) — THE
	 * REQUIRED ORDERING:
	 *
	 *     terminal fact → successful durable commit → authorized
	 *     reconciliation.
	 *
	 * The predecessor set `receiptSettled = true` BEFORE the
	 * persistence attempt and returned `settled` even when the sink
	 * threw. That reported a successful durable settlement for a fact
	 * that was never durably committed, and it let the host release the
	 * observation authority against an authoritative backing that had
	 * been silently discarded.
	 *
	 * The settlement is therefore a TWO-PHASE operation:
	 *
	 *   1. The candidate disposition is PREPARED (the flag is applied
	 *      to a COPY, not to the retained record).
	 *   2. The durable commit is ATTEMPTED. Only a VERIFIED successful
	 *      commit promotes the copy into the retained record.
	 *
	 * If the commit fails or cannot be verified, the retained record
	 * is left UNSETTLED — the authoritative backing is conserved, the
	 * observation obligation stays outstanding, and the caller is told
	 * the settlement FAILED so it can retry rather than release
	 * authority it has not earned.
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
		// PHASE 1 — prepare the candidate on a COPY. The retained
		// record is untouched until the commit is proven.
		const candidate: DurableJobLifecycleDisposition = { ...existing, receiptSettled: true }
		// PHASE 2 — attempt the durable commit against the candidate.
		const committed = this.commitDurably(candidate)
		if (!committed) {
			// The durable commit did NOT succeed (or could not be
			// verified). The retained record stays UNSETTLED: the
			// authoritative backing is conserved and the obligation
			// stays outstanding. A failed settlement is NOT a
			// successful durable settlement.
			return { kind: "persistence_failed", disposition: { ...existing } }
		}
		// PHASE 3 — the commit is proven; promote the candidate into
		// the retained record.
		existing.receiptSettled = true
		return { kind: "settled", disposition: { ...existing } }
	}

	/**
	 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1).
	 *
	 * ASYNCHRONOUS settlement of the durable receipt.
	 *
	 * The PRODUCTION persistence adapter is bound to the incumbent host
	 * persistence mechanism, whose write path is DEBOUNCED and therefore
	 * ASYNCHRONOUS. A synchronous `settleReceipt` cannot express "the
	 * durable commit actually completed": at best it observes that the
	 * write was ENQUEUED. This seam binds the settlement to the
	 * incumbent mechanism's ACTUAL successful completion boundary — the
	 * promise the adapter returns resolves only when the durable commit
	 * has actually completed.
	 *
	 * The discipline is identical to the synchronous path: the candidate
	 * is prepared on a COPY, the durable commit is ATTEMPTED and AWAITED,
	 * and only a RESOLVED commit promotes the candidate into the
	 * retained record. A REJECTED commit conserves the authoritative
	 * backing, keeps the obligation OUTSTANDING and reports
	 * `persistence_failed`.
	 */
	async settleReceiptAsync(jobId: string): Promise<DurableSettlementResult> {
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
			// disposition — never as a success.
			return { kind: "evidence_unavailable", disposition: { ...existing } }
		}
		const candidate: DurableJobLifecycleDisposition = { ...existing, receiptSettled: true }
		const committed = await this.commitDurablyAsync(candidate)
		if (!committed) {
			return { kind: "persistence_failed", disposition: { ...existing } }
		}
		existing.receiptSettled = true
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
		// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2):
		// the same verified-commit discipline as the settlement path. The
		// candidate is prepared on a copy and promoted ONLY after the
		// durable commit is proven, so a failed persistence attempt
		// never reports a successful durable settlement.
		const candidate: DurableJobLifecycleDisposition = {
			...existing,
			evidenceUnavailable: true,
			evidenceUnavailableReason: reason,
			receiptSettled: true,
		}
		if (!this.commitDurably(candidate)) {
			// The commit failed: the retained record is unchanged, so the
			// authoritative backing is conserved and the obligation stays
			// outstanding.
			return undefined
		}
		existing.evidenceUnavailable = true
		existing.evidenceUnavailableReason = reason
		existing.receiptSettled = true
		return { ...existing }
	}

	/**
	 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1).
	 *
	 * ASYNCHRONOUS EXPLICIT unavailable-evidence disposition — the
	 * truthful, bounded, non-success terminal blocking disposition for
	 * a job whose terminal fact can never be recovered.
	 *
	 * It records WHY the evidence is unavailable and settles the
	 * observation as settled-without-evidence so the completion gate can
	 * block terminally instead of looping. The disposition is promoted
	 * into the retained record ONLY after the durable commit is proven.
	 */
	async recordEvidenceUnavailableAsync(jobId: string, reason: string): Promise<DurableJobLifecycleDisposition | undefined> {
		const existing = this.records.get(jobId)
		if (!existing) {
			return undefined
		}
		const candidate: DurableJobLifecycleDisposition = {
			...existing,
			evidenceUnavailable: true,
			evidenceUnavailableReason: reason,
			receiptSettled: true,
		}
		if (!(await this.commitDurablyAsync(candidate))) {
			// The commit failed: the retained record is unchanged, so the
			// authoritative backing is conserved and the obligation stays
			// outstanding.
			return undefined
		}
		existing.evidenceUnavailable = true
		existing.evidenceUnavailableReason = reason
		existing.receiptSettled = true
		return { ...existing }
	}

	/**
	 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1).
	 *
	 * ASYNCHRONOUS delivery acknowledgement — the fact has actually
	 * reached the model.
	 *
	 * The delivery flag is promoted only after the durable commit is
	 * proven, and the UNDELIVERED EVIDENCE is dropped only then: a fact
	 * is never marked delivered against a commit that did not happen.
	 */
	async markDeliveredAsync(jobId: string): Promise<boolean> {
		const existing = this.records.get(jobId)
		if (!existing) {
			return false
		}
		if (existing.delivered) {
			return false
		}
		const candidate: DurableJobLifecycleDisposition = { ...existing, delivered: true }
		if (!(await this.commitDurablyAsync(candidate))) {
			// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-2): the delivery
			// acknowledgement failure must PROPAGATE to the caller.
			//
			// The predecessor's `markDelivered` returned `false` on a
			// failed commit and the coordinator's `markDurablyDelivered`
			// ignored the return value — so the failure was SILENT: the
			// host never learned that the delivery could not be
			// recorded, and the decision sink never received the
			// `durable_delivery_tracking_failed` report.
			//
			// The failure is now surfaced as a REJECTION, so the
			// coordinator's existing failure path reports it through the
			// incumbent decision sink. The fact stays undelivered and
			// the retained undelivered evidence survives.
			const reason = this.lastPersistenceFailureReason ?? "durable_delivery_commit_failed"
			throw new Error(reason)
		}
		existing.delivered = true
		this.undeliveredEvidence.delete(jobId)
		return true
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
		// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2):
		// the delivery flag is promoted only after the durable commit is
		// proven, and the UNDELIVERED EVIDENCE is dropped only then — a
		// fact is never marked delivered against a commit that did not
		// happen.
		const candidate: DurableJobLifecycleDisposition = { ...existing, delivered: true }
		if (!this.commitDurably(candidate)) {
			return false
		}
		existing.delivered = true
		this.undeliveredEvidence.delete(jobId)
		return true
	}

	/**
	 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C3/C2).
	 *
	 * Record the UNDELIVERED terminal evidence for a job — the fact's
	 * payload that has not yet reached the model through the production
	 * delivery path.
	 *
	 * The evidence is retained until the fact is ACTUALLY delivered, so
	 * the release of the notification authority can never precede the
	 * retention of the evidence it carries.
	 */
	retainUndeliveredEvidence(jobId: string, evidence: string): void {
		if (!evidence) {
			return
		}
		this.undeliveredEvidence.set(jobId, evidence)
		// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1): the retained
		// evidence is an OBLIGATION the persistence boundary must carry,
		// so it is persisted with the rest of the durable state. Without
		// this the evidence existed only in memory and was LOST on a host
		// restart — the recovered host could no longer deliver the
		// terminal fact the obligation still backs.
		this.persistSafely()
	}

	/**
	 * The undelivered terminal evidence for a job, when one is retained.
	 */
	undeliveredEvidenceFor(jobId: string): string | null {
		return this.undeliveredEvidence.get(jobId) ?? null
	}

	/**
	 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-2) — REMOVED.
	 *
	 * The predecessor exposed `releaseOutstandingAuthority` as a PUBLIC
	 * method that released the OUTSTANDING observation authority for a
	 * job. It was the DANGEROUS half of the containment-guard defect:
	 * the `containment_failed` settlement path called it, so the
	 * authoritative containment guard was released against an UNPROVEN
	 * containment — the owned process group may still have been ALIVE.
	 *
	 * After the P0-2 repair the `containment_failed` settlement path
	 * releases NEITHER authority: the coordinator's observation
	 * authority survives (so the completion barrier's
	 * `irrecoverableObservationJobIdsForOwner` intersection stays
	 * non-empty) and the durable outstanding authority survives (so the
	 * guard's backing is not reclaimed).
	 *
	 * There is deliberately NO replacement method here. The guard is
	 * retired only by the AUTHORIZED reconciliation — the observation
	 * being actually settled or observed — and that authority is the
	 * incumbent coordinator's, not a public release surface on the
	 * store. Introducing a second lifecycle authority is exactly what
	 * this repair forbids.
	 */

	/**
	 * Whether the observation authority for a job is still outstanding.
	 */
	isAuthorityOutstanding(jobId: string): boolean {
		return this.outstandingGuards.has(jobId)
	}

	/**
	 * The jobs whose observation authority is still outstanding.
	 */
	outstandingAuthorityJobIds(): string[] {
		return Array.from(this.outstandingGuards)
	}

	/**
	 * Whether a fact has already been delivered.
	 */
	isDelivered(jobId: string): boolean {
		return this.records.get(jobId)?.delivered ?? false
	}

	/**
	 * The bounded-FIFO eviction. A record that still backs an
	 * outstanding obligation is NEVER evicted: it is the load-bearing
	 * backing of a live obligation.
	 *
	 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2): the
	 * eviction conserves BOTH obligation kinds:
	 *
	 *   - the receipt is NOT settled (the terminal fact is not durably
	 *     accounted for), and
	 *   - the observation AUTHORITY is still outstanding (the delivery
	 *     or containment obligation is still live).
	 *
	 * A record that is settled but still backs an undelivered fact or
	 * an outstanding containment guard is NEVER reclaimed either.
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
			if (this.outstandingGuards.has(jobId)) {
				// The observation authority is still outstanding: the
				// delivery or containment obligation is still live, so
				// the record is still required. Never reclaimed.
				continue
			}
			if (this.undeliveredEvidence.has(jobId)) {
				// The evidence has not reached the model yet. The record
				// is still required by the delivery obligation.
				continue
			}
			this.records.delete(jobId)
		}
	}

	/**
	 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2).
	 *
	 * Attempt a DURABLE COMMIT of the candidate disposition and report
	 * whether the commit was PROVEN successful.
	 *
	 * The discipline:
	 *
	 *   - With NO persistence sink bound, the store is a pure in-memory
	 *     authority: there is no durable commit to prove, so the commit
	 *     is INHERENTLY unverified. The store reports `true` in that
	 *     case because the host deliberately chose the in-memory
	 *     boundary — but the PRODUCTION host always binds a sink, so
	 *     the production path is always verified.
	 *
	 *   - With a bound sink, the commit is proven ONLY when the sink
	 *     returns `true` explicitly. A sink that returns `undefined`
	 *     (the legacy `void` contract) did NOT prove the commit and is
	 *     treated as UNVERIFIED — the settlement is refused rather
	 *     than reported as durable.
	 *
	 *   - A sink that THROWS is a failed commit. It is caught, counted
	 *     and reported; the authoritative backing is NOT discarded.
	 */
	/**
	 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1).
	 *
	 * Attempt a DURABLE COMMIT of the candidate disposition against an
	 * ASYNCHRONOUS sink and report whether the commit was PROVEN
	 * successful at the sink's ACTUAL COMPLETION BOUNDARY.
	 *
	 * A sink that returns a promise is awaited: the commit is proven
	 * only when the promise RESOLVES. A promise that REJECTS is a failed
	 * commit — the authoritative backing is conserved and the obligation
	 * stays outstanding.
	 */
	private async commitDurablyAsync(candidate: DurableJobLifecycleDisposition): Promise<boolean> {
		if (!this.persist) {
			// No bound sink: the in-memory boundary. The host chose
			// it explicitly, so the commit is accepted.
			return true
		}
		const previousRecord = this.records.get(candidate.jobId)
		const previousGuard = this.outstandingGuards.has(candidate.jobId)
		const previousEvidence = this.undeliveredEvidence.get(candidate.jobId)
		// Stage the candidate INTO the retained set so the snapshot
		// the sink receives carries the candidate's state.
		this.records.set(candidate.jobId, candidate)
		try {
			const outcome = this.persist(this.snapshot())
			if (isPromiseLike(outcome)) {
				const resolved = await outcome
				if (resolved === true) {
					return true
				}
				// A resolved-but-unverified commit (the legacy `void`
				// contract) did NOT prove the commit.
				this.restoreBacking(previousRecord, previousGuard, previousEvidence, candidate.jobId)
				this.persistenceFailureCount += 1
				this.lastPersistenceFailureReason = "durable_commit_unverified"
				return false
			}
			if (outcome === true) {
				return true
			}
			this.restoreBacking(previousRecord, previousGuard, previousEvidence, candidate.jobId)
			this.persistenceFailureCount += 1
			this.lastPersistenceFailureReason = "durable_commit_unverified"
			return false
		} catch (error) {
			// A failed commit: the authoritative backing is conserved.
			this.restoreBacking(previousRecord, previousGuard, previousEvidence, candidate.jobId)
			this.persistenceFailureCount += 1
			this.lastPersistenceFailureReason = error instanceof Error ? error.message : String(error)
			return false
		}
	}

	private commitDurably(candidate: DurableJobLifecycleDisposition): boolean {
		if (!this.persist) {
			// No bound sink: the in-memory boundary. The host chose
			// it explicitly, so the commit is accepted.
			return true
		}
		const previousRecord = this.records.get(candidate.jobId)
		const previousGuard = this.outstandingGuards.has(candidate.jobId)
		const previousEvidence = this.undeliveredEvidence.get(candidate.jobId)
		// Stage the candidate INTO the retained set so the snapshot
		// the sink receives carries the candidate's state.
		this.records.set(candidate.jobId, candidate)
		try {
			const outcome = this.persist(this.snapshot())
			// ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1): an ASYNCHRONOUS
			// sink cannot report a synchronous durable commit. The
			// incumbent host persistence mechanism is debounced and
			// asynchronous, so the sink returns a PROMISE that resolves
			// at the mechanism's ACTUAL successful completion boundary.
			//
			// A promise-returning sink is therefore NOT a successful
			// commit: the settlement is reported as FAILED (the
			// authoritative backing is conserved and the obligation
			// stays outstanding) and the caller must await the
			// asynchronous commit through the store's async seam
			// (`settleReceiptAsync` / `recordEvidenceUnavailableAsync`
			// / `markDeliveredAsync`) so the acknowledgement is bound
			// to the real completion boundary.
			if (isPromiseLike(outcome)) {
				this.restoreBacking(previousRecord, previousGuard, previousEvidence, candidate.jobId)
				this.persistenceFailureCount += 1
				this.lastPersistenceFailureReason = "durable_commit_async_unverified"
				return false
			}
			if (outcome === true) {
				return true
			}
			// UNVERIFIED commit: restore the retained backing.
			this.restoreBacking(previousRecord, previousGuard, previousEvidence, candidate.jobId)
			this.persistenceFailureCount += 1
			this.lastPersistenceFailureReason = "durable_commit_unverified"
			return false
		} catch (error) {
			// A failed commit: the authoritative backing is conserved.
			this.restoreBacking(previousRecord, previousGuard, previousEvidence, candidate.jobId)
			this.persistenceFailureCount += 1
			this.lastPersistenceFailureReason = error instanceof Error ? error.message : String(error)
			return false
		}
	}

	/**
	 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1).
	 *
	 * Restore the AUTHORITATIVE BACKING that a failed (or unverifiable)
	 * durable commit must conserve: the retained disposition, the
	 * OUTSTANDING GUARD and the UNDELIVERED EVIDENCE.
	 *
	 * A failed commit must never leave the store looking as though the
	 * obligation had been satisfied: the backing stays exactly as it
	 * was before the candidate was staged, so the host keeps the
	 * obligation outstanding and the completion barrier keeps holding.
	 */
	private restoreBacking(
		previousRecord: DurableJobLifecycleDisposition | undefined,
		previousGuard: boolean,
		previousEvidence: string | undefined,
		jobId: string,
	): void {
		if (previousRecord) {
			this.records.set(jobId, previousRecord)
		} else {
			this.records.delete(jobId)
		}
		if (!previousGuard) {
			this.outstandingGuards.delete(jobId)
		}
		if (previousEvidence === undefined) {
			this.undeliveredEvidence.delete(jobId)
		} else {
			this.undeliveredEvidence.set(jobId, previousEvidence)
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
