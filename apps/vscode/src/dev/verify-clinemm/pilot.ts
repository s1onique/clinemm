/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-01-CORRECTION-01 (W1/W2) — the PILOT DRIVER.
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
 *   1. ISOLATION  — a SCRATCH root the run OWNS becomes HOME / CLINE_DIR /
 *      CLINE_SESSION_DATA_DIR / sessionsDir. The scratch root is allocated with an
 *      EXCLUSIVE unique-directory creation, so a pre-existing directory is never adopted
 *      and never deleted by this run.
 *
 *   2. EVIDENCE NAMESPACE — every invocation allocates its OWN namespace INSIDE the
 *      caller's declared evidence destination. The caller's destination is never written
 *      to directly, so a repeated logical run id can never overwrite an earlier record.
 *
 *   3. COMMAND JOB (F1) — the REAL `CommandJobManager` starts a real child process that
 *      produces a real artifact file. The path is passed to the shell through a SAFE
 *      quoting helper, so a path containing spaces or apostrophes is handled correctly.
 *
 *   4. TWL (F3) — the REAL ledger attaches at the ordinary identity boundary, the REAL
 *      host verifier settles the obligation, and the DURABLE sidecar is copied into the
 *      evidence namespace (it is deleted with the scratch root otherwise) so the durable
 *      committed state can be evaluated independently after the run.
 *
 *   5. INCIDENT EVIDENCE (F2) — the REAL export preparation path is probed for THIS task.
 *      The outcome is classified with the PRODUCTION export classification authority; an
 *      unsuccessful preparation is never silently reported as "missing".
 *
 *   6. CLEANUP — every cleanup obligation is attempted INDEPENDENTLY, so one failed
 *      disposal cannot cancel the others. The environment is restored on success AND on
 *      failure. Cleanup results are OBSERVED (re-read from the filesystem), never assumed.
 *      Failed-run evidence survives cleanup.
 *
 * THE ONLY REPLACED BOUNDARY
 * --------------------------
 * The model transport — and in this bounded pilot the model transport is not driven at
 * all: the command manager is driven directly. No scripted model is instantiated, and no
 * model-driven application lifecycle is exercised. That boundary is NOT_EXECUTED.
 */

import { randomUUID } from "node:crypto"
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { isAbsolute, join, relative, resolve } from "node:path"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
} from "@/sdk/task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "@/sdk/task-work-ledger/snapshot-store"
import { sha256OfFile, type PilotEvidence, type PilotIncidentClassification } from "./evidence"
import {
	PILOT_TWL_ITEM_ID,
	extensionVersion,
	repositoryHead,
	sdkBuildIdentity,
	twlKernelDigest,
} from "./identity"

/** The markers the produced artifact must contain. */
const ARTIFACT_MARKERS = ["PILOT-ENTRY", "PILOT-EXIT"] as const

export interface PilotOptions {
	/** A human-readable logical run id. It is NOT a resource ownership token. */
	readonly runId: string
	/**
	 * The CALLER-ALLOCATED identity of THIS invocation.
	 *
	 * Two invocations of the same logical run share the run id, the task id and the session
	 * id; only a per-invocation token distinguishes their evidence (A1). When it is omitted,
	 * the driver allocates one, and the caller cannot establish expectations for it before
	 * the drive — so a caller that wants independently established expectations MUST
	 * allocate it.
	 */
	readonly invocationId?: string
	/**
	 * The CALLER-ALLOCATED evidence namespace this invocation writes into.
	 *
	 * When supplied it must already exist and it must live inside `evidenceDir`; the run
	 * then writes ONLY inside it. When omitted the driver allocates an exclusive unique
	 * directory inside `evidenceDir` (the predecessor behaviour).
	 */
	readonly evidenceNamespace?: string
	/**
	 * The session identity the CALLER allocates. The caller owns it, so the verifier's
	 * expectations can be established independently of the captured record (W1).
	 */
	readonly sessionId: string
	/** The task identity the CALLER allocates. */
	readonly taskId: string
	/** The caller's declared evidence destination. The run writes INSIDE its own namespace. */
	readonly evidenceDir: string
	/** The git HEAD the run is planned against (ENTRY_HEAD). */
	readonly entryHead: string
}

/**
 * The failure a failed run raises.
 *
 * It carries the run-owned paths so the caller (and the cleanup witnesses) can INSPECT the
 * actual filesystem state after the failure instead of trusting a reported boolean.
 */
export class PilotRunFailure extends Error {
	constructor(
		message: string,
		readonly runRoot: string,
		readonly evidenceNamespace: string,
		readonly evidencePath: string,
		override readonly cause: Error,
	) {
		super(message)
		this.name = "PilotRunFailure"
	}
}

export interface PilotResult {
	readonly evidence: PilotEvidence
	/** The file the evidence record was written to. */
	readonly evidencePath: string
	/** The run-owned scratch root that cleanup removed. */
	readonly runRoot: string
	/** The evidence namespace this invocation owns. */
	readonly evidenceNamespace: string
}

/**
 * Quote a path for a POSIX shell SINGLE-quoted context.
 *
 * A single quote cannot appear inside a single-quoted string, so it is closed, escaped and
 * reopened. The predecessor interpolated the raw path between quotes, which made a path
 * containing an apostrophe terminate the quote early (R3.4).
 */
export function shellQuote(value: string): string {
	return `'${value.replaceAll("'", `'\\''`)}'`
}

/** The environment variables this run modifies, and the values it restores afterwards. */
const MANAGED_ENV_KEYS = [
	"HOME",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_EXPERIMENTAL_SANDBOX",
] as const

type EnvSnapshot = Record<string, string | undefined>

function snapshotEnv(): EnvSnapshot {
	const snapshot: EnvSnapshot = {}
	for (const key of MANAGED_ENV_KEYS) {
		snapshot[key] = process.env[key]
	}
	return snapshot
}

/**
 * Restore every managed environment variable to the snapshotted value.
 *
 * Returns the keys that could NOT be restored, so the caller can report an OBSERVED
 * restoration result instead of an optimistic one.
 */
function restoreEnv(snapshot: EnvSnapshot): string[] {
	const failures: string[] = []
	for (const key of MANAGED_ENV_KEYS) {
		const original = snapshot[key]
		try {
			if (original === undefined) delete process.env[key]
			else process.env[key] = original
		} catch (error) {
			failures.push(`${key}: ${error instanceof Error ? error.message : String(error)}`)
		}
	}
	return failures
}

/**
 * Run the bounded pilot journey and capture the evidence.
 *
 * The driver NEVER decides whether the run succeeded: it records what it observed and
 * leaves the judgement to `verifyPilotEvidence`.
 */
export async function runPilot(options: PilotOptions): Promise<PilotResult> {
	const repoRoot = new URL("../../../../../", import.meta.url).pathname

	// --- (1) ISOLATION: an EXCLUSIVE, uniquely created scratch root ---------
	// `mkdtempSync` creates the directory atomically and fails if it exists, so a
	// pre-existing directory for the same logical run id is never adopted — and never
	// removed by this run (W2).
	const runRoot = mkdtempSync(join(tmpdir(), "clinemm-verify-"))
	const scratchRoot = join(runRoot, "scratch")
	const sessionsDir = join(scratchRoot, "sessions")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(scratchRoot, { recursive: true })

	// --- (2) EVIDENCE NAMESPACE: this invocation's OWN namespace -----------
	mkdirSync(options.evidenceDir, { recursive: true })
	// When the CALLER allocated the namespace, the run uses EXACTLY that directory, so the
	// caller can establish the containment boundary independently of this run (A1/A2).
	// Otherwise the driver allocates an exclusive unique directory inside the destination
	// (the predecessor behaviour).
	let evidenceNamespace: string
	if (options.evidenceNamespace) {
		const declared = resolve(options.evidenceNamespace)
		const destination = resolve(options.evidenceDir)
		const rel = relative(destination, declared)
		if (rel.startsWith("..") || isAbsolute(rel)) {
			throw new Error(`the declared evidence namespace ${declared} is outside the evidence destination ${destination}`)
		}
		if (!existsSync(declared) || !statSync(declared).isDirectory()) {
			throw new Error(`the declared evidence namespace ${declared} does not exist`)
		}
		evidenceNamespace = declared
	} else {
		evidenceNamespace = mkdtempSync(join(options.evidenceDir, "run-"))
	}
	const invocationId = options.invocationId ?? randomUUID()
	const workspace = join(evidenceNamespace, "workspace")
	mkdirSync(workspace, { recursive: true })

	const envSnapshot = snapshotEnv()
	process.env.HOME = scratchRoot
	process.env.CLINE_DIR = join(scratchRoot, ".cline")
	// The session data directory is redirected too: without this, the session store would
	// resolve the operator's default `~/.cline/sessions` (W2, documented session isolation).
	process.env.CLINE_SESSION_DATA_DIR = sessionsDir
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"

	const sessionId = options.sessionId
	const taskId = options.taskId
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
	/** Cleanup obligations that could not be completed. */
	const cleanupErrors: string[] = []
	/** The failure that ended the drive, if any. */
	let driveFailure: Error | null = null

	try {
		// ---- (3) F1: the REAL command job produces a REAL artifact ----------
		//
		// The macOS Seatbelt sandbox is DEFAULT-ON for real command execution, and it
		// remaps the workspace into a synthesized temp directory — so the artifact would
		// never appear at the path the run declares, and the TWL obligation on that path
		// could never be satisfied.
		//
		// The relaxation is CONFINED to this isolated verification execution context: the
		// opt-out is applied ONLY for the command-job window and is restored immediately
		// afterwards, so it never outlives the run and never relaxes the operator's
		// environment.
		const sandboxBefore = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		try {
			process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
			const started = await manager.start(
				{
					// The path is quoted for the shell, so spaces and apostrophes are safe.
					command: `printf 'PILOT-ENTRY\\nartifact body\\nPILOT-EXIT\\n' > ${shellQuote(artifactPath)}`,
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
		} finally {
			if (sandboxBefore === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
			else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = sandboxBefore
		}

		// ---- (4) F3: the REAL ledger verifies the artifact the job produced --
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
					itemId: PILOT_TWL_ITEM_ID,
					title: "produce the pilot artifact",
					parentItemId: "root",
					verificationCondition: `exists:${artifactPath}`,
				},
			])
			const selected = proposed.kind === "committed" ? await ledger.selectItem(PILOT_TWL_ITEM_ID) : null
			const verified = selected ? await binding.verifyItem(PILOT_TWL_ITEM_ID) : null
			const model = ledger.model()
			const item = model.items.find((entry) => entry.itemId === PILOT_TWL_ITEM_ID)
			const ledgerRevision = ledger.committedRevision()

			// The DURABLE committed state, preserved INTO the evidence namespace: the
			// sidecar itself is deleted with the scratch root, so it is copied out.
			const durableSnapshotPath = join(evidenceNamespace, "twl-durable-snapshot.json")
			const durableSource = join(sessionsDir, `${sessionId}.work-ledger.json`)
			let durableAvailable = false
			let durableRevision: number | null = null
			let durableItemState: string | null = null
			let durableSnapshotSha256: string | null = null
			if (existsSync(durableSource)) {
				try {
					copyFileSync(durableSource, durableSnapshotPath)
					durableAvailable = true
					durableSnapshotSha256 = sha256OfFile(durableSnapshotPath)
					const durable = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
					durableRevision = durable?.revision ?? null
					durableItemState =
						durable?.items.find((entry) => entry.itemId === PILOT_TWL_ITEM_ID)?.state ?? null
				} catch (error) {
					cleanupErrors.push(
						`durable snapshot preservation: ${error instanceof Error ? error.message : String(error)}`,
					)
				}
			}

			twlOutcome = {
				verdict:
					verified?.kind === "committed"
						? (item?.receipts.at(-1)?.verdict ?? "unverified")
						: "unverified",
				itemId: PILOT_TWL_ITEM_ID,
				ledgerRevision,
				itemState: item?.state ?? null,
				durable: {
					available: durableAvailable,
					revision: durableRevision,
					itemState: durableItemState,
					snapshotPath: durableAvailable ? durableSnapshotPath : null,
					snapshotSha256: durableSnapshotSha256,
				},
			}
		} else {
			twlOutcome = {
				verdict: "unavailable",
				itemId: PILOT_TWL_ITEM_ID,
				ledgerRevision: null,
				itemState: null,
				durable: {
					available: false,
					revision: null,
					itemState: null,
					snapshotPath: null,
					snapshotSha256: null,
				},
			}
		}

		// ---- (5) F2: the REAL export path, probed for THIS task ------------
		const preparation = await prepareAutomaticIncidentExport({
			context: { globalStorageUri: { fsPath: join(scratchRoot, ".cline") } },
			activeTaskId: taskId,
			buildIdentity: {
				schemaVersion: 1,
				provenanceVerification: "UNOBSERVED",
				extensionVersion: extensionVersion(repoRoot),
				sourceHead: repositoryHead(repoRoot),
			},
		})
		incidentOutcome = preparation.ok
			? {
					classification: "available",
					reason: "the export preparation resolved an incident for this task",
				}
			: {
					classification: classifyPreparationFailure(preparation.error),
					reason: preparation.error ?? "the export preparation did not resolve an incident for this task",
				}
		driveMs = Date.now() - driveStarted
	} catch (error) {
		// The drive failed. The failure is RECORDED, and the run still cleans up and still
		// leaves its evidence behind (W2).
		driveFailure = error instanceof Error ? error : new Error(String(error))
	} finally {
		// --- (6) CLEANUP: independent obligations, each attempted -------------
		// The binding disposal and the manager disposal are INDEPENDENT obligations: a
		// failure in one must not cancel the other (R2.2).
		if (binding) {
			try {
				disposeTaskWorkLedgerBinding(sessionId)
			} catch (error) {
				cleanupErrors.push(
					`binding disposal: ${error instanceof Error ? error.message : String(error)}`,
				)
			}
		}
		try {
			await manager.dispose()
		} catch (error) {
			cleanupErrors.push(`command manager disposal: ${error instanceof Error ? error.message : String(error)}`)
		}
	}

	// --- ENVIRONMENT RESTORATION (success AND failure) ---------------------
	const restoreFailures = restoreEnv(envSnapshot)

	// --- EVIDENCE RECORD ----------------------------------------------------
	const evidencePath = join(
		evidenceNamespace,
		`${sanitizeFileName(options.runId)}.${sanitizeFileName(invocationId)}.evidence.json`,
	)
	const evidence: PilotEvidence = {
		runId: options.runId,
		invocationId,
		evidenceNamespace,
		subject: {
			entryHead: options.entryHead,
			sourceHead: repositoryHead(repoRoot),
			build: {
				extensionVersion: extensionVersion(repoRoot),
				twlKernelSha256: twlKernelDigest(),
				sdkBuildSha256: sdkBuildIdentity(repoRoot).digest,
				missingSdkBuildEntries: sdkBuildIdentity(repoRoot).missingEntries,
			},
		},
		instance: { sessionId, taskId, jobId },
		command: commandOutcome,
		twl: twlOutcome,
		incident: incidentOutcome,
		cleanup: {
			runOwnedRootRemoved: false,
			evidenceRetained: false,
			environmentRestored: restoreFailures.length === 0,
			cleanupErrors: [...cleanupErrors, ...restoreFailures],
		},
	}

	// --- SCRATCH REMOVAL: only the root THIS run created --------------------
	const cleanupStarted = Date.now()
	try {
		rmSync(runRoot, { recursive: true, force: true })
	} catch (error) {
		cleanupErrors.push(`scratch removal: ${error instanceof Error ? error.message : String(error)}`)
	}
	cleanupMs = Date.now() - cleanupStarted

	const finalEvidence: PilotEvidence = {
		...evidence,
		cleanup: {
			runOwnedRootRemoved: !existsSync(runRoot),
			evidenceRetained: true,
			environmentRestored: restoreFailures.length === 0,
			cleanupErrors: [...cleanupErrors, ...restoreFailures],
		},
		timings: { driveMs, evidenceMs, cleanupMs },
	}
	writeFileSync(evidencePath, `${JSON.stringify(finalEvidence, null, 2)}\n`, "utf8")

	// The evidence is OBSERVED, not assumed.
	const written = readFileSync(evidencePath, "utf8")
	const observedEvidenceRetained = written.length > 0
	const observedFinal: PilotEvidence = {
		...finalEvidence,
		cleanup: { ...finalEvidence.cleanup, evidenceRetained: observedEvidenceRetained },
	}
	writeFileSync(evidencePath, `${JSON.stringify(observedFinal, null, 2)}\n`, "utf8")

	if (driveFailure) {
		// The failure is surfaced AFTER the evidence has been written, so the failure
		// evidence survives the cleanup. The run-owned paths travel with the failure so
		// the actual state can be inspected.
		throw new PilotRunFailure(
			driveFailure.message,
			runRoot,
			evidenceNamespace,
			evidencePath,
			driveFailure,
		)
	}

	return { evidence: observedFinal, evidencePath, runRoot, evidenceNamespace }
}

/**
 * Classify an unsuccessful export preparation with the PRODUCTION classification
 * vocabulary.
 *
 * The production export distinguishes an ABSENT incident from a DISABLED capture and from
 * an UNREADABLE surface. Reporting every unsuccessful preparation as "missing" would claim
 * that no incident happened — which the run cannot know (W3).
 */
export function classifyPreparationFailure(error: string | undefined): PilotIncidentClassification {
	const reason = (error ?? "").toLowerCase()
	if (reason.includes("no retained incident is available")) {
		return "missing"
	}
	if (reason.includes("no retained incident matches")) {
		// Incidents exist, but not for this task: the subject-scoped absence.
		return "missing"
	}
	if (reason.includes("capture") && reason.includes("disabled")) {
		return "disabled"
	}
	if (reason.length === 0) {
		return "unobservable"
	}
	return "unobservable"
}

/** A file-name-safe form of the logical run id. */
function sanitizeFileName(runId: string): string {
	const safe = runId.replace(/[^A-Za-z0-9._-]/g, "-")
	return safe.length > 0 ? safe : "run"
}
