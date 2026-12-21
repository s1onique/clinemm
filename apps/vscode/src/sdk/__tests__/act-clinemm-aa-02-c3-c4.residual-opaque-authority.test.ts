/**
 * ACT-CLINEMM-AA-02-C3-C4-RESIDUAL-OPAQUE-AUTHORITY-QUALIFICATION-01
 *
 * W0 causal classification + W1 bounded witnesses on the REAL production seam
 * (path-authority evidence -> host authorization closure -> session ALL
 * projection -> Seatbelt authority envelope -> trusted MvdanShHelper ->
 * `evaluateCommandToolApprovalWithPlan`).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * INCIDENT: session 1797891575022_mfi0s (2026-12-22 01:19-01:20 local), trace
 * `clinemm-v2-21e72d19-mxxu6l0w.jsonl`, runtime 4.1.26-22cc86ef2. The two
 * SAME-WORKSPACE pending occurrences are:
 *
 *   I1  correlationId X8G39YYZBX  toolCallId chatcmpl-tool-b57c347dce079a25
 *       4-member batch, all members `cd <workspaceRoot> && ...` inspection
 *   I2  correlationId BYZR126GZ9  toolCallId chatcmpl-tool-b60a86277277c2d1
 *       5-member batch, all members `cd <...> && shasum -a 256 ...` checksum
 *
 * Both were decided `ask / host_mode_all_opaque_authority_indeterminate` with a
 * complete parse (`parseStatus: complete`, `helperValidationPassed: true`,
 * `sourceDigestPresent: true`) and an OK path-authority snapshot
 * (`pathAuthorityEvidenceOk: true`), mandatory Seatbelt, effective task mode
 * ALL. The commands are transcribed onto a disposable synthetic repository
 * with the SAME path structure / binding facts; nothing is executed.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { buildPathAuthorityEvidence, type CommandHostAuthorization } from "@cline/core"
import { evaluateCommandRiskWithParser, evaluateStructuredCommandRisk } from "@cline/core/internal/command-risk-internal"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
	applySeatbeltAuthorityEnvelope,
	evaluateCommandToolApprovalWithPlan,
	getCommandHostAuthorization,
} from "../sdk-tool-policies"
import { resolveSessionHostAuthorization, SessionAutoApprovalStore, stripRequiresApproval } from "../session-auto-approval"

const parserHelper = new MvdanShHelper(defaultParserHelperLocator())

/** The incident's workspace root (the canonical checkout the session ran in). */
const INCIDENT_WORKSPACE_ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"

/** Disposable fixture mirroring the incident's path structure (non-sensitive). */
const FILES: Record<string, string> = {
	"package.json": '{ "name": "aa02c3c4-inert-fixture", "private": true }\n',
	"src/alpha.ts": "export const alpha = 1\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/SHA256SUMS": "deadbeef  subjects.json\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/subjects.json": "{}\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/qualification.json": "{}\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/raw/inventory-hashes.txt": "deadbeef  capabilities.json\n",
	".factory/evidence/ACT-CLINEMM-HAR-01-DSH-STATIC-ARCHITECTURAL-RECON-01/SHA256SUMS": "deadbeef  README.md\n",
	".factory/acts/ACT-CLINEMM-DHP-02.md": "# DHP-02\n",
	"factory/inventories/harness-parity/capabilities.json": "{}\n",
	"factory/inventories/harness-parity/pins.json": "{}\n",
	"factory/inventories/harness-parity/dsh/capabilities.dsh.json": "{}\n",
	"factory/inventories/harness-parity/dsh/pins.dsh.json": "{}\n",
	"factory/inventories/harness-parity/dsh/composition-index.json": "{}\n",
	"factory/inventories/harness-parity/dsh/coverage.dsh.json": "{}\n",
	"factory/inventories/harness-parity/dsh/source-inventory.json": "{}\n",
}

let workspaceRoot: string

beforeAll(() => {
	mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
	workspaceRoot = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3c4-incident-")))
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

/** Rebinds the transcribed incident command text onto the disposable fixture. */
function transcribe(command: string): string {
	return command.split(INCIDENT_WORKSPACE_ROOT).join(workspaceRoot)
}

/**
 * The OBSERVED incident authority context: effective task ALL override,
 * sandbox `seatbelt-experimental` (mandatory containment), host path-authority
 * evidence built by the production builder.
 */
function composeIncidentContext(commands: string[]) {
	const store = new SessionAutoApprovalStore()
	store.setOverride("task-aa02c3c4", "all")
	const override = store.getOverride("task-aa02c3c4")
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
	return { hostAuthorization, toolInput, pathAuthorityEvidence }
}

type IncidentRow = {
	id: string
	correlationId: string
	toolCallId: string
	commands: string[]
}

/** I1 / I2 transcribed verbatim from the incident session messages. */
const INCIDENT: IncidentRow[] = [
	{
		id: "I1_X8G39YYZBX",
		correlationId: "X8G39YYZBX",
		toolCallId: "chatcmpl-tool-b57c347dce079a25",
		commands: [
			`cd ${INCIDENT_WORKSPACE_ROOT} && git merge-base --is-ancestor e279b592108dd5108508e91a4e725444a6fb600a HEAD && echo 'ANCESTOR_OK' || echo 'NOT_ANCESTOR'; git log --oneline e279b592108dd5108508e91a4e725444a6fb600a -1; echo '--- DHP01 evidence dir'; ls .factory/evidence/ACT-CLINEMM-DHP-01/ 2>&1 | head -60`,
			`cd ${INCIDENT_WORKSPACE_ROOT} && ls .factory/evidence/ACT-CLINEMM-DHP-01/ 2>/dev/null | head -80; echo '--- acts'; ls .factory/acts/ | grep -i -E 'DHP|HAR' `,
			`cd ${INCIDENT_WORKSPACE_ROOT} && ls .factory/evidence/ | grep -i -E 'DHP|HAR|CHP'`,
			`cd ${INCIDENT_WORKSPACE_ROOT} && ls factory/inventories/harness-parity/dsh/ && echo '---' && head -c 2000 factory/inventories/harness-parity/dsh/pins.dsh.json`,
		],
	},
	{
		id: "I2_BYZR126GZ9",
		correlationId: "BYZR126GZ9",
		toolCallId: "chatcmpl-tool-b60a86277277c2d1",
		commands: [
			`cd ${INCIDENT_WORKSPACE_ROOT}/.factory/evidence/ACT-CLINEMM-DHP-01 && shasum -a 256 -c SHA256SUMS 2>&1 | tail -15`,
			`cd ${INCIDENT_WORKSPACE_ROOT}/.factory/evidence/ACT-CLINEMM-HAR-01-DSH-STATIC-ARCHITECTURAL-RECON-01 && shasum -a 256 -c SHA256SUMS 2>&1 | tail -20`,
			`cd ${INCIDENT_WORKSPACE_ROOT} && shasum -a 256 factory/inventories/harness-parity/capabilities.json factory/inventories/harness-parity/dsh/capabilities.dsh.json factory/inventories/harness-parity/dsh/pins.dsh.json factory/inventories/harness-parity/dsh/composition-index.json factory/inventories/harness-parity/dsh/coverage.dsh.json factory/inventories/harness-parity/dsh/source-inventory.json`,
			`cd ${INCIDENT_WORKSPACE_ROOT} && cat .factory/evidence/ACT-CLINEMM-DHP-01/raw/inventory-hashes.txt`,
			`cd ${INCIDENT_WORKSPACE_ROOT} && git status --short; echo '--- staged?'; git diff --cached --stat; echo '--- HEAD'; git rev-parse HEAD`,
		],
	},
]

interface ObservedMember {
	index: number
	command: string
	kind: string
	source: string
	riskDecision: string
	riskDisposition: string
	riskReasons: string[]
	structuredReasons: string[]
	cwdTransitionCount: number
	perStatement: Array<{ statementIndex: number; risk: string; source: string }>
	pathBearingOperands: Array<{ source: string; operands: string[] }>
}

interface ObservedRow {
	id: string
	correlationId: string
	toolCallId: string
	aggregateKind: string
	aggregateSource: string
	aggregateReason: string
	mandatorySeatbeltExecution: boolean
	members: ObservedMember[]
}

/** Real seam evaluation of one incident occurrence (no shell spawn anywhere). */
async function observeIncident(row: IncidentRow): Promise<ObservedRow> {
	const commands = row.commands.map(transcribe)
	const ctx = composeIncidentContext(commands)
	const parserResult = await parserHelper.invoke(ctx.toolInput)
	const aggregate = evaluateCommandToolApprovalWithPlan(ctx.toolInput, ctx.hostAuthorization, {
		parserResult: parserResult as never,
	})
	const members: ObservedMember[] = []
	for (let i = 0; i < commands.length; i++) {
		const single = [commands[i]!]
		const sctx = composeIncidentContext(single)
		const sparser = await parserHelper.invoke(sctx.toolInput)
		const sres = evaluateCommandToolApprovalWithPlan(sctx.toolInput, sctx.hostAuthorization, {
			parserResult: sparser as never,
		})
		const risk = evaluateCommandRiskWithParser({
			toolInput: sctx.toolInput,
			hostAuthorization: sctx.hostAuthorization,
			parserResult: sparser as never,
		})
		const structured = evaluateStructuredCommandRisk({
			toolInput: sctx.toolInput,
			parserResult: sparser as never,
		})
		members.push({
			index: i,
			command: commands[i]!,
			kind: sres.decision.kind,
			source: sres.decision.source,
			riskDecision: risk.decision,
			riskDisposition: risk.disposition,
			riskReasons: risk.reasons,
			structuredReasons: [...structured.reasons],
			cwdTransitionCount: structured.cwdTransitionCount,
			perStatement: structured.perStatement.map((p) => ({
				statementIndex: p.statementIndex,
				risk: p.risk,
				source: p.source,
			})),
			pathBearingOperands: structured.pathBearingOperands.map((p) => ({
				source: p.source,
				operands: [...p.operands],
			})),
		})
	}
	return {
		id: row.id,
		correlationId: row.correlationId,
		toolCallId: row.toolCallId,
		aggregateKind: aggregate.decision.kind,
		aggregateSource: aggregate.decision.source,
		aggregateReason: aggregate.decision.reason,
		mandatorySeatbeltExecution: aggregate.mandatorySeatbeltExecution,
		members,
	}
}

describe("ACT-CLINEMM-AA-02-C3-C4 — residual opaque authority", () => {
	it("W0 discriminator: isolates each refusal class on the same authority context", async () => {
		const I1_0 = INCIDENT[0]!.commands[0]!
		const I1_1 = INCIDENT[0]!.commands[1]!
		const I2_0 = INCIDENT[1]!.commands[0]!
		const rows: Array<{ id: string; command: string }> = [
			{ id: "CTL_I2_0_exact", command: I2_0 },
			{ id: "ABL_I2_0_no_2>&1", command: I2_0.replace(" 2>&1", "") },
			{ id: "CTL_I1_1_exact", command: I1_1 },
			{ id: "ABL_I1_1_semicolons_to_and", command: I1_1.replace(/; /gu, " && ") },
			{ id: "CTL_I1_0_exact", command: I1_0 },
			{ id: "ABL_I1_0_no_2>&1", command: I1_0.replace(" 2>&1", "") },
		]
		const out: string[] = []
		for (const row of rows) {
			const commands = [transcribe(row.command)]
			const ctx = composeIncidentContext(commands)
			const parserResult = await parserHelper.invoke(ctx.toolInput)
			const res = evaluateCommandToolApprovalWithPlan(ctx.toolInput, ctx.hostAuthorization, {
				parserResult: parserResult as never,
			})
			out.push(`${row.id}\t${res.decision.kind}\t${res.decision.source}\tseatbelt=${res.mandatorySeatbeltExecution}`)
		}
		console.log(`\n=== AA02C3C4 W0 DISCRIMINATOR ===\n${out.join("\n")}\n=== END ===`)
		expect(out.length).toBe(rows.length)
	})

	it("W0: incident occurrences evaluate on the real seam (per-member + aggregate)", async () => {
		const lines: string[] = []
		for (const row of INCIDENT) {
			const o = await observeIncident(row)
			lines.push(
				`${o.id}\t${o.correlationId}\tAGGREGATE\t${o.aggregateKind}\t${o.aggregateSource}\tseatbelt=${o.mandatorySeatbeltExecution}`,
			)
			lines.push(`   reason: ${o.aggregateReason}`)
			for (const m of o.members) {
				lines.push(
					`   member[${m.index}]\t${m.kind}\t${m.source}\trisk=${m.riskDecision}/${m.riskDisposition}\treasons=${JSON.stringify(m.riskReasons)}`,
				)
				lines.push(`      cwdTransitions=${m.cwdTransitionCount} perStmt=${JSON.stringify(m.perStatement)}`)
				lines.push(`      pathBearing=${JSON.stringify(m.pathBearingOperands)}`)
				lines.push(`      structuredReasons=${JSON.stringify(m.structuredReasons)}`)
				lines.push(`      cmd: ${m.command}`)
			}
		}
		console.log(`\n=== AA02C3C4 W0 INCIDENT TRACE ===\n${lines.join("\n")}\n=== END ===`)
		expect(lines.length).toBeGreaterThan(0)
	})
})
