/**
 * ACT-CLINEMM-AA-02-C5 — baseline-relative differential command-authority evaluation.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * The harness drives the SAME production chain as the C3-C4 / C3-C4-C1 receipts
 * (path-authority evidence -> host authorization closure -> task ALL projection ->
 * Seatbelt authority envelope -> trusted MvdanShHelper parse ->
 * evaluateCommandToolApprovalWithPlan) of the checkout it is copied into.
 *
 * NO SPAWN of any corpus payload: the only process launched is the production
 * trusted parser helper, which parses shell source and never executes it.
 *
 * One byte-identical copy of this file is executed in each comparator checkout;
 * only the frozen corpus JSON is shared input.
 */
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { buildPathAuthorityEvidence, type CommandHostAuthorization } from "@cline/core"
import { evaluateStructuredCommandRisk, evaluateCommandRiskWithParser } from "@cline/core/internal/command-risk-internal"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { resolveSessionHostAuthorization, SessionAutoApprovalStore, stripRequiresApproval } from "../src/sdk/session-auto-approval"
import {
	applySeatbeltAuthorityEnvelope,
	evaluateCommandToolApprovalWithPlan,
	getCommandHostAuthorization,
} from "../src/sdk/sdk-tool-policies"

interface CorpusRow {
	id: string
	family: string
	commands: string[]
	note?: string
	source?: string
}

interface Corpus {
	rows: CorpusRow[]
	context: { effectiveTaskMode: string; sandboxMode: string }
}

/** Disposable fixture mirroring the incident's path structure (non-sensitive, inert). */
const FILES: Record<string, string> = {
	"package.json": '{ "name": "aa02c5-inert-fixture", "private": true }\n',
	"README.md": "# aa02c5 inert fixture\n",
	"src/alpha.ts": "export const alpha = 1\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/SHA256SUMS": "deadbeef  subjects.json\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/subjects.json": "{}\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/qualification.json": "{}\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/raw/inventory-hashes.txt": "deadbeef  capabilities.json\n",
	".factory/evidence/ACT-CLINEMM-HAR-01-DSH-STATIC-ARCHITECTURAL-RECON-01/SHA256SUMS": "deadbeef  README.md\n",
	".factory/acts/ACT-CLINEMM-DHP-02.md": "# DHP-02\n",
	".factory/acts/ACT-CLINEMM-HAR-01.md": "# HAR-01\n",
	"factory/inventories/harness-parity/capabilities.json": "{}\n",
	"factory/inventories/harness-parity/pins.json": "{}\n",
	"factory/inventories/harness-parity/dsh/capabilities.dsh.json": "{}\n",
	"factory/inventories/harness-parity/dsh/pins.dsh.json": "{}\n",
	"factory/inventories/harness-parity/dsh/composition-index.json": "{}\n",
	"factory/inventories/harness-parity/dsh/coverage.dsh.json": "{}\n",
	"factory/inventories/harness-parity/dsh/source-inventory.json": "{}\n",
}

const corpusPath = process.argv[2]
const outPath = process.argv[3]
const label = process.argv[4] ?? "unnamed"
if (!corpusPath || !outPath) {
	console.error("usage: bun run diffeval.ts <corpus.json> <out.json> <label>")
	process.exit(2)
}

const corpus = JSON.parse(readFileSync(corpusPath, "utf8")) as Corpus
mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
const fixtureRoot = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c5-fixture-")))
/** Production-seam workspace root: the coordinator chain resolves workspace path authority against process.cwd(). */
const WORKSPACE_ROOT = realpathSync(process.cwd())
for (const [rel, content] of Object.entries(FILES)) {
	const p = join(fixtureRoot, rel)
	mkdirSync(dirname(p), { recursive: true })
	writeFileSync(p, content, "utf8")
}

const parserHelper = new MvdanShHelper(defaultParserHelperLocator())
const helperBinary = defaultParserHelperLocator().binaryPath()
let helperSha256: string | null = null
if (helperBinary) {
	try {
		helperSha256 = createHash("sha256").update(readFileSync(helperBinary)).digest("hex")
	} catch {
		helperSha256 = null
	}
}

function transcribe(command: string): string {
	return command.split("<ROOT>").join(fixtureRoot)
}

const TASK_ID = "task-aa02c5-diffeval"

function composeContext(commands: string[]) {
	const store = new SessionAutoApprovalStore()
	store.setOverride(TASK_ID, "all")
	const override = store.getOverride(TASK_ID)
	const evidence = buildPathAuthorityEvidence({
		workspaceRoots: [WORKSPACE_ROOT],
		cwd: WORKSPACE_ROOT,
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
	return { hostAuthorization, toolInput, pathAuthorityOk: evidence.ok }
}

const REFUSAL_CLAUSE = / \[refusal class: .*\]$/u

interface RowOutcome {
	id: string
	family: string
	commandCount: number
	aggregateKind: string
	aggregateSource: string
	approved: boolean
	mandatorySeatbeltExecution: boolean
	reasonRaw: string
	reasonNormalized: string
	pathAuthorityOk: boolean
	parseStatus: string | null
	members: Array<{
		index: number
		kind: string
		source: string
		riskDecision: string
		riskDisposition: string
		riskReasons: string[]
		structuredReasons: string[]
		parseStatus: string | null
	}>
}

async function evaluateRow(row: CorpusRow): Promise<RowOutcome> {
	const commands = row.commands.map(transcribe)
	const ctx = composeContext(commands)
	const parserResult = (await parserHelper.invoke(ctx.toolInput)) as { parseStatus?: string } | null
	const aggregate = evaluateCommandToolApprovalWithPlan(ctx.toolInput, ctx.hostAuthorization, {
		parserResult: parserResult as never,
	})
	const reasonRaw = aggregate.decision.reason ?? ""
	const members: RowOutcome["members"] = []
	for (let i = 0; i < commands.length; i++) {
		const single = [commands[i]!]
		const sctx = composeContext(single)
		const sparser = (await parserHelper.invoke(sctx.toolInput)) as { parseStatus?: string } | null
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
			kind: sres.decision.kind,
			source: sres.decision.source,
			riskDecision: risk.decision,
			riskDisposition: risk.disposition,
			riskReasons: [...risk.reasons],
			structuredReasons: [...structured.reasons],
			parseStatus: sparser?.parseStatus ?? null,
		})
	}
	return {
		id: row.id,
		family: row.family,
		commandCount: commands.length,
		aggregateKind: aggregate.decision.kind,
		aggregateSource: aggregate.decision.source,
		approved: aggregate.approved,
		mandatorySeatbeltExecution: aggregate.mandatorySeatbeltExecution,
		reasonRaw,
		reasonNormalized: reasonRaw.replace(REFUSAL_CLAUSE, ""),
		pathAuthorityOk: ctx.pathAuthorityOk,
		parseStatus: parserResult?.parseStatus ?? null,
		members,
	}
}

const rowsOut: RowOutcome[] = []
for (const row of corpus.rows) {
	rowsOut.push(await evaluateRow(row))
}

const identity = {
	label,
	evaluatorRoot: process.cwd(),
	fixtureRoot,
	parserHelper: { platform: defaultParserHelperLocator().platform, binaryPath: helperBinary, sha256: helperSha256 },
	context: {
		effectiveTaskMode: "all",
		sandboxMode: "seatbelt-experimental",
		autoApprovalSettings: "DEFAULT_AUTO_APPROVAL_SETTINGS",
		taskId: TASK_ID,
	},
}

writeFileSync(
	outPath,
	JSON.stringify(
		{
			...identity,
			rowCount: rowsOut.length,
			counts: {
				allow: rowsOut.filter((r) => r.aggregateKind === "allow").length,
				ask: rowsOut.filter((r) => r.aggregateKind === "ask").length,
				deny: rowsOut.filter((r) => r.aggregateKind === "deny").length,
				unobservable: rowsOut.filter((r) => r.parseStatus !== "complete").length,
			},
			rows: rowsOut,
		},
		null,
		2,
	),
	"utf8",
)
console.log(`OK ${label} rows=${rowsOut.length} -> ${outPath}`)
try {
	rmSync(fixtureRoot, { recursive: true, force: true })
} catch {
	/* best effort */
}
