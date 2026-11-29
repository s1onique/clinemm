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
}

export const TWL_SNAPSHOT_SCHEMA_VERSION = 2

export function twlSnapshotPath(sessionsDir: string, sessionId: string): string {
	return join(sessionsDir, `${sessionId}.work-ledger.json`)
}

/** Durable "this session had a ledger" marker; written after the first snapshot. */
export function twlInitializationMarkerPath(sessionsDir: string, sessionId: string): string {
	return join(sessionsDir, `${sessionId}.work-ledger.init.json`)
}

export class SidecarTWLSnapshotStore implements TWLSnapshotStore {
	constructor(
		private readonly sessionsDir: string,
		/**
		 * The single-writer token for this sidecar. Exactly one coordinator may own
		 * a session's sidecar; a second writer for the same session is refused at
		 * write time rather than silently interleaving revisions.
		 */
		readonly writerId: string = "primary",
	) {}

	private static readonly writers = new Map<string, string>()

	hasInitializationMarker(sessionId: string): boolean {
		return existsSync(twlInitializationMarkerPath(this.sessionsDir, sessionId))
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
		if (snapshot.schemaVersion !== TWL_SNAPSHOT_SCHEMA_VERSION) {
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
		const key = twlSnapshotPath(this.sessionsDir, snapshot.sessionId)
		const holder = SidecarTWLSnapshotStore.writers.get(key)
		if (holder !== undefined && holder !== this.writerId) {
			throw new TWLSnapshotError(
				`ledger sidecar for session ${snapshot.sessionId} is owned by writer ${holder}, not ${this.writerId}`,
				"write_failed",
			)
		}
		SidecarTWLSnapshotStore.writers.set(key, this.writerId)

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
