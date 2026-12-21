/**
 * ACT-CLINEMM-AA-02-C3-COMPOUND-COMMAND-AUTHORITY-QUALIFICATION-01
 * W1 RED + W3 executable qualification, on the REAL production seam.
 *
 * SUBJECT. Under an effective task-scoped ALL grant, routine authorized
 * repository-inspection compound commands must execute automatically through
 * the ordinary command lifecycle. AA-02-C2 (commit 85efe8a31) added a
 * mode-ALL opaque-composition gate in `command-policy.ts` that returns
 * `ask / host_mode_all_opaque_authority_indeterminate` for ANY command whose
 * rendered form contains an OPAQUE_SHELL_TOKEN. That gate is the causal
 * decision for the dogfood friction (read-only recon prompts while the UI
 * shows Auto-approve: ALL — this task).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * PRODUCTION CHAIN EXERCISED (real production functions; fabricated fixtures
 * only; no OS executor, no real user data, no network):
 *   buildPathAuthorityEvidence -> getCommandHostAuthorization
 *   -> resolveSessionHostAuthorization -> stripRequiresApproval
 *   -> applySeatbeltAuthorityEnvelope -> evaluateCommandToolApprovalWithPlan
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { buildPathAuthorityEvidence, type CommandHostAuthorization } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
	applySeatbeltAuthorityEnvelope,
	evaluateCommandToolApprovalWithPlan,
	getCommandHostAuthorization,
} from "../sdk-tool-policies"
import { resolveSessionHostAuthorization, SessionAutoApprovalStore, stripRequiresApproval } from "../session-auto-approval"

let workspaceRoot: string
const parserHelper = new MvdanShHelper(defaultParserHelperLocator())
let srcDir: string
let srcFileA: string
let srcFileB: string
let dafnyFile: string
let insideFile: string
let outsideDir: string
let outsideFile: string

beforeAll(() => {
	workspaceRoot = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3-ws-")))
	srcDir = join(workspaceRoot, "src")
	mkdirSync(srcDir, { recursive: true })
	srcFileA = join(srcDir, "alpha.ts")
	srcFileB = join(srcDir, "beta.ts")
	writeFileSync(srcFileA, "export const alpha = 1\n", "utf8")
	writeFileSync(srcFileB, "export const beta = 2\n", "utf8")
	insideFile = join(workspaceRoot, "package.json")
	writeFileSync(insideFile, '{ "name": "aa02c3-inert-fixture", "private": true }\n', "utf8")
	dafnyFile = join(workspaceRoot, "model.dfy")
	writeFileSync(dafnyFile, "method M() ensures true {}\n", "utf8")
	outsideDir = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3-out-")))
	outsideFile = join(outsideDir, "secret.json")
	writeFileSync(outsideFile, JSON.stringify({ synthetic: true }), "utf8")
})

afterAll(() => {
	for (const dir of [workspaceRoot, outsideDir]) {
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			// best effort
		}
	}
})

/** Mirrors the production SdkController.resolveHostAuthorization closure shape. */
function productionCompose(
	input: unknown,
	args: { settings: AutoApprovalSettings; activeSessionId: string | undefined; store: SessionAutoApprovalStore },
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

function allSession() {
	const store = new SessionAutoApprovalStore()
	store.setOverride("task-aa02c3", "all")
	return store
}

async function evalUnderAll(input: unknown) {
	const c = productionCompose(input, {
		settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
		activeSessionId: "task-aa02c3",
		store: allSession(),
	})
	// Mirror the production SdkController seam: the trusted parser helper is
	// invoked ONCE on the frozen toolInput and its result is threaded into the
	// evaluator. V2 (and any source-bound authority determination) is dormant
	// when the helper is unavailable — exactly as in production.
	const parserResult = await parserHelper.invoke(c.toolInput)
	expect(parserResult).not.toBeNull()
	expect(parserResult?.parseStatus).toBe("complete")
	const result = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization, {
		parserResult: parserResult as never,
	})
	return { override: c.override, result, hostAuthorization: c.hostAuthorization, parserResult }
}

/**
 * Necessity ablation: the SAME compound, SAME live task ALL grant, but with
 * the trusted parser result withheld (helper unavailable — the production
 * "binary not bundled / invoke returned null" case). This restores the exact
 * original false-positive prompt: the AA-02-C2 opaque gate returns ASK with
 * `host_mode_all_opaque_authority_indeterminate`. Establishes that the
 * AST-bound authority determination is the load-bearing promotion input.
 */
function evalUnderAllNoParser(input: unknown) {
	const c = productionCompose(input, {
		settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
		activeSessionId: "task-aa02c3",
		store: allSession(),
	})
	const result = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization)
	return { override: c.override, result, hostAuthorization: c.hostAuthorization }
}

/** Evaluate under ALL but with an extra host deny rule (F2 conservation). */
async function evalUnderAllWithDeny(input: unknown, pattern: RegExp) {
	const c = productionCompose(input, {
		settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
		activeSessionId: "task-aa02c3",
		store: allSession(),
	})
	const withDeny: CommandHostAuthorization = {
		...c.hostAuthorization,
		explicitDenyRules: [{ pattern, source: "aa02c3_fixture_hard_deny" }],
	}
	const parserResult = await parserHelper.invoke(c.toolInput)
	const result = evaluateCommandToolApprovalWithPlan(c.toolInput, withDeny, {
		parserResult: parserResult as never,
	})
	return { result }
}

/**
 * Revocation witness: bind the ALL grant, then REVOKE it (toggle off) before
 * the decision is made. `getOverride` then answers "none" so the base manual
 * authority stands; no stale automatic permission survives.
 */
async function evalAfterRevokedGrant(input: unknown) {
	const store = allSession()
	store.setOverride("task-aa02c3", "none") // revoke bound authority
	const c = productionCompose(input, {
		settings: DEFAULT_AUTO_APPROVAL_SETTINGS,
		activeSessionId: "task-aa02c3",
		store,
	})
	const parserResult = await parserHelper.invoke(c.toolInput)
	const result = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization, {
		parserResult: parserResult as never,
	})
	return { override: c.override, result }
}

/** Evaluate under the non-ALL base modes (manual / safe-only). */
async function evalUnderBaseMode(input: unknown, mode: "manual" | "safe-only") {
	const settings: AutoApprovalSettings = {
		...DEFAULT_AUTO_APPROVAL_SETTINGS,
		enabled: mode === "safe-only",
	}
	const c = productionCompose(input, {
		settings,
		activeSessionId: "task-aa02c3",
		store: new SessionAutoApprovalStore(), // no task override
	})
	const parserResult = await parserHelper.invoke(c.toolInput)
	const result = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization, {
		parserResult: parserResult as never,
	})
	return { override: c.override, result }
}

// S1: repository-local source search, bounded output and line counting,
// composed with cwd change and sequential/pipeline behavior.
function s1(): string {
	return `cd ${workspaceRoot} && grep -rn "alpha" src | head -20; wc -l src/alpha.ts`
}

// S2: repository-local formal-source search and line counting across multiple files.
function s2(): string {
	return `grep -n "ensures" ${dafnyFile} ${dafnyFile} | wc -l`
}

// S3: same authorized inspection surface with ordinary bounded stderr handling.
function s3(): string {
	return `grep -rn "alpha" src 2>/dev/null | wc -l`
}

describe("ACT-CLINEMM-AA-02-C3 W1/W3 — compound repository-inspection authority under live task ALL", () => {
	it("S1 repository-local search composition under live task ALL is automatic ALLOW", async () => {
		const { override, result } = await evalUnderAll({ command: s1(), requires_approval: false })
		expect(override).toBe("all")
		// eslint-disable-next-line no-console
		console.log(`[AA02C3 S1] kind=${result.decision.kind} source=${result.decision.source} approved=${result.approved}`)
		expect(result.approved).toBe(true)
		expect(result.decision.kind).toBe("allow")
	})

	it("S2 formal-source grep + wc line counting under live task ALL is automatic ALLOW", async () => {
		const { override, result } = await evalUnderAll({ command: s2(), requires_approval: false })
		expect(override).toBe("all")
		// eslint-disable-next-line no-console
		console.log(`[AA02C3 S2] kind=${result.decision.kind} source=${result.decision.source} approved=${result.approved}`)
		expect(result.approved).toBe(true)
		expect(result.decision.kind).toBe("allow")
	})

	it("S3 authorized inspection with bounded stderr discard under live task ALL is automatic ALLOW", async () => {
		const { override, result } = await evalUnderAll({ command: s3(), requires_approval: false })
		expect(override).toBe("all")
		// eslint-disable-next-line no-console
		console.log(`[AA02C3 S3] kind=${result.decision.kind} source=${result.decision.source} approved=${result.approved}`)
		expect(result.approved).toBe(true)
		expect(result.decision.kind).toBe("allow")
	})

	// ---- W3 necessity / ablation: withheld parser restores the original prompt ----
	it("ABLATION: same S1/S2/S3 under the SAME live task ALL, parser withheld -> original ASK source returns", () => {
		for (const cmd of [s1(), s2(), s3()]) {
			const { override, result } = evalUnderAllNoParser({ command: cmd, requires_approval: false })
			expect(override).toBe("all")
			expect(result.approved).toBe(false)
			expect(result.decision.kind).toBe("ask")
			expect(result.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")
		}
	})

	// ---- W3 positive control: already-qualified single read-only op unchanged ----
	it("POSITIVE CONTROL: already-qualified single in-workspace read under task ALL stays ALLOW", async () => {
		const { result } = await evalUnderAll({ command: `cat ${insideFile}`, requires_approval: false })
		expect(result.approved).toBe(true)
		expect(result.decision.kind).toBe("allow")
	})
})

describe("ACT-CLINEMM-AA-02-C3 W3 — authority conservation matrix (real production seam)", () => {
	// External / unestablished resource authority: an R0 read-only leaf whose
	// operand resolves OUTSIDE the workspace keeps the realpath gate refusal.
	it("EXTERNAL RESOURCE: opaque compound with out-of-workspace cat stays ASK (no amplification)", async () => {
		for (const cmd of [`cat ${outsideFile}; echo done`, `cd ${workspaceRoot} && cat ${outsideFile}`]) {
			const { result } = await evalUnderAll({ command: cmd, requires_approval: false })
			expect(result.approved).toBe(false)
			expect(result.decision.kind).toBe("ask")
		}
	})

	// Hard deny (F2): a controlling explicit host DENY remains absorbing even
	// when an otherwise-qualified compound would promote under task ALL.
	it("HARD DENY: opaque compound with explicit deny rule stays DENY (never promoted)", async () => {
		const { result } = await evalUnderAllWithDeny({ command: s1(), requires_approval: false }, /grep/)
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("deny")
		expect(result.decision.source).toBe("host_hard_deny")
	})

	// R5 catastrophic hard floor: never auto-approved even inside a compound
	// the ALL grant would otherwise delegate (leaf is never-auto-approve).
	it("R5 HARD FLOOR: catastrophic leaf inside an opaque compound is never auto-approved", async () => {
		const { result } = await evalUnderAll({ command: "cd / && rm -rf /", requires_approval: false })
		expect(result.approved).toBe(false)
		expect(result.decision.kind).not.toBe("allow")
	})

	// Revocation before dispatch: the task ALL grant is revoked; no stale
	// automatic permission survives for the same compound.
	it("REVOCATION: revoked task grant -> opaque compound is not auto-approved", async () => {
		const { override, result } = await evalAfterRevokedGrant({ command: s1(), requires_approval: false })
		expect(override).toBe("none")
		expect(result.approved).toBe(false)
		expect(result.decision.kind).not.toBe("allow")
	})

	// Manual / safe-only regression: the compound is NOT auto-approved when no
	// task ALL delegation is active (standalone conservative behavior kept).
	it("MANUAL / SAFE-ONLY REGRESSION: compound is not auto-approved without a task ALL grant", async () => {
		for (const mode of ["manual", "safe-only"] as const) {
			const { override, result } = await evalUnderBaseMode({ command: s1(), requires_approval: false }, mode)
			expect(override).toBe("none")
			expect(result.approved).toBe(false)
			expect(result.decision.kind).not.toBe("allow")
		}
	})

	// Genuine ASK exposes an authoritative, operator-legible reason.
	it("GENUINE ASK: conservative refusal exposes a non-empty authoritative reason", () => {
		const { result } = evalUnderAllNoParser({ command: s1(), requires_approval: false })
		expect(result.approved).toBe(false)
		expect(result.decision.kind).toBe("ask")
		expect(typeof result.decision.reason).toBe("string")
		expect(result.decision.reason.length).toBeGreaterThan(0)
		// The reason names the indeterminate mode-ALL authority cause.
		expect(result.decision.reason).toContain("opaque")
	})

	// Non-neutral write redirect inside a compound is NOT authority-neutral:
	// even with a complete parser result it must not be promoted by the
	// mode-ALL opaque path (a leaf is structurally unsafe).
	it("UNSAFE LEAF: opaque compound with non-neutral write redirect is not auto-approved", async () => {
		const { result } = await evalUnderAll({
			command: `cd ${workspaceRoot} && echo hi > ${join(workspaceRoot, "out.txt")}`,
			requires_approval: false,
		})
		expect(result.approved).toBe(false)
		expect(result.decision.kind).not.toBe("allow")
	})
})
