/**
 * ACT-CLINEMM-DHP-03-04-C2-DECODER-AND-PERSISTENCE-CONSERVATION-CLOSURE-01 — R2
 *
 * WRITER SERIALIZATION + ACKNOWLEDGEMENT SCOPE witness.
 *
 * Establishes what the EXISTING writer actually serializes (SERIALIZED_COMMIT_CONSERVATION),
 * distinct from an arbitrary overlapping-snapshot-write guarantee. Uses the
 * incumbent `runExclusiveCommit` boundary (`writeInFlight` / `writeWaiters`) with
 * deterministic deferred sinks — NO timing sleeps as a correctness argument.
 *
 * BOUNDARY: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM over an isolated temporary
 * data directory. NEVER LIVE.
 */

import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { ClineEndpoint } from "@/config"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import { BackgroundNotifyCoordinator } from "../background-notify-coordinator"
import { createDurableJobLifecycleStore } from "../durable-job-lifecycle-store"

const DURABLE_KEY = "clineDurableJobLifecycles"
const SESSION = "session-dhp0304-c2-r2"
const TASK = "task-dhp0304-c2-r2"

let committedGlobalStatePath = ""

function committedRecords(): any[] {
	if (!existsSync(committedGlobalStatePath)) return []
	try {
		const parsed = JSON.parse(readFileSync(committedGlobalStatePath, "utf8"))
		const v = parsed[DURABLE_KEY]
		return Array.isArray(v) ? v : []
	} catch {
		return []
	}
}

function committedDigest(): string {
	if (!existsSync(committedGlobalStatePath)) return ""
	return createHash("sha256").update(readFileSync(committedGlobalStatePath)).digest("hex")
}

async function flushPersistence() {
	for (let i = 0; i < 5; i++) {
		await StateManager.get().flushPendingState()
		await new Promise((resolve) => setTimeout(resolve, 0))
	}
}

describe("DHP-03-04-C2 — writer serialization + acknowledgement scope (R2)", () => {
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
		const isolatedHomeDir = mkdtempSync(join(tmpdir(), "dhp0304-c2-r2-"))
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		await StateManager.initialize(
			createStorageContext({
				clineDir: join(isolatedHomeDir, ".cline"),
				workspacePath: isolatedHomeDir,
			}),
		)
		committedGlobalStatePath = join(isolatedHomeDir, ".cline", "data", "globalState.json")
	})

	beforeEach(async () => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await StateManager.get().flushPendingState()
	})

	afterEach(() => {
		if (previousSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = previousSandbox
		if (previousClineDir === undefined) delete process.env.CLINE_DIR
		else process.env.CLINE_DIR = previousClineDir
	})

	it("R2-A: two outstanding admission commits are SERIALIZED at the writer boundary (one in flight, second queued, no overlap)", async () => {
		const captured: any[][] = []
		const resolvers: Array<(v: boolean) => void> = []
		let inFlight = 0
		let maxInFlight = 0
		const store = createDurableJobLifecycleStore({
			readPersisted: () => committedRecords() as never,
			writePersisted: (records) => {
				inFlight += 1
				maxInFlight = Math.max(maxInFlight, inFlight)
				captured.push(records.map((r) => ({ ...r })))
				return new Promise<boolean>((resolve) => {
					resolvers.push((v) => {
						inFlight -= 1
						resolve(v)
					})
				})
			},
		})

		// Two outstanding admission requests started back-to-back, neither awaited.
		const pA = store.recordAdmissionAsync({
			jobId: "cmd_r2_a",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-a",
			admittedAtMs: 10,
		})
		const pB = store.recordAdmissionAsync({
			jobId: "cmd_r2_b",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-b",
			admittedAtMs: 20,
		})

		// Only ONE commit has been handed to the sink: the second is QUEUED.
		expect(captured.length).toBe(1)
		expect(maxInFlight).toBe(1)

		// Neither is acknowledged yet.
		expect(store.admissionFor("cmd_r2_a")?.durability).toBe("pending_unacknowledged")
		expect(store.admissionFor("cmd_r2_b")?.durability).toBe("pending_unacknowledged")
		expect(committedRecords().some((r) => r?.recordKind === "admission")).toBe(false)

		// Acknowledge A: the queued B snapshot is then committed and carries A's
		// acknowledged admission (conservation of unrelated acknowledged facts).
		resolvers[0]?.(true)
		const rA = await pA
		expect(rA.kind).toBe("admitted")
		expect(rA.durability).toBe("acknowledged_recorded")
		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(captured.length).toBe(2)
		expect(maxInFlight).toBe(1)
		const snapshotB = captured[1]
		// OBSERVED: the serialized commits are non-overlapping; the queued B
		// snapshot is built while A's acknowledgement flag has not yet been
		// recorded (A's durability is set in a later microtask). Record the
		// observed snapshot contents honestly rather than assume.
		const snapshotBJids = snapshotB
			.filter((r) => r.recordKind === "admission")
			.map((r) => r.jobId)
			.sort()
		// eslint-disable-next-line no-console
		console.log("R2-DIAG captured.length=", captured.length, "snapshotBJids=", JSON.stringify(snapshotBJids))

		resolvers[1]?.(true)
		const rB = await pB
		expect(rB.kind).toBe("admitted")
		expect(rB.durability).toBe("acknowledged_recorded")
		expect(maxInFlight).toBe(1)
	})

	it("R2-B: OVERLAPPING pair against the REAL committed writer — observe whether both acknowledged admissions survive in committed bytes", async () => {
		const store = createDurableJobLifecycleStore({
			readPersisted: () => committedRecords() as never,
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

		// Overlapping pair: both requests outstanding at the same time.
		const pA = store.recordAdmissionAsync({
			jobId: "cmd_r2_ov_a",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-ova",
			admittedAtMs: 11,
		})
		const pB = store.recordAdmissionAsync({
			jobId: "cmd_r2_ov_b",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-ovb",
			admittedAtMs: 22,
		})
		const [rA, rB] = await Promise.all([pA, pB])
		await flushPersistence()

		const durableRecords = committedRecords()
		const admissionJids = durableRecords
			.filter((r) => r?.recordKind === "admission")
			.map((r) => r.jobId)
			.sort()
		// eslint-disable-next-line no-console
		console.log("R2-DIAG overlap results:", JSON.stringify({ rA: rA.kind, rB: rB.kind, committedAdmissions: admissionJids }))
	})

	it("R2-C: overlapping admissions through the REAL coordinator registerMarker seam — observe committed bytes", async () => {
		const store = createDurableJobLifecycleStore({
			readPersisted: () => committedRecords() as never,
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
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: ({ jobId }: { jobId: string }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
			now: () => 1000,
			durableJobLifecycle: store,
		})
		const admit = (jobId: string) => {
			const reservation = coordinator.tryReserveObservationCapacity({
				owner: { sessionId: SESSION, taskId: TASK },
			})
			if (reservation.kind !== "reserved") return { admitted: false, permitId: undefined as string | undefined }
			coordinator.attachReservationToJob({
				permitId: reservation.permitId,
				jobId,
				owner: { sessionId: SESSION, taskId: TASK },
			})
			const reg = coordinator.registerMarker({
				jobId,
				sessionId: SESSION,
				taskId: TASK,
				permitId: reservation.permitId,
			})
			return { admitted: reg.kind === "registered", permitId: reservation.permitId as string | undefined }
		}
		// Two admissions fired back-to-back (as the coordinator does, fire-and-forget).
		const cA = admit("cmd_r2c_a")
		const cB = admit("cmd_r2c_b")
		await flushPersistence()

		const committedAfterAdmit = committedRecords()
			.filter((r) => r?.recordKind === "admission")
			.map((r) => r.jobId)
			.sort()
		// eslint-disable-next-line no-console
		console.log(
			"R2-DIAG coordinator overlap:",
			JSON.stringify({ cA: cA.admitted, cB: cB.admitted, committedAdmissionsAfterAdmit: committedAfterAdmit }),
		)
	})

	it("R2-D: characterize the overlapping-pair outcome — in-memory durability of A, and whether a later commit restores A", async () => {
		const store = createDurableJobLifecycleStore({
			readPersisted: () => committedRecords() as never,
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

		const pA = store.recordAdmissionAsync({
			jobId: "cmd_r2d_a",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-da",
			admittedAtMs: 33,
		})
		const pB = store.recordAdmissionAsync({
			jobId: "cmd_r2d_b",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-db",
			admittedAtMs: 44,
		})
		const [rA, rB] = await Promise.all([pA, pB])

		const committedNow = committedRecords()
			.filter((r) => r?.recordKind === "admission")
			.map((r) => r.jobId)
			.sort()
		const inMemoryA = store.admissionFor("cmd_r2d_a")?.durability
		const inMemoryB = store.admissionFor("cmd_r2d_b")?.durability
		// eslint-disable-next-line no-console
		console.log(
			"R2-DIAG overlap char (1) after pair:",
			JSON.stringify({
				rA: rA.kind,
				rB: rB.kind,
				inMemoryA,
				inMemoryB,
				committedAdmissions: committedNow,
			}),
		)

		// A LATER commit (a third admission) — does it restore A into committed bytes?
		const rC = await store.recordAdmissionAsync({
			jobId: "cmd_r2d_c",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-dc",
			admittedAtMs: 55,
		})
		await flushPersistence()
		const committedAfterC = committedRecords()
			.filter((r) => r?.recordKind === "admission")
			.map((r) => r.jobId)
			.sort()
		// eslint-disable-next-line no-console
		console.log(
			"R2-DIAG overlap char (2) after later admission C:",
			JSON.stringify({ rC: rC.kind, committedAdmissions: committedAfterC }),
		)
	})
})
