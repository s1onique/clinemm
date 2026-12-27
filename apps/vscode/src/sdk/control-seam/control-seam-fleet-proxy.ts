/**
 * ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01
 *
 * The FLEET stdio MCP surface: ONE local MCP server, registered ONCE, that
 * enumerates a changing set of local ClineMM instances, reports a bounded
 * fleet status, and inspects ONE explicitly selected instance.
 *
 * FLEET MEMBERSHIP IS DATA, NOT TOOLS
 * -----------------------------------
 * The tool set and every input schema are STABLE regardless of which
 * instances happen to be running: no per-instance tool name, no dynamic
 * tool-list regeneration, so an already-open MCP client sees a newly
 * launched instance without reconfiguration and without re-listing.
 *
 * WHAT THIS SURFACE CANNOT DO
 * ---------------------------
 *   - it never selects a target implicitly: every targeted call requires
 *     the EXACT full instance id, and there is no "first/nearest/latest/
 *     same-workspace" fallback and no global mutable selection;
 *   - it never mutates: there is no start/send/cancel/approve route, no
 *     mutation inventory and no content-read route (the incumbent
 *     `clinemm_read_events` is NOT exposed here);
 *   - it never loads a write credential: only the target's read bearer is
 *     read, and no ambient credential is ever used as a routing fallback.
 *
 * The INCUMBENT fixed-endpoint proxy (`control-seam-proxy.ts`) keeps its
 * own, unchanged contract and entry point; both entry points can be
 * registered side by side.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"

import {
	CONTROL_SEAM_FLEET_DEFAULT_CONCURRENCY,
	CONTROL_SEAM_FLEET_DEFAULT_RESULT_LIMIT,
	CONTROL_SEAM_FLEET_MAX_RESULT_LIMIT,
	CONTROL_SEAM_FLEET_OVERALL_DEADLINE_MS,
	CONTROL_SEAM_FLEET_PER_TARGET_TIMEOUT_MS,
	type ControlSeamFleetTargetObservation,
	probeControlSeamFleetTarget,
	resolveControlSeamFleetClientPermission,
} from "./control-seam-fleet-client"
import { resolveControlSeamFleetRoot } from "./control-seam-fleet-paths"
import { scanControlSeamFleetRegistrations } from "./control-seam-fleet-registry"

/** The schema version of the fleet tool payloads. */
export const CONTROL_SEAM_FLEET_TOOL_VERSION = 1

/** The options for the fleet MCP surface. */
export interface ControlSeamFleetProxyOptions {
	/** Override the fleet root (tests). */
	readonly root?: string
	/** Environment used for resolution (tests). */
	readonly env?: NodeJS.ProcessEnv
	/** Override the per-target deadline (tests). */
	readonly perTargetTimeoutMs?: number
	/** Override the overall deadline (tests). */
	readonly overallDeadlineMs?: number
	/** Override the concurrency pool (tests). */
	readonly concurrency?: number
}

/** One MCP tool result. */
type FleetToolResult = { content: { type: "text"; text: string }[]; isError?: boolean }

function okResult(payload: unknown): FleetToolResult {
	return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] }
}

function errorResult(code: string, detail?: string): FleetToolResult {
	const text = detail ? `${code}\n${detail}` : code
	return { content: [{ type: "text", text }], isError: true }
}

/** Run `worker` over `items` with at most `limit` in flight. Order-preserving. */
async function mapBounded<T, R>(items: readonly T[], limit: number, worker: (item: T) => Promise<R>): Promise<readonly R[]> {
	const results: R[] = new Array(items.length)
	let next = 0
	const runners: Promise<void>[] = []
	const width = Math.max(1, Math.min(limit, items.length))
	for (let i = 0; i < width; i++) {
		runners.push(
			(async () => {
				for (;;) {
					const index = next++
					if (index >= items.length) {
						return
					}
					results[index] = await worker(items[index] as T)
				}
			})(),
		)
	}
	await Promise.all(runners)
	return results
}

/** The per-target observation row, as transported by the fleet tools. */
function toObservationRow(observation: ControlSeamFleetTargetObservation) {
	return {
		instanceId: observation.instanceId,
		status: observation.status,
		...(observation.failureKind !== undefined ? { failureKind: observation.failureKind } : {}),
		...(observation.failureCode !== undefined ? { failureCode: observation.failureCode } : {}),
		observedAt: observation.observedAt,
		elapsedMs: observation.elapsedMs,
		authenticated: observation.authenticated === true,
	}
}

/**
 * Build the fleet MCP server.
 *
 * FOUR tools, with schemas that do not depend on fleet membership:
 *   - `clinemm_list_instances` — discovered registrations;
 *   - `clinemm_fleet_status`   — independent per-target run observations;
 *   - `clinemm_inspect`        — one explicitly selected instance, run domain;
 *   - `clinemm_capabilities`   — the selected instance's read-only contract.
 */
export function createControlSeamFleetProxyServer(options: ControlSeamFleetProxyOptions = {}): McpServer {
	const env = options.env ?? process.env
	const root = options.root ?? resolveControlSeamFleetRoot(env)
	const perTargetTimeoutMs = options.perTargetTimeoutMs ?? CONTROL_SEAM_FLEET_PER_TARGET_TIMEOUT_MS
	const overallDeadlineMs = options.overallDeadlineMs ?? CONTROL_SEAM_FLEET_OVERALL_DEADLINE_MS
	const concurrency = options.concurrency ?? CONTROL_SEAM_FLEET_DEFAULT_CONCURRENCY

	const server = new McpServer({ name: "clinemm-fleet", version: "1" }, { capabilities: { tools: {} } })

	/** Permission gate: fail closed with actionable operator guidance. */
	const permissionError = (): FleetToolResult | undefined => {
		const permission = resolveControlSeamFleetClientPermission(env, root)
		if (permission.permitted) {
			return undefined
		}
		return errorResult(permission.reason === "env-off" ? "fleet_disabled" : "fleet_not_enrolled", permission.guidance)
	}

	const probe = (instanceId: string, op: "clinemm_get_run" | "clinemm_capabilities", sessionId?: string) =>
		probeControlSeamFleetTarget({
			root,
			instanceId,
			op,
			...(sessionId !== undefined ? { sessionId } : {}),
			deadlineAt: Math.min(Date.now() + overallDeadlineMs, Date.now() + perTargetTimeoutMs),
			requestTimeoutMs: perTargetTimeoutMs,
		})

	server.registerTool(
		"clinemm_list_instances",
		{
			description: [
				"List the discovered local ClineMM instances from the shared fleet discovery root.",
				"",
				"Entries carry the EXACT full instance id, the advertised metadata (label, start time,",
				"build, protocol, domains) and a per-entry status. Advertised metadata is NOT an",
				"authenticated confirmation: use clinemm_fleet_status or clinemm_inspect for that.",
				"",
				"Statuses: advertised | stale (the recorded pid is gone — a hint, not proof) |",
				"malformed | unsupported-version. Nothing is deleted or evicted by this call.",
			].join("\n"),
			inputSchema: {
				limit: z
					.number()
					.int()
					.min(1)
					.max(CONTROL_SEAM_FLEET_MAX_RESULT_LIMIT)
					.optional()
					.describe("Maximum number of entries to return (default 10, maximum 50)."),
			},
			annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
		},
		async (args) => {
			const denied = permissionError()
			if (denied) {
				return denied
			}
			const limit = args.limit ?? CONTROL_SEAM_FLEET_DEFAULT_RESULT_LIMIT
			const scan = scanControlSeamFleetRegistrations(root)
			if (scan.status === "unavailable") {
				return errorResult("fleet_unavailable", "The fleet discovery root is unavailable or unsafe.")
			}
			const page = scan.registrations.slice(0, limit)
			return okResult({
				v: CONTROL_SEAM_FLEET_TOOL_VERSION,
				observedAt: Date.now(),
				coverage: scan.truncated ? "partial" : "complete",
				observedCount: scan.registrations.length,
				truncated: scan.truncated || scan.registrations.length > page.length,
				instances: page.map((entry) => ({
					dirName: entry.dirName,
					...(entry.instanceId !== undefined ? { instanceId: entry.instanceId } : {}),
					status: entry.status,
					authenticated: false,
					...(entry.reason !== undefined ? { reason: entry.reason } : {}),
					...(entry.processAlive !== undefined ? { processAlive: entry.processAlive } : {}),
					...(entry.descriptor !== undefined
						? {
								label: entry.descriptor.label,
								startedAt: entry.descriptor.startedAt,
								pid: entry.descriptor.pid,
								extensionVersion: entry.descriptor.extensionVersion,
								platform: entry.descriptor.platform,
								protocolVersion: entry.descriptor.protocolVersion,
								domains: entry.descriptor.domains,
							}
						: {}),
				})),
			})
		},
	)

	server.registerTool(
		"clinemm_fleet_status",
		{
			description: [
				"Read an INDEPENDENT run observation for each reachable local ClineMM instance.",
				"",
				"Each target row is either an authenticated run observation or an explicit failure;",
				"one unavailable instance never fails the whole fleet. Rows are taken independently",
				"(not one atomic fleet snapshot) and each carries its own observedAt/elapsedMs.",
				"",
				"A timeout is reported as a timeout — it is not proof that the process is dead —",
				"and no last-known payload is ever substituted for a fresh one.",
			].join("\n"),
			inputSchema: {
				instanceIds: z
					.array(z.string())
					.max(CONTROL_SEAM_FLEET_MAX_RESULT_LIMIT)
					.optional()
					.describe("Optional explicit target ids. Omit to observe every discovered instance."),
				limit: z
					.number()
					.int()
					.min(1)
					.max(CONTROL_SEAM_FLEET_MAX_RESULT_LIMIT)
					.optional()
					.describe("Maximum number of targets observed (default 10, maximum 50)."),
			},
			annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
		},
		async (args) => {
			const denied = permissionError()
			if (denied) {
				return denied
			}
			const limit = args.limit ?? CONTROL_SEAM_FLEET_DEFAULT_RESULT_LIMIT
			const scan = scanControlSeamFleetRegistrations(root)
			if (scan.status === "unavailable") {
				return errorResult("fleet_unavailable", "The fleet discovery root is unavailable or unsafe.")
			}
			const explicit = args.instanceIds
			const explicitPage = explicit !== undefined ? explicit.slice(0, limit) : undefined
			// ONE selected row per incarnation: a repeated explicit id (or a
			// repeated discovered id) must not manufacture a second accepted
			// observation of the same endpoint (ACT-CLINEMM-LRI-01-C1-C1 R2).
			const targets =
				explicitPage !== undefined
					? [...new Set(explicitPage)]
					: scan.registrations
							.slice(0, limit)
							.flatMap((entry) => (entry.instanceId !== undefined ? [entry.instanceId] : []))
			const overallDeadlineAt = Date.now() + overallDeadlineMs
			const observations = await mapBounded(targets, concurrency, (instanceId) =>
				probeControlSeamFleetTarget({
					root,
					instanceId,
					op: "clinemm_get_run",
					deadlineAt: Math.min(overallDeadlineAt, Date.now() + perTargetTimeoutMs),
					requestTimeoutMs: perTargetTimeoutMs,
				}),
			)
			return okResult({
				v: CONTROL_SEAM_FLEET_TOOL_VERSION,
				observedAt: Date.now(),
				truncated:
					explicitPage === undefined
						? scan.truncated || scan.registrations.length > targets.length
						: (explicit?.length ?? 0) > explicitPage.length,
				concurrencyLimit: concurrency,
				perTargetTimeoutMs,
				targets: observations.map((observation) => ({
					...toObservationRow(observation),
					...(observation.status === "ok" ? { run: observation.result } : {}),
				})),
			})
		},
	)

	server.registerTool(
		"clinemm_inspect",
		{
			description: [
				"Read the authoritative RUN state of ONE explicitly selected ClineMM instance.",
				"",
				"The `instanceId` is REQUIRED and must be the exact full id from clinemm_list_instances.",
				"No implicit target is ever selected: an unknown, ambiguous, stale or incompatible id is",
				"refused. The answer is identity-bound: the responder must prove it IS the requested",
				"incarnation before its read is accepted.",
				"",
				"The payload is the SAME authoritative run readback the incumbent clinemm_get_run returns:",
				"  running: SDK agent turn currently in flight (running=false is NOT completion);",
				"  taskState: the last identity-bound host-submitted TaskHeader projection, omitted when",
				"             absent (absence is NOT idle);",
				"  model: the requested/effective model identity.",
				"",
				"`domain` is currently only `run`. A cold host with no active run reports",
				"`no_active_run` — that is an AUTHENTICATED absence, distinct from an unavailable target.",
			].join("\n"),
			inputSchema: {
				instanceId: z.string().describe("The exact full instance id to inspect."),
				domain: z.literal("run").describe("The inspection domain. Only 'run' is implemented."),
				sessionId: z
					.string()
					.optional()
					.describe("Optional echo of the expected session id; a different active session is refused."),
			},
			annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
		},
		async (args) => {
			const denied = permissionError()
			if (denied) {
				return denied
			}
			const observation = await probe(args.instanceId, "clinemm_get_run", args.sessionId)
			if (observation.status !== "ok") {
				return okResult({
					v: CONTROL_SEAM_FLEET_TOOL_VERSION,
					domain: args.domain,
					target: toObservationRow(observation),
					result: null,
				})
			}
			return okResult({
				v: CONTROL_SEAM_FLEET_TOOL_VERSION,
				domain: args.domain,
				target: toObservationRow(observation),
				result: observation.result ?? null,
			})
		},
	)

	server.registerTool(
		"clinemm_capabilities",
		{
			description: [
				"Report the read-only capabilities of ONE explicitly selected ClineMM instance.",
				"",
				"The `instanceId` is REQUIRED. The reply carries the responder's protocol version,",
				"host build identity, incarnation identity and its READ-ONLY operation list —",
				"no mutation inventory, no model-profile inventory and no credential data.",
			].join("\n"),
			inputSchema: {
				instanceId: z.string().describe("The exact full instance id to ask."),
			},
			annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
		},
		async (args) => {
			const denied = permissionError()
			if (denied) {
				return denied
			}
			const observation = await probe(args.instanceId, "clinemm_capabilities")
			if (observation.status !== "ok") {
				return okResult({
					v: CONTROL_SEAM_FLEET_TOOL_VERSION,
					target: toObservationRow(observation),
					result: null,
				})
			}
			return okResult({
				v: CONTROL_SEAM_FLEET_TOOL_VERSION,
				target: toObservationRow(observation),
				result: observation.result ?? null,
			})
		},
	)

	return server
}

/** Run the fleet MCP surface over stdio. Nothing is written to stdout but MCP traffic. */
export async function runControlSeamFleetProxy(options: ControlSeamFleetProxyOptions = {}): Promise<void> {
	const server = createControlSeamFleetProxyServer(options)
	const transport = new StdioServerTransport()
	await server.connect(transport)
}
