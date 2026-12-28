/**
 * ACT-CLINEMM-TWL-TAC-01-C1 — R01 GREEN probe (post-repair candidate).
 *
 * Same resolvers, same repository root, same environments as the RED probe, but
 * the ONE bound task applicability decision is now supplied — proving the repair
 * changes the outcome in exactly the intended direction and conserves the
 * positive engineering controls.
 */

import {
	resolveLocalQualificationActivation,
	type TWLLocalQualificationActivation,
} from "../../../apps/vscode/src/sdk/task-work-ledger/local-qualification-selection"
import {
	resolveProductExecutableObligationsActivation,
	type TWLProductExecutableObligationsDecision,
} from "../../../apps/vscode/src/sdk/task-work-ledger/product-executable-obligation-selection"
import {
	resolveTaskApplicability,
	type TWLTaskApplicabilityDecision,
} from "../../../apps/vscode/src/sdk/task-work-ledger/task-applicability"

const repoRoot = new URL("../../..", import.meta.url).pathname.replace(/\/$/, "")

const dogfoodBase: NodeJS.ProcessEnv = { CLINEMM_RUNTIME_PROFILE: "dogfood" }
const workspaceRoots = [repoRoot]

function rowsOf(
	label: string,
	decision: TWLTaskApplicabilityDecision,
	activation: TWLLocalQualificationActivation,
	plural: TWLProductExecutableObligationsDecision,
): Record<string, unknown> {
	return {
		label,
		taskApplicability: { kind: decision.kind, source: decision.source },
		local: {
			requirement: activation.requirement,
			source: activation.source,
			contractCheckId: activation.contract?.check.checkId ?? null,
		},
		product: {
			source: plural.source,
			specIds: plural.specs.map((spec) => spec.itemId),
			contractCheckId: plural.localQualificationContract?.check.checkId ?? null,
		},
	}
}

function run(
	label: string,
	env: NodeJS.ProcessEnv,
	applicabilityInput: Parameters<typeof resolveTaskApplicability>[0],
): Record<string, unknown> {
	const decision = resolveTaskApplicability(applicabilityInput, env)
	return rowsOf(
		label,
		decision,
		resolveLocalQualificationActivation({
			workspaceRoots,
			engineeringTaskEligible: decision.kind === "ENGINEERING",
			taskApplicability: decision,
			env,
		}),
		resolveProductExecutableObligationsActivation({ workspaceRoots, taskApplicability: decision, env }),
	)
}

const rows = [
	// G1: ordinary dogfood default, UNESTABLISHED (no per-task scope, no host grant).
	// No engineering check may be scheduled for an unspecified task.
	run("G1 ordinary dogfood default / UNESTABLISHED", { ...dogfoodBase }, {}),
	// G2: explicit answer-only scope, both check IDs selected, dogfood default.
	run(
		"G2 ANSWER_ONLY + both check IDs selected",
		{ ...dogfoodBase, CLINEMM_TWL_LOCAL_QUALIFICATION: "repository-hygiene,extension-typecheck" },
		{ operatorTaskScope: "ANSWER_ONLY" },
	),
	// G3: read-only scope with singular selection.
	run(
		"G3 READ_ONLY + singular check selected",
		{ ...dogfoodBase, CLINEMM_TWL_LOCAL_QUALIFICATION: "repository-hygiene" },
		{ operatorTaskScope: "READ_ONLY" },
	),
	// G4: POSITIVE engineering control — an explicitly authorized engineering task
	// keeps its configured mandatory check (dogfood default).
	run("G4 ENGINEERING (host authorized) / dogfood default", { ...dogfoodBase }, { hostEngineeringAuthorization: true }),
	// G5: POSITIVE engineering control with the operator's own explicit mandate.
	run(
		"G5 ENGINEERING + operator mandate =1",
		{ ...dogfoodBase, CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1" },
		{ operatorTaskScope: "ENGINEERING" },
	),
	// G6: explicit mandate + answer-only scope => truthful CONFLICT, no verification.
	run(
		"G6 ANSWER_ONLY + operator mandate =1 (conflict)",
		{ ...dogfoodBase, CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1" },
		{ operatorTaskScope: "ANSWER_ONLY" },
	),
	// G7: explicit disable still wins (negative control).
	run(
		"G7 ENGINEERING + explicit disable =0",
		{ ...dogfoodBase, CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "0" },
		{ operatorTaskScope: "ENGINEERING" },
	),
	// G8: an uninterpretable scope token grants no engineering applicability.
	run(
		"G8 uninterpretable scope token",
		{ ...dogfoodBase, CLINEMM_TWL_TASK_SCOPE: "definitely-engineering" },
		{},
	),
]

console.log(JSON.stringify({ repoRoot, rows }, null, 2))
