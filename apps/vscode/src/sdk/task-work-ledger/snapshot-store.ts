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
	constructor(message: string, reason: "malformed" | "identity_mismatch" | "schema_unsupported" | "write_failed") {
		super(`[twl-snapshot] ${message}`)
		this.name = "TWLSnapshotError"
	}
}

/** What a successful write durably committed. */
export interface TWLSnapshotAck {
	readonly sessionId: string
	readonly taskId: string
	readonly revision: number
	readonly transitionId: string | null
}

export interface TWLSnapshotStore {
	read(sessionId: string): TWLSnapshotJson | null
	write(snapshot: TWLSnapshotJson): TWLSnapshotAck
}

export const TWL_SNAPSHOT_SCHEMA_VERSION = 1

export function twlSnapshotPath(sessionsDir: string, sessionId: string): string {
	return join(sessionsDir, `${sessionId}.work-ledger.json`)
}

export class SidecarTWLSnapshotStore implements TWLSnapshotStore {
	constructor(private readonly sessionsDir: string) {}

	read(sessionId: string): TWLSnapshotJson | null {
		const path = twlSnapshotPath(this.sessionsDir, sessionId)
		if (!existsSync(path)) {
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
		const path = twlSnapshotPath(this.sessionsDir, snapshot.sessionId)
		const temporary = `${path}.tmp-${process.pid}`
		const payload = `${JSON.stringify(snapshot)}\n`
		try {
			const fd = openSync(temporary, "w")
			try {
				writeSync(fd, payload)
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
		return {
			sessionId: snapshot.sessionId,
			taskId: snapshot.taskId,
			revision: snapshot.revision,
			transitionId: snapshot.lastTransitionId,
		}
	}
}

function describe(error: unknown): string {
	if (error instanceof Error) return `${error.name}: ${error.message}`
	return String(error)
}
