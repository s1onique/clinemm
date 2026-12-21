/**
 * ACT-CLINEMM-HAA-04-03-C6 — E3 REQUEST-SERIES LINEAGE: COMPARABILITY SCOPE
 * ROSTER integration witness.
 *
 * THE DEFECT THIS WITNESSES (W1.1)
 * -------------------------------
 * `classifyScopeComparability` iterated the UNION OF KEYS PRESENT in the two
 * observed scope fact sets. The real production observation seam
 * (`scopeFactsFor`) supplies ONLY `taskId`, `modelId` and `requestedProviderId`,
 * so the required dimensions `servingProviderId`, `contextEpoch`,
 * `providerRoute`, `requestFormat`, `instructionsDigest`, `toolSchemaDigest`
 * were absent from BOTH sides and VANISHED from the loop. Two distinct actual
 * requests in one scope were therefore reported `compatible` and classified as
 * a POSITIVE request-series relation (`fresh-identical-surface`) — a scope
 * assertion manufactured from evidence that did not exist.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. Deterministic offline provider transport (no
 * network, no paid inference, no credentials). REAL seams driven:
 *   - the production activation authority (`applyDogfoodFeatureActivationProfile`);
 *   - the REAL selected beforeModel path
 *     (`SessionRuntime.createRuntimeHooks().beforeModel` ->
 *      `prepareMessagesForModelRequest` -> `prepareProviderMessagesForApi`);
 *   - the shipped SDK `AgentRuntime` request preparation (mints the preparation
 *     identity and forwards it on the beforeModel hook context);
 *   - the ACTUAL retained preparation ring (`readRetainedPreparationAttribution`);
 *   - the ACTUAL incident export (`prepareAutomaticIncidentExport`), the ACTUAL
 *     archive (`writeAutomaticIncidentZip`) and the ACTUAL archive-member
 *     readback (`cache-evidence-projection-attribution.jsonl`,
 *      `cache-evidence-summary.json`).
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
	readRetainedPreparationAttribution,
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
	root = mkdtempSync(join(tmpdir(), "haa0403c6-"))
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
		objective: "Bind E3 request-series comparability over a real scope roster",
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the C6 witness requires an attached TWL binding")
}

/**
 * Drive the REAL selected beforeModel path under the CURRENT activation state.
 *
 * `modelId` is a parameter so two requests can be driven in ONE task/session
 * scope with a KNOWN model boundary (the positive `changed` control).
 */
async function driveSelectedPath(
	sessionId: string,
	usage: Record<string, number> | null,
	modelId = "claude-3-5-sonnet",
): Promise<number> {
	process.env[MAX_TOOL_RESULT_ENV] = "8000"
	const session = new SessionRuntimeCtor({
		providerId: "anthropic",
		modelId,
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
	runtimeInstanceId: "extension-host-haa0403c6",
	extensionVersion: "0.0.0-haa0403c6",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "HAA-04-03-C6 witness - no build provenance artifact was present",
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

describe("ACT-CLINEMM-HAA-04-03-C6 — E3 comparability roster over the real route", () => {
	it("C6-RED-1: two distinct actual requests in one scope under INCOMPLETE comparability facts are NOT falsely compatible — second classification is unknown", async () => {
		const sessionId = "SESSION-HAA0403C6-LINEAGE"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		expect(isPreparationAttributionCaptureArmed()).toBe(true)

		// TWO distinct actual requests in the SAME task/session scope. Each
		// AgentRuntime mints its own preparation identity, so the second is a
		// DISTINCT logical request against the first as predecessor.
		const first = await driveSelectedPath(sessionId, FIXTURE_USAGE)
		expect(first).toBe(1)
		const second = await driveSelectedPath(sessionId, FIXTURE_USAGE)
		expect(second).toBe(1)

		const records = getPreparationAttributionRecords()
		expect(records).toHaveLength(2)
		const r1 = records[0]
		const r2 = records[1]
		expect(r1?.predecessor).toBe("none")
		expect(r1?.classification).toBe("first-observation")
		expect(typeof r1?.preparationRequestId).toBe("string")

		// The second observation has an OBSERVED predecessor and a DISTINCT
		// identity, but the required scope dimensions are absent on BOTH sides
		// (the production seam supplies only taskId/modelId/requestedProviderId).
		expect(r2?.predecessor).toBe("observed")
		expect(r2?.identity).toBe("distinct")
		// ACT-CLINEMM-HAA-04-03-C7 CONTRAST: C6 measured the incumbent
		// MESSAGE-PREFIX relation (`classifySurfaceRelation` over the prepared
		// message digest chain) and saw `equal`. C7 qualifies submitted lineage
		// over the AUTHORITATIVE FINAL whole-client-representation fingerprint
		// emitted at the submission boundary. Those two distinct actual requests
		// carry different final representations (distinct per-attempt request
		// metadata), so the FINAL relation is a KNOWN difference disclosed as
		// `differs`, and the gate surface input is `unknown` — unequal whole
		// fingerprints cannot establish append-vs-replacement. The message-prefix
		// relation is a different relation and is never used for submitted lineage.
		expect(r2?.finalRepresentationRelation).toBe("differs")
		expect(r2?.surface).toBe("unknown")
		// An ELIGIBLE ACTUAL SUBMISSION bound this preparation.
		expect(r1?.submitted).toBe(true)
		expect(r2?.submitted).toBe(true)

		// THE DEFECT ASSERTION: absent-both required dimensions must NOT be
		// reported compatible, and the gate must NOT manufacture a positive
		// classification from that incomplete evidence.
		expect(r2?.scope).toBe("unknown")
		expect(r2?.classification).toBe("unknown")

		// The ACTUAL incident archive readback reflects the truthful unknown.
		const members = await exportArchive(sessionId, "haa0403c6-lineage.zip")
		const rows = jsonl(members["cache-evidence-projection-attribution.jsonl"])
		expect(rows.length).toBeGreaterThanOrEqual(2)
		const lastRow = rows[rows.length - 1] as Record<string, unknown>
		expect(lastRow.scope).toBe("unknown")
		expect(lastRow.classification).toBe("unknown")

		// The retained disclosure is rooted in real records.
		const retained = readRetainedPreparationAttribution()
		expect(retained).toBeDefined()
		expect(retained?.records.length).toBe(2)
	}, 60000)

	it("C6-CONTROL-1: a KNOWN model boundary in one scope is still a real scope change (changed wins over absences)", async () => {
		const sessionId = "SESSION-HAA0403C6-SCOPECHANGE"
		await attach(sessionId)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		expect(isPreparationAttributionCaptureArmed()).toBe(true)

		const first = await driveSelectedPath(sessionId, FIXTURE_USAGE, "claude-3-5-sonnet")
		expect(first).toBe(1)
		const second = await driveSelectedPath(sessionId, FIXTURE_USAGE, "claude-3-7-sonnet")
		expect(second).toBe(1)

		const records = getPreparationAttributionRecords()
		expect(records).toHaveLength(2)
		const r2 = records[1]
		// modelId IS established on both sides and disagrees → changed, even
		// though the other required dimensions are absent on both sides.
		expect(r2?.scope).toBe("changed")
		expect(r2?.classification).toBe("scope-changed")
	}, 60000)
})
