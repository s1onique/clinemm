/**
 * ACT-CLINEMM-TWL-TAC-01-C1 — R01 RED probe.
 *
 * Runs the ACTUAL production resolvers against the ACTUAL repository root so the
 * defect is established by execution rather than by reading source:
 *
 *   R01 defect: repository applicability / ledger carrier (policy capability) is
 *   mistaken for TASK authority, and the product singular/plural compositions do
 *   not consume task eligibility at all.
 *
 * No production code is imported or modified here beyond the resolvers themselves.
 */

import {
	resolveLocalQualificationActivation,
	type TWLLocalQualificationActivation,
} from "../../../apps/vscode/src/sdk/task-work-ledger/local-qualification-selection"
import {
	resolveProductExecutableObligationsActivation,
	type TWLProductExecutableObligationsDecision,
} from "../../../apps/vscode/src/sdk/task-work-ledger/product-executable-obligation-selection"

const repoRoot = new URL("../../..", import.meta.url).pathname.replace(/\/$/, "")

/** The ordinary dogfood launch environment: profile marker only, no mandate. */
const dogfoodBase: NodeJS.ProcessEnv = { CLINEMM_RUNTIME_PROFILE: "dogfood" }

function rowsOf(
	label: string,
	activation: TWLLocalQualificationActivation,
	plural: TWLProductExecutableObligationsDecision,
): Record<string, unknown> {
	return {
		label,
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

const rows: Record<string, unknown>[] = []
const env: NodeJS.ProcessEnv = { ...dogfoodBase }
const workspaceRoots = [repoRoot]

// R01-A: ordinary dogfood default, task NOT an eligible engineering task.
// The dogfood profile default must impose NOTHING on a task that is not
// positively authorized as engineering.
rows.push(
	rowsOf(
		"A ordinary-dogfood-default / engineeringTaskEligible=false",
		resolveLocalQualificationActivation({ workspaceRoots, engineeringTaskEligible: false, env }),
		resolveProductExecutableObligationsActivation({ workspaceRoots, env }),
	),
)

// R01-B: the same activation as the product session host actually composes it
// today: `engineeringTaskEligible` is the LEDGER CARRIER bit, not task authority.
rows.push(
	rowsOf(
		"B ordinary-dogfood-default / engineeringTaskEligible=true (as carrier bit)",
		resolveLocalQualificationActivation({ workspaceRoots, engineeringTaskEligible: true, env }),
		resolveProductExecutableObligationsActivation({ workspaceRoots, env }),
	),
)

// R01-C: explicit PLURAL selection with a NON-engineering task. The explicit
// selection branch must not turn a selection into task authority.
const pluralEnv: NodeJS.ProcessEnv = {
	...dogfoodBase,
	CLINEMM_TWL_LOCAL_QUALIFICATION: "repository-hygiene,extension-typecheck",
}
rows.push(
	rowsOf(
		"C explicit plural selection / engineeringTaskEligible=false",
		resolveLocalQualificationActivation({ workspaceRoots, engineeringTaskEligible: false, env: pluralEnv }),
		resolveProductExecutableObligationsActivation({ workspaceRoots, env: pluralEnv }),
	),
)

// R01-D: explicit SINGULAR selection with a NON-engineering task.
const singularEnv: NodeJS.ProcessEnv = {
	...dogfoodBase,
	CLINEMM_TWL_LOCAL_QUALIFICATION: "repository-hygiene",
}
rows.push(
	rowsOf(
		"D explicit singular selection / engineeringTaskEligible=false",
		resolveLocalQualificationActivation({ workspaceRoots, engineeringTaskEligible: false, env: singularEnv }),
		resolveProductExecutableObligationsActivation({ workspaceRoots, env: singularEnv }),
	),
)

// R01-E: explicit operator DISABLE — the lawful negative control.
const disabledEnv: NodeJS.ProcessEnv = {
	...pluralEnv,
	CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "0",
}
rows.push(
	rowsOf(
		"E explicit disable / plural selection / engineeringTaskEligible=false",
		resolveLocalQualificationActivation({ workspaceRoots, engineeringTaskEligible: false, env: disabledEnv }),
		resolveProductExecutableObligationsActivation({ workspaceRoots, env: disabledEnv }),
	),
)

// R01-F: POSITIVE control — an explicitly mandated engineering task must keep
// its mandatory configured checks.
const mandatedEnv: NodeJS.ProcessEnv = {
	...dogfoodBase,
	CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1",
}
rows.push(
	rowsOf(
		"F operator mandate / engineeringTaskEligible=true",
		resolveLocalQualificationActivation({ workspaceRoots, engineeringTaskEligible: true, env: mandatedEnv }),
		resolveProductExecutableObligationsActivation({ workspaceRoots, env: mandatedEnv }),
	),
)

console.log(JSON.stringify({ repoRoot, rows }, null, 2))
