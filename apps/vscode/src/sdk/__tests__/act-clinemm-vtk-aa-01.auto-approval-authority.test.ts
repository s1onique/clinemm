/**
 * ACT-CLINEMM-VTK-AA-01 — Auto-Approval Authority and Authorization Conservation
 *
 * Production-seam witnesses for ordinary command approval under an effective
 * task-scoped ALL override ("Auto-approve: ALL — this task").
 *
 * The production chain exercised here is the real one:
 *
 *   getCommandHostAuthorization(persisted settings, workspace context)
 *   -> resolveSessionHostAuthorization(base, "all")
 *   -> stripRequiresApproval
 *   -> applySeatbeltAuthorityEnvelope
 *   -> evaluateCommandToolApprovalWithPlan
 *
 * RED (pre-repair): a task-scoped ALL override composed over the DEFAULT
 * persisted settings (executeSafeCommands=false => manual base auth) drops
 * the host workspace/path-authority context, so the R0 path-bearing safe
 * rules (host_safe_ls / host_safe_head_path / host_safe_cat) fail closed with
 * `host_workspace_realpath_authority` and the ordinary read-only command
 * reaches the manual Run Command / Reject card even though the task is
 * authorized ALL and no independent veto applies.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { buildPathAuthorityEvidence, type CommandHostAuthorization, commandHostAuthorization } from "@cline/core"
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
let pkgPath: string

beforeAll(() => {
	workspaceRoot = realpathSync(process.cwd())
	mkdirSync(join(workspaceRoot, ".factory/tmp"), { recursive: true })
	insideDir = mkdtempSync(join(workspaceRoot, ".factory/tmp/aa01-"))
	pkgPath = join(insideDir, "package.json")
	writeFileSync(pkgPath, '{ "name": "aa01-witness", "scripts": { "test": "vitest" } }\n', "utf8")
})

afterAll(() => {
	try {
		rmSync(insideDir, { recursive: true, force: true })
	} catch {
		// ignore
	}
})

type PersistedSettings = AutoApprovalSettings

/**
 * Mirrors the production `SdkController.resolveHostAuthorization` closure
 * shape exactly (SdkController.ts:2598..2690), using only real production
 * functions. `override` is read from the real SessionAutoApprovalStore via
 * the session id the host would see as active.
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
	return { override, hostAuthorization, toolInput }
}

describe("ACT-CLINEMM-VTK-AA-01: effective task ALL authorizes ordinary eligible commands", () => {
	it("P02 RED/GREEN: ALL — this task (DEFAULT persisted settings), ordinary read-only command inside workspace => AutoGrant", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-aa01", "all")

		const shapes = [`head -20 ${pkgPath}`, `ls ${insideDir}`, `cat ${pkgPath}`, `grep -n "scripts" ${pkgPath} | head -20`]
		for (const command of shapes) {
			const input = { command, requires_approval: false }
			const { override, hostAuthorization, toolInput } = productionCompose(input, {
				settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
				activeSessionId: "task-aa01",
				store,
			})
			expect(override).toBe("all")
			const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
			expect({ command, approved: result.approved, kind: result.decision.kind, source: result.decision.source }).toEqual({
				command,
				approved: true,
				kind: "allow",
				source: expect.any(String),
			})
		}
	})

	it("P03: ALL — this task + model requires_approval=true => still AutoGrant (model hint cannot defeat task ALL)", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-aa01", "all")
		const command = `head -20 ${pkgPath}`
		const input = { command, requires_approval: true }
		const { hostAuthorization, toolInput } = productionCompose(input, {
			settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
			activeSessionId: "task-aa01",
			store,
		})
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		expect(result.approved).toBe(true)
		expect(result.decision.kind).toBe("allow")
	})

	it("P04 conservation: independent hard DENY veto still wins under ALL", () => {
		const base = commandHostAuthorization({
			mode: "manual",
			explicitDenyRules: [{ source: "aa01_unit_deny", pattern: /^\s*cat\b/u }],
		})
		const sessionAuth = resolveSessionHostAuthorization(base, "all")
		expect(sessionAuth).toBeDefined()
		const result = evaluateCommandToolApprovalWithPlan({ command: `cat ${pkgPath}`, requires_approval: false }, sessionAuth!)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("deny")
	})

	it("P05 conservation: manual mode (no override) still requires approval", () => {
		const store = new SessionAutoApprovalStore()
		const { override, hostAuthorization, toolInput } = productionCompose(
			{ command: `head -20 ${pkgPath}`, requires_approval: false },
			{ settings: DEFAULT_AUTO_APPROVAL_SETTINGS, activeSessionId: "task-aa01", store },
		)
		expect(override).toBe("none")
		expect(hostAuthorization.mode).toBe("manual")
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
	})

	it("P08 conservation: stale session binding (different session id) does NOT carry ALL", () => {
		const store = new SessionAutoApprovalStore()
		store.setOverride("task-old", "all")
		expect(store.getOverride("task-new")).toBe("none")
		const { override, hostAuthorization } = productionCompose(
			{ command: `head -20 ${pkgPath}`, requires_approval: false },
			{ settings: DEFAULT_AUTO_APPROVAL_SETTINGS, activeSessionId: "task-new", store },
		)
		expect(override).toBe("none")
		expect(hostAuthorization.mode).toBe("manual")
	})

	it("P14 conservation: outside-workspace operand remains fail-closed under ALL", () => {
		const outsideDir = mkdtempSync(join(workspaceRoot, "../../aa01-outside-"))
		const outsideFile = join(outsideDir, "secret.txt")
		writeFileSync(outsideFile, "outside\n", "utf8")
		try {
			const store = new SessionAutoApprovalStore()
			store.setOverride("task-aa01", "all")
			const input = { command: `cat ${outsideFile}`, requires_approval: false }
			const { hostAuthorization, toolInput } = productionCompose(input, {
				settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
				activeSessionId: "task-aa01",
				store,
			})
			const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
			expect(result.approved).toBe(false)
			expect(result.decision.kind).toBe("ask")
		} finally {
			rmSync(outsideDir, { recursive: true, force: true })
		}
	})

	it("P10 conservation: safe-only mode (executeSafeCommands=true, no override) unchanged", () => {
		const settings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
		}
		const store = new SessionAutoApprovalStore()
		const { override, hostAuthorization, toolInput } = productionCompose(
			{ command: `head -20 ${pkgPath}`, requires_approval: false },
			{ settings, activeSessionId: "task-aa01", store },
		)
		expect(override).toBe("none")
		expect(hostAuthorization.mode).toBe("safe-only")
		const result = evaluateCommandToolApprovalWithPlan(toolInput, hostAuthorization)
		expect(result.approved).toBe(true)
	})
})
