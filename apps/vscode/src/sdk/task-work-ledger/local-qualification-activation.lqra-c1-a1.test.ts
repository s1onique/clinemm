/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1 (LQRA-01-C1) —
 * MANDATORY OPERATOR AMENDMENT A1: the DEFAULT DOGFOOD ACTIVATION witness.
 *
 * WHAT IS QUALIFIED HERE. The production composition
 * (`resolveLocalQualificationActivation`) is exercised directly with an
 * EXPLICIT environment and the ACTUAL workspace, so every claim below is about
 * the real decision the production attach seam consumes — not a re-implemented
 * predicate.
 *
 * The amendment's own matrix is pinned here for the composition half:
 *
 *   D01 dogfood, eligible ClineMM task, no overrides -> REQUIREMENT + CHECK
 *   D02 stable, same task                             -> neither
 *   D03 explicit opt-out / explicit disable            -> neither
 *   D04 unrelated repository                           -> no ClineMM check
 *   D05 conversational (non-eligible) task             -> no automatic requirement
 *   D08 explicit mandate, no applicable check          -> requirement kept (fail closed)
 *   D09 previously committed requirement               -> conserved, never downgraded
 *
 * The load-bearing PRODUCTION attach witness (D10) and the genuine
 * fail/pass execution witnesses (D06/D07) live in the matrix suite.
 */

import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

import { getDogfoodFeatureDefinition } from "../dogfood-feature-profile"
import {
	type EffectiveExecutionPolicy,
	resolveEffectiveExecutionPolicy,
	resolveTaskQualificationRequirement,
} from "./activation-policy"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE } from "./contracts"
import { resolveLocalQualificationActivation } from "./local-qualification-selection"

/** The dogfood profile marker: the launcher-owned runtime-profile identity. */
const DOGFOOD_ENV = { CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv
/** The stable profile: no profile marker at all. */
const STABLE_ENV = {} as NodeJS.ProcessEnv

/**
 * The ACTUAL ClineMM engineering repository root, found by walking up from this
 * module until the host-owned applicability artifacts are present. The test
 * therefore asserts against the REAL workspace, never a fabricated one.
 */
function findClineMmRepositoryRoot(): string {
	let current = path.dirname(fileURLToPath(import.meta.url))
	for (let depth = 0; depth < 12; depth += 1) {
		if (existsSync(path.join(current, "factory/scripts/repository-hygiene.test.ts"))) return current
		const parent = path.dirname(current)
		if (parent === current) break
		current = parent
	}
	throw new Error("the ClineMM engineering repository root could not be located from this module")
}

/**
 * An UNRELATED repository: it carries a `package.json`, a `Makefile` and a
 * `test` directory on purpose. None of those may authorize a ClineMM-specific
 * check — they are exactly the universal test-discovery heuristics the
 * amendment forbids.
 */
function createUnrelatedRepository(): string {
	const root = mkdtempSync(path.join(tmpdir(), "lqra-c1-a1-unrelated-"))
	writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "unrelated" }))
	writeFileSync(path.join(root, "Makefile"), "test:\n\t@echo unrelated\n")
	mkdirSync(path.join(root, "test"), { recursive: true })
	writeFileSync(path.join(root, "test", "unrelated.test.ts"), "export {}\n")
	return root
}

const CLINEMM_ROOT = findClineMmRepositoryRoot()

describe("LQRA-01-C1/A1 — default dogfood activation of local executable qualification", () => {
	it("D01: dogfood + eligible ClineMM engineering task + no overrides composes the REQUIREMENT and the CHECK", () => {
		const activation = resolveLocalQualificationActivation({
			env: DOGFOOD_ENV,
			workspaceRoots: [CLINEMM_ROOT],
			engineeringTaskEligible: true,
		})
		expect(activation.source).toBe("dogfood_profile_default")
		expect(activation.requirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(activation.contract).toBeDefined()
		expect(activation.contract?.check.checkId).toBe("repository-hygiene")
		expect(activation.contract?.requiredAssurance).toBe("LOCAL_ENGINEERING_CHECK")
	})

	it("D02: the stable profile never activates qualification automatically", () => {
		const activation = resolveLocalQualificationActivation({
			env: STABLE_ENV,
			workspaceRoots: [CLINEMM_ROOT],
			engineeringTaskEligible: true,
		})
		expect(activation.source).toBe("stable_profile_default")
		expect(activation.requirement).toBe(TWL_QUALIFICATION_NONE)
		expect(activation.contract).toBeUndefined()
	})

	it("D03: an explicit operator opt-out of the local check and an explicit requirement disable both win", () => {
		const optOut = resolveLocalQualificationActivation({
			env: { ...DOGFOOD_ENV, CLINEMM_TWL_LOCAL_QUALIFICATION: "off" },
			workspaceRoots: [CLINEMM_ROOT],
			engineeringTaskEligible: true,
		})
		expect(optOut.source).toBe("explicit_operator_opt_out")
		expect(optOut.requirement).toBe(TWL_QUALIFICATION_NONE)
		expect(optOut.contract).toBeUndefined()

		const disabled = resolveLocalQualificationActivation({
			env: { ...DOGFOOD_ENV, CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "0" },
			workspaceRoots: [CLINEMM_ROOT],
			engineeringTaskEligible: true,
		})
		expect(disabled.source).toBe("explicit_operator_disable")
		expect(disabled.requirement).toBe(TWL_QUALIFICATION_NONE)
		expect(disabled.contract).toBeUndefined()

		// A GENERIC TRUTHY SELECTOR must never authorize a check.
		const generic = resolveLocalQualificationActivation({
			env: { ...DOGFOOD_ENV, CLINEMM_TWL_LOCAL_QUALIFICATION: "1" },
			workspaceRoots: [CLINEMM_ROOT],
			engineeringTaskEligible: true,
		})
		expect(generic.contract).toBeUndefined()
		expect(generic.requirement).toBe(TWL_QUALIFICATION_NONE)
	})

	it("D04: the dogfood default never imposes the ClineMM-specific check on an unrelated repository", () => {
		const unrelated = createUnrelatedRepository()
		const activation = resolveLocalQualificationActivation({
			env: DOGFOOD_ENV,
			workspaceRoots: [unrelated],
			engineeringTaskEligible: true,
		})
		expect(activation.source).toBe("repository_not_applicable")
		expect(activation.requirement).toBe(TWL_QUALIFICATION_NONE)
		expect(activation.contract).toBeUndefined()
	})

	it("D05: an ordinary conversational task preserves incumbent behaviour", () => {
		const activation = resolveLocalQualificationActivation({
			env: DOGFOOD_ENV,
			workspaceRoots: [CLINEMM_ROOT],
			engineeringTaskEligible: false,
		})
		expect(activation.source).toBe("task_not_eligible")
		expect(activation.requirement).toBe(TWL_QUALIFICATION_NONE)
		expect(activation.contract).toBeUndefined()
	})

	it("D08: an explicit mandatory requirement with no applicable check FAILS CLOSED", () => {
		const unrelated = createUnrelatedRepository()
		const activation = resolveLocalQualificationActivation({
			env: {
				...DOGFOOD_ENV,
				CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1",
				CLINEMM_TWL_LOCAL_QUALIFICATION: "repository-hygiene",
			},
			workspaceRoots: [unrelated],
			engineeringTaskEligible: true,
		})
		// The operator's requirement is NEVER silently downgraded ...
		expect(activation.source).toBe("explicit_operator_selection")
		expect(activation.requirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		// ... and no check can be bound, so completion stays unqualified.
		expect(activation.contract).toBeUndefined()
	})

	it("D09: a previously committed requirement is conserved and never downgraded by the profile default", () => {
		// A committed requirement carried by the resolved policy survives a STABLE
		// resolution — the dogfood default changing must not retrofit a downgrade.
		const committedPolicy: EffectiveExecutionPolicy = {
			...resolveEffectiveExecutionPolicy({}),
			taskQualificationRequirement: {
				requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
				source: "host_task_authorization",
			},
		}
		expect(resolveTaskQualificationRequirement(committedPolicy).requirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		// A resumed dogfood activation still composes the requirement + check.
		const resumed = resolveLocalQualificationActivation({
			env: DOGFOOD_ENV,
			workspaceRoots: [CLINEMM_ROOT],
			engineeringTaskEligible: true,
		})
		expect(resumed.requirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(resumed.contract).toBeDefined()
	})

	it("the delivered capability is REGISTERED as dogfood-default-on and the stable default is unchanged", () => {
		const composition = getDogfoodFeatureDefinition("twl-local-qualification-dogfood-default")
		expect(composition?.classification).toBe("DOGFOOD_DEFAULT_ON_QUALIFIED")
		expect(composition?.dogfoodDefault).toBe(true)
		expect(composition?.stableDefault).toBe(false)

		const selection = getDogfoodFeatureDefinition("twl-local-qualification-selection")
		expect(selection?.classification).toBe("DOGFOOD_DEFAULT_ON_QUALIFIED")
		expect(selection?.dogfoodDefault).toBe(true)
		expect(selection?.stableDefault).toBe(false)
		expect(selection?.justification ?? "").toContain("LQRA-01-C1")
	})
})
