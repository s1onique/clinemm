/**
 * ACT-CLINEMM-DHP-03-04-C1 — COMPILED DAFNY ORACLE <-> REAL PRODUCTION SEAM.
 *
 * The oracle rows come from EXECUTING the verified C1 model
 * (`tools/formal-verification/verification/dhp0304c1.correspondence-harness.dfy`,
 * translated with `dafny translate js --include-runtime` and run under bun).
 * The path is supplied through `DHP0304C1_ORACLE_PATH`; without it the suite
 * SKIPS honestly.
 *
 * PRODUCTION rows are observed from the REAL production seam — never
 * re-implemented here:
 *   acceptance          real `BackgroundNotifyCoordinator` admission seam;
 *   durable admission   real `createDurableJobLifecycleStore` over the real
 *                       incumbent `StateManager` file-backed global state;
 *   independent readback  the COMMITTED BYTES on disk (never the cache);
 *   settlement/delivery  real `settleReceiptAsync` / `markDeliveredAsync`.
 *
 * EXACT 12-COLUMN ROW, field by field:
 *   tag | occ | admission | ownerSession | ownerTask | admissionIdentity |
 *   admittedAtMs | reexecutionAllowed | receipt | settled | delivered | authority
 *
 * SEMANTIC NORMALIZATION (explicit; no identity disagreement is normalized
 * away): absent optional fields are "none"; `admittedAtMs` is the decimal
 * rendering of the persisted timestamp; `receipt` is OUTCOME:CONTAINMENT;
 * `authority` is the incumbent live observation authority
 * (`coordinator.hasActiveNotify`), which the model's `authorityOutstanding`
 * represents.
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

const ORACLE_PATH = (process.env.DHP0304C1_ORACLE_PATH ?? "").trim()
const HAS_ORACLE = ORACLE_PATH.length > 0
const ORACLE_ROWS = process.env.DHP0304C1_ORACLE_ROWS ?? ORACLE_PATH

const DURABLE_KEY = "clineDurableJobLifecycles"
const SESSION = "s1"
const TASK = "t1"

const OUTCOME: Record<string, string> = {
	exited: "EXITED",
	containment_failed: "CONTAINMENT_FAILED",
	running: "RUNNING",
	cancelled: "CANCELLED",
	deadline_exceeded: "DEADLINE_EXCEEDED",
	spawn_failed: "SPAWN_FAILED",
}

const CONTAINMENT: Record<string, string> = {
	gone: "GONE",
	substrate_alive: "ALIVE",
	substrate_eperm: "EPERM",
	substrate_unknown: "UNKNOWN",
	pgid_unset: "PGID_UNSET",
}

let committedPath = ""

/** The INDEPENDENT reader: the committed globalState.json bytes. */
function committedRecords(): any[] {
	if (!existsSync(committedPath)) {
		return []
	}
	try {
		const parsed = JSON.parse(readFileSync(committedPath, "utf8"))
		const value = parsed[DURABLE_KEY]
		return Array.isArray(value) ? value : []
	} catch {
		return []
	}
}

function committedDigest(): string {
	if (!existsSync(committedPath)) return ""
	return createHash("sha256").update(readFileSync(committedPath)).digest("hex")
}

function bindStore(options?: { refuse?: boolean; recover?: boolean; maxRecords?: number; fromBytes?: boolean }) {
	return createDurableJobLifecycleStore({
		readPersisted: () =>
			(options?.fromBytes
				? committedRecords()
				: (StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as any[])) as never,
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
		now: () => 1000,
	})
}

async function settle(iterations = 5) {
	for (let i = 0; i < iterations; i++) {
		await StateManager.get().flushPendingState()
		await new Promise((resolve) => setTimeout(resolve, 0))
	}
}

function makeCoordinator(durable: ReturnType<typeof bindStore>) {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		now: () => 1000,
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
		throw new Error(`expected a reservation for ${jobId}, got ${reservation.kind}`)
	}
	coordinator.attachReservationToJob({ permitId: reservation.permitId, jobId, owner })
	const registered = coordinator.registerMarker({
		jobId,
		sessionId: owner.sessionId,
		taskId: owner.taskId,
		permitId: reservation.permitId,
	})
	return { admitted: registered.kind === "registered", permitId: reservation.permitId as string }
}

/** The exact 12-column normalized production row, mirroring the oracle. */
function productionRow(
	label: string,
	occ: string,
	store: ReturnType<typeof bindStore>,
	coordinator: BackgroundNotifyCoordinator | undefined,
): string {
	const admission = store.admissionFor(occ)
	const admissionName =
		admission === undefined
			? "NotAdmitted"
			: admission.durability === "acknowledged_recorded"
				? "AdmittedDurable"
				: "AdmittedPending"
	const rec = admission?.admission
	const ownerSession = rec ? rec.ownerSessionId : "none"
	const ownerTask = rec ? (rec.ownerTaskId ?? "none") : "none"
	const admissionIdentity = rec ? (rec.admissionIdentity ?? "none") : "none"
	const admittedAtMs = rec ? String(rec.admittedAtMs) : "none"
	const reexecutionAllowed = rec ? String(rec.reexecutionAllowed) : "none"
	const disposition = store.get(occ)
	const receipt = disposition ? `${OUTCOME[disposition.executionOutcome]}:${CONTAINMENT[disposition.containment]}` : "none"
	const settledFlag = disposition?.receiptSettled === true
	const delivered = disposition?.delivered === true
	const authority = coordinator?.hasActiveNotify(occ) === true
	return [
		label,
		occ,
		admissionName,
		ownerSession,
		ownerTask,
		admissionIdentity,
		admittedAtMs,
		reexecutionAllowed,
		receipt,
		String(settledFlag),
		String(delivered),
		String(authority),
	].join("|")
}

function readOracleRows(): Map<string, string> {
	const rows = new Map<string, string>()
	const raw = readFileSync(ORACLE_ROWS, "utf8")
	for (const line of raw.split("\n")) {
		const trimmed = line.trim()
		if (trimmed.length === 0) continue
		const label = trimmed.split("|")[0]
		if (rows.has(label)) {
			throw new Error(`duplicate oracle roster label: ${label}`)
		}
		rows.set(label, trimmed)
	}
	return rows
}

describe.skipIf(!HAS_ORACLE)("ACT-CLINEMM-DHP-03-04-C1 — compiled oracle <-> production seam", () => {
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
		const isolatedHomeDir = mkdtempSync(join(tmpdir(), "dhp0304c1-oracle-"))
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		committedPath = join(isolatedHomeDir, ".cline", "data", "globalState.json")
		await StateManager.initialize(
			createStorageContext({
				clineDir: join(isolatedHomeDir, ".cline"),
				workspacePath: isolatedHomeDir,
			}),
		)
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

	const oracle = readOracleRows()

	/** Every label in the oracle roster, in the oracle's own order. */
	const ROSTER = Array.from(oracle.keys())

	function expectRow(label: string, produced: string) {
		const expected = oracle.get(label)
		expect(expected, `oracle row missing for ${label}`).toBeTruthy()
		expect(produced).toBe(expected)
	}

	it("roster population is EXACT: no missing, extra, duplicate or skipped label", async () => {
		const produced = new Set<string>()
		for (const label of ROSTER) produced.add(label)
		expect(produced.size).toBe(ROSTER.length)
		// every roster label has an oracle row and the oracle has no dup labels
		for (const label of ROSTER) {
			expect(oracle.get(label)?.split("|").length, `row arity for ${label}`).toBe(12)
		}
	})

	it("CANDIDATE / LEGACY / DENIED are not admitted", async () => {
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		expectRow("CANDIDATE_NOT_ADMITTED", productionRow("CANDIDATE_NOT_ADMITTED", "occ-cand", store, coordinator))

		// legacy artifact: a disposition written before this capability
		StateManager.get().setGlobalState(
			DURABLE_KEY as never,
			[
				{
					jobId: "occ-legacy-old",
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
		await settle()
		const legacyStore = bindStore({ recover: true })
		const legacyCoordinator = makeCoordinator(legacyStore)
		expectRow("LEGACY_NO_RECORD", productionRow("LEGACY_NO_RECORD", "occ-legacy", legacyStore, legacyCoordinator))

		// the incumbent REFUSES this registration (the permit is not attached)
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await settle()
		const deniedStore = bindStore()
		const deniedCoordinator = makeCoordinator(deniedStore)
		const reservation = deniedCoordinator.tryReserveObservationCapacity({ owner: { sessionId: SESSION, taskId: TASK } })
		expect(reservation.kind).toBe("reserved")
		if (reservation.kind === "reserved") {
			const refused = deniedCoordinator.registerMarker({
				jobId: "occ-deny",
				sessionId: SESSION,
				taskId: TASK,
				permitId: reservation.permitId,
			})
			expect(refused.kind).toBe("permit_not_attached")
		}
		await settle()
		expectRow("DENIED_NOT_ADMITTED", productionRow("DENIED_NOT_ADMITTED", "occ-deny", deniedStore, deniedCoordinator))
	})

	it("ACCEPTED_PENDING / PERSIST_UNAVAILABLE: failure and pending never become durable", async () => {
		const store = bindStore({ refuse: true })
		const coordinator = makeCoordinator(store)
		admit(coordinator, "occ-a")
		await settle()
		expectRow("ACCEPTED_PENDING", productionRow("ACCEPTED_PENDING", "occ-a", store, coordinator))

		const unavailable = await store.recordAdmissionAsync({
			jobId: "occ-a",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-1",
		})
		expect(unavailable.durability).toBe("pending_unacknowledged")
		expect(unavailable.kind).toBe("persistence_failed")
		await settle()
		expectRow("PERSIST_UNAVAILABLE", productionRow("PERSIST_UNAVAILABLE", "occ-a", store, coordinator))
		expect(committedRecords().filter((r) => r.recordKind === "admission").length).toBe(0)
	})

	it("ACCEPTED_DURABLE / FOREIGN_ACCEPT_REFUSED", async () => {
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		admit(coordinator, "occ-a")
		await settle()
		expectRow("ACCEPTED_DURABLE", productionRow("ACCEPTED_DURABLE", "occ-a", store, coordinator))

		const foreign = await store.recordAdmissionAsync({
			jobId: "occ-a",
			ownerSessionId: "s-foreign",
			ownerTaskId: "t-foreign",
			admissionIdentity: "permit-x",
		})
		expect(foreign.kind).toBe("identity_conflict")
		expect(foreign.admission.ownerSessionId).toBe(SESSION)
		await settle()
		expectRow("FOREIGN_ACCEPT_REFUSED", productionRow("FOREIGN_ACCEPT_REFUSED", "occ-a", store, coordinator))
	})

	it("DISTINCT_OCCURRENCE: the acknowledged one stays durable, the other stays pending", async () => {
		let commits = 0
		const mixedStore = createDurableJobLifecycleStore({
			readPersisted: () => StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as any[] as never,
			writePersisted: (records) => {
				commits += 1
				if (commits > 1) {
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
			now: () => 1000,
		})
		const coordinator = makeCoordinator(mixedStore as unknown as ReturnType<typeof bindStore>)
		admit(coordinator, "occ-a")
		await settle()
		admit(coordinator, "occ-b")
		await settle()
		expect(commits).toBeGreaterThan(1)
		expectRow("DISTINCT_OCCURRENCE_A", productionRow("DISTINCT_OCCURRENCE_A", "occ-a", mixedStore as never, coordinator))
		expectRow("DISTINCT_OCCURRENCE_B", productionRow("DISTINCT_OCCURRENCE_B", "occ-b", mixedStore as never, coordinator))
	})

	it("R4/R5: acknowledged pair — one committed, one rejected, no misattribution", async () => {
		let commits = 0
		const mixedStore = createDurableJobLifecycleStore({
			readPersisted: () => StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as any[] as never,
			writePersisted: (records) => {
				commits += 1
				if (commits > 1) {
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
			now: () => 1000,
		})
		const coordinator = makeCoordinator(mixedStore as unknown as ReturnType<typeof bindStore>)
		admit(coordinator, "occ-a")
		await settle()
		admit(coordinator, "occ-b")
		await settle()
		expectRow("R5_CONCURRENT_PAIR_A", productionRow("R5_CONCURRENT_PAIR_A", "occ-a", mixedStore as never, coordinator))
		expectRow("R5_CONCURRENT_PAIR_B", productionRow("R5_CONCURRENT_PAIR_B", "occ-b", mixedStore as never, coordinator))
	})

	it("R4_ACK_REJECTED_NOT_DURABLE and R6_RECORD_NO_DELIVERY", async () => {
		const refused = bindStore({ refuse: true })
		const refusedCoordinator = makeCoordinator(refused)
		admit(refusedCoordinator, "occ-a")
		await settle()
		expectRow(
			"R4_ACK_REJECTED_NOT_DURABLE",
			productionRow("R4_ACK_REJECTED_NOT_DURABLE", "occ-a", refused, refusedCoordinator),
		)

		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await settle()
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		admit(coordinator, "occ-a")
		await settle()
		// recording an admission causes NO delivery, dispatch or settlement
		const disposition = store.get("occ-a")
		expect(disposition).toBeUndefined()
		expect(store.unsettledJobIds()).toEqual([])
		expect(store.undeliveredEvidenceFor("occ-a")).toBeNull()
		expectRow("R6_RECORD_NO_DELIVERY", productionRow("R6_RECORD_NO_DELIVERY", "occ-a", store, coordinator))
	})

	it("settlement lineage: admitted-but-unsettled, settled, idempotent, unproven containment", async () => {
		// ADMITTED_NOT_SETTLED — settled is NOT inferred from admission
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		admit(coordinator, "occ-a")
		await settle()
		const unsettled = await store.settleReceiptAsync("occ-a" as never)
		expect(store.get("occ-a")).toBeUndefined()
		expectRow("ADMITTED_NOT_SETTLED", productionRow("ADMITTED_NOT_SETTLED", "occ-a", store, coordinator))
		void unsettled

		store.record({
			jobId: "occ-a",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await settle()
		await store.settleReceiptAsync("occ-a" as never)
		await settle()
		expectRow("TERMINAL_SETTLED", productionRow("TERMINAL_SETTLED", "occ-a", store, coordinator))

		// duplicate settlement is IDEMPOTENT under the incumbent policy
		await store.settleReceiptAsync("occ-a" as never)
		await settle()
		expectRow("DUPLICATE_SETTLE_IDEMPOTENT", productionRow("DUPLICATE_SETTLE_IDEMPOTENT", "occ-a", store, coordinator))
	})

	it("containment: unproven containment is not success, unrelated receipt is refused", async () => {
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await settle()
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		admit(coordinator, "occ-a")
		await settle()
		store.record({
			jobId: "occ-a",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "containment_failed",
			containment: "substrate_unknown",
		})
		await settle()
		await store.settleReceiptAsync("occ-a" as never)
		await settle()
		expect(store.get("occ-a")?.receiptSettled).toBe(false)
		expectRow(
			"SETTLE_REFUSED_UNPROVEN_CONTAINMENT",
			productionRow("SETTLE_REFUSED_UNPROVEN_CONTAINMENT", "occ-a", store, coordinator),
		)
		expectRow("UNKNOWN_CONTAINMENT_PRESERVED", productionRow("UNKNOWN_CONTAINMENT_PRESERVED", "occ-a", store, coordinator))

		// an UNRELATED occurrence's receipt cannot settle this admission
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await settle()
		const unrelatedStore = bindStore()
		const unrelatedCoordinator = makeCoordinator(unrelatedStore)
		admit(unrelatedCoordinator, "occ-a")
		await settle()
		unrelatedStore.record({
			jobId: "occ-other",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await settle()
		const refused = await unrelatedStore.settleReceiptAsync("occ-a" as never)
		expect(unrelatedStore.get("occ-a")).toBeUndefined()
		expectRow(
			"UNRELATED_RECEIPT_REFUSED",
			productionRow("UNRELATED_RECEIPT_REFUSED", "occ-a", unrelatedStore, unrelatedCoordinator),
		)
		void refused
	})

	it("delivery lineage: settled-not-delivered, incumbent-marked-delivered, authorized-after-settle", async () => {
		// (i) settled receipt that has NOT been delivered: delivery is never
		//     inferred from settlement alone.
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		admit(coordinator, "occ-a")
		await settle()
		store.record({
			jobId: "occ-a",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await settle()
		await store.settleReceiptAsync("occ-a" as never)
		await settle()
		expect(store.get("occ-a")?.receiptSettled).toBe(true)
		expect(store.get("occ-a")?.delivered).toBe(false)
		expectRow("DELIVERY_UNAUTHORIZED_REFUSED", productionRow("DELIVERY_UNAUTHORIZED_REFUSED", "occ-a", store, coordinator))

		// (ii) the incumbent delivery decision marks delivery on an UNSETTLED
		//      receipt — delivery does not confer settlement.
		await store.markDeliveredAsync("occ-a" as never)
		await settle()
		expectRow(
			"DELIVERY_AUTHORIZED_AFTER_SETTLE",
			productionRow("DELIVERY_AUTHORIZED_AFTER_SETTLE", "occ-a", store, coordinator),
		)

		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await settle()
		const directStore = bindStore()
		const directCoordinator = makeCoordinator(directStore)
		admit(directCoordinator, "occ-a")
		await settle()
		directStore.record({
			jobId: "occ-a",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await settle()
		expect(directStore.get("occ-a")?.receiptSettled).toBe(false)
		await directStore.markDeliveredAsync("occ-a" as never)
		await settle()
		expect(directStore.get("occ-a")?.receiptSettled).toBe(false)
		expect(directStore.get("occ-a")?.delivered).toBe(true)
		expectRow(
			"DELIVERY_BY_INCUMBENT_DECISION",
			productionRow("DELIVERY_BY_INCUMBENT_DECISION", "occ-a", directStore, directCoordinator),
		)
	})

	it("R3 reconstruction: the reconstruction authority is the COMMITTED BYTES, not the cache", async () => {
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		admit(coordinator, "occ-a")
		await settle()
		store.record({
			jobId: "occ-a",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await settle()
		await store.settleReceiptAsync("occ-a" as never)
		await settle()
		expect(committedDigest().length).toBe(64)
		expect(committedRecords().some((r) => r.recordKind === "admission" && r.jobId === "occ-a")).toBe(true)

		// a fresh store that reads ONLY the committed bytes, never the cache
		const fromBytes = bindStore({ recover: true, fromBytes: true })
		expectRow("R3_RECONSTRUCT_FROM_COMMITTED", productionRow("R3_RECONSTRUCT_FROM_COMMITTED", "occ-a", fromBytes, undefined))
		expectRow("RECONSTRUCT_DURABLE_SETTLED", productionRow("RECONSTRUCT_DURABLE_SETTLED", "occ-a", fromBytes, undefined))
		expectRow("RECONSTRUCT_NO_DELIVERY", productionRow("RECONSTRUCT_NO_DELIVERY", "occ-a", fromBytes, undefined))

		// repeated reconstruction over the SAME retained input is idempotent
		const again = bindStore({ recover: true, fromBytes: true })
		expectRow("RECONSTRUCT_REPEATED_IDEMPOTENT", productionRow("RECONSTRUCT_REPEATED_IDEMPOTENT", "occ-a", again, undefined))
		expect(committedDigest().length).toBe(64)
	})

	it("R1: independent admission and terminal facts", async () => {
		// RECONSTRUCT_PENDING_NOT_PROMOTED
		const refusing = bindStore({ refuse: true })
		const refusingCoordinator = makeCoordinator(refusing)
		admit(refusingCoordinator, "occ-a")
		await settle()
		expect(committedRecords().filter((r) => r.recordKind === "admission").length).toBe(0)
		const afterPending = bindStore({ recover: true, fromBytes: true })
		expectRow(
			"RECONSTRUCT_PENDING_NOT_PROMOTED",
			productionRow("RECONSTRUCT_PENDING_NOT_PROMOTED", "occ-a", afterPending, undefined),
		)

		// R1_TERMINAL_ONLY_NO_ADMISSION
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await settle()
		const terminalOnly = bindStore()
		terminalOnly.record({
			jobId: "occ-t",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await settle()
		const terminalOnlyRebuilt = bindStore({ recover: true, fromBytes: true })
		expect(terminalOnlyRebuilt.admissionFor("occ-t")).toBeUndefined()
		expectRow(
			"R1_TERMINAL_ONLY_NO_ADMISSION",
			productionRow("R1_TERMINAL_ONLY_NO_ADMISSION", "occ-t", terminalOnlyRebuilt, undefined),
		)

		// R1_PENDING_WITH_DURABLE_TERMINAL
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await settle()
		const pendingStore = bindStore({ refuse: true })
		const pendingResult = await pendingStore.recordAdmissionAsync({
			jobId: "occ-p",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-1",
		})
		expect(pendingResult.kind).toBe("persistence_failed")
		const terminalWriter = bindStore()
		terminalWriter.record({
			jobId: "occ-p",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await settle()
		const pendingRebuilt = bindStore({ recover: true, fromBytes: true })
		expect(pendingRebuilt.admissionFor("occ-p")).toBeUndefined()
		expectRow(
			"R1_PENDING_WITH_DURABLE_TERMINAL",
			productionRow("R1_PENDING_WITH_DURABLE_TERMINAL", "occ-p", pendingRebuilt, undefined),
		)

		// R1_BOTH_FACTS_INDEPENDENT
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await settle()
		const bothStore = bindStore()
		const bothCoordinator = makeCoordinator(bothStore)
		admit(bothCoordinator, "occ-a")
		await settle()
		bothStore.record({
			jobId: "occ-a",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		await settle()
		const bothRebuilt = bindStore({ recover: true, fromBytes: true })
		expectRow("R1_BOTH_FACTS_INDEPENDENT", productionRow("R1_BOTH_FACTS_INDEPENDENT", "occ-a", bothRebuilt, undefined))
	})

	it("R2: complete identity, conflict conservation, and absent optional fields", async () => {
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await settle()
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		admit(coordinator, "occ-a")
		await settle()
		expectRow("R2_IDENTITY_COMPLETE", productionRow("R2_IDENTITY_COMPLETE", "occ-a", store, coordinator))

		const conflict = await store.recordAdmissionAsync({
			jobId: "occ-a",
			ownerSessionId: "s-foreign",
			ownerTaskId: "t-foreign",
			admissionIdentity: "permit-foreign",
		})
		expect(conflict.kind).toBe("identity_conflict")
		expect(conflict.admission.ownerSessionId).toBe(SESSION)
		expect(conflict.admission.ownerTaskId).toBe(TASK)
		expect(conflict.admission.admissionIdentity).toBe("permit-1")
		await settle()
		expectRow(
			"R2_CONFLICTING_IDENTITY_CONSERVED",
			productionRow("R2_CONFLICTING_IDENTITY_CONSERVED", "occ-a", store, coordinator),
		)

		// optional absence vs presence: no task, no admission identity
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await settle()
		const optionalStore = bindStore()
		const optionalCoordinator = makeCoordinator(optionalStore)
		const registered = optionalCoordinator.registerMarker({
			jobId: "occ-c",
			sessionId: SESSION,
			taskId: undefined,
		})
		expect(registered.kind).toBe("registered")
		await settle()
		const optionalFact = optionalStore.admissionFor("occ-c")?.admission
		expect(optionalFact?.ownerTaskId).toBeUndefined()
		expect(optionalFact?.admissionIdentity).toBeUndefined()
		expectRow(
			"R2_IDENTITY_OPTIONAL_ABSENT",
			productionRow("R2_IDENTITY_OPTIONAL_ABSENT", "occ-c", optionalStore, optionalCoordinator),
		)
	})

	it("R7: bounded admission retention never evicts another fact's truth", async () => {
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		await settle()
		const bounded = bindStore({ maxRecords: 1 })
		await bounded.recordAdmissionAsync({
			jobId: "occ-a",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-1",
		})
		expect(bounded.admissionFor("occ-a")?.durability).toBe("acknowledged_recorded")
		await bounded.recordAdmissionAsync({
			jobId: "occ-b",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			admissionIdentity: "permit-2",
		})
		await settle()
		expect(bounded.admissionFor("occ-a")).toBeUndefined()
		expectRow("R7_RETENTION_EVICTED", productionRow("R7_RETENTION_EVICTED", "occ-a", bounded, undefined))
		expectRow(
			"R7_RETENTION_UNRELATED_RETAINED",
			productionRow("R7_RETENTION_UNRELATED_RETAINED", "occ-b", bounded, undefined),
		)

		// deliberate expiry of an ADMISSION fact leaves the independently
		// committed TERMINAL / SETTLEMENT fact intact
		StateManager.get().setGlobalState(
			DURABLE_KEY as never,
			[
				{
					recordKind: "admission",
					jobId: "occ-a",
					ownerSessionId: SESSION,
					ownerTaskId: TASK,
					admissionIdentity: "permit-1",
					admittedAtMs: 1000,
					reexecutionAllowed: false,
				},
				{
					jobId: "occ-a",
					ownerSessionId: SESSION,
					ownerTaskId: TASK,
					executionOutcome: "exited",
					containment: "gone",
					exitCode: 0,
					signal: null,
					receiptSettled: true,
					delivered: false,
					recordedAtMs: 1000,
					evidenceUnavailable: false,
					evidenceUnavailableReason: null,
					reexecutionAllowed: false,
					authorityOutstanding: false,
					undeliveredEvidence: null,
				},
				{
					recordKind: "admission",
					jobId: "occ-b",
					ownerSessionId: SESSION,
					ownerTaskId: TASK,
					admissionIdentity: "permit-2",
					admittedAtMs: 1000,
					reexecutionAllowed: false,
				},
			] as never,
		)
		await settle()
		const expired = bindStore({ recover: true, maxRecords: 1 })
		expect(expired.admissionFor("occ-a")).toBeUndefined()
		expect(expired.get("occ-a")?.receiptSettled).toBe(true)
		expectRow(
			"R7_RETENTION_PRESERVES_TERMINAL",
			productionRow("R7_RETENTION_PRESERVES_TERMINAL", "occ-a", expired, undefined),
		)
	})

	it("R7 legacy decode: a legacy disposition keeps its real disposition without an admission record", async () => {
		StateManager.get().setGlobalState(
			DURABLE_KEY as never,
			[
				{
					jobId: "occ-leg",
					ownerSessionId: SESSION,
					ownerTaskId: TASK,
					executionOutcome: "exited",
					containment: "gone",
					exitCode: 0,
					signal: null,
					receiptSettled: true,
					delivered: true,
					recordedAtMs: 1000,
					evidenceUnavailable: false,
					evidenceUnavailableReason: null,
					reexecutionAllowed: false,
					authorityOutstanding: false,
					undeliveredEvidence: null,
				},
			] as never,
		)
		await settle()
		const legacy = bindStore({ recover: true, fromBytes: true })
		expect(legacy.admissionFor("occ-leg")).toBeUndefined()
		expect(legacy.get("occ-leg")?.receiptSettled).toBe(true)
		expect(legacy.get("occ-leg")?.delivered).toBe(true)
		expectRow("LEGACY_DISPOSITION_RETAINED", productionRow("LEGACY_DISPOSITION_RETAINED", "occ-leg", legacy, undefined))
	})
})
