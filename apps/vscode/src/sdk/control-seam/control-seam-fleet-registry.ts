/**
 * ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01
 *
 * The FLEET REGISTRATION surface: a strictly versioned, strictly validated
 * publication descriptor per ClineMM host incarnation, inside the private
 * fleet root (`control-seam-fleet-paths.ts`).
 *
 * WHAT A DESCRIPTOR IS
 * --------------------
 * A NAVIGATION RECORD. It carries the incarnation identity (`instanceId`,
 * the ONLY routing identity), the owning pid, the publication time, the
 * host build identity, the advertised read-only inspection domains and an
 * optional bounded SANITIZED workspace LABEL (navigation metadata only —
 * never authority, never a routing key).
 *
 * It NEVER carries a bearer, a write credential, a transcript, an
 * environment dump, a provider endpoint or a credential path. The read
 * bearer lives in the incarnation's own 0600 `token` file and is never
 * copied into the descriptor or into a tool result.
 *
 * PUBLICATION AND WITHDRAWAL
 * --------------------------
 *   - the descriptor is written to a private temporary file in the SAME
 *     incarnation directory and then renamed into place, so a reader sees
 *     either the complete record or no record. It is published ONLY AFTER
 *     the AF_UNIX listener completed `listen()`;
 *   - withdrawal removes the record ONLY when it still carries THIS
 *     instance's identity, so an older disposer can never remove a newer
 *     registration;
 *   - a dead owner leaves a STALE descriptor behind. Staleness is
 *     REPORTED, never repaired by evicting, signalling or deleting an
 *     owner that cannot be proven dead (`process.kill(pid, 0)` is a HINT:
 *     a recycled pid is not the original incarnation, and a timeout is
 *     not proof of a dead process).
 */

import { opendirSync, renameSync, rmdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import {
	assertControlSeamFleetPrivateDir,
	CONTROL_SEAM_FLEET_DESCRIPTOR_FILE_NAME,
	CONTROL_SEAM_FLEET_INSTANCE_DIR_PATTERN,
	controlSeamFleetIncarnationDirName,
	isControlSeamFleetInstanceId,
	readControlSeamFleetPrivateFile,
	resolveControlSeamFleetDescriptorPath,
	resolveControlSeamFleetInstanceDir,
	verifyControlSeamFleetIncarnationDir,
	verifyControlSeamFleetRoot,
} from "./control-seam-fleet-paths"
import { CONTROL_SEAM_OWNER_FILE_NAME } from "./control-seam-ownership"
import { CONTROL_SEAM_FILE_MODE } from "./control-seam-paths"

/** The schema version of the fleet publication descriptor. */
export const CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION = 1

/** The maximum accepted descriptor byte size. */
export const CONTROL_SEAM_FLEET_MAX_DESCRIPTOR_BYTES = 4 * 1024

/**
 * The maximum accepted byte size of an incarnation OWNER record
 * (`owner.json`: `{ v, instanceId, pid, startedAt, tokenFingerprint }`).
 * Bounded so the ownership proof is read through the same descriptor-level
 * byte bound as every other private fleet record.
 */
export const CONTROL_SEAM_FLEET_MAX_OWNER_RECORD_BYTES = 1024

/** The maximum number of incarnation entries a discovery scan inspects. */
export const CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES = 64

/** The maximum length of the optional workspace LABEL. */
export const CONTROL_SEAM_FLEET_MAX_LABEL_LENGTH = 64

/** The read-only inspection domains this ACT advertises. */
export const CONTROL_SEAM_FLEET_DOMAINS = ["run"] as const

export type ControlSeamFleetDomain = (typeof CONTROL_SEAM_FLEET_DOMAINS)[number]

/** The descriptor a host incarnation publishes. */
export interface ControlSeamFleetDescriptor {
	readonly v: number
	readonly instanceId: string
	readonly pid: number
	readonly startedAt: number
	readonly extensionVersion: string
	readonly platform: string
	readonly protocolVersion: number
	readonly domains: readonly ControlSeamFleetDomain[]
	/** Navigation metadata ONLY. Never authority, never a routing key. */
	readonly label?: string
}

const ALLOWED_DESCRIPTOR_KEYS = new Set([
	"v",
	"instanceId",
	"pid",
	"startedAt",
	"extensionVersion",
	"platform",
	"protocolVersion",
	"domains",
	"label",
])

const MAX_EXTENSION_VERSION_LENGTH = 64
const MAX_PLATFORM_LENGTH = 32

/** A label is reduced to a bounded, printable, path-free navigation token. */
export function sanitizeControlSeamFleetLabel(raw: string | undefined): string | undefined {
	if (typeof raw !== "string") {
		return undefined
	}
	const chars: string[] = []
	for (const character of raw) {
		const code = character.codePointAt(0) ?? 0
		if (code < 0x20 || code === 0x7f || character === "\\" || character === "/") {
			chars.push(" ")
			continue
		}
		chars.push(character)
	}
	const cleaned = chars.join("").replace(/\s+/g, " ").trim().slice(0, CONTROL_SEAM_FLEET_MAX_LABEL_LENGTH).trim()
	return cleaned.length > 0 ? cleaned : undefined
}

/** True when a parsed value is a well-formed fleet publication descriptor. */
export function isControlSeamFleetDescriptor(value: unknown): value is ControlSeamFleetDescriptor {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return false
	const record = value as Record<string, unknown>
	for (const key of Object.keys(record)) {
		if (!ALLOWED_DESCRIPTOR_KEYS.has(key)) return false
	}
	if (record.v !== CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION) return false
	if (!isControlSeamFleetInstanceId(record.instanceId)) return false
	if (typeof record.pid !== "number" || !Number.isInteger(record.pid) || record.pid <= 0) return false
	if (typeof record.startedAt !== "number" || !Number.isFinite(record.startedAt) || record.startedAt <= 0) return false
	if (
		typeof record.extensionVersion !== "string" ||
		record.extensionVersion.length === 0 ||
		record.extensionVersion.length > MAX_EXTENSION_VERSION_LENGTH
	) {
		return false
	}
	if (typeof record.platform !== "string" || record.platform.length === 0 || record.platform.length > MAX_PLATFORM_LENGTH) {
		return false
	}
	if (typeof record.protocolVersion !== "number" || !Number.isInteger(record.protocolVersion)) return false
	if (!Array.isArray(record.domains) || record.domains.length === 0 || record.domains.length > 8) return false
	for (const domain of record.domains) {
		if (typeof domain !== "string" || !(CONTROL_SEAM_FLEET_DOMAINS as readonly string[]).includes(domain)) {
			return false
		}
	}
	if (record.label !== undefined) {
		if (typeof record.label !== "string" || record.label.length === 0) return false
		if (record.label.length > CONTROL_SEAM_FLEET_MAX_LABEL_LENGTH) return false
	}
	return true
}

/** The outcome of classifying one observed registration. */
export type ControlSeamFleetRegistrationStatus =
	/** A well-formed descriptor was read. */
	| "advertised"
	/** A well-formed descriptor was read, but the process is provably gone (HINT only). */
	| "stale"
	/** The entry could not be read as a descriptor at all. */
	| "malformed"
	/** The descriptor is well-formed but carries an unsupported schema version. */
	| "unsupported-version"

/** One observed registration, as DISCOVERED (not yet authenticated). */
export interface ControlSeamFleetRegistration {
	/**
	 * The validated instance identity the record established.
	 *
	 * Present ONLY when a record actually established it: an `advertised`
	 * or `stale` descriptor whose identity matches the derived directory
	 * name, or an `unsupported-version` record whose claimed identity is a
	 * valid instance id matching its directory. A malformed record with no
	 * valid identity is reported WITHOUT one — an id is never invented from
	 * a directory name or an untrusted claim.
	 */
	readonly instanceId?: string
	/** The incarnation directory name it was found in. */
	readonly dirName: string
	/** The classification. */
	readonly status: ControlSeamFleetRegistrationStatus
	/** The descriptor, when it parsed and validated. */
	readonly descriptor?: ControlSeamFleetDescriptor
	/** Whether the recorded pid still exists. A HINT, never proof of health. */
	readonly processAlive?: boolean
	/** Why a record was conservatively classified (never carries content). */
	readonly reason?: string
}

/** The outcome of ONE bounded discovery scan. */
export interface ControlSeamFleetScan {
	/**
	 * Whether the fleet root could be READ.
	 *
	 * `unavailable` is NOT an empty fleet: the root was absent, a symlink, a
	 * non-directory, foreign-owned, unsafe-mode, or unreadable. Discovery
	 * never creates the root and never reports an unreadable root as an
	 * empty success.
	 */
	readonly status: "ok" | "unavailable"
	/** The registrations observed, sorted by (identity ?? directory name). */
	readonly registrations: readonly ControlSeamFleetRegistration[]
	/** True when a scan cap prevented establishing full coverage. */
	readonly truncated: boolean
	/** How many incarnation-directory candidates were inspected. */
	readonly inspected: number
}

/**
 * Publish the descriptor for a READY incarnation.
 *
 * Atomic: the record is written to a private temporary file in the SAME
 * incarnation directory and then renamed into place, so a concurrent
 * reader never observes a partial record. Callers must invoke this ONLY
 * after the listener completed `listen()`.
 */
export function publishControlSeamFleetDescriptor(root: string, descriptor: ControlSeamFleetDescriptor): void {
	if (!isControlSeamFleetDescriptor(descriptor)) {
		throw new Error("[ControlSeamFleet] refusing to publish an invalid descriptor")
	}
	// PUBLICATION IS A USE BOUNDARY TOO (ACT-CLINEMM-LRI-01-C1-C2 O1): the
	// derived path is reached by traversing the root, so a symlink at either
	// containing level would write this incarnation's record into a FOREIGN
	// tree. The owned root + owned incarnation directory are revalidated here
	// and an absent/unsafe one refuses publication instead of writing.
	let boundary: "present" | "absent"
	try {
		boundary = verifyControlSeamFleetIncarnationDir(root, descriptor.instanceId)
	} catch {
		throw new Error("[ControlSeamFleet] the incarnation directory boundary could not be verified; refusing to publish")
	}
	if (boundary !== "present") {
		throw new Error("[ControlSeamFleet] the incarnation directory is not an owned private directory; refusing to publish")
	}
	const dir = resolveControlSeamFleetInstanceDir(root, descriptor.instanceId)
	const descriptorPath = resolveControlSeamFleetDescriptorPath(root, descriptor.instanceId)
	const payload = `${JSON.stringify(descriptor, null, 2)}\n`
	if (Buffer.byteLength(payload, "utf8") > CONTROL_SEAM_FLEET_MAX_DESCRIPTOR_BYTES) {
		throw new Error("[ControlSeamFleet] descriptor exceeds the publication byte bound")
	}
	const temporaryPath = join(dir, `${CONTROL_SEAM_FLEET_DESCRIPTOR_FILE_NAME}.${process.pid}.tmp`)
	writeFileSync(temporaryPath, payload, { mode: CONTROL_SEAM_FILE_MODE })
	renameSync(temporaryPath, descriptorPath)
}

/**
 * Withdraw THIS incarnation's registration.
 *
 * Ownership-proven: the published record is read back and removed ONLY
 * when it still carries `instanceId`. An older disposer can therefore
 * never remove a newer registration, and this instance never removes a
 * sibling incarnation's record.
 *
 * Returns `true` when the record was removed (or was already absent) and
 * `false` when the record belongs to somebody else and was left alone — or
 * when the ownership BOUNDARY itself could not be verified.
 *
 * The CLEANUP BOUNDARY IS REVALIDATED AT THE POINT OF USE
 * (ACT-CLINEMM-LRI-01-C1-C2 O1): a derived path is not by itself a directory
 * boundary. The fleet root must still be our private root and the derived
 * incarnation directory must still be an owned, private, non-symlinked
 * directory directly inside it. A symlink at either level would otherwise
 * redirect this removal into a FOREIGN tree — where the probe deleted an
 * external record that merely carried the selected identity. An unverifiable
 * boundary is refused and the leftover stays inert.
 */
export function withdrawControlSeamFleetDescriptor(root: string, instanceId: string): boolean {
	if (!isControlSeamFleetInstanceId(instanceId)) {
		return false
	}
	let boundary: "present" | "absent"
	try {
		boundary = verifyControlSeamFleetIncarnationDir(root, instanceId)
	} catch {
		// Unsafe / unverifiable root or incarnation directory: refuse, and
		// touch nothing at all.
		return false
	}
	if (boundary === "absent") {
		// Genuinely absent (ENOENT): there is nothing of ours to remove.
		return true
	}
	const descriptorPath = resolveControlSeamFleetDescriptorPath(root, instanceId)
	let raw: string
	try {
		// The SAME bounded, no-follow, mode/owner-checked private read the
		// discovery boundary uses. A cleanup path must never do an unbounded,
		// symlink-following whole-file read: a FIFO/oversize/symlink/loose
		// record settles as "left alone" instead of blocking or being
		// followed into an arbitrary target (ACT-CLINEMM-LRI-01-C1-C1 R3).
		raw = readControlSeamFleetPrivateFile(descriptorPath, CONTROL_SEAM_FLEET_MAX_DESCRIPTOR_BYTES)
	} catch (error) {
		const reason = (error as { reason?: string }).reason
		if (reason === "unreadable") {
			// Genuine absence (ENOENT) is an idempotent settlement; an
			// UNREADABLE record is NOT a successful withdrawal — the boundary
			// could not be established, so it is left inert.
			return (error as { code?: string }).code === "ENOENT"
		}
		// Present but not provably ours (symlink/FIFO/oversize/loose mode/
		// foreign owner): left in place, reported to the caller.
		return false
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch {
		return false
	}
	if (!isControlSeamFleetDescriptor(parsed) || parsed.instanceId !== instanceId) {
		return false
	}
	try {
		rmSync(descriptorPath, { force: true })
	} catch {
		return false
	}
	return true
}

/**
 * Remove an incarnation directory that THIS instance provably owns.
 *
 * Narrow and ownership-proven: the directory name is DERIVED from the
 * instance identity (a fresh incarnation therefore always has a different
 * directory), the incumbent ownership record inside it must still carry
 * that identity, and the removal only succeeds when the directory is
 * EMPTY. Any other incarnation's directory is never touched — a leftover
 * directory is inert.
 */
export function removeControlSeamFleetInstanceDir(root: string, instanceId: string): boolean {
	// The derived path is revalidated at the point of use: an owned, private,
	// non-symlinked incarnation directory inside our own private root
	// (ACT-CLINEMM-LRI-01-C1-C2 O1). An absent directory has nothing to remove;
	// an unsafe or unverifiable one is refused and left inert.
	let boundary: "present" | "absent"
	try {
		boundary = verifyControlSeamFleetIncarnationDir(root, instanceId)
	} catch {
		return false
	}
	if (boundary === "absent") {
		return false
	}
	const dir = resolveControlSeamFleetInstanceDir(root, instanceId)
	let raw: string
	try {
		// Bounded, no-follow, mode/owner-checked read: the owner record proves
		// ownership at the actual use boundary, so a FIFO/symlink/oversize/loose
		// record settles as "left alone" instead of blocking the cleanup path
		// (ACT-CLINEMM-LRI-01-C1-C1 R3).
		raw = readControlSeamFleetPrivateFile(join(dir, CONTROL_SEAM_OWNER_FILE_NAME), CONTROL_SEAM_FLEET_MAX_OWNER_RECORD_BYTES)
	} catch {
		return false
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch {
		return false
	}
	const record = parsed as Record<string, unknown>
	if (typeof record !== "object" || record === null || record.instanceId !== instanceId) {
		return false
	}
	try {
		rmdirSync(dir)
	} catch {
		return false
	}
	return true
}

/**
 * Remove an EMPTY incarnation directory after the incumbent dispose path
 * already released ownership.
 *
 * `rmdir` refuses a non-empty directory, so a leftover record keeps the
 * directory alive rather than being silently discarded. The name is the
 * derived one, so this can never address another incarnation.
 */
export function pruneControlSeamFleetInstanceDir(root: string, instanceId: string): boolean {
	// Revalidate the containing boundary before addressing the derived entry:
	// `rmdir` on a path reached through a symlinked parent would otherwise
	// address a FOREIGN (possibly empty) directory
	// (ACT-CLINEMM-LRI-01-C1-C2 O1). An absent entry is nothing to prune.
	let boundary: "present" | "absent"
	try {
		boundary = verifyControlSeamFleetIncarnationDir(root, instanceId)
	} catch {
		return false
	}
	if (boundary === "absent") {
		return false
	}
	const dir = resolveControlSeamFleetInstanceDir(root, instanceId)
	try {
		rmdirSync(dir)
		return true
	} catch {
		return false
	}
}

/** Whether a pid still exists. IMPORTED LAZILY to avoid a cycle at module load. */
function pidAliveHint(pid: number): boolean {
	try {
		process.kill(pid, 0)
		return true
	} catch (error) {
		return (error as NodeJS.ErrnoException).code !== "ESRCH"
	}
}

/** The outcome of classifying one candidate incarnation directory. */
type CandidateOutcome =
	| { readonly kind: "skip" }
	| { readonly kind: "registration"; readonly registration: ControlSeamFleetRegistration }

function malformedOutcome(dirName: string, reason: string, instanceId?: string): CandidateOutcome {
	return {
		kind: "registration",
		registration: {
			dirName,
			status: "malformed",
			reason,
			...(instanceId !== undefined ? { instanceId } : {}),
		},
	}
}

/**
 * Classify ONE candidate incarnation directory.
 *
 * TOTAL: arbitrary on-disk content — a `null`/primitive/array descriptor, a
 * bad key/type, an oversize or truncated record, an invalid id, a mismatched
 * directory hash, an unsupported schema, a disappeared file, a symlink leaf,
 * an unsafe mode or a foreign owner — yields a conservative classification
 * (or an explicit skip), NEVER an exception that aborts healthy discovery.
 * An identity is never invented from a directory name or an untrusted claim.
 */
function classifyControlSeamFleetCandidate(root: string, dirName: string): CandidateOutcome {
	const dirPath = join(root, dirName)
	try {
		assertControlSeamFleetPrivateDir(root, dirPath)
	} catch (error) {
		const reason = (error as { reason?: string }).reason
		const code = (error as { code?: string }).code
		if (reason === "unreadable" && code === "ENOENT") {
			// The incarnation directory does not exist: there is no registration
			// (a missing dir is not a malformed one). This is an explicit skip.
			return { kind: "skip" }
		}
		return malformedOutcome(dirName, reason ?? "unsafe-dir")
	}
	let raw: string
	try {
		raw = readControlSeamFleetPrivateFile(
			join(dirPath, CONTROL_SEAM_FLEET_DESCRIPTOR_FILE_NAME),
			CONTROL_SEAM_FLEET_MAX_DESCRIPTOR_BYTES,
		)
	} catch (error) {
		const reason = (error as { reason?: string }).reason
		if (reason === "unreadable" && (error as { code?: string }).code === "ENOENT") {
			// A directory without a descriptor is not a registration: an
			// incarnation that failed to start never advertised itself.
			return { kind: "skip" }
		}
		return malformedOutcome(dirName, reason ?? "unreadable")
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch {
		return malformedOutcome(dirName, "invalid-json")
	}
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
		// A valid JSON null/primitive/array is NOT a descriptor; never read a
		// property off it and never invent an id.
		return malformedOutcome(dirName, "not-an-object")
	}
	const record = parsed as Record<string, unknown>
	const claimed =
		typeof record.instanceId === "string" && isControlSeamFleetInstanceId(record.instanceId) ? record.instanceId : undefined
	let claimedMatchesDir = false
	if (claimed !== undefined) {
		try {
			claimedMatchesDir = controlSeamFleetIncarnationDirName(claimed) === dirName
		} catch {
			claimedMatchesDir = false
		}
	}
	if (typeof record.v === "number" && record.v !== CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION) {
		return {
			kind: "registration",
			registration: {
				dirName,
				status: "unsupported-version",
				...(claimedMatchesDir ? { instanceId: claimed } : {}),
				processAlive: typeof record.pid === "number" ? pidAliveHint(record.pid) : undefined,
				reason: "unsupported-version",
			},
		}
	}
	if (!isControlSeamFleetDescriptor(parsed)) {
		return malformedOutcome(dirName, "invalid-descriptor", claimedMatchesDir ? claimed : undefined)
	}
	// The directory name is DERIVED from the identity. A descriptor that does
	// not belong to the directory it sits in is a substituted record and is
	// never treated as advertised.
	let expectedDirName: string
	try {
		expectedDirName = controlSeamFleetIncarnationDirName(parsed.instanceId)
	} catch {
		return malformedOutcome(dirName, "invalid-identity")
	}
	if (expectedDirName !== dirName) {
		// A record that does not belong to the directory it sits in is a
		// SUBSTITUTED record. Its claimed identity is untrusted: it is never
		// reported as `instanceId`, because that field is the ONLY routing
		// identity a caller may select. Exposing the claim made one actual
		// endpoint selectable twice (ACT-CLINEMM-LRI-01-C1-C1 R2). The
		// diagnostic handle is the derived directory name only.
		return malformedOutcome(dirName, "identity-directory-mismatch")
	}
	const alive = pidAliveHint(parsed.pid)
	return {
		kind: "registration",
		registration: {
			instanceId: parsed.instanceId,
			dirName,
			status: alive ? "advertised" : "stale",
			descriptor: parsed,
			processAlive: alive,
		},
	}
}

/**
 * One BOUNDED discovery scan under the fleet root.
 *
 * BOUNDED and DETERMINISTIC:
 *   - the root is VERIFIED (read-only) — never created or chmod-ed; an
 *     absent/unsafe/unreadable root yields `status: "unavailable"`, which is
 *     NOT an empty fleet;
 *   - directory entries are streamed with `opendir`; only the first `limit`
 *     candidates whose name matches the FULL derived directory pattern are
 *     inspected, and seeing a further candidate marks `truncated` (an
 *     accurate coverage statement, not a fabricated global count);
 *   - every candidate is boundary-validated and read through a BOUNDED,
 *     no-follow, mode/owner-checked read;
 *   - every record is classified conservatively: one bad record never aborts
 *     healthy discovery and never invents an identity.
 *
 * Nothing is evicted, signalled or deleted here: discovery is READ-ONLY.
 */
export function scanControlSeamFleetRegistrations(root: string, options: { readonly limit?: number } = {}): ControlSeamFleetScan {
	try {
		verifyControlSeamFleetRoot(root)
	} catch {
		return { status: "unavailable", registrations: [], truncated: false, inspected: 0 }
	}
	const limit = Math.max(
		1,
		Math.min(options.limit ?? CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES, CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES),
	)
	const candidateNames: string[] = []
	let truncated = false
	let dir: ReturnType<typeof opendirSync>
	try {
		dir = opendirSync(root)
	} catch {
		return { status: "unavailable", registrations: [], truncated: false, inspected: 0 }
	}
	try {
		for (;;) {
			const entry = dir.readSync()
			if (entry === null) {
				break
			}
			if (!CONTROL_SEAM_FLEET_INSTANCE_DIR_PATTERN.test(entry.name)) {
				continue
			}
			if (candidateNames.length >= limit) {
				// A further real candidate exists beyond the scan cap: coverage
				// is not established, so report truncation truthfully.
				truncated = true
				break
			}
			candidateNames.push(entry.name)
		}
	} finally {
		dir.closeSync()
	}
	candidateNames.sort()
	const registrations: ControlSeamFleetRegistration[] = []
	for (const dirName of candidateNames) {
		const outcome = classifyControlSeamFleetCandidate(root, dirName)
		if (outcome.kind === "registration") {
			registrations.push(outcome.registration)
		}
	}
	const key = (entry: ControlSeamFleetRegistration): string => entry.instanceId ?? entry.dirName
	registrations.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))
	return { status: "ok", registrations, truncated, inspected: candidateNames.length }
}

/**
 * Discover the registrations under the fleet root (compatibility wrapper over
 * `scanControlSeamFleetRegistrations`).
 *
 * An unavailable root yields an empty list here; callers that must
 * distinguish "unavailable" from "empty" use the scan.
 */
export function listControlSeamFleetRegistrations(
	root: string,
	options: { readonly limit?: number } = {},
): readonly ControlSeamFleetRegistration[] {
	return scanControlSeamFleetRegistrations(root, options).registrations
}

/**
 * Find ONE registration by exact instance identity — DIRECTLY by the derived
 * incarnation directory, never by scanning.
 *
 * A malformed or stale sibling can therefore never occupy the target's scan
 * slot, and a targeted read never re-scans every entry. `undefined` when the
 * derived directory holds no record for that exact identity.
 */
export function findControlSeamFleetRegistration(root: string, instanceId: string): ControlSeamFleetRegistration | undefined {
	if (!isControlSeamFleetInstanceId(instanceId)) {
		return undefined
	}
	try {
		verifyControlSeamFleetRoot(root)
	} catch {
		return undefined
	}
	let dirName: string
	try {
		dirName = controlSeamFleetIncarnationDirName(instanceId)
	} catch {
		return undefined
	}
	const outcome = classifyControlSeamFleetCandidate(root, dirName)
	if (outcome.kind !== "registration") {
		return undefined
	}
	return outcome.registration
}
