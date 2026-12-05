/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-01 — W2 export qualification.
 *
 * EXPERIMENT-ONLY code. It lives in the experiment's evidence directory, is
 * not part of the frozen source tree, and it MODIFIES NOTHING in production.
 *
 * WHAT IT DOES
 * ------------
 * It drives the REAL production export seam:
 *
 *   recordModelBehaviorTrace   (real producer API, apps/vscode/src/sdk/model-behavior-trace-runtime.ts)
 *     -> collectEvidenceInventory (real canonical collector, apps/vscode/src/sdk/incident-evidence-inventory.ts)
 *       -> projectMbtRecord      (the CORRECTED export projection, apps/vscode/src/sdk/incident-evidence-mbt-facts.ts)
 *
 * with the facts OBSERVED in each arm's live event stream, and writes the
 * resulting exported member plus a qualification report.
 *
 * PROVENANCE, STATED PLAINLY
 * --------------------------
 * The records it feeds the producer are a RE-EMISSION of the arms' LIVE
 * observations (real token counts, real tool-call ids, real durations, real
 * tool outcomes). They are NOT a host-captured live export: the arm substrate
 * (the SDK core, because the GUI host cannot start on this machine) does not
 * install the extension host's model-behavior-trace sink, so the arms' own
 * executions minted no trace records and no archive exists for them.
 *
 * The report classifies each W2 fact against the LIVE arms' evidence and uses
 * the re-emission only as a CONTROL: it shows which fact classes the
 * corrected projection RETAINS when they are present.
 */
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

import { collectEvidenceInventory } from "../../../../apps/vscode/src/sdk/incident-evidence-inventory"
import {
	_resetModelBehaviorTrace,
	recordModelBehaviorTrace,
	setModelBehaviorTraceEnabled,
} from "../../../../apps/vscode/src/sdk/model-behavior-trace-runtime"

const REPO = resolve(import.meta.dir, "../../../..")
const EVIDENCE = `${REPO}/docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence`

type EventRow = { ts: number; kind: string; payload: Record<string, unknown> }

function loadArm(arm: "a" | "b") {
	const events = readFileSync(`${EVIDENCE}/arms/arm-${arm}.events.jsonl`, "utf8")
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as EventRow)
	const session = JSON.parse(
		readFileSync(`${EVIDENCE}/arms/arm-${arm}.session.json`, "utf8"),
	) as Record<string, unknown>
	return { events, session }
}


interface ArmFacts {
	providerId: string
	modelId: string
	sessionId: string
	sessionUsage: unknown
	requests: {
		index: number
		iteration: number
		inputTokens: number
		outputTokens: number
		cacheReadTokens: number
		reasoningTokens: number | undefined
		cost: number
	}[]
	tools: {
		toolCallId: string
		toolName: string
		durationMs: number | undefined
		failed: boolean
	}[]
	errors: number
	done: boolean
	firstTs: number
	lastTs: number
}

function readArmFacts(arm: "a" | "b"): ArmFacts {
	const { events, session } = loadArm(arm)
	const agentEvents = events
		.filter((row) => row.kind === "agent_event")
		.map((row) => row.payload)
	const metadata = (session.metadata ?? {}) as Record<string, unknown>
	const requests: ArmFacts["requests"] = []
	const tools: ArmFacts["tools"] = []
	let errors = 0
	let done = false
	let iteration = 0
	for (const event of agentEvents) {
		switch (event.type) {
			case "iteration_start":
				iteration = Number(event.iteration ?? iteration)
				break
			case "usage":
				requests.push({
					index: requests.length,
					iteration,
					inputTokens: Number(event.inputTokens ?? 0),
					outputTokens: Number(event.outputTokens ?? 0),
					cacheReadTokens: Number(event.cacheReadTokens ?? 0),
					reasoningTokens:
						typeof event.reasoningTokenCount === "number"
							? event.reasoningTokenCount
							: undefined,
					cost: Number(event.cost ?? 0),
				})
				break
			case "content_end":
				if (event.contentType === "tool") {
					tools.push({
						toolCallId: String(event.toolCallId ?? ""),
						toolName: String(event.toolName ?? ""),
						durationMs:
							typeof event.durationMs === "number" ? event.durationMs : undefined,
						failed: typeof event.error === "string" && event.error.length > 0,
					})
				}
				break
			case "error":
				errors += 1
				break
			case "done":
				done = true
				break
			default:
				break
		}
	}
	return {
		providerId: String(session.provider ?? ""),
		modelId: String(session.model ?? ""),
		sessionId: String(session.session_id ?? ""),
		sessionUsage: metadata.usage ?? null,
		requests,
		tools,
		errors,
		done,
		firstTs: events[0]?.ts ?? 0,
		lastTs: events[events.length - 1]?.ts ?? 0,
	}
}

/** A producer-minted request identity in the PRODUCER_MINTED mint format. */
function mintRequestId(arm: string, index: number): string {
	const digest = createHash("sha256").update(`${arm}:${index}`).digest("hex")
	return `model_request_${digest.slice(0, 21)}`
}

function qualify(arm: "a" | "b"): Record<string, unknown> {
	const facts = readArmFacts(arm)
	const sessionId = facts.sessionId
	const taskId = sessionId

	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(true)

	for (const request of facts.requests) {
		const modelRequestId = mintRequestId(arm, request.index)
		const identity = {
			sessionId,
			taskId,
			runId: `run_${arm}`,
			iteration: request.iteration,
			modelRequestId,
			providerId: facts.providerId,
			modelId: facts.modelId,
		}
		recordModelBehaviorTrace("model_request_start", {
			...identity,
			payload: { toolCount: facts.tools.length },
		})
		recordModelBehaviorTrace("model_request_finish", {
			...identity,
			payload: {
				inputTokens: request.inputTokens,
				outputTokens: request.outputTokens,
				cacheReadTokens: request.cacheReadTokens,
				...(request.reasoningTokens !== undefined
					? { providerReportedReasoningTokens: request.reasoningTokens }
					: {}),
			},
		})
	}
	for (const tool of facts.tools) {
		const identity = {
			sessionId,
			taskId,
			runId: `run_${arm}`,
			providerId: facts.providerId,
			modelId: facts.modelId,
		}
		recordModelBehaviorTrace("tool_start", {
			...identity,
			payload: { toolName: tool.toolName, toolCallId: tool.toolCallId, origin: "model_requested" },
		})
		recordModelBehaviorTrace("tool_finish", {
			...identity,
			payload: {
				toolName: tool.toolName,
				toolCallId: tool.toolCallId,
				origin: "model_requested",
				outcome: tool.failed ? "error" : "success",
				...(tool.durationMs !== undefined ? { durationMs: tool.durationMs } : {}),
				executionInvoked: true,
			},
		})
	}

	const inventory = collectEvidenceInventory({ taskId, sessionId })
	const entry = inventory.entries.find((e) => e.sourceId === "model_behavior_trace")
	const exported = (entry?.records ?? []) as Record<string, unknown>[]
	const member = `${exported.map((record) => JSON.stringify(record)).join("\n")}\n`

	mkdirSync(`${EVIDENCE}/arms`, { recursive: true })
	const memberPath = `${EVIDENCE}/arms/arm-${arm}.export-member.jsonl`
	writeFileSync(memberPath, member)

	const startRecords = exported.filter((r) => r.event === "model_request_start")
	const finishRecords = exported.filter((r) => r.event === "model_request_finish")
	const toolRecords = exported.filter(
		(r) => r.event === "tool_start" || r.event === "tool_finish",
	)
	const report = {
		arm,
		provenance:
			"re-emission of the arm's LIVE observations through the REAL producer -> recorder -> corrected export projection; NOT a host-captured live archive",
		liveFacts: {
			providerId: facts.providerId,
			modelId: facts.modelId,
			sessionId,
			logicalRequests: facts.requests.length,
			toolCalls: facts.tools.length,
			toolErrors: facts.tools.filter((t) => t.failed).length,
			terminalErrorEvents: facts.errors,
			terminalDone: facts.done,
			elapsedMs: facts.lastTs - facts.firstTs,
			sessionReportedUsage: facts.sessionUsage,
			usageConservation: {
				summedInputTokens: facts.requests.reduce((s, r) => s + r.inputTokens, 0),
				summedOutputTokens: facts.requests.reduce((s, r) => s + r.outputTokens, 0),
				summedCacheReadTokens: facts.requests.reduce((s, r) => s + r.cacheReadTokens, 0),
				summedCost: facts.requests.reduce((s, r) => s + r.cost, 0),
			},
			providerReportedReasoningTokenCoverage: {
				requestsWithReportedReasoningTokens: facts.requests.filter(
					(r) => r.reasoningTokens !== undefined,
				).length,
				requestsWithout: facts.requests.filter((r) => r.reasoningTokens === undefined).length,
			},
		},
		control: {
			exportedRecordCount: exported.length,
			exportedStartRecords: startRecords.length,
			exportedFinishRecords: finishRecords.length,
			exportedToolRecords: toolRecords.length,
			identityRetained: startRecords.filter((r) => typeof r.modelRequestId === "string").length,
			providerIdentityRetained: startRecords.filter((r) => r.providerId === facts.providerId)
				.length,
			modelIdentityRetained: startRecords.filter((r) => r.modelId === facts.modelId).length,
			toolCallIdRetained: toolRecords.filter(
				(r) => typeof (r.payload as Record<string, unknown>)?.toolCallId === "string",
			).length,
			toolNameLeaked: toolRecords.filter(
				(r) => (r.payload as Record<string, unknown>)?.toolName !== undefined,
			).length,
			reasoningTokensRetained: finishRecords.filter(
				(r) =>
					typeof (r.payload as Record<string, unknown>)?.providerReportedReasoningTokens ===
					"number",
			).length,
			reasoningTokensAbsentStaysAbsent: finishRecords.filter(
				(r) => (r.payload as Record<string, unknown>)?.providerReportedReasoningTokens === undefined,
			).length,
			memberPath: memberPath.replace(`${REPO}/`, ""),
			memberSha256: createHash("sha256").update(member).digest("hex"),
		},
	}
	writeFileSync(
		`${EVIDENCE}/arms/arm-${arm}.export-qualification.json`,
		`${JSON.stringify(report, null, 2)}\n`,
	)
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(false)
	return report
}

const reports = [qualify("a"), qualify("b")]
writeFileSync(
	`${EVIDENCE}/arms/export-qualification.json`,
	`${JSON.stringify({ reports }, null, 2)}\n`,
)
process.stdout.write(`${JSON.stringify(reports, null, 2)}\n`)
