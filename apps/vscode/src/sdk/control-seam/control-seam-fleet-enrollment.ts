/**
 * ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01
 *
 * ONE-TIME OPERATOR ENROLLMENT for the fleet discovery surface, and its
 * activation resolution.
 *
 * REACHABILITY and PERMISSION are two independent decisions:
 *
 *   - REACHABILITY is the central dogfood feature registry's answer for
 *     the `control-seam-fleet-discovery` feature (explicit operator
 *     override wins, then the profile default). In the dogfood profile it
 *     is ON by default, so no per-window environment variable is needed.
 *   - PERMISSION is the operator's ONE-TIME fleet enrollment record in the
 *     private fleet root (`<fleetRoot>/enrollment.json`,
 *     `{ "v": 1, "enrolled": true }`), written ONCE per fleet by hand.
 *     Every opted-in host then registers automatically through its own
 *     lifecycle.
 *
 * BOTH must hold for an incarnation to publish its endpoint. A dogfood
 * profile default therefore NEVER turns on a listener on its own: it only
 * removes the per-window environment-variable prerequisite. A missing or
 * invalid enrollment FAILS CLOSED with actionable operator guidance, and
 * an explicit operator disable (`CLINEMM_CONTROL_SEAM_FLEET=0`) always
 * wins, in either profile.
 *
 * The incumbent seam enablement (`CLINEMM_CONTROL_SEAM` / `enabled.json`)
 * is NOT weakened or reused here: the fleet endpoint is a separate,
 * per-incarnation, READ-ONLY listener.
 */

import { isDogfoodFeatureEnabled } from "../dogfood-feature-profile"
import {
	readControlSeamFleetPrivateFile,
	resolveControlSeamFleetEnrollmentPath,
	resolveControlSeamFleetRoot,
	verifyControlSeamFleetRoot,
} from "./control-seam-fleet-paths"

/** The registry feature identity of the fleet discovery capability. */
export const CONTROL_SEAM_FLEET_FEATURE_ID = "control-seam-fleet-discovery"

/** The explicit operator override for the fleet discovery capability. */
export const CONTROL_SEAM_FLEET_ENABLE_ENV_VAR = "CLINEMM_CONTROL_SEAM_FLEET"

/** The supported enrollment record schema version. */
export const CONTROL_SEAM_FLEET_ENROLLMENT_VERSION = 1

/** The maximum accepted enrollment record byte size. */
export const CONTROL_SEAM_FLEET_MAX_ENROLLMENT_BYTES = 512

/** The validated enrollment record. */
export interface ControlSeamFleetEnrollmentRecord {
	readonly v: number
	readonly enrolled: true
}

/**
 * Parse and validate an enrollment record.
 *
 * `{ "v": 1, "enrolled": true }` is the ONLY accepted shape. A stray empty
 * file, a truncated write, `"enrolled": "true"`, a missing version or an
 * unexpected key is REJECTED — the same discipline the incumbent seam
 * opt-in record uses.
 */
export function parseControlSeamFleetEnrollmentRecord(rawContents: string): ControlSeamFleetEnrollmentRecord | undefined {
	if (Buffer.byteLength(rawContents, "utf8") > CONTROL_SEAM_FLEET_MAX_ENROLLMENT_BYTES) {
		return undefined
	}
	const trimmed = rawContents.trim()
	if (trimmed.length === 0) {
		return undefined
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(trimmed)
	} catch {
		return undefined
	}
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
		return undefined
	}
	const record = parsed as Record<string, unknown>
	const allowed = new Set(["v", "enrolled"])
	for (const key of Object.keys(record)) {
		if (!allowed.has(key)) {
			return undefined
		}
	}
	if (record.v !== CONTROL_SEAM_FLEET_ENROLLMENT_VERSION) {
		return undefined
	}
	if (record.enrolled !== true) {
		return undefined
	}
	return { v: CONTROL_SEAM_FLEET_ENROLLMENT_VERSION, enrolled: true }
}

/** Read and validate the operator's enrollment record. */
export function readControlSeamFleetEnrollmentRecord(root: string): ControlSeamFleetEnrollmentRecord | undefined {
	// Validate the private root FIRST — before reading the enrollment record
	// or any credential. A missing/unsafe/unreadable root fails closed.
	try {
		verifyControlSeamFleetRoot(root)
	} catch {
		return undefined
	}
	let raw: string
	try {
		// The enrollment record is a PRIVATE regular file: 0600, owned, not a
		// symlink leaf, read with a bounded byte cap. A missing, malformed,
		// wrong-mode or unsafe-path record fails closed.
		raw = readControlSeamFleetPrivateFile(
			resolveControlSeamFleetEnrollmentPath(root),
			CONTROL_SEAM_FLEET_MAX_ENROLLMENT_BYTES,
		)
	} catch {
		return undefined
	}
	return parseControlSeamFleetEnrollmentRecord(raw)
}

/** Why the fleet discovery capability is or is not active. */
export type ControlSeamFleetActivationSource = "env-on" | "env-off" | "dogfood-default" | "stable-default" | "not-enrolled"

export interface ControlSeamFleetActivation {
	/** Whether this host should publish a fleet endpoint. */
	readonly enabled: boolean
	/** The reason for the decision. */
	readonly source: ControlSeamFleetActivationSource
	/** The fleet root the decision applies to. */
	readonly root: string
	/** Operator-facing guidance when the capability is reachable but not permitted. */
	readonly guidance?: string
}

/**
 * Resolve the effective fleet activation for this host.
 *
 * PRECEDENCE (frozen):
 *   1. explicit operator override `CLINEMM_CONTROL_SEAM_FLEET`
 *      (`1|true|yes` ON, `0|off|false` OFF) — wins in EITHER direction;
 *   2. the registry's profile default for `control-seam-fleet-discovery`
 *      (dogfood: ON, stable: OFF);
 *   3. PERMISSION: the one-time operator enrollment record must be valid.
 *
 * A disabled resolution has NO side effect: the registry resolution is
 * pure, and the enrollment record is read only when reachability is ON.
 */
export function resolveControlSeamFleetActivation(
	env: NodeJS.ProcessEnv = process.env,
	options: { readonly root?: string } = {},
): ControlSeamFleetActivation {
	const root = options.root ?? resolveControlSeamFleetRoot(env)
	const raw = env[CONTROL_SEAM_FLEET_ENABLE_ENV_VAR]?.trim().toLowerCase()
	if (raw === "0" || raw === "off" || raw === "false") {
		return { enabled: false, source: "env-off", root }
	}
	const reachable = isDogfoodFeatureEnabled(CONTROL_SEAM_FLEET_FEATURE_ID, env)
	if (!reachable) {
		return { enabled: false, source: "stable-default", root }
	}
	const enrollment = readControlSeamFleetEnrollmentRecord(root)
	if (!enrollment) {
		return {
			enabled: false,
			source: "not-enrolled",
			root,
			guidance: [
				"The fleet discovery endpoint is REACHABLE (dogfood profile default) but NOT PERMITTED:",
				"the one-time fleet enrollment record is absent or invalid.",
				"",
				"Enroll ONCE for the whole fleet (no per-window or per-instance step):",
				`  mkdir -m 700 -p ${root}`,
				`  printf '{"v":${CONTROL_SEAM_FLEET_ENROLLMENT_VERSION},"enrolled":true}\\n' > ${resolveControlSeamFleetEnrollmentPath(root)}`,
				`  chmod 600 ${resolveControlSeamFleetEnrollmentPath(root)}`,
				"",
				"Revoke by removing that record. An explicit disable is",
				`  ${CONTROL_SEAM_FLEET_ENABLE_ENV_VAR}=0`,
				"in either profile.",
			].join("\n"),
		}
	}
	const rawOn = raw === "1" || raw === "true" || raw === "yes"
	return { enabled: true, source: rawOn ? "env-on" : "dogfood-default", root }
}
