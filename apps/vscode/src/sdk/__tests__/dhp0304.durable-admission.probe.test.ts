/**
 * ACT-CLINEMM-DHP-03-04-DURABLE-ADMISSION-AND-SETTLEMENT-CONSERVATION-01 — W1
 *
 * PRE-CHANGE RED PROBE: does an AUTHORITATIVELY ACCEPTED background-job
 * occurrence (`BackgroundNotifyCoordinator.tryReserveObservationCapacity` →
 * `attachReservationToJob` → `registerMarker`) leave ANY durable admission
 * fact in the host-owned durable job lifecycle store's real persistence
 * boundary (the incumbent file-backed global state key
 * `clineDurableJobLifecycles`)?
 *
 * The probe drives ONLY the REAL production classes:
 *   - the REAL `BackgroundNotifyCoordinator` admission seam,
 *   - the REAL `DurableJobLifecycleStore` bound through
 *     `createDurableJobLifecycleStore` over the REAL `StateManager`
 *     file-backed global state,
 *   - the REAL `StateManager` (isolated temporary data dir).
 *
 * EXPECTED PRE-CHANGE RESULT: RED. The durable record is created ONLY at
 * the terminalization seam, so an accepted-but-unsettled occurrence has no
 * durable admission fact at all.
 */

import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { ClineEndpoint } from "@/config"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { createDurableJobLifecycleStore } from "../durable-job-lifecycle-store"

const DURABLE_KEY = "clineDurableJobLifecycles"

const SESSION = "session-dhp0304-probe"
const TASK = "task-dhp0304-probe"
const JOB_ID = "cmd_dhp0304_accepted_occurrence"

/**
 * The REAL production persistence adapter shape: the incumbent
 * file-backed global state, with the ACKNOWLEDGEMENT bound to
 * `flushPendingState()` — the mechanism's actual successful completion
 * boundary (the debounced `setGlobalState` alone is NOT an ack).
 */
function bindProductionStore() {
	return createDurableJobLifecycleStore({
		readPersisted: () => StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as never,
		writePersisted: (records) => {
			try {
				StateManager.get().setGlobalState(DURABLE_KEY as never, [...records] as never)
			} catch {
				return false
			}
			return StateManager.get()
				.flushPendingState()
				.then(() => true)
				.catch(() => false)
		},
	})
}

describe("ACT-CLINEMM-DHP-03-04 W1 — durable admission fact at the real accepted-occurrence seam", () => {
	let isolatedHomeDir: string
	const previousClineDir = process.env.CLINE_DIR
	const previousSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeAll(async () => {
		HostProvider.initialize(
			() => ({}) as never,
			() => ({}) as never,
			() => ({}) as never,
			{
				workspaceClient: {} as never,
				envClient: {
					getTelemetrySettings: async () => ({ isEnabled: false }),
					subscribeToTelemetrySettings: () => ({ unsubscribe: () => {} }),
					getEnvironmentDetails: async () => ({}),
					getHostVersion: async () => ({
						version: "test-host-version",
						clineVersion: "test-cline-version",
						platform: process.platform,
						clineType: "cline",
					}),
				} as never,
				windowClient: {} as never,
				diffClient: {} as never,
			} as never,
			() => {},
			async () => "",
			async () => "",
			"/tmp/mock-extension",
			"/tmp/mock-global-storage",
		)
		await ClineEndpoint.initialize("/tmp/mock-extension")
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "dhp0304-probe-"))
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		await StateManager.initialize(
			createStorageContext({
				clineDir: join(isolatedHomeDir, ".cline"),
				workspacePath: isolatedHomeDir,
			}),
		)
	})

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
	})

	afterEach(() => {
		if (previousSandbox === undefined) {
			delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		} else {
			process.env.CLINEMM_EXPERIMENTAL_SANDBOX = previousSandbox
		}
		if (previousClineDir === undefined) {
			delete process.env.CLINE_DIR
		} else {
			process.env.CLINE_DIR = previousClineDir
		}
	})

	it("RED PROBE: an accepted occurrence leaves NO durable admission fact in the incumbent persistence", async () => {
		const durable = bindProductionStore()
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
			now: () => Date.now(),
			durableJobLifecycle: durable,
		})

		// The REAL authoritative admission seam: reserve the observation
		// capacity, attach the permit to the launched occurrence, and
		// register the marker.
		const reservation = coordinator.tryReserveObservationCapacity({
			owner: { sessionId: SESSION, taskId: TASK },
		})
		expect(reservation.kind).toBe("reserved")
		if (reservation.kind !== "reserved") {
			return
		}
		const attach = coordinator.attachReservationToJob({
			permitId: reservation.permitId,
			jobId: JOB_ID,
			owner: { sessionId: SESSION, taskId: TASK },
		})
		expect(attach.kind).toBe("attached")
		const registered = coordinator.registerMarker({
			jobId: JOB_ID,
			sessionId: SESSION,
			taskId: TASK,
			permitId: reservation.permitId,
		})
		expect(registered.kind).toBe("registered")

		// The incumbent acceptance really happened (in memory).
		expect(coordinator.hasActiveNotify(JOB_ID)).toBe(true)

		// The durable commit boundary is driven to completion.
		await StateManager.get().flushPendingState()

		// THE CLAIM UNDER TEST: an AUTHORITATIVELY ACCEPTED occurrence
		// must leave a DURABLE ADMISSION FACT for its exact owning
		// identity (occurrence + owner session/task).
		const persisted = StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as unknown
		const records = Array.isArray(persisted) ? (persisted as any[]) : []
		const admissionRecord = records.find((r) => r?.recordKind === "admission" && r?.jobId === JOB_ID)

		// PRE-CHANGE: no record exists at all for an accepted but
		// unsettled occurrence — the store records ONLY at the
		// terminalization seam.
		expect(admissionRecord).toBeTruthy()
		expect(admissionRecord?.ownerSessionId).toBe(SESSION)
		expect(admissionRecord?.ownerTaskId).toBe(TASK)
		expect(admissionRecord?.jobId).toBe(JOB_ID)
		expect(admissionRecord?.admissionIdentity).toBe(reservation.permitId)
		expect(admissionRecord?.reexecutionAllowed).toBe(false)
	})
})
