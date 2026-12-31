import * as fs from "node:fs"
import * as path from "node:path"
import { Logger } from "../services/Logger"
import { ClineSyncStorage } from "./ClineStorage"

export interface ClineFileStorageOptions {
	/**
	 * File permissions mode (e.g., 0o600 for owner read/write only).
	 * If not set, uses the system default.
	 */
	fileMode?: number
}

/**
 * ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1 (R1/R2)
 *
 * Typed failure surfaced when a durable publication cannot be completed: the
 * cross-process publication lock could not be acquired within its bound, the
 * backing document is not a readable JSON object, or the atomic tmp+rename
 * publication itself failed. It is NEVER swallowed: callers must be able to
 * tell "durably published" from "not published".
 */
export class DurablePublicationError extends Error {
	readonly reason: "lock-timeout" | "lock-unavailable" | "unreadable-document" | "publish-failed"
	readonly details?: unknown
	constructor(reason: DurablePublicationError["reason"], message: string, details?: unknown) {
		super(message)
		this.name = "DurablePublicationError"
		this.reason = reason
		this.details = details
	}
}

/**
 * ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1 (R2)
 *
 * Result of reading the AUTHORITATIVE backing document. `ok: false` means the
 * durable state is genuinely unknown (unreadable / not a JSON object) and the
 * caller must NOT substitute a cached or desired value for it.
 */
export type AuthoritativeDocumentRead<T> =
	| { readonly ok: true; readonly document: Record<string, T> }
	| { readonly ok: false; readonly error: unknown }

/**
 * Bounded cross-process publication lock premises.
 *
 * The lock is a sibling file created with `O_CREAT | O_EXCL` (`wx`), so exactly
 * one process can hold it at a time. Acquisition is BOUNDED (never an unbounded
 * spin) and a lock is reclaimed only when it is both older than the staleness
 * threshold AND its recorded owner process is no longer alive — a live lock is
 * never stolen. The critical section is a single small JSON read + atomic
 * rename, so the bound is generous relative to the work.
 */
const PUBLICATION_LOCK_TIMEOUT_MS = 2000
const PUBLICATION_LOCK_RETRY_MS = 4
const PUBLICATION_LOCK_STALE_AFTER_MS = 10_000

/** Reusable sync sleep buffer for the bounded lock retry (no busy spin). */
const LOCK_SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4))

function sleepSync(ms: number): void {
	try {
		Atomics.wait(LOCK_SLEEP_BUFFER, 0, 0, ms)
	} catch {
		// Atomics.wait unavailable — fall back to a bounded monotonic spin.
		const until = Date.now() + ms
		while (Date.now() < until) {
			/* bounded */
		}
	}
}

function isProcessAlive(pid: number): boolean {
	if (!Number.isInteger(pid) || pid <= 0) {
		return false
	}
	try {
		process.kill(pid, 0)
		return true
	} catch (error) {
		const code = (error as NodeJS.ErrnoException)?.code
		// EPERM means the process exists but is not signalable by us.
		return code === "EPERM"
	}
}

/**
 * Synchronous file-backed JSON storage.
 * Stores any JSON-serializable values with sync read and write.
 * Used for VSCode Memento compatibility and CLI environments.
 *
 * ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1
 *
 * The incumbent implementation treated the instance-local cache as the
 * authoritative document: `setBatch` mutated the cache and then published the
 * WHOLE cached document, so (P0-01) an unrelated writer holding a stale cache
 * re-published an already-revoked value, and `writeToDisk` swallowed
 * publication failures so (P0-02) a failed write was reported as success.
 *
 * The repaired publication protocol is:
 *   1. acquire the bounded sibling-file publication lock (cross-process);
 *   2. re-read the AUTHORITATIVE document from disk under the lock;
 *   3. apply ONLY this call's intended patch keys onto it;
 *   4. publish atomically and THROW on failure (never swallow);
 *   5. commit the cache to the published document, and on failure reconcile
 *      the cache to the authoritative document so no uncommitted intent can
 *      survive in the cache.
 */
export class ClineFileStorage<T = any> extends ClineSyncStorage<T> {
	protected name: string
	private data: Record<string, T>
	private readonly fsPath: string
	private readonly fileMode?: number

	constructor(filePath: string, name = "ClineFileStorage", options?: ClineFileStorageOptions) {
		super()
		this.fsPath = filePath
		this.name = name
		this.fileMode = options?.fileMode
		this.data = this.readFromDisk()
	}

	protected _get(key: string): T | undefined {
		return this.data[key]
	}

	protected _set(key: string, value: T | undefined): void {
		// Use setBatch for consistency - all writes go through one path
		this.setBatch({ [key]: value })
	}

	protected _delete(key: string): void {
		this.setBatch({ [key]: undefined })
	}

	/**
	 * ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1 (R2):
	 *
	 * Read the AUTHORITATIVE durable document directly from disk, bypassing the
	 * instance cache. Never throws — a failure is returned as `ok: false` so
	 * callers can distinguish "durable truth is X" from "durable truth is
	 * unknown" instead of substituting a cached or desired value.
	 */
	public readAuthoritativeDocument(): AuthoritativeDocumentRead<T> {
		try {
			return { ok: true, document: this.readAuthoritativeDocumentStrict() }
		} catch (error) {
			return { ok: false, error }
		}
	}

	/**
	 * Set multiple keys in a single write operation.
	 * More efficient than calling set() for each key individually,
	 * since it only writes to disk once.
	 *
	 * ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1: this is now a
	 * serialized, patch-only read-modify-write transaction against the
	 * AUTHORITATIVE document, and it THROWS `DurablePublicationError` when the
	 * publication cannot be completed. Only the intended patch keys are
	 * written — an unrelated writer can no longer re-publish a stale cache.
	 */
	public setBatch(entries: Record<string, T | undefined>): Thenable<void> {
		const releaseLock = this.acquirePublicationLock()
		try {
			// 1. Authoritative state under the lock — NOT this instance's cache.
			const authoritative = this.readAuthoritativeDocumentStrict()

			// 2. Apply ONLY the intended patch keys onto the authoritative state.
			const next: Record<string, T> = { ...authoritative }
			const changedKeys: string[] = []
			for (const [key, value] of Object.entries(entries)) {
				if (value === undefined) {
					if (key in next) {
						delete next[key]
						changedKeys.push(key)
					}
				} else {
					next[key] = value
					changedKeys.push(key)
				}
			}

			if (changedKeys.length === 0) {
				// Nothing to publish, but the cache is reconciled to durable truth.
				this.data = next
				return Promise.resolve()
			}

			// 3. Publish atomically. Any failure THROWS — never swallowed.
			this.publishDocument(next)

			// 4. Commit the cache to the document that is now durable.
			this.data = next
			for (const key of changedKeys) {
				this.fireChange(key)
			}
			return Promise.resolve()
		} catch (error) {
			// 5. Reconcile the cache to authoritative durable truth so that no
			//    uncommitted intent survives in the cache for a later flush.
			this.reconcileCacheAfterFailure()
			if (error instanceof DurablePublicationError) {
				throw error
			}
			throw new DurablePublicationError(
				"publish-failed",
				`[${this.name}] failed to publish durable state to ${this.fsPath}`,
				error,
			)
		} finally {
			releaseLock()
		}
	}

	protected _keys(): readonly string[] {
		return Object.keys(this.data)
	}

	/**
	 * Reconcile the instance cache to authoritative durable truth after a failed
	 * publication. If the durable document itself is unreadable the cache is
	 * left untouched — an unknown durable state is never replaced by a guess.
	 */
	private reconcileCacheAfterFailure(): void {
		try {
			this.data = this.readAuthoritativeDocumentStrict()
		} catch {
			/* durable state unknown — keep the last confirmed cache */
		}
	}

	/**
	 * STRICT authoritative read used on the publication path. A missing or
	 * empty file is an empty document (first write); a file that is NOT a JSON
	 * object is a hard failure, because publishing a merged patch over a
	 * document we cannot parse would silently destroy unrelated keys.
	 */
	private readAuthoritativeDocumentStrict(): Record<string, T> {
		if (!fs.existsSync(this.fsPath)) {
			return {}
		}
		const raw = fs.readFileSync(this.fsPath, "utf-8")
		if (raw.trim().length === 0) {
			return {}
		}
		const parsed = JSON.parse(raw)
		if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
			throw new DurablePublicationError(
				"unreadable-document",
				`[${this.name}] backing document at ${this.fsPath} is not a JSON object`,
			)
		}
		return parsed as Record<string, T>
	}

	/**
	 * Bounded, cross-process publication lock. Returns the release function.
	 * Throws `DurablePublicationError` when the lock cannot be acquired within
	 * the bound — the caller must fail rather than publish unserialized.
	 */
	private acquirePublicationLock(): () => void {
		const lockPath = `${this.fsPath}.lock`
		const deadline = Date.now() + PUBLICATION_LOCK_TIMEOUT_MS
		for (;;) {
			try {
				fs.mkdirSync(path.dirname(this.fsPath), { recursive: true })
				const fd = fs.openSync(lockPath, "wx", 0o600)
				try {
					fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }))
				} finally {
					fs.closeSync(fd)
				}
				return () => {
					try {
						fs.unlinkSync(lockPath)
					} catch {
						/* best-effort release */
					}
				}
			} catch (error) {
				const code = (error as NodeJS.ErrnoException)?.code
				if (code !== "EEXIST") {
					throw new DurablePublicationError(
						"lock-unavailable",
						`[${this.name}] cannot create publication lock ${lockPath}`,
						error,
					)
				}
				if (this.tryReclaimStaleLock(lockPath)) {
					continue
				}
				if (Date.now() >= deadline) {
					throw new DurablePublicationError(
						"lock-timeout",
						`[${this.name}] timed out after ${PUBLICATION_LOCK_TIMEOUT_MS}ms waiting for publication lock ${lockPath}`,
					)
				}
				sleepSync(PUBLICATION_LOCK_RETRY_MS)
			}
		}
	}

	/**
	 * Reclaim a lock ONLY when it is provably abandoned: older than the
	 * staleness threshold AND its recorded owner process is no longer alive.
	 * A live owner's lock is never stolen, and an unparseable/just-created
	 * lock is left alone (returns false) so the caller keeps waiting.
	 */
	private tryReclaimStaleLock(lockPath: string): boolean {
		try {
			const raw = fs.readFileSync(lockPath, "utf-8")
			const parsed = JSON.parse(raw) as { pid?: unknown; at?: unknown }
			if (typeof parsed?.pid !== "number" || typeof parsed?.at !== "number") {
				return false
			}
			if (Date.now() - parsed.at < PUBLICATION_LOCK_STALE_AFTER_MS) {
				return false
			}
			if (isProcessAlive(parsed.pid)) {
				return false
			}
			fs.unlinkSync(lockPath)
			return true
		} catch {
			return false
		}
	}

	/**
	 * Publish the document atomically. THROWS on any failure — the interim
	 * `writeToDisk` swallowed the error, which is the P0-02 defect.
	 */
	private publishDocument(document: Record<string, T>): void {
		const dir = path.dirname(this.fsPath)
		fs.mkdirSync(dir, { recursive: true })
		try {
			atomicWriteFileSync(this.fsPath, JSON.stringify(document, null, 2), this.fileMode)
		} catch (error) {
			Logger.error(`[${this.name}] failed to write to ${this.fsPath}:`, error)
			throw new DurablePublicationError(
				"publish-failed",
				`[${this.name}] failed to publish durable state to ${this.fsPath}`,
				error,
			)
		}
	}

	/**
	 * Lenient read used ONLY to seed the instance cache at construction.
	 * Publication never trusts this cache — see `setBatch`.
	 */
	private readFromDisk(): Record<string, T> {
		try {
			if (fs.existsSync(this.fsPath)) {
				const raw = fs.readFileSync(this.fsPath, "utf-8")
				if (raw.trim().length === 0) {
					return {}
				}
				const parsed = JSON.parse(raw)
				if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
					return parsed as Record<string, T>
				}
			}
		} catch (error) {
			Logger.error(`[${this.name}] failed to read from ${this.fsPath}:`, error)
		}
		return {}
	}
}

/**
 * Synchronously, atomically write data to a file using temp file + rename pattern.
 * Prefer core/storage's async atomicWriteFile to this.
 */
function atomicWriteFileSync(filePath: string, data: string, mode?: fs.Mode | undefined): void {
	const tmpPath = `${filePath}.tmp.${Date.now()}.${Math.random().toString(36).substring(7)}.json`
	try {
		fs.writeFileSync(tmpPath, data, {
			flag: "wx",
			encoding: "utf-8",
			mode,
		})
		// Rename temp file to target (atomic in most cases)
		fs.renameSync(tmpPath, filePath)
	} catch (error) {
		// Clean up temp file if it exists
		try {
			fs.unlinkSync(tmpPath)
		} catch {}
		throw error
	}
}
