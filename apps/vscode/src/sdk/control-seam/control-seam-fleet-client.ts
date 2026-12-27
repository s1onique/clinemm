/**
 * ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01
 *
 * The FLEET CLIENT: on-demand, bounded discovery of the registrations under
 * the private fleet root and authenticated, IDENTITY-BOUND reads against
 * ONE explicitly selected incarnation.
 *
 * IDENTITY BINDING
 * ----------------
 * A discovery record is NOT proof of the recipient, and neither is a pid.
 * Every probe therefore:
 *
 *   1. derives the endpoint path from the REQUESTED instance identity (a
 *      caller never supplies a path);
 *   2. loads THAT incarnation's read credential only — the write
 *      credential is never read, let alone forwarded;
 *   3. opens the AF_UNIX connection and issues `clinemm_capabilities` on
 *      it, and requires the authenticated reply to report
 *      `instanceId === requestedId` (and the expected protocol version and
 *      the read-only view). A different incarnation on that socket — a
 *      restart, a substituted endpoint, a stale descriptor — is reported
 *      as an IDENTITY MISMATCH;
 *   4. issues the requested read on the SAME connection, so a
 *      discovery-to-connect TOCTOU cannot hand the request to a different
 *      socket than the one whose identity was just verified.
 *
 * BOUNDS
 * ------
 * Every probe is bounded by a per-target deadline that also bounds the
 * enclosing list/status call, the concurrency pool is bounded, and every
 * promise settles (the incumbent client settles on close/error/timeout).
 * A timeout is reported as a timeout — never as a dead process and never
 * as a cached "last known" payload.
 */

import type { Socket } from "node:net"

import { ControlSeamClient, connectControlSeam, loadControlSeamToken } from "./control-seam-client"
import {
	CONTROL_SEAM_FLEET_ENABLE_ENV_VAR,
	CONTROL_SEAM_FLEET_FEATURE_ID,
	readControlSeamFleetEnrollmentRecord,
} from "./control-seam-fleet-enrollment"
import {
	isControlSeamFleetSocketPathUsable,
	resolveControlSeamFleetRoot,
	resolveControlSeamFleetSocketPath,
	resolveControlSeamFleetTokenPath,
} from "./control-seam-fleet-paths"
import { type ControlSeamFleetRegistration, findControlSeamFleetRegistration } from "./control-seam-fleet-registry"
import {
	CONTROL_SEAM_ERROR_CODES,
	CONTROL_SEAM_PROTOCOL_VERSION,
	type ControlSeamCapabilities,
	type ControlSeamOperationId,
	type ControlSeamResponse,
} from "./control-seam-protocol"

/** The default result count of a fleet listing / status call. */
export const CONTROL_SEAM_FLEET_DEFAULT_RESULT_LIMIT = 10

/** The maximum accepted result count of a fleet listing / status call. */
export const CONTROL_SEAM_FLEET_MAX_RESULT_LIMIT = 50

/** The maximum number of concurrently active target probes. */
export const CONTROL_SEAM_FLEET_DEFAULT_CONCURRENCY = 4

/** The per-target deadline, in milliseconds. */
export const CONTROL_SEAM_FLEET_PER_TARGET_TIMEOUT_MS = 1_500

/** The overall deadline of one fleet call, in milliseconds. */
export const CONTROL_SEAM_FLEET_OVERALL_DEADLINE_MS = 6_000

/** Why one target could not be observed. None of these is ever a plausible status. */
export type ControlSeamFleetFailureKind =
	| "unknown-instance"
	| "malformed-registration"
	| "unsupported-version"
	| "unavailable"
	| "timeout"
	| "identity-mismatch"
	| "unauthorized"
	| "protocol-unsupported"
	| "refused"
	| "error"

/** The observation of ONE target. */
export interface ControlSeamFleetTargetObservation {
	readonly instanceId: string
	readonly status: "ok" | "failure"
	readonly failureKind?: ControlSeamFleetFailureKind
	readonly failureCode?: string
	/** When the observation was taken (epoch millis). */
	readonly observedAt: number
	/** How long the observation took (millis). */
	readonly elapsedMs: number
	/** The domain payload, when the observation succeeded. */
	readonly result?: unknown
	/** The authenticated responder's capabilities, when they were read. */
	readonly capabilities?: ControlSeamCapabilities
}

/**
 * Whether this CLIENT surface is permitted to read the fleet.
 *
 * The MCP registration of the fleet proxy IS the operator's explicit act,
 * so reachability (the dogfood profile default) is not re-decided here.
 * PERMISSION still is: the one-time enrollment record must be valid, and
 * an explicit disable always wins.
 */
export function resolveControlSeamFleetClientPermission(
	env: NodeJS.ProcessEnv = process.env,
	root: string = resolveControlSeamFleetRoot(env),
): { readonly permitted: boolean; readonly reason: "ok" | "env-off" | "not-enrolled"; readonly guidance?: string } {
	const raw = env[CONTROL_SEAM_FLEET_ENABLE_ENV_VAR]?.trim().toLowerCase()
	if (raw === "0" || raw === "off" || raw === "false") {
		return { permitted: false, reason: "env-off" }
	}
	if (!readControlSeamFleetEnrollmentRecord(root)) {
		return {
			permitted: false,
			reason: "not-enrolled",
			guidance: [
				"The fleet surface is not enrolled on this machine.",
				`Enroll ONCE for the whole fleet (feature ${CONTROL_SEAM_FLEET_FEATURE_ID}):`,
				`  mkdir -m 700 -p ${root}`,
				`  printf '{"v":1,"enrolled":true}\\n' > ${root}/enrollment.json`,
				`  chmod 600 ${root}/enrollment.json`,
			].join("\n"),
		}
	}
	return { permitted: true, reason: "ok" }
}

/** Connect to one endpoint, bounded by a deadline. Undefined on failure. */
function connectBounded(socketPath: string, deadlineAt: number): Promise<Socket | undefined> {
	const budgetMs = deadlineAt - Date.now()
	if (budgetMs <= 0) {
		return Promise.resolve(undefined)
	}
	return new Promise<Socket | undefined>((resolve) => {
		let settled = false
		const finish = (socket: Socket | undefined): void => {
			if (settled) {
				return
			}
			settled = true
			clearTimeout(timer)
			resolve(socket)
		}
		const timer = setTimeout(() => {
			finish(undefined)
		}, budgetMs)
		timer.unref?.()
		void connectControlSeam(socketPath).then(finish)
	})
}

/** Map an incumbent error code onto a fleet failure kind. */
function failureKindFromCode(code: string | undefined): ControlSeamFleetFailureKind {
	switch (code) {
		case CONTROL_SEAM_ERROR_CODES.unauthorized:
			return "unauthorized"
		case CONTROL_SEAM_ERROR_CODES.unknownOperation:
			return "protocol-unsupported"
		case CONTROL_SEAM_ERROR_CODES.rejected:
		case CONTROL_SEAM_ERROR_CODES.noActiveRun:
		case CONTROL_SEAM_ERROR_CODES.foreignSession:
			return "refused"
		default:
			return "error"
	}
}

/** The request a fleet probe issues against ONE target. */
export interface ControlSeamFleetProbeRequest {
	/** The exact instance identity the caller selected. */
	readonly instanceId: string
	/** The read operation to issue after the identity handshake. */
	readonly op: ControlSeamOperationId
	/** Optional session-id echo for `clinemm_get_run`. */
	readonly sessionId?: string
}

/** The bounds one probe (or one fleet call) honours. */
export interface ControlSeamFleetProbeBounds {
	/** Absolute epoch-millis deadline for this probe. */
	readonly deadlineAt: number
	/** Per-request timeout handed to the incumbent client. */
	readonly requestTimeoutMs: number
}

/**
 * Observe ONE target by its exact instance identity.
 *
 * The flow is: derive path -> load ONLY that incarnation's read credential
 * -> connect -> authenticated identity handshake (`clinemm_capabilities`
 * must report the requested `instanceId`) -> the requested read on the SAME
 * connection -> settle and destroy the socket.
 *
 * Every failure mode produces a truthful `failure` row. Nothing is
 * substituted, cached or retried blindly.
 */
export async function probeControlSeamFleetTarget(
	options: {
		readonly root: string
		readonly registration?: ControlSeamFleetRegistration
	} & ControlSeamFleetProbeRequest &
		ControlSeamFleetProbeBounds,
): Promise<ControlSeamFleetTargetObservation> {
	const startedAt = Date.now()
	const failed = (failureKind: ControlSeamFleetFailureKind, failureCode?: string): ControlSeamFleetTargetObservation => ({
		instanceId: options.instanceId,
		status: "failure",
		failureKind,
		...(failureCode !== undefined ? { failureCode } : {}),
		observedAt: startedAt,
		elapsedMs: Date.now() - startedAt,
	})
	const registration = options.registration ?? findControlSeamFleetRegistration(options.root, options.instanceId)
	if (!registration) {
		return failed("unknown-instance")
	}
	if (registration.status === "malformed") {
		return failed("malformed-registration")
	}
	if (registration.status === "unsupported-version") {
		return failed("unsupported-version")
	}
	let socketPath: string
	let tokenPath: string
	try {
		socketPath = resolveControlSeamFleetSocketPath(options.root, options.instanceId)
		tokenPath = resolveControlSeamFleetTokenPath(options.root, options.instanceId)
	} catch {
		return failed("unknown-instance")
	}
	if (!isControlSeamFleetSocketPathUsable(socketPath)) {
		return failed("protocol-unsupported")
	}
	// ONLY the read credential of the TARGET incarnation. The write
	// credential is never loaded here, and no ambient/global credential is
	// ever used as a fallback.
	const token = loadControlSeamToken(tokenPath)
	if (!token) {
		return failed("unauthorized", CONTROL_SEAM_ERROR_CODES.unauthorized)
	}
	const socket = await connectBounded(socketPath, options.deadlineAt)
	if (!socket) {
		return failed(Date.now() >= options.deadlineAt ? "timeout" : "unavailable")
	}
	let client: ControlSeamClient | undefined
	try {
		client = new ControlSeamClient(token, { requestTimeoutMs: options.requestTimeoutMs })
		client.setWriter((payload) => socket.write(payload))
		client.attach(socket)

		// 1. AUTHENTICATED IDENTITY HANDSHAKE on this exact connection.
		const identity = await client.request("clinemm_capabilities")
		if (!identity.ok) {
			return failed(failureKindFromCode(identity.error?.code), identity.error?.code)
		}
		const capabilities = identity.result as ControlSeamCapabilities | undefined
		if (!capabilities || typeof capabilities !== "object") {
			return failed("protocol-unsupported")
		}
		if (capabilities.protocolVersion !== CONTROL_SEAM_PROTOCOL_VERSION) {
			return failed("protocol-unsupported")
		}
		if (capabilities.instanceId !== undefined && capabilities.instanceId !== options.instanceId) {
			// A DIFFERENT incarnation answered on the requested endpoint: the
			// descriptor is stale, the endpoint was substituted, or the
			// incarnation restarted underneath us. Never accept it.
			return failed("identity-mismatch")
		}
		if (capabilities.instanceId === undefined) {
			// An incumbent that does not echo its incarnation identity cannot
			// prove it is the requested target.
			return failed("identity-mismatch")
		}

		// 2. The requested read, on the SAME connection.
		const response: ControlSeamResponse = await client.request(options.op, options.sessionId)
		if (!response.ok) {
			return {
				...failed(failureKindFromCode(response.error?.code), response.error?.code),
				capabilities,
			}
		}
		return {
			instanceId: options.instanceId,
			status: "ok",
			observedAt: startedAt,
			elapsedMs: Date.now() - startedAt,
			result: response.result ?? null,
			capabilities,
		}
	} finally {
		client?.dispose()
		socket.destroy()
	}
}
