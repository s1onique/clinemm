/**
 * ACT-CLINEMM-HAA-04-03-C5 — ADVERSARIAL ACTUAL ARCHIVE WITNESS.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (deterministic offline provider transport; no
 * paid or live call; no credentials, no network). Rows driven through the real
 * runtime/sink/archive are labelled; rows produced by delivering a completion
 * observation directly to the PRODUCTION ingress are labelled DIRECT_INGRESS (a
 * real ingress boundary, not a runtime dispatch).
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
const FIXTURE_USAGE = { inputTokens: 120, outputTokens: 30, cacheReadTokens: 40, cacheWriteTokens: 5 }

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
	root = mkdtempSync(join(tmpdir(), "haa0403c5-"))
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
	finish?: "stop" | "max-tokens"
	text?: string
}

/** Deterministic offline provider scripted per physical attempt. */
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
					yield { type: "finish", reason: "error", error: attempt.error } as AgentModelEvent
					return
				}
				yield { type: "text-delta", text: attempt.text ?? "ok" } as AgentModelEvent
				if (attempt.usage) yield { type: "usage", usage: attempt.usage } as AgentModelEvent
				yield { type: "finish", reason: attempt.finish ?? "stop" } as AgentModelEvent
			})()
		},
	}
	return { model, requests }
}

async function attach(sessionId: string): Promise<void> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Adversarial binding qualification of the preparation -> attempt -> usage archive",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the C5 witness requires an attached TWL binding")
}

/** Drive the real selected beforeModel path under the CURRENT activation state. */
async function driveSelectedPath(sessionId: string, attempts: ScriptedAttempt[], stopAfterPreparation = false): Promise<number> {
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
	const { model, requests } = scriptedModel(attempts)
	const beforeModel: InstalledBeforeModel = stopAfterPreparation
		? ((async (ctx) => {
				await installed.beforeModel(ctx)
				return { stop: true } as never
			}) as InstalledBeforeModel)
		: installed.beforeModel
	const runtime = new AgentRuntime({
		model,
		// The runtime's ONE prepared-reissue control (max-tokens recovery)
		// re-prepares with `overflowRecovery: true` and requires a real shrink.
		prepareTurn: async (context: { overflowRecovery?: boolean }) =>
			context?.overflowRecovery === true ? { messages: [] } : ({} as never),
		sessionId,
		conversationId: sessionId,
		maxIterations: 1,
		modelBehaviorTraceSink: TDP03_DISPATCH_ATTRIBUTION_SINK,
		hooks: { beforeModel },
	} as never)
	try {
		await runtime.run("hello")
	} catch {
		// A STOP or a provider error is an expected outcome of the scenario.
	}
	return requests.length
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-haa0403c5",
	extensionVersion: "0.0.0-haa0403c5",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "HAA-04-03-C5 witness - no build provenance artifact was present",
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

function summaryBinding(members: Record<string, string>): Record<string, unknown> {
	const summary = JSON.parse(members["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
	const attribution = summary.projectionAttribution as Record<string, unknown>
	return (attribution?.dispatchBinding as Record<string, unknown>) ?? {}
}

describe("ACT-CLINEMM-HAA-04-03-C5 — adversarial retry, replay, conflict, scope and usage rows", () => {
	it("C5-RETRY-1: the runtime's prepared-reissue control issues ONE prepared request as TWO distinct certified physical attempts and reaches the archive", async () => {
		const sessionId = "SESSION-HAA0403C5-RETRY"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		expect(isPreparationAttributionCaptureArmed()).toBe(true)

		// Attempt 1 truncates (`max-tokens`). The runtime then prepares the
		// recovery request ONCE (a new preparation) and RE-ISSUES that SAME
		// prepared request: the first re-issue fails with a retryable provider
		// error, the second re-issue succeeds with provider-reported usage.
		// Two DISTINCT physical attempts therefore share the SAME preparation
		// identity (the runtime's own prepared-reissue control).
		const dispatched = await driveSelectedPath(sessionId, [
			{ usage: null, finish: "max-tokens", text: "truncated" },
			{ usage: null, error: "Provider returned error" },
			{ usage: FIXTURE_USAGE },
		])
		expect(dispatched).toBe(3)

		const records = getPreparationAttributionRecords()
		expect(records).toHaveLength(2)
		const truncatedPreparation = records[0]
		const recoveryPreparation = records[1]
		expect(truncatedPreparation?.stageNet).toBe(6_000)
		expect(recoveryPreparation?.stageNet).toBe(6_000)
		const recoveryId = recoveryPreparation?.preparationRequestId as string
		expect(typeof recoveryId).toBe("string")
		expect(recoveryId).not.toBe(truncatedPreparation?.preparationRequestId)

		const projection = dispatchAttributionProjectionForSession(sessionId)
		expect(projection?.invocations).toHaveLength(2)
		const truncatedView = projection?.invocations.find(
			(v) => v.record.key.preparationRequestId === truncatedPreparation?.preparationRequestId,
		)
		expect(truncatedView?.attemptCount).toBe(1)
		const recovery = projection?.invocations.find((v) => v.record.key.preparationRequestId === recoveryId)
		expect(recovery?.attemptCount).toBe(2)
		const attemptIds = (recovery?.attempts ?? []).map((a) => a.attemptId)
		expect(new Set(attemptIds).size).toBe(2)
		// Attempt usage is NEVER fanned out into a logical total.
		expect(recovery?.effective).toBeNull()

		const members = await exportArchive(sessionId, "haa0403c5-retry.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(2)
		const recoveryRow = rows.find((r) => r.preparationRequestId === recoveryId)
		const dispatch = recoveryRow?.dispatch as Record<string, unknown>
		expect(dispatch.status).toBe("joined")
		const attempts = dispatch.attempts as Array<Record<string, unknown>>
		expect(attempts).toHaveLength(2)
		expect(new Set(attempts.map((a) => a.attemptId)).size).toBe(2)
		const known = attempts.filter((a) => a.usageStatus === "known")
		const unknown = attempts.filter((a) => a.usageStatus === "unknown")
		expect(known).toHaveLength(1)
		expect(unknown).toHaveLength(1)
		expect(known[0]?.inputTokens).toBe(FIXTURE_USAGE.inputTokens)
		expect(unknown[0]?.inputTokens).toBeUndefined()
		const binding = summaryBinding(members)
		expect(binding.joinedPreparations).toBe(2)
		expect(binding.certifiedAttempts).toBe(3)
		expect(binding.attemptsWithKnownUsage).toBe(1)
		expect(binding.attemptsWithUnknownUsage).toBe(2)
	}, 60000)

	it("C5-REPLAY-1 (DIRECT_INGRESS): replaying the SAME completion receipt changes neither the attempt population nor the archive", async () => {
		const sessionId = "SESSION-HAA0403C5-REPLAY"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		await driveSelectedPath(sessionId, [{ usage: FIXTURE_USAGE }])

		const projection = dispatchAttributionProjectionForSession(sessionId)
		const view = projection?.invocations[0]
		const attemptId = view?.attempts[0]?.attemptId as string
		const key = view?.record.key
		const observation = {
			sessionId,
			runId: key?.runId,
			iteration: key?.iteration,
			preparationRequestId: key?.preparationRequestId,
			modelRequestId: attemptId,
			providerId: "anthropic",
			payload: { usageAvailable: true, ...FIXTURE_USAGE },
		}
		// Replay the identical completion twice through the production ingress.
		TDP03_DISPATCH_ATTRIBUTION_SINK.onProviderRequestCompleted(observation)
		TDP03_DISPATCH_ATTRIBUTION_SINK.onProviderRequestCompleted(observation)

		const after = dispatchAttributionProjectionForSession(sessionId)
		expect(after?.invocations[0]?.attemptCount).toBe(1)
		expect(after?.invocations[0]?.attempts[0]?.metrics?.inputTokens.value).toBe(FIXTURE_USAGE.inputTokens)

		const members = await exportArchive(sessionId, "haa0403c5-replay.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const attempts = (rows[0]?.dispatch as Record<string, unknown>).attempts as Array<Record<string, unknown>>
		expect(attempts).toHaveLength(1)
		const binding = summaryBinding(members)
		expect(binding.certifiedAttempts).toBe(1)
		expect(binding.attemptsWithKnownUsage).toBe(1)
	}, 60000)

	it("C5-CONFLICT-1 (DIRECT_INGRESS): a conflicting duplicate receipt is disclosed as the authority reports it, with no second attempt", async () => {
		const sessionId = "SESSION-HAA0403C5-CONFLICT"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		await driveSelectedPath(sessionId, [{ usage: FIXTURE_USAGE }])

		const projection = dispatchAttributionProjectionForSession(sessionId)
		const view = projection?.invocations[0]
		const attemptId = view?.attempts[0]?.attemptId as string
		const key = view?.record.key
		// SAME receipt identity and revision, DIFFERENT content.
		TDP03_DISPATCH_ATTRIBUTION_SINK.onProviderRequestCompleted({
			sessionId,
			runId: key?.runId,
			iteration: key?.iteration,
			preparationRequestId: key?.preparationRequestId,
			modelRequestId: attemptId,
			providerId: "anthropic",
			payload: { usageAvailable: true, inputTokens: 999, outputTokens: 111, cacheReadTokens: 1, cacheWriteTokens: 1 },
		})

		const after = dispatchAttributionProjectionForSession(sessionId)
		expect(after?.invocations[0]?.attemptCount).toBe(1)
		expect(after?.invocations[0]?.attempts[0]?.disputed).toBe(true)

		const members = await exportArchive(sessionId, "haa0403c5-conflict.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(1)
		const archiveAttempts = (rows[0]?.dispatch as Record<string, unknown>).attempts as Array<Record<string, unknown>>
		expect(archiveAttempts).toHaveLength(1)
		expect(archiveAttempts[0]?.disputed).toBe(true)
		expect(summaryBinding(members).certifiedAttempts).toBe(1)
	}, 60000)

	it("C5-UNKNOWN-1: ABSENT usage stays unknown (never fabricated zero); an all-zero runtime usage delta is NOT a usage report; a KNOWN ZERO receipt at the actual ingress is preserved as known", async () => {
		const noUsage = "SESSION-HAA0403C5-NOUSAGE"
		const zeroDelta = "SESSION-HAA0403C5-ZERODELTA"
		const knownZero = "SESSION-HAA0403C5-KNOWNZERO"
		await attach(noUsage)
		await attach(zeroDelta)
		await attach(knownZero)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)

		// (1) runtime attempt with NO usage event at all.
		await driveSelectedPath(noUsage, [{ usage: null }])
		// (2) runtime attempt whose provider usage event is ALL ZERO: the
		//     runtime's delta (usageDelta) treats a zero delta as "no usage
		//     reported", so it emits usageAvailable:false — the archive must
		//     NOT turn this into a fabricated known zero.
		await driveSelectedPath(zeroDelta, [
			{ usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 } },
		])
		// (3) runtime attempt with NO usage, then an EXPLICIT provider-reported
		//     zero receipt delivered at the ACTUAL completion ingress
		//     (`usageAvailable: true` with zero quantities) -> known zero.
		await driveSelectedPath(knownZero, [{ usage: null }])

		const noUsageMembers = await exportArchive(noUsage, "haa0403c5-nousage.zip")
		const noUsageRows = jsonl(noUsageMembers["cache-evidence-projection-attribution.jsonl"])
		expect(noUsageRows).toHaveLength(1)
		const noUsageAttempts = (noUsageRows[0]?.dispatch as Record<string, unknown>).attempts as Array<Record<string, unknown>>
		expect(noUsageAttempts).toHaveLength(1)
		expect(noUsageAttempts[0]?.usageStatus).toBe("unknown")
		expect(noUsageAttempts[0]?.inputTokens).toBeUndefined()
		expect(summaryBinding(noUsageMembers).attemptsWithKnownUsage).toBe(0)
		expect(summaryBinding(noUsageMembers).attemptsWithUnknownUsage).toBe(1)

		const zeroDeltaMembers = await exportArchive(zeroDelta, "haa0403c5-zerodelta.zip")
		const zeroDeltaRows = jsonl(zeroDeltaMembers["cache-evidence-projection-attribution.jsonl"])
		expect(zeroDeltaRows).toHaveLength(1)
		const zeroDeltaAttempts = (zeroDeltaRows[0]?.dispatch as Record<string, unknown>).attempts as Array<
			Record<string, unknown>
		>
		expect(zeroDeltaAttempts).toHaveLength(1)
		// The runtime reported no usage delta -> unknown, NEVER a fabricated zero.
		expect(zeroDeltaAttempts[0]?.usageStatus).toBe("unknown")
		expect(zeroDeltaAttempts[0]?.inputTokens).toBeUndefined()
		expect(summaryBinding(zeroDeltaMembers).attemptsWithKnownUsage).toBe(0)

		const zeroView = dispatchAttributionProjectionForSession(knownZero)?.invocations[0]
		const zeroKey = zeroView?.record.key
		TDP03_DISPATCH_ATTRIBUTION_SINK.onProviderRequestCompleted({
			sessionId: knownZero,
			runId: zeroKey?.runId,
			iteration: zeroKey?.iteration,
			preparationRequestId: zeroKey?.preparationRequestId,
			modelRequestId: zeroView?.attempts[0]?.attemptId,
			providerId: "anthropic",
			payload: { usageAvailable: true, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
		})
		const knownZeroMembers = await exportArchive(knownZero, "haa0403c5-knownzero.zip")
		const knownZeroRows = jsonl(knownZeroMembers["cache-evidence-projection-attribution.jsonl"])
		const knownZeroAttempts = (knownZeroRows[0]?.dispatch as Record<string, unknown>).attempts as Array<
			Record<string, unknown>
		>
		expect(knownZeroAttempts).toHaveLength(1)
		expect(knownZeroAttempts[0]?.usageStatus).toBe("known")
		expect(knownZeroAttempts[0]?.inputTokens).toBe(0)
		expect(knownZeroAttempts[0]?.outputTokens).toBe(0)
		expect(summaryBinding(knownZeroMembers).attemptsWithKnownUsage).toBe(1)
		expect(summaryBinding(knownZeroMembers).attemptsWithUnknownUsage).toBe(0)
	}, 60000)

	it("C5-STOP-1: a prepared pre-submit STOP has no physical attempt and stays unjoined, and the NEXT valid request joins independently", async () => {
		const sessionId = "SESSION-HAA0403C5-STOP"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)

		const dispatchedOnStop = await driveSelectedPath(sessionId, [{ usage: FIXTURE_USAGE }], true)
		expect(dispatchedOnStop).toBe(0)
		expect(dispatchAttributionProjectionForSession(sessionId)?.invocations ?? []).toHaveLength(0)

		const firstPreparation = getPreparationAttributionRecords()[0]?.preparationRequestId as string
		expect(typeof firstPreparation).toBe("string")

		const dispatched = await driveSelectedPath(sessionId, [{ usage: FIXTURE_USAGE }])
		expect(dispatched).toBe(1)
		const records = getPreparationAttributionRecords()
		expect(records).toHaveLength(2)
		const secondPreparation = records[1]?.preparationRequestId as string
		expect(secondPreparation).not.toBe(firstPreparation)

		const members = await exportArchive(sessionId, "haa0403c5-stop.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows).toHaveLength(2)
		const byId = new Map(rows.map((r) => [r.preparationRequestId as string, r]))
		const stopped = byId.get(firstPreparation) as Record<string, unknown>
		const delivered = byId.get(secondPreparation) as Record<string, unknown>
		expect((stopped.dispatch as Record<string, unknown>).status).toBe("unjoined")
		expect(((stopped.dispatch as Record<string, unknown>).attempts as unknown[] | undefined) ?? []).toHaveLength(0)
		expect((delivered.dispatch as Record<string, unknown>).status).toBe("joined")
		expect(((delivered.dispatch as Record<string, unknown>).attempts as Array<Record<string, unknown>>).length).toBe(1)
		const binding = summaryBinding(members)
		expect(binding.joinedPreparations).toBe(1)
		expect(binding.unjoinedPreparations).toBe(1)
		expect(binding.certifiedAttempts).toBe(1)
	}, 60000)

	it("C5-SCOPE-1: another session's retained preparation never joins THIS incident and the ring accounting stays GLOBAL_RING", async () => {
		const own = "SESSION-HAA0403C5-OWN"
		const other = "SESSION-HAA0403C5-OTHER"
		await attach(own)
		await attach(other)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)

		await driveSelectedPath(own, [{ usage: FIXTURE_USAGE }])
		await driveSelectedPath(other, [{ usage: FIXTURE_USAGE }])

		const ownMembers = await exportArchive(own, "haa0403c5-own.zip")
		const ownRows = jsonl(ownMembers["cache-evidence-projection-attribution.jsonl"])
		expect(ownRows).toHaveLength(1)
		expect(ownRows[0]?.sessionId).toBe(own)
		const summary = JSON.parse(ownMembers["cache-evidence-summary.json"] ?? "{}") as Record<string, unknown>
		const attribution = summary.projectionAttribution as Record<string, unknown>
		const retention = attribution.retention as Record<string, unknown>
		expect(retention.accountingScope).toBe("GLOBAL_RING")
		expect(retention.recordsObserved).toBeGreaterThanOrEqual(2)
		expect(summaryBinding(ownMembers).joinedPreparations).toBe(1)
	}, 60000)

	it("C5-OBSERVER-1: a malformed profile stays OFF with the SAME provider dispatch and ZERO rows, and an unresolved activation is OFF", async () => {
		const publicSession = "SESSION-HAA0403C5-PUBLIC2"
		await attach(publicSession)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "banana" } as NodeJS.ProcessEnv)
		expect(isPreparationAttributionCaptureArmed()).toBe(false)
		const dispatched = await driveSelectedPath(publicSession, [{ usage: FIXTURE_USAGE }])
		expect(dispatched).toBe(1)
		expect(getPreparationAttributionRecords()).toHaveLength(0)

		resetDogfoodFeatureActivationProfile()
		clearPreparationAttribution()
		expect(isPreparationAttributionCaptureArmed()).toBe(false)
	}, 60000)
})
