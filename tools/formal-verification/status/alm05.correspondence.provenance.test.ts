// ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
//
// W1/R1 — PROVENANCE GUARD CONTROLS (foreign oracle row + stale observation
// re-binding).
//
// Every control here runs on the ACTUAL ingestion -> validator path: the real
// collectors consume real-shaped artifacts (the committed oracle stdout, an
// emitted observation artifact) and the real independent validator decides. No
// duplicate implementation and no direct hand-stamped validator rows.
import { describe, expect, it } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	ALM05_D_ALLOWED_NON_ROW_LINES,
	collectAlm05DCorrespondence,
	collectAlm05ECorrespondence,
	collectAlm05ObservedRows,
	parseAlm05ObservationArtifact,
	parseAlm05OracleExitEvidence,
	type Alm05CorrespondenceObservation,
} from "../verification/alm05.correspondence.collectors.ts"
import { buildAlm05ExpectedIndex, validateAlm05Correspondence } from "./alm05.correspondence.validator.ts"
import {
	bindAlm05ObservationContext,
	clearAlm05ObservationContext,
	emitAlm05Observation,
	readAlm05ObservationContext,
} from "../../../apps/vscode/src/sdk/__tests__/alm05.observations.emitter.ts"

const SOURCE_DIGEST = "a".repeat(64)
const OTHER_DIGEST = "b".repeat(64)
const RUN_ID = "c9-provenance-run-1"
const OTHER_RUN_ID = "c9-provenance-run-other"
const WITNESS_ID = "alm05.provenance.control"

const C8_ORACLE_STDOUT =
	".factory/evidence/ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01/w5/oracle-rows-py.txt"
const ELM_DOMAIN = "apps/vscode/elm/learn-decision-authority/src/Domain.elm"
const TS_TOOLS = "sdk/packages/shared/src/llms/tools.ts"

function readRepo(path: string): string {
	return readFileSync(`${process.cwd()}/${path}`, "utf8")
}

function provenance(overrides: Partial<{ sourceDigest: string; runId: string; witnessId: string; occurrence: string }> = {}) {
	return {
		sourceDigest: SOURCE_DIGEST,
		runId: RUN_ID,
		witnessId: WITNESS_ID,
		occurrence: "",
		...overrides,
	}
}

/** SYNTHETIC contract-shaped bound observations (not evidence). */
function boundObservations(): Alm05CorrespondenceObservation[] {
	return buildAlm05ExpectedIndex()
		.filter((cell) => cell.arm === "R" || cell.arm === "T")
		.map((cell) => ({
			arm: cell.arm as "R" | "T",
			key: cell.key,
			facts: cell.facts,
			provenance: provenance({ occurrence: `${cell.arm}:${cell.key}` }),
		}))
}

/** The ACTUAL ingestion -> collector -> validator join (reason aggregation as the run does it). */
function joinActual(dStdout: string, observations: readonly Alm05CorrespondenceObservation[], runId = RUN_ID) {
	const d = collectAlm05DCorrespondence({
		oracleStdout: dStdout,
		exitCode: 0,
		sourceDigest: SOURCE_DIGEST,
	})
	const e = collectAlm05ECorrespondence({
		elmSource: readRepo(ELM_DOMAIN),
		tsPolicySource: readRepo(TS_TOOLS),
		sourceDigest: SOURCE_DIGEST,
	})
	const rt = collectAlm05ObservedRows({
		observations,
		expected: { sourceDigest: SOURCE_DIGEST, runId },
	})
	const verdict = validateAlm05Correspondence({
		rows: [...d.rows, ...e.rows, ...rt.rows],
		sourceDigest: SOURCE_DIGEST,
	})
	const reasons = [...d.reasons, ...e.reasons, ...rt.reasons, ...verdict.reasons]
	return {
		d,
		e,
		rt,
		verdict,
		reasons,
		accepted: verdict.accepted && reasons.length === 0,
	}
}

describe("ALM-05 C9 W1/R1 — D-arm strict protocol discrimination", () => {
	it("POSITIVE: the ACTUAL committed oracle stdout still collects 13 D rows with zero reasons", () => {
		const result = collectAlm05DCorrespondence({
			oracleStdout: readRepo(C8_ORACLE_STDOUT),
			exitCode: 0,
			sourceDigest: SOURCE_DIGEST,
		})
		expect(result.reasons).toEqual([])
		expect(result.rows.length).toBe(13)
	})

	it("the documented Dafny non-row diagnostic is admitted, and only through the allow-list", () => {
		const stdout = readRepo(C8_ORACLE_STDOUT)
		const nonRowLines = stdout.split(/\r?\n/).filter((line) => line.trim().length > 0 && !line.includes("\t"))
		expect(nonRowLines.length).toBeGreaterThan(0)
		for (const line of nonRowLines) {
			expect(ALM05_D_ALLOWED_NON_ROW_LINES.some((pattern) => pattern.test(line))).toBe(true)
		}
	})

	it("P0-01 RED->GREEN: an appended FOREIGN oracle row is refused for its intended cause", () => {
		const stdout = readRepo(C8_ORACLE_STDOUT)
		const result = collectAlm05DCorrespondence({
			oracleStdout: `${stdout}\nQ99_foreign_subkey\tUNKNOWN\n`,
			exitCode: 0,
			sourceDigest: SOURCE_DIGEST,
		})
		expect(result.reasons).toContain("oracle_foreign_row:Q99_foreign_subkey")
		// the denominator is preserved, never silently shrunk
		expect(result.rows.length).toBe(13)
	})

	it("P0-01 on the joined path: foreign D row makes the joined verdict refuse", () => {
		const stdout = readRepo(C8_ORACLE_STDOUT)
		const baseline = joinActual(stdout, boundObservations())
		// C9/R2: the clean baseline carries NO comparison defect — only the
		// declared capture-insufficient cells remain (they are never a PASS).
		expect(baseline.reasons.every((reason) => reason.startsWith("capture_insufficient_relation:"))).toBe(true)
		expect(baseline.accepted).toBe(false)

		const foreign = joinActual(`${stdout}\nQ99_foreign_subkey\tUNKNOWN\n`, boundObservations())
		expect(foreign.d.reasons).toContain("oracle_foreign_row:Q99_foreign_subkey")
		expect(foreign.reasons).toContain("oracle_foreign_row:Q99_foreign_subkey")
		expect(foreign.accepted).toBe(false)
	})

	it("row-shaped incomplete line for a KNOWN subkey is a malformed row", () => {
		const stdout = readRepo(C8_ORACLE_STDOUT)
		const q01Row = stdout.split(/\r?\n/).find((line) => line.startsWith("Q01_host_pre_dispatch_refusal"))!
		const replaced = stdout.replace(q01Row, "Q01_host_pre_dispatch_refusal\tPOLICY_REFUSED")
		const result = collectAlm05DCorrespondence({
			oracleStdout: replaced,
			exitCode: 0,
			sourceDigest: SOURCE_DIGEST,
		})
		expect(result.reasons).toContain("oracle_malformed_row:Q01_host_pre_dispatch_refusal")
		expect(result.reasons).toContain("oracle_missing_subkey:Q01_host_pre_dispatch_refusal")
	})

	it("bare known subkey name with no columns is malformed, not skipped", () => {
		const stdout = readRepo(C8_ORACLE_STDOUT)
		const result = collectAlm05DCorrespondence({
			oracleStdout: `${stdout}\nQ06_unknown_dispatch\n`,
			exitCode: 0,
			sourceDigest: SOURCE_DIGEST,
		})
		expect(result.reasons).toContain("oracle_malformed_row:Q06_unknown_dispatch")
	})

	it("an unrecognized non-row line is refused, never silently ignored", () => {
		const stdout = readRepo(C8_ORACLE_STDOUT)
		const result = collectAlm05DCorrespondence({
			oracleStdout: `${stdout}\nsome unexpected diagnostic text\n`,
			exitCode: 0,
			sourceDigest: SOURCE_DIGEST,
		})
		expect(result.reasons.some((reason) => reason.startsWith("oracle_unrecognized_line:"))).toBe(true)
	})

	it("an empty/padded field inside an otherwise well-formed row is malformed", () => {
		const stdout = readRepo(C8_ORACLE_STDOUT)
		const padded = stdout.replace("POLICY_REFUSED\tadmitted", "POLICY_REFUSED \tadmitted")
		const result = collectAlm05DCorrespondence({
			oracleStdout: padded,
			exitCode: 0,
			sourceDigest: SOURCE_DIGEST,
		})
		expect(result.reasons).toContain("oracle_malformed_row:Q01_host_pre_dispatch_refusal")
	})

	it("duplicate subkey is still refused", () => {
		const stdout = readRepo(C8_ORACLE_STDOUT)
		const q01 = stdout.split(/\r?\n/).find((line) => line.startsWith("Q01_host_pre_dispatch_refusal"))!
		const result = collectAlm05DCorrespondence({
			oracleStdout: `${stdout}\n${q01}\n`,
			exitCode: 0,
			sourceDigest: SOURCE_DIGEST,
		})
		expect(result.reasons).toContain("oracle_duplicate_subkey:Q01_host_pre_dispatch_refusal")
	})

	it("missing subkey is still refused", () => {
		const stdout = readRepo(C8_ORACLE_STDOUT)
		const result = collectAlm05DCorrespondence({
			oracleStdout: stdout
				.split(/\r?\n/)
				.filter((line) => !line.startsWith("Q05_unknown_reason"))
				.join("\n"),
			exitCode: 0,
			sourceDigest: SOURCE_DIGEST,
		})
		expect(result.reasons).toContain("oracle_missing_subkey:Q05_unknown_reason")
	})

	it("exit evidence is parsed strictly: trailing garbage / empty / negative are refused", () => {
		expect(parseAlm05OracleExitEvidence("0")).toEqual({ exitCode: 0 })
		expect(parseAlm05OracleExitEvidence("3\n")).toEqual({ exitCode: 3 })
		expect(parseAlm05OracleExitEvidence("0abc").reason).toBe('oracle_exit_malformed:"0abc"')
		expect(parseAlm05OracleExitEvidence("").reason).toBe('oracle_exit_malformed:""')
		expect(parseAlm05OracleExitEvidence("-1").reason).toBe('oracle_exit_malformed:"-1"')
		expect(parseAlm05OracleExitEvidence(" 0 ").exitCode).toBe(0)

		const stdout = readRepo(C8_ORACLE_STDOUT)
		const nonInteger = collectAlm05DCorrespondence({
			oracleStdout: stdout,
			exitCode: Number.NaN,
			sourceDigest: SOURCE_DIGEST,
		})
		expect(nonInteger.reasons.some((reason) => reason.startsWith("oracle_exit_malformed:"))).toBe(true)
	})
})

describe("ALM-05 C9 W1/R1 — R/T producer provenance is verified, never re-bound", () => {
	it("POSITIVE: bound observations produce 22 R/T rows and a clean joined verdict", () => {
		const joined = joinActual(readRepo(C8_ORACLE_STDOUT), boundObservations())
		expect(joined.rt.reasons).toEqual([])
		expect(joined.rt.rows.length).toBe(22)
		// C9/R2: 36 CELLS are declared, 29 carry an established comparable
		// relation. A clean join proves no comparison defect; it cannot be
		// accepted while a required discriminating witness is missing.
		expect(joined.verdict.reasons.every((reason) => reason.startsWith("capture_insufficient_relation:"))).toBe(true)
		expect(joined.verdict.accepted).toBe(false)
		expect(joined.verdict.cellCount).toBe(36)
		// C11/W2e (c11-r-q14): R:Q14 reclassified capture_insufficient ->
		// structural_applicability (no exact runtime transport for the
		// abstraction: the closed disposition union has no "unknown" member).
		expect(joined.verdict.comparableCount).toBe(33)
		expect(joined.verdict.relations.captureInsufficient.length).toBe(3)
	})

	it("P0-02 RED->GREEN: an observation bearing producer digest B is REFUSED, not re-bound to A", () => {
		const stale = boundObservations().map((obs) => ({
			...obs,
			provenance: { ...obs.provenance!, sourceDigest: OTHER_DIGEST },
		}))
		const result = collectAlm05ObservedRows({
			observations: stale,
			expected: { sourceDigest: SOURCE_DIGEST, runId: RUN_ID },
		})
		expect(result.rows).toEqual([])
		expect(result.reasons.length).toBe(22)
		expect(result.reasons[0]).toBe(`observation_stale_provenance:R:Q01:${OTHER_DIGEST}`)

		const joined = joinActual(readRepo(C8_ORACLE_STDOUT), stale)
		expect(joined.accepted).toBe(false)
		expect(joined.reasons.some((reason) => reason.startsWith("observation_stale_provenance:"))).toBe(true)
	})

	it("a single stale observation among fresh ones is refused on its own", () => {
		const observations = boundObservations()
		const stale = observations.map((obs) =>
			obs.key === "Q08" && obs.arm === "R"
				? { ...obs, provenance: { ...obs.provenance!, sourceDigest: OTHER_DIGEST } }
				: obs,
		)
		const result = collectAlm05ObservedRows({
			observations: stale,
			expected: { sourceDigest: SOURCE_DIGEST, runId: RUN_ID },
		})
		expect(result.reasons).toEqual([`observation_stale_provenance:R:Q08:${OTHER_DIGEST}`])
		expect(result.rows.some((row) => row.key === "Q08" && row.arm === "R")).toBe(false)
		expect(result.rows.length).toBe(21)
	})

	it("missing provenance is refused (the emitter never invents it)", () => {
		const observations = boundObservations().map((obs) => ({ arm: obs.arm, key: obs.key, facts: obs.facts }))
		const result = collectAlm05ObservedRows({
			observations,
			expected: { sourceDigest: SOURCE_DIGEST, runId: RUN_ID },
		})
		expect(result.rows).toEqual([])
		expect(result.reasons[0]).toBe("observation_missing_provenance:R:Q01")
	})

	it("wrong run identity is refused even with the correct source digest", () => {
		const observations = boundObservations().map((obs) => ({
			...obs,
			provenance: { ...obs.provenance!, runId: OTHER_RUN_ID },
		}))
		const result = collectAlm05ObservedRows({
			observations,
			expected: { sourceDigest: SOURCE_DIGEST, runId: RUN_ID },
		})
		expect(result.rows).toEqual([])
		expect(result.reasons[0]).toBe(`observation_wrong_run:R:Q01:${OTHER_RUN_ID}`)
	})

	it("a run identity mismatch refuses the whole produced set", () => {
		const joined = joinActual(readRepo(C8_ORACLE_STDOUT), boundObservations(), OTHER_RUN_ID)
		expect(joined.accepted).toBe(false)
		expect(joined.reasons.some((reason) => reason.startsWith("observation_wrong_run:"))).toBe(true)
	})

	it("missing witness identity and missing occurrence identity are refused", () => {
		const noWitness = boundObservations().map((obs) => ({
			...obs,
			provenance: { ...obs.provenance!, witnessId: "" },
		}))
		expect(
			collectAlm05ObservedRows({
				observations: noWitness,
				expected: { sourceDigest: SOURCE_DIGEST, runId: RUN_ID },
			}).reasons[0],
		).toBe("observation_missing_witness:R:Q01")

		const noOccurrence = boundObservations().map((obs) => ({
			...obs,
			provenance: { ...obs.provenance!, occurrence: "" },
		}))
		expect(
			collectAlm05ObservedRows({
				observations: noOccurrence,
				expected: { sourceDigest: SOURCE_DIGEST, runId: RUN_ID },
			}).reasons[0],
		).toBe("observation_missing_occurrence:R:Q01")
	})

	it("a malformed producer digest is refused", () => {
		const malformed = boundObservations().map((obs) => ({
			...obs,
			provenance: { ...obs.provenance!, sourceDigest: "not-a-digest" },
		}))
		const result = collectAlm05ObservedRows({
			observations: malformed,
			expected: { sourceDigest: SOURCE_DIGEST, runId: RUN_ID },
		})
		expect(result.rows).toEqual([])
		expect(result.reasons[0]).toBe("observation_malformed_provenance:R:Q01")
	})

	it("a duplicate observation cell is refused", () => {
		const observations = boundObservations()
		const first = observations.find((obs) => obs.arm === "R" && obs.key === "Q01")!
		const result = collectAlm05ObservedRows({
			observations: [...observations, { ...first }],
			expected: { sourceDigest: SOURCE_DIGEST, runId: RUN_ID },
		})
		expect(result.reasons).toContain("duplicate_observation:R:Q01")
	})
})

describe("ALM-05 C9 W1/R1 — emitter provenance binding and artifact ingestion", () => {
	it("the emitter is inert with the variable unset", () => {
		const dir = mkdtempSync(join(tmpdir(), "alm05-c9-emitter-"))
		try {
			clearAlm05ObservationContext()
			const out = join(dir, "unused.jsonl")
			process.env.ALM05_OBSERVATIONS_OUT = ""
			bindAlm05ObservationContext({ sourceDigest: SOURCE_DIGEST, runId: RUN_ID, witnessId: WITNESS_ID })
			emitAlm05Observation({ arm: "R", key: "Q01", facts: { executorStarts: "0" } })
			expect(existsSync(out)).toBe(false)
			clearAlm05ObservationContext()
		} finally {
			delete process.env.ALM05_OBSERVATIONS_OUT
			rmSync(dir, { recursive: true, force: true })
		}
	})

	it("an UNBOUND emission refuses loudly instead of minting provenance", () => {
		const dir = mkdtempSync(join(tmpdir(), "alm05-c9-emitter-"))
		try {
			const out = join(dir, "observations.jsonl")
			clearAlm05ObservationContext()
			expect(readAlm05ObservationContext()).toBeUndefined()
			process.env.ALM05_OBSERVATIONS_OUT = out
			expect(() => emitAlm05Observation({ arm: "R", key: "Q01", facts: { executorStarts: "0" } })).toThrow(
				"alm05_observation_unbound:R:Q01",
			)
			expect(existsSync(out)).toBe(false)
		} finally {
			delete process.env.ALM05_OBSERVATIONS_OUT
			clearAlm05ObservationContext()
			rmSync(dir, { recursive: true, force: true })
		}
	})

	it("bound emissions carry the observed provenance and re-enter the ingestion -> validator path", () => {
		const dir = mkdtempSync(join(tmpdir(), "alm05-c9-emitter-"))
		try {
			const out = join(dir, "observations.jsonl")
			process.env.ALM05_OBSERVATIONS_OUT = out
			bindAlm05ObservationContext({ sourceDigest: SOURCE_DIGEST, runId: RUN_ID, witnessId: WITNESS_ID })
			for (const cell of buildAlm05ExpectedIndex().filter((c) => c.arm === "R" || c.arm === "T")) {
				emitAlm05Observation({ arm: cell.arm as "R" | "T", key: cell.key, facts: cell.facts })
			}
			clearAlm05ObservationContext()

			const raw = readFileSync(out, "utf8")
			const artifact = parseAlm05ObservationArtifact(raw)
			expect(artifact.reasons).toEqual([])
			expect(artifact.observations.length).toBe(22)
			expect(artifact.observations[0]?.provenance).toEqual({
				sourceDigest: SOURCE_DIGEST,
				runId: RUN_ID,
				witnessId: WITNESS_ID,
				occurrence: "R:Q01",
			})

			const joined = joinActual(readRepo(C8_ORACLE_STDOUT), artifact.observations)
			expect(joined.verdict.reasons.every((reason) => reason.startsWith("capture_insufficient_relation:"))).toBe(true)
			expect(joined.verdict.accepted).toBe(false)
			expect(joined.verdict.comparableCount).toBe(33)

			// the same artifact re-presented under a DIFFERENT run identity is refused
			const rebound = joinActual(readRepo(C8_ORACLE_STDOUT), artifact.observations, OTHER_RUN_ID)
			expect(rebound.verdict.accepted).toBe(false)
		} finally {
			delete process.env.ALM05_OBSERVATIONS_OUT
			clearAlm05ObservationContext()
			rmSync(dir, { recursive: true, force: true })
		}
	})

	it("a malformed artifact line is a rejection reason, never silently dropped", () => {
		const artifact = parseAlm05ObservationArtifact(
			'{"arm":"R","key":"Q01","facts":{},"provenance":{}}\n{not json}\n',
		)
		expect(artifact.observations.length).toBe(1)
		expect(artifact.reasons).toEqual(["observation_artifact_malformed_line:2"])
	})

	it("an empty observation artifact is refused", () => {
		expect(parseAlm05ObservationArtifact("  \n").reasons).toEqual(["observations_empty"])
	})
})
