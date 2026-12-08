import type { AgentResourceLimits } from "@cline/shared"

/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 — CORRECTION-01 (W0),
 * amended by ACT-CLINEMM-PRODUCTION-RESOURCE-ADMISSION-ACTIVATION-01 (PRAA-01)
 * DEFAULT RESOURCE POLICY AMENDMENT.
 *
 * Operator-owned configuration of task-scoped inference resource limits.
 *
 * This reuses the EXISTING operator configuration mechanism the extension
 * already uses for host-level behaviour (process environment variables), so
 * containment can be activated WITHOUT editing source code. The values are read
 * only from the operator's process environment: nothing in a task, a prompt, or
 * a model response can supply or raise them.
 *
 * ACT-CLINEMM-PRODUCTION-RESOURCE-ADMISSION-ACTIVATION-01 AMENDMENT
 * (PRAA-01 DEFAULT RESOURCE POLICY AMENDMENT): this boundary is now DEFAULT
 * ON for the logical-request dimension. The operator authorized a
 * production-wide default of {@link DEFAULT_MAX_LOGICAL_REQUESTS} logical
 * requests per task, so every task-scoped envelope is finite even when no
 * environment variable is present. The explicit
 * `CLINE_RESOURCE_MAX_LOGICAL_REQUESTS` override — INCLUDING an explicit
 * zero — still wins. The other dimensions (physical attempts, elapsed time)
 * remain OPTIONAL and are installed only when the operator declares them.
 */
export const OPERATOR_RESOURCE_LIMIT_ENV = {
	maxLogicalRequests: "CLINE_RESOURCE_MAX_LOGICAL_REQUESTS",
	maxPhysicalAttempts: "CLINE_RESOURCE_MAX_PHYSICAL_ATTEMPTS",
	maxElapsedMs: "CLINE_RESOURCE_MAX_ELAPSED_MS",
	authorizeRestartAccountingLoss: "CLINE_RESOURCE_AUTHORIZE_RESTART_ACCOUNTING_LOSS",
} as const

/**
 * PRAA-01 DEFAULT RESOURCE POLICY AMENDMENT.
 *
 * The ONE canonical production-wide default for the task-scoped
 * logical-request dimension: an operator-authorized 512 logical requests per
 * task. It lives at the VSCode HOST policy boundary (this module) and nowhere
 * else — the generic SDK's own defaults, the stagnation policy, the task work
 * ledger and the operator's stop authority are untouched.
 *
 * This is a FINITE bound: it is installed even when no environment variable is
 * configured, so a task can never start unbounded merely because the operator
 * did not configure anything. An explicit `CLINE_RESOURCE_MAX_LOGICAL_REQUESTS`
 * — including an explicit `0` — overrides it.
 */
export const DEFAULT_MAX_LOGICAL_REQUESTS = 512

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
 * Resolve the effective task-scoped resource envelope for the VSCode host.
 *
 * PRAA-01 DEFAULT RESOURCE POLICY AMENDMENT: the logical-request dimension is
 * ALWAYS present — the explicit operator override when configured (including an
 * explicit `0`), otherwise {@link DEFAULT_MAX_LOGICAL_REQUESTS}. Malformed
 * values still raise {@link OperatorResourceLimitConfigError}, so an invalid
 * configuration can never silently degrade into an unbounded envelope.
 *
 * The remaining dimensions stay OPTIONAL: they appear in the result only when
 * the operator declares them, and they are configured independently of the
 * logical-request default.
 */
export function readOperatorResourceLimits(env: NodeJS.ProcessEnv = process.env): AgentResourceLimits {
	const maxLogicalRequests =
		readNonNegativeInteger(env, OPERATOR_RESOURCE_LIMIT_ENV.maxLogicalRequests) ?? DEFAULT_MAX_LOGICAL_REQUESTS
	const maxPhysicalAttempts = readNonNegativeInteger(env, OPERATOR_RESOURCE_LIMIT_ENV.maxPhysicalAttempts)
	const maxElapsedMs = readNonNegativeInteger(env, OPERATOR_RESOURCE_LIMIT_ENV.maxElapsedMs)
	const authorizeRestartAccountingLoss = env[OPERATOR_RESOURCE_LIMIT_ENV.authorizeRestartAccountingLoss]?.trim() === "1"
	return {
		maxLogicalRequests,
		...(maxPhysicalAttempts !== undefined ? { maxPhysicalAttempts } : {}),
		...(maxElapsedMs !== undefined ? { maxElapsedMs } : {}),
		...(authorizeRestartAccountingLoss ? { authorizeRestartAccountingLoss: true } : {}),
	}
}
