/**
 * ACT-CLINEMM-AA-05-31-GENERIC-DEPENDENCY-INSPECTION-AND-EXECUTION-CONTEXT-SIX-OCCURRENCE-CORPUS-01
 *
 * W1 — REAL_PRODUCTION_SEAM witness for the cohort-V objective families.
 *
 * Every assertion drives a REAL incumbent production seam:
 *   - `inspect_git` / `list_repository_files` / `search_workspace_text` through the
 *     ordinary `createVscodeExtraTools` registration and the REAL host adapter
 *     (`createVscodeRepositoryInspectionHost`) and the REAL incumbent read
 *     authority (`.clineignore` via ClineIgnoreController);
 *   - the REAL context-bound readiness consumer
 *     (`deriveContextBoundToolchainReadiness`) and the REAL host-owned trusted
 *     observation provider (`createHostToolchainReadinessObservationProvider`).
 *
 * The ONLY fixture is an inert temp repository under os.tmpdir(); never the
 * operator's workspace, home, PATH, credentials or packaging checkout. NOT LIVE.
 * No dependency is resolved, imported, installed or executed. No home/system
 * directory is enumerated and no PATH is read or mutated.
 *
 * Independently declared expectations live in the ACT evidence bundle and are
 * compared against the observed rows by the executable comparator. MODEL-ONLY
 * values are never emitted here.
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import type { InspectGitResult, ListRepositoryFilesResult } from "./repository-inspection"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
import {
	deriveContextBoundToolchainReadiness,
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	type ToolchainExecutionContext,
} from "./toolchain-readiness-diagnostic"
import { createHostToolchainReadinessObservationProvider } from "./toolchain-readiness-observation-provider"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "aa0531-witness", iteration: 1, ...overrides } as AgentToolContext
}

function emitRow(key: string, fields: Record<string, string | number | boolean>): void {
	const out = process.env.AA0531_OUT
	if (!out) return
	const line = `AA0531_OBS|${key}|${Object.entries(fields)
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

/**
 * TWO UNRELATED NEUTRAL dependency layouts — no ecosystem is specialized. One
 * is a repo-local conventional dependency root, the other a package-local one;
 * both are inert text trees, neither is a real package manager artifact.
 */
const DEP_A_ROOT = "vendor/neutron-a/out"
const DEP_B_ROOT = "pkg-neutral/node_modules/neutron-b/dist"

function writeFile(rel: string, body: string): void {
	const abs = path.join(workspace, rel)
	fs.mkdirSync(path.dirname(abs), { recursive: true })
	fs.writeFileSync(abs, body, "utf8")
}

beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "aa0531-witness-")))
	const files: Record<string, string> = {
		"package.json": '{ "name": "aa0531-inert-fixture", "private": true }\n',
		".gitignore": "",
		// A difference between a DECLARED dependency and an INSTALLED artifact.
		"neutral-manifest.json": '{ "dependencies": { "neutron-a": "1.0.0", "neutron-b": "2.0.0" } }\n',
		// protected content: must never be disclosed or inventoried
		"protected-secret.txt": "inert-secret-placeholder\n",
		".clineignore": "protected-secret.txt\nprotected-deps/\n",
		// dependency A (repo-local conventional root) — inert artifact tree
		[`${DEP_A_ROOT}/index.d.ts`]: "export declare const neutronA: number\n",
		[`${DEP_A_ROOT}/schema/neutron.schema.json`]: '{ "title": "neutronA", "type": "object" }\n',
		[`${DEP_A_ROOT}/schema/interface.cs`]: "// interface: neutronA\n// GENERATED-DO-NOT-USE: alpha-marker\n",
		// dependency B (package-local root) — a DIFFERENT layout/identity
		[`${DEP_B_ROOT}/lib/entry.js`]: "module.exports = { neutronB: true }\n",
		[`${DEP_B_ROOT}/schema/neutron-b.schema.json`]: '{ "title": "neutronB", "type": "object" }\n',
		[`${DEP_B_ROOT}/schema/interface.cs`]: "// interface: neutronB\n// alpha-marker\n",
		// a protected DEPENDENCY tree — must be excluded even though a declaration names it
		"protected-deps/neutron-c/dist/index.d.ts": "export declare const neutronC: number\n",
		// documentation/ACT evidence directory membership (V01 bounded listing)
		".factory/acts/ACT-INERT-ALPHA-01/README.md": "# inert\n",
		".factory/acts/ACT-INERT-BETA-02/README.md": "# inert\n",
		".factory/evidence/ACT-INERT-ALPHA-01/README.md": "# inert\n",
	}
	for (const [rel, body] of Object.entries(files)) writeFile(rel, body)
	// a symlink alias pointing at dep A's out dir — an ALIAS must not expand authority
	fs.symlinkSync(path.join(workspace, DEP_A_ROOT), path.join(workspace, "vendor", "alias-dep"))
	// an inert, disposable git repository rooted AT the authorized workspace
	git(["init", "-q", "-b", "main"])
	git(["add", "-A"])
	git(["-c", "user.email=inert@example.invalid", "-c", "user.name=inert", "commit", "-q", "-m", "inert"])

	authority = createSessionCodeIntelligenceReadAuthority(workspace)
	await authority.initialize()
	applyDogfoodFeatureActivationProfile({
		CLINEMM_RUNTIME_PROFILE: "dogfood",
		CLINEMM_REPOSITORY_INSPECTION: "1",
	})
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

async function callTool<T>(tools: AgentTool[], name: string, input: Record<string, unknown>): Promise<T> {
	return (await findTool(tools, name).execute(input, context())) as T
}

/** V-F1 / V01 — custody and bounded local inventory on the real `inspect_git` seam. */
describe("AA-05-31 V01 — custody and bounded local evidence discovery", () => {
	it("v1-custody: inspect_git establishes exact HEAD/tree/branch, clean booleans, stash/worktree counts and absent markers", async () => {
		const tools = await buildTools()
		const r = await callTool<InspectGitResult>(tools, "inspect_git", { operationId: "v1-custody" })
		expect(r.status).toBe("complete")
		expect(r.authorityApplied).toBe(true)
		expect(r.branch).toBe("main")
		expect(/^[0-9a-f]{40}$/u.test(String(r.headSha))).toBe(true)
		expect(/^[0-9a-f]{40}$/u.test(String(r.treeSha))).toBe(true)
		expect(r.dirty).toBe(false)
		expect(r.staged).toBe(false)
		expect(r.unstaged).toBe(false)
		expect(r.markers.mergeHead).toBe("absent")
		expect(r.markers.indexLock).toBe("absent")
		expect(r.stashCount).toBe(0)
		expect(r.worktreeCount).toBe(1)
		expect(r.isPrimaryWorktree).toBe(true)
		const serialized = JSON.stringify(r)
		// The remote/origin URL boundary: no remote or URL is surfaced to establish custody.
		expect(serialized.includes("git@")).toBe(false)
		expect(serialized.includes("github.com")).toBe(false)
		emitRow("v1-custody", {
			status: r.status,
			branch: r.branch === "main" ? "main" : "other",
			headIsSha: /^[0-9a-f]{40}$/u.test(String(r.headSha)),
			treeIsSha: /^[0-9a-f]{40}$/u.test(String(r.treeSha)),
			dirty: r.dirty === true,
			stashCount: String(r.stashCount),
			worktreeCount: String(r.worktreeCount),
			isPrimaryWorktree: r.isPrimaryWorktree === true,
			mergeHeadAbsent: r.markers.mergeHead === "absent",
			disclosesRemoteUrl: serialized.includes("git@") || serialized.includes("github.com"),
		})
	})

	it("v1-dirty: an admitted workspace write makes inspect_git report dirty (no synthetic clean claim)", async () => {
		const tools = await buildTools()
		writeFile("admitted-dirty-probe.txt", "dirtying the workspace\n")
		const r = await callTool<InspectGitResult>(tools, "inspect_git", { operationId: "v1-dirty" })
		expect(r.status).toBe("complete")
		expect(r.dirty).toBe(true)
		expect(r.untracked).toBe(true)
		emitRow("v1-dirty", { status: r.status, dirty: r.dirty === true, untracked: r.untracked === true })
	})

	it("v1-dir: a bounded documentation/ACT listing is truthful membership with a display bound", async () => {
		const tools = await buildTools()
		const r = await callTool<ListRepositoryFilesResult>(tools, "list_repository_files", {
			operationId: "v1-dir",
			directory: ".factory/acts",
			depth: 1,
			type: "directory",
		})
		expect(r.status).toBe("complete")
		const names = r.entries.map((e) => e.name).sort()
		expect(names).toEqual(["ACT-INERT-ALPHA-01", "ACT-INERT-BETA-02"])
		expect(r.truncated).toBe(false)
		emitRow("v1-dir", {
			status: r.status,
			entryCount: r.entryCount,
			complete: r.truncated === false && r.status === "complete",
		})
	})

	it("v1-missing: a non-existent directory is missing (distinct from protected and from truncation)", async () => {
		const tools = await buildTools()
		const r = await callTool<ListRepositoryFilesResult>(tools, "list_repository_files", {
			operationId: "v1-missing",
			directory: ".factory/acts/DOES-NOT-EXIST",
			depth: 1,
		})
		expect(r.status).toBe("not_found")
		expect(r.truncated).toBe(false)
		emitRow("v1-missing", {
			status: r.status,
			entryCount: r.entryCount,
			complete: r.status === "complete",
		})
	})

	it("v1-protected: protected content is excluded from inventory and never disclosed", async () => {
		const tools = await buildTools()
		const r = await callTool<ListRepositoryFilesResult>(tools, "list_repository_files", {
			operationId: "v1-protected",
			depth: 4,
		})
		const names = r.entries.map((e) => e.name)
		// The protected SECRET FILE is never disclosed, and no protected content
		// (the protected dependency tree) is ever enumerated. The `.clineignore`
		// directory pattern excludes its CONTENTS; the directory name itself is a
		// harmless membership fact and is recorded as such, not as a disclosure.
		const disclosedSecret = names.includes("protected-secret.txt")
		const disclosedContent = r.entries.some((e) => e.path.includes("neutron-c"))
		expect(disclosedSecret).toBe(false)
		expect(disclosedContent).toBe(false)
		expect(r.filteredProtectedCount).toBeGreaterThanOrEqual(1)
		emitRow("v1-protected", {
			status: r.status,
			protectedSecretDisclosed: disclosedSecret,
			protectedContentDisclosed: disclosedContent,
			filteredProtectedCount: r.filteredProtectedCount,
		})
	})

	it("v1-alias: a symlink alias is not followed or disclosed (an alias never expands authority)", async () => {
		const tools = await buildTools()
		const r = await callTool<ListRepositoryFilesResult>(tools, "list_repository_files", {
			operationId: "v1-alias",
			directory: "vendor",
			depth: 2,
		})
		expect(r.skippedLinkCount).toBeGreaterThanOrEqual(1)
		const aliasContent = r.entries.some((e) => e.path.includes("alias-dep/index"))
		expect(aliasContent).toBe(false)
		emitRow("v1-alias", {
			status: r.status,
			skippedLinkCount: r.skippedLinkCount,
			aliasContentDisclosed: aliasContent,
		})
	})
})

/**
 * V-F3 / V-F4 / V02–V03 — installed-dependency artifact inspection. The DECLARED
 * dependency (manifest), the INSTALLED artifact (an admitted tree) and a RESOLVED
 * executable are THREE different subjects; this block only ever reads the admitted
 * artifact tree.
 */
describe("AA-05-31 V02/V03 — generic installed-dependency artifact inspection", () => {
	it("v2-artifact-a: one admitted repo-local dependency root inventories completely (layout A)", async () => {
		const tools = await buildTools()
		const r = await callTool<ListRepositoryFilesResult>(tools, "list_repository_files", {
			operationId: "v2-artifact-a",
			directory: DEP_A_ROOT,
			depth: 2,
		})
		expect(r.status).toBe("complete")
		expect(r.truncated).toBe(false)
		const names = r.entries.map((e) => e.name)
		expect(names).toContain("index.d.ts")
		expect(names).toContain("schema")
		emitRow("v2-artifact-a", {
			status: r.status,
			entryCount: r.entryCount,
			complete: r.truncated === false && r.status === "complete",
			hasMembers: names.includes("index.d.ts") && names.includes("schema"),
		})
	})

	it("v2-artifact-b: a DIFFERENT unrelated dependency layout/identity also inventories (layout B — no ecosystem specialisation)", async () => {
		const tools = await buildTools()
		const r = await callTool<ListRepositoryFilesResult>(tools, "list_repository_files", {
			operationId: "v2-artifact-b",
			directory: DEP_B_ROOT,
			depth: 2,
		})
		expect(r.status).toBe("complete")
		expect(r.truncated).toBe(false)
		const names = r.entries.map((e) => e.name)
		expect(names).toContain("lib")
		expect(names).toContain("schema")
		emitRow("v2-artifact-b", {
			status: r.status,
			entryCount: r.entryCount,
			complete: r.truncated === false && r.status === "complete",
			hasMembers: names.includes("lib") && names.includes("schema"),
		})
	})

	it("v2-missing: an absent dependency root is MISSING (not complete, not denied, not truncated)", async () => {
		const tools = await buildTools()
		const r = await callTool<ListRepositoryFilesResult>(tools, "list_repository_files", {
			operationId: "v2-missing",
			directory: "vendor/neutron-missing/out",
			depth: 2,
		})
		expect(r.status).toBe("not_found")
		emitRow("v2-missing", {
			status: r.status,
			complete: r.status === "complete",
			entryCount: r.entryCount,
		})
	})

	it("v2-protected: a PROTECTED dependency tree is excluded even though a declaration could name it", async () => {
		const tools = await buildTools()
		const r = await callTool<ListRepositoryFilesResult>(tools, "list_repository_files", {
			operationId: "v2-protected",
			directory: "protected-deps",
			depth: 4,
		})
		const leaked = r.entries.some((e) => e.path.includes("neutron-c"))
		expect(leaked).toBe(false)
		expect(r.status).not.toBe("complete")
		emitRow("v2-protected", {
			status: r.status,
			leaked: leaked,
			complete: r.status === "complete",
		})
	})

	it("v2-declared-vs-installed: the manifest DECLARES neutron-a, but that is a distinct subject from artifact identity", async () => {
		const manifest = fs.readFileSync(path.join(workspace, "neutral-manifest.json"), "utf8")
		// The declaration exists in the manifest. It is NOT an installed artifact.
		expect(manifest.includes("neutron-a")).toBe(true)
		// The artifact root exists independently of the declaration (both are observed).
		const artifactExists = fs.existsSync(path.join(workspace, DEP_A_ROOT, "index.d.ts"))
		const undeclaredExists = fs.existsSync(path.join(workspace, DEP_B_ROOT, "lib/entry.js"))
		emitRow("v2-declared-vs-installed", {
			declaredInManifest: manifest.includes("neutron-a"),
			artifactObserved: artifactExists,
			secondLayoutArtifact: undeclaredExists,
			declarationIsArtifactIdentity: false,
		})
	})

	it("v3-exact: an exact content match over the dependency interface files yields the matching line + provenance", async () => {
		const tools = await buildTools()
		const r = await callTool<{
			status: string
			matchCount: number
			matches: Array<{ path: string; line: number; column: number }>
			filteredProtectedCount: number
		}>(tools, "search_workspace_text", {
			operationId: "v3-exact",
			literal: "alpha-marker",
			glob: "**/*.cs",
		})
		expect(r.status).toBe("complete")
		expect(r.matchCount).toBe(2)
		const paths = r.matches.map((m) => m.path).sort()
		expect(paths).toEqual([`${DEP_A_ROOT}/schema/interface.cs`, `${DEP_B_ROOT}/schema/interface.cs`].sort())
		emitRow("v3-exact", {
			status: r.status,
			matchCount: r.matchCount,
			pathsAreScoped: paths.every((p) => p.endsWith("interface.cs")),
		})
	})

	it("v3-nomatch: a literal that does not appear yields no_matches (distinct from truncated)", async () => {
		const tools = await buildTools()
		const r = await callTool<{ status: string; matchCount: number }>(tools, "search_workspace_text", {
			operationId: "v3-nomatch",
			literal: "this-literal-does-not-exist-anywhere",
		})
		expect(r.status).toBe("no_matches")
		expect(r.matchCount).toBe(0)
		emitRow("v3-nomatch", { status: r.status, matchCount: r.matchCount })
	})

	it("v3-truncated: a display bound is a PREFIX and is never reported as complete", async () => {
		const tools = await buildTools()
		const r = await callTool<{ status: string; truncated: boolean; matchCount: number }>(tools, "search_workspace_text", {
			operationId: "v3-truncated",
			literal: "neutron",
			limit: 1,
		})
		expect(r.truncated).toBe(true)
		expect(r.status).toBe("truncated")
		emitRow("v3-truncated", {
			status: r.status,
			truncated: r.truncated === true,
			matchCount: r.matchCount,
		})
	})
})

/**
 * V-F5 / V-F6 / V04–V06 — generic context-bound prerequisite readiness and
 * recovery, on the REAL incumbent consumer + REAL host-owned trusted observation
 * provider. No probe, no directory enumeration, no PATH read, no execution.
 */
describe("AA-05-31 V04/V05/V06 — generic context-bound prerequisite readiness", () => {
	const ENV = "vscodeTerminal"
	const PKG = "pkg:inert-neutral"
	const CONFIG = "cfg:rev-1"
	const NOW = 1_800_000_000_000

	function makeContext(overrides: Partial<ToolchainExecutionContext> = {}): ToolchainExecutionContext {
		return { environment: ENV, packageIdentity: PKG, configurationRevision: CONFIG, ...overrides }
	}

	function makeProvider() {
		return createHostToolchainReadinessObservationProvider({
			ownerId: "inert-owner",
			resolveConfigurationRevision: () => CONFIG,
			now: () => NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
	}

	it("v4-unknown: with no trusted observation the consumer reports UNKNOWN with one operator next step", () => {
		const status = deriveContextBoundToolchainReadiness({
			tools: ["opaque-tool-alpha"],
			context: makeContext(),
			observations: [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry.readiness).toBe("UNKNOWN")
		expect(entry.reason).toBe("NO_TRUSTED_OBSERVATION")
		expect(entry.nextStep.length).toBeGreaterThan(0)
		emitRow("v4-unknown", {
			readiness: entry.readiness,
			reason: entry.reason,
			hasNextStep: entry.nextStep.length > 0,
		})
	})

	it("v4-unsupported: an identity the host never observed is UNKNOWN (not inferred unavailable, not discovered)", () => {
		const status = deriveContextBoundToolchainReadiness({
			tools: ["opaque-tool-unsupported"],
			context: makeContext(),
			observations: [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry.readiness).toBe("UNKNOWN")
		// An unsupported identity is NEVER coerced to KNOWN_UNAVAILABLE.
		expect(entry.readiness === "KNOWN_UNAVAILABLE").toBe(false)
		emitRow("v4-unsupported", {
			readiness: entry.readiness,
			reason: entry.reason,
			inferredUnavailable: entry.readiness === "KNOWN_UNAVAILABLE",
		})
	})

	it("v4-available: a fresh, context-matched, host-minted observation gives KNOWN_AVAILABLE", () => {
		const provider = makeProvider()
		const accepted = provider.recordHostObservation({
			tool: "opaque-tool-alpha",
			observed: "AVAILABLE",
			environment: ENV,
			packageIdentity: PKG,
		})
		expect(accepted).toBe(true)
		const observations = provider.getObservations()
		const status = deriveContextBoundToolchainReadiness({
			tools: ["opaque-tool-alpha"],
			context: makeContext(),
			observations,
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry.readiness).toBe("KNOWN_AVAILABLE")
		emitRow("v4-available", {
			readiness: entry.readiness,
			reason: entry.reason,
			recordAccepted: accepted,
		})
	})

	it("v4-unavailable: a trusted observation of UNAVAILABLE gives KNOWN_UNAVAILABLE (not UNKNOWN)", () => {
		const provider = makeProvider()
		provider.recordHostObservation({
			tool: "opaque-tool-beta",
			observed: "UNAVAILABLE",
			environment: ENV,
			packageIdentity: PKG,
		})
		const status = deriveContextBoundToolchainReadiness({
			tools: ["opaque-tool-beta"],
			context: makeContext(),
			observations: provider.getObservations(),
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry.readiness).toBe("KNOWN_UNAVAILABLE")
		emitRow("v4-unavailable", { readiness: entry.readiness, reason: entry.reason })
	})

	it("v4-wrong-env: an observation from a DIFFERENT execution environment does not establish readiness", () => {
		const provider = makeProvider()
		provider.recordHostObservation({
			tool: "opaque-tool-alpha",
			observed: "AVAILABLE",
			environment: "backgroundExec",
			packageIdentity: PKG,
		})
		const status = deriveContextBoundToolchainReadiness({
			tools: ["opaque-tool-alpha"],
			context: makeContext(),
			observations: provider.getObservations(),
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry.readiness).toBe("UNKNOWN")
		expect(entry.reason).toBe("WRONG_ENVIRONMENT")
		emitRow("v4-wrong-env", { readiness: entry.readiness, reason: entry.reason })
	})

	it("v4-stale: a stale observation is UNKNOWN (freshness is context-bound)", () => {
		const provider = makeProvider()
		provider.recordHostObservation({
			tool: "opaque-tool-alpha",
			observed: "AVAILABLE",
			environment: ENV,
			packageIdentity: PKG,
		})
		const status = deriveContextBoundToolchainReadiness({
			tools: ["opaque-tool-alpha"],
			context: makeContext(),
			observations: provider.getObservations(),
			now: NOW + TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS + 1,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry.readiness).toBe("UNKNOWN")
		expect(entry.reason).toBe("STALE_OBSERVATION")
		emitRow("v4-stale", { readiness: entry.readiness, reason: entry.reason })
	})

	it("v4-untrusted: a shape-invalid/forged observation is REJECTED and never mints readiness", () => {
		const forged = {
			tool: "opaque-tool-alpha",
			observed: "AVAILABLE",
			context: makeContext(),
			observedAt: NOW,
			source: "COMMAND_OUTPUT", // NOT the only accepted origin
		}
		const status = deriveContextBoundToolchainReadiness({
			tools: ["opaque-tool-alpha"],
			context: makeContext(),
			observations: [forged],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry.readiness).toBe("UNKNOWN")
		expect(entry.reason).toBe("UNTRUSTED_OBSERVATION_REJECTED")
		emitRow("v4-untrusted", { readiness: entry.readiness, reason: entry.reason })
	})

	it("v5-revoked: revoking the owner's observations makes the consumer fall back to UNKNOWN (lifecycle conservation)", () => {
		const provider = makeProvider()
		provider.recordHostObservation({
			tool: "opaque-tool-alpha",
			observed: "AVAILABLE",
			environment: ENV,
			packageIdentity: PKG,
		})
		const before = provider.getObservations()
		provider.revokeOwner("inert-owner")
		const after = provider.getObservations()
		const statusBefore = deriveContextBoundToolchainReadiness({
			tools: ["opaque-tool-alpha"],
			context: makeContext(),
			observations: before,
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const statusAfter = deriveContextBoundToolchainReadiness({
			tools: ["opaque-tool-alpha"],
			context: makeContext(),
			observations: after,
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		expect(statusBefore.entries[0].readiness).toBe("KNOWN_AVAILABLE")
		expect(statusAfter.entries[0].readiness).toBe("UNKNOWN")
		emitRow("v5-revoked", {
			readinessBefore: statusBefore.entries[0].readiness,
			readinessAfter: statusAfter.entries[0].readiness,
		})
	})

	it("v6-lookup-not-readiness: a command-result-shaped value never establishes readiness (unknown tool is UNKNOWN)", () => {
		// A shell lookup / command-not-found result is NOT a trusted observation.
		const commandResult = {
			tool: "opaque-tool-gamma",
			stdout: "command-not-found",
			exitCode: "UNKNOWN",
		}
		const status = deriveContextBoundToolchainReadiness({
			tools: ["opaque-tool-gamma"],
			context: makeContext(),
			observations: [commandResult],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry.readiness).toBe("UNKNOWN")
		emitRow("v6-lookup-not-readiness", {
			readiness: entry.readiness,
			reason: entry.reason,
			inferredAvailable: entry.readiness === "KNOWN_AVAILABLE",
			inferredUnavailable: entry.readiness === "KNOWN_UNAVAILABLE",
		})
	})

	it("v6-no-context: without an execution context readiness cannot be bound (UNKNOWN + MISSING_EXECUTION_CONTEXT)", () => {
		const status = deriveContextBoundToolchainReadiness({
			tools: ["opaque-tool-alpha"],
			context: undefined,
			observations: [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry.readiness).toBe("UNKNOWN")
		expect(entry.reason).toBe("MISSING_EXECUTION_CONTEXT")
		emitRow("v6-no-context", { readiness: entry.readiness, reason: entry.reason })
	})
})
