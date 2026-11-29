/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 AMENDMENT-01 (W5/W6) — production
 * integration for the Task Work Ledger.
 *
 * This module is the ONLY place the extension turns a TWL binding into something
 * the ordinary execution path can reach:
 *
 *   - `openTaskWorkLedgerBinding` opens (restores or initializes) exactly ONE
 *     ledger for a session and registers it under that session id;
 *   - `createTaskWorkLedgerTool` registers the single stable model-callable tool
 *     over the SDK's existing tool infrastructure;
 *   - `recordTaskWorkLedgerRound` feeds REAL runtime round observations into the
 *     compiled Elm kernel, which owns the quantum accounting;
 *   - `taskWorkLedgerSuffix` renders the bounded, append-only projection.
 *
 * The tool exposes PROPOSALS ONLY: inspect, propose a breakdown, select an
 * eligible objective, propose a checkpoint and next action, report a blocker and
 * request verification. Initialization, restoration, host observations, receipt
 * consumption, quantum accounting, withdrawal and terminal disposition are
 * HOST-ONLY and are not reachable from the model surface.
 */

import { type AgentTool, createTool } from "@cline/shared"
import { Logger } from "@/shared/services/Logger"
import type { TWLItemSpecInput } from "./coordinator"
import type { TWLProjectionJson } from "./elm-bridge"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding, type TWLSessionBindingOptions } from "./session-binding"

const registry = new Map<string, TaskWorkLedgerSessionBinding>()

/** The TWL binding attached to a session, or `undefined` when TWL is not active. */
export function getTaskWorkLedgerBinding(sessionId: string): TaskWorkLedgerSessionBinding | undefined {
	return registry.get(sessionId)
}

/**
 * Open and attach exactly one TWL binding for a session.
 *
 * Returns `null` when the operator has not opted in AND `options.enabled` does
 * not force it — the caller then keeps the pre-existing execution path.
 *
 * A failure to open is NOT swallowed into a silent `null`: the caller must be
 * able to distinguish "not requested" from "requested but unavailable", because
 * only the former may fall back to the predecessor architecture.
 */
export async function openTaskWorkLedgerBinding(options: TWLSessionBindingOptions): Promise<TaskWorkLedgerSessionBinding | null> {
	const existing = registry.get(options.sessionId)
	if (existing) {
		return existing
	}
	const binding = await openTaskWorkLedgerForSession(options)
	if (binding) {
		registry.set(options.sessionId, binding)
		Logger.log(`[TWL] ledger attached to session ${options.sessionId} (task=${options.taskId}, restored=${binding.restored})`)
	}
	return binding
}

export function disposeTaskWorkLedgerBinding(sessionId: string): void {
	const binding = registry.get(sessionId)
	if (!binding) return
	binding.dispose()
	registry.delete(sessionId)
}

/** The bounded model-facing suffix for a session, or `null` when TWL is not active. */
export function taskWorkLedgerSuffix(sessionId: string): string | null {
	return registry.get(sessionId)?.suffix() ?? null
}

export function taskWorkLedgerProjection(sessionId: string): TWLProjectionJson | null {
	return registry.get(sessionId)?.projection() ?? null
}

/**
 * Feed one REAL runtime round observation into the ledger.
 *
 * `roundId` must be the runtime's own identity for the round, so a duplicated or
 * replayed observation is not charged twice. A refused charge (no active item,
 * terminal ledger, ambiguous durable state) is logged and NOT retried: repeated
 * stagnation must not authorize unlimited execution.
 */
export async function recordTaskWorkLedgerRound(sessionId: string, itemId: string, roundId: string): Promise<void> {
	const binding = registry.get(sessionId)
	if (!binding) return
	const outcome = await binding.coordinator.recordRound(itemId, roundId)
	if (outcome.kind !== "committed" && outcome.kind !== "not_persisted") {
		Logger.warn(`[TWL] round ${roundId} not charged for ${itemId}: ${describeOutcome(outcome)}`)
	}
}

// ---------------------------------------------------------------------------
// Model-callable tool (bounded proposals only)
// ---------------------------------------------------------------------------

export const TASK_WORK_LEDGER_TOOL_NAME = "task_work_ledger"

export interface TaskWorkLedgerToolInput {
	operation: "inspect" | "propose_breakdown" | "select" | "checkpoint" | "report_blocker" | "request_verification"
	parentItemId?: string
	itemId?: string
	items?: TWLItemSpecInput[]
	checkpointId?: string
	summary?: string
	evidenceRefs?: string[]
	nextAction?: string | null
	blockers?: string[]
}

function readString(record: Record<string, unknown>, key: string): string {
	const value = record[key]
	if (typeof value !== "string" || value.trim().length === 0) {
		throw new Error(`${key} must be a non-empty string`)
	}
	return value
}

function readOptionalString(record: Record<string, unknown>, key: string): string | undefined {
	const value = record[key]
	if (value === undefined || value === null) return undefined
	if (typeof value !== "string") {
		throw new Error(`${key} must be a string when provided`)
	}
	return value
}

function readStringArray(record: Record<string, unknown>, key: string): string[] {
	const value = record[key]
	if (value === undefined) return []
	if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
		throw new Error(`${key} must be an array of strings`)
	}
	return value as string[]
}

function readItemSpecs(record: Record<string, unknown>): TWLItemSpecInput[] {
	const value = record.items
	if (!Array.isArray(value)) {
		throw new Error("items must be an array")
	}
	return value.map((entry) => {
		if (entry === null || typeof entry !== "object") {
			throw new Error("each item must be an object")
		}
		const spec = entry as Record<string, unknown>
		return {
			itemId: readString(spec, "itemId"),
			title: readString(spec, "title"),
			parentItemId: readOptionalString(spec, "parentItemId") ?? null,
			dependencies: readStringArray(spec, "dependencies"),
			verificationCondition: readOptionalString(spec, "verificationCondition") ?? null,
			nextAction: readOptionalString(spec, "nextAction") ?? null,
		}
	})
}

/**
 * The one stable model-callable work-ledger tool.
 *
 * Deliberately NOT registered through the command-policy adapter: every
 * operation is a bounded proposal against durable engineering state, it cannot
 * mutate the workspace and it cannot publish a verdict. Anything that needs
 * approval (edits, commands) continues to go through its own authority.
 */
export function createTaskWorkLedgerTool(binding: TaskWorkLedgerSessionBinding): AgentTool {
	return createTool({
		name: TASK_WORK_LEDGER_TOOL_NAME,
		description:
			"Propose work-ledger operations for this task. The ledger is the durable record of what the task still owes; " +
			"it is owned by the host, and this tool can only PROPOSE. Operations: " +
			'"inspect" reads the current outstanding work; ' +
			'"propose_breakdown" adds child items under a parent item (bounded, acyclic, additive); ' +
			'"select" makes one eligible item the active execution target; ' +
			'"checkpoint" records a real checkpoint summary plus the next action (never invent one); ' +
			'"report_blocker" records explicit prerequisites the item waits on; ' +
			'"request_verification" asks the HOST to verify the item against its ORIGINAL, authorized condition. ' +
			"This tool cannot verify an item, cannot inject a verdict, cannot withdraw or cancel work, and cannot " +
			"substitute evidence for a completion condition.",
		inputSchema: {
			type: "object",
			properties: {
				operation: {
					type: "string",
					enum: ["inspect", "propose_breakdown", "select", "checkpoint", "report_blocker", "request_verification"],
				},
				parentItemId: { type: "string", description: "Parent item for propose_breakdown." },
				itemId: {
					type: "string",
					description: "Target item for select / checkpoint / report_blocker / request_verification.",
				},
				items: {
					type: "array",
					description: "Child item specs for propose_breakdown.",
					items: {
						type: "object",
						properties: {
							itemId: { type: "string" },
							title: { type: "string" },
							parentItemId: { type: "string" },
							dependencies: { type: "array", items: { type: "string" } },
							verificationCondition: {
								type: "string",
								description:
									"Machine-checkable conditions: 'exists:<path>' or 'structure:<path>:<marker>|<marker>'. Any other text is treated as semantic and cannot be machine-verified.",
							},
							nextAction: { type: "string" },
						},
						required: ["itemId", "title"],
					},
				},
				checkpointId: { type: "string", description: "Stable checkpoint identity for checkpoint." },
				summary: { type: "string", description: "What was actually established. Required for checkpoint." },
				evidenceRefs: { type: "array", items: { type: "string" } },
				nextAction: { type: "string", description: "The real next action; omit when there is none." },
				blockers: {
					type: "array",
					items: { type: "string" },
					description: "Explicit prerequisites for report_blocker.",
				},
			},
			required: ["operation"],
		},
		timeoutMs: 10_000,
		retryable: false,
		maxRetries: 0,
		execute: async (input: unknown) => {
			if (input === null || typeof input !== "object") {
				return [{ ok: false, error: "task_work_ledger input must be an object" }]
			}
			const record = input as Record<string, unknown>
			try {
				return [await runLedgerProposal(binding, record)]
			} catch (error) {
				return [{ ok: false, error: error instanceof Error ? error.message : String(error) }]
			}
		},
	})
}

async function runLedgerProposal(binding: TaskWorkLedgerSessionBinding, record: Record<string, unknown>): Promise<unknown> {
	const operation = readString(record, "operation")
	const coordinator = binding.coordinator

	switch (operation) {
		case "inspect":
			return { ok: true, operation, projection: binding.projection() }
		case "propose_breakdown": {
			const parentItemId = readOptionalString(record, "parentItemId") ?? "root"
			const items = readItemSpecs(record)
			return { ok: true, operation, outcome: await coordinator.proposeBreakdown(parentItemId, items) }
		}
		case "select": {
			const itemId = readString(record, "itemId")
			return { ok: true, operation, outcome: await coordinator.selectItem(itemId) }
		}
		case "checkpoint": {
			const itemId = readString(record, "itemId")
			const checkpointId = readString(record, "checkpointId")
			const summary = readString(record, "summary")
			const evidenceRefs = readStringArray(record, "evidenceRefs")
			const nextAction = readOptionalString(record, "nextAction") ?? null
			return {
				ok: true,
				operation,
				outcome: await coordinator.checkpoint(itemId, checkpointId, summary, evidenceRefs, nextAction),
			}
		}
		case "report_blocker": {
			const itemId = readString(record, "itemId")
			const blockers = readStringArray(record, "blockers")
			return { ok: true, operation, outcome: await coordinator.block(itemId, blockers) }
		}
		case "request_verification": {
			const itemId = readString(record, "itemId")
			return { ok: true, operation, outcome: await binding.verifyItem(itemId) }
		}
		default:
			return { ok: false, error: `unsupported operation: ${operation}` }
	}
}

function describeOutcome(outcome: { kind: string; violation?: string; cause?: string }): string {
	if (outcome.kind === "refused") return `refused:${outcome.violation ?? "unknown"}`
	if (outcome.kind === "commit_failed") return `commit_failed:${outcome.cause ?? "unknown"}`
	return outcome.kind
}
