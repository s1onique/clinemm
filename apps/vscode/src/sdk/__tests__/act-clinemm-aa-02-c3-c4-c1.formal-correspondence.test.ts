/**
 * ACT-CLINEMM-AA-02-C3-C4-C1-REFUSAL-DIAGNOSTIC-AND-COMPOSED-LIFECYCLE-CLOSURE-01
 *
 * W3 — EXECUTABLE MODEL-to-PRODUCTION CORRESPONDENCE for the diagnostic
 * refusal-attribution refinement.
 *
 * Model side: the runner compiles and EXECUTES the verified successor model's
 * own `ClassifyOpaqueRefusal` (aa02c3c4c1.correspondence-harness.dfy) and hands
 * the emitted `AA02C3C4C1_DIAG|…` rows to this suite through
 * `AA02C3C4C1_ORACLE_PATH`. Every compared model value is a PRODUCED value.
 *
 * Production side: the REAL evaluator seam (path-authority evidence -> host
 * authorization closure -> session ALL projection -> Seatbelt envelope ->
 * trusted MvdanShHelper -> `evaluateCommandRiskWithParser`) driven with the
 * SAME evidence shapes the model rows describe. No shell is spawned.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 * Without `AA02C3C4C1_ORACLE_PATH` the suite is skipped.
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { buildPathAuthorityEvidence, type CommandHostAuthorization } from "@cline/core"
import { evaluateCommandRiskWithParser, OPAQUE_AUTHORITY_REFUSAL_TOKEN_PREFIX } from "@cline/core/internal/command-risk-internal"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { applySeatbeltAuthorityEnvelope, getCommandHostAuthorization } from "../sdk-tool-policies"
import { resolveSessionHostAuthorization, SessionAutoApprovalStore, stripRequiresApproval } from "../session-auto-approval"

const ORACLE_PATH = process.env.AA02C3C4C1_ORACLE_PATH ?? ""
const parserHelper = new MvdanShHelper(defaultParserHelperLocator())

const FILES: Record<string, string> = {
	"package.json": '{ "name": "aa02c3c4c1-corr", "private": true }\n',
	"src/alpha.ts": "export const alpha = 1\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/SHA256SUMS": "deadbeef  subjects.json\n",
	".factory/acts/ACT-CLINEMM-DHP-02.md": "# DHP-02\n",
}

let workspaceRoot: string

beforeAll(() => {
	mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
	workspaceRoot = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3c4c1-corr-")))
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

function compose(commands: string[], withPathAuthority: boolean) {
	const store = new SessionAutoApprovalStore()
	store.setOverride("task-aa02c3c4c1", "all")
	const override = store.getOverride("task-aa02c3c4c1")
	const evidence = buildPathAuthorityEvidence({ workspaceRoots: [workspaceRoot], cwd: workspaceRoot, command: commands })
	const pathAuthorityEvidence = withPathAuthority && evidence.ok ? evidence.evidence : undefined
	let hostAuthorization: CommandHostAuthorization = getCommandHostAuthorization(
		"run_commands",
		DEFAULT_AUTO_APPROVAL_SETTINGS,
		undefined,
		{ workspaceRoots: pathAuthorityEvidence?.roots, cwd: pathAuthorityEvidence?.cwd ?? undefined, pathAuthorityEvidence },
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

/** Returns the sorted refusal classes the production evaluator attributed. */
async function productionClasses(commands: string[], opts: { withParser: boolean; withPathAuthority: boolean }): Promise<string> {
	const c = compose(commands, opts.withPathAuthority)
	const parserResult = opts.withParser ? await parserHelper.invoke(c.toolInput) : undefined
	const risk = evaluateCommandRiskWithParser({
		toolInput: c.toolInput,
		hostAuthorization: c.hostAuthorization,
		parserResult: parserResult as never,
	})
	const token = risk.reasons.find((r) => r.startsWith(OPAQUE_AUTHORITY_REFUSAL_TOKEN_PREFIX))
	if (!token) return ""
	const classes = token.slice(OPAQUE_AUTHORITY_REFUSAL_TOKEN_PREFIX.length).split("+").filter(Boolean).sort()
	return classes.join("+")
}

function parseRows(path: string): Map<string, Record<string, string>> {
	const out = new Map<string, Record<string, string>>()
	for (const line of readFileSync(path, "utf8").split("\n")) {
		const t = line.trim()
		if (!t.startsWith("AA02C3C4C1_DIAG|")) continue
		const parts = t.split("|")
		const id = parts[1]
		if (!id) continue
		const rec: Record<string, string> = {}
		for (const kv of parts.slice(2)) {
			const i = kv.indexOf("=")
			if (i > 0) rec[kv.slice(0, i)] = kv.slice(i + 1)
		}
		out.set(id, rec)
	}
	return out
}

const oracle = ORACLE_PATH.length > 0 ? parseRows(ORACLE_PATH) : new Map<string, Record<string, string>>()
const maybe = ORACLE_PATH.length === 0 ? describe.skip : describe

const I2 = (ws: string): string => `cd ${ws}/.factory/evidence/ACT-CLINEMM-DHP-01 && shasum -a 256 -c SHA256SUMS 2>&1 | tail -15`
const MULTISTMT = (ws: string): string => `cd ${ws} && ls .factory/evidence/ ; ls .factory/acts/`

function productionFor(id: string): { commands: string[]; opts: { withParser: boolean; withPathAuthority: boolean } } {
	switch (id) {
		case "I2_REDIRECT":
			return { commands: [I2(workspaceRoot)], opts: { withParser: true, withPathAuthority: true } }
		case "I1_AGGREGATE":
			return {
				commands: [I2(workspaceRoot), MULTISTMT(workspaceRoot)],
				opts: { withParser: true, withPathAuthority: true },
			}
		case "I1_MULTISTMT":
			return { commands: [MULTISTMT(workspaceRoot)], opts: { withParser: true, withPathAuthority: true } }
		case "PATH_UNBOUND":
			return { commands: [I2(workspaceRoot)], opts: { withParser: true, withPathAuthority: false } }
		case "PARSER_INCOMPLETE":
			return { commands: [I2(workspaceRoot)], opts: { withParser: false, withPathAuthority: true } }
		case "PROMOTABLE":
			return { commands: [`cd ${workspaceRoot} && ls src`], opts: { withParser: true, withPathAuthority: true } }
		default:
			throw new Error(`unknown oracle id ${id}`)
	}
}

maybe("ACT-CLINEMM-AA-02-C3-C4-C1 formal correspondence", () => {
	it("ROSTER: model oracle rows are present and complete", () => {
		expect(oracle.size, "exact emitted model roster").toBe(6)
		for (const id of ["I2_REDIRECT", "I1_AGGREGATE", "I1_MULTISTMT", "PATH_UNBOUND", "PARSER_INCOMPLETE", "PROMOTABLE"]) {
			expect(oracle.has(id), `DIAG row ${id}`).toBe(true)
		}
	})

	for (const id of ["I2_REDIRECT", "I1_AGGREGATE", "I1_MULTISTMT", "PATH_UNBOUND", "PARSER_INCOMPLETE", "PROMOTABLE"]) {
		it(`DIAG ${id}: production seam classifier matches the executed model row`, async () => {
			const row = oracle.get(id)
			if (!row) throw new Error(`missing oracle row ${id}`)
			const prod = productionFor(id)
			const observed = await productionClasses(prod.commands, prod.opts)
			const expected = (row.classes ?? "").split("+").filter(Boolean).sort().join("+")
			expect(observed, `${id} classes`).toBe(expected)
		})
	}

	it("COMPARATOR NEGATIVE CONTROL: a deliberately shifted expected class is rejected", async () => {
		const row = oracle.get("I2_REDIRECT")
		expect(row?.classes).toBe("composition-leaf-refusal")
		const observed = await productionClasses([I2(workspaceRoot)], { withParser: true, withPathAuthority: true })
		expect(observed).toBe("composition-leaf-refusal")
		expect(observed).not.toBe("path-authority-unbound")
	})
})
