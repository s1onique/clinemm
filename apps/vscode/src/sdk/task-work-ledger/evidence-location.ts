/**
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W2) — SESSION
 * EVIDENCE LOCATION.
 *
 * THE GAP THIS CLOSES
 * -------------------
 * The predecessor admission repair established that a machine-checkable
 * condition is only admissible where the HOST can observe the artifact. In the
 * ordinary VS Code path that authority was the workspace alone — and the audited
 * repository is exactly where engineering evidence must NOT accumulate. So the
 * only admitted evidence location was the one location a dogfood run must leave
 * unchanged, and the predecessor witness could only proceed by supplying
 * `observationRoots` directly and writing the artifact with `fs.writeFileSync`:
 * a test-only grant on a test-only path. That is not production authority.
 *
 * WHAT THIS IS (AND IS NOT)
 * -------------------------
 * A small, session-owned DIRECTORY, host-created at the authoritative identity
 * boundary, that the ordinary verifier can observe and the ordinary engineering
 * tools can write:
 *
 *     <sessions dir>/<sessionId>.evidence
 *
 *   - it reuses the EXISTING session-data location (`resolveSessionDataDir()` /
 *     the `sessionsDir` the durable sidecar already lives in) — no new storage
 *     root and no new lifecycle, so deleting a session deletes its evidence with
 *     the containment and cleanup semantics that already apply there;
 *   - it is BOUND TO THE AUTHORITATIVE SESSION ID, so another session cannot
 *     observe it and a restore of the same session rediscovers the same path;
 *   - it is a SEPARATE directory, so evidence never shares a file with the
 *     ledgers/runtime files (`<sessionId>.work-ledger.json`, …);
 *   - it lives OUTSIDE the audited repository by construction, and a
 *     configuration that would place it inside a workspace root is REFUSED
 *     rather than granted;
 *   - it is NOT the session-data directory, not `/tmp`, not `$HOME`, and not a
 *     model-supplied path: the authority is one directory, named by the host.
 *
 * A refusal is not a session error: it yields NO grant, which leaves the
 * pre-existing (workspace-only) authority untouched. It never widens authority,
 * and it never turns a command path into verifier authority.
 */

import { mkdirSync, realpathSync, statSync } from "node:fs"
import { isAbsolute, join, relative, resolve, sep } from "node:path"

/** Suffix of the session-owned evidence directory. */
export const TWL_EVIDENCE_DIRECTORY_SUFFIX = ".evidence"

/** Why a session evidence location was not granted. */
export type TWLEvidenceLocationRefusal =
	/** The session identity is not a single, safe path segment. */
	| "session_identity_unusable"
	/** The session-data directory cannot be established as an absolute location. */
	| "session_data_dir_unusable"
	/** The directory cannot be created or is not a directory. */
	| "evidence_location_not_creatable"
	/** The resulting directory is not contained by the session-data directory. */
	| "evidence_location_outside_session_data"
	/** The resulting directory is inside an audited (workspace) root. */
	| "evidence_location_inside_audited_repository"

export interface TWLEvidenceLocation {
	/** The authoritative session this location belongs to. */
	readonly sessionId: string
	/** Canonical absolute path of the session-owned evidence directory. */
	readonly path: string
	/**
	 * The live observation grant.
	 *
	 * A resolver, not a frozen array, so it rides the SAME live-grant seam the
	 * verifier already re-resolves at every observation: if the directory is
	 * removed (session cleanup) the grant stops authorizing anything.
	 */
	readonly roots: () => readonly string[]
}

export type TWLEvidenceLocationResult =
	| { readonly kind: "granted"; readonly location: TWLEvidenceLocation }
	| { readonly kind: "refused"; readonly cause: TWLEvidenceLocationRefusal; readonly detail: string }

/**
 * A session identity must name ONE directory entry.
 *
 * The id is the authoritative session identity allocated by the runtime, so it
 * is never a path. Anything that could escape the session-data directory — a
 * separator, `..`, an empty/whitespace name, a NUL — is REFUSED instead of being
 * sanitized into a DIFFERENT location, because silently rewriting the identity
 * would let one session's evidence land in another session's directory.
 */
function isUsableSessionIdentity(sessionId: string): boolean {
	if (sessionId.length === 0) return false
	if (sessionId !== sessionId.trim()) return false
	if (sessionId === "." || sessionId === "..") return false
	if (sessionId.includes("/") || sessionId.includes("\\")) return false
	if (sessionId.includes("\0")) return false
	return true
}

/** True when `candidate` is a STRICT descendant of `root` (both canonical). */
function isStrictlyInside(root: string, candidate: string): boolean {
	const relativePath = relative(root, candidate)
	if (relativePath.length === 0) return false
	if (isAbsolute(relativePath)) return false
	return relativePath.split(sep)[0] !== ".."
}

/**
 * Open (create or rediscover) the session-owned evidence location.
 *
 * `workspaceRoots` is used ONLY to refuse a location that would fall inside the
 * audited repository; it never contributes authority.
 */
export function openTWLEvidenceLocation(input: {
	readonly sessionId: string
	/** The session-data directory the durable sidecar already uses. */
	readonly sessionsDir: string
	/** Audited repository roots — a location inside any of them is refused. */
	readonly workspaceRoots?: readonly string[]
}): TWLEvidenceLocationResult {
	const sessionId = input.sessionId
	if (!isUsableSessionIdentity(sessionId)) {
		return { kind: "refused", cause: "session_identity_unusable", detail: `session id ${JSON.stringify(sessionId)}` }
	}
	const sessionsDir = input.sessionsDir
	if (typeof sessionsDir !== "string" || !isAbsolute(sessionsDir)) {
		return { kind: "refused", cause: "session_data_dir_unusable", detail: `not absolute: ${String(sessionsDir)}` }
	}
	const candidate = join(resolve(sessionsDir), `${sessionId}${TWL_EVIDENCE_DIRECTORY_SUFFIX}`)
	let canonical = ""
	let canonicalSessionsDir = ""
	try {
		mkdirSync(candidate, { recursive: true })
		if (!statSync(candidate).isDirectory()) {
			return { kind: "refused", cause: "evidence_location_not_creatable", detail: `${candidate} is not a directory` }
		}
		canonical = realpathSync(candidate)
		canonicalSessionsDir = realpathSync(resolve(sessionsDir))
	} catch (error) {
		return {
			kind: "refused",
			cause: "evidence_location_not_creatable",
			detail: error instanceof Error ? error.message : String(error),
		}
	}
	// Containment is decided on REAL paths: a symlinked session-data directory is
	// still that directory, and a link escaping it is not inside it.
	if (!isStrictlyInside(canonicalSessionsDir, canonical)) {
		return {
			kind: "refused",
			cause: "evidence_location_outside_session_data",
			detail: `${canonical} is not inside ${canonicalSessionsDir}`,
		}
	}
	// Evidence must never accumulate in the audited repository.
	for (const workspaceRoot of input.workspaceRoots ?? []) {
		let canonicalWorkspace = ""
		try {
			canonicalWorkspace = realpathSync(resolve(workspaceRoot))
		} catch {
			continue
		}
		if (canonical === canonicalWorkspace || isStrictlyInside(canonicalWorkspace, canonical)) {
			return {
				kind: "refused",
				cause: "evidence_location_inside_audited_repository",
				detail: `${canonical} is inside workspace root ${canonicalWorkspace}`,
			}
		}
	}
	return {
		kind: "granted",
		location: {
			sessionId,
			path: canonical,
			// Live grant: re-resolved at every observation, exactly like every other
			// bounded grant. A removed directory authorizes nothing.
			roots: () => [canonical],
		},
	}
}
