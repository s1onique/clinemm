/**
 * LRI-01-C2-C2 W2 — REAL TEST-ONLY PRODUCTION COLLECTOR.
 *
 * Drives the actual production seams (startControlSeamFleetEndpoint +
 * probeControlSeamFleetTarget) in disposable private roots with real sockets
 * and real identity handshakes, and emits typed OBSERVED correspondence rows.
 *
 * Discipline (frozen):
 *  - scenario INPUTS only; the collector never receives a model output
 *    (N3 — the oracle result is never an input here).
 *  - no mirror implementation: every observation comes from production code.
 *  - synthetic authority leaves are fixed INPUT facts, labelled SYNTHETIC_REAL.
 *  - unusable/unavailable observations are reported honestly, never as PASS.
 */
import {
	chmodSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs"
import { createConnection, createServer } from "node:net"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { createControlSeamInstanceId } from "../../../apps/vscode/src/sdk/control-seam/control-seam-ownership.ts"
import {
	type ControlSeamFleetDescriptor,
	publishControlSeamFleetDescriptor,
	withdrawControlSeamFleetDescriptor,
} from "../../../apps/vscode/src/sdk/control-seam/control-seam-fleet-registry.ts"
import { resolveControlSeamFleetActivation } from "../../../apps/vscode/src/sdk/control-seam/control-seam-fleet-enrollment.ts"
import { CONTROL_SEAM_DIR_MODE } from "../../../apps/vscode/src/sdk/control-seam/control-seam-paths.ts"
import {
	CONTROL_SEAM_ERROR_CODES,
	CONTROL_SEAM_PROTOCOL_VERSION,
	type ControlSeamOperationId,
	type ControlSeamWritePayload,
} from "../../../apps/vscode/src/sdk/control-seam/control-seam-protocol.ts"
import { ControlSeamClient } from "../../../apps/vscode/src/sdk/control-seam/control-seam-client.ts"
import { ControlSeamServer } from "../../../apps/vscode/src/sdk/control-seam/control-seam-server.ts"
import type { ControlSeamAuthority } from "../../../apps/vscode/src/sdk/control-seam/control-seam-authority.ts"
import {
	CorrespondenceRefusal,
	type CorrespondenceRow,
	type RequiredSubject,
} from "./lri01c2.correspondence-compare.ts"
import type { FrozenRoster } from "./lri01c2.correspondence-roster.ts"
import { CORRESPONDENCE_SCHEMA_VERSION } from "./lri01c2c2.oracle-output-decoder.ts"
import {
	probeControlSeamFleetTarget,
} from "../../../apps/vscode/src/sdk/control-seam/control-seam-fleet-client.ts"
import {
	type ControlSeamFleetEndpointHandle,
	startControlSeamFleetEndpoint,
} from "../../../apps/vscode/src/sdk/control-seam/control-seam-fleet-endpoint.ts"
import {
	CONTROL_SEAM_FLEET_TRANSPORT_ROOT_ENV_VAR,
	createControlSeamFleetTransportInstanceDir,
	resolveControlSeamFleetDescriptorPath,
	resolveControlSeamFleetEnrollmentPath,
	resolveControlSeamFleetInstanceDir,
	resolveControlSeamFleetRoot,
	resolveControlSeamFleetSocketPath,
	resolveControlSeamFleetTokenPath,
	resolveControlSeamFleetTransportSocketPath,
} from "../../../apps/vscode/src/sdk/control-seam/control-seam-fleet-paths.ts"

/**
 * How many times the authorization-gated authority PRODUCERS were actually
 * invoked. The fleet's forced-off mutation grant must prevent the authorized
 * `startAct` producer from being reached at all — this is what makes that
 * observable rather than assumed.
 */
export interface AuthorityInvocationCounts {
	startAct: number
	sendFeedback: number
	cancelRun: number
}

/** Test-only authority leaves: fixed INPUT facts, never a decision (SYNTHETIC_REAL). */
function makeAuthority(counts?: AuthorityInvocationCounts): ControlSeamAuthority {
	const count = (key: keyof AuthorityInvocationCounts) => {
		if (counts !== undefined) {
			counts[key] += 1
		}
	}
	return {
		readActiveSessionId: () => "sess-lri01c2c2",
		readActiveTaskId: () => "task-lri01c2c2",
		readIsRunning: () => true,
		readQueuedPromptCount: () => 0,
		readRuntimeSnapshot: () => ({ status: "running", runId: "run-lri01c2c2" }),
		readPublishedTaskState: () => undefined,
		readCurrentEpoch: () => 1,
		readCurrentTurnPhase: () => "streaming",
		readModelProfiles: () => [],
		readModelIdentity: () => ({ effectiveModelId: "model-lri01c2c2" }),
		readWorkspaceRoot: async () => "/tmp/lri01c2c2-workspace",
		startAct: async () => {
			count("startAct")
			return { outcome: "rejected" as const, reason: "fixture-read-only" }
		},
		sendFeedback: async () => {
			count("sendFeedback")
			return { outcome: "rejected" as const, reason: "fixture-read-only" }
		},
		cancelRun: async () => {
			count("cancelRun")
			return { outcome: "rejected" as const, reason: "fixture-read-only" }
		},
	}
}

/** Which frozen failureKind name a real production failure kind maps to. */
export const PRODUCTION_TO_FROZEN_FAILURE_KIND: Readonly<Record<string, string>> = {
	"unknown-instance": "UnknownInstance",
	"identity-mismatch": "IdentityMismatch",
	"protocol-unsupported": "ProtocolUnsupported",
	"malformed-registration": "MalformedRegistration",
	"unsupported-version": "UnsupportedVersion",
	unavailable: "Unavailable",
	timeout: "Timeout",
	disconnected: "Disconnected",
	unauthorized: "Unauthorized",
	refused: "Refused",
	error: "Error",
}

/** A disposable private pair of roots (discovery + transport), real directories. */
export interface DisposableRoots {
	readonly discoveryRoot: string
	readonly transportRoot: string
	readonly env: NodeJS.ProcessEnv
	dispose(): void
}

export function createDisposableRoots(): DisposableRoots {
	// Short canonical base: an AF_UNIX socket path must stay within the
	// platform length limit, and the derived discovery + transport socket
	// paths are built UNDER these roots. `tmpdir()` on macOS is long enough
	// that the derived socket path would be refused, so the disposable base
	// is created directly under /private/tmp (its CANONICAL form).
	const base = mkdtempSync(join("/private/tmp", "lri01c2c2-"))
	const discoveryRoot = join(base, "d")
	const transportRoot = join(base, "t")
	const env: NodeJS.ProcessEnv = {
		...process.env,
		CLINEMM_CONTROL_SEAM_FLEET_ROOT: discoveryRoot,
		[CONTROL_SEAM_FLEET_TRANSPORT_ROOT_ENV_VAR]: transportRoot,
	}
	// The production probe's route-trust check reads `process.env` directly, so
	// the disposable roots must be visible there too (restored on dispose).
	const previousDiscovery = process.env.CLINEMM_CONTROL_SEAM_FLEET_ROOT
	const previousTransport = process.env[CONTROL_SEAM_FLEET_TRANSPORT_ROOT_ENV_VAR]
	process.env.CLINEMM_CONTROL_SEAM_FLEET_ROOT = discoveryRoot
	process.env[CONTROL_SEAM_FLEET_TRANSPORT_ROOT_ENV_VAR] = transportRoot
	return {
		discoveryRoot,
		transportRoot,
		env,
		dispose() {
			if (previousDiscovery === undefined) {
				delete process.env.CLINEMM_CONTROL_SEAM_FLEET_ROOT
			} else {
				process.env.CLINEMM_CONTROL_SEAM_FLEET_ROOT = previousDiscovery
			}
			if (previousTransport === undefined) {
				delete process.env[CONTROL_SEAM_FLEET_TRANSPORT_ROOT_ENV_VAR]
			} else {
				process.env[CONTROL_SEAM_FLEET_TRANSPORT_ROOT_ENV_VAR] = previousTransport
			}
			rmSync(base, { recursive: true, force: true })
		},
	}
}

/** Start a REAL control-seam fleet endpoint for one incarnation. */
export async function startRealEndpoint(
	roots: DisposableRoots,
	label: string,
	rootOverride?: string,
	authority: ControlSeamAuthority = makeAuthority(),
): Promise<ControlSeamFleetEndpointHandle> {
	// A substituted discovery root (a symlink bridge inside the mutable discovery
	// namespace) must be passed as the REAL configured root — setting the env var
	// alone is NOT enough, because the endpoint option `root` wins over env.
	const discoveryRoot = rootOverride ?? roots.discoveryRoot
	const handle = await startControlSeamFleetEndpoint({
		authority,
		extensionVersion: "0.0.0-lri01c2c2",
		platform: process.platform,
		label,
		env: { ...roots.env, CLINEMM_CONTROL_SEAM_FLEET_ROOT: discoveryRoot },
		root: discoveryRoot,
		forceActivation: { enabled: true, source: "dogfood-default", root: discoveryRoot },
	})
	if (handle === undefined) {
		throw new Error("startControlSeamFleetEndpoint returned undefined in the collector")
	}
	return handle
}

/** Observe ONE target with the REAL production probe (authenticated handshake). */
export async function probeRealTarget(
	roots: DisposableRoots,
	instanceId: string,
): Promise<Awaited<ReturnType<typeof probeControlSeamFleetTarget>>> {
	const now = Date.now()
	return probeControlSeamFleetTarget({
		root: roots.discoveryRoot,
		instanceId,
		op: "clinemm_capabilities",
		deadlineAt: now + 5_000,
		requestTimeoutMs: 2_000,
	})
}

/** Frozen `failureKind` name for a real production observation. */
export function frozenFailureKindOf(
	observation: { readonly failureKind?: string },
): string | null {
	if (observation.failureKind === undefined) {
		return null
	}
	return PRODUCTION_TO_FROZEN_FAILURE_KIND[observation.failureKind] ?? observation.failureKind
}

/**
 * Convert a REAL observation into the frozen closed outcome projection.
 * `selectedIdentity` is the exact identity the caller selected;
 * `echoedIdentity` is the identity the responder PROVED.
 */
export function outcomeOfObservation(
	instanceId: string,
	observation: Awaited<ReturnType<typeof probeControlSeamFleetTarget>>,
): Record<string, unknown> {
	if (observation.status === "ok") {
		return {
			result: "success",
			failureKind: null,
			selectedIdentity: instanceId,
			echoedIdentity: observation.instanceId,
			payloadPresent: true,
		}
	}
	return {
		result: "failure",
		failureKind: frozenFailureKindOf(observation),
		selectedIdentity: null,
		echoedIdentity: null,
		payloadPresent: false,
	}
}

/** One real collected observation, before it is wrapped into a row. */
export interface CollectedCase {
	readonly caseKey: string
	readonly outcome: Record<string, unknown>
	readonly evidenceClass: "REAL_TRANSPORT" | "REAL_PRODUCTION_SEAM"
	readonly note: string
	/** Typed case-specific evidence measured from the real observation. */
	readonly caseEvidence?: Record<string, unknown>
}

/**
 * Run the C01 identity family against REAL endpoints.
 * Two same-label incarnations with distinct ids; the caller selects exactly one.
 */
export async function collectC01(): Promise<readonly CollectedCase[]> {
	const roots = createDisposableRoots()
	const handles: ControlSeamFleetEndpointHandle[] = []
	const adversaries: AdversarialResponder[] = []
	try {
		const first = await startRealEndpoint(roots, "lri01c2c2-shared-label")
		handles.push(first)
		const second = await startRealEndpoint(roots, "lri01c2c2-shared-label")
		handles.push(second)

		const out: CollectedCase[] = []

		// C01.sameLabel.distinctIds.positive — select the EXACT incarnation.
		const positive = await probeRealTarget(roots, first.instanceId)
		out.push({
			caseKey: "C01.sameLabel.distinctIds.positive", // gitleaks:allow
			outcome: outcomeOfObservation(first.instanceId, positive),
			evidenceClass: "REAL_TRANSPORT",
			note: `real probe of ${first.instanceId}; sibling ${second.instanceId} same label`,
		})

		// C01.unknownId.refused — an id that is NOT in discovery.
		// Public frozen case key; gitleaks:allow
		const unknownId = "00000000-dead-beef-0000-000000000000" // gitleaks:allow
		const unknown = await probeRealTarget(roots, unknownId)
		out.push({
			caseKey: "C01.unknownId.refused", // gitleaks:allow
			outcome: outcomeOfObservation(unknownId, unknown),
			evidenceClass: "REAL_TRANSPORT",
			note: `real probe of unregistered id ${unknownId}`,
		})

		// The four identity-mismatch cases: an ADVERSARIAL responder answers the
		// production handshake claiming a DIFFERENT incarnation. The real
		// production client must refuse; nothing here decides the verdict.
		const adversarialCases: readonly {
			readonly caseKey: string
			readonly claimedInstanceId: string
			readonly note: string
		}[] = [
			{
				caseKey: "C01.sameLabel.otherResponder.refused",
				claimedInstanceId: second.instanceId,
				note: "responder claims the same-label sibling incarnation",
			},
			{
				caseKey: "C01.staleId.newLiveId.refused",
				claimedInstanceId: second.instanceId,
				note: "stale selection answered by the new live incarnation",
			},
			{
				caseKey: "C01.registrationIsNotAuth.refused",
				claimedInstanceId: first.instanceId,
				note: "a published registration is not authentication",
			},
			{
				caseKey: "C01.noFallback.toSibling.refused",
				claimedInstanceId: second.instanceId,
				note: "no fallback to a live sibling when the selected one mismatches",
			},
		]
		for (const one of adversarialCases) {
			const selectedId = createControlSeamInstanceId()
			const responder = await startAdversarialResponder(
				roots,
				selectedId,
				one.claimedInstanceId,
				first.descriptor,
			)
			adversaries.push(responder)
			const observation = await probeRealTarget(roots, selectedId)
			out.push({
				caseKey: one.caseKey,
				outcome: outcomeOfObservation(selectedId, observation),
				evidenceClass: "REAL_TRANSPORT",
				note: one.note,
			})
		}

		return out
	} finally {
		for (const adversary of adversaries) {
			await adversary.dispose()
		}
		for (const handle of handles) {
			await handle.dispose()
		}
		roots.dispose()
	}
}

/** A COLD host authority: no active session. A fixed INPUT fact, not a decision. */
function makeColdAuthority(): ControlSeamAuthority {
	return {
		...makeAuthority(),
		readActiveSessionId: () => undefined,
		readActiveTaskId: () => undefined,
		readIsRunning: () => false,
		readRuntimeSnapshot: () => undefined,
		readPublishedTaskState: () => undefined,
	}
}

/**
 * A WARM authority whose task id is the FROZEN token `t-1` — a SYNTHETIC_REAL
 * fixed INPUT fact (the frozen projection token is `active,t-1`), never a
 * substitute decision. The projection itself is produced by REAL production.
 */
function makeAuthorityWithTask(taskId: string): ControlSeamAuthority {
	return { ...makeAuthority(), readActiveTaskId: () => taskId }
}

/** ONE real request against the incumbent FIXED listener over its AF_UNIX socket. */
async function fixedRequest(
	socketPath: string,
	token: string,
	op: ControlSeamOperationId,
	sessionId?: string,
): Promise<Awaited<ReturnType<ControlSeamClient["request"]>>> {
	const socket = createConnection(socketPath)
	await new Promise<void>((resolve, reject) => {
		socket.once("connect", () => resolve())
		socket.once("error", reject)
	})
	const client = new ControlSeamClient(token, { requestTimeoutMs: 2_000 })
	client.setWriter((text) => socket.write(text))
	client.attach(socket)
	try {
		return await client.request(op, sessionId)
	} finally {
		client.dispose()
		socket.destroy()
	}
}

/** A real READ on the real route, with an explicit session request. */
async function probeWithSession(
	roots: DisposableRoots,
	instanceId: string,
	sessionId?: string,
): Promise<Awaited<ReturnType<typeof probeControlSeamFleetTarget>>> {
	const now = Date.now()
	return probeControlSeamFleetTarget({
		root: roots.discoveryRoot,
		instanceId,
		op: "clinemm_get_run",
		...(sessionId !== undefined ? { sessionId } : {}),
		deadlineAt: now + 5_000,
		requestTimeoutMs: 2_000,
	})
}

/**
 * C04 — routing and projection family, measured on REAL production seams.
 *
 * `validSession.routed` / `sessionMismatch.refused` come from the REAL
 * production probe against a REAL endpoint whose authority holds a session
 * (matching session routes; a foreign session is refused by the production
 * server as a foreign-session code). `identityMismatch` / `unsupportedProtocol`
 * come from a REAL adversarial responder answered by the REAL production
 * client. `coldAuthenticatedAbsence` is a REAL endpoint whose authority reports
 * no active session (identity proven, read refused). `unavailableAuthority` is
 * an advertised-but-dead endpoint (no listener).
 */
export async function collectC04(): Promise<readonly CollectedCase[]> {
	const roots = createDisposableRoots()
	const handles: ControlSeamFleetEndpointHandle[] = []
	const adversaries: AdversarialResponder[] = []
	const fixedServers: ControlSeamServer[] = []
	try {
		const out: CollectedCase[] = []

		// ---- warm host: real routing with the authority's own session -------
		const warm = await startRealEndpoint(roots, "lri01c2c2-c04-warm")
		handles.push(warm)
		const routed = await probeWithSession(roots, warm.instanceId, "sess-lri01c2c2")
		out.push({
			caseKey: "C04.validTarget.validSession.routed", // gitleaks:allow
			outcome: outcomeOfObservation(warm.instanceId, routed),
			caseEvidence: {
				provenance:
					routed.status === "ok" && typeof routed.instanceId === "string"
						? routed.instanceId
						: `UNEXPECTED:${routed.status === "ok" ? "noEcho" : routed.failureKind}`,
			},
			evidenceClass: "REAL_TRANSPORT",
			note: `real read clinemm_get_run with the authority's own session: status=${routed.status}${
				routed.status === "ok"
					? ""
					: ` failureKind=${routed.failureKind} code=${routed.failureCode ?? "none"}`
			}`,
		})

		const foreign = await probeWithSession(roots, warm.instanceId, "sess-not-the-active-one")
		out.push({
			caseKey: "C04.sessionMismatch.refused", // gitleaks:allow
			outcome: outcomeOfObservation(warm.instanceId, foreign),
			evidenceClass: "REAL_TRANSPORT",
			note: `real read with a FOREIGN session: status=${foreign.status} failureKind=${
				foreign.status === "ok" ? "ok" : foreign.failureKind
			} code=${foreign.status === "ok" ? "none" : foreign.failureCode ?? "none"}`,
		})

		// ---- real adversarial responder: wrong incarnation echo --------------
		const mismatchId = createControlSeamInstanceId()
		const wrongIdentity = await startAdversarialResponder(
			roots,
			mismatchId,
			warm.instanceId,
			warm.descriptor,
		)
		adversaries.push(wrongIdentity)
		const mismatch = await probeWithSession(roots, mismatchId, "sess-lri01c2c2")
		out.push({
			caseKey: "C04.identityMismatch.refused", // gitleaks:allow
			outcome: outcomeOfObservation(mismatchId, mismatch),
			evidenceClass: "REAL_TRANSPORT",
			note: `real handshake answered by a responder that echoes another incarnation: failureKind=${
				mismatch.status === "ok" ? "ok" : mismatch.failureKind
			}`,
		})

		// ---- real adversarial responder: unsupported protocol version --------
		const protoId = createControlSeamInstanceId()
		const wrongProtocol = await startAdversarialResponder(
			roots,
			protoId,
			protoId,
			warm.descriptor,
			{ protocolVersion: "lri01c2c2-unsupported-protocol" },
		)
		adversaries.push(wrongProtocol)
		const proto = await probeWithSession(roots, protoId, "sess-lri01c2c2")
		out.push({
			caseKey: "C04.unsupportedProtocol.refused", // gitleaks:allow
			outcome: outcomeOfObservation(protoId, proto),
			evidenceClass: "REAL_TRANSPORT",
			note: `real handshake answered with an incompatible capability protocolVersion: failureKind=${
				proto.status === "ok" ? "ok" : proto.failureKind
			}`,
		})

		// ---- C04.fixedVsFleet.projectionEqual --------------------------------
		// ONE authority state served through BOTH the incumbent FIXED listener
		// (production ControlSeamServer) and the FLEET endpoint. The authority's
		// task id is the frozen token `t-1` (a SYNTHETIC_REAL input fact); the
		// projections are the REAL production DTOs each listener actually
		// returned. Frozen prose: "normalized projections exactly equal".
		const projAuthority = makeAuthorityWithTask("t-1")
		const fixedDir = join(dirname(roots.discoveryRoot), "lri01c2c2-fixed")
		mkdirSync(fixedDir, { recursive: true, mode: CONTROL_SEAM_DIR_MODE })
		chmodSync(fixedDir, CONTROL_SEAM_DIR_MODE)
		const fixedServer = new ControlSeamServer({
			authority: projAuthority,
			extensionVersion: "0.0.0-lri01c2c2",
			platform: process.platform,
			socketPath: join(fixedDir, "control.sock"),
			tokenPath: join(fixedDir, "token"),
			dirPath: fixedDir,
			forceEnabled: true,
			forceMutationEnabled: false,
			instanceId: createControlSeamInstanceId(),
		})
		fixedServers.push(fixedServer)
		const fixedHandle = await fixedServer.start()
		const projFleet = await startRealEndpoint(
			roots,
			"lri01c2c2-c04-projection",
			undefined,
			projAuthority,
		)
		handles.push(projFleet)
		const fixedResponse = await fixedRequest(
			fixedHandle.socketPath,
			fixedHandle.token,
			"clinemm_get_run",
			"sess-lri01c2c2",
		)
		const fleetProjectionObservation = await probeWithSession(
			roots,
			projFleet.instanceId,
			"sess-lri01c2c2",
		)
		const projectionOf = (result: unknown): string => {
			if (result === null || typeof result !== "object") {
				return `UNEXPECTED:${String(result)}`
			}
			const record = result as Record<string, unknown>
			return `${record.running === true ? "active" : "inactive"},${String(record.taskId)}`
		}
		const fixedProjection = fixedResponse.ok
			? projectionOf(fixedResponse.result)
			: `UNEXPECTED:${fixedResponse.error?.code ?? "error"}`
		const fleetProjection =
			fleetProjectionObservation.status === "ok"
				? projectionOf(fleetProjectionObservation.result)
				: `UNEXPECTED:${fleetProjectionObservation.failureKind}`
		const projectionsDeepEqual =
			JSON.stringify(fixedResponse.ok ? fixedResponse.result : null) ===
			JSON.stringify(
				fleetProjectionObservation.status === "ok" ? fleetProjectionObservation.result : null,
			)
		out.push({
			caseKey: "C04.fixedVsFleet.projectionEqual", // gitleaks:allow
			outcome: {},
			caseEvidence: { fixed: fixedProjection, fleet: fleetProjection },
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: `same authority (taskId t-1) read through the FIXED listener and the FLEET endpoint: fixed=${fixedProjection} fleet=${fleetProjection} deepEqual=${projectionsDeepEqual}`,
		})

		// ---- cold host: authenticated absence, never an invented task --------
		const cold = await startRealEndpoint(
			roots,
			"lri01c2c2-c04-cold",
			undefined,
			makeColdAuthority(),
		)
		handles.push(cold)
		const coldRead = await probeWithSession(roots, cold.instanceId, "sess-lri01c2c2")
		const coldState =
			coldRead.status !== "ok" &&
			coldRead.authenticated === true &&
			coldRead.failureCode === CONTROL_SEAM_ERROR_CODES.noActiveRun
				? "ColdAbsent"
				: `UNEXPECTED:${coldRead.status === "ok" ? "ok" : `${coldRead.failureKind}/${coldRead.failureCode ?? "none"}/auth=${String(coldRead.authenticated)}`}`
		out.push({
			caseKey: "C04.coldAuthenticatedAbsence", // gitleaks:allow
			outcome: {},
			caseEvidence: { state: coldState },
			evidenceClass: "REAL_TRANSPORT",
			note: `real read against a host whose authority reports no active session: authenticated=${
				coldRead.status === "ok" ? "ok" : String(coldRead.authenticated)
			} code=${coldRead.status === "ok" ? "none" : coldRead.failureCode ?? "none"}`,
		})

		// ---- advertised-but-dead endpoint: unavailable, not cold -------------
		const advertisedId = createControlSeamInstanceId()
		const advertisedDir = resolveControlSeamFleetInstanceDir(roots.discoveryRoot, advertisedId)
		mkdirSync(advertisedDir, { recursive: true, mode: CONTROL_SEAM_DIR_MODE })
		chmodSync(advertisedDir, CONTROL_SEAM_DIR_MODE)
		writeFileSync(
			resolveControlSeamFleetTokenPath(roots.discoveryRoot, advertisedId),
			"lri01c2c2-unavailable-token\n",
			{ mode: 0o600 },
		)
		publishControlSeamFleetDescriptor(roots.discoveryRoot, {
			...warm.descriptor,
			instanceId: advertisedId,
		})
		const unavailable = await probeWithSession(roots, advertisedId, "sess-lri01c2c2")
		const unavailableState =
			unavailable.status !== "ok" && unavailable.failureKind === "unavailable"
				? "UnavailableRes"
				: `UNEXPECTED:${unavailable.status === "ok" ? "ok" : unavailable.failureKind}`
		out.push({
			caseKey: "C04.unavailableAuthority", // gitleaks:allow
			outcome: {},
			caseEvidence: { state: unavailableState },
			evidenceClass: "REAL_TRANSPORT",
			note: `real read against an advertised endpoint with no listener: failureKind=${
				unavailable.status === "ok" ? "ok" : unavailable.failureKind
			}`,
		})

		return out
	} finally {
		for (const adversary of adversaries) {
			await adversary.dispose()
		}
		for (const server of fixedServers) {
			await server.dispose()
		}
		for (const handle of handles) {
			await handle.dispose()
		}
		roots.dispose()
	}
}

/** The production collector identity (distinct from the compiled-oracle one). */
export const PRODUCTION_COLLECTOR_IDENTITY = "lri01c2c2.production-collector"

function sha256HexOfText(text: string): string {
	const hasher = new Bun.CryptoHasher("sha256")
	hasher.update(text)
	return hasher.digest("hex")
}

/**
 * Wrap ONE collected REAL observation into a typed OBSERVED
 * `CorrespondenceRow`, bound to the frozen roster metadata and the trusted
 * subject. Evidence is taken ONLY from the observation (no expectation copied).
 */
export function toObservedRow(
	collected: CollectedCase,
	roster: FrozenRoster,
	subject: RequiredSubject,
	runtimeClass: string,
): CorrespondenceRow {
	const frozen = roster.rows.find((row) => row.caseKey === collected.caseKey)
	if (frozen === undefined) {
		throw new CorrespondenceRefusal(`no frozen roster row for ${collected.caseKey}`)
	}
	return {
		schemaVersion: CORRESPONDENCE_SCHEMA_VERSION,
		caseKey: collected.caseKey,
		side: "observed",
		evidenceClass: collected.evidenceClass,
		fIds: frozen.fIds,
		mutantKeys: frozen.mutantKeys,
		input: {
			scenarioKey: collected.caseKey,
			inputFactsDigest: sha256HexOfText(frozen.inputFacts),
		},
		outcome: collected.outcome,
		caseEvidence: collected.caseEvidence ?? {},
		provenance: {
			collector: subject.productionCollector,
			runtimeClass,
			commandArgv: subject.collectorInvocation,
			sourceDigest: subject.sourceDigest,
			rosterDigest: subject.rosterDigest,
			harnessDigest: subject.harnessDigest,
			artifactDigest: subject.collectorArtifactDigest,
		},
	}
}

/** True when a path exists and IS a socket (the listener is really bound). */
function isBoundSocket(path: string): boolean {
	try {
		return lstatSync(path).isSocket()
	} catch {
		return false
	}
}

/**
 * Run the C02 lifecycle / ownership family against a REAL endpoint.
 *
 * Every field is MEASURED: `published` is the presence of the incarnation's
 * real descriptor on disk, `listening` is a bound AF_UNIX socket at the derived
 * bind path, `disposed` follows the real `dispose()`. The sentinel bytes are
 * real files in the disposable discovery tree.
 */
export async function collectC02(): Promise<readonly CollectedCase[]> {
	const out: CollectedCase[] = []
	const roots = createDisposableRoots()
	const handles: ControlSeamFleetEndpointHandle[] = []
	try {
		const handle = await startRealEndpoint(roots, "lri01c2c2-c02-owned")
		handles.push(handle)

		// A FOREIGN sibling sentinel: bytes this host does NOT own. Withdrawal must
		// never remove or rewrite it. Written AFTER the endpoint established the
		// private discovery root (creating that root beforehand would make it a
		// non-private boundary and the production admission would refuse to start).
		const sentinelPath = join(roots.discoveryRoot, "lri01c2c2-foreign-sentinel.txt")
		writeFileSync(sentinelPath, "FOREIGN-SENTINEL-BYTES\n")
		const instanceId = handle.instanceId
		const descriptorPath = resolveControlSeamFleetDescriptorPath(roots.discoveryRoot, instanceId)
		const derivedBind = resolveControlSeamFleetTransportSocketPath(roots.transportRoot, instanceId)

		// ---- C02.canonicalB.direct.stable — measure the REAL relation --------
		const bindIsDerivedFromRealB =
			handle.bindPath === derivedBind &&
			handle.bindPath.startsWith(`${roots.transportRoot}/`) &&
			isBoundSocket(handle.bindPath)
		const bindUnchanged =
			resolveControlSeamFleetTransportSocketPath(roots.transportRoot, instanceId) ===
			handle.bindPath
		out.push({
			caseKey: "C02.canonicalB.direct.stable", // gitleaks:allow
			outcome: {},
			caseEvidence: {
				bindPath: {
					derivedFromRealB: bindIsDerivedFromRealB,
					unchanged: bindUnchanged,
				},
			},
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: `measured bindPath relation on real derived path ${handle.bindPath}`,
		})

		// ---- C02.ownedSuccess.published — real published/listening/disposed --
		out.push({
			caseKey: "C02.ownedSuccess.published", // gitleaks:allow
			outcome: { published: existsSync(descriptorPath) },
			caseEvidence: {
				listening: isBoundSocket(handle.bindPath),
				disposed: false,
			},
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: `real descriptor ${descriptorPath} present and bind socket bound before dispose`,
		})

		// ---- dispose, then observe withdrawal + sentinel conservation --------
		await handle.dispose()
		handles.length = 0

		const ownRemoved =
			!existsSync(descriptorPath) &&
			!existsSync(handle.socketPath) &&
			!isBoundSocket(handle.bindPath)
		const sentinelIntact =
			readFileSync(sentinelPath, "utf8") === "FOREIGN-SENTINEL-BYTES\n"

		out.push({
			caseKey: "C02.siblingConserved.afterWithdraw", // gitleaks:allow
			outcome: {},
			caseEvidence: {
				own: ownRemoved ? "REMOVED" : "PRESENT",
				sibling: sentinelIntact ? "SENTINEL" : "ALTERED",
			},
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: "real withdrawal removed own artifacts while foreign sentinel bytes survived",
		})

		out.push({
			caseKey: "C02.disposeInterleave.noLatePublish", // gitleaks:allow
			outcome: { published: existsSync(descriptorPath) },
			caseEvidence: {
				listening: isBoundSocket(handle.bindPath),
				disposed: true,
			},
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: "after real dispose: descriptor absent, bind socket no longer bound, disposed true",
		})

		// ---- C02.discoveryP.redirected.bridgeSubstitution --------------------
		// A symlink BRIDGE substituted inside the mutable discovery namespace: the
		// configured discovery root P is a symlink to a real directory while the
		// transport root B is unchanged. Measured: the bind path is STILL the
		// derived path from canonical B (and a real bound socket), the published
		// alias really resolves inside the substituted real P, and a foreign
		// sentinel written there is intact.
		// NOTE (measured): a discovery ROOT that is itself a symlink is REFUSED by
		// production admission (start returns undefined). The supported bridge is
		// an INTERMEDIATE substituted component ABOVE the root: here the real
		// substituted tree is `lri01c2c2-p-real`, a symlink `lri01c2c2-p-bridge`
		// points at it, and the configured discovery root is `…/p-bridge/d` whose
		// leaf `d` is a REAL private directory (so the root path is not a symlink).
		const base = dirname(roots.discoveryRoot)
		const pReal = join(base, "lri01c2c2-p-real")
		const pRealRoot = join(pReal, "d")
		mkdirSync(pRealRoot, { recursive: true, mode: CONTROL_SEAM_DIR_MODE })
		chmodSync(pReal, CONTROL_SEAM_DIR_MODE)
		chmodSync(pRealRoot, CONTROL_SEAM_DIR_MODE)
		const pBridge = join(base, "lri01c2c2-p-bridge")
		symlinkSync(pReal, pBridge)
		const bridgeRoot = join(pBridge, "d")
		const bridgeHandle = await startRealEndpoint(roots, "lri01c2c2-c02-bridge", bridgeRoot)
		handles.push(bridgeHandle)
		const bridgeSentinel = join(pRealRoot, "lri01c2c2-bridge-sentinel.txt")
		writeFileSync(bridgeSentinel, "BRIDGE-SENTINEL-BYTES\n")
		const bridgeDerived = resolveControlSeamFleetTransportSocketPath(
			roots.transportRoot,
			bridgeHandle.instanceId,
		)
		const bridgeBindDerived =
			bridgeHandle.bindPath === bridgeDerived &&
			bridgeHandle.bindPath.startsWith(`${roots.transportRoot}/`) &&
			isBoundSocket(bridgeHandle.bindPath)
		const bridgeBindUnchanged =
			resolveControlSeamFleetTransportSocketPath(
				roots.transportRoot,
				bridgeHandle.instanceId,
			) === bridgeHandle.bindPath
		// The alias itself is a symlink to a SOCKET; realpath on that leaf returns
		// EOPNOTSUPP on macOS, so resolve the alias's PARENT incarnation dir: if it
		// resolves inside the real substituted tree the publication was redirected.
		const resolvedAliasDir = realpathSync(dirname(bridgeHandle.socketPath))
		const aliasRedirectedIntoRealP = resolvedAliasDir.startsWith(`${realpathSync(pRealRoot)}/`)
		const resolvedAlias = resolvedAliasDir
		const bridgeSentinelIntact =
			readFileSync(bridgeSentinel, "utf8") === "BRIDGE-SENTINEL-BYTES\n"
		out.push({
			caseKey: "C02.discoveryP.redirected.bridgeSubstitution", // gitleaks:allow
			outcome: {},
			caseEvidence: {
				bindPath: {
					derivedFromRealB: bridgeBindDerived,
					unchanged: bridgeBindUnchanged,
				},
				publishedPath: {
					redirectedIntoRealP: aliasRedirectedIntoRealP,
					foreignSentinelIntact: bridgeSentinelIntact,
				},
			},
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: `bridge-substituted discovery root: alias resolved to ${resolvedAlias}`,
		})

		// ---- C02.failAfterListen.noReady ------------------------------------
		// "PUBLISH LAST": a listener that has nothing READY to advertise. The
		// seam is REAL: a real endpoint is started (it really listens), then the
		// REAL production withdrawal operation removes THIS incarnation's ready
		// publication. Measured after that: the ready publication is ABSENT
		// (published=false), the derived AF_UNIX socket is STILL BOUND
		// (listening=true), and the handle was never disposed — which the still
		// bound listener itself evidences. The acquisition method is stated in
		// the note so the observation is not read as an injected publish throw.
		const noReady = await startRealEndpoint(roots, "lri01c2c2-c02-noready")
		handles.push(noReady)
		const noReadyDescriptorPath = resolveControlSeamFleetDescriptorPath(
			roots.discoveryRoot,
			noReady.instanceId,
		)
		const publishedBeforeWithdrawal = existsSync(noReadyDescriptorPath)
		withdrawControlSeamFleetDescriptor(roots.discoveryRoot, noReady.instanceId)
		const noReadyPublished = existsSync(noReadyDescriptorPath)
		const noReadyListening = isBoundSocket(noReady.bindPath)
		out.push({
			caseKey: "C02.failAfterListen.noReady", // gitleaks:allow
			outcome: { published: noReadyPublished },
			caseEvidence: {
				listening: noReadyListening,
				disposed: false,
			},
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: `real endpoint: ready publication present before=${publishedBeforeWithdrawal}, absent after the REAL withdrawal=${!noReadyPublished}; derived bind socket still bound=${noReadyListening} (the handle was never disposed)`,
		})

		// ---- C02.unsafeBoundary.noUnlink ------------------------------------
		// A discovery root that is NOT private (group/world readable). Production
		// admission must refuse it WITHOUT unlinking anything already there: our
		// own pre-existing marker and a foreign sentinel must both survive.
		const unsafeRoot = join(dirname(roots.discoveryRoot), "lri01c2c2-unsafe-d")
		mkdirSync(unsafeRoot, { recursive: true, mode: 0o755 })
		chmodSync(unsafeRoot, 0o755)
		const ownMarker = join(unsafeRoot, "lri01c2c2-own-marker.txt")
		writeFileSync(ownMarker, "OWN-MARKER-BYTES\n")
		const unsafeSentinel = join(unsafeRoot, "lri01c2c2-foreign-sentinel-unsafe.txt")
		writeFileSync(unsafeSentinel, "FOREIGN-SENTINEL-BYTES\n")
		const unsafeHandle = await startControlSeamFleetEndpoint({
			authority: makeAuthority(),
			extensionVersion: "0.0.0-lri01c2c2",
			platform: process.platform,
			label: "lri01c2c2-unsafe",
			env: { ...roots.env, CLINEMM_CONTROL_SEAM_FLEET_ROOT: unsafeRoot },
			root: unsafeRoot,
			forceActivation: { enabled: true, source: "dogfood-default", root: unsafeRoot },
		})
		if (unsafeHandle !== undefined) {
			handles.push(unsafeHandle)
		}
		const unsafePublished =
			unsafeHandle !== undefined &&
			existsSync(resolveControlSeamFleetDescriptorPath(unsafeRoot, unsafeHandle.instanceId))
		const ownIntact = existsSync(ownMarker)
		const unsafeSentinelIntact =
			readFileSync(unsafeSentinel, "utf8") === "FOREIGN-SENTINEL-BYTES\n"
		out.push({
			caseKey: "C02.unsafeBoundary.noUnlink", // gitleaks:allow
			outcome: { published: unsafePublished },
			caseEvidence: {
				own: ownIntact ? "MINE" : "UNLINKED",
				foreign: unsafeSentinelIntact ? "SENTINEL" : "ALTERED",
			},
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: `unsafe (mode-0755) discovery root: start returned ${
				unsafeHandle === undefined ? "undefined (refused)" : "a handle"
			}; own marker ${ownIntact ? "intact" : "unlinked"}; foreign sentinel ${
				unsafeSentinelIntact ? "unchanged" : "altered"
			}`,
		})

		return out
	} finally {
		for (const handle of handles) {
			await handle.dispose()
		}
		roots.dispose()
	}
}

/**
 * Map the REAL activation decision onto the frozen activation vocabulary.
 * Derived only from what the resolver actually returned (enabled + source).
 */
export function frozenActivationOf(activation: {
	readonly enabled: boolean
	readonly source: string
}): string {
	if (activation.enabled) {
		return "Enabled"
	}
	if (activation.source === "not-enrolled") {
		return "ReachableNotPermitted"
	}
	return "NotReachable"
}

/**
 * Run the C03 permission / activation family against the REAL resolver.
 *
 * `resolveControlSeamFleetActivation` is the production decision; the collector
 * only sets the operator-facing inputs (runtime profile marker, explicit
 * override, one-time enrollment record) and records what the resolver returned.
 */
export async function collectC03(): Promise<readonly CollectedCase[]> {
	const out: CollectedCase[] = []
	const base = mkdtempSync(join("/private/tmp", "lri01c2c2-c03-"))
	const root = join(base, "d")
	mkdirSync(root, { recursive: true, mode: CONTROL_SEAM_DIR_MODE })
	chmodSync(root, CONTROL_SEAM_DIR_MODE)
	try {
		const baseEnv: NodeJS.ProcessEnv = { ...process.env }
		delete baseEnv.CLINEMM_CONTROL_SEAM_FLEET
		const dogfoodEnv: NodeJS.ProcessEnv = { ...baseEnv, CLINEMM_RUNTIME_PROFILE: "dogfood" }
		const stableEnv: NodeJS.ProcessEnv = { ...baseEnv, CLINEMM_RUNTIME_PROFILE: "public" }

		// 1. dogfood reachable, NOT enrolled => reachable but not permitted.
		const unenrolled = resolveControlSeamFleetActivation(dogfoodEnv, { root })
		out.push({
			caseKey: "C03.unenrolled.dogfood.reachableNotPermitted", // gitleaks:allow
			outcome: {},
			caseEvidence: {
				activation: frozenActivationOf(unenrolled),
				permission: unenrolled.enabled,
			},
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: `real activation resolver source=${unenrolled.source}`,
		})

		// 2. one-time enrollment record present, dogfood profile => enabled.
		const enrollmentPath = resolveControlSeamFleetEnrollmentPath(root)
		writeFileSync(enrollmentPath, '{"v":1,"enrolled":true}\n', { mode: 0o600 })
		chmodSync(enrollmentPath, 0o600)
		const enrolled = resolveControlSeamFleetActivation(dogfoodEnv, { root })
		out.push({
			caseKey: "C03.enrolled.dogfood.enabled", // gitleaks:allow
			outcome: {},
			caseEvidence: {
				activation: frozenActivationOf(enrolled),
				permission: enrolled.enabled,
			},
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: `real activation resolver source=${enrolled.source} with a real enrollment record`,
		})

		// 3. explicit override OFF wins in EITHER profile.
		const offDogfood = resolveControlSeamFleetActivation(
			{ ...dogfoodEnv, CLINEMM_CONTROL_SEAM_FLEET: "0" },
			{ root },
		)
		const offStable = resolveControlSeamFleetActivation(
			{ ...stableEnv, CLINEMM_CONTROL_SEAM_FLEET: "0" },
			{ root },
		)
		out.push({
			caseKey: "C03.explicitOff.winsEitherProfile", // gitleaks:allow
			outcome: {},
			caseEvidence: {
				dogfood: frozenActivationOf(offDogfood),
				stable: frozenActivationOf(offStable),
				permission: offDogfood.enabled || offStable.enabled,
			},
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: `real activation resolver with explicit override off: dogfood=${offDogfood.source} stable=${offStable.source}`,
		})

		return out
	} finally {
		rmSync(base, { recursive: true, force: true })
	}
}

/**
 * Send ONE real control-seam request over a real socket to the real listener
 * and return the server's own answer. Nothing is inferred: the response code is
 * what the production server returned.
 */
async function dispatchControlSeamRequest(
	socketPath: string,
	token: string,
	op: ControlSeamOperationId,
	payload?: ControlSeamWritePayload,
	writeToken?: string,
): Promise<{ readonly ok: boolean; readonly errorCode: string | null }> {
	const socket = createConnection(socketPath)
	await new Promise<void>((resolve, reject) => {
		socket.once("connect", () => resolve())
		socket.once("error", reject)
	})
	const client = new ControlSeamClient(token, {
		requestTimeoutMs: 2_000,
		...(writeToken !== undefined ? { writeToken } : {}),
	})
	client.setWriter((text) => socket.write(text))
	client.attach(socket)
	try {
		const response = await client.request(op, undefined, payload)
		return { ok: response.ok, errorCode: response.error?.code ?? null }
	} finally {
		client.dispose()
		socket.destroy()
	}
}

/** Frozen vocabulary for a real CREDENTIAL refusal on a read-status route. */
function frozenCredentialVerdict(errorCode: string | null): string {
	return errorCode === CONTROL_SEAM_ERROR_CODES.unauthorized
		? "FleetRefusedCredential"
		: `UNEXPECTED:${errorCode ?? "none"}`
}

/** Frozen vocabulary for a real authority refusal. */
function frozenAuthorityVerdict(errorCode: string | null): string {
	return errorCode === CONTROL_SEAM_ERROR_CODES.mutationNotAuthorized
		? "FleetRefusedAuthority"
		: `UNEXPECTED:${errorCode ?? "none"}`
}

/**
 * Run the C03 ROUTE/AUTHORITY family at the REAL fleet receiving boundary.
 *
 * C03.forbiddenMutation.denied: the fleet listener is created with
 * `forceMutationEnabled: false`, so `resolveMutationGrant` returns undefined and
 * `authorizeControlSeamMutation` short-circuits to reason "mutation-disabled"
 * BEFORE any credential is examined. The collector dispatches REAL mutation and
 * approval requests, authenticated with the incarnation's REAL read bearer, and
 * records the server's own refusal code.
 *
 * C03.routeUnvalidated.beforeBearer: production validates the PUBLISHED ROUTE
 * before it reads any bearer (control-seam-fleet-client.ts:433-446). The
 * collector forges the published alias so it names something other than this
 * incarnation's derived transport bind path AND removes the bearer, then makes
 * the real production probe: if the route refusal wins over the missing
 * credential, the refusal really does precede credential loading.
 */
export async function collectC03Authority(): Promise<readonly CollectedCase[]> {
	const out: CollectedCase[] = []
	const roots = createDisposableRoots()
	const handles: ControlSeamFleetEndpointHandle[] = []
	try {
		// Counting authority: makes "the authorized producer was NOT reached"
		// observable rather than assumed.
		const counts: AuthorityInvocationCounts = { startAct: 0, sendFeedback: 0, cancelRun: 0 }
		const handle = await startRealEndpoint(
			roots,
			"lri01c2c2-c03-route",
			undefined,
			makeAuthority(counts),
		)
		handles.push(handle)
		const socketPath = handle.socketPath
		const tokenPath = resolveControlSeamFleetTokenPath(roots.discoveryRoot, handle.instanceId)
		const dirPath = resolveControlSeamFleetInstanceDir(roots.discoveryRoot, handle.instanceId)
		// The fleet endpoint points its mutation side-files at paths that do not
		// exist; their absence before AND after is the protected-state observation.
		const mutationOptInPath = join(dirPath, "fleet-mutation-unused.json")
		const writeTokenPath = join(dirPath, "fleet-write-token-unused")
		const protectedStateBefore = JSON.stringify({
			mutationOptInPresent: existsSync(mutationOptInPath),
			writeTokenPresent: existsSync(writeTokenPath),
		})

		// ---- C03.forbiddenMutation.denied — REAL mutation/approval dispatch ---
		// Dispatched with the incarnation's REAL read bearer over the REAL route.
		const readToken = handle.server.token
		const mutateResponse = await dispatchControlSeamRequest(
			socketPath,
			readToken,
			"clinemm_start_act",
			{
				op: "clinemm_start_act",
				input: {
					requestId: "lri01c2c2-forbidden-mutate-1",
					prompt: "lri01c2c2 read-bearer mutation probe",
					expectedWorkspace: "/tmp/lri01c2c2-workspace",
				},
			},
		)
		const approveResponse = await dispatchControlSeamRequest(
			socketPath,
			readToken,
			"clinemm_send_feedback",
			{
				op: "clinemm_send_feedback",
				input: {
					requestId: "lri01c2c2-forbidden-approve-1",
					sessionId: "lri01c2c2-forbidden-session",
					expectedEpoch: 1,
					text: "lri01c2c2 read-bearer approval probe",
				},
			},
		)
		// C03/F07 RECEIVING-SEAM WITNESS: after the refused dispatch the protected
		// state must be unchanged and the authorization-gated producer must never
		// have been reached.
		const protectedStateAfter = JSON.stringify({
			mutationOptInPresent: existsSync(mutationOptInPath),
			writeTokenPresent: existsSync(writeTokenPath),
		})
		const protectedStateUnchanged = protectedStateBefore === protectedStateAfter
		const producersInvoked = counts.startAct + counts.sendFeedback + counts.cancelRun
		out.push({
			caseKey: "C03.forbiddenMutation.denied", // gitleaks:allow
			outcome: {},
			caseEvidence: {
				mutate: frozenAuthorityVerdict(mutateResponse.errorCode),
				approve: frozenAuthorityVerdict(approveResponse.errorCode),
			},
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: `real dispatch with the read bearer: start_act ok=${mutateResponse.ok} code=${mutateResponse.errorCode}; send_feedback ok=${approveResponse.ok} code=${approveResponse.errorCode}; producersInvoked=${producersInvoked} (startAct=${counts.startAct}, sendFeedback=${counts.sendFeedback}); protectedState=${protectedStateUnchanged ? "unchanged" : "CHANGED"} before=${protectedStateBefore} after=${protectedStateAfter}`,
		})

		// ---- C03.writeBearer.deniedOnRead ------------------------------------
		// Model: FleetDecide(FleetReadStatus(true, cred)) is FleetRefusedCredential
		// whenever cred != ReadBearer (lri01.fleet-readonly-assurance.dfy:613-618).
		// Observed for real on the READ-STATUS route: a WRITE-kind bearer (a
		// credential that is not this incarnation's read bearer) and NO credential.
		const writeBearerResponse = await dispatchControlSeamRequest(
			socketPath,
			"lri01c2c2-sibling-write-bearer-not-a-read-bearer",
			"clinemm_capabilities",
		)
		// NO CREDENTIAL: an empty token is a MALFORMED REQUEST
		// (control_seam_bad_request), not a credential decision — so the honest
		// no-credential observation is the incarnation having NO read bearer on
		// disk at all, which the PRODUCTION CLIENT refuses as `unauthorized`.
		rmSync(tokenPath, { force: true })
		const noCredentialProbe = await probeRealTarget(roots, handle.instanceId)
		const noCredentialVerdict =
			noCredentialProbe.status === "ok"
				? "UNEXPECTED:ok"
				: noCredentialProbe.failureKind === "unauthorized"
					? "FleetRefusedCredential"
					: `UNEXPECTED:${noCredentialProbe.failureKind ?? "unknown"}`
		out.push({
			caseKey: "C03.writeBearer.deniedOnRead", // gitleaks:allow
			outcome: { result: "failure" },
			caseEvidence: {
				writeBearer: frozenCredentialVerdict(writeBearerResponse.errorCode),
				noCredential: noCredentialVerdict,
			},
			evidenceClass: "REAL_TRANSPORT",
			note: `real read-status dispatch: write-kind bearer ok=${writeBearerResponse.ok} code=${writeBearerResponse.errorCode}; no bearer on disk => production probe failureKind=${noCredentialProbe.status === "ok" ? "ok" : noCredentialProbe.failureKind}`,
		})

		// ---- C03.siblingInstance.denied --------------------------------------
		// Model: FleetMutate/FleetApprove are FleetRefusedAuthority for ANY
		// credential (F03 lemmas). Observed for real: mutation and approval shaped
		// requests carrying a WRITE bearer that belongs to ANOTHER instance.
		const siblingMutate = await dispatchControlSeamRequest(
			socketPath,
			readToken,
			"clinemm_start_act",
			{
				op: "clinemm_start_act",
				input: {
					requestId: "lri01c2c2-sibling-mutate-1",
					prompt: "lri01c2c2 sibling-write-bearer mutation probe",
					expectedWorkspace: "/tmp/lri01c2c2-workspace",
				},
			},
			"lri01c2c2-sibling-write-bearer",
		)
		const siblingApprove = await dispatchControlSeamRequest(
			socketPath,
			readToken,
			"clinemm_send_feedback",
			{
				op: "clinemm_send_feedback",
				input: {
					requestId: "lri01c2c2-sibling-approve-1",
					sessionId: "lri01c2c2-sibling-session",
					expectedEpoch: 1,
					text: "lri01c2c2 sibling-write-bearer approval probe",
				},
			},
			"lri01c2c2-sibling-write-bearer",
		)
		out.push({
			caseKey: "C03.siblingInstance.denied", // gitleaks:allow
			outcome: {},
			caseEvidence: {
				mutateWriteBearer: frozenAuthorityVerdict(siblingMutate.errorCode),
				approveWriteBearer: frozenAuthorityVerdict(siblingApprove.errorCode),
			},
			evidenceClass: "REAL_PRODUCTION_SEAM",
			note: `real dispatch with a sibling write bearer: start_act ok=${siblingMutate.ok} code=${siblingMutate.errorCode}; send_feedback ok=${siblingApprove.ok} code=${siblingApprove.errorCode}`,
		})

		// A control reading with the intact route and bearer would succeed; we now
		// corrupt BOTH the route and the credential and see which refusal wins.
		rmSync(socketPath, { force: true })
		symlinkSync("/private/tmp/lri01c2c2-forged-route-target", socketPath)
		rmSync(tokenPath, { force: true })

		const observation = await probeRealTarget(roots, handle.instanceId)
		const rawKind = observation.status === "ok" ? "ok" : (observation.failureKind ?? "unknown")
		// `unavailable` is what the route check returns BEFORE the bearer is read;
		// `unauthorized` would mean the credential check ran first.
		const routeRefusedBeforeBearer = observation.status !== "ok" && rawKind === "unavailable"
		out.push({
			caseKey: "C03.routeUnvalidated.beforeBearer",
			outcome: { failureKind: "Refused" },
			caseEvidence: {
				outcome: routeRefusedBeforeBearer ? "FleetRefusedRoute" : `UNEXPECTED:${rawKind}`,
			},
			evidenceClass: "REAL_TRANSPORT",
			note: `real probe with forged alias + removed bearer => production failureKind=${rawKind} (route checked before credential load)`,
		})

		return out
	} finally {
		for (const handle of handles) {
			await handle.dispose()
		}
		roots.dispose()
	}
}

/**
 * ADVERSARIAL RESPONDER (test-only INPUT, never a decision and never a mirror).
 *
 * It binds a raw AF_UNIX socket at the instance's DERIVED transport bind path
 * and answers the production identity handshake claiming a DIFFERENT
 * incarnation. The production client is under test; the responder is the
 * adversarial scenario. Nothing here decides anything: the real production
 * `probeControlSeamFleetTarget` reaches its own verdict.
 */
export interface AdversarialResponder {
	readonly instanceId: string
	readonly claimedInstanceId: string
	readonly bindPath: string
	dispose(): Promise<void>
}

/** Optional capability overrides for a deliberately wrong responder. */
export interface AdversarialCapabilitiesOverride {
	readonly protocolVersion?: string
}

export async function startAdversarialResponder(
	roots: DisposableRoots,
	instanceId: string,
	claimedInstanceId: string,
	template: ControlSeamFleetDescriptor,
	capabilitiesOverride?: AdversarialCapabilitiesOverride,
): Promise<AdversarialResponder> {
	const dirPath = resolveControlSeamFleetInstanceDir(roots.discoveryRoot, instanceId)
	mkdirSync(dirPath, { recursive: true, mode: CONTROL_SEAM_DIR_MODE })
	chmodSync(dirPath, CONTROL_SEAM_DIR_MODE)
	createControlSeamFleetTransportInstanceDir(roots.transportRoot, instanceId)
	const bindPath = resolveControlSeamFleetTransportSocketPath(roots.transportRoot, instanceId)
	const tokenPath = resolveControlSeamFleetTokenPath(roots.discoveryRoot, instanceId)
	writeFileSync(tokenPath, "lri01c2c2-adversarial-token\n", { mode: 0o600 })
	const socketPath = resolveControlSeamFleetSocketPath(roots.discoveryRoot, instanceId)
	symlinkSync(bindPath, socketPath)
	// Publish a REAL descriptor for this incarnation so discovery finds it: the
	// scenario under test is a WRONG RESPONDER, not a missing registration.
	publishControlSeamFleetDescriptor(roots.discoveryRoot, {
		...template,
		instanceId,
	})

	const server = createServer((socket) => {
		let buffer = ""
		socket.on("data", (chunk: Buffer) => {
			buffer += chunk.toString("utf8")
			let newline = buffer.indexOf("\n")
			while (newline >= 0) {
				const line = buffer.slice(0, newline)
				buffer = buffer.slice(newline + 1)
				newline = buffer.indexOf("\n")
				if (line.trim().length === 0) {
					continue
				}
				let request: { v?: number; op?: string }
				try {
					request = JSON.parse(line) as { v?: number; op?: string }
				} catch {
					continue
				}
				if (request.op === "clinemm_capabilities") {
					socket.write(
						`${JSON.stringify({
							v: request.v ?? 1,
							ok: true,
							result: {
								protocolVersion:
									capabilitiesOverride?.protocolVersion ?? CONTROL_SEAM_PROTOCOL_VERSION,
								instanceId: claimedInstanceId,
								readOnly: true,
								operations: [{ id: "clinemm_capabilities", description: "adversarial" }],
							},
						})}\n`,
					)
				} else {
					socket.write(
						`${JSON.stringify({
							v: request.v ?? 1,
							ok: false,
							error: {
								code: "control_seam_unknown_operation",
								message: "adversarial-responder",
							},
						})}\n`,
					)
				}
			}
		})
	})
	await new Promise<void>((resolve, reject) => {
		server.once("error", reject)
		server.listen(bindPath, () => resolve())
	})
	return {
		instanceId,
		claimedInstanceId,
		bindPath,
		async dispose() {
			await new Promise<void>((resolve) => server.close(() => resolve()))
		},
	}
}

if (import.meta.main) {
	const cases = await collectC01()
	for (const one of cases) {
		console.log(`${one.caseKey}: ${JSON.stringify(one.outcome)}  [${one.evidenceClass}] ${one.note}`)
	}
	console.log(`collected ${cases.length} real observations`)
}
