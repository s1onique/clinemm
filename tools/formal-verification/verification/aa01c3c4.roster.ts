/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4 — FROZEN DECLARATIVE CORRESPONDENCE ROSTER.
 *
 * The ONE authority for the consolidated P01–P16 + auxiliary-control production
 * correspondence. Every row binds:
 *   * its independent EXPECTED property (never the intended count);
 *   * its exact case identities (suite + title prefix; the producer requires
 *     EXACTLY ONE executed, PASSED assertion per identity);
 *   * its disposition class (established real production seam / actual-guard
 *     exclusion / abstract-only exclusion).
 *
 * The producer (`aa01c3c4.correspondence.ts`) derives EVERY row verdict from the
 * ACTUAL named assertions of a FRESH vitest run; a skipped, failed, missing or
 * duplicated case cannot carry a row.
 */

export type AaDisposition =
	| "ESTABLISHED_REAL_PRODUCTION_SEAM"
	| "EXCLUDED_BY_ACTUAL_GUARD"
	| "ABSTRACT_ONLY_EXCLUSION"

export interface AaCaseRef {
	/** Key into AA01_SUITES. */
	readonly suite: AaSuiteKey
	/**
	 * Exact frozen case identity token of the checked-in witness (e.g. `E01-A`,
	 * `P04-A/C-DENY-A`). Matched with the shared interpreter's COMPLETE-TOKEN
	 * rule against the exact registered suite path: the title must equal the
	 * token or continue with an explicit delimiter (`:`, whitespace, dash), so
	 * `P04-A` never matches `P04-A/C-DENY-A` and `X14-2` never matches `X14-2b`.
	 */
	readonly caseId: string
}

export interface AaRowSpec {
	readonly id: string
	readonly kind: "required" | "control"
	readonly disposition: AaDisposition
	/** Independent expected property the row must establish. */
	readonly property: string
	readonly cases: readonly AaCaseRef[]
	/** True when the row additionally requires the incumbent paired projection runner. */
	readonly pairedProjection?: boolean
}

export type AaSuiteKey =
	| "e01a"
	| "response"
	| "revocation"
	| "p09"
	| "r11p"
	| "background"
	| "c5"
	| "lifecycle"
	| "queue"

export type AaConfigKey = "default" | "agents-source" | "queue"

export interface AaSuiteSpec {
	readonly path: string
	readonly config: AaConfigKey
}

export const AA01_SUITES: Record<AaSuiteKey, AaSuiteSpec> = {
	e01a: {
		path: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c2.e01a-executor-witness.test.ts",
		config: "default",
	},
	response: {
		path: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2.response-ownership.host.test.ts",
		config: "default",
	},
	revocation: {
		path: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3.host-authority-revocation.host.test.ts",
		config: "default",
	},
	p09: {
		path: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.p09-readmission.host.test.ts",
		config: "agents-source",
	},
	r11p: {
		path: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.r11p-parser-boundary.host.test.ts",
		config: "agents-source",
	},
	background: {
		path: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4.background-terminal-ingress.host.test.ts",
		config: "default",
	},
	c5: {
		path: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts",
		config: "agents-source",
	},
	lifecycle: {
		path: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2-c2.approval-lifecycle.host.test.ts",
		config: "default",
	},
	queue: {
		path: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts",
		config: "queue",
	},
}

/**
 * Registered execution configurations. A raw report is accepted ONLY for the
 * exact config path and cwd registered for its group:
 *
 *   - `default`       — the ordinary `apps/vscode` config, for suites that truly use it;
 *   - `agents-source` — the incumbent cross-package source-binding config for the
 *     source-bound runtime/authority witnesses (`AA01C3C4_SOURCE_BOUND_SUITES`:
 *     p09, r11p, c5), so the selected `@cline/agents` SOURCE executes and never the
 *     authoritative prebuilt dist;
 *   - `queue`         — the incumbent real-core authentic-queue config, which
 *     selects the real `@cline-internal/core` host/queue/Elm authority.
 */
export interface AaConfigSpec {
	readonly configPath: string
	readonly cwd: string
}

export const AA01_CONFIGS: Record<AaConfigKey, AaConfigSpec> = {
	default: { configPath: "apps/vscode/vitest.config.ts", cwd: "apps/vscode" },
	"agents-source": { configPath: "apps/vscode/vitest.config.aa01-agents-source.ts", cwd: "apps/vscode" },
	queue: { configPath: "apps/vscode/vitest.config.aa01c3c3c4c1.ts", cwd: "apps/vscode" },
}

/** Case identity normalizer: frozen tokens carry no delimiter suffix. */
const caseToken = (raw: string): string => raw.trim().replace(/:+$/, "").trim()

const e01a = (caseId: string): AaCaseRef => ({ suite: "e01a", caseId: caseToken(caseId) })
const response = (caseId: string): AaCaseRef => ({ suite: "response", caseId: caseToken(caseId) })
const revocation = (caseId: string): AaCaseRef => ({ suite: "revocation", caseId: caseToken(caseId) })
const p09 = (caseId: string): AaCaseRef => ({ suite: "p09", caseId: caseToken(caseId) })
const r11p = (caseId: string): AaCaseRef => ({ suite: "r11p", caseId: caseToken(caseId) })
const background = (caseId: string): AaCaseRef => ({ suite: "background", caseId: caseToken(caseId) })
const c5 = (caseId: string): AaCaseRef => ({ suite: "c5", caseId: caseToken(caseId) })
const lifecycle = (caseId: string): AaCaseRef => ({ suite: "lifecycle", caseId: caseToken(caseId) })
const queue = (caseId: string): AaCaseRef => ({ suite: "queue", caseId: caseToken(caseId) })

/** Exact frozen model identity (unchanged; never edited by this ACT). */
export const AA01_MODEL_SHA256 = "31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3"
export const AA01_MODEL_PATH = "tools/formal-verification/verification/aa01.auto-approval-authority.dfy"

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2 — FROZEN SIX-SCOPE SUBPROPERTY REGISTRY.
 *
 * The ONE authority for the six scope subproperties the FULL canonical
 * correspondence layer must carry as independent invocation-bound raw scope
 * records. Each entry binds:
 *   * the exact registered SP id (from AA01C3C4C1_REQUIRED_SUBPROPERTIES);
 *   * its frozen PARENT correspondence row;
 *   * the exact committed witness suite that produces its raw report bytes;
 *   * the exact frozen case-identity tokens the raw report must carry.
 *
 * The canonical correspondence producer emits one `SCOPE` record per SP id in
 * the SAME fresh invocation; the canonical gate re-parses the raw report bytes
 * and re-derives every required case join itself (a scope PASS string, a row
 * PASS or a rehashed sidecar is never acceptance). The explicitly limited
 * `validateAa01CorrespondenceScope` rows-only diagnostic is NOT promoted.
 */
export interface AaScopeSpec {
	readonly id: string
	readonly parentRow: string
	readonly witnessSuite: string
	readonly requiredCases: readonly string[]
}

export const AA01_SCOPE_REGISTRY: readonly AaScopeSpec[] = [
	{
		id: "SP-X14-3D-REAL-PARSER",
		parentRow: "P14",
		witnessSuite: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts",
		requiredCases: ["X14-3d-real", "X14-3p"],
	},
	{
		id: "SP-S02-BARRIER",
		parentRow: "C-SEATBELT",
		witnessSuite: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts",
		requiredCases: ["SP-S02-BARRIER", "RP-17"],
	},
	{
		id: "SP-MKT-ROOT-DOWNSTREAM",
		parentRow: "C-MKTEMP-EVIDENCE-SCOPE",
		witnessSuite: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c6.sp-mkt-root-downstream.host.test.ts",
		requiredCases: ["MKT-D1", "MKT-D2", "MKT-D3", "MKT-D4"],
	},
	{
		id: "SP-AUTO-IDENTITY-ORDER",
		parentRow: "P09",
		witnessSuite:
			"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c2-c3-c1.sp-identity-order.host.test.ts",
		requiredCases: ["SP-AIO-1", "SP-AIO-2", "SP-AIO-3", "SP-AIO-4", "SP-AIO-5", "SP-AIO-6"],
	},
	{
		id: "SP-QUEUE-PROJECTION-JOIN",
		parentRow: "P15",
		witnessSuite:
			"apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1-c2-c3-c3-c1.rp13-publication.consumer.test.tsx",
		requiredCases: ["QP-1", "QP-2", "QP-3", "QP-4", "QP-5"],
	},
	{
		id: "SP-P06-A2-A7-SCOPE",
		parentRow: "P06",
		witnessSuite: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts",
		requiredCases: ["S04a", "S04c", "X04-4"],
	},
]

/** Exact set of registered SP scope ids, in registry order. */
export const AA01_SCOPE_IDS: readonly string[] = AA01_SCOPE_REGISTRY.map((s) => s.id)

/** The registered suite key set the producer must execute. */
export const AA01_ROSTER_SUITE_KEYS: readonly AaSuiteKey[] = Object.keys(AA01_SUITES) as AaSuiteKey[]

/** Repo-relative suite paths, deduplicated, sorted. */
export const AA01_ROSTER_SUITE_PATHS: readonly string[] = [...new Set(Object.values(AA01_SUITES).map((s) => s.path))].sort()

const REQUIRED_ROWS_A: readonly AaRowSpec[] = [
	{
		id: "P01",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"DEFAULT persisted manual base + bound task ALL yields allow, no own pending and exactly one executor invocation without any response",
		cases: [e01a("E01-A:")],
	},
	{
		id: "P02",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"ALL + default persisted manual base + ordinary read-only shapes (head, ls, cat, grep) each invoke exactly once with distinct occurrences and no pending",
		cases: [e01a("P02-A:")],
	},
	{
		id: "P03",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"model requires_approval=true advisory hint cannot defeat a valid ALL; allow, no own pending, one invocation",
		cases: [e01a("P03-A:")],
	},
	{
		id: "P04",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"hard DENY / invalid hardened plan / catastrophic floor under ALL refuses before any invocation and an ordinary response cannot override it",
		cases: [
			e01a("P04-A/C-DENY-A"),
			e01a("P04-B:"),
			e01a("P04-C:"),
			c5("X04-1:"),
			c5("X04-4:"),
			c5("S04a:"),
		],
	},
	{
		id: "P05",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"manual mode: real owned pending; matching YES invokes once, matching NO settles rejected with zero invocations, NonAnswer keeps it pending, a later YES for a settled rejection is inert",
		cases: [
			e01a("E01-A-NEG"),
			e01a("E01-A-YES"),
			e01a("P05-A:"),
			e01a("P05-A/P09-A"),
			c5("S04c:"),
			response("R16-1:"),
		],
	},
	{
		id: "P06",
		kind: "required",
		disposition: "ABSTRACT_ONLY_EXCLUSION",
		property:
			"abstract BlockedAsk/ESatisfy separate authority has no distinct production ingress; adjacent hard-deny/no-pending/response-inert controls execute instead",
		cases: [e01a("P04-A/C-DENY-A"), c5("S04a:"), c5("S04c:"), c5("X04-4:")],
	},
	{
		id: "P07",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"actual task-mode change and restore: ALL -> manual ASK (zero) -> ALL allows once with no stale carry",
		cases: [
			e01a("P07-A:"),
			revocation("P07-1"),
			revocation("P07-2"),
			revocation("P07-3"),
			revocation("P07-4"),
		],
	},
	{
		id: "P08",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"stale task/owner/epoch binding and switches cannot carry authority or settle a foreign pending; matching session/interaction owner enforced",
		cases: [
			e01a("P08-A:"),
			e01a("P08-B/A2"),
			response("R16-2:"),
			response("R16-3:"),
			response("ID-FOREIGN"),
			revocation("R11-3"),
			revocation("L1-H"),
			revocation("L2-H"),
			revocation("L3-H"),
			lifecycle("L1 real task switch"),
			lifecycle("L2 teardown/reset"),
			lifecycle("L3 same logical task"),
			lifecycle("L4 in-flight"),
		],
	},
	{
		id: "P09",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"duplicate response / same-occurrence retry at the admission boundary emits at most one invocation, with stable key substitution refused",
		cases: [
			e01a("P09-B:"),
			response("ID-CARDINALITY:"),
			p09("A09-2 "),
			p09("A09-3"),
			p09("A09-6"),
			lifecycle("same occurrence cannot"),
			lifecycle("rejected terminal"),
		],
	},
]

const REQUIRED_ROWS_B: readonly AaRowSpec[] = [
	{
		id: "P10",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"distinct occurrences with identical command text each dispatch exactly once; no fingerprint-only coalescing",
		cases: [e01a("P10-A:"), p09("A09-7"), lifecycle("two genuinely distinct")],
	},
	{
		id: "P11",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"pre-dispatch revoke/cancel/owner-switch/owner-rebind invalidates the pending or grant; post-dispatch revocation conserves the dispatched occurrence",
		cases: [
			e01a("P11-B:"),
			revocation("R11-1 "),
			revocation("R11-2 "),
			revocation("R11-3"),
			revocation("R11-4 "),
			revocation("R11-5 "),
			r11p("R11-P1 "),
			r11p("R11-P1b"),
			r11p("R11-P2 "),
			r11p("R11-P3 "),
			r11p("R11-P3b"),
			r11p("R11-P4 "),
			r11p("R11-P4b"),
			r11p("R11-P5 "),
			p09("A09-5"),
		],
	},
	{
		id: "P12",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"completed prior background job terminalizes through the real manager/receipt/Elm/host-queue path; a subsequent eligible command admits once with no inherited pending or ASK",
		cases: [
			background("B12-1"),
			background("B12-2"),
			background("B12-3"),
			background("B12-5"),
			queue("Q12-1"),
			queue("Q12-4"),
		],
	},
	{
		id: "P13",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"a lawful independent pending survives another eligible auto-dispatch / terminal publication, or is structurally excluded by the actual host-queue serialization guard with a real neighbouring control",
		cases: [
			background("B13-1"),
			background("B13-2"),
			background("B13-4"),
			background("B13-5"),
			queue("Q12-2"),
			queue("Q13-1/Q13-2"),
			queue("Q13-3"),
		],
	},
	{
		id: "P14",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"missing/invalid/outside/symlink/substituted facts, roots, cwd or operands fail closed; parser fallback never escalates; a valid authenticated parser route preserves the hardened plan",
		cases: [
			e01a("P14-A/C-PATH-OUTSIDE-A"),
			e01a("P14-B/C-PATH-MISSING"),
			e01a("P14-C:"),
			e01a("A7-B:"),
			c5("X14-1b:"),
			c5("X14-2:"),
			c5("X14-3a:"),
			c5("X14-3b:"),
			c5("X14-3c:"),
			c5("X14-3be:"),
			c5("X14-3d:"),
			c5("X14-4a:"),
			c5("X14-4b:"),
			c5("X14-4c:"),
			c5("X14-4d:"),
			c5("T01:"),
			c5("T01b:"),
			c5("T02:"),
			c5("T04:"),
		],
	},
	{
		id: "P15",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"production host adapter and the actual committed webview projection agree on effective scope and owned disposition, with producer source+run identity and negative-control rejection",
		cases: [],
		pairedProjection: true,
	},
	{
		id: "P16",
		kind: "required",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"a fresh subsequent occurrence after reject/cancel/manual settlement remains admissible with new identity and no stale interaction",
		cases: [
			e01a("P16-A:"),
			e01a("P05-A/P09-A"),
			response("R16-4:"),
			p09("A09-4"),
			p09("A09-2b"),
			lifecycle("rejected terminal"),
		],
	},
]

const CONTROL_ROWS: readonly AaRowSpec[] = [
	{
		id: "C-SAFE-ONLY",
		kind: "control",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"persisted safe-only base allows a safe shape through the executor boundary with one invocation (legitimate manual-base behaviour preserved)",
		cases: [e01a("C-SAFE-ONLY-A"), c5("MKT-2c-ii:"), c5("X04-3a:"), c5("X14-1b:")],
	},
	{
		id: "C-MANUAL-NO-OVERRIDE",
		kind: "control",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"manual base with no bound override is a genuine live ASK with zero auto-admission",
		cases: [
			e01a("E01-A-NEG"),
			revocation("P07-1"),
			revocation("P07-3"),
			c5("S04c:"),
			c5("X14-1b:"),
			c5("MKT-2c-i:"),
		],
	},
	{
		id: "C-DENY",
		kind: "control",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property: "hard DENY stays absorbing under ALL with zero invocations",
		cases: [e01a("P04-A/C-DENY-A"), c5("X04-1:"), c5("X04-4:"), c5("S04a:")],
	},
	{
		id: "C-SEATBELT",
		kind: "control",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"conditional Seatbelt obligation is host-issued, per-command and fail-closed at the real manager; no host-shell fallback",
		cases: [
			e01a("C-SEATBELT:"),
			c5("S01:"),
			c5("S01b:"),
			c5("S02:"),
			c5("S03a:"),
			c5("S03b:"),
			c5("S04b:"),
			c5("S04d:"),
		],
	},
	{
		id: "C-PATH-MISSING",
		kind: "control",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property: "missing in-workspace operand fails closed at host realpath authority",
		cases: [e01a("P14-B/C-PATH-MISSING"), c5("X14-3a:")],
	},
	{
		id: "C-PATH-OUTSIDE",
		kind: "control",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property: "outside-workspace operand and symlink escape fail closed",
		cases: [e01a("P14-A/C-PATH-OUTSIDE-A"), e01a("P14-C:"), c5("X14-2:")],
	},
	{
		id: "C-MKTEMP-EVIDENCE-SCOPE",
		kind: "control",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property:
			"mktemp fact construction is command-tool scoped: reviewed explicit path binds host evidence, bare mktemp ASKs without an unnecessary subprocess, unrelated/non-command/cancel are not probed",
		cases: [
			e01a("C-MKTEMP-EVIDENCE-SCOPE:"),
			c5("MKT-1a:"),
			c5("MKT-1b:"),
			c5("MKT-1c:"),
			c5("MKT-2a:"),
			c5("MKT-2b-i:"),
			c5("MKT-2b-ii:"),
			c5("MKT-2b-iii:"),
			c5("MKT-2b-iv:"),
			c5("MKT-2b-v:"),
			c5("MKT-2c-i:"),
			c5("MKT-2c-ii:"),
			c5("MKT-2c-iii:"),
			c5("MKT-3:"),
		],
	},
	{
		id: "C-BASELINE",
		kind: "control",
		disposition: "ESTABLISHED_REAL_PRODUCTION_SEAM",
		property: "unchanged production baseline remains positive",
		cases: [e01a("W1-REG:"), c5("X14-1:"), revocation("P07-1"), c5("X04-2:")],
	},
]

/** The FROZEN mandatory roster: P01–P16 then the auxiliary controls, in order. */
export const AA01_CORRESPONDENCE_ROWS: readonly AaRowSpec[] = [
	...REQUIRED_ROWS_A,
	...REQUIRED_ROWS_B,
	...CONTROL_ROWS,
]

/** Every row identity, in roster order. */
export const AA01_ROSTER_ROW_IDS: readonly string[] = AA01_CORRESPONDENCE_ROWS.map((r) => r.id)

/** Required P01–P16 identities (the mandatory production correspondence). */
export const AA01_REQUIRED_ROW_IDS: readonly string[] = AA01_CORRESPONDENCE_ROWS.filter((r) => r.kind === "required").map(
	(r) => r.id,
)

