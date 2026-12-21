/**
 * ACT-CLINEMM-TDP-03-C8 — frozen-subject executable qualification witnesses.
 *
 * EVIDENCE CLASS:
 *  - W1 baseline / mixed / adapter-loss / accounting: SYNTHETIC_REAL — real
 *    production runtime/sink/host/capture/export/ZIP with a deterministic
 *    offline provider or controlled synthetic observations. No paid/live call.
 *  - W1 mixed RETRY: REAL SDK provider retry on offline transport (a real
 *    `@cline/agents` AgentRuntime). A failing provider stream emits NO usage
 *    (source semantics), so the failed certified submission is UNKNOWN while the
 *    successful retry is KNOWN — never an invented value.
 *  - W2 mutation isolation / timing / noninterference: REAL_PRODUCTION_SEAM.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { captureIncidentTwlAllocation } from "@/sdk/incident-twl-allocation"
import { clearManualIncidents } from "@/sdk/manual-incident-capture"
import { composeModelBehaviorTraceSinks } from "../roundc-latency-trace-runtime"
import {
	ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS,
	exportAttemptEconomicsEvidence,
	interpretAttemptEconomicsSchemaVersion,
} from "../task-work-ledger/dispatch-attribution"
import {
	dispatchAttributionProjectionForSession,
	dispatchAttributionTimingForSession,
	observeDispatchFromProviderSubmission,
	observeProviderRequestEndpoint,
	setDispatchAttributionMonotonicClock,
	TDP03_DISPATCH_ATTRIBUTION_SINK,
} from "../task-work-ledger/dispatch-attribution-runtime"
import { exactUtf8ByteLength } from "../task-work-ledger/evolution-timeline"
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

const OBJECTIVE = "Frozen-subject executable qualification of attempt-based economics"
const EPOCH = 0
const FIXTURE_OUTPUT = 5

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
	root = mkdtempSync(join(tmpdir(), "tdp03c8-"))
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
	setDispatchAttributionMonotonicClock(undefined)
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

/** Deterministic offline provider that FAILS once, then SUCCEEDS with usage. */
function transientThenUsageModel(input: number) {
	const requests: unknown[] = []
	let calls = 0
	const model = {
		async stream(request: unknown) {
			requests.push(request)
			calls += 1
			if (calls === 1) {
				return (async function* () {
					yield {
						type: "finish",
						reason: "error",
						error: "synthetic transient provider failure",
						errorRetryable: true,
						errorClass: "rate_limit",
					}
				})()
			}
			return (async function* () {
				yield { type: "text-delta", text: "done" }
				yield {
					type: "usage",
					usage: { inputTokens: input, outputTokens: FIXTURE_OUTPUT, cacheReadTokens: 2, cacheWriteTokens: 1 },
				}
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
	runtimeInstanceId: "extension-host-tdp03c8",
	extensionVersion: "0.0.0-tdp03c8",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TDP-03 C8 witness - no build provenance artifact was present",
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

function inputMetricOf(record: Record<string, unknown>): Record<string, unknown> {
	const economics = record.attemptEconomics as Record<string, unknown> | null | undefined
	expect(economics).toBeTruthy()
	const metrics = economics?.metrics as Array<Record<string, unknown>>
	const input = metrics.find((m) => m.metric === "inputTokens")
	expect(input).toBeDefined()
	return input as Record<string, unknown>
}

// ---------------------------------------------------------------------------
// W1 — baseline v2 numeric ZIP
// ---------------------------------------------------------------------------

describe("W1 baseline v2 — real ZIP numeric and normalization (SYNTHETIC_REAL)", () => {
	it("distinguishes provider input 10 vs 100 with schema v2 and intact cache normalization", async () => {
		const sessionTen = "SESSION-TDP03C8-BASE-TEN"
		await attachSelected(sessionTen)
		await runOneAttempt(sessionTen, {
			inputTokens: 10,
			outputTokens: FIXTURE_OUTPUT,
			cacheReadTokens: 2,
			cacheWriteTokens: 1,
		})
		const recordsTen = await exportMember(sessionTen, "incident-c8-ten.zip")
		expect(recordsTen).toHaveLength(1)
		const inputTen = inputMetricOf(recordsTen[0])
		expect(inputTen.knownSubtotal).toBe(10)
		expect(inputTen.knownCount).toBe(1)
		expect(inputTen.basis).toBe("attempt")
		expect(inputTen.normalization).toBe("complete_prompt_tokens_including_cache_read_subset")
		const econTen = recordsTen[0].attemptEconomics as Record<string, unknown>
		expect(econTen.schemaVersion).toBe(2)
		expect(econTen.populationBasis).toBe(ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS)
		expect(interpretAttemptEconomicsSchemaVersion(econTen).comparableAsSubmittedAttemptDenominator).toBe(true)
		expect(econTen.attributionBasis).toBe("original_logical_dispatch_owner")
		expect(econTen.usageBasis).toBe("physical_attempt")
		const metricsTen = econTen.metrics as Array<Record<string, unknown>>
		expect(metricsTen.find((m) => m.metric === "cacheReadTokens")?.knownSubtotal).toBe(2)
		expect(metricsTen.find((m) => m.metric === "cacheWriteTokens")?.knownSubtotal).toBe(1)

		const sessionHundred = "SESSION-TDP03C8-BASE-HUNDRED"
		await attachSelected(sessionHundred)
		await runOneAttempt(sessionHundred, {
			inputTokens: 100,
			outputTokens: FIXTURE_OUTPUT,
			cacheReadTokens: 2,
			cacheWriteTokens: 1,
		})
		const recordsHundred = await exportMember(sessionHundred, "incident-c8-hundred.zip")
		const inputHundred = inputMetricOf(recordsHundred[0])
		expect(inputHundred.knownSubtotal).toBe(100)
		expect((inputHundred.knownSubtotal as number) - (inputTen.knownSubtotal as number)).toBe(90)
	}, 120000)
})

// ---------------------------------------------------------------------------
// W1 — mixed usage and actual SDK retry (REAL SDK retry on offline transport)
// ---------------------------------------------------------------------------

describe("W1 mixed retry — real SDK provider retry through the real ZIP (SYNTHETIC_REAL)", () => {
	it("a failed attempt is UNKNOWN (no provider usage) and the successful retry is KNOWN", async () => {
		const sessionId = "SESSION-TDP03C8-MIXED-RETRY"
		await attachSelected(sessionId)
		const { model, requests } = transientThenUsageModel(10)
		const runtime = new AgentRuntime({
			model,
			tools: [],
			systemPrompt: "test prompt",
			sessionId,
			maxIterations: 3,
			modelBehaviorTraceSink: TDP03_DISPATCH_ATTRIBUTION_SINK,
		} as never)
		await runtime.run("go")
		// The real SDK retried the transient provider failure once.
		expect(requests).toHaveLength(2)

		const records = await exportMember(sessionId, "incident-c8-mixed.zip")
		expect(records).toHaveLength(1)
		const econ = records[0].attemptEconomics as Record<string, unknown>
		expect(econ.schemaVersion).toBe(2)
		// Both physical submissions are certified; only the successful one
		// carries provider usage.
		expect(econ.eligibleAttempts).toBe(2)
		expect(econ.coverage).toBe("partial")
		const input = inputMetricOf(records[0])
		expect(input.knownCount).toBe(1)
		expect(input.unknownCount).toBe(1)
		expect(input.knownSubtotal).toBe(10)
		const unknownReasons = input.unknownReasons as Record<string, number>
		expect(unknownReasons.attempt_usage_absent).toBe(1)
		// Accounting conservation: the reported subtotal matches the per-owner
		// bucket, and the semantics partition is provider_reported.
		const partition = (input.partitions as Array<Record<string, unknown>>)[0]
		expect(partition.semantics).toBe("provider_reported")
		const owned = (partition.owned as Array<Record<string, unknown>>)[0]
		expect(owned.subtotal).toBe(10)
		expect(owned.knownCount).toBe(1)
		expect(typeof owned.ownerRef).toBe("string")
	}, 120000)

	it("one logical preparation with two certified submissions keeps one unknown and one known", async () => {
		const sessionId = "SESSION-TDP03C8-MIXED-CERT"
		await attachSelected(sessionId)
		const base = {
			sessionId,
			runId: "run-cert",
			iteration: 1,
			preparationRequestId: "prep-cert",
		}
		// Two distinct physical submissions under ONE logical preparation.
		observeDispatchFromProviderSubmission({ ...base, modelRequestId: "attempt-A" })
		observeDispatchFromProviderSubmission({ ...base, modelRequestId: "attempt-B" })
		// attempt-A succeeds with usage input=10; attempt-B never reports usage.
		expect(
			observeProviderRequestEndpoint({
				...base,
				modelRequestId: "attempt-A",
				providerId: "provider-x",
				payload: { usageAvailable: true, inputTokens: 10, outputTokens: 5, cacheReadTokens: 2, cacheWriteTokens: 1 },
			}),
		).toBe(true)
		expect(
			observeProviderRequestEndpoint({
				...base,
				modelRequestId: "attempt-B",
				providerId: "provider-x",
				payload: { usageAvailable: false },
			}),
		).toBe(true)

		const records = await exportMember(sessionId, "incident-c8-cert.zip")
		const econ = records[0].attemptEconomics as Record<string, unknown>
		expect(econ.eligibleAttempts).toBe(2)
		expect(econ.coverage).toBe("partial")
		const input = inputMetricOf(records[0])
		expect(input.knownCount).toBe(1)
		expect(input.unknownCount).toBe(1)
		expect(input.knownSubtotal).toBe(10)
	}, 120000)
})

// ---------------------------------------------------------------------------
// W1 — adapter loss (bounded per-logical attempt index, scoped loss disclosed)
// ---------------------------------------------------------------------------

describe("W1 adapter loss — 35 distinct submissions disclose exactly 3 drops (SYNTHETIC_REAL)", () => {
	it("discloses the bounded per-logical attempt drops and a non-complete coverage in the real ZIP", async () => {
		const sessionId = "SESSION-TDP03C8-LOSS"
		await attachSelected(sessionId)
		const base = { sessionId, runId: "run-loss", iteration: 1, preparationRequestId: "prep-loss" }
		for (let i = 0; i < 35; i += 1) {
			observeDispatchFromProviderSubmission({ ...base, modelRequestId: `attempt-${i}` })
		}
		// Give the first retained attempt a known usage so the population carries a
		// numeric subtotal alongside the loss.
		expect(
			observeProviderRequestEndpoint({
				...base,
				modelRequestId: "attempt-0",
				providerId: "provider-x",
				payload: { usageAvailable: true, inputTokens: 10, outputTokens: 5, cacheReadTokens: 2, cacheWriteTokens: 1 },
			}),
		).toBe(true)

		const records = await exportMember(sessionId, "incident-c8-loss.zip")
		expect(records).toHaveLength(1)
		const econ = records[0].attemptEconomics as Record<string, unknown>
		const adapterLoss = econ.adapterLoss as Record<string, unknown> | undefined
		expect(adapterLoss).toBeTruthy()
		expect(adapterLoss?.attemptObservationDrops).toBe(3)
		// Coverage is downgraded — a lossy adapter population is never "complete".
		expect(econ.coverage).not.toBe("complete_relative_to_retained")
	}, 120000)
})

// ---------------------------------------------------------------------------
// W1 — accounting conservation (true zero vs unknown; semantics)
// ---------------------------------------------------------------------------

describe("W1 accounting conservation — unknown provider usage is never zero (SYNTHETIC_REAL)", () => {
	it("reports a submitted-but-usage-less attempt as UNKNOWN and partial, never zero", async () => {
		const sessionId = "SESSION-TDP03C8-UNKNOWN"
		await attachSelected(sessionId)
		await runOneAttempt(sessionId, null)
		const records = await exportMember(sessionId, "incident-c8-unknown.zip")
		const econ = records[0].attemptEconomics as Record<string, unknown>
		expect(econ.eligibleAttempts).toBe(1)
		expect(econ.coverage).toBe("partial")
		const input = inputMetricOf(records[0])
		expect(input.knownCount).toBe(0)
		expect(input.unknownCount).toBe(1)
		// The KNOWN subtotal is the sum over an EMPTY known set (0); the unknown
		// attempt is carried by unknownCount/coverage, never fabricated as a
		// known zero.
		expect(input.knownSubtotal).toBe(0)
		expect(input.unknownReason).not.toBeNull()
	}, 120000)
})

// ---------------------------------------------------------------------------
// W2 — retained provenance, mutation isolation (REAL_PRODUCTION_SEAM)
// ---------------------------------------------------------------------------

describe("W2 mutation isolation — a captured retained economics value is detached", () => {
	it("mutating a captured nested retained value does not change later recaptures or the ZIP", async () => {
		const sessionId = "SESSION-TDP03C8-MUTATION"
		await attachSelected(sessionId)
		await runOneAttempt(sessionId, {
			inputTokens: 10,
			outputTokens: FIXTURE_OUTPUT,
			cacheReadTokens: 2,
			cacheWriteTokens: 1,
		})
		disposeTaskWorkLedgerBinding(sessionId)

		const capture = captureIncidentTwlAllocation({ taskId: sessionId, sessionId })
		expect(capture.evidence).toBeDefined()
		const capturedEconomics = capture.evidence?.attemptEconomics as Record<string, unknown> | undefined
		expect(capturedEconomics).toBeTruthy()
		const capturedMetrics = capturedEconomics?.metrics as Array<Record<string, unknown>>
		const capturedInput = capturedMetrics.find((m) => m.metric === "inputTokens") as Record<string, unknown>
		expect(capturedInput.knownSubtotal).toBe(10)

		// A harmless test-local consumer attempts to mutate the captured nested
		// economics value. Any of: refusal (throw), or mutation of a detached copy,
		// is acceptable; corrupting the retained pair is not.
		try {
			capturedInput.knownSubtotal = 999
		} catch {
			// mutation refused — acceptable
		}

		// Recapture from the retained cache must still report the original value.
		const recapture = captureIncidentTwlAllocation({ taskId: sessionId, sessionId })
		const recapturedEconomics = recapture.evidence?.attemptEconomics as Record<string, unknown> | undefined
		const recapturedInput = (recapturedEconomics?.metrics as Array<Record<string, unknown>>).find(
			(m) => m.metric === "inputTokens",
		) as Record<string, unknown>
		expect(recapturedInput.knownSubtotal).toBe(10)

		// A subsequent real export must also be unchanged.
		const records = await exportMember(sessionId, "incident-c8-mutation.zip")
		expect(inputMetricOf(records[0]).knownSubtotal).toBe(10)
	}, 120000)
})

// ---------------------------------------------------------------------------
// W2 — timing and coverage (controlled monotonic clock, REAL_PRODUCTION_SEAM)
// ---------------------------------------------------------------------------

describe("W2 timing — controlled monotonic endpoint, replay and honest absence", () => {
	it("records a first-accepted interval, keeps it on replay, and never infers a logical terminal from one attempt", async () => {
		let now = 100
		setDispatchAttributionMonotonicClock(() => now)
		const sessionId = "SESSION-TDP03C8-TIMING"
		await attachSelected(sessionId)
		const base = { sessionId, runId: "run-timing", iteration: 1, preparationRequestId: "prep-timing-1" }

		// First accepted submission at t=100.
		now = 100
		observeDispatchFromProviderSubmission({ ...base, modelRequestId: "timing-attempt-0" })
		// Endpoint at t=140.
		now = 140
		expect(
			observeProviderRequestEndpoint({
				...base,
				modelRequestId: "timing-attempt-0",
				providerId: "provider-x",
				payload: { usageAvailable: true, inputTokens: 10, outputTokens: 5, cacheReadTokens: 2, cacheWriteTokens: 1 },
			}),
		).toBe(true)
		// Replay a later endpoint at t=900 — the first accepted endpoint must win.
		now = 900
		observeProviderRequestEndpoint({
			...base,
			modelRequestId: "timing-attempt-0",
			providerId: "provider-x",
			payload: { usageAvailable: true, inputTokens: 10, outputTokens: 5, cacheReadTokens: 2, cacheWriteTokens: 1 },
		})

		// A second logical invocation with TWO attempts and one endpoint: a first
		// attempt's endpoint must not masquerade as the logical completion.
		const multi = { sessionId, runId: "run-timing", iteration: 1, preparationRequestId: "prep-timing-2" }
		now = 200
		observeDispatchFromProviderSubmission({ ...multi, modelRequestId: "timing-multi-0" })
		now = 210
		observeDispatchFromProviderSubmission({ ...multi, modelRequestId: "timing-multi-1" })
		now = 260
		observeProviderRequestEndpoint({
			...multi,
			modelRequestId: "timing-multi-0",
			providerId: "provider-x",
			payload: { usageAvailable: true, inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 },
		})

		// A third logical invocation with a submission but NO endpoint (unknown).
		const absent = { sessionId, runId: "run-timing", iteration: 1, preparationRequestId: "prep-timing-3" }
		now = 300
		observeDispatchFromProviderSubmission({ ...absent, modelRequestId: "timing-absent-0" })

		const projection = dispatchAttributionProjectionForSession(sessionId)
		expect(projection).not.toBeNull()
		const invocations = projection?.invocations ?? []
		const timing = dispatchAttributionTimingForSession(sessionId)
		// The timing array is parallel to `projection.invocations` (same order).
		expect(timing).toHaveLength(invocations.length)
		const timingFor = (prep: string) => {
			const index = invocations.findIndex((i) => i.record.key.preparationRequestId === prep)
			expect(index).toBeGreaterThanOrEqual(0)
			return timing[index]
		}
		// First invocation: exact accepted start/end, single attempt.
		const first = timingFor("prep-timing-1")
		expect(first).toBeTruthy()
		expect(first?.attemptCount).toBe(1)
		expect(first?.endpointState).toBe("observed")
		expect(first?.dispatchedAtMonotonicMs).toBe(100)
		expect(first?.endpointAtMonotonicMs).toBe(140)
		expect((first?.endpointAtMonotonicMs as number) - (first?.dispatchedAtMonotonicMs as number)).toBe(40)
		// Replay was stable: still 140, never 900.
		expect(first?.endpointAtMonotonicMs).not.toBe(900)

		// Second invocation: two attempts → no logical terminal inferred.
		const second = timingFor("prep-timing-2")
		expect(second?.attemptCount).toBe(2)
		expect(second?.endpointState).not.toBe("observed")
		expect(second?.endpointAtMonotonicMs).toBeNull()

		// Third invocation: submission with no endpoint → explicit unknown.
		const third = timingFor("prep-timing-3")
		expect(third?.attemptCount).toBe(1)
		expect(third?.endpointState).toBe("missing")
		expect(third?.endpointAtMonotonicMs).toBeNull()
	}, 120000)
})

// ---------------------------------------------------------------------------
// W2 — noninterference (normal / absent / throwing diagnostic seam)
// ---------------------------------------------------------------------------

describe("W2 noninterference — diagnostic seam leaves execution and canonical accounting unchanged", () => {
	async function runMode(
		mode: "normal" | "absent" | "throwing",
		sessionId: string,
	): Promise<{
		requests: number
		activeItemId: unknown
		revision: unknown
		chargedRounds: unknown
		runtimeDone: boolean
	}> {
		const attached = await attachSelected(sessionId)
		const { model, requests } = usageModel({
			inputTokens: 10,
			outputTokens: FIXTURE_OUTPUT,
			cacheReadTokens: 2,
			cacheWriteTokens: 1,
		})
		const throwing = {
			onProviderRequestSubmitted: () => {
				throw new Error("injected observer failure")
			},
			onProviderRequestCompleted: () => {
				throw new Error("injected observer failure")
			},
		}
		const sink =
			mode === "normal"
				? TDP03_DISPATCH_ATTRIBUTION_SINK
				: mode === "throwing"
					? composeModelBehaviorTraceSinks(TDP03_DISPATCH_ATTRIBUTION_SINK, throwing)
					: undefined
		const runtime = new AgentRuntime({
			model,
			tools: [],
			systemPrompt: "test prompt",
			sessionId,
			maxIterations: 2,
			...(sink ? { modelBehaviorTraceSink: sink } : {}),
		} as never)
		let runtimeDone = false
		await runtime.run("go")
		runtimeDone = true
		const modelView = attached.binding.coordinator.model()
		const records = await exportMember(sessionId, `incident-c8-nonint-${mode}.zip`)
		const committed = records[0].committed as Record<string, unknown> | null | undefined
		return {
			requests: requests.length,
			activeItemId: modelView.activeItemId,
			revision: modelView.revision,
			chargedRounds: committed?.chargedRounds,
			runtimeDone,
		}
	}

	it("provider cardinality, committed owner selection and canonical charged rounds are identical across modes", async () => {
		const normal = await runMode("normal", "SESSION-TDP03C8-NI-NORMAL")
		const absent = await runMode("absent", "SESSION-TDP03C8-NI-ABSENT")
		const throwing = await runMode("throwing", "SESSION-TDP03C8-NI-THROWING")

		for (const mode of [normal, absent, throwing]) {
			expect(mode.runtimeDone).toBe(true)
			expect(mode.requests).toBe(1)
		}
		// Committed owner selection and revision are identical (diagnostic seam is
		// authority-free).
		expect(absent.activeItemId).toBe(normal.activeItemId)
		expect(throwing.activeItemId).toBe(normal.activeItemId)
		expect(absent.revision).toBe(normal.revision)
		expect(throwing.revision).toBe(normal.revision)
		// Canonical charged rounds are identical.
		expect(absent.chargedRounds).toBe(normal.chargedRounds)
		expect(throwing.chargedRounds).toBe(normal.chargedRounds)
	}, 120000)
})

// ---------------------------------------------------------------------------
// Q06 — exact UTF-8 byte budget and multibyte canary (real ZIP + canonical exporter)
// ---------------------------------------------------------------------------

describe("Q06 export budget and exact UTF-8 (SYNTHETIC_REAL)", () => {
	it("emitted ZIP subrecord is within the exact UTF-8 byte budget and ASCII-only; the UTF-8 helper counts multibyte", async () => {
		const sessionId = "SESSION-TDP03C8-UTF8"
		await attachSelected(sessionId)
		await runOneAttempt(sessionId, {
			inputTokens: 10,
			outputTokens: FIXTURE_OUTPUT,
			cacheReadTokens: 2,
			cacheWriteTokens: 1,
		})
		const records = await exportMember(sessionId, "incident-c8-utf8.zip")
		const record = records[0]
		// The budgeted subrecord is the attempt-economics object (the whole
		// allocation record carries unrelated timeline/committed sections). The
		// incumbent 8192-byte budget governs THIS subrecord.
		const economics = record.attemptEconomics as Record<string, unknown>
		expect(economics).toBeTruthy()
		const text = JSON.stringify(economics)
		expect(exactUtf8ByteLength(economics)).toBeLessThanOrEqual(8192)
		// The emitted structure is ASCII-only — no raw multibyte structural canary.
		let multibyte = false
		for (let i = 0; i < text.length; i += 1) {
			if (text.charCodeAt(i) > 127) multibyte = true
		}
		expect(multibyte).toBe(false)
		// A raw multibyte privacy canary is absent from the emitted bytes.
		expect(text).not.toContain("\u03a9") // Ω
		expect(text).not.toContain("\u6d4b") // 测
		// The shared UTF-8 helper counts multibyte (more bytes than code units).
		const canary = "canary-\u03a9-\u6d4b"
		expect(exactUtf8ByteLength(canary)).toBeGreaterThan(JSON.stringify(canary).length)

		// Canonical exporter: a budget below the minimum envelope is a typed
		// ABSENCE and a budget strictly between the minimum envelope and the full
		// record omits metrics deterministically.
		//
		// ACT-CLINEMM-TDP-03-C9 (P1 repair): the C8 tight-budget comparison used a
		// FIXED budget of 700 inside a conditional `if (tight.kind === "evidence")`,
		// which for this fixture sat BELOW the minimum envelope — so the branch
		// never exercised omission. The budget is now DERIVED from the measured
		// minimum envelope and the measured full record, and the omission is
		// DEMANDED, never conditional.
		const projection = dispatchAttributionProjectionForSession(sessionId)
		expect(projection).not.toBeNull()
		if (!projection) return
		const capture = { origin: "live" as const, capturedLedgerRevision: 1, capturedAt: "2026-01-01T00:00:00.000Z" }
		const tiny = exportAttemptEconomicsEvidence(projection, capture, 10)
		expect(tiny.kind).toBe("unavailable")
		if (tiny.kind !== "unavailable") return
		expect(tiny.reason).toBe("export_budget_exceeds_minimum_envelope")
		const minimumEnvelopeBytes = tiny.bytes
		const full = exportAttemptEconomicsEvidence(projection, capture, 8192)
		expect(full.kind).toBe("evidence")
		if (full.kind !== "evidence") return
		expect(full.record.omitted.metrics).toBe(0)
		expect(full.bytes).toBeGreaterThan(minimumEnvelopeBytes + 1)
		const tightBudget = full.bytes - 1
		expect(tightBudget).toBeGreaterThan(minimumEnvelopeBytes)
		const tight = exportAttemptEconomicsEvidence(projection, capture, tightBudget)
		expect(tight.kind).toBe("evidence")
		if (tight.kind !== "evidence") return
		expect(tight.bytes).toBe(exactUtf8ByteLength(tight.record))
		expect(tight.bytes).toBeLessThanOrEqual(tightBudget)
		expect(tight.record.emitted.metrics + tight.record.omitted.metrics).toBe(4)
		expect(tight.record.omitted.metrics).toBeGreaterThan(0)
		expect(tight.record.coverage).not.toBe("complete_relative_to_retained")
	}, 120000)
})
