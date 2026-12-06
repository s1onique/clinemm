import type { AgentResourceLimits } from "@cline/shared"

/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 — CORRECTION-01 (W0).
 *
 * Operator-owned opt-in for task-scoped inference resource limits.
 *
 * This reuses the EXISTING operator configuration mechanism the extension
 * already uses for host-level behaviour (process environment variables), so
 * containment can be activated WITHOUT editing source code. The values are read
 * only from the operator's process environment: nothing in a task, a prompt, or
 * a model response can supply or raise them.
 *
 * DEFAULT OFF: when no numeric limit is present, `undefined` is returned and
 * the session config is byte-identical to before this ACT.
 */
export const OPERATOR_RESOURCE_LIMIT_ENV = {
	maxLogicalRequests: "CLINE_RESOURCE_MAX_LOGICAL_REQUESTS",
	maxPhysicalAttempts: "CLINE_RESOURCE_MAX_PHYSICAL_ATTEMPTS",
	maxElapsedMs: "CLINE_RESOURCE_MAX_ELAPSED_MS",
	authorizeRestartAccountingLoss: "CLINE_RESOURCE_AUTHORIZE_RESTART_ACCOUNTING_LOSS",
} as const

export class OperatorResourceLimitConfigError extends Error {
	constructor(message: string) {
		super(message)
		this.name = "OperatorResourceLimitConfigError"
	}
}

function readNonNegativeInteger(env: NodeJS.ProcessEnv, name: string): number | undefined {
	const raw = env[name]?.trim()
	if (!raw) {
		return undefined
	}
	const value = Number(raw)
	if (!Number.isInteger(value) || value < 0) {
		throw new OperatorResourceLimitConfigError(
			`Invalid operator resource limit ${name}="${raw}": must be a non-negative integer`,
		)
	}
	return value
}

/**
 * Resolve the operator's opt-in resource limits, or `undefined` when the
 * operator has not enabled any dimension (DEFAULT OFF).
 */
export function readOperatorResourceLimits(env: NodeJS.ProcessEnv = process.env): AgentResourceLimits | undefined {
	const maxLogicalRequests = readNonNegativeInteger(env, OPERATOR_RESOURCE_LIMIT_ENV.maxLogicalRequests)
	const maxPhysicalAttempts = readNonNegativeInteger(env, OPERATOR_RESOURCE_LIMIT_ENV.maxPhysicalAttempts)
	const maxElapsedMs = readNonNegativeInteger(env, OPERATOR_RESOURCE_LIMIT_ENV.maxElapsedMs)
	const authorizeRestartAccountingLoss = env[OPERATOR_RESOURCE_LIMIT_ENV.authorizeRestartAccountingLoss]?.trim() === "1"
	if (maxLogicalRequests === undefined && maxPhysicalAttempts === undefined && maxElapsedMs === undefined) {
		return undefined
	}
	return {
		...(maxLogicalRequests !== undefined ? { maxLogicalRequests } : {}),
		...(maxPhysicalAttempts !== undefined ? { maxPhysicalAttempts } : {}),
		...(maxElapsedMs !== undefined ? { maxElapsedMs } : {}),
		...(authorizeRestartAccountingLoss ? { authorizeRestartAccountingLoss: true } : {}),
	}
}
