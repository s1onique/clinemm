/**
 * ACT-CLINEMM-HAA-04-03-C7 — FINAL SUBMISSION LINEAGE AUTHORITY witness.
 *
 * THE DEFECTS THIS WITNESSES
 * --------------------------
 * (1) PREPARATION != SUBMISSION. `observePreparationAttribution` used to
 *     classify an EVALUATED preparation against the E3 predecessor scratch and
 *     ADVANCE that scratch. An evaluated preparation that was stopped/refused
 *     before dispatch therefore emitted a POSITIVE lineage classification and
 *     became the predecessor of the next real submission.
 * (2) PHYSICAL ADMISSION ORDERING. `onProviderRequestSubmitted` was emitted
 *     BEFORE `enforcePhysicalAdmission()`, so a DENIED physical attempt looked
 *     like a submission although the local adapter was never invoked.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. Deterministic offline provider transport
 * (no network, no paid inference, no credentials). REAL seams driven: the
 * production activation authority, the REAL selected beforeModel path, the
 * shipped SDK `AgentRuntime`, the REAL TDP03 dispatch attribution sink, the
 * ACTUAL retained preparation ring and the ACTUAL ZIP archive readback.
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import * as clineCoreRuntime from "@cline/core"
import {
	clearPreparationAttribution,
	getPreparationAttributionRecords,
	isPreparationAttributionCaptureArmed,
	observePreparationAttribution,
	observeSubmittedRequestLineage,
	setPreparationAttributionCaptureArmed,
} from "@cline/core"
import type { AgentMessage, AgentModelEvent, AgentModelRequest, AgentRuntimeHooks } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { clearManualIncidents } from "@/sdk/manual-incident-capture"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "../dogfood-feature-activation"
import { TDP03_DISPATCH_ATTRIBUTION_SINK } from "../task-work-ledger/dispatch-attribution-runtime"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	setTaskWorkLedgerSessionEpochResolver,
} from "../task-work-ledger/session-host"

const SessionRuntimeCtor = (clineCoreRuntime as unknown as { SessionRuntime: new (config: unknown) => unknown }).SessionRuntime

const MAX_TOOL_RESULT_ENV = "CLINE_MESSAGE_BUILDER_MAX_TOOL_RESULT_CHARS"
const OVERRIDE_ENV = "CLINEMM_HAA_CONTEXT_ATTRIBUTION_CAPTURE"
const ORIGINAL_MAX = process.env[MAX_TOOL_RESULT_ENV]
const ORIGINAL_OVERRIDE = process.env[OVERRIDE_ENV]
const EPOCH = 0
const FIXTURE_USAGE = { inputTokens: 120, outputTokens: 30, cacheReadTokens: 40, cacheWriteTokens: 5 }
const DIGEST_SHAPE = /\b[0-9a-f]{64}\b/

let root = ""
let sessionsDir = ""
let workspace = ""
let storage = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	clearPreparationAttribution()
	resetDogfoodFeatureActivationProfile()
	delete process.env[OVERRIDE_ENV]
	root = mkdtempSync(join(tmpdir(), "haa0403c7-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	storage = join(root, "storage")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(storage, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	setTaskWorkLedgerSessionEpochResolver(() => EPOCH)
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	clearManualIncidents()
	clearPreparationAttribution()
	resetDogfoodFeatureActivationProfile()
	setTaskWorkLedgerSessionEpochResolver(undefined)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	if (ORIGINAL_MAX === undefined) delete process.env[MAX_TOOL_RESULT_ENV]
	else process.env[MAX_TOOL_RESULT_ENV] = ORIGINAL_MAX
	if (ORIGINAL_OVERRIDE === undefined) delete process.env[OVERRIDE_ENV]
	else process.env[OVERRIDE_ENV] = ORIGINAL_OVERRIDE
	rmSync(root, { recursive: true, force: true })
})

type InstalledBeforeModel = NonNullable<AgentRuntimeHooks["beforeModel"]>

const ADMITTED_OVERSIZED_SPLIT = [
	{ type: "text" as const, text: "H".repeat(7_000) },
	{ type: "text" as const, text: "Z".repeat(7_000) },
]

function fixtureConversation(output: unknown): AgentMessage[] {
	return [
		{
			id: "msg_assistant",
			role: "assistant",
			createdAt: 1,
			content: [{ type: "tool-call", toolCallId: "tool_1", toolName: "custom_tool", input: {} }],
		} as unknown as AgentMessage,
		{
			id: "msg_tool",
			role: "tool",
			createdAt: 2,
			content: [
				{
					type: "tool-result",
					toolCallId: "tool_1",
					toolName: "custom_tool",
					output,
					isError: false,
				},
			],
		} as unknown as AgentMessage,
	]
}

type ScriptedAttempt = {
	usage: Record<string, number> | null
	error?: string
	retryable?: boolean
	finish?: "stop" | "max-tokens"
}

/** Deterministic offline provider scripted per physical attempt (adapter spy). */
function scriptedModel(attempts: ScriptedAttempt[]) {
	const requests: AgentModelRequest[] = []
	let index = 0
	const model = {
		async stream(request: AgentModelRequest) {
			requests.push(request)
			const attempt = attempts[Math.min(index, attempts.length - 1)]!
			index += 1
			return (async function* () {
				if (attempt.error !== undefined) {
					yield {
						type: "finish",
						reason: "error",
						error: attempt.error,
						errorClass: "unknown",
						errorRetryable: attempt.retryable === true,
					} as unknown as AgentModelEvent
					return
				}
				yield { type: "text-delta", text: "ok" } as AgentModelEvent
				if (attempt.usage) yield { type: "usage", usage: attempt.usage } as AgentModelEvent
				yield { type: "finish", reason: attempt.finish ?? "stop" } as AgentModelEvent
			})()
		},
	}
	return { model, requests }
}

interface SubmissionObservation {
	sessionId?: string
	runId?: string
	iteration?: number
	preparationRequestId?: string
	modelRequestId?: string
	providerId?: string
	payload?: Record<string, unknown>
}

/** A trace-sink spy that DELEGATES to the REAL TDP03 dispatch sink. */
function spyingSink(): {
	sink: Record<string, unknown>
	submissions: SubmissionObservation[]
} {
	const submissions: SubmissionObservation[] = []
	const real = TDP03_DISPATCH_ATTRIBUTION_SINK as unknown as {
		onProviderRequestSubmitted: (o: SubmissionObservation) => void
		onProviderRequestCompleted: (o: SubmissionObservation) => void
	}
	return {
		submissions,
		sink: {
			onProviderRequestSubmitted(o: SubmissionObservation) {
				submissions.push(o)
				real.onProviderRequestSubmitted(o)
			},
			onProviderRequestCompleted(o: SubmissionObservation) {
				real.onProviderRequestCompleted(o)
			},
		},
	}
}

async function attach(sessionId: string): Promise<void> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Qualify the final-submission lineage admission authority",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the C7 witness requires an attached TWL binding")
}

interface DriveOptions {
	readonly attempts?: ScriptedAttempt[]
	readonly stopAfterPreparation?: boolean
	readonly appendLateMessage?: boolean
	readonly maxPhysicalAttempts?: number
	readonly maxIterations?: number
	readonly sink?: Record<string, unknown>
}

/**
 * Drive the REAL selected beforeModel path plus the REAL AgentRuntime dispatch.
 * `requests` is the INDEPENDENT adapter-invocation witness.
 */
async function driveSelectedPath(sessionId: string, options: DriveOptions = {}) {
	process.env[MAX_TOOL_RESULT_ENV] = "8000"
	const session = new SessionRuntimeCtor({
		providerId: "anthropic",
		modelId: "claude-3-5-sonnet",
		apiKey: "test-key",
		systemPrompt: "You are a helpful assistant.",
		tools: [],
		sessionId,
		conversationId: sessionId,
		hooks: {
			beforeModel: async () => ({ messages: fixtureConversation(ADMITTED_OVERSIZED_SPLIT) }),
		},
	} as never)
	await (session as unknown as { ensureExtensionsInitialized(): Promise<void> }).ensureExtensionsInitialized()
	const installed = (session as unknown as { createRuntimeHooks(): { beforeModel: InstalledBeforeModel } }).createRuntimeHooks()
	const { model, requests } = scriptedModel(options.attempts ?? [{ usage: FIXTURE_USAGE }])
	let beforeModel: InstalledBeforeModel = installed.beforeModel
	if (options.appendLateMessage === true) {
		// A LATER beforeModel transform: the preparation observation has ALREADY
		// been taken inside `installed.beforeModel` (the message-builder output);
		// this appends one message AFTER it, so the FINAL provider request differs.
		beforeModel = (async (ctx: Parameters<InstalledBeforeModel>[0]) => {
			const patch = await installed.beforeModel(ctx)
			const late = {
				id: "msg_late",
				role: "user",
				createdAt: 3,
				content: [{ type: "text", text: "LATE-TRANSFORM-ONLY-IN-FINAL-REQUEST" }],
			} as unknown as AgentMessage
			const base = (patch ?? {}) as { messages?: AgentMessage[] }
			return { ...(patch ?? {}), messages: [...(base.messages ?? []), late] } as never
		}) as InstalledBeforeModel
	}
	if (options.stopAfterPreparation === true) {
		beforeModel = (async (ctx: Parameters<InstalledBeforeModel>[0]) => {
			await installed.beforeModel(ctx)
			return { stop: true } as never
		}) as InstalledBeforeModel
	}
	const runtime = new AgentRuntime({
		model,
		prepareTurn: async () => ({}),
		sessionId,
		conversationId: sessionId,
		maxIterations: options.maxIterations ?? 1,
		...(options.maxPhysicalAttempts !== undefined
			? { resourceLimits: { maxPhysicalAttempts: options.maxPhysicalAttempts } }
			: {}),
		modelBehaviorTraceSink: options.sink ?? TDP03_DISPATCH_ATTRIBUTION_SINK,
		hooks: { beforeModel },
	} as never)
	let status = "unknown"
	try {
		const result = await runtime.run("hello")
		status = result.status
	} catch {
		// A STOP or a provider error is an expected outcome of the scenario.
	}
	return { requests, status }
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-haa0403c7",
	extensionVersion: "0.0.0-haa0403c7",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "HAA-04-03-C7 witness - no build provenance artifact was present",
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

async function exportArchive(sessionId: string, zipName: string): Promise<Record<string, string>> {
	const { captureManualIncident } = await import("@/sdk/manual-incident-capture")
	const captured = await captureManualIncident({
		operatorObservedTaskId: sessionId,
		hostResolvedTaskId: sessionId,
		operatorObservedSessionId: sessionId,
		hostResolvedSessionId: sessionId,
	})
	expect(captured.incident).toBeDefined()
	const prepared = await prepareAutomaticIncidentExport({
		context: { globalStorageUri: { fsPath: storage } },
		activeTaskId: sessionId,
		buildIdentity: BUILD_IDENTITY,
	})
	expect(prepared.ok).toBe(true)
	const bundle = prepared.bundle
	if (!bundle) throw new Error("the export preparation produced no bundle")
	const zipPath = join(root, zipName)
	await writeAutomaticIncidentZip(bundle, zipPath)
	expect(existsSync(zipPath)).toBe(true)
	return membersOf(zipPath)
}

function jsonl(member: string | undefined): Record<string, unknown>[] {
	if (member === undefined) return []
	return member
		.trim()
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

describe("ACT-CLINEMM-HAA-04-03-C7 — final-submission lineage authority (real route)", () => {
	it("C7-ROW1: an ADMITTED preparation that actually invokes the adapter yields ONE eligible lineage observation bound to the exact preparation/attempt and the FINAL representation", async () => {
		const sessionId = "SESSION-HAA0403C7-ROW1"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		expect(isPreparationAttributionCaptureArmed()).toBe(true)

		const { submissions, sink } = spyingSink()
		const { requests, status } = await driveSelectedPath(sessionId, { sink })
		expect(status).toBe("completed")
		// The INDEPENDENT adapter witness: exactly ONE local invocation.
		expect(requests.length).toBe(1)
		// Exactly ONE runtime-emitted submission observation, same identity pair.
		expect(submissions.length).toBe(1)
		expect(submissions[0]?.preparationRequestId).toBeTruthy()
		expect(submissions[0]?.modelRequestId).toBeTruthy()
		// The FINAL representation evidence rode the actual submission payload.
		const payload = submissions[0]?.payload ?? {}
		expect(typeof payload.finalProjectionFingerprint).toBe("string")
		expect(typeof payload.finalProjectionRepresentation).toBe("string")
		expect(typeof payload.finalProjectionRepresentationVersion).toBe("number")
		expect(typeof payload.finalProjectionFingerprintProducer).toBe("string")

		const records = getPreparationAttributionRecords()
		expect(records).toHaveLength(1)
		const r = records[0]!
		expect(r.submitted).toBe(true)
		expect(r.predecessor).toBe("none")
		expect(r.classification).toBe("first-observation")
		// No prior SUBMITTED request exists, so the final relation is unknown.
		expect(r.finalRepresentationRelation).toBe("unknown")
		expect(r.preparationRequestId).toBe(submissions[0]?.preparationRequestId)
		expect(r.stageExact).toBe(true)
		expect(typeof r.stageNet).toBe("number")

		// ACTUAL archive ZIP readback: the retained row is the bounded derived
		// fact, the dispatch join still holds the C5 attempt/usage population,
		// and NO digest or raw content was exported.
		const members = await exportArchive(sessionId, "haa0403c7-row1.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const row = rows[0]!
		expect(row.submitted).toBe(true)
		expect(row.classification).toBe("first-observation")
		expect(row.finalRepresentationRelation).toBe("unknown")
		const dispatch = row.dispatch as { status: string; attempts?: Array<Record<string, unknown>> }
		expect(dispatch.status).toBe("joined")
		expect(dispatch.attempts?.length).toBe(1)
		expect(dispatch.attempts?.[0]?.usageStatus).toBe("known")
		expect(dispatch.attempts?.[0]?.inputTokens).toBe(FIXTURE_USAGE.inputTokens)
		const exported = `${members["cache-evidence-projection-attribution.jsonl"] ?? ""}${members["cache-evidence-summary.json"] ?? ""}`
		expect(exported).not.toContain(String(payload.finalProjectionFingerprint))
		expect(DIGEST_SHAPE.test(exported)).toBe(false)
		expect(exported).not.toContain("LATE-TRANSFORM")
	}, 60000)

	it("C7-ROW2: an EVALUATED preparation stopped before dispatch advances NO submitted lineage, and the next real submission does not compare to the stopped projection", async () => {
		const sessionId = "SESSION-HAA0403C7-ROW2"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)

		// (a) evaluated, NOT submitted.
		const stopped = await driveSelectedPath(sessionId, { stopAfterPreparation: true })
		expect(stopped.requests.length).toBe(0)
		let records = getPreparationAttributionRecords()
		expect(records).toHaveLength(1)
		const evaluated = records[0]!
		// E2 measurement survives; E3 stays UNKNOWN and unsubmitted.
		expect(evaluated.stageExact).toBe(true)
		expect(evaluated.submitted).toBe(false)
		expect(evaluated.predecessor).toBe("unknown")
		expect(evaluated.classification).toBe("unknown")

		// (b) the next REAL submission: it must be the FIRST observed submission.
		const real = await driveSelectedPath(sessionId)
		expect(real.requests.length).toBe(1)
		records = getPreparationAttributionRecords()
		expect(records).toHaveLength(2)
		const submitted = records[1]!
		expect(submitted.submitted).toBe(true)
		expect(submitted.predecessor).toBe("none")
		expect(submitted.classification).toBe("first-observation")
		// The stopped preparation was never a submitted predecessor.
		expect(submitted.preparationRequestId).not.toBe(evaluated.preparationRequestId)
	}, 60000)

	it("C7-ROW3: the PHYSICAL attempt ceiling emits NO submission observation for a denied attempt; emitted eligible identities match the actual adapter invocations", async () => {
		const sessionId = "SESSION-HAA0403C7-ROW3"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)

		const { submissions, sink } = spyingSink()
		const MAX = 2
		const { requests, status } = await driveSelectedPath(sessionId, {
			sink,
			maxPhysicalAttempts: MAX,
			maxIterations: 50,
			attempts: Array.from({ length: 50 }, () => ({
				usage: null,
				error: "503 upstream unavailable",
				retryable: true,
			})),
		})
		expect(status).toBe("failed")
		// The physical ceiling still binds the REAL adapter invocations.
		expect(requests.length).toBe(MAX)
		// Every emitted submission observation is ONE admitted invocation: the
		// denied extra attempt is NOT a submission.
		expect(submissions.length).toBe(MAX)
		const ids = submissions.map((s) => s.modelRequestId)
		expect(new Set(ids).size).toBe(MAX)
		// In this route each admitted attempt re-prepares: the emitted eligible
		// identities are the ACTUAL admitted attempts, bound to their own exact
		// preparation identity.
		const submissionPreparations = new Set(submissions.map((s) => s.preparationRequestId))
		expect(submissionPreparations.size).toBe(MAX)
		const fingerprints = submissions.map((s) => s.payload?.finalProjectionFingerprint)
		expect(typeof fingerprints[0]).toBe("string")
		expect(fingerprints[0]).not.toBe(fingerprints[1])

		// ONE preparation per admitted attempt PLUS the DENIED attempt's evaluated
		// preparation, which is NOT submitted.
		const records = getPreparationAttributionRecords()
		expect(records.length).toBeGreaterThanOrEqual(MAX)
		const submittedRecords = records.filter((r) => r.submitted === true)
		expect(submittedRecords).toHaveLength(MAX)
		const deniedPreparations = records.filter((r) => r.submitted === false)
		expect(deniedPreparations.length).toBeGreaterThanOrEqual(1)
		expect(deniedPreparations[0]?.classification).toBe("unknown")
		expect(deniedPreparations[0]?.predecessor).toBe("unknown")

		const members = await exportArchive(sessionId, "haa0403c7-row3.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		// The DENIED attempt's preparation row survives (E2 + refused dispatch):
		// it is NOT joined (unjoined != proven refusal) and holds no attempt.
		const deniedRow = rows.find((x) => submissionPreparations.has(String(x.preparationRequestId)) === false)
		expect(deniedRow?.submitted).toBe(false)
		const deniedDispatch = deniedRow?.dispatch as { status: string; attempts?: Array<Record<string, unknown>> }
		expect(deniedDispatch.status).toBe("unjoined")
		expect(deniedDispatch.attempts).toBeUndefined()
		// Every SUBMITTED preparation row is joined to its ONE certified attempt.
		const submittedRows = rows.filter((x) => submissionPreparations.has(String(x.preparationRequestId)))
		expect(submittedRows).toHaveLength(MAX)
		for (const submittedRow of submittedRows) {
			const dispatch = submittedRow.dispatch as { status: string; attempts?: Array<Record<string, unknown>> }
			expect(dispatch.status).toBe("joined")
			expect(dispatch.attempts?.length).toBe(1)
			// Usage may be UNKNOWN (no provider report) — never invented.
			expect(dispatch.attempts?.[0]?.usageStatus).toBe("unknown")
		}
		// Certified attempt population equals the ACTUAL adapter invocations.
		const certifiedTotal = submittedRows.reduce((acc, x) => {
			const dispatch = x.dispatch as { attempts?: Array<Record<string, unknown>> }
			return acc + (dispatch.attempts?.length ?? 0)
		}, 0)
		expect(certifiedTotal).toBe(MAX)
	}, 60000)

	it("C7-ROW4: a LATER beforeModel transform changes the FINAL client representation — the lineage compares the FINAL representation, never the earlier message-builder projection, and a known difference is never a manufactured append/replaced", async () => {
		const sessionId = "SESSION-HAA0403C7-ROW4"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)

		const spyA = spyingSink()
		const a = await driveSelectedPath(sessionId, { sink: spyA.sink })
		expect(a.requests.length).toBe(1)
		const spyB = spyingSink()
		const b = await driveSelectedPath(sessionId, { sink: spyB.sink, appendLateMessage: true })
		expect(b.requests.length).toBe(1)

		// INDEPENDENT adapter witness: the final request B carries the appended
		// message, so the final client representations genuinely DIFFER while the
		// earlier prepared projection (message-builder output) was identical.
		const lateMarker = JSON.stringify(b.requests[0]?.messages ?? [])
		expect(lateMarker).toContain("LATE-TRANSFORM-ONLY-IN-FINAL-REQUEST")
		expect(JSON.stringify(a.requests[0]?.messages ?? [])).not.toContain("LATE-TRANSFORM")
		const fA = spyA.submissions[0]?.payload?.finalProjectionFingerprint
		const fB = spyB.submissions[0]?.payload?.finalProjectionFingerprint
		expect(typeof fA).toBe("string")
		expect(typeof fB).toBe("string")
		expect(fA).not.toBe(fB)

		const records = getPreparationAttributionRecords()
		expect(records).toHaveLength(2)
		const r2 = records[1]!
		expect(r2.submitted).toBe(true)
		expect(r2.predecessor).toBe("observed")
		expect(r2.identity).toBe("distinct")
		// The whole fingerprints DIFFER: disclosed as `differs`, never as
		// append/replaced, and the gate surface stays `unknown`.
		expect(r2.finalRepresentationRelation).toBe("differs")
		expect(r2.surface).toBe("unknown")
		expect(r2.classification).toBe("unknown")
	}, 60000)

	it("C7-ROW5: exact identity and replay controls — absent/foreign/conflicting identity cannot join, duplicates are idempotent, distinct attempts add no second E2 row, and a known history gap cannot invent a positive relation", async () => {
		// DIRECT CORE ingress (the REAL capture module, not a runtime dispatch).
		clearPreparationAttribution()
		setPreparationAttributionCaptureArmed(true)
		const S = "SESSION-HAA0403C7-ROW5"
		const T = "TASK-HAA0403C7-ROW5"
		const base = { sessionId: S, taskId: T, modelId: "claude-3-5-sonnet", providerId: "anthropic" }
		const fp = { fingerprint: "a".repeat(64), representation: "final", representationVersion: 1, producer: "p" }
		observePreparationAttribution({
			context: { ...base, preparationRequestId: "PREP-1" },
			originalBytes: 10,
			projectedBytes: 8,
			compositeEdge: false,
			observedAt: 1,
		})
		const submitted = (over: Record<string, unknown>) =>
			observeSubmittedRequestLineage({ observedAt: 2, ...base, ...over } as never)
		// absent identity / foreign preparation / conflicting facts cannot join.
		expect(submitted({ preparationRequestId: "PREP-1" })).toBe(false)
		expect(submitted({ preparationRequestId: "PREP-1", attemptId: "" })).toBe(false)
		expect(submitted({ preparationRequestId: "FOREIGN", attemptId: "ATT-1" })).toBe(false)
		expect(submitted({ sessionId: "FOREIGN-S", preparationRequestId: "PREP-1", attemptId: "ATT-1" })).toBe(false)
		expect(submitted({ preparationRequestId: "PREP-1", attemptId: "ATT-1", modelId: "other-model" })).toBe(false)
		expect(getPreparationAttributionRecords()[0]?.submitted).toBe(false)

		// A real eligible submission binds.
		expect(submitted({ preparationRequestId: "PREP-1", attemptId: "ATT-1", finalRepresentation: fp })).toBe(true)
		// Duplicate attempt observation is idempotent.
		expect(submitted({ preparationRequestId: "PREP-1", attemptId: "ATT-1", finalRepresentation: fp })).toBe(false)
		// DISTINCT retry attempt under ONE preparation: conserved, no new E2 row.
		expect(submitted({ preparationRequestId: "PREP-1", attemptId: "ATT-2", finalRepresentation: fp })).toBe(false)
		let records = getPreparationAttributionRecords()
		expect(records).toHaveLength(1)
		expect(records[0]?.classification).toBe("first-observation")

		// EQUAL FINAL REPRESENTATION — the positive equality control: a second
		// distinct preparation whose FINAL fingerprint is EQUAL discloses `equal`
		// and feeds the gate surface `equal`. The classification STILL stays
		// `unknown` because the production scope seam supplies incomplete
		// comparability facts (never a manufactured positive series).
		observePreparationAttribution({
			context: { ...base, preparationRequestId: "PREP-2" },
			originalBytes: 10,
			projectedBytes: 8,
			compositeEdge: false,
			observedAt: 3,
		})
		expect(submitted({ preparationRequestId: "PREP-2", attemptId: "ATT-3", finalRepresentation: fp })).toBe(true)
		const r2 = getPreparationAttributionRecords()[1]!
		expect(r2.predecessor).toBe("observed")
		expect(r2.identity).toBe("distinct")
		expect(r2.finalRepresentationRelation).toBe("equal")
		expect(r2.surface).toBe("equal")
		expect(r2.scope).toBe("unknown")
		expect(r2.classification).toBe("unknown")
		// The gate still does NOT manufacture the incumbent message-prefix
		// classifications: unequal/missing evidence stays `unknown`, and a
		// differing fingerprint is `differs` with surface `unknown`.
		observePreparationAttribution({
			context: { ...base, preparationRequestId: "PREP-3" },
			originalBytes: 10,
			projectedBytes: 8,
			compositeEdge: false,
			observedAt: 4,
		})
		const fpOther = { ...fp, fingerprint: "b".repeat(64) }
		expect(submitted({ preparationRequestId: "PREP-3", attemptId: "ATT-4", finalRepresentation: fpOther })).toBe(true)
		const r3 = getPreparationAttributionRecords()[2]!
		expect(r3.finalRepresentationRelation).toBe("differs")
		expect(r3.surface).toBe("unknown")
		expect(r3.classification).toBe("unknown")

		// KNOWN HISTORY GAP: an evicted pending preparation cannot be joined by a
		// later submission — no invented positive relation, no first-observation.
		clearPreparationAttribution()
		setPreparationAttributionCaptureArmed(true)
		for (let i = 0; i < 257; i++) {
			observePreparationAttribution({
				context: { ...base, preparationRequestId: `EVICT-${i}` },
				originalBytes: 1,
				projectedBytes: 1,
				compositeEdge: false,
				observedAt: 5,
			})
		}
		expect(submitted({ preparationRequestId: "EVICT-0", attemptId: "ATT-9", finalRepresentation: fp })).toBe(false)
		records = getPreparationAttributionRecords()
		const evicted = records.find((x) => x.preparationRequestId === "EVICT-0")
		if (evicted !== undefined) {
			expect(evicted.submitted).toBe(false)
			expect(evicted.classification).toBe("unknown")
		}
	}, 30000)

	it("C7-ROW6: observer OFF and observer FAULT do not change the request, admission, dispatch or terminal outcome", async () => {
		const sessionId = "SESSION-HAA0403C7-ROW6"
		await attach(sessionId)
		// PUBLIC profile: capture NOT armed.
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "public" } as NodeJS.ProcessEnv)
		expect(isPreparationAttributionCaptureArmed()).toBe(false)
		const off = await driveSelectedPath(sessionId)
		expect(off.status).toBe("completed")
		expect(off.requests.length).toBe(1)
		expect(getPreparationAttributionRecords()).toHaveLength(0)

		// FAULT in the observer sink: a throwing submission sink cannot change the
		// adapter invocation or the terminal outcome.
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		const faultySink = {
			onProviderRequestSubmitted() {
				throw new Error("observer fault")
			},
			onProviderRequestCompleted() {
				throw new Error("observer fault")
			},
		}
		const faulty = await driveSelectedPath(sessionId, { sink: faultySink })
		expect(faulty.status).toBe("completed")
		expect(faulty.requests.length).toBe(1)
	}, 60000)
})
