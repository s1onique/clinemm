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

import type {
	DurableAdmissionDurability,
	DurableContainmentVerdict,
	DurableJobAdmissionPersistedRecord,
	DurableJobExecutionOutcome,
	DurableJobLifecyclePersistedRecord,
	DurableJobPersistedLifecycleEntry,
} from "@shared/storage/durable-job-lifecycle"
import type { CommandJobState } from "./command-job-manager"

export type {
	DurableAdmissionDurability,
	DurableContainmentVerdict,
	DurableJobAdmissionPersistedRecord,
	DurableJobExecutionOutcome,
	DurableJobLifecyclePersistedRecord,
	DurableJobPersistedLifecycleEntry,
} from "@shared/storage/durable-job-lifecycle"

/**
 * Whether a persisted lifecycle entry is a DURABLE ADMISSION FACT.
 *
 * Legacy entries carry no `recordKind` and are DISPOSITION records. The guard
 * is structural so a corrupted or foreign entry can never be misread as an
 * admission fact.
 */
export function isDurableJobAdmissionRecord(entry: unknown): entry is DurableJobAdmissionPersistedRecord {
	const candidate = entry as
		| {
				recordKind?: unknown
				jobId?: unknown
				ownerSessionId?: unknown
				ownerTaskId?: unknown
				admissionIdentity?: unknown
				admittedAtMs?: unknown
				reexecutionAllowed?: unknown
		  }
		| undefined
	return (
		!!candidate &&
		candidate.recordKind === "admission" &&
		typeof candidate.jobId === "string" &&
		candidate.jobId.length > 0 &&
		typeof candidate.ownerSessionId === "string" &&
		candidate.ownerSessionId.length > 0 &&
		// ACT-CLINEMM-DHP-03-04-C1 (R7): the OPTIONAL identity fields may be
		// absent, but when present they must be the RIGHT basic shape — an
		// absent value is conserved as absent and never coerced.
		(candidate.ownerTaskId === undefined || typeof candidate.ownerTaskId === "string") &&
		(candidate.admissionIdentity === undefined || typeof candidate.admissionIdentity === "string") &&
		// The COMPLETE admission schema. A record that is missing its
		// admission timestamp, or that GRANTS re-execution, is MALFORMED and
		// is REJECTED rather than read back as a certified admission fact.
		typeof candidate.admittedAtMs === "number" &&
		Number.isFinite(candidate.admittedAtMs) &&
		candidate.reexecutionAllowed === false
	)
}

/**
 * ACT-CLINEMM-DHP-03-04-C1.
 *
 * Whether a persisted entry CLAIMS to be an admission record — regardless of
 * whether that claim is structurally valid.
 *
 * This is the discrimination the disposition projection needs: a malformed
 * admission claim must NEVER be re-interpreted as a terminal disposition, and
 * it is not a valid admission fact either. It is conservatively DROPPED.
 */
function isAdmissionRecordClaim(entry: unknown): boolean {
	const candidate = entry as { recordKind?: unknown } | undefined
	return !!candidate && candidate.recordKind === "admission"
}

/**
 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02 (DJO-C2).
 *
 * The host-owned execution outcome vocabulary and the shared, host-agnostic
 * persisted-record vocabulary are kept BIDIRECTIONALLY ASSIGNABLE.
 *
 * The persisted record is declared in the shared type layer (so the
 * webview compilation unit can resolve it), while the host remains the
 * authority for the job's execution outcome. The two unions carry the same
 * members, so the host can hand a `CommandJobState` to the persisted
 * record and read a persisted record's outcome back as a `CommandJobState`
 * — with no cast and no lossy widening.
 *
 * These two assertions are the MACHINE-CHECKABLE form of that claim: if a
 * member is ever added to one union and not the other, the base compile
 * fails here rather than silently widening the persisted schema.
 */
type _HostOutcomeIsAssignableToSharedOutcome = CommandJobState extends DurableJobExecutionOutcome ? true : never
type _SharedOutcomeIsAssignableToHostOutcome = DurableJobExecutionOutcome extends CommandJobState ? true : never
const _hostOutcomeIsAssignableToSharedOutcome: _HostOutcomeIsAssignableToSharedOutcome = true
const _sharedOutcomeIsAssignableToHostOutcome: _SharedOutcomeIsAssignableToHostOutcome = true
void _hostOutcomeIsAssignableToSharedOutcome
void _sharedOutcomeIsAssignableToHostOutcome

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
	/**
	 * ACT-CLINEMM-DHP-03-04.
	 *
	 * OPTIONAL restoration source for DURABLE ADMISSION FACTS.
	 *
	 * This is DELIBERATELY SEPARATE from `restore`: `restore` rehydrates
	 * LIVE observation authority (guards, undelivered evidence), which the
	 * production host has not qualified and therefore does not opt into.
	 * An ADMISSION FACT carries NO authority at all, so reading it back
	 * never claims authority — it only reconstructs a historical fact.
	 */
	readonly restoreAdmissions?: () => readonly DurableJobAdmissionPersistedRecord[] | undefined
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
	 *
	 * ACT-CLINEMM-DHP-03-04: the SAME array also carries the DURABLE
	 * ADMISSION FACTS (`recordKind: "admission"`). One array, one key,
	 * one persistence authority — the admission fact rides the incumbent
	 * lifecycle record shape rather than opening a second source of truth.
	 */
	readonly records?: readonly DurableJobPersistedLifecycleEntry[]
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
	readPersisted: () => readonly DurableJobPersistedLifecycleEntry[] | undefined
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
	writePersisted: (records: readonly DurableJobPersistedLifecycleEntry[]) => boolean | Promise<boolean>
	/**
	 * The clock.
	 */
	now?: () => number
	/**
	 * The maximum number of retained dispositions.
	 */
	maxRecords?: number
	/**
	 * ACT-CLINEMM-DJO-01 (P0-3) — OPT-IN cross-restart RECONSTRUCTION.
	 *
	 * The durable records are ALWAYS written (they are the host's audit
	 * of what it observed). Rehydrating them into a LIVE authority on
	 * construction is a SEPARATE, stronger claim, and it is only sound
	 * when the host ALSO re-installs each recovered obligation into the
	 * structures that actually enforce it — the coordinator's markers /
	 * held terminal results, which the completion barrier and
	 * `command_status` consult.
	 *
	 * The production host does NOT do that yet, and it does not retain
	 * the delivery evidence across a restart either. A store that
	 * rehydrated records into `outstandingGuards` alone would therefore
	 * claim an observation authority that NOTHING enforces — an
	 * unqualified second durability authority. Reconstruction is
	 * therefore opt-in and the production wiring does not opt in:
	 * in-process accounting and the containment guard are qualified,
	 * cross-restart recovery is DEFERRED.
	 */
	recoverOnConstruction?: boolean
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
			const records: DurableJobPersistedLifecycleEntry[] = (snapshot.records ?? []).map((record) => ({ ...record }))
			return dependencies.writePersisted(records)
		},
		// ACT-CLINEMM-DHP-03-04: the ADMISSION FACTS are read back through
		// the SAME incumbent persistence key — always, and independently of
		// the opt-in live-authority recovery, because an admission fact
		// carries no authority. Only structural admission records qualify;
		// everything else stays a disposition.
		restoreAdmissions: () => {
			const persisted = dependencies.readPersisted()
			if (!persisted || persisted.length === 0) {
				return undefined
			}
			const admissions = persisted.filter((record) => isDurableJobAdmissionRecord(record))
			return admissions.length === 0 ? undefined : admissions
		},
		restore:
			dependencies.recoverOnConstruction === true
				? () => {
						const persisted = dependencies.readPersisted()
						if (!persisted || persisted.length === 0) {
							return undefined
						}
						// Rebuild the snapshot shape from the persisted records so
						// the store's own restore path rehydrates the dispositions,
						// the outstanding guards and the undelivered evidence.
						//
						// ACT-CLINEMM-DHP-03-04: an ADMISSION record is restored as
						// an admission fact ONLY. It is filtered out of the
						// disposition projection so a recorded admission can never
						// be rehydrated as an execution/terminal outcome.
						//
						// ACT-CLINEMM-DHP-03-04-C2 (R1/P0): the disposition
						// projection is the FIRST authoritative classification
						// boundary, and it must use the ADMISSION-CLAIM
						// discrimination — NOT the complement of the VALID
						// admission predicate. A malformed record that CLAIMS the
						// admission kind (recordKind === "admission") but fails
						// the admission schema is rejected by
						// `isDurableJobAdmissionRecord`, and projecting it with the
						// complement of that VALID predicate would re-interpret a
						// rejected admission claim as a terminal disposition. The
						// three categories are thereby disjoint: valid admission
						// contributes only admission evidence, a legitimate
						// disposition contributes only terminal evidence, and a
						// rejected/unrecognized admission claim contributes
						// NEITHER.
						const dispositionRecords = persisted.filter(
							(record): record is DurableJobLifecyclePersistedRecord => !isAdmissionRecordClaim(record),
						)
						return {
							version: 1,
							dispositions: dispositionRecords.map((record) => ({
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
					}
				: undefined,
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

/**
 * ACT-CLINEMM-DHP-03-04.
 *
 * The result of recording an AUTHORITATIVE ADMISSION fact.
 *
 *   - `admitted`            — the admission fact was durably recorded (the
 *                             incumbent persistence ACKNOWLEDGED the commit).
 *   - `already_admitted`    — the SAME occurrence/owner admission was already
 *                             durably recorded (idempotent repeat).
 *   - `persistence_failed`  — the occurrence was accepted in memory but the
 *                             durable commit was NOT acknowledged; no durable
 *                             admission fact exists.
 *   - `identity_conflict`   — a DIFFERENT owner already holds this occurrence
 *                             id; the incumbent admission identity is conserved.
 */
export type DurableAdmissionRecordResult =
	| { kind: "admitted"; admission: DurableJobAdmissionPersistedRecord; durability: DurableAdmissionDurability }
	| { kind: "already_admitted"; admission: DurableJobAdmissionPersistedRecord; durability: DurableAdmissionDurability }
	| { kind: "persistence_failed"; admission: DurableJobAdmissionPersistedRecord; durability: DurableAdmissionDurability }
	| { kind: "identity_conflict"; admission: DurableJobAdmissionPersistedRecord; durability: DurableAdmissionDurability }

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
	private readonly undeliveredEvidence = new Map<string, string>()
	/**
	 * ACT-CLINEMM-DHP-03-04.
	 *
	 * The DURABLE ADMISSION FACTS: the authoritative acceptance of one
	 * background-job occurrence, keyed to the EXACT owning occurrence.
	 * The fact carries NO execution authority.
	 */
	private readonly admissions = new Map<string, DurableJobAdmissionPersistedRecord>()
	/**
	 * ACT-CLINEMM-DHP-03-04.
	 *
	 * Whether the durable commit of that exact admission fact was
	 * ACKNOWLEDGED by the incumbent persistence mechanism.
	 */
	private readonly admissionDurability = new Map<string, DurableAdmissionDurability>()
	/**
	 * ACT-CLINEMM-DJO-01 (P0-1): the jobs whose RECEIPT SETTLEMENT is
	 * currently in flight.
	 *
	 * A settlement is a two-phase operation whose second phase is an
	 * AWAITED durable commit. Before this guard, a second settlement for
	 * the same job could start while the first commit was still
	 * unresolved; both then published `settled` for a commit that had
	 * not happened. A concurrent duplicate now gets the honest
	 * non-success answer (`persistence_failed`) immediately: nothing has
	 * been durably committed yet, so nothing may be reported as settled.
	 */
	private readonly inFlightSettlements = new Set<string>()
	/**
	 * ACT-CLINEMM-DJO-01 (P0-1): the serialization state of durable
	 * WRITES.
	 *
	 * Lifecycle mutations and their persistence are serialized: at most
	 * ONE durable commit is in flight at a time, and a commit that
	 * arrives while another is in flight waits for it. Without this, two
	 * interleaved mutations could each await their own sink write, and
	 * the EARLIER (possibly failing) write could complete after the
	 * later one and publish a stale snapshot over newer committed state.
	 *
	 * The serialization never delays the FIRST (idle) commit: when no
	 * write is in flight the operation starts synchronously, so the
	 * sink still observes the commit at the mutation's own call site.
	 */
	private writeInFlight = false
	private readonly writeWaiters: Array<() => void> = []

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
		// ACT-CLINEMM-DHP-03-04: ADMISSION FACTS are reconstructed from the
		// incumbent persisted evidence INDEPENDENTLY of the opt-in
		// live-authority restore. An admission fact grants nothing, so
		// reading it back is safe even when live authority is not rehydrated.
		const restoredAdmissions = options.restoreAdmissions?.()
		if (restoredAdmissions) {
			for (const record of restoredAdmissions) {
				this.restoreAdmissionRecord(record)
			}
		}
		const restored = options.restore?.()
		if (restored) {
			for (const disposition of restored.dispositions) {
				this.records.set(disposition.jobId, { ...disposition })
			}
			for (const record of restored.records ?? []) {
				// ACT-CLINEMM-DHP-03-04: a persisted ADMISSION fact is
				// restored as an admission fact ONLY — it never becomes a
				// disposition, never establishes execution and never
				// re-admits the occurrence. The fact was restored from a
				// COMMITTED artifact, so its durability is acknowledged.
				// ACT-CLINEMM-DHP-03-04-C1: a malformed admission CLAIM is
				// dropped (neither admission fact nor disposition), and a
				// conflicting duplicate conserves the incumbent identity.
				if (isDurableJobAdmissionRecord(record)) {
					this.restoreAdmissionRecord(record)
					continue
				}
				if (isAdmissionRecordClaim(record)) {
					continue
				}
				if (record.authorityOutstanding) {
					this.outstandingGuards.add(record.jobId)
				}
				if (record.undeliveredEvidence) {
					this.undeliveredEvidence.set(record.jobId, record.undeliveredEvidence)
				}
			}
		}
		// ACT-CLINEMM-DHP-03-04-C1: bound the RESTORED admission set by the
		// incumbent retention policy. Construction itself never persists (a
		// read must not mutate the artifact); the next commit writes the
		// bounded snapshot.
		this.evictExcessAdmissions()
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
	/**
	 * The durable snapshot, for the host to persist.
	 *
	 * ACT-CLINEMM-DJO-01 (P0-1): the snapshot may be built WITH A
	 * CANDIDATE — the uncommitted disposition a commit is about to
	 * attempt. The candidate is written into the SNAPSHOT ONLY; the
	 * retained record is never mutated before the commit is proven, so
	 * no authoritative reader can observe an uncommitted candidate.
	 */
	snapshot(
		candidate?: DurableJobLifecycleDisposition,
		admissionCandidate?: DurableJobAdmissionPersistedRecord,
	): DurableJobLifecycleSnapshot {
		const dispositions = this.dispositionsIncluding(candidate)
		const dispositionRecords: DurableJobPersistedLifecycleEntry[] = dispositions.map((d) => ({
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
		}))
		return {
			version: 1,
			dispositions,
			// ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-01 (C2):
			// the PERSISTED shape carries the OUTSTANDING GUARD and the
			// UNDELIVERED EVIDENCE alongside the disposition, so the
			// persistence boundary conserves the delivery and containment
			// obligations — not just the fact.
			//
			// ACT-CLINEMM-DHP-03-04: the SAME array carries the DURABLE
			// ADMISSION FACTS. Only an ACKNOWLEDGED admission fact is
			// written; an unacknowledged in-memory acceptance is NOT
			// promoted to a persisted fact by an unrelated later commit.
			records: [...dispositionRecords, ...this.admissionRecordsIncluding(admissionCandidate)],
		}
	}

	/**
	 * ACT-CLINEMM-DHP-03-04.
	 *
	 * The persisted ADMISSION records: every ACKNOWLEDGED admission fact,
	 * plus the candidate currently being committed (if any). A pending
	 * (unacknowledged) admission is deliberately NOT projected into the
	 * persisted shape — it is an in-memory acceptance, not a durable fact.
	 */
	private admissionRecordsIncluding(
		candidate: DurableJobAdmissionPersistedRecord | undefined,
	): DurableJobAdmissionPersistedRecord[] {
		const records: DurableJobAdmissionPersistedRecord[] = []
		for (const [jobId, fact] of this.admissions) {
			if (this.admissionDurability.get(jobId) === "acknowledged_recorded") {
				records.push({ ...fact })
			}
		}
		if (candidate && !records.some((r) => r.jobId === candidate.jobId)) {
			records.push({ ...candidate })
		}
		return records
	}

	/**
	 * The retained dispositions in stable insertion order, with the
	 * candidate substituted for the job it targets. Pure: it never
	 * mutates the retained set.
	 */
	private dispositionsIncluding(candidate: DurableJobLifecycleDisposition | undefined): DurableJobLifecycleDisposition[] {
		const dispositions: DurableJobLifecycleDisposition[] = []
		let replaced = false
		for (const disposition of this.records.values()) {
			if (candidate && disposition.jobId === candidate.jobId) {
				dispositions.push({ ...candidate })
				replaced = true
				continue
			}
			dispositions.push({ ...disposition })
		}
		if (candidate && !replaced) {
			dispositions.push({ ...candidate })
		}
		return dispositions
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
	/**
	 * ACT-CLINEMM-DJO-01 (P0-2) — THE SYNCHRONOUS SETTLEMENT IS GONE.
	 *
	 * The predecessor exposed `settleReceipt(jobId)` as a SYNCHRONOUS
	 * settlement. The production persistence adapter is bound to the
	 * incumbent host mechanism, whose write path is DEBOUNCED and
	 * therefore ASYNCHRONOUS, so a synchronous settlement can at best
	 * observe that a write was ENQUEUED — never that it was committed.
	 * Keeping it exposed meant a second, weaker settlement authority
	 * existed next to the real one.
	 *
	 * Production never called it (the only call sites were tests), so it
	 * is REMOVED and the ASYNCHRONOUS seam below is the single
	 * settlement authority.
	 */

	/**
	 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR (P0-1).
	 *
	 * ASYNCHRONOUS settlement of the durable receipt.
	 *
	 * The PRODUCTION persistence adapter is bound to the incumbent host
	 * persistence mechanism, whose write path is DEBOUNCED and therefore
	 * ASYNCHRONOUS. It binds the settlement to the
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
		if (this.inFlightSettlements.has(jobId)) {
			// ACT-CLINEMM-DJO-01 (P0-1): a settlement for this job is
			// ALREADY in flight and its commit is NOT yet proven. A
			// concurrent duplicate must not start a second commit and
			// must not report a durable settlement: nothing has been
			// committed, so the honest answer is a NON-success result
			// and the obligation stays outstanding.
			return { kind: "persistence_failed", disposition: { ...existing } }
		}
		this.inFlightSettlements.add(jobId)
		try {
			const candidate: DurableJobLifecycleDisposition = { ...existing, receiptSettled: true }
			if (
				!(await this.commitDurablyAsync(candidate, undefined, () => {
					// ACT-CLINEMM-DHP-03-04-C3: the retained-record promotion of
					// the acknowledged settlement is published INSIDE the same
					// serialized transition — before the exclusive section hands
					// off to a queued successor — so a successor snapshot
					// conserves the acknowledged settlement fact. It still
					// happens strictly AFTER the acknowledged commit: a failed
					// commit promotes nothing.
					existing.receiptSettled = true
				}))
			) {
				return { kind: "persistence_failed", disposition: { ...existing } }
			}
			return { kind: "settled", disposition: { ...existing } }
		} finally {
			this.inFlightSettlements.delete(jobId)
		}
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
	/**
	 * ACT-CLINEMM-DJO-01 (P0-2): the SYNCHRONOUS unavailable-evidence
	 * disposition is REMOVED for the same reason as the synchronous
	 * settlement — a debounced sink cannot acknowledge a commit
	 * synchronously. `recordEvidenceUnavailableAsync` is the single
	 * authority.
	 */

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
		if (
			!(await this.commitDurablyAsync(candidate, undefined, () => {
				// ACT-CLINEMM-DHP-03-04-C3: publication inside the serialized
				// transition (see commitDurablyAsync).
				existing.evidenceUnavailable = true
				existing.evidenceUnavailableReason = reason
				existing.receiptSettled = true
			}))
		) {
			// The commit failed: the retained record is unchanged, so the
			// authoritative backing is conserved and the obligation stays
			// outstanding.
			return undefined
		}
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
		if (
			!(await this.commitDurablyAsync(candidate, undefined, () => {
				// ACT-CLINEMM-DHP-03-04-C3: publication inside the serialized
				// transition (see commitDurablyAsync).
				existing.delivered = true
				this.undeliveredEvidence.delete(jobId)
			}))
		) {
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
	/**
	 * ACT-CLINEMM-DJO-01 (P0-2): the SYNCHRONOUS delivery
	 * acknowledgement is REMOVED. `markDeliveredAsync` is the single
	 * delivery authority: a fact is marked delivered only against an
	 * ACKNOWLEDGED durable commit, and a failed acknowledgement
	 * PROPAGATES to the caller instead of being reported as a `false`
	 * return the caller could ignore.
	 */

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
	private async commitDurablyAsync(
		candidate: DurableJobLifecycleDisposition | undefined,
		admissionCandidate?: DurableJobAdmissionPersistedRecord,
		onAcknowledged?: () => void,
	): Promise<boolean> {
		const persist = this.persist
		if (!persist) {
			// No bound sink: the in-memory boundary. The host chose
			// it explicitly, so the commit is accepted.
			onAcknowledged?.()
			return true
		}
		return this.runExclusiveCommit(async () => {
			try {
				// ACT-CLINEMM-DJO-01 (P0-1): the candidate is handed to
				// the sink through the SNAPSHOT ONLY. The retained record
				// is untouched, so an authoritative reader never observes
				// an uncommitted candidate and a failed commit has nothing
				// to roll back.
				const outcome = persist(this.snapshot(candidate, admissionCandidate))
				if (isPromiseLike(outcome)) {
					const resolved = await outcome
					if (resolved === true) {
						// ACT-CLINEMM-DHP-03-04-C3: the ACKNOWLEDGEMENT of this
						// exact committed representation is published HERE, as
						// part of the SAME serialized transition — BEFORE the
						// exclusive section is handed to a queued successor.
						// Previously the flag was recorded by the caller AFTER
						// `commitDurablyAsync` resolved, i.e. AFTER the
						// exclusive section had already been released, so a
						// queued successor built its snapshot from a state that
						// did not yet carry this acknowledged fact and silently
						// dropped it from the committed representation.
						onAcknowledged?.()
						return true
					}
					// A resolved-but-unverified commit (the legacy `void`
					// contract) did NOT prove the commit.
					this.persistenceFailureCount += 1
					this.lastPersistenceFailureReason = "durable_commit_unverified"
					return false
				}
				if (outcome === true) {
					// ACT-CLINEMM-DHP-03-04-C3: a SYNCHRONOUS sink that reports
					// success is acknowledged inside the SAME serialized
					// transition too (the successor must observe the published
					// acknowledgement).
					onAcknowledged?.()
					return true
				}
				this.persistenceFailureCount += 1
				this.lastPersistenceFailureReason = "durable_commit_unverified"
				return false
			} catch (error) {
				// A failed commit: nothing was published, so the
				// authoritative backing is untouched and the obligation
				// stays outstanding.
				this.persistenceFailureCount += 1
				this.lastPersistenceFailureReason = error instanceof Error ? error.message : String(error)
				return false
			}
		})
	}

	/**
	 * ACT-CLINEMM-DJO-01 (P0-2): the SYNCHRONOUS commit is REMOVED with
	 * the synchronous settlement it served. Every lifecycle mutation now
	 * goes through `commitDurablyAsync`, which is the only path that can
	 * bind an acknowledgement to the incumbent mechanism's real
	 * completion boundary AND serialize writes (`runExclusiveCommit`).
	 */

	/**
	 * ACT-CLINEMM-DJO-01 (P0-1): run a durable commit EXCLUSIVELY.
	 *
	 * At most one commit is in flight. When no commit is in flight the
	 * operation starts SYNCHRONOUSLY (before this function's first
	 * `await`), so the sink still observes the write at the caller's own
	 * call site; a caller that arrives while a commit is in flight waits
	 * for it to finish first. That is the serialization the persistence
	 * acknowledgement depends on: commits complete in the order they were
	 * requested, so an earlier failing commit can never land after — and
	 * overwrite — a newer committed snapshot.
	 */
	private async runExclusiveCommit<T>(operation: () => Promise<T>): Promise<T> {
		if (this.writeInFlight) {
			await new Promise<void>((resolve) => {
				this.writeWaiters.push(resolve)
			})
		}
		this.writeInFlight = true
		try {
			return await operation()
		} finally {
			this.writeInFlight = false
			const next = this.writeWaiters.shift()
			next?.()
		}
	}

	/**
	 * Persist the snapshot. A throwing sink is caught: the in-memory
	 * accounting stays consistent and the failure is REPORTED, not
	 * swallowed.
	 *
	 * ACT-CLINEMM-DJO-01 (P0-1): an ASYNCHRONOUS sink's rejection is
	 * also observed. `record`/`retainUndeliveredEvidence` are advisory
	 * writes on the same persistence boundary; a rejected promise there
	 * must be counted, never left as an unhandled rejection.
	 */
	private persistSafely(): void {
		const persist = this.persist
		if (!persist) {
			return
		}
		try {
			const outcome = persist(this.snapshot())
			if (isPromiseLike(outcome)) {
				void outcome.catch((error: unknown) => {
					this.persistenceFailureCount += 1
					this.lastPersistenceFailureReason = error instanceof Error ? error.message : String(error)
				})
			}
		} catch (error) {
			this.persistenceFailureCount += 1
			this.lastPersistenceFailureReason = error instanceof Error ? error.message : String(error)
		}
	}

	/**
	 * ACT-CLINEMM-DHP-03-04.
	 *
	 * RECORD THE AUTHORITATIVE ADMISSION of one background-job occurrence.
	 *
	 * PRECONDITION (owned by the CALLER — the incumbent acceptance seam): the
	 * occurrence was ACTUALLY admitted by the incumbent authority
	 * (`BackgroundNotifyCoordinator` marker registration / observation-capacity
	 * admission). This method records THAT fact. It NEVER decides admission,
	 * never grants execution authority, never marks anything delivered and
	 * never re-executes original work.
	 *
	 * TWO-PHASE, like settlement: the candidate admission fact is committed
	 * through the incumbent persistence boundary, and the fact is only marked
	 * `acknowledged_recorded` when the commit was VERIFIED. A failed or
	 * unverifiable commit leaves the occurrence `pending_unacknowledged` — the
	 * occurrence WAS accepted in memory, but no durable admission fact exists.
	 *
	 * IDENTITY: an admission fact for an occurrence that already has one keeps
	 * the INCUMBENT owner identity (a later/foreign admission attempt with the
	 * same occurrence id cannot steal or rewrite it), and a repeat of the SAME
	 * owner is idempotent.
	 */
	async recordAdmissionAsync(input: {
		jobId: string
		ownerSessionId: string
		ownerTaskId: string | undefined
		admissionIdentity?: string | undefined
		admittedAtMs?: number
	}): Promise<DurableAdmissionRecordResult> {
		if (!input.jobId || typeof input.jobId !== "string") {
			throw new Error("DurableJobLifecycleStore.recordAdmissionAsync: jobId must be a non-empty string")
		}
		if (!input.ownerSessionId || typeof input.ownerSessionId !== "string") {
			throw new Error("DurableJobLifecycleStore.recordAdmissionAsync: ownerSessionId must be a non-empty string")
		}
		const existing = this.admissions.get(input.jobId)
		if (existing) {
			const sameOwner =
				existing.ownerSessionId === input.ownerSessionId &&
				(existing.ownerTaskId ?? undefined) === (input.ownerTaskId ?? undefined)
			if (!sameOwner) {
				// A DIFFERENT owner for the same occurrence id: refuse. The
				// incumbent admission identity is conserved.
				return {
					kind: "identity_conflict",
					admission: { ...existing },
					durability: this.admissionDurabilityOf(input.jobId),
				}
			}
			const durability = this.admissionDurabilityOf(input.jobId)
			if (durability === "acknowledged_recorded") {
				return { kind: "already_admitted", admission: { ...existing }, durability }
			}
			// Same occurrence, same owner, durability not yet acknowledged:
			// retry the commit of the SAME fact (idempotent).
			const committed = await this.commitDurablyAsync(undefined, existing, () => {
				this.admissionDurability.set(input.jobId, "acknowledged_recorded")
				this.enforceAdmissionRetention()
			})
			if (committed) {
				return { kind: "admitted", admission: { ...existing }, durability: "acknowledged_recorded" }
			}
			return { kind: "persistence_failed", admission: { ...existing }, durability: "pending_unacknowledged" }
		}
		const fact: DurableJobAdmissionPersistedRecord = {
			recordKind: "admission",
			jobId: input.jobId,
			ownerSessionId: input.ownerSessionId,
			ownerTaskId: input.ownerTaskId,
			admissionIdentity: input.admissionIdentity,
			admittedAtMs: input.admittedAtMs ?? this.now(),
			reexecutionAllowed: false,
		}
		// The in-memory acceptance is NOT a durable admission.
		this.admissions.set(input.jobId, fact)
		this.admissionDurability.set(input.jobId, "pending_unacknowledged")
		const committed = await this.commitDurablyAsync(undefined, fact, () => {
			this.admissionDurability.set(input.jobId, "acknowledged_recorded")
			this.enforceAdmissionRetention()
		})
		if (committed) {
			return { kind: "admitted", admission: { ...fact }, durability: "acknowledged_recorded" }
		}
		return { kind: "persistence_failed", admission: { ...fact }, durability: "pending_unacknowledged" }
	}

	/**
	 * ACT-CLINEMM-DHP-03-04.
	 *
	 * The recorded admission fact for an occurrence, when one exists — with
	 * its DURABILITY. A `pending_unacknowledged` answer is NOT a denial and
	 * NOT a durable admission; the occurrence was accepted in memory and the
	 * durable commit is unacknowledged.
	 */
	admissionFor(
		jobId: string,
	): { admission: DurableJobAdmissionPersistedRecord; durability: DurableAdmissionDurability } | undefined {
		const fact = this.admissions.get(jobId)
		if (!fact) {
			return undefined
		}
		return { admission: { ...fact }, durability: this.admissionDurabilityOf(jobId) }
	}

	/**
	 * ACT-CLINEMM-DHP-03-04.
	 *
	 * The recorded admission identities (diagnostics / reconstruction).
	 */
	recordedAdmissionJobIds(): string[] {
		const result: string[] = []
		for (const [jobId] of this.admissions) {
			if (this.admissionDurabilityOf(jobId) === "acknowledged_recorded") {
				result.push(jobId)
			}
		}
		return result
	}

	private admissionDurabilityOf(jobId: string): DurableAdmissionDurability {
		return this.admissionDurability.get(jobId) ?? "pending_unacknowledged"
	}

	/**
	 * ACT-CLINEMM-DHP-03-04-C1.
	 *
	 * Restore ONE committed admission fact, CONSERVING the incumbent identity.
	 *
	 * A single persisted artifact can carry MORE THAN ONE admission record for
	 * the SAME occurrence id (a conflicting/duplicated historical write). A
	 * later record must NOT silently re-label the occurrence: the FIRST
	 * committed identity is the incumbent and is conserved, exactly as the
	 * live `recordAdmissionAsync` path refuses a foreign owner with
	 * `identity_conflict`. A repeat of the SAME identity is a no-op.
	 *
	 * The fact was restored from a COMMITTED artifact, so its durability is
	 * acknowledged — it NEVER becomes a disposition, never establishes
	 * execution and never re-admits the occurrence (it carries no authority).
	 */
	private restoreAdmissionRecord(record: DurableJobAdmissionPersistedRecord): void {
		if (this.admissions.has(record.jobId)) {
			// Conflicting / duplicated evidence for an already-established
			// occurrence: the incumbent identity is conserved unchanged.
			return
		}
		this.admissions.set(record.jobId, {
			recordKind: "admission",
			jobId: record.jobId,
			ownerSessionId: record.ownerSessionId,
			ownerTaskId: record.ownerTaskId,
			admissionIdentity: record.admissionIdentity,
			admittedAtMs: record.admittedAtMs,
			reexecutionAllowed: false,
		})
		this.admissionDurability.set(record.jobId, "acknowledged_recorded")
	}

	/**
	 * ACT-CLINEMM-DHP-03-04-C1.
	 *
	 * Enforce bounded admission retention AND persist the trimmed artifact.
	 *
	 * Eviction alone would leave the already-committed artifact carrying the
	 * evicted record; re-persisting the trimmed snapshot keeps the COMMITTED
	 * artifact equal to the retained state (so an independent readback sees
	 * the bounded set). No authority, disposition or other fact is touched.
	 */
	private enforceAdmissionRetention(): void {
		const before = this.admissions.size
		this.evictExcessAdmissions()
		if (this.admissions.size !== before) {
			this.persistSafely()
		}
	}

	private evictExcessAdmissions(): void {
		if (this.admissions.size <= this.maxRecords) {
			return
		}
		for (const jobId of Array.from(this.admissions.keys())) {
			if (this.admissions.size <= this.maxRecords) {
				break
			}
			// An UNACKNOWLEDGED (pending) admission is not a durable fact and
			// is never the subject of retention eviction.
			if (this.admissionDurabilityOf(jobId) !== "acknowledged_recorded") {
				continue
			}
			const disposition = this.records.get(jobId)
			if (disposition && !disposition.receiptSettled) {
				continue
			}
			if (this.outstandingGuards.has(jobId)) {
				continue
			}
			if (this.undeliveredEvidence.has(jobId)) {
				continue
			}
			this.admissions.delete(jobId)
			this.admissionDurability.delete(jobId)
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
