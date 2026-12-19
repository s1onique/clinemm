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

export const AA01C3C4_E01A_SUITE = "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c2.e01a-executor-witness.test.ts"
export const AA01C3C4_RESPONSE_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2.response-ownership.host.test.ts"
export const AA01C3C4_R11P_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.r11p-parser-boundary.host.test.ts"
export const AA01C3C4_P09_SUITE = "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.p09-readmission.host.test.ts"
/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1 (W3): the RP-06 residual witness
 * suite (decision→executor linearization + automatic identity order) and the
 * incumbent R11-P parser-boundary suite. Both drive the repaired coordinator
 * AND the repaired `AgentRuntime` source, so both are source-bound to the
 * owned worktree's `@cline/agents` source for every phase (baseline / variant
 * / restoration) — never the prebuilt package dist.
 */
export const AA01C3C4_R11P5_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c2-c3.r11p5-residual.host.test.ts"
/** SdkController host authorization source (bound-ALL admission guard). */
export const AA01C3C4_SDK_CONTROLLER_SOURCE = "apps/vscode/src/sdk/SdkController.ts"

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4 (W1): RP-10 path-fact witness suite
 * (X14-1..X14-5) and the core command-policy source that actually enforces the
 * evidence context binding (operand / root / cwd identity). The c5 suite loads
 * `@cline/core` through the base config's vitest stub, which re-exports the
 * REAL core source by relative path — so inside the isolated worktree a mutation
 * of the core command-policy source IS the loaded source. The suite is
 * registered as source-bound so the producer/gate require the exact registered
 * binding config and loader trace for baseline / variant / restoration.
 */
export const AA01C3C4_C5_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts"
export const AA01C3C4_CORE_COMMAND_POLICY_SOURCE =
	"sdk/packages/core/src/runtime/command-policy/command-policy.ts"
/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1 (W1): the real structured
 * command-risk consumer that verifies the parser result's provenance digest
 * (`verifySourceBinding`) before any V2 structured analysis may promote. It is
 * loaded through the same vitest stub/core alias as the command-policy source,
 * so the load-trace plugin records its actual transformed bytes in the owned
 * worktree for every phase.
 */
export const AA01C3C4_CORE_STRUCTURED_COMMAND_RISK_SOURCE =
	"sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts"
/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W2): the real per-command execution-plan
 * builder that derives each plan entry's typed create-only capability from ITS
 * OWN evaluated command. Loaded through the same vitest stub/core alias as the
 * command-policy source.
 */
export const AA01C3C4_CORE_COMMAND_EXECUTION_PLAN_SOURCE =
	"sdk/packages/core/src/runtime/command-policy/command-execution-plan.ts"

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1 — CROSS-PACKAGE SOURCE BINDING.
 *
 * `@cline/agents` is consumed by apps/vscode through the linked workspace
 * package (`node_modules/@cline/agents` -> sdk/packages/agents) whose
 * `exports.import` is the PREBUILT `./dist/index.js`. The isolated producer
 * mirrors node_modules as symlinks to the authoritative checkout, so mutating
 * `sdk/packages/agents/src/agent-runtime.ts` inside the worktree is UNOBSERVED
 * unless the package name is bound to the OWNED worktree's source.
 *
 * `AA01C3C4_AGENTS_SOURCE_CONFIG` is the incumbent Vitest config that composes
 * `vitest.config.ts` and adds the exact alias `/^@cline\/agents$/` ->
 * `<this checkout>/sdk/packages/agents/src/index.ts` plus the loader-trace
 * plugin. It is used IDENTICALLY for baseline, variant and restoration.
 */
export const AA01C3C4_AGENTS_SOURCE_ROOT = "sdk/packages/agents/src"
export const AA01C3C4_AGENTS_SOURCE_ENTRY = "sdk/packages/agents/src/index.ts"
export const AA01C3C4_AGENTS_SOURCE_RUNTIME = "sdk/packages/agents/src/agent-runtime.ts"
export const AA01C3C4_AGENTS_SOURCE_CONFIG = "apps/vscode/vitest.config.aa01-agents-source.ts"
/** Package entry / runtime identity modules that must NEVER load from dist. */
export const AA01C3C4_AGENTS_DIST_FORBIDDEN = [
	"sdk/packages/agents/dist/index.js",
	"sdk/packages/agents/dist/agent-runtime.js",
] as const
/** The single declared pre-existing deep dist import (trace-observer bridge). */
export const AA01C3C4_AGENTS_DIST_ALLOWED_DEEP = "sdk/packages/agents/dist/internal-w-trace.js"

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 — SUITE-LEVEL SOURCE BINDING.
 *
 * The cross-package import binding is a property of the SUITE, not of one
 * variant. Two variants in the same suite (e.g. a host-source coordinator
 * mutation and an `@cline/agents` runtime mutation) run the SAME witness file
 * and therefore MUST execute under the SAME config / alias / entry / setup
 * across baseline, variant and restoration. Declaring the config per-variant
 * produced a `SUITE_CONFIG_CONFLICT` for a mixed roster and could not express
 * "this suite is source-bound" for a host-source variant in it.
 *
 * `AA01C3C4_SOURCE_BOUND_SUITES` is the SINGLE shared authority: the producer
 * derives the per-suite config from it and the canonical gate derives its
 * bound phases from it. A suite named here runs under
 * `AA01C3C4_AGENTS_SOURCE_CONFIG` for EVERY phase, and every variant in it is
 * bound to the owned worktree's source. A variant that mutates the AgentRuntime
 * runtime source has its independently recomputed mutant digest as the
 * expected runtime digest; any other variant in the suite must still load the
 * FROZEN runtime source digest.
 */
export const AA01C3C4_SOURCE_BOUND_SUITES: readonly string[] = [
	AA01C3C4_P09_SUITE,
	AA01C3C4_R11P_SUITE,
	AA01C3C4_R11P5_SUITE,
	AA01C3C4_C5_SUITE,
]

/** The registered binding config for a suite, or null when the suite is unbound. */
export function aa01c3c4SuiteSourceBindingConfig(suite: string): string | null {
	return AA01C3C4_SOURCE_BOUND_SUITES.includes(suite) ? AA01C3C4_AGENTS_SOURCE_CONFIG : null
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1 — RP-13 WEBVIEW PAIRED ADAPTER.
 *
 * The RP-13 publication witness lives OUTSIDE `apps/vscode`: the committed
 * webview workspace `apps/vscode/webview-ui` under its own `vite.config.ts`.
 * The generic `apps/vscode` suite path cannot drive it, so exactly ONE
 * registered paired adapter describes the fixed paths, config and environment
 * (never a caller-supplied command or cwd):
 *
 *   - HOST half: the incumbent authentic-queue host config
 *     (`AA01C3C4_RP13_HOST_CONFIG`) runs in the owned worktree's `apps/vscode`
 *     and writes the real publication artifact for the producer's run id and
 *     the producer's committed subject identity;
 *   - CONSUMER half: the committed webview consumer suite runs in the owned
 *     worktree's `apps/vscode/webview-ui` cwd under the composed binding config
 *     (`AA01C3C4_RP13_WEBVIEW_SOURCE_CONFIG`, which composes the real
 *     `vite.config.ts`) with the explicit `AA01_RP13_*` invocation identity.
 *     Historical replay (`AA01_RP13_HISTORICAL_REPLAY`) is refused.
 */
export const AA01C3C4_RP13_REDUCER_SOURCE =
	"apps/vscode/webview-ui/src/components/chat/chat-view/messageReducer.ts"
export const AA01C3C4_RP13_SUITE =
	"apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1-c2-c3-c3-c1.rp13-publication.consumer.test.tsx"
export const AA01C3C4_RP13_WEBVIEW_CWD = "apps/vscode/webview-ui"
export const AA01C3C4_RP13_WEBVIEW_SOURCE_CONFIG = "apps/vscode/webview-ui/vite.config.aa01-rp13-source.ts"
export const AA01C3C4_RP13_HOST_CONFIG = "apps/vscode/vitest.config.aa01c3c3c4c1.ts"
/** The authentic-queue host phase's zero-skip raw report size (incumbent). */
export const AA01C3C4_RP13_HOST_TOTAL = 12
/** The committed consumer suite's zero-skip raw report size (QP-1..QP-5). */
export const AA01C3C4_RP13_CONSUMER_TOTAL = 5
export const AA01C3C4_RP13_WEBVIEW_ADAPTER = "rp13-webview-pair" as const
export type Aa01Rp13WebviewAdapter = typeof AA01C3C4_RP13_WEBVIEW_ADAPTER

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
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1: OPT-IN import binding for a
	 * variant whose mutated source lives OUTSIDE apps/vscode. Repo-relative path
	 * of the incumbent Vitest config that binds the package to the OWNED
	 * worktree's source for baseline, variant and restoration alike.
	 */
	readonly vitestConfig?: string
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1: registered paired-workspace
	 * adapter discriminator. `"rp13-webview-pair"` runs the variant's suite in
	 * the committed webview workspace (`apps/vscode/webview-ui`, composed
	 * `vite.config.ts` binding config) against a FRESH host publication artifact
	 * produced in the SAME owned worktree for the SAME committed subject and run
	 * id. It is a fixed registered adapter, never an arbitrary command or cwd.
	 */
	readonly webviewAdapter?: Aa01Rp13WebviewAdapter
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
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1 (W3): MUTATION BYTES ARE
		// CONSERVED EXACTLY (same file/from/to as the historic registration).
		// On the repaired source the historic bound-ALL witness R11-P4b is
		// SUBSUMED by the new composed admission guard (`admissionRevalidation`
		// carries its own owner/epoch predicate invoked at the runtime's last
		// synchronous point), so the same bytes are now designated against the
		// BASE-AUTHORITY late-cancel witness R11-P5f, where the base ALLOW
		// carries NO scoped admission guard and this coordinator fence is the
		// only guard against the stale occurrence. Historic R11-P4b result is
		// conserved in the map/evidence; NOT_KILLED on R11-P4b under the
		// source-bound run is preserved as evidence (run c3c4run1, masked).
		id: "PM-M06",
		families: ["M06"],
		defect: "post-evaluation owner/epoch fence disabled (stale decision consumed)",
		file: AA01C3C4_COORDINATOR_SOURCE,
		from: "\t\t\tif (!ownerUnchangedAfterEvaluation) {",
		to: "\t\t\tif (false) {",
		suite: AA01C3C4_R11P5_SUITE,
		designatedCase: "R11-P5f",
		expectedTokens: ["RP06_BASE_AUTO_OWNER_INVALIDATED_ADMISSION", "expected 1 to be +0"],
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1 (W3) — RP-06 residual
		// decision→executor admission guard. The governing production branch is
		// the LAST-SYNCHRONOUS-POINT revalidation in the runtime's
		// `executePreparedTool`: when the host's synchronous admission guard
		// (`ToolApprovalResult.admissionRevalidation`) reads false, the runtime
		// fails closed (`host_policy_denied`, executor never invoked). Bypassing
		// ONLY its consumption reproduces the known stale admission: the
		// automatic ALLOW composed before an ALL removal (P5a) enters the
		// executor anyway (admissions 1 instead of 0).
		id: "PM-M06-ADMISSION",
		families: ["M06"],
		defect: "synchronous pre-admission revalidation guard bypassed (stale automatic ALLOW admitted after bound-authority loss)",
		file: AA01C3C4_AGENTS_SOURCE_RUNTIME,
		from: "\t\t} else if (prepared.admissionRevalidation && !prepared.admissionRevalidation()) {",
		to: "\t\t} else if (false && prepared.admissionRevalidation && !prepared.admissionRevalidation()) {",
		suite: AA01C3C4_R11P5_SUITE,
		designatedCase: "R11-P5a",
		expectedTokens: ["RP06_LATE_REVOKE_STALE_ADMISSION", "expected 1 to be +0"],
		vitestConfig: AA01C3C4_AGENTS_SOURCE_CONFIG,
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1 (W3) — RP-06 ABA
		// discriminator. The bound-authority write generation equality is the
		// ONLY clause that separates "authority stayed live" from
		// "authority lost and re-enabled to the same value" (same owner session,
		// same epoch, override "all" again). Disabling ONLY that comparison
		// keeps P5a/P5b/P5c green (same owner/epoch/override predicates still
		// fire) and makes the nonterminal ABA half of R11-P5d admit the stale
		// pre-loss decision (admissions 1 instead of 0).
		id: "PM-M06-ABA",
		families: ["M06"],
		defect: "bound-authority generation comparison disabled (loss-then-re-enable ABA stale decision admitted)",
		file: AA01C3C4_SDK_CONTROLLER_SOURCE,
		from: "\t\t\t\t\t\t\t(options.getAuthorityGeneration?.() ?? guardGeneration) === guardGeneration",
		to: "\t\t\t\t\t\t\ttrue",
		suite: AA01C3C4_R11P5_SUITE,
		designatedCase: "R11-P5d",
		expectedTokens: ["RP06_ABA_STALE_ADMISSION", "expected 1 to be +0"],
		vitestConfig: AA01C3C4_AGENTS_SOURCE_CONFIG,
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
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 — RP-11 LATER-REVIVAL effect.
		// The governing production guard is the consumed no-op for a BOUND
		// approval decision that did NOT settle a live pending occurrence
		// (no slot / stale after settlement) in the follow-up coordinator: it
		// must NOT fall through into ask-question settlement, follow-up
		// queueing or resume. Disabling it lets a delayed bound YES(A) with no
		// live slot be promoted into the generic follow-up queue.
		id: "PM-M12",
		families: ["M12"],
		defect: "stale bound approval decision with no live pending slot falls through into generic follow-up queueing (consumed no-op route guard disabled)",
		file: "apps/vscode/src/sdk/sdk-followup-coordinator.ts",
		from: "\t\tif (isBoundApprovalDecisionResponse(askResponse, approvalRequestId)) {",
		to: "\t\t// MUTATION PM-M12: stale bound decision is no longer a consumed no-op\n\t\tif (false) {",
		suite: AA01C3C4_P09_SUITE,
		designatedCase: "A09-10",
		expectedTokens: ["RP11_STALE_BOUND_RESPONSE_ROUTE"],
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 — RP-12 IMMUTABLE OCCURRENCE
		// IDENTITY. The host mints the occurrence identity from
		// session + epoch + monotonic messageTs + toolCallId. Dropping the
		// fresh per-occurrence messageTs turns the identity into a REUSE of the
		// stable key, so a second lawful occurrence with the SAME toolCallId
		// mints the SAME approvalRequestId and the old token is no longer
		// refused.
		id: "PM-M16",
		families: ["M16"],
		defect: "occurrence identity drops the fresh host-minted messageTs (identity reuse of the stable toolCallId key)",
		file: AA01C3C4_IDENTITY_SOURCE,
		from: "\tconst parts = [input.sessionId, String(input.epoch), String(input.messageTs), input.toolCallId]",
		to: "\t// MUTATION PM-M16: identity reuses the stable key (messageTs dropped)\n\tconst parts = [input.sessionId, String(input.epoch), input.toolCallId]",
		suite: AA01C3C4_P09_SUITE,
		designatedCase: "A09-11",
		expectedTokens: ["RP12_FRESH_HOST_IDENTITY"],
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1 — RP-09 same-stream
		// identity collapse. The governing production predicate is the
		// complete-tool-call occurrence key selection in the `tool-call-delta`
		// stream assembly: occurrence identity IS the `toolCallId`. The
		// mutation replaces ONLY that key selection with input-text coalescing,
		// so two distinct complete tool calls with byte-identical input in ONE
		// model response collapse into ONE occurrence. The fallback for events
		// without an `input` (partial inputText chunks) is preserved.
		id: "PM-M09",
		families: ["M09"],
		defect: "complete tool-call occurrence identity collapsed to input text (same-stream distinct toolCallIds with identical input coalesce into one occurrence)",
		file: AA01C3C4_AGENTS_SOURCE_RUNTIME,
		from: "\t\t\t\t\t\tconst key =\n\t\t\t\t\t\t\tevent.toolCallId ?? `tool_${event.index ?? nextToolIndex}`;",
		to: "\t\t\t\t\t\t// MUTATION PM-M09: key complete tool-call occurrences by input text\n\t\t\t\t\t\tconst key =\n\t\t\t\t\t\t\tevent.input !== undefined\n\t\t\t\t\t\t\t\t? `input_${JSON.stringify(event.input)}`\n\t\t\t\t\t\t\t\t: (event.toolCallId ?? `tool_${event.index ?? nextToolIndex}`);",
		suite: AA01C3C4_P09_SUITE,
		designatedCase: "A09-9",
		expectedTokens: ["RP09_SAME_STREAM_DISTINCT_OCCURRENCE_COUNT"],
		vitestConfig: AA01C3C4_AGENTS_SOURCE_CONFIG,
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4 (W1) — RP-10 / frozen family M10.
		// Frozen M10 ("present-but-unbound evidence record accepted") maps to the
		// production V1 evidence-context binding of the OPERAND identity in the
		// real command-policy consumer: the per-command operand-identity loop
		// rejects evidence whose operand does not equal the command's extracted
		// operand. Disabling ONLY that identity comparison accepts evidence for a
		// different operand (operand substitution) -> X14-4a grants instead of
		// failing closed with host_workspace_realpath_authority.
		id: "PM-M10",
		families: ["M10"],
		defect: "operand identity binding in the command-policy evidence-context gate disabled (substituted operand evidence accepted)",
		file: AA01C3C4_CORE_COMMAND_POLICY_SOURCE,
		from: "\t\t\t\t\tif (actual !== expected) {",
		to: "\t\t\t\t\tif (false) {",
		suite: AA01C3C4_C5_SUITE,
		designatedCase: "X14-4a:",
		expectedTokens: ["X14_4A_OPERAND_SUBSTITUTION_MUST_NOT_GRANT"],
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4 (W1) — RP-10 / frozen family M18.
		// Frozen M18 ("EvidenceBound ignores the canonical root identity") maps to
		// the production V1 root-identity binding loop: the evidence's roots must
		// equal the current authorization's workspaceRoots byte-for-byte. Disabling
		// ONLY that element comparison accepts evidence bound to a different root
		// set (root substitution) -> X14-4b grants instead of failing closed.
		id: "PM-M18",
		families: ["M18"],
		defect: "canonical root identity binding in the command-policy evidence-context gate disabled (root substitution accepted)",
		file: AA01C3C4_CORE_COMMAND_POLICY_SOURCE,
		from: "\t\t\t\t\tif (auth.workspaceRoots[i] !== evidence.roots[i]) {",
		to: "\t\t\t\t\tif (false) {",
		suite: AA01C3C4_C5_SUITE,
		designatedCase: "X14-4b:",
		expectedTokens: ["X14_4B_ROOT_SUBSTITUTION_MUST_NOT_GRANT"],
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W1) — RP-15 / mandatory Seatbelt
		// obligation. RP-15 carries NO proof family in the frozen contract, so
		// this variant is registered with an EMPTY family list (an extra
		// concrete protection, not an invented proof family).
		//
		// The governing production predicate is the executor-side obligation
		// projection in the real `evaluateCommandToolApprovalWithPlan`: the
		// typed `mandatorySeatbeltExecution` flag is `true` iff the canonical
		// lattice emitted `host_mode_all_seatbelt_required`. Dropping ONLY that
		// projection (forcing the flag to `false`) makes the runtime-supplied
		// obligation absent at the real manager consumer, so the
		// seatbelt-required-but-unavailable refusal never fires and the
		// post-authorization availability break reaches the host shell.
		id: "PM-RP15-OBLIGATION",
		families: [],
		defect: "executor-side mandatory Seatbelt obligation projection dropped (typed flag forced false)",
		file: AA01C3C4_POLICY_SOURCE,
		from: '\t\tapproved: result.decision.kind === "allow",\n\t\tdecision: result.decision,\n\t\texecutionPlan,\n\t\tmandatorySeatbeltExecution: result.decision.source === "host_mode_all_seatbelt_required",',
		to: '\t\tapproved: result.decision.kind === "allow",\n\t\tdecision: result.decision,\n\t\texecutionPlan,\n\t\tmandatorySeatbeltExecution: false,',
		suite: AA01C3C4_C5_SUITE,
		designatedCase: "SP-S02-BARRIER",
		expectedTokens: ["SP_S02_BARRIER_DECISION_OBLIGATION_TYPED"],
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W1) — RP-15 / mandatory Seatbelt
		// obligation ENFORCEMENT at the real manager consumer. The governing
		// production guard is the top-of-`start()` availability gate: when the
		// runtime-issued obligation is present and the operator's availability
		// input resolves to `undefined`, the command MUST NOT fall through to
		// the unsandboxed host shell. Disabling ONLY that availability refusal
		// (the obligation flag itself stays `true`) lets the post-authorization
		// availability break reach a host-shell spawn: 1 supervisor instead of 0.
		id: "PM-RP15-UNAVAILABLE",
		families: [],
		defect: "manager seatbelt-required-but-unavailable refusal disabled (obligated command falls through to host-shell fallback)",
		file: "apps/vscode/src/sdk/command-job-manager.ts",
		from: "\t\tif (mandatorySeatbeltExecution && resolveExperimentalSandboxMode() === undefined) {",
		to: "\t\tif (false && mandatorySeatbeltExecution && resolveExperimentalSandboxMode() === undefined) {",
		suite: AA01C3C4_C5_SUITE,
		designatedCase: "SP-S02-BARRIER",
		expectedTokens: ["SP_S02_BARRIER_NO_HOST_SHELL_FALLBACK"],
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W1) — RP-17 / required hardened
		// plan CONSUMPTION. The governing production seam is the `@cline/agents`
		// runtime's structural enforcement of the execution-plan contract: it
		// adopts the hardened `transformedInput` and NEVER the raw model input.
		// Deleting ONLY that adoption lets the raw `git diff --stat` reach the
		// real selected run_commands tool and the real manager (no raw-command
		// substitution guard fires downstream).
		id: "PM-RP17-CONSUME",
		families: [],
		defect: "runtime adoption of the required hardened plan transformedInput removed (raw model command substituted)",
		file: AA01C3C4_AGENTS_SOURCE_RUNTIME,
		from: "\t\t\t\t\tinput = approval.executionPlan.transformedInput;",
		to: "\t\t\t\t\t// MUTATION PM-RP17-CONSUME: raw model input is used instead of the hardened transformed input",
		suite: AA01C3C4_C5_SUITE,
		designatedCase: "RP-17:",
		expectedTokens: ["RP17_RAW_COMMAND_NOT_SUBSTITUTED"],
		vitestConfig: AA01C3C4_AGENTS_SOURCE_CONFIG,
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W1) — RP-17 / invalid required
		// plan VETO. The governing production guard is the fail-closed branch in
		// the real evaluator: when a safe execution profile is required and the
		// plan could NOT be constructed, the verdict MUST be an absorbing DENY
		// (`execution_plan_invalid`). Disabling ONLY that veto returns the
		// underlying ALLOW with no plan, so the runtime admits the operation
		// without a hardened plan (0 -> 1 SDK admissions, ordinary YES inert lost).
		id: "PM-RP17-VETO",
		families: [],
		defect: "required-hardened-plan invalid-plan veto disabled (ALLOW returned with no plan instead of execution_plan_invalid DENY)",
		file: AA01C3C4_POLICY_SOURCE,
		from: "\tif (requiresPlan && !executionPlan) {",
		to: "\tif (false && requiresPlan && !executionPlan) {",
		suite: AA01C3C4_C5_SUITE,
		designatedCase: "X04-1",
		expectedTokens: ["RP17_INVALID_REQUIRED_PLAN_VETO"],
		vitestConfig: AA01C3C4_AGENTS_SOURCE_CONFIG,
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W2) — RP-16 / typed per-command
		// create-only root isolation. RP-16 carries NO proof family
		// (families: []), so this is an extra concrete protection.
		//
		// The governing production predicate is the PER-COMMAND derivation in
		// `buildCommandExecutionPlan`: each plan entry derives its capability
		// from ITS OWN evaluated command (matched rule source + that entry's
		// normalized argv). The mutation derives entry i's capability from
		// entry 0 instead, so in a mixed plan [reviewed /usr/bin/mktemp -d,
		// lawful ordinary neighbor] the neighbor receives the SAME typed
		// filesystem-create-only root as the reviewed command (leak to the
		// neighbor).
		id: "PM-RP16-LEAK",
		families: [],
		defect: "per-command create-only capability derived from entry 0 instead of the entry's own evaluated command (typed root leaks to a lawful neighbor)",
		file: AA01C3C4_CORE_COMMAND_EXECUTION_PLAN_SOURCE,
		from: '\t\tif (\n\t\t\thostAuthorization !== undefined &&\n\t\t\tevaluated.matchedRuleSource === "host_safe_mktemp_default_temp"\n\t\t) {\n\t\t\tconst resolvedExec = resolveExecutableRealpath(original);\n\t\t\tconst cap = buildFilesystemCreateOnlyCapabilityForCommand({\n\t\t\t\tevaluated,\n\t\t\t\thostAuthorization,\n\t\t\t\tresolvedExecutableRealpath: resolvedExec,\n\t\t\t});\n\t\t\texecutionCapability = cap;',
		to: '\t\tif (\n\t\t\thostAuthorization !== undefined &&\n\t\t\tperCommand[0]?.matchedRuleSource === "host_safe_mktemp_default_temp"\n\t\t) {\n\t\t\tconst resolvedExec = resolveExecutableRealpath(normalized[0]!);\n\t\t\tconst cap = buildFilesystemCreateOnlyCapabilityForCommand({\n\t\t\t\tevaluated: perCommand[0]!,\n\t\t\t\thostAuthorization,\n\t\t\t\tresolvedExecutableRealpath: resolvedExec,\n\t\t\t});\n\t\t\texecutionCapability = cap;',
		suite: AA01C3C4_C5_SUITE,
		designatedCase: "S04d",
		expectedTokens: ["PER_COMMAND_CAPABILITY_LEAK"],
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W2) — RP-18 / temporary-root
		// snapshot freshness. RP-18 carries NO proof family (families: []).
		//
		// The governing production predicate is the expiry filter in the fresh
		// read of the persisted temporary-external-path authority list: an
		// entry whose `expiresAt` is not strictly in the future (including the
		// exact expiry boundary) is DROPPED. Disabling ONLY that expiry clause
		// accepts a stale/expired root as active authority, so the fresh read
		// no longer drops it (0 auto-admissions -> auto-admitted ALLOW).
		id: "PM-RP18-EXPIRY",
		families: [],
		defect: "temporary-authority expiry filter disabled (expired/exact-boundary root accepted as active authority)",
		file: "apps/vscode/src/shared/storage/temporaryExternalPathAuthorities.ts",
		from: "\t\tif (now >= expiryMs) continue",
		to: "\t\tif (false && now >= expiryMs) continue",
		suite: AA01C3C4_C5_SUITE,
		designatedCase: "T02",
		expectedTokens: ["RP18_INACTIVE_ROOT_MUST_NOT_AUTO_ADMIT"],
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W2) — RP-18 / single-snapshot
		// coherence. The governing production seam is the SINGLE SNAPSHOT in
		// `buildSdkControllerResolveHostAuthorization`: the fresh read happens
		// ONCE and that exact snapshot is threaded into BOTH the path-evidence
		// builder AND the host authorization. Re-reading the authority list
		// AFTER the async path-evidence await breaks snapshot coherence: the
		// decision uses live post-await roots while the evidence fact used the
		// pre-await snapshot (a change/expiry during the await changes the
		// decision instead of being ignored for this occurrence).
		id: "PM-RP18-SNAPSHOT",
		families: [],
		defect: "single-snapshot threading broken (temporary roots re-read after the path-evidence await; decision diverges from the evidence snapshot)",
		file: AA01C3C4_SDK_CONTROLLER_SOURCE,
		from: "\t\t\t\ttemporaryExternalCanonicalRoots: activeTempRoots,",
		to: "\t\t\t\ttemporaryExternalCanonicalRoots: options.resolveActiveTemporaryExternalCanonicalRoots(),",
		suite: AA01C3C4_C5_SUITE,
		designatedCase: "T04",
		expectedTokens: ["RP18_DECISION_USES_PRE_AWAIT_SNAPSHOT"],
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1 (W1) — RP-19 / parser-fallback
		// provenance gate. RP-19 carries NO proof family in the frozen contract
		// (proofFamilies: []), so this variant is registered with an EMPTY family
		// list (an extra concrete protection, not an invented proof family).
		//
		// The governing production predicate is `verifySourceBinding` in the real
		// structured command-risk consumer: the parsed result's `sourceSha256` must
		// equal the SHA-256 of the joined source actually classified. Disabling
		// ONLY that digest comparison accepts a parser result that does NOT prove
		// it parsed the command under evaluation (wrong provenance substitution) ->
		// X14-3p (safe-only persisted, real selected callback, wrong digest benign
		// AST) promotes instead of staying ASK with zero admissions.
		id: "PM-RP19",
		families: [],
		defect: "parser-result provenance digest binding disabled in the structured command-risk consumer (mismatched sourceSha256 accepted)",
		file: AA01C3C4_CORE_STRUCTURED_COMMAND_RISK_SOURCE,
		from: "\tif (parserResult.sourceSha256 !== expected) {",
		to: "\tif (false) {",
		suite: AA01C3C4_C5_SUITE,
		designatedCase: "X14-3p:",
		expectedTokens: ["X14_3P_PROVENANCE_DIGEST_MISMATCH_MUST_NOT_GRANT"],
	},
	{
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1 — RP-13 / frozen family M19.
		// The governing production predicate is the webview publication revision
		// guard in `applyStateSnapshot`: an older/equal snapshot version only
		// advances the seq-gated turnState (`applyTurnState`) and NEVER rewrites
		// the committed transcript. The mutation replaces ONLY that guarded
		// return with a wholesale `resetTo(snapshotEpoch, snapshotMessages, ...)`
		// of the stale snapshot, so a stale publication overwrites the committed
		// state (the abstract M19 defect). The edit anchor occurs exactly once in
		// the current source; original/mutant SHA-256 are recomputed from bytes.
		// The witness lives in the committed webview workspace and is driven
		// through the registered `rp13-webview-pair` adapter.
		id: "PM-M19",
		families: ["M19"],
		defect:
			"stale publication ignores the publication revision guard and overwrites the committed state (applyStateSnapshot resets to the snapshot instead of only advancing the seq-gated turnState)",
		file: AA01C3C4_RP13_REDUCER_SOURCE,
		from: '\tif (snapshotVersion !== 0 && snapshotVersion <= state.stateVersion) {\n\t\t// A newer (or equal) snapshot already applied for the transcript — but a turnState with a\n\t\t// higher seq may still need to move the UI forward, so don\'t bail before the seq gate.\n\t\treturn applyTurnState(state, snapshotTurnState)\n\t}',
		to: "\tif (snapshotVersion !== 0 && snapshotVersion <= state.stateVersion) {\n\t\t// MUTATION PM-M19: stale publication ignores the revision guard and overwrites committed state\n\t\treturn resetTo(snapshotEpoch, snapshotMessages, snapshotVersion, snapshotTurnState)\n\t}",
		suite: AA01C3C4_RP13_SUITE,
		designatedCase: "QP-3",
		expectedTokens: ["stale F1_M_pending: settled revision conserved"],
		webviewAdapter: AA01C3C4_RP13_WEBVIEW_ADAPTER,
	},
]

/** The registered production-mutant identity roster (derived: one registry). */
export const AA01C3C4_PRODUCTION_MUTANT_IDS: readonly string[] = AA01C3C4_PRODUCTION_VARIANTS.map((v) => v.id)

/** The registered proof-family coverage, in first-seen order. */
export const AA01C3C4_PRODUCTION_MUTANT_FAMILIES: readonly string[] = [
	...new Set(AA01C3C4_PRODUCTION_VARIANTS.flatMap((v) => v.families)),
]
