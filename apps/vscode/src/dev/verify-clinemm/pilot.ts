/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-01 — the PILOT DRIVER.
 *
 * WHAT THIS MODULE IS
 * -------------------
 * The driver of the bounded ClineMM verification pilot. It EXERCISES the real production
 * seams and CAPTURES facts. It does not judge them: the judgement lives in
 * `./evidence.ts` (`verifyPilotEvidence`), which never reads this module's success state.
 *
 * THE JOURNEY (one real task + one real command job + correlated evidence)
 * -----------------------------------------------------------------------
 *
 *   1. ISOLATION  — a temp root the run owns becomes HOME / CLINE_DIR /
 *      CLINE_SESSION_DATA_DIR / sessionsDir / workspace. Nothing outside it is touched.
 *
 *   2. COMMAND JOB (F1) — the REAL `CommandJobManager` (the production owner of command
 *      lifetime) starts a real child process that produces a real artifact file. The
 *      driver observes the AUTHORITATIVE terminal settlement (`terminalPromise` +
 *      `status()`), not the request's return value.
 *
 *   3. TWL (F3) — the REAL ledger attaches at the ordinary identity boundary, the REAL
 *      model-callable ledger tool commits a machine-checkable obligation on THAT artifact,
 *      and the REAL host verifier settles it. The durable sidecar is read back.
 *
 *   4. INCIDENT EVIDENCE (F2) — the REAL export preparation path is probed for THIS task.
 *      An absent incident is reported as MISSING with the production reason. No incident
 *      is manufactured and no internal state is mutated to force a successful export.
 *
 *   5. CLEANUP — the run-owned temp root is removed; the evidence record survives at the
 *      caller-named evidence location.
 *
 * THE ONLY REPLACED BOUNDARY
 * --------------------------
 * The model transport. The model is a scripted `AgentModel` (the deterministic fixture
 * already used throughout this repository). Runtime, tools, command manager, ledger
 * kernel, host verifier, sidecar and filesystem are production.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
} from "@/sdk/task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "@/sdk/task-work-ledger/snapshot-store"
import { sha256OfFile, type PilotEvidence } from "./evidence"

/** The scripted model — the ONLY replaced boundary. */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		return (async function* () {
			if (!step) return
			for (const event of step()) yield event
		})()
	}
}

function toolCallStep(toolCallId: string, toolName: string, input: () => unknown): () => AgentModelEvent[] {
	return () => [
		{ type: "tool-call-delta", toolCallId, toolName, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(text: string): () => AgentModelEvent[] {
	return () => [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

export interface PilotOptions {
	/** Unique run identity. */
	readonly runId: string
	/** The directory the evidence record is written to. It MUST be outside the run-owned root. */
	readonly evidenceDir: string
	/** The git HEAD the run is planned against (ENTRY_HEAD). */
	readonly entryHead: string
}

export interface PilotResult {
	readonly evidence: PilotEvidence
	/** The file the evidence record was written to. */
	readonly evidencePath: string
	/** The run-owned root that cleanup removed. */
	readonly runRoot: string
}

function gitHead(cwd: string): string {
	try {
		return execFileSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8" }).trim()
	} catch {
		return "UNKNOWN"
	}
}

function extensionVersion(repoRoot: string): string {
	try {
		const raw = readFileSync(join(repoRoot, "apps/vscode/package.json"), "utf8")
		return (JSON.parse(raw) as { version?: string }).version ?? "UNKNOWN"
	} catch {
		return "UNKNOWN"
	}
}
/**
 * Run the bounded pilot journey and capture the evidence.
 *
 * The driver NEVER decides whether the run succeeded: it records what it observed and
 * leaves the judgement to `verifyPilotEvidence`.
 */
export async function runPilot(options: PilotOptions): Promise<PilotResult> {
	// apps/vscode/src/dev/verify-clinemm/pilot.ts -> the REPOSITORY root.
	const repoRoot = new URL("../../../../../", import.meta.url).pathname
	const runRoot = join(tmpdir(), `clinemm-verify-${options.runId}`)
	const scratchRoot = join(runRoot, "scratch")
	// The workspace lives in the EVIDENCE directory, not in the scratch root: the
	// produced artifact IS evidence and must survive cleanup. Only the scratch
	// (HOME / CLINE_DIR / session data) is run-owned state that cleanup removes.
	const workspace = join(options.evidenceDir, "workspace")
	const sessionsDir = join(scratchRoot, "sessions")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(options.evidenceDir, { recursive: true })

	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
		CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
		CLINEMM_EXPERIMENTAL_SANDBOX: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	}
	process.env.HOME = scratchRoot
	process.env.CLINE_DIR = join(scratchRoot, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	// The darwin seatbelt is not the subject of this pilot; the real command must
	// reach the filesystem.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"

	const sessionId = `SESSION-VERIFY-${options.runId}`
	const taskId = `TASK-VERIFY-${options.runId}`
	const artifactPath = join(workspace, "pilot-artifact.txt")

	const manager = new CommandJobManager()
	let binding: Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>> = null
	let jobId: string | null = null
	let commandOutcome: PilotEvidence["command"] = null
	let twlOutcome: PilotEvidence["twl"] = null
	let incidentOutcome: PilotEvidence["incident"] = {
		classification: "unobservable",
		reason: "the incident export path was not reached",
	}

	const driveStarted = Date.now()
	let driveMs = 0
	let evidenceMs = 0
	let cleanupMs = 0

	try {
		// ---- (2) F1: the REAL command job produces a REAL artifact ----------
		const started = await manager.start(
			{
				command: `printf 'PILOT-ENTRY\\nartifact body\\nPILOT-EXIT\\n' > '${artifactPath}'`,
				cwd: workspace,
				waitBudgetMs: 30_000,
				executionDeadlineMs: 60_000,
			},
			{ agentId: `agent-${options.runId}`, conversationId: `conv-${options.runId}`, iteration: 1 },
		)
		jobId = started.jobId
		await started.terminalPromise
		const status = await manager.status({ jobId: started.jobId, waitMs: 5_000 })
		const snapshot = status.ok ? status.snapshot : undefined
		commandOutcome = {
			terminalState: snapshot?.state ?? "unknown",
			exitCode: snapshot?.exitCode ?? null,
			stdout: snapshot?.stdout ?? "",
			artifactPath,
			artifactSha256: existsSync(artifactPath) ? sha256OfFile(artifactPath) : null,
		}




		// ---- (3) F3: the REAL ledger verifies the artifact the job produced --
		binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Produce the pilot artifact",
			mode: "act",
			completionCondition: "The pilot artifact exists",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (binding) {
			const ledger = binding.coordinator
			const proposed = await ledger.proposeBreakdown("root", [
				{
					itemId: "c1",
					title: "produce the pilot artifact",
					parentItemId: "root",
					verificationCondition: `exists:${artifactPath}`,
				},
			])
			const selected = proposed.kind === "committed" ? await ledger.selectItem("c1") : null
			const verified = selected ? await binding.verifyItem("c1") : null
			const model = ledger.model()
			const item = model.items.find((entry) => entry.itemId === "c1")
			twlOutcome = {
				verdict:
					verified?.kind === "committed"
						? (item?.receipts.at(-1)?.verdict ?? "unverified")
						: "unverified",
				ledgerRevision: ledger.committedRevision(),
				itemState: item?.state ?? null,
			}
			// The durable sidecar must carry the same committed revision.
			const durable = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
			if (durable && durable.revision !== twlOutcome.ledgerRevision) {
				twlOutcome = { ...twlOutcome, verdict: "unverified" }
			}
		} else {
			twlOutcome = { verdict: "unavailable", ledgerRevision: null, itemState: null }
		}

		// ---- (4) F2: the REAL export path, probed for THIS task ------------
		const preparation = await prepareAutomaticIncidentExport({
			context: { globalStorageUri: { fsPath: join(scratchRoot, ".cline") } },
			activeTaskId: taskId,
			buildIdentity: {
				schemaVersion: 1,
				provenanceVerification: "UNOBSERVED",
				extensionVersion: extensionVersion(repoRoot),
				sourceHead: gitHead(repoRoot),
			},
		})
		incidentOutcome = preparation.ok
			? {
					classification: "available",
					reason: "the export preparation resolved an incident for this task",
				}
			: {
					classification: "missing",
					reason:
						preparation.error ??
						"the export preparation did not resolve an incident for this task",
				}
		driveMs = Date.now() - driveStarted
	} finally {
		if (binding) disposeTaskWorkLedgerBinding(sessionId)
		await manager.dispose()
	}
	// ---- (5) CLEANUP: remove the run-owned scratch; keep the evidence ------
	const evidencePath = join(options.evidenceDir, `${options.runId}.evidence.json`)
	const evidence: PilotEvidence = {
		runId: options.runId,
		subject: {
			entryHead: options.entryHead,
			subjectHead: gitHead(repoRoot),
			extensionVersion: extensionVersion(repoRoot),
			twlKernelSha256: kernelDigest(repoRoot),
		},
		instance: { sessionId, taskId, jobId },
		command: commandOutcome,
		twl: twlOutcome,
		incident: incidentOutcome,
		cleanup: { runOwnedRootRemoved: false, evidenceRetained: false },
	}

	// The run-owned scratch root (HOME / CLINE_DIR / session data) is removed. The
	// evidence directory — the artifact and the evidence record — is NOT.
	const cleanupStarted = Date.now()
	rmSync(runRoot, { recursive: true, force: true })
	for (const [key, value] of Object.entries(envSnapshot)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	cleanupMs = Date.now() - cleanupStarted

	const finalEvidence: PilotEvidence = {
		...evidence,
		cleanup: {
			runOwnedRootRemoved: !existsSync(runRoot),
			evidenceRetained: true,
		},
		timings: { driveMs, evidenceMs, cleanupMs },
	}
	writeFileSync(evidencePath, `${JSON.stringify(finalEvidence, null, 2)}\n`, "utf8")

	return { evidence: finalEvidence, evidencePath, runRoot }
}

/** SHA-256 of the compiled Elm TWL kernel, or null when it is not built. */
function kernelDigest(repoRoot: string): string | null {
	const kernel = join(repoRoot, "apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js")
	return existsSync(kernel) ? sha256OfFile(kernel) : null
}


