/**
 * ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01
 *
 * A DISPOSABLE CHILD WITNESS for the fleet qualification. It is NOT a test
 * file (it does not match `*.test.ts`): the fleet tests SPAWN it so that
 * several genuinely INDEPENDENT PROCESSES publish under ONE shared fleet
 * root through the PRODUCTION enrollment/start/stop path.
 *
 * It starts the REAL per-incarnation fleet endpoint
 * (`startControlSeamFleetEndpoint`) over a deterministic, distinguishable
 * synthetic authority fixture — the leaf session owner is injected here and
 * labelled SYNTHETIC_REAL in the evidence, while the endpoint, transport,
 * credential, descriptor publication and identity binding are the real
 * production ones.
 *
 * On start it writes `<reportPath>` with `{ instanceId, socketPath }` and
 * then waits for SIGTERM/SIGINT, on which it runs the production dispose
 * path and exits.
 */

import { writeFileSync } from "node:fs"

import type { ControlSeamAuthority } from "./control-seam-authority"
import { startControlSeamFleetEndpoint } from "./control-seam-fleet-endpoint"

const root = process.env.LRI01_FLEET_ROOT
const reportPath = process.env.LRI01_REPORT_PATH
const sessionId = process.env.LRI01_SESSION_ID
const label = process.env.LRI01_LABEL
const syntheticWriteToken = process.env.LRI01_SYNTHETIC_WRITE_TOKEN

if (!root || !reportPath) {
	process.exit(2)
}

function makeAuthority(): ControlSeamAuthority {
	return {
		readActiveSessionId: () => sessionId,
		readActiveTaskId: () => (sessionId ? `task-${sessionId}` : undefined),
		readIsRunning: () => Boolean(sessionId),
		readQueuedPromptCount: () => 0,
		readRuntimeSnapshot: () => (sessionId ? { status: "running", runId: `run-${sessionId}` } : undefined),
		readPublishedTaskState: () => undefined,
		readCurrentEpoch: () => 3,
		readCurrentTurnPhase: () => (sessionId ? "streaming" : undefined),
		readModelProfiles: () => [],
		readModelIdentity: () => (sessionId ? { effectiveModelId: `model-${sessionId}` } : {}),
		readWorkspaceRoot: async () => `/tmp/lri01-workspace-${label ?? "none"}`,
		startAct: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		cancelRun: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
	}
}

async function main(): Promise<void> {
	const handle = await startControlSeamFleetEndpoint({
		authority: makeAuthority(),
		extensionVersion: "9.9.9-lri01-child",
		platform: process.platform,
		...(label !== undefined ? { label } : {}),
		root,
	})
	if (!handle) {
		process.exit(3)
	}
	writeFileSync(
		reportPath as string,
		JSON.stringify({
			instanceId: handle.instanceId,
			socketPath: handle.socketPath,
			pid: process.pid,
			syntheticWriteToken: syntheticWriteToken ?? null,
		}),
		"utf8",
	)
	const shutdown = (): void => {
		void handle.dispose().finally(() => process.exit(0))
	}
	process.on("SIGTERM", shutdown)
	process.on("SIGINT", shutdown)
}

void main()
