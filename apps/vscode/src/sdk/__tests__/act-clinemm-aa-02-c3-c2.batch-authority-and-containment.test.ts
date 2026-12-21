/**
 * ACT-CLINEMM-AA-02-C3-C2-BATCH-AUTHORITY-AND-CONTAINMENT-CONTRACT-01
 *
 * W1 causal discriminator + W2 bounded correction witnesses, on the REAL
 * production seam (evaluator + parser helper + normalizer + task grant).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * Reproduced RED (pre-fix): under the effective task ALL grant with
 * mandatory Seatbelt (mode ALL + experimental Seatbelt), a MULTI-ENTRY
 * batch whose member is an opaque composition produced an ASK verdict
 * with an ALLOW-class source label:
 *   - `ask / host_mode_all_seatbelt_required` (dominant incident shape)
 *   - `ask / host_mode_safe_only_rule` (batch with a safe-rule member)
 * The governing ASK reason (`host_mode_all_opaque_authority_indeterminate`)
 * was masked, and because the V2 opaque-authority promotion keys on that
 * exact label, the multi-entry batch stayed ASK even with a complete,
 * source-bound parser determination — while the single-entry equivalent
 * promoted to ALLOW.
 *
 * Post-fix: the aggregate emits the truthful ASK-class source, an
 * ALLOW-class label is never attached to a refusal, and a batch whose
 * every governed member is authorized by a complete structured
 * determination promotes exactly like its single-entry equivalent.
 *
 * PRODUCTION CHAIN EXERCISED (real production functions; fabricated
 * disposable workspace only; no OS executor, no real user data):
 *   buildPathAuthorityEvidence -> getCommandHostAuthorization
 *   -> resolveSessionHostAuthorization -> stripRequiresApproval
 *   -> applySeatbeltAuthorityEnvelope -> evaluateCommandToolApprovalWithPlan
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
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
let srcFileA: string
let srcFileB: string

beforeAll(() => {
	workspaceRoot = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3c2-ws-")))
	mkdirSync(join(workspaceRoot, "src"), { recursive: true })
	srcFileA = join(workspaceRoot, "src", "alpha.ts")
	srcFileB = join(workspaceRoot, "src", "beta.ts")
	writeFileSync(srcFileA, "export const alpha = 1\nexport const needle = 1\n", "utf8")
	writeFileSync(srcFileB, "export const beta = 2\nexport const needle = 2\n", "utf8")
})

afterAll(() => {
	try {
		rmSync(workspaceRoot, { recursive: true, force: true })
	} catch {
		// best effort
	}
})

/** Mirrors the production SdkController.resolveHostAuthorization closure with
 * mode ALL + mandatory Seatbelt (experimental Seatbelt host policy). */
function compose(input: unknown, opts?: { store?: SessionAutoApprovalStore }) {
	const store = opts?.store ?? new SessionAutoApprovalStore()
	store.setOverride("task-c3c2", "all")
	const persisted = DEFAULT_AUTO_APPROVAL_SETTINGS
	const override = store.getOverride("task-c3c2")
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
		{ workspaceRoots: canonicalRoots, cwd: canonicalCwd, pathAuthorityEvidence },
		input,
	)
	let toolInput = input
	if (override === "all") {
		const sessionHostAuth = resolveSessionHostAuthorization(hostAuthorization, override)
		if (sessionHostAuth) hostAuthorization = sessionHostAuth
		toolInput = stripRequiresApproval(input)
		hostAuthorization = applySeatbeltAuthorityEnvelope(hostAuthorization, "seatbelt-experimental")
	}
	return { hostAuthorization, toolInput }
}

async function evalBatch(input: unknown) {
	const c = compose(input)
	const parserResult = await parserHelper.invoke(c.toolInput)
	const result = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization, {
		parserResult: parserResult as never,
	})
	return { result, parserResult, hostAuthorization: c.hostAuthorization }
}

function evalBatchNoParser(input: unknown) {
	const c = compose(input)
	const result = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization)
	return { result, hostAuthorization: c.hostAuthorization }
}

describe("ACT-CLINEMM-AA-02-C3-C2 — batch aggregate authority and containment", () => {
	it("W1 RED→GREEN: multi-entry batch with authorized opaque member promotes under complete parser authority (zero manual waits)", async () => {
		const { result } = await evalBatch(batchWithOpaque())
		expect(result.approved).toBe(true)
		expect(result.decision.kind).toBe("allow")
		expect(result.decision.source).toBe("risk_v2_structured_promotion")
		expect(result.executionPlan).toBeDefined()
		// array input mirrors to an array transformedInput (one entry per member)
		expect(Array.isArray(result.executionPlan?.transformedInput)).toBe(true)
		expect((result.executionPlan?.transformedInput as unknown[]).length).toBe(2)
	})

	it("W1 RED→GREEN: without parser authority the aggregate source is the governing opaque-indeterminate ASK, never an ALLOW-class label", () => {
		const { result } = evalBatchNoParser(batchWithOpaque())
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(result.decision.source).not.toBe("host_mode_all_seatbelt_required")
		expect(result.decision.source).not.toBe("host_mode_safe_only_rule")
		expect(result.decision.reason).toContain("host_mode_all_opaque_authority_indeterminate")
		expect(result.decision.reason).toContain("[0] host_safe_cat")
		expect(result.mandatorySeatbeltExecution).not.toBe(true)
	})

	it("C3 single-entry control preserved: opaque single entry is ASK without parser and ALLOW with complete parser", async () => {
		const noParser = evalBatchNoParser([singleOpaque()])
		expect(noParser.result.decision.kind).toBe("ask")
		expect(noParser.result.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")
		const withParser = await evalBatch([singleOpaque()])
		expect(withParser.result.decision.kind).toBe("allow")
		expect(withParser.result.decision.source).toBe("risk_v2_structured_promotion")
	})

	it("conservation: all-safe multi-entry batch keeps host_mode_all_seatbelt_required ALLOW and executor obligation", () => {
		const { result } = evalBatchNoParser(allSafeBatch())
		expect(result.decision.kind).toBe("allow")
		expect(result.decision.source).toBe("host_mode_all_seatbelt_required")
		expect(result.mandatorySeatbeltExecution).toBe(true)
	})

	it("denial precedence preserved: a batch with a hard-denied member is DENY with no seatbelt obligation", () => {
		const c = compose(batchWithOpaque())
		const withDeny: CommandHostAuthorization = {
			...c.hostAuthorization,
			explicitDenyRules: [{ pattern: /grep/u, source: "c3c2_fixture_hard_deny" }],
		}
		const result = evaluateCommandToolApprovalWithPlan(c.toolInput, withDeny)
		expect(result.decision.kind).toBe("deny")
		expect(result.decision.source).toBe("host_hard_deny")
		expect(result.mandatorySeatbeltExecution).toBe(false)
	})

	it("genuine uncertainty control: an opaque batch with an unsafe leaf is not promoted", async () => {
		const { result } = await evalBatch([`cat ${srcFileA}`, `echo hi | rm -rf "$HOME"`])
		process.stdout.write(`UNSAFE_LEAF kind=${result.decision.kind} source=${result.decision.source}\n`)
		expect(result.approved).toBe(false)
		expect(["ask", "deny"]).toContain(result.decision.kind)
		expect(result.decision.source).not.toBe("risk_v2_structured_promotion")
	})

	it("revocation/uncertainty: without a bound task ALL grant an opaque batch stays manual-ASK", () => {
		const store = new SessionAutoApprovalStore()
		const c = compose(batchWithOpaque(), { store })
		const result = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(result.decision.source).not.toBe("host_mode_all_seatbelt_required")
	})
})

// Batch fixture roster: routine read-only repository inspection shapes, all
// with opaque (pipe) composition so the mode-ALL opaque gate governs them.
const batchWithOpaque = () => [`cat ${srcFileA}`, `grep -n needle ${srcFileB} | head -20`]
const singleOpaque = () => `grep -n needle ${srcFileB} | head -20`
const allSafeBatch = () => [`cat ${srcFileA}`, `cat ${srcFileB}`]
