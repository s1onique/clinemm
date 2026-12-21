/**
 * ACT-CLINEMM-AA-02-C3-C3-PIPELINE-AUTHORITY-DISCRIMINATION-AND-FACTORY-CORPUS-QUALIFICATION-01
 *
 * W1 causal discriminator + W2 bounded correction witnesses on the REAL
 * production seam (path-authority evidence -> host authorization -> session
 * ALL projection -> Seatbelt envelope -> MvdanShHelper -> evaluator).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * REPRODUCED DEFECT (pre-fix, LIVE incident 2026-12-21 22:12-22:13 local):
 * under the effective task ALL grant with mandatory Seatbelt, a routine
 * read-only inspection whose ARGUMENT contains a QUOTED shell metacharacter
 * literal — the dominant LIVE shape is a `grep` BRE alternation `'a\|b'` —
 * produced ASK / `host_mode_all_opaque_authority_indeterminate` even though
 * the parser proved every argv element `static` and the AST had no operator.
 *
 * GOVERNING CAUSE (not the pipe hypothesis): `classifyCmd` renders argv with
 * `renderArgv` (name + args joined by spaces, quoting dropped), so a literal
 * `|` inside a static argument tripped `isOpaqueShellRendered`. The leaf
 * therefore carried source `rendered-opaque`, and `stmtModeAllAuthorized`
 * accepts only `no-rule-match` ASK leaves, so the mode-ALL opaque-authority
 * promotion was refused.
 *
 * POST-FIX: when every argv element is parser-proven `static` (protocol >= 3,
 * `argProvenance` present, length-matched, all "static"), only the command
 * NAME can still carry shell syntax.
 *
 * CONSERVATIVE FAMILIES RETAINED (genuine ASK, not repaired here): glob
 * operand binding, non-sensitive-write redirect, relative `cd`, and absent
 * parser authority (ablation).
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { buildPathAuthorityEvidence, type CommandHostAuthorization } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
	applySeatbeltAuthorityEnvelope,
	evaluateCommandToolApprovalWithPlan,
	getCommandHostAuthorization,
} from "../sdk-tool-policies"
import { resolveSessionHostAuthorization, SessionAutoApprovalStore, stripRequiresApproval } from "../session-auto-approval"

let workspaceRoot: string
const parserHelper = new MvdanShHelper(defaultParserHelperLocator())

/** Paths the transcribed LIVE corpus operates on (SYNTHETIC_REAL placeholders). */
const FILES: Record<string, string> = {
	"src/alpha.ts": "export const alpha = 1\n// needle\nexport const needle = 1\n",
	"src/beta.ts": "export const beta = 2\n// needle\n",
	"sdk/packages/agents/src/agent-runtime.ts": "export const x = 1\n",
	"sdk/packages/agents/src/agent-runtime.test.ts": "export const t = 1\n",
	"sdk/packages/agents/package.json": "{}\n",
	"sdk/packages/core/src/observability/context-economics-preparation-capture.ts": "export const c = 1\n",
	"apps/vscode/src/sdk/cache-economics-export.ts": "export const e = 1\n",
	"apps/vscode/package.json": "{}\n",
	"apps/vscode/vitest.config.ts": "export default {}\n",
	".factory/acts/ACT-X/REPORT.md": "# report\n",
	"tools/formal-verification/verification/haa0403c6c1.formal-correspondence.ts": "export {}\n",
}

beforeAll(() => {
	workspaceRoot = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3c3-corpus-")))
	for (const [rel, content] of Object.entries(FILES)) {
		const p = join(workspaceRoot, rel)
		mkdirSync(dirname(p), { recursive: true })
		writeFileSync(p, content, "utf8")
	}
})

afterAll(() => {
	try {
		rmSync(workspaceRoot, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

/** Mirrors the production SdkController authorization closure with mode ALL +
 * mandatory Seatbelt. */
function compose(commands: string[]) {
	const store = new SessionAutoApprovalStore()
	store.setOverride("task-aa02c3c3", "all")
	const override = store.getOverride("task-aa02c3c3")
	const evidence = buildPathAuthorityEvidence({
		workspaceRoots: [workspaceRoot],
		cwd: workspaceRoot,
		command: commands,
	})
	const pathAuthorityEvidence = evidence.ok ? evidence.evidence : undefined
	let hostAuthorization: CommandHostAuthorization = getCommandHostAuthorization(
		"run_commands",
		DEFAULT_AUTO_APPROVAL_SETTINGS,
		undefined,
		{
			workspaceRoots: pathAuthorityEvidence?.roots,
			cwd: pathAuthorityEvidence?.cwd ?? undefined,
			pathAuthorityEvidence,
		},
		commands,
	)
	let toolInput: unknown = commands
	if (override === "all") {
		const projected = resolveSessionHostAuthorization(hostAuthorization, override)
		if (projected) hostAuthorization = projected
		toolInput = stripRequiresApproval(commands)
		hostAuthorization = applySeatbeltAuthorityEnvelope(hostAuthorization, "seatbelt-experimental")
	}
	return { hostAuthorization, toolInput }
}

/** Real evaluator + real parser helper (complete authority evidence). */
async function evaluate(commands: string[]) {
	const c = compose(commands)
	const parserResult = await parserHelper.invoke(c.toolInput)
	return evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization, {
		parserResult: parserResult as never,
	})
}

/** ABLATION: same command, same grant, but WITHOUT the parser determination. */
function evaluateWithoutParser(commands: string[]) {
	const c = compose(commands)
	return evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization)
}

interface Row {
	id: string
	commands: string[]
	expectKind: "allow" | "ask"
}

/**
 * FROZEN FACTORY CORPUS — transcribed from the observed LIVE routine Factory
 * repository-inspection workload (session 1797880312175_69o0l, 2026-12-21,
 * trace clinemm-v2-87ab9971-mxxnhzvx.jsonl), rewritten onto a disposable
 * synthetic repo with the same path structure/binding facts.
 * QP = quoted-pipe literal family (the defect), CTL = LIVE successful control,
 * GEN = genuine/conservative ASK family retained.
 */
const CORPUS: Row[] = [
	// --- QP: the defect family (LIVE ASK -> post-fix ALLOW) ---
	{
		id: "QP1_single_quoted_alternation_pipe_head",
		commands: [`grep -rn 'alpha\\|needle' sdk/packages | head -40`],
		expectKind: "allow",
	},
	{
		id: "QP2_double_quoted_alternation_pipe_head",
		commands: [`grep -rn "alpha\\|needle\\|beta" sdk/packages | head -40`],
		expectKind: "allow",
	},
	{
		id: "QP3_alternation_include_glob_pipe_head",
		commands: [`grep -rn 'alpha\\|beta' sdk/packages --include='*.ts' | head -40`],
		expectKind: "allow",
	},
	{
		id: "QP4_alternation_with_second_sed_member",
		commands: [`grep -rn 'alpha\\|needle' sdk/packages | head -40`, `sed -n '1,120p' .factory/acts/ACT-X/REPORT.md`],
		expectKind: "allow",
	},
	{ id: "QP5_alternation_no_pipeline_single", commands: [`grep -rn 'alpha\\|beta' src`], expectKind: "allow" },
	{
		id: "QP6_grep_v_pipeline_with_alternation",
		commands: [`grep -rn 'alpha\\|needle' apps/vscode/src --include='*.ts' | grep -v dist | head -20`],
		expectKind: "allow",
	},
	{
		id: "QP7_ls_basename_alternation",
		commands: [`ls sdk/packages/core/src/observability/ | grep -i 'alpha\\|beta'`],
		expectKind: "allow",
	},
	{
		id: "QP8_grep_anchor_alternation_range",
		commands: [`grep -n 'alpha\\|beta' sdk/packages/agents/src/agent-runtime.ts | head -80`],
		expectKind: "allow",
	},
	// --- CTL: successful LIVE controls (must stay ALLOW) ---
	{ id: "CTL1_ls_pipe_head", commands: [`ls -la .factory/acts | head -40`], expectKind: "allow" },
	{ id: "CTL2_sed_line_range", commands: [`sed -n '1,120p' apps/vscode/vitest.config.ts`], expectKind: "allow" },
	{ id: "CTL3_grep_plain_pipe_head", commands: [`grep -rn alpha src | head -20`], expectKind: "allow" },
	{ id: "CTL4_cat_pipe_head", commands: [`cat src/alpha.ts | head -5`], expectKind: "allow" },
	{
		id: "CTL5_head_pipe_tail",
		commands: [`head -40 sdk/packages/agents/src/agent-runtime.ts | tail -5`],
		expectKind: "allow",
	},
	{ id: "CTL6_find_quoted_static_pattern_pipe_head", commands: [`find src -name '*.ts' | head -10`], expectKind: "allow" },
	{ id: "CTL7_ls_existing_file_devnull_pipe_head", commands: [`ls src/alpha.ts 2>/dev/null | head`], expectKind: "allow" },
	{
		id: "CTL8_multi_member_all_read",
		commands: [
			`sed -n '1,120p' apps/vscode/vitest.config.ts`,
			`sed -n '1,80p' src/alpha.ts`,
			`grep -rn alpha src | head -20`,
		],
		expectKind: "allow",
	},
	{ id: "CTL9_ls_glob_free_dir_pipe_head", commands: [`ls sdk/packages/agents/src | head -60`], expectKind: "allow" },
	// --- GEN: genuine / conservative ASK families retained ---
	{ id: "GEN1_glob_operand_unbound", commands: [`ls src/*.ts | head -40`], expectKind: "ask" },
	{ id: "GEN2_non_sensitive_write_redirect", commands: [`ls src/alpha.ts 2>&1`], expectKind: "ask" },
	{ id: "GEN3_relative_cd_composition", commands: [`cd src && ls alpha.ts`], expectKind: "ask" },
	{
		id: "GEN4_relative_cd_timeout_redirect",
		commands: [`cd src && timeout 30 cat alpha.ts 2>&1 | tail -5`],
		expectKind: "ask",
	},
	{
		// Reused conservative negative fixture from the parent C3-C2 ACT: a
		// composition containing a hard-floor leaf is never promoted.
		id: "GEN5_hard_floor_destructive_leaf",
		commands: [`echo hi | rm -rf "$HOME"`],
		expectKind: "ask",
	},
]

describe("ACT-CLINEMM-AA-02-C3-C3 — pipeline authority discrimination", () => {
	it("W1/W2 frozen corpus classifies correctly under established authority", async () => {
		const results: string[] = []
		for (const row of CORPUS) {
			const r = await evaluate(row.commands)
			results.push(`${row.id}\t${r.decision.kind}\t${r.decision.source}\t${JSON.stringify(row.commands)}`)
			expect(r.decision.kind, `${row.id} kind`).toBe(row.expectKind)
		}
		console.log(`\n=== AA02C3C3 CORPUS ===\n${results.join("\n")}\n=== END CORPUS ===`)
	})

	it("REPRESENTATION NON-AMPLIFICATION: quoted-pipe literal promotes like its unquoted sibling", async () => {
		const quoted = await evaluate([`grep -rn 'alpha\\|beta' src | head -20`])
		const plain = await evaluate([`grep -rn alpha src | head -20`])
		expect(quoted.decision.kind).toBe("allow")
		expect(plain.decision.kind).toBe("allow")
		expect(quoted.approved).toBe(true)
		expect(plain.approved).toBe(true)
	})

	it("ABLATION/NECESSITY: without parser determination the same command keeps the conservative ASK", () => {
		const ablated = evaluateWithoutParser([`grep -rn 'alpha\\|beta' src | head -20`])
		expect(ablated.decision.kind).toBe("ask")
		expect(ablated.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(ablated.approved).toBe(false)
	})

	it("CONSERVATION: an expansion-derived (non-static) argument keeps the opaque refusal", async () => {
		const expanded = await evaluate([`grep -rn "$ALPHA_BETA" src | head -20`])
		expect(expanded.decision.kind).toBe("ask")
		expect(expanded.approved).toBe(false)
	})

	it("CONSERVATION: named hard-deny precedence survives the correction", () => {
		const c = compose([`grep -rn 'alpha\\|beta' src | head -20`])
		const withDeny: CommandHostAuthorization = {
			...c.hostAuthorization,
			explicitDenyRules: [{ pattern: /grep/u, source: "aa02c3c3_fixture_hard_deny" }],
		}
		const r = evaluateCommandToolApprovalWithPlan(c.toolInput, withDeny)
		expect(r.decision.kind).toBe("deny")
		expect(r.decision.source).toBe("host_hard_deny")
		expect(r.mandatorySeatbeltExecution).toBe(false)
	})

	it("CONTAINMENT CONSERVATION: corrected automatic path keeps the mandatory Seatbelt obligation", async () => {
		const r = await evaluate([`grep -rn 'alpha\\|beta' src | head -20`])
		expect(r.decision.kind).toBe("allow")
		expect(r.mandatorySeatbeltExecution).toBe(true)
		expect(r.executionPlan).toBeDefined()
	})

	it("GENUINE UNCERTAINTY: outside a task ALL grant the quoted-pipe shape stays ASK", async () => {
		const command = [`grep -rn 'alpha\\|beta' src | head -20`]
		const evidence = buildPathAuthorityEvidence({
			workspaceRoots: [workspaceRoot],
			cwd: workspaceRoot,
			command,
		})
		const pathAuthorityEvidence = evidence.ok ? evidence.evidence : undefined
		const hostAuthorization = getCommandHostAuthorization(
			"run_commands",
			DEFAULT_AUTO_APPROVAL_SETTINGS,
			undefined,
			{
				workspaceRoots: pathAuthorityEvidence?.roots,
				cwd: pathAuthorityEvidence?.cwd ?? undefined,
				pathAuthorityEvidence,
			},
			command,
		)
		const projected = resolveSessionHostAuthorization(hostAuthorization, "none")
		const effective = projected ?? hostAuthorization
		const parserResult = await parserHelper.invoke(command)
		const r = evaluateCommandToolApprovalWithPlan(command, effective, {
			parserResult: parserResult as never,
		})
		expect(r.approved).toBe(false)
		expect(r.decision.kind).not.toBe("allow")
	})
})
