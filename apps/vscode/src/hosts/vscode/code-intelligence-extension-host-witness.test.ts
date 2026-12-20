/**
 * ACT-CLINEMM-LQA-01-C1 — deterministic real-provider extension-host witness.
 *
 * Scenario `LQA01-C1-SC01` v1: resolve the `definition` of ONE in-file reference
 * (`witnessTarget` on line 7, column 9) through the REAL production route:
 *
 *   createCodeIntelligenceTool (production tool contract)
 *     -> createVscodeCodeIntelligenceHost (production host adapter over the REAL
 *        `vscode` module: Uri/Position, document lifecycle, fixed command)
 *     -> dispatchCodeIntelligenceProviderCommand (editor-host boundary)
 *     -> `vscode.executeDefinitionProvider` (built-in TS/JS language provider)
 *
 * The production read authority is the REAL session read authority
 * (`createSessionCodeIntelligenceReadAuthority`, incumbent `.clineignore`
 * controller bound to the disposable fixture workspace) and workspace trust is
 * the REAL editor fact (`vscode.workspace.isTrusted`; the @vscode/test-electron
 * harness launches the host with `--disable-workspace-trust`).
 *
 * This file is MOCHA-owned (Extension Development Host only). It must never be
 * run under `bun test` or `vitest`: it requires the real editor host and the
 * built-in TypeScript/JavaScript provider.
 *
 * Evidence class: REAL_PROVIDER — only when this test actually executes in an
 * operator-authorized isolated Extension Development Host. The expected range is
 * frozen from the checked-in fixture below and is NOT derived from any provider
 * response.
 */
import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
import { expect } from "chai"
import { after, before, describe, it } from "mocha"
import * as vscode from "vscode"
import { createSessionCodeIntelligenceReadAuthority } from "@/sdk/code-intelligence-session-authority"
import { type CodeIntelligenceResult, createCodeIntelligenceTool } from "@/sdk/code-intelligence-tool"
import { createVscodeCodeIntelligenceHost } from "@/sdk/code-intelligence-vscode-host"

/** Frozen scenario identity. */
const SCENARIO_ID = "LQA01-C1-SC01"
const SCENARIO_VERSION = "v1"
/** Disposable owned fixture workspace file (workspace-relative path). */
const FIXTURE_FILENAME = "definition-witness.ts"
/** The single declared name this scenario resolves. */
const DECLARED_NAME = "witnessTarget"
/** Frozen fixture source (ASCII only; one declaration + one call reference). */
const FIXTURE_LINES = [
	"// LQA01-C1-SC01 v1 deterministic definition witness fixture (ASCII only).",
	"export function witnessTarget(value: number): number {",
	"\treturn value + 1",
	"}",
	"",
	"export function witnessCaller(): number {",
	"\treturn witnessTarget(41)",
	"}",
]
const FIXTURE_TEXT = `${FIXTURE_LINES.join("\n")}\n`
const FIXTURE_SHA256 = createHash("sha256").update(FIXTURE_TEXT, "utf8").digest("hex")

/** Frozen tool input: 1-based line, 1-based UTF-16 code-unit column. */
const REQUEST = {
	operation: "definition",
	path: FIXTURE_FILENAME,
	line: 7,
	column: 9,
} as const

/**
 * Frozen independent oracle: the declaration identifier span of `witnessTarget`
 * (1-based line / 1-based UTF-16 code-unit columns, end-exclusive).
 *
 * Basis: the built-in TypeScript provider answers `definitionAndBoundSpan` with
 * a FileSpan on the declared name (`createDefinitionInfoFromName`), and the
 * shipped provider (`typescript-language-features` `provideDefinition`) returns
 * it as `targetSelectionRange`, which the production normalizer reads first
 * (`readProviderLocation`: `targetSelectionRange ?? targetRange`).
 */
const EXPECTED_LOCATION = {
	path: FIXTURE_FILENAME,
	range: { startLine: 2, startColumn: 17, endLine: 2, endColumn: 30 },
} as const

const OBSERVATION_PREFIX = "[LQA01-C1-OBSERVATION]"
const OBSERVATION_SCHEMA = "lqa01c1.witness-observation.v1"

interface FileDigest {
	file: string
	bytes: number
	sha256: string
}

function sha256File(file: string): FileDigest | undefined {
	try {
		const buffer = fs.readFileSync(file)
		return { file, bytes: buffer.byteLength, sha256: createHash("sha256").update(buffer).digest("hex") }
	} catch {
		return undefined
	}
}

function resolveLoadedModule(specifier: string): (FileDigest & { specifier: string }) | undefined {
	try {
		const resolved = require.resolve(specifier)
		const digest = sha256File(resolved)
		return digest === undefined ? undefined : { specifier, ...digest }
	} catch {
		return undefined
	}
}

/** Independent oracle derivation from the CHECKED-IN fixture text (never the provider response). */
function deriveOracleFromFixture(): {
	requestLine: number
	requestColumn: number
	expectedStartLine: number
	expectedStartColumn: number
	expectedEndLine: number
	expectedEndColumn: number
} {
	const lines = FIXTURE_TEXT.split("\n")
	const declarationLine = FIXTURE_LINES[1]
	const referenceLine = FIXTURE_LINES[6]
	expect(lines[1], "fixture declaration line").to.equal(declarationLine)
	expect(lines[6], "fixture reference line").to.equal(referenceLine)
	return {
		requestLine: 7,
		requestColumn: referenceLine.indexOf(DECLARED_NAME) + 1,
		expectedStartLine: 2,
		expectedStartColumn: declarationLine.indexOf(DECLARED_NAME) + 1,
		expectedEndLine: 2,
		expectedEndColumn: declarationLine.indexOf(DECLARED_NAME) + 1 + DECLARED_NAME.length,
	}
}

function locationMatchesOracle(result: CodeIntelligenceResult): boolean {
	if (result.status !== "ok" || result.operation !== "definition") return false
	if (!Array.isArray(result.locations) || result.locations.length !== 1) return false
	const observed = result.locations[0]
	if (observed === undefined) return false
	return (
		observed.path === EXPECTED_LOCATION.path &&
		observed.range.startLine === EXPECTED_LOCATION.range.startLine &&
		observed.range.startColumn === EXPECTED_LOCATION.range.startColumn &&
		observed.range.endLine === EXPECTED_LOCATION.range.endLine &&
		observed.range.endColumn === EXPECTED_LOCATION.range.endColumn
	)
}

function observationFilePath(): string {
	const configured = process.env.LQA01C1_OBSERVATION_FILE
	if (typeof configured === "string" && configured.trim().length > 0) return configured
	return path.join(os.tmpdir(), "lqa01c1-observation.json")
}

function emitObservation(record: Record<string, unknown>): void {
	console.log(`${OBSERVATION_PREFIX} ${JSON.stringify(record)}`)
	try {
		const destination = observationFilePath()
		fs.mkdirSync(path.dirname(destination), { recursive: true })
		fs.writeFileSync(destination, `${JSON.stringify(record, null, 2)}\n`, "utf8")
		console.log(`${OBSERVATION_PREFIX} file=${destination}`)
	} catch (error) {
		console.log(`${OBSERVATION_PREFIX} file_write_error=${String(error)}`)
	}
}

describe("ACT-CLINEMM-LQA-01-C1 — real extension-host code_intelligence definition witness", () => {
	let workspaceRoot: string | undefined
	let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority> | undefined

	before(async function () {
		// The built-in provider may take a moment to warm an inferred project.
		this.timeout(60_000)
		expect(FIXTURE_SHA256, "frozen fixture digest").to.equal(
			"f0b9fffd283f1669f5f51c5eb807bd6152daf1704dc5ddf66247dd61a125c7dd",
		)
		const derived = deriveOracleFromFixture()
		expect(derived.requestLine).to.equal(REQUEST.line)
		expect(derived.requestColumn).to.equal(REQUEST.column)
		expect(derived.expectedStartLine).to.equal(EXPECTED_LOCATION.range.startLine)
		expect(derived.expectedStartColumn).to.equal(EXPECTED_LOCATION.range.startColumn)
		expect(derived.expectedEndLine).to.equal(EXPECTED_LOCATION.range.endLine)
		expect(derived.expectedEndColumn).to.equal(EXPECTED_LOCATION.range.endColumn)

		workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), "lqa01c1-witness-"))
		fs.writeFileSync(path.join(workspaceRoot, FIXTURE_FILENAME), FIXTURE_TEXT, "utf8")
		authority = createSessionCodeIntelligenceReadAuthority(workspaceRoot)
		await authority.initialize()
	})

	after(async () => {
		if (authority !== undefined) await authority.dispose()
		if (workspaceRoot !== undefined) fs.rmSync(workspaceRoot, { recursive: true, force: true })
	})

	it("resolves the fixed fixture declaration through tool -> host adapter -> editor-host boundary -> built-in TS/JS provider", async function () {
		this.timeout(60_000)
		const startedAt = new Date().toISOString()
		if (workspaceRoot === undefined || authority === undefined) throw new Error("witness workspace not prepared")
		const witnessWorkspaceRoot = workspaceRoot
		const witnessAuthority = authority
		const startedMs = Date.now()
		const tool = createCodeIntelligenceTool({
			host: createVscodeCodeIntelligenceHost({
				workspaceRoot: witnessWorkspaceRoot,
				resolveWorkspaceTrust: () => vscode.workspace.isTrusted,
				resolveReadAuthority: (absolutePath) => witnessAuthority.resolveReadAuthority(absolutePath),
				resolveAuthorityRevision: () => (witnessAuthority.isLive() ? witnessAuthority.identity : 0),
			}),
		})
		const context = { agentId: "lqa01c1-witness", iteration: 1 } as AgentToolContext
		const observed = (await tool.execute({ ...REQUEST }, context)) as CodeIntelligenceResult
		const finishedAt = new Date().toISOString()

		const typescriptExtension = vscode.extensions.getExtension("vscode.typescript-language-features")
		const clineExtension = vscode.extensions.getExtension("s1onique.clinemm")
		const loadedModules = [
			resolveLoadedModule("@/sdk/code-intelligence-tool"),
			resolveLoadedModule("@/sdk/code-intelligence-vscode-host"),
			resolveLoadedModule("@/sdk/code-intelligence-session-authority"),
			resolveLoadedModule("@/hosts/vscode/code-intelligence-editor-host"),
		].filter((entry): entry is FileDigest & { specifier: string } => entry !== undefined)

		const observation = {
			schema: OBSERVATION_SCHEMA,
			scenario: {
				id: SCENARIO_ID,
				version: SCENARIO_VERSION,
				fixtureFilename: FIXTURE_FILENAME,
				fixtureSha256: FIXTURE_SHA256,
				fixtureBytes: Buffer.byteLength(FIXTURE_TEXT, "utf8"),
			},
			request: { ...REQUEST },
			expected: {
				path: EXPECTED_LOCATION.path,
				range: { ...EXPECTED_LOCATION.range },
			},
			observed,
			oracleMatch: locationMatchesOracle(observed),
			environment: {
				editorVersion: vscode.version,
				appName: vscode.env.appName,
				appHost: vscode.env.appHost,
				platform: process.platform,
				arch: process.arch,
				workspaceTrusted: vscode.workspace.isTrusted,
				provider: typescriptExtension
					? {
							id: typescriptExtension.id,
							version: String(
								(typescriptExtension.packageJSON as { version?: unknown } | undefined)?.version ?? "unknown",
							),
							isActive: typescriptExtension.isActive,
						}
					: undefined,
				extensionUnderDevelopment: clineExtension
					? {
							id: clineExtension.id,
							extensionPath: clineExtension.extensionPath,
							isActive: clineExtension.isActive,
						}
					: undefined,
			},
			artifacts: {
				testModule: sha256File(__filename),
				loadedModules,
			},
			execution: {
				pid: process.pid,
				startedAt,
				finishedAt,
				durationMs: Date.now() - startedMs,
				runId: process.env.LQA01C1_RUN_ID ?? "UNSET",
			},
			subject: {
				head: process.env.LQA01C1_SUBJECT_HEAD ?? "UNSET",
				tree: process.env.LQA01C1_SUBJECT_TREE ?? "UNSET",
			},
		}

		emitObservation(observation as unknown as Record<string, unknown>)

		expect(observed.status, `observed result: ${JSON.stringify(observed)}`).to.equal("ok")
		expect(observed.operation).to.equal("definition")
		expect(observed.locations, `observed result: ${JSON.stringify(observed)}`).to.deep.equal([
			{ path: EXPECTED_LOCATION.path, range: { ...EXPECTED_LOCATION.range } },
		])
	})
})
