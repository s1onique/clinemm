/**
 * ACT-CLINEMM-LQA-01-C1 — W2 SYNTHETIC controls for the test-only witness
 * evidence assessment (`src/test/lqa01c1/witness-evidence-assessment.ts`).
 *
 * Every record here is SYNTHETIC and INERT: no editor, provider, runner or real
 * observation was involved. These controls establish only that the local
 * assessment classifies a complete matching record as `PASS` and refuses
 * `PASS` for incomplete, mismatched, missing-result or non-success records.
 * They do NOT satisfy the real-provider witness (EW03/EW04).
 */
import { describe, expect, it } from "bun:test"
import {
	LQA01C1_EXPECTED_LOCATION,
	LQA01C1_FIXTURE_FILENAME,
	LQA01C1_FIXTURE_SHA256,
	LQA01C1_OBSERVATION_SCHEMA,
	LQA01C1_REQUEST,
	LQA01C1_SCENARIO_ID,
	LQA01C1_SCENARIO_VERSION,
	assessLqa01c1WitnessEvidence,
} from "../../test/lqa01c1/witness-evidence-assessment"

const SUBJECT = {
	head: "0123456789abcdef0123456789abcdef01234567",
	tree: "89abcdef0123456789abcdef0123456789abcdef",
}

function sha(fill: string): string {
	return fill.repeat(64)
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
			provider: { id: "vscode.typescript-language-features", version: "0.0.0-synthetic", isActive: true },
		},
		artifacts: {
			testModule: { file: "SYNTHETIC/out/src/hosts/vscode/witness.test.js", bytes: 1, sha256: sha("a") },
			loadedModules: [
				{
					specifier: "@/sdk/code-intelligence-tool",
					file: "SYNTHETIC/out/src/sdk/code-intelligence-tool.js",
					bytes: 1,
					sha256: sha("b"),
				},
			],
		},
		execution: {
			pid: 1,
			startedAt: "SYNTHETIC",
			finishedAt: "SYNTHETIC",
			durationMs: 1,
			runId: "SYNTHETIC",
		},
		subject: { ...SUBJECT },
	}
}

function fullRecord(terminal: Record<string, unknown> = { outcome: "passed", exitCode: 0 }): Record<string, unknown> {
	return { ...syntheticObservation(), terminal }
}

function withMutation(mutate: (record: Record<string, unknown>) => void, terminal?: Record<string, unknown>): Record<string, unknown> {
	const record = fullRecord(terminal)
	mutate(record)
	return record
}

const BINDING = { head: SUBJECT.head, tree: SUBJECT.tree }

describe("LQA01-C1-SC01 witness evidence assessment — SYNTHETIC controls", () => {
	it("accepts a complete matching synthetic record (PASS control)", () => {
		const result = assessLqa01c1WitnessEvidence(fullRecord(), BINDING)
		expect(result.classification).toBe("PASS")
		expect(result.reasons).toEqual([])
	})

	it("classifies a prepared-but-not-executed record as PREPARED, never PASS", () => {
		const result = assessLqa01c1WitnessEvidence(
			withMutation((record) => {
				delete record.observed
				record.oracleMatch = false
			}, { outcome: "not_executed" }),
			BINDING,
		)
		expect(result.classification).toBe("PREPARED")
		expect(result.classification).not.toBe("PASS")
	})

	it("refuses PASS when the real provider result is missing (successful exit is not enough)", () => {
		const result = assessLqa01c1WitnessEvidence(
			withMutation((record) => {
				delete record.observed
			}),
			BINDING,
		)
		expect(result.classification).toBe("UNQUALIFIED")
		expect(result.reasons).toContain("missing_real_result")
	})

	it("refuses PASS when the returned range mismatches the independent oracle", () => {
		const result = assessLqa01c1WitnessEvidence(
			withMutation((record) => {
				const observed = record.observed as { locations: { range: Record<string, unknown> }[] }
				observed.locations[0].range.startColumn = 18
			}),
			BINDING,
		)
		expect(result.classification).toBe("UNQUALIFIED")
		expect(result.reasons).toContain("observed_range_mismatch")
	})

	it("refuses PASS when the provider returned a non-ok status", () => {
		const result = assessLqa01c1WitnessEvidence(
			withMutation((record) => {
				const observed = record.observed as Record<string, unknown>
				observed.status = "no_results_or_provider_unavailable"
				delete observed.locations
			}),
			BINDING,
		)
		expect(result.classification).toBe("UNQUALIFIED")
		expect(result.reasons).toContain("observed_status_not_ok")
	})


	it("refuses PASS when the frozen request or oracle declaration disagrees", () => {
		const requestResult = assessLqa01c1WitnessEvidence(
			withMutation((record) => {
				record.request = { ...LQA01C1_REQUEST, line: 6 }
			}),
			BINDING,
		)
		expect(requestResult.classification).toBe("UNQUALIFIED")
		expect(requestResult.reasons).toContain("request_mismatch")

		const expectedResult = assessLqa01c1WitnessEvidence(
			withMutation((record) => {
				record.expected = {
					path: LQA01C1_FIXTURE_FILENAME,
					range: { startLine: 2, startColumn: 17, endLine: 3, endColumn: 2 },
				}
			}),
			BINDING,
		)
		expect(expectedResult.classification).toBe("UNQUALIFIED")
		expect(expectedResult.reasons).toContain("expected_oracle_mismatch")
	})

	it("classifies an executed failed terminal result as FAIL, but a failed terminal without an observation as UNQUALIFIED", () => {
		const failed = assessLqa01c1WitnessEvidence(fullRecord({ outcome: "failed", exitCode: 1 }), BINDING)
		expect(failed.classification).toBe("FAIL")

		const unattributable = assessLqa01c1WitnessEvidence(
			withMutation((record) => {
				delete record.observed
			}, { outcome: "failed", exitCode: 1 }),
			BINDING,
		)
		expect(unattributable.classification).toBe("UNQUALIFIED")
		expect(unattributable.reasons).toContain("terminal_failed_without_observation")
	})

	it("refuses PASS for a non-success or missing terminal result", () => {
		const missing = assessLqa01c1WitnessEvidence(syntheticObservation(), BINDING)
		expect(missing.classification).toBe("UNQUALIFIED")
		expect(missing.reasons).toContain("terminal_result_missing")

		const nonZero = assessLqa01c1WitnessEvidence(fullRecord({ outcome: "passed", exitCode: 1 }), BINDING)
		expect(nonZero.classification).toBe("UNQUALIFIED")
		expect(nonZero.reasons).toContain("terminal_exit_not_zero")

		const unknown = assessLqa01c1WitnessEvidence(fullRecord({ outcome: "unknown" }), BINDING)
		expect(unknown.classification).toBe("UNQUALIFIED")
		expect(unknown.reasons).toContain("terminal_result_not_success")
	})

	it("propagates the corresponding runner states", () => {
		expect(assessLqa01c1WitnessEvidence(fullRecord({ outcome: "timed_out" }), BINDING).classification).toBe("TIMED_OUT")
		expect(assessLqa01c1WitnessEvidence(fullRecord({ outcome: "cancelled" }), BINDING).classification).toBe("CANCELLED")
		expect(assessLqa01c1WitnessEvidence(fullRecord({ outcome: "environment_unavailable" }), BINDING).classification).toBe(
			"ENVIRONMENT_UNAVAILABLE",
		)
	})

	it("refuses PASS when binding, provider identity, artifact digests or scenario identity are missing or mismatched", () => {
		const unbound = assessLqa01c1WitnessEvidence(fullRecord(), {})
		expect(unbound.classification).toBe("UNQUALIFIED")
		expect(unbound.reasons).toContain("subject_binding_unavailable")

		const wrongSubject = assessLqa01c1WitnessEvidence(fullRecord(), {
			head: "f".repeat(40),
			tree: SUBJECT.tree,
		})
		expect(wrongSubject.classification).toBe("UNQUALIFIED")
		expect(wrongSubject.reasons).toContain("subject_binding_mismatch")

		const noProvider = assessLqa01c1WitnessEvidence(
			withMutation((record) => {
				const environment = record.environment as Record<string, unknown>
				delete environment.provider
			}),
			BINDING,
		)
		expect(noProvider.classification).toBe("UNQUALIFIED")
		expect(noProvider.reasons).toContain("provider_identity_missing")

		const noArtifacts = assessLqa01c1WitnessEvidence(
			withMutation((record) => {
				const artifacts = record.artifacts as Record<string, unknown>
				artifacts.loadedModules = []
			}),
			BINDING,
		)
		expect(noArtifacts.classification).toBe("UNQUALIFIED")
		expect(noArtifacts.reasons).toContain("loaded_artifact_identity_missing")

		const wrongScenario = assessLqa01c1WitnessEvidence(
			withMutation((record) => {
				const scenario = record.scenario as Record<string, unknown>
				scenario.fixtureSha256 = "0".repeat(64)
			}),
			BINDING,
		)
		expect(wrongScenario.classification).toBe("UNQUALIFIED")
		expect(wrongScenario.reasons).toContain("scenario_identity_mismatch")
	})

	it("refuses PASS for a record with the wrong schema or no record at all", () => {
		expect(assessLqa01c1WitnessEvidence(null, BINDING).classification).toBe("UNQUALIFIED")
		expect(assessLqa01c1WitnessEvidence("not-a-record", BINDING).classification).toBe("UNQUALIFIED")
		const wrongSchema = assessLqa01c1WitnessEvidence(
			withMutation((record) => {
				record.schema = "lqa01c1.something-else.v9"
			}),
			BINDING,
		)
		expect(wrongSchema.classification).toBe("UNQUALIFIED")
		expect(wrongSchema.reasons).toContain("schema_mismatch")
	})
})

