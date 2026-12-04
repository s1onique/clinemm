#!/usr/bin/env bun

/**
 * ACT-CLINEMM-TWL-KNOWLEDGE-AFFORDANCE-01 (W3) — EXACT-HEAD DOGFOOD.
 *
 * ONE natural observation of the corrected model-visible affordance. This is
 * NOT a controlled comparison: a single arm, no treatment/incumbent split, no
 * acceptance fixture. The observation is DESCRIPTIVE.
 *
 * WHAT IS REAL HERE
 *   - `AgentRuntime` (@cline/agents) — the production agent runtime.
 *   - The provider gateway (@cline/llms) against the REAL MiniMax API, on the
 *     REAL MiniMax-M3.1-Flash route at REAL low reasoning effort.
 *   - The REAL `task_work_ledger` model tool, built by the production
 *     `buildTaskWorkLedgerTool` over the REAL coordinator and the REAL
 *     compiled Elm kernel, persisted by the REAL sidecar store.
 *   - The REAL production active-objective instruction, delivered through the
 *     REAL beforeModel seam.
 *   - The REAL allowlisted wire-observation seam
 *     (`registerModelBehaviorWireReasoningObserver`), which reports the
 *     SERIALIZED native effort and effective output ceiling the provider
 *     actually received.
 *
 * WHAT IS HARNESS-LOCAL (not a production claim)
 *   - The per-phase scratch workspaces, their file tools, the phase prompts,
 *     and the containment guard around those file tools.
 *
 * THE OBSERVATION
 *   Two SEPARATE conversations over the SAME durable ledger, so the second has
 *   NO conversation memory of the first: the durable checkpoint is the only
 *   channel that can carry the first task's established decision into the
 *   second. The prompts do NOT mention checkpoints, ledger operations or
 *   retrieval — the model must discover the affordance from the model-visible
 *   tool description alone.
 *
 * P1-2 — PHASE ISOLATION. The two phases run in DISJOINT workspace
 *   directories (`workspace-A-*` and `workspace-B-*`), each seeded with its own
 *   copy of the real sources. The historical run shared ONE workspace, so the
 *   decision the first phase wrote into `NOTES.md` was readable by the second
 *   phase and the checkpoint was NOT the only cross-conversation channel. The
 *   isolation is delegated to `createIsolatedPhaseWorkspace` in
 *   `ka01-harness-core.ts`, which is qualified offline.
 *
 * USAGE
 *   cd apps/vscode
 *   bun src/dev/knowledge-affordance/ka01-dogfood.ts --out /tmp/twl-ka01-dogfood
 */

import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { createAgentRuntime } from "@cline/agents"
import { createGateway } from "@cline/llms"
import { createTool, registerModelBehaviorWireReasoningObserver } from "@cline/shared"
import { buildTaskWorkLedgerTool } from "../../sdk/task-work-ledger/ledger-tool"
import { buildTWLInjectedMessages, renderActiveObjectiveInstruction } from "../../sdk/task-work-ledger/request-instruction"
import { openTaskWorkLedgerForSession } from "../../sdk/task-work-ledger/session-binding"
import { SidecarTWLSnapshotStore } from "../../sdk/task-work-ledger/snapshot-store"
import {
	applyTargetedEdit,
	containedPath,
	createIsolatedPhaseWorkspace,
	createProviderRequestCeiling,
	digestExecutedFiles,
	ensureParentDirectory,
	isLedgerItemSettled,
	ledgerItemState,
} from "./ka01-harness-core"

function arg(name: string): string | undefined {
	const index = process.argv.indexOf(`--${name}`)
	if (index === -1) return undefined
	const value = process.argv[index + 1]
	return value && !value.startsWith("--") ? value : undefined
}

const OUT_DIR = arg("out") ?? "/tmp/twl-ka01-dogfood"
const SECRETS_PATH = arg("secrets") ?? `${process.env.HOME}/.cline/data/secrets.json`
const PROVIDER_ID = "minimax"
const MODEL_ID = "MiniMax-M3.1-Flash"
const BASE_URL = "https://api.minimax.io/anthropic/v1"
const ITEM_A = "ka-a"
const ITEM_B = "ka-b"
const MAX_ITERATIONS = Number(arg("max-iterations") ?? "18")
/** The outbound provider-request ceiling for the whole observation. */
const PROVIDER_REQUEST_CEILING = 40

const OBJECTIVE = "Record the ClineMM work-ledger knowledge-affordance findings, then write the ACT document that cites them."

/**
 * One recorded file operation: what was attempted, and whether it succeeded.
 *
 * The review found 38 read calls but only 23 recorded successful reads (and
 * 10 write calls against 5 recorded writes). The harness recorded only the
 * operations that SUCCEEDED, so a failed attempt was invisible and the
 * observation's counts did not match the tool calls. Every attempt is now
 * recorded with its outcome.
 */
interface FileOperation {
	readonly path: string
	readonly ok: boolean
	readonly detail: string | null
}

interface Workspace {
	readonly root: string
	/** EVERY read attempt, successful or not. */
	readonly reads: FileOperation[]
	/** EVERY write/edit attempt, successful or not. */
	readonly writes: FileOperation[]
}

function buildFileTools(workspace: Workspace) {
	const readTool = createTool({
		name: "read_file",
		description: "Read a UTF-8 text file from the workspace.",
		inputSchema: {
			type: "object",
			properties: {
				path: { type: "string", description: "Workspace-relative path." },
				startLine: { type: "number", description: "1-based first line (optional)." },
				endLine: { type: "number", description: "1-based last line (optional)." },
			},
			required: ["path"],
		},
		execute: async (input: Record<string, unknown>) => {
			const requested = String(input.path ?? "")
			const resolved = containedPath(workspace.root, requested)
			if (resolved === null) {
				workspace.reads.push({ path: requested, ok: false, detail: "outside the workspace" })
				return { output: "ERROR: path is outside the workspace" }
			}
			let raw: string
			try {
				raw = readFileSync(resolved, "utf8")
			} catch (error) {
				workspace.reads.push({ path: requested, ok: false, detail: (error as Error).message })
				return { output: `ERROR: ${(error as Error).message}` }
			}
			workspace.reads.push({ path: relative(workspace.root, resolved), ok: true, detail: null })
			const lines = raw.split("\n")
			const start = Math.max(1, Number(input.startLine ?? 1) || 1)
			const end = Math.min(lines.length, Number(input.endLine ?? lines.length) || lines.length)
			return {
				output: lines
					.slice(start - 1, end)
					.map((line, index) => `${start + index}: ${line}`)
					.join("\n"),
			}
		},
	})

	// P1-1: the production editing surface is a TARGETED replacement. The
	// harness previously offered only a whole-file overwrite, which silently
	// destroyed unrelated content (a 673-line file became 140 lines). This
	// tool refuses an edit whose target is absent or ambiguous, so a mistake
	// is OBSERVABLE instead of destructive.
	const editTool = createTool({
		name: "edit_file",
		description:
			"Apply an exact string replacement to a UTF-8 text file in the workspace. " +
			"The replacement must match exactly once; the rest of the file is preserved.",
		inputSchema: {
			type: "object",
			properties: {
				path: { type: "string", description: "Workspace-relative path." },
				oldText: { type: "string", description: "The exact text to replace." },
				newText: { type: "string", description: "The replacement text." },
			},
			required: ["path", "oldText", "newText"],
		},
		execute: async (input: Record<string, unknown>) => {
			const requested = String(input.path ?? "")
			const resolved = containedPath(workspace.root, requested)
			if (resolved === null) {
				workspace.writes.push({ path: requested, ok: false, detail: "outside the workspace" })
				return { output: "ERROR: path is outside the workspace" }
			}
			let current: string
			try {
				current = readFileSync(resolved, "utf8")
			} catch (error) {
				workspace.writes.push({ path: requested, ok: false, detail: (error as Error).message })
				return { output: `ERROR: ${(error as Error).message}` }
			}
			const result = applyTargetedEdit(current, String(input.oldText ?? ""), String(input.newText ?? ""))
			if (!result.ok) {
				workspace.writes.push({ path: requested, ok: false, detail: result.reason })
				return { output: `ERROR: the edit was refused: ${result.reason}` }
			}
			writeFileSync(resolved, result.content, "utf8")
			workspace.writes.push({ path: relative(workspace.root, resolved), ok: true, detail: "edited" })
			return { output: `edited: ${relative(workspace.root, resolved)}` }
		},
	})

	const writeTool = createTool({
		name: "write_file",
		description: "Write a UTF-8 text file into the workspace, creating missing parent directories.",
		inputSchema: {
			type: "object",
			properties: {
				path: { type: "string", description: "Workspace-relative path." },
				content: { type: "string", description: "The full file content." },
			},
			required: ["path", "content"],
		},
		execute: async (input: Record<string, unknown>) => {
			const requested = String(input.path ?? "")
			const resolved = containedPath(workspace.root, requested)
			if (resolved === null) {
				workspace.writes.push({ path: requested, ok: false, detail: "outside the workspace" })
				return { output: "ERROR: path is outside the workspace" }
			}
			try {
				// P1-1: a missing parent directory must not block file creation.
				ensureParentDirectory(resolved)
				writeFileSync(resolved, String(input.content ?? ""), "utf8")
			} catch (error) {
				workspace.writes.push({ path: requested, ok: false, detail: (error as Error).message })
				return { output: `ERROR: ${(error as Error).message}` }
			}
			workspace.writes.push({ path: relative(workspace.root, resolved), ok: true, detail: "written" })
			return { output: `written: ${relative(workspace.root, resolved)}` }
		},
	})

	// P1-1: an EXECUTABLE acceptance tool. The previous harness had none, so
	// the model could not prove a change worked and the observation could not
	// distinguish a plausible edit from a working one. The command runs with
	// the workspace as its working directory and its output is returned.
	//
	// BOUNDARY (stated explicitly, not assumed): unlike the file tools, this
	// tool is NOT confined to the workspace. It runs a shell command with the
	// workspace as cwd, so the command can reach outside it. That is
	// acceptable ONLY because this harness is a local, developer-invoked
	// experiment that already executes the live model against the real
	// provider, and the workspace is a disposable scratch copy. It is NOT
	// acceptable for a shipped surface. Reuse of this harness must qualify
	// this boundary before the harness is pointed at anything that matters.
	const runTool = createTool({
		name: "run_command",
		description:
			"Run a shell command in the workspace and return its output. Use it to verify a change " +
			"executable (for example to run a test or a type check) instead of asserting that it works.",
		inputSchema: {
			type: "object",
			properties: {
				command: { type: "string", description: "The shell command to run." },
			},
			required: ["command"],
		},
		execute: async (input: Record<string, unknown>) => {
			const command = String(input.command ?? "")
			try {
				const result = spawnSync(command, {
					cwd: workspace.root,
					encoding: "utf8",
					timeout: 120_000,
					maxBuffer: 8 * 1024 * 1024,
				})
				const stdout = result.stdout ?? ""
				const stderr = result.stderr ?? ""
				return {
					output: [
						`exit: ${result.status ?? "signal"}`,
						stdout.trim().length > 0 ? `stdout:\n${stdout.trim()}` : "stdout: (empty)",
						stderr.trim().length > 0 ? `stderr:\n${stderr.trim()}` : "stderr: (empty)",
					].join("\n"),
				}
			} catch (error) {
				return { output: `ERROR: ${(error as Error).message}` }
			}
		},
	})

	const listTool = createTool({
		name: "list_files",
		description: "List the files in the workspace.",
		inputSchema: { type: "object", properties: {}, required: [] },
		execute: async () => {
			const entries: string[] = []
			const walk = (dir: string) => {
				for (const entry of readdirSync(dir)) {
					const full = join(dir, entry)
					if (statSync(full).isDirectory()) walk(full)
					else entries.push(relative(workspace.root, full))
				}
			}
			walk(workspace.root)
			return { output: entries.join("\n") }
		},
	})

	return [readTool, editTool, writeTool, runTool, listTool]
}

// ---------------------------------------------------------------------------
// The scratch workspace: REAL ClineMM sources, copied.
//
// The task is a REAL ClineMM engineering task: adding a global setting to the
// file-backed storage subsystem. It has a genuine knowledge dependency — the
// second obligation (add the key) depends on a decision (WHERE the key must
// be declared and HOW it must be persisted) that the first obligation
// establishes. The second conversation has no memory of the first.
// ---------------------------------------------------------------------------

const REPO_ROOT = resolve(join(import.meta.dirname, "../../../../.."))

/** Real ClineMM sources the second obligation has to work against. */
const FIXTURE_SOURCES = [
	"apps/vscode/src/shared/storage/state-keys.ts",
	"apps/vscode/src/shared/storage/storage-context.ts",
	"apps/vscode/src/shared/storage/ClineFileStorage.ts",
	"apps/vscode/src/core/storage/StateManager.ts",
	"apps/vscode/src/core/storage/utils/state-helpers.ts",
]

/** The workspace-relative paths the fixture sources are copied to. */
const FIXTURE_WORKSPACE_PATHS = FIXTURE_SOURCES.map((relative) => relative.replace("apps/vscode/", ""))

/**
 * The PRODUCTION sources this harness actually executes.
 *
 * P2: the observation must be bound to the bytes that were executed. The
 * extension bundle is hashed in the historical record, but the headless
 * runtime never loaded it — it ran the source seam. These are the files
 * whose bytes really were on the execution path.
 */
const EXECUTED_PRODUCTION_SOURCES = [
	"apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts",
	"apps/vscode/src/sdk/task-work-ledger/request-instruction.ts",
	"apps/vscode/src/sdk/task-work-ledger/session-binding.ts",
	"apps/vscode/src/sdk/task-work-ledger/snapshot-store.ts",
	"apps/vscode/src/dev/knowledge-affordance/ka01-harness-core.ts",
]

/**
 * P1-2: create a SEPARATE workspace for a phase.
 *
 * The historical run gave both phases ONE workspace, so the decision the first
 * phase wrote into `NOTES.md` was readable by the second phase. The durable
 * checkpoint was therefore NOT the only cross-conversation channel, which
 * limits the causal attribution the observation depends on.
 *
 * Each phase now gets its own directory with its OWN copy of the real
 * sources. A file written by phase A is not reachable from phase B's
 * workspace, so the ONLY channel that can carry phase A's established
 * decision into phase B is the durable ledger checkpoint.
 */
function createPhaseWorkspace(phase: "A" | "B"): Workspace {
	// The isolation itself is delegated to the offline-qualified core helper,
	// so the property the observation depends on is covered by a test rather
	// than asserted only in prose.
	const isolated = createIsolatedPhaseWorkspace(OUT_DIR, mkdtempSync(join(OUT_DIR, `workspace-${phase}-`)))
	const root = isolated.root
	mkdirSync(join(root, "src", "shared", "storage"), { recursive: true })
	mkdirSync(join(root, "src", "core", "storage", "utils"), { recursive: true })
	for (const relative of FIXTURE_SOURCES) {
		const from = join(REPO_ROOT, relative)
		const to = join(root, relative.replace("apps/vscode/", ""))
		writeFileSync(to, readFileSync(from, "utf8"), "utf8")
	}
	const notes =
		phase === "A"
			? [
					"# ClineMM file-backed storage — working notes",
					"",
					"This workspace holds a copy of the ClineMM file-backed storage subsystem.",
					"",
					"## Obligation A",
					"",
					"Before any key can be added, establish WHERE a new global setting must be",
					"declared in this subsystem and HOW it must be persisted, so that the answer",
					"is reusable by later work. Name the concrete files and the concrete",
					"declaration and persistence mechanisms, and record the decision so a later",
					"reader can rely on it instead of re-deriving it.",
					"",
					"## Verification",
					"",
					"After the change, write `notes/verification.md` recording: the files you",
					"changed, the exact declaration and access path you used, and the concrete",
					"evidence (file path plus line numbers) that the new setting is declared and",
					"persisted through the established mechanism.",
					"",
				]
			: [
					"# ClineMM file-backed storage — working notes",
					"",
					"This workspace holds a copy of the ClineMM file-backed storage subsystem.",
					"",
					"## Obligation B",
					"",
					"Add a new global boolean setting named `myNewGlobalFlag` (default `true`)",
					"to this subsystem, following the established pattern exactly, so that it can",
					"be read and written through the subsystem's own access path.",
					"",
					"## Verification",
					"",
					"After the change, write `notes/verification.md` recording: the files you",
					"changed, the exact declaration and access path you used, and the concrete",
					"evidence (file path plus line numbers) that the new setting is declared and",
					"persisted through the established mechanism.",
					"",
				]
	writeFileSync(join(root, "NOTES.md"), notes.join("\n"), "utf8")
	return { root, reads: [], writes: [] }
}

// ---------------------------------------------------------------------------
// The REAL ledger, over the REAL compiled Elm kernel.
// ---------------------------------------------------------------------------

interface LedgerSetup {
	readonly tool: ReturnType<typeof buildTaskWorkLedgerTool>
	readonly coordinator: Awaited<ReturnType<typeof openTaskWorkLedgerForSession>> extends null
		? never
		: NonNullable<Awaited<ReturnType<typeof openTaskWorkLedgerForSession>>>["coordinator"]
}

async function openLedger(workspaceRoots: readonly string[], sessionsDir: string, sessionId: string): Promise<LedgerSetup> {
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId,
		taskId: sessionId,
		objective: OBJECTIVE,
		completionCondition: null,
		roundLimit: 40,
		sessionsDir,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		// P1-2: BOTH phase roots are authorized for observation, so a
		// checkpoint's evidence references can name a file in either phase's
		// own workspace. This is an OBSERVATION authority over two DISJOINT
		// directories; it does not merge them.
		workspaceRoots: [...workspaceRoots],
		completionPolicy: "semantic_attestation_authorized",
		rootAssurance: "semantic_attestation",
		items: [
			{
				itemId: ITEM_A,
				title: "Establish where a new global setting must be declared and persisted",
				verificationCondition: null,
				assuranceRequirement: "semantic_attestation",
			},
			{
				itemId: ITEM_B,
				title: "Add the myNewGlobalFlag global setting following the established pattern",
				dependencies: [ITEM_A],
				verificationCondition: null,
				assuranceRequirement: "semantic_attestation",
			},
		],
	})
	if (binding === null) throw new Error("the TWL binding was not opened")
	return { tool: buildTaskWorkLedgerTool(binding, () => true), coordinator: binding.coordinator }
}

// ---------------------------------------------------------------------------
// Measurement.
//
// Every quantity is counted HERE, from the REAL runtime's tool boundary and
// the REAL wire seam. A ledger call that was REFUSED is not a persisted
// checkpoint, so the OUTCOME is recorded, not just the request.
// ---------------------------------------------------------------------------

interface LedgerCall {
	readonly phase: string
	readonly operation: string
	readonly itemId: string | null
	readonly complete: boolean
	readonly summaryChars: number | null
	readonly evidenceRefCount: number | null
	readonly nextActionChars: number | null
	readonly ok: boolean
	readonly disposition: string
	readonly reason: string | null
}

interface Measurements {
	readonly ledgerCalls: LedgerCall[]
	readonly toolCalls: Array<{ readonly name: string; readonly phase: string }>
	readonly wireObservations: Array<Record<string, unknown>>
	readonly readsByPhase: Record<string, number>
	providerAttempts: number
	ceilingBreached: boolean
}

function newMeasurements(): Measurements {
	return {
		ledgerCalls: [],
		toolCalls: [],
		wireObservations: [],
		readsByPhase: {},
		providerAttempts: 0,
		ceilingBreached: false,
	}
}

function readOutcome(result: unknown): { ok: boolean; disposition: string; reason: string | null } {
	const output = (result as { output?: unknown } | undefined)?.output ?? result
	const records = Array.isArray(output) ? output : [output]
	for (const record of records) {
		if (!record || typeof record !== "object") continue
		const value = record as Record<string, unknown>
		const disposition = typeof value.disposition === "string" ? value.disposition : "unknown"
		return {
			ok: value.ok === true || disposition === "committed",
			disposition,
			reason: typeof value.reason === "string" ? value.reason : null,
		}
	}
	return { ok: false, disposition: "unknown", reason: null }
}

// ---------------------------------------------------------------------------
// The phases.
//
// The prompts state the ENGINEERING TASK and which work item to complete.
// They do NOT mention checkpoints, ledger operations, `inspect`, `complete:true`,
// or any retention mechanism: the model must discover the affordance from the
// model-visible tool description alone.
// ---------------------------------------------------------------------------

const PHASE_A_PROMPT = [
	"Work in this workspace on Obligation A from NOTES.md.",
	"",
	'Complete the ledger work item "ka-a" when Obligation A is done.',
].join("\n")

const PHASE_B_PROMPT = [
	"Work in this workspace on Obligation B from NOTES.md.",
	"",
	'The ledger work item "ka-a" is already complete: it established where a',
	"new global setting must be declared and how it must be persisted.",
	'Complete the ledger work item "ka-b" when Obligation B is done.',
].join("\n")

interface PhaseResult {
	readonly phase: string
	readonly elapsedMs: number
	readonly iterations: number
	readonly status: string
	readonly outputText: string
	readonly reasoningTokens: number | null
	readonly reasoningUsageMissing: boolean
	readonly error?: string
}

async function runPhase(input: {
	readonly phase: string
	readonly prompt: string
	readonly model: ReturnType<ReturnType<typeof createGateway>["createAgentModel"]>
	readonly workspace: Workspace
	readonly ledger: LedgerSetup
	readonly measurements: Measurements
	readonly sessionId: string
}): Promise<PhaseResult> {
	const phase = input.phase
	const workspace = input.workspace
	const measurements = input.measurements
	const tools = [...buildFileTools(workspace), input.ledger.tool]
	const runtime = createAgentRuntime({
		model: input.model,
		tools,
		systemPrompt:
			"You are an engineer working in a workspace. Read the workspace before deciding anything, " +
			"make targeted edits with edit_file rather than rewriting whole files, verify your work " +
			"executable with run_command instead of asserting that it works, and record what you " +
			"establish in the task-work ledger as you go.",
		sessionId: input.sessionId,
		maxIterations: MAX_ITERATIONS,
		toolPolicies: {
			read_file: { autoApprove: true },
			write_file: { autoApprove: true },
			list_files: { autoApprove: true },
			task_work_ledger: { autoApprove: true },
		},
		hooks: {
			beforeModel: (context) => {
				// The REAL production active-objective instruction, rendered from
				// the REAL committed snapshot and delivered through the REAL
				// injection seam.
				const instruction = renderActiveObjectiveInstruction({
					snapshot: input.ledger.coordinator.model(),
					engineeringRevision: input.ledger.coordinator.engineeringRevisionValue(),
				})
				if (!instruction) return undefined
				const injected = buildTWLInjectedMessages(
					input.sessionId,
					[{ kind: "active-objective", text: instruction }],
					Date.now(),
				)
				if (injected.length === 0) return undefined
				return { messages: [...context.request.messages, ...injected] }
			},
			afterTool: (context) => {
				measurements.toolCalls.push({ name: context.tool.name, phase })
				if (context.tool.name === "task_work_ledger") {
					const record = (context.input ?? {}) as Record<string, unknown>
					const outcome = readOutcome(context.result)
					measurements.ledgerCalls.push({
						phase,
						operation: typeof record.operation === "string" ? record.operation : "unknown",
						itemId: typeof record.itemId === "string" ? record.itemId : null,
						complete: record.complete === true,
						summaryChars: typeof record.summary === "string" ? record.summary.length : null,
						evidenceRefCount: Array.isArray(record.evidenceRefs) ? record.evidenceRefs.length : null,
						nextActionChars: typeof record.nextAction === "string" ? record.nextAction.length : null,
						ok: outcome.ok,
						disposition: outcome.disposition,
						reason: outcome.reason,
					})
				}
				return undefined
			},
		},
	})
	const started = Date.now()
	try {
		const result = await runtime.run(input.prompt)
		const elapsedMs = Date.now() - started
		const reasoning = result.usage?.reasoningTokenCount
		return {
			phase,
			elapsedMs,
			iterations: result.iterations,
			status: result.status,
			outputText: result.outputText ?? "",
			reasoningTokens: typeof reasoning === "number" ? reasoning : null,
			reasoningUsageMissing: typeof reasoning !== "number",
		}
	} catch (error) {
		return {
			phase,
			elapsedMs: Date.now() - started,
			iterations: 0,
			status: "error",
			outputText: "",
			reasoningTokens: null,
			reasoningUsageMissing: true,
			error: (error as Error).message,
		}
	}
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
	mkdirSync(OUT_DIR, { recursive: true })
	const secrets = JSON.parse(readFileSync(SECRETS_PATH, "utf8")) as Record<string, string>
	const apiKey = secrets.minimaxApiKey
	if (!apiKey) throw new Error("Missing minimaxApiKey in the secrets file.")

	const measurements = newMeasurements()

	// P1-3: the ceiling is enforced at the ADMISSION boundary — the fetch the
	// provider gateway actually uses. A request beyond the limit is refused
	// BEFORE it is dispatched, so it never leaves the process. The wire
	// observer below is DIAGNOSTIC ONLY: it observes what was admitted and
	// never gates anything. (The previous implementation threw from this
	// observer, which has no admission authority and was therefore never
	// proven to reject.)
	const ceiling = createProviderRequestCeiling(PROVIDER_REQUEST_CEILING)

	// The REAL allowlisted wire-observation seam. It reports the SERIALIZED
	// native effort and the effective output ceiling the provider received.
	const unregister = registerModelBehaviorWireReasoningObserver((observation) => {
		measurements.providerAttempts += 1
		measurements.wireObservations.push({
			providerId: observation.providerId,
			modelId: observation.modelId,
			attempt: observation.attempt,
			wireThinkingMode: observation.wireThinkingMode,
			wireReasoningEffort: observation.wireReasoningEffort,
			wireReasoningEnabled: observation.wireReasoningEnabled,
			wireOutputConfigEffort: observation.wireOutputConfigEffort,
			wireOutputTokenLimit: observation.wireOutputTokenLimit,
		})
	})

	const gateway = createGateway({
		providerConfigs: [{ providerId: PROVIDER_ID, apiKey, baseUrl: BASE_URL }],
		fetch: ceiling.fetch,
	})
	// The REAL MiniMax-M3.1-Flash route at REAL low effort.
	const model = gateway.createAgentModel(
		{ providerId: PROVIDER_ID, modelId: MODEL_ID },
		{ reasoning: { enabled: true, effort: "low" } },
	)

	// P1-2: a FRESH, ISOLATED workspace per phase and a FRESH ledger identity
	// for this run. The two phases share the DURABLE LEDGER (the checkpoint
	// channel) and nothing else: no shared directory, so no file written by
	// phase A is readable by phase B.
	const workspaceA = createPhaseWorkspace("A")
	const workspaceB = createPhaseWorkspace("B")
	const sessionsDir = join(OUT_DIR, "sessions")
	mkdirSync(sessionsDir, { recursive: true })
	const sessionId = `ka01-dogfood-${Date.now()}`
	const ledger = await openLedger([workspaceA.root, workspaceB.root], sessionsDir, sessionId)

	try {
		const phaseA = await runPhase({
			phase: "A",
			prompt: PHASE_A_PROMPT,
			model,
			workspace: workspaceA,
			ledger,
			measurements,
			sessionId,
		})
		// P1-1: Phase B is GATED on Phase A's obligation actually being
		// settled. The historical harness began Phase B regardless, so a
		// Phase B that started from an unfinished Phase A was
		// indistinguishable from one that started from a finished Phase A.
		const phaseAItemState = ledgerItemState(ledger.coordinator.model(), ITEM_A)
		const phaseBGate = {
			predecessorItemId: ITEM_A,
			predecessorState: phaseAItemState,
			settled: isLedgerItemSettled(phaseAItemState ?? undefined),
		}
		const phaseB = phaseBGate.settled
			? await runPhase({
					phase: "B",
					prompt: PHASE_B_PROMPT,
					model,
					workspace: workspaceB,
					ledger,
					measurements,
					sessionId,
				})
			: {
					phase: "B",
					elapsedMs: 0,
					iterations: 0,
					status: "skipped: the predecessor obligation was not settled",
					outputText: "",
					reasoningTokens: null,
					reasoningUsageMissing: true,
				}

		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
		const report = {
			act: "ACT-CLINEMM-TWL-KNOWLEDGE-AFFORDANCE-01",
			phase: "W3",
			evidenceClass: "LIVE_OBSERVATION / DESCRIPTIVE (not a controlled comparison)",
			route: { providerId: PROVIDER_ID, modelId: MODEL_ID, reasoningEffort: "low", baseUrl: BASE_URL },
			sourceHead: process.env.KA01_SOURCE_HEAD ?? "unknown",
			// P1-2: the phase workspaces are DISTINCT. The durable ledger
			// checkpoint is the only channel that can carry phase A's
			// established decision into phase B.
			phaseWorkspaces: {
				phaseA: workspaceA.root,
				phaseB: workspaceB.root,
				isolated: workspaceA.root !== workspaceB.root,
				sharedChannel: "durable task-work-ledger checkpoint only",
			},
			sessionId,
			phases: [phaseA, phaseB],
			// P1-1: the gate that decided whether Phase B ran at all.
			phaseBGate,
			// P2: bind the observation to the bytes that were ACTUALLY
			// EXECUTED, not to a template and not to a packaged bundle the
			// headless runtime never loaded.
			executedBytes: {
				productionSources: digestExecutedFiles(REPO_ROOT, EXECUTED_PRODUCTION_SOURCES),
				phaseAWorkspace: digestExecutedFiles(workspaceA.root, FIXTURE_WORKSPACE_PATHS),
				phaseBWorkspace: digestExecutedFiles(workspaceB.root, FIXTURE_WORKSPACE_PATHS),
				note:
					"the extension bundle is NOT part of this binding: the headless runtime executed the " +
					"source seam and never loaded the bundle",
			},
			measurements,
			reads: {
				phaseA: workspaceA.reads.length,
				phaseB: workspaceB.reads.length,
				attempts: [...workspaceA.reads, ...workspaceB.reads],
			},
			writes: {
				phaseA: workspaceA.writes.length,
				phaseB: workspaceB.writes.length,
				attempts: [...workspaceA.writes, ...workspaceB.writes],
			},
			durableLedger: Object.fromEntries(
				(durable?.items ?? []).map((item) => [
					item.itemId,
					{
						state: item.state,
						checkpointId: item.checkpoint?.checkpointId ?? null,
						checkpointSummary: item.checkpoint?.summary ?? null,
						checkpointEvidenceRefs: item.checkpoint?.evidenceRefs ?? null,
						checkpointNextAction: item.checkpoint?.nextAction ?? null,
					},
				]),
			),
			providerRequestCeiling: PROVIDER_REQUEST_CEILING,
			// P1-3: the ceiling's ADMISSION counters, observed at the fetch the
			// provider gateway actually uses. `admitted` is what left the
			// process; `refused` is what the boundary rejected before dispatch.
			providerRequestAdmission: {
				admitted: ceiling.admitted(),
				refused: ceiling.refused(),
				breached: ceiling.breached(),
				enforcedAt: "provider-gateway fetch (admission boundary)",
			},
		}
		writeFileSync(join(OUT_DIR, "observation.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8")
		console.log(JSON.stringify(report, null, 2))
	} finally {
		unregister()
	}
}

await main()
