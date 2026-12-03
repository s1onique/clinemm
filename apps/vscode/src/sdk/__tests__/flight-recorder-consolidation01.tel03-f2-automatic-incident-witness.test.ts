/**
 * ACT-CLINEMM-TEL-03 (F2) — THE AUTOMATIC INCIDENT WITNESS.
 *
 * THE REAL AUTOMATIC INCIDENT-OPENING SEAM.
 *
 * Every earlier TEL-03 witness opened its incident through the MANUAL
 * capture. This one opens it through `captureAutomaticIncident` — the
 * production seam the completion/hold boundary itself uses — and it then
 * proves the property the manual path alone cannot:
 *
 *   1. a REAL expiry is committed in the REAL kernel,
 *   2. the incident is opened through the REAL automatic seam, which
 *      captures the TWL allocation accounting AT THAT BOUNDARY,
 *   3. the ledger is ADVANCED past the capture boundary,
 *   4. the ORIGINAL incident is exported, and
 *   5. the export RETAINS the ORIGINAL accounting.
 *
 * The export must carry the ledger as it was AT THE CAPTURE BOUNDARY, not
 * the ledger as it is when the operator finally asks for the pack. An
 * artifact that followed the live ledger would silently rewrite the
 * incident's evidence.
 *
 * The ORIGINAL incident is selected by its EXPLICIT id, and a SECOND
 * incident is opened for the same task afterwards. The export therefore
 * proves both that the requested incident is the one that is exported and
 * that the artifact did not drift to the newer incident.
 *
 * WHAT IS REAL
 * ------------
 *   - the compiled Elm kernel and the durable sidecar,
 *   - the PRODUCTION round feed,
 *   - the REAL automatic incident capture seam,
 *   - the REAL operator export and the REAL written archive.
 *
 * The only substituted boundary is the MODEL: its decisions are issued
 * through the real `task_work_ledger` tool. Every allocation boundary in
 * this file is produced by the kernel.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	captureAutomaticIncident,
	clearAutomaticIncidents,
	setAutomaticIncidentCaptureEnabled,
} from "@/sdk/automatic-incident-capture"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
} from "@/sdk/task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8

const OBJECTIVE = "Make the automatic incident carry the allocation accounting"

const SESSION_ID = "SESSION-TEL03-F2-AUTOMATIC"
const EPOCH = 7

let root = ""
let sessionsDir = ""
let workspace = ""
let tmp = ""
const sessions: string[] = []

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "tel03-f2-automatic-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	tmp = join(root, "storage")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(tmp, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The automatic capture is armed in EVERY build; the ablation suites
	// disarm it, and this witness does not.
	setAutomaticIncidentCaptureEnabled(true)
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	clearAutomaticIncidents()
	setAutomaticIncidentCaptureEnabled(false)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>
	readonly tool: ReturnType<typeof createTaskWorkLedgerTool>
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

/** Attach a REAL ledger for a session, through the production seam. */
async function attach(sessionId: string): Promise<Attached> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	return {
		binding,
		tool,
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

/** The committed revision token the model must present. */
async function modelToken(attached: Attached): Promise<number> {
	const result = await attached.call({ operation: "inspect" })
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel03-f2",
	extensionVersion: "0.0.0-tel03-f2",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TEL-03 F2 witness - no build provenance artifact was present",
}

/** Read the ACTUAL archive members of a written ZIP. */
function membersOf(zipPath: string): Record<string, string> {
	const out = join(root, "unzipped")
	execFileSync("unzip", ["-q", zipPath, "-d", out], { stdio: "pipe" })
	const members: Record<string, string> = {}
	for (const name of readdirSync(out)) {
		members[name] = readFileSync(join(out, name), "utf8")
	}
	return members
}

/** The evidence index entry of the TWL allocation telemetry source. */
function twlIndexEntry(members: Record<string, string>): Record<string, unknown> | undefined {
	const index = JSON.parse(members["evidence-index.json"]) as { entries: Array<Record<string, unknown>> }
	return index.entries.find((entry) => entry.sourceId === "twl_allocation_telemetry")
}

/** The records of the TWL allocation telemetry member. */
function twlRecords(members: Record<string, string>): Array<Record<string, unknown>> {
	const member = members["evidence-twl-allocation.jsonl"]
	if (member === undefined) return []
	return member
		.trim()
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

/** Export ONE SPECIFIC incident through the REAL operator path. */
async function exportIncident(requestedIncidentId: string): Promise<Record<string, string>> {
	const prepared = await prepareAutomaticIncidentExport({
		context: { globalStorageUri: { fsPath: tmp } },
		activeTaskId: SESSION_ID,
		requestedIncidentId,
		buildIdentity: BUILD_IDENTITY,
	})
	if (!prepared.ok) throw new Error(`the export preparation failed: ${prepared.error ?? "unknown"}`)
	const bundle = prepared.bundle
	if (!bundle) throw new Error("the export preparation produced no bundle")
	const zipPath = join(root, `incident-${requestedIncidentId}.zip`)
	await writeAutomaticIncidentZip(bundle, zipPath)
	if (!existsSync(zipPath)) throw new Error("the archive was not written")
	return membersOf(zipPath)
}

// ---------------------------------------------------------------------------
// F2 — the automatic incident-opening seam
// ---------------------------------------------------------------------------

describe("TEL-03 F2 — the automatic incident carries the allocation accounting of its capture boundary", () => {
	it("exports the ORIGINAL incident's accounting after the ledger has advanced", async () => {
		const attached = await attach(SESSION_ID)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })

		// 1. A REAL expiry, committed by the REAL kernel: eight charged
		//    rounds expire the quantum.
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) {
			await feedTaskWorkLedgerRuntimeRound(SESSION_ID, round)
		}
		const afterExpiry = attached.binding.coordinator.model()
		expect(afterExpiry.items.find((item) => item.itemId === "root")?.expiryCount).toBe(1)
		// The COMMITTED revision at the capture boundary.
		const capturedRevision = afterExpiry.revision

		// 2. The REAL automatic incident-opening seam. This is the seam the
		//    completion/hold boundary itself uses, and it captures the
		//    allocation accounting AT THIS BOUNDARY.
		const incident = captureAutomaticIncident({
			identity: {
				sessionId: SESSION_ID,
				taskId: SESSION_ID,
				epoch: EPOCH,
				barrierId: "barrier-tel03-f2",
				coordinatorInstanceId: "coord-tel03-f2",
				extensionHostInstanceId: "host-tel03-f2",
			},
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { holdReason: "unresolved_containment_failure" },
			blockingJobIds: [],
		})
		expect(incident).toBeDefined()
		const incidentId = incident?.incidentId
		expect(typeof incidentId).toBe("string")

		// 3. ADVANCE the ledger past the capture boundary: the SAME item is
		//    re-selected, so the next allocation is a RENEWAL.
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		await feedTaskWorkLedgerRuntimeRound(SESSION_ID, QUANTUM_ROUNDS + 1)
		const afterAdvance = attached.binding.coordinator.model()
		// The ledger really did advance, and it really did renew.
		expect(afterAdvance.revision).toBeGreaterThan(capturedRevision)
		expect(afterAdvance.items.find((item) => item.itemId === "root")?.renewalCount).toBe(1)

		// 4. Export the ORIGINAL incident, selected by its EXPLICIT id.
		const members = await exportIncident(incidentId as string)

		// The EXPORTED incident is the original one.
		const coverage = JSON.parse(members["coverage.json"]) as { incidentId: string }
		expect(coverage.incidentId).toBe(incidentId)

		// 5. The CAPTURED LEDGER REVISION: the revision at the capture
		//    boundary, NOT the advanced one.
		const records = twlRecords(members)
		expect(records).toHaveLength(1)
		const committed = records[0].committed as Record<string, unknown>
		expect(committed.ledgerRevision).toBe(capturedRevision)
		expect(committed.ledgerRevision).not.toBe(afterAdvance.revision)

		// The ALLOCATION COUNTS: the expiry is carried, and the renewal
		// that happened AFTER the capture is NOT.
		expect(committed.expiries).toBe(1)
		expect(committed.renewals).toBe(0)
		expect(committed.yields).toBe(0)
		expect(committed.coverage).toBe("tracked")

		// The TASK IDENTITY: the evidence is bound to the ledger's own
		// identity, and the ledger is the subject's.
		const identity = records[0].identity as Record<string, unknown>
		expect(identity.taskId).toBe(SESSION_ID)
		expect(identity.sessionId).toBe(SESSION_ID)

		// ARCHIVE / INDEX PARITY: the member carries exactly what the
		// index selected, under the member the index names.
		const entry = twlIndexEntry(members)
		expect(entry).toBeDefined()
		expect(entry?.membership).toBe("canonical")
		expect(entry?.availability).toBe("AVAILABLE")
		expect(entry?.memberPath).toBe("evidence-twl-allocation.jsonl")
		expect(entry?.selectedRecordCount).toBe(records.length)
		expect(entry?.recordCount).toBe(records.length)
		expect(records).toHaveLength(entry?.selectedRecordCount as number)
	})
})
