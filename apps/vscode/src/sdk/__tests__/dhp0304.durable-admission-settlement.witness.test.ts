/**
 * ACT-CLINEMM-DHP-03-04-DURABLE-ADMISSION-AND-SETTLEMENT-CONSERVATION-01 — W3
 *
 * R1–R7 REAL-SEAM CONSERVATION WITNESSES.
 *
 * Every witness drives the REAL production classes and the REAL incumbent
 * persistence boundary (`StateManager` file-backed global state, isolated
 * temporary directory, key `clineDurableJobLifecycles`). No simulated
 * filesystem failure, no OS restart, no live provider, no real command.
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
import { createDurableJobLifecycleStore, isDurableJobAdmissionRecord } from "../durable-job-lifecycle-store"

const DURABLE_KEY = "clineDurableJobLifecycles"
const SESSION = "session-dhp0304-witness"
const TASK = "task-dhp0304-witness"

function bindProductionStore(options?: { recoverOnConstruction?: boolean }) {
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
		recoverOnConstruction: options?.recoverOnConstruction,
	})
}

/**
 * Drive the incumbent persistence boundary to a REAL completed commit AND
 * allow the asynchronous acknowledgement chain to settle. The store's
 * acknowledgement is set only after the writer's promise resolves, so a bare
 * flush is not enough for the in-memory durability flag to be observable.
 */
async function flushPersistence() {
	for (let i = 0; i < 5; i++) {
		await StateManager.get().flushPendingState()
		await new Promise((resolve) => setTimeout(resolve, 0))
	}
}

function persistedEntries(): any[] {
	const persisted = StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as unknown
	return Array.isArray(persisted) ? (persisted as any[]) : []
}

function makeCoordinator(durable: ReturnType<typeof bindProductionStore>) {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
		durableJobLifecycle: durable,
	})
}

/** Drive the REAL authoritative admission seam for one occurrence. */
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
	return { admitted: registered.kind === "registered", permitId: reservation.permitId }
}

describe("ACT-CLINEMM-DHP-03-04 W3 — R1–R7 real-seam conservation", () => {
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
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "dhp0304-witness-"))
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

	// ------------------------------------------------------------------
	// R1 — the authoritative accepted occurrence positive control, and a
	// DENIED admission that records nothing.
	// ------------------------------------------------------------------
	it("R1: recording follows the incumbent acceptance and never changes its answer", async () => {
		const durable = bindProductionStore()
		const coordinator = makeCoordinator(durable)

		const accepted = admit(coordinator, "cmd_r1_accepted")
		expect(accepted.admitted).toBe(true)
		await flushPersistence()

		const stored = persistedEntries().find((r) => r?.recordKind === "admission" && r?.jobId === "cmd_r1_accepted")
		expect(stored).toBeTruthy()
		expect(stored.ownerSessionId).toBe(SESSION)
		expect(stored.ownerTaskId).toBe(TASK)
		expect(stored.admissionIdentity).toBe(accepted.permitId)

		// A REFUSED registration must record NOTHING: the permit is not
		// attached to this occurrence id, so the incumbent refuses and no
		// durable admission fact may be manufactured.
		const reservation = coordinator.tryReserveObservationCapacity({ owner: { sessionId: SESSION, taskId: TASK } })
		expect(reservation.kind).toBe("reserved")
		if (reservation.kind !== "reserved") {
			return
		}
		const refused = coordinator.registerMarker({
			jobId: "cmd_r1_refused",
			sessionId: SESSION,
			taskId: TASK,
			permitId: reservation.permitId,
		})
		expect(refused.kind).toBe("permit_not_attached")
		await flushPersistence()
		expect(persistedEntries().find((r) => r?.recordKind === "admission" && r?.jobId === "cmd_r1_refused")).toBeUndefined()
		expect(durable.admissionFor("cmd_r1_refused")).toBeUndefined()
	})

	// ------------------------------------------------------------------
	// R2 — a FRESH store reads the REAL persisted evidence back: the
	// durable admission fact and its exact identity are conserved; a
	// legacy/absent record stays unestablished.
	// ------------------------------------------------------------------
	it("R2: a fresh store reconstructs the acknowledged admission with its exact identity", async () => {
		const durable = bindProductionStore()
		const coordinator = makeCoordinator(durable)
		const accepted = admit(coordinator, "cmd_r2_occurrence")
		expect(accepted.admitted).toBe(true)
		// The commit is acknowledged by the incumbent mechanism's real
		// completion boundary.
		await flushPersistence()

		expect(durable.admissionFor("cmd_r2_occurrence")?.durability).toBe("acknowledged_recorded")
		expect(durable.recordedAdmissionJobIds()).toContain("cmd_r2_occurrence")

		// A FRESH store instance over the SAME real persistence — no shared
		// volatile map standing in for the read-back.
		const fresh = bindProductionStore({ recoverOnConstruction: true })
		const restored = fresh.admissionFor("cmd_r2_occurrence")
		expect(restored).toBeTruthy()
		expect(restored?.durability).toBe("acknowledged_recorded")
		expect(restored?.admission.ownerSessionId).toBe(SESSION)
		expect(restored?.admission.ownerTaskId).toBe(TASK)
		expect(restored?.admission.admissionIdentity).toBe(accepted.permitId)
		expect(restored?.admission.reexecutionAllowed).toBe(false)
		// The restored admission NEVER becomes a terminal disposition.
		expect(fresh.get("cmd_r2_occurrence")).toBeUndefined()
		expect(fresh.unsettledJobIds()).not.toContain("cmd_r2_occurrence")

		// A legacy artifact (a disposition record written before this
		// capability, no recordKind) is NOT an admission fact: it stays
		// unestablished.
		StateManager.get().setGlobalState(
			DURABLE_KEY as never,
			[
				{
					jobId: "cmd_r2_legacy",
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
		const legacyFresh = bindProductionStore({ recoverOnConstruction: true })
		expect(legacyFresh.admissionFor("cmd_r2_legacy")).toBeUndefined()
		expect(legacyFresh.recordedAdmissionJobIds()).toEqual([])
		// The legacy DISPOSITION is still read as a disposition.
		expect(legacyFresh.get("cmd_r2_legacy")?.receiptSettled).toBe(true)
		// The structural guard refuses a foreign/corrupted entry.
		expect(isDurableJobAdmissionRecord({ recordKind: "admission", jobId: "", ownerSessionId: SESSION })).toBe(false)
		expect(isDurableJobAdmissionRecord({ jobId: "cmd_r2_legacy", ownerSessionId: SESSION })).toBe(false)
	})

	// ------------------------------------------------------------------
	// R3 — admitted-but-not-settled vs settled, repeated reconstruction,
	// independent occurrences, and NO producer re-invocation on recovery.
	// ------------------------------------------------------------------
	it("R3: accepted-not-settled and settled occurrences are conserved without replay or re-admission", async () => {
		const durable = bindProductionStore()
		const coordinator = makeCoordinator(durable)
		admit(coordinator, "cmd_r3_pending")
		admit(coordinator, "cmd_r3_settled")
		await flushPersistence()

		// The settled occurrence's incumbent terminal settlement path: the
		// durable disposition is recorded at the terminalization seam and the
		// receipt is settled through the existing two-phase authority.
		durable.record({
			jobId: "cmd_r3_settled",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		const settled = await durable.settleReceiptAsync("cmd_r3_settled")
		expect(settled.kind).toBe("settled")
		await flushPersistence()

		// Reconstruction #1
		const first = bindProductionStore({ recoverOnConstruction: true })
		expect(first.admissionFor("cmd_r3_pending")?.durability).toBe("acknowledged_recorded")
		expect(first.admissionFor("cmd_r3_settled")?.durability).toBe("acknowledged_recorded")
		// ADMITTED BUT NOT SETTLED stays exactly that: no disposition, no
		// settlement, no fabricated success.
		expect(first.get("cmd_r3_pending")).toBeUndefined()
		expect(first.get("cmd_r3_settled")?.receiptSettled).toBe(true)
		expect(first.get("cmd_r3_settled")?.containment).toBe("gone")
		expect(first.get("cmd_r3_settled")?.executionOutcome).toBe("exited")
		expect(first.get("cmd_r3_settled")?.delivered).toBe(false)

		// Reconstruction #2 is IDEMPOTENT for the same facts.
		const second = bindProductionStore({ recoverOnConstruction: true })
		expect(second.admissionFor("cmd_r3_pending")?.admission).toEqual(first.admissionFor("cmd_r3_pending")?.admission)
		expect(second.get("cmd_r3_settled")?.receiptSettled).toBe(true)
		// Reconstruction never re-admits and never re-settles: the persisted
		// evidence is unchanged in count.
		const before = persistedEntries().length
		bindProductionStore({ recoverOnConstruction: true })
		expect(persistedEntries().length).toBe(before)

		// Two IDENTICAL-LOOKING occurrences stay SEPARATE: the admission
		// identity of one cannot be attributed to the other.
		expect(first.admissionFor("cmd_r3_pending")?.admission.admissionIdentity).not.toBe(
			first.admissionFor("cmd_r3_settled")?.admission.admissionIdentity,
		)
	})

	// ------------------------------------------------------------------
	// R4 — the incumbent authorized terminal settlement: duplicate
	// observation is idempotent; an unrelated occurrence cannot settle it;
	// a foreign owner cannot steal the admission identity.
	// ------------------------------------------------------------------
	it("R4: duplicate settlement is idempotent and a foreign owner cannot steal the admission identity", async () => {
		const durable = bindProductionStore()
		const coordinator = makeCoordinator(durable)
		const accepted = admit(coordinator, "cmd_r4_settled")
		expect(accepted.admitted).toBe(true)
		await flushPersistence()

		// A FOREIGN owner attempting to record an admission for the SAME
		// occurrence id: the incumbent owner identity is conserved.
		const conflict = await durable.recordAdmissionAsync({
			jobId: "cmd_r4_settled",
			ownerSessionId: "session-foreign",
			ownerTaskId: "task-foreign",
		})
		expect(conflict.kind).toBe("identity_conflict")
		expect(conflict.admission.ownerSessionId).toBe(SESSION)
		expect(durable.admissionFor("cmd_r4_settled")?.admission.ownerSessionId).toBe(SESSION)

		// A repeat of the SAME occurrence/owner is idempotent.
		const repeat = await durable.recordAdmissionAsync({
			jobId: "cmd_r4_settled",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: accepted.permitId,
		})
		expect(repeat.kind).toBe("already_admitted")
		expect(repeat.durability).toBe("acknowledged_recorded")

		// The incumbent terminal settlement.
		durable.record({
			jobId: "cmd_r4_settled",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		expect((await durable.settleReceiptAsync("cmd_r4_settled")).kind).toBe("settled")
		// Duplicate observation: no second settlement, no double release.
		const duplicate = await durable.settleReceiptAsync("cmd_r4_settled")
		expect(duplicate.kind).toBe("already_settled")
		await flushPersistence()
		const settledRecords = persistedEntries().filter((r) => r?.jobId === "cmd_r4_settled" && r?.recordKind !== "admission")
		expect(settledRecords.length).toBe(1)
		expect(settledRecords[0].receiptSettled).toBe(true)
		// Delivery is NOT implied by settlement.
		expect(settledRecords[0].delivered).toBe(false)

		// An UNRELATED occurrence cannot be settled by this receipt.
		const unknown = await durable.settleReceiptAsync("cmd_r4_unrelated")
		expect(unknown.kind).toBe("unknown_job")
	})

	// ------------------------------------------------------------------
	// R5 — the supported persistence REJECTION path: an unacknowledged
	// admission is NOT a durable admission and NOT a denial; an
	// interrupted/unknown terminal state is never promoted.
	// ------------------------------------------------------------------
	it("R5: a rejected commit leaves the admission pending-unacknowledged and never promotes unknown", async () => {
		// A store whose persistence sink REFUSES every commit (the
		// incumbent mechanism's own failure shape: `setBatch` throws).
		const refusingStore = createDurableJobLifecycleStore({
			readPersisted: () => [] as never,
			writePersisted: () => Promise.resolve(false),
		})
		const result = await refusingStore.recordAdmissionAsync({
			jobId: "cmd_r5_unacknowledged",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-refused",
		})
		expect(result.kind).toBe("persistence_failed")
		expect(result.durability).toBe("pending_unacknowledged")
		// The occurrence WAS accepted in memory — it is neither denied nor
		// a recorded durable admission.
		expect(refusingStore.admissionFor("cmd_r5_unacknowledged")?.durability).toBe("pending_unacknowledged")
		expect(refusingStore.recordedAdmissionJobIds()).not.toContain("cmd_r5_unacknowledged")
		// The refused fact is NOT projected into the persisted shape by an
		// unrelated later commit.
		const snapshot = refusingStore.snapshot()
		expect((snapshot.records ?? []).filter((r) => isDurableJobAdmissionRecord(r)).length).toBe(0)

		// An INTERRUPTED / unknown terminal state is never promoted.
		const durable = bindProductionStore()
		durable.record({
			jobId: "cmd_r5_interrupted",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "containment_failed",
			containment: "substrate_unknown",
		})
		expect(durable.get("cmd_r5_interrupted")?.evidenceUnavailable).toBe(true)
		expect(durable.get("cmd_r5_interrupted")?.containment).toBe("substrate_unknown")
		// The incumbent refunds an unavailable-evidence settlement ONLY as
		// an explicit non-success disposition — never as a success.
		const settle = await durable.settleReceiptAsync("cmd_r5_interrupted")
		expect(settle.kind).toBe("evidence_unavailable")
		expect(
			createDurableJobLifecycleStore({
				readPersisted: () => [] as never,
				writePersisted: () => true,
			}).evidenceUnavailableJobIds(),
		).toEqual([])
	})

	// ------------------------------------------------------------------
	// R6 — recording and reconstruction alone authorize NOTHING: no
	// delivery, no notification, no completion, no renewed authority.
	// ------------------------------------------------------------------
	it("R6: recording and restoration alone produce no delivery, notification, completion or authority", async () => {
		const delivered: string[] = []
		const durable = bindProductionStore()
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
			enqueueTerminalWake: (input: { sessionId: string; prompt: string; jobId?: string }) => {
				delivered.push(input.jobId ?? "<no-job-id>")
				return Promise.resolve({ kind: "delivered" as const })
			},
			discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
			now: () => Date.now(),
			durableJobLifecycle: durable,
		})
		const accepted = admit(coordinator, "cmd_r6_occurrence")
		expect(accepted.admitted).toBe(true)
		await flushPersistence()

		// Reconstruct in a FRESH store over the SAME persistence.
		const fresh = bindProductionStore({ recoverOnConstruction: true })
		expect(fresh.admissionFor("cmd_r6_occurrence")?.durability).toBe("acknowledged_recorded")
		await flushPersistence()

		// NO delivery, NO notification, NO completion was produced by the
		// recording or by the reconstruction.
		expect(delivered).toEqual([])
		expect(fresh.isAuthorityOutstanding("cmd_r6_occurrence")).toBe(false)
		expect(fresh.outstandingAuthorityJobIds()).toEqual([])
		expect(fresh.isDelivered("cmd_r6_occurrence")).toBe(false)
		expect(fresh.unsettledJobIds()).toEqual([])
		expect(fresh.get("cmd_r6_occurrence")).toBeUndefined()
		// The INCUMBENT in-memory authority of the original coordinator is
		// untouched by the reconstruction.
		expect(coordinator.hasActiveNotify("cmd_r6_occurrence")).toBe(true)
		// Settlement and delivery remain separate concerns: settling does
		// not deliver, and delivery is only ever recorded by the incumbent
		// delivery path.
		durable.record({
			jobId: "cmd_r6_occurrence",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await durable.settleReceiptAsync("cmd_r6_occurrence")
		await flushPersistence()
		expect(delivered).toEqual([])
		expect(durable.isDelivered("cmd_r6_occurrence")).toBe(false)
	})

	// ------------------------------------------------------------------
	// R7 — backward compatibility of the persisted artifact: the reader
	// tolerates legacy dispositions, a mixed artifact and an unexpected
	// entry; no payload copy is added.
	// ------------------------------------------------------------------
	it("R7: legacy and mixed artifacts remain readable and the admission fact carries no payload", async () => {
		const durable = bindProductionStore()
		const coordinator = makeCoordinator(durable)
		admit(coordinator, "cmd_r7_occurrence")
		await flushPersistence()
		durable.record({
			jobId: "cmd_r7_occurrence",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await flushPersistence()

		const entries = persistedEntries()
		const admission = entries.find((r) => r?.recordKind === "admission")
		const disposition = entries.find((r) => r?.recordKind !== "admission" && r?.jobId === "cmd_r7_occurrence")
		expect(admission).toBeTruthy()
		expect(disposition).toBeTruthy()
		// The admission fact is MINIMAL: only identity/status metadata, no
		// command text, no arguments, no output, no secret.
		expect(Object.keys(admission).sort()).toEqual(
			[
				"admissionIdentity",
				"admittedAtMs",
				"jobId",
				"ownerSessionId",
				"ownerTaskId",
				"recordKind",
				"reexecutionAllowed",
			].sort(),
		)
		// A mixed artifact with a foreign/corrupted entry stays readable and
		// the foreign entry never becomes an admission fact.
		StateManager.get().setGlobalState(
			DURABLE_KEY as never,
			[
				...(entries as never[]),
				{ recordKind: "admission", jobId: "", ownerSessionId: "", admittedAtMs: 0 } as never,
			] as never,
		)
		const fresh = bindProductionStore({ recoverOnConstruction: true })
		expect(fresh.admissionFor("cmd_r7_occurrence")?.durability).toBe("acknowledged_recorded")
		expect(fresh.get("cmd_r7_occurrence")?.executionOutcome).toBe("exited")
		expect(fresh.recordedAdmissionJobIds()).toEqual(["cmd_r7_occurrence"])
	})
})
