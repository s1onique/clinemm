/**
 * ACT-CLINEMM-TDP-03-C9 — qualification-integrity closure witnesses.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL — the REAL TWL session host / coordinator,
 * the REAL manual incident capture + seal, the REAL incumbent evidence
 * inventory, the REAL operator export and the REAL ZIP writer, driven by a
 * deterministic OFFLINE provider. No paid or live call is made.
 *
 * What this file closes (the C8 residuals):
 *   - Q06 truncation: the C8 tight-budget branch was VACUOUS (budget 700 sat
 *     below the minimum envelope). The canonical exporter discriminator now
 *     lives in `tdp03c5.attempt-economics.core.test.ts` and is DERIVED from
 *     the measured envelope/full sizes. HERE the ACTUAL capture path is
 *     exercised at the incumbent 8192-byte production budget with enough real
 *     owners to overflow it, so the emitted JSONL carries REAL omission.
 *   - Q06 privacy: a non-sensitive MULTIBYTE structural canary is placed in a
 *     field the subrecord intentionally omits (preparation/attempt identity);
 *     the emitted bytes carry no raw canary and the exact UTF-8 byte count is
 *     verified independently.
 *   - Q07 legacy compatibility: the C5 v1 receipt-covered record, the
 *     ambiguous C6 legacy-v1 submission-shaped record and an old OUTER schema
 *     record without `attemptEconomics` travel through the REAL incumbent
 *     inventory, the REAL ZIP/JSONL member and the REAL schema reader.
 *   - raw archive/member custody: every executed scenario records the archive
 *     size/SHA-256 and the RAW member byte size/SHA-256 (hashed before any
 *     parse) in a bounded machine-readable receipt.
 *   - Q08 noninterference: the normal / no-observation / throwing-diagnostic
 *     modes are compared on a GENUINE committed charge positive control,
 *     provider cardinality, positively observed tool-execution cardinality,
 *     committed owner/revision, and the persisted ledger state.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { AutomaticIncident } from "@/sdk/automatic-incident-capture"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import type { SealedEvidenceSourceEntry } from "@/sdk/incident-sealed-evidence"
import { adoptManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import { composeModelBehaviorTraceSinks } from "../roundc-latency-trace-runtime"
import {
	ATTEMPT_ECONOMICS_LEGACY_SCHEMA_VERSION,
	ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS,
	interpretAttemptEconomicsSchemaVersion,
} from "../task-work-ledger/dispatch-attribution"
import {
	observeDispatchFromProviderSubmission,
	observeProviderRequestEndpoint,
	TDP03_DISPATCH_ATTRIBUTION_SINK,
} from "../task-work-ledger/dispatch-attribution-runtime"
import { exactUtf8ByteLength } from "../task-work-ledger/evolution-timeline"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	setTaskWorkLedgerSessionEpochResolver,
} from "../task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const OBJECTIVE = "Qualification integrity closure of attempt-based economics"
const EPOCH = 0
const FIXTURE_OUTPUT = 5
const PRODUCTION_BUDGET = 8192
const TWL_MEMBER = "evidence-twl-allocation.jsonl"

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
	root = mkdtempSync(join(tmpdir(), "tdp03c9-"))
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

async function attachSelected(sessionId: string): Promise<Attached> {
	const attached = await attach(sessionId)
	const inspected = await attached.call({ operation: "inspect" })
	await attached.call({ operation: "select", itemId: "root", expectedRevision: tokenOf(inspected) })
	return attached
}

/** Deterministic offline provider that emits a real `usage` event (or none). */
function usageModel(usage: Record<string, number> | null) {
	const requests: unknown[] = []
	const model = {
		async stream(request: unknown) {
			requests.push(request)
			return (async function* () {
				yield { type: "text-delta", text: "done" }
				if (usage) yield { type: "usage", usage }
				yield { type: "finish", reason: "stop" }
			})()
		},
	}
	return { model, requests }
}

/** Run ONE harmless provider attempt through the REAL runtime + sink. */
async function runOneAttempt(sessionId: string, usage: Record<string, number> | null): Promise<void> {
	const { model, requests } = usageModel(usage)
	const runtime = new AgentRuntime({
		model,
		tools: [],
		systemPrompt: "test prompt",
		sessionId,
		maxIterations: 2,
		modelBehaviorTraceSink: TDP03_DISPATCH_ATTRIBUTION_SINK,
	} as never)
	await runtime.run("go")
	expect(requests).toHaveLength(1)
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tdp03c9",
	extensionVersion: "0.0.0-tdp03c9",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TDP-03 C9 witness - no build provenance artifact was present",
}

function sha256Of(bytes: Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex")
}

/** The committed subject this run is bound to (null when unavailable). */
function committedSubject(): { head: string | null; tree: string | null } {
	try {
		const cwd = join(process.cwd(), "..", "..")
		const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8" }).trim()
		const tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { cwd, encoding: "utf8" }).trim()
		return { head, tree }
	} catch {
		return { head: null, tree: null }
	}
}

/**
 * A bounded, machine-readable receipt for ONE executed scenario.
 *
 * The archive and member digests are computed from the ACTUAL produced bytes in
 * the same run as the assertions, and the receipt is round-trip verified before
 * it is written.
 */
interface ScenarioReceipt {
	readonly scenarioId: string
	readonly evidenceClass: string
	readonly expectedEvidenceClass: string
	readonly observedEvidenceClass: string
	readonly subject: { readonly head: string | null; readonly tree: string | null }
	readonly archive: { readonly path: string; readonly bytes: number; readonly sha256: string }
	readonly member: { readonly name: string; readonly bytes: number; readonly sha256: string }
	readonly facts: Record<string, unknown>
}

function writeScenarioReceipt(receipt: ScenarioReceipt): ScenarioReceipt {
	const directory = process.env.TDP03C9_RECEIPT_DIR
	const serialized = JSON.stringify(receipt, null, 2)
	const parsed = JSON.parse(serialized) as ScenarioReceipt
	expect(parsed.scenarioId).toBe(receipt.scenarioId)
	expect(parsed.archive.sha256).toHaveLength(64)
	expect(parsed.member.sha256).toHaveLength(64)
	expect(parsed.member.name).toBe(TWL_MEMBER)
	expect(parsed.member.bytes).toBeGreaterThan(0)
	if (directory !== undefined && directory.length > 0) {
		mkdirSync(directory, { recursive: true })
		const target = join(directory, `${receipt.scenarioId}.json`)
		writeFileSync(target, `${serialized}\n`, "utf8")
		// Re-read the WRITTEN receipt and confirm the digest fields survived.
		const reread = JSON.parse(readFileSync(target, "utf8")) as ScenarioReceipt
		expect(reread.archive.sha256).toBe(receipt.archive.sha256)
		expect(reread.member.sha256).toBe(receipt.member.sha256)
	}
	return parsed
}

interface ExportedScenario {
	readonly zipPath: string
	readonly zipBytes: number
	readonly zipSha256: string
	readonly memberRaw: Buffer
	readonly memberText: string
	readonly memberSha256: string
	readonly records: Record<string, unknown>[]
}

/**
 * Capture + export ONE incident and return the RAW member bytes (hashed BEFORE
 * any parse) together with the parsed JSONL records.
 */
async function exportScenario(sessionId: string, zipName: string): Promise<ExportedScenario> {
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
	const out = join(root, `unzipped-${zipName.replace(/[^A-Za-z0-9.]/g, "_")}`)
	execFileSync("unzip", ["-o", "-q", zipPath, "-d", out], { stdio: "pipe" })
	const memberPath = join(out, TWL_MEMBER)
	expect(existsSync(memberPath)).toBe(true)
	// RAW custody: the member bytes are read and HASHED BEFORE any parsing.
	const memberRaw = readFileSync(memberPath)
	const memberSha256 = sha256Of(memberRaw)
	const zipRaw = readFileSync(zipPath)
	const memberText = memberRaw.toString("utf8")
	const records = memberText
		.trim()
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
	expect(records.length).toBeGreaterThan(0)
	return {
		zipPath,
		zipBytes: zipRaw.byteLength,
		zipSha256: sha256Of(zipRaw),
		memberRaw,
		memberText,
		memberSha256,
		records,
	}
}

/** Build the receipt for an exported scenario and verify it while the artifact exists. */
function receiptFor(
	scenarioId: string,
	exported: ExportedScenario,
	facts: Record<string, unknown>,
	evidenceClass: string,
	expectedEvidenceClass: string,
	observedEvidenceClass: string,
): ScenarioReceipt {
	const onDisk = readFileSync(exported.zipPath)
	expect(sha256Of(onDisk)).toBe(exported.zipSha256)
	expect(exported.memberRaw.byteLength).toBeGreaterThan(0)
	expect(sha256Of(exported.memberRaw)).toBe(exported.memberSha256)
	return writeScenarioReceipt({
		scenarioId,
		evidenceClass,
		expectedEvidenceClass,
		observedEvidenceClass,
		subject: committedSubject(),
		archive: {
			path: exported.zipPath.slice(root.length + 1),
			bytes: exported.zipBytes,
			sha256: exported.zipSha256,
		},
		member: { name: TWL_MEMBER, bytes: exported.memberRaw.byteLength, sha256: exported.memberSha256 },
		facts,
	})
}

function economicsOf(record: Record<string, unknown>): Record<string, unknown> {
	const economics = record.attemptEconomics as Record<string, unknown> | null | undefined
	expect(economics).toBeTruthy()
	return economics as Record<string, unknown>
}

function inputMetricOf(record: Record<string, unknown>): Record<string, unknown> {
	const metrics = economicsOf(record).metrics as Array<Record<string, unknown>>
	const input = metrics.find((m) => m.metric === "inputTokens")
	expect(input).toBeDefined()
	return input as Record<string, unknown>
}

function childItemIds(attached: Attached): string[] {
	return attached.binding.coordinator
		.model()
		.items.map((item) => item.itemId)
		.filter((id) => id !== "root")
}

// ---------------------------------------------------------------------------
// Q06 — REAL capture truncation at the incumbent 8192-byte production budget
// ---------------------------------------------------------------------------

describe("Q06 real capture truncation at the incumbent 8192-byte budget (SYNTHETIC_REAL)", () => {
	it("omits metrics, discloses the omission and downgrades coverage in the actual exported JSONL", async () => {
		const sessionId = "SESSION-TDP03C9-TRUNC"
		const attached = await attachSelected(sessionId)
		// The kernel bounds ONE breakdown to 12 children (maxBreakdownFanout), so
		// the committed owner population is built in two bounded breakdowns: 12
		// children under the root and 8 grandchildren under the first child.
		const FIRST_LEVEL = 12
		const SECOND_LEVEL = 8
		const OWNERS = FIRST_LEVEL + SECOND_LEVEL
		const breakdown = await attached.call({
			operation: "propose_breakdown",
			expectedRevision: tokenOf(await attached.call({ operation: "inspect" })),
			items: Array.from({ length: FIRST_LEVEL }, (_, i) => ({
				itemId: `work-owner-${i}`,
				title: `owner work item ${i}`,
			})),
		})
		expect(breakdown.ok).toBe(true)
		const firstLevel = childItemIds(attached)
		expect(firstLevel.length).toBe(FIRST_LEVEL)
		const nested = await attached.call({
			operation: "propose_breakdown",
			parentItemId: firstLevel[0],
			expectedRevision: tokenOf(await attached.call({ operation: "inspect" })),
			items: Array.from({ length: SECOND_LEVEL }, (_, i) => ({
				itemId: `work-nested-${i}`,
				title: `nested owner work item ${i}`,
			})),
		})
		expect(nested.ok).toBe(true)
		const children = childItemIds(attached)
		expect(children.length).toBe(OWNERS)

		// Every child is selected in turn and then receives ONE certified physical
		// submission carrying provider usage, so the retained population holds
		// OWNERS distinct committed owners. Each owner becomes an emitted `owned`
		// bucket in EVERY metric row, which is what outgrows the production budget.
		for (const [index, ownerId] of children.entries()) {
			await attached.call({
				operation: "select",
				itemId: ownerId,
				expectedRevision: tokenOf(await attached.call({ operation: "inspect" })),
			})
			const base = { sessionId, runId: "run-trunc", iteration: 1, preparationRequestId: `prep-trunc-${index}` }
			observeDispatchFromProviderSubmission({ ...base, modelRequestId: `attempt-trunc-${index}` })
			expect(
				observeProviderRequestEndpoint({
					...base,
					modelRequestId: `attempt-trunc-${index}`,
					providerId: "provider-x",
					payload: {
						usageAvailable: true,
						inputTokens: 10,
						outputTokens: FIXTURE_OUTPUT,
						cacheReadTokens: 2,
						cacheWriteTokens: 1,
					},
				}),
			).toBe(true)
		}

		const exported = await exportScenario(sessionId, "incident-c9-trunc.zip")
		expect(exported.records).toHaveLength(1)
		const economics = economicsOf(exported.records[0])
		const emitted = economics.emitted as Record<string, number>
		const omitted = economics.omitted as Record<string, number>
		const total = emitted.metrics + omitted.metrics

		// REAL omission disclosed at the production budget — never conditional.
		expect(total).toBe(4)
		expect(omitted.metrics).toBeGreaterThan(0)
		expect(emitted.metrics).toBeLessThan(total)
		expect((economics.metrics as unknown[]).length).toBe(emitted.metrics)
		// The emitted population is NOT presented as complete.
		expect(economics.coverage).toBe("partial")
		expect(economics.coverage).not.toBe("complete_relative_to_retained")
		// The whole subrecord respects the incumbent production budget, measured
		// independently in exact UTF-8 bytes.
		expect(exactUtf8ByteLength(economics)).toBeLessThanOrEqual(PRODUCTION_BUDGET)
		expect(exactUtf8ByteLength(economics)).toBe(Buffer.byteLength(JSON.stringify(economics), "utf8"))
		// Current schema v2 keeps its qualified certified-submission basis.
		expect(economics.schemaVersion).toBe(2)
		expect(economics.populationBasis).toBe(ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS)
		expect(interpretAttemptEconomicsSchemaVersion(economics).comparableAsSubmittedAttemptDenominator).toBe(true)
		expect(economics.eligibleAttempts).toBe(OWNERS)

		receiptFor(
			"q06-real-capture-truncation-8192",
			exported,
			{
				population: { owners: OWNERS, eligibleAttempts: economics.eligibleAttempts },
				coverage: economics.coverage,
				omission: { emitted: emitted.metrics, omitted: omitted.metrics, total },
				exactUtf8Bytes: exactUtf8ByteLength(economics),
				budget: PRODUCTION_BUDGET,
				schemaVersion: economics.schemaVersion,
				populationBasis: economics.populationBasis,
			},
			"SYNTHETIC_REAL",
			"omitted.metrics = 0 (complete)",
			"omitted.metrics > 0 with coverage partial",
		)
	}, 180000)
})

// ---------------------------------------------------------------------------
// Q06 — privacy: multibyte structural canary in an intentionally omitted field
// ---------------------------------------------------------------------------

describe("Q06 privacy — multibyte source canary never reaches the emitted bytes (SYNTHETIC_REAL)", () => {
	it("keeps the opaque identity canary out of the emitted subrecord and measures the exact UTF-8 bytes", async () => {
		const sessionId = "SESSION-TDP03C9-UTF8"
		const attached = await attachSelected(sessionId)
		// NON-SENSITIVE multibyte canaries placed in fields the attempt-economics
		// subrecord INTENTIONALLY omits: the preparation and the physical attempt
		// identity (contract: no raw attempt identity is emitted, owner labels are
		// opaque). The canary is structural, not free text.
		const OMEGA = "\u03a9"
		const CJK = "\u6d4b"
		const canaryPrep = `prep-canary-${OMEGA}-${CJK}`
		const canaryAttempt = `attempt-${OMEGA}-${CJK}-canary`
		const base = { sessionId, runId: "run-utf8", iteration: 1, preparationRequestId: canaryPrep }
		observeDispatchFromProviderSubmission({ ...base, modelRequestId: canaryAttempt })
		expect(
			observeProviderRequestEndpoint({
				...base,
				modelRequestId: canaryAttempt,
				providerId: "provider-x",
				payload: {
					usageAvailable: true,
					inputTokens: 10,
					outputTokens: FIXTURE_OUTPUT,
					cacheReadTokens: 2,
					cacheWriteTokens: 1,
				},
			}),
		).toBe(true)

		const exported = await exportScenario(sessionId, "incident-c9-utf8.zip")
		expect(exported.records).toHaveLength(1)
		const economics = economicsOf(exported.records[0])
		const text = JSON.stringify(economics)

		// NO raw canary and NO raw identity in the emitted subrecord bytes.
		expect(text).not.toContain(OMEGA)
		expect(text).not.toContain(CJK)
		expect(text).not.toContain("canary")
		expect(text).not.toContain(canaryPrep)
		expect(text).not.toContain(canaryAttempt)
		// The raw owner item identity is never emitted either (opaque labels only).
		const rawOwner = attached.binding.coordinator.model().activeItemId
		if (typeof rawOwner === "string" && rawOwner.length > 0) expect(text).not.toContain(rawOwner)
		// The emitted structure is ASCII-only — stated as a FACT, not assumed.
		let multibyte = false
		for (let i = 0; i < text.length; i += 1) {
			if (text.charCodeAt(i) > 127) multibyte = true
		}
		expect(multibyte).toBe(false)
		// The EXACT byte count is measured independently and respects the budget.
		const exactBytes = exactUtf8ByteLength(economics)
		expect(exactBytes).toBe(Buffer.byteLength(text, "utf8"))
		expect(exactBytes).toBeLessThanOrEqual(PRODUCTION_BUDGET)
		// Positive control at the SAME production budget: a small population is
		// emitted COMPLETELY with no omission.
		const emitted = economics.emitted as Record<string, number>
		const omitted = economics.omitted as Record<string, number>
		expect(emitted.metrics).toBe(4)
		expect(omitted.metrics).toBe(0)
		expect(economics.coverage).not.toBe("partial")
		expect(inputMetricOf(exported.records[0]).knownSubtotal).toBe(10)

		// Production multibyte helper control: the canary is really multibyte.
		// (the helper measures the JSON-SERIALIZED form, so the independent
		// measurement compares against the serialized UTF-8 byte length).
		expect(exactUtf8ByteLength(canaryAttempt)).toBe(Buffer.byteLength(JSON.stringify(canaryAttempt), "utf8"))
		expect(exactUtf8ByteLength(canaryAttempt)).toBeGreaterThan(canaryAttempt.length)

		receiptFor(
			"q06-privacy-multibyte-utf8",
			exported,
			{
				canaryFields: ["preparationRequestId", "modelRequestId"],
				canaryAbsent: true,
				emittedAsciiOnly: true,
				exactUtf8Bytes: exactBytes,
				omission: { emitted: emitted.metrics, omitted: omitted.metrics },
				coverage: economics.coverage,
				ownerOpaqueLabelsOnly: true,
			},
			"SYNTHETIC_REAL",
			"no raw canary/identity in emitted bytes, exact UTF-8 bytes within budget",
			"no raw canary/identity, ASCII-only emitted structure, exact bytes measured",
		)
	}, 120000)
})

// ---------------------------------------------------------------------------
// Q07 — real legacy inventory / ZIP / JSONL reader compatibility
// ---------------------------------------------------------------------------

const NOW = "2026-01-01T00:00:00.000Z"

/**
 * The C5 v1 RECEIPT-COVERED record (the exact shape the C5 producer emitted):
 * its eligibleAttempts population is the receipt-covered population.
 */
const LEGACY_C5_V1_RECORD = {
	schemaVersion: 3,
	capturedAt: NOW,
	taskId: "TASK-LEGACY-V1",
	sessionId: "TASK-LEGACY-V1",
	attemptEconomics: {
		schemaVersion: ATTEMPT_ECONOMICS_LEGACY_SCHEMA_VERSION,
		attributionBasis: "original_logical_dispatch_owner",
		usageBasis: "physical_attempt",
		capture: {
			origin: "live",
			capturedLedgerRevision: 3,
			capturedAt: NOW,
			observationEpoch: 0,
			scopeRef: "scope-1",
		},
		eligibleAttempts: 1,
		coverage: "complete_relative_to_retained",
		replayDetection: "exact",
		costProvenance: "unavailable",
		logicalBasisIncluded: false,
		logicalAggregate: "unavailable",
		emitted: { metrics: 4 },
		omitted: { metrics: 0 },
		serviceDuration: {
			clockDomain: "monotonic_process_clock",
			aggregation: "sum_of_attempt_service_intervals",
			overlapMeasured: false,
			impliesLogicalWallTime: false,
			knownCount: 1,
			unknownCount: 0,
			subtotal: 40,
			exact: true,
		},
		metrics: [
			{
				metric: "inputTokens",
				basis: "attempt",
				unit: "tokens",
				normalization: "complete_prompt_tokens_including_cache_read_subset",
				eligibleUnique: 1,
				knownCount: 1,
				unknownCount: 0,
				knownSubtotal: 10,
				exact: true,
				coverage: "complete_relative_to_retained",
				replayDetection: "exact",
				unknownReason: "none",
				unknownReasons: {},
				costProvenance: "unavailable",
				partitions: [],
			},
		],
	},
} as const

/**
 * The AMBIGUOUS C6 legacy-v1 SUBMISSION-SHAPED record: submission semantics
 * carried UNDER THE OLD v1 NUMBER (with the v2 marker present). The reader must
 * NOT promote it by its shape.
 */
const LEGACY_C6_V1_SUBMISSION_SHAPED = {
	schemaVersion: 3,
	capturedAt: NOW,
	taskId: "TASK-LEGACY-V1",
	sessionId: "TASK-LEGACY-V1",
	attemptEconomics: {
		schemaVersion: ATTEMPT_ECONOMICS_LEGACY_SCHEMA_VERSION,
		attributionBasis: "original_logical_dispatch_owner",
		usageBasis: "physical_attempt",
		populationBasis: ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS,
		capture: {
			origin: "live",
			capturedLedgerRevision: 5,
			capturedAt: NOW,
			observationEpoch: 0,
			scopeRef: "scope-1",
		},
		eligibleAttempts: 2,
		coverage: "partial",
		replayDetection: "exact",
		costProvenance: "unavailable",
		logicalBasisIncluded: false,
		logicalAggregate: "unavailable",
		emitted: { metrics: 1 },
		omitted: { metrics: 3 },
		serviceDuration: {
			clockDomain: "monotonic_process_clock",
			aggregation: "sum_of_attempt_service_intervals",
			overlapMeasured: false,
			impliesLogicalWallTime: false,
			knownCount: 1,
			unknownCount: 1,
			subtotal: 40,
			exact: true,
		},
		metrics: [],
	},
} as const

/**
 * An OLD OUTER SCHEMA record (outer v1) that carries NO attemptEconomics at all:
 * the pre-C5 archive. Its accounting coverage is EXPLICITLY unavailable — never
 * an empty or zero accounting record.
 */
const OLD_OUTER_V1_NO_ECONOMICS = {
	schemaVersion: 1,
	capturedAt: NOW,
	taskId: "TASK-LEGACY-V1",
	sessionId: "TASK-LEGACY-V1",
	committed: null,
	committedUnavailableReason: "no immutable ledger snapshot was retained at the capture boundary",
} as const

function legacyIncident(incidentId: string, taskId: string, records: readonly unknown[]): AutomaticIncident {
	const entries: SealedEvidenceSourceEntry[] = [
		{
			sourceId: "twl_allocation_telemetry",
			membership: "canonical",
			armed: true,
			availability: "AVAILABLE",
			identityScope: "TASK_SCOPED",
			acquiredAt: NOW,
			recordCount: records.length,
			selectedRecordCount: records.length,
			excludedRecordCount: 0,
			loss: false,
			memberPath: TWL_MEMBER,
			records: [...records],
		},
	]
	return {
		schemaVersion: 1,
		incidentId,
		identity: {
			sessionId: taskId,
			taskId,
			epoch: 1,
			barrierId: "UNOBSERVED",
			coordinatorInstanceId: "coordinator-legacy",
			extensionHostInstanceId: "host-legacy",
		},
		openedAt: NOW,
		updatedAt: NOW,
		trigger: "manual_operator_report",
		revision: 1,
		observations: [
			{
				schemaVersion: 1,
				stage: "manual_operator_report",
				outcome: "operator_observed",
				timestamp: NOW,
				observationCount: 1,
				firstSeenAt: NOW,
				lastSeenAt: NOW,
				dedupKey: `manual|${taskId}|legacy`,
				detail: { holdReason: "operator_reported" },
			},
		],
		blockingJobIds: [],
		coverage: [],
		loss: {
			cifrEvictedCapsules: 0,
			cifrEvictedRecords: 0,
			cifrCapsuleDroppedRecords: 0,
			cifrCheckpointTruncatedCapsules: 0,
			cifrCheckpointTruncatedRecords: 0,
			bjlaProtectedProvenanceEvictions: 0,
			incidentSnapshotTruncations: 0,
			persistenceFailures: 0,
			exportOmissions: 0,
			loss: false,
		},
		observedPhase: "UNOBSERVED",
		completionCommitted: false,
		reconciliationTimeline: [],
		sealedEvidence: {
			schemaVersion: 1,
			sealedAt: NOW,
			acquisitionBoundary:
				"extension-host realm: each bounded collector ring was copied independently at the capture boundary; this is NOT a cross-realm atomic snapshot",
			identityProvenance: "authoritative",
			sources: {
				phaseWriters: [],
				phaseWriterStatus: {
					availability: "unavailable",
					reason: "no_matching_records",
					recordCount: 0,
					excludedCount: 0,
					armed: true,
				},
				continuationSummary: {
					status: "unavailable",
					reason: "no_matching_records",
					bcaptRecords: [],
					ccardRecords: [],
				},
				reconciliationAvailability: "unknown",
				reconciliationExportTimeArming: "disarmed",
				members: [],
				inventory: {
					schemaVersion: 1,
					acquiredAt: NOW,
					subject: { taskId, sessionId: taskId },
					entries,
				},
			},
		},
	} as AutomaticIncident
}

describe("Q07 legacy v1 compatibility through the REAL inventory and ZIP reader (SYNTHETIC_REAL)", () => {
	it("keeps both legacy v1 records readable and non-comparable, and an old outer record explicitly unavailable", async () => {
		const taskId = "TASK-LEGACY-V1"
		const incidentId = "manual-incident-tdp03c9-legacy"
		const adopted = adoptManualIncident(
			legacyIncident(incidentId, taskId, [LEGACY_C5_V1_RECORD, LEGACY_C6_V1_SUBMISSION_SHAPED, OLD_OUTER_V1_NO_ECONOMICS]),
		)
		expect(adopted).toBe(true)

		// The REAL operator export resolves the retained MANUAL incident and
		// reads its SEALED inventory — no direct serializer call, no postprocessing.
		const prepared = await prepareAutomaticIncidentExport({
			context: { globalStorageUri: { fsPath: tmp } },
			activeTaskId: taskId,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		const bundle = prepared.bundle
		if (!bundle) throw new Error("the export preparation produced no bundle")
		const zipPath = join(root, "incident-c9-legacy.zip")
		await writeAutomaticIncidentZip(bundle, zipPath)
		const out = join(root, "unzipped-incident-c9-legacy")
		execFileSync("unzip", ["-o", "-q", zipPath, "-d", out], { stdio: "pipe" })
		const memberPath = join(out, TWL_MEMBER)
		expect(existsSync(memberPath)).toBe(true)
		const memberRaw = readFileSync(memberPath)
		const memberSha256 = sha256Of(memberRaw)
		const zipRaw = readFileSync(zipPath)
		const records = memberRaw
			.toString("utf8")
			.trim()
			.split("\n")
			.filter((line) => line.length > 0)
			.map((line) => JSON.parse(line) as Record<string, unknown>)
		expect(records).toHaveLength(3)

		// (1) The C5 v1 receipt-covered record: raw historical values preserved.
		const c5 = records[0]
		const c5Econ = c5.attemptEconomics as Record<string, unknown>
		expect(c5.schemaVersion).toBe(3)
		expect(c5Econ.schemaVersion).toBe(1)
		expect(c5Econ.eligibleAttempts).toBe(1)
		expect(c5Econ.coverage).toBe("complete_relative_to_retained")
		expect((c5Econ.metrics as Array<Record<string, unknown>>)[0]?.knownSubtotal).toBe(10)
		// Byte-level: the historical record is preserved VERBATIM (no promotion,
		// no re-serialization of a trimmed object).
		expect(c5).toEqual(JSON.parse(JSON.stringify(LEGACY_C5_V1_RECORD)))
		const c5Read = interpretAttemptEconomicsSchemaVersion(c5Econ)
		expect(c5Read.declaredVersion).toBe(1)
		expect(c5Read.recognized).toBe(true)
		expect(c5Read.populationSemantics).toBe("legacy_receipt_population")
		expect(c5Read.comparableAsSubmittedAttemptDenominator).toBe(false)
		expect(typeof c5Read.reason).toBe("string")

		// (2) The ambiguous C6 legacy-v1 submission-shaped record: the v2 marker
		// under the OLD number does NOT promote it.
		const c6 = records[1]
		const c6Econ = c6.attemptEconomics as Record<string, unknown>
		expect(c6Econ.schemaVersion).toBe(1)
		expect(c6Econ.populationBasis).toBe(ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS)
		expect(c6Econ.eligibleAttempts).toBe(2)
		expect(c6Econ.coverage).toBe("partial")
		expect(c6).toEqual(JSON.parse(JSON.stringify(LEGACY_C6_V1_SUBMISSION_SHAPED)))
		const c6Read = interpretAttemptEconomicsSchemaVersion(c6Econ)
		expect(c6Read.declaredVersion).toBe(1)
		expect(c6Read.recognized).toBe(true)
		expect(c6Read.comparableAsSubmittedAttemptDenominator).toBe(false)
		expect(c6Read.populationSemantics).toBe("legacy_receipt_population")

		// (3) The old OUTER schema record with no attemptEconomics: the accounting
		// coverage is explicitly ABSENT, never an empty/zero accounting record.
		const old = records[2]
		expect(old.schemaVersion).toBe(1)
		expect("attemptEconomics" in old).toBe(false)
		expect(old.committed).toBeNull()
		expect(old).toEqual(JSON.parse(JSON.stringify(OLD_OUTER_V1_NO_ECONOMICS)))

		// No shape-based or marker-based promotion happened anywhere in the member.
		expect(memberRaw.toString("utf8")).not.toContain('"schemaVersion":2')

		receiptFor(
			"q07-legacy-v1-inventory-zip-reader",
			{
				zipPath,
				zipBytes: zipRaw.byteLength,
				zipSha256: sha256Of(zipRaw),
				memberRaw,
				memberText: memberRaw.toString("utf8"),
				memberSha256,
				records,
			},
			{
				records: 3,
				c5v1: {
					declaredVersion: c5Read.declaredVersion,
					populationSemantics: c5Read.populationSemantics,
					comparableAsSubmittedAttemptDenominator: c5Read.comparableAsSubmittedAttemptDenominator,
					eligibleAttempts: c5Econ.eligibleAttempts,
					coverage: c5Econ.coverage,
				},
				c6LegacySubmissionShaped: {
					declaredVersion: c6Read.declaredVersion,
					populationSemantics: c6Read.populationSemantics,
					comparableAsSubmittedAttemptDenominator: c6Read.comparableAsSubmittedAttemptDenominator,
					markerPresent: true,
					eligibleAttempts: c6Econ.eligibleAttempts,
				},
				oldOuterWithoutEconomics: { schemaVersion: old.schemaVersion, attemptEconomicsPresent: false },
			},
			"SYNTHETIC_REAL",
			"legacy v1 readable + non-comparable; old outer record explicitly unavailable",
			"legacy v1 readable + non-comparable; no shape promotion; old outer record absent accounting",
		)
	}, 120000)
})
// ---------------------------------------------------------------------------
// Q08 — noninterference with a GENUINE committed charge positive control
// ---------------------------------------------------------------------------

interface ModeResult {
	readonly requests: number
	readonly toolStarts: number
	readonly toolsConfigured: number
	readonly activeItemId: unknown
	readonly revision: unknown
	readonly chargedRounds: number
	readonly committedLedgerRevision: unknown
	readonly persistedRevision: unknown
	readonly persistedActiveItemId: unknown
	readonly economics: Record<string, unknown> | null
	readonly runtimeDone: boolean
	readonly exported: ExportedScenario
}

describe("Q08 noninterference — genuine charge, cardinality, canonical and persisted identity (SYNTHETIC_REAL)", () => {
	async function runMode(mode: "normal" | "absent" | "throwing", sessionId: string): Promise<ModeResult> {
		const attached = await attachSelected(sessionId)
		// GENUINE COMMITTED CHARGE POSITIVE CONTROL: the production runtime round
		// feed commits a charged round to the selected owner BEFORE the attempt,
		// so the `chargedRounds` comparison below is not an all-zero control.
		await feedTaskWorkLedgerRuntimeRound(sessionId, 1, `run-ni-${mode}`)
		const { model, requests } = usageModel({
			inputTokens: 10,
			outputTokens: FIXTURE_OUTPUT,
			cacheReadTokens: 2,
			cacheWriteTokens: 1,
		})
		let toolStarts = 0
		const throwing = {
			onProviderRequestSubmitted: () => {
				throw new Error("injected observer failure")
			},
			onProviderRequestCompleted: () => {
				throw new Error("injected observer failure")
			},
			onToolStart: () => {
				toolStarts += 1
			},
		}
		const sink =
			mode === "normal"
				? TDP03_DISPATCH_ATTRIBUTION_SINK
				: mode === "throwing"
					? composeModelBehaviorTraceSinks(TDP03_DISPATCH_ATTRIBUTION_SINK, throwing)
					: undefined
		const tools: never[] = []
		const runtime = new AgentRuntime({
			model,
			tools,
			systemPrompt: "test prompt",
			sessionId,
			maxIterations: 2,
			...(sink ? { modelBehaviorTraceSink: sink } : {}),
		} as never)
		let runtimeDone = false
		await runtime.run("go")
		runtimeDone = true
		const modelView = attached.binding.coordinator.model()
		const exported = await exportScenario(sessionId, `incident-c9-nonint-${mode}.zip`)
		const record = exported.records[0]
		const committed = record.committed as Record<string, unknown> | null | undefined
		const economics = record.attemptEconomics as Record<string, unknown> | null | undefined
		// The canonical ledger persistence is OBSERVED from the durable sidecar.
		const persisted = JSON.parse(readFileSync(join(sessionsDir, `${sessionId}.work-ledger.json`), "utf8")) as Record<
			string,
			unknown
		>
		return {
			requests: requests.length,
			toolStarts,
			toolsConfigured: tools.length,
			activeItemId: modelView.activeItemId,
			revision: modelView.revision,
			chargedRounds: committed?.chargedRounds as number,
			committedLedgerRevision: committed?.ledgerRevision,
			persistedRevision: persisted.revision,
			persistedActiveItemId: persisted.activeItemId,
			economics: economics ?? null,
			runtimeDone,
			exported,
		}
	}

	it("keeps authority, cardinality, canonical charge and persistence identical; differences stay in diagnostic evidence", async () => {
		const normal = await runMode("normal", "SESSION-TDP03C9-NI-NORMAL")
		const absent = await runMode("absent", "SESSION-TDP03C9-NI-ABSENT")
		const throwing = await runMode("throwing", "SESSION-TDP03C9-NI-THROWING")

		for (const mode of [normal, absent, throwing]) {
			expect(mode.runtimeDone).toBe(true)
			// Provider cardinality: the offline provider was invoked EXACTLY once.
			expect(mode.requests).toBe(1)
			// Tool cardinality: ZERO tools were configured, and in the composed
			// throwing mode the runtime tool-start channel was POSITIVELY observed
			// and counted zero.
			expect(mode.toolsConfigured).toBe(0)
			expect(mode.toolStarts).toBe(0)
			// Canonical committed charge is DEFINED and VALID before comparing.
			expect(typeof mode.chargedRounds).toBe("number")
			expect(Number.isFinite(mode.chargedRounds)).toBe(true)
			expect(mode.chargedRounds).toBeGreaterThan(0)
			expect(typeof mode.revision).toBe("number")
			expect(typeof mode.persistedRevision).toBe("number")
		}

		// GENUINE positive control: the committed charge is identical across modes.
		expect(absent.chargedRounds).toBe(normal.chargedRounds)
		expect(throwing.chargedRounds).toBe(normal.chargedRounds)
		// Execution authority: the committed owner selection and revision match.
		expect(absent.activeItemId).toBe(normal.activeItemId)
		expect(throwing.activeItemId).toBe(normal.activeItemId)
		expect(absent.revision).toBe(normal.revision)
		expect(throwing.revision).toBe(normal.revision)
		expect(absent.committedLedgerRevision).toBe(normal.committedLedgerRevision)
		expect(throwing.committedLedgerRevision).toBe(normal.committedLedgerRevision)
		// Canonical ledger PERSISTENCE: the durable sidecar agrees in every mode.
		expect(absent.persistedRevision).toBe(normal.persistedRevision)
		expect(throwing.persistedRevision).toBe(normal.persistedRevision)
		expect(absent.persistedActiveItemId).toBe(normal.persistedActiveItemId)
		expect(throwing.persistedActiveItemId).toBe(normal.persistedActiveItemId)
		expect(normal.persistedRevision).toBe(normal.revision)

		// The ONLY difference is confined to the DIAGNOSTIC evidence: the observed
		// modes carry a valid attribution, the unobserved mode carries an explicit
		// typed absence — never a different execution outcome.
		expect(normal.economics).not.toBeNull()
		expect(throwing.economics).not.toBeNull()
		const normalEcon = normal.economics as Record<string, unknown>
		const throwingEcon = throwing.economics as Record<string, unknown>
		expect(normalEcon.schemaVersion).toBe(2)
		expect(throwingEcon.schemaVersion).toBe(2)
		expect(normalEcon.eligibleAttempts).toBe(1)
		expect(throwingEcon.eligibleAttempts).toBe(1)
		const normalInput = (normalEcon.metrics as Array<Record<string, unknown>>).find((m) => m.metric === "inputTokens")
		const throwingInput = (throwingEcon.metrics as Array<Record<string, unknown>>).find((m) => m.metric === "inputTokens")
		expect(normalInput?.knownSubtotal).toBe(10)
		expect(throwingInput?.knownSubtotal).toBe(10)
		expect(throwingInput?.knownCount).toBe(normalInput?.knownCount)
		// The unobserved mode has NO attribution (explicit typed absence).
		expect(absent.economics).toBeNull()

		receiptFor(
			"q08-noninterference-charge-cardinality-persistence",
			normal.exported,
			{
				modes: {
					normal: {
						requests: normal.requests,
						chargedRounds: normal.chargedRounds,
						toolStarts: normal.toolStarts,
						revision: normal.revision,
						persistedRevision: normal.persistedRevision,
						economics: "valid attribution (schema v2, inputTokens 10, eligibleAttempts 1)",
					},
					absent: {
						requests: absent.requests,
						chargedRounds: absent.chargedRounds,
						toolStarts: absent.toolStarts,
						revision: absent.revision,
						persistedRevision: absent.persistedRevision,
						economics: "explicit typed absence",
					},
					throwing: {
						requests: throwing.requests,
						chargedRounds: throwing.chargedRounds,
						toolStarts: throwing.toolStarts,
						revision: throwing.revision,
						persistedRevision: throwing.persistedRevision,
						economics: "valid attribution (schema v2, inputTokens 10, eligibleAttempts 1)",
					},
				},
			},
			"SYNTHETIC_REAL",
			"identical authority/cardinality/charge/persistence; diagnostic difference only",
			"identical authority/cardinality/charge/persistence; attribution vs explicit absence",
		)
	}, 180000)
})
