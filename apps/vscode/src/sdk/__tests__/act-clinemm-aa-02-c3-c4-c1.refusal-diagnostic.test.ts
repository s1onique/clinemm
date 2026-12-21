/**
 * ACT-CLINEMM-AA-02-C3-C4-C1-REFUSAL-DIAGNOSTIC-AND-COMPOSED-LIFECYCLE-CLOSURE-01
 *
 * W1 — bounded truthful refusal-diagnostic repair controls (R1-R4) on the REAL
 * production seam (path-authority evidence -> host authorization closure ->
 * session ALL projection -> Seatbelt authority envelope -> trusted MvdanShHelper
 * -> `evaluateCommandToolApprovalWithPlan`). No shell is spawned.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * Acceptance is DIAGNOSTIC NON-INTERFERENCE: the repair must only add a
 * truthful refusal-class clause to the surfaced reason for the conservative
 * `ask / host_mode_all_opaque_authority_indeterminate` decision. The decision
 * kind, governing policy source, grant/scope binding, execution plan and
 * mandatory containment obligation must be unchanged.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { buildPathAuthorityEvidence, type CommandHostAuthorization, evaluateCommandPolicy } from "@cline/core"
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

const FILES: Record<string, string> = {
	"package.json": '{ "name": "aa02c3c4c1-refusal-fixture", "private": true }\n',
	"src/alpha.ts": "export const alpha = 1\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/SHA256SUMS": "deadbeef  subjects.json\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/subjects.json": "{}\n",
	".factory/acts/ACT-CLINEMM-DHP-02.md": "# DHP-02\n",
}

let workspaceRoot: string

beforeAll(() => {
	mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
	workspaceRoot = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3c4c1-refusal-")))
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

/** Incident-shaped authority context: task ALL override + mandatory Seatbelt. */
function composeContext(commands: string[], opts?: { withPathAuthority?: boolean }) {
	const store = new SessionAutoApprovalStore()
	store.setOverride("task-aa02c3c4c1", "all")
	const override = store.getOverride("task-aa02c3c4c1")
	const evidence = buildPathAuthorityEvidence({
		workspaceRoots: [workspaceRoot],
		cwd: workspaceRoot,
		command: commands,
	})
	const pathAuthorityEvidence = opts?.withPathAuthority === false ? undefined : evidence.ok ? evidence.evidence : undefined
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

async function observe(commands: string[], opts?: { withParser?: boolean; withPathAuthority?: boolean }) {
	const c = composeContext(commands, opts)
	const parserResult = opts?.withParser === false ? undefined : await parserHelper.invoke(c.toolInput)
	const r = evaluateCommandToolApprovalWithPlan(c.toolInput, c.hostAuthorization, {
		parserResult: parserResult as never,
	})
	return { r, c }
}

const I2_REDIRECT = (ws: string): string =>
	`cd ${ws}/.factory/evidence/ACT-CLINEMM-DHP-01 && shasum -a 256 -c SHA256SUMS 2>&1 | tail -15`
const MULTI_REFUSAL = (ws: string): string =>
	`cd ${ws} && ls .factory/evidence/ACT-CLINEMM-DHP-01/ 2>&1 | head -80; echo '--- acts'; ls .factory/acts/ | grep -i -E 'DHP|HAR'`

describe("ACT-CLINEMM-AA-02-C3-C4-C1 W1 refusal diagnostics", () => {
	it("R1: incident redirect preserves genuine ASK + source and names the composition refusal class, not a missing-path claim", async () => {
		const { r } = await observe([I2_REDIRECT(workspaceRoot)])
		expect(r.decision.kind).toBe("ask")
		expect(r.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(r.approved).toBe(false)
		// refused for composition, NOT for an unrelated missing path grant
		expect(r.decision.reason).toContain("refusal class:")
		expect(r.decision.reason).toContain("unsupported or indeterminate composition")
		expect(r.decision.reason).not.toContain("missing workspace/path grant")
		// containment obligation not conferred on an unapproved ASK
		expect(r.mandatorySeatbeltExecution).toBe(false)
	})

	it("R2: a member with multiple governing refusals names all of them; an unresolved reason is explicitly unknown", async () => {
		const { r: multi } = await observe([MULTI_REFUSAL(workspaceRoot)])
		expect(multi.decision.kind).toBe("ask")
		expect(multi.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(multi.decision.reason).toContain("refusal class:")
		// multiplicity: both governing classes surface honestly
		expect(multi.decision.reason).toContain("one or more composed shell members are not authorized")
		expect(multi.decision.reason).toContain("a directory change composes the request")

		// unresolved classification: parser unavailable => explicitly unknown, never guessed
		const { r: noParser } = await observe([I2_REDIRECT(workspaceRoot)], { withParser: false })
		expect(noParser.decision.kind).toBe("ask")
		expect(noParser.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(noParser.decision.reason).toContain("refusal class:")
		expect(noParser.decision.reason).toContain("could not be determined")
	})

	it("R3: incumbent ALLOW, explicit hard DENY and manual ASK are unchanged by the diagnostic repair", async () => {
		// incumbent ALLOW (authorized workspace-local inspection promoted under mode ALL)
		const { r: allow } = await observe([`cd ${workspaceRoot} && ls src`])
		expect(allow.decision.kind).toBe("allow")
		expect(allow.approved).toBe(true)
		expect(allow.decision.reason).not.toContain("refusal class:")
		expect(allow.mandatorySeatbeltExecution).toBe(true)

		// explicit hard DENY
		const denyCtx = composeContext([`ls src`])
		const withDeny: CommandHostAuthorization = {
			...denyCtx.hostAuthorization,
			explicitDenyRules: [{ pattern: /ls/u, source: "aa02c3c4c1_fixture_hard_deny" }],
		}
		const deny = evaluateCommandToolApprovalWithPlan(denyCtx.toolInput, withDeny)
		expect(deny.decision.kind).toBe("deny")
		expect(deny.decision.source).toBe("host_hard_deny")
		expect(deny.approved).toBe(false)
		expect(deny.decision.reason).not.toContain("refusal class:")

		// manual mode ASK (no session ALL override)
		const manualCommands = [`ls src`]
		const manualEvidence = buildPathAuthorityEvidence({
			workspaceRoots: [workspaceRoot],
			cwd: workspaceRoot,
			command: manualCommands,
		})
		const manualAuth = getCommandHostAuthorization(
			"run_commands",
			DEFAULT_AUTO_APPROVAL_SETTINGS,
			undefined,
			{
				workspaceRoots: manualEvidence.ok ? manualEvidence.evidence.roots : undefined,
				cwd: manualEvidence.ok ? (manualEvidence.evidence.cwd ?? undefined) : undefined,
				pathAuthorityEvidence: manualEvidence.ok ? manualEvidence.evidence : undefined,
			},
			manualCommands,
		)
		const manual = evaluateCommandToolApprovalWithPlan(manualCommands, manualAuth)
		expect(manual.decision.kind).toBe("ask")
		expect(manual.decision.source).toBe("host_mode_manual")
		expect(manual.decision.reason).not.toContain("refusal class:")
	})

	it("R4: the surfaced reason clause is transport-only — decision kind/source/plan/containment are identical to the canonical policy decision", async () => {
		const { r, c } = await observe([I2_REDIRECT(workspaceRoot)])
		const canonical = evaluateCommandPolicy({ toolInput: c.toolInput, hostAuthorization: c.hostAuthorization })
		expect(r.decision.kind).toBe(canonical.decision.kind)
		expect(r.decision.source).toBe(canonical.decision.source)
		expect(r.approved).toBe(canonical.decision.kind === "allow")
		expect(r.executionPlan !== undefined).toBe(true)
		// the ONLY difference on the surfaced decision is the appended reason clause
		expect(r.decision.reason.startsWith(canonical.decision.reason)).toBe(true)
		expect(r.decision.reason).not.toBe(canonical.decision.reason)
		// containment obligation unaffected (ASK carries none)
		expect(r.mandatorySeatbeltExecution).toBe(canonical.decision.source === "host_mode_all_seatbelt_required")
	})

	it("path-authority distinction: an unbound path grant is attributed as a missing workspace/path grant, not a composition refusal", async () => {
		// A path-bearing opaque request with NO host path-authority evidence must
		// still be ASK, and its classification must name the missing path grant.
		const { r } = await observe([I2_REDIRECT(workspaceRoot)], { withPathAuthority: false })
		expect(r.decision.kind).toBe("ask")
		expect(r.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(r.decision.reason).toContain("refusal class:")
		expect(r.decision.reason).toContain("missing workspace/path grant")
	})
})
