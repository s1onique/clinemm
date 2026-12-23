/**
 * ACT-CLINEMM-AA-05-22-C1-BOUNDED-FILENAME-MATCHING-REPAIR-01
 *
 * W1 — REAL_PRODUCTION_SEAM witness that closes the two demonstrated
 * repository-inspection material-result gaps P01/P02 at the existing
 * model-callable `list_repository_files` seam:
 *
 *   - P01: an explicit ASCII case-insensitive literal `nameContains` filter
 *     (via `nameCaseInsensitive`), preserving the legacy case-sensitive
 *     substring behaviour when omitted.
 *   - P02: an exact, bounded whole-basename `namePattern` (literal prefix +
 *     single `*` wildcard + literal suffix) that does NOT over-match the way a
 *     substring filter does.
 *
 * Every assertion drives the REAL production composition:
 *   dogfood feature activation -> `createVscodeExtraTools` (registration) ->
 *   the REAL `list_repository_files` / `inspect_git` tools -> the REAL host
 *   adapter (`createVscodeRepositoryInspectionHost`) -> the REAL incumbent read
 *   authority (`.clineignore` via ClineIgnoreController).
 *
 * The ONLY fixture is an inert temp repository under os.tmpdir(); never the
 * operator's workspace, credentials, PATH, home directory or packaging
 * checkout. NO shell command is executed by this witness. NOT LIVE.
 *
 * When `AA0522C1_OUT` is set the observed rows are written for the independent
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
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "aa0522c1-witness", iteration: 1, ...overrides } as AgentToolContext
}

// ---------------------------------------------------------------------------
// Independently declared fixture facts — defined BEFORE any observation.
// ---------------------------------------------------------------------------
const P01_DIR = "apps/vscode/src/sdk/tests"
// Mixed-case editor candidates + unrelated names (byte-order over names).
const P01_CI_EXPECTED = [
	"EDITOR-three.fixture.test.ts",
	"EditorApp.fixture.test.ts",
	"EditorOne.fixture.test.ts",
	"editor-service.fixture.test.ts",
	"editorTwo.fixture.test.ts",
]
// Legacy CASE-SENSITIVE substring: a lower-case needle matches only lower-case.
const P01_LEGACY_LOWER = ["editor-service.fixture.test.ts", "editorTwo.fixture.test.ts"]
// Legacy CASE-SENSITIVE substring: a capitalised needle matches only capitalised.
const P01_LEGACY_UPPER = ["EditorApp.fixture.test.ts", "EditorOne.fixture.test.ts"]

const P02_DIR = "apps/vscode"
// Exact whole-basename pattern groups (not substrings).
const P02_VITEST_TS = ["vitest.cloud.config.ts", "vitest.config.ts"]
const P02_VITEST_MTS = ["vitest.e2e.config.mts"]
const P02_JSON = ["package.json", "tsconfig.json"]
// Legacy substring filter OVER-MATCHES: 6 names contain "vitest", 5 contain ".json".
const P02_LEGACY_VITEST = [
	"notvitest.config.ts",
	"vitest-long-suffix.config.tsx",
	"vitest.cloud.config.ts",
	"vitest.config.ts",
	"vitest.e2e.config.mts",
	"vitest.helpers.js",
]
const P02_LEGACY_JSON = ["archive.json.bak", "notes.jsonc", "package.json", "settings.jsonc", "tsconfig.json"]

function emitRow(key: string, fields: Record<string, string>): void {
	const out = process.env.AA0522C1_OUT
	if (!out) return
	const line = `AA0522C1_OBS|${key}|${Object.entries(fields)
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
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "aa0522c1-witness-")))
	const files: Record<string, string> = {
		"package.json": '{ "name": "aa0522c1-inert-fixture", "private": true }\n',
		".gitignore": "",
		"secret.txt": "inert-secret-placeholder\n",
		".clineignore": "secret.txt\n",
		// P01 fixture: mixed-case editor candidates + unrelated names.
		[`${P01_DIR}/AA.test.ts`]: "export const a = 1\n",
		[`${P01_DIR}/EDITOR-three.fixture.test.ts`]: "export const b = 2\n",
		[`${P01_DIR}/EditorApp.fixture.test.ts`]: "export const c = 3\n",
		[`${P01_DIR}/EditorOne.fixture.test.ts`]: "export const d = 4\n",
		[`${P01_DIR}/editor-service.fixture.test.ts`]: "export const e = 5\n",
		[`${P01_DIR}/editorTwo.fixture.test.ts`]: "export const f = 6\n",
		[`${P01_DIR}/repository.config.json`]: '{ "inert": true }\n',
		[`${P01_DIR}/vitest.config.ts`]: "export default {}\n",
		[`${P01_DIR}/nested/README.md`]: "# inert\n",
		// P02 fixture: valid Vitest .ts/.mts names with near misses + JSON group.
		[`${P02_DIR}/vitest.config.ts`]: "export default {}\n",
		[`${P02_DIR}/vitest.cloud.config.ts`]: "export default {}\n",
		[`${P02_DIR}/vitest.e2e.config.mts`]: "export default {}\n",
		[`${P02_DIR}/vitest.helpers.js`]: "module.exports = {}\n",
		[`${P02_DIR}/vitest-long-suffix.config.tsx`]: "// near miss: wrong suffix\n",
		[`${P02_DIR}/notvitest.config.ts`]: "// near miss: wrong prefix\n",
		[`${P02_DIR}/package.json`]: '{ "name": "inert" }\n',
		[`${P02_DIR}/tsconfig.json`]: '{\n  "compilerOptions": {}\n}\n',
		[`${P02_DIR}/settings.jsonc`]: "// inert jsonc\n{}\n",
		[`${P02_DIR}/notes.jsonc`]: "// inert jsonc\n{}\n",
		[`${P02_DIR}/archive.json.bak`]: "{}\n",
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

async function list(
	tools: AgentTool[],
	input: Record<string, unknown>,
	ctx: AgentToolContext = context(),
): Promise<ListRepositoryFilesResult> {
	const tool = findTool(tools, "list_repository_files")
	return (await tool.execute(input, ctx)) as ListRepositoryFilesResult
}

const names = (r: ListRepositoryFilesResult): string[] => r.entries.map((e) => e.name)

describe("AA-05-22-C1 P01 — case-insensitive literal name filter", () => {
	it("GREEN: nameCaseInsensitive returns the exact case-insensitive editor set in deterministic byte order", async () => {
		const tools = await buildTools()
		const r = await list(tools, {
			operationId: "P01-ci",
			directory: P01_DIR,
			nameContains: "editor",
			nameCaseInsensitive: true,
			type: "file",
			limit: 60,
		})
		expect(r.status).toBe("complete")
		expect(r.truncated).toBe(false)
		expect(r.authorityApplied).toBe(true)
		expect(names(r)).toEqual(P01_CI_EXPECTED)
		expect(r.entryCount).toBe(5)
		expect(r.matchedCount).toBe(5)
		emitRow("p01-ci-complete", {
			status: "complete",
			count: String(r.entryCount),
			order: names(r).join(","),
		})
	})

	it("LEGACY PRESERVED: omitting nameCaseInsensitive keeps case-sensitive substring behaviour", async () => {
		const tools = await buildTools()
		const lower = await list(tools, {
			operationId: "P01-lower",
			directory: P01_DIR,
			nameContains: "editor",
			type: "file",
		})
		expect(names(lower)).toEqual(P01_LEGACY_LOWER)
		const upper = await list(tools, {
			operationId: "P01-upper",
			directory: P01_DIR,
			nameContains: "Editor",
			type: "file",
		})
		expect(names(upper)).toEqual(P01_LEGACY_UPPER)
		emitRow("p01-legacy-cs", {
			lowerCount: String(names(lower).length),
			upperCount: String(names(upper).length),
			lowerOrder: names(lower).join(","),
			upperOrder: names(upper).join(","),
		})
	})

	it("TRUNCATION: nameCaseInsensitive honours a smaller limit with a truthful lower bound (never complete)", async () => {
		const tools = await buildTools()
		const r = await list(tools, {
			operationId: "P01-trunc",
			directory: P01_DIR,
			nameContains: "editor",
			nameCaseInsensitive: true,
			type: "file",
			limit: 2,
		})
		expect(r.status).toBe("truncated")
		expect(r.truncated).toBe(true)
		expect(r.entryCount).toBe(2)
		// The kernel stops at limit+1, so matchedCount is a LOWER BOUND (3 < 5).
		expect(r.matchedCount).toBe(3)
		expect(r.matchedCount).toBeLessThan(P01_CI_EXPECTED.length)
		expect(names(r)).toEqual(P01_CI_EXPECTED.slice(0, 2))
		emitRow("p01-truncated-ci", {
			status: "truncated",
			returned: String(r.entryCount),
			matchedLowerBound: String(r.matchedCount),
			declaredTotal: String(P01_CI_EXPECTED.length),
			complete: "false",
		})
	})
})

describe("AA-05-22-C1 P02 — exact bounded filename-pattern matching", () => {
	it("GREEN: namePattern selects the exact Vitest .ts/.mts and JSON groups without substring over-match", async () => {
		const tools = await buildTools()
		const ts = await list(tools, {
			operationId: "P02-ts",
			directory: P02_DIR,
			namePattern: "vitest*.ts",
			type: "file",
		})
		expect(names(ts)).toEqual(P02_VITEST_TS)
		expect(ts.status).toBe("complete")
		emitRow("p02-vitest-ts", { status: "complete", count: String(ts.entryCount), order: names(ts).join(",") })

		const mts = await list(tools, {
			operationId: "P02-mts",
			directory: P02_DIR,
			namePattern: "vitest*.mts",
			type: "file",
		})
		expect(names(mts)).toEqual(P02_VITEST_MTS)
		expect(mts.status).toBe("complete")
		emitRow("p02-vitest-mts", { status: "complete", count: String(mts.entryCount), order: names(mts).join(",") })

		const json = await list(tools, {
			operationId: "P02-json",
			directory: P02_DIR,
			namePattern: "*.json",
			type: "file",
			limit: 20,
		})
		expect(names(json)).toEqual(P02_JSON)
		expect(json.status).toBe("complete")
		expect(json.truncated).toBe(false)
		emitRow("p02-json", { status: "complete", count: String(json.entryCount), order: names(json).join(",") })

		// No substring over-match: near misses are excluded.
		expect(names(ts)).not.toContain("vitest.helpers.js")
		expect(names(ts)).not.toContain("vitest.e2e.config.mts")
		expect(names(ts)).not.toContain("notvitest.config.ts")
		expect(names(json)).not.toContain("settings.jsonc")
	})

	it("PREDECESSOR OVERMATCH: legacy substring filter still over-matches (the gap this repair closes)", async () => {
		const tools = await buildTools()
		const vitest = await list(tools, {
			operationId: "P02-legacy-vitest",
			directory: P02_DIR,
			nameContains: "vitest",
			type: "file",
		})
		expect(names(vitest)).toEqual(P02_LEGACY_VITEST)
		const json = await list(tools, {
			operationId: "P02-legacy-json",
			directory: P02_DIR,
			nameContains: ".json",
			type: "file",
		})
		expect(names(json)).toEqual(P02_LEGACY_JSON)
		emitRow("p02-legacy-overmatch", {
			vitestSubstring: String(names(vitest).length),
			jsonSubstring: String(names(json).length),
		})
	})

	it("ABSENT GROUP: a pattern group with no matches is a truthful no_matches, never an error", async () => {
		const tools = await buildTools()
		const absent = await list(tools, {
			operationId: "P02-absent",
			directory: P02_DIR,
			namePattern: "*.cjs",
			type: "file",
		})
		expect(absent.status).toBe("no_matches")
		expect(absent.entries).toEqual([])
		emitRow("p02-absent", { status: "no_matches", count: String(absent.entryCount) })
	})

	it("LIMIT 20: the JSON pattern group honours the bound truthfully", async () => {
		const tools = await buildTools()
		const r = await list(tools, {
			operationId: "P02-lim20",
			directory: P02_DIR,
			namePattern: "*.json",
			type: "file",
			limit: 20,
		})
		expect(r.status).toBe("complete")
		expect(r.truncated).toBe(false)
		expect(r.entryCount).toBe(P02_JSON.length)
		emitRow("p02-limit20", { status: "complete", returned: String(r.entryCount), limit: "20" })
	})
})

describe("AA-05-22-C1 controls — schema, bounds, distinctions, authority and activation", () => {
	it("SCHEMA: undefined pattern syntax, both modes, case+pattern and over-long inputs are unsupported_input", async () => {
		const tools = await buildTools()
		const twoWild = await list(tools, { operationId: "c-twowild", directory: P02_DIR, namePattern: "vitest*.*.ts" })
		expect(twoWild.status).toBe("unsupported_input")
		const question = await list(tools, { operationId: "c-question", directory: P02_DIR, namePattern: "vitest?.ts" })
		expect(question.status).toBe("unsupported_input")
		const bracket = await list(tools, { operationId: "c-bracket", directory: P02_DIR, namePattern: "[a-z]*.ts" })
		expect(bracket.status).toBe("unsupported_input")
		const tooLong = await list(tools, {
			operationId: "c-toolong",
			directory: P02_DIR,
			namePattern: "a".repeat(129),
		})
		expect(tooLong.status).toBe("unsupported_input")
		const bothModes = await list(tools, {
			operationId: "c-both",
			directory: P02_DIR,
			nameContains: "vitest",
			namePattern: "vitest*.ts",
		})
		expect(bothModes.status).toBe("unsupported_input")
		const ciPattern = await list(tools, {
			operationId: "c-cipat",
			directory: P02_DIR,
			namePattern: "vitest*.ts",
			nameCaseInsensitive: true,
		})
		expect(ciPattern.status).toBe("unsupported_input")
		emitRow("controls-pattern-syntax", {
			twoWildcards: twoWild.status,
			question: question.status,
			bracket: bracket.status,
			tooLong: tooLong.status,
			bothModes: bothModes.status,
			ciWithPattern: ciPattern.status,
		})
	})

	it("BOUNDS: out-of-range depth/limit are unsupported_input", async () => {
		const tools = await buildTools()
		const depth = await list(tools, { operationId: "c-depth", directory: P01_DIR, depth: 5 })
		expect(depth.status).toBe("unsupported_input")
		const limit = await list(tools, { operationId: "c-limit", directory: P01_DIR, limit: 501 })
		expect(limit.status).toBe("unsupported_input")
		emitRow("controls-limits", { depth5: depth.status, limit501: limit.status })
	})

	it("DISTINCTIONS: absent/no-match, missing directory, cancellation and refusal stay distinct", async () => {
		const tools = await buildTools()
		const missing = await list(tools, { operationId: "c-missing", directory: "apps/vscode/no-such-dir" })
		expect(missing.status).toBe("not_found")
		const aborted = new AbortController()
		aborted.abort()
		const cancelled = await list(
			tools,
			{ operationId: "c-cancel", directory: P01_DIR, namePattern: "*.ts" },
			context({ signal: aborted.signal }),
		)
		expect(cancelled.status).toBe("cancelled")
		const refused = await list(tools, { operationId: "c-refused", directory: ".." })
		expect(refused.status).toBe("refused")
		emitRow("controls-distinctions", {
			absent: "no_matches",
			missingDir: missing.status,
			cancelled: cancelled.status,
			refused: refused.status,
		})
	})

	it("PROTECTED: a protected/ignored entry is never disclosed, even by a matching pattern", async () => {
		const tools = await buildTools()
		const root = await list(tools, { operationId: "c-protected", namePattern: "*.txt", type: "file" })
		expect(names(root)).not.toContain("secret.txt")
		expect(root.filteredProtectedCount).toBeGreaterThanOrEqual(1)
		emitRow("controls-protected", {
			secretDisclosed: String(names(root).includes("secret.txt")),
			protectedCountAtLeast1: String(root.filteredProtectedCount >= 1),
		})
	})
})

describe("AA-05-22-C1 controls 2 — authority and activation", () => {
	it("AUTHORITY: revoked, untrusted, ownerless and out-of-scope requests refuse without disclosure", async () => {
		const tools = await buildTools()
		const abs = await list(tools, { operationId: "c-abs", directory: "/etc" })
		expect(abs.status).toBe("refused")
		expect(abs.reason).toBe("out_of_scope")

		const revokedAuth = createSessionCodeIntelligenceReadAuthority(workspace)
		await revokedAuth.initialize()
		const toolsRevoked = await buildTools(revokedAuth)
		await revokedAuth.dispose()
		const revoked = await list(toolsRevoked, { operationId: "c-revoked", namePattern: "*.json" })
		expect(revoked.status).toBe("refused")
		expect(revoked.authorityApplied).toBe(false)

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
		const untrusted = await list(untrustedTools, { operationId: "c-untrusted", namePattern: "*.json" })
		expect(untrusted.status).toBe("refused")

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
		const ownerless = await list(ownerlessTools, { operationId: "c-ownerless", namePattern: "*.json" })
		expect(ownerless.status).toBe("refused")

		emitRow("controls-authority", {
			revoked: revoked.status,
			untrusted: untrusted.status,
			ownerless: ownerless.status,
			outOfScope: abs.reason ?? "",
		})
	})

	it("DOGFOOD registration/disable: default-ON stays independent of read admission; both tools registered", async () => {
		expect(resolveRepositoryInspectionEnabled()).toBe(true)
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(true)
		expect(tools.some((t) => t.name === "inspect_git")).toBe(true)
		expect(tools.some((t) => t.name === "list_files")).toBe(false)
		emitRow("dogfood-registration", {
			registered: "true",
			inspectGitRegistered: "true",
			optInRequired: "false",
		})

		// Stable profile stays OFF.
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "stable" })
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
		const stableTools = await buildTools()
		expect(stableTools.some((t) => t.name === "list_repository_files")).toBe(false)
		emitRow("stable-absent", { registered: "false" })

		// Explicit disable wins in dogfood.
		const registry = getDogfoodFeatureDefinition("repository-inspection")
		expect(registry?.classification).toBe("DOGFOOD_DEFAULT_ON_QUALIFIED")
		expect(registry?.dogfoodDefault).toBe(true)
		expect(registry?.stableDefault).toBe(false)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_REPOSITORY_INSPECTION: "0" })
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
		const disabledTools = await buildTools()
		expect(disabledTools.some((t) => t.name === "list_repository_files")).toBe(false)
		emitRow("explicit-disable", {
			activated: "false",
			classification: "DOGFOOD_DEFAULT_ON_QUALIFIED",
		})
	})
})

// AA0522C1-MARKER-END
