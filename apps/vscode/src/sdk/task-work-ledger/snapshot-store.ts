/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 — TWL snapshot persistence.
 *
 * Carrier decision (W3): the current session persistence contract persists
 * `sessions.db`, `<id>.json`, `<id>.messages.json` and `<id>.compaction.json`.
 * It has NO additive engineering-state field, and adding a column to a live
 * SQLite session schema is a wider change than the ledger warrants. The frozen
 * contract therefore permits "the smallest compatible task-local sidecar", and
 * that is what this module implements:
 *
 *     <sessions-dir>/<sessionId>.work-ledger.json
 *
 * Properties that matter:
 *
 *   - **No new database, service or store abstraction.** The directory is the
 *     one the existing `SqliteSessionStore` already resolves
 *     (`resolveDbDataDir()` / `ensureSessionsDir()`).
 *   - **Atomic.** Write to a temp sibling, `fsync`, then `rename`. A crash
 *     mid-write leaves the previous committed snapshot intact.
 *   - **Fail closed.** Unparseable JSON, a wrong `sessionId`, or an unsupported
 *     `schemaVersion` raise `TWLSnapshotError`; they never degrade to "no
 *     ledger", because a TWL-initialized task with missing durable state must
 *     not silently reopen as a legacy task.
 *   - **Acknowledged.** `write` returns exactly what it persisted (session, task,
 *     revision, transition id) so the coordinator can bind the acknowledgement
 *     to the candidate it evaluated.
 */

import { randomUUID } from "node:crypto"
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeSync } from "node:fs"
import { join } from "node:path"
import type { TWLSnapshotJson } from "./elm-bridge"

export class TWLSnapshotError extends Error {
	constructor(message: string, _reason: "malformed" | "identity_mismatch" | "schema_unsupported" | "write_failed") {
		super(`[twl-snapshot] ${message}`)
		this.name = "TWLSnapshotError"
	}
}

/**
 * What a successful write durably committed.
 */
export interface TWLSnapshotAck {
	readonly sessionId: string
	readonly taskId: string
	readonly revision: number
	readonly transitionId: string | null
}

export interface TWLSnapshotStore {
	read(sessionId: string): TWLSnapshotJson | null
	write(snapshot: TWLSnapshotJson): TWLSnapshotAck
	/**
	 * Whether this session has a durable record that a TWL ledger was
	 * initialized at some point, INDEPENDENT of whether the snapshot survives.
	 *
	 * This is what stops a deleted/corrupted snapshot from being read as
	 * "never initialized" and silently re-opened over lost work. A store that
	 * cannot retain such a marker must say so by omitting the method — the
	 * coordinator then treats every absence as a genuine first initialization,
	 * which is the weaker but honest reading.
	 */
	hasInitializationMarker?(sessionId: string): boolean
	/**
	 * Acquire single-writer authority for a session's sidecar.
	 *
	 * Optional so an in-memory test store is not forced to model a lock. When
	 * present, the coordinator claims before its first write and releases on
	 * dispose, and `write` refuses an unclaimed session.
	 */
	claim?(sessionId: string): void
	/** Release single-writer authority previously acquired by `claim`. */
	release?(sessionId: string): void
}

/**
 * The CURRENT snapshot schema version written by this host.
 *
 * v3 separates engineering disposition from evidence assurance. A v2 sidecar is
 * still READ (and upgraded deterministically by the Elm kernel), so an existing
 * durable ledger is never reset merely because the schema advanced.
 */
export const TWL_SNAPSHOT_SCHEMA_VERSION = 3

/**
 * Schema versions this host will attempt to adopt (v2 is upgraded by the kernel).
 *
 * ACT-CLINEMM-VE-BRQ-04-B-C3 (R07 — RED/GREEN): v4 is the RELATIVE-CAPABLE
 * schema (see `contracts.TWL_SUPPORTED_SCHEMA_VERSIONS`, the readback validator,
 * and `Transition.upgradeSnapshot`, which adopts v3 and v4 verbatim and upgrades
 * v2). The incumbent `[2, 3]` allow-list was a v2/v3-only reader left behind
 * INSIDE the current build: a complete, valid v4 relative snapshot that
 * `contracts.snapshotValid` ACCEPTS was refused by this durable sidecar reader
 * with `schema_unsupported`, so a historical relative record could never be
 * re-adopted after a restart — the recovery route could not read back what the
 * current kernel emits.
 *
 * The list now matches the incumbent supported-version set. This widens nothing
 * else: v4 must still carry COHERENT relative state (the readback validator and
 * the kernel refuse anything else), a v2/v3 snapshot must still carry NO
 * relative state, and a genuine pre-B v2/v3-only consumer still refuses v4
 * (ACT-CLINEMM-VE-BRQ-04-B-C1 C01).
 */
export const TWL_SNAPSHOT_SUPPORTED_SCHEMA_VERSIONS: readonly number[] = [2, 3, 4]

export function twlSnapshotPath(sessionsDir: string, sessionId: string): string {
	return join(sessionsDir, `${sessionId}.work-ledger.json`)
}

/** Durable "this session had a ledger" marker; written after the first snapshot. */
export function twlInitializationMarkerPath(sessionsDir: string, sessionId: string): string {
	return join(sessionsDir, `${sessionId}.work-ledger.init.json`)
}

/** Single-writer claim file for a session's sidecar. */
export function twlLockPath(sessionsDir: string, sessionId: string): string {
	return join(sessionsDir, `${sessionId}.work-ledger.lock`)
}

function isAlreadyExists(error: unknown): boolean {
	return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "EEXIST"
}

function isNotFound(error: unknown): boolean {
	return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "ENOENT"
}

/**
 * What a lock file's payload actually tells us.
 *
 *   - `absent`  — there is no lock file (it vanished, or was never created);
 *   - `owner`   — a COMPLETE, readable owner record;
 *   - `unknown` — a file exists but its owner cannot be established (empty,
 *                 truncated, non-JSON, or missing writerId/pid).
 *
 * `unknown` is the load-bearing distinction: a contender that has just won
 * `O_EXCL` holds the file BEFORE it has written its payload, so an incomplete
 * payload is a LIVE acquisition in progress — not a dead owner. Treating it as
 * dead lets one contender delete another's lock and lets both write.
 */
type TWLLockOwner =
	| { readonly kind: "absent" }
	| { readonly kind: "owner"; readonly writerId: string; readonly pid: number }
	| { readonly kind: "unknown"; readonly cause: string }

/**
 * Host-local liveness probe for a recorded lock owner.
 *
 * ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 (W4.B): DELIBERATELY
 * REMOVED from the contention path. A recorded pid is not ownership evidence —
 * it can be dead, recycled by an unrelated process, or belong to another host —
 * and acting on that inference is what produced the concurrent stale-reclaimer
 * race. An existing foreign lock is now refused unconditionally.
 */

export class SidecarTWLSnapshotStore implements TWLSnapshotStore {
	constructor(
		private readonly sessionsDir: string,
		/**
		 * The single-writer token for this store INSTANCE.
		 *
		 * It must be unique per instance, not a shared constant: a shared default
		 * would make the "is someone else the writer?" check compare a store
		 * against itself and silently permit two coordinators to interleave
		 * revisions on the same sidecar (A5). Identity is completed by the
		 * durable claim below.
		 */
		readonly writerId: string = `writer-${process.pid}-${randomUUID()}`,
	) {}

	/** In-process holders, keyed by snapshot path. */
	private static readonly writers = new Map<string, string>()
	/** Sessions this instance has claimed (and must release). */
	private readonly claimed = new Set<string>()

	hasInitializationMarker(sessionId: string): boolean {
		return existsSync(twlInitializationMarkerPath(this.sessionsDir, sessionId))
	}

	/**
	 * Acquire single-writer authority for a session.
	 *
	 * Two layers, because they answer different questions:
	 *
	 *   1. an in-process map that stops a SECOND coordinator in this process from
	 *      writing the same sidecar (fast, and true within the process);
	 *   2. an O_EXCL lock file that stops another PROCESS from doing so. `O_EXCL`
	 *      create is the filesystem contract this relies on — it is real
	 *      cross-process exclusion on one filesystem, and NOTHING stronger.
	 *
	 * There is NO automatic stale-lock reclamation (W4.B). An existing foreign
	 * lock — a complete owner record with a live pid, a complete record with a
	 * dead pid, or an UNKNOWN/incomplete payload — always causes a conservative
	 * refusal. Reclaiming on a pid-liveness inference lets two contenders delete
	 * each other's locks and both write; the ledger therefore does not infer that
	 * authority at all, and does not claim to detect cross-host staleness.
	 */
	claim(sessionId: string): void {
		const key = twlSnapshotPath(this.sessionsDir, sessionId)
		const inProcessHolder = SidecarTWLSnapshotStore.writers.get(key)
		if (inProcessHolder !== undefined && inProcessHolder !== this.writerId) {
			throw new TWLSnapshotError(
				`ledger sidecar for session ${sessionId} is already owned by writer ${inProcessHolder} in this process`,
				"write_failed",
			)
		}
		const lockPath = twlLockPath(this.sessionsDir, sessionId)
		if (!existsSync(this.sessionsDir)) {
			mkdirSync(this.sessionsDir, { recursive: true })
		}
		if (!this.tryCreateLock(lockPath, sessionId)) {
			const holder = this.readLock(lockPath)
			if (holder.kind === "owner" && holder.writerId === this.writerId) {
				// Idempotent re-claim by the same instance.
				SidecarTWLSnapshotStore.writers.set(key, this.writerId)
				this.claimed.add(sessionId)
				return
			}
			const detail =
				holder.kind === "owner"
					? `writer ${holder.writerId} (pid ${holder.pid})`
					: holder.kind === "unknown"
						? `an UNKNOWN owner whose payload is unreadable/incomplete (${holder.cause})`
						: "a lock that reappeared concurrently"
			throw new TWLSnapshotError(`ledger sidecar for session ${sessionId} is locked by ${detail}`, "write_failed")
		}
		SidecarTWLSnapshotStore.writers.set(key, this.writerId)
		this.claimed.add(sessionId)
	}

	release(sessionId: string): void {
		if (!this.claimed.delete(sessionId)) return
		const key = twlSnapshotPath(this.sessionsDir, sessionId)
		if (SidecarTWLSnapshotStore.writers.get(key) === this.writerId) {
			SidecarTWLSnapshotStore.writers.delete(key)
		}
		const lockPath = twlLockPath(this.sessionsDir, sessionId)
		const holder = this.readLock(lockPath)
		// Never unlink a lock whose owner is UNKNOWN: an incomplete payload can be
		// a live acquisition in progress, not a dead owner.
		if (holder.kind === "owner" && holder.writerId === this.writerId) {
			try {
				unlinkSync(lockPath)
			} catch {
				// The claim is already released in-process. A leftover lock file
				// is NOT automatically reclaimable by any contender (W4.B) — an
				// operator must clear it explicitly — so this is not a
				// reportable failure of the release itself.
			}
		}
	}

	private tryCreateLock(lockPath: string, sessionId: string): boolean {
		const payload = `${JSON.stringify({ writerId: this.writerId, pid: process.pid, at: Date.now() })}\n`
		for (let attempt = 0; attempt < 2; attempt += 1) {
			let fd: number | undefined
			try {
				fd = openSync(lockPath, "wx")
				writeSync(fd, payload)
				fsyncSync(fd)
				return true
			} catch (error) {
				if (!isAlreadyExists(error)) {
					throw new TWLSnapshotError(
						`cannot create ledger lock for session ${sessionId} (${describe(error)})`,
						"write_failed",
					)
				}
				const holder = this.readLock(lockPath)
				if (holder.kind === "absent") {
					// The lock vanished between EEXIST and the read: retry the create.
					continue
				}
				if (holder.kind === "unknown") {
					// Conservative refusal. An unreadable/incomplete owner is UNKNOWN,
					// and no contender may unlink an UNKNOWN owner's lock.
					return false
				}
				if (holder.writerId === this.writerId) return true
				// ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 (W4.B).
				//
				// CONSERVATIVE REFUSAL — no automatic stale-lock reclamation.
				//
				// Reclaiming a lock because its recorded pid looks dead was the
				// concurrent stale-reclaimer race: two contenders can both decide
				// the owner is gone and both unlink/create. `process.kill(pid, 0)`
				// also cannot distinguish a dead owner from a PID that was
				// RECYCLED by an unrelated process, or from a lock held by
				// another host on a shared filesystem.
				//
				// The narrowed contract: an existing foreign lock always causes
				// a refusal, INCLUDING a demonstrably dead on-host PID. Releasing
				// authority is an operator action, not a contender's inference.
				return false
			} finally {
				if (fd !== undefined) {
					try {
						closeSync(fd)
					} catch {
						// closing a descriptor we created cannot fail usefully
					}
				}
			}
		}
		return false
	}

	private readLock(lockPath: string): TWLLockOwner {
		let raw: string
		try {
			raw = readFileSync(lockPath, "utf8")
		} catch (error) {
			if (isNotFound(error)) return { kind: "absent" }
			return { kind: "unknown", cause: describe(error) }
		}
		let parsed: unknown
		try {
			parsed = JSON.parse(raw)
		} catch {
			return { kind: "unknown", cause: raw.trim().length === 0 ? "empty payload" : "unparseable payload" }
		}
		if (parsed === null || typeof parsed !== "object") {
			return { kind: "unknown", cause: "lock payload is not an object" }
		}
		const { writerId, pid } = parsed as { writerId?: unknown; pid?: unknown }
		if (typeof writerId !== "string" || writerId.length === 0) {
			return { kind: "unknown", cause: "lock payload has no writerId" }
		}
		if (typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0) {
			return { kind: "unknown", cause: "lock payload has no valid pid" }
		}
		return { kind: "owner", writerId, pid }
	}

	read(sessionId: string): TWLSnapshotJson | null {
		const path = twlSnapshotPath(this.sessionsDir, sessionId)
		const markerPath = twlInitializationMarkerPath(this.sessionsDir, sessionId)
		if (!existsSync(path)) {
			if (existsSync(markerPath)) {
				throw new TWLSnapshotError(
					`session ${sessionId} was initialized but its ledger snapshot is missing; refusing to treat lost work as an uninitialized ledger`,
					"malformed",
				)
			}
			return null
		}
		let raw: string
		try {
			raw = readFileSync(path, "utf8")
		} catch (error) {
			throw new TWLSnapshotError(`cannot read ledger sidecar (${describe(error)})`, "malformed")
		}
		let parsed: unknown
		try {
			parsed = JSON.parse(raw)
		} catch (error) {
			throw new TWLSnapshotError(`ledger sidecar is not valid JSON (${describe(error)})`, "malformed")
		}
		const snapshot = parsed as Partial<TWLSnapshotJson>
		if (typeof snapshot.schemaVersion !== "number" || typeof snapshot.revision !== "number") {
			throw new TWLSnapshotError("ledger sidecar is missing schemaVersion/revision", "malformed")
		}
		if (!TWL_SNAPSHOT_SUPPORTED_SCHEMA_VERSIONS.includes(snapshot.schemaVersion)) {
			throw new TWLSnapshotError(`unsupported ledger schemaVersion ${snapshot.schemaVersion}`, "schema_unsupported")
		}
		if (snapshot.sessionId !== sessionId) {
			throw new TWLSnapshotError(
				`ledger sidecar belongs to session ${String(snapshot.sessionId)}, not ${sessionId}`,
				"identity_mismatch",
			)
		}
		if (!Array.isArray(snapshot.items) || !snapshot.status || !snapshot.quantum) {
			throw new TWLSnapshotError("ledger sidecar is structurally incomplete", "malformed")
		}
		return snapshot as TWLSnapshotJson
	}

	write(snapshot: TWLSnapshotJson): TWLSnapshotAck {
		if (!existsSync(this.sessionsDir)) {
			mkdirSync(this.sessionsDir, { recursive: true })
		}
		// Writing without single-writer authority would let two coordinators
		// interleave revisions on the same sidecar (A5).
		if (!this.claimed.has(snapshot.sessionId)) {
			throw new TWLSnapshotError(
				`writer ${this.writerId} does not hold the claim for session ${snapshot.sessionId}`,
				"write_failed",
			)
		}
		const key = twlSnapshotPath(this.sessionsDir, snapshot.sessionId)
		const holder = SidecarTWLSnapshotStore.writers.get(key)
		if (holder !== this.writerId) {
			throw new TWLSnapshotError(
				`ledger sidecar for session ${snapshot.sessionId} is owned by ${holder ?? "nobody"}, not ${this.writerId}`,
				"write_failed",
			)
		}

		const path = key
		const temporary = `${path}.tmp-${process.pid}`
		const payload = `${JSON.stringify(snapshot)}\n`
		try {
			const fd = openSync(temporary, "w")
			try {
				const written = writeSync(fd, payload)
				if (written !== Buffer.byteLength(payload, "utf8")) {
					throw new Error(`short write: ${written}/${Buffer.byteLength(payload, "utf8")} bytes`)
				}
				fsyncSync(fd)
			} finally {
				closeSync(fd)
			}
			renameSync(temporary, path)
		} catch (error) {
			try {
				if (existsSync(temporary)) unlinkSync(temporary)
			} catch {
				// best effort cleanup; the failure below is the reportable one
			}
			throw new TWLSnapshotError(`cannot commit ledger sidecar (${describe(error)})`, "write_failed")
		}
		// The marker is written AFTER the first snapshot lands, so a crash between
		// the two leaves a usable snapshot and no marker (a safe state), never a
		// marker that locks out a ledger that never existed.
		this.ensureInitializationMarker(snapshot)
		return {
			sessionId: snapshot.sessionId,
			taskId: snapshot.taskId,
			revision: snapshot.revision,
			transitionId: snapshot.lastTransitionId,
		}
	}

	private ensureInitializationMarker(snapshot: TWLSnapshotJson): void {
		const markerPath = twlInitializationMarkerPath(this.sessionsDir, snapshot.sessionId)
		if (existsSync(markerPath)) {
			return
		}
		const temporary = `${markerPath}.tmp-${process.pid}`
		const payload = `${JSON.stringify({ sessionId: snapshot.sessionId, taskId: snapshot.taskId, schemaVersion: TWL_SNAPSHOT_SCHEMA_VERSION })}\n`
		try {
			const fd = openSync(temporary, "w")
			try {
				writeSync(fd, payload)
				fsyncSync(fd)
			} finally {
				closeSync(fd)
			}
			renameSync(temporary, markerPath)
		} catch (error) {
			throw new TWLSnapshotError(`cannot commit ledger initialization marker (${describe(error)})`, "write_failed")
		}
	}
}

function describe(error: unknown): string {
	if (error instanceof Error) return `${error.name}: ${error.message}`
	return String(error)
}
