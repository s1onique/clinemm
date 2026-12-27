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

import { readdirSync, readFileSync, renameSync, rmdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import {
	CONTROL_SEAM_FLEET_DESCRIPTOR_FILE_NAME,
	CONTROL_SEAM_FLEET_INSTANCE_DIR_PREFIX,
	ensureControlSeamFleetRoot,
	isControlSeamFleetInstanceId,
	resolveControlSeamFleetDescriptorPath,
	resolveControlSeamFleetInstanceDir,
} from "./control-seam-fleet-paths"
import { CONTROL_SEAM_OWNER_FILE_NAME } from "./control-seam-ownership"
import { CONTROL_SEAM_FILE_MODE } from "./control-seam-paths"

/** The schema version of the fleet publication descriptor. */
export const CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION = 1

/** The maximum accepted descriptor byte size. */
export const CONTROL_SEAM_FLEET_MAX_DESCRIPTOR_BYTES = 4 * 1024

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
	/** The instance identity the record claims. */
	readonly instanceId: string
	/** The incarnation directory name it was found in. */
	readonly dirName: string
	/** The classification. */
	readonly status: ControlSeamFleetRegistrationStatus
	/** The descriptor, when it parsed and validated. */
	readonly descriptor?: ControlSeamFleetDescriptor
	/** Whether the recorded pid still exists. A HINT, never proof of health. */
	readonly processAlive?: boolean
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
 * `false` when the record belongs to somebody else and was left alone.
 */
export function withdrawControlSeamFleetDescriptor(root: string, instanceId: string): boolean {
	if (!isControlSeamFleetInstanceId(instanceId)) {
		return false
	}
	const descriptorPath = resolveControlSeamFleetDescriptorPath(root, instanceId)
	let raw: string
	try {
		raw = readFileSync(descriptorPath, "utf8")
	} catch {
		// Already absent: nothing of ours to remove.
		return true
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
	const dir = resolveControlSeamFleetInstanceDir(root, instanceId)
	let raw: string
	try {
		raw = readFileSync(join(dir, CONTROL_SEAM_OWNER_FILE_NAME), "utf8")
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

/**
 * Discover the registrations under the fleet root.
 *
 * BOUNDED and DETERMINISTIC:
 *   - only entries whose NAME matches the derived incarnation-directory
 *     pattern are inspected (a stray file, a symlink or a foreign name is
 *     skipped and never followed);
 *   - at most `CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES` entries are
 *     inspected, and the result is sorted by instance identity;
 *   - each descriptor read is bounded to
 *     `CONTROL_SEAM_FLEET_MAX_DESCRIPTOR_BYTES`;
 *   - a record that is not readable/valid is REPORTED as `malformed` (or
 *     `unsupported-version`) rather than being silently dropped.
 *
 * Nothing is evicted, signalled or deleted here: discovery is READ-ONLY.
 */
export function listControlSeamFleetRegistrations(
	root: string,
	options: { readonly limit?: number } = {},
): readonly ControlSeamFleetRegistration[] {
	const verifyRoot = (): string | undefined => {
		try {
			ensureControlSeamFleetRoot(root)
			return root
		} catch {
			return undefined
		}
	}
	if (verifyRoot() === undefined) {
		return []
	}
	let names: readonly string[]
	try {
		names = readdirSync(root)
	} catch {
		return []
	}
	const limit = Math.max(
		1,
		Math.min(options.limit ?? CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES, CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES),
	)
	const candidates = names
		.filter((name) => name.startsWith(CONTROL_SEAM_FLEET_INSTANCE_DIR_PREFIX))
		.sort()
		.slice(0, limit)
	const registrations: ControlSeamFleetRegistration[] = []
	for (const dirName of candidates) {
		const dirPath = join(root, dirName)
		let raw: string
		try {
			raw = readFileSync(join(dirPath, CONTROL_SEAM_FLEET_DESCRIPTOR_FILE_NAME), "utf8")
		} catch {
			// A directory without a descriptor is not a registration: an
			// incarnation that failed to start never advertised itself.
			continue
		}
		if (Buffer.byteLength(raw, "utf8") > CONTROL_SEAM_FLEET_MAX_DESCRIPTOR_BYTES) {
			registrations.push({ instanceId: dirName, dirName, status: "malformed" })
			continue
		}
		let parsed: unknown
		try {
			parsed = JSON.parse(raw)
		} catch {
			registrations.push({ instanceId: dirName, dirName, status: "malformed" })
			continue
		}
		const record = parsed as Record<string, unknown>
		if (
			typeof record === "object" &&
			record !== null &&
			typeof record.v === "number" &&
			record.v !== CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION &&
			typeof record.instanceId === "string"
		) {
			registrations.push({
				instanceId: record.instanceId,
				dirName,
				status: "unsupported-version",
				processAlive: typeof record.pid === "number" ? pidAliveHint(record.pid) : undefined,
			})
			continue
		}
		if (!isControlSeamFleetDescriptor(parsed)) {
			registrations.push({
				instanceId: typeof record.instanceId === "string" ? record.instanceId : dirName,
				dirName,
				status: "malformed",
			})
			continue
		}
		// The directory name is DERIVED from the identity. A descriptor that
		// does not belong to the directory it sits in is a substituted record.
		let expectedDirName: string
		try {
			expectedDirName = resolveControlSeamFleetInstanceDir(root, parsed.instanceId).slice(root.length + 1)
		} catch {
			registrations.push({ instanceId: parsed.instanceId, dirName, status: "malformed" })
			continue
		}
		if (expectedDirName !== dirName) {
			registrations.push({ instanceId: parsed.instanceId, dirName, status: "malformed" })
			continue
		}
		const alive = pidAliveHint(parsed.pid)
		registrations.push({
			instanceId: parsed.instanceId,
			dirName,
			status: alive ? "advertised" : "stale",
			descriptor: parsed,
			processAlive: alive,
		})
	}
	return registrations.sort((a, b) => (a.instanceId < b.instanceId ? -1 : a.instanceId > b.instanceId ? 1 : 0))
}

/** Find ONE registration by exact instance identity. */
export function findControlSeamFleetRegistration(root: string, instanceId: string): ControlSeamFleetRegistration | undefined {
	if (!isControlSeamFleetInstanceId(instanceId)) {
		return undefined
	}
	return listControlSeamFleetRegistrations(root).find((entry) => entry.instanceId === instanceId)
}
