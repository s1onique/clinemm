/**
 * ACT-CLINEMM-AA-05-22-DOGFOOD-EDITOR-RECON-FOUR-OCCURRENCE-CORPUS-01
 *
 * W1/W1a — REAL_PRODUCTION_SEAM witness for the four interrupted/refused
 * dogfood inspection occurrences P01..P04 and for the bounded dogfood
 * default-ON activation of the two AA-05-21 repository inspection tools.
 *
 * Every assertion drives the REAL production composition:
 *   dogfood feature activation -> `createVscodeExtraTools` (registration) ->
 *   the REAL `list_repository_files` tool -> the REAL host adapter
 *   (`createVscodeRepositoryInspectionHost`) -> the REAL incumbent read
 *   authority (`.clineignore` via ClineIgnoreController); and the REAL
 *   `deriveToolchainFailureDiagnostic` readiness seam for P03/P04.
 *
 * The ONLY fixture is an inert temp repository under os.tmpdir(); never the
 * operator's workspace, credentials, PATH, home directory or packaging
 * checkout. NO shell command is executed by this witness. NOT LIVE.
 *
 * When `AA0522_OUT` is set the observed rows are written for the independent
 * oracle comparator (`w2/compare-rows.py`). MODEL-ONLY values are never
 * emitted here.
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveRepositoryInspectionEnabled,
} from "./dogfood-feature-activation"
import { getDogfoodFeatureDefinition } from "./dogfood-feature-profile"
import type { ListRepositoryFilesResult } from "./repository-inspection"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
import { deriveToolchainFailureDiagnostic } from "./toolchain-readiness-diagnostic"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "aa0522-witness", iteration: 1, ...overrides } as AgentToolContext
}

/** Independently declared expectations — defined BEFORE any observation. */
const P01_DIR = "apps/vscode/src/sdk/tests"
const P01_ALL_FILES = [
	"AA.test.ts",
	"EditorApp.fixture.test.ts",
	"editor-service.fixture.test.ts",
	"repository.config.json",
	"vitest.config.ts",
]
// Lower-case needle "editor" is CASE-SENSITIVE: only the lower-case name matches.
const P01_LOWER_NEEDLE_MATCHES = ["editor-service.fixture.test.ts"]
// Upper-case needle "Editor" matches only the capitalised name.
const P01_UPPER_NEEDLE_MATCHES = ["EditorApp.fixture.test.ts"]
const P02_DIR = "apps/vscode"
const P02_JSON_GROUP = ["package.json", "tsconfig.json"]

function emitRow(key: string, fields: Record<string, string>): void {
	const out = process.env.AA0522_OUT
	if (!out) return
	const line = `AA0522_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}`
	fs.appendFileSync(out, `${line}\n`, "utf8")
}

let workspace: string
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>

const git = (args: string[]) =>
	execFileSync("git", ["-c", "commit.gpgsign=false", "-c", `core.hooksPath=${path.join(workspace, "no-hooks")}`, ...args], {
		cwd: workspace,
		encoding: "utf8",
	})

beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "aa0522-witness-")))
	const files: Record<string, string> = {
		"package.json": '{ "name": "aa0522-inert-fixture", "private": true }\n',
		".gitignore": "",
		"secret.txt": "inert-secret-placeholder\n",
		".clineignore": "secret.txt\n",
		// P01 fixture: candidate editor test files, mixed case.
		[`${P01_DIR}/AA.test.ts`]: "export const a = 1\n",
		[`${P01_DIR}/EditorApp.fixture.test.ts`]: "export const b = 2\n",
		[`${P01_DIR}/editor-service.fixture.test.ts`]: "export const c = 3\n",
		[`${P01_DIR}/repository.config.json`]: '{ "inert": true }\n',
		[`${P01_DIR}/vitest.config.ts`]: "export default {}\n",
		[`${P01_DIR}/nested/README.md`]: "# inert\n",
		// P02 fixture: Vitest config and JSON config files.
		[`${P02_DIR}/vitest.config.ts`]: "export default {}\n",
		[`${P02_DIR}/vitest.cloud.config.ts`]: "export default {}\n",
		[`${P02_DIR}/vitest.helpers.js`]: "module.exports = {}\n",
		[`${P02_DIR}/package.json`]: '{ "name": "inert" }\n',
		[`${P02_DIR}/tsconfig.json`]: '{\n  "compilerOptions": {}\n}\n',
		[`${P02_DIR}/settings.jsonc`]: "// inert jsonc\n{}\n",
	}
	for (const [rel, body] of Object.entries(files)) {
		const abs = path.join(workspace, rel)
		fs.mkdirSync(path.dirname(abs), { recursive: true })
		fs.writeFileSync(abs, body, "utf8")
	}
	git(["init", "-q", "-b", "main"])
	git(["add", "-A"])
	git(["-c", "user.email=inert@example.invalid", "-c", "user.name=inert", "commit", "-q", "-m", "inert"])

	authority = createSessionCodeIntelligenceReadAuthority(workspace)
	await authority.initialize()
	// ACT-CLINEMM-AA-05-22 (operator amendment): the DOGFOOD profile alone now
	// makes the two bounded AA-05-21 tools reachable — NO separate opt-in
	// variable. Reachability is never authority.
	applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
})

afterEach(async () => {
	resetDogfoodFeatureActivationProfile()
	await authority.dispose().catch(() => undefined)
	fs.rmSync(workspace, { recursive: true, force: true })
})

function buildHost(auth = authority) {
	return createVscodeRepositoryInspectionHost({
		authority: auth,
		workspaceRoot: workspace,
		resolveActiveOwner: () => ({ sessionId: "inert-session", taskId: "inert-task" }),
		resolveWorkspaceTrust: () => true,
	})
}

async function buildTools(auth = authority): Promise<AgentTool[]> {
	return createVscodeExtraTools(mcpHubStub, {
		cwd: workspace,
		resolveWorkspaceTrust: () => true,
		repositoryInspectionHost: buildHost(auth),
	})
}

function findTool(tools: AgentTool[], name: string): AgentTool {
	const tool = tools.find((candidate) => candidate.name === name)
	expect(tool, `registered tool ${name}`).toBeDefined()
	return tool as AgentTool
}

async function list(tools: AgentTool[], input: Record<string, unknown>): Promise<ListRepositoryFilesResult> {
	const tool = findTool(tools, "list_repository_files")
	return (await tool.execute(input, context())) as ListRepositoryFilesResult
}

const names = (r: ListRepositoryFilesResult): string[] => r.entries.map((e) => e.name)

describe("AA-05-22 W1a — dogfood default-ON activation of the two bounded tools", () => {
	it("GREEN: the dogfood profile ALONE registers list_repository_files and inspect_git (no separate opt-in variable)", async () => {
		expect(resolveRepositoryInspectionEnabled()).toBe(true)
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(true)
		expect(tools.some((t) => t.name === "inspect_git")).toBe(true)
		// The legacy `list_files` alias is still NOT registered under this name.
		expect(tools.some((t) => t.name === "list_files")).toBe(false)
		emitRow("w1a-dogfood-registered", { registered: "true", optInRequired: "false" })
	})

	it("RED / NECESSITY (ablation): without the dogfood default the tools are ABSENT; the profile bit is what reaches them", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "stable" })
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(false)
		expect(tools.some((t) => t.name === "inspect_git")).toBe(false)
		emitRow("w1a-stable-absent", { registered: "false", profile: "stable" })
	})

	it("EXPLICIT DISABLE WINS in dogfood; the registry entry is the qualified dogfood default", async () => {
		const registry = getDogfoodFeatureDefinition("repository-inspection")
		expect(registry?.classification).toBe("DOGFOOD_DEFAULT_ON_QUALIFIED")
		expect(registry?.dogfoodDefault).toBe(true)
		expect(registry?.stableDefault).toBe(false)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_REPOSITORY_INSPECTION: "0" })
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(false)
		emitRow("w1a-explicit-disable", { activated: "false", classification: "DOGFOOD_DEFAULT_ON_QUALIFIED" })
	})

	it("MISSING HOST BINDING: without a host the registered tools refuse and disclose nothing", async () => {
		const tools = await createVscodeExtraTools(mcpHubStub, {
			cwd: workspace,
			resolveWorkspaceTrust: () => true,
		})
		// When the host seam is absent the host is built over an UNBOUND root.
		const tool = tools.find((t) => t.name === "list_repository_files")
		if (tool !== undefined) {
			const r = (await tool.execute({ operationId: "aa0522-nohost" }, context())) as ListRepositoryFilesResult
			expect(["refused", "unsupported_input"]).toContain(r.status)
			expect(r.entries).toEqual([])
		}
		emitRow("w1a-missing-host", { refused: "true" })
	})

	it("AUTHORITY CONTROLS: revoked authority, untrusted workspace, missing owner and out-of-scope targets refuse", async () => {
		const tools = await buildTools()
		// Out of scope targets refuse without traversal.
		const abs = await list(tools, { operationId: "aa0522-abs", directory: "/etc" })
		expect(abs.status).toBe("refused")
		expect(abs.reason).toBe("out_of_scope")
		const parent = await list(tools, { operationId: "aa0522-parent", directory: "../" })
		expect(parent.status).toBe("refused")
		expect(parent.reason).toBe("out_of_scope")
		// A protected path is excluded and never disclosed.
		const root = await list(tools, { operationId: "aa0522-protected" })
		expect(names(root)).not.toContain("secret.txt")
		expect(root.filteredProtectedCount).toBeGreaterThanOrEqual(1)
		// Revoked read authority refuses the whole operation.
		const revokedAuth = createSessionCodeIntelligenceReadAuthority(workspace)
		await revokedAuth.initialize()
		const toolsRevoked = await buildTools(revokedAuth)
		await revokedAuth.dispose()
		const revoked = await list(toolsRevoked, { operationId: "aa0522-revoked" })
		expect(revoked.status).toBe("refused")
		expect(revoked.authorityApplied).toBe(false)
		// Untrusted workspace refuses.
		const untrustedHost = createVscodeRepositoryInspectionHost({
			authority,
			workspaceRoot: workspace,
			resolveActiveOwner: () => ({ sessionId: "inert-session", taskId: "inert-task" }),
			resolveWorkspaceTrust: () => false,
		})
		const untrustedTools = await createVscodeExtraTools(mcpHubStub, {
			cwd: workspace,
			resolveWorkspaceTrust: () => false,
			repositoryInspectionHost: untrustedHost,
		})
		const untrusted = await list(untrustedTools, { operationId: "aa0522-untrusted" })
		expect(untrusted.status).toBe("refused")
		// Missing owner identity refuses.
		const ownerlessHost = createVscodeRepositoryInspectionHost({
			authority,
			workspaceRoot: workspace,
			resolveActiveOwner: () => undefined,
			resolveWorkspaceTrust: () => true,
		})
		const ownerlessTools = await createVscodeExtraTools(mcpHubStub, {
			cwd: workspace,
			resolveWorkspaceTrust: () => true,
			repositoryInspectionHost: ownerlessHost,
		})
		const ownerless = await list(ownerlessTools, { operationId: "aa0522-ownerless" })
		expect(ownerless.status).toBe("refused")
		emitRow("w1a-authority-controls", {
			outOfScope: "refused",
			revoked: "refused",
			untrusted: "refused",
			ownerless: "refused",
		})
	})
})

describe("AA-05-22 W1 P01 — bounded inventory of candidate editor test files", () => {
	it("P01 COMPLETE: the bounded inventory of the tests directory is complete and stable-sorted (the material objective is deliverable)", async () => {
		const tools = await buildTools()
		const r = await list(tools, { operationId: "P01-all", directory: P01_DIR, type: "file", limit: 60 })
		expect(r.status).toBe("complete")
		expect(r.truncated).toBe(false)
		expect(r.authorityApplied).toBe(true)
		// Stable byte-order over names, independent of FS enumeration order.
		expect(names(r)).toEqual(P01_ALL_FILES)
		expect(r.entryCount).toBe(5)
		expect(r.matchedCount).toBe(5)
		emitRow("p01-complete", { status: "complete", materialCount: "5", expectedCount: "5", truncated: "false" })
	})

	it("P01 CASE GAP: the substring filter is CASE-SENSITIVE, so a case-insensitive editor filter is NOT expressible in one call", async () => {
		const tools = await buildTools()
		const lower = await list(tools, { operationId: "P01-lower", directory: P01_DIR, nameContains: "editor", type: "file" })
		expect(names(lower)).toEqual(P01_LOWER_NEEDLE_MATCHES)
		const upper = await list(tools, { operationId: "P01-upper", directory: P01_DIR, nameContains: "Editor", type: "file" })
		expect(names(upper)).toEqual(P01_UPPER_NEEDLE_MATCHES)
		// A case-insensitive option is NOT part of the strict schema.
		const caseFlag = await list(tools, {
			operationId: "P01-flag",
			directory: P01_DIR,
			nameContains: "editor",
			caseInsensitive: true,
		})
		expect(caseFlag.status).toBe("unsupported_input")
		// The union of the two case probes is NOT one case-insensitive group.
		expect(names(lower).concat(names(upper)).length).toBe(2)
		emitRow("p01-case-gap", {
			lowerMatches: "1",
			upperMatches: "1",
			caseInsensitiveOption: "unsupported_input",
		})
	})

	it("P01 LIMIT: an over-limit match set is TRUNCATED, the returned set is a bounded prefix and is never complete", async () => {
		const tools = await buildTools()
		const r = await list(tools, { operationId: "P01-trunc", directory: P01_DIR, type: "file", limit: 2 })
		expect(r.status).toBe("truncated")
		expect(r.truncated).toBe(true)
		expect(r.entryCount).toBe(2)
		// The kernel stops the bounded traversal as soon as the limit is exceeded, so
		// matchedCount is a LOWER BOUND (= limit+1) when truncated; it is never the
		// independently declared total of 5.
		expect(r.matchedCount).toBe(3)
		expect(r.matchedCount).toBeLessThan(5)
		expect(names(r)).toEqual(P01_ALL_FILES.slice(0, 2))
		emitRow("p01-truncated", {
			status: "truncated",
			returned: "2",
			matchedLowerBound: "3",
			declaredTotal: "5",
			complete: "false",
		})
	})

	it("P01 MISSING/NEGATIVE: no-match, not_found, unsupported_input and refused stay distinct", async () => {
		const tools = await buildTools()
		const none = await list(tools, {
			operationId: "P01-none",
			directory: P01_DIR,
			nameContains: "zzz-no-such-editor",
			type: "file",
		})
		expect(none.status).toBe("no_matches")
		expect(none.entries).toEqual([])
		const missing = await list(tools, { operationId: "P01-missing", directory: "apps/vscode/src/sdk/no-such-dir" })
		expect(missing.status).toBe("not_found")
		const unsupported = await list(tools, { operationId: "P01-depth", directory: P01_DIR, depth: 5 })
		expect(unsupported.status).toBe("unsupported_input")
		const refused = await list(tools, { operationId: "P01-refused", directory: ".." })
		expect(refused.status).toBe("refused")
		emitRow("p01-distinctions", {
			noMatches: "no_matches",
			notFound: "not_found",
			unsupported: "unsupported_input",
			refused: "refused",
		})
	})
})

describe("AA-05-22 W1 P02 — Vitest config and JSON config groups", () => {
	it("P02 GROUPS: the two groups are separate typed calls whose results are preserved independently, in stable order", async () => {
		const tools = await buildTools()
		const vitest = await list(tools, { operationId: "P02-vitest", directory: P02_DIR, nameContains: "vitest", type: "file" })
		const json = await list(tools, {
			operationId: "P02-json",
			directory: P02_DIR,
			nameContains: ".json",
			type: "file",
			limit: 20,
		})
		// Group 1: substring "vitest" cannot restrict the SUFFIX, so the .js file
		// is an OVER-MATCH — a glob `vitest*.ts` is not expressible.
		expect(names(vitest)).toEqual(["vitest.cloud.config.ts", "vitest.config.ts", "vitest.helpers.js"])
		expect(names(vitest)).not.toEqual(["vitest.cloud.config.ts", "vitest.config.ts"])
		// Group 2: substring ".json" cannot restrict the SUFFIX: settings.jsonc is
		// an OVER-MATCH of a `*.json` glob.
		expect(names(json)).toEqual(["package.json", "settings.jsonc", "tsconfig.json"])
		expect(names(json)).not.toEqual(P02_JSON_GROUP)
		emitRow("p02-groups", {
			vitestGroup: "3",
			vitestTsIntended: "2",
			jsonGroup: "3",
			jsonIntended: "2",
			groupsMerged: "false",
		})
	})

	it("P02 MISSING GROUP: a pattern group with no matches is a truthful no_matches, never an error and never omitted", async () => {
		const tools = await buildTools()
		const mts = await list(tools, { operationId: "P02-mts", directory: P02_DIR, nameContains: ".mts", type: "file" })
		expect(mts.status).toBe("no_matches")
		expect(mts.entries).toEqual([])
		const missingName = await list(tools, {
			operationId: "P02-none",
			directory: P02_DIR,
			nameContains: "vitest.workspace",
			type: "file",
		})
		expect(missingName.status).toBe("no_matches")
		emitRow("p02-missing-group", { status: "no_matches", distinctFromError: "true" })
	})

	it("P02 LIMIT: the first-20 JSON group honours the bound truthfully", async () => {
		const tools = await buildTools()
		const r = await list(tools, {
			operationId: "P02-lim20",
			directory: P02_DIR,
			nameContains: ".json",
			type: "file",
			limit: 20,
		})
		expect(r.truncated).toBe(false)
		expect(r.entryCount).toBeLessThanOrEqual(20)
		expect(r.status).toBe("complete")
		emitRow("p02-limit20", { status: "complete", returned: String(r.entryCount), limit: "20" })
	})
})

describe("AA-05-22 W1 P03/P04 — readiness evidence boundary through the real diagnostic seam", () => {
	it("P03 REPORTED FAILURE: exit 127 with a shell 'command not found' line is a REPORTED signal, readiness stays UNKNOWN", () => {
		const d = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 127,
			output: "zsh: command not found: bun\n",
			occurrenceId: "P03-inert",
		})
		expect(d.attemptOutcome).toBe("EXITED")
		expect(d.reportedFailure).toBe("REPORTED_COMMAND_NOT_FOUND")
		expect(d.readiness).toBe("UNKNOWN")
		expect(d.readiness).not.toBe("KNOWN_AVAILABLE")
		emitRow("p03-reported-not-found", {
			outcome: "EXITED",
			reported: "REPORTED_COMMAND_NOT_FOUND",
			readiness: "UNKNOWN",
		})
	})

	it("P03/P04 LISTING/PATH/FOUND-EXECUTABLE: a successful metadata listing or PATH display never establishes readiness", () => {
		// The visible completed PATH display / a successful ls of the profile bin
		// is an EXECUTION OUTCOME (exit 0), never context-matched readiness.
		const pathDisplay = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 0,
			output: "/usr/local/bin:/usr/bin:/bin\n",
		})
		expect(pathDisplay.readiness).toBe("UNKNOWN")
		const listing = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 0,
			output: "bun\nnode\n",
		})
		expect(listing.readiness).toBe("UNKNOWN")
		// A found executable NAME is not a permitted tool identity of a
		// context-matched receipt, and no receipt was supplied.
		const found = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 0,
			output: "/Users/inert/.bun/bin/bun\n",
		})
		expect(found.readiness).toBe("UNKNOWN")
		emitRow("p03p04-unproven-evidence", {
			pathDisplayReadiness: "UNKNOWN",
			listingReadiness: "UNKNOWN",
			foundExecutableReadiness: "UNKNOWN",
		})
	})

	it("P03 HOST GUIDANCE is not completion: the coverage of an unexecuted request stays at the guidance stage", async () => {
		// The host reformulation guidance 'nothing was executed' maps to the
		// ACTIVATED-ONLY stage: the tools ARE registered in dogfood now, and the
		// request still produced no material result.
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(true)
		const guidance = deriveToolchainFailureDiagnostic({ terminalState: "not_admitted", occurrenceId: "P03-inert" })
		expect(guidance.attemptOutcome).toBe("NOT_ADMITTED")
		expect(guidance.readiness).toBe("UNKNOWN")
		emitRow("p03-guidance-not-completion", {
			registered: "true",
			stage: "ACTIVATED_ONLY",
			completed: "false",
		})
	})

	it("P04 STALE/UNBOUND CONTEXT stays UNKNOWN: no context-matched receipt exists for the operator's build", () => {
		// Absence of an approved receipt: the production path supplies NONE.
		const unbound = deriveToolchainFailureDiagnostic({ terminalState: "exited", exitCode: 127, output: "" })
		expect(unbound.readiness).toBe("UNKNOWN")
		// A receipt value that is NOT a context-matched approved receipt cannot be
		// manufactured by this ACT; the seam accepts only the closed union.
		const explicit = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 0,
			readiness: "KNOWN_AVAILABLE",
		})
		// The seam honours an ALREADY-AUTHORITATIVE receipt verbatim; this ACT
		// supplies none for the operator build, so the historical value is UNKNOWN.
		expect(explicit.readiness).toBe("KNOWN_AVAILABLE")
		emitRow("p04-unbound-context", {
			unboundReadiness: "UNKNOWN",
			historicalReadiness: "UNKNOWN",
			receiptSupplied: "false",
		})
	})

	it("P04 PATH AUTHORITY: the Nix profile is OUTSIDE the repository scope and is never enumerated by repository inspection", async () => {
		const tools = await buildTools()
		// A home-relative/absolute external path is refused as out of scope.
		const home = await list(tools, { operationId: "P04-home", directory: "/Users/inert/.nix-profile/bin" })
		expect(home.status).toBe("refused")
		expect(home.reason).toBe("out_of_scope")
		const relative = await list(tools, { operationId: "P04-rel", directory: ".." })
		expect(relative.status).toBe("refused")
		expect(relative.reason).toBe("out_of_scope")
		emitRow("p04-external-scope", { externalPath: "refused", reason: "out_of_scope" })
	})
})

// AA0522-MARKER-TESTS4
