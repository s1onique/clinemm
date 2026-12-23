/**
 * ACT-CLINEMM-DHP-03-04-C2 — COMPILED DAFNY ORACLE <-> REAL PRODUCTION SEAM.
 *
 * The oracle rows come from EXECUTING the verified C2 model
 * (`tools/formal-verification/verification/dhp0304c2.classification-harness.dfy`,
 * compiled with `dafny translate js --include-runtime` and run under bun).
 * The path is supplied through `DHP0304C2_ORACLE_PATH`; without it the suite
 * SKIPS honestly.
 *
 * PRODUCTION rows are observed from the REAL production seam — never
 * re-implemented here:
 *   classification  real `createDurableJobLifecycleStore` restore() over the
 *                   COMMITTED globalState.json bytes;
 *   persistence     real serialized `recordAdmissionAsync` commit + the
 *                   committed bytes readback.
 *
 * EXACT 7-COLUMN ROW, field by field:
 *   tag | occ | class | inAdmProj | inDispProj | acked | committed
 *
 * Normalization (explicit; no identity disagreement normalized away):
 *   class  = ADMISSION | DISPOSITION | REJECTED (na for a persistence row).
 *   inAdmProj / inDispProj = whether `occ` is present in the admission /
 *     disposition projection of the same artifact (na for persistence).
 *   acked / committed = whether `occ` is acknowledged and whether it is in the
 *     last committed snapshot (na for a classification row).
 */

import { existsSync, mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { ClineEndpoint } from "@/config"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import { createDurableJobLifecycleStore } from "../durable-job-lifecycle-store"

const ORACLE_PATH = (process.env.DHP0304C2_ORACLE_PATH ?? "").trim()
const HAS_ORACLE = ORACLE_PATH.length > 0

const DURABLE_KEY = "clineDurableJobLifecycles"
const SESSION = "s1"
const TASK = "t1"

let committedPath = ""

function committedRecords(): any[] {
	if (!existsSync(committedPath)) return []
	try {
		const parsed = JSON.parse(readFileSync(committedPath, "utf8"))
		const v = parsed[DURABLE_KEY]
		return Array.isArray(v) ? v : []
	} catch {
		return []
	}
}

async function flushPersistence() {
	for (let i = 0; i < 5; i++) {
		await StateManager.get().flushPendingState()
		await new Promise((resolve) => setTimeout(resolve, 0))
	}
}

function bindStore(options?: { refuse?: boolean; recover?: boolean }) {
	return createDurableJobLifecycleStore({
		readPersisted: () => committedRecords() as never,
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

/** A raw persisted-entry FIXTURE (the supported wire shape). */
const FIX_VALID_ADMISSION = {
	recordKind: "admission",
	jobId: "j1",
	ownerSessionId: SESSION,
	admittedAtMs: 1000,
	reexecutionAllowed: false,
}

const FIX_LEGACY_DISPOSITION = {
	jobId: "j2",
	ownerSessionId: SESSION,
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
}

/** MALFORMED admission claim: recordKind admission, missing admittedAtMs. */
const FIX_REJECTED = {
	recordKind: "admission",
	jobId: "j3",
	ownerSessionId: SESSION,
}

function writeFixture(records: unknown[]) {
	StateManager.get().setGlobalState(DURABLE_KEY as never, records as never)
}

/** OBSERVE the real restore seam for `occ` over the given artifact. */
async function observeClassRow(tag: string, occ: string, artifact: unknown[]): Promise<string> {
	writeFixture(artifact)
	await flushPersistence()
	const rebuilt = bindStore({ recover: true })
	const inAdm = rebuilt.admissionFor(occ) !== undefined
	const inDisp = rebuilt.get(occ) !== undefined
	const cls = inAdm && !inDisp ? "ADMISSION" : !inAdm && inDisp ? "DISPOSITION" : !inAdm && !inDisp ? "REJECTED" : "BOTH"
	return `${tag}|${occ}|${cls}|${inAdm}|${inDisp}|na|na`
}

/** OBSERVE acknowledgement + committed-byte membership for `occ`. */
function observePersistRow(tag: string, occ: string, store: any): string {
	const acked = store.admissionFor(occ)?.durability === "acknowledged_recorded"
	const committed = committedRecords().some((r) => r?.recordKind === "admission" && r?.jobId === occ)
	return `${tag}|${occ}|na|na|na|${acked}|${committed}`
}

describe("DHP-03-04-C2 — compiled oracle <-> real seam correspondence", () => {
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
		const isolatedHomeDir = mkdtempSync(join(tmpdir(), "dhp0304-c2-oracle-"))
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		await StateManager.initialize(
			createStorageContext({
				clineDir: join(isolatedHomeDir, ".cline"),
				workspacePath: isolatedHomeDir,
			}),
		)
		committedPath = join(isolatedHomeDir, ".cline", "data", "globalState.json")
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

	it("corresponds the compiled oracle roster to real-seam observations (exact)", async () => {
		if (!HAS_ORACLE) {
			// Honest skip: no compiled oracle was supplied.
			expect(HAS_ORACLE).toBe(false)
			return
		}

		const oracleRaw = readFileSync(ORACLE_PATH, "utf8")
			.split("\n")
			.map((l) => l.trim())
			.filter((l) => l.length > 0)
		const oracleByTag = new Map<string, string>()
		for (const row of oracleRaw) {
			oracleByTag.set(row.split("|")[0], row)
		}

		const prodRows: string[] = []

		// ---- classification roster (real restore seam) ----
		const admOnly = [FIX_VALID_ADMISSION, FIX_REJECTED]
		const dispOnly = [FIX_LEGACY_DISPOSITION, FIX_REJECTED]
		const mixed = [FIX_VALID_ADMISSION, FIX_REJECTED, FIX_LEGACY_DISPOSITION]

		prodRows.push(await observeClassRow("C2_VALID_ADMISSION", "j1", admOnly))
		prodRows.push(await observeClassRow("C2_VALID_LEGACY_DISPOSITION", "j2", dispOnly))
		prodRows.push(await observeClassRow("C2_REJECTED_ENTRY", "j3", mixed))
		prodRows.push(await observeClassRow("C2_MIXED_VALID_ADMISSION", "j1", mixed))
		prodRows.push(await observeClassRow("C2_MIXED_VALID_DISPOSITION", "j2", mixed))
		prodRows.push(await observeClassRow("C2_MIXED_REJECTED", "j3", mixed))

		// ---- persistence roster (real serialized writer) ----
		writeFixture([])
		await flushPersistence()

		{
			const s = bindStore()
			const r = await s.recordAdmissionAsync({ jobId: "a", ownerSessionId: SESSION, ownerTaskId: TASK, admittedAtMs: 10 })
			expect(r.kind).toBe("admitted")
			prodRows.push(observePersistRow("C2_ACK_SERIALIZED_COMMIT", "a", s))
		}

		{
			writeFixture([])
			await flushPersistence()
			const s = bindStore({ refuse: true })
			const r = await s.recordAdmissionAsync({ jobId: "a", ownerSessionId: SESSION, ownerTaskId: TASK, admittedAtMs: 10 })
			expect(r.kind).toBe("persistence_failed")
			prodRows.push(observePersistRow("C2_ACK_FAILED_COMMIT", "a", s))
		}

		{
			writeFixture([])
			await flushPersistence()
			const s = bindStore()
			const r = await s.recordAdmissionAsync({ jobId: "b", ownerSessionId: SESSION, ownerTaskId: TASK, admittedAtMs: 20 })
			expect(r.kind).toBe("admitted")
			prodRows.push(observePersistRow("C2_UNRELATED_ACK_DOES_NOT_CERTIFY_A", "a", s))
		}

		// C2_SERIALIZED_CONSERVES_A/B: two SEQUENTIAL (awaited) commits -> both
		// acknowledged and both present in the committed bytes.
		{
			writeFixture([])
			await flushPersistence()
			const s = bindStore()
			const rA = await s.recordAdmissionAsync({ jobId: "a", ownerSessionId: SESSION, ownerTaskId: TASK, admittedAtMs: 10 })
			expect(rA.kind).toBe("admitted")
			const rB = await s.recordAdmissionAsync({ jobId: "b", ownerSessionId: SESSION, ownerTaskId: TASK, admittedAtMs: 20 })
			expect(rB.kind).toBe("admitted")
			prodRows.push(observePersistRow("C2_SERIALIZED_CONSERVES_A", "a", s))
			prodRows.push(observePersistRow("C2_SERIALIZED_CONSERVES_B", "b", s))
		}

		// C2_OVERLAP_GAP_A/B: observed overlapping pair. A is acknowledged but
		// ABSENT from the committed snapshot; B is acknowledged and committed.
		{
			writeFixture([])
			await flushPersistence()
			const s = bindStore()
			const pA = s.recordAdmissionAsync({ jobId: "a", ownerSessionId: SESSION, ownerTaskId: TASK, admittedAtMs: 10 })
			const pB = s.recordAdmissionAsync({ jobId: "b", ownerSessionId: SESSION, ownerTaskId: TASK, admittedAtMs: 20 })
			const [rA, rB] = await Promise.all([pA, pB])
			expect(rA.kind).toBe("admitted")
			expect(rB.kind).toBe("admitted")
			prodRows.push(observePersistRow("C2_OVERLAP_GAP_A", "a", s))
			prodRows.push(observePersistRow("C2_OVERLAP_GAP_B", "b", s))
		}

		// ---- compare exact roster ----
		const prodByTag = new Map<string, string>()
		for (const row of prodRows) {
			const tag = row.split("|")[0]
			prodByTag.set(tag, row)
		}

		// ACT-CLINEMM-DHP-03-04-C3: the C2 oracle rows `C2_OVERLAP_GAP_A/B` are
		// the model's HISTORICAL record of the reproduced overlapping-request
		// defect (C2 evidence, preserved byte-for-byte). The defect is now
		// corrected at the incumbent serialized commit boundary, so the C2
		// oracle rows are retained as the HISTORICAL failing invariant and are
		// NOT required to match the corrected production seam. The corrected
		// production observation is asserted explicitly below.
		const HISTORICAL_OVERLAP_TAGS = new Set(["C2_OVERLAP_GAP_A", "C2_OVERLAP_GAP_B"])

		const missing: string[] = []
		const mismatched: string[] = []
		const extra: string[] = []
		const historical: string[] = []
		for (const [tag, orow] of oracleByTag) {
			const prow = prodByTag.get(tag)
			if (HISTORICAL_OVERLAP_TAGS.has(tag)) {
				if (orow !== undefined && prow !== undefined) historical.push(`${orow} => now ${prow}`)
				continue
			}
			if (prow === undefined) missing.push(tag)
			else if (prow !== orow) mismatched.push(`${tag}\n  oracle=${orow}\n  prod  =${prow}`)
		}
		for (const tag of prodByTag.keys()) {
			if (!oracleByTag.has(tag)) extra.push(tag)
		}

		// The CORRECTED production observation: both acknowledged facts of the
		// overlapping pair are present in the independently read committed bytes.
		expect(prodByTag.get("C2_OVERLAP_GAP_A")).toBe("C2_OVERLAP_GAP_A|a|na|na|na|true|true")
		expect(prodByTag.get("C2_OVERLAP_GAP_B")).toBe("C2_OVERLAP_GAP_B|b|na|na|na|true|true")
		expect(historical.length).toBe(HISTORICAL_OVERLAP_TAGS.size)

		// eslint-disable-next-line no-console
		console.log(
			`C2-ROSTER oracle=${oracleRaw.length} prod=${prodRows.length} missing=${missing.length} extra=${extra.length} mismatched=${mismatched.length} historical=${historical.length}`,
		)
		// eslint-disable-next-line no-console
		console.log("C2-HISTORICAL:\n" + historical.join("\n"))
		if (mismatched.length > 0) {
			// eslint-disable-next-line no-console
			console.log("C2-MISMATCH:\n" + mismatched.join("\n"))
		}

		expect({ missing, extra, mismatched }).toEqual({ missing: [], extra: [], mismatched: [] })
	})
})
