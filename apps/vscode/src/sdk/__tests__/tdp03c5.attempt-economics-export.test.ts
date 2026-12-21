/**
 * ACT-CLINEMM-TDP-03-C5 — W1/W2 FIRST MANDATORY EXECUTABLE MILESTONE.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (deterministic offline
 * provider transport; no paid or live call).
 *
 * REAL: the shipped SDK AgentRuntime, the PRODUCTION dispatch-attribution
 * adapter (TDP03_DISPATCH_ATTRIBUTION_SINK + host-registered resolver), the real
 * TWL session host / coordinator / Elm kernel, the REAL manual incident capture,
 * the REAL operator export (`prepareAutomaticIncidentExport`) and the REAL
 * archive (`writeAutomaticIncidentZip`).
 *
 * The paired workload differs ONLY in the provider-reported prompt input
 * (10 vs 100, fixed output 5). The exported incident ZIP's
 * `evidence-twl-allocation.jsonl` member must carry DISTINGUISHABLE attempt-basis
 * numeric subtotals with immutable original ownership.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { clearManualIncidents } from "@/sdk/manual-incident-capture"
import { summarizeAttemptAttribution } from "../task-work-ledger/dispatch-attribution"
import {
	dispatchAttributionProjectionForSession,
	TDP03_DISPATCH_ATTRIBUTION_SINK,
} from "../task-work-ledger/dispatch-attribution-runtime"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	setTaskWorkLedgerSessionEpochResolver,
} from "../task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const OBJECTIVE = "Attempt-based economics through the real incident export path"
const EPOCH = 0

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
	root = mkdtempSync(join(tmpdir(), "tdp03c5-export-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	tmp = join(root, "storage")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(tmp, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	setTaskWorkLedgerSessionEpochResolver(() => EPOCH)
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	clearManualIncidents()
	setTaskWorkLedgerSessionEpochResolver(undefined)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: TaskWorkLedgerSessionBinding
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
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: structurally typed tool
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

function tokenOf(result: Record<string, unknown>): number {
	const value = result.revision
	if (typeof value !== "number") throw new Error(`no mutation token: ${JSON.stringify(result)}`)
	return value
}

/** Deterministic offline provider that emits a real `usage` event. */
function usageModel(usage: Record<string, number> | null) {
	const requests: unknown[] = []
	let markSubmitted!: () => void
	const submitted = new Promise<void>((resolve) => {
		markSubmitted = resolve
	})
	let releaseProvider!: () => void
	const release = new Promise<void>((resolve) => {
		releaseProvider = resolve
	})
	const model = {
		async stream(request: unknown) {
			requests.push(request)
			markSubmitted()
			return (async function* () {
				await release
				yield { type: "text-delta", text: "done" }
				if (usage) yield { type: "usage", usage }
				yield { type: "finish", reason: "stop" }
			})()
		},
	}
	return { model, requests, submitted, release: () => releaseProvider() }
}

/** Run ONE harmless provider attempt through the REAL runtime + sink. */
async function runOneAttempt(sessionId: string, usage: Record<string, number> | null): Promise<number> {
	const { model, requests, submitted, release } = usageModel(usage)
	const runtime = new AgentRuntime({
		model,
		tools: [],
		systemPrompt: "test prompt",
		sessionId,
		maxIterations: 2,
		modelBehaviorTraceSink: TDP03_DISPATCH_ATTRIBUTION_SINK,
	} as never)
	const runPromise = runtime.run("go")
	await submitted
	release()
	await runPromise
	expect(requests).toHaveLength(1)
	return requests.length
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tdp03c5",
	extensionVersion: "0.0.0-tdp03c5",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TDP-03 C5 witness - no build provenance artifact was present",
}

function membersOf(zipPath: string): Record<string, string> {
	const out = join(root, `unzipped-${zipPath.replace(/[^A-Za-z0-9.]/g, "_")}`)
	execFileSync("unzip", ["-o", "-q", zipPath, "-d", out], { stdio: "pipe" })
	const members: Record<string, string> = {}
	for (const name of readdirSync(out)) {
		members[name] = readFileSync(join(out, name), "utf8")
	}
	return members
}

/** Capture + export ONE incident and extract the TWL allocation JSONL member. */
async function exportMember(sessionId: string, zipName: string): Promise<Record<string, unknown>[]> {
	const { captureManualIncident } = await import("@/sdk/manual-incident-capture")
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
	const zipPath = join(root, zipName)
	await writeAutomaticIncidentZip(bundle, zipPath)
	expect(existsSync(zipPath)).toBe(true)
	const members = membersOf(zipPath)
	const text = members["evidence-twl-allocation.jsonl"]
	expect(text).toBeDefined()
	return text
		.trim()
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

const FIXTURE_OUTPUT = 5

describe("W1 — certified attempt economics through the REAL runtime and sink", () => {
	it("distinguishes provider input 10 vs 100 with immutable original ownership", async () => {
		const sessionTen = "SESSION-TDP03C5-TEN"
		const attachedTen = await attach(sessionTen)
		const inspectedTen = await attachedTen.call({ operation: "inspect" })
		await attachedTen.call({ operation: "select", itemId: "root", expectedRevision: tokenOf(inspectedTen) })
		const revisionAtDispatch = attachedTen.binding.coordinator.model().revision
		await runOneAttempt(sessionTen, {
			inputTokens: 10,
			outputTokens: FIXTURE_OUTPUT,
			cacheReadTokens: 2,
			cacheWriteTokens: 1,
		})
		// A later selection of another item must never relabel the dispatch owner.
		const broken = await attachedTen.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: attachedTen.binding.coordinator.engineeringRevisionValue(),
			items: [{ itemId: "item-B", title: "second item", parentItemId: "root", dependencies: [] }],
		})
		expect(broken.disposition).toBe("committed")
		await attachedTen.call({
			operation: "select",
			itemId: "item-B",
			expectedRevision: attachedTen.binding.coordinator.engineeringRevisionValue(),
		})
		expect(attachedTen.binding.coordinator.model().activeItemId).toBe("item-B")

		const sessionHundred = "SESSION-TDP03C5-HUNDRED"
		const attachedHundred = await attach(sessionHundred)
		const inspectedHundred = await attachedHundred.call({ operation: "inspect" })
		await attachedHundred.call({ operation: "select", itemId: "root", expectedRevision: tokenOf(inspectedHundred) })
		await runOneAttempt(sessionHundred, {
			inputTokens: 100,
			outputTokens: FIXTURE_OUTPUT,
			cacheReadTokens: 2,
			cacheWriteTokens: 1,
		})

		const tenProjection = dispatchAttributionProjectionForSession(sessionTen)
		const hundredProjection = dispatchAttributionProjectionForSession(sessionHundred)
		expect(tenProjection?.invocations).toHaveLength(1)
		expect(hundredProjection?.invocations).toHaveLength(1)

		// Immutable ORIGINAL ownership + committed revision at dispatch.
		const tenView = tenProjection?.invocations[0]
		expect(tenView?.record.ownerClassification).toBe("owned")
		expect(tenView?.record.ownerItemId).toBe("root")
		expect(tenView?.record.committedLedgerRevision).toBe(revisionAtDispatch)
		expect(tenView?.attemptCount).toBe(1)

		const tenReport = summarizeAttemptAttribution(tenProjection!)
		const hundredReport = summarizeAttemptAttribution(hundredProjection!)
		const tenInput = tenReport.metrics.find((m) => m.metric === "inputTokens")
		const hundredInput = hundredReport.metrics.find((m) => m.metric === "inputTokens")
		expect(tenInput?.knownSubtotal.value).toBe(10)
		expect(hundredInput?.knownSubtotal.value).toBe(100)
		expect(tenInput?.knownCount).toBe(1)
		expect(hundredInput?.knownCount).toBe(1)
		expect(tenInput?.basis).toBe("attempt")
		expect(tenReport.metrics.find((m) => m.metric === "outputTokens")?.knownSubtotal.value).toBe(FIXTURE_OUTPUT)
		expect(tenReport.metrics.find((m) => m.metric === "cacheReadTokens")?.knownSubtotal.value).toBe(2)
		// The attempt population carries the immutable original owner bucket.
		expect(tenInput?.partitions[0]?.owned[0]?.ownerItemId).toBe("root")
		expect(tenInput?.partitions[0]?.owned[0]?.subtotal.value).toBe(10)
		expect(hundredInput?.partitions[0]?.owned[0]?.subtotal.value).toBe(100)
		// Logical basis remains NULL (no fabricated logical total).
		expect(tenView?.effective).toBeNull()
	}, 60000)
})

describe("W2 — the attempt economics reaches a REAL incident ZIP/JSONL member", () => {
	function attemptInputSubtotal(record: Record<string, unknown>): Record<string, unknown> {
		const economics = record.attemptEconomics as Record<string, unknown> | null | undefined
		expect(economics).toBeTruthy()
		const metrics = economics?.metrics as Array<Record<string, unknown>>
		const input = metrics.find((m) => m.metric === "inputTokens")
		expect(input).toBeDefined()
		return input as Record<string, unknown>
	}

	it("exports distinguishable 10 vs 100 attempt numeric subtotals (live capture)", async () => {
		const sessionTen = "SESSION-TDP03C5-EXPORT-TEN"
		const attachedTen = await attach(sessionTen)
		const inspected = await attachedTen.call({ operation: "inspect" })
		await attachedTen.call({ operation: "select", itemId: "root", expectedRevision: tokenOf(inspected) })
		await runOneAttempt(sessionTen, {
			inputTokens: 10,
			outputTokens: FIXTURE_OUTPUT,
			cacheReadTokens: 2,
			cacheWriteTokens: 1,
		})
		const recordsTen = await exportMember(sessionTen, "incident-ten.zip")
		expect(recordsTen).toHaveLength(1)
		const recordTen = recordsTen[0]
		const inputTen = attemptInputSubtotal(recordTen)
		expect(inputTen.knownSubtotal).toBe(10)
		expect(inputTen.knownCount).toBe(1)
		expect(inputTen.basis).toBe("attempt")
		expect(inputTen.normalization).toBe("complete_prompt_tokens_including_cache_read_subset")
		const economicsTen = recordTen.attemptEconomics as Record<string, unknown>
		expect(economicsTen.attributionBasis).toBe("original_logical_dispatch_owner")
		expect(economicsTen.usageBasis).toBe("physical_attempt")
		expect(economicsTen.eligibleAttempts).toBe(1)
		expect(economicsTen.logicalBasisIncluded).toBe(false)
		expect((economicsTen.capture as Record<string, unknown>).origin).toBe("live")
		const partition = (inputTen.partitions as Array<Record<string, unknown>>)[0]
		const owned = (partition.owned as Array<Record<string, unknown>>)[0]
		expect(owned.subtotal).toBe(10)
		expect(owned.ownerRef).toBe("owner-1")
		// Privacy: no raw attempt id is exported.
		expect(JSON.stringify(recordTen)).not.toContain("attempt-usage:")
		// Existing TEL-03 canonical committed accounting is conserved.
		expect((recordTen.committed as Record<string, unknown>).chargedRounds).toBeGreaterThanOrEqual(0)

		const sessionHundred = "SESSION-TDP03C5-EXPORT-HUNDRED"
		const attachedHundred = await attach(sessionHundred)
		const inspectedHundred = await attachedHundred.call({ operation: "inspect" })
		await attachedHundred.call({ operation: "select", itemId: "root", expectedRevision: tokenOf(inspectedHundred) })
		await runOneAttempt(sessionHundred, {
			inputTokens: 100,
			outputTokens: FIXTURE_OUTPUT,
			cacheReadTokens: 2,
			cacheWriteTokens: 1,
		})
		const recordsHundred = await exportMember(sessionHundred, "incident-hundred.zip")
		expect(recordsHundred).toHaveLength(1)
		const inputHundred = attemptInputSubtotal(recordsHundred[0])
		expect(inputHundred.knownSubtotal).toBe(100)
		expect((inputHundred.knownSubtotal as number) - (inputTen.knownSubtotal as number)).toBe(90)
		const hundredMetrics = (recordsHundred[0].attemptEconomics as Record<string, unknown>).metrics as Array<
			Record<string, unknown>
		>
		expect(hundredMetrics.find((m) => m.metric === "outputTokens")?.knownSubtotal).toBe(FIXTURE_OUTPUT)
		expect(hundredMetrics.find((m) => m.metric === "cacheReadTokens")?.knownSubtotal).toBe(2)
	}, 90000)

	it("carries the frozen attempt economics on the RETAINED path after disposal", async () => {
		const sessionId = "SESSION-TDP03C5-EXPORT-RETAINED"
		const attached = await attach(sessionId)
		const inspected = await attached.call({ operation: "inspect" })
		await attached.call({ operation: "select", itemId: "root", expectedRevision: tokenOf(inspected) })
		await runOneAttempt(sessionId, { inputTokens: 10, outputTokens: FIXTURE_OUTPUT, cacheReadTokens: 2, cacheWriteTokens: 1 })
		// Dispose through the incumbent lifecycle; the frozen pair is retained.
		disposeTaskWorkLedgerBinding(sessionId)
		const records = await exportMember(sessionId, "incident-retained.zip")
		expect(records).toHaveLength(1)
		const input = attemptInputSubtotal(records[0])
		expect(input.knownSubtotal).toBe(10)
		const economics = records[0].attemptEconomics as Record<string, unknown>
		expect((economics.capture as Record<string, unknown>).origin).toBe("retained")
	}, 90000)

	it("reports unknown provider usage as unavailable attempt economics, never zero", async () => {
		const sessionId = "SESSION-TDP03C5-EXPORT-UNKNOWN"
		const attached = await attach(sessionId)
		const inspected = await attached.call({ operation: "inspect" })
		await attached.call({ operation: "select", itemId: "root", expectedRevision: tokenOf(inspected) })
		await runOneAttempt(sessionId, null)
		const records = await exportMember(sessionId, "incident-unknown.zip")
		expect(records).toHaveLength(1)
		const economics = records[0].attemptEconomics as Record<string, unknown>
		// ACT-CLINEMM-TDP-03-C6 — the physical attempt WAS certified at submission,
		// so it is IN the eligible population (eligible=1) with UNKNOWN usage
		// (never zero) and partial coverage (the meaning changed from C5's
		// receipt-denominator eligible=0/unavailable).
		expect(economics.eligibleAttempts).toBe(1)
		expect(economics.coverage).toBe("partial")
		const metrics = economics.metrics as Array<Record<string, unknown>>
		const input = metrics.find((m) => m.metric === "inputTokens")
		expect(input?.knownCount).toBe(0)
		expect(input?.unknownCount).toBe(1)
	}, 90000)
})
