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

import { lstatSync, readlinkSync, realpathSync } from "node:fs"
import { createConnection, type Socket } from "node:net"

import { ControlSeamClient } from "./control-seam-client"
import {
	CONTROL_SEAM_FLEET_ENABLE_ENV_VAR,
	CONTROL_SEAM_FLEET_FEATURE_ID,
	readControlSeamFleetEnrollmentRecord,
} from "./control-seam-fleet-enrollment"
import {
	assertControlSeamFleetPrivateDir,
	isControlSeamFleetSocketPathUsable,
	readControlSeamFleetPrivateFile,
	resolveControlSeamFleetRoot,
	resolveControlSeamFleetSocketPath,
	resolveControlSeamFleetTokenPath,
	resolveControlSeamFleetTransportInstanceDir,
	resolveControlSeamFleetTransportRoot,
	resolveControlSeamFleetTransportSocketPath,
	verifyControlSeamFleetRoot,
} from "./control-seam-fleet-paths"
import { type ControlSeamFleetRegistration, findControlSeamFleetRegistration } from "./control-seam-fleet-registry"
import {
	CONTROL_SEAM_ERROR_CODES,
	CONTROL_SEAM_PROTOCOL_VERSION,
	CONTROL_SEAM_READ_OPERATION_IDS,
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
	| "disconnected"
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
	/**
	 * Whether the responder PROVED it is the requested incarnation.
	 *
	 * An authenticated negative observation (e.g. `no_active_run`) is NOT an
	 * unauthenticated one: `authenticated` stays `true` when the identity
	 * handshake succeeded even though the run read was refused.
	 */
	readonly authenticated?: boolean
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

/** The maximum accepted read-credential byte size (incumbent token is 64 hex + newline). */
const CONTROL_SEAM_FLEET_MAX_TOKEN_BYTES = 256

/**
 * Load ONE target incarnation's read credential through a BOUNDED, no-follow,
 * mode/owner-checked read. Returns `undefined` (fail closed) when the file is
 * absent, a symlink, a non-regular leaf, foreign-owned, unsafe-mode or
 * malformed — the caller then reports `unauthorized`.
 */
function readControlSeamFleetReadToken(tokenPath: string): string | undefined {
	let raw: string
	try {
		raw = readControlSeamFleetPrivateFile(tokenPath, CONTROL_SEAM_FLEET_MAX_TOKEN_BYTES)
	} catch {
		return undefined
	}
	const token = raw.trim()
	if (token.length === 0 || token.length > 128) {
		return undefined
	}
	// Printable ASCII without whitespace: a bounded token shape consistent
	// with the incumbent hex bearer (and with synthetic fixture tokens).
	if (!/^[\x21-\x7e]+$/.test(token)) {
		return undefined
	}
	return token
}

/**
 * ACT-CLINEMM-LRI-01-C1-C6: VALIDATE the published discovery route BEFORE the
 * bearer is used.
 *
 * The published leaf may be a DIRECT socket (the incumbent single-namespace
 * layout, which is conserved unchanged) or a validated SYMLINK ALIAS to the
 * private transport bind pathname. An alias must never become an arbitrary
 * path selection or a credential-forwarding route, so when the leaf is a
 * symbolic link the target is required to be EXACTLY this instance's derived
 * transport bind pathname under its own verified private boundary, and the
 * target itself must be a socket rather than another link. Anything else is
 * refused — no fallback through an untrusted alias.
 *
 * Returns `true` when the route may be used. An ABSENT leaf is not refused
 * here: the incumbent connect then reports an unavailable endpoint, which is a
 * genuine absence rather than an unsafe route.
 */
function isPublishedFleetRouteTrusted(root: string, instanceId: string, socketPath: string, env: NodeJS.ProcessEnv): boolean {
	let entry: ReturnType<typeof lstatSync>
	try {
		entry = lstatSync(socketPath)
	} catch {
		return true
	}
	if (!entry.isSymbolicLink()) {
		return true
	}
	let target: string
	try {
		target = readlinkSync(socketPath)
	} catch {
		return false
	}
	// ACT-CLINEMM-LRI-01-C1-C7: the expected target is derived from the SAME
	// CANONICAL transport identity the producer admits — never from the raw
	// configured spelling. The producer binds the canonical identity, so an
	// alias naming anything else (including a raw spelling that traverses the
	// mutable discovery namespace) is an INCOMPATIBLE alias and is refused.
	const configuredTransportRoot = resolveControlSeamFleetTransportRoot(env)
	let transportRoot: string
	try {
		transportRoot = realpathSync(configuredTransportRoot)
	} catch {
		// An unresolvable transport namespace cannot yield an expected identity:
		// fail closed rather than fall back to the unresolved spelling.
		return false
	}
	const expectedTarget = resolveControlSeamFleetTransportSocketPath(transportRoot, instanceId)
	if (target !== expectedTarget) {
		return false
	}
	try {
		verifyControlSeamFleetRoot(transportRoot)
		assertControlSeamFleetPrivateDir(transportRoot, resolveControlSeamFleetTransportInstanceDir(transportRoot, instanceId))
		return lstatSync(target).isSocket()
	} catch {
		return false
	}
}

/**
 * Connect to one endpoint, OWNING the pending socket.
 *
 * On the deadline the in-flight socket is DESTROYED (never abandoned to
 * connect later with no owner), and the result distinguishes a deadline
 * (`timedOut: true`) from a refused/absent endpoint (`timedOut: false`).
 */
function connectOwned(socketPath: string, deadlineAt: number): Promise<{ socket: Socket } | { timedOut: boolean }> {
	const remaining = deadlineAt - Date.now()
	if (remaining <= 0) {
		return Promise.resolve({ timedOut: true })
	}
	return new Promise<{ socket: Socket } | { timedOut: boolean }>((resolve) => {
		let settled = false
		const socket = createConnection(socketPath)
		const timer = setTimeout(() => {
			if (settled) {
				return
			}
			settled = true
			socket.destroy()
			resolve({ timedOut: true })
		}, remaining)
		timer.unref?.()
		socket.once("connect", () => {
			if (settled) {
				socket.destroy()
				return
			}
			settled = true
			clearTimeout(timer)
			resolve({ socket })
		})
		socket.once("error", () => {
			if (settled) {
				return
			}
			settled = true
			clearTimeout(timer)
			socket.destroy()
			resolve({ timedOut: false })
		})
	})
}

/**
 * Issue ONE request against the deadline, owning the pending request and the
 * connection. A late reply after the deadline is DISCARDED (never success);
 * on expiry the client is disposed and the socket destroyed.
 */
function requestWithinBudget(
	client: ControlSeamClient,
	socket: Socket,
	op: ControlSeamOperationId,
	sessionId: string | undefined,
	deadlineAt: number,
): Promise<{ timedOut: false; response: ControlSeamResponse } | { timedOut: true }> {
	const remaining = deadlineAt - Date.now()
	if (remaining <= 0) {
		return Promise.resolve({ timedOut: true })
	}
	return new Promise<{ timedOut: false; response: ControlSeamResponse } | { timedOut: true }>((resolve) => {
		let settled = false
		const timer = setTimeout(() => {
			if (settled) {
				return
			}
			settled = true
			client.dispose()
			socket.destroy()
			resolve({ timedOut: true })
		}, remaining)
		timer.unref?.()
		client.request(op, sessionId).then((response) => {
			if (settled) {
				// A late reply cannot be returned as success.
				return
			}
			settled = true
			clearTimeout(timer)
			resolve({ timedOut: false, response })
		})
	})
}

/** Map an incumbent error code/message onto a fleet failure kind. */
function failureKindFromResponse(
	error: { readonly code?: string; readonly message?: string } | undefined,
): ControlSeamFleetFailureKind {
	const code = error?.code
	const message = error?.message ?? ""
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
			break
	}
	if (message.includes("timed out")) {
		return "timeout"
	}
	if (
		message.includes("connection closed") ||
		message.includes("connection ended") ||
		message.includes("connection failed") ||
		message.includes("connection is not open") ||
		message.includes("client was closed")
	) {
		return "disconnected"
	}
	return "error"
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
	const failed = (
		failureKind: ControlSeamFleetFailureKind,
		failureCode?: string,
		extra: Partial<ControlSeamFleetTargetObservation> = {},
	): ControlSeamFleetTargetObservation => ({
		instanceId: options.instanceId,
		status: "failure",
		failureKind,
		...(failureCode !== undefined ? { failureCode } : {}),
		observedAt: startedAt,
		elapsedMs: Date.now() - startedAt,
		...extra,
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
	if (Date.now() >= options.deadlineAt) {
		// Queued work after the overall deadline must not start transport.
		return failed("timeout")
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
	// ACT-CLINEMM-LRI-01-C1-C6: the published route is validated BEFORE the
	// bearer is even read. A symlink alias must name exactly this instance's
	// derived transport bind pathname under its verified private boundary; an
	// incompatible alias is refused rather than connected to with a credential.
	if (!isPublishedFleetRouteTrusted(options.root, options.instanceId, socketPath, process.env)) {
		return failed("unavailable")
	}
	// ONLY the read credential of the TARGET incarnation, through a bounded,
	// no-follow, mode/owner-checked read. The write credential is never loaded
	// here, and no ambient/global credential is ever used as a fallback.
	const token = readControlSeamFleetReadToken(tokenPath)
	if (!token) {
		return failed("unauthorized", CONTROL_SEAM_ERROR_CODES.unauthorized)
	}
	const connection = await connectOwned(socketPath, options.deadlineAt)
	if (!("socket" in connection)) {
		return failed(connection.timedOut ? "timeout" : "unavailable")
	}
	const socket = connection.socket
	let client: ControlSeamClient | undefined
	try {
		client = new ControlSeamClient(token, { requestTimeoutMs: Math.max(options.requestTimeoutMs, 1) })
		client.setWriter((payload) => socket.write(payload))
		client.attach(socket)

		// 1. AUTHENTICATED IDENTITY HANDSHAKE on this exact connection, within
		//    the SAME absolute deadline.
		const identityResult = await requestWithinBudget(client, socket, "clinemm_capabilities", undefined, options.deadlineAt)
		if (identityResult.timedOut) {
			return failed("timeout")
		}
		const identity = identityResult.response
		if (!identity.ok) {
			return failed(failureKindFromResponse(identity.error), identity.error?.code)
		}
		const capabilities = identity.result as ControlSeamCapabilities | undefined
		if (!capabilities || typeof capabilities !== "object") {
			return failed("protocol-unsupported")
		}
		if (capabilities.protocolVersion !== CONTROL_SEAM_PROTOCOL_VERSION) {
			return failed("protocol-unsupported")
		}
		if (capabilities.instanceId === undefined || capabilities.instanceId !== options.instanceId) {
			// A DIFFERENT incarnation answered on the requested endpoint (or an
			// incumbent that cannot prove its identity): never accept it.
			return failed("identity-mismatch")
		}
		// The fleet surface is READ-ONLY: reject a responder that reports a
		// mutation-authorized view or advertises write operations.
		if (capabilities.readOnly !== true) {
			return failed("unauthorized")
		}
		if (
			!Array.isArray(capabilities.operations) ||
			capabilities.operations.some(
				(operation) =>
					typeof operation?.id !== "string" ||
					!(CONTROL_SEAM_READ_OPERATION_IDS as readonly string[]).includes(operation.id),
			)
		) {
			return failed("unauthorized")
		}
		// Identity is PROVEN. An authenticated negative observation below keeps
		// `authenticated: true` and the capabilities.
		const authenticated = { authenticated: true, capabilities }

		// 2. The requested read, on the SAME connection, within the SAME deadline.
		const readResult = await requestWithinBudget(client, socket, options.op, options.sessionId, options.deadlineAt)
		if (readResult.timedOut) {
			return failed("timeout", undefined, authenticated)
		}
		const response: ControlSeamResponse = readResult.response
		if (!response.ok) {
			return failed(failureKindFromResponse(response.error), response.error?.code, authenticated)
		}
		return {
			instanceId: options.instanceId,
			status: "ok",
			observedAt: startedAt,
			elapsedMs: Date.now() - startedAt,
			result: response.result ?? null,
			authenticated: true,
			capabilities,
		}
	} finally {
		client?.dispose()
		socket.destroy()
	}
}
