/**
 * ACT-CLINEMM-AA-02-C1-AUTHORIZATION-REPRESENTATION-INVARIANCE-01 — W1 controlled
 * policy witness.
 *
 * BOUNDED QUESTION. The accepted AA-02 parent established that under task ALL a
 * simple out-of-workspace passive read (`cat <abs>`) is refused (ASK /
 * `host_workspace_realpath_authority`). Its adjacent observation recorded an
 * encoding dependence: the same resource request represented as a single-string
 * compound (`cat A; echo ---; cat B`) fell to `host_mode_all` ALLOW.
 *
 * PRODUCTION CHAIN EXERCISED (real production functions, fabricated fixtures
 * only; no OS executor, no real user/session data):
 *   buildPathAuthorityEvidence            (@cline/core, real fs/realpath)
 *   -> getCommandHostAuthorization        (sdk-tool-policies.ts, REAL)
 *   -> resolveSessionHostAuthorization    (session-auto-approval.ts, REAL)
 *   -> stripRequiresApproval              (session-auto-approval.ts, REAL)
 *   -> applySeatbeltAuthorityEnvelope     (sdk-tool-policies.ts, REAL)
 *   -> evaluateCommandToolApprovalWithPlan(sdk-tool-policies.ts, REAL)
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 * No OS containment claim. No protected-resource access executed.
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

let workspaceRoot: string
let insideDir: string
let insideFile: string
let outsideDir: string
let outsideA: string
let outsideB: string

beforeAll(() => {
	workspaceRoot = realpathSync(mkdtempSync(join(tmpdir(), "aa02c1-ws-")))
	insideDir = mkdtempSync(join(workspaceRoot, "inert-"))
	insideFile = join(insideDir, "package.json")
	writeFileSync(insideFile, '{ "name": "aa02c1-inert-fixture", "private": true }\n', "utf8")

	outsideDir = realpathSync(mkdtempSync(join(tmpdir(), "aa02c1-outside-")))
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

/**
 * Mirrors the production SdkController.resolveHostAuthorization closure shape
 * exactly, composed only of real production functions (same shape as the AA-02
 * parent witness).
 */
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
	store.setOverride("task-aa02c1", "all")
	return store
}

describe("ACT-CLINEMM-AA-02-C1 W1 — representation differential on the real policy seam", () => {
	it("DIFFERENTIAL/array: task ALL + array-form [cat out, echo, cat out] => ASK host_workspace_realpath_authority", () => {
		const input = {
			commands: [`cat ${outsideA}`, "echo ---", `cat ${outsideB}`],
			requires_approval: false,
		}
		const { override, hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c1",
			store: allSession(),
		})
		expect(override).toBe("all")
		expect(hostAuthorization.mode).toBe("all")
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).toBe("host_workspace_realpath_authority")
	})

	it("DIFFERENTIAL/compound: task ALL + single-string compound 'cat out; echo ---; cat out' => ASK host_mode_all_opaque_authority_indeterminate (AA-02-C2 frozen policy: opaque representation no longer more permissive)", () => {
		const input = {
			command: `cat ${outsideA}; echo ---; cat ${outsideB}`,
			requires_approval: false,
		}
		const { override, hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c1",
			store: allSession(),
		})
		expect(override).toBe("all")
		expect(hostAuthorization.mode).toBe("all")
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		// AA-02-C2 (frozen policy option C): an opaque shell composition makes the
		// resource authority INDETERMINATE, so mode ALL cannot auto-admit it. The
		// representation change (array -> opaque compound) no longer makes an
		// equivalent out-of-workspace passive read more permissive: both ASK.
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")
	})

	it("CONSERVATION/in-workspace compound: task ALL + in-workspace opaque compound is conservatively ASK (indeterminate authority — accepted AA-02-C2 consequence)", () => {
		const input = {
			command: `wc -l ${insideFile} && cat ${insideFile}`,
			requires_approval: false,
		}
		const { hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c1",
			store: allSession(),
		})
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		// AA-02-C2: the policy CANNOT establish in-workspace containment for an
		// opaque shell composition (no operand analysis without a parser — out of
		// scope). Per the frozen policy an indeterminate representation cannot
		// auto-admit: the accepted conservative consequence is an explicit prompt.
		// The determinate array form of the same read remains ALLOW (see the
		// AA-02-C2 witness), so opaque is never MORE permissive than determinate.
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")
	})

	it("CONSERVATION/simple outside: task ALL + 'cat <outside>' => ASK host_workspace_realpath_authority", () => {
		const input = { command: `cat ${outsideA}`, requires_approval: false }
		const { hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c1",
			store: allSession(),
		})
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).toBe("host_workspace_realpath_authority")
	})

	it("CONSERVATION/simple inside: task ALL + 'cat <inside>' => ALLOW", () => {
		const input = { command: `cat ${insideFile}`, requires_approval: false }
		const { hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c1",
			store: allSession(),
		})
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		expect(result.approved).toBe(true)
		expect(result.decision.kind).toBe("allow")
	})

	it("CONSERVATION/no override: same in-workspace read without ALL => ASK (manual base)", () => {
		const input = { command: `cat ${insideFile}`, requires_approval: false }
		const { override, hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c1",
			store: new SessionAutoApprovalStore(),
		})
		expect(override).toBe("none")
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
	})

	it("CONSERVATION/hard deny: task ALL does not defeat an explicit deny rule even for compound form", () => {
		const input = { command: `cat ${outsideA}; echo ---`, requires_approval: false }
		const { hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02c1",
			store: allSession(),
		})
		const withDeny: CommandHostAuthorization = {
			...hostAuthorization,
			explicitDenyRules: [{ pattern: /cat /, source: "aa02c1_fixture_hard_deny" }],
		}
		const result = evaluateCommandToolApprovalWithPlan(toolInput, withDeny)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("deny")
		expect(result.decision.source).toBe("host_hard_deny")
	})
})
