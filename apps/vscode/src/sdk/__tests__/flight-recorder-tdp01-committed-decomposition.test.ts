/**
 * ACT-CLINEMM-TDP-01-COMMITTED-DECOMPOSITION-EVIDENCE-01 — PRODUCTION-SEAM
 * qualification.
 *
 * WHAT IS REAL
 * ------------
 *   - `attachTaskWorkLedgerForStartedSession()` -> the compiled Elm kernel and
 *     the durable sidecar,
 *   - `createTaskWorkLedgerTool()`               -> the real model-facing tool,
 *   - `feedTaskWorkLedgerRuntimeRound()`         -> the PRODUCTION round feed,
 *   - `captureManualIncident()`                  -> the REAL capture + seal,
 *   - `prepareAutomaticIncidentExport()`         -> the REAL operator export,
 *   - `writeAutomaticIncidentZip()`              -> the REAL archive.
 *
 * The ONLY substituted boundary is the MODEL: its decisions are issued through
 * the real `task_work_ledger` tool. Every graph, revision and counter is
 * produced by the kernel.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (controlled fixture; not LIVE).
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import { classifyCommittedDecompositionSchema, presentScopedIdentities } from "@/sdk/task-work-ledger/committed-decomposition"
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

const OBJECTIVE = "Make the committed decomposition observable in the incident pack"
const SECRET_TITLE = "SECRET model-authored title canary"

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
	root = mkdtempSync(join(tmpdir(), "tdp01-committed-decomposition-"))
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
	clearManualIncidents()
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

/** The deterministic v2 scoped alias for one raw identifier in a snapshot scope. */
function presentedIn(sessionId: string, taskId: string, rawIds: readonly string[]): Map<string, string> {
	return new Map(presentScopedIdentities(rawIds, `${sessionId}\u0000${taskId}`).presented)
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tdp01",
	extensionVersion: "0.0.0-tdp01",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TDP-01 production-seam witness - no build provenance artifact was present",
}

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

async function modelToken(attached: Attached): Promise<number> {
	const result = await attached.call({ operation: "inspect" })
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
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

/** Capture + export the incident and return the parsed twl allocation record. */
async function captureAndExport(sessionId: string): Promise<Record<string, unknown>> {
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
	const zipPath = join(root, `incident-${sessionId}.zip`)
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

describe("TDP-01 — the committed decomposition reaches the incident pack", () => {
	it("captures the committed graph, preserves the canonical TEL-03 accounting and isolates model text", async () => {
		const sessionId = "SESSION-TDP01-LIVE"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		await feedTaskWorkLedgerRuntimeRound(sessionId, 1, "run-tdp01")

		const decomposition = await attached.call({
			operation: "propose_breakdown",
			expectedRevision: await modelToken(attached),
			items: [
				{ itemId: "finding-a", title: SECRET_TITLE },
				{ itemId: "finding-b", title: "work for finding-b", dependencies: ["finding-a"] },
			],
		})
		expect(decomposition.ok).toBe(true)
		expect(decomposition.disposition).toBe("committed")
		const committedModel = attached.binding.coordinator.model()
		const committedRevision = committedModel.revision

		const record = await captureAndExport(sessionId)
		const committed = record.committed as Record<string, unknown>
		const graph = record.committedDecomposition as Record<string, unknown>
		expect(graph).toBeDefined()

		// SINGLE COMMITTED REVISION PROVENANCE: the decomposition, the canonical
		// allocation accounting and the canonical projection all describe the
		// SAME snapshot revision.
		expect(graph.ledger).toEqual({ schemaVersion: committedModel.schemaVersion, revision: committedRevision })
		expect(committed.ledgerRevision).toBe(committedRevision)
		expect(graph.origin).toBe("live")
		expect(graph.coverage).toMatchObject({ graph: "complete", complete: true })

		// THE GRAPH IS DISTINGUISHABLE FROM AN INCUMBENT SUMMARY: root, the
		// pending nodes and the zero-round node are all visible, with edges.
		// Model-authored identifiers are presented as scoped aliases under the
		// v2 contract; only the host-owned fixed `root` id is verbatim.
		const aliases = presentedIn(committedModel.sessionId, committedModel.taskId, ["finding-a", "finding-b"])
		const findingA = aliases.get("finding-a") ?? ""
		const findingB = aliases.get("finding-b") ?? ""
		const nodes = graph.nodes as Array<Record<string, unknown>>
		expect(nodes.map((node) => node.itemId)).toEqual(expect.arrayContaining(["root", findingA, findingB]))
		expect(JSON.stringify(graph)).not.toContain("finding-a")
		expect(JSON.stringify(graph)).not.toContain("finding-b")
		expect(nodes.find((node) => node.itemId === "root")?.state).toBe("in_progress")
		expect(nodes.find((node) => node.itemId === findingA)?.chargedRoundCount).toBe(0)
		const edges = graph.edges as Array<Record<string, unknown>>
		expect(edges).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ kind: "parent_child", from: "root", to: findingA }),
				expect.objectContaining({ kind: "parent_child", from: "root", to: findingB }),
				expect.objectContaining({ kind: "dependency", from: findingB, to: findingA }),
			]),
		)
		expect(graph.rootItemId).toBe("root")

		// CANONICAL ALLOCATION TOTALS ARE UNCHANGED: the graph reports per-node
		// counts, while the committed TEL-03 accounting still equals the
		// canonical projection of the same snapshot.
		const canonical = projectTerminalTelemetry(committedModel)
		expect(committed.chargedRounds).toBe(canonical.chargedRounds.total)
		expect(committed.coverage).toBe(canonical.allocation.coverage)
		expect(committed.expiries).toBe(canonical.allocation.expiries)
		expect(committed.renewals).toBe(canonical.allocation.renewals)
		expect(committed.yields).toBe(canonical.yields)
		const graphRounds = nodes.reduce((sum, node) => sum + (node.chargedRoundCount as number), 0)
		expect(graphRounds).toBe(canonical.chargedRounds.total)

		// PRIVACY: structural default excludes the model-authored title and is
		// explicitly marked as not capturing text.
		expect(JSON.stringify(graph)).not.toContain(SECRET_TITLE)
		expect(graph.textCapture).toMatchObject({ enabled: false, includedFields: [] })
		expect(JSON.stringify(record)).not.toContain(SECRET_TITLE)
	})

	it("keeps the capture immutable after the ledger advances", async () => {
		const sessionId = "SESSION-TDP01-IMMUTABLE"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		await feedTaskWorkLedgerRuntimeRound(sessionId, 1, "run-tdp01-immutable")
		await attached.call({
			operation: "propose_breakdown",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: "child-a", title: "work for child-a" }],
		})
		const capturedRevision = attached.binding.coordinator.model().revision

		// Capture FIRST, then advance the ledger.
		const captured = await captureManualIncident({
			operatorObservedTaskId: sessionId,
			hostResolvedTaskId: sessionId,
		})
		expect(captured.incident).toBeDefined()
		await attached.call({ operation: "select", itemId: "child-a", expectedRevision: await modelToken(attached) })
		await feedTaskWorkLedgerRuntimeRound(sessionId, 2, "run-tdp01-immutable")
		expect(attached.binding.coordinator.model().revision).not.toBe(capturedRevision)

		const prepared = await prepareAutomaticIncidentExport({
			context: { globalStorageUri: { fsPath: tmp } },
			activeTaskId: sessionId,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		const bundle = prepared.bundle
		if (!bundle) throw new Error("the export preparation produced no bundle")
		const zipPath = join(root, "immutable.zip")
		await writeAutomaticIncidentZip(bundle, zipPath)
		const members = membersOf(zipPath)
		const record = JSON.parse(members["evidence-twl-allocation.jsonl"].trim()) as Record<string, unknown>
		const graph = record.committedDecomposition as Record<string, unknown>
		expect(graph.ledger).toEqual(expect.objectContaining({ revision: capturedRevision }))
		expect((record.committed as Record<string, unknown>).ledgerRevision).toBe(capturedRevision)
	})

	it("captures a RETAINED snapshot after disposal with the origin stated", async () => {
		const sessionId = "SESSION-TDP01-RETAINED"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		await feedTaskWorkLedgerRuntimeRound(sessionId, 1, "run-tdp01-retained")
		await attached.call({
			operation: "propose_breakdown",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: "child-r", title: "work for child-r" }],
		})
		const disposedRevision = attached.binding.coordinator.model().revision
		disposeTaskWorkLedgerBinding(sessionId)

		const record = await captureAndExport(sessionId)
		const graph = record.committedDecomposition as Record<string, unknown>
		expect(graph.origin).toBe("retained")
		expect(graph.ledger).toEqual(expect.objectContaining({ revision: disposedRevision }))
		const nodes = graph.nodes as Array<Record<string, unknown>>
		const childR = presentedIn(sessionId, sessionId, ["child-r"]).get("child-r") ?? ""
		expect(nodes.map((node) => node.itemId)).toEqual(expect.arrayContaining(["root", childR]))
	})

	it("reports an explicit absence — never an empty graph — when no ledger was observed", async () => {
		const sessionId = "SESSION-TDP01-UNOBSERVED"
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
		const zipPath = join(root, "unobserved.zip")
		await writeAutomaticIncidentZip(bundle, zipPath)
		const members = membersOf(zipPath)
		expect(members["evidence-twl-allocation.jsonl"]?.trim() ?? "").toBe("")
		const index = JSON.parse(members["evidence-index.json"]) as { entries: Array<Record<string, unknown>> }
		const source = index.entries.find((entry) => entry.sourceId === "twl_allocation_telemetry")
		expect(source).toBeDefined()
		expect(source?.availability).not.toBe("AVAILABLE")
		expect(source?.selectedRecordCount).toBe(0)
	})

	it("C1: default incident export aliases model ids, bounds the subrecord and conserves partitions", async () => {
		const sessionId = "SESSION-TDP01-C1-CANARY"
		const canaryId = "private-canary-token-12345"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		await feedTaskWorkLedgerRuntimeRound(sessionId, 1, "run-tdp01-c1")
		const decomposition = await attached.call({
			operation: "propose_breakdown",
			expectedRevision: await modelToken(attached),
			items: [{ itemId: canaryId, title: "SECRET model-authored title" }],
		})
		expect(decomposition.ok).toBe(true)
		const model = attached.binding.coordinator.model()
		const record = await captureAndExport(sessionId)
		const graph = record.committedDecomposition as Record<string, unknown>
		expect(graph.schemaVersion).toBe(2)
		expect(classifyCommittedDecompositionSchema(graph)).toBe("v2")
		expect(classifyCommittedDecompositionSchema({ schemaVersion: 1 })).toBe("legacy_v1")
		const serializedGraph = JSON.stringify(graph)
		expect(serializedGraph).not.toContain(canaryId)
		expect(serializedGraph).not.toContain("SECRET model-authored title")
		expect(graph.textCapture).toMatchObject({ enabled: false, includedFields: [] })
		const limits = graph.limits as { maxBytes: number }
		expect(Buffer.byteLength(serializedGraph, "utf8")).toBeLessThanOrEqual(limits.maxBytes)
		const nodesObserved = graph.nodesObserved as number
		const nodesUniqueObserved = graph.nodesUniqueObserved as number
		const nodesEmitted = graph.nodesEmitted as number
		const duplicateNodeRecords = graph.duplicateNodeRecords as number
		const malformedNodeRecords = graph.malformedNodeRecords as number
		const omitted = graph.omitted as { nodeCount: number; edgeCount: number }
		expect(nodesObserved).toBe(nodesUniqueObserved + duplicateNodeRecords + malformedNodeRecords)
		expect(nodesUniqueObserved).toBe(nodesEmitted + omitted.nodeCount)
		const edgesObserved = graph.edgesObserved as number
		const edgesEmitted = graph.edgesEmitted as number
		expect(edgesObserved).toBe(edgesEmitted + omitted.edgeCount)
		expect(graph.coverage).toMatchObject({ graph: "complete", complete: true })
		// The incumbent TEL-03 allocation breakdown is a LEGACY field: it may
		// still carry raw model labels. The C1 fix bounds the NEW subrecord only;
		// no archive-wide anonymity is claimed. This audit distinguishes the two
		// surfaces on the actual default incident export.
		const legacyBreakdown = JSON.stringify((record.committed as Record<string, unknown>).breakdown)
		expect(legacyBreakdown).toContain(canaryId)
		expect(JSON.stringify(record.committed)).toContain(canaryId)
		expect(Object.keys(record)).toContain("committedDecomposition")
		expect(serializedGraph).not.toContain(canaryId)
		// Same committed revision and canonical allocation totals are conserved.
		const canonical = projectTerminalTelemetry(model)
		expect((record.committed as Record<string, unknown>).chargedRounds).toBe(canonical.chargedRounds.total)
		expect(graph.allocationCoverage).toBe(canonical.allocation.coverage)
	})

	it("binds the decomposition identity to the LEDGER's own identity", async () => {
		const sessionId = "SESSION-TDP01-IDENTITY"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		const record = await captureAndExport(sessionId)
		const graph = record.committedDecomposition as Record<string, unknown>
		const ledgerIdentity = attached.binding.coordinator.model()
		expect(graph.identity).toEqual({ sessionId: ledgerIdentity.sessionId, taskId: ledgerIdentity.taskId })
		expect((record.identity as Record<string, unknown>).taskId).toBe(ledgerIdentity.taskId)
	})
})
