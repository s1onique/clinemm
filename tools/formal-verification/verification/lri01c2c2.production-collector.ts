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
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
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
	resolveControlSeamFleetRoot,
} from "../../../apps/vscode/src/sdk/control-seam/control-seam-fleet-paths.ts"

/** Test-only authority leaves: fixed INPUT facts, never a decision (SYNTHETIC_REAL). */
function makeAuthority(): ControlSeamAuthority {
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
		startAct: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		cancelRun: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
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
): Promise<ControlSeamFleetEndpointHandle> {
	const handle = await startControlSeamFleetEndpoint({
		authority: makeAuthority(),
		extensionVersion: "0.0.0-lri01c2c2",
		platform: process.platform,
		label,
		env: roots.env,
		root: roots.discoveryRoot,
		forceActivation: { enabled: true, source: "dogfood-default", root: roots.discoveryRoot },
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
}

/**
 * Run the C01 identity family against REAL endpoints.
 * Two same-label incarnations with distinct ids; the caller selects exactly one.
 */
export async function collectC01(): Promise<readonly CollectedCase[]> {
	const roots = createDisposableRoots()
	const handles: ControlSeamFleetEndpointHandle[] = []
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

		return out
	} finally {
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
		caseEvidence: {},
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

if (import.meta.main) {
	const cases = await collectC01()
	for (const one of cases) {
		console.log(`${one.caseKey}: ${JSON.stringify(one.outcome)}  [${one.evidenceClass}] ${one.note}`)
	}
	console.log(`collected ${cases.length} real observations`)
}
