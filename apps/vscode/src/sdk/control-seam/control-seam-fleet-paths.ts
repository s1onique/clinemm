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
import { chmodSync, lstatSync, mkdirSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

import { CONTROL_SEAM_DIR_MODE, CONTROL_SEAM_MAX_SOCKET_PATH_LENGTH } from "./control-seam-paths"

/** The explicit override for the fleet discovery root (tests / non-default installs). */
export const CONTROL_SEAM_FLEET_ROOT_ENV_VAR = "CLINEMM_CONTROL_SEAM_FLEET_ROOT"

/** The directory-name prefix of one incarnation directory. */
export const CONTROL_SEAM_FLEET_INSTANCE_DIR_PREFIX = "x-"

/** The AF_UNIX socket file name inside an incarnation directory. */
export const CONTROL_SEAM_FLEET_SOCKET_FILE_NAME = "s.sock"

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
export type ControlSeamFleetRootRefusal = "not-a-directory" | "symlink-refused" | "wrong-owner" | "unsafe-mode" | "unavailable"

export interface ControlSeamFleetRootError extends Error {
	readonly reason: ControlSeamFleetRootRefusal
}

function fleetRootError(reason: ControlSeamFleetRootRefusal, message: string): ControlSeamFleetRootError {
	const error = new Error(message) as Error & { reason: ControlSeamFleetRootRefusal }
	error.name = "ControlSeamFleetRootError"
	error.reason = reason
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
	if (typeof root !== "string" || root.length === 0) {
		throw fleetRootError("unavailable", "[ControlSeamFleet] the fleet discovery root is unavailable")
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
			throw fleetRootError("unavailable", "[ControlSeamFleet] the fleet discovery root could not be created")
		}
		// `mkdir` honours the umask, so re-assert the mode explicitly.
		try {
			chmodSync(root, CONTROL_SEAM_DIR_MODE)
		} catch {
			throw fleetRootError("unavailable", "[ControlSeamFleet] the fleet discovery root mode could not be set")
		}
	}
	const link = lstatSync(root)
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
