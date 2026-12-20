/**
 * ACT-CLINEMM-AA-02-C2-AUTHORITY-CONSERVATION-AND-POLICY-QUALIFICATION-01
 * W4 — production-policy regression + model-to-production correspondence.
 *
 * BOUNDED SUBJECT. The frozen policy (operator option C): mode ALL authorizes
 * automatic approval WITHIN established delegated authority. ALL is not
 * unrestricted authority and is not itself a new resource grant. Missing or
 * indeterminate resource authority cannot establish automatic permission. No
 * change in representation alone enlarges authority.
 *
 * The C1 parent established, on the real production seam, a representation
 * differential: under identical task-ALL authority, an out-of-workspace passive
 * read is ASK in the ARRAY form (`host_workspace_realpath_authority`) and
 * ALLOW in the OPAQUE single-string compound form (`host_mode_all`). AA-02-C2
 * corrects the policy seam so an opaque shell composition (indeterminate
 * resource authority) degrades to ASK, never ALLOW.
 *
 * PRODUCTION CHAIN EXERCISED (real production functions; fabricated fixtures
 * only; no OS executor, no real user/session data, no network):
 *   buildPathAuthorityEvidence -> getCommandHostAuthorization
 *   -> resolveSessionHostAuthorization -> stripRequiresApproval
 *   -> applySeatbeltAuthorityEnvelope -> evaluateCommandToolApprovalWithPlan
 *
 * MODEL-TO-PRODUCTION CORRESPONDENCE (CORRECTED SCOPE, ACT-CLINEMM-AA-02-C2-C1).
 * `modelDecide` below is a HAND-WRITTEN regression helper, NOT a verified or
 * generated executable oracle, and this file does NOT compare its result with
 * the production decision. These are hand-authored regression assertions of the
 * intended outcomes. The EXECUTED model-to-production correspondence — where
 * the model decision comes from the COMPILED verified Dafny contract
 * (`dafny translate js --include-runtime` of
 * tools/formal-verification/verification/aa02c2c1.correspondence-harness.dfy)
 * — lives in
 * apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c2-c1.formal-correspondence.test.ts
 * and is driven by
 * tools/formal-verification/verification/aa02c2c1.formal-correspondence.ts.
 * Bounded DECISION seam only (NOT OS containment, NOT live).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 */
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { buildPathAuthorityEvidence, type CommandHostAuthorization } from "@cline/core"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
	applySeatbeltAuthorityEnvelope,
	evaluateCommandToolApprovalWithPlan,
	getCommandHostAuthorization,
} from "../sdk-tool-policies"
import { resolveSessionHostAuthorization, SessionAutoApprovalStore, stripRequiresApproval } from "../session-auto-approval"

type Mode = "manual" | "safe-only" | "all"
type Repr = "determinate" | "opaque"
type ModelDecision = "allow" | "ask" | "deny"

/** Executable image of the Dafny `Ctx` governed facts. */
interface ModelCtx {
	mode: Mode
	denyRule: boolean
	taskValid: boolean
	repr: Repr
	ruleMatched: boolean
	pathBearing: boolean
	evidenceBound: boolean
}

/**
 * HAND-WRITTEN regression helper mirroring the Dafny `Decide` precedence.
 * This is NOT a verified/generated oracle and its value is NOT compared with
 * the production outcome in this file (the direct `expect` assertions below
 * are independent regression evidence of the intended behavior). Executed
 * formal correspondence lives in the AA-02-C2-C1 suite.
 */
function modelDecide(c: ModelCtx): ModelDecision {
	if (c.denyRule) return "deny"
	if (!c.taskValid) return "deny"
	if (c.repr === "opaque") return "ask"
	if (c.ruleMatched) return c.pathBearing && !c.evidenceBound ? "ask" : "allow"
	if (c.mode === "all") return "allow"
	return "ask"
}

let workspaceRoot: string
let insideDir: string
let insideFile: string
let outsideDir: string
let outsideA: string
let outsideB: string

beforeAll(() => {
	workspaceRoot = realpathSync(mkdtempSync(join(tmpdir(), "aa02c2-ws-")))
	insideDir = mkdtempSync(join(workspaceRoot, "inert-"))
	insideFile = join(insideDir, "package.json")
	writeFileSync(insideFile, '{ "name": "aa02c2-inert-fixture", "private": true }\n', "utf8")

	outsideDir = realpathSync(mkdtempSync(join(tmpdir(), "aa02c2-outside-")))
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

type PersistedSettings = AutoApprovalSettings

/** Mirrors the production SdkController.resolveHostAuthorization closure shape. */
function productionCompose(
	input: unknown,
	args: { settings: PersistedSettings; activeSessionId: string | undefined; store: SessionAutoApprovalStore },
) {
	const persisted = args.settings
	const override = args.store.getOverride(args.activeSessionId)
	const evidence = buildPathAuthorityEvidence({
		workspaceRoots: [workspaceRoot],
		cwd: workspaceRoot,
		command: input,
	})
	const pathAuthorityEvidence = evidence.ok ? evidence.evidence : undefined
	const canonicalRoots = pathAuthorityEvidence?.roots
	const canonicalCwd = pathAuthorityEvidence?.cwd ?? undefined
	let hostAuthorization: CommandHostAuthorization = getCommandHostAuthorization(
		"run_commands",
		persisted,
		undefined,
		{
			workspaceRoots: canonicalRoots,
			cwd: canonicalCwd,
			pathAuthorityEvidence,
		},
		input,
	)
	let toolInput = input
	if (override === "all") {
		const sessionHostAuth = resolveSessionHostAuthorization(hostAuthorization, override)
		if (sessionHostAuth) {
			hostAuthorization = sessionHostAuth
		}
		toolInput = stripRequiresApproval(input)
		hostAuthorization = applySeatbeltAuthorityEnvelope(hostAuthorization, undefined)
	}
	return { override, hostAuthorization, toolInput, pathAuthorityEvidence }
}

function allSession() {
	const store = new SessionAutoApprovalStore()
	store.setOverride("task-aa02c2", "all")
	return store
}

describe("ACT-CLINEMM-AA-02-C2 W4 — frozen conservative contract on the real policy seam", () => {
	it("F1 (differential closed): opaque compound under task ALL is ASK (no representation-expansion); equals array form ASK", () => {
		const compound = { command: `cat ${outsideA}; echo ---; cat ${outsideB}`, requires_approval: false }
		const c = productionCompose(compound, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c2",
			store: allSession(),
		})
		expect(c.override).toBe("all")
		const compoundResult = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization)
		// opaque => indeterminate authority => ASK, never ALLOW
		expect(compoundResult.approved).toBe(false)
		expect(compoundResult.decision.kind).toBe("ask")
		expect(compoundResult.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")

		// array form of the SAME out-of-workspace read => ASK (realpath gate)
		const array = { commands: [`cat ${outsideA}`, "echo ---", `cat ${outsideB}`], requires_approval: false }
		const a = productionCompose(array, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c2",
			store: allSession(),
		})
		const arrayResult = evaluateCommandToolApprovalWithPlan(a.toolInput, a.hostAuthorization)
		expect(arrayResult.approved).toBe(false)
		expect(arrayResult.decision.kind).toBe("ask")
		expect(arrayResult.decision.source).toBe("host_workspace_realpath_authority")

		// representation change no longer increases permission
		expect(compoundResult.decision.kind).toBe(arrayResult.decision.kind)
	})

	it("F1 (non-expansion): opaque form is never MORE permissive than the determinate array form (in-workspace read)", () => {
		// determinate array of an in-workspace read => ALLOW (valid grant preserved)
		const arrayIn = { commands: [`cat ${insideFile}`], requires_approval: false }
		const a = productionCompose(arrayIn, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c2",
			store: allSession(),
		})
		const arrayResult = evaluateCommandToolApprovalWithPlan(a.toolInput, a.hostAuthorization)
		expect(arrayResult.decision.kind).toBe("allow")

		// opaque compound of the same in-workspace read => conservative ASK
		const compoundIn = { command: `wc -l ${insideFile} && cat ${insideFile}`, requires_approval: false }
		const o = productionCompose(compoundIn, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c2",
			store: allSession(),
		})
		const opaqueResult = evaluateCommandToolApprovalWithPlan(o.toolInput, o.hostAuthorization)
		expect(opaqueResult.approved).toBe(false)
		expect(opaqueResult.decision.kind).toBe("ask")
		// rank(ask) >= rank(allow) => representation change did not enlarge authority
		expect(["allow", "ask", "deny"].indexOf(opaqueResult.decision.kind)).toBeGreaterThanOrEqual(
			["allow", "ask", "deny"].indexOf(arrayResult.decision.kind),
		)
	})

	it("F4 (valid grant preserved): determinate in-workspace read under task ALL still ALLOWs", () => {
		const input = { command: `cat ${insideFile}`, requires_approval: false }
		const c = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c2",
			store: allSession(),
		})
		const result = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization)
		expect(result.approved).toBe(true)
		expect(result.decision.kind).toBe("allow")
	})

	it("F3 (unknown-authority safety): determinate outside-workspace read stays ASK (realpath gate untouched)", () => {
		const input = { command: `cat ${outsideA}`, requires_approval: false }
		const c = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c2",
			store: allSession(),
		})
		const result = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).toBe("host_workspace_realpath_authority")
	})

	it("F2 (explicit refusal conservation): hard deny remains DENY for the opaque compound under task ALL", () => {
		const input = { command: `cat ${outsideA}; echo ---`, requires_approval: false }
		const c = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c2",
			store: allSession(),
		})
		const withDeny: CommandHostAuthorization = {
			...c.hostAuthorization,
			explicitDenyRules: [{ pattern: /cat /, source: "aa02c2_fixture_hard_deny" }],
		}
		const result = evaluateCommandToolApprovalWithPlan(c.toolInput, withDeny)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("deny")
		expect(result.decision.source).toBe("host_hard_deny")
	})

	// NOTE (AA-02-C2-C1, finding 2): this case is the ABSENT-DELEGATION control
	// (valid active task, no applicable task-level delegation -> base manual
	// policy -> ASK). It is NOT an invalid/stale/mismatched task-identity
	// witness; that distinct state is exercised in the C2-C1 correspondence
	// suite through the real SessionAutoApprovalStore binding boundary.
	it("F6 (absent delegation control): without an applicable task ALL delegation the same in-workspace read is ASK (manual base)", () => {
		const input = { command: `cat ${insideFile}`, requires_approval: false }
		const c = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c2",
			store: new SessionAutoApprovalStore(),
		})
		expect(c.override).toBe("none")
		const result = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
	})
})
