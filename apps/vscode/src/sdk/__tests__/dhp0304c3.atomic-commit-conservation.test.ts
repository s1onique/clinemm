/**
 * ACT-CLINEMM-DHP-03-04-C3-ATOMIC-COMMIT-ACKNOWLEDGEMENT-CONSERVATION-01 — W1
 *
 * STRICT CONSERVATION WITNESS at the incumbent serialized commit boundary.
 *
 * The invariant asserted here (NOT an observation treated as a pass):
 *
 *   At every applicable successful commit + acknowledgement publication
 *   boundary, every previously acknowledged fact still entitled to retention
 *   is present, with its conserved identity, in the authoritative COMMITTED
 *   representation (the committed `globalState.json` bytes, read independently
 *   of the StateManager cache).
 *
 * BOUNDARY: REAL_PRODUCTION_SEAM over an isolated temporary data directory.
 * NEVER LIVE: no real command, no provider, no network, no restart.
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
import { createDurableJobLifecycleStore } from "../durable-job-lifecycle-store"

const DURABLE_KEY = "clineDurableJobLifecycles"
const SESSION = "session-dhp0304-c3"
const TASK = "task-dhp0304-c3"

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

function committedAdmissionRecords(): any[] {
	return readCommittedArtifact().records.filter((r) => r?.recordKind === "admission")
}

function committedAdmissionJobIds(): string[] {
	return committedAdmissionRecords()
		.map((r) => r?.jobId)
		.sort()
}

/** The exact identity tuple of an admission fact as committed to disk. */
function identityOf(record: any): string {
	return JSON.stringify({
		recordKind: record?.recordKind,
		jobId: record?.jobId,
		ownerSessionId: record?.ownerSessionId,
		ownerTaskId: record?.ownerTaskId ?? null,
		admissionIdentity: record?.admissionIdentity ?? null,
		admittedAtMs: record?.admittedAtMs ?? null,
		reexecutionAllowed: record?.reexecutionAllowed,
	})
}

/** A store bound to the SAME incumbent writer, reading the COMMITTED BYTES. */
function bindStore(options?: { refuse?: boolean; maxRecords?: number }) {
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
		maxRecords: options?.maxRecords,
	})
}

async function flushPersistence() {
	for (let i = 0; i < 5; i++) {
		await StateManager.get().flushPendingState()
		await new Promise((resolve) => setTimeout(resolve, 0))
	}
}

function admit(store: ReturnType<typeof bindStore>, jobId: string, admittedAtMs: number, identity: string) {
	return store.recordAdmissionAsync({
		jobId,
		ownerSessionId: SESSION,
		ownerTaskId: TASK,
		admissionIdentity: identity,
		admittedAtMs,
	})
}

function expectedIdentity(jobId: string, admittedAtMs: number, identity: string): string {
	return JSON.stringify({
		recordKind: "admission",
		jobId,
		ownerSessionId: SESSION,
		ownerTaskId: TASK,
		admissionIdentity: identity,
		admittedAtMs,
		reexecutionAllowed: false,
	})
}

describe("DHP-03-04-C3 — atomic commit/acknowledgement conservation (W1/W3)", () => {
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
		const isolatedHomeDir = mkdtempSync(join(tmpdir(), "dhp0304-c3-"))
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
		await flushPersistence()
	})

	afterEach(() => {
		if (previousSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = previousSandbox
		if (previousClineDir === undefined) delete process.env.CLINE_DIR
		else process.env.CLINE_DIR = previousClineDir
	})

	it("C3-POSITIVE-CONTROL: an awaited successful commit establishes exactly its intended fact with exact identity and independent readback", async () => {
		const store = bindStore()
		const result = await admit(store, "cmd_c3_pos_a", 101, "permit-c3-pos-a")
		expect(result.kind).toBe("admitted")
		expect(result.durability).toBe("acknowledged_recorded")
		await flushPersistence()

		const committed = committedAdmissionRecords()
		expect(committed.map((r) => r.jobId)).toEqual(["cmd_c3_pos_a"])
		// exact identity preserved on disk, independent of the write-side cache
		expect(identityOf(committed[0])).toBe(expectedIdentity("cmd_c3_pos_a", 101, "permit-c3-pos-a"))
		// no pending/unacknowledged candidate is represented
		expect(store.recordedAdmissionJobIds()).toEqual(["cmd_c3_pos_a"])
	})

	it("C3-R1-RED: overlapping admission requests conserve BOTH acknowledged facts in the committed bytes", async () => {
		const store = bindStore()
		// Overlapping pair: both requests outstanding at the same time, as the
		// real coordinator fires `void recordAdmissionAsync`.
		const pA = admit(store, "cmd_c3_ov_a", 11, "permit-c3-ova")
		const pB = admit(store, "cmd_c3_ov_b", 22, "permit-c3-ovb")
		const [rA, rB] = await Promise.all([pA, pB])
		await flushPersistence()

		expect(rA.kind).toBe("admitted")
		expect(rA.durability).toBe("acknowledged_recorded")
		expect(rB.kind).toBe("admitted")
		expect(rB.durability).toBe("acknowledged_recorded")

		// THE CONSERVATION INVARIANT: both facts acknowledged in memory are
		// present in the independently read committed representation, with
		// their conserved identities. No later compensating write is awaited.
		const committed = committedAdmissionRecords()
		expect(committedAdmissionJobIds()).toEqual(["cmd_c3_ov_a", "cmd_c3_ov_b"])
		const byJob = new Map(committed.map((r) => [r.jobId, r]))
		expect(identityOf(byJob.get("cmd_c3_ov_a"))).toBe(expectedIdentity("cmd_c3_ov_a", 11, "permit-c3-ova"))
		expect(identityOf(byJob.get("cmd_c3_ov_b"))).toBe(expectedIdentity("cmd_c3_ov_b", 22, "permit-c3-ovb"))
		expect(store.recordedAdmissionJobIds().sort()).toEqual(["cmd_c3_ov_a", "cmd_c3_ov_b"])
	})

	it("C3-R2-SERIALIZED: the queued successor snapshot already carries the predecessor's acknowledged fact (I/O serialization alone is not conservation)", async () => {
		const captured: any[][] = []
		const resolvers: Array<(v: boolean) => void> = []
		let inFlight = 0
		let maxInFlight = 0
		const store = createDurableJobLifecycleStore({
			readPersisted: () => readCommittedArtifact().records as never,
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

		const pA = admit(store, "cmd_c3_ser_a", 1, "permit-ser-a")
		const pB = admit(store, "cmd_c3_ser_b", 2, "permit-ser-b")

		// ONE commit handed to the sink; the successor is QUEUED.
		expect(captured.length).toBe(1)
		expect(maxInFlight).toBe(1)
		expect(store.admissionFor("cmd_c3_ser_a")?.durability).toBe("pending_unacknowledged")
		expect(store.admissionFor("cmd_c3_ser_b")?.durability).toBe("pending_unacknowledged")

		resolvers[0]?.(true)
		const rA = await pA
		expect(rA.kind).toBe("admitted")
		expect(rA.durability).toBe("acknowledged_recorded")
		await new Promise((resolve) => setTimeout(resolve, 0))

		// THE CONSERVATION INVARIANT AT THE QUEUED BOUNDARY: the successor
		// snapshot must carry the predecessor's ALREADY-ACKNOWLEDGED fact.
		expect(captured.length).toBe(2)
		expect(maxInFlight).toBe(1)
		const successorAdmissions = captured[1]
			.filter((r) => r.recordKind === "admission")
			.map((r) => r.jobId)
			.sort()
		expect(successorAdmissions).toEqual(["cmd_c3_ser_a", "cmd_c3_ser_b"])
		expect(identityOf(captured[1].find((r) => r.jobId === "cmd_c3_ser_a"))).toBe(
			expectedIdentity("cmd_c3_ser_a", 1, "permit-ser-a"),
		)

		resolvers[1]?.(true)
		const rB = await pB
		expect(rB.kind).toBe("admitted")
		expect(rB.durability).toBe("acknowledged_recorded")
		expect(maxInFlight).toBe(1)
	})

	it("C3-R2-MULTI: multiple outstanding requests all survive in the committed bytes, one writer in flight", async () => {
		let inFlight = 0
		let maxInFlight = 0
		const store = createDurableJobLifecycleStore({
			readPersisted: () => readCommittedArtifact().records as never,
			writePersisted: (records) => {
				inFlight += 1
				maxInFlight = Math.max(maxInFlight, inFlight)
				try {
					StateManager.get().setGlobalState(DURABLE_KEY as never, [...records] as never)
				} catch {
					inFlight -= 1
					return false
				}
				return StateManager.get()
					.flushPendingState()
					.then(() => {
						inFlight -= 1
						return true
					})
					.catch(() => {
						inFlight -= 1
						return false
					})
			},
		})

		const results = await Promise.all([
			admit(store, "cmd_c3_m_a", 31, "permit-ma"),
			admit(store, "cmd_c3_m_b", 32, "permit-mb"),
			admit(store, "cmd_c3_m_c", 33, "permit-mc"),
			admit(store, "cmd_c3_m_d", 34, "permit-md"),
		])
		await flushPersistence()
		for (const r of results) {
			expect(r.kind).toBe("admitted")
			expect(r.durability).toBe("acknowledged_recorded")
		}
		expect(maxInFlight).toBe(1)
		expect(committedAdmissionJobIds()).toEqual(["cmd_c3_m_a", "cmd_c3_m_b", "cmd_c3_m_c", "cmd_c3_m_d"])
		const byJob = new Map(committedAdmissionRecords().map((r) => [r.jobId, r]))
		expect(identityOf(byJob.get("cmd_c3_m_a"))).toBe(expectedIdentity("cmd_c3_m_a", 31, "permit-ma"))
		expect(identityOf(byJob.get("cmd_c3_m_d"))).toBe(expectedIdentity("cmd_c3_m_d", 34, "permit-md"))
	})

	it("C3-R3-FAILURE: a rejected commit certifies nothing and conserves prior acknowledged facts; a later valid opportunity commits", async () => {
		let refuse = false
		const store = createDurableJobLifecycleStore({
			readPersisted: () => readCommittedArtifact().records as never,
			writePersisted: (records) => {
				if (refuse) {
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
		})

		const okA = await admit(store, "cmd_c3_r3_a", 5, "permit-r3-a")
		expect(okA.kind).toBe("admitted")
		await flushPersistence()
		expect(committedAdmissionJobIds()).toEqual(["cmd_c3_r3_a"])

		// The sink now REJECTS: the candidate must not be certified, and the
		// prior acknowledged fact must stay in the committed representation.
		refuse = true
		const bad = await admit(store, "cmd_c3_r3_b", 6, "permit-r3-b")
		expect(bad.kind).toBe("persistence_failed")
		expect(bad.durability).toBe("pending_unacknowledged")
		await flushPersistence()
		expect(committedAdmissionJobIds()).toEqual(["cmd_c3_r3_a"])
		expect(store.admissionFor("cmd_c3_r3_b")?.durability).toBe("pending_unacknowledged")
		expect(store.recordedAdmissionJobIds()).toEqual(["cmd_c3_r3_a"])

		// A later valid opportunity commits the SAME fact, conserving the prior one.
		refuse = false
		const retried = await admit(store, "cmd_c3_r3_b", 6, "permit-r3-b")
		expect(retried.kind).toBe("admitted")
		expect(retried.durability).toBe("acknowledged_recorded")
		await flushPersistence()
		expect(committedAdmissionJobIds()).toEqual(["cmd_c3_r3_a", "cmd_c3_r3_b"])
	})

	it("C3-R4-TERMINAL: independent terminal and admission facts survive the same shared persistence boundary; incumbent settlement/delivery semantics retained", async () => {
		const store = bindStore()
		// Independent terminal fact (benign fixture path) recorded through the
		// incumbent store; its guard makes it retention-protected.
		const terminal = store.record({
			jobId: "cmd_c3_t_terminal",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
			signal: null,
			recordedAtMs: 700,
		})
		expect(terminal.receiptSettled).toBe(false)
		await flushPersistence()

		// Overlapping admissions over the SAME boundary.
		const [rA, rB] = await Promise.all([
			admit(store, "cmd_c3_t_a", 71, "permit-ta"),
			admit(store, "cmd_c3_t_b", 72, "permit-tb"),
		])
		expect(rA.kind).toBe("admitted")
		expect(rB.kind).toBe("admitted")
		await flushPersistence()

		const committed = readCommittedArtifact().records
		const admissions = committed
			.filter((r) => r?.recordKind === "admission")
			.map((r) => r.jobId)
			.sort()
		expect(admissions).toEqual(["cmd_c3_t_a", "cmd_c3_t_b"])
		const terminalCommitted = committed.find((r) => r?.jobId === "cmd_c3_t_terminal" && r?.recordKind !== "admission")
		expect(terminalCommitted).toBeDefined()
		// the terminal fact stays a DISPOSITION with its exact incumbent fields
		expect(terminalCommitted.executionOutcome).toBe("exited")
		expect(terminalCommitted.containment).toBe("gone")
		expect(terminalCommitted.exitCode).toBe(0)
		expect(terminalCommitted.receiptSettled).toBe(false)
		expect(terminalCommitted.delivered).toBe(false)
		expect(terminalCommitted.reexecutionAllowed).toBe(false)
		expect(terminalCommitted.authorityOutstanding).toBe(true)

		// incumbent settlement semantics: settle, then the settled flag is durable
		const settled = await store.settleReceiptAsync("cmd_c3_t_terminal")
		expect(settled.kind).toBe("settled")
		await flushPersistence()
		const afterSettle = readCommittedArtifact().records.find((r) => r?.jobId === "cmd_c3_t_terminal")
		expect(afterSettle.receiptSettled).toBe(true)
		// the independent admission facts are conserved by that same commit
		expect(committedAdmissionJobIds()).toEqual(["cmd_c3_t_a", "cmd_c3_t_b"])
	})

	it("C3-R4-OVERLAP-SETTLEMENT: two overlapping settlements both survive in the committed bytes", async () => {
		const store = bindStore()
		store.record({
			jobId: "cmd_c3_s1",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
			signal: null,
			recordedAtMs: 800,
		})
		store.record({
			jobId: "cmd_c3_s2",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 1,
			signal: null,
			recordedAtMs: 801,
		})
		await flushPersistence()

		const [s1, s2] = await Promise.all([store.settleReceiptAsync("cmd_c3_s1"), store.settleReceiptAsync("cmd_c3_s2")])
		expect(s1.kind).toBe("settled")
		expect(s2.kind).toBe("settled")
		await flushPersistence()

		const committed = readCommittedArtifact().records
		const byJob = new Map(committed.map((r) => [r.jobId, r]))
		expect(byJob.get("cmd_c3_s1")?.receiptSettled).toBe(true)
		expect(byJob.get("cmd_c3_s2")?.receiptSettled).toBe(true)
	})

	it("C3-R5-RETENTION: bounded retention evicts only unprotected facts and keeps the committed artifact equal to the retained set", async () => {
		const store = bindStore({ maxRecords: 2 })
		// A protected fact: its outstanding observation guard forbids eviction.
		store.record({
			jobId: "cmd_c3_r5_p",
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			executionOutcome: "exited",
			containment: "gone",
			exitCode: 0,
			signal: null,
			recordedAtMs: 900,
		})
		for (const [jobId, ms, ident] of [
			["cmd_c3_r5_p", 91, "permit-r5-p"],
			["cmd_c3_r5_q", 92, "permit-r5-q"],
			["cmd_c3_r5_r", 93, "permit-r5-r"],
		] as const) {
			const res = await admit(store, jobId, ms, ident)
			expect(res.kind).toBe("admitted")
			await flushPersistence()
		}
		// Bounded (maxRecords=2): the UNPROTECTED earliest fact is evicted, the
		// protected one is retained, and the committed artifact equals the
		// retained set (no silent loss, no stale over-retention).
		expect(committedAdmissionJobIds()).toEqual(["cmd_c3_r5_p", "cmd_c3_r5_r"])
		expect(store.recordedAdmissionJobIds().sort()).toEqual(["cmd_c3_r5_p", "cmd_c3_r5_r"])
		// the retained fact of the same job as the guard is still an admission
		expect(identityOf(committedAdmissionRecords().find((r) => r.jobId === "cmd_c3_r5_p"))).toBe(
			expectedIdentity("cmd_c3_r5_p", 91, "permit-r5-p"),
		)
	})

	it("C3-R6-RECONSTRUCTION: independent committed-byte readback reconstructs exact tuples with incumbent classification and no authority", async () => {
		const store = bindStore()
		const [rA, rB] = await Promise.all([
			admit(store, "cmd_c3_rec_a", 61, "permit-rec-a"),
			admit(store, "cmd_c3_rec_b", 62, "permit-rec-b"),
		])
		expect(rA.kind).toBe("admitted")
		expect(rB.kind).toBe("admitted")
		await flushPersistence()

		// A FRESH store bound to the SAME committed artifact bytes (independent
		// of the write-side cache) reconstructs the acknowledged facts.
		const rebuilt = bindStore()
		expect(rebuilt.recordedAdmissionJobIds().sort()).toEqual(["cmd_c3_rec_a", "cmd_c3_rec_b"])
		const a = rebuilt.admissionFor("cmd_c3_rec_a")
		expect(a?.durability).toBe("acknowledged_recorded")
		expect(identityOf(a?.admission)).toBe(expectedIdentity("cmd_c3_rec_a", 61, "permit-rec-a"))
		const b = rebuilt.admissionFor("cmd_c3_rec_b")
		expect(b?.durability).toBe("acknowledged_recorded")
		expect(identityOf(b?.admission)).toBe(expectedIdentity("cmd_c3_rec_b", 62, "permit-rec-b"))
		// incumbent classification preserved: an admission fact never becomes a
		// disposition and never creates execution authority
		expect(rebuilt.get("cmd_c3_rec_a")).toBeUndefined()
		expect(a?.admission.reexecutionAllowed).toBe(false)
		expect(rebuilt.size).toBe(0)
	})
})
