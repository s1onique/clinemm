/**
 * ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01
 *
 * The FLEET DISCOVERY NAMESPACE for the embedded MCP control seam.
 *
 * The incumbent seam owns ONE fixed endpoint per Cline data directory
 * (`<dataDir>/control-seam/control.sock` + `token`), and that endpoint is
 * DELIBERATELY EXCLUSIVE: a second extension host sharing the same
 * `CLINE_DATA_DIR` cannot independently publish through it. That
 * exclusivity is a correct incumbent guarantee and is CONSERVED here — the
 * legacy fixed endpoint is untouched.
 *
 * This module adds a SECOND, per-incarnation namespace under ONE private,
 * user-local discovery root that is INDEPENDENT of the project, of the
 * workspace and of any individual `CLINE_DATA_DIR`:
 *
 *   <fleetRoot>/                               0700  owned by this uid
 *     enrollment.json                          0600  one-time operator enrollment
 *     x-<h24>/                                 0700  ONE incarnation directory
 *       descriptor.json                        0600  versioned publication record
 *       s.sock                                 0600  AF_UNIX listener (read-only)
 *       token                                  0600  this incarnation's read bearer
 *       owner.json                             0600  incumbent ownership record
 *
 * `<h24>` is the first 24 hex characters of `sha256(instanceId)`. Every
 * endpoint path is therefore DERIVED from a validated instance identity
 * inside the root: a descriptor never carries a caller-supplied path, and
 * no arbitrary path can be selected through discovery.
 *
 * WHY `/tmp/clinemm-fleet-<uid>` IS THE DEFAULT ROOT
 * --------------------------------------------------
 * An AF_UNIX `sock_path` is 104 usable bytes on macOS and Linux, and a
 * long `HOME` or a long macOS `TMPDIR` (`/var/folders/xx/.../T/`) leaves
 * no budget for a per-incarnation name. `/tmp` is short on both platforms,
 * so the derived socket path stays about 60 bytes — well inside the
 * incumbent `CONTROL_SEAM_MAX_SOCKET_PATH_LENGTH` budget.
 *
 * `/tmp` is world-writable with the sticky bit, so the root is NOT trusted
 * because of where it is: `ensureControlSeamFleetRoot()` verifies that the
 * root is a real directory (not a symlink), owned by THIS uid, with mode
 * 0700, and refuses otherwise. Another user squatting the path therefore
 * produces a fail-closed error, never a shared directory.
 *
 * Same-account trust: this is user-local same-account discovery. It is NOT
 * an isolation guarantee against a malicious process that already holds
 * this account's privileges.
 */

import { createHash } from "node:crypto"
import {
	chmodSync,
	closeSync,
	constants as fsConstants,
	fstatSync,
	lstatSync,
	mkdirSync,
	openSync,
	readSync,
	realpathSync,
	rmdirSync,
	statSync,
} from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"

import { CONTROL_SEAM_DIR_MODE, CONTROL_SEAM_FILE_MODE, CONTROL_SEAM_MAX_SOCKET_PATH_LENGTH } from "./control-seam-paths"

/** The explicit override for the fleet discovery root (tests / non-default installs). */
export const CONTROL_SEAM_FLEET_ROOT_ENV_VAR = "CLINEMM_CONTROL_SEAM_FLEET_ROOT"

/**
 * ACT-CLINEMM-LRI-01-C1-C6: the explicit override for the fleet TRANSPORT
 * root — the private namespace the runtime's listener is actually BOUND in,
 * which is INDEPENDENT of the discovery/publication tree.
 */
export const CONTROL_SEAM_FLEET_TRANSPORT_ROOT_ENV_VAR = "CLINEMM_CONTROL_SEAM_FLEET_TRANSPORT_ROOT"

/** The directory-name prefix of one incarnation directory. */
export const CONTROL_SEAM_FLEET_INSTANCE_DIR_PREFIX = "x-"

/** The AF_UNIX socket file name inside an incarnation directory. */
export const CONTROL_SEAM_FLEET_SOCKET_FILE_NAME = "s.sock"

/**
 * The AF_UNIX file name of the PHYSICAL bind socket inside the transport
 * incarnation directory (ACT-CLINEMM-LRI-01-C1-C6). The published
 * `<root>/x-<h24>/s.sock` is a validated symlink alias to this path.
 */
export const CONTROL_SEAM_FLEET_BIND_FILE_NAME = "b.sock"

/** The read-credential file name inside an incarnation directory. */
export const CONTROL_SEAM_FLEET_TOKEN_FILE_NAME = "token"

/** The publication-descriptor file name inside an incarnation directory. */
export const CONTROL_SEAM_FLEET_DESCRIPTOR_FILE_NAME = "descriptor.json"

/** The one-time operator enrollment record inside the fleet root. */
export const CONTROL_SEAM_FLEET_ENROLLMENT_FILE_NAME = "enrollment.json"

/**
 * The maximum accepted length of an instance identity.
 *
 * The incumbent generator (`createControlSeamInstanceId`) produces
 * `<pid>-<32 hex>` (about 40 characters). The bound is generous for that
 * and the derived directory name is a HASH (fixed length) anyway.
 */
export const CONTROL_SEAM_FLEET_MAX_INSTANCE_ID_LENGTH = 64

/** The instance identity character set. It is a NAME, never a path. */
const INSTANCE_ID_PATTERN = /^[A-Za-z0-9._-]+$/

/** The length of the hex digest used for the incarnation directory name. */
const INCARNATION_HASH_LENGTH = 24

/** The derived incarnation directory name pattern (validated on read). */
export const CONTROL_SEAM_FLEET_INSTANCE_DIR_PATTERN = new RegExp(
	`^${CONTROL_SEAM_FLEET_INSTANCE_DIR_PREFIX}[0-9a-f]{${INCARNATION_HASH_LENGTH}}$`,
)

/** True when `instanceId` is a well-formed instance identity. */
export function isControlSeamFleetInstanceId(value: unknown): value is string {
	return (
		typeof value === "string" &&
		value.length > 0 &&
		value.length <= CONTROL_SEAM_FLEET_MAX_INSTANCE_ID_LENGTH &&
		INSTANCE_ID_PATTERN.test(value)
	)
}

/**
 * The derived incarnation directory NAME for an instance identity.
 *
 * It is a hex digest, so the name is fixed-length, path-safe on every
 * platform, and cannot be chosen by a caller: the caller supplies an
 * instance ID, never a path.
 */
export function controlSeamFleetIncarnationDirName(instanceId: string): string {
	if (!isControlSeamFleetInstanceId(instanceId)) {
		throw new Error("[ControlSeamFleet] invalid instance identity")
	}
	const digest = createHash("sha256").update(instanceId, "utf8").digest("hex").slice(0, INCARNATION_HASH_LENGTH)
	return `${CONTROL_SEAM_FLEET_INSTANCE_DIR_PREFIX}${digest}`
}

/**
 * Resolve the fleet discovery root.
 *
 * Precedence:
 *   1. `CLINEMM_CONTROL_SEAM_FLEET_ROOT` (explicit operator/test override),
 *   2. `/tmp/clinemm-fleet-<uid>` on POSIX,
 *   3. `<home>/.clinemm-fleet` on Windows — AF_UNIX is not the incumbent
 *      transport there anyway; no TCP fallback is introduced.
 */
export function resolveControlSeamFleetRoot(env: NodeJS.ProcessEnv = process.env): string {
	const explicit = env[CONTROL_SEAM_FLEET_ROOT_ENV_VAR]?.trim()
	if (explicit && explicit.length > 0) {
		return explicit
	}
	if (process.platform === "win32") {
		return join(env.HOME?.trim() || homedir(), ".clinemm-fleet")
	}
	const uid = typeof process.getuid === "function" ? process.getuid() : 0
	return join("/tmp", `clinemm-fleet-${uid}`)
}

/** The incarnation directory for an instance identity under the root. */
export function resolveControlSeamFleetInstanceDir(root: string, instanceId: string): string {
	return join(root, controlSeamFleetIncarnationDirName(instanceId))
}

/**
 * ACT-CLINEMM-LRI-01-C1-C6: resolve the fleet TRANSPORT root — the private
 * namespace the runtime's AF_UNIX listener is BOUND in.
 *
 * WHY A SECOND ROOT
 * -----------------
 * An AF_UNIX listener remembers the pathname it was bound to and unlinks THAT
 * pathname when the runtime closes the handle. Binding inside the discovery
 * tree therefore couples the runtime's own teardown to the publication tree:
 * a substituted discovery root/incarnation directory redirects that unlink
 * into a foreign tree. The transport root is a SEPARATE private namespace, so
 * the runtime's bind and close address only a path this process owns for the
 * lifetime of the incarnation; the discovery tree holds only a validated
 * ALIAS to it.
 *
 * Precedence mirrors the discovery root exactly:
 *   1. `CLINEMM_CONTROL_SEAM_FLEET_TRANSPORT_ROOT` (explicit override),
 *   2. `/tmp/clinemm-fleet-transport-<uid>` on POSIX,
 *   3. `<home>/.clinemm-fleet-transport` on Windows.
 *
 * The derived transport incarnation directory name is the SAME derived
 * `<x-h24>` as the discovery incarnation (one identity, one derivation), and
 * the bind leaf is `b.sock`, so the transport path is about 7 bytes longer
 * than the published path and stays inside the AF_UNIX `sock_path` budget.
 */
export function resolveControlSeamFleetTransportRoot(env: NodeJS.ProcessEnv = process.env): string {
	const explicit = env[CONTROL_SEAM_FLEET_TRANSPORT_ROOT_ENV_VAR]?.trim()
	if (explicit && explicit.length > 0) {
		return explicit
	}
	if (process.platform === "win32") {
		return join(env.HOME?.trim() || homedir(), ".clinemm-fleet-transport")
	}
	const uid = typeof process.getuid === "function" ? process.getuid() : 0
	return join("/tmp", `clinemm-fleet-transport-${uid}`)
}

/** The TRANSPORT incarnation directory of one validated instance identity. */
export function resolveControlSeamFleetTransportInstanceDir(transportRoot: string, instanceId: string): string {
	return join(transportRoot, controlSeamFleetIncarnationDirName(instanceId))
}

/** The PHYSICAL bind socket path of one incarnation inside the transport root. */
export function resolveControlSeamFleetTransportSocketPath(transportRoot: string, instanceId: string): string {
	return join(resolveControlSeamFleetTransportInstanceDir(transportRoot, instanceId), CONTROL_SEAM_FLEET_BIND_FILE_NAME)
}

/** The AF_UNIX socket path of one incarnation. */
export function resolveControlSeamFleetSocketPath(root: string, instanceId: string): string {
	return join(resolveControlSeamFleetInstanceDir(root, instanceId), CONTROL_SEAM_FLEET_SOCKET_FILE_NAME)
}

/** The read-credential path of one incarnation. */
export function resolveControlSeamFleetTokenPath(root: string, instanceId: string): string {
	return join(resolveControlSeamFleetInstanceDir(root, instanceId), CONTROL_SEAM_FLEET_TOKEN_FILE_NAME)
}

/** The descriptor path of one incarnation. */
export function resolveControlSeamFleetDescriptorPath(root: string, instanceId: string): string {
	return join(resolveControlSeamFleetInstanceDir(root, instanceId), CONTROL_SEAM_FLEET_DESCRIPTOR_FILE_NAME)
}

/** The one-time operator enrollment record path. */
export function resolveControlSeamFleetEnrollmentPath(root: string): string {
	return join(root, CONTROL_SEAM_FLEET_ENROLLMENT_FILE_NAME)
}

/** The maximum accepted AF_UNIX byte length of a fleet socket path. */
export const CONTROL_SEAM_FLEET_MAX_SOCKET_PATH_LENGTH = CONTROL_SEAM_MAX_SOCKET_PATH_LENGTH

/** Whether a derived fleet socket path fits the platform's `sock_path` budget. */
export function isControlSeamFleetSocketPathUsable(socketPath: string): boolean {
	return Buffer.byteLength(socketPath, "utf8") <= CONTROL_SEAM_FLEET_MAX_SOCKET_PATH_LENGTH
}

/** Why the fleet root was refused. */
export type ControlSeamFleetRootRefusal =
	| "not-a-directory"
	| "symlink-refused"
	| "wrong-owner"
	| "unsafe-mode"
	| "unavailable"
	| "aliased-root"

export interface ControlSeamFleetRootError extends Error {
	readonly reason: ControlSeamFleetRootRefusal
}

function fleetRootError(reason: ControlSeamFleetRootRefusal, message: string, code?: string): ControlSeamFleetRootError {
	const error = new Error(message) as Error & { reason: ControlSeamFleetRootRefusal; code?: string }
	error.name = "ControlSeamFleetRootError"
	error.reason = reason
	if (code !== undefined) {
		error.code = code
	}
	return error
}

/**
 * Create (if absent) and VERIFY the private fleet discovery root.
 *
 * Fail-closed checks, in order:
 *   - a SYMLINK at the root path is refused (path traversal);
 *   - an existing non-directory is refused;
 *   - an existing directory owned by ANOTHER uid is refused;
 *   - an existing directory whose mode is not 0700 is refused;
 *   - a fresh directory is created 0700 and re-verified.
 *
 * Returns the root path. Throws `ControlSeamFleetRootError` otherwise.
 */
export function ensureControlSeamFleetRoot(root: string): string {
	return ensureControlSeamFleetPrivateRoot(root, "the fleet discovery root")
}

/**
 * ACT-CLINEMM-LRI-01-C1-C6: create (if absent) and VERIFY the private fleet
 * TRANSPORT root — the namespace the runtime's listener is actually bound in.
 * The checks are the discovery root's, unchanged; only the description in the
 * diagnostics differs, so an operator can tell WHICH namespace was refused.
 */
export function ensureControlSeamFleetTransportRoot(transportRoot: string): string {
	return ensureControlSeamFleetPrivateRoot(transportRoot, "the fleet transport root")
}

/** The shared fail-closed private-root creation/verification of both roots. */
function ensureControlSeamFleetPrivateRoot(root: string, description: string): string {
	if (typeof root !== "string" || root.length === 0) {
		throw fleetRootError("unavailable", `[ControlSeamFleet] ${description} is unavailable`)
	}
	let exists = true
	try {
		statSync(root)
	} catch {
		exists = false
	}
	if (!exists) {
		try {
			mkdirSync(root, { recursive: true, mode: CONTROL_SEAM_DIR_MODE })
		} catch {
			throw fleetRootError("unavailable", `[ControlSeamFleet] ${description} could not be created`)
		}
		// `mkdir` honours the umask, so re-assert the mode explicitly.
		try {
			chmodSync(root, CONTROL_SEAM_DIR_MODE)
		} catch {
			throw fleetRootError("unavailable", `[ControlSeamFleet] ${description} mode could not be set`)
		}
	}
	const link = lstatSync(root)
	if (link.isSymbolicLink()) {
		throw fleetRootError("symlink-refused", `[ControlSeamFleet] ${description} is a symbolic link; refusing`)
	}
	if (!link.isDirectory()) {
		throw fleetRootError("not-a-directory", `[ControlSeamFleet] ${description} is not a directory; refusing`)
	}
	const uid = typeof process.getuid === "function" ? process.getuid() : undefined
	if (uid !== undefined && link.uid !== uid) {
		throw fleetRootError("wrong-owner", `[ControlSeamFleet] ${description} is owned by another user; refusing`)
	}
	if ((link.mode & 0o777) !== CONTROL_SEAM_DIR_MODE) {
		throw fleetRootError(
			"unsafe-mode",
			`[ControlSeamFleet] ${description} mode is ${(link.mode & 0o777).toString(8)}; 700 is required`,
		)
	}
	return root
}

/**
 * ACT-CLINEMM-LRI-01-C1-C7: the CANONICAL identities of the two fleet
 * namespaces of one ADMITTED layout.
 */
export interface ControlSeamFleetCanonicalRoots {
	/** The verified absolute canonical identity of the discovery namespace. */
	readonly canonicalDiscoveryRoot: string
	/** The verified absolute canonical identity of the transport namespace. */
	readonly canonicalTransportRoot: string
}

/**
 * ACT-CLINEMM-LRI-01-C1-C6: REFUSE a discovery/transport layout in which a
 * substitution of the discovery tree could redirect the runtime's remembered
 * bind pathname.
 *
 * The separation is only real when the two roots are CANONICALLY DISTINCT and
 * neither contains the other: `/tmp` and `/private/tmp` are the same directory
 * on macOS, so a textual comparison would accept an aliased layout that is
 * physically one tree. Both roots are therefore resolved with `realpath` (they
 * must already exist) and compared segment-wise.
 *
 * Fail-closed: an unresolvable root is an "unavailable" refusal, never a
 * silent pass.
 */
export function assertControlSeamFleetRootSeparation(discoveryRoot: string, transportRoot: string): void {
	admitControlSeamFleetRoots(discoveryRoot, transportRoot)
}

/**
 * ACT-CLINEMM-LRI-01-C1-C7: ADMIT a fleet discovery/transport layout BY ITS
 * CANONICAL IDENTITY and RETURN the admitted pair.
 *
 * THE INVARIANT THIS ESTABLISHES
 * ------------------------------
 * Validating ONE spelling of a transport root and then OPERATING THROUGH
 * ANOTHER is the defect this admission closes. A configured transport root may
 * legitimately name the same private directory through an alias (the platform
 * `/tmp` -> `/private/tmp` alias, or any intermediate symlink bridge). The
 * canonical identity that the separation decision was actually made against is
 * therefore RETURNED, so the caller derives every physical transport path from
 * the identity that was verified — the bind pathname the runtime remembers and
 * unlinks on close, the publication alias target, the exclusive per-incarnation
 * directory, and the transport boundary verifier.
 *
 * The admission refuses, fail-closed:
 *   - a root that cannot be resolved canonically ("unavailable");
 *   - two roots that are canonically the same directory ("aliased-root");
 *   - two roots where one canonically contains the other ("aliased-root");
 *   - an admitted canonical transport root that is NOT an owned, private
 *     (0700), non-symlinked directory (its own `ControlSeamFleetRootError`).
 *
 * PREMISE: the canonical transport namespace and its ancestors remain stable
 * for the lifetime of the incarnation, and the discovery namespace remains
 * mutable under deterministic substitution. This admission ensures no
 * remembered physical pathname traverses the discovery namespace merely because
 * its configured spelling did; it is not a claim of general immunity against an
 * adversary that already holds this account's privileges.
 */
export function admitControlSeamFleetRoots(discoveryRoot: string, transportRoot: string): ControlSeamFleetCanonicalRoots {
	let canonicalDiscovery: string
	let canonicalTransport: string
	try {
		canonicalDiscovery = realpathSync(discoveryRoot)
		canonicalTransport = realpathSync(transportRoot)
	} catch {
		throw fleetRootError(
			"unavailable",
			"[ControlSeamFleet] the discovery and transport roots could not be resolved for separation; refusing",
		)
	}
	if (canonicalDiscovery === canonicalTransport) {
		throw fleetRootError(
			"aliased-root",
			"[ControlSeamFleet] the discovery root and the transport root resolve to the same directory; refusing",
		)
	}
	const nested = (parent: string, child: string): boolean => child.startsWith(parent.endsWith("/") ? parent : `${parent}/`)
	if (nested(canonicalDiscovery, canonicalTransport) || nested(canonicalTransport, canonicalDiscovery)) {
		throw fleetRootError("aliased-root", "[ControlSeamFleet] the discovery root and the transport root are nested; refusing")
	}
	// The identity that will actually be used is verified AT ADMISSION: the
	// canonical transport root must be OUR OWN private, non-symlinked directory.
	verifyControlSeamFleetRoot(canonicalTransport)
	return { canonicalDiscoveryRoot: canonicalDiscovery, canonicalTransportRoot: canonicalTransport }
}

/**
 * ACT-CLINEMM-LRI-01-C1-C6: EXCLUSIVELY create the transport incarnation
 * directory of this incarnation.
 *
 * `mkdirSync` WITHOUT `recursive` fails with `EEXIST` for an existing entry,
 * so this can never overwrite, reclaim or re-permission a path another owner
 * already holds — an ambiguous creation fails closed. The directory is then
 * verified as an owned, private (0700), non-symlinked directory.
 */
export function createControlSeamFleetTransportInstanceDir(transportRoot: string, instanceId: string): string {
	const dirPath = resolveControlSeamFleetTransportInstanceDir(transportRoot, instanceId)
	try {
		mkdirSync(dirPath, { mode: CONTROL_SEAM_DIR_MODE })
	} catch (error) {
		throw fleetRootError(
			"unavailable",
			"[ControlSeamFleet] the transport incarnation directory could not be created exclusively; refusing",
			(error as NodeJS.ErrnoException).code,
		)
	}
	try {
		chmodSync(dirPath, CONTROL_SEAM_DIR_MODE)
	} catch {
		throw fleetRootError("unavailable", "[ControlSeamFleet] the transport incarnation directory mode could not be set")
	}
	assertControlSeamFleetPrivateDir(transportRoot, dirPath)
	return dirPath
}

/**
 * Remove the transport incarnation directory ONLY when it is empty: a leftover
 * inert directory is harmless and is never another owner's, so a non-empty
 * directory is left in place rather than recursively deleted.
 */
export function pruneControlSeamFleetTransportInstanceDir(transportRoot: string, instanceId: string): void {
	const dirPath = resolveControlSeamFleetTransportInstanceDir(transportRoot, instanceId)
	try {
		rmdirSync(dirPath)
	} catch {
		// Not empty, already gone, or not removable: an inert leftover.
	}
}

/**
 * VERIFY the private fleet discovery root WITHOUT creating or chmod-ing
 * anything.
 *
 * Read-only inspection/discovery MUST NOT create an unenrolled root or
 * modify the permissions of an arbitrary directory: this is the read-only
 * counterpart of `ensureControlSeamFleetRoot`. It fails closed when the
 * root is absent, a symlink, a non-directory, owned by another uid, or
 * not mode 0700.
 */
export function verifyControlSeamFleetRoot(root: string): string {
	if (typeof root !== "string" || root.length === 0) {
		throw fleetRootError("unavailable", "[ControlSeamFleet] the fleet discovery root is unavailable")
	}
	let link: ReturnType<typeof lstatSync>
	try {
		link = lstatSync(root)
	} catch (error) {
		throw fleetRootError(
			"unavailable",
			"[ControlSeamFleet] the fleet discovery root is unavailable",
			(error as NodeJS.ErrnoException).code,
		)
	}
	if (link.isSymbolicLink()) {
		throw fleetRootError("symlink-refused", "[ControlSeamFleet] the fleet discovery root is a symbolic link; refusing")
	}
	if (!link.isDirectory()) {
		throw fleetRootError("not-a-directory", "[ControlSeamFleet] the fleet discovery root is not a directory; refusing")
	}
	const uid = typeof process.getuid === "function" ? process.getuid() : undefined
	if (uid !== undefined && link.uid !== uid) {
		throw fleetRootError("wrong-owner", "[ControlSeamFleet] the fleet discovery root is owned by another user; refusing")
	}
	if ((link.mode & 0o777) !== CONTROL_SEAM_DIR_MODE) {
		throw fleetRootError(
			"unsafe-mode",
			`[ControlSeamFleet] the fleet discovery root mode is ${(link.mode & 0o777).toString(8)}; 700 is required`,
		)
	}
	return root
}

/** Why a per-incarnation private boundary check failed. */
export type ControlSeamFleetBoundaryRefusal =
	| "symlink"
	| "not-a-directory"
	| "not-a-regular-file"
	| "wrong-owner"
	| "unsafe-mode"
	| "too-large"
	| "unreadable"

export interface ControlSeamFleetBoundaryError extends Error {
	readonly reason: ControlSeamFleetBoundaryRefusal
	/** The underlying errno code, when the failure came from one. */
	readonly code?: string
}

function boundaryError(reason: ControlSeamFleetBoundaryRefusal, message: string, code?: string): ControlSeamFleetBoundaryError {
	const error = new Error(message) as Error & { reason: ControlSeamFleetBoundaryRefusal; code?: string }
	error.name = "ControlSeamFleetBoundaryError"
	error.reason = reason
	if (code !== undefined) {
		error.code = code
	}
	return error
}

/**
 * Verify ONE incarnation directory is an OWNED, PRIVATE, NON-SYMLINKED
 * directory (0700, this uid) and that its resolved path stays INSIDE the
 * fleet root.
 *
 * This is the PER-RECORD policy: verifying the root's mode alone never
 * establishes the boundary of an incarnation directory that a sibling
 * user or a symlink supplied. `lstat` (never `stat`) is used so a symlink
 * is seen as a symlink rather than followed.
 */
export function assertControlSeamFleetPrivateDir(root: string, dirPath: string): void {
	let link: ReturnType<typeof lstatSync>
	try {
		link = lstatSync(dirPath)
	} catch (error) {
		throw boundaryError(
			"unreadable",
			"[ControlSeamFleet] the incarnation directory is unreadable",
			(error as NodeJS.ErrnoException).code,
		)
	}
	if (link.isSymbolicLink()) {
		throw boundaryError("symlink", "[ControlSeamFleet] the incarnation directory is a symbolic link; refusing")
	}
	if (!link.isDirectory()) {
		throw boundaryError("not-a-directory", "[ControlSeamFleet] the incarnation entry is not a directory; refusing")
	}
	const uid = typeof process.getuid === "function" ? process.getuid() : undefined
	if (uid !== undefined && link.uid !== uid) {
		throw boundaryError("wrong-owner", "[ControlSeamFleet] the incarnation directory is owned by another user; refusing")
	}
	if ((link.mode & 0o777) !== CONTROL_SEAM_DIR_MODE) {
		throw boundaryError(
			"unsafe-mode",
			`[ControlSeamFleet] the incarnation directory mode is ${(link.mode & 0o777).toString(8)}; 700 is required`,
		)
	}
	// The path must be strictly inside the root: the derived dir name has no
	// separator, so `dirPath` is `join(root, name)`. Guard against any crafted
	// input that escaped the root via `.`/`..`.
	if (!dirPath.startsWith(`${root}/`) || dirPath.slice(root.length + 1).includes("/")) {
		throw boundaryError("not-a-directory", "[ControlSeamFleet] the incarnation directory escapes the fleet root; refusing")
	}
}

/** Whether an owned incarnation directory was observed at the use boundary. */
export type ControlSeamFleetIncarnationBoundary = "present" | "absent"

/**
 * VERIFY the OWNED INCARNATION DIRECTORY of a validated instance identity AT
 * THE ACTUAL USE BOUNDARY (ACT-CLINEMM-LRI-01-C1-C2 O1).
 *
 * A path DERIVED from the identity is not by itself a directory boundary: the
 * incarnation directory is reached by TRAVERSING the fleet root, and the leaf
 * operations (open, unlink, rmdir) then address whatever that traversal
 * reaches. A symlink — at the root or at the derived incarnation entry —
 * therefore redirects a cleanup of "our" record into a FOREIGN tree, where a
 * structurally valid record for the selected identity can be planted. The
 * no-follow leaf check refuses a symlink LEAF but never constrained traversal
 * of the CONTAINING directory.
 *
 * This helper revalidates both containing levels, in order, read-only:
 *   1. the fleet root is still OUR private root (verifyControlSeamFleetRoot:
 *      not a symlink, a directory, this uid, mode 0700);
 *   2. the derived incarnation directory is still an owned, private,
 *      non-symlinked directory directly inside it
 *      (assertControlSeamFleetPrivateDir).
 *
 * Returns `"present"` when the owned directory was observed, `"absent"` when it
 * GENUINELY does not exist (ENOENT — an already-pruned incarnation is not an
 * unsafe one), and THROWS `ControlSeamFleetRootError` /
 * `ControlSeamFleetBoundaryError` for every other outcome. An unverifiable
 * boundary is therefore never silently reported as "absent": the caller
 * refuses the operation and leaves an inert leftover instead of guessing.
 *
 * PREMISES: POSIX filesystem semantics, same-account (single UID) trust. This
 * is a check at the boundary of use, not a claim of immunity against an
 * adversary that already holds this account's privileges and races the
 * check-to-use window.
 */
export function verifyControlSeamFleetIncarnationDir(root: string, instanceId: string): ControlSeamFleetIncarnationBoundary {
	if (!isControlSeamFleetInstanceId(instanceId)) {
		// A caller-supplied string is a NAME, never a path.
		throw boundaryError("not-a-directory", "[ControlSeamFleet] invalid instance identity; refusing")
	}
	try {
		verifyControlSeamFleetRoot(root)
	} catch (error) {
		const reason = (error as { reason?: string }).reason
		const code = (error as { code?: string }).code
		if (reason === "unavailable" && code === "ENOENT") {
			// No root means no incarnation directory of ours to address.
			return "absent"
		}
		throw error
	}
	const dirPath = resolveControlSeamFleetInstanceDir(root, instanceId)
	try {
		assertControlSeamFleetPrivateDir(root, dirPath)
	} catch (error) {
		const reason = (error as { reason?: string }).reason
		const code = (error as { code?: string }).code
		if (reason === "unreadable" && code === "ENOENT") {
			return "absent"
		}
		throw error
	}
	return "present"
}

/**
 * Read at most `maxBytes` from a PRIVATE regular file, failing closed on a
 * symlink leaf, a non-regular leaf (device, pipe, socket, directory), a
 * foreign owner, or an unsafe mode.
 *
 * The read is BOUNDED AT THE DESCRIPTOR: `fstat` bounds the accepted size
 * and `readSync` copies at most `maxBytes + 1` bytes, so an oversize file
 * never has its whole content loaded just to be rejected afterwards. The
 * file is opened with `O_NOFOLLOW` so a symlink leaf is refused at open
 * time (ELOOP) rather than followed into an arbitrary target.
 *
 * FAIL FAST ON A SPECIAL LEAF (ACT-CLINEMM-LRI-01-C1-C1 R1)
 * --------------------------------------------------------
 * The open also carries `O_NONBLOCK`. POSIX `open` of a read-only FIFO
 * BLOCKS until a writer appears, so without `O_NONBLOCK` a private FIFO
 * leaf never reached the regular-file check, the byte bound or the caller's
 * deadline — the read simply hung. With `O_NONBLOCK` the open returns
 * immediately for a FIFO/device leaf and the POST-OPEN `fstat` (which is
 * still the authority: a pre-open type test alone cannot survive a
 * replacement between the test and the open) refuses it as
 * `not-a-regular-file`. `O_NONBLOCK` does not change the read semantics of
 * a regular file on POSIX.
 *
 * Returns the raw contents (UTF-8). Throws `ControlSeamFleetBoundaryError`.
 */
export function readControlSeamFleetPrivateFile(
	filePath: string,
	maxBytes: number,
	options: { readonly requiredMode?: number } = {},
): string {
	const requiredMode = options.requiredMode ?? CONTROL_SEAM_FILE_MODE
	// A NO-FOLLOW LEAF CHECK IS NOT A DIRECTORY BOUNDARY
	// (ACT-CLINEMM-LRI-01-C1-C2 O1): the leaf is reached by TRAVERSING its
	// containing directory, so a symlink at the containing level still
	// addresses a FOREIGN tree while the leaf itself looks like a well-formed
	// private regular file. Every legitimate private fleet record lives
	// directly inside an OWNED, PRIVATE (0700), non-symlinked directory — the
	// fleet root or one derived incarnation directory — so the containing
	// directory is revalidated here as well. An unverifiable parent is refused
	// rather than read.
	const parentPath = dirname(filePath)
	let parentLink: ReturnType<typeof lstatSync>
	try {
		parentLink = lstatSync(parentPath)
	} catch (error) {
		throw boundaryError(
			"unreadable",
			"[ControlSeamFleet] the containing directory is unreadable",
			(error as NodeJS.ErrnoException).code,
		)
	}
	if (parentLink.isSymbolicLink()) {
		throw boundaryError("symlink", "[ControlSeamFleet] the containing directory is a symbolic link; refusing")
	}
	if (!parentLink.isDirectory()) {
		throw boundaryError("not-a-directory", "[ControlSeamFleet] the containing directory is not a directory; refusing")
	}
	const parentUid = typeof process.getuid === "function" ? process.getuid() : undefined
	if (parentUid !== undefined && parentLink.uid !== parentUid) {
		throw boundaryError("wrong-owner", "[ControlSeamFleet] the containing directory is owned by another user; refusing")
	}
	if ((parentLink.mode & 0o777) !== CONTROL_SEAM_DIR_MODE) {
		throw boundaryError(
			"unsafe-mode",
			`[ControlSeamFleet] the containing directory mode is ${(parentLink.mode & 0o777).toString(8)}; 700 is required`,
		)
	}
	let fd: number
	try {
		fd = openSync(filePath, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW | fsConstants.O_NONBLOCK)
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code
		if (code === "ELOOP") {
			throw boundaryError("symlink", "[ControlSeamFleet] refusing a symbolic link leaf")
		}
		throw boundaryError("unreadable", "[ControlSeamFleet] the private file is unreadable", code)
	}
	try {
		const stat = fstatSync(fd)
		if (stat.isSymbolicLink()) {
			throw boundaryError("symlink", "[ControlSeamFleet] refusing a symbolic link leaf")
		}
		if (!stat.isFile()) {
			throw boundaryError("not-a-regular-file", "[ControlSeamFleet] refusing a non-regular file leaf")
		}
		const uid = typeof process.getuid === "function" ? process.getuid() : undefined
		if (uid !== undefined && stat.uid !== uid) {
			throw boundaryError("wrong-owner", "[ControlSeamFleet] the private file is owned by another user; refusing")
		}
		if ((stat.mode & 0o777) !== requiredMode) {
			throw boundaryError(
				"unsafe-mode",
				`[ControlSeamFleet] the private file mode is ${(stat.mode & 0o777).toString(8)}; ${requiredMode.toString(8)} is required`,
			)
		}
		if (stat.size > maxBytes) {
			throw boundaryError("too-large", "[ControlSeamFleet] the private file exceeds the accepted byte bound")
		}
		const buffer = Buffer.allocUnsafe(maxBytes + 1)
		let total = 0
		for (;;) {
			const remaining = maxBytes + 1 - total
			if (remaining <= 0) {
				break
			}
			const read = readSync(fd, buffer, total, remaining, null)
			if (read <= 0) {
				break
			}
			total += read
		}
		if (total > maxBytes) {
			throw boundaryError("too-large", "[ControlSeamFleet] the private file exceeds the accepted byte bound")
		}
		return buffer.subarray(0, total).toString("utf8")
	} finally {
		closeSync(fd)
	}
}
