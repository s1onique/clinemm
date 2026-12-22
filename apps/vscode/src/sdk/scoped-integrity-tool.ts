/**
 * ACT-CLINEMM-AA-05-02-C1-INTEGRITY-CAPABILITY-PRODUCTION-CORRESPONDENCE-01
 *
 * The PRODUCTION, MODEL-CALLABLE typed operation for the bounded read-only
 * scoped integrity-verification capability authored by AA-05-02
 * (`./scoped-integrity.ts`).
 *
 * WHY THIS EXISTS
 * ---------------
 * AA-05-02 delivered the bounded kernel plus a POLICY classification only:
 * `sdk-tool-policies.ts` registered `scoped_integrity_verify` as a read tool.
 * A policy registration is NOT a callable operation — there was no `AgentTool`,
 * no executor and no authority binding anywhere in the production tree. This
 * module supplies the typed model-visible operation and the narrow HOST seam
 * that supplies its authority from the incumbent trusted boundaries.
 *
 * WHAT THE MODEL MAY SUPPLY
 * -------------------------
 * ONLY bounded integrity inputs: an occurrence id, an explicit member list
 * (path + optional expected SHA-256) or ONE bounded manifest reference. The
 * schema is strict and deliberately has NO authority field: approved roots,
 * task/owner identity, grant validity, epoch and protection state can never be
 * supplied by the caller.
 *
 * WHAT THE HOST SUPPLIES
 * ----------------------
 * Every authority and protection fact originates from the incumbent trusted
 * production boundaries (task-authorized session cwd, active owner/task
 * identity, live session read authority + monotonic revision, host-established
 * editor workspace trust). When any fact cannot be established the host answers
 * `undefined` and the operation REFUSES — it never falls back to a
 * less-protected route.
 *
 * READ-ONLY: the kernel uses `node:crypto` + `node:fs` only. This module adds
 * no shell, no subprocess, no network and no file mutation, and changes no
 * incumbent shell or approval decision.
 */

import { type AgentTool, type AgentToolContext, createTool } from "@cline/shared"
import { z } from "zod"
import {
	DEFAULT_SCOPED_INTEGRITY_LIMITS,
	runScopedIntegrityVerification,
	type ScopedIntegrityAggregateStatus,
	type ScopedIntegrityAuthority,
	type ScopedIntegrityLimits,
	type ScopedIntegrityReason,
	type ScopedIntegrityRequest,
	type ScopedIntegrityResult,
} from "./scoped-integrity"

export const SCOPED_INTEGRITY_TOOL_NAME = "scoped_integrity_verify"

/**
 * Strict input contract. ONLY bounded integrity inputs — no authority, no
 * protection, no task/owner identity, no grant validity and no approval change.
 * `strict()` rejects unknown fields outright.
 */
export const ScopedIntegrityToolInputSchema = z
	.object({
		operationId: z.string().min(1),
		members: z
			.array(
				z
					.object({
						path: z.string().min(1),
						expectedSha256: z.string().min(1).optional(),
					})
					.strict(),
			)
			.optional(),
		manifest: z
			.object({
				manifestPath: z.string().min(1),
			})
			.strict()
			.optional(),
	})
	.strict()

export type ScopedIntegrityToolInput = z.infer<typeof ScopedIntegrityToolInputSchema>

/** Raw JSON schema advertised to the model (strict; no unknown fields). */
const SCOPED_INTEGRITY_INPUT_JSON_SCHEMA = {
	type: "object",
	properties: {
		operationId: { type: "string", description: "Caller occurrence identity for this integrity operation." },
		members: {
			type: "array",
			description: "Explicit members: a path and (optionally) its expected SHA-256 hex digest.",
			items: {
				type: "object",
				properties: {
					path: { type: "string" },
					expectedSha256: { type: "string" },
				},
				required: ["path"],
				additionalProperties: false,
			},
		},
		manifest: {
			type: "object",
			description: "A bounded sha256sum/shasum -a 256 manifest reference.",
			properties: {
				manifestPath: { type: "string" },
			},
			required: ["manifestPath"],
			additionalProperties: false,
		},
	},
	required: ["operationId"],
	additionalProperties: false,
} as const

export const SCOPED_INTEGRITY_TOOL_DESCRIPTION =
	"Verify bounded SHA-256 integrity of explicit local files inside the task-authorized scope. " +
	"Read-only and local: it never runs a shell, spawns a subprocess, mutates a file, reads a credential or touches the network. " +
	"Arguments: operationId; either members (path + optional expectedSha256) or a manifest reference (manifestPath). " +
	"Authority (approved roots, task/owner identity, grant validity, epoch and protection state) is established by the host, never by the caller. " +
	"Fail-closed: out-of-scope files, protected resources, invalid or stale authority and unavailable required protection are refused; " +
	"a mismatch or a partial result is never reported as a verified aggregate."

/**
 * Authority facts the host resolves from the incumbent trusted production
 * boundaries at USE time. The tool captures the decision epoch at request
 * entry; a changed use-time epoch is a stale decision the kernel refuses.
 */
export interface ScopedIntegrityAuthoritySnapshot {
	readonly approvedRoots: readonly string[]
	readonly taskId: string
	readonly ownerId: string
	readonly grantEpoch: number
	readonly decisionEpoch: number
	readonly valid: boolean
	readonly protectionInForce: boolean
}

/**
 * The host seam. Production wires this to the incumbent boundaries; tests
 * inject a deterministic double. Nothing here grants authority on its own —
 * an absent/undefined answer fails closed.
 */
export interface ScopedIntegrityHost {
	/**
	 * Monotonic authority revision (epoch) observed at request entry.
	 * `undefined` means the authority cannot be established -> refuse.
	 */
	resolveAuthorityRevision(): number | undefined
	/**
	 * Authority facts at USE time, for the decision epoch captured at entry.
	 * `undefined` means the authority/protection cannot be established -> refuse.
	 */
	resolveAuthority(decisionEpoch: number): ScopedIntegrityAuthoritySnapshot | undefined
}

export interface ScopedIntegrityToolOptions {
	host: ScopedIntegrityHost
	limits?: ScopedIntegrityLimits
}

/**
 * The terminal tool result. It carries the parent kernel's per-member result
 * and aggregate, plus the operation identity facts that travelled with the
 * admitted occurrence so the result is correlated to them.
 */
export interface ScopedIntegrityToolResult extends ScopedIntegrityResult {
	/** Whether an established host authority was actually applied. */
	readonly authorityApplied: boolean
	/** Operation identity observed at the admission boundary (absent when refused). */
	readonly taskId?: string
	readonly ownerId?: string
	readonly grantEpoch?: number
}

function refusedResult(operationId: string, reason: ScopedIntegrityReason, memberCount: number): ScopedIntegrityToolResult {
	const members = Array.from({ length: memberCount }, () => ({ outcome: "refused" as const, reason }))
	return {
		operationId,
		status: "refused" as ScopedIntegrityAggregateStatus,
		reason,
		members,
		verifiedCount: 0,
		mismatchCount: 0,
		failedCount: 0,
		refusedCount: members.length,
		authorityApplied: false,
	}
}

function cancelledResult(operationId: string, memberCount: number): ScopedIntegrityToolResult {
	const members = Array.from({ length: memberCount }, () => ({
		outcome: "cancelled" as const,
		reason: "cancelled" as const,
	}))
	return {
		operationId,
		status: "cancelled",
		reason: "cancelled",
		members,
		verifiedCount: 0,
		mismatchCount: 0,
		failedCount: memberCount,
		refusedCount: 0,
		authorityApplied: false,
	}
}

function memberCountOf(request: ScopedIntegrityRequest): number {
	if (request.manifest) return 1
	return request.members?.length ?? 0
}

/**
 * Build the model-visible `scoped_integrity_verify` tool.
 */
export function createScopedIntegrityTool(options: ScopedIntegrityToolOptions): AgentTool {
	const limits = options.limits ?? DEFAULT_SCOPED_INTEGRITY_LIMITS
	const tool: AgentTool = createTool({
		name: SCOPED_INTEGRITY_TOOL_NAME,
		description: SCOPED_INTEGRITY_TOOL_DESCRIPTION,
		inputSchema: SCOPED_INTEGRITY_INPUT_JSON_SCHEMA,
		retryable: false,
		maxRetries: 0,
		timeoutMs: limits.maxElapsedMs,
		execute: async (input: unknown, context: AgentToolContext) =>
			runScopedIntegrityToolRequest(input, context, options.host, limits),
	})
	tool.validateInput = (input: unknown) => {
		const parsed = ScopedIntegrityToolInputSchema.safeParse(input)
		return parsed.success ? undefined : `Invalid input for tool ${SCOPED_INTEGRITY_TOOL_NAME}: invalid arguments`
	}
	return tool
}

function runScopedIntegrityToolRequest(
	rawInput: unknown,
	context: AgentToolContext,
	host: ScopedIntegrityHost,
	limits: ScopedIntegrityLimits,
): ScopedIntegrityToolResult {
	const parsed = ScopedIntegrityToolInputSchema.safeParse(rawInput)
	if (!parsed.success) {
		return refusedResult("", "request_empty", 0)
	}
	const request: ScopedIntegrityRequest = {
		operationId: parsed.data.operationId,
		...(parsed.data.members === undefined ? {} : { members: parsed.data.members }),
		...(parsed.data.manifest === undefined ? {} : { manifest: parsed.data.manifest }),
	}
	const memberCount = memberCountOf(request)

	// Cancellation before any authority or file work.
	if (context.signal?.aborted) {
		return cancelledResult(request.operationId, memberCount)
	}

	// AUTHORITY BEFORE ACTION: capture the decision epoch at request entry.
	const decisionEpoch = host.resolveAuthorityRevision()
	if (decisionEpoch === undefined) {
		return refusedResult(request.operationId, "authority_unbound", memberCount)
	}

	// USE-TIME authority facts. A revision that moved between entry and use is a
	// stale decision the kernel refuses (decisionEpoch !== grantEpoch).
	const snapshot = host.resolveAuthority(decisionEpoch)
	if (snapshot === undefined) {
		return refusedResult(request.operationId, "authority_unbound", memberCount)
	}

	const authority: ScopedIntegrityAuthority = {
		approvedRoots: snapshot.approvedRoots,
		taskId: snapshot.taskId,
		ownerId: snapshot.ownerId,
		grantEpoch: snapshot.grantEpoch,
		decisionEpoch: snapshot.decisionEpoch,
		valid: snapshot.valid,
		protectionInForce: snapshot.protectionInForce,
	}

	const result = runScopedIntegrityVerification(request, authority, limits, {
		isCancelled: () => context.signal?.aborted === true,
	})

	// Only correlated identity facts travel on the terminal result — never a
	// digest, a refused filename or a protected path.
	return {
		...result,
		authorityApplied: !(result.status === "refused" && result.reason === "authority_unbound"),
		...(result.status === "refused" && result.reason === "authority_unbound"
			? {}
			: { taskId: authority.taskId, ownerId: authority.ownerId, grantEpoch: authority.grantEpoch }),
	}
}
