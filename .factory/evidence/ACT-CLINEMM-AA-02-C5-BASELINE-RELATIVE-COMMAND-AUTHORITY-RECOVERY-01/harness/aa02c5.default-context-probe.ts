/**
 * ACT-CLINEMM-AA-02-C5 — bounded default-context probe (classification honesty).
 *
 * Same production chain as aa02c5.diffeval.ts but WITHOUT the task ALL override,
 * to show whether the corpus negative rows are refused by the incumbent lattice
 * outside mode ALL. EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { buildPathAuthorityEvidence, type CommandHostAuthorization } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { evaluateCommandToolApprovalWithPlan, getCommandHostAuthorization } from "../src/sdk/sdk-tool-policies"

const FILES: Record<string, string> = {
	"package.json": '{ "name": "aa02c5-inert-fixture", "private": true }\n',
	"src/alpha.ts": "export const alpha = 1\n",
	".factory/acts/ACT-CLINEMM-DHP-02.md": "# DHP-02\n",
}
const rows: Array<{ id: string; command: string }> = JSON.parse(readFileSync(process.argv[2]!, "utf8"))
const outPath = process.argv[3]!
const fixtureRoot = realpathSync(mkdtempSync(join(tmpdir(), "aa02c5-probe-")))
for (const [rel, content] of Object.entries(FILES)) {
	const p = join(fixtureRoot, rel)
	mkdirSync(dirname(p), { recursive: true })
	writeFileSync(p, content, "utf8")
}
const helper = new MvdanShHelper(defaultParserHelperLocator())
const out: Array<Record<string, unknown>> = []
for (const row of rows) {
	const commands = [row.command.split("<ROOT>").join(fixtureRoot)]
	const evidence = buildPathAuthorityEvidence({ workspaceRoots: [fixtureRoot], cwd: fixtureRoot, command: commands })
	const pae = evidence.ok ? evidence.evidence : undefined
	const hostAuthorization: CommandHostAuthorization = getCommandHostAuthorization(
		"run_commands",
		DEFAULT_AUTO_APPROVAL_SETTINGS,
		undefined,
		{ workspaceRoots: pae?.roots, cwd: pae?.cwd ?? undefined, pathAuthorityEvidence: pae },
		commands,
	)
	const parsed = (await helper.invoke(commands)) as never
	const res = evaluateCommandToolApprovalWithPlan(commands, hostAuthorization, { parserResult: parsed })
	out.push({ id: row.id, kind: res.decision.kind, source: res.decision.source, reason: res.decision.reason })
}
writeFileSync(outPath, JSON.stringify(out, null, 2), "utf8")
console.log(`OK probe -> ${outPath}`)
try { rmSync(fixtureRoot, { recursive: true, force: true }) } catch {}
