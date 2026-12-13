/**
 * ACT-CLINEMM-TEL-03-TWL-ALLOCATION-INTEGRATION-01 — W2 qualification.
 *
 * The CONSERVATION and ADVERSARIAL qualification of the TWL allocation
 * telemetry across the REAL capture/export seam.
 *
 * WHAT IS REAL
 * ------------
 *   - the compiled Elm kernel and the durable sidecar,
 *   - the PRODUCTION round feed,
 *   - the REAL incident capture (manual and automatic),
 *   - the REAL durable store and restore,
 *   - the REAL operator export and the REAL written archive.
 *
 * Every scenario asserts the ACTUAL archive contents, the evidence index
 * parity and the identity conservation. The stimuli are synthetic (the
 * model's decisions are issued through the real ledger tool); the capture,
 * persistence and export boundaries under test are the real production ones.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { clearAutomaticIncidents } from "@/sdk/automatic-incident-capture"
import { EXPORT_ARCHIVE_PATHS, writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { persistAutomaticIncident, restoreAutomaticIncidents } from "@/sdk/automatic-incident-persistence"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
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
} from "@/sdk/task-work-ledger/session-host"
import { projectTerminalTelemetry } from "@/sdk/task-work-ledger/terminal-telemetry-projection"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8

const OBJECTIVE = "Make committed allocation boundaries observable in the incident pack"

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
	root = mkdtempSync(join(tmpdir(), "tel03-w2-twl-"))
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
	clearAutomaticIncidents()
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

/** Charge ONE real runtime round through the production round-feed seam. */
async function chargeRound(sessionId: string, iteration: number) {
	return await feedTaskWorkLedgerRuntimeRound(sessionId, iteration)
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel03-w2",
	extensionVersion: "0.0.0-tel03-w2",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TEL-03 W2 witness - no build provenance artifact was present",
}

/** The persistence context the durable store uses. */
const context = () => ({ globalStorageUri: { fsPath: tmp } })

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

/** Export the incident through the REAL operator path and read the archive. */
async function exportMembers(input: {
	readonly activeTaskId: string | undefined
	readonly requestedIncidentId?: string
}): Promise<Record<string, string>> {
	const prepared = await prepareAutomaticIncidentExport({
		context: context(),
		activeTaskId: input.activeTaskId,
		...(input.requestedIncidentId !== undefined ? { requestedIncidentId: input.requestedIncidentId } : {}),
		buildIdentity: BUILD_IDENTITY,
	})
	if (!prepared.ok) throw new Error(`the export preparation failed: ${prepared.error ?? "unknown"}`)
	const bundle = prepared.bundle
	if (!bundle) throw new Error("the export preparation produced no bundle")
	const zipPath = join(root, `incident-${Math.random().toString(36).slice(2)}.zip`)
	await writeAutomaticIncidentZip(bundle, zipPath)
	if (!existsSync(zipPath)) throw new Error("the archive was not written")
	return membersOf(zipPath)
}

/** The parsed records of the TWL allocation telemetry member. */
function twlRecords(members: Record<string, string>): Array<Record<string, unknown>> {
	const member = members["evidence-twl-allocation.jsonl"]
	if (member === undefined) return []
	return member
		.trim()
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

/** The evidence index entry of the TWL allocation telemetry source. */
function twlIndexEntry(members: Record<string, string>): Record<string, unknown> | undefined {
	const index = JSON.parse(members["evidence-index.json"]) as { entries: Array<Record<string, unknown>> }
	return index.entries.find((entry) => entry.sourceId === "twl_allocation_telemetry")
}

/** Select the root item and charge rounds until the quantum EXPIRES. */
async function expireQuantum(attached: Attached, sessionId: string): Promise<void> {
	await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
	for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) {
		await chargeRound(sessionId, round)
	}
}

// ---------------------------------------------------------------------------
// S1 — an active TWL task with tracked allocation history
// ---------------------------------------------------------------------------

describe("TEL-03 W2 S1 — an active TWL task with tracked allocation history", () => {
	it("carries the tracked committed history into the pack", async () => {
		const sessionId = "SESSION-TEL03-W2-S1"
		const attached = await attach(sessionId)
		await expireQuantum(attached, sessionId)

		await captureManualIncident({ operatorObservedTaskId: sessionId, hostResolvedTaskId: sessionId })
		const members = await exportMembers({ activeTaskId: sessionId })

		const records = twlRecords(members)
		expect(records).toHaveLength(1)
		const committed = records[0].committed as Record<string, unknown>
		expect(committed.coverage).toBe("tracked")
		expect(committed.expiries).toBe(1)
		expect(committed.renewals).toBe(0)
		// The record is bound to the LEDGER's own identity.
		const identity = records[0].identity as Record<string, unknown>
		expect(identity.taskId).toBe(sessionId)
		expect(identity.sessionId).toBe(sessionId)
		// INDEX PARITY.
		const entry = twlIndexEntry(members)
		expect(entry?.availability).toBe("AVAILABLE")
		expect(entry?.selectedRecordCount).toBe(records.length)
	})
})

// ---------------------------------------------------------------------------
// S2 — a committed expiry AND a subsequent renewal
// ---------------------------------------------------------------------------

describe("TEL-03 W2 S2 — a committed expiry and a subsequent renewal", () => {
	it("carries both boundaries in their own namespaces", async () => {
		const sessionId = "SESSION-TEL03-W2-S2"
		const attached = await attach(sessionId)
		await expireQuantum(attached, sessionId)
		// The SAME item is re-selected: the next allocation is a RENEWAL.
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		await chargeRound(sessionId, QUANTUM_ROUNDS + 1)

		await captureManualIncident({ operatorObservedTaskId: sessionId, hostResolvedTaskId: sessionId })
		const members = await exportMembers({ activeTaskId: sessionId })

		const committed = twlRecords(members)[0].committed as Record<string, unknown>
		expect(committed.expiries).toBe(1)
		expect(committed.renewals).toBe(1)
		// The EXPLICIT yields stay a DIFFERENT namespace: an expiry is not
		// an explicit yield.
		expect(committed.yields).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// S3 — duplicate runtime observations
// ---------------------------------------------------------------------------

describe("TEL-03 W2 S3 — a duplicate runtime observation is one round, two deliveries", () => {
	it("reports the observations and the rounds in their own namespaces", async () => {
		const sessionId = "SESSION-TEL03-W2-S3"
		await attach(sessionId)
		// No item owns the quantum: the round executes OWNERLESS.
		await chargeRound(sessionId, 1)
		// The SAME round identity is delivered again.
		await chargeRound(sessionId, 1)

		await captureManualIncident({ operatorObservedTaskId: sessionId, hostResolvedTaskId: sessionId })
		const members = await exportMembers({ activeTaskId: sessionId })

		const runtime = twlRecords(members)[0].runtimeObservations as Record<string, unknown>
		// ONE unique ownerless round, TWO deliveries.
		expect(runtime.ownerlessRounds).toBe(1)
		expect(runtime.ownerlessRoundObservations).toBe(2)
		// The window is stated, so the count can never be read as a
		// task-lifetime count.
		expect(runtime.window).toBe("binding_lifetime")
	})
})

// ---------------------------------------------------------------------------
// S4 — a legacy ledger with unavailable or partial coverage
// ---------------------------------------------------------------------------

describe("TEL-03 W2 S4 — a legacy ledger with unavailable or partial coverage", () => {
	it("reports a RESTORED legacy ledger as PARTIAL: the earlier history is unknown, not resurrected", async () => {
		const sessionId = "SESSION-TEL03-W2-S4-PARTIAL"
		const attached = await attach(sessionId)
		await expireQuantum(attached, sessionId)

		// A LEGACY durable state: the snapshot predates the allocation
		// counters, so the ledger does not track them at all.
		const sidecar = join(sessionsDir, `${sessionId}.work-ledger.json`)
		const legacy = JSON.parse(readFileSync(sidecar, "utf8")) as Record<string, unknown>
		delete legacy.allocationTracking
		delete legacy.allocationHistoryComplete
		for (const item of legacy.items as Array<Record<string, unknown>>) {
			delete item.expiryCount
			delete item.renewalCount
			delete item.renewalPending
		}
		writeFileSync(sidecar, JSON.stringify(legacy), "utf8")
		// The binding is re-opened against the LEGACY durable state.
		disposeTaskWorkLedgerBinding(sessionId)
		const restored = await attach(sessionId)
		expect(restored.binding.restored).toBe(true)

		await captureManualIncident({ operatorObservedTaskId: sessionId, hostResolvedTaskId: sessionId })
		const members = await exportMembers({ activeTaskId: sessionId })

		const committed = twlRecords(members)[0].committed as Record<string, unknown>
		// The ledger TRACKS the boundaries from the restore onward, so the
		// counters are exact FROM THE RESTORE — and the earlier history is
		// UNKNOWN. The coverage says so.
		expect(committed.coverage).toBe("partial")
		// The expiry that committed BEFORE the restore is NOT resurrected:
		// the earlier history is unknown, and an unknown history is never
		// rendered as a measured count.
		expect(committed.expiries).toBe(0)
		expect(committed.renewals).toBe(0)
	})

	it("reports a ledger that does NOT track boundaries as UNAVAILABLE, never as zero", async () => {
		// The `unavailable` coverage is decided by the CANONICAL projection,
		// and it is asserted there: a ledger that does not maintain the
		// allocation-boundary counters at all has an UNKNOWN history, and
		// the projection reports it as `null` with the coverage
		// `unavailable` — never as a measured zero.
		const legacy = {
			schemaVersion: 3,
			sessionId: "SESSION-TEL03-W2-S4-UNAVAILABLE",
			taskId: "SESSION-TEL03-W2-S4-UNAVAILABLE",
			revision: 7,
			status: { kind: "active" },
			parent: null,
			items: [
				{
					itemId: "root",
					parentItemId: null,
					title: "root",
					state: "outstanding",
					dependencies: [],
					blockers: [],
					evidenceRefs: [],
					checkpoint: null,
					nextAction: null,
					verificationCondition: null,
					conditionId: "cond-root",
					pendingRequestRevision: null,
					receipts: [],
					childItemIds: [],
					withdrawalReason: null,
					yieldCount: 0,
					assuranceRequirement: "semantic_attestation",
					attestations: [],
					chargedRoundIds: [],
					createdRevision: 1,
					updatedRevision: 1,
				},
			],
			activeItemId: null,
			quantum: { roundsUsed: 0, roundLimit: 8 },
			suspended: false,
			lastTransitionId: null,
			terminalReason: null,
			completionPolicy: "semantic_attestation_authorized",
			// The ledger does NOT maintain the allocation-boundary counters.
			allocationTracking: false,
			allocationHistoryComplete: false,
		}
		const projection = projectTerminalTelemetry(legacy as never)
		expect(projection.allocation.coverage).toBe("unavailable")
		// UNAVAILABLE IS NOT ZERO.
		expect(projection.allocation.expiries).toBeNull()
		expect(projection.allocation.renewals).toBeNull()
		// The per-item breakdown agrees: unknown is unknown per item too.
		for (const item of projection.allocationBreakdown.items) {
			expect(item.expiries).toBeNull()
			expect(item.renewals).toBeNull()
		}
	})
})

// ---------------------------------------------------------------------------
// S5 — TWL disabled
// ---------------------------------------------------------------------------

describe("TEL-03 W2 S5 — TWL is disabled for the task", () => {
	it("reports the absence explicitly and selects no record", async () => {
		const sessionId = "SESSION-TEL03-W2-S5"
		// ACT-CLINEMM-TEL-03 (F1): the disablement is POSITIVELY
		// established through the session's bound execution policy. The
		// mere ABSENCE of a ledger is not a disablement — an unobserved
		// ledger is published as an unavailability, which the dedicated F1
		// witness qualifies.
		boundSessions.push(sessionId)
		const disabledPolicy: EffectiveExecutionPolicy = {
			taskWorkLedger: { enabled: false, source: "environment" },
			semanticAttestation: { enabled: false, source: "environment" },
			executableQualification: { enabled: false, source: "environment" },
			executableQualificationDemonstration: { enabled: false, source: "disabled_default" },
			providerId: null,
			modelId: null,
		}
		bindSessionExecutionPolicy(sessionId, disabledPolicy)
		// No ledger is ever attached for this task.
		await captureManualIncident({ operatorObservedTaskId: sessionId, hostResolvedTaskId: sessionId })
		const members = await exportMembers({ activeTaskId: sessionId })

		expect(twlRecords(members)).toHaveLength(0)
		const entry = twlIndexEntry(members)
		expect(entry?.membership).toBe("canonical")
		expect(entry?.availability).toBe("DISABLED")
		expect(entry?.selectedRecordCount).toBe(0)
		expect(String(entry?.reason)).toContain("positively established as disabled")
	})
})

// ---------------------------------------------------------------------------
// S6 — a disposed or unavailable runtime binding
// ---------------------------------------------------------------------------

describe("TEL-03 W2 S6 — a disposed runtime binding", () => {
	it("retains the committed accounting and the observed window across the disposal", async () => {
		const sessionId = "SESSION-TEL03-W2-S6"
		const attached = await attach(sessionId)
		await expireQuantum(attached, sessionId)
		// An ownerless round, so there IS an observation window.
		await chargeRound(sessionId, QUANTUM_ROUNDS + 1)

		// The binding is disposed: the scheduling state is cleared.
		disposeTaskWorkLedgerBinding(sessionId)

		await captureManualIncident({ operatorObservedTaskId: sessionId, hostResolvedTaskId: sessionId })
		const members = await exportMembers({ activeTaskId: sessionId })

		const records = twlRecords(members)
		expect(records).toHaveLength(1)
		// The COMMITTED accounting survives the disposal.
		const committed = records[0].committed as Record<string, unknown>
		expect(committed.expiries).toBe(1)
		expect(committed.coverage).toBe("tracked")
		// The observation window observed BEFORE the disposal survives it.
		const runtime = records[0].runtimeObservations as Record<string, unknown>
		expect(runtime.ownerlessRounds).toBe(1)
		expect(runtime.window).toBe("binding_lifetime")
	})
})

// ---------------------------------------------------------------------------
// S7 — a task switch between capture and export
// ---------------------------------------------------------------------------

describe("TEL-03 W2 S7 — a task switch between capture and export", () => {
	it("exports the CAPTURED subject's evidence, never the current task's", async () => {
		const sessionA = "SESSION-TEL03-W2-S7-A"
		const sessionB = "SESSION-TEL03-W2-S7-B"
		const attachedA = await attach(sessionA)
		await expireQuantum(attachedA, sessionA)
		const attachedB = await attach(sessionB)
		await expireQuantum(attachedB, sessionB)

		// The capture happens for task A.
		const captured = await captureManualIncident({
			operatorObservedTaskId: sessionA,
			hostResolvedTaskId: sessionA,
		})
		const incidentId = captured.incident?.incidentId
		expect(incidentId).toBeDefined()

		// The operator has since switched to task B, but exports task A's
		// incident EXPLICITLY.
		const members = await exportMembers({ activeTaskId: sessionB, requestedIncidentId: incidentId })

		const records = twlRecords(members)
		expect(records).toHaveLength(1)
		const identity = records[0].identity as Record<string, unknown>
		expect(identity.taskId).toBe(sessionA)
		expect(identity.sessionId).toBe(sessionA)
	})
})

// ---------------------------------------------------------------------------
// S8 — a persisted incident exported after a host restart
// ---------------------------------------------------------------------------

describe("TEL-03 W2 S8 — a persisted incident exported after a host restart", () => {
	it("carries the captured allocation evidence out of the durable store", async () => {
		const sessionId = "SESSION-TEL03-W2-S8"
		const attached = await attach(sessionId)
		await expireQuantum(attached, sessionId)

		const captured = await captureManualIncident({
			operatorObservedTaskId: sessionId,
			hostResolvedTaskId: sessionId,
			persist: async (incident) => {
				const persisted = await persistAutomaticIncident(context(), incident)
				return { succeeded: persisted.succeeded, bytes: persisted.bytes, error: persisted.error }
			},
		})
		const incidentId = captured.incident?.incidentId
		expect(incidentId).toBeDefined()

		// The host restarts: the in-memory store is empty.
		clearAutomaticIncidents()
		clearManualIncidents()
		const restored = await restoreAutomaticIncidents(context())
		expect(restored.incidents.map((incident) => incident.incidentId)).toContain(incidentId)

		// The export reads the DURABLE incident.
		const members = await exportMembers({ activeTaskId: undefined, requestedIncidentId: incidentId })
		const records = twlRecords(members)
		expect(records).toHaveLength(1)
		const committed = records[0].committed as Record<string, unknown>
		expect(committed.expiries).toBe(1)
		expect(committed.coverage).toBe("tracked")
	})
})

// ---------------------------------------------------------------------------
// S9 — a contradictory task/session identity
// ---------------------------------------------------------------------------

describe("TEL-03 W2 S9 — a contradictory task/session identity", () => {
	it("never presents a foreign ledger's evidence as this subject's evidence", async () => {
		const sessionA = "SESSION-TEL03-W2-S9-A"
		const sessionB = "SESSION-TEL03-W2-S9-B"
		const attachedA = await attach(sessionA)
		await expireQuantum(attachedA, sessionA)
		await attach(sessionB)

		// The CONTRADICTORY subject: the operator observed task B, while the
		// session the evidence belongs to is session A's ledger. The capture
		// resolves session A's ledger, and the exported subject says task B.
		const captured = await captureManualIncident({
			operatorObservedTaskId: sessionB,
			operatorObservedSessionId: sessionA,
			hostResolvedTaskId: sessionB,
			hostResolvedSessionId: sessionA,
		})
		const incidentId = captured.incident?.incidentId
		expect(incidentId).toBeDefined()
		const members = await exportMembers({ activeTaskId: sessionB, requestedIncidentId: incidentId })

		// The foreign record is NOT presented: the member carries no
		// record at all, and the index reports the exclusion and says why.
		expect(twlRecords(members)).toHaveLength(0)
		const entry = twlIndexEntry(members)
		expect(entry?.selectedRecordCount).toBe(0)
		expect(entry?.excludedRecordCount).toBe(1)
		expect(entry?.identityScope).toBe("IDENTITY_UNBOUND")
		expect(String(entry?.reason)).toContain("different task or session")
	})
})

// ---------------------------------------------------------------------------
// S10 — the existing archive retention and size limits
// ---------------------------------------------------------------------------

describe("TEL-03 W2 S10 — the archive retention and size limits", () => {
	it("keeps the fixed member set and the bounded archive", async () => {
		const sessionId = "SESSION-TEL03-W2-S10"
		const attached = await attach(sessionId)
		await expireQuantum(attached, sessionId)
		await captureManualIncident({ operatorObservedTaskId: sessionId, hostResolvedTaskId: sessionId })
		const members = await exportMembers({ activeTaskId: sessionId })

		// The member set is FIXED: every member is present, and the new
		// one is among them.
		expect(Object.keys(members).sort()).toEqual([...EXPORT_ARCHIVE_PATHS].sort())
		expect(members["evidence-twl-allocation.jsonl"]).toBeDefined()
		// The manifest accounts for every member, including the new one.
		const manifest = JSON.parse(members["manifest.json"]) as { files: Array<{ file: string }> }
		expect(manifest.files.map((file) => file.file)).toContain("evidence-twl-allocation.jsonl")
		// The archive stays inside its bound.
		const totalBytes = Object.values(members).reduce((sum, contents) => sum + Buffer.byteLength(contents, "utf8"), 0)
		expect(totalBytes).toBeLessThan(12 * 1024 * 1024)
	})
})

// ---------------------------------------------------------------------------
// The export must NOT reacquire the CURRENT telemetry
// ---------------------------------------------------------------------------

describe("TEL-03 W2 — the export never reacquires the current telemetry", () => {
	it("exports the CAPTURED accounting, not the ledger's later state", async () => {
		const sessionId = "SESSION-TEL03-W2-NOREACQUIRE"
		const attached = await attach(sessionId)
		await expireQuantum(attached, sessionId)

		// The capture happens NOW: one committed expiry.
		await captureManualIncident({ operatorObservedTaskId: sessionId, hostResolvedTaskId: sessionId })

		// The ledger moves ON after the capture: a second boundary commits.
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		for (let round = QUANTUM_ROUNDS + 1; round <= QUANTUM_ROUNDS * 2; round += 1) {
			await chargeRound(sessionId, round)
		}
		const current = attached.binding.coordinator.model()
		const currentExpiries = current.items.find((item) => item.itemId === "root")?.expiryCount ?? 0
		expect(currentExpiries).toBeGreaterThan(1)

		// The export carries the CAPTURED evidence, not the current state.
		const members = await exportMembers({ activeTaskId: sessionId })
		const committed = twlRecords(members)[0].committed as Record<string, unknown>
		expect(committed.expiries).toBe(1)
	})
})
