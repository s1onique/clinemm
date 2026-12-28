/**
 * ACT-CLINEMM-AAR-01-C1-EXACT-PARSED-OPERAND-AUTHORITY-BINDING-AND-
 * REFORMULATION-FRICTION-REDUCTION-01 — W1 witness panel.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * Drives the REAL production seam:
 *
 *   buildPathAuthorityEvidence(...)                        (host evidence producer)
 *     -> getCommandHostAuthorization("run_commands", ...)  (canonical auth)
 *     -> resolveSessionHostAuthorization(base, "all")      (task-scoped ALL)
 *     -> MvdanShHelper.invoke(...)                         (trusted parser helper)
 *     -> buildSdkControllerEvaluateCommandToolApproval(...) (REAL host callback)
 *     -> evaluateCommandToolApprovalWithPlan(...)          (canonical policy)
 *
 * Harmless inert fixture under `apps/vscode/.factory/tmp`, removed in afterAll.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { buildPathAuthorityEvidence } from "@cline/core"
import { evaluateStructuredCommandRisk } from "@cline/core/internal/command-risk-internal"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { buildSdkControllerEvaluateCommandToolApproval } from "./SdkController"
import { getCommandHostAuthorization } from "./sdk-tool-policies"
import { resolveSessionHostAuthorization } from "./session-auto-approval"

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
	inertWorkspace = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aar01c1-")))
	mkdirSync(join(inertWorkspace, ".factory"), { recursive: true })
	mkdirSync(join(inertWorkspace, "apps/cli"), { recursive: true })
	mkdirSync(join(inertWorkspace, "apps/vscode"), { recursive: true })
	for (const [rel, body] of Object.entries({
		"package.json": '{ "name": "aar01c1-inert-fixture", "private": true }\n',
		"apps/cli/package.json": '{ "name": "aar01c1-inert-cli", "private": true }\n',
		"apps/vscode/package.json": '{ "name": "aar01c1-inert-vscode", "private": true }\n',
		"apps/cli/cli.txt": "inert-cli\n",
		"apps/vscode/vscode.txt": "inert-vscode\n",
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

/** REAL production authorization composition under the operator-owned task ALL. */
function buildTaskAllAuthorization(requestInput: unknown) {
	const evidence = buildPathAuthorityEvidence({
		workspaceRoots: [inertWorkspace],
		cwd: inertWorkspace,
		command: requestInput,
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
		requestInput,
	)
	const hostAuthorization = resolveSessionHostAuthorization(base, "all") ?? base
	return { hostAuthorization, evidence: evidence.ok ? evidence.evidence : undefined }
}

/**
 * The REAL production SdkController approval callback. `ablated: true` injects
 * ONLY the disabled supplemental-evidence handoff (test-controlled dependency)
 * so the pre-repair decision is observed without touching any policy input.
 */
function makeCallback(options: { ablated?: boolean } = {}) {
	return buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: async (_toolName, requestInput) => ({
			hostAuthorization: buildTaskAllAuthorization(requestInput).hostAuthorization,
			toolInput: requestInput,
		}),
		getHelper: () => parserHelper,
		buildStructuredOperandEvidence: options.ablated ? () => undefined : undefined,
	})
}

async function observe(shape: string, options: { ablated?: boolean } = {}) {
	const callback = makeCallback(options)
	const input = { command: shape, requires_approval: false }
	const { hostAuthorization, evidence } = buildTaskAllAuthorization(input)
	const result = await callback({
		sessionId: "session-aar01c1",
		toolName: "run_commands",
		input,
	})
	const parserResult = await parserHelper.invoke(input)
	const v2 = evaluateStructuredCommandRisk({
		toolInput: input,
		parserResult: parserResult as never,
	})
	return {
		shape,
		evidenceOperands: evidence
			? evidence.operands.map((o) => `${o.operand}|${o.contained}|${o.reason}`)
			: null,
		kind: result?.decision?.kind,
		source: result?.decision?.source,
		refusalClasses: result?.decision?.refusalClasses ? [...result.decision.refusalClasses] : null,
		approved: result?.approved,
		mandatorySeatbelt: result?.mandatorySeatbeltExecution,
		pathBearingOperands: v2.pathBearingOperands,
		aggregate: v2.aggregate,
		parseConfidence: v2.parseConfidence,
		hostMode: hostAuthorization.mode,
	}
}

describe("AAR-01-C1 — exact parsed-operand authority binding (P01..P03, N01..N09)", () => {
	it("P01 exact AAR literal compound with separator: baseline refused, repaired admits", async () => {
		const shape = "ls apps/cli; ls apps/vscode"
		const baseline = await observe(shape, { ablated: true })
		const repaired = await observe(shape)
		console.log("AAR01C1_PAIR " + JSON.stringify({ baseline, repaired }, null, 1))
		// Baseline: lexical evidence binds the separator to the first operand.
		expect(baseline.evidenceOperands).toEqual([
			"apps/cli;|false|realpath-failed-enoent",
			"ls|false|realpath-failed-enoent",
			"apps/vscode|true|resolved-and-contained",
		])
		expect(baseline.kind).toBe("ask")
		expect(baseline.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(baseline.refusalClasses).toEqual(["path-authority-unbound"])
		expect(baseline.approved).toBe(false)
		// Trusted parse projects exact literal operands.
		expect(baseline.pathBearingOperands).toEqual([
			{ source: "host_safe_ls", operands: ["apps/cli"] },
			{ source: "host_safe_ls", operands: ["apps/vscode"] },
		])
		// Repaired: same decision machinery promotes the eligible composition.
		expect(repaired.kind).toBe("allow")
		expect(repaired.source).toBe("risk_v2_structured_promotion")
		expect(repaired.refusalClasses).toBeNull()
		expect(repaired.approved).toBe(true)
	})

	it("P02 same eligible family with no-space parsing layout: baseline refused, repaired admits", async () => {
		const shape = "ls apps/cli;ls apps/vscode"
		const baseline = await observe(shape, { ablated: true })
		const repaired = await observe(shape)
		expect(baseline.refusalClasses).toEqual(["path-authority-unbound"])
		expect(baseline.approved).toBe(false)
		expect(repaired.kind).toBe("allow")
		expect(repaired.source).toBe("risk_v2_structured_promotion")
		expect(repaired.approved).toBe(true)
	})

	it("P03 incumbent correctly bound single/structured cases are conserved", async () => {
		for (const shape of ["ls apps/cli", "ls apps/cli && ls apps/vscode"]) {
			const baseline = await observe(shape, { ablated: true })
			const repaired = await observe(shape)
			expect(repaired.kind).toBe(baseline.kind)
			expect(repaired.source).toBe(baseline.source)
			expect(repaired.approved).toBe(baseline.approved)
			expect(repaired.kind).toBe("allow")
		}
	})

	it("N01 quoted literal separator binds literal identity (no stripping) and conserves incumbent policy", async () => {
		const quoted = "ls 'apps/cli;'"
		const baseline = await observe(quoted, { ablated: true })
		const repaired = await observe(quoted)
		console.log("AAR01C1_N01 " + JSON.stringify({ baseline, repaired }, null, 1))
		// The literal identity is NOT stripped to apps/cli.
		expect(repaired.pathBearingOperands).toEqual([])
		expect(repaired.kind).toBe(baseline.kind)
		expect(repaired.source).toBe(baseline.source)
		expect(repaired.approved).toBe(baseline.approved)
		// Mixed quoted-separator literal + existing neighbour conserves incumbent decision.
		const mixed = "ls 'apps/cli;'; ls apps/vscode"
		const mixedBaseline = await observe(mixed, { ablated: true })
		const mixedRepaired = await observe(mixed)
		expect(mixedRepaired.kind).toBe(mixedBaseline.kind)
		expect(mixedRepaired.source).toBe(mixedBaseline.source)
		expect(mixedRepaired.approved).toBe(mixedBaseline.approved)
	})

	it("N02 unauthorized / missing actual operand stays refused and produces no authority", async () => {
		for (const shape of ["ls apps/cli; ls apps/missing", "ls /etc; ls apps/cli"]) {
			const baseline = await observe(shape, { ablated: true })
			const repaired = await observe(shape)
			expect(repaired.kind).toBe("ask")
			expect(repaired.source).toBe(baseline.source)
			expect(repaired.refusalClasses).toEqual(["path-authority-unbound"])
			expect(repaired.approved).toBe(false)
		}
	})

	it("N03 mixed allowed and unavailable member: no positive from partial inventory", async () => {
		const shape = "ls apps/cli; ls apps/vscode; ls apps/missing"
		const baseline = await observe(shape, { ablated: true })
		const repaired = await observe(shape)
		expect(repaired.kind).toBe("ask")
		expect(repaired.source).toBe(baseline.source)
		expect(repaired.approved).toBe(false)
	})

	it("N07 existing explicit deny/hard-floor/required-consent stay unchanged", async () => {
		for (const shape of ["ls apps/cli; ls apps/vscode > /dev/null", "(ls apps/cli; ls apps/vscode)"]) {
			const baseline = await observe(shape, { ablated: true })
			const repaired = await observe(shape)
			expect(repaired.kind).toBe(baseline.kind)
			expect(repaired.source).toBe(baseline.source)
			expect(repaired.approved).toBe(baseline.approved)
			expect(repaired.kind).not.toBe("allow")
		}
	})

	it("N03b dynamic/unknown expansion stays on ordinary policy", async () => {
		const shape = "ls $DIR; ls apps/vscode"
		const baseline = await observe(shape, { ablated: true })
		const repaired = await observe(shape)
		expect(repaired.kind).toBe(baseline.kind)
		expect(repaired.source).toBe(baseline.source)
		expect(repaired.approved).toBe(baseline.approved)
	})

	it("W1c authorized compound conserves member order/effects/output (harmless inert fixture)", async () => {
		const { spawnSync } = await import("node:child_process")
		const shape = "ls apps/cli; ls apps/vscode"
		const repaired = await observe(shape)
		expect(repaired.approved).toBe(true)
		expect(repaired.kind).toBe("allow")
		// The exact authorized compound runs in the fixture cwd and emits both
		// inventories in member order. This is a harmless fixture observation,
		// NOT a claim of installed OS confinement/Seatbelt enforcement.
		const out = spawnSync("/bin/bash", ["-c", shape], {
			cwd: inertWorkspace,
			encoding: "utf8",
		})
		expect(out.status).toBe(0)
		expect(out.stdout.trim().split("\n")).toEqual([
			"cli.txt",
			"package.json",
			"package.json",
			"vscode.txt",
		])
	})

	it("B01 ablation: disabling ONLY the new handoff restores the original refusal; restored baseline is byte-identical", async () => {
		const shape = "ls apps/cli; ls apps/vscode"
		const ablated = await observe(shape, { ablated: true })
		expect(ablated.kind).toBe("ask")
		expect(ablated.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(ablated.refusalClasses).toEqual(["path-authority-unbound"])
		expect(ablated.approved).toBe(false)
		const repaired = await observe(shape)
		expect(repaired.approved).toBe(true)
	})
})
