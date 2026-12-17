// ACT-CLINEMM-VTK-TOCA-01-C5 — AUTHORITATIVE CORRESPONDENCE ROSTER (pure data).
//
// Extracted from the correspondence gate so the EXACT scenario / step / bridge
// roster is a side-effect-free module that BOTH the gate and the canonical gate
// regression suite consume. The acceptance registry in `gate/kernels.ts` keeps
// its OWN explicit roster (acceptance must not derive from the producer); the
// regression control asserts the two are equal, so a stale registry fails.

export interface BridgeSpec {
	readonly id: string
	readonly file: string
	readonly tests: number
}

// ---------------------------------------------------------------------------
// 1. AUTHORITATIVE BRIDGE ROSTER (11 files, 18 tests)
// ---------------------------------------------------------------------------
export const BRIDGES: readonly BridgeSpec[] = [
	{ id: "C2", file: "src/sdk/__tests__/vtk-toca-correspondence.c2.bridge.test.ts", tests: 4 },
	{ id: "C01", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c01.generation-fence.bridge.test.ts", tests: 1 },
	{ id: "C03", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c03.intervention-publication.bridge.test.ts", tests: 2 },
	{ id: "C06", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c06.observation-pressure.bridge.test.ts", tests: 1 },
	{ id: "C07", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c07.containment-reconciliation.bridge.test.ts", tests: 1 },
	{ id: "C08", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c08.recovery-allowance.bridge.test.ts", tests: 1 },
	{ id: "C09_COMMIT", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c09.commit-authorization.bridge.test.ts", tests: 2 },
	{ id: "C09_ELM", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c09.elm-hold-reasons.bridge.test.ts", tests: 3 },
	{ id: "C10", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c10.composed-trace.bridge.test.ts", tests: 1 },
	{ id: "C11", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c11.canonical-ownership.bridge.test.ts", tests: 1 },
	{ id: "C12", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c12.no-autonomous-restoration.bridge.test.ts", tests: 1 },
]
export const EXPECTED_TESTS = BRIDGES.reduce((n, b) => n + b.tests, 0)
export const EXPECTED_FILES = BRIDGES.length

// ---------------------------------------------------------------------------
// 2. AUTHORITATIVE SCENARIO / STEP / FIELD / IDENTITY ROSTER (22 scenarios,
//    162 steps). One explicit table — no generic DSL, no replacement gate.
// ---------------------------------------------------------------------------
const PHASES = ["Idle", "Streaming", "Stalled"] as const
const WRITER_TOKENS = [0, 1, 7] as const
const HOLD_NAMES = [
	"active_run",
	"pending_prompt",
	"scheduled_continuation",
	"unconsumed_terminal_observation",
	"running_background_job",
] as const
const OWNER_TOKENS = [0, 1, 2] as const

const nat = (v: string): boolean => /^[0-9]+$/.test(v)
const natIn = (allowed: readonly number[]) => (v: string): boolean => nat(v) && allowed.includes(Number(v))
const oneOf = (allowed: readonly string[]) => (v: string): boolean => allowed.includes(v)
const holdsList = (v: string): boolean => {
	if (v === "") return true
	const body = v.endsWith(",") ? v.slice(0, -1) : v
	if (body === "") return false
	let prev = -1
	for (const t of body.split(",")) {
		const idx = (HOLD_NAMES as readonly string[]).indexOf(t)
		if (idx < 0 || idx <= prev) return false
		prev = idx
	}
	return true
}
export interface FieldRule {
	readonly name: string
	readonly check: (v: string) => boolean
}
const natFields = (...names: string[]): FieldRule[] => names.map((name) => ({ name, check: nat }))

export interface ScenarioSpec {
	readonly categories: readonly string[]
	readonly bridgeId: string
	readonly prefix: string
	readonly scenario: string
	readonly steps: readonly string[]
	/** null means the C2 structured comparator (held-token grammar) governs rows. */
	readonly fields: readonly FieldRule[] | null
	readonly c2Tokens?: readonly number[]
	readonly evidence: "c2" | "prodEvidence" | "commitEvidence" | "outcomes" | "decisions"
}
const range = (n: number): string[] => Array.from({ length: n }, (_, i) => `s${i}`)
export const PREFIX_C2 = "TOCA_C3_BRIDGE_RESULT"
export const C2_ROSTER: ReadonlyArray<{ readonly scenario: string; readonly steps: readonly string[]; readonly tokens: readonly number[] }> = [
	{ scenario: "SCN_RECEIPT_PATH", steps: range(4), tokens: [10] },
	{ scenario: "SCN_SNAPSHOT_PATH", steps: range(4), tokens: [10] },
	{ scenario: "SCN_RECEIPT_FOREIGN", steps: range(4), tokens: [10] },
	{ scenario: "SCN_RECEIPT_WRONG_EVIDENCE", steps: range(4), tokens: [10] },
	{ scenario: "SCN_RECEIPT_DUPLICATE", steps: range(5), tokens: [10] },
	{ scenario: "SCN_UNRELATED_DEBT_CONSERVED", steps: range(4), tokens: [10, 11] },
	{ scenario: "SCN_RECEIPT_STALE_RECEIPT", steps: range(5), tokens: [10, 11] },
	{ scenario: "SCN_RECEIPT_EVIDENCE_MISMATCH", steps: range(5), tokens: [10, 11] },
]
export const SCENARIO_SPECS: readonly ScenarioSpec[] = [
	...C2_ROSTER.map((s) => ({
		categories: ["C04/C05"],
		bridgeId: "C2",
		prefix: PREFIX_C2,
		scenario: s.scenario,
		steps: s.steps,
		fields: null,
		c2Tokens: s.tokens,
		evidence: "c2" as const,
	})),
	{
		categories: ["C01"], bridgeId: "C01", prefix: "TOCA_C4_C01_RESULT", scenario: "SCN_C01_GENERATION_FENCE", steps: range(6),
		fields: [
			{ name: "gen", check: nat },
			{ name: "phase", check: oneOf([...PHASES]) },
			{ name: "writer", check: natIn([...WRITER_TOKENS]) },
		],
		evidence: "prodEvidence",
	},
	{
		categories: ["C03"], bridgeId: "C03", prefix: "TOCA_C4_C03_RESULT", scenario: "SCN_C03_INTERVENTION_PUBLICATION", steps: range(6),
		fields: [
			{ name: "gen", check: nat },
			{ name: "phase", check: oneOf([...PHASES]) },
			{ name: "writer", check: natIn([...WRITER_TOKENS]) },
			{ name: "publishes", check: nat },
			{ name: "reason", check: natIn([0, 1]) },
		],
		evidence: "prodEvidence",
	},
	{
		categories: ["C03"], bridgeId: "C03", prefix: "TOCA_C4_C03_RESULT", scenario: "SCN_C03_NEW_EPISODE_ADMITS", steps: range(4),
		fields: [
			{ name: "gen", check: nat },
			{ name: "phase", check: oneOf([...PHASES]) },
			{ name: "writer", check: natIn([...WRITER_TOKENS]) },
			{ name: "publishes", check: nat },
			{ name: "reason", check: natIn([0, 1]) },
		],
		evidence: "prodEvidence",
	},
	{
		categories: ["C06"], bridgeId: "C06", prefix: "TOCA_C4_C06_RESULT", scenario: "SCN_C06_PRESSURE_RESERVATIONS", steps: range(9),
		fields: natFields("reservations", "protected", "used"),
		evidence: "outcomes",
	},
	{
		categories: ["C07"], bridgeId: "C07", prefix: "TOCA_C4_C07_RESULT", scenario: "SCN_C07_CONTAINMENT_RECONCILIATION", steps: range(10),
		fields: [
			{ name: "pending", check: natIn([0, 1]) },
			{ name: "held", check: nat },
			{ name: "settlements", check: nat },
		],
		evidence: "outcomes",
	},
	{
		categories: ["C02", "C08"], bridgeId: "C08", prefix: "TOCA_C4_C08_RESULT", scenario: "SCN_C08_RECOVERY_ALLOWANCE", steps: range(12),
		fields: natFields("episode", "total"),
		evidence: "decisions",
	},
	{
		categories: ["C09"], bridgeId: "C09_ELM", prefix: "TOCA_C4_C09_RESULT", scenario: "SCN_C09_ELM_HOLD_REASONS", steps: range(6),
		fields: [
			{ name: "decision", check: oneOf(["authorize", "hold"]) },
			{ name: "holds", check: holdsList },
		],
		evidence: "prodEvidence",
	},
	{
		categories: ["C09"], bridgeId: "C09_ELM", prefix: "TOCA_C4_C09_RESULT", scenario: "SCN_C09_NO_HOLD_POSITIVE", steps: range(5),
		fields: [
			{ name: "decision", check: oneOf(["authorize", "hold"]) },
			{ name: "holds", check: holdsList },
		],
		evidence: "prodEvidence",
	},

	{
		// ACT-CLINEMM-VTK-TOCA-01-C5 W2-resume A2: the REAL queue-retirement
		// producer (PendingPromptsController.delete -> production capture
		// onRetire -> pending_prompt_removed) against the real compiled Elm
		// authority kernel, paired with the model's PromptConsumed rows.
		categories: ["C09"], bridgeId: "C09_ELM", prefix: "TOCA_C4_C09_RESULT", scenario: "SCN_C09_PROMPT_RETIREMENT", steps: range(7),
		fields: [
			{ name: "decision", check: oneOf(["authorize", "hold"]) },
			{ name: "holds", check: holdsList },
		],
		evidence: "prodEvidence",
	},
	{
		categories: ["C09"], bridgeId: "C09_COMMIT", prefix: "TOCA_C4_C09_COMMIT_RESULT", scenario: "SCN_C09_COMMIT_AUTHORIZATION", steps: range(14),
		fields: [
			{ name: "holds", check: nat },
			{ name: "auth", check: natIn([0, 1]) },
			{ name: "commits", check: nat },
		],
		evidence: "commitEvidence",
	},
	{
		categories: ["C09"], bridgeId: "C09_COMMIT", prefix: "TOCA_C4_C09_COMMIT_RESULT", scenario: "SCN_C09_PUBLICATION_AUTHORITY", steps: range(15),
		fields: [
			{ name: "holds", check: nat },
			{ name: "auth", check: natIn([0, 1]) },
			{ name: "pubs", check: nat },
		],
		evidence: "prodEvidence",
	},
	{
		categories: ["C10"], bridgeId: "C10", prefix: "TOCA_C4_C10_RESULT", scenario: "SCN_C10_COMPOSED_TRACE", steps: range(15),
		fields: [
			{ name: "gen", check: nat },
			{ name: "owner", check: natIn([...OWNER_TOKENS]) },
			{ name: "held", check: nat },
			{ name: "contain", check: nat },
			{ name: "res", check: nat },
			{ name: "rec", check: nat },
			{ name: "sett", check: nat },
		],
		evidence: "outcomes",
	},
	{
		categories: ["C11"], bridgeId: "C11", prefix: "TOCA_C4_C11_RESULT", scenario: "SCN_C11_CANONICAL_OWNERSHIP", steps: range(9),
		fields: [
			{ name: "own10", check: natIn([...OWNER_TOKENS]) },
			{ name: "own11", check: natIn([...OWNER_TOKENS]) },
			{ name: "held", check: nat },
			{ name: "sett", check: nat },
		],
		evidence: "outcomes",
	},
	{
		categories: ["C12"], bridgeId: "C12", prefix: "TOCA_C4_C12_RESULT", scenario: "SCN_C12_NO_AUTONOMOUS_RESTORATION", steps: range(9),
		fields: natFields("held", "receipts", "secondary", "disp", "sett"),
		evidence: "outcomes",
	},
]
export const SCENARIO_IDS = SCENARIO_SPECS.map((s) => s.scenario)
export const TOTAL_STEPS = SCENARIO_SPECS.reduce((n, s) => n + s.steps.length, 0)
export const C4_SPECS = SCENARIO_SPECS.filter((s) => s.prefix !== PREFIX_C2)
export const SPECS_BY_PREFIX = new Map<string, ScenarioSpec[]>()
for (const spec of C4_SPECS) {
	const list = SPECS_BY_PREFIX.get(spec.prefix) ?? []
	list.push(spec)
	SPECS_BY_PREFIX.set(spec.prefix, list)
}
export const C4_PREFIXES = [...SPECS_BY_PREFIX.keys()]
export const KNOWN_PREFIXES = [PREFIX_C2, "TOCA_C3_BRIDGE_CONTROLS", "TOCA_C3_BRIDGE_META", ...C4_PREFIXES] as const
export const EXPECTED_CONTROLS = [
	"WRONG_JOB_DOES_NOT_SETTLE",
	"WRONG_OWNER_DOES_NOT_SETTLE",
	"DUPLICATE_CONSUME_DOES_NOT_DOUBLE_SETTLE",
	"DISAPPEARANCE_WITHOUT_POSITIVE_EVIDENCE_REJECTED",
	"CORRUPTED_SAME_CARDINALITY_WRONG_IDENTITY_REJECTED",
	"WRONG_RESULT_CLASS_NOT_ADMITTED_AS_SETTLEMENT",
	"MISPLACED_HANDOFF_OR_OBSERVATION_FAILS",
] as const
export const C2_STEPS: Record<string, readonly string[]> = Object.fromEntries(C2_ROSTER.map((s) => [s.scenario, s.steps]))
export const C2_TOKENS: Record<string, ReadonlySet<number>> = Object.fromEntries(
	C2_ROSTER.map((s) => [s.scenario, new Set(s.tokens)] as const),
)

