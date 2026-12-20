/**
 * ACT-CLINEMM-LQA-01-C1 — TEST-ONLY deterministic assessment of ONE
 * `LQA01-C1-SC01` real-provider witness evidence record.
 *
 * This module is a local evidence-assessment helper. It is NOT a production
 * authority, NOT a new receipt format and NOT a ledger verification mechanism:
 * a `PASS` here is a local assessment of the supplied record and never mints a
 * host-verified receipt.
 *
 * The frozen facts below are duplicated from the reviewed witness test on
 * purpose: the assessment independently re-checks the scenario identity, the
 * fixture digest, the request coordinates and the fixed oracle, so a record
 * produced by a different scenario, fixture, coordinate or expected range
 * cannot be classified `PASS`.
 */

export const LQA01C1_OBSERVATION_SCHEMA = "lqa01c1.witness-observation.v1"
export const LQA01C1_SCENARIO_ID = "LQA01-C1-SC01"
export const LQA01C1_SCENARIO_VERSION = "v1"
export const LQA01C1_FIXTURE_FILENAME = "definition-witness.ts"
export const LQA01C1_FIXTURE_SHA256 = "f0b9fffd283f1669f5f51c5eb807bd6152daf1704dc5ddf66247dd61a125c7dd"
export const LQA01C1_REQUEST = {
	operation: "definition",
	path: LQA01C1_FIXTURE_FILENAME,
	line: 7,
	column: 9,
} as const
export const LQA01C1_EXPECTED_LOCATION = {
	path: LQA01C1_FIXTURE_FILENAME,
	range: { startLine: 2, startColumn: 17, endLine: 2, endColumn: 30 },
} as const
export const LQA01C1_PROVIDER_ID = "vscode.typescript-language-features"

export type Lqa01c1AssessmentClassification =
	| "PREPARED"
	| "PASS"
	| "FAIL"
	| "ENVIRONMENT_UNAVAILABLE"
	| "TIMED_OUT"
	| "CANCELLED"
	| "INDETERMINATE"
	| "UNQUALIFIED"

export interface Lqa01c1SubjectBinding {
	head?: string
	tree?: string
}

export interface Lqa01c1AssessmentResult {
	classification: Lqa01c1AssessmentClassification
	reasons: string[]
	claimCeiling: string
}

const CLAIM_CEILING =
	"Local test-only assessment of the supplied LQA01-C1-SC01 record. Not a host-verified receipt, not production LQA authority, and not a claim about any other scenario."

const SHA256_HEX = /^[0-9a-f]{64}$/
const GIT_OID_HEX = /^[0-9a-f]{40}$/

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value)
}

function nonEmptyString(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0
}

function recordOrUndefined(value: unknown): Record<string, unknown> | undefined {
	return isRecord(value) ? value : undefined
}

function sameFrozenObject(actual: unknown, expected: Record<string, unknown>): boolean {
	const record = recordOrUndefined(actual)
	if (record === undefined) return false
	const keys = Object.keys(expected)
	if (Object.keys(record).length !== keys.length) return false
	return keys.every((key) => record[key] === expected[key])
}

function observedMatchesOracle(observed: Record<string, unknown> | undefined): boolean {
	if (observed === undefined) return false
	if (observed.status !== "ok" || observed.operation !== "definition") return false
	const locations = observed.locations
	if (!Array.isArray(locations) || locations.length !== 1) return false
	const location = recordOrUndefined(locations[0])
	if (location === undefined) return false
	if (location.path !== LQA01C1_EXPECTED_LOCATION.path) return false
	const range = recordOrUndefined(location.range)
	if (range === undefined) return false
	const expectedRange = LQA01C1_EXPECTED_LOCATION.range
	return (
		range.startLine === expectedRange.startLine &&
		range.startColumn === expectedRange.startColumn &&
		range.endLine === expectedRange.endLine &&
		range.endColumn === expectedRange.endColumn
	)
}


/**
 * Assess ONE witness evidence record against the frozen `LQA01-C1-SC01` facts.
 *
 * Local semantics only:
 *   PREPARED             — package prepared, real test not executed
 *   PASS                 — matching real execution with all required facts and
 *                          the correct independent oracle AND a successful
 *                          terminal runner result
 *   FAIL                 — an executed test failure was observed
 *   ENVIRONMENT_UNAVAILABLE / TIMED_OUT / CANCELLED — the corresponding
 *                          runner-observed state
 *   UNQUALIFIED          — missing, inconsistent, unbound or unavailable
 *                          required evidence (never `PASS`, irrespective of test
 *                          text or exit status)
 *   INDETERMINATE        — a state that cannot be attributed
 */
export function assessLqa01c1WitnessEvidence(
	record: unknown,
	binding: Lqa01c1SubjectBinding = {},
): Lqa01c1AssessmentResult {
	if (!isRecord(record)) {
		return { classification: "UNQUALIFIED", reasons: ["record_missing_or_not_object"], claimCeiling: CLAIM_CEILING }
	}
	if (record.schema !== LQA01C1_OBSERVATION_SCHEMA) {
		return { classification: "UNQUALIFIED", reasons: ["schema_mismatch"], claimCeiling: CLAIM_CEILING }
	}

	const terminal = recordOrUndefined(record.terminal)
	const terminalOutcome = terminal?.outcome
	if (terminalOutcome === "environment_unavailable") {
		return { classification: "ENVIRONMENT_UNAVAILABLE", reasons: ["runner_environment_unavailable"], claimCeiling: CLAIM_CEILING }
	}
	if (terminalOutcome === "timed_out") {
		return { classification: "TIMED_OUT", reasons: ["runner_timed_out"], claimCeiling: CLAIM_CEILING }
	}
	if (terminalOutcome === "cancelled") {
		return { classification: "CANCELLED", reasons: ["runner_cancelled"], claimCeiling: CLAIM_CEILING }
	}
	if (terminalOutcome === "not_executed") {
		return { classification: "PREPARED", reasons: ["real_test_not_executed"], claimCeiling: CLAIM_CEILING }
	}
	if (terminalOutcome === "failed") {
		if (recordOrUndefined(record.observed) !== undefined) {
			return { classification: "FAIL", reasons: ["executed_test_failed"], claimCeiling: CLAIM_CEILING }
		}
		return {
			classification: "UNQUALIFIED",
			reasons: ["terminal_failed_without_observation"],
			claimCeiling: CLAIM_CEILING,
		}
	}

	const reasons: string[] = []

	const scenario = recordOrUndefined(record.scenario)
	if (
		scenario === undefined ||
		scenario.id !== LQA01C1_SCENARIO_ID ||
		scenario.version !== LQA01C1_SCENARIO_VERSION ||
		scenario.fixtureFilename !== LQA01C1_FIXTURE_FILENAME ||
		scenario.fixtureSha256 !== LQA01C1_FIXTURE_SHA256
	) {
		reasons.push("scenario_identity_mismatch")
	}

	if (!sameFrozenObject(record.request, LQA01C1_REQUEST)) reasons.push("request_mismatch")

	const expected = recordOrUndefined(record.expected)
	if (
		expected === undefined ||
		expected.path !== LQA01C1_EXPECTED_LOCATION.path ||
		!sameFrozenObject(expected.range, LQA01C1_EXPECTED_LOCATION.range)
	) {
		reasons.push("expected_oracle_mismatch")
	}

	const observed = recordOrUndefined(record.observed)
	if (observed === undefined) {
		reasons.push("missing_real_result")
	} else if (!observedMatchesOracle(observed)) {
		if (observed.status !== "ok") reasons.push("observed_status_not_ok")
		if (observed.operation !== "definition") reasons.push("observed_operation_mismatch")
		if (observed.status === "ok" && observed.operation === "definition") reasons.push("observed_range_mismatch")
	} else if (record.oracleMatch !== true) {
		reasons.push("oracle_match_not_true")
	}

	const environment = recordOrUndefined(record.environment)
	if (environment === undefined || !nonEmptyString(environment.editorVersion)) {
		reasons.push("environment_identity_missing")
	}
	const provider = recordOrUndefined(environment?.provider)
	if (provider === undefined || provider.id !== LQA01C1_PROVIDER_ID) {
		reasons.push("provider_identity_missing")
	}

	const artifacts = recordOrUndefined(record.artifacts)
	const testModule = recordOrUndefined(artifacts?.testModule)
	if (testModule === undefined || !nonEmptyString(testModule.sha256) || !SHA256_HEX.test(testModule.sha256)) {
		reasons.push("test_artifact_identity_missing")
	}
	const loadedModules = artifacts?.loadedModules
	if (
		!Array.isArray(loadedModules) ||
		loadedModules.length === 0 ||
		!loadedModules.every((entry) => {
			const module = recordOrUndefined(entry)
			return module !== undefined && nonEmptyString(module.file) && nonEmptyString(module.sha256) && SHA256_HEX.test(module.sha256)
		})
	) {
		reasons.push("loaded_artifact_identity_missing")
	}

	const execution = recordOrUndefined(record.execution)
	if (
		execution === undefined ||
		!nonEmptyString(execution.startedAt) ||
		!nonEmptyString(execution.finishedAt) ||
		typeof execution.durationMs !== "number"
	) {
		reasons.push("execution_identity_missing")
	}

	const subject = recordOrUndefined(record.subject)
	if (!nonEmptyString(binding.head) || !nonEmptyString(binding.tree)) {
		reasons.push("subject_binding_unavailable")
	} else if (
		subject === undefined ||
		subject.head !== binding.head ||
		subject.tree !== binding.tree ||
		!GIT_OID_HEX.test(String(subject.head)) ||
		!GIT_OID_HEX.test(String(subject.tree))
	) {
		reasons.push("subject_binding_mismatch")
	}

	if (terminal === undefined) {
		reasons.push("terminal_result_missing")
	} else if (terminal.outcome !== "passed") {
		reasons.push("terminal_result_not_success")
	} else if (terminal.exitCode !== 0) {
		reasons.push("terminal_exit_not_zero")
	}

	if (reasons.length > 0) {
		return { classification: "UNQUALIFIED", reasons, claimCeiling: CLAIM_CEILING }
	}
	return { classification: "PASS", reasons: [], claimCeiling: CLAIM_CEILING }
}
