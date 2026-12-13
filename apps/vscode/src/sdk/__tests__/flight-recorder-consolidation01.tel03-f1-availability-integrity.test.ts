/**
 * ACT-CLINEMM-TEL-03 (F1) — AVAILABILITY INTEGRITY.
 *
 * THE ABSENCE OF A RETAINED SNAPSHOT IS NOT A DISABLEMENT.
 *
 * The pre-correction capture/inventory boundary reported the TWL allocation
 * telemetry source as `DISABLED` whenever no ledger snapshot was captured.
 * That verdict asserts a FACT the evidence never established: a ledger that
 * was never attached, or whose retained snapshot was evicted, was published
 * as if the Task Work Ledger had been switched off for the subject.
 *
 * This witness drives the REAL capture and export seams and asserts the
 * corrected classification:
 *
 *   - an UNOBSERVED ledger is NOT `DISABLED`,
 *   - an EVICTED ledger is NOT `DISABLED`,
 *   - a POSITIVELY ENABLED but unobserved ledger is `ENABLED_NO_EVENTS`,
 *   - a POSITIVELY DISABLED ledger is STILL `DISABLED`.
 *
 * WHAT IS REAL
 * ------------
 *   - the compiled Elm kernel and the durable sidecar,
 *   - the PRODUCTION round feed,
 *   - the REAL incident capture, the REAL operator export and the REAL
 *     written archive,
 *   - the REAL session execution policy authority.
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
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { clearManualIncidents } from "@/sdk/manual-incident-capture"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	type EffectiveExecutionPolicy,
} from "@/sdk/task-work-ledger/activation-policy"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	forgetRetainedTerminalTelemetrySnapshots,
} from "@/sdk/task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8

const OBJECTIVE = "Make the allocation telemetry's availability truthful"

let root = ""
let sessionsDir = ""
let workspace = ""
let tmp = ""
const sessions: string[] = []
const boundSessions: string[] = []

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "tel03-f1-availability-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	tmp = join(root, "storage")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(tmp, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	for (const sessionId of boundSessions.splice(0)) clearSessionExecutionPolicy(sessionId)
	forgetRetainedTerminalTelemetrySnapshots()
	clearManualIncidents()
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

/**
 * ESTABLISH the session's execution policy.
 *
 * This is the REAL authority seam: a bound, session-scoped decision is what
 * makes "the ledger was off" a POSITIVE fact rather than an absence.
 */
function establishPolicy(sessionId: string, taskWorkLedgerEnabled: boolean): void {
	boundSessions.push(sessionId)
	const policy: EffectiveExecutionPolicy = {
		taskWorkLedger: { enabled: taskWorkLedgerEnabled, source: "environment" },
		semanticAttestation: { enabled: false, source: "environment" },
		executableQualification: { enabled: false, source: "environment" },
		executableQualificationDemonstration: { enabled: false, source: "disabled_default" },
		providerId: null,
		modelId: null,
	}
	bindSessionExecutionPolicy(sessionId, policy)
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel03-f1",
	extensionVersion: "0.0.0-tel03-f1",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TEL-03 F1 witness - no build provenance artifact was present",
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

/** Capture the incident and export it through the REAL operator path. */
async function captureAndExport(activeTaskId: string): Promise<Record<string, string>> {
	const { captureManualIncident } = await import("@/sdk/manual-incident-capture")
	await captureManualIncident({ operatorObservedTaskId: activeTaskId, hostResolvedTaskId: activeTaskId })
	const prepared = await prepareAutomaticIncidentExport({
		context: { globalStorageUri: { fsPath: tmp } },
		activeTaskId,
		buildIdentity: BUILD_IDENTITY,
	})
	if (!prepared.ok) throw new Error(`the export preparation failed: ${prepared.error ?? "unknown"}`)
	const bundle = prepared.bundle
	if (!bundle) throw new Error("the export preparation produced no bundle")
	const zipPath = join(root, "incident.zip")
	await writeAutomaticIncidentZip(bundle, zipPath)
	if (!existsSync(zipPath)) throw new Error("the archive was not written")
	return membersOf(zipPath)
}

// ---------------------------------------------------------------------------
// F1-1 — an UNOBSERVED ledger is not a DISABLED ledger
// ---------------------------------------------------------------------------

describe("TEL-03 F1 — an unobserved ledger is not published as DISABLED", () => {
	it("publishes an explicit unavailability instead of a disablement verdict", async () => {
		const sessionId = "SESSION-TEL03-F1-UNOBSERVED"
		// No ledger is ever attached, and no execution policy was ever
		// established for the subject: the ledger's state was NOT OBSERVED.
		const members = await captureAndExport(sessionId)

		const entry = twlIndexEntry(members)
		expect(entry).toBeDefined()
		expect(entry?.membership).toBe("canonical")
		// The defect: this used to be "DISABLED".
		expect(entry?.availability).not.toBe("DISABLED")
		expect(entry?.availability).toBe("LIVE_UNOBSERVABLE")
		expect(entry?.selectedRecordCount).toBe(0)
		expect(entry?.recordCount).toBe(0)
		// The reason states the truth: the absence does not establish that
		// the ledger was disabled.
		expect(String(entry?.reason)).toContain("does not establish that the Task Work Ledger was disabled")
		// The member is present and EMPTY: the gap is explicit, never a
		// silently missing collector.
		expect(members["evidence-twl-allocation.jsonl"]).toBeDefined()
		expect(twlRecords(members)).toHaveLength(0)
	})
})

// ---------------------------------------------------------------------------
// F1-2 — an EVICTED ledger is not a DISABLED ledger
// ---------------------------------------------------------------------------

describe("TEL-03 F1 — an evicted ledger is not published as DISABLED", () => {
	it("publishes an explicit unavailability once the retained snapshot is gone", async () => {
		const sessionId = "SESSION-TEL03-F1-EVICTED"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) {
			await feedTaskWorkLedgerRuntimeRound(sessionId, round)
		}
		// The binding is disposed and its RETAINED snapshot is dropped: the
		// ledger existed, but its state is no longer observable.
		disposeTaskWorkLedgerBinding(sessionId)
		forgetRetainedTerminalTelemetrySnapshots()

		const members = await captureAndExport(sessionId)

		const entry = twlIndexEntry(members)
		expect(entry).toBeDefined()
		expect(entry?.availability).not.toBe("DISABLED")
		expect(entry?.availability).toBe("LIVE_UNOBSERVABLE")
		expect(entry?.selectedRecordCount).toBe(0)
		expect(String(entry?.reason)).toContain("does not establish that the Task Work Ledger was disabled")
	})
})

// ---------------------------------------------------------------------------
// F1-3 — a POSITIVELY ENABLED but unobserved ledger
// ---------------------------------------------------------------------------

describe("TEL-03 F1 — a positively enabled but unobserved ledger", () => {
	it("publishes ENABLED_NO_EVENTS, never a disablement verdict", async () => {
		const sessionId = "SESSION-TEL03-F1-ENABLED"
		// The ledger was POSITIVELY established as enabled, but no snapshot
		// of it was ever observed.
		establishPolicy(sessionId, true)

		const members = await captureAndExport(sessionId)

		const entry = twlIndexEntry(members)
		expect(entry).toBeDefined()
		expect(entry?.availability).not.toBe("DISABLED")
		expect(entry?.availability).toBe("ENABLED_NO_EVENTS")
		expect(entry?.armed).toBe(true)
		expect(entry?.selectedRecordCount).toBe(0)
		expect(String(entry?.reason)).toContain("positively established as enabled")
	})
})

// ---------------------------------------------------------------------------
// F1-4 — a POSITIVELY DISABLED ledger keeps the explicit DISABLED verdict
// ---------------------------------------------------------------------------

describe("TEL-03 F1 — a positively disabled ledger keeps the DISABLED verdict", () => {
	it("publishes DISABLED exactly where the disablement is established", async () => {
		const sessionId = "SESSION-TEL03-F1-DISABLED"
		// The ledger was POSITIVELY established as disabled: the session's
		// bound execution policy says so.
		establishPolicy(sessionId, false)

		const members = await captureAndExport(sessionId)

		const entry = twlIndexEntry(members)
		expect(entry).toBeDefined()
		expect(entry?.availability).toBe("DISABLED")
		expect(entry?.armed).toBe(false)
		expect(entry?.selectedRecordCount).toBe(0)
		expect(String(entry?.reason)).toContain("positively established as disabled")
	})
})
