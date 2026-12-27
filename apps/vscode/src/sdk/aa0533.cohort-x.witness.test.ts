/**
 * ACT-CLINEMM-AA-05-33-MPS02-CUSTODY-PREREQUISITE-AND-TEST-EXECUTION-FIVE-OCCURRENCE-CORPUS-01
 * W1/W3 — cohort X real-seam witness (X01..X05).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. NOT LIVE.
 *  - custody facts come from the REAL `inspect_git` tool through the REAL host adapter
 *    (`createVscodeRepositoryInspectionHost`) over an INERT temp repository;
 *  - readiness comes from the REAL context-bound consumer
 *    (`deriveContextBoundToolchainReadiness`) and the REAL host-owned trusted observation
 *    provider (`createHostToolchainReadinessObservationProvider`);
 *  - capability minting comes from the REAL
 *    `mintOperatorToolchainVerificationAuthorization` / `createToolchainVerificationProducer`
 *    against an EXPLICITLY disposable fixture executable under os.tmpdir();
 *  - the receiving boundary is the REAL registered `run_commands` tool over a REAL
 *    `CommandJobManager` whose documented DI seams are a fixture backend (prepare ATTEMPT
 *    counter) and a fixture supervisor (fixture START counter). No OS child is created.
 *
 * No operator workspace, home, PATH, credential or installed VSIX is touched. No captured
 * screenshot command is replayed.
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import * as os from "node:os"
import { tmpdir } from "node:os"
import * as path from "node:path"
import type {
	CommandCapability,
	CommandInvocation,
	SandboxBackend,
	SandboxPreparedInvocation,
	SupervisableShellProcess,
} from "@cline/core"
import { commandHostAuthorization, evaluateCommandPolicy } from "@cline/core"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import { CommandJobManager } from "./command-job-manager"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import { createHostExecutionEnvironmentProvider } from "./execution-context-binding"
import type { InspectGitResult } from "./repository-inspection"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
import { SdkInteractionCoordinator } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { createTaskProxy } from "./task-proxy"
import {
	deriveContextBoundToolchainReadiness,
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	type ToolchainExecutionContext,
} from "./toolchain-readiness-diagnostic"
import {
	createHostToolchainReadinessObservationProvider,
	isHostMintedToolchainObservation,
} from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	hasOperatorToolchainVerificationAuthorization,
	mintOperatorToolchainVerificationAuthorization,
	TOOLCHAIN_VERIFICATION_CATALOG,
} from "./toolchain-verification-producer"
import { createVscodeRunCommandsTool, resolveToolchainVerificationContext } from "./vscode-run-commands-tool"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const mcpHubStub = { getServers: () => [] as never[] } as never

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "aa0533-witness", iteration: 1, ...overrides } as AgentToolContext
}

/** Inert disposable repository for the CUSTODY witness (X01). */
let workspace: string
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>

const git = (args: string[]) =>
	execFileSync("git", ["-c", "commit.gpgsign=false", "-c", `core.hooksPath=${path.join(workspace, "no-hooks")}`, ...args], {
		cwd: workspace,
		encoding: "utf8",
	})

beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "aa0533-custody-")))
	for (const [rel, body] of Object.entries({
		"package.json": '{ "name": "aa0533-inert-fixture", "private": true }\n',
		".gitignore": "",
		"protected-secret.txt": "inert-secret-placeholder\n",
		".clineignore": "protected-secret.txt\n",
		"src/app.ts": "export const inert = true\n",
	})) {
		const abs = path.join(workspace, rel)
		fs.mkdirSync(path.dirname(abs), { recursive: true })
		fs.writeFileSync(abs, body, "utf8")
	}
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

function buildHost() {
	return createVscodeRepositoryInspectionHost({
		authority,
		workspaceRoot: workspace,
		resolveActiveOwner: () => ({ sessionId: "inert-session", taskId: "inert-task" }),
		resolveWorkspaceTrust: () => true,
	})
}

async function buildTools(): Promise<AgentTool[]> {
	return createVscodeExtraTools(mcpHubStub, {
		cwd: workspace,
		resolveWorkspaceTrust: () => true,
		repositoryInspectionHost: buildHost(),
	})
}

function findTool(tools: AgentTool[], name: string): AgentTool {
	const tool = tools.find((candidate) => candidate.name === name)
	expect(tool, `registered tool ${name}`).toBeDefined()
	return tool as AgentTool
}

const ENV = "vscodeTerminal"
const PKG = "pkg:inert-neutral"
const CONFIG = "cfg:rev-1"
const NOW = 1_800_000_000_000

function makeReadinessContext(overrides: Partial<ToolchainExecutionContext> = {}): ToolchainExecutionContext {
	return { environment: ENV, packageIdentity: PKG, configurationRevision: CONFIG, ...overrides }
}

describe("AA-05-33 X01 — authorized custody facts are not readiness", () => {
	it("X01_CUSTODY_FACTS: inspect_git returns exact identity and truthful bounded status/stash/worktree/marker facts", async () => {
		const tools = await buildTools()
		const r = (await findTool(tools, "inspect_git").execute({ operationId: "x01-custody" }, context())) as InspectGitResult
		expect(r.status).toBe("complete")
		expect(r.authorityApplied).toBe(true)
		expect(r.branch).toBe("main")
		expect(/^[0-9a-f]{40}$/u.test(String(r.headSha))).toBe(true)
		expect(/^[0-9a-f]{40}$/u.test(String(r.treeSha))).toBe(true)
		expect(r.dirty).toBe(false)
		expect(r.markers.mergeHead).toBe("absent")
		expect(r.markers.indexLock).toBe("absent")
		expect(r.stashCount).toBe(0)
		expect(r.worktreeCount).toBe(1)
		expect(r.isPrimaryWorktree).toBe(true)
	})

	it("X01_CUSTODY_NOT_READINESS: a clean Git result establishes no toolchain readiness (UNKNOWN without trusted observation)", async () => {
		const tools = await buildTools()
		const r = (await findTool(tools, "inspect_git").execute({ operationId: "x01-sep" }, context())) as InspectGitResult
		expect(r.dirty).toBe(false)
		const status = deriveContextBoundToolchainReadiness({
			tools: ["bun"],
			context: makeReadinessContext(),
			observations: [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		expect(entry.readiness).toBe("UNKNOWN")
		expect(entry.reason).toBe("NO_TRUSTED_OBSERVATION")
		expect(entry.nextStep.length).toBeGreaterThan(0)
	})
})

describe("AA-05-33 X02/X03 — candidate selection never mints a capability", () => {
	const MANUAL = () => commandHostAuthorization({ mode: "manual", workspaceRoots: [workspace], cwd: workspace })

	it("X02_EXTERNAL_PATHS_NOT_ADMITTED: external directory listing and raw PATH disclosure are never ALLOW", () => {
		for (const shape of ['ls -la ~/.bun/bin /opt/homebrew/bin/bun; echo "$PATH"', "ls -la ~/.bun/bin", 'echo "$PATH"']) {
			const r = evaluateCommandPolicy({ toolInput: { command: shape }, hostAuthorization: MANUAL() })
			expect(r.decision.kind).not.toBe("allow")
			// an unbound external access is an ASK (operator consent) — not a silent admission
			expect(r.decision.kind).toBe("ask")
			expect(r.decision.reason.length).toBeGreaterThan(0)
		}
	})

	it("X03_CANDIDATE_NEVER_MINTS: an unminted look-alike authorization is refused and records nothing", async () => {
		const fixtureDir = mkdtempSync(path.join(tmpdir(), "aa0533-fixture-"))
		try {
			// a disposable fixture executable whose name matches a catalog tool
			const file = path.join(fixtureDir, "bun")
			writeFileSync(file, "#!/bin/sh\necho 1.2.3\n", "utf8")
			chmodSync(file, 0o755)
			const provider = createHostToolchainReadinessObservationProvider({
				ownerId: "aa0533-owner",
				resolveConfigurationRevision: () => CONFIG,
			})
			const contextResolved = resolveToolchainVerificationContext(workspace)
			const executionEnvironment = createHostExecutionEnvironmentProvider({
				provenance: "configured",
				resolveConfiguredEnvironment: () => ({ PATH: fixtureDir }),
			})
			const producer = createToolchainVerificationProducer({
				provider,
				resolveWorkspaceTrust: () => true,
				resolveContext: () => contextResolved,
				resolveExecutionEnvironment: executionEnvironment,
			})
			// the operator SUGGESTION of a candidate path is not a minted capability
			const forged = {
				kind: "OPERATOR_TOOLCHAIN_VERIFICATION",
				tools: TOOLCHAIN_VERIFICATION_CATALOG.map((e) => e.tool),
				context: contextResolved,
				grantedAt: NOW,
			} as unknown as ReturnType<typeof mintOperatorToolchainVerificationAuthorization>
			expect(hasOperatorToolchainVerificationAuthorization(forged)).toBe(false)
			const refused = await producer.verify(forged)
			expect(refused.executed).toBe(false)
			expect(refused.results.every((entry) => entry.outcome === "VERIFICATION_REFUSED")).toBe(true)
			expect(provider.getObservations() ?? []).toHaveLength(0)

			// a REAL minted authorization reaches the real producer -> provider -> consumer boundary
			const authorization = mintOperatorToolchainVerificationAuthorization({
				tools: TOOLCHAIN_VERIFICATION_CATALOG.map((e) => e.tool),
				context: contextResolved,
			})
			expect(hasOperatorToolchainVerificationAuthorization(authorization)).toBe(true)
			const result = await producer.verify(authorization)
			expect(result.executed).toBe(true)
			const bun = result.results.find((entry) => entry.tool === "bun")
			expect(bun?.outcome).toBe("VERIFIED_AVAILABLE")
			const observations = provider.getObservations() ?? []
			expect(observations.length).toBeGreaterThan(0)
			for (const obs of observations) expect(isHostMintedToolchainObservation(obs)).toBe(true)
		} finally {
			rmSync(fixtureDir, { recursive: true, force: true })
		}
	})
	it("X03_CONTEXT_MISMATCH: a minted authorization for a DIFFERENT context is refused and records nothing", async () => {
		const fixtureDir = mkdtempSync(path.join(tmpdir(), "aa0533-fixture2-"))
		try {
			const file = path.join(fixtureDir, "bun")
			writeFileSync(file, "#!/bin/sh\necho 1.2.3\n", "utf8")
			chmodSync(file, 0o755)
			const provider = createHostToolchainReadinessObservationProvider({
				ownerId: "aa0533-owner",
				resolveConfigurationRevision: () => CONFIG,
			})
			const contextResolved = resolveToolchainVerificationContext(workspace)
			const producer = createToolchainVerificationProducer({
				provider,
				resolveWorkspaceTrust: () => true,
				resolveContext: () => contextResolved,
				resolveExecutionEnvironment: createHostExecutionEnvironmentProvider({
					provenance: "configured",
					resolveConfiguredEnvironment: () => ({ PATH: fixtureDir }),
				}),
			})
			const stale = mintOperatorToolchainVerificationAuthorization({
				tools: TOOLCHAIN_VERIFICATION_CATALOG.map((e) => e.tool),
				context: { ...contextResolved, environment: "backgroundExec" },
			})
			const result = await producer.verify(stale)
			expect(result.executed).toBe(false)
			expect(result.results[0]?.reason).toBe("context_changed")
			expect(provider.getObservations() ?? []).toHaveLength(0)
			// revocation: a disposed provider refuses and the consumer falls back to UNKNOWN
			provider.dispose()
			const status = deriveContextBoundToolchainReadiness({
				tools: ["bun"],
				context: makeReadinessContext(),
				observations: provider.getObservations() ?? [],
				now: NOW,
				maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
			})
			expect(status.entries[0].readiness).toBe("UNKNOWN")
		} finally {
			rmSync(fixtureDir, { recursive: true, force: true })
		}
	})
})

// ---------------------------------------------------------------------------
// X04/X05 — the REGISTERED receiving seam (run_commands over a real
// CommandJobManager with documented DI seams: fixture backend `prepare` and
// fixture `spawnFactory`). Counters are measured INSIDE the fixture boundary.
// ---------------------------------------------------------------------------

const SESSION = "session-aa0533"
const TASK = "task-aa0533"

interface ReceivingCounters {
	prepareCalls: number
	fixtureStarts: number
	prepareFailures: number
}

let supervisorPid = 900000

function fixtureSupervisor(payload: {
	stdoutText: string
	stderrText: string
	exitCode?: number
	selfExit?: boolean
}): SupervisableShellProcess {
	const pid = ++supervisorPid
	const pgid = ++supervisorPid
	let resolveExit: (v: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
		resolveExit = resolve
	})
	if (payload.selfExit === true) {
		setTimeout(() => resolveExit({ exitCode: payload.exitCode ?? 0, signal: null }), 5)
	}
	return Object.freeze({
		exit: exitPromise,
		pid,
		pgid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit({ exitCode: payload.exitCode ?? 0, signal: null })
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: payload.stdoutText, totalChars: payload.stdoutText.length, dropped: false }),
		stderrSnapshot: () => ({ text: payload.stderrText, totalChars: payload.stderrText.length, dropped: false }),
	}) as unknown as SupervisableShellProcess
}

function makeReceivingFixture(payload: { stdoutText: string; stderrText: string; exitCode?: number; selfExit?: boolean }) {
	const counters: ReceivingCounters = { prepareCalls: 0, fixtureStarts: 0, prepareFailures: 0 }
	const fixtureBackend: SandboxBackend = {
		id: "aa0533-witness-fixture-backend",
		async isAvailable() {
			return true
		},
		async prepare(prepInput: {
			capability: CommandCapability
			command: CommandInvocation
		}): Promise<SandboxPreparedInvocation> {
			counters.prepareCalls += 1
			return {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
				env: { ...prepInput.command.env },
				envSemantics: "complete",
				backendId: "aa0533-witness-fixture-backend",
				cleanup: async () => {},
			}
		},
	}
	const manager = new CommandJobManager({
		maxTerminalJobs: 4,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			counters.fixtureStarts += 1
			return fixtureSupervisor(payload)
		},
		sandboxBackendResolver: async () => fixtureBackend,
		experimentalSandboxWorkspaceRoots: [workspace],
		onCommandJobLifecycle: () => {},
	})
	const tool = createVscodeRunCommandsTool({
		cwd: workspace,
		getTerminalManager: () => {
			throw new Error("fixture terminal manager is never used in backgroundExec mode")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 30_000,
	})
	return { manager, counters, tool }
}

function makeApprovalHarness(sessionId: string) {
	const task = createTaskProxy(sessionId, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const postStateToWebview = vi.fn().mockResolvedValue(undefined)
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => sessionId,
		postStateToWebview,
		recordApprovedToolMessage: vi.fn(),
	})
	return { coordinator, task, postStateToWebview }
}

function requestApproval(h: ReturnType<typeof makeApprovalHarness>, command: string, toolCallId: string) {
	return h.coordinator.handleRequestToolApproval({
		agentId: "aa0533-agent",
		conversationId: "aa0533-conversation",
		iteration: 1,
		toolCallId,
		toolName: "run_commands",
		input: { command },
		policy: { autoApprove: false },
	})
}

async function executeRegisteredTool(
	tool: ReturnType<typeof createVscodeRunCommandsTool>,
	command: string,
	toolCallId: string,
): Promise<Array<{ result: string }>> {
	return (await tool.execute(
		{ commands: [command] },
		{
			agentId: "aa0533-agent",
			conversationId: "aa0533-conversation",
			iteration: 1,
			metadata: {
				__clineModelBehaviorTraceIdentity: { toolCallId },
				toolCallId,
			},
		},
	)) as Array<{ result: string }>
}

describe("AA-05-33 X04/X05 — refusal causes no dispatch; approval dispatches exactly once", () => {
	it("X04_REFUSAL_NO_DISPATCH: a denied pending request performs ZERO prepare attempts and ZERO fixture starts", async () => {
		const destination = path.join(workspace, "x04-output.bin")
		const command = `printf 'ABC\\n' > ${destination}`
		const MANUAL = commandHostAuthorization({ mode: "manual", workspaceRoots: [workspace], cwd: workspace })
		const policy = evaluateCommandPolicy({ toolInput: { command }, hostAuthorization: MANUAL })
		expect(policy.decision.kind).not.toBe("allow")
		const fixture = makeReceivingFixture({ stdoutText: "X04-OUT", stderrText: "" })
		const h = makeApprovalHarness("session-aa0533-x04")
		const before = { ...fixture.counters }
		const promise = requestApproval(h, command, "tool-call-x04")
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		expect(pendingId).toBeTruthy()
		const handled = h.coordinator.resolvePendingToolApproval(undefined, "noButtonClicked", undefined, undefined, pendingId)
		const outcome = await promise
		expect(handled).toBe(true)
		expect(outcome.approved).toBe(false)
		expect(fixture.counters.prepareCalls - before.prepareCalls).toBe(0)
		expect(fixture.counters.fixtureStarts - before.fixtureStarts).toBe(0)
		expect(existsSync(destination)).toBe(false)
		await fixture.manager.dispose()
	}, 30_000)

	it("X04_APPROVED_EXACTLY_ONCE + X05_SECOND_SUBMISSION_INDEPENDENT: matched approval dispatches once; a distinct second submission is a fresh unresolved request", async () => {
		const destination = path.join(workspace, "x04-approved.bin")
		const command = `printf 'ABC\\n' > ${destination}`
		const fixture = makeReceivingFixture({ stdoutText: "X04-OUT", stderrText: "" })
		const h = makeApprovalHarness("session-aa0533-x04b")
		const promise = requestApproval(h, command, "tool-call-x04b")
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		const beforeApproval = { ...fixture.counters }
		h.coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked", undefined, undefined, pendingId)
		const outcome = await promise
		expect(outcome.approved).toBe(true)
		// approval alone is not a dispatch
		expect(fixture.counters.prepareCalls - beforeApproval.prepareCalls).toBe(0)

		await executeRegisteredTool(fixture.tool, command, "tool-call-x04b")
		expect(fixture.counters.prepareCalls - beforeApproval.prepareCalls).toBe(1)
		expect(fixture.counters.fixtureStarts - beforeApproval.fixtureStarts).toBe(1)
		expect(existsSync(destination)).toBe(false)

		// a second, DISTINCT submission (different invocation identity) is governed independently
		const secondCommand = `printf 'XYZ\\n' > ${path.join(workspace, "x05-second.bin")}`
		const secondPromise = requestApproval(h, secondCommand, "tool-call-x05-second")
		await vi.waitFor(() => expect(h.postStateToWebview.mock.calls.length).toBeGreaterThanOrEqual(2))
		const secondPendingId = h.coordinator.capturePendingApprovalRequestId()
		expect(secondPendingId).toBeTruthy()
		expect(secondPendingId).not.toBe(pendingId)
		const countersAtSecondPending = { ...fixture.counters }
		// the earlier approval transferred NO dispatch to the second submission
		expect(countersAtSecondPending.prepareCalls - beforeApproval.prepareCalls).toBe(1)
		expect(countersAtSecondPending.fixtureStarts - beforeApproval.fixtureStarts).toBe(1)
		h.coordinator.resolvePendingToolApproval(undefined, "noButtonClicked", undefined, undefined, secondPendingId)
		const secondOutcome = await secondPromise
		expect(secondOutcome.approved).toBe(false)
		// a duplicate settlement of the first request cannot re-dispatch
		const duplicateHandled = h.coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			pendingId,
		)
		expect(duplicateHandled).toBe(false)
		expect(fixture.counters.prepareCalls - beforeApproval.prepareCalls).toBe(1)
		expect(fixture.counters.fixtureStarts - beforeApproval.fixtureStarts).toBe(1)
		await fixture.manager.dispose()
	}, 30_000)

	it("X04_NONZERO_PRODUCER_EXIT: a nonzero fixture exit is not masked by a successful bounded delivery", async () => {
		const destination = path.join(workspace, "x04-nonzero.bin")
		const command = `printf 'ABC\\n' > ${destination}`
		const fixture = makeReceivingFixture({
			stdoutText: "X04-NONZERO-OUT",
			stderrText: "X04-ERR",
			exitCode: 2,
			selfExit: true,
		})
		const h = makeApprovalHarness("session-aa0533-x04c")
		const promise = requestApproval(h, command, "tool-call-x04c")
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		h.coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked", undefined, undefined, pendingId)
		const outcome = await promise
		expect(outcome.approved).toBe(true)
		let payload = ""
		let threw = false
		try {
			const result = await executeRegisteredTool(fixture.tool, command, "tool-call-x04c")
			payload = JSON.stringify(result)
		} catch (error) {
			threw = true
			payload = JSON.stringify({
				message: String((error as Error).message),
				code: (error as { exitCode?: number }).exitCode,
			})
		}
		// the bounded delivery happened (stdout is a bounded prefix)
		expect(fixture.counters.fixtureStarts).toBe(1)
		// the bounded delivery happened (stdout is a bounded prefix, not the exact whole output)
		expect(fixture.counters.fixtureStarts).toBe(1)
		expect(payload.includes("X04-NONZERO-OUT")).toBe(true)
		// the producer's nonzero exit is NOT masked by the successful bounded delivery
		expect(payload.includes("Command exited with code 2")).toBe(true)
		// the producer's nonzero exit is NOT masked: the terminal job snapshot carries exit 2
		const jobId = /cmd_[a-z0-9]+/u.exec(payload)?.[0]
		expect(jobId).toBeTruthy()
		const status = await fixture.manager.status({ jobId: String(jobId), waitMs: 500 })
		expect(status.ok).toBe(true)
		const snapshot = (status as { snapshot?: { state?: string; exitCode?: number | null; stdout?: string } }).snapshot
		expect(snapshot?.state).not.toBe("running")
		expect(snapshot?.exitCode).toBe(2)
		expect(threw).toBe(false)
		await fixture.manager.dispose()
	}, 30_000)
})
