/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4 — SINGLE DECLARATIVE PRODUCTION-MUTANT REGISTRY.
 *
 * The canonical gate (`tools/formal-verification/gate/kernels.ts` +
 * `vtk-qualify.ts`) and the concrete production-mutation producer
 * (`aa01c3c4.production-mutants.ts`) both read THIS table, so the registered
 * roster and the executed / validated detail cannot drift.
 */

export const AA01C3C4_POLICY_SOURCE = "apps/vscode/src/sdk/sdk-tool-policies.ts"
export const AA01C3C4_COORDINATOR_SOURCE = "apps/vscode/src/sdk/sdk-interaction-coordinator.ts"
export const AA01C3C4_IDENTITY_SOURCE = "apps/vscode/src/sdk/approval-request-identity.ts"

export const AA01C3C4_E01A_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c2.e01a-executor-witness.test.ts"
export const AA01C3C4_RESPONSE_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2.response-ownership.host.test.ts"
export const AA01C3C4_R11P_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.r11p-parser-boundary.host.test.ts"
export const AA01C3C4_P09_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.p09-readmission.host.test.ts"

export interface Aa01ProductionMutantSpec {
	readonly id: string
	readonly families: readonly string[]
	readonly defect: string
	readonly file: string
	readonly from: string
	readonly to: string
	readonly suite: string
	readonly designatedCase: string
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C1: NAMED semantic discriminator tokens.
	 * A kill is never accepted from a generic non-zero exit or arbitrary
	 * assertion: the designated case's failure reason MUST contain every token
	 * below. Tokens are required for the load-bearing discriminators; a variant
	 * without tokens still requires the designated case to FAIL (never skip).
	 */
	readonly expectedTokens?: readonly string[]
}

export const AA01C3C4_PRODUCTION_VARIANTS: readonly Aa01ProductionMutantSpec[] = [
	{
		id: "PM-M01",
		families: ["M01", "M-CAUSAL"],
		defect: "drop host path context on manual-base->ALL composition",
		file: AA01C3C4_POLICY_SOURCE,
		from: '\t\t\tresolved = commandHostAuthorization({ mode: "manual", ...hostWorkspaceContext })',
		to: '\t\t\tresolved = commandHostAuthorization({ mode: "manual" })',
		suite: AA01C3C4_E01A_SUITE,
		designatedCase: "E01-A:",
		expectedTokens: ["UNEXPECTED_MANUAL_PENDING", "host_workspace_realpath_authority"],
	},
	{
		id: "PM-M02",
		families: ["M02"],
		defect: "bypass hard-veto/hardened-plan deny short-circuit in the coordinator",
		file: AA01C3C4_COORDINATOR_SOURCE,
		from: '\t\t\tif (commandEval.decision?.kind === "deny") {',
		to: "\t\t\tif (false) {",
		suite: AA01C3C4_E01A_SUITE,
		designatedCase: "P04-A/C-DENY-A",
		expectedTokens: ["STACK_TRACE_ERROR"],
	},
	{
		id: "PM-M04",
		families: ["M04", "M14", "M17", "M20"],
		defect: "approval response identity equality always true (stale/foreign accepted)",
		file: AA01C3C4_IDENTITY_SOURCE,
		from: "\treturn trimmed === expected",
		to: "\treturn true",
		suite: AA01C3C4_RESPONSE_SUITE,
		designatedCase: "R16-2:",
		expectedTokens: ["R16_STALE_YES_CLEARED_FRESH_PENDING_B"],
	},
	{
		id: "PM-M04-NO",
		families: ["M04", "M14", "M17", "M20"],
		defect: "approval response identity equality always true: stale NO accepted as the live pending (cancels a fresh occurrence)",
		file: AA01C3C4_IDENTITY_SOURCE,
		from: "\treturn trimmed === expected",
		to: "\treturn true",
		suite: AA01C3C4_RESPONSE_SUITE,
		designatedCase: "R16-3:",
		expectedTokens: ["R16_STALE_NO_CLEARED_FRESH_PENDING_B"],
	},
	{
		id: "PM-M05",
		families: ["M05", "M15"],
		defect: "settlement no longer clears the pending occurrence slot (duplicate/replayed own response can re-enter a settled occurrence)",
		file: AA01C3C4_COORDINATOR_SOURCE,
		from: '\t\tthis.pendingToolApprovalResolve = undefined\n\t\tthis.pendingToolApprovalMessage = undefined\n\n\t\tconst approved = responseType === "yesButtonClicked"',
		to: '\t\t// MUTATION: settlement leaves the pending occurrence slot live\n\n\t\tconst approved = responseType === "yesButtonClicked"',
		suite: AA01C3C4_P09_SUITE,
		designatedCase: "A09-3",
		expectedTokens: ["A09_3_SETTLED_OCCURRENCE_SLOT_STILL_LIVE"],
	},
	{
		id: "PM-M06",
		families: ["M06"],
		defect: "post-evaluation owner/epoch fence disabled (stale decision consumed)",
		file: AA01C3C4_COORDINATOR_SOURCE,
		from: "\t\t\tif (!ownerUnchangedAfterEvaluation) {",
		to: "\t\t\tif (false) {",
		suite: AA01C3C4_R11P_SUITE,
		designatedCase: "R11-P4b",
		expectedTokens: ["expected 1 to be +0"],
	},
	{
		id: "PM-M11",
		families: ["M11", "M12"],
		defect: "matching rejection response treated as approval (NO approves)",
		file: AA01C3C4_COORDINATOR_SOURCE,
		from: '\t\tconst approved = responseType === "yesButtonClicked"',
		to: "\t\tconst approved = true",
		suite: AA01C3C4_E01A_SUITE,
		designatedCase: "E01-A-NEG",
		expectedTokens: ["to be called +0 times, but got 1 times"],
	},
	{
		id: "PM-M07",
		families: ["M07"],
		defect: "auto-grant path no longer short-circuits (auto ALLOW falls through to a pending ask)",
		file: AA01C3C4_COORDINATOR_SOURCE,
		from: "\t\t\tif (commandEval.approved) {",
		to: "\t\t\tif (false) {",
		suite: AA01C3C4_E01A_SUITE,
		designatedCase: "E01-A:",
		expectedTokens: ["UNEXPECTED_MANUAL_PENDING"],
	},
]

/** The registered production-mutant identity roster (derived: one registry). */
export const AA01C3C4_PRODUCTION_MUTANT_IDS: readonly string[] = AA01C3C4_PRODUCTION_VARIANTS.map((v) => v.id)

/** The registered proof-family coverage, in first-seen order. */
export const AA01C3C4_PRODUCTION_MUTANT_FAMILIES: readonly string[] = [
	...new Set(AA01C3C4_PRODUCTION_VARIANTS.flatMap((v) => v.families)),
]
