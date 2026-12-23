/**
 * ACT-CLINEMM-DHP-03-04-C3-ATOMIC-COMMIT-ACKNOWLEDGEMENT-CONSERVATION-01
 *
 * COMPILED DAFNY ORACLE <-> REAL PRODUCTION SEAM.
 *
 * The oracle rows come from EXECUTING the verified C3 model
 * (`tools/formal-verification/verification/dhp0304c3.atomic-commit-harness.dfy`,
 * compiled with `dafny translate js --include-runtime` and run under bun).
 * The rows path is supplied through `DHP0304C3_ORACLE_PATH`; without it the
 * suite SKIPS honestly.
 *
 * PRODUCTION rows are OBSERVED from the REAL production seam — never
 * re-implemented here: the incumbent `createDurableJobLifecycleStore` bound to
 * the incumbent `StateManager` writer, with the committed `globalState.json`
 * bytes read INDEPENDENTLY of the write-side cache.
 *
 * EXACT 8-COLUMN ROW:
 *   tag | occ | identity | acked | committed | terminal | receiptSettled | conserved
 *
 * Identity is rendered with "/" between fields (absent optional value -> "-").
 * A wrong identity is therefore a MISMATCH, never a silent agreement.
 */

import { existsSync, mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { beforeAll, beforeEach, describe, expect, it } from "vitest"

import { ClineEndpoint } from "@/config"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import { createDurableJobLifecycleStore } from "../durable-job-lifecycle-store"

const ORACLE_PATH = (process.env.DHP0304C3_ORACLE_PATH ?? "").trim()
const HAS_ORACLE = ORACLE_PATH.length > 0

const DURABLE_KEY = "clineDurableJobLifecycles"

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

/** The EXACT identity rendering of an admission record (identical to the harness). */
function renderAdmissionIdentity(r: any): string {
	return [
		r?.jobId,
		r?.ownerSessionId,
		r?.ownerTaskId ?? "-",
		r?.admissionIdentity ?? "-",
		r?.admittedAtMs ?? "-",
		String(r?.reexecutionAllowed),
	].join("/")
}

/** The EXACT identity rendering of a terminal record (identical to the harness). */
function renderTerminalIdentity(r: any): string {
	return [
		r?.jobId,
		r?.ownerSessionId,
		r?.executionOutcome,
		r?.containment,
		r?.exitCode ?? "-",
		String(r?.receiptSettled),
		String(r?.delivered),
		String(r?.reexecutionAllowed),
		String(r?.authorityOutstanding),
	].join("/")
}

async function flushPersistence() {
	for (let i = 0; i < 5; i++) {
		await StateManager.get().flushPendingState()
		await new Promise((resolve) => setTimeout(resolve, 0))
	}
}

/** Clear the committed durable artifact so each scenario starts from nothing. */
async function resetCommitted() {
	StateManager.get().setGlobalState(DURABLE_KEY as never, [] as never)
	await StateManager.get().flushPendingState()
	await flushPersistence()
}

function bindStore(options?: { maxRecords?: number; writePersisted?: (records: readonly any[]) => boolean | Promise<boolean> }) {
	return createDurableJobLifecycleStore({
		readPersisted: () => committedRecords() as never,
		writePersisted:
			options?.writePersisted ??
			((records) => {
				try {
					StateManager.get().setGlobalState(DURABLE_KEY as never, [...records] as never)
				} catch {
					return false
				}
				return StateManager.get()
					.flushPendingState()
					.then(() => true)
					.catch(() => false)
			}),
		maxRecords: options?.maxRecords,
	})
}

/** Is the EXACT identity acknowledged in the store? */
function ackedExact(store: any, jobId: string, identity: string): boolean {
	const entry = store.admissionFor(jobId)
	if (!entry) return false
	if (entry.durability !== "acknowledged_recorded") return false
	return renderAdmissionIdentity(entry.admission) === identity
}

/** Is the EXACT identity present in the independently read committed bytes? */
function committedExact(jobId: string, identity: string): boolean {
	return committedRecords().some(
		(r) => r?.recordKind === "admission" && r?.jobId === jobId && renderAdmissionIdentity(r) === identity,
	)
}

function committedTerminalExact(jobId: string, identity: string): boolean {
	return committedRecords().some(
		(r) => r?.recordKind !== "admission" && r?.jobId === jobId && renderTerminalIdentity(r) === identity,
	)
}

/**
 * Observe the conservation invariant from the INDEPENDENT committed bytes:
 * every acknowledged admission fact is present with its exact identity, and
 * every committed terminal fact equals the retained terminal fact.
 */
function observedConserved(store: any): boolean {
	for (const jobId of store.recordedAdmissionJobIds()) {
		const entry = store.admissionFor(jobId)
		if (!entry) return false
		if (!committedExact(jobId, renderAdmissionIdentity(entry.admission))) return false
	}
	for (const r of committedRecords()) {
		if (r?.recordKind === "admission") continue
		const retained = store.get(r?.jobId)
		if (!retained) return false
		// the persisted record carries the observation guard; the retained
		// disposition exposes it through the incumbent accessor
		const retainedIdentity = [
			retained.jobId,
			retained.ownerSessionId,
			retained.executionOutcome,
			retained.containment,
			retained.exitCode ?? "-",
			String(retained.receiptSettled),
			String(retained.delivered),
			String(retained.reexecutionAllowed),
			String(store.isAuthorityOutstanding(retained.jobId)),
		].join("/")
		if (renderTerminalIdentity(r) !== retainedIdentity) return false
	}
	return true
}

function admissionRow(tag: string, jobId: string, identity: string, store: any): string {
	const acked = ackedExact(store, jobId, identity)
	const committed = committedExact(jobId, identity)
	const terminalRecord = committedRecords().find((r) => r?.recordKind !== "admission" && r?.jobId === jobId)
	const terminalPresent = terminalRecord !== undefined
	const settled = !terminalPresent ? "na" : terminalRecord?.receiptSettled ? "true" : "false"
	return [
		tag,
		jobId,
		identity,
		String(acked),
		String(committed),
		String(terminalPresent),
		settled,
		String(observedConserved(store)),
	].join("|")
}

function terminalRow(tag: string, jobId: string, identity: string, store: any): string {
	const terminalPresent = committedTerminalExact(jobId, identity)
	const record = committedRecords().find((r) => r?.recordKind !== "admission" && r?.jobId === jobId)
	const settled = !terminalPresent ? "na" : record?.receiptSettled ? "true" : "false"
	return [tag, jobId, identity, "false", "false", String(terminalPresent), settled, String(observedConserved(store))].join("|")
}

const ID_A = "jA/sA/tA/permit-a/10/false"
const ID_B = "jB/sB/-/permit-b/20/false"
const ID_C = "jC/sC/tC/-/30/false"
const ID_A_WRONG = "jA/sOTHER/tA/permit-a/10/false"
const ID_TERM_OPEN = "jT/sT/exited/gone/0/false/false/false/true"
const ID_TERM_SETTLED = "jT/sT/exited/gone/0/true/false/false/true"

const FACT_A = { jobId: "jA", ownerSessionId: "sA", ownerTaskId: "tA", admissionIdentity: "permit-a", admittedAtMs: 10 }
const FACT_B = { jobId: "jB", ownerSessionId: "sB", ownerTaskId: undefined, admissionIdentity: "permit-b", admittedAtMs: 20 }
const FACT_C = { jobId: "jC", ownerSessionId: "sC", ownerTaskId: "tC", admissionIdentity: undefined, admittedAtMs: 30 }

function admitFact(store: any, fact: typeof FACT_A | typeof FACT_B | typeof FACT_C) {
	return store.recordAdmissionAsync({
		jobId: fact.jobId,
		ownerSessionId: fact.ownerSessionId,
		ownerTaskId: fact.ownerTaskId,
		admissionIdentity: fact.admissionIdentity,
		admittedAtMs: fact.admittedAtMs,
	})
}

function recordTerminal(store: any) {
	return store.record({
		jobId: "jT",
		ownerSessionId: "sT",
		ownerTaskId: undefined,
		executionOutcome: "exited",
		containment: "gone",
		exitCode: 0,
		signal: null,
		recordedAtMs: 500,
	})
}

const MANDATORY_TAGS = [
	"C3_REQ_POSITIVE_COMMIT",
	"C3_REQ_UNRELATED_NOT_CERTIFIED",
	"C3_REQ_PENDING_NOT_COMMITTED",
	"C3_REQ_FAILED_NOT_CERTIFIED",
	"C3_REQ_OVERLAP_CORRECTED_A",
	"C3_REQ_OVERLAP_CORRECTED_B",
	"C3_REQ_RETENTION_EVICTED",
	"C3_REQ_RETENTION_KEPT",
	"C3_REQ_IDENTITY_NEGATIVE_CONTROL",
	"C3_REQ_TERMINAL_INDEPENDENT",
	"C3_REQ_TERMINAL_SETTLED",
	"C3_REQ_TERMINAL_SETTLED_ADMISSION_KEPT",
	"C3_REQ_RECOVERY_A",
	"C3_REQ_RECOVERY_B",
] as const

const HISTORICAL_TAGS = ["C3_HIST_LEGACY_GAP_A", "C3_HIST_LEGACY_GAP_B"] as const

describe("DHP-03-04-C3 — compiled oracle <-> real seam correspondence", () => {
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
		const isolatedHomeDir = mkdtempSync(join(tmpdir(), "dhp0304-c3-corr-"))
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

	it.skipIf(!HAS_ORACLE)("corresponds the compiled oracle roster to real-seam observations (exact)", async () => {
		const oracleRows = readFileSync(ORACLE_PATH, "utf8")
			.split("\n")
			.map((l) => l.trim())
			.filter((l) => l.length > 0)
		const oracleByTag = new Map<string, string>()
		for (const row of oracleRows) {
			expect(row.split("|").length).toBe(8)
			const tag = row.split("|")[0]
			expect(oracleByTag.has(tag)).toBe(false)
			oracleByTag.set(tag, row)
		}

		// ---- OBSERVE the real production seam -------------------------
		const observed = new Map<string, string>()

		// (1) positive control + unrelated-identity negative control
		{
			await resetCommitted()
			const store = bindStore()
			const res = await admitFact(store, FACT_A)
			expect(res.kind).toBe("admitted")
			await flushPersistence()
			observed.set("C3_REQ_POSITIVE_COMMIT", admissionRow("C3_REQ_POSITIVE_COMMIT", "jA", ID_A, store))
			observed.set("C3_REQ_UNRELATED_NOT_CERTIFIED", admissionRow("C3_REQ_UNRELATED_NOT_CERTIFIED", "jB", ID_B, store))
		}

		// (2) corrected overlap pair + wrong-identity negative control
		{
			await resetCommitted()
			const store = bindStore()
			const [rA, rB] = await Promise.all([admitFact(store, FACT_A), admitFact(store, FACT_B)])
			expect(rA.kind).toBe("admitted")
			expect(rB.kind).toBe("admitted")
			await flushPersistence()
			observed.set("C3_REQ_OVERLAP_CORRECTED_A", admissionRow("C3_REQ_OVERLAP_CORRECTED_A", "jA", ID_A, store))
			observed.set("C3_REQ_OVERLAP_CORRECTED_B", admissionRow("C3_REQ_OVERLAP_CORRECTED_B", "jB", ID_B, store))
			observed.set(
				"C3_REQ_IDENTITY_NEGATIVE_CONTROL",
				admissionRow("C3_REQ_IDENTITY_NEGATIVE_CONTROL", "jA", ID_A_WRONG, store),
			)
		}

		// (3) pending request (the incumbent sink has not acknowledged it)
		{
			await resetCommitted()
			let calls = 0
			const realWrite = (records: readonly any[]) => {
				try {
					StateManager.get().setGlobalState(DURABLE_KEY as never, [...records] as never)
				} catch {
					return false
				}
				return StateManager.get()
					.flushPendingState()
					.then(() => true)
					.catch(() => false)
			}
			const store = bindStore({
				writePersisted: (records) => {
					calls += 1
					if (calls > 2) {
						return new Promise<boolean>(() => {})
					}
					return realWrite(records)
				},
			})
			const [rA, rB] = await Promise.all([admitFact(store, FACT_A), admitFact(store, FACT_B)])
			expect(rA.kind).toBe("admitted")
			expect(rB.kind).toBe("admitted")
			await flushPersistence()
			void admitFact(store, FACT_C)
			await flushPersistence()
			observed.set("C3_REQ_PENDING_NOT_COMMITTED", admissionRow("C3_REQ_PENDING_NOT_COMMITTED", "jC", ID_C, store))
		}

		// (4) failed commit non-promotion
		{
			await resetCommitted()
			const store = bindStore({ writePersisted: () => Promise.resolve(false) })
			const res = await admitFact(store, FACT_A)
			expect(res.kind).toBe("persistence_failed")
			await flushPersistence()
			observed.set("C3_REQ_FAILED_NOT_CERTIFIED", admissionRow("C3_REQ_FAILED_NOT_CERTIFIED", "jA", ID_A, store))
		}

		// (5) bounded retention: evicted fact vs retained fact
		{
			await resetCommitted()
			const store = bindStore({ maxRecords: 1 })
			const rA = await admitFact(store, FACT_A)
			expect(rA.kind).toBe("admitted")
			await flushPersistence()
			const rB = await admitFact(store, FACT_B)
			expect(rB.kind).toBe("admitted")
			await flushPersistence()
			observed.set("C3_REQ_RETENTION_EVICTED", admissionRow("C3_REQ_RETENTION_EVICTED", "jA", ID_A, store))
			observed.set("C3_REQ_RETENTION_KEPT", admissionRow("C3_REQ_RETENTION_KEPT", "jB", ID_B, store))
		}

		// (6) independent terminal fact and its incumbent settlement
		{
			await resetCommitted()
			const store = bindStore()
			recordTerminal(store)
			await flushPersistence()
			const res = await admitFact(store, FACT_A)
			expect(res.kind).toBe("admitted")
			await flushPersistence()
			observed.set("C3_REQ_TERMINAL_INDEPENDENT", terminalRow("C3_REQ_TERMINAL_INDEPENDENT", "jT", ID_TERM_OPEN, store))
			const settled = await store.settleReceiptAsync("jT")
			expect(settled.kind).toBe("settled")
			await flushPersistence()
			observed.set("C3_REQ_TERMINAL_SETTLED", terminalRow("C3_REQ_TERMINAL_SETTLED", "jT", ID_TERM_SETTLED, store))
			observed.set(
				"C3_REQ_TERMINAL_SETTLED_ADMISSION_KEPT",
				admissionRow("C3_REQ_TERMINAL_SETTLED_ADMISSION_KEPT", "jA", ID_A, store),
			)
		}

		// (7) reconstruction from the identical committed bytes
		{
			await resetCommitted()
			const producer = bindStore()
			await Promise.all([admitFact(producer, FACT_A), admitFact(producer, FACT_B)])
			await flushPersistence()
			const recovered = bindStore()
			observed.set("C3_REQ_RECOVERY_A", admissionRow("C3_REQ_RECOVERY_A", "jA", ID_A, recovered))
			observed.set("C3_REQ_RECOVERY_B", admissionRow("C3_REQ_RECOVERY_B", "jB", ID_B, recovered))
		}

		// ---- EXACT roster comparison ----------------------------------
		const mandatorySet = new Set<string>(MANDATORY_TAGS)
		const historicalSet = new Set<string>(HISTORICAL_TAGS)
		const oracleMandatoryTags = [...oracleByTag.keys()].filter((t) => mandatorySet.has(t))
		const oracleHistoricalTags = [...oracleByTag.keys()].filter((t) => historicalSet.has(t))
		const oracleOtherTags = [...oracleByTag.keys()].filter((t) => !mandatorySet.has(t) && !historicalSet.has(t))

		let matched = 0
		const mismatched: string[] = []
		const missing: string[] = []
		for (const tag of MANDATORY_TAGS) {
			const oracleRow = oracleByTag.get(tag)
			const observedRow = observed.get(tag)
			if (oracleRow === undefined || observedRow === undefined) {
				missing.push(tag)
				continue
			}
			if (oracleRow === observedRow) matched += 1
			else mismatched.push(`${tag}\n  oracle:   ${oracleRow}\n  observed: ${observedRow}`)
		}
		const extra = [...observed.keys()].filter((t) => !mandatorySet.has(t))
		const skipped: string[] = []

		// Historical rows are retained as the HISTORICAL failing invariant: they
		// are NOT part of the mandatory production roster — the legacy ordering no
		// longer exists in the corrected source, and its production observation is
		// the archived pre-fix RED receipt.
		const historicalRows = oracleHistoricalTags.map((t) => oracleByTag.get(t) as string)
		const historicalConserved = historicalRows.map((r) => r.split("|")[7])

		// eslint-disable-next-line no-console
		console.log(
			"C3-CORR-SUMMARY " +
				JSON.stringify({
					oracleRows: oracleRows.length,
					oracleMandatory: oracleMandatoryTags.length,
					oracleHistorical: oracleHistoricalTags.length,
					oracleOther: oracleOtherTags.length,
					productionRows: observed.size,
					matched,
					missing,
					extra,
					mismatched: mismatched.length,
					skipped: skipped.length,
					historicalRows,
					historicalConserved,
				}),
		)
		if (mismatched.length > 0) {
			// eslint-disable-next-line no-console
			console.log(mismatched.join("\n"))
		}

		expect(oracleOtherTags).toEqual([])
		expect(oracleMandatoryTags.slice().sort()).toEqual([...MANDATORY_TAGS].sort())
		expect(historicalRows.length).toBe(HISTORICAL_TAGS.length)
		expect(matched).toBe(MANDATORY_TAGS.length)
		expect(missing).toEqual([])
		expect(extra).toEqual([])
		expect(mismatched).toEqual([])
		expect(skipped).toEqual([])
		// the historical rows are expected to VIOLATE conservation in the model
		expect(historicalConserved).toEqual(["false", "false"])
	})
})
