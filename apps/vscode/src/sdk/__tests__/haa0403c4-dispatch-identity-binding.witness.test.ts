/**
 * ACT-CLINEMM-HAA-04-03-C4 — PREPARATION IDENTITY -> DISPATCH / PHYSICAL
 * ATTEMPT / USAGE RECEIPT -> INCUMBENT INCIDENT ARCHIVE witness.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (deterministic offline provider transport; no
 * paid or live call; no credentials, no network).
 *
 * REAL SEAMS DRIVEN:
 *   - the production dogfood activation authority
 *     (`applyDogfoodFeatureActivationProfile`) — DOGFOOD_DEFAULT_ON, public OFF;
 *   - the REAL selected beforeModel path
 *     (`SessionRuntime.createRuntimeHooks().beforeModel` ->
 *      `prepareMessagesForModelRequest` -> `prepareProviderMessagesForApi` ->
 *      `MessageBuilder.buildForApi`);
 *   - the shipped SDK `AgentRuntime` request preparation, which mints the
 *     preparation identity and forwards it on the `beforeModel` hook context;
 *   - the PRODUCTION dispatch-attribution sink (`TDP03_DISPATCH_ATTRIBUTION_SINK`)
 *     with the host-registered binding resolver (real TWL session host);
 *   - the REAL manual incident capture, the REAL operator export
 *     (`prepareAutomaticIncidentExport`), the REAL archive
 *     (`writeAutomaticIncidentZip`) and the ACTUAL archive member readback
 *     (`cache-evidence-projection-attribution.jsonl`,
 *      `cache-evidence-summary.json`).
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
import { clearManualIncidents } from "@/sdk/manual-incident-capture"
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
const OVERRIDE_ENV = "CLINEMM_HAA_CONTEXT_ATTRIBUTION_CAPTURE"
const ORIGINAL_MAX = process.env[MAX_TOOL_RESULT_ENV]
const ORIGINAL_OVERRIDE = process.env[OVERRIDE_ENV]
const EPOCH = 0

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
	root = mkdtempSync(join(tmpdir(), "haa0403c4-"))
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

const FIXTURE_USAGE = { inputTokens: 120, outputTokens: 30, cacheReadTokens: 40, cacheWriteTokens: 5 }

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

/** Deterministic offline provider that emits a real usage event. */
function usageModel(usage: Record<string, number> | null) {
	const requests: AgentModelRequest[] = []
	const model = {
		async stream(request: AgentModelRequest) {
			requests.push(request)
			return (async function* () {
				yield { type: "text-delta", text: "ok" } as AgentModelEvent
				if (usage) yield { type: "usage", usage } as AgentModelEvent
				yield { type: "finish", reason: "stop" } as AgentModelEvent
			})()
		},
	}
	return { model, requests }
}

async function attach(sessionId: string): Promise<void> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Bind one preparation identity to the actual provider dispatch and usage receipt",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the C4 witness requires an attached TWL binding")
}

/** Drive the REAL selected beforeModel path under the CURRENT activation state. */
async function driveSelectedPath(sessionId: string, usage: Record<string, number> | null): Promise<number> {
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
	const { model, requests } = usageModel(usage)
	const runtime = new AgentRuntime({
		model,
		prepareTurn: async () => ({}),
		sessionId,
		conversationId: sessionId,
		maxIterations: 1,
		modelBehaviorTraceSink: TDP03_DISPATCH_ATTRIBUTION_SINK,
		hooks: { beforeModel: installed.beforeModel },
	} as never)
	await runtime.run("hello")
	return requests.length
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-haa0403c4",
	extensionVersion: "0.0.0-haa0403c4",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "HAA-04-03-C4 witness - no build provenance artifact was present",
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

/** Capture + export ONE incident and return the ACTUAL archive members. */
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

describe("ACT-CLINEMM-HAA-04-03-C4 — preparation identity bound to dispatch, attempt, usage and archive", () => {
	it("C4-REAL-1: the real dogfood beforeModel preparation carries the ACTUAL runtime preparation identity, joins its physical attempt + usage receipt, and reaches the incident archive", async () => {
		const sessionId = "SESSION-HAA0403C4-DOGFOOD"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		expect(isPreparationAttributionCaptureArmed()).toBe(true)

		const dispatched = await driveSelectedPath(sessionId, FIXTURE_USAGE)
		expect(dispatched).toBe(1)

		// The retained preparation observation: the SAME measured E2 scope as C3,
		// and NOW the real runtime-minted preparation identity.
		const records = getPreparationAttributionRecords()
		expect(records).toHaveLength(1)
		const record = records[0]
		expect(record?.originalBytes).toBe(14_000)
		expect(record?.projectedBytes).toBe(8_000)
		expect(record?.stageExact).toBe(true)
		expect(record?.stageNet).toBe(6_000)
		expect(record?.sessionId).toBe(sessionId)
		expect(record?.taskId).toBe(sessionId)
		expect(typeof record?.preparationRequestId).toBe("string")
		const preparationRequestId = record?.preparationRequestId as string
		expect(preparationRequestId.length).toBeGreaterThan(0)

		// The incumbent dispatch attribution authority retained the logical
		// dispatch, its certified physical attempt and its usage receipt under
		// the SAME preparation identity.
		const projection = dispatchAttributionProjectionForSession(sessionId)
		expect(projection).not.toBeNull()
		expect(projection?.invocations).toHaveLength(1)
		const view = projection?.invocations[0]
		expect(view?.record.key.preparationRequestId).toBe(preparationRequestId)
		expect(view?.attemptCount).toBe(1)
		expect(projection?.coverage.attemptsAdmitted).toBe(1)
		const attempt = view?.attempts[0]
		expect(typeof attempt?.attemptId).toBe("string")
		expect(attempt?.metrics?.inputTokens.value).toBe(FIXTURE_USAGE.inputTokens)
		expect(attempt?.metrics?.outputTokens.value).toBe(FIXTURE_USAGE.outputTokens)
		// Attempt usage is NEVER fanned out into a logical total.
		expect(view?.effective).toBeNull()

		// The ACTUAL incident archive carries the joined row, read back from
		// the written ZIP (not from a test-only join function).
		const members = await exportArchive(sessionId, "haa0403c4-dogfood.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const row = rows[0] as Record<string, unknown>
		expect(row.preparationRequestId).toBe(preparationRequestId)
		expect(row.stageNet).toBe(6_000)
		expect(row.stageExact).toBe(true)
		const dispatch = row.dispatch as Record<string, unknown>
		expect(dispatch.status).toBe("joined")
		const attempts = dispatch.attempts as Array<Record<string, unknown>>
		expect(attempts).toHaveLength(1)
		expect(attempts[0].attemptId).toBe(attempt?.attemptId)
		expect(attempts[0].usageStatus).toBe("known")
		expect(attempts[0].inputTokens).toBe(FIXTURE_USAGE.inputTokens)
		expect(attempts[0].outputTokens).toBe(FIXTURE_USAGE.outputTokens)
		expect(attempts[0].cacheReadTokens).toBe(FIXTURE_USAGE.cacheReadTokens)
		expect(attempts[0].cacheWriteTokens).toBe(FIXTURE_USAGE.cacheWriteTokens)
		expect(attempts[0].cacheBasis).toBe("inclusive")
		expect(attempts[0].basis).toBe("attempt")
		expect(attempts[0].semantics).toBe("provider_reported")

		const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const disclosure = summary.projectionAttribution as Record<string, unknown>
		const binding = disclosure.dispatchBinding as Record<string, unknown>
		expect(binding.joinedPreparations).toBe(1)
		expect(binding.unjoinedPreparations).toBe(0)
		expect(binding.unknownIdentityPreparations).toBe(0)
		expect(binding.certifiedAttempts).toBe(1)
		expect(binding.attemptsWithKnownUsage).toBe(1)
	}, 60000)

	it("C4-REAL-2: the public profile stays OFF, emits no record and leaves the provider-ready outcome unchanged", async () => {
		const sessionId = "SESSION-HAA0403C4-PUBLIC"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({} as NodeJS.ProcessEnv)
		expect(isPreparationAttributionCaptureArmed()).toBe(false)

		const dispatched = await driveSelectedPath(sessionId, FIXTURE_USAGE)
		expect(dispatched).toBe(1)
		expect(getPreparationAttributionRecords()).toHaveLength(0)
	}, 60000)
})
