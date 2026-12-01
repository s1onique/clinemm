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
 *
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01 (W2) — SESSION-DIRECTORY IDENTITY
 * ------------------------------------------------------------------------------
 * The first implementation asked a CONTAINMENT question ("does the resolved path
 * sit somewhere under the session-data directory?"). Containment is weaker than
 * IDENTITY, and four counterexamples were reproduced against it:
 *
 *   A  `<sessions>/A.evidence` → symlink to `<sessions>/B.evidence` was GRANTED,
 *      with A's canonical root equal to B's — session A observed session B's
 *      controlled artifact through the ordinary verifier;
 *   B  `<sessions>/C.evidence` → symlink to an ordinary INTERNAL session
 *      directory was GRANTED, so internal runtime data acquired evidence
 *      authority;
 *   C  the grant's `roots()` was a frozen array, so a REMOVED directory kept
 *      authorizing its pathname, and a REPLACED pathname canonicalized to a
 *      directory outside session data — the verifier read a controlled artifact
 *      there and reported `verified`;
 *   D  the directory was CREATED before the full refusal decision, so a refused
 *      configuration still mutated the audited workspace.
 *
 * The repair conserves the AUTHORITATIVE SESSION-DIRECTORY IDENTITY rather than
 * checking that some resolved path is somewhere under session data:
 *
 *   1. the evidence entry is the ONE entry
 *      `<canonical sessions dir>/<sessionId>.evidence` — an EXACT canonical
 *      parent and an EXACT session-bound entry name, never merely a descendant;
 *   2. a SYMBOLIC LINK occupying that entry is REFUSED. Refusing the link (not
 *      resolving it) is what makes (A) and (B) impossible: the entry must BE the
 *      session's own directory, not a name that points at somebody else's;
 *   3. creation happens only AFTER the audited-repository decision, so a
 *      REFUSAL creates nothing (D);
 *   4. the grant carries the LIVE ENTRY IDENTITY (device + inode) and re-checks
 *      it — still a directory, still not a link, still the same canonical
 *      pathname, still the same inode — every time `roots()` is resolved, which
 *      is the actual observation boundary. A removed, replaced, retargeted or
 *      invalid entry authorizes NOTHING (C);
 *   5. the configured session-data directory may itself be reached through a
 *      legitimate platform alias (`/tmp` → `/private/tmp`, `/var` → `/private/var`);
 *      that alias is canonicalized, not refused, because it names the SAME
 *      directory and therefore the SAME evidence entry;
 *   6. a legitimate restore stays supported: reopening the same session id in the
 *      same session-data directory rediscovers the same entry, and the entry it
 *      rediscovers is a real directory.
 *
 * WHAT IS AND IS NOT ESTABLISHED
 * ------------------------------
 * (4) closes SEQUENTIAL replacement: for every observation the verifier makes,
 * the authority was re-established immediately before it. It does NOT establish
 * ATOMIC filesystem confinement — a rename racing between the identity check and
 * the subsequent `stat`/`read` is not eliminated, because that would require
 * holding the entry open and reading through the descriptor, which the existing
 * observation interface does not do. Sequential replacement protection is what is
 * tested; a stronger concurrent-race guarantee is explicitly NOT claimed.
 */

import { lstatSync, mkdirSync, realpathSync, rmSync, statSync, unlinkSync } from "node:fs"
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { resolveRealPath } from "./host-verification"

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
	/** A symbolic link occupies the session-owned evidence-directory entry. */
	| "evidence_location_is_symbolic_link"
	/** The resulting directory is not contained by the session-data directory. */
	| "evidence_location_outside_session_data"
	/** The resulting directory is inside an audited (workspace) root. */
	| "evidence_location_inside_audited_repository"
	/** The canonical entry is not the exact session-bound directory. */
	| "evidence_location_identity_mismatch"

/**
 * The identity of ONE session-owned evidence entry.
 *
 * It names the exact canonical parent and the exact entry, plus the filesystem
 * identity of the directory that was observed at grant time. Nothing here is a
 * "root to be trusted": it is a claim that must still hold at observation time.
 */
interface TWLEvidenceEntryIdentity {
	/** Canonical session-data directory that must be the entry's parent. */
	readonly canonicalParent: string
	/** The one entry name this session owns. */
	readonly entryName: string
	/** Filesystem identity captured when the grant was issued. */
	readonly device: number
	readonly inode: number
}

export interface TWLEvidenceLocation {
	/** The authoritative session this location belongs to. */
	readonly sessionId: string
	/** Canonical absolute path of the session-owned evidence directory. */
	readonly path: string
	/**
	 * The live observation grant.
	 *
	 * A resolver, not a frozen array, so it rides the SAME live-grant seam the
	 * verifier already re-resolves at every observation. It returns the entry
	 * ONLY while that entry is still this session's own directory: removed,
	 * replaced, retargeted or unreadable → NOTHING is authorized.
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
 * Resolve the session-data directory ONCE, without creating anything.
 *
 * A configured location may legitimately reach the same directory through a
 * platform alias (`/tmp` → `/private/tmp` on macOS), and may not exist yet. Both
 * are handled by resolving the nearest existing ancestor and re-joining the
 * remainder — the same non-mutating canonicalization the verifier uses for future
 * artifacts, so this area has ONE notion of "the real location".
 */
function canonicalSessionsDirectory(sessionsDir: string): string | null {
	return resolveRealPath(resolve(sessionsDir))
}

function isMissingEntry(error: unknown): boolean {
	return (error as NodeJS.ErrnoException | undefined)?.code === "ENOENT"
}

/**
 * Is `entryPath` STILL this session's own evidence directory?
 *
 * Every question is asked of the entry itself, at observation time:
 *
 *   - the pathname still has the exact canonical parent and the exact entry name;
 *   - the entry EXISTS and is readable;
 *   - it is not a symbolic link (a link is a claim about another entry, and this
 *     grant is authority over ONE entry);
 *   - it is a directory;
 *   - it is the SAME directory that was granted (device + inode), so a removed
 *     entry that was later replaced — by a directory, by a link, by anything —
 *     is not silently re-authorized;
 *   - its canonical path is still the pathname itself, so no ancestor was swapped
 *     for a link.
 *
 * Anything that fails yields NO authority: failing closed is the only disposition
 * that cannot be widened by the shape of the failure.
 */
function holdsEvidenceEntryIdentity(entryPath: string, identity: TWLEvidenceEntryIdentity): boolean {
	if (dirname(entryPath) !== identity.canonicalParent) return false
	if (basename(entryPath) !== identity.entryName) return false
	let entry: ReturnType<typeof lstatSync>
	try {
		entry = lstatSync(entryPath)
	} catch {
		return false
	}
	if (entry.isSymbolicLink()) return false
	if (!entry.isDirectory()) return false
	if (entry.dev !== identity.device) return false
	if (entry.ino !== identity.inode) return false
	let canonical = ""
	try {
		canonical = realpathSync(entryPath)
	} catch {
		return false
	}
	return canonical === entryPath && dirname(canonical) === identity.canonicalParent
}

/** Whether `candidate` (canonical) is an audited workspace root or inside one. */
function refusesAuditedRepository(candidate: string, workspaceRoots: readonly string[] | undefined): boolean {
	for (const workspaceRoot of workspaceRoots ?? []) {
		const canonicalWorkspace = resolveRealPath(resolve(workspaceRoot))
		if (canonicalWorkspace === null) continue
		if (candidate === canonicalWorkspace || isStrictlyInside(canonicalWorkspace, candidate)) return true
	}
	return false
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
	const canonicalParent = canonicalSessionsDirectory(sessionsDir)
	if (canonicalParent === null) {
		return { kind: "refused", cause: "session_data_dir_unusable", detail: `cannot canonicalize: ${sessionsDir}` }
	}
	// THE entry: one exact name in one exact canonical parent. Joining (rather
	// than resolving an arbitrary name) is what makes the parent and the entry
	// name a CONSERVED IDENTITY rather than a containment question.
	const entryName = `${sessionId}${TWL_EVIDENCE_DIRECTORY_SUFFIX}`
	const entryPath = join(canonicalParent, entryName)
	if (dirname(entryPath) !== canonicalParent || basename(entryPath) !== entryName) {
		return {
			kind: "refused",
			cause: "evidence_location_identity_mismatch",
			detail: `${entryPath} is not ${entryName} in ${canonicalParent}`,
		}
	}
	// Evidence must never accumulate in the audited repository — decided BEFORE
	// anything is created, so a refusal cannot mutate the workspace it refused.
	if (refusesAuditedRepository(entryPath, input.workspaceRoots)) {
		return {
			kind: "refused",
			cause: "evidence_location_inside_audited_repository",
			detail: `${entryPath} is inside an audited workspace root`,
		}
	}

	// Inspect the entry BEFORE creating it: an existing symbolic link is a
	// DIFFERENT entry wearing this session's name, and it is refused as such.
	let existing: ReturnType<typeof lstatSync> | null = null
	try {
		existing = lstatSync(entryPath)
	} catch (error) {
		if (!isMissingEntry(error)) {
			return {
				kind: "refused",
				cause: "evidence_location_not_creatable",
				detail: error instanceof Error ? error.message : String(error),
			}
		}
	}
	if (existing !== null) {
		if (existing.isSymbolicLink()) {
			return {
				kind: "refused",
				cause: "evidence_location_is_symbolic_link",
				detail: `${entryPath} is a symbolic link, not the session's own directory`,
			}
		}
		if (!existing.isDirectory()) {
			return { kind: "refused", cause: "evidence_location_not_creatable", detail: `${entryPath} is not a directory` }
		}
	} else {
		// The entry does not exist: create the session-data directory (if the
		// lifecycle has not yet) and then the entry itself. The entry is created
		// NON-recursively, so an entry that appears concurrently is reported as
		// `EEXIST` and re-inspected below rather than adopted blindly.
		try {
			mkdirSync(canonicalParent, { recursive: true })
			mkdirSync(entryPath)
		} catch (error) {
			if ((error as NodeJS.ErrnoException | undefined)?.code !== "EEXIST") {
				return {
					kind: "refused",
					cause: "evidence_location_not_creatable",
					detail: error instanceof Error ? error.message : String(error),
				}
			}
		}
	}

	// Re-inspect what is ACTUALLY at the entry now, and decide on its identity.
	let canonical = ""
	let live: ReturnType<typeof statSync>
	try {
		const inspected = lstatSync(entryPath)
		if (inspected.isSymbolicLink()) {
			return {
				kind: "refused",
				cause: "evidence_location_is_symbolic_link",
				detail: `${entryPath} is a symbolic link, not the session's own directory`,
			}
		}
		if (!inspected.isDirectory()) {
			return { kind: "refused", cause: "evidence_location_not_creatable", detail: `${entryPath} is not a directory` }
		}
		canonical = realpathSync(entryPath)
		live = statSync(entryPath)
	} catch (error) {
		return {
			kind: "refused",
			cause: "evidence_location_not_creatable",
			detail: error instanceof Error ? error.message : String(error),
		}
	}
	if (canonical !== entryPath) {
		return {
			kind: "refused",
			cause: "evidence_location_identity_mismatch",
			detail: `${entryPath} canonicalizes to ${canonical}`,
		}
	}
	// The entry is a strict descendant of the canonical session-data directory by
	// construction; the check is kept as a structural invariant so a future edit
	// that stops JOINING cannot silently grant the session-data directory itself.
	if (!isStrictlyInside(canonicalParent, canonical)) {
		return {
			kind: "refused",
			cause: "evidence_location_outside_session_data",
			detail: `${canonical} is not inside ${canonicalParent}`,
		}
	}
	if (refusesAuditedRepository(canonical, input.workspaceRoots)) {
		// Re-checked on the REAL path of the entry that would actually be granted:
		// a session-data directory that resolves into the repository is refused even
		// when its lexical name was elsewhere.
		return {
			kind: "refused",
			cause: "evidence_location_inside_audited_repository",
			detail: `${canonical} is inside an audited workspace root`,
		}
	}

	const identity: TWLEvidenceEntryIdentity = {
		canonicalParent,
		entryName,
		device: live.dev,
		inode: live.ino,
	}
	return {
		kind: "granted",
		location: {
			sessionId,
			path: canonical,
			// Live grant: the ENTRY IDENTITY is re-established at every observation,
			// exactly like every other bounded grant. A removed, replaced,
			// retargeted or unreadable entry authorizes nothing.
			roots: () => (holdsEvidenceEntryIdentity(entryPath, identity) ? [entryPath] : []),
		},
	}
}

/**
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01 (W2) — SESSION-OUTLIVED EVIDENCE.
 *
 * The session lifecycle removes `<sessions dir>/<sessionId>` and every file the
 * durable manifest references, but the sibling `<sessionId>.evidence` directory is
 * NOT referenced by that manifest, so it would otherwise outlive the session it
 * belongs to — and a later session that reuses the identity would rediscover
 * another session's controlled artifacts.
 *
 * This is the EXISTING cleanup seam the host's session-deletion path already
 * runs, not a new retention service: it removes exactly the one entry this module
 * owns, and it never follows a symbolic link — a link occupying the entry is
 * unlinked (the link, never its target), and a directory is removed recursively
 * only when its canonical path is the entry pathname itself.
 *
 * Returns what happened, so the lifecycle can be tested without walking the
 * filesystem a second time.
 */
export type TWLEvidenceLocationRemoval = "removed" | "absent" | "not_a_directory" | "unusable"

export function removeTWLEvidenceLocation(input: {
	readonly sessionId: string
	readonly sessionsDir: string
}): TWLEvidenceLocationRemoval {
	if (!isUsableSessionIdentity(input.sessionId)) return "unusable"
	if (typeof input.sessionsDir !== "string" || !isAbsolute(input.sessionsDir)) return "unusable"
	const canonicalParent = canonicalSessionsDirectory(input.sessionsDir)
	if (canonicalParent === null) return "unusable"
	const entryName = `${input.sessionId}${TWL_EVIDENCE_DIRECTORY_SUFFIX}`
	const entryPath = join(canonicalParent, entryName)
	if (dirname(entryPath) !== canonicalParent || basename(entryPath) !== entryName) return "unusable"
	let entry: ReturnType<typeof lstatSync>
	try {
		entry = lstatSync(entryPath)
	} catch {
		return "absent"
	}
	if (entry.isSymbolicLink()) {
		// Remove the LINK. Recursing into a link would delete somebody else's
		// directory — exactly the authority this module refuses to grant.
		try {
			unlinkSync(entryPath)
			return "removed"
		} catch {
			return "absent"
		}
	}
	if (!entry.isDirectory()) return "not_a_directory"
	let canonical = ""
	try {
		canonical = realpathSync(entryPath)
	} catch {
		return "absent"
	}
	if (canonical !== entryPath) return "not_a_directory"
	try {
		rmSync(entryPath, { recursive: true, force: true })
		return "removed"
	} catch {
		return "absent"
	}
}
