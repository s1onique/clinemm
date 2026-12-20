/**
 * ACT-CLINEMM-LQA-01-C1 controls, revised by ACT-CLINEMM-LQA-01-C2 (F3):
 * SYNTHETIC/STRUCTURAL controls for the test-only witness evidence binding
 * assessment (`src/test/lqa01c1/witness-evidence-assessment.ts`).
 *
 * Every record here is SYNTHETIC and INERT: no editor, provider, runner or real
 * observation was involved. These controls establish only that the local
 * assessment reports structural/binding agreement for a complete, mutually
 * corresponding package, and refuses that agreement for incomplete, mismatched,
 * unbound or non-success packages. They prove nothing about external issuer
 * authenticity, loaded artifact provenance, service recovery or real host
 * execution — no control here is a real execution PASS.
 */
import { describe, expect, it } from "bun:test"
import {
	LQA01C1_EXPECTED_LOCATION,
	LQA01C1_FIXTURE_FILENAME,
	LQA01C1_FIXTURE_SHA256,
	LQA01C1_OBSERVATION_SCHEMA,
	LQA01C1_PROVIDER_ID,
	LQA01C1_REQUEST,
	LQA01C1_SCENARIO_ID,
	LQA01C1_SCENARIO_VERSION,
	assessLqa01c2WitnessEvidenceBinding,
} from "../../test/lqa01c1/witness-evidence-assessment"

const SUBJECT = {
	head: "0123456789abcdef0123456789abcdef01234567",
	tree: "89abcdef0123456789abcdef0123456789abcdef",
}

const SELECTED_TEST_TITLE =
	"ACT-CLINEMM-LQA-01-C1 — real extension-host code_intelligence definition witness"
const RUN_ID = "LQA01C1-SYNTHETIC-RUN-0001"
const APPROVED_TEST_MODULE_SHA = "a".repeat(64)
const APPROVED_TOOL_SHA = "b".repeat(64)
const APPROVED_HOST_SHA = "c".repeat(64)

function sha(fill: string): string {
	return fill.repeat(64)
}

function syntheticExpectation(): Record<string, unknown> {
	return {
		scenarioId: LQA01C1_SCENARIO_ID,
		scenarioVersion: LQA01C1_SCENARIO_VERSION,
		fixtureFilename: LQA01C1_FIXTURE_FILENAME,
		fixtureSha256: LQA01C1_FIXTURE_SHA256,
		request: { ...LQA01C1_REQUEST },
		expectedLocation: {
			path: LQA01C1_EXPECTED_LOCATION.path,
			range: { ...LQA01C1_EXPECTED_LOCATION.range },
		},
		subject: { ...SUBJECT },
		selectedTestTitle: SELECTED_TEST_TITLE,
		providerId: LQA01C1_PROVIDER_ID,
		approvedTestModuleSha256: APPROVED_TEST_MODULE_SHA,
		approvedRequiredModules: [
			{ specifier: "@/sdk/code-intelligence-tool", sha256: APPROVED_TOOL_SHA },
			{ specifier: "@/sdk/code-intelligence-vscode-host", sha256: APPROVED_HOST_SHA },
		],
	}
}

function syntheticObservation(): Record<string, unknown> {
	return {
		schema: LQA01C1_OBSERVATION_SCHEMA,
		scenario: {
			id: LQA01C1_SCENARIO_ID,
			version: LQA01C1_SCENARIO_VERSION,
			fixtureFilename: LQA01C1_FIXTURE_FILENAME,
			fixtureSha256: LQA01C1_FIXTURE_SHA256,
			fixtureBytes: 221,
		},
		request: { ...LQA01C1_REQUEST },
		expected: {
			path: LQA01C1_EXPECTED_LOCATION.path,
			range: { ...LQA01C1_EXPECTED_LOCATION.range },
		},
		observed: {
			status: "ok",
			operation: "definition",
			documentVersion: 1,
			locations: [
				{
					path: LQA01C1_EXPECTED_LOCATION.path,
					range: { ...LQA01C1_EXPECTED_LOCATION.range },
				},
			],
			locationCount: 1,
		},
		oracleMatch: true,
		environment: {
			editorVersion: "1.000.0-synthetic",
			appName: "SYNTHETIC",
			appHost: "desktop",
			platform: "synthetic",
			arch: "synthetic",
			workspaceTrusted: true,
			provider: { id: LQA01C1_PROVIDER_ID, version: "0.0.0-synthetic", isActive: true },
		},
		artifacts: {
			testModule: {
				file: "SYNTHETIC/out/src/hosts/vscode/code-intelligence-extension-host-witness.test.js",
				bytes: 1,
				sha256: APPROVED_TEST_MODULE_SHA,
			},
			loadedModules: [
				{
					specifier: "@/sdk/code-intelligence-tool",
					file: "SYNTHETIC/out/src/sdk/code-intelligence-tool.js",
					bytes: 1,
					sha256: APPROVED_TOOL_SHA,
				},
				{
					specifier: "@/sdk/code-intelligence-vscode-host",
					file: "SYNTHETIC/out/src/sdk/code-intelligence-vscode-host.js",
					bytes: 1,
					sha256: APPROVED_HOST_SHA,
				},
			],
		},
		execution: {
			pid: 1,
			startedAt: "SYNTHETIC",
			finishedAt: "SYNTHETIC",
			durationMs: 1,
			runId: RUN_ID,
		},
		subject: { ...SUBJECT },
	}
}

function syntheticTerminal(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return { runId: RUN_ID, testTitle: SELECTED_TEST_TITLE, outcome: "passed", exitCode: 0, ...overrides }
}

function input(
	mutate: ((observation: Record<string, unknown>, expectation: Record<string, unknown>) => void) | undefined,
	terminalOverride?: Record<string, unknown>,
): Record<string, unknown> {
	const observation = syntheticObservation()
	const expectation = syntheticExpectation()
	mutate?.(observation, expectation)
	return {
		expectation,
		observation,
		runnerTerminal: syntheticTerminal(terminalOverride),
	}
}

describe("LQA01-C1-SC01 witness binding assessment — SYNTHETIC/STRUCTURAL controls", () => {
	it("reports LOCAL_BINDING_AGREEMENT for a complete corresponding package, never a real PASS", () => {
		const result = assessLqa01c2WitnessEvidenceBinding(input(undefined))
		expect(result.disposition).toBe("LOCAL_BINDING_AGREEMENT")
		expect(result.reasons).toEqual([])
		expect(result.disposition).not.toBe("PASS")
		expect(result.limitations).toContain("resolved_module_identity_not_loaded_artifact")
		expect(result.limitations).toContain("terminal_evidence_operator_supplied_no_host_receipt_channel")
		expect(result.limitations).toContain("local_binding_agreement_is_not_a_real_execution_pass")
		expect(result.claimCeiling).toContain("NOT a real-execution PASS")
	})

	it("classifies a prepared-but-not-executed package as PREPARED, never agreement", () => {
		const result = assessLqa01c2WitnessEvidenceBinding(
			input(
				(observation) => {
					delete observation.observed
					observation.oracleMatch = false
				},
				{ outcome: "not_executed" },
			),
		)
		expect(result.disposition).toBe("PREPARED")
		expect(result.disposition).not.toBe("LOCAL_BINDING_AGREEMENT")
	})

	it("refuses agreement when the real provider result is missing (successful exit is not enough)", () => {
		const result = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				delete observation.observed
			}),
		)
		expect(result.disposition).toBe("UNQUALIFIED")
		expect(result.reasons).toContain("missing_real_result")
	})

	it("refuses agreement when the returned range mismatches the independent oracle", () => {
		const result = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				const observed = observation.observed as { locations: { range: Record<string, unknown> }[] }
				observed.locations[0].range.startColumn = 18
			}),
		)
		expect(result.disposition).toBe("UNQUALIFIED")
		expect(result.reasons).toContain("observed_range_mismatch")
	})

	it("refuses agreement when the provider returned a non-ok status", () => {
		const result = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				const observed = observation.observed as Record<string, unknown>
				observed.status = "no_results_or_provider_unavailable"
				delete observed.locations
			}),
		)
		expect(result.disposition).toBe("UNQUALIFIED")
		expect(result.reasons).toContain("observed_status_not_ok")
	})

	it("refuses agreement when the reviewed request or oracle declaration disagrees", () => {
		const requestResult = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				observation.request = { ...LQA01C1_REQUEST, line: 6 }
			}),
		)
		expect(requestResult.disposition).toBe("UNQUALIFIED")
		expect(requestResult.reasons).toContain("request_mismatch")

		const expectedResult = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				observation.expected = {
					path: LQA01C1_FIXTURE_FILENAME,
					range: { startLine: 2, startColumn: 17, endLine: 3, endColumn: 2 },
				}
			}),
		)
		expect(expectedResult.disposition).toBe("UNQUALIFIED")
		expect(expectedResult.reasons).toContain("expected_oracle_mismatch")
	})

	it("classifies an executed failed terminal result as FAIL, but a failed terminal without an observation as UNQUALIFIED", () => {
		const failed = assessLqa01c2WitnessEvidenceBinding(input(undefined, { outcome: "failed", exitCode: 1 }))
		expect(failed.disposition).toBe("FAIL")

		const unattributable = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				delete observation.observed
			}, { outcome: "failed", exitCode: 1 }),
		)
		expect(unattributable.disposition).toBe("UNQUALIFIED")
		expect(unattributable.reasons).toContain("terminal_failed_without_observation")
	})

	it("refuses agreement for a non-success, non-zero-exit, missing or unknown terminal result", () => {
		const missing = assessLqa01c2WitnessEvidenceBinding({
			expectation: syntheticExpectation(),
			observation: syntheticObservation(),
		})
		expect(missing.disposition).toBe("UNQUALIFIED")
		expect(missing.reasons).toContain("terminal_result_missing")

		const nonZero = assessLqa01c2WitnessEvidenceBinding(input(undefined, { exitCode: 1 }))
		expect(nonZero.disposition).toBe("UNQUALIFIED")
		expect(nonZero.reasons).toContain("terminal_exit_not_zero")

		const unknown = assessLqa01c2WitnessEvidenceBinding(input(undefined, { outcome: "unknown" }))
		expect(unknown.disposition).toBe("INDETERMINATE")
		expect(unknown.reasons).toContain("terminal_outcome_unattributable")
	})

	it("propagates the corresponding runner states", () => {
		expect(assessLqa01c2WitnessEvidenceBinding(input(undefined, { outcome: "timed_out" })).disposition).toBe(
			"TIMED_OUT",
		)
		expect(assessLqa01c2WitnessEvidenceBinding(input(undefined, { outcome: "cancelled" })).disposition).toBe(
			"CANCELLED",
		)
		expect(
			assessLqa01c2WitnessEvidenceBinding(input(undefined, { outcome: "environment_unavailable" })).disposition,
		).toBe("ENVIRONMENT_UNAVAILABLE")
	})

	it("refuses agreement when subject, provider, scenario or required module identities are missing or mismatched", () => {
		const wrongSubject = assessLqa01c2WitnessEvidenceBinding(
			input(undefined, { runId: RUN_ID }),
			)
		expect(wrongSubject.disposition).toBe("LOCAL_BINDING_AGREEMENT")

		const subjectMismatch = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				observation.subject = { head: "f".repeat(40), tree: SUBJECT.tree }
			}),
		)
		expect(subjectMismatch.disposition).toBe("UNQUALIFIED")
		expect(subjectMismatch.reasons).toContain("subject_binding_mismatch")

		const noProvider = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				const environment = observation.environment as Record<string, unknown>
				delete environment.provider
			}),
		)
		expect(noProvider.disposition).toBe("UNQUALIFIED")
		expect(noProvider.reasons).toContain("provider_identity_missing")

		const wrongScenario = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				const scenario = observation.scenario as Record<string, unknown>
				scenario.fixtureSha256 = "0".repeat(64)
			}),
		)
		expect(wrongScenario.disposition).toBe("UNQUALIFIED")
		expect(wrongScenario.reasons).toContain("scenario_identity_mismatch")

		const noModules = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				const artifacts = observation.artifacts as Record<string, unknown>
				artifacts.loadedModules = []
			}),
		)
		expect(noModules.disposition).toBe("UNQUALIFIED")
		expect(noModules.reasons).toContain("resolved_module_identity_missing")
	})

	it("refuses agreement for a record with the wrong schema or no observation at all", () => {
		expect(assessLqa01c2WitnessEvidenceBinding(input(undefined)).disposition).toBe("LOCAL_BINDING_AGREEMENT")
		const wrongSchema = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				observation.schema = "lqa01c1.something-else.v9"
			}),
		)
		expect(wrongSchema.disposition).toBe("UNQUALIFIED")
		expect(wrongSchema.reasons).toContain("schema_mismatch")

		const noObservation = assessLqa01c2WitnessEvidenceBinding({ expectation: syntheticExpectation(), runnerTerminal: syntheticTerminal() })
		expect(noObservation.disposition).toBe("UNQUALIFIED")
		expect(noObservation.reasons).toContain("observation_missing")
	})

	it("C2: refuses agreement when a well-formed digest differs from the independently approved identity", () => {
		const testModuleMismatch = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				const artifacts = observation.artifacts as Record<string, unknown>
				const testModule = artifacts.testModule as Record<string, unknown>
				testModule.sha256 = sha("d")
			}),
		)
		expect(testModuleMismatch.disposition).toBe("UNQUALIFIED")
		expect(testModuleMismatch.reasons).toContain("test_artifact_identity_mismatch")

		const moduleMismatch = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				const artifacts = observation.artifacts as Record<string, unknown>
				const modules = artifacts.loadedModules as { sha256: string }[]
				modules[0].sha256 = sha("e")
			}),
		)
		expect(moduleMismatch.disposition).toBe("UNQUALIFIED")
		expect(moduleMismatch.reasons).toContain("required_module_identity_mismatch:@/sdk/code-intelligence-tool")

		const moduleMissing = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				const artifacts = observation.artifacts as Record<string, unknown>
				const modules = artifacts.loadedModules as unknown[]
				artifacts.loadedModules = modules.slice(0, 1)
			}),
		)
		expect(moduleMissing.disposition).toBe("UNQUALIFIED")
		expect(moduleMissing.reasons).toContain("required_module_missing:@/sdk/code-intelligence-vscode-host")

		const missingTestModule = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				const artifacts = observation.artifacts as Record<string, unknown>
				delete artifacts.testModule
			}),
		)
		expect(missingTestModule.disposition).toBe("UNQUALIFIED")
		expect(missingTestModule.reasons).toContain("test_artifact_identity_missing")
	})

	it("C2: refuses agreement when the runner terminal result is not correlated to the same execution", () => {
		const runMismatch = assessLqa01c2WitnessEvidenceBinding(input(undefined, { runId: "LQA01C1-OTHER-RUN" }))
		expect(runMismatch.disposition).toBe("UNQUALIFIED")
		expect(runMismatch.reasons).toContain("terminal_run_correlation_mismatch")

		const unsetRun = assessLqa01c2WitnessEvidenceBinding(input(undefined, { runId: "UNSET" }))
		expect(unsetRun.disposition).toBe("UNQUALIFIED")
		expect(unsetRun.reasons).toContain("terminal_run_correlation_unavailable")

		const executionRunUnset = assessLqa01c2WitnessEvidenceBinding(
			input((observation) => {
				const execution = observation.execution as Record<string, unknown>
				execution.runId = "UNSET"
			}),
		)
		expect(executionRunUnset.disposition).toBe("UNQUALIFIED")
		expect(executionRunUnset.reasons).toContain("execution_run_id_unavailable")

		const otherTest = assessLqa01c2WitnessEvidenceBinding(
			input(undefined, { testTitle: "some other unrelated mocha test" }),
		)
		expect(otherTest.disposition).toBe("UNQUALIFIED")
		expect(otherTest.reasons).toContain("terminal_test_identity_mismatch")
	})

	it("C2: refuses a missing or relaxed reviewed expectation", () => {
		const missing = assessLqa01c2WitnessEvidenceBinding({
			observation: syntheticObservation(),
			runnerTerminal: syntheticTerminal(),
		})
		expect(missing.disposition).toBe("UNQUALIFIED")
		expect(missing.reasons).toContain("reviewed_expectation_missing_or_incomplete")

		const relaxed = input((_observation, expectation) => {
			expectation.expectedLocation = {
				path: LQA01C1_FIXTURE_FILENAME,
				range: { startLine: 1, startColumn: 1, endLine: 1, endColumn: 2 },
			}
		})
		const relaxedResult = assessLqa01c2WitnessEvidenceBinding(relaxed)
		expect(relaxedResult.disposition).toBe("UNQUALIFIED")
		expect(relaxedResult.reasons).toContain("expectation_oracle_mismatch")

		const wrongProvider = input((_observation, expectation) => {
			expectation.providerId = "some.other.provider"
		})
		const wrongProviderResult = assessLqa01c2WitnessEvidenceBinding(wrongProvider)
		expect(wrongProviderResult.disposition).toBe("UNQUALIFIED")
		expect(wrongProviderResult.reasons).toContain("expectation_provider_mismatch")
	})
})
