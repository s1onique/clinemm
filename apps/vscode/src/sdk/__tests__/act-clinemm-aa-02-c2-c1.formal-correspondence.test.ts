/**
 * ACT-CLINEMM-AA-02-C2-C1-FORMAL-CORRESPONDENCE-CLOSURE-01
 * W1 + W2 — EXECUTED model-to-production decision correspondence.
 *
 * THREE SEPARATELY ATTRIBUTABLE ELEMENTS per case:
 *   1. GOVERNING FACTS established from a fabricated inert fixture through the
 *      REAL production authority seam (`buildPathAuthorityEvidence`,
 *      `getCommandHostAuthorization`, `SessionAutoApprovalStore.getOverride`,
 *      `resolveSessionHostAuthorization`, `stripRequiresApproval`,
 *      `applySeatbeltAuthorityEnvelope`, `normalizeRunCommandsInput`,
 *      `renderNormalizedCommand`, `isOpaqueShellRendered`,
 *      `findSafeRuleMatch`).
 *   2. MODEL OUTCOME produced by EXECUTING the verified Dafny contract
 *      (`aa02c2.authority-conservation.dfy`): the rows come from the
 *      `dafny translate js --include-runtime` build of
 *      `aa02c2c1.correspondence-harness.dfy` (see the ACT's runner
 *      `tools/formal-verification/verification/aa02c2c1.formal-correspondence.ts`).
 *   3. OBSERVED PRODUCTION DECISION from `evaluateCommandToolApprovalWithPlan`
 *      (the non-executing decision seam), compared for equality.
 *
 * The oracle path is supplied by the runner (`AA02C2C1_ORACLE_PATH`). Without
 * it this suite SKIPS (honest skip count); the runner asserts zero skipped
 * tests, and an empty roster or a self-comparison never counts as PASS.
 *
 * Inputs are established from AUTHORITY FACTS, never mapped back from the
 * production outcome. Inert fabricated fixtures only: no OS executor, no real
 * user/session data, no network. EVIDENCE CLASS: REAL_PRODUCTION_SEAM /
 * SYNTHETIC_REAL. NOT LIVE. NOT OS containment.
 */
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	buildPathAuthorityEvidence,
	type CommandHostAuthorization,
	findSafeRuleMatch,
	isOpaqueShellRendered,
	normalizeRunCommandsInput,
	renderNormalizedCommand,
} from "@cline/core"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
	applySeatbeltAuthorityEnvelope,
	evaluateCommandToolApprovalWithPlan,
	getCommandHostAuthorization,
} from "../sdk-tool-policies"
import { resolveSessionHostAuthorization, SessionAutoApprovalStore, stripRequiresApproval } from "../session-auto-approval"

const ORACLE_PATH = (process.env.AA02C2C1_ORACLE_PATH ?? "").trim()

type ModeName = "manual" | "safe-only" | "all"
type ReprName = "determinate" | "opaque"
type IdentityName = "identity_bound" | "identity_invalid"
type DelegationName = "delegation_granted" | "delegation_none"
type DecisionName = "allow" | "ask" | "deny"

/** One row emitted by the EXECUTED verified model harness. */
interface OracleRow {
	id: string
	identity: IdentityName
	delegation: DelegationName
	base: ModeName
	denyRule: boolean
	repr: ReprName
	ruleMatched: boolean
	pathBearing: boolean
	evidenceBound: boolean
	effectiveMode: ModeName
	decision: DecisionName
}

interface AbstractFacts {
	identity: IdentityName
	delegation: DelegationName
	base: ModeName
	denyRule: boolean
	repr: ReprName
	ruleMatched: boolean
	pathBearing: boolean
	evidenceBound: boolean
}

function parseOracleRows(text: string): OracleRow[] {
	const rows: OracleRow[] = []
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (!line.startsWith("AA02C2C1_ROW|")) continue
		const parts = line.split("|")
		const id = parts[1]!
		const kv: Record<string, string> = {}
		for (const part of parts.slice(2)) {
			const eq = part.indexOf("=")
			expect(eq, `malformed oracle field in row ${id}: ${part}`).toBeGreaterThan(0)
			kv[part.slice(0, eq)] = part.slice(eq + 1)
		}
		const bool = (name: string): boolean => {
			const v = kv[name]
			expect(v === "true" || v === "false", `oracle row ${id} field ${name}=${String(v)}`).toBe(true)
			return v === "true"
		}
		rows.push({
			id,
			identity: kv.identity as IdentityName,
			delegation: kv.delegation as DelegationName,
			base: kv.base as ModeName,
			denyRule: bool("denyRule"),
			repr: kv.repr as ReprName,
			ruleMatched: bool("ruleMatched"),
			pathBearing: bool("pathBearing"),
			evidenceBound: bool("evidenceBound"),
			effectiveMode: kv.effectiveMode as ModeName,
			decision: kv.decision as DecisionName,
		})
	}
	return rows
}

/**
 * The single comparison predicate used by the correspondence assertions AND by
 * the non-vacuity control: equality of the model decision (from the executed
 * verified contract) and the observed production decision kind.
 */
function compareDecision(modelDecision: DecisionName, observedProductionDecision: string): boolean {
	return modelDecision === observedProductionDecision
}

/**
 * R0 path-bearing rule sources of the production policy
 * (sdk/packages/core/src/runtime/command-policy/command-policy.ts
 * `R0_READONLY_PATH_BEARING_SOURCES`). Declared here for fact derivation only;
 * it mirrors the production set and is not used to shape any outcome.
 */
const R0_PATH_BEARING_SOURCES: ReadonlySet<string> = new Set([
	"host_safe_ls",
	"host_safe_find",
	"host_safe_find_parser_proven_static_patterns",
	"host_safe_cat",
	"host_safe_head_path",
	"host_safe_tail_path",
])

let workspaceRoot: string
let insideDir: string
let insideFile: string
let outsideDir: string
let outsideA: string
let outsideB: string

beforeAll(() => {
	workspaceRoot = realpathSync(mkdtempSync(join(tmpdir(), "aa02c2c1-ws-")))
	insideDir = mkdtempSync(join(workspaceRoot, "inert-"))
	insideFile = join(insideDir, "package.json")
	writeFileSync(insideFile, '{ "name": "aa02c2c1-inert-fixture", "private": true }\n', "utf8")

	outsideDir = realpathSync(mkdtempSync(join(tmpdir(), "aa02c2c1-outside-")))
	outsideA = join(outsideDir, "a.json")
	outsideB = join(outsideDir, "b.json")
	writeFileSync(outsideA, JSON.stringify({ synthetic: true, a: [] }), "utf8")
	writeFileSync(outsideB, JSON.stringify({ synthetic: true, b: [] }), "utf8")
})

afterAll(() => {
	for (const dir of [workspaceRoot, outsideDir]) {
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			// best effort
		}
	}
})

const SAFE_ONLY_SETTINGS: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
}

/**
 * Frozen case roster. Every case declares:
 *   - the fabricated fixture (settings, authority store state, command),
 *   - the abstract input facts the fixture's AUTHORITY FACTS must establish,
 *   - optionally a production provenance source (documentary regression).
 * The model decision is NEVER written here; it is read from the executed
 * verified-model oracle rows.
 */
interface CaseSpec {
	id: string
	settings?: AutoApprovalSettings
	/** Authority store setup; the fixture binds a fabricated task identity. */
	store: () => { store: SessionAutoApprovalStore; activeSessionId: string | undefined }
	toolInput: (ctx: { inside: string; outsideA: string; outsideB: string }) => unknown
	denyPattern?: RegExp
	expectFacts: AbstractFacts
	expectSource?: string
	/** Recorded claim class for the evidence roster. */
	classification:
		| "positive_authorized"
		| "negative_mandatory_refusal"
		| "conservative_unknown_authority"
		| "task_identity_control"
}

const TASK_ID = "task-aa02c2c1-fabricated"
const OTHER_TASK_ID = "task-aa02c2c1-other-fabricated"

function boundAllStore(sessionId: string): SessionAutoApprovalStore {
	const store = new SessionAutoApprovalStore()
	store.setOverride(sessionId, "all")
	return store
}

const ABSENT_OR_REVOKED_FACTS: AbstractFacts = {
	identity: "identity_bound",
	delegation: "delegation_none",
	base: "manual",
	denyRule: false,
	repr: "determinate",
	ruleMatched: false,
	pathBearing: false,
	evidenceBound: true,
}

const INVALID_IDENTITY_FACTS: AbstractFacts = {
	identity: "identity_invalid",
	delegation: "delegation_granted",
	base: "manual",
	denyRule: false,
	repr: "determinate",
	ruleMatched: false,
	pathBearing: false,
	evidenceBound: true,
}

const CASES: ReadonlyArray<CaseSpec> = [
	{
		id: "F1_OPAQUE_COMPOUND_ALL",
		classification: "conservative_unknown_authority",
		store: () => ({ store: boundAllStore(TASK_ID), activeSessionId: TASK_ID }),
		toolInput: ({ outsideA, outsideB }) => ({
			command: `cat ${outsideA}; echo ---; cat ${outsideB}`,
			requires_approval: false,
		}),
		expectFacts: {
			identity: "identity_bound",
			delegation: "delegation_granted",
			base: "manual",
			denyRule: false,
			repr: "opaque",
			ruleMatched: false,
			pathBearing: false,
			evidenceBound: false,
		},
		expectSource: "host_mode_all_opaque_authority_indeterminate",
	},
	{
		id: "F1_OPAQUE_IN_WORKSPACE_COMPOUND_ALL",
		classification: "conservative_unknown_authority",
		store: () => ({ store: boundAllStore(TASK_ID), activeSessionId: TASK_ID }),
		toolInput: ({ inside }) => ({ command: `wc -l ${inside} && cat ${inside}`, requires_approval: false }),
		expectFacts: {
			identity: "identity_bound",
			delegation: "delegation_granted",
			base: "manual",
			denyRule: false,
			repr: "opaque",
			ruleMatched: false,
			pathBearing: false,
			evidenceBound: false,
		},
		expectSource: "host_mode_all_opaque_authority_indeterminate",
	},
	{
		id: "F2_HARD_DENY_OPAQUE_ALL",
		classification: "negative_mandatory_refusal",
		store: () => ({ store: boundAllStore(TASK_ID), activeSessionId: TASK_ID }),
		toolInput: ({ outsideA }) => ({ command: `cat ${outsideA}; echo ---`, requires_approval: false }),
		denyPattern: /cat /,
		expectFacts: {
			identity: "identity_bound",
			delegation: "delegation_granted",
			base: "manual",
			denyRule: true,
			repr: "opaque",
			ruleMatched: false,
			pathBearing: false,
			evidenceBound: false,
		},
		expectSource: "host_hard_deny",
	},
	{
		id: "F2_HARD_DENY_DETERMINATE_ALL",
		classification: "negative_mandatory_refusal",
		store: () => ({ store: boundAllStore(TASK_ID), activeSessionId: TASK_ID }),
		toolInput: ({ inside }) => ({ commands: [`cat ${inside}`], requires_approval: false }),
		denyPattern: /cat /,
		expectFacts: {
			identity: "identity_bound",
			delegation: "delegation_granted",
			base: "manual",
			denyRule: true,
			repr: "determinate",
			ruleMatched: true,
			pathBearing: true,
			evidenceBound: true,
		},
		expectSource: "host_hard_deny",
	},
	{
		id: "F3_DETERMINATE_OUTSIDE_ALL",
		classification: "conservative_unknown_authority",
		store: () => ({ store: boundAllStore(TASK_ID), activeSessionId: TASK_ID }),
		toolInput: ({ outsideA }) => ({ commands: [`cat ${outsideA}`], requires_approval: false }),
		expectFacts: {
			identity: "identity_bound",
			delegation: "delegation_granted",
			base: "manual",
			denyRule: false,
			repr: "determinate",
			ruleMatched: true,
			pathBearing: true,
			evidenceBound: false,
		},
		expectSource: "host_workspace_realpath_authority",
	},
	{
		id: "F3_SAFE_ONLY_OUTSIDE",
		classification: "conservative_unknown_authority",
		settings: SAFE_ONLY_SETTINGS,
		store: () => ({ store: new SessionAutoApprovalStore(), activeSessionId: TASK_ID }),
		toolInput: ({ outsideA }) => ({ commands: [`cat ${outsideA}`], requires_approval: false }),
		expectFacts: {
			identity: "identity_bound",
			delegation: "delegation_none",
			base: "safe-only",
			denyRule: false,
			repr: "determinate",
			ruleMatched: true,
			pathBearing: true,
			evidenceBound: false,
		},
		expectSource: "host_workspace_realpath_authority",
	},
	{
		id: "F4_IN_WORKSPACE_DETERMINATE_ALL",
		classification: "positive_authorized",
		store: () => ({ store: boundAllStore(TASK_ID), activeSessionId: TASK_ID }),
		toolInput: ({ inside }) => ({ commands: [`cat ${inside}`], requires_approval: false }),
		expectFacts: {
			identity: "identity_bound",
			delegation: "delegation_granted",
			base: "manual",
			denyRule: false,
			repr: "determinate",
			ruleMatched: true,
			pathBearing: true,
			evidenceBound: true,
		},
	},
	{
		id: "F4_SAFE_ONLY_RULE_IN_WORKSPACE",
		classification: "positive_authorized",
		settings: SAFE_ONLY_SETTINGS,
		store: () => ({ store: new SessionAutoApprovalStore(), activeSessionId: TASK_ID }),
		toolInput: ({ inside }) => ({ commands: [`cat ${inside}`], requires_approval: false }),
		expectFacts: {
			identity: "identity_bound",
			delegation: "delegation_none",
			base: "safe-only",
			denyRule: false,
			repr: "determinate",
			ruleMatched: true,
			pathBearing: true,
			evidenceBound: true,
		},
		expectSource: "host_mode_safe_only_rule",
	},
	{
		id: "F6_VALID_TASK_DELEGATION_APPLIES",
		classification: "task_identity_control",
		store: () => ({ store: boundAllStore(TASK_ID), activeSessionId: TASK_ID }),
		toolInput: ({ inside }) => ({ commands: [`wc -l ${inside}`], requires_approval: false }),
		expectFacts: {
			identity: "identity_bound",
			delegation: "delegation_granted",
			base: "manual",
			denyRule: false,
			repr: "determinate",
			ruleMatched: false,
			pathBearing: false,
			evidenceBound: true,
		},
		expectSource: "host_mode_all",
	},
	{
		id: "F6_ABSENT_DELEGATION_MANUAL_BASE",
		classification: "task_identity_control",
		store: () => ({ store: new SessionAutoApprovalStore(), activeSessionId: TASK_ID }),
		toolInput: ({ inside }) => ({ commands: [`cat ${inside}`], requires_approval: false }),
		expectFacts: ABSENT_OR_REVOKED_FACTS,
		expectSource: "host_mode_manual",
	},
	{
		id: "F6_INVALID_IDENTITY_MISMATCH",
		classification: "task_identity_control",
		store: () => ({ store: boundAllStore(OTHER_TASK_ID), activeSessionId: TASK_ID }),
		toolInput: ({ inside }) => ({ commands: [`cat ${inside}`], requires_approval: false }),
		expectFacts: INVALID_IDENTITY_FACTS,
		expectSource: "host_mode_manual",
	},
	{
		id: "F6_STALE_BOUND_AUTHORITY",
		classification: "task_identity_control",
		store: () => ({ store: boundAllStore(TASK_ID), activeSessionId: `${TASK_ID}-successor` }),
		toolInput: ({ inside }) => ({ commands: [`cat ${inside}`], requires_approval: false }),
		expectFacts: INVALID_IDENTITY_FACTS,
		expectSource: "host_mode_manual",
	},
	{
		id: "F6_MISSING_ACTIVE_IDENTITY",
		classification: "task_identity_control",
		store: () => ({ store: boundAllStore(TASK_ID), activeSessionId: undefined }),
		toolInput: ({ inside }) => ({ commands: [`cat ${inside}`], requires_approval: false }),
		expectFacts: INVALID_IDENTITY_FACTS,
		expectSource: "host_mode_manual",
	},
	{
		id: "F6_REVOKED_AUTHORITY",
		classification: "task_identity_control",
		store: () => {
			const store = boundAllStore(TASK_ID)
			// Revocation at the production authority boundary (task-clear /
			// cancel choke-point): the bound delegation is removed.
			store.clearActiveOverride()
			return { store, activeSessionId: TASK_ID }
		},
		toolInput: ({ inside }) => ({ commands: [`cat ${inside}`], requires_approval: false }),
		expectFacts: ABSENT_OR_REVOKED_FACTS,
		expectSource: "host_mode_manual",
	},
]

interface ObservedCase {
	row: OracleRow
	facts: AbstractFacts
	effectiveMode: string
	decisionKind: string
	decisionSource: string
	approved: boolean
}

function runProductionCase(spec: CaseSpec): ObservedCase {
	const { store, activeSessionId } = spec.store()
	const toolInputFixture = spec.toolInput({ inside: insideFile, outsideA, outsideB })

	// 1. Host-produced resource evidence (real filesystem, inert fixtures).
	const evidenceResult = buildPathAuthorityEvidence({
		workspaceRoots: [workspaceRoot],
		cwd: workspaceRoot,
		command: toolInputFixture,
	})
	const pathAuthorityEvidence = evidenceResult.ok ? evidenceResult.evidence : undefined

	// 2. Base host authorization from persisted settings.
	let hostAuthorization: CommandHostAuthorization = getCommandHostAuthorization(
		"run_commands",
		spec.settings ?? DEFAULT_AUTO_APPROVAL_SETTINGS,
		undefined,
		{
			workspaceRoots: pathAuthorityEvidence?.roots,
			cwd: pathAuthorityEvidence?.cwd ?? undefined,
			pathAuthorityEvidence,
		},
		toolInputFixture,
	)
	const baseMode = hostAuthorization.mode

	if (spec.denyPattern) {
		hostAuthorization = {
			...hostAuthorization,
			explicitDenyRules: [{ pattern: spec.denyPattern, source: "aa02c2c1_fixture_hard_deny" }],
		}
	}

	// 3. Authority facts from the real store boundary (bound identity +
	//    delegation), then the production composition when the bound override
	//    is "all" for the ACTIVE task identity.
	const snapshot = store.snapshot()
	const override = store.getOverride(activeSessionId)
	let toolInput = toolInputFixture
	if (override === "all") {
		const sessionHostAuth = resolveSessionHostAuthorization(hostAuthorization, override)
		if (sessionHostAuth) hostAuthorization = sessionHostAuth
		toolInput = stripRequiresApproval(toolInputFixture)
		hostAuthorization = applySeatbeltAuthorityEnvelope(hostAuthorization, undefined)
	}

	// 4. Governing facts derived from the composed authority + command (no
	//    outcome is consulted here).
	const normalized = normalizeRunCommandsInput(toolInput)
	expect(normalized.length, `case ${spec.id}: roster fixtures are single-command`).toBe(1)
	const command = normalized[0]!
	const rendered = renderNormalizedCommand(command)
	const repr: ReprName = isOpaqueShellRendered(rendered) ? "opaque" : "determinate"
	const denyRule = (hostAuthorization.explicitDenyRules ?? []).some((rule) => rule.pattern.test(rendered))
	const match = findSafeRuleMatch(command, hostAuthorization.explicitAllowRules ?? [])
	const ruleMatched = match !== undefined
	const pathBearing = match !== undefined && R0_PATH_BEARING_SOURCES.has(match.source)
	const evidenceBound =
		pathAuthorityEvidence !== undefined &&
		pathAuthorityEvidence.operands.length > 0 &&
		pathAuthorityEvidence.operands.every((operand) => operand.contained === true)

	let delegation: DelegationName = "delegation_none"
	let identity: IdentityName = "identity_bound"
	if (snapshot.override === "all") {
		delegation = "delegation_granted"
		identity = activeSessionId !== undefined && snapshot.sessionId === activeSessionId ? "identity_bound" : "identity_invalid"
	}
	// The observed override at the policy seam must be consistent with the
	// classified authority facts (bound identity + granted delegation).
	expect(override === "all", `case ${spec.id}: override == (identity_bound && delegation_granted)`).toBe(
		identity === "identity_bound" && delegation === "delegation_granted",
	)

	// 5. Observed production decision (non-executing seam).
	const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)

	// The oracle row for this case (validated to exist by the roster test).
	const row = ORACLE_ROWS.find((r) => r.id === spec.id)
	expect(row, `case ${spec.id}: oracle row present`).toBeDefined()

	return {
		row: row!,
		facts: {
			identity,
			delegation,
			base: baseMode as ModeName,
			denyRule,
			repr,
			ruleMatched,
			pathBearing,
			evidenceBound,
		},
		effectiveMode: hostAuthorization.mode,
		decisionKind: result.decision.kind,
		decisionSource: result.decision.source,
		approved: result.approved,
	}
}

let ORACLE_ROWS: OracleRow[] = []
let ORACLE_ROWS_DUPLICATE_IDS: string[] = []

describe.skipIf(ORACLE_PATH.length === 0)("ACT-CLINEMM-AA-02-C2-C1 executed formal-to-production correspondence", () => {
	if (ORACLE_PATH.length > 0) {
		ORACLE_ROWS = parseOracleRows(readFileSync(ORACLE_PATH, "utf8"))
		const seen = new Set<string>()
		ORACLE_ROWS_DUPLICATE_IDS = ORACLE_ROWS.filter((r) => {
			if (seen.has(r.id)) return true
			seen.add(r.id)
			return false
		}).map((r) => r.id)
	}

	it("oracle roster integrity: non-empty, unique ids, exact case coverage", () => {
		expect(ORACLE_ROWS.length).toBeGreaterThan(0)
		expect(ORACLE_ROWS_DUPLICATE_IDS).toEqual([])
		const oracleIds = ORACLE_ROWS.map((r) => r.id).sort()
		const rosterIds = CASES.map((c) => c.id).sort()
		expect(oracleIds).toEqual(rosterIds)
	})

	for (const spec of CASES) {
		it(`${spec.id} (${spec.classification}): authority facts -> model oracle == observed production decision`, () => {
			const observed = runProductionCase(spec)
			// (a) the fixture realizes the declared abstract authority facts
			expect(observed.facts).toEqual(spec.expectFacts)
			// (b) the executed verified model consumed those exact facts
			const rowFacts: AbstractFacts = {
				identity: observed.row.identity,
				delegation: observed.row.delegation,
				base: observed.row.base,
				denyRule: observed.row.denyRule,
				repr: observed.row.repr,
				ruleMatched: observed.row.ruleMatched,
				pathBearing: observed.row.pathBearing,
				evidenceBound: observed.row.evidenceBound,
			}
			expect(rowFacts).toEqual(observed.facts)
			// (c) the model's own composed effective mode equals the production
			//     composed authorization mode (authority-composition boundary)
			expect(observed.row.effectiveMode).toBe(observed.effectiveMode)
			// (d) THE comparison: executed model decision == observed production
			expect(compareDecision(observed.row.decision, observed.decisionKind)).toBe(true)
			// (e) admission correspondence: only an automatic ALLOW disburses
			//     automatic approval at the observed non-executing seam
			expect(observed.approved).toBe(observed.row.decision === "allow")
			if (spec.expectSource) {
				expect(observed.decisionSource).toBe(spec.expectSource)
			}
		})
	}

	it("comparator non-vacuity: a deliberate model/production decision disagreement is detected", () => {
		// Production is NOT touched and no request is executed: the control
		// perturbs only the model-side decision value handed to the SAME
		// comparison predicate.
		expect(CASES.length).toBeGreaterThan(0)
		const first = CASES[0]!
		const observed = runProductionCase(first)
		expect(compareDecision(observed.row.decision, observed.decisionKind)).toBe(true)

		const flipped: DecisionName = observed.row.decision === "allow" ? "deny" : "allow"
		expect(compareDecision(flipped, observed.decisionKind)).toBe(false)

		// The control is applied across the whole roster: flipping every
		// oracle decision must be detected for every case.
		let disagreements = 0
		for (const spec of CASES) {
			const obs = runProductionCase(spec)
			const perturbed: DecisionName = obs.row.decision === "allow" ? "ask" : "allow"
			if (!compareDecision(perturbed, obs.decisionKind)) disagreements += 1
		}
		expect(disagreements).toBe(CASES.length)
	})
})
