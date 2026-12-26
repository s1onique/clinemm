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
 *
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-01 (W1/W2) — TWO
 * SEQUENTIAL DEFECTS THE IDENTITY REPAIR LEFT OPEN
 * ------------------------------------------------
 * W1 — INCARNATION. (4) compared the pathname's `(device, inode)` with NUMBERS
 * recorded at grant time. Numbers are not an incarnation. This checkout's
 * allocator happens to recycle 0/300 times, so the counterexample cannot even be
 * constructed on the real filesystem — but "the allocator did not recycle today"
 * is not an invariant. The grant now PINS the entry with an OPEN DIRECTORY
 * DESCRIPTOR (`openPin`), derives its authority from that descriptor, and
 * requires the pathname to claim the descriptor's identity
 * (`evidenceEntryIsSameIncarnation`). While the descriptor is open the pinned
 * inode stays allocated, so a replacement cannot obtain that identity. A grant
 * that cannot be pinned is REFUSED (`evidence_location_not_pinnable`) rather than
 * granted on numbers alone. Disposal is explicit (`location.dispose()`,
 * `disposeTWLEvidenceLocationGrant`, `closeTWLEvidenceLocationGrants`) and rides
 * the existing binding-disposal lifecycle; a disposed grant authorizes nothing,
 * for ever.
 *
 * W2 — DELETION AUTHORITY. Removal derived the entry from
 * `(canonical pathname, session id)` and deleted it recursively, which infers
 * OWNERSHIP from a NAME: a refused admission, an unrelated pre-existing directory
 * or another party's entry at that pathname would all have been deleted. Removal
 * now requires a grant record the host itself established, marked as CREATED by
 * the host, still matching this incarnation; anything else is
 * `refused_not_owned`, and a symbolic link is no longer unlinked (its target
 * survives). Ownership is remembered per process, so evidence created by an
 * earlier process is left in place rather than deleted on a name.
 *
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-02 (W1/W2/W3) — TWO
 * DESTRUCTIVE-AUTHORITY COUNTEREXAMPLES THE PREVIOUS CORRECTION LEFT OPEN
 * ---------------------------------------------------------------------------
 * The previous correction made the grant PIN the entry and made removal require
 * HOST-ESTABLISHED OWNERSHIP. Both are real repairs, and both stopped short of the
 * invariant they were meant to conserve, because ownership and incarnation were
 * still tracked SEPARATELY:
 *
 *   D1  the incarnation check in removal was guarded by `record.pin !== null`, so a
 *       DISPOSED grant skipped it entirely: dispose, remove the granted directory,
 *       put an unrelated directory at the same pathname, and the retained ownership
 *       flag deleted a directory the host never created;
 *   D2  ownership was inherited from the previous record for the same SESSION ID
 *       (`previous?.owned === true`). A re-grant closes the previous pin and pins
 *       whatever is at the pathname NOW, so replacing the directory and reopening
 *       the session identity produced a live pin, a matching identity and inherited
 *       ownership — three claims that all describe the REPLACEMENT.
 *
 * The corrected invariant is one predicate, not two flags:
 *
 *     recursive deletion requires host-established ownership
 *     AND continuous proof of the SAME DIRECTORY INCARNATION
 *
 * Concretely:
 *
 *   - the ownership claim is valid only with a LIVE PIN. A disposed descriptor
 *     authorizes nothing, so an unpinned record is RETAINED, not deleted. This is
 *     the deliberate trade: automatic cleanup applies while the grant is held and
 *     fail-closed retention applies afterwards (authorized, and far cheaper than a
 *     long-lived deletion-authority subsystem that would have to outlive disposal);
 *   - ownership is inherited by a re-grant ONLY while the previous pin is still
 *     open AND still denotes the same incarnation. A closed or superseded pin
 *     proves nothing about what is at the pathname now, so it inherits nothing;
 *   - an unreadable entry is a FAILURE, not an absence. `ENOENT` is the only fact
 *     that means "there is nothing here"; every other error means the disposition
 *     is unknown, and an unknown disposition never reports itself as cleaned up;
 *   - process teardown returns EVERY descriptor. Previously the record map was
 *     cleared inside the loop that released them, so only the first grant's
 *     descriptor was ever returned and the rest stayed open and authorized.
 */

import { closeSync, fstatSync, lstatSync, mkdirSync, openSync, realpathSync, rmSync } from "node:fs"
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
	 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-01 (W1). The entry
	 * could not be PINNED with an open directory descriptor, so the grant could
	 * not distinguish this directory incarnation from a later one at the same
	 * pathname. Refused rather than granted without incarnation authority.
	 */
	| "evidence_location_not_pinnable"

/**
 * The identity of ONE session-owned evidence entry.
 *
 * It names the exact canonical parent and the exact entry, plus the filesystem
 * identity the grant PINNED. Nothing here is a "root to be trusted": it is a
 * claim that must still hold at observation time.
 */
interface TWLEvidenceEntryIdentity {
	/** Canonical session-data directory that must be the entry's parent. */
	readonly canonicalParent: string
	/** The one entry name this session owns. */
	readonly entryName: string
	/** Filesystem identity pinned by the grant's descriptor at grant time. */
	readonly device: number
	readonly inode: number
}

/**
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-01 (W1) — the
 * filesystem identity a directory incarnation CLAIMS.
 *
 * This is deliberately a plain value: the invariant is a PURE predicate over
 * (a) what the grant pinned, (b) what the pathname currently claims and (c) what
 * the grant's own descriptor says. Expressing it as a value rather than as a
 * `statSync` call is what makes the invariant deterministically testable without
 * depending on the local allocator reproducing inode reuse — the allocator
 * probe for this checkout recycles 0/300 times, so a real-filesystem-only test
 * cannot even construct the counterexample.
 */
export interface TWLEvidenceObservedIdentity {
	readonly device: number
	readonly inode: number
}

/**
 * Does the entry at `entryPath` still denote the DIRECTORY INCARNATION the grant
 * pinned?
 *
 * SEQUENTIAL INCARNATION CONSERVATION. The predecessor check compared the
 * pathname's `(device, inode)` with NUMBERS recorded at grant time. Numbers are
 * not an incarnation: a directory can be removed and a DIFFERENT directory can
 * be created at the same pathname with a recycled identity, and the recorded
 * numbers then describe the replacement. The grant therefore pins the entry with
 * an OPEN DESCRIPTOR and derives its authority from that descriptor:
 *
 *   - `pinned === null` (no live descriptor: disposed, revoked, or never
 *     obtained) authorizes NOTHING. A grant that cannot name the object it holds
 *     cannot distinguish incarnations, which is exactly the reviewed-head shape;
 *   - the descriptor must still be the SAME object the grant recorded;
 *   - the pathname must claim the descriptor's identity, so the pathname still
 *     denotes the pinned directory rather than a different incarnation.
 *
 * The open descriptor is load-bearing: while it is held the pinned inode stays
 * allocated, so a replacement CANNOT obtain the same identity — the third check
 * cannot be satisfied by a recycled allocation. That is why this is stronger
 * than comparing recorded numbers, and it is why the guarantee does not depend
 * on allocator behaviour.
 */
export function evidenceEntryIsSameIncarnation(
	granted: TWLEvidenceObservedIdentity,
	observedFromPath: TWLEvidenceObservedIdentity | null,
	observedFromPinnedDescriptor: TWLEvidenceObservedIdentity | null,
): boolean {
	if (observedFromPinnedDescriptor === null) return false
	if (observedFromPinnedDescriptor.device !== granted.device) return false
	if (observedFromPinnedDescriptor.inode !== granted.inode) return false
	if (observedFromPath === null) return false
	if (observedFromPath.device !== observedFromPinnedDescriptor.device) return false
	return observedFromPath.inode === observedFromPinnedDescriptor.inode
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
	 * ONLY while that entry is still this session's own directory INCARNATION:
	 * removed, replaced, retargeted, unpinned, revoked or unreadable → NOTHING is
	 * authorized.
	 */
	readonly roots: () => readonly string[]
	/**
	 * Release the pinned descriptor. Idempotent; after it the grant authorizes
	 * nothing, and it never authorizes the descriptor's identity again even if a
	 * directory with the same numbers appears at the pathname.
	 */
	readonly dispose: () => void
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
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-01 (W1) — the LIVE PIN
 * of one evidence entry.
 *
 * The descriptor is opened once at grant time and held for the lifetime of the
 * grant. Holding it is not an optimisation: while the descriptor is open the OS
 * keeps that directory inode allocated, so a directory created later at the same
 * pathname CANNOT be given the same `(device, inode)` identity. The pin is what
 * turns "the numbers still match" into "this is the same directory".
 *
 * Disposal is a first-class operation (`close()`), idempotent, and the pin is
 * unusable once closed — a revoked grant can never be resurrected by
 * re-creating a directory at its old pathname.
 */
interface TWLEvidencePin {
	readonly descriptor: number
	closed: boolean
}

function fstatIdentity(pin: TWLEvidencePin): TWLEvidenceObservedIdentity | null {
	if (pin.closed) return null
	try {
		const stats = fstatSync(pin.descriptor)
		if (!stats.isDirectory()) return null
		return { device: stats.dev, inode: stats.ino }
	} catch {
		return null
	}
}

function closePin(pin: TWLEvidencePin): void {
	if (pin.closed) return
	// Mutate the shared record so every holder observes the closure.
	pin.closed = true
	try {
		closeSync(pin.descriptor)
	} catch {
		// An already-closed or invalid descriptor is already disposed.
	}
}

/**
 * Open (and hold) the pin for `entryPath`.
 *
 * A platform or filesystem that cannot open a directory descriptor yields
 * `null`, and the caller REFUSES the grant: without the pin this module cannot
 * distinguish one directory incarnation from another, and a refused grant
 * contributes no authority at all (the session keeps the pre-existing
 * workspace-only authority). Fail closed, never grant on numbers alone.
 */
function openPin(entryPath: string): TWLEvidencePin | null {
	let descriptor: number
	try {
		descriptor = openSync(entryPath, "r")
	} catch {
		return null
	}
	const stats = (() => {
		try {
			return fstatSync(descriptor)
		} catch {
			return null
		}
	})()
	if (stats === null || !stats.isDirectory()) {
		try {
			closeSync(descriptor)
		} catch {
			// Nothing else to release.
		}
		return null
	}
	const pin: TWLEvidencePin = { descriptor, closed: false }
	return pin
}

/**
 * The grant record the host remembers for a session.
 *
 * `owned` records whether THIS process created the directory (or inherited the
 * record from a grant that did), which is the ONLY thing that may authorize a
 * recursive deletion (W2). Remembering the identity after disposal is what lets
 * the session-deletion path prove ownership without holding a descriptor open
 * for a session that is no longer executing.
 */
interface TWLEvidenceGrantRecord {
	readonly entryPath: string
	readonly identity: TWLEvidenceObservedIdentity
	readonly owned: boolean
	pin: TWLEvidencePin | null
}

/** Bound on remembered grants, so a long-lived process cannot grow without limit. */
const TWL_EVIDENCE_GRANT_LIMIT = 256

const grantRecords = new Map<string, TWLEvidenceGrantRecord>()

function forgetGrant(sessionId: string): void {
	const record = grantRecords.get(sessionId)
	if (!record) return
	if (record.pin) closePin(record.pin)
	grantRecords.delete(sessionId)
}

function rememberGrant(sessionId: string, record: TWLEvidenceGrantRecord): void {
	forgetGrant(sessionId)
	if (grantRecords.size >= TWL_EVIDENCE_GRANT_LIMIT) {
		const oldest = grantRecords.keys().next()
		if (!oldest.done) forgetGrant(oldest.value)
	}
	grantRecords.set(sessionId, record)
}

/**
 * Release the pinned descriptor of a session's grant.
 *
 * The record (identity + ownership) is retained: revocation ends AUTHORITY, it
 * does not erase the host's knowledge of what it created, which the deletion
 * lifecycle still needs.
 */
export function disposeTWLEvidenceLocationGrant(sessionId: string): void {
	const record = grantRecords.get(sessionId)
	if (!record) return
	if (record.pin) {
		closePin(record.pin)
		record.pin = null
	}
}

/**
 * Release every pinned descriptor (process/session teardown).
 *
 * Descriptors are a real resource: this is the seam that returns them.
 *
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-02 (W3). The previous
 * shape cleared the record map INSIDE the loop that released the descriptors, so
 * `disposeTWLEvidenceLocationGrant` found no record for every session after the
 * first: their pins were never closed and those grants kept authorizing
 * observation (and, with a live pin, deletion) after process teardown had been
 * declared complete. Teardown now releases each pin from the record it belongs to
 * and clears the map once, afterwards.
 */
export function closeTWLEvidenceLocationGrants(): void {
	for (const record of grantRecords.values()) {
		if (record.pin) {
			closePin(record.pin)
			record.pin = null
		}
	}
	grantRecords.clear()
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
function holdsEvidenceEntryIdentity(entryPath: string, identity: TWLEvidenceEntryIdentity, pin: TWLEvidencePin): boolean {
	if (dirname(entryPath) !== identity.canonicalParent) return false
	if (basename(entryPath) !== identity.entryName) return false
	// The PATHNAME's claim. Never sufficient on its own: numbers are not an
	// incarnation, and this is what the reviewed head trusted.
	let observedFromPath: TWLEvidenceObservedIdentity | null = null
	let entry: ReturnType<typeof lstatSync> | null = null
	try {
		entry = lstatSync(entryPath)
	} catch {
		entry = null
	}
	if (entry !== null && !entry.isSymbolicLink() && entry.isDirectory()) {
		observedFromPath = { device: entry.dev, inode: entry.ino }
	}
	// The DESCRIPTOR's claim — the pinned object, which cannot be recycled while
	// it is open.
	const observedFromPinnedDescriptor = fstatIdentity(pin)
	if (!evidenceEntryIsSameIncarnation(identity, observedFromPath, observedFromPinnedDescriptor)) return false
	// Still the same canonical pathname, so no ancestor was swapped for a link.
	let canonical = ""
	try {
		canonical = realpathSync(entryPath)
	} catch {
		return false
	}
	return canonical === entryPath && dirname(canonical) === identity.canonicalParent
}

/**
 * ACT-CLINEMM-AA-05-30-C2 — HOST-MANAGED EVIDENCE NAMESPACE RESERVATION.
 *
 * The host-managed session evidence store does not exist by SPELLING: it exists
 * inside the HOST SESSION-DATA NAMESPACE that the identity boundary itself
 * resolved (`sessionsDir`, in production `resolveSessionDataDir()`). This
 * predicate answers whether a CANONICAL destination lies inside that host-owned
 * namespace.
 *
 * Why this is not a filename heuristic: the question is about the namespace the
 * host established its storage in, never about a name, a suffix or a substring.
 * A directory that merely looks like the store — anywhere outside the host
 * namespace — answers `false` here and stays an ordinary project destination.
 *
 * Why the reservation is a NAMESPACE property rather than a live-grant property:
 * disposal, revocation, replacement or process restart ends OBSERVATION
 * authority; it never turns a still-host-managed store into an ordinary task
 * destination. The namespace is what remains true across all of those states.
 *
 * Fail-closed note: an uncanonicalizable namespace yields `false` (no
 * reservation is claimed here); the ordinary canonical-containment and
 * nested-repository checks of the caller still apply unchanged.
 */
export function isHostManagedSessionEvidenceTarget(candidateCanonical: string, sessionsDir: string): boolean {
	const canonicalNamespace = canonicalSessionsDirectory(sessionsDir)
	if (canonicalNamespace === null) return false
	if (candidateCanonical === canonicalNamespace) return true
	return isStrictlyInside(canonicalNamespace, candidateCanonical)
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
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-02 (W1/W2) — does the
 * PREVIOUS record still hold the incarnation this grant just pinned?
 *
 * This is the ONLY way ownership may be inherited by a re-grant, and it is stated
 * as a question about a HELD OBJECT rather than about remembered numbers:
 *
 *   - the previous record must have established ownership (it CREATED the entry);
 *   - it must be about this exact entry pathname — a different canonical sessions
 *     directory is a different entry, however alike the names are;
 *   - its descriptor must still be OPEN. A disposed (or once-disposed and re-taken)
 *     descriptor proves nothing about what is at the pathname now;
 *   - and that descriptor must still denote the identity just pinned.
 *
 * Because the previous descriptor is still open, the object it pins cannot be
 * reallocated: "the identities agree" therefore means "this is the same directory",
 * not "a recycled allocation happens to agree". A directory that replaced the
 * granted one inherits NOTHING, since its identity differs from the held object's.
 * Ownership is thus never inherited from a session id, a pathname or numbers alone.
 */
function ownsPinnedIncarnation(
	previous: TWLEvidenceGrantRecord | undefined,
	entryPath: string,
	pinned: TWLEvidenceObservedIdentity,
): boolean {
	if (previous === undefined) return false
	if (!previous.owned) return false
	if (previous.entryPath !== entryPath) return false
	const heldIdentity = previous.pin === null ? null : fstatIdentity(previous.pin)
	if (heldIdentity === null) return false
	return heldIdentity.device === pinned.device && heldIdentity.inode === pinned.inode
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
	let createdByHost = false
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
		//
		// W2: OWNERSHIP is recorded only when THIS host actually created the
		// directory. An entry that already existed is a directory the host did not
		// create, and creating is the only thing that can authorize deleting it
		// recursively later.
		try {
			mkdirSync(canonicalParent, { recursive: true })
			mkdirSync(entryPath)
			createdByHost = true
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

	// W1: PIN the entry before publishing the grant. The descriptor is the
	// incarnation authority; without it the grant would be back to trusting
	// recorded numbers, so a failure to pin is a REFUSAL, never a weaker grant.
	const pin = openPin(entryPath)
	if (pin === null) {
		return {
			kind: "refused",
			cause: "evidence_location_not_pinnable",
			detail: `${entryPath} cannot be pinned with a directory descriptor`,
		}
	}
	const pinned = fstatIdentity(pin)
	if (pinned === null) {
		closePin(pin)
		return {
			kind: "refused",
			cause: "evidence_location_not_pinnable",
			detail: `${entryPath} has no readable directory descriptor identity`,
		}
	}
	const previous = grantRecords.get(sessionId)
	// ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-02 (W1/W2):
	// ownership survives a re-grant of the SAME session only while the previous
	// grant still HOLDS the same incarnation. It is never inferred from a session
	// id, a pathname or remembered numbers, and a disposed descriptor inherits
	// nothing — which is what closes the re-grant laundering counterexample.
	const owned = createdByHost || ownsPinnedIncarnation(previous, entryPath, pinned)
	const record: TWLEvidenceGrantRecord = { entryPath, identity: pinned, owned, pin }
	rememberGrant(sessionId, record)
	const identity: TWLEvidenceEntryIdentity = {
		canonicalParent,
		entryName,
		device: pinned.device,
		inode: pinned.inode,
	}
	return {
		kind: "granted",
		location: {
			sessionId,
			path: canonical,
			// Live grant: the ENTRY INCARNATION is re-established at every
			// observation, exactly like every other bounded grant. A removed,
			// replaced, retargeted, unpinned or unreadable entry authorizes
			// nothing.
			roots: () => (holdsEvidenceEntryIdentity(entryPath, identity, pin) ? [entryPath] : []),
			dispose: () => {
				closePin(pin)
				if (record.pin === pin) record.pin = null
			},
		},
	}
}

/**
 * ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-01 (W2) —
 * SESSION-OUTLIVED EVIDENCE, REMOVED ONLY WHERE OWNERSHIP IS ESTABLISHED.
 *
 * The session lifecycle removes `<sessions dir>/<sessionId>` and every file the
 * durable manifest references, but the sibling `<sessionId>.evidence` directory
 * is NOT referenced by that manifest, so it would otherwise outlive the session
 * it belongs to.
 *
 * The predecessor implementation derived the entry from
 * `(canonical pathname, session id)` and deleted it unconditionally, recursively.
 * That infers OWNERSHIP from a NAME: it would delete a pre-existing directory the
 * host never created — including one whose ADMISSION WAS REFUSED, and including
 * anything an unrelated party had put at that pathname.
 *
 * The corrected rule is smaller and strictly narrower: an entry may be removed
 * only when THIS host established it, and the entry is still that incarnation.
 *
 *   - a grant record for the session must exist (the host opened the location at
 *     the authoritative identity boundary);
 *   - the record must say the host CREATED the entry (an adopted pre-existing
 *     directory is not the host's to delete);
 *   - the record must still HOLD the entry: a live pinned descriptor, whose
 *     identity is the incarnation being deleted. ACT-CLINEMM-TWL-EVIDENCE-LOCATION-
 *     IDENTITY-01-CORRECTION-02 (W1): a DISPOSED descriptor authorizes nothing, so
 *     an unpinned record is RETAINED. The predecessor skipped the incarnation check
 *     whenever the pin was gone, which deleted whatever had meanwhile been placed
 *     at the pathname;
 *   - the entry must now be a real directory at the exact canonical pathname
 *     (not a link, `realpath === path`), and the pathname's identity must still be
 *     the pinned object's.
 *
 * Everything else is `refused_not_owned` — a refusal, never an inference. A
 * symbolic link is NOT unlinked: a link is a claim about another entry, the grant
 * refuses it, and unlinking it would be the same pathname-based authority the
 * rest of this rule removes. Its target therefore survives, and the disposition
 * is distinguishable from absence.
 *
 * STATED LIMITS. Ownership is remembered per PROCESS, and the authority to delete
 * is co-extensive with the HELD DESCRIPTOR. A session created by an earlier
 * process has no record here, and a session whose binding has been disposed no
 * longer holds its entry: in both cases the evidence directory is RETAINED in
 * place (fail closed, bounded, session-named). That retention is the deliberate
 * price of not maintaining a deletion-authority subsystem that outlives the
 * observation grant; the invariant "ownership AND continuous proof of the same
 * incarnation" cannot be conserved without a held object, and deleting on the
 * strength of a remembered name is exactly the defect being removed.
 */
export type TWLEvidenceLocationRemoval =
	| "removed"
	| "absent"
	| "not_a_directory"
	| "unusable"
	/** The host cannot establish that this entry is its own; nothing was deleted. */
	| "refused_not_owned"
	/** Ownership was established but the filesystem refused the inspection or deletion. */
	| "failed"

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
	} catch (error) {
		// ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-02 (W3). `ENOENT`
		// is the one fact that means "there is nothing here". Every other error means
		// the disposition is UNKNOWN — an unreadable parent, a symlink loop, an I/O
		// failure — and an unknown disposition must never report itself as already
		// cleaned up.
		if (isMissingEntry(error)) return "absent"
		return "failed"
	}

	// OWNERSHIP AND INCARNATION ARE ONE PREDICATE. No grant record (or a record
	// that did not create the entry) means this host has no authority over this
	// pathname at all: a refused admission, an unrelated pre-existing directory,
	// another session's evidence and the runtime's own files are all left untouched.
	const record = grantRecords.get(input.sessionId)
	if (!record || record.entryPath !== entryPath) return "refused_not_owned"
	if (!record.owned) return "refused_not_owned"
	// A DISPOSED DESCRIPTOR AUTHORIZES NOTHING (W1). Without the held object the
	// host cannot prove that what is at this pathname is the directory it created,
	// and a name is not a proof. Retain.
	if (record.pin === null) return "refused_not_owned"
	// A link is not the entry the host created, whatever its name.
	if (entry.isSymbolicLink()) return "refused_not_owned"
	if (!entry.isDirectory()) return "refused_not_owned"
	let canonical = ""
	try {
		canonical = realpathSync(entryPath)
	} catch {
		return "failed"
	}
	if (canonical !== entryPath) return "refused_not_owned"
	// CONTINUOUS INCARNATION. The pinned object must still be the granted one and
	// the pathname must still denote it, so a directory that replaced the granted
	// one cannot be deleted under the old grant's authority.
	const pinnedIdentity = fstatIdentity(record.pin)
	if (pinnedIdentity === null) return "refused_not_owned"
	const observedFromPath: TWLEvidenceObservedIdentity = { device: entry.dev, inode: entry.ino }
	if (!evidenceEntryIsSameIncarnation(record.identity, observedFromPath, pinnedIdentity)) {
		return "refused_not_owned"
	}
	try {
		rmSync(entryPath, { recursive: true, force: true })
	} catch {
		return "failed"
	}
	// The grant is revoked by the deletion, permanently: the record is dropped so
	// neither the descriptor nor the remembered identity can authorize anything
	// again.
	forgetGrant(input.sessionId)
	return "removed"
}
