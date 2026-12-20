/**
 * ACT-CLINEMM-TDP-02-C2 — composed timeline qualification closure.
 *
 * EVIDENCE CLASS:
 *   - SYNTHETIC (pure module + pure builder composition tests), and
 *   - REAL_PRODUCTION_SEAM (real session-host binding, real compiled Elm
 *     kernel, real durable sidecar, real manual capture + automatic export ZIP).
 *
 * The synthetic stimulus is harmless; no raw task data, provider call or GUI.
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import {
	buildTwlAllocationEvidence,
	TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE,
	TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_BUDGET,
	TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_SNAPSHOT,
	twlAllocationTimelineUnavailableReason,
} from "@/sdk/task-work-ledger/allocation-evidence"
import {
	applyEvolutionTimelineBudget,
	createTwlEvolutionTimelineRecorder,
	exactUtf8ByteLength,
} from "@/sdk/task-work-ledger/evolution-timeline"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	forgetRetainedEvolutionTimelines,
} from "@/sdk/task-work-ledger/session-host"
import { projectTerminalTelemetry } from "@/sdk/task-work-ledger/terminal-telemetry-projection"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const OBJECTIVE = "Make the composed evolution timeline observable in the incident pack"
const SECRET_TITLE = "SECRET model-authored title canary"
const SECRET_ID = "model-authored-item-canary"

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
	root = mkdtempSync(join(tmpdir(), "tdp02c2-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	tmp = join(root, "storage")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(tmp, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	forgetRetainedEvolutionTimelines()
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	clearManualIncidents()
	forgetRetainedEvolutionTimelines()
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

function builderInput(evolutionTimeline: Parameters<typeof buildTwlAllocationEvidence>[0]["evolutionTimeline"]) {
	return {
		capturedAt: "2026-12-20T00:00:00.000Z",
		sessionId: "S",
		taskId: "T",
		projection: null,
		terminalTelemetry: { markdown: "", runtimeOutcome: "completed", availability: "unavailable" as const },
		runtimeObservations: null,
		evolutionTimeline,
	}
}

describe("ACT-CLINEMM-TDP-02-C2 — R01/R06 composed allocation evidence", () => {
	it("R01: a minimum-envelope budget failure becomes an absent timeline plus a bounded reason", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "select_item",
		})
		const window = rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })
		if (window.available !== true) throw new Error("expected a window")
		const tiny = applyEvolutionTimelineBudget(window, 1)
		expect(tiny.available).toBe(false)
		const evidence = buildTwlAllocationEvidence(builderInput(tiny))
		expect(evidence.evolutionTimeline).toBeNull()
		expect(evidence.evolutionTimelineUnavailableReason).toBe(TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_BUDGET)
		// The diagnostic reason string is NOT leaked into the incident record.
		const serialized = JSON.stringify(evidence)
		expect(serialized).not.toContain("export_budget_exceeds_minimum_envelope")
		expect(serialized).not.toContain('"available":false')
	})

	it("R06: an unavailable snapshot timeline becomes an absent timeline plus a bounded reason", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "select_item",
		})
		const unavail = rec.freeze({ snapshotRevision: null, snapshotOrigin: "unavailable" })
		expect(unavail.available).toBe(false)
		const evidence = buildTwlAllocationEvidence(builderInput(unavail))
		expect(evidence.evolutionTimeline).toBeNull()
		expect(evidence.evolutionTimelineUnavailableReason).toBe(TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_SNAPSHOT)
		expect(JSON.stringify(evidence)).not.toContain("snapshot_unavailable")
	})

	it("allowlist collapses an unknown internal reason to the generic safe reason", () => {
		expect(twlAllocationTimelineUnavailableReason("something arbitrary SECRET")).toBe(
			TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE,
		)
		expect(JSON.stringify(buildTwlAllocationEvidence(builderInput(null)))).toContain("evolutionTimeline")
	})

	it("an in-budget successful window is emitted and its exact UTF-8 size is within its budget", () => {
		const rec = createTwlEvolutionTimelineRecorder({ sessionId: "S", taskId: "T" })
		rec.recordCommitted({
			reconciled: false,
			transitionId: "tr-1",
			beforeRevision: 0,
			afterRevision: 1,
			family: "select_item",
		})
		const window = rec.freeze({ snapshotRevision: 1, snapshotOrigin: "live" })
		if (window.available !== true) throw new Error("expected a window")
		const evidence = buildTwlAllocationEvidence(builderInput(window))
		expect(evidence.evolutionTimeline).not.toBeNull()
		expect(evidence.evolutionTimelineUnavailableReason).toBeUndefined()
		expect(exactUtf8ByteLength(evidence.evolutionTimeline)).toBeLessThanOrEqual(
			evidence.evolutionTimeline?.limits.exportByteBudget as number,
		)
	})

	it("a legacy caller with no timeline input omits the timeline members", () => {
		const evidence = buildTwlAllocationEvidence(builderInput(undefined))
		expect("evolutionTimeline" in evidence).toBe(false)
		expect("evolutionTimelineUnavailableReason" in evidence).toBe(false)
	})
})

interface Attached {
	readonly binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>
	readonly tool: ReturnType<typeof createTaskWorkLedgerTool>
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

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

async function modelToken(attached: Attached): Promise<number> {
	const result = await attached.call({ operation: "inspect" })
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

function membersOf(zipPath: string): Record<string, string> {
	const out = join(root, `unzipped-${Date.now()}-${Math.random().toString(36).slice(2)}`)
	execFileSync("unzip", ["-q", zipPath, "-d", out], { stdio: "pipe" })
	const members: Record<string, string> = {}
	for (const name of readdirSync(out)) {
		members[name] = readFileSync(join(out, name), "utf8")
	}
	return members
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tdp02c2",
	extensionVersion: "0.0.0-tdp02c2",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TDP-02-C2 production-seam witness - no build provenance artifact was present",
}

async function captureAndExport(sessionId: string, label: string): Promise<Record<string, unknown>> {
	const captured = await captureManualIncident({
		operatorObservedTaskId: sessionId,
		hostResolvedTaskId: sessionId,
	})
	expect(captured.incident).toBeDefined()
	const prepared = await prepareAutomaticIncidentExport({
		context: { globalStorageUri: { fsPath: tmp } },
		activeTaskId: sessionId,
		buildIdentity: BUILD_IDENTITY,
	})
	expect(prepared.ok).toBe(true)
	const bundle = prepared.bundle
	if (!bundle) throw new Error("the export preparation produced no bundle")
	const zipPath = join(root, `incident-${label}.zip`)
	await writeAutomaticIncidentZip(bundle, zipPath)
	expect(existsSync(zipPath)).toBe(true)
	const members = membersOf(zipPath)
	const body = members["evidence-twl-allocation.jsonl"]
	if (body === undefined) throw new Error(`archive carries no twl allocation member: ${Object.keys(members).join(",")}`)
	const records = body
		.trim()
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
	expect(records).toHaveLength(1)
	return records[0] as Record<string, unknown>
}

describe("ACT-CLINEMM-TDP-02-C2 — real manual+automatic export bundle (Q03/Q04)", () => {
	it("Q04: the real export bundle carries a bounded C1/C2 timeline conserving graph and TEL-03 totals", async () => {
		const sessionId = "SESSION-TDP02C2-EXPORT"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		await feedTaskWorkLedgerRuntimeRound(sessionId, 1, "run-tdp02c2")
		const decomposition = await attached.call({
			operation: "propose_breakdown",
			expectedRevision: await modelToken(attached),
			items: [
				{ itemId: SECRET_ID, title: SECRET_TITLE },
				{ itemId: "child-b", title: "work for child-b" },
			],
		})
		expect(decomposition.ok).toBe(true)
		const model = attached.binding.coordinator.model()
		const canonical = projectTerminalTelemetry(model)

		const record = await captureAndExport(sessionId, "live")
		// The timeline is a present, bounded window; never a typed unavailable union.
		const timeline = record.evolutionTimeline as Record<string, unknown> | null
		expect(timeline).not.toBeNull()
		expect(timeline?.available).toBe(true)
		expect(timeline?.schemaVersion).toBe(2)
		expect(record.evolutionTimelineUnavailableReason).toBeUndefined()

		// Completeness binds to the captured revision and the real committed chain.
		const limits = timeline?.limits as { exportByteBudget: number }
		expect(Buffer.byteLength(JSON.stringify(timeline), "utf8")).toBeLessThanOrEqual(limits.exportByteBudget)
		const counts = timeline?.counts as Record<string, number>
		expect(counts.retained).toBe(counts.emittedEvents + counts.omittedForExport)
		expect(counts.uniqueEvents).toBe(counts.retained + counts.evicted)
		const coverage = timeline?.coverage as Record<string, unknown>
		expect(coverage.timelineObservation).toBe("complete_window")
		expect(coverage.taskHistory).toBe("complete")
		expect(coverage.emittedHistory).toBe("complete")
		expect(timeline?.snapshotRevision).toBe(model.revision)
		expect(timeline?.startRevision).toBe(0)
		expect(timeline?.endRevision).toBe(model.revision)

		// Privacy: no raw model-authored identifier or title in the timeline (or graph).
		const serializedTimeline = JSON.stringify(timeline)
		expect(serializedTimeline).not.toContain(SECRET_ID)
		expect(serializedTimeline).not.toContain(SECRET_TITLE)
		expect(JSON.stringify(record.committedDecomposition)).not.toContain(SECRET_ID)

		// C1 graph and canonical TEL-03 totals conserved in the same export.
		const graph = record.committedDecomposition as Record<string, unknown>
		expect(graph).toBeDefined()
		expect((record.committed as Record<string, unknown>).ledgerRevision).toBe(model.revision)
		expect((record.committed as Record<string, unknown>).chargedRounds).toBe(canonical.chargedRounds.total)
		expect(graph.allocationCoverage).toBe(canonical.allocation.coverage)
	})

	it("Q04: a disposed binding exports the retained timeline paired to the retained snapshot cut", async () => {
		const sessionId = "SESSION-TDP02C2-RETAINED"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		await attached.call({
			operation: "propose_breakdown",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: "child-r", title: "work for child-r" }],
		})
		const disposedRevision = attached.binding.coordinator.model().revision
		disposeTaskWorkLedgerBinding(sessionId)

		const record = await captureAndExport(sessionId, "retained")
		const timeline = record.evolutionTimeline as Record<string, unknown> | null
		expect(timeline).not.toBeNull()
		expect(timeline?.snapshotOrigin).toBe("retained")
		expect(timeline?.snapshotRevision).toBe(disposedRevision)
		const coverage = timeline?.coverage as Record<string, unknown>
		// A retained cut is not a live origin claim; history may still be complete
		// if the chain is contiguous from 0, but origin is honestly `retained`.
		expect(coverage.emittedHistory).toBeDefined()
	})
})
