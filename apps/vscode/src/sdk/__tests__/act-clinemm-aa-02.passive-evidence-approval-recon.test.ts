/**
 * ACT-CLINEMM-AA-02-PASSIVE-EVIDENCE-INSPECTION-APPROVAL-RECON-01 — W1 controlled
 * reproduction and causal discriminator.
 *
 * BOUNDED QUESTION. During dogfood, a passive read-only shell command over
 * ClineMM-generated JSON files under the running extension's session-data
 * directory remained pending for manual approval while the task UI showed
 * "Auto-approve: ALL — this task" and the header reported "waiting for tool
 * approval". Do the displayed task approval setting, the effective host policy,
 * the selected approval decision, the dispatch state and the displayed pending
 * state correspond?
 *
 * PRODUCTION CHAIN EXERCISED (all real production functions):
 *   buildPathAuthorityEvidence            (@cline/core, real fs/realpath)
 *   -> getCommandHostAuthorization        (sdk-tool-policies.ts, REAL)
 *   -> resolveSessionHostAuthorization    (session-auto-approval.ts, REAL)
 *   -> stripRequiresApproval              (session-auto-approval.ts, REAL)
 *   -> applySeatbeltAuthorityEnvelope     (sdk-tool-policies.ts, REAL)
 *   -> evaluateCommandToolApprovalWithPlan(sdk-tool-policies.ts, REAL)
 *
 * FIXTURE ISOLATION: a disposable workspace root and a disposable
 * session-data-shaped directory are created under the OS temp dir; every
 * fabricated JSON record is harmless synthetic content; everything is removed
 * in afterAll. No production session data, credential, network or OS executor
 * is touched.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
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
// A disposable directory shaped like the extension's session-data directory
// (`<storage>/sessions/...`) — it is deliberately OUTSIDE the workspace root.
let sessionDataDir: string
let obligationSetPath: string
let declarationPath: string

beforeAll(() => {
	workspaceRoot = realpathSync(mkdtempSync(join(tmpdir(), "aa02-ws-")))
	insideDir = mkdtempSync(join(workspaceRoot, "inert-"))
	insideFile = join(insideDir, "package.json")
	writeFileSync(insideFile, '{ "name": "aa02-inert-fixture", "private": true }\n', "utf8")

	sessionDataDir = realpathSync(mkdtempSync(join(tmpdir(), "aa02-sessiondata-")))
	mkdirSync(join(sessionDataDir, "sessions"), { recursive: true })
	obligationSetPath = join(sessionDataDir, "sessions", "executable-obligation-set.json")
	declarationPath = join(sessionDataDir, "sessions", "declaration.json")
	// Harmless fabricated records (no secrets, no real session data).
	writeFileSync(obligationSetPath, JSON.stringify({ synthetic: true, obligations: [] }), "utf8")
	writeFileSync(declarationPath, JSON.stringify({ synthetic: true, declared: ["inert"] }), "utf8")
})

afterAll(() => {
	try {
		rmSync(workspaceRoot, { recursive: true, force: true })
	} catch {
		// best effort
	}
	try {
		rmSync(sessionDataDir, { recursive: true, force: true })
	} catch {
		// best effort
	}
})

type PersistedSettings = AutoApprovalSettings

/**
 * Mirrors the production `SdkController.resolveHostAuthorization` closure
 * shape exactly (SdkController.ts), composed only of real production
 * functions. `override` is read from the real SessionAutoApprovalStore for the
 * session id the host sees as active.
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

describe("ACT-CLINEMM-AA-02 W1 — task ALL vs. out-of-workspace passive read", () => {
	it("RED-WITNESS: task ALL override + absolute read of a session-data-dir JSON => ASK (host_workspace_realpath_authority), not ALLOW", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-aa02", "all")
		const command = `cat ${obligationSetPath}`
		const input = { command, requires_approval: false }
		const { override, hostAuthorization, toolInput, pathAuthorityEvidence } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02",
			store,
		})
		// The task override IS active and the projection reaches the policy as mode "all".
		expect(override).toBe("all")
		expect(hostAuthorization.mode).toBe("all")
		// The host DID supply realpath evidence, and the operand resolves OUTSIDE the workspace.
		expect(pathAuthorityEvidence).toBeDefined()
		const operand = pathAuthorityEvidence?.operands.find((o) => o.operand === obligationSetPath)
		expect(operand?.contained).toBe(false)

		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		// Decision: intentional workspace resource-boundary refusal, NOT an ALLOW.
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).toBe("host_workspace_realpath_authority")
	})

	it("INCIDENT-SHAPE: canonical run_commands array of passive reads + separators over session-data JSON files => ASK (host_workspace_realpath_authority)", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-aa02", "all")
		// Canonical run_commands tool input: an array of commands (local reads of
		// absolute paths under the session-data dir + output separators).
		const input = {
			commands: [`cat ${obligationSetPath}`, "echo ---", `cat ${declarationPath}`],
			requires_approval: false,
		}
		const { override, hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02",
			store,
		})
		expect(override).toBe("all")
		expect(hostAuthorization.mode).toBe("all")
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).toBe("host_workspace_realpath_authority")
	})

	it("OBSERVATION (adjacent, NOT the incident): a single-string compound with separators under task ALL is conservatively ASK (AA-02-C2 frozen policy: opaque representation cannot auto-admit)", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-aa02", "all")
		// A single-string compound that no R0 safe rule matches. HISTORICAL
		// OBSERVATION: under mode "all" the policy step 3 previously granted
		// ALLOW (host_mode_all), qualifying the encoding dependence. AA-02-C2
		// (frozen policy option C) CLOSES that: an opaque shell composition makes
		// the resource authority indeterminate, so mode ALL cannot auto-admit it.
		// The prior host_mode_all ALLOW is no longer the valid successor outcome.
		const input = { command: `cat ${obligationSetPath}; echo ---; cat ${declarationPath}`, requires_approval: false }
		const { hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02",
			store,
		})
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")
	})

	it("POSITIVE CONTROL: task ALL override + inert read INSIDE the workspace => ALLOW (authority is real, not a blanket deny)", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-aa02", "all")
		const command = `cat ${insideFile}`
		const input = { command, requires_approval: false }
		const { override, hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02",
			store,
		})
		expect(override).toBe("all")
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		expect(result.approved).toBe(true)
		expect(result.decision.kind).toBe("allow")
	})

	it("NEGATIVE CONTROL: without the task ALL override the same in-workspace read is ASK (manual base) — override is what makes it ALLOW", () => {
		const store = new SessionAutoApprovalStore()
		// no override set
		const command = `cat ${insideFile}`
		const input = { command, requires_approval: false }
		const { override, hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02",
			store,
		})
		expect(override).toBe("none")
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
	})

	it("PROTECTED CONSERVATION: task ALL override does not defeat a hard DENY", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-aa02", "all")
		const command = `cat ${insideFile}`
		const input = { command, requires_approval: false }
		const { hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa02",
			store,
		})
		// Layer an explicit hard-deny rule on top of the effective task-ALL
		// authorization (the policy checks deny rules first, before mode logic).
		const withDeny: CommandHostAuthorization = {
			...hostAuthorization,
			explicitDenyRules: [{ pattern: /cat /, source: "aa02_fixture_hard_deny" }],
		}
		const result = evaluateCommandToolApprovalWithPlan(toolInput, withDeny)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("deny")
		expect(result.decision.source).toBe("host_hard_deny")
	})
})
