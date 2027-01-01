// ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
//
// W5/R4 — EXECUTABLE CAMPAIGN DRIVER CONTROLS (orchestration + fail-closed).
//
// These controls inject DETERMINISTIC SYNTHETIC fixture children so the CLI's
// phase orchestration, artifact capture and fail-closed receipt contract can be
// tested WITHOUT solver access. A fixture run is NEVER native CQ evidence and is
// never accepted as a campaign receipt.
import { describe, expect, it } from "bun:test"
import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_EXPECTED_EXECUTION_COUNTS,
	ALM05_ORACLE_SUBKEYS,
	ALM05_PHASE_ARTIFACT_FILES,
} from "./alm05.composed.campaign.ts"
import {
	ALM05_PHASE_CHILD_ROSTER,
	deriveAlm05OracleSubkeys,
	executeAlm05Phases,
	type Alm05ChildRunner,
	type Alm05PhaseChildSpec,
} from "./alm05.composed.driver.ts"

const ORACLE_ROWS = ALM05_ORACLE_SUBKEYS.map((key) => `${key}\tUNKNOWN\tnot_admitted`).join("\n")

/** SYNTHETIC fixture roster: one child per declared artifact file, per phase. */
function fixtureRoster(): Record<string, readonly Alm05PhaseChildSpec[]> {
	const roster: Record<string, readonly Alm05PhaseChildSpec[]> = {}
	for (const phaseId of ALM05_COMPOSED_PHASE_ROSTER) {
		roster[phaseId] = ALM05_PHASE_ARTIFACT_FILES[phaseId].map((artifact) => ({
			id: `fixture:${phaseId}:${artifact}`,
			command: "synthetic-fixture-child",
			args: ["--synthetic-fixture", phaseId, artifact],
			stdoutArtifact: artifact,
		}))
	}
	return roster
}

/** SYNTHETIC deterministic child: writes a non-empty, contract-shaped artifact. */
const fixtureChild: Alm05ChildRunner = (options) => {
	const artifact = options.args[options.args.length - 1] ?? "unknown"
	const body = artifact === "oracle.stdout.log" ? ORACLE_ROWS : `SYNTHETIC_FIXTURE_CHILD ${artifact}\n`
	return { exit: 0, stdout: body, stderr: "" }
}

describe("ALM-05 C9 W5/R4 — five-phase orchestration (SYNTHETIC fixture children)", () => {
	it("the production roster declares only real pinned dafny children; other phases stay undefined (fail closed)", () => {
		const declared = Object.keys(ALM05_PHASE_CHILD_ROSTER)
		expect(declared).toContain("MODEL_VERIFY_AUDIT")
		expect(declared).toContain("ORACLE_GENERATION")
		for (const phaseId of ALM05_COMPOSED_PHASE_ROSTER) {
			const specs = ALM05_PHASE_CHILD_ROSTER[phaseId]
			if (specs === undefined) continue
			for (const spec of specs) {
				expect(spec.command).toBe("dafny")
				expect(ALM05_PHASE_ARTIFACT_FILES[phaseId]).toContain(spec.stdoutArtifact)
			}
		}
	})

	it("the FIVE ordered phases execute as child processes and capture artifacts + digests", () => {
		const dir = mkdtempSync(join(tmpdir(), "alm05-c9-driver-"))
		try {
			const result = executeAlm05Phases({
				repoRoot: process.cwd(),
				invocationRootAbs: dir,
				env: {},
				childRoster: fixtureRoster(),
				runChild: fixtureChild,
			})
			expect(result.failures).toEqual([])
			expect(result.phases.map((p) => p.phaseId)).toEqual([...ALM05_COMPOSED_PHASE_ROSTER])
			for (const phase of result.phases) {
				expect(phase.status).toBe("PASS")
				expect(phase.exit).toBe(0)
				expect(phase.executions).toBe(ALM05_EXPECTED_EXECUTION_COUNTS[phase.phaseId])
				expect(phase.artifacts.length).toBe(ALM05_PHASE_ARTIFACT_FILES[phase.phaseId].length)
				for (const artifact of phase.artifacts) {
					expect(artifact.sha256).toMatch(/^[0-9a-f]{64}$/)
					expect(existsSync(join(dir, artifact.path))).toBe(true)
				}
			}
			const firstPhaseChildren = result.children.filter((c) => c.phaseId === "MODEL_VERIFY_AUDIT")
			expect(firstPhaseChildren.map((c) => c.stdoutArtifact)).toEqual([
				...ALM05_PHASE_ARTIFACT_FILES.MODEL_VERIFY_AUDIT,
			])
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})

	it("a phase whose child roster is UNDEFINED fails closed (never skipped, never PASS)", () => {
		const dir = mkdtempSync(join(tmpdir(), "alm05-c9-driver-"))
		try {
			const result = executeAlm05Phases({
				repoRoot: process.cwd(),
				invocationRootAbs: dir,
				env: {},
				runChild: fixtureChild,
			})
			expect(result.failures).toContain("ALM05_PHASE_CHILD_UNDEFINED:MUTANT_ROSTER")
			expect(result.failures).toContain("ALM05_PHASE_CHILD_UNDEFINED:ADVERSE_CONTROLS")
			expect(result.failures).toContain("ALM05_PHASE_CHILD_UNDEFINED:CORRESPONDENCE_WITNESS")
			const mutantPhase = result.phases.find((p) => p.phaseId === "MUTANT_ROSTER")
			expect(mutantPhase?.status).toBe("NOT_EXECUTED")
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})

	it("a NON-ZERO child exit fails the phase and is recorded with its direct exit", () => {
		const dir = mkdtempSync(join(tmpdir(), "alm05-c9-driver-"))
		try {
			const result = executeAlm05Phases({
				repoRoot: process.cwd(),
				invocationRootAbs: dir,
				env: {},
				childRoster: fixtureRoster(),
				runChild: (options) =>
					options.args.includes("model.verify.log")
						? { exit: 3, stdout: "SYNTHETIC FAILURE\n", stderr: "boom" }
						: fixtureChild(options),
			})
			expect(
				result.failures.some((f) => f.startsWith("ALM05_PHASE_CHILD_EXIT:MODEL_VERIFY_AUDIT:") && f.endsWith(":3")),
			).toBe(true)
			expect(result.phases.find((p) => p.phaseId === "MODEL_VERIFY_AUDIT")?.status).toBe("FAIL")
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})

	it("an EMPTY child output is refused as an artifact", () => {
		const dir = mkdtempSync(join(tmpdir(), "alm05-c9-driver-"))
		try {
			const result = executeAlm05Phases({
				repoRoot: process.cwd(),
				invocationRootAbs: dir,
				env: {},
				childRoster: fixtureRoster(),
				runChild: (options) =>
					options.args.includes("oracle.verify.log")
						? { exit: 0, stdout: "   \n", stderr: "" }
						: fixtureChild(options),
			})
			expect(result.failures).toContain("ALM05_PHASE_ARTIFACT_EMPTY:MODEL_VERIFY_AUDIT:oracle.verify.log")
			expect(result.phases.find((p) => p.phaseId === "MODEL_VERIFY_AUDIT")?.status).toBe("FAIL")
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})

	it("a child that never executed (missing tool) is NOT a phase execution", () => {
		const dir = mkdtempSync(join(tmpdir(), "alm05-c9-driver-"))
		try {
			const result = executeAlm05Phases({
				repoRoot: process.cwd(),
				invocationRootAbs: dir,
				env: {},
				childRoster: fixtureRoster(),
				runChild: (options) =>
					options.args.includes("model.audit.log")
						? { exit: null, stdout: "", stderr: "", error: "ENOENT: dafny" }
						: fixtureChild(options),
			})
			expect(result.failures.some((f) => f.startsWith("ALM05_PHASE_CHILD_NOT_EXECUTED:MODEL_VERIFY_AUDIT:"))).toBe(true)
			expect(result.failures.some((f) => f.startsWith("ALM05_PHASE_CHILD_ERROR:"))).toBe(true)
			expect(result.phases.find((p) => p.phaseId === "MODEL_VERIFY_AUDIT")?.executions).toBe(6)
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})

	it("oracle subkeys are DERIVED from the actual artifact content, not claimed", () => {
		expect(deriveAlm05OracleSubkeys(ORACLE_ROWS).every((s) => s.emitted)).toBe(true)
		const partial = ALM05_ORACLE_SUBKEYS.slice(0, 5)
			.map((key) => `${key}\tUNKNOWN\tnot_admitted`)
			.join("\n")
		const derived = deriveAlm05OracleSubkeys(partial)
		expect(derived.filter((s) => s.emitted).length).toBe(5)
		expect(derived.filter((s) => !s.emitted).length).toBe(8)
		expect(deriveAlm05OracleSubkeys("no rows here").every((s) => !s.emitted)).toBe(true)
	})
})
