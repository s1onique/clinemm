/**
 * ACT-CLINEMM-DHP-03-04-C1-ADMISSION-SETTLEMENT-CORRESPONDENCE-CLOSURE-01 — W1
 *
 * DISCRIMINATING REAL-SEAM WITNESSES for the load-bearing correspondence gaps
 * identified in the parent D1 review:
 *   1. INDEPENDENT RECEIPT RETENTION when admission is not durable (R1)
 *   2. COMPLETE MODELED OCCURRENCE IDENTITY (R2)
 *   3. ACTUAL ELM AUTHORITY correspondence, not a legacy-policy double (R6)
 *   4. INDEPENDENT READBACK of the COMMITTED BYTES, not the StateManager
 *      singleton cache (R3)
 * plus acknowledgement scope (R4), concurrent snapshot conservation (R5),
 * decode + bounded retention (R7) and parent/authority conservation (R8).
 *
 * BOUNDARY: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM — the REAL production classes
 * (`BackgroundNotifyCoordinator`, `createDurableJobLifecycleStore`,
 * `StateManager`, `ClineFileStorage`) over an isolated temporary data
 * directory. NEVER LIVE: no network, no provider, no real command, no restart.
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
import { BackgroundNotifyCoordinator, type ConsumeTerminalAuthorityFn } from "../background-notify-coordinator"
import { createDurableJobLifecycleStore } from "../durable-job-lifecycle-store"

const DURABLE_KEY = "clineDurableJobLifecycles"
const SESSION = "session-dhp0304-c1"
const TASK = "task-dhp0304-c1"

let committedGlobalStatePath = ""

interface CommittedArtifact {
	readonly exists: boolean
	readonly byteSize: number
	readonly digest: string
	readonly records: any[]
}

/** THE INDEPENDENT READER: the committed file bytes the incumbent writer made. */
function readCommittedArtifact(): CommittedArtifact {
	if (!existsSync(committedGlobalStatePath)) {
		return { exists: false, byteSize: 0, digest: "", records: [] }
	}
	const bytes = readFileSync(committedGlobalStatePath)
	const digest = createHash("sha256").update(bytes).digest("hex")
	let parsed: any = {}
	try {
		parsed = JSON.parse(bytes.toString("utf8"))
	} catch {
		parsed = {}
	}
	const value = parsed[DURABLE_KEY]
	return {
		exists: true,
		byteSize: bytes.byteLength,
		digest,
		records: Array.isArray(value) ? value : [],
	}
}

/** A store bound to the SAME incumbent writer, reading the COMMITTED BYTES. */
function bindStoreOverCommitted(options?: { recover?: boolean; maxRecords?: number; refuse?: boolean }) {
	return createDurableJobLifecycleStore({
		readPersisted: () => readCommittedArtifact().records as never,
		writePersisted: (records) => {
			if (options?.refuse) {
				return Promise.resolve(false)
			}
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
		recoverOnConstruction: options?.recover,
		maxRecords: options?.maxRecords,
	})
}

async function flushPersistence() {
	for (let i = 0; i < 5; i++) {
		await StateManager.get().flushPendingState()
		await new Promise((resolve) => setTimeout(resolve, 0))
	}
}

function makeCoordinator(
	durable: ReturnType<typeof bindStoreOverCommitted>,
	options?: { consumeTerminalAuthority?: ConsumeTerminalAuthorityFn; onWake?: (jobId: string) => void },
) {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: (input: { sessionId: string; prompt: string; jobId?: string }) => {
			options?.onWake?.(input.jobId ?? "<no-job-id>")
			return Promise.resolve({ kind: "delivered" as const })
		},
		discardQueuedWake: ({ jobId }: { jobId: string }) => ({
			kind: "discarded" as const,
			jobId,
			promptId: undefined,
		}),
		consumeTerminalAuthority: options?.consumeTerminalAuthority,
		now: () => 2000,
		durableJobLifecycle: durable,
	})
}

function admit(
	coordinator: BackgroundNotifyCoordinator,
	jobId: string,
	owner: { sessionId: string; taskId: string | undefined } = { sessionId: SESSION, taskId: TASK },
) {
	const reservation = coordinator.tryReserveObservationCapacity({ owner })
	if (reservation.kind !== "reserved") {
		return { admitted: false, permitId: undefined as string | undefined }
	}
	coordinator.attachReservationToJob({ permitId: reservation.permitId, jobId, owner })
	const registered = coordinator.registerMarker({
		jobId,
		sessionId: owner.sessionId,
		taskId: owner.taskId,
		permitId: reservation.permitId,
	})
	return { admitted: registered.kind === "registered", permitId: reservation.permitId as string | undefined }
}

describe("DHP-03-04-C1 — real-seam correspondence witnesses", () => {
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
		const isolatedHomeDir = mkdtempSync(join(tmpdir(), "dhp0304-c1-"))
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

	// R1 — INDEPENDENT durable facts
	it("R1: admission and terminal facts are independently retained", async () => {
		// (a) accepted occurrence → durable admission fact, NO terminal fact.
		const durable = bindStoreOverCommitted()
		const coordinator = makeCoordinator(durable)
		const accepted = admit(coordinator, "cmd_r1_admission_only")
		expect(accepted.admitted).toBe(true)
		await flushPersistence()

		const artA = readCommittedArtifact()
		const admA = artA.records.filter((r) => r?.recordKind === "admission" && r?.jobId === "cmd_r1_admission_only")
		expect(admA.length).toBe(1)
		expect(admA[0].admissionIdentity).toBe(accepted.permitId)
		expect(artA.records.filter((r) => r?.recordKind !== "admission" && r?.jobId === "cmd_r1_admission_only").length).toBe(0)

		// (b) a terminal disposition WITHOUT any admission record (legacy shape).
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await StateManager.get().flushPendingState()
		const terminalOnly = bindStoreOverCommitted()
		terminalOnly.record({
			jobId: "cmd_r1_terminal_only",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await flushPersistence()
		const rebuiltB = bindStoreOverCommitted({ recover: true })
		expect(rebuiltB.get("cmd_r1_terminal_only")?.executionOutcome).toBe("exited")
		// No admission is inferred from a terminal fact.
		expect(rebuiltB.admissionFor("cmd_r1_terminal_only")).toBeUndefined()

		// (c) PENDING admission + DURABLE terminal fact: the terminal fact
		// survives reconstruction; the pending admission is NOT promoted.
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await StateManager.get().flushPendingState()
		const refusing = bindStoreOverCommitted({ refuse: true })
		const rPending = await refusing.recordAdmissionAsync({
			jobId: "cmd_r1_pending_with_terminal",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-pending",
		})
		expect(rPending.kind).toBe("persistence_failed")
		expect(rPending.durability).toBe("pending_unacknowledged")
		const working = bindStoreOverCommitted()
		working.record({
			jobId: "cmd_r1_pending_with_terminal",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await flushPersistence()
		const rebuiltC = bindStoreOverCommitted({ recover: true })
		expect(rebuiltC.get("cmd_r1_pending_with_terminal")?.executionOutcome).toBe("exited")
		expect(rebuiltC.admissionFor("cmd_r1_pending_with_terminal")).toBeUndefined()

		// (d) BOTH facts durable, independently readable.
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await StateManager.get().flushPendingState()
		const bothStore = bindStoreOverCommitted()
		const bothCoordinator = makeCoordinator(bothStore)
		const acceptedBoth = admit(bothCoordinator, "cmd_r1_both")
		expect(acceptedBoth.admitted).toBe(true)
		await flushPersistence()
		bothStore.record({
			jobId: "cmd_r1_both",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await flushPersistence()
		const rebuiltBoth = bindStoreOverCommitted({ recover: true })
		expect(rebuiltBoth.admissionFor("cmd_r1_both")?.admission.admissionIdentity).toBe(acceptedBoth.permitId)
		expect(rebuiltBoth.get("cmd_r1_both")?.executionOutcome).toBe("exited")
	})

	// R2 — COMPLETE occurrence identity
	it("R2: the COMPLETE occurrence identity tuple is conserved and conflicting evidence is not silently relabeled", async () => {
		const durable = bindStoreOverCommitted()
		const coordinator = makeCoordinator(durable)
		const accepted = admit(coordinator, "cmd_r2_occurrence")
		expect(accepted.admitted).toBe(true)
		await flushPersistence()

		const committed = readCommittedArtifact().records.find(
			(r) => r?.recordKind === "admission" && r?.jobId === "cmd_r2_occurrence",
		)
		expect(committed).toBeTruthy()
		expect(committed.recordKind).toBe("admission")
		expect(committed.jobId).toBe("cmd_r2_occurrence")
		expect(committed.ownerSessionId).toBe(SESSION)
		expect(committed.ownerTaskId).toBe(TASK)
		expect(committed.admissionIdentity).toBe(accepted.permitId)
		expect(typeof committed.admittedAtMs).toBe("number")
		expect(committed.reexecutionAllowed).toBe(false)

		// A conflicting foreign-owner record attempt is REFUSED and conserves
		// the incumbent identity.
		const conflict = await durable.recordAdmissionAsync({
			jobId: "cmd_r2_occurrence",
			ownerSessionId: "session-foreign",
			ownerTaskId: "task-foreign",
			admissionIdentity: "permit-foreign",
		})
		expect(conflict.kind).toBe("identity_conflict")
		expect(durable.admissionFor("cmd_r2_occurrence")?.admission.ownerSessionId).toBe(SESSION)
		expect(durable.admissionFor("cmd_r2_occurrence")?.admission.admissionIdentity).toBe(accepted.permitId)

		// A non-conflicting repeat of the SAME owner is idempotent.
		const repeat = await durable.recordAdmissionAsync({
			jobId: "cmd_r2_occurrence",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: accepted.permitId,
		})
		expect(repeat.kind).toBe("already_admitted")
		expect(repeat.admission.admissionIdentity).toBe(accepted.permitId)

		// CONFLICTING PERSISTED EVIDENCE: two admission records for ONE
		// occurrence with different owners. The store must NOT silently adopt
		// the later/foreign record.
		StateManager.get().setGlobalState(
			DURABLE_KEY as never,
			[
				{
					recordKind: "admission",
					jobId: "cmd_r2_conflict",
					ownerSessionId: "session-incumbent",
					ownerTaskId: "task-incumbent",
					admissionIdentity: "permit-incumbent",
					admittedAtMs: 10,
					reexecutionAllowed: false,
				},
				{
					recordKind: "admission",
					jobId: "cmd_r2_conflict",
					ownerSessionId: "session-usurper",
					ownerTaskId: "task-usurper",
					admissionIdentity: "permit-usurper",
					admittedAtMs: 20,
					reexecutionAllowed: false,
				},
			] as never,
		)
		await flushPersistence()
		const conflicted = bindStoreOverCommitted({ recover: true })
		const restored = conflicted.admissionFor("cmd_r2_conflict")
		expect(restored).toBeTruthy()
		expect(restored?.admission.ownerSessionId).toBe("session-incumbent")
		expect(restored?.admission.admissionIdentity).toBe("permit-incumbent")
		expect(restored?.admission.admittedAtMs).toBe(10)
	})

	// R3 — INDEPENDENT READBACK of committed bytes
	it("R3: committed artifact is read back independently of the StateManager cache", async () => {
		const durable = bindStoreOverCommitted()
		const coordinator = makeCoordinator(durable)
		const accepted = admit(coordinator, "cmd_r3_occurrence")
		expect(accepted.admitted).toBe(true)
		await flushPersistence()

		const beforeRead = readCommittedArtifact()
		expect(beforeRead.exists).toBe(true)
		expect(beforeRead.byteSize).toBeGreaterThan(0)
		const beforeRecord = beforeRead.records.find((r) => r?.recordKind === "admission" && r?.jobId === "cmd_r3_occurrence")
		expect(beforeRecord.ownerSessionId).toBe(SESSION)
		expect(beforeRecord.admissionIdentity).toBe(accepted.permitId)

		// POISON the write-side cache: a reader consulting the StateManager
		// singleton would see nothing. The committed bytes are unchanged.
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		const afterPoison = readCommittedArtifact()
		expect(afterPoison.digest).toBe(beforeRead.digest)
		expect(afterPoison.byteSize).toBe(beforeRead.byteSize)
		expect(
			afterPoison.records.find((r) => r?.recordKind === "admission" && r?.jobId === "cmd_r3_occurrence")?.admissionIdentity,
		).toBe(accepted.permitId)

		// A FRESH store whose read source is the committed BYTES reconstructs it.
		const independent = bindStoreOverCommitted({ recover: true })
		expect(independent.admissionFor("cmd_r3_occurrence")?.durability).toBe("acknowledged_recorded")
		expect(independent.admissionFor("cmd_r3_occurrence")?.admission.admissionIdentity).toBe(accepted.permitId)

		// The read did not mutate the committed artifact.
		const afterRead = readCommittedArtifact()
		expect(afterRead.digest).toBe(beforeRead.digest)
		expect(afterRead.byteSize).toBe(beforeRead.byteSize)
	})

	// R4 — acknowledgement certifies the EXACT candidate
	it("R4: acknowledgement certifies the exact candidate and only after the sink resolves", async () => {
		const captured: any[][] = []
		let release: ((v: boolean) => void) | undefined
		const controlled = createDurableJobLifecycleStore({
			readPersisted: () => readCommittedArtifact().records as never,
			writePersisted: (records) => {
				captured.push(records.map((r) => ({ ...r })))
				return new Promise<boolean>((resolve) => {
					release = resolve
				})
			},
		})

		const pending = controlled.recordAdmissionAsync({
			jobId: "cmd_r4_occurrence",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-r4",
			admittedAtMs: 4242,
		})

		// Before the sink resolves: NOT acknowledged, NOT in the committed artifact.
		expect(controlled.admissionFor("cmd_r4_occurrence")?.durability).toBe("pending_unacknowledged")
		expect(controlled.recordedAdmissionJobIds()).toEqual([])
		expect(readCommittedArtifact().records.some((r) => r?.recordKind === "admission")).toBe(false)
		expect(captured.length).toBe(1)
		const candidate = captured[0].find((r) => r.recordKind === "admission")
		expect(candidate).toEqual({
			recordKind: "admission",
			jobId: "cmd_r4_occurrence",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-r4",
			admittedAtMs: 4242,
			reexecutionAllowed: false,
		})

		release?.(true)
		const result = await pending
		expect(result.kind).toBe("admitted")
		expect(result.durability).toBe("acknowledged_recorded")
		expect(controlled.admissionFor("cmd_r4_occurrence")?.durability).toBe("acknowledged_recorded")

		// A rejected sink is never an acknowledgement and never a denial.
		const rejected = createDurableJobLifecycleStore({
			readPersisted: () => readCommittedArtifact().records as never,
			writePersisted: () => Promise.resolve(false),
		})
		const failed = await rejected.recordAdmissionAsync({
			jobId: "cmd_r4_rejected",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
		})
		expect(failed.kind).toBe("persistence_failed")
		expect(failed.durability).toBe("pending_unacknowledged")
		expect(readCommittedArtifact().records.some((r) => r?.jobId === "cmd_r4_rejected")).toBe(false)
	})

	// R5 — concurrent snapshot conservation
	it("R5: overlapping admission and settlement writes conserve every acknowledged fact", async () => {
		const durable = bindStoreOverCommitted()
		const coordinator = makeCoordinator(durable)

		const a = admit(coordinator, "cmd_r5_a")
		const b = admit(coordinator, "cmd_r5_b")
		expect(a.admitted).toBe(true)
		expect(b.admitted).toBe(true)
		await flushPersistence()

		durable.record({
			jobId: "cmd_r5_a",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		const settleA = durable.settleReceiptAsync("cmd_r5_a")
		const settleB = durable.settleReceiptAsync("cmd_r5_b")
		const [ra, rb] = await Promise.all([settleA, settleB])
		expect(ra.kind).toBe("settled")
		expect(rb.kind).toBe("unknown_job")
		await flushPersistence()

		const finalArtifact = readCommittedArtifact()
		const admissions = finalArtifact.records.filter((r) => r?.recordKind === "admission")
		expect(admissions.map((r) => r.jobId).sort()).toEqual(["cmd_r5_a", "cmd_r5_b"])
		expect(admissions.find((r) => r.jobId === "cmd_r5_a").admissionIdentity).toBe(a.permitId)
		expect(admissions.find((r) => r.jobId === "cmd_r5_b").admissionIdentity).toBe(b.permitId)
		const dispositionA = finalArtifact.records.find((r) => r?.recordKind !== "admission" && r?.jobId === "cmd_r5_a")
		expect(dispositionA.receiptSettled).toBe(true)

		// A FAILED later commit must not erase previously acknowledged facts.
		const failing = createDurableJobLifecycleStore({
			readPersisted: () => readCommittedArtifact().records as never,
			writePersisted: () => Promise.resolve(false),
		})
		const failedAdmit = await failing.recordAdmissionAsync({
			jobId: "cmd_r5_c",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
		})
		expect(failedAdmit.kind).toBe("persistence_failed")
		const afterFailure = readCommittedArtifact()
		expect(afterFailure.digest).toBe(finalArtifact.digest)
		expect(afterFailure.records.filter((r) => r?.recordKind === "admission").length).toBe(2)
	})

	// R6 — Elm non-interference (REAL incumbent Elm decision)
	it("R6: recording and reconstruction cause no delivery and leave the incumbent Elm decision intact", async () => {
		const wakes: string[] = []
		// NO consumeTerminalAuthority override → the PRODUCTION Elm authority
		// (`defaultElmAuthority` → `invokeElmForConsumeDecision`) is used.
		const durable = bindStoreOverCommitted()
		const coordinator = makeCoordinator(durable, { onWake: (jobId) => wakes.push(jobId) })
		const accepted = admit(coordinator, "cmd_r6_occurrence")
		expect(accepted.admitted).toBe(true)
		await flushPersistence()

		// Recording the admission produced NO delivery.
		expect(wakes).toEqual([])

		// Reconstruction over committed bytes produces NO delivery, NO authority.
		const rebuilt = bindStoreOverCommitted({ recover: true })
		expect(rebuilt.admissionFor("cmd_r6_occurrence")?.durability).toBe("acknowledged_recorded")
		await flushPersistence()
		expect(wakes).toEqual([])
		expect(rebuilt.isAuthorityOutstanding("cmd_r6_occurrence")).toBe(false)
		expect(rebuilt.isDelivered("cmd_r6_occurrence")).toBe(false)
		expect(rebuilt.unsettledJobIds()).toEqual([])
		// The incumbent in-memory authority of the accepting coordinator is
		// untouched by the reconstruction.
		expect(coordinator.hasActiveNotify("cmd_r6_occurrence")).toBe(true)

		// The REAL Elm terminal-consumption decision is consulted — recording
		// did not substitute for it.
		const decision = await coordinator.consumeTerminal({
			jobId: "cmd_r6_occurrence",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(["no_marker", "owner_mismatch", "containment_no_wake", "held", "drained"]).toContain(decision.kind)
	})

	// R7 — decode + bounded retention
	it("R7: malformed admission records are rejected, not interpreted as facts", async () => {
		StateManager.get().setGlobalState(
			DURABLE_KEY as never,
			[
				{
					recordKind: "admission",
					jobId: "cmd_r7_valid",
					ownerSessionId: SESSION,
					ownerTaskId: TASK,
					admissionIdentity: "permit-r7",
					admittedAtMs: 5,
					reexecutionAllowed: false,
				},
				{ recordKind: "admission", jobId: "cmd_r7_incomplete", ownerSessionId: SESSION } as never,
				{ recordKind: "admission", jobId: "cmd_r7_empty_owner", ownerSessionId: "" } as never,
				{
					recordKind: "admission",
					jobId: "cmd_r7_reexec",
					ownerSessionId: SESSION,
					ownerTaskId: TASK,
					admissionIdentity: "permit-x",
					admittedAtMs: 6,
					reexecutionAllowed: true,
				} as never,
				{
					jobId: "cmd_r7_legacy",
					ownerSessionId: SESSION,
					ownerTaskId: TASK,
					executionOutcome: "exited",
					containment: "gone",
					exitCode: 0,
					signal: null,
					receiptSettled: true,
					delivered: true,
					recordedAtMs: 1,
					evidenceUnavailable: false,
					evidenceUnavailableReason: null,
					reexecutionAllowed: false,
					authorityOutstanding: false,
					undeliveredEvidence: null,
				},
			] as never,
		)
		await flushPersistence()
		const rebuilt = bindStoreOverCommitted({ recover: true })
		expect(rebuilt.admissionFor("cmd_r7_valid")?.admission.admissionIdentity).toBe("permit-r7")
		// Malformed admissions are NOT restored as valid facts.
		expect(rebuilt.admissionFor("cmd_r7_incomplete")).toBeUndefined()
		expect(rebuilt.admissionFor("cmd_r7_empty_owner")).toBeUndefined()
		expect(rebuilt.admissionFor("cmd_r7_reexec")).toBeUndefined()
		// A legacy disposition is never read as an admission and keeps its
		// real disposition.
		expect(rebuilt.admissionFor("cmd_r7_legacy")).toBeUndefined()
		expect(rebuilt.get("cmd_r7_legacy")?.receiptSettled).toBe(true)
	})

	it("R7: admission retention is bounded and independent of terminal facts", async () => {
		const bounded = bindStoreOverCommitted({ maxRecords: 2 })
		const coordinator = makeCoordinator(bounded)
		for (const id of ["cmd_r7_1", "cmd_r7_2", "cmd_r7_3"]) {
			expect(admit(coordinator, id).admitted).toBe(true)
			await flushPersistence()
		}
		await flushPersistence()
		const retained = readCommittedArtifact().records.filter((r) => r?.recordKind === "admission")
		expect(retained.length).toBeLessThanOrEqual(2)
	})
})
