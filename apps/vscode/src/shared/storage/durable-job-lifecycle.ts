/**
 * ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02 (DJO-C2) —
 * CANONICAL SHARED TYPE LAYER for the durable job lifecycle persistence
 * record.
 *
 * WHY THIS FILE EXISTS.
 *
 * The PERSISTED SHAPE of a durable job lifecycle disposition is declared by
 * the HOST-OWNED lifecycle store
 * (`apps/vscode/src/sdk/durable-job-lifecycle-store.ts`). The incumbent
 * shared storage layer (`state-keys.ts`) declares the global-state key that
 * carries those records, so the shared layer must CONSUME the persisted
 * record type.
 *
 * That made the shared layer depend on a HOST-OWNED module by way of the
 * `@/sdk/...` alias. The webview compiles the shared layer as part of its
 * own TypeScript project, and the webview's effective module resolution
 * has no mapping to the host SDK layer — so the shared layer's import of
 * the host-owned type failed to resolve in the webview compilation unit
 * (TS2307) and broke the webview build.
 *
 * The CORRECTION is a LAYERING repair, not a build-configuration repair:
 * the PERSISTED RECORD is a pure, host-agnostic DATA SHAPE. It belongs to
 * the shared type layer that both the host and the webview compile, and the
 * host-owned store must consume THAT canonical declaration.
 *
 * The webview aliases are deliberately NOT widened to expose the host SDK
 * implementation: the host layer must not become reachable from the
 * webview compilation unit, and the persisted record must not drag host
 * runtime code across that boundary.
 *
 * WHAT IS EXTRACTED HERE.
 *
 *   1. {@link DurableJobLifecyclePersistedRecord} — the persisted wire
 *      form of one durable job lifecycle disposition.
 *   2. {@link DurableContainmentVerdict} — the containment verdict for an
 *      owned process group.
 *   3. {@link DurableJobExecutionOutcome} — the EXECUTION OUTCOME union,
 *      which is the PURE TYPE DEPENDENCY of the persisted record.
 *
 * PERSISTENCE SCHEMA. The persisted record's field set, field types,
 * nullability and serialization are UNCHANGED by this extraction: the
 * record is a TYPE-only declaration, so the JSON written to the
 * incumbent file-backed global state is byte-for-byte the same shape as
 * before. The extraction moves the DECLARATION, not the DATA.
 */

/**
 * The CONTAINMENT verdict for an owned process group.
 *
 * `gone` is the only value that proves the group was terminated.
 * `unknown` is explicitly preserved as unknown — the store never
 * promotes an unknown containment to a success.
 */
export type DurableContainmentVerdict = "gone" | "substrate_alive" | "substrate_eperm" | "substrate_unknown" | "pgid_unset"

/**
 * The EXECUTION OUTCOME of a background job — what the command itself
 * did, independent of whether the owned process group was proven gone.
 *
 * This is the shared, host-agnostic expression of the execution outcome
 * vocabulary. It carries the same members as the host-owned
 * `CommandJobState` union:
 *
 *   - `running` — the command is still executing.
 *   - `exited` — the command exited on its own.
 *   - `deadline_exceeded` — the host terminated it at its deadline.
 *   - `cancelled` — the host terminated it on cancellation.
 *   - `spawn_failed` — the command never started.
 *   - `containment_failed` — execution ended, but the bounded PGID
 *     conservation invariant was NOT proven (the owned group may still
 *     be on the OS, or unproven to be gone).
 *
 * The two unions are kept structurally identical so the persisted record
 * can carry a host `CommandJobState` value and the host can read a
 * persisted record's outcome as a `CommandJobState` — with no cast and no
 * lossy widening. See `durable-job-lifecycle-store.ts`, which asserts
 * that bidirectional assignability.
 */
export type DurableJobExecutionOutcome =
	| "running"
	| "exited"
	| "deadline_exceeded"
	| "cancelled"
	| "spawn_failed"
	| "containment_failed"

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
	readonly executionOutcome: DurableJobExecutionOutcome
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
 * ACT-CLINEMM-DHP-03-04-DURABLE-ADMISSION-AND-SETTLEMENT-CONSERVATION-01.
 *
 * DURABLE ADMISSION FACT — the additive, backward-compatible persisted record
 * for the AUTHORITATIVE ACCEPTANCE of one background-job occurrence.
 *
 * WHY THIS EXISTS. The durable job lifecycle record above is written ONLY at
 * the job's TERMINALIZATION seam, so an authoritatively ADMITTED but not yet
 * settled occurrence left no durable fact at all: whether the exact occurrence
 * was admitted could not be reconstructed. This record conserves exactly that
 * admission fact — and nothing else.
 *
 * WHAT IT IS NOT. It carries NO execution authority, NO permission, NO
 * success and NO containment claim. Recording an admission never grants
 * authority, never establishes that an operation executed and never causes
 * original work to run again.
 *
 * BACKWARD COMPATIBILITY. The record is discriminated by `recordKind`, which
 * predates it only on the DISPOSITION record (legacy records carry no
 * `recordKind` and are therefore dispositions). It rides the SAME incumbent
 * persistence boundary — the global-state key `clineDurableJobLifecycles` —
 * so no second source of truth and no second key is introduced.
 *
 * IDENTITY. The fact is keyed to the EXACT owning occurrence: the jobId, the
 * launch-time owner session/task and the incumbent admission identity
 * (`permitId` of the observation-capacity reservation) when one was carried.
 */
export interface DurableJobAdmissionPersistedRecord {
	readonly recordKind: "admission"
	readonly jobId: string
	readonly ownerSessionId: string
	readonly ownerTaskId: string | undefined
	/**
	 * The incumbent reservation identity that admitted this occurrence
	 * (`BackgroundNotifyCoordinator` observation-capacity permit), when
	 * the admission carried one.
	 */
	readonly admissionIdentity: string | undefined
	readonly admittedAtMs: number
	/** ALWAYS false: a recorded admission never re-executes the original work. */
	readonly reexecutionAllowed: false
}

/**
 * One persisted lifecycle entry. The union is ADDITIVE: every legacy entry is
 * a disposition record (no `recordKind`), every new admission fact carries
 * `recordKind: "admission"`.
 */
export type DurableJobPersistedLifecycleEntry = DurableJobLifecyclePersistedRecord | DurableJobAdmissionPersistedRecord

/**
 * The DURABILITY of a recorded admission fact.
 *
 *   - `acknowledged_recorded` — the incumbent persistence mechanism
 *     ACKNOWLEDGED the commit of this exact admission fact.
 *   - `pending_unacknowledged` — the occurrence WAS authoritatively accepted
 *     in memory, but the durable commit is not acknowledged (or failed). This
 *     is NOT a denial and NOT a recorded durable admission.
 */
export type DurableAdmissionDurability = "acknowledged_recorded" | "pending_unacknowledged"
