/**
 * ACT-CLINEMM-TDP-03-C7 — W0/W1 RED/GREEN witnesses for the two remaining P0
 * blockers of the revised TDP-03 attempt-based economics contract.
 *
 * EVIDENCE CLASS
 *   - the schema-version / interpretive witnesses are SYNTHETIC (isolated core).
 *   - the composed witnesses are REAL_PRODUCTION_SEAM / SYNTHETIC_REAL: the
 *     shipped SDK AgentRuntime, the PRODUCTION dispatch-attribution sink, the
 *     REAL TWL session host / coordinator, the REAL manual incident capture,
 *     the REAL operator export and the REAL ZIP writer. A deterministic offline
 *     provider is used; no paid or live call is made.
 *
 * S1 (P0) — VERSIONED SCHEMA. C5 and C6 emitted the SAME `attemptEconomics`
 *   schema version for INCOMPATIBLE population semantics: under v1 the same two
 *   submitted attempts read eligibleAttempts=1 / unknownCount=0 (receipt
 *   covered) in C5 and eligibleAttempts=2 / unknownCount=1 in C6. The v2
 *   producer must declare version 2, and a legacy v1 record must stay READABLE
 *   while remaining UNQUALIFIED as a submitted-attempt denominator — never
 *   promoted by its shape.
 *
 * S2 (P0) — CAPTURE AUTHORITY. The retained after-disposal capture validated
 *   only `capturedLedgerRevision === cut`. An equal numeric revision across a
 *   different task/epoch is NOT identity. A live authoritative scope with no
 *   matching observation is explicit absence (never a retained fallback), and a
 *   retained record is served only for the matching full scope AND cut.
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
import { TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_SCOPE } from "../task-work-ledger/allocation-evidence"
import {
	ATTEMPT_ECONOMICS_LEGACY_SCHEMA_VERSION,
	ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS,
	ATTEMPT_ECONOMICS_SCHEMA_VERSION,
	type DispatchAttributionScope,
	DispatchAttributionStore,
	exportAttemptEconomicsEvidence,
	interpretAttemptEconomicsSchemaVersion,
	knownMetric,
	type LogicalInvocationKey,
	UNKNOWN_METRIC,
	type UsageReceipt,
} from "../task-work-ledger/dispatch-attribution"
import { TDP03_DISPATCH_ATTRIBUTION_SINK } from "../task-work-ledger/dispatch-attribution-runtime"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	retainedAttemptEconomicsRevisionForTesting,
	retainedAttemptEconomicsScopeForTesting,
	setTaskWorkLedgerSessionEpochResolver,
} from "../task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const OBJECTIVE = "Versioned attempt economics through the real capture/export boundary"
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
	root = mkdtempSync(join(tmpdir(), "tdp03c7-"))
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

// ---------------------------------------------------------------------------
// S1 — versioned schema (SYNTHETIC)
// ---------------------------------------------------------------------------

const S1_SESSION = "SESSION-C7-SCHEMA"

/**
 * The EXACT C5 record shape for the review's discriminator: two submitted
 * attempts, the first with input=10, the second with no provider usage. Under
 * v1 (receipt-covered population) this reads eligible=1 / known=1 / unknown=0.
 */
const LEGACY_C5_V1_FIXTURE = Object.freeze({
	schemaVersion: ATTEMPT_ECONOMICS_LEGACY_SCHEMA_VERSION,
	attributionBasis: "original_logical_dispatch_owner",
	usageBasis: "physical_attempt",
	capture: {
		origin: "live",
		capturedLedgerRevision: 3,
		capturedAt: "2026-01-01T00:00:00.000Z",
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
})

function scopeEpoch(epoch: number): DispatchAttributionScope {
	return { sessionId: S1_SESSION, taskId: "task-c7", observationEpoch: epoch }
}

function keyOf(scope: DispatchAttributionScope, prep: string): LogicalInvocationKey {
	return {
		sessionId: scope.sessionId,
		taskId: scope.taskId,
		observationEpoch: scope.observationEpoch,
		runId: "run-1",
		iteration: 1,
		preparationRequestId: prep,
	}
}

function receiptFor(key: LogicalInvocationKey, attemptId: string, input: number | null): UsageReceipt {
	const metrics =
		input === null
			? {
					inputTokens: UNKNOWN_METRIC,
					outputTokens: UNKNOWN_METRIC,
					cacheReadTokens: UNKNOWN_METRIC,
					cacheWriteTokens: UNKNOWN_METRIC,
					cacheBasis: "inclusive" as const,
					basis: "attempt" as const,
					semantics: "provider_reported" as const,
					providerId: "provider-x",
				}
			: {
					inputTokens: knownMetric(input),
					outputTokens: knownMetric(5),
					cacheReadTokens: knownMetric(2),
					cacheWriteTokens: knownMetric(1),
					cacheBasis: "inclusive" as const,
					basis: "attempt" as const,
					semantics: "provider_reported" as const,
					providerId: "provider-x",
				}
	return {
		receiptId: `attempt-usage:${attemptId}`,
		receiptRevision: "attempt-final-1",
		key,
		providerAttemptId: attemptId,
		serviceDurationMs: input === null ? UNKNOWN_METRIC : knownMetric(40),
		finality: "final",
		revisionSemantics: "unsupported",
		metrics,
	}
}

describe("C7-S1 (P0) — the attempt-economics subrecord is versioned by POPULATION", () => {
	it("emits schema v2 with the certified-submission population basis for two submitted attempts", () => {
		const scope = scopeEpoch(0)
		const store = new DispatchAttributionStore(scope)
		const key = keyOf(scope, "prep-1")
		store.captureDispatch({
			key,
			committedLedgerRevision: 3,
			activeItemId: "owner-A",
			bindingReadable: true,
			boundAtMonotonicMs: 100,
		})
		// Two CERTIFIED physical submissions: one with usage, one without.
		store.certifyAttemptSubmission(key, "attempt-A")
		store.certifyAttemptSubmission(key, "attempt-B")
		store.admitReceipt(receiptFor(key, "attempt-A", 10))

		const exported = exportAttemptEconomicsEvidence(
			store.project(),
			{ origin: "live", capturedLedgerRevision: 3, capturedAt: "2026-01-01T00:00:00.000Z" },
			8192,
		)
		expect(exported.kind).toBe("evidence")
		if (exported.kind !== "evidence") return
		const record = exported.record
		expect(record.schemaVersion).toBe(ATTEMPT_ECONOMICS_SCHEMA_VERSION)
		expect(record.schemaVersion).toBe(2)
		expect(record.populationBasis).toBe(ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS)
		// Submission-based denominator: BOTH submitted attempts are eligible.
		expect(record.eligibleAttempts).toBe(2)
		const input = record.metrics.find((m) => m.metric === "inputTokens")
		expect(input?.knownCount).toBe(1)
		expect(input?.unknownCount).toBe(1)
		expect(input?.knownSubtotal).toBe(10)
		expect(record.coverage).toBe("partial")
	})

	it("keeps a legacy v1 record readable but UNQUALIFIED — never promoted by its shape", () => {
		const legacy = interpretAttemptEconomicsSchemaVersion(LEGACY_C5_V1_FIXTURE)
		expect(legacy.declaredVersion).toBe(1)
		expect(legacy.recognized).toBe(true)
		expect(legacy.populationSemantics).toBe("legacy_receipt_population")
		expect(legacy.comparableAsSubmittedAttemptDenominator).toBe(false)
		expect(typeof legacy.reason).toBe("string")
		// The raw legacy record is preserved verbatim (never rewritten/normalized).
		expect(LEGACY_C5_V1_FIXTURE.eligibleAttempts).toBe(1)
		expect(LEGACY_C5_V1_FIXTURE.coverage).toBe("complete_relative_to_retained")

		// A C6 archive carrying submission semantics UNDER THE OLD NUMBER is NOT
		// guessed from its shape: the extra v2 marker never promotes a v1 record.
		const v1WithMarkerShape = {
			...LEGACY_C5_V1_FIXTURE,
			populationBasis: ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS,
		}
		expect(interpretAttemptEconomicsSchemaVersion(v1WithMarkerShape).comparableAsSubmittedAttemptDenominator).toBe(false)

		// v2 is unambiguous and comparable.
		const current = interpretAttemptEconomicsSchemaVersion({
			schemaVersion: ATTEMPT_ECONOMICS_SCHEMA_VERSION,
			eligibleAttempts: 2,
		})
		expect(current.populationSemantics).toBe("certified_submissions")
		expect(current.comparableAsSubmittedAttemptDenominator).toBe(true)

		// A record declaring no / an unknown version is unknown, not comparable.
		expect(interpretAttemptEconomicsSchemaVersion({}).recognized).toBe(false)
		expect(interpretAttemptEconomicsSchemaVersion({ schemaVersion: 99 }).populationSemantics).toBe("unknown")
		expect(interpretAttemptEconomicsSchemaVersion(null).declaredVersion).toBeNull()
	})
})

// ---------------------------------------------------------------------------
// Composed production-seam harness (REAL_PRODUCTION_SEAM / SYNTHETIC_REAL)
// ---------------------------------------------------------------------------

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
	runtimeInstanceId: "extension-host-tdp03c7",
	extensionVersion: "0.0.0-tdp03c7",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TDP-03 C7 witness - no build provenance artifact was present",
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

describe("C7-S1 (REAL_PRODUCTION_SEAM) — the actual exported member declares schema v2", () => {
	it("carries schemaVersion 2 and the certified-submission marker in the real ZIP/JSONL", async () => {
		const sessionId = "SESSION-TDP03C7-SCHEMA"
		const attached = await attach(sessionId)
		const inspected = await attached.call({ operation: "inspect" })
		await attached.call({ operation: "select", itemId: "root", expectedRevision: tokenOf(inspected) })
		await runOneAttempt(sessionId, { inputTokens: 10, outputTokens: 5, cacheReadTokens: 2, cacheWriteTokens: 1 })
		const records = await exportMember(sessionId, "incident-schema.zip")
		expect(records).toHaveLength(1)
		const economics = records[0].attemptEconomics as Record<string, unknown>
		expect(economics.schemaVersion).toBe(2)
		expect(economics.populationBasis).toBe(ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS)
		expect(interpretAttemptEconomicsSchemaVersion(economics).comparableAsSubmittedAttemptDenominator).toBe(true)
	}, 90000)
})

// ---------------------------------------------------------------------------
// S2 — capture authority (REAL host lifecycle + captured evidence)
// ---------------------------------------------------------------------------

describe("C7-S2 (P0) — retained capture is bound to full scope AND cut", () => {
	it("refuses retained task-A economics for a rebind at the SAME revision with no B observation", async () => {
		const sessionId = "SESSION-TDP03C7-REBIND"
		const attached = await attach(sessionId)
		const inspected = await attached.call({ operation: "inspect" })
		await attached.call({ operation: "select", itemId: "root", expectedRevision: tokenOf(inspected) })
		await runOneAttempt(sessionId, { inputTokens: 10, outputTokens: 5, cacheReadTokens: 2, cacheWriteTokens: 1 })
		// Live capture: the observed attempt is in the population.
		const live = await exportMember(sessionId, "incident-a-live.zip")
		const liveEconomics = live[0].attemptEconomics as Record<string, unknown>
		expect(liveEconomics.eligibleAttempts).toBe(1)
		// Dispose: the bounded frozen pair is retained with its scope + cut.
		disposeTaskWorkLedgerBinding(sessionId)
		expect(retainedAttemptEconomicsRevisionForTesting(sessionId)).toBeDefined()
		const retainedScope = retainedAttemptEconomicsScopeForTesting(sessionId)
		expect(retainedScope?.taskId).toBe(sessionId)
		expect(retainedScope?.observationEpoch).toBe(EPOCH)
		const disposeRevision = retainedAttemptEconomicsRevisionForTesting(sessionId)

		// POSITIVE CONTROL: a RETAINED capture with the MATCHING scope and cut is
		// readable for this very session.
		const retainedPositive = await exportMember(sessionId, "incident-a-retained.zip")
		const retainedEconomics = retainedPositive[0].attemptEconomics as Record<string, unknown>
		expect((retainedEconomics.capture as Record<string, unknown>).origin).toBe("retained")
		expect(retainedEconomics.eligibleAttempts).toBe(1)

		// Rebind the SAME session at a NEW observation epoch. The restored ledger
		// sits at the SAME committed revision the retained pair was frozen at, and
		// NO dispatch observation exists for the new epoch.
		setTaskWorkLedgerSessionEpochResolver(() => EPOCH + 1)
		const rebound = await attach(sessionId)
		expect(rebound.binding.coordinator.model().revision).toBe(disposeRevision)

		// The unobserved live scope must be EXPLICIT ABSENCE — never the retained
		// task-A economics at an equal numeric revision.
		const reboundRecords = await exportMember(sessionId, "incident-b.zip")
		expect(reboundRecords).toHaveLength(1)
		expect(reboundRecords[0].attemptEconomics ?? null).toBeNull()
		expect(reboundRecords[0].attemptEconomicsUnavailableReason).toBe(TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_SCOPE)
	}, 120000)
})
