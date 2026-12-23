/**
 * ACT-CLINEMM-DHP-03-04 — COMPILED DAFNY ORACLE <-> REAL PRODUCTION SEAM.
 *
 * The oracle rows come from EXECUTING the verified Dafny model
 * (`tools/formal-verification/verification/dhp0304.correspondence-harness.dfy`,
 * translated with `dafny translate js --include-runtime` and run under bun).
 * The path is supplied through `DHP0304_ORACLE_PATH`; without it the suite
 * SKIPS honestly.
 *
 * The PRODUCTION rows are observed from the REAL production seam — never
 * re-implemented here:
 *   - acceptance: real `BackgroundNotifyCoordinator` admission seam
 *     (`tryReserveObservationCapacity` / `attachReservationToJob` /
 *     `registerMarker`);
 *   - durable admission: real `createDurableJobLifecycleStore` bound to the
 *     real incumbent `StateManager` file-backed global state;
 *   - settlement / delivery: real `settleReceiptAsync` / `markDeliveredAsync`;
 *   - reconstruction: a FRESH store over the SAME real persistence.
 *
 * NORMALIZATION (explicit, exact):
 *   admission      store.admissionFor(occ) durability: acknowledged_recorded ->
 *                  AdmittedDurable, pending_unacknowledged -> AdmittedPending,
 *                  absent -> NotAdmitted
 *   owner          the recorded admission's ownerSessionId / ownerTaskId
 *   receipt        disposition executionOutcome:containment (names as the
 *                  model's OutcomeName/ContainmentName), "none" when absent
 *   settled        disposition.receiptSettled
 *   delivered      disposition.delivered
 *   authority      the INCUMBENT live observation authority for the
 *                  occurrence: `coordinator.hasActiveNotify(occ)`
 */

import { mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { ClineEndpoint } from "@/config"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { createDurableJobLifecycleStore } from "../durable-job-lifecycle-store"

const ORACLE_PATH = (process.env.DHP0304_ORACLE_PATH ?? "").trim()
const HAS_ORACLE = ORACLE_PATH.length > 0

const DURABLE_KEY = "clineDurableJobLifecycles"
const OWNER = { sessionId: "s1", taskId: "t1" }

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

function bindStore(options?: { refuse?: boolean; recover?: boolean }) {
	return createDurableJobLifecycleStore({
		readPersisted: () => StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as never,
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
		resolveActiveOwner: () => OWNER,
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => 1000,
		durableJobLifecycle: durable,
	})
}

function admit(coordinator: BackgroundNotifyCoordinator, jobId: string) {
	const reservation = coordinator.tryReserveObservationCapacity({ owner: OWNER })
	if (reservation.kind !== "reserved") {
		return false
	}
	coordinator.attachReservationToJob({ permitId: reservation.permitId, jobId, owner: OWNER })
	const registered = coordinator.registerMarker({
		jobId,
		sessionId: OWNER.sessionId,
		taskId: OWNER.taskId,
		permitId: reservation.permitId,
	})
	return registered.kind === "registered"
}

/** The exact normalized production row, mirroring the oracle's column set. */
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
	const ownerSession = admission ? admission.admission.ownerSessionId : "none"
	const ownerTask = admission ? (admission.admission.ownerTaskId ?? "none") : "none"
	const disposition = store.get(occ)
	const receipt = disposition ? `${OUTCOME[disposition.executionOutcome]}:${CONTAINMENT[disposition.containment]}` : "none"
	const settled = disposition?.receiptSettled === true
	const delivered = disposition?.delivered === true
	const authority = coordinator?.hasActiveNotify(occ) === true
	return [
		label,
		occ,
		admissionName,
		ownerSession,
		ownerTask,
		receipt,
		String(settled),
		String(delivered),
		String(authority),
	].join("|")
}

function readOracleRows(): Map<string, string> {
	const rows = new Map<string, string>()
	for (const line of readFileSync(ORACLE_PATH, "utf8").split("\n")) {
		const trimmed = line.trim()
		if (trimmed.length === 0) continue
		rows.set(trimmed.split("|")[0], trimmed)
	}
	return rows
}

describe.skipIf(!HAS_ORACLE)("ACT-CLINEMM-DHP-03-04 — compiled Dafny oracle <-> production seam", () => {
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
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "dhp0304-oracle-"))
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
		if (previousSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = previousSandbox
		if (previousClineDir === undefined) delete process.env.CLINE_DIR
		else process.env.CLINE_DIR = previousClineDir
	})

	const oracle = readOracleRows()

	/** Run one production scenario and compare its exact row to the oracle. */
	function expectRow(label: string, produce: () => Promise<string>) {
		return produce().then((row) => {
			const expected = oracle.get(label)
			expect(expected, `oracle row missing for ${label}`).toBeTruthy()
			expect(row).toBe(expected)
		})
	}

	it("CANDIDATE / LEGACY / DENIED are not admitted", async () => {
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		await expectRow("CANDIDATE_NOT_ADMITTED", async () =>
			productionRow("CANDIDATE_NOT_ADMITTED", "occ-cand", store, coordinator),
		)
		// A legacy artifact (a disposition written before this capability, no
		// recordKind) is NOT an admission fact.
		StateManager.get().setGlobalState(
			DURABLE_KEY as never,
			[
				{
					jobId: "occ-legacy-old",
					ownerSessionId: "s1",
					ownerTaskId: "t1",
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
		const legacyStore = bindStore({ recover: true })
		const legacyCoordinator = makeCoordinator(legacyStore)
		await expectRow("LEGACY_NO_RECORD", async () =>
			productionRow("LEGACY_NO_RECORD", "occ-legacy", legacyStore, legacyCoordinator),
		)
		// The incumbent REFUSES this registration (the permit is not attached).
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		const deniedStore = bindStore()
		const deniedCoordinator = makeCoordinator(deniedStore)
		const reservation = deniedCoordinator.tryReserveObservationCapacity({ owner: OWNER })
		expect(reservation.kind).toBe("reserved")
		if (reservation.kind === "reserved") {
			const refused = deniedCoordinator.registerMarker({
				jobId: "occ-deny",
				sessionId: OWNER.sessionId,
				taskId: OWNER.taskId,
				permitId: reservation.permitId,
			})
			expect(refused.kind).toBe("permit_not_attached")
		}
		await settle()
		await expectRow("DENIED_NOT_ADMITTED", async () =>
			productionRow("DENIED_NOT_ADMITTED", "occ-deny", deniedStore, deniedCoordinator),
		)
	})

	it("ACCEPTED_PENDING / PERSIST_UNAVAILABLE: unacknowledged commit is NOT a durable admission", async () => {
		const pendingStore = bindStore({ refuse: true })
		const pendingCoordinator = makeCoordinator(pendingStore)
		expect(admit(pendingCoordinator, "occ-a")).toBe(true)
		await settle()
		await expectRow("ACCEPTED_PENDING", async () =>
			productionRow("ACCEPTED_PENDING", "occ-a", pendingStore, pendingCoordinator),
		)
		await expectRow("PERSIST_UNAVAILABLE", async () => {
			// The commit was attempted and REFUSED by the incumbent sink.
			const result = await pendingStore.recordAdmissionAsync({
				jobId: "occ-a",
				ownerSessionId: OWNER.sessionId,
				ownerTaskId: OWNER.taskId,
			})
			expect(result.kind).toBe("persistence_failed")
			return productionRow("PERSIST_UNAVAILABLE", "occ-a", pendingStore, pendingCoordinator)
		})
	})

	it("ADMITTED_NOT_SETTLED / TERMINAL_SETTLED / duplicate / refused / unknown", async () => {
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		expect(admit(coordinator, "occ-a")).toBe(true)
		await settle()
		await expectRow("ADMITTED_NOT_SETTLED", async () => {
			// Settlement of an admitted-but-unsettled occurrence: there is NO
			// terminal receipt yet, so the incumbent refuses (unknown_job).
			const result = await store.settleReceiptAsync("occ-a")
			expect(result.kind).toBe("unknown_job")
			return productionRow("ADMITTED_NOT_SETTLED", "occ-a", store, coordinator)
		})
		await expectRow("UNRELATED_RECEIPT_REFUSED", async () => {
			// An UNRELATED occurrence's disposition is not this occurrence's
			// receipt: settling occ-a (which has no receipt) is refused.
			store.record({
				jobId: "occ-other",
				ownerSessionId: OWNER.sessionId,
				ownerTaskId: OWNER.taskId,
				executionOutcome: "exited",
				containment: "gone",
				exitCode: 0,
			})
			const refused = await store.settleReceiptAsync("occ-a")
			expect(refused.kind).toBe("unknown_job")
			return productionRow("UNRELATED_RECEIPT_REFUSED", "occ-a", store, coordinator)
		})
		await expectRow("UNKNOWN_CONTAINMENT_PRESERVED", async () => {
			// An UNPROVEN containment verdict is preserved verbatim and can
			// never settle as a success (explicit non-success disposition).
			store.record({
				jobId: "occ-a",
				ownerSessionId: OWNER.sessionId,
				ownerTaskId: OWNER.taskId,
				executionOutcome: "containment_failed",
				containment: "substrate_unknown",
			})
			const refused = await store.settleReceiptAsync("occ-a")
			expect(refused.kind).toBe("evidence_unavailable")
			return productionRow("UNKNOWN_CONTAINMENT_PRESERVED", "occ-a", store, coordinator)
		})
		await expectRow("SETTLE_REFUSED_UNPROVEN_CONTAINMENT", async () => {
			// The same occurrence: an authorized settlement attempt on the
			// unproven-containment receipt is REFUSED (not settled).
			const refused = await store.settleReceiptAsync("occ-a")
			expect(refused.kind).toBe("evidence_unavailable")
			return productionRow("SETTLE_REFUSED_UNPROVEN_CONTAINMENT", "occ-a", store, coordinator)
		})
		// The durable terminal receipt + authorized settlement on a fresh
		// occurrence with a PROVEN containment verdict.
		const settledStore = bindStore()
		const settledCoordinator = makeCoordinator(settledStore)
		expect(admit(settledCoordinator, "occ-a")).toBe(true)
		await settle()
		settledStore.record({
			jobId: "occ-a",
			ownerSessionId: OWNER.sessionId,
			ownerTaskId: OWNER.taskId,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		expect((await settledStore.settleReceiptAsync("occ-a")).kind).toBe("settled")
		await settle()
		await expectRow("TERMINAL_SETTLED", async () =>
			productionRow("TERMINAL_SETTLED", "occ-a", settledStore, settledCoordinator),
		)
		await expectRow("DUPLICATE_SETTLE_IDEMPOTENT", async () => {
			const duplicate = await settledStore.settleReceiptAsync("occ-a")
			expect(duplicate.kind).toBe("already_settled")
			return productionRow("DUPLICATE_SETTLE_IDEMPOTENT", "occ-a", settledStore, settledCoordinator)
		})
		await expectRow("DELIVERY_UNAUTHORIZED_REFUSED", async () => {
			// Settlement recorded, delivery NOT authorized by the incumbent
			// delivery authority: the delivered flag stays false.
			return productionRow("DELIVERY_UNAUTHORIZED_REFUSED", "occ-a", settledStore, settledCoordinator)
		})
		await expectRow("DELIVERY_AUTHORIZED_AFTER_SETTLE", async () => {
			const delivered = await settledStore.markDeliveredAsync("occ-a")
			expect(delivered).toBe(true)
			return productionRow("DELIVERY_AUTHORIZED_AFTER_SETTLE", "occ-a", settledStore, settledCoordinator)
		})
	})

	it("DELIVERY_BY_INCUMBENT_DECISION: an unsettled fact is delivered only by the incumbent decision", async () => {
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		expect(admit(coordinator, "occ-a")).toBe(true)
		await settle()
		store.record({
			jobId: "occ-a",
			ownerSessionId: OWNER.sessionId,
			ownerTaskId: OWNER.taskId,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		expect(await store.markDeliveredAsync("occ-a")).toBe(true)
		await settle()
		await expectRow("DELIVERY_BY_INCUMBENT_DECISION", async () =>
			productionRow("DELIVERY_BY_INCUMBENT_DECISION", "occ-a", store, coordinator),
		)
	})

	it("RECONSTRUCT_*: a fresh store over the same persistence conserves the durable facts", async () => {
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		expect(admit(coordinator, "occ-a")).toBe(true)
		await settle()
		store.record({
			jobId: "occ-a",
			ownerSessionId: OWNER.sessionId,
			ownerTaskId: OWNER.taskId,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
		})
		expect((await store.settleReceiptAsync("occ-a")).kind).toBe("settled")
		await settle()

		const rebuilt = bindStore({ recover: true })
		await expectRow("RECONSTRUCT_DURABLE_SETTLED", async () =>
			productionRow("RECONSTRUCT_DURABLE_SETTLED", "occ-a", rebuilt, undefined),
		)
		await expectRow("RECONSTRUCT_REPEATED_IDEMPOTENT", async () => {
			const again = bindStore({ recover: true })
			return productionRow("RECONSTRUCT_REPEATED_IDEMPOTENT", "occ-a", again, undefined)
		})
		await expectRow("RECONSTRUCT_NO_DELIVERY", async () =>
			productionRow("RECONSTRUCT_NO_DELIVERY", "occ-a", rebuilt, undefined),
		)

		// An UNACKNOWLEDGED admission was never persisted: reconstruction of a
		// fresh state must NOT promote it.
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		const pendingStore = bindStore({ refuse: true })
		const pendingCoordinator = makeCoordinator(pendingStore)
		expect(admit(pendingCoordinator, "occ-a")).toBe(true)
		await settle()
		const pendingRebuilt = bindStore({ recover: true })
		await expectRow("RECONSTRUCT_PENDING_NOT_PROMOTED", async () =>
			productionRow("RECONSTRUCT_PENDING_NOT_PROMOTED", "occ-a", pendingRebuilt, undefined),
		)
	})

	it("ACCEPTED_DURABLE / FOREIGN_ACCEPT_REFUSED / DISTINCT occurrences", async () => {
		const store = bindStore()
		const coordinator = makeCoordinator(store)
		expect(admit(coordinator, "occ-a")).toBe(true)
		await settle()
		await expectRow("ACCEPTED_DURABLE", async () => productionRow("ACCEPTED_DURABLE", "occ-a", store, coordinator))
		await expectRow("FOREIGN_ACCEPT_REFUSED", async () => {
			const result = await store.recordAdmissionAsync({
				jobId: "occ-a",
				ownerSessionId: "s-foreign",
				ownerTaskId: "t-foreign",
			})
			expect(result.kind).toBe("identity_conflict")
			return productionRow("FOREIGN_ACCEPT_REFUSED", "occ-a", store, coordinator)
		})
		// A second occurrence is accepted; its commit is REFUSED, so it stays
		// pending while occ-a stays durable — the two do not alias.
		StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
		let commits = 0
		const mixedStore = createDurableJobLifecycleStore({
			readPersisted: () => StateManager.get().getGlobalStateKey(DURABLE_KEY as never) as never,
			writePersisted: (records) => {
				commits += 1
				if (commits > 1) {
					return Promise.resolve(false)
				}
				StateManager.get().setGlobalState(DURABLE_KEY as never, [...records] as never)
				return StateManager.get()
					.flushPendingState()
					.then(() => true)
					.catch(() => false)
			},
		})
		const mixedCoordinator = makeCoordinator(mixedStore)
		expect(admit(mixedCoordinator, "occ-a")).toBe(true)
		await settle()
		expect(admit(mixedCoordinator, "occ-b")).toBe(true)
		await settle()
		await expectRow("DISTINCT_OCCURRENCE_A", async () =>
			productionRow("DISTINCT_OCCURRENCE_A", "occ-a", mixedStore, mixedCoordinator),
		)
		await expectRow("DISTINCT_OCCURRENCE_B", async () =>
			productionRow("DISTINCT_OCCURRENCE_B", "occ-b", mixedStore, mixedCoordinator),
		)
	})
})
