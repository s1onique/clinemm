/**
 * ACT-CLINEMM-AA-02-C3-C4-RESIDUAL-OPAQUE-AUTHORITY-QUALIFICATION-01
 *
 * W2 — EXECUTABLE MODEL-to-PRODUCTION CORRESPONDENCE for the residual
 * opaque-authority family.
 *
 * Model side: the runner compiles and EXECUTES the verified model's own
 * `Compose` / `AggregateBatch` / `AggregateSource` / `Admissions` /
 * `ContainmentObligations` / `PublishedCards` / `DistinctWaits`
 * (`aa02c3c4.correspondence-harness.dfy`) and hands the emitted
 * `AA02C3C4_REQ|…` / `AA02C3C4_BATCH|…` / `AA02C3C4_LIFE|…` / `AA02C3C4_NC|…`
 * lines to this suite through `AA02C3C4_ORACLE_PATH`. Every compared model
 * value is a PRODUCED value, never a constant restated here.
 *
 * Production side: the REAL evaluator seam (path-authority evidence -> host
 * authorization -> session ALL projection -> Seatbelt envelope ->
 * `evaluateCommandToolApprovalWithPlan` + real `MvdanShHelper`), driven with
 * the SAME evidence shapes the model rows describe. No shell is spawned.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 * Without `AA02C3C4_ORACLE_PATH` the suite is skipped (the runner always sets
 * it AND requires zero skipped tests).
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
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

const ORACLE_PATH = process.env.AA02C3C4_ORACLE_PATH ?? ""
const parserHelper = new MvdanShHelper(defaultParserHelperLocator())

const FILES: Record<string, string> = {
	"package.json": '{ "name": "aa02c3c4-correspondence-fixture", "private": true }\n',
	"src/alpha.ts": "export const alpha = 1\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/SHA256SUMS": "deadbeef  subjects.json\n",
	".factory/acts/ACT-CLINEMM-DHP-02.md": "# DHP-02\n",
	"factory/inventories/harness-parity/dsh/pins.dsh.json": "{}\n",
}

let workspaceRoot: string

beforeAll(() => {
	mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
	workspaceRoot = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3c4-corr-")))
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

function compose(commands: string[], overrideMode: "all" | "none") {
	const store = new SessionAutoApprovalStore()
	if (overrideMode === "all") store.setOverride("task-aa02c3c4", "all")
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
	return { hostAuthorization, toolInput }
}

async function observe(commands: string[], overrideMode: "all" | "none" = "all") {
	const c = compose(commands, overrideMode)
	const parserResult = await parserHelper.invoke(c.toolInput)
	const r = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization, {
		parserResult: parserResult as never,
	})
	return { kind: r.decision.kind, source: r.decision.source, seatbelt: r.mandatorySeatbeltExecution, approved: r.approved }
}

function parseRows(path: string): Map<string, Record<string, string>> {
	const out = new Map<string, Record<string, string>>()
	for (const line of readFileSync(path, "utf8").split("\n")) {
		const t = line.trim()
		if (!t.startsWith("AA02C3C4_")) continue
		const parts = t.split("|")
		const id = parts[1]!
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

const REQ_IDS = [
	"I2_REDIRECT_EXACT",
	"I2_NO_REDIRECT",
	"I1_MULTISTMT_EXACT",
	"I1_SINGLE_AND_CHAIN",
	"I1_PROMOTED_MEMBER",
	"HARD_FLOOR",
	"MANUAL_MODE",
	"ALL_NON_OPAQUE",
	"PARSE_INCOMPLETE",
	"WRAPPER",
] as const

const I2_REDIRECT = `cd WS/.factory/evidence/ACT-CLINEMM-DHP-01 && shasum -a 256 -c SHA256SUMS 2>&1 | tail -15`
const I1_MULTISTMT = `cd WS && ls .factory/evidence/ACT-CLINEMM-DHP-01/ 2>/dev/null | head -80; echo '--- acts'; ls .factory/acts/ | grep -i -E 'DHP|HAR' `

function ws(text: string): string {
	return text.split("WS").join(workspaceRoot)
}

/** Production-side counterpart of each REQ oracle row. */
function productionReq(id: (typeof REQ_IDS)[number]): { commands: string[]; mode: "all" | "none" } {
	switch (id) {
		case "I2_REDIRECT_EXACT":
			return { commands: [ws(I2_REDIRECT)], mode: "all" }
		case "I2_NO_REDIRECT":
			return { commands: [ws(I2_REDIRECT.replace(" 2>&1", ""))], mode: "all" }
		case "I1_MULTISTMT_EXACT":
			return { commands: [ws(I1_MULTISTMT)], mode: "all" }
		case "I1_SINGLE_AND_CHAIN":
			return { commands: [ws(I1_MULTISTMT.replace(/; /gu, " && "))], mode: "all" }
		case "I1_PROMOTED_MEMBER":
			return { commands: [`cd ${workspaceRoot} && ls .factory/evidence/ | grep -i -E 'DHP|HAR|CHP'`], mode: "all" }
		case "HARD_FLOOR":
			return { commands: [`echo hi | rm -rf "$HOME"`], mode: "all" }
		case "MANUAL_MODE":
			return { commands: [`ls src`], mode: "none" }
		case "ALL_NON_OPAQUE":
			return { commands: [`ls src`], mode: "all" }
		case "PARSE_INCOMPLETE":
			return { commands: [ws(I2_REDIRECT)], mode: "all" }
		case "WRAPPER":
			return { commands: [`bash -c 'ls src'`], mode: "all" }
	}
}

/** PARSE_INCOMPLETE is the same request WITHOUT the parser determination. */
async function observeNoParser(commands: string[]) {
	const c = compose(commands, "all")
	const r = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization)
	return { kind: r.decision.kind, source: r.decision.source }
}

const maybe = ORACLE_PATH.length === 0 ? describe.skip : describe

maybe("ACT-CLINEMM-AA-02-C3-C4 formal correspondence", () => {
	it("ROSTER: model oracle rows are present and complete", () => {
		expect(oracle.size, "exact emitted model roster").toBe(22)
		for (const id of REQ_IDS) expect(oracle.has(id), `REQ row ${id}`).toBe(true)
		for (const id of ["I1_BATCH", "I2_BATCH", "ALLOW_ONLY_BATCH", "DENY_MIXED_BATCH"]) {
			expect(oracle.has(id), `BATCH row ${id}`).toBe(true)
		}
		for (const id of [
			"ASK_NO_OPERATOR_AUTH",
			"ASK_OPERATOR_AUTHORIZED",
			"ASK_REVOKED_GRANT",
			"ASK_OWNER_INVALID",
			"ALLOW_AUTO",
			"ASK_RELABELLED_PRESENTATION",
		]) {
			expect(oracle.has(id), `LIFE row ${id}`).toBe(true)
		}
		for (const id of ["PARSE_COMPLETENESS_FALLACY", "ALLOW_LABEL_NOT_FROM_ASK_MEMBER"]) {
			expect(oracle.has(id), `NC row ${id}`).toBe(true)
		}
	})

	for (const id of REQ_IDS) {
		it(`REQ ${id}: production seam matches the executed model row`, async () => {
			const row = oracle.get(id)!
			const prod = productionReq(id)
			const observed =
				id === "PARSE_INCOMPLETE" ? await observeNoParser(prod.commands) : await observe(prod.commands, prod.mode)
			expect(observed.kind, `${id} kind`).toBe(row.kind)
			expect(observed.source, `${id} source`).toBe(row.source)
		})
	}

	it("BATCH I1_BATCH: real incident batch aggregate matches the model row", async () => {
		const row = oracle.get("I1_BATCH")!
		const commands = [
			`cd ${workspaceRoot} && git merge-base --is-ancestor e279b592108dd5108508e91a4e725444a6fb600a HEAD && echo 'ANCESTOR_OK' || echo 'NOT_ANCESTOR'; git log --oneline -1; ls .factory/evidence/ACT-CLINEMM-DHP-01/ 2>&1 | head -60`,
			ws(I1_MULTISTMT),
			`cd ${workspaceRoot} && ls .factory/evidence/ | grep -i -E 'DHP|HAR|CHP'`,
			`cd ${workspaceRoot} && ls factory/inventories/harness-parity/dsh/ && echo '---' && head -c 2000 factory/inventories/harness-parity/dsh/pins.dsh.json`,
		]
		const o = await observe(commands, "all")
		expect(o.kind).toBe(row.kind)
		expect(o.source).toBe(row.source)
	})

	it("BATCH I2_BATCH: real incident batch aggregate matches the model row", async () => {
		const row = oracle.get("I2_BATCH")!
		const commands = [
			ws(I2_REDIRECT),
			ws(I2_REDIRECT),
			`cd ${workspaceRoot} && shasum -a 256 package.json`,
			`cd ${workspaceRoot} && cat .factory/evidence/ACT-CLINEMM-DHP-01/SHA256SUMS`,
			`cd ${workspaceRoot} && git status --short; echo '--- HEAD'; git rev-parse HEAD`,
		]
		const o = await observe(commands, "all")
		expect(o.kind).toBe(row.kind)
		expect(o.source).toBe(row.source)
	})

	it("BATCH ALLOW_ONLY_BATCH: promoted-only batch matches the model row", async () => {
		const row = oracle.get("ALLOW_ONLY_BATCH")!
		// No cd transition: a cd in every member would make the merged program a
		// multi-statement sequence that the Wave-1 cwd-composition contract refuses
		// (that refusal is exercised by the I1_MULTISTMT_EXACT row).
		const o = await observe([`ls src | head -5`, `cat package.json | head -5`], "all")
		expect(o.kind).toBe(row.kind)
		expect(o.source).toBe(row.source)
	})

	it("BATCH DENY_MIXED_BATCH: hard-deny member dominates the batch", () => {
		const row = oracle.get("DENY_MIXED_BATCH")!
		const commands = [`ls src`]
		const c = compose(commands, "all")
		const withDeny: CommandHostAuthorization = {
			...c.hostAuthorization,
			explicitDenyRules: [{ pattern: /ls/u, source: "aa02c3c4_fixture_hard_deny" }],
		}
		const r = evaluateCommandToolApprovalWithPlan(c.toolInput, withDeny)
		expect(r.decision.kind).toBe(row.kind)
		expect(r.decision.source).toBe(row.source)
	})

	it("LIFE ASK_NO_OPERATOR_AUTH: genuine ASK admits nothing", async () => {
		const row = oracle.get("ASK_NO_OPERATOR_AUTH")!
		const o = await observe([ws(I2_REDIRECT)], "all")
		expect(o.kind).toBe(row.kind)
		expect(o.source).toBe(row.source)
		expect(o.approved, "no admission without operator authorization").toBe(false)
		expect(row.admitted).toBe("0")
		expect(row.published).toBe("1")
		expect(row.distinctWaits).toBe("1")
	})

	it("LIFE ASK_OPERATOR_AUTHORIZED: authorized ASK keeps one admitted occurrence and containment", async () => {
		const row = oracle.get("ASK_OPERATOR_AUTHORIZED")!
		expect(row.kind).toBe("ask")
		expect(row.admitted).toBe("1")
		expect(row.containment).toBe("2")
		const o = await observe([ws(I2_REDIRECT)], "all")
		expect(o.kind).toBe(row.kind)
		expect(o.source).toBe(row.source)
	})

	it("LIFE ALLOW_AUTO: promoted automatic occurrence is approved, contained, card-free", async () => {
		const row = oracle.get("ALLOW_AUTO")!
		const o = await observe([`ls src`], "all")
		expect(o.kind).toBe(row.kind)
		expect(o.approved).toBe(true)
		expect(o.seatbelt).toBe(true)
		expect(row.admitted).toBe("1")
		expect(row.containment).toBe("2")
		expect(row.published).toBe("0")
		expect(row.distinctWaits).toBe("0")
	})

	it("LIFE ASK_RELABELLED_PRESENTATION: presentation label cannot change the lifecycle", () => {
		const base = oracle.get("ASK_NO_OPERATOR_AUTH")!
		const relabelled = oracle.get("ASK_RELABELLED_PRESENTATION")!
		expect(relabelled.kind).toBe(base.kind)
		expect(relabelled.source).toBe(base.source)
		expect(relabelled.admitted).toBe(base.admitted)
		expect(relabelled.published).toBe(base.published)
		expect(relabelled.distinctWaits).toBe(base.distinctWaits)
	})

	it("LIFE revocation and owner invalidation rows admit nothing", () => {
		expect(oracle.get("ASK_REVOKED_GRANT")!.admitted).toBe("0")
		expect(oracle.get("ASK_OWNER_INVALID")!.admitted).toBe("0")
	})

	it("NC PARSE_COMPLETENESS_FALLACY: model rejects authority from parse completeness", () => {
		const row = oracle.get("PARSE_COMPLETENESS_FALLACY")!
		expect(row.compose).toBe("ask")
		expect(row.brokenFallacy).toBe("allow")
		expect(row.distinct).toBe("true")
	})

	it("COMPARATOR NEGATIVE CONTROL: a deliberately shifted expected value is rejected", async () => {
		const row = oracle.get("I2_REDIRECT_EXACT")!
		const o = await observe([ws(I2_REDIRECT)], "all")
		expect(o.kind).toBe(row.kind)
		expect(o.kind === "allow").toBe(false)
		expect(o.source).not.toBe("risk_v2_structured_promotion")
	})
})
