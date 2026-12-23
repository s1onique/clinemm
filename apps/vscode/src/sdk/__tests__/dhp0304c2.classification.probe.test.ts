/**
 * ACT-CLINEMM-DHP-03-04-C2-DECODER-AND-PERSISTENCE-CONSERVATION-CLOSURE-01 — R1
 *
 * REAL-SEAM CLASSIFICATION DISCRIMINATOR for the persisted-lifecycle record
 * projection.
 *
 * The load-bearing question: from ONE raw persisted artifact, are the three
 * semantic categories DISJOINT at the real restore seam?
 *   1. independently valid ADMISSION          -> admission fact ONLY
 *   2. independently valid incumbent TERMINAL -> disposition ONLY
 *   3. malformed / unrecognized entry          -> NEITHER (unestablished)
 *
 * Asserted against the REAL production class `createDurableJobLifecycleStore`
 * restored from the COMMITTED BYTES of the incumbent `StateManager`
 * file-backed global state — never a copied projection.
 *
 * BOUNDARY: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM over an isolated temporary
 * data directory. NEVER LIVE: no network, no provider, no real command.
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
const SESSION = "session-dhp0304-c2"
const TASK = "task-dhp0304-c2"

let committedGlobalStatePath = ""

function readCommitted(): any[] {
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

/** A store restored from the COMMITTED BYTES (the independent reader). */
function bindFromCommitted(options?: { recover?: boolean; maxRecords?: number }) {
	return createDurableJobLifecycleStore({
		readPersisted: () => readCommitted() as never,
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
		recoverOnConstruction: options?.recover,
		maxRecords: options?.maxRecords,
		now: () => 1000,
	})
}

async function flushPersistence() {
	for (let i = 0; i < 5; i++) {
		await StateManager.get().flushPendingState()
		await new Promise((resolve) => setTimeout(resolve, 0))
	}
}

function writeFixture(records: unknown[]) {
	StateManager.get().setGlobalState(DURABLE_KEY as never, records as never)
}

const VALID_ADMISSION = {
	recordKind: "admission",
	jobId: "cmd_c2_valid_admission",
	ownerSessionId: SESSION,
	ownerTaskId: TASK,
	admissionIdentity: "permit-c2",
	admittedAtMs: 5,
	reexecutionAllowed: false,
}

const VALID_LEGACY_DISPOSITION = {
	jobId: "cmd_c2_legacy_disposition",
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
}

/** MALFORMED admission claim: recordKind admission but missing admittedAtMs. */
const MALFORMED_ADMISSION_CLAIM = {
	recordKind: "admission",
	jobId: "cmd_c2_malformed_admission",
	ownerSessionId: SESSION,
}

describe("DHP-03-04-C2 — persisted-record classification discriminator (R1)", () => {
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
		const isolatedHomeDir = mkdtempSync(join(tmpdir(), "dhp0304-c2-"))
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

	it("R1-A: a MALFORMED admission claim establishes NEITHER an admission fact NOR a disposition", async () => {
		writeFixture([MALFORMED_ADMISSION_CLAIM])
		await flushPersistence()

		const rebuilt = bindFromCommitted({ recover: true })

		// It is NOT a valid admission fact.
		expect(rebuilt.admissionFor("cmd_c2_malformed_admission")).toBeUndefined()
		// It must ALSO NOT be projected as a terminal disposition.
		expect(rebuilt.get("cmd_c2_malformed_admission")).toBeUndefined()
	})

	it("R1-B: from ONE mixed artifact the three categories stay disjoint and valid facts are conserved", async () => {
		writeFixture([VALID_ADMISSION, VALID_LEGACY_DISPOSITION, MALFORMED_ADMISSION_CLAIM])
		await flushPersistence()

		const rebuilt = bindFromCommitted({ recover: true })

		// 1. valid admission -> admission ONLY, never a disposition.
		expect(rebuilt.admissionFor("cmd_c2_valid_admission")?.admission.admissionIdentity).toBe("permit-c2")
		expect(rebuilt.get("cmd_c2_valid_admission")).toBeUndefined()

		// 2. valid legacy disposition -> disposition ONLY, never an admission.
		expect(rebuilt.get("cmd_c2_legacy_disposition")?.receiptSettled).toBe(true)
		expect(rebuilt.get("cmd_c2_legacy_disposition")?.executionOutcome).toBe("exited")
		expect(rebuilt.admissionFor("cmd_c2_legacy_disposition")).toBeUndefined()

		// 3. malformed admission claim -> NEITHER fact.
		expect(rebuilt.admissionFor("cmd_c2_malformed_admission")).toBeUndefined()
		expect(rebuilt.get("cmd_c2_malformed_admission")).toBeUndefined()
	})
})
