/**
 * AAR-01 — SEAM PROBE (scratch, not evidence, not an oracle).
 *
 * Empirically enumerates candidate repeated custody/inventory composites under
 * an effective task-scoped ALL grant (real production authorisation + real
 * canonical policy + real V2 parser helper) and reports the OBSERVED decision
 * kind / source / refusal classification / containment obligation.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { buildPathAuthorityEvidence } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, it, vi } from "vitest"
import {
	evaluateCommandToolApprovalWithPlan,
	getCommandHostAuthorization,
	applySeatbeltAuthorityEnvelope,
	isCommandTool,
	isToolAutoApproved,
} from "./sdk-tool-policies"
import { resolveEffectiveAutoApproval, resolveSessionHostAuthorization } from "./session-auto-approval"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { createTaskProxy } from "./task-proxy"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

const parserHelper = new MvdanShHelper(defaultParserHelperLocator())
let inertWorkspace: string

beforeAll(() => {
	mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
	inertWorkspace = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aar01-probe-")))
	mkdirSync(join(inertWorkspace, ".factory"), { recursive: true })
	mkdirSync(join(inertWorkspace, "apps/cli"), { recursive: true })
	mkdirSync(join(inertWorkspace, "apps/vscode"), { recursive: true })
	for (const [rel, body] of Object.entries({
		"package.json": '{ "name": "aar01-inert-fixture", "private": true }\n',
		"apps/cli/package.json": '{ "name": "aar01-inert-cli", "private": true }\n',
		"apps/vscode/package.json": '{ "name": "aar01-inert-vscode", "private": true }\n',
		".factory/manifest.md": "# inert manifest\n",
	})) {
		writeFileSync(join(inertWorkspace, rel), body, "utf8")
	}
})

afterAll(() => {
	try {
		rmSync(inertWorkspace, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

const safeOnlySettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
}

async function evaluate(commands: string[]) {
	const evidence = buildPathAuthorityEvidence({
		workspaceRoots: [inertWorkspace],
		cwd: inertWorkspace,
		command: commands,
	})
	const base = getCommandHostAuthorization(
		"run_commands",
		safeOnlySettings,
		undefined,
		{
			workspaceRoots: evidence.ok ? evidence.evidence.roots : undefined,
			cwd: evidence.ok ? (evidence.evidence.cwd ?? undefined) : undefined,
			pathAuthorityEvidence: evidence.ok ? evidence.evidence : undefined,
		},
		commands,
	)
	const hostAuthorization = resolveSessionHostAuthorization(base, "all") ?? base
	const parserResult = await parserHelper.invoke(commands)
	const result = evaluateCommandToolApprovalWithPlan(commands, hostAuthorization, {
		parserResult: parserResult as never,
	})
	return {
		evidenceOk: evidence.ok,
		operands: evidence.ok ? evidence.evidence.operands.map((o) => `${o.operand}:${o.contained}`) : [],
		kind: result.decision.kind,
		source: result.decision.source,
		refusalClasses: result.decision.refusalClasses ?? null,
		approved: result.approved,
		mandatorySeatbelt: result.mandatorySeatbeltExecution,
		parserStatus: (parserResult as { parseStatus?: string } | null)?.parseStatus ?? "NULL",
	}
}

const SHAPES: Record<string, string> = {
	A: "git rev-parse HEAD && git status --short",
	B: "git status --short && git rev-parse HEAD && git branch --show-current",
	C: "ls apps/cli && ls apps/vscode",
	D: "ls apps/cli | head -5",
	E: "head -40 package.json && ls apps/cli",
	F: "pwd && git rev-parse --show-toplevel",
	G: "git rev-parse HEAD; git status --short",
	H: "wc -l package.json && head -20 package.json",
	I: "find apps/cli -name '*.ts' && ls apps/vscode",
	J: "ls -la && git log --oneline -5",
	K: "cat package.json | head -20",
	L: "ls apps/cli apps/vscode",
	M: "git diff --stat && git status --short",
	N: "head -20 package.json | tail -5",
	O: "ls apps/cli > /dev/null && git rev-parse HEAD",
}

async function evaluateDogfood(commands: string[]) {
	const evidence = buildPathAuthorityEvidence({
		workspaceRoots: [inertWorkspace],
		cwd: inertWorkspace,
		command: commands,
	})
	const baseRaw = getCommandHostAuthorization(
		"run_commands",
		safeOnlySettings,
		undefined,
		{
			workspaceRoots: evidence.ok ? evidence.evidence.roots : undefined,
			cwd: evidence.ok ? (evidence.evidence.cwd ?? undefined) : undefined,
			pathAuthorityEvidence: evidence.ok ? evidence.evidence : undefined,
		},
		commands,
	)
	const withAll = resolveSessionHostAuthorization(baseRaw, "all") ?? baseRaw
	const hostAuthorization = applySeatbeltAuthorityEnvelope(withAll, "seatbelt-experimental")
	const parserResult = await parserHelper.invoke(commands)
	const result = evaluateCommandToolApprovalWithPlan(commands, hostAuthorization, {
		parserResult: parserResult as never,
	})
	return {
		mandatorySeatbeltOnAuth: hostAuthorization.mandatorySeatbelt === true,
		kind: result.decision.kind,
		source: result.decision.source,
		refusalClasses: result.decision.refusalClasses ?? null,
		approved: result.approved,
		mandatorySeatbelt: result.mandatorySeatbeltExecution,
	}
}

describe("AAR-01 seam probe", () => {
	it("enumerates candidate shapes", async () => {
		const rows: Record<string, unknown>[] = []
		for (const [key, shape] of Object.entries(SHAPES)) {
			const single = await evaluate([shape])
			rows.push({ key, shape, ...single })
		}
		console.log("AAR01_PROBE_ROWS " + JSON.stringify(rows, null, 1))
	})

	it("array-form equivalents of the same members", async () => {
		const rows: Record<string, unknown>[] = []
		const arrays: Array<{ key: string; commands: Array<{ command: string; args: string[] }> }> = [
			{ key: "ARR_git_rev_parse", commands: [{ command: "git", args: ["rev-parse", "HEAD"] }] },
			{ key: "ARR_git_status", commands: [{ command: "git", args: ["status", "--short"] }] },
			{ key: "ARR_ls_apps_cli", commands: [{ command: "ls", args: ["apps/cli"] }] },
			{ key: "ARR_head_pkg", commands: [{ command: "head", args: ["-40", "package.json"] }] },
		]
		for (const entry of arrays) {
			const rendered = entry.commands.map((c) => `${c.command} ${c.args.join(" ")}`)
			const evidence = buildPathAuthorityEvidence({
				workspaceRoots: [inertWorkspace],
				cwd: inertWorkspace,
				command: rendered,
			})
			const base = getCommandHostAuthorization(
				"run_commands",
				safeOnlySettings,
				undefined,
				{
					workspaceRoots: evidence.ok ? evidence.evidence.roots : undefined,
					cwd: evidence.ok ? (evidence.evidence.cwd ?? undefined) : undefined,
					pathAuthorityEvidence: evidence.ok ? evidence.evidence : undefined,
				},
				rendered,
			)
			const hostAuthorization = resolveSessionHostAuthorization(base, "all") ?? base
			const parserResult = await parserHelper.invoke(entry.commands as never)
			const result = evaluateCommandToolApprovalWithPlan(entry.commands, hostAuthorization, {
				parserResult: parserResult as never,
			})
			rows.push({
				key: entry.key,
				kind: result.decision.kind,
				source: result.decision.source,
				approved: result.approved,
			})
		}
		console.log("AAR01_PROBE_ARRAYS " + JSON.stringify(rows, null, 1))
	})

	it("dogfood configuration (mode ALL + seatbelt-experimental envelope)", async () => {
		const rows: Record<string, unknown>[] = []
		const shapes: Record<string, string> = {
			...SHAPES,
			P: "ls apps/cli; ls apps/vscode",
			Q: `cd ${"__WS__"}/apps/cli && ls package.json`,
			R: `cd ${"__WS__"}/apps/cli ; ls package.json`,
			S: "bun --version && ls apps/cli",
			T: "ls apps/cli 2>&1 | head -5",
			U: "(cd apps/cli && ls package.json)",
			V: "ls apps/cli > /dev/null",
			W: "git status --short || echo none",
			X: `cd ${"__WS__"} && ls apps/cli`,
		}
		for (const [key, rawShape] of Object.entries(shapes)) {
			const shape = rawShape.replace("__WS__", inertWorkspace)
			const single = await evaluateDogfood([shape])
			rows.push({ key, shape, ...single })
		}
		console.log("AAR01_PROBE_DOGFOOD " + JSON.stringify(rows, null, 1))
	})

	it("discriminates the semicolon-form path-authority-unbound refusal", async () => {
		const rows: Record<string, unknown>[] = []
		for (const [key, shape] of Object.entries({
			C: "ls apps/cli && ls apps/vscode",
			P: "ls apps/cli; ls apps/vscode",
		})) {
			const evidence = buildPathAuthorityEvidence({
				workspaceRoots: [inertWorkspace],
				cwd: inertWorkspace,
				command: [shape],
			})
			const single = await evaluateDogfood([shape])
			rows.push({
				key,
				shape,
				evidenceOperands: evidence.ok ? evidence.evidence.operands.map((o) => `${o.operand}|${o.contained}|${o.reason}`) : null,
				...single,
			})
		}
		console.log("AAR01_PROBE_SEMI " + JSON.stringify(rows, null, 1))
	})
})
