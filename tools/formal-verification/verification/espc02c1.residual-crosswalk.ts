// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.4): RESIDUAL CROSSWALK IDENTIFICATION.
//
// WHAT THIS IS: an identification record. For each residual ACT clause it names
// the INCUMBENT execution seam that already carries it — the frozen model row,
// the mutant id, or the existing runtime witness test file whose titles were
// read from source — so that W3 can build the actual expected-vs-observed
// crosswalk from FRESH W3 outputs.
//
// WHAT THIS IS NOT: it is not an execution, not an oracle, and not evidence that
// a clause has been exercised in this session. No title here may be counted as
// PASS until W3 executes it in the canonical campaign. An aggregate PASS must
// never be allowed to cover an unexecuted per-branch row.
//
// The model-side clauses are identified by the incumbent declared rosters
// (PARENT_Q_ROWS / F02_H_ROWS / F08_T_ROWS / PARENT_MUTANT_IDS /
// ESPC02_CHILD_MUTANT_IDS). The runtime-side clauses are identified by existing
// test files whose titles were independently read from the committed source.

export interface ResidualSeamIdentification {
	/** The residual ACT clause(s) this seam is identified for. */
	readonly clauses: readonly string[];
	/** Repo-relative path of the incumbent execution seam. */
	readonly seam: string;
	/** Titles read from that source. Still requires W3 execution. */
	readonly titles: readonly string[];
	/** Why this seam is the identified carrier. */
	readonly note: string;
}

/** Residual MODEL-side clauses → incumbent declared rosters (no new rows). */
export const RESIDUAL_MODEL_AUTHORITY = {
	P01: "PARENT_Q_ROWS",
	P02: "PARENT_Q_ROWS",
	P03: "PARENT_Q_ROWS",
	P04: "PARENT_Q_ROWS",
	P05: "PARENT_Q_ROWS",
	P06: "PARENT_Q_ROWS+QC01",
	P07: "PARENT_Q_ROWS",
	M1: "PARENT_MUTANT_IDS+F02_H_ROWS",
	M2: "PARENT_MUTANT_IDS",
	M3: "PARENT_MUTANT_IDS+MF02",
	M4: "PARENT_MUTANT_IDS",
	M5: "PARENT_MUTANT_IDS",
	M6: "PARENT_MUTANT_IDS+MF01+MG03",
	M7: "F08_T_ROWS+ESPC02_CHILD_MUTANT_IDS",
	"F02-H1..H5": "F02_H_ROWS",
	"F08-T1..T4": "F08_T_ROWS",
} as const;

/**
 * Residual RUNTIME-side clauses → actual existing execution seams. Titles were
 * read from the committed source during W1; none is claimed as executed here.
 */
export const RESIDUAL_RUNTIME_SEAMS: readonly ResidualSeamIdentification[] = [
	{
		clauses: ["R21a", "R21b"],
		seam: "sdk/packages/agents/src/agent-runtime.execution-stagnation-actionability.espc03c1c2.test.ts",
		titles: [
			"stops with the distinct reconnaissance reason at streak 0 with a spent run ceiling and an eligible but unadmitted",
			"a genuinely exhausted R1 with an eligible parent/context and selection budget DOES emit a real R2 activation",
		],
		note: "R1→R2 actionability versus prospective selection, and the independent cap that grants no activation.",
	},
	{
		clauses: ["R22a", "R22b"],
		seam: "apps/vscode/src/sdk/__tests__/execution-stagnation-reconnaissance-cause-conservation.espc03c1c2.test.ts",
		titles: [
			"projectMbtPayload retains the new stopReason and stagnationStopReason (never drops to {})",
			"projectStagnationDecisionHistory retains the new stopReason and evaluationReason",
			"RUNTIME_STOP_REASON_CLASSES admits the reconnaissance token (no UNKNOWN degradation)",
			"classifies an APPLIED reconnaissance stop into the stagnation category (taxonomy unchanged)",
			"renders a distinct, truthful label and detail",
			"conserves the OLD stagnation presentation and the not-applied / operator / unknown controls",
		],
		note: "Applied-stop exact cause/occurrence through the typed history/decision projector, with not-applied and operator controls.",
	},
	{
		clauses: ["R23a", "R23b", "R23c", "R23d", "R23e"],
		seam: "apps/vscode/src/sdk/vscode-run-commands-tool.test.ts (+ vscode-run-commands-telemetry.test.ts)",
		titles: ["12 ESPC-03-C1-C8 / R23-tagged cases — registered by R23_TAGGED_FULL_NAMES in the canonical campaign"],
		note: "Frozen C8 R23 discriminators; already bound to SHARED_WITNESSES as the second ordered witness.",
	},
	{
		clauses: ["R24", "Q07"],
		seam: "sdk/packages/agents/src/agent-runtime.execution-stagnation-progress-authority.esr01.test.ts (+ execution-stagnation-recovery-episode-witnesses01.test.ts)",
		titles: [
			"reproduces the recorded decision sequence: charge at 5 and 10, terminal at 15",
			"qualified finite task-global composition ADMITS the recovery at run 4 (run 4→5)",
			"legacy composition (unretired run-wide authority) REFUSES at run 4 and never charges 4→5",
			"discharges the streak and the episode allowance, preserves the run counter",
			"conserves one charge and one delivery per attempt and one terminal application",
			"stops at the bounded terminal decision and dispatches nothing afterwards",
			"Q07: a scripted settlement command is qualified progress and the run is then bounded",
		],
		note: "ESR-01 entitled/episode-allowance accounting, zero-streak/distinct-stop, injection reset and legacy-vs-migrated divergence.",
	},
	{
		clauses: ["R04"],
		seam: "sdk/packages/core/src/extensions/tools/execution-stagnation-incident-shaped.sep01.test.ts",
		titles: [
			"PROBE 1: the incident shape, commands read as INSPECTIONS",
			"PROBE 2: the incident shape, commands read as EXECUTIONS",
			"PROBE 3: GENUINE stagnation control - the SAME read/search shape, but every read returns IDENTICAL content",
			"PROBE 4: ANTI-GAMING - novel ARGUMENTS alone cannot buy continuation",
			"PROBE 5: ANTI-GAMING - an UNTRUSTED producer cannot assert progress",
		],
		note: "Deterministic incident-shaped mixed inspections; a documented non-live replay.",
	},
	{
		clauses: ["G01", "G02"],
		seam: "sdk/packages/shared/src/agents/execution-stagnation.espc03-mixed-reconnaissance.test.ts (+ execution-stagnation.test.ts, execution-stagnation.progress-conservation-espc01-c1.test.ts)",
		titles: [
			"resets the streak to zero on every advancing inspection with available grace",
			"keeps the threshold reachable for a genuine repeated stall",
			"establishes novelty when at least one admitted identity is absent from retained history",
			"treats an all-known repeat batch as non-advancing",
			"a productive round resets the streak AND the episode allowance, but NOT the run-scoped ceiling",
			"the allowance is exhausted, not exceeded",
			"keeps the NEW-EVIDENCE FACT observable after the continuation grace is exhausted",
			"contains an ALWAYS-NOVEL trajectory within the independent execution limit",
		],
		note: "Mixed novelty interrupting debt, all-known repeat handling, retention/eviction and bounded allowance.",
	},
	{
		clauses: ["G03", "G04"],
		seam: "sdk/packages/core/src/extensions/tools/execution-stagnation.espc03-shell-producer.test.ts",
		titles: [
			"emits a canonical observation identity carrying the delivered output digest",
			"keeps the SAME delivered observation identical across repeated execution",
			"changes the identity only when the delivered observation changes",
			"does NOT include the command spelling or arguments in the identity",
			"emits NO fact for a FAILED inspection (nonzero exit / no match)",
			"emits NO fact for a recognised EXECUTION command",
			"emits NO fact for a structured argv command (not an inspection by default)",
			"emits NO fact for an UNKNOWN command the classifier cannot justify",
		],
		note: "Recognised authorized complete inspection identity versus negative/execution/unknown producers that confer no positive fact.",
	},
	{
		clauses: ["G05", "G06"],
		seam: "sdk/packages/core/src/extensions/tools/execution-stagnation-recovery-episode-witnesses01.test.ts (+ execution-stagnation-recovery-episode01.test.ts)",
		titles: [
			"Q01: a genuine repeated no-progress loop is bounded by recovery and then stops",
			"Q02: repeated successful IDENTICAL commands manufacture no progress",
			"Q03: NOVEL commands without advancement grant no automatic replenishment",
			"Q04: repeated PRODUCTIVE rounds grant no automatic replenishment",
			"Q05: repeated edit/revert oscillation yields a BOUNDED injection cardinality",
			"ARM A (CONTROL): a progress-free trajectory DOES reach the incumbent controlled-stop authority",
			"ARM B (RED): qualified progress between two stagnation phases must NOT leave the second phase",
		],
		note: "Repeat/unknown/error reaching the incumbent R1, bounded recurrence, and genuine R1→R2 recovery.",
	},
	{
		clauses: ["G07", "G08"],
		seam: "apps/vscode/src/sdk/__tests__/execution-stagnation-decision-export.dec01.green03.test.ts (+ execution-stagnation-terminal-settlement01.ests01.test.ts)",
		titles: [
			"Witness H: the decision evidence survives the REAL incident export and can be READ BACK from the",
			"C9: the settlement never grants COMMAND authority — it carries no executable content",
			"F1: the PRODUCTION terminal authority settles the run to the committed obligation state",
			"C6/C7: the settlement is IDEMPOTENT and does not duplicate anything",
		],
		note: "Terminal arbitration/application/export identity, no next dispatch outside authorized continuation, and factual counters.",
	},
];
