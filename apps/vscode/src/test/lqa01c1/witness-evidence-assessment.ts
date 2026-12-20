/**
 * ACT-CLINEMM-LQA-01-C1 (frozen scenario facts) + ACT-CLINEMM-LQA-01-C2
 * (independent binding contract) — TEST-ONLY deterministic assessment of ONE
 * `LQA01-C1-SC01` real-provider witness evidence package.
 *
 * This module is a local, side-effect-free evidence-assessment helper. It is NOT
 * a production authority, NOT a new receipt format, NOT a ledger verification
 * mechanism and it never mints a verified receipt, mutates TWL or writes
 * approval state. The strongest disposition it can return is
 * `LOCAL_BINDING_AGREEMENT`: a structural/binding agreement over supplied
 * records. That is deliberately NOT a real-execution PASS and NOT production
 * evidence authority.
 *
 * C2 corrected the overbroad claim ceiling of the C1 version. The assessment
 * now takes THREE distinct inputs that must correspond:
 *
 *   1. `expectation`    — the independently reviewed expectation: exact
 *                         scenario, subject, approved executable/artifact closure
 *                         and permitted environment. Never derived from the
 *                         record under assessment.
 *   2. `observation`    — the observed execution record emitted by the witness
 *                         test (real provider result, environment identity,
 *                         resolved module identities, execution identity).
 *   3. `runnerTerminal` — the runner terminal evidence for the named selected
 *                         test (outcome, exit code, run identity).
 *
 * A digest that is merely well-formed proves nothing: every observed artifact
 * identity is compared for EQUALITY against the independently approved
 * identity. `artifacts.loadedModules` are `require.resolve` identities of files
 * on disk — resolved identities, NOT proof that the module was loaded — so the
 * result always states `resolved_module_identity_not_loaded_artifact`. The
 * terminal evidence is operator-supplied runner output; no host-signed receipt
 * channel exists in this route, so that limitation is always stated too.
 *
 * The frozen facts below are duplicated from the reviewed witness test on
 * purpose: the assessment independently re-checks the scenario identity, the
 * fixture digest, the request coordinates and the fixed oracle, so a record
 * produced by a different scenario, fixture, coordinate or expected range
 * cannot reach `LOCAL_BINDING_AGREEMENT`.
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

/** Strongest local disposition is binding agreement — never a real-execution PASS. */
export type Lqa01c2BindingDisposition =
	| "LOCAL_BINDING_AGREEMENT"
	| "PREPARED"
	| "FAIL"
	| "ENVIRONMENT_UNAVAILABLE"
	| "TIMED_OUT"
	| "CANCELLED"
	| "INDETERMINATE"
	| "UNQUALIFIED"

/** One independently approved module identity (specifier + file digest). */
export interface Lqa01c2ApprovedArtifact {
	specifier: string
	sha256: string
}

/**
 * Input 1 — the independently reviewed expectation. Supplied by the reviewer /
 * operator, never derived from the observation record under assessment.
 */
export interface Lqa01c2ReviewedExpectation {
	scenarioId: string
	scenarioVersion: string
	fixtureFilename: string
	fixtureSha256: string
	request: { operation: string; path: string; line: number; column: number }
	expectedLocation: {
		path: string
		range: { startLine: number; startColumn: number; endLine: number; endColumn: number }
	}
	subject: { head: string; tree: string }
	/** Mocha describe/it title of the single named selected test. */
	selectedTestTitle: string
	providerId: string
	approvedTestModuleSha256: string
	approvedRequiredModules: Lqa01c2ApprovedArtifact[]
}

/** Input 3 — runner terminal evidence for the named selected test. */
export interface Lqa01c2RunnerTerminalEvidence {
	runId: string
	testTitle: string
	outcome: string
	exitCode: number | null
}

export interface Lqa01c2BindingAssessmentInput {
	expectation?: unknown
	observation?: unknown
	runnerTerminal?: unknown
}

export interface Lqa01c2BindingAssessment {
	disposition: Lqa01c2BindingDisposition
	reasons: string[]
	limitations: string[]
	claimCeiling: string
}

const CLAIM_CEILING =
	"Test-only structural/binding agreement over supplied records for LQA01-C1-SC01. NOT a real-execution PASS, NOT a host-verified receipt, NOT production LQA authority, and not a claim about any other scenario."

const LIMITATIONS = [
	"resolved_module_identity_not_loaded_artifact",
	"terminal_evidence_operator_supplied_no_host_receipt_channel",
	"local_binding_agreement_is_not_a_real_execution_pass",
]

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

function final(disposition: Lqa01c2BindingDisposition, reasons: string[]): Lqa01c2BindingAssessment {
	return { disposition, reasons, limitations: [...LIMITATIONS], claimCeiling: CLAIM_CEILING }
}

function sameRange(actual: unknown, expected: Record<string, unknown>): boolean {
	const range = recordOrUndefined(actual)
	if (range === undefined) return false
	return (
		range.startLine === expected.startLine &&
		range.startColumn === expected.startColumn &&
		range.endLine === expected.endLine &&
		range.endColumn === expected.endColumn
	)
}

function readExpectation(value: unknown): Lqa01c2ReviewedExpectation | undefined {
	const record = recordOrUndefined(value)
	if (record === undefined) return undefined
	const request = recordOrUndefined(record.request)
	const expectedLocation = recordOrUndefined(record.expectedLocation)
	const expectedRange = recordOrUndefined(expectedLocation?.range)
	const subject = recordOrUndefined(record.subject)
	if (!nonEmptyString(record.scenarioId) || !nonEmptyString(record.scenarioVersion)) return undefined
	if (!nonEmptyString(record.fixtureFilename)) return undefined
	if (!nonEmptyString(record.fixtureSha256) || !SHA256_HEX.test(record.fixtureSha256)) return undefined
	if (request === undefined || !nonEmptyString(request.operation) || !nonEmptyString(request.path)) return undefined
	if (typeof request.line !== "number" || typeof request.column !== "number") return undefined
	if (expectedLocation === undefined || !nonEmptyString(expectedLocation.path)) return undefined
	if (expectedRange === undefined) return undefined
	if (
		typeof expectedRange.startLine !== "number" ||
		typeof expectedRange.startColumn !== "number" ||
		typeof expectedRange.endLine !== "number" ||
		typeof expectedRange.endColumn !== "number"
	) {
		return undefined
	}
	if (subject === undefined || !nonEmptyString(subject.head) || !nonEmptyString(subject.tree)) return undefined
	if (!GIT_OID_HEX.test(String(subject.head)) || !GIT_OID_HEX.test(String(subject.tree))) return undefined
	if (!nonEmptyString(record.selectedTestTitle) || !nonEmptyString(record.providerId)) return undefined
	if (!nonEmptyString(record.approvedTestModuleSha256) || !SHA256_HEX.test(record.approvedTestModuleSha256)) {
		return undefined
	}
	const approved = record.approvedRequiredModules
	if (!Array.isArray(approved) || approved.length === 0) return undefined
	const modules: Lqa01c2ApprovedArtifact[] = []
	for (const entry of approved) {
		const module = recordOrUndefined(entry)
		if (module === undefined || !nonEmptyString(module.specifier)) return undefined
		if (!nonEmptyString(module.sha256) || !SHA256_HEX.test(module.sha256)) return undefined
		modules.push({ specifier: module.specifier, sha256: module.sha256 })
	}
	return {
		scenarioId: record.scenarioId,
		scenarioVersion: record.scenarioVersion,
		fixtureFilename: record.fixtureFilename,
		fixtureSha256: record.fixtureSha256,
		request: { operation: request.operation, path: request.path, line: request.line, column: request.column },
		expectedLocation: {
			path: expectedLocation.path,
			range: {
				startLine: expectedRange.startLine,
				startColumn: expectedRange.startColumn,
				endLine: expectedRange.endLine,
				endColumn: expectedRange.endColumn,
			},
		},
		subject: { head: String(subject.head), tree: String(subject.tree) },
		selectedTestTitle: record.selectedTestTitle,
		providerId: record.providerId,
		approvedTestModuleSha256: record.approvedTestModuleSha256,
		approvedRequiredModules: modules,
	}
}

function observedMatchesOracle(observed: Record<string, unknown> | undefined): boolean {
	if (observed === undefined) return false
	if (observed.status !== "ok" || observed.operation !== "definition") return false
	const locations = observed.locations
	if (!Array.isArray(locations) || locations.length !== 1) return false
	const location = recordOrUndefined(locations[0])
	if (location === undefined) return false
	if (location.path !== LQA01C1_EXPECTED_LOCATION.path) return false
	return sameRange(location.range, LQA01C1_EXPECTED_LOCATION.range)
}

/**
 * The reviewer's expectation must itself agree with the frozen scenario facts.
 * An expectation that relaxes the frozen oracle, scenario identity or request
 * cannot be used to bind anything.
 */
function expectationFrozenMismatches(expectation: Lqa01c2ReviewedExpectation): string[] {
	const reasons: string[] = []
	if (
		expectation.scenarioId !== LQA01C1_SCENARIO_ID ||
		expectation.scenarioVersion !== LQA01C1_SCENARIO_VERSION ||
		expectation.fixtureFilename !== LQA01C1_FIXTURE_FILENAME ||
		expectation.fixtureSha256 !== LQA01C1_FIXTURE_SHA256
	) {
		reasons.push("expectation_scenario_mismatch")
	}
	if (
		expectation.request.operation !== LQA01C1_REQUEST.operation ||
		expectation.request.path !== LQA01C1_REQUEST.path ||
		expectation.request.line !== LQA01C1_REQUEST.line ||
		expectation.request.column !== LQA01C1_REQUEST.column
	) {
		reasons.push("expectation_request_mismatch")
	}
	if (
		expectation.expectedLocation.path !== LQA01C1_EXPECTED_LOCATION.path ||
		!sameRange(expectation.expectedLocation.range, LQA01C1_EXPECTED_LOCATION.range)
	) {
		reasons.push("expectation_oracle_mismatch")
	}
	if (expectation.providerId !== LQA01C1_PROVIDER_ID) reasons.push("expectation_provider_mismatch")
	return reasons
}

/**
 * Assess ONE witness evidence package against an independently reviewed
 * expectation. Local semantics only:
 *
 *   LOCAL_BINDING_AGREEMENT — every supplied record is complete and corresponds
 *                             to the reviewed expectation and to the runner
 *                             terminal evidence. Structural/binding agreement
 *                             ONLY: not a real-execution PASS, not a receipt.
 *   PREPARED                — package prepared, real test not executed
 *   FAIL                    — an executed test failure was observed
 *   ENVIRONMENT_UNAVAILABLE / TIMED_OUT / CANCELLED — runner-observed states
 *   INDETERMINATE           — a state that cannot be attributed
 *   UNQUALIFIED             — missing, inconsistent, unbound or unavailable
 *                             required correspondence
 */
export function assessLqa01c2WitnessEvidenceBinding(
	input: Lqa01c2BindingAssessmentInput,
): Lqa01c2BindingAssessment {
	const expectation = readExpectation(input.expectation)
	if (expectation === undefined) {
		return final("UNQUALIFIED", ["reviewed_expectation_missing_or_incomplete"])
	}
	const expectationReasons = expectationFrozenMismatches(expectation)
	if (expectationReasons.length > 0) return final("UNQUALIFIED", expectationReasons)

	const terminal = recordOrUndefined(input.runnerTerminal)
	if (terminal === undefined) return final("UNQUALIFIED", ["terminal_result_missing"])
	if (!nonEmptyString(terminal.outcome)) return final("UNQUALIFIED", ["terminal_outcome_missing"])

	const outcome = terminal.outcome
	if (outcome === "environment_unavailable") {
		return final("ENVIRONMENT_UNAVAILABLE", ["runner_environment_unavailable"])
	}
	if (outcome === "timed_out") return final("TIMED_OUT", ["runner_timed_out"])
	if (outcome === "cancelled") return final("CANCELLED", ["runner_cancelled"])
	if (outcome === "not_executed") return final("PREPARED", ["real_test_not_executed"])

	const observation = recordOrUndefined(input.observation)
	if (outcome === "failed") {
		if (observation !== undefined && recordOrUndefined(observation.observed) !== undefined) {
			return final("FAIL", ["executed_test_failed"])
		}
		return final("UNQUALIFIED", ["terminal_failed_without_observation"])
	}
	if (outcome !== "passed") return final("INDETERMINATE", ["terminal_outcome_unattributable"])

	if (observation === undefined) return final("UNQUALIFIED", ["observation_missing"])
	if (observation.schema !== LQA01C1_OBSERVATION_SCHEMA) return final("UNQUALIFIED", ["schema_mismatch"])

	const reasons: string[] = []
	collectBindingReasons(observation, expectation, reasons)
	collectArtifactAndTerminalReasons(observation, terminal, expectation, reasons)
	if (reasons.length > 0) return final("UNQUALIFIED", reasons)
	return final("LOCAL_BINDING_AGREEMENT", [])
}

/**
 * Collect every correspondence failure between the observed execution record,
 * the independently reviewed expectation and the runner terminal evidence.
 */
function collectBindingReasons(
	observation: Record<string, unknown>,
	expectation: Lqa01c2ReviewedExpectation,
	reasons: string[],
): void {
	const scenario = recordOrUndefined(observation.scenario)
	if (
		scenario === undefined ||
		scenario.id !== expectation.scenarioId ||
		scenario.version !== expectation.scenarioVersion ||
		scenario.fixtureFilename !== expectation.fixtureFilename ||
		scenario.fixtureSha256 !== expectation.fixtureSha256
	) {
		reasons.push("scenario_identity_mismatch")
	}

	const request = recordOrUndefined(observation.request)
	if (
		request === undefined ||
		Object.keys(request).length !== 4 ||
		request.operation !== expectation.request.operation ||
		request.path !== expectation.request.path ||
		request.line !== expectation.request.line ||
		request.column !== expectation.request.column
	) {
		reasons.push("request_mismatch")
	}

	const expected = recordOrUndefined(observation.expected)
	if (
		expected === undefined ||
		expected.path !== expectation.expectedLocation.path ||
		!sameRange(expected.range, expectation.expectedLocation.range)
	) {
		reasons.push("expected_oracle_mismatch")
	}

	const observed = recordOrUndefined(observation.observed)
	if (observed === undefined) {
		reasons.push("missing_real_result")
	} else if (!observedMatchesOracle(observed)) {
		if (observed.status !== "ok") reasons.push("observed_status_not_ok")
		if (observed.operation !== "definition") reasons.push("observed_operation_mismatch")
		if (observed.status === "ok" && observed.operation === "definition") reasons.push("observed_range_mismatch")
	} else if (observation.oracleMatch !== true) {
		reasons.push("oracle_match_not_true")
	}

	const environment = recordOrUndefined(observation.environment)
	if (environment === undefined || !nonEmptyString(environment.editorVersion)) {
		reasons.push("environment_identity_missing")
	}
	const provider = recordOrUndefined(environment?.provider)
	if (provider === undefined || provider.id !== expectation.providerId) {
		reasons.push("provider_identity_missing")
	}
}

/**
 * Artifact / subject / execution / runner-terminal correspondence. Observed
 * digests are compared for EQUALITY against the independently approved
 * identities — a well-formed digest that differs is a mismatch, not a pass.
 */
function collectArtifactAndTerminalReasons(
	observation: Record<string, unknown>,
	terminal: Record<string, unknown>,
	expectation: Lqa01c2ReviewedExpectation,
	reasons: string[],
): void {
	const artifacts = recordOrUndefined(observation.artifacts)
	const testModule = recordOrUndefined(artifacts?.testModule)
	if (testModule === undefined || !nonEmptyString(testModule.sha256) || !SHA256_HEX.test(testModule.sha256)) {
		reasons.push("test_artifact_identity_missing")
	} else if (testModule.sha256 !== expectation.approvedTestModuleSha256) {
		reasons.push("test_artifact_identity_mismatch")
	}

	const resolvedModules = artifacts?.loadedModules
	if (!Array.isArray(resolvedModules) || resolvedModules.length === 0) {
		reasons.push("resolved_module_identity_missing")
	} else {
		for (const approvedModule of expectation.approvedRequiredModules) {
			const observedModule = resolvedModules
				.map((entry) => recordOrUndefined(entry))
				.find((entry) => entry !== undefined && entry.specifier === approvedModule.specifier)
			if (observedModule === undefined) {
				reasons.push(`required_module_missing:${approvedModule.specifier}`)
			} else if (observedModule.sha256 !== approvedModule.sha256) {
				reasons.push(`required_module_identity_mismatch:${approvedModule.specifier}`)
			}
		}
	}

	const subject = recordOrUndefined(observation.subject)
	if (
		subject === undefined ||
		!GIT_OID_HEX.test(String(subject.head)) ||
		!GIT_OID_HEX.test(String(subject.tree)) ||
		subject.head !== expectation.subject.head ||
		subject.tree !== expectation.subject.tree
	) {
		reasons.push("subject_binding_mismatch")
	}

	const execution = recordOrUndefined(observation.execution)
	if (
		execution === undefined ||
		!nonEmptyString(execution.startedAt) ||
		!nonEmptyString(execution.finishedAt) ||
		typeof execution.durationMs !== "number"
	) {
		reasons.push("execution_identity_missing")
	}
	const rawExecutionRunId = execution?.runId
	const executionRunId =
		nonEmptyString(rawExecutionRunId) && rawExecutionRunId !== "UNSET" ? rawExecutionRunId : undefined
	if (executionRunId === undefined) reasons.push("execution_run_id_unavailable")

	if (terminal.outcome !== "passed") reasons.push("terminal_result_not_success")
	if (terminal.exitCode !== 0) reasons.push("terminal_exit_not_zero")
	if (terminal.testTitle !== expectation.selectedTestTitle) reasons.push("terminal_test_identity_mismatch")
	const rawTerminalRunId = terminal.runId
	const terminalRunId =
		nonEmptyString(rawTerminalRunId) && rawTerminalRunId !== "UNSET" ? rawTerminalRunId : undefined
	if (terminalRunId === undefined || executionRunId === undefined) {
		reasons.push("terminal_run_correlation_unavailable")
	} else if (terminalRunId !== executionRunId) {
		reasons.push("terminal_run_correlation_mismatch")
	}
}
