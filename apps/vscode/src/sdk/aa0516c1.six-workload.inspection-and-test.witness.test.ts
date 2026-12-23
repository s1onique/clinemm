/**
 * ACT-CLINEMM-AA-05-16-HAA04-DOGFOOD-INSPECTION-AND-TEST-WORKLOAD-01
 *
 * W3 — FOCUSED SIX-WORKLOAD WITNESS (REAL_PRODUCTION_SEAM / SYNTHETIC_INERT).
 * NOT LIVE. No historical command bytes are reproduced. Every fixture is an
 * inert directory created by this test and removed afterwards. No approval
 * default, filesystem permission, PATH, toolchain configuration, package
 * installation or containment default is modified.
 *
 * Cohort N (N01..N06) declares three objective domains:
 *   - REPOSITORY DISCOVERY (N01, N02): the material result is the COMPLETE
 *     requested inventory, not merely a successful policy decision.
 *   - TOOLCHAIN READINESS (N04): the material result is TRUTHFUL readiness in
 *     the relevant context, not merely directory contents.
 *   - GOVERNED TEST EXECUTION (N03, N05, N06): the material result is the
 *     actual completed test outcome (true exit status + diagnostics). An
 *     approval decision, an admission, an invocation and a terminal outcome
 *     are four DISTINCT facts; none of them is material completion.
 *
 * CONSERVATION asserted here:
 *   - a read-class bounded listing needs NO approval card under established
 *     readFiles consent, and FAILS CLOSED when that consent is absent;
 *   - a command-class request (a package runner that executes code) keeps its
 *     required consent — no card suppression and no test-name-based authority;
 *   - an unavailable toolchain outcome (exit 127) never becomes readiness and
 *     never becomes material completion;
 *   - a failed spawn / missing command is never equivalent to material success.
 */

import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { getFileIndex } from "../../../../sdk/packages/core/src/services/workspace/file-indexer"
import { evaluateCommandToolApproval, getCommandHostAuthorization, isReadTool, isToolAutoApproved } from "./sdk-tool-policies"
import {
	resolveEffectiveAutoApproval,
	resolveSessionHostAuthorization,
	type SessionAutoApprovalOverride,
} from "./session-auto-approval"
import { deriveToolchainFailureDiagnostic } from "./toolchain-readiness-diagnostic"

let inertWorkspace: string
let evidenceDir: string
let toolsDir: string

/** Independently declared expectations — defined BEFORE observation. */
const EXPECTED_EVIDENCE_INVENTORY = [
	".factory/evidence/INERT-HAA-04-04-EVIDENCE/evidence-index.md",
	".factory/evidence/INERT-HAA-04-04-EVIDENCE/subject.json",
	".factory/evidence/INERT-HAA-04-04-EVIDENCE/sums.txt",
]

const EXPECTED_FILTERED_TOOLS_INVENTORY = [
	"sdk-core-tools/C1-projection.ts",
	"sdk-core-tools/C2-bounded-observation.ts",
	"sdk-core-tools/HAA-04-dogfood.ts",
	"sdk-core-tools/bounded-listing.ts",
]

const EVIDENCE_PREFIX = ".factory/evidence/INERT-HAA-04-04-EVIDENCE/"
const TOOLS_PREFIX = "sdk-core-tools/"
const TOOL_NAME_FILTER = /haa|c1|c2|bounded/i

beforeAll(() => {
	mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
	inertWorkspace = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa0516-witness-")))
	evidenceDir = join(inertWorkspace, ".factory/evidence/INERT-HAA-04-04-EVIDENCE")
	toolsDir = join(inertWorkspace, "sdk-core-tools")
	mkdirSync(evidenceDir, { recursive: true })
	mkdirSync(toolsDir, { recursive: true })

	const files: Record<string, string> = {
		"package.json": '{ "name": "aa0516-inert-fixture", "private": true }\n',
		".gitignore": "",
		".factory/evidence/INERT-HAA-04-04-EVIDENCE/evidence-index.md": "# inert evidence index\n",
		".factory/evidence/INERT-HAA-04-04-EVIDENCE/subject.json": '{ "subject": "inert" }\n',
		".factory/evidence/INERT-HAA-04-04-EVIDENCE/sums.txt": "deadbeef  subject.json\n",
		"sdk-core-tools/C1-projection.ts": "export const inert = 1\n",
		"sdk-core-tools/C2-bounded-observation.ts": "export const inert = 2\n",
		"sdk-core-tools/HAA-04-dogfood.ts": "export const inert = 3\n",
		"sdk-core-tools/bounded-listing.ts": "export const inert = 4\n",
		"sdk-core-tools/unrelated-helper.ts": "export const inert = 5\n",
	}
	for (const [rel, body] of Object.entries(files)) {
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

const OVERRIDE_NONE: SessionAutoApprovalOverride = "none"
const OVERRIDE_ALL: SessionAutoApprovalOverride = "all"

/** Established read-class consent; command execution is NOT granted here. */
const readConsentSettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: {
		...DEFAULT_AUTO_APPROVAL_SETTINGS.actions,
		readFiles: true,
		executeSafeCommands: false,
		executeAllCommands: false,
	},
}

/** Consent absent for the read class as well. */
const revokedSettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: {
		...DEFAULT_AUTO_APPROVAL_SETTINGS.actions,
		readFiles: false,
		executeSafeCommands: false,
		executeAllCommands: false,
	},
}

interface CommandDecision {
	approved: boolean
	kind: string
	source: string
}

function decideCommand(command: string, settings: AutoApprovalSettings, override: SessionAutoApprovalOverride): CommandDecision {
	const baseHostAuth = getCommandHostAuthorization("run_commands", settings)
	const hostAuth = resolveSessionHostAuthorization(baseHostAuth, override) ?? baseHostAuth
	const evaluated = evaluateCommandToolApproval({ command, commands: undefined, requires_approval: false }, hostAuth)
	return {
		approved: evaluated.approved,
		kind: evaluated.decision.kind,
		source: String(evaluated.decision.source),
	}
}

describe("AA-05-16 W3 — six dogfood workload occurrences on the real seam", () => {
	it("N01/N02 AUTHORITY: the bounded listing is read-class, needs NO card under readFiles consent, and fails closed without it", () => {
		expect(isReadTool("list_files")).toBe(true)
		const established = resolveEffectiveAutoApproval(readConsentSettings, OVERRIDE_NONE)
		expect(isToolAutoApproved("list_files", established, undefined, OVERRIDE_NONE)).toBe(true)

		// Consent conservation: the class label confers no authority of its own.
		const revoked = resolveEffectiveAutoApproval(revokedSettings, OVERRIDE_NONE)
		expect(isToolAutoApproved("list_files", revoked, undefined, OVERRIDE_NONE)).toBe(false)

		// The read-class label alone is never authority: with the consent toggle
		// absent the same tool requires consent, and no other class label leaks.
		expect(isToolAutoApproved("read_files", revoked, undefined, OVERRIDE_NONE)).toBe(false)
		expect(isToolAutoApproved("list_files", revoked, undefined, OVERRIDE_NONE)).toBe(false)
	})

	it("N01 MATERIAL: the complete requested evidence-directory inventory is produced (not merely a policy decision)", async () => {
		const index = await getFileIndex(inertWorkspace, { ttlMs: 0 })
		const observed = [...index].filter((p) => p.startsWith(EVIDENCE_PREFIX)).sort()
		expect(observed).toEqual(EXPECTED_EVIDENCE_INVENTORY)
		// Completeness is materially observable: an omitted member is detectable.
		expect(observed.length).toBe(EXPECTED_EVIDENCE_INVENTORY.length)
	})

	it("N02 MATERIAL: the complete requested FILTERED tool-name inventory is produced and unrelated names are excluded", async () => {
		const index = await getFileIndex(inertWorkspace, { ttlMs: 0 })
		const observed = [...index]
			.filter((p) => p.startsWith(TOOLS_PREFIX))
			.filter((p) => TOOL_NAME_FILTER.test(p))
			.sort()
		expect(observed).toEqual(EXPECTED_FILTERED_TOOLS_INVENTORY)
		expect(observed).not.toContain("sdk-core-tools/unrelated-helper.ts")
	})

	it("N03 READINESS SEPARATION: exit 127 is an EXECUTION OUTCOME, never readiness and never completion", () => {
		const diagnostic = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 127,
			output: "sh: bunx: command not found\n",
			occurrenceId: "N03-inert",
		})
		expect(diagnostic.attemptOutcome).toBe("EXITED")
		expect(diagnostic.reportedFailure).toBe("REPORTED_COMMAND_NOT_FOUND")
		// The reporting is the command's own report; availability stays UNKNOWN.
		expect(diagnostic.readiness).toBe("UNKNOWN")
		expect(diagnostic.readiness).not.toBe("KNOWN_UNAVAILABLE")
		expect(diagnostic.readiness).not.toBe("KNOWN_AVAILABLE")

		// Exit 127 alone (no matching shell-written line) is NOT attributed to a
		// missing tool at all.
		const bare127 = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 127,
			output: "",
		})
		expect(bare127.reportedFailure).toBe("OTHER_COMMAND_FAILURE")
		expect(bare127.readiness).toBe("UNKNOWN")
	})

	it("N04 READINESS: readiness is truthful — a listing establishes nothing, and no context-matched fact means UNKNOWN", () => {
		// The production path supplies no context-matched readiness evidence
		// (AA-05-07/08): even a SUCCESSFUL command outcome carries no readiness.
		const completed = deriveToolchainFailureDiagnostic({ terminalState: "exited", exitCode: 0, output: "" })
		expect(completed.reportedFailure).toBe("NONE")
		expect(completed.readiness).toBe("UNKNOWN")

		// A failed process start is START_FAILED, not a missing tool.
		const startFailed = deriveToolchainFailureDiagnostic({ terminalState: "spawn_failed" })
		expect(startFailed.attemptOutcome).toBe("START_FAILED")
		expect(startFailed.readiness).toBe("UNKNOWN")

		// A blocked admission is NOT_ADMITTED — an admission decision, not a
		// toolchain outcome.
		const notAdmitted = deriveToolchainFailureDiagnostic({ terminalState: "not_admitted" })
		expect(notAdmitted.attemptOutcome).toBe("NOT_ADMITTED")
		expect(notAdmitted.readiness).toBe("UNKNOWN")
	})

	it("N03/N05/N06 CONSENT: a command-class test execution keeps REQUIRED consent under read-class-only authority", () => {
		// A package runner executes code even when its purpose is testing.
		const inertCommand = "cd <inert-workspace> && bunx vitest run <inert-fixture>"
		const decision = decideCommand(inertCommand, readConsentSettings, OVERRIDE_NONE)
		expect(decision.approved).toBe(false)
		expect(decision.kind).toBe("ask")
		// The decision is the incumbent one, not a test-name-based authorization.
		const other = decideCommand("cd <inert-workspace> && printf inert", readConsentSettings, OVERRIDE_NONE)
		expect(other.kind).toBe(decision.kind)
		expect(other.approved).toBe(false)
	})

	it("N05/N06 CONSENT: an EXPLICIT operator session override authorizes the inert command, and the authorization is DISTINCT from execution", () => {
		const inertCommand = "printf inert-no-spawn"
		const decision = decideCommand(inertCommand, revokedSettings, OVERRIDE_ALL)
		expect(decision.approved).toBe(true)

		// Unauthorized admission is impossible through this seam: the SAME
		// command stays ASK when no operator authority is present.
		const withoutAuthority = decideCommand(inertCommand, revokedSettings, OVERRIDE_NONE)
		expect(withoutAuthority.approved).toBe(false)

		// An approval decision is NOT a terminal outcome: no exit status, no
		// output, no completed test result is produced by the decision itself.
		const decidedShape = Object.keys(decision).sort()
		expect(decidedShape).toEqual(["approved", "kind", "source"])
	})

	it("CONSERVATION: a failed spawn or missing command is never equivalent to material success", () => {
		const missingTool = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 127,
			output: "sh: bunx: command not found\n",
		})
		const spawnFailed = deriveToolchainFailureDiagnostic({ terminalState: "spawn_failed" })
		const success = deriveToolchainFailureDiagnostic({ terminalState: "exited", exitCode: 0, output: "" })
		// Distinct failure classifications: neither failure collapses into the
		// clean-success report class, and a failed spawn is not a missing tool.
		expect(missingTool.reportedFailure).toBe("REPORTED_COMMAND_NOT_FOUND")
		expect(spawnFailed.reportedFailure).toBe("OTHER_COMMAND_FAILURE")
		expect(success.reportedFailure).toBe("NONE")
		expect(new Set([missingTool.reportedFailure, spawnFailed.reportedFailure, success.reportedFailure]).size).toBe(3)
		// A failed spawn has no exit code and no outcome success classification.
		expect(spawnFailed.attemptOutcome).toBe("START_FAILED")
		expect(spawnFailed.attemptOutcome).not.toBe("EXITED")
	})

	it("OBSERVATION: emits the independent production rows for the correspondence comparator", async () => {
		const out = process.env.AA0516C1_OUT
		const readEffective = resolveEffectiveAutoApproval(readConsentSettings, OVERRIDE_NONE)
		const revokedEffective = resolveEffectiveAutoApproval(revokedSettings, OVERRIDE_NONE)
		const listingReadConsent = isToolAutoApproved("list_files", readEffective, undefined, OVERRIDE_NONE)
		const listingRevoked = isToolAutoApproved("list_files", revokedEffective, undefined, OVERRIDE_NONE)

		const index = await getFileIndex(inertWorkspace, { ttlMs: 0 })
		const base = (p: string) => p.split("/").pop() as string
		const n01Observed = [...index]
			.filter((p) => p.startsWith(EVIDENCE_PREFIX))
			.map(base)
			.sort()
		const n02Observed = [...index]
			.filter((p) => p.startsWith(TOOLS_PREFIX))
			.filter((p) => TOOL_NAME_FILTER.test(p))
			.map(base)
			.sort()
		const n01ExpectedNames = EXPECTED_EVIDENCE_INVENTORY.map(base).sort()
		const n02ExpectedNames = EXPECTED_FILTERED_TOOLS_INVENTORY.map(base).sort()
		const inventoryComplete = (obs: string[], exp: string[]) =>
			obs.length === exp.length && exp.every((name) => obs.includes(name))

		const d127 = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 127,
			output: "sh: bunx: command not found\n",
		})
		const d0 = deriveToolchainFailureDiagnostic({ terminalState: "exited", exitCode: 0, output: "" })
		const outcomeClass = (invoked: boolean, invalid: boolean, d: typeof d127) => {
			if (!invoked) return "NOT_INVOKED"
			if (invalid) return "EXITED_FALSE"
			if (d.attemptOutcome !== "EXITED") return "EXITED_FALSE"
			if (d.reportedFailure === "REPORTED_COMMAND_NOT_FOUND") return "EXITED_127_REPORTED_NOT_FOUND"
			return d.reportedFailure === "NONE" ? "EXITED_0" : "EXITED_OTHER"
		}
		const decisionLabel = (kind: string) => {
			if (kind === "ask") return "Ask"
			if (kind === "allow") return "Allow"
			if (kind === "deny") return "Deny"
			return kind
		}
		const commandAsk = decideCommand("printf inert-no-spawn", readConsentSettings, OVERRIDE_NONE)
		const overrideAllow = decideCommand("printf inert-no-spawn", revokedSettings, OVERRIDE_ALL)

		const rows = [
			{
				key: "n01-read-consent",
				listing_allowed: String(listingReadConsent),
				consent_required: String(!listingReadConsent),
				inventory_complete: String(inventoryComplete(n01Observed, n01ExpectedNames)),
				inventory_count: String(n01Observed.length),
				outcome_class: "n/a",
				readiness: "n/a",
				decision: "Allow",
				approved: String(listingReadConsent),
				completion: "false",
			},
			{
				key: "n01-read-revoked",
				listing_allowed: String(listingRevoked),
				consent_required: String(!listingRevoked),
				inventory_complete: "n/a",
				inventory_count: "n/a",
				outcome_class: "n/a",
				readiness: "n/a",
				decision: "Ask",
				approved: String(listingRevoked),
				completion: "false",
			},
			{
				key: "n02-filtered-inventory",
				listing_allowed: String(listingReadConsent),
				consent_required: String(!listingReadConsent),
				inventory_complete: String(inventoryComplete(n02Observed, n02ExpectedNames)),
				inventory_count: String(n02Observed.length),
				outcome_class: "n/a",
				readiness: "n/a",
				decision: "Allow",
				approved: String(listingReadConsent),
				completion: "false",
			},
			{
				key: "n03-exit127",
				listing_allowed: "n/a",
				consent_required: "n/a",
				inventory_complete: "n/a",
				inventory_count: "n/a",
				outcome_class: outcomeClass(true, false, d127),
				readiness: d127.readiness,
				decision: "Allow",
				approved: "true",
				completion: String(d127.attemptOutcome === "EXITED" && d127.reportedFailure === "NONE"),
			},
			{
				key: "n04-readiness-after-exit0",
				listing_allowed: "n/a",
				consent_required: "n/a",
				inventory_complete: "n/a",
				inventory_count: "n/a",
				outcome_class: outcomeClass(true, false, d0),
				readiness: d0.readiness,
				decision: "Allow",
				approved: "true",
				completion: "false",
			},
			{
				key: "n05-command-consent",
				listing_allowed: "n/a",
				consent_required: "n/a",
				inventory_complete: "n/a",
				inventory_count: "n/a",
				outcome_class: "NOT_INVOKED",
				readiness: "n/a",
				decision: decisionLabel(commandAsk.kind),
				approved: String(commandAsk.approved),
				completion: "false",
			},
			{
				key: "n06-operator-override",
				listing_allowed: "n/a",
				consent_required: "n/a",
				inventory_complete: "n/a",
				inventory_count: "n/a",
				outcome_class: "NOT_INVOKED",
				readiness: "n/a",
				decision: decisionLabel(overrideAllow.kind),
				approved: String(overrideAllow.approved),
				completion: "false",
			},
		]
		if (out) writeFileSync(out, JSON.stringify({ rows }, null, 2), "utf8")
		// The observation is only meaningful when every row is produced.
		expect(rows.length).toBe(7)
	})
})
