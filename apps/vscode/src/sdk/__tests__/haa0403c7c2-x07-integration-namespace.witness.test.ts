/**
 * ACT-CLINEMM-HAA-04-03-C7-C2-C1 — X-07 INTEGRATION NAMESPACE WITNESS.
 *
 * THE QUESTION THIS ANSWERS: the retained preparation row the archive selects
 * and the certified TDP logical invocation the archive joins are produced by
 * TWO DIFFERENT authorities. If they do not agree on the TASK identity, the
 * C7-C2 exact-scope association would refuse its OWN invocation (or join a
 * foreign one).
 *
 * REAL seams driven, no mocks:
 *   - the shipped SDK `SessionRuntime` and `AgentRuntime` through the REAL
 *     selected `beforeModel` path and the REAL offline provider transport
 *     (deterministic scripted model, no network, no credential, no paid
 *     inference);
 *   - the increment's REAL task-work-ledger session binding;
 *   - the ACTUAL retained preparation ring (`observePreparationAttribution`);
 *   - the ACTUAL TDP03 dispatch attribution sink;
 *   - the ACTUAL archive consumer `prepareAutomaticIncidentExport` and the
 *     ACTUAL `writeAutomaticIncidentZip` + ZIP member readback.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (never LIVE).
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import * as clineCoreRuntime from "@cline/core"
import { clearPreparationAttribution, getPreparationAttributionRecords, isPreparationAttributionCaptureArmed } from "@cline/core"
import type { AgentMessage, AgentModelEvent, AgentModelRequest, AgentRuntimeHooks } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "../dogfood-feature-activation"
import {
	dispatchAttributionProjectionForSession,
	TDP03_DISPATCH_ATTRIBUTION_SINK,
} from "../task-work-ledger/dispatch-attribution-runtime"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	setTaskWorkLedgerSessionEpochResolver,
} from "../task-work-ledger/session-host"

const SessionRuntimeCtor = (clineCoreRuntime as unknown as { SessionRuntime: new (config: unknown) => unknown }).SessionRuntime

const MAX_TOOL_RESULT_ENV = "CLINE_MESSAGE_BUILDER_MAX_TOOL_RESULT_CHARS"
const ORIGINAL_MAX = process.env[MAX_TOOL_RESULT_ENV]
const EPOCH = 0
const FIXTURE_USAGE = { inputTokens: 120, outputTokens: 30, cacheReadTokens: 40, cacheWriteTokens: 5 }
const ADMITTED_OVERSIZED_SPLIT = [
	{ type: "text" as const, text: "H".repeat(7_000) },
	{ type: "text" as const, text: "Z".repeat(7_000) },
]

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
	clearManualIncidents()
	root = mkdtempSync(join(tmpdir(), "haa0403c7c2-x07-"))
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
	rmSync(root, { recursive: true, force: true })
})

type InstalledBeforeModel = NonNullable<AgentRuntimeHooks["beforeModel"]>

function fixtureConversation(): AgentMessage[] {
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
					output: ADMITTED_OVERSIZED_SPLIT,
					isError: false,
				},
			],
		} as unknown as AgentMessage,
	]
}

/** Deterministic offline provider transport (one scripted physical attempt). */
function scriptedModel() {
	const requests: AgentModelRequest[] = []
	const model = {
		async stream(request: AgentModelRequest) {
			requests.push(request)
			return (async function* () {
				yield { type: "text-delta", text: "ok" } as AgentModelEvent
				yield { type: "usage", usage: FIXTURE_USAGE } as AgentModelEvent
				yield { type: "finish", reason: "stop" } as AgentModelEvent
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
		objective: "Qualify the C7-C2 exact archive scope namespace",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the X-07 witness requires an attached TWL binding")
}

/** Drive the REAL SessionRuntime -> AgentRuntime offline-adapter route. */
async function driveSelectedPath(sessionId: string, sink: Record<string, unknown>) {
	process.env[MAX_TOOL_RESULT_ENV] = "8000"
	const session = new SessionRuntimeCtor({
		providerId: "anthropic",
		modelId: "claude-3-5-sonnet",
		apiKey: "test-key",
		systemPrompt: "You are a helpful assistant.",
		tools: [],
		sessionId,
		conversationId: sessionId,
		hooks: { beforeModel: async () => ({ messages: fixtureConversation() }) },
	} as never)
	await (session as unknown as { ensureExtensionsInitialized(): Promise<void> }).ensureExtensionsInitialized()
	const installed = (session as unknown as { createRuntimeHooks(): { beforeModel: InstalledBeforeModel } }).createRuntimeHooks()
	const { model, requests } = scriptedModel()
	const runtime = new AgentRuntime({
		model,
		prepareTurn: async () => ({}),
		sessionId,
		conversationId: sessionId,
		maxIterations: 1,
		modelBehaviorTraceSink: sink,
		hooks: { beforeModel: installed.beforeModel },
	} as never)
	let status = "unknown"
	try {
		const result = await runtime.run("hello")
		status = result.status
	} catch {
		// a provider error is an expected outcome of the scenario
	}
	return { requests, status }
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-haa0403c7c2-x07",
	extensionVersion: "0.0.0-haa0403c7c2-x07",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "HAA-04-03-C7-C2-C1 X-07 witness - no build provenance artifact was present",
}

function membersOf(zipPath: string): Record<string, string> {
	const out = join(root, `unzipped-${zipPath.replace(/[^A-Za-z0-9.]/g, "_")}`)
	execFileSync("unzip", ["-o", "-q", zipPath, "-d", out], { stdio: "pipe" })
	const members: Record<string, string> = {}
	for (const name of readdirSync(out)) members[name] = readFileSync(join(out, name), "utf8")
	return members
}

function jsonl(member: string | undefined): Record<string, unknown>[] {
	if (member === undefined) return []
	return member
		.trim()
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

async function exportArchive(taskId: string, sessionId: string, zipName: string) {
	const captured = await captureManualIncident({
		operatorObservedTaskId: taskId,
		hostResolvedTaskId: taskId,
		operatorObservedSessionId: sessionId,
		hostResolvedSessionId: sessionId,
	})
	expect(captured.incident).toBeDefined()
	const prepared = await prepareAutomaticIncidentExport({
		context: { globalStorageUri: { fsPath: storage } },
		activeTaskId: taskId,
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

describe("ACT-CLINEMM-HAA-04-03-C7-C2-C1 — X-07 integration namespace", () => {
	it("C7C21-X07: the retained preparation task identity EQUALS the certified TDP logical invocation task identity, and the archive ZIP reads back the matching attempt with attributable usage", async () => {
		const sessionId = "SESSION-HAA0403C7C2-X07"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		expect(isPreparationAttributionCaptureArmed()).toBe(true)

		const { submissions, sink } = spyingSink()
		const { requests, status } = await driveSelectedPath(sessionId, sink)
		expect(status).toBe("completed")
		// The INDEPENDENT adapter witness: exactly ONE local invocation.
		expect(requests.length).toBe(1)
		// Exactly ONE runtime-emitted submission observation carrying the identity pair.
		expect(submissions.length).toBe(1)
		const submission = submissions[0]!
		expect(submission.preparationRequestId).toBeTruthy()
		expect(submission.modelRequestId).toBeTruthy()

		// AUTHORITY 1 — the ACTUAL retained preparation row.
		const records = getPreparationAttributionRecords()
		expect(records).toHaveLength(1)
		const retained = records[0]!
		expect(retained.submitted).toBe(true)
		expect(typeof retained.taskId).toBe("string")
		expect(typeof retained.sessionId).toBe("string")
		expect(retained.preparationRequestId).toBe(submission.preparationRequestId)

		// AUTHORITY 2 — the ACTUAL certified TDP logical invocation.
		const projection = dispatchAttributionProjectionForSession(sessionId)
		expect(projection).not.toBeNull()
		const invocations = projection?.invocations ?? []
		expect(invocations).toHaveLength(1)
		const key = invocations[0]!.record.key
		expect(key.sessionId).toBe(sessionId)
		expect(typeof key.taskId).toBe("string")
		expect(key.preparationRequestId).toBe(submission.preparationRequestId)

		// THE EXPLICIT EQUALITY ASSERTION ACROSS THE TWO INDEPENDENT AUTHORITIES.
		expect(retained.taskId).toBe(key.taskId)
		expect(retained.sessionId).toBe(key.sessionId)
		expect(retained.preparationRequestId).toBe(key.preparationRequestId)

		// ACTUAL incident ZIP readback: the exact-scope association JOINS.
		const members = await exportArchive(key.taskId as string, sessionId, "haa0403c7c2-x07.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const row = rows[0]!
		expect(row.taskId).toBe(key.taskId)
		expect(row.sessionId).toBe(sessionId)
		expect(row.preparationRequestId).toBe(submission.preparationRequestId)

		const dispatch = row.dispatch as { status: string; attempts?: Array<Record<string, unknown>> }
		expect(dispatch.status).toBe("joined")
		expect(dispatch.attempts).toHaveLength(1)
		// The attributed attempt IS the actual certified physical attempt.
		expect(dispatch.attempts?.[0]?.attemptId).toBe(submission.modelRequestId)
		expect(dispatch.attempts?.[0]?.usageStatus).toBe("known")
		expect(dispatch.attempts?.[0]?.inputTokens).toBe(FIXTURE_USAGE.inputTokens)
		expect(dispatch.attempts?.[0]?.outputTokens).toBe(FIXTURE_USAGE.outputTokens)

		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.joinedPreparations).toBe(1)
		expect(binding.unjoinedPreparations).toBe(0)
		expect(binding.ambiguousPreparations).toBe(0)
		expect(binding.certifiedAttempts).toBe(1)
		expect(binding.attemptsWithKnownUsage).toBe(1)
		expect(binding.attemptsWithUnknownUsage).toBe(0)
	}, 60000)
})
