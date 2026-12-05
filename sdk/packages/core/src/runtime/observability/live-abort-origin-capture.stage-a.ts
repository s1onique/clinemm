#!/usr/bin/env bun
/**
 * ACT-CLINEMM-ABORT-ORIGIN-LIVE-CAPTURE-01 — W2 POSITIVE LIVE CONTROL,
 * STAGE A: the LIVE execution.
 *
 * WHAT THIS IS
 * ------------
 * A positive control for the ABORT-ORIGIN observability claim, driven through
 * the REAL production seams:
 *
 *   real provider (MiniMax, live HTTP)
 *     -> REAL `SessionRuntime` orchestrator (the production run boundary)
 *       -> REAL `AgentRuntime` (the production model-request boundary)
 *         -> REAL observation sink
 *           -> REAL `ModelBehaviorTraceRecorder` (the production ring)
 *             -> REAL abort-cause retention (`observeSdkAbortCauseRecord`)
 *
 * The cancellation is issued through the ORDINARY OPERATOR PATH: the public
 * `SessionRuntime.abort()` API, whose default origin is
 * `explicit_abort_request` — the same default the VS Code cancel command
 * reaches.
 *
 * NOT REAL: the VS Code GUI. The GUI cannot be launched on this substrate
 * (every Electron launch path SIGSEGVs — the same limitation recorded by
 * ACT-CLINEMM-TRANSIENT-CONTAINMENT-RECONCILIATION-REPAIR01 and
 * ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01). This control therefore exercises
 * the identical production code BELOW the GUI seam. It is a positive control
 * for OBSERVABILITY, not a reproduction of the historical spontaneous
 * interruption.
 *
 * STAGE A writes the retained evidence; STAGE B
 * (`apps/vscode/src/dev/preflight/live-abort-origin-export.stage-b.ts`) applies
 * the REAL incident-export projection and writes the REAL incident archive.
 *
 * USAGE
 * -----
 *   cd sdk/packages/core
 *   bun src/runtime/observability/live-abort-origin-capture.stage-a.ts \
 *     --out /tmp/act-abort-origin/control \
 *     --api-key "$MINIMAX_API_KEY"
 */
import { mkdir, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { ModelBehaviorTraceRecorder } from "@cline/shared"
import { SessionRuntime } from "../orchestration/session-runtime-orchestrator"
import {
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "./sdk-abort-cause-retention"

function arg(name: string): string | undefined {
	const index = process.argv.indexOf(`--${name}`)
	if (index === -1) {
		return undefined
	}
	const value = process.argv[index + 1]
	return value && !value.startsWith("--") ? value : undefined
}

const OUT_DIR = resolve(arg("out") ?? "/tmp/act-abort-origin/control")
const API_KEY = arg("api-key") ?? process.env.MINIMAX_API_KEY ?? ""
const PROVIDER_ID = arg("provider-id") ?? "minimax"
const MODEL_ID = arg("model-id") ?? "MiniMax-M3.1-Flash"
const SESSION_ID = `abort-origin-control-${Date.now()}`

/**
 * The REAL production recorder and the REAL retention wiring.
 *
 * `setSdkAbortCauseRecordProvider` is the production seam that lets the
 * retention layer consume the SAME record stream the recorder produced —
 * there is no second emitter and no second tracing framework.
 */
const recorder = new ModelBehaviorTraceRecorder()
recorder.setEnabled(true)
setSdkAbortCauseRecordProvider(() => recorder.getRecords())

/**
 * The REAL production observation sink (the same shape as the host adapter
 * `apps/vscode/src/sdk/model-behavior-trace-runtime.ts`).
 */
const record =
	(event: Parameters<ModelBehaviorTraceRecorder["record"]>[0]) =>
	(observation: {
		sessionId?: string
		taskId?: string
		runId?: string
		iteration?: number
		modelRequestId?: string
		providerId?: string
		modelId?: string
		payload: Readonly<Record<string, unknown>>
	}): void => {
		const stored = recorder.record(
			event,
			{
				...(observation.sessionId !== undefined ? { sessionId: observation.sessionId } : {}),
				...(observation.taskId !== undefined ? { taskId: observation.taskId } : {}),
				...(observation.runId !== undefined ? { runId: observation.runId } : {}),
				...(observation.iteration !== undefined ? { iteration: observation.iteration } : {}),
				...(observation.modelRequestId !== undefined
					? { modelRequestId: observation.modelRequestId }
					: {}),
				...(observation.providerId !== undefined ? { providerId: observation.providerId } : {}),
				...(observation.modelId !== undefined ? { modelId: observation.modelId } : {}),
			},
			observation.payload as Record<string, unknown>,
		)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}

const sink = {
	isTraceEnabled: () => recorder.isEnabled(),
	onModelRequestStart: record("model_request_start"),
	onModelRequestFinish: record("model_request_finish"),
	onModelRequestError: record("model_request_error"),
	onModelRequestAbort: record("model_request_abort"),
	onRunAbortRequested: record("run_abort_requested"),
	onRunTerminated: record("run_terminated"),
}

/**
 * Run ONE real provider request and cancel it through the ORDINARY OPERATOR
 * PATH: the public `SessionRuntime.abort()` API, whose default origin is
 * `explicit_abort_request`.
 */
async function runAndCancel(): Promise<{ aborted: boolean; error?: string }> {
	const session = new SessionRuntime(
		{
			sessionId: SESSION_ID,
			providerId: PROVIDER_ID,
			modelId: MODEL_ID,
			apiKey: API_KEY,
			baseUrl: "https://api.minimax.io/anthropic/v1",
			modelBehaviorTraceSink: sink,
			tools: [],
			systemPrompt: "You are a precise assistant.",
		} as never,
		{},
	)

	const running = session.run(
		"Write a detailed 800-word essay about the history of bridges.",
	)

	// Let a REAL model request actually begin before cancelling. The wait is
	// bounded: if no request boundary is observed the control FAILS rather
	// than reporting a vacuous success.
	const deadline = Date.now() + 60_000
	let requestStarted = false
	while (Date.now() < deadline) {
		if (recorder.getRecords().some((r) => r.event === "model_request_start")) {
			requestStarted = true
			break
		}
		await new Promise((r) => setTimeout(r, 50))
	}
	if (!requestStarted) {
		running.catch(() => {})
		return { aborted: false, error: "no model_request_start boundary was observed" }
	}

	// THE ORDINARY OPERATOR CANCEL. `SessionRuntime.abort()` is the public
	// abort API; its default origin is `explicit_abort_request`, which is
	// exactly what the VS Code cancel command reaches.
	session.abort("operator cancelled the request")

	try {
		await running
	} catch (error) {
		return { aborted: true, error: (error as Error).message }
	}
	return { aborted: true }
}

async function main(): Promise<void> {
	if (!API_KEY) {
		throw new Error("No API key: pass --api-key or set MINIMAX_API_KEY.")
	}
	await mkdir(OUT_DIR, { recursive: true })

	const outcome = await runAndCancel()

	const dump = recorder.dump()
	const records = dump.records
	await writeFile(
		join(OUT_DIR, "stage-a-records.json"),
		`${JSON.stringify({ sessionId: SESSION_ID, records }, null, 2)}\n`,
		"utf8",
	)
	await writeFile(
		join(OUT_DIR, "stage-a-summary.json"),
		`${JSON.stringify(
			{
				section: "W2 stage A (live execution)",
				evidenceClass: "REAL_PROVIDER / REAL_PRODUCTION_SEAM",
				provider: { providerId: PROVIDER_ID, modelId: MODEL_ID },
				sessionId: SESSION_ID,
				outcome,
				recordEvents: records.map((r) => r.event),
				recordCount: records.length,
			},
			null,
			2,
		)}\n`,
		"utf8",
	)

	console.log(`[stage-a] events: ${records.map((r) => r.event).join(", ")}`)
	console.log(`[stage-a] outcome: ${JSON.stringify(outcome)}`)
	if (!outcome.aborted) {
		process.exitCode = 1
	}
}

await main()
