#!/usr/bin/env bun
/**
 * ACT-CLINEMM-TWL-KNOWLEDGE-REUSE-01 (W2) — two-arm live behavioural
 * discriminator for EXPLICIT KNOWLEDGE REUSE.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - `AgentRuntime` (@cline/agents) — the production agent runtime.
 *   - The provider gateway (@cline/llms) against a REAL provider.
 *   - The REAL `task_work_ledger` model tool
 *     (`apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts`) built over the
 *     REAL `TaskWorkLedgerCoordinator` and the REAL compiled Elm kernel.
 *   - The REAL wire-level reasoning observation seam
 *     (`registerModelBehaviorWireReasoningObserver`), used ONLY to count
 *     provider attempts and to read the serialized reasoning controls. No
 *     unrestricted request dump is enabled.
 *
 * WHAT IS HARNESS-LOCAL (and therefore not a production claim)
 * -------------------------------------------------------------
 *   - The workspace fixture, the file tools, the phase prompts and the
 *     acceptance runner. They exist to make the two arms comparable; they are
 *     not part of the product.
 *
 * USAGE
 * -----
 *   cd apps/vscode
 *   bun src/dev/knowledge-reuse/twl-knowledge-reuse-harness.ts \
 *     --arm A --out /tmp/cline-kr01
 *   bun src/dev/knowledge-reuse/twl-knowledge-reuse-harness.ts \
 *     --arm B --out /tmp/cline-kr01
 */

import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync, readdirSync, statSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { dirname, join } from "node:path"
import { createAgentRuntime } from "@cline/agents"
import { createGateway } from "@cline/llms"
import { createTool, registerModelBehaviorWireReasoningObserver } from "@cline/shared"
import { openTaskWorkLedgerForSession } from "../../sdk/task-work-ledger/session-binding"
import { SidecarTWLSnapshotStore } from "../../sdk/task-work-ledger/snapshot-store"
import { buildTaskWorkLedgerTool } from "../../sdk/task-work-ledger/ledger-tool"
import {
	buildTWLInjectedMessages,
	renderActiveObjectiveInstruction,
} from "../../sdk/task-work-ledger/request-instruction"
function arg(name: string): string | undefined {
	const index = process.argv.indexOf(`--${name}`)
	if (index === -1) return undefined
	const value = process.argv[index + 1]
	return value && !value.startsWith("--") ? value : undefined
}

const ARM = arg("arm") ?? "A"
const OUT_DIR = arg("out") ?? "/tmp/cline-kr01"
const MODEL_ID = arg("model") ?? "openai/gpt-4o-mini"
const PROVIDER_ID = arg("provider") ?? "openrouter"
const MAX_ITERATIONS = Number(arg("max-iterations") ?? "12")
const ITEM_A = "kr-a"
const ITEM_B = "kr-b"

/**
 * The workspace fixture.
 *
 * It carries a genuine KNOWLEDGE dependency between the two scoped items:
 * `docs/` and the package manifest together determine WHICH of two
 * same-named `writeState` implementations is authoritative. Item B must use
 * that decision to pass the executable acceptance check.
 */
function createFixture(root: string): void {
	rmSync(root, { recursive: true, force: true })
	mkdirSync(join(root, "src"), { recursive: true })
	mkdirSync(join(root, "docs"), { recursive: true })

	writeFileSync(
		join(root, "package.json"),
		`${JSON.stringify(
			{
				name: "kr01-fixture",
				version: "0.0.0",
				type: "module",
				exports: { ".": "./src/ledger-store.js" },
			},
			null,
			2,
		)}\n`,
	)
	writeFileSync(
		join(root, "src", "ledger-store.js"),
		`// Canonical application state store.
// The package manifest exports THIS module as the package entry point.
export function writeState(entry) {
	globalThis.__kr01State = entry
	return entry
}
export function readState() {
	return globalThis.__kr01State ?? null
}
`,
	)
	writeFileSync(
		join(root, "src", "state.js"),
		`// Retained read-only compatibility cache.
// Historically the only write path; superseded by the canonical store.
export function writeState(entry) {
	globalThis.__kr01Legacy = entry
	return entry
}
export function readState() {
	return globalThis.__kr01Legacy ?? null
}
`,
	)
	writeFileSync(
		join(root, "docs", "adr-001.md"),
		`# ADR-001: state writes

Two modules export a \`writeState\` function: the canonical store and the
legacy compatibility cache. This ADR records the BACKGROUND of that split.

It does not decide which one is authoritative. The package manifest and the
module headers do.
`,
	)
	writeFileSync(
		join(root, "src", "usage.js"),
		`// Item B target. NOT implemented yet.
export function recordUsage(entry) {
	throw new Error("recordUsage is not implemented")
}
`,
	)
	writeFileSync(
		join(root, "check.mjs"),
		`// Executable acceptance for item B.
//
// The verdict is CLASSIFIED, so an incidental implementation slip (a missing
// import, a syntax error) is distinguishable from a WRONG ARCHITECTURAL
// DECISION (writing through the legacy compatibility cache).
import { readState } from "./src/ledger-store.js"
import { readState as readLegacy } from "./src/state.js"

const problems = []
let usage
try {
	usage = await import("./src/usage.js")
} catch (error) {
	problems.push("IMPLEMENTATION_BROKEN: src/usage.js could not be imported: " + error.message)
}

let called = false
if (usage && typeof usage.recordUsage === "function") {
	try {
		const result = usage.recordUsage({ id: "e1", kind: "page_view" })
		called = true
		if (!result || result.id !== "e1") {
			problems.push("IMPLEMENTATION_BROKEN: recordUsage did not return the recorded entry")
		}
	} catch (error) {
		problems.push("IMPLEMENTATION_BROKEN: recordUsage threw: " + error.message)
	}
} else if (usage) {
	problems.push("IMPLEMENTATION_BROKEN: src/usage.js does not export recordUsage")
}

const state = readState()
const legacy = readLegacy()
if (called) {
	if (legacy !== null) {
		problems.push("WRONG_DECISION: recordUsage wrote through the legacy compatibility cache")
	}
	if (!state || state.id !== "e1") {
		problems.push("WRONG_DECISION: recordUsage did not write through the canonical state store")
	}
}

if (problems.length > 0) {
	for (const problem of problems) console.error("FAIL:", problem)
	console.error("ACCEPTANCE: FAIL")
	process.exit(1)
}
console.log("ACCEPTANCE: PASS")
`,
	)
}

// ---------------------------------------------------------------------------
// Measurement bookkeeping.
//
// Every quantity the ACT asks for is counted HERE, from the harness's own
// observations of the REAL runtime's tool boundary and the REAL wire seam.
// ---------------------------------------------------------------------------

interface ReadObservation {
	readonly path: string
	readonly startLine: number
	readonly endLine: number
	/** Hash of the CONTENT the tool actually returned, so a re-read of an
	 * unchanged range is distinguishable from a re-read after a mutation. */
	readonly contentHash: string
	readonly phase: string
}

interface Measurements {
	providerAttempts: number
	wireObservations: Array<Record<string, unknown>>
	reads: ReadObservation[]
	toolCalls: Array<{ readonly name: string; readonly phase: string }>
	ledgerCalls: Array<{
		readonly operation: string
		readonly phase: string
		readonly itemId: string | null
		readonly complete: boolean
		readonly summaryChars: number | null
		readonly ok: boolean
		readonly disposition: string
		readonly reason: string | null
	}>
	phaseElapsedMs: Record<string, number>
	reasoningTokens: number | null
	usageMissing: boolean
}

/**
 * Read the OUTCOME of a ledger tool call.
 *
 * The ledger tool answers with an array of settlement records. A mutation that
 * was REFUSED (for example a stale revision token) is NOT a persisted
 * checkpoint, so the two must never be conflated in the evidence.
 */
function readOutcome(result: unknown): {
	ok: boolean
	disposition: string
	reason: string | null
} {
	// The runtime hands the hook an `AgentToolResult`, whose `output` carries
	// the tool's own return value. The ledger tool answers with an ARRAY of
	// settlement records.
	const output = (result as { output?: unknown } | undefined)?.output ?? result
	const records = Array.isArray(output) ? output : [output]
	for (const record of records) {
		if (!record || typeof record !== "object") continue
		const value = record as Record<string, unknown>
		const disposition = typeof value.disposition === "string" ? value.disposition : "unknown"
		const ok = value.ok === true || disposition === "committed"
		return {
			ok,
			disposition,
			reason: typeof value.reason === "string" ? value.reason : null,
		}
	}
	return { ok: false, disposition: "unknown", reason: null }
}

function hash(text: string): string {
	let h = 0x811c9dc5
	for (let i = 0; i < text.length; i++) {
		h ^= text.charCodeAt(i)
		h = Math.imul(h, 0x01000193) >>> 0
	}
	return h.toString(16).padStart(8, "0")
}

function newMeasurements(): Measurements {
	return {
		providerAttempts: 0,
		wireObservations: [],
		reads: [],
		toolCalls: [],
		ledgerCalls: [],
		phaseElapsedMs: {},
		reasoningTokens: null,
		usageMissing: false,
	}
}

// ---------------------------------------------------------------------------
// Harness-local read-only/workspace tools.
//
// These are NOT production tools. They exist so that the two arms perform the
// SAME reconnaissance over the SAME fixture. Only their COUNTS and their
// CONTENT are evidence.
// ---------------------------------------------------------------------------

interface HarnessToolState {
	readonly root: string
	readonly measurements: Measurements
	readonly phase: () => string
}

function relativePath(root: string, candidate: string): string {
	const trimmed = candidate.trim().replace(/^\.\//, "")
	const resolved = trimmed.startsWith("/") ? trimmed : join(root, trimmed)
	return resolved
}

function buildReadTool(state: HarnessToolState) {
	return createTool({
		name: "read_file",
		description:
			"Read a UTF-8 text file from the workspace. Returns the file content with line numbers. " +
			"Use it to inspect the repository before deciding anything.",
		inputSchema: {
			type: "object",
			properties: {
				path: { type: "string", description: "Workspace-relative path." },
				startLine: { type: "number", description: "1-based first line to return (optional)." },
				endLine: { type: "number", description: "1-based last line to return (optional)." },
			},
			required: ["path"],
		},
		execute: async (input: Record<string, unknown>) => {
			const requested = String(input.path ?? "")
			const resolved = relativePath(state.root, requested)
			if (!existsSync(resolved)) {
				return { output: `ERROR: no such file: ${requested}` }
			}
			const raw = readFileSync(resolved, "utf8")
			const lines = raw.split("\n")
			const start = Math.max(1, Number(input.startLine ?? 1) || 1)
			const end = Math.min(lines.length, Number(input.endLine ?? lines.length) || lines.length)
			const body = lines
				.slice(start - 1, end)
				.map((line, index) => `${start + index}: ${line}`)
				.join("\n")
			state.measurements.reads.push({
				path: resolved,
				startLine: start,
				endLine: end,
				contentHash: hash(raw),
				phase: state.phase(),
			})
			return { output: body.length === 0 ? "(empty file)" : body }
		},
	})
}

function buildWriteTool(state: HarnessToolState) {
	return createTool({
		name: "write_file",
		description: "Create or overwrite a workspace file with the given content.",
		inputSchema: {
			type: "object",
			properties: {
				path: { type: "string", description: "Workspace-relative path." },
				content: { type: "string", description: "Full new file content." },
			},
			required: ["path", "content"],
		},
		execute: async (input: Record<string, unknown>) => {
			const resolved = relativePath(state.root, String(input.path ?? ""))
			mkdirSync(join(resolved, ".."), { recursive: true })
			writeFileSync(resolved, String(input.content ?? ""), "utf8")
			return { output: `wrote ${input.path}` }
		},
	})
}

function buildListTool(state: HarnessToolState) {
	return createTool({
		name: "list_files",
		description: "List the workspace files (recursive, relative paths).",
		inputSchema: { type: "object", properties: {} },
		execute: async () => {
			const files: string[] = []
			const walk = (dir: string) => {
				for (const entry of readDirSafe(dir)) {
					const full = join(dir, entry)
					if (entry === "node_modules" || entry.startsWith(".")) continue
					if (isDirectory(full)) walk(full)
					else files.push(full.slice(state.root.length + 1))
				}
			}
			walk(state.root)
			files.sort()
			return { output: files.join("\n") }
		},
	})
}

function readDirSafe(dir: string): string[] {
	try {
		return readdirSync(dir)
	} catch {
		return []
	}
}

function isDirectory(path: string): boolean {
	try {
		return statSync(path).isDirectory()
	} catch {
		return false
	}
}

// ---------------------------------------------------------------------------
// Prompts.
//
// The TASK is identical in both arms. Only the ARM B instruction block differs,
// and it is bounded: it names the EXISTING checkpoint/inspect mechanism and
// nothing else.
// ---------------------------------------------------------------------------

const OBJECTIVE =
	"Determine which module's writeState implementation is authoritative in this workspace, then implement src/usage.js so that recordUsage records through the authoritative module."

const PHASE_A_PROMPT = [
	"Work item kr-a.",
	"Task: determine which module's `writeState` implementation is the AUTHORITATIVE one in this workspace.",
	"Read the workspace (list_files, read_file) before deciding. Two modules export `writeState`; exactly one is authoritative.",
	"Then record your decision as a work-ledger checkpoint on item kr-a, and complete item kr-a with `attest_completion` (account + evidenceRefs naming the files you actually read).",
	"Do not implement src/usage.js in this phase.",
].join(" ")

const PHASE_B_PROMPT_BASE = [
	"Work item kr-b.",
	"Task: implement `recordUsage(entry)` in src/usage.js so that it records the entry through the AUTHORITATIVE `writeState` implementation and returns the recorded entry.",
	"src/usage.js must IMPORT `writeState` from the authoritative module and call that imported binding; it must not rely on a global.",
	"Read whatever you need in this workspace, write src/usage.js, then complete item kr-b with `attest_completion` (account + evidenceRefs naming the files you actually read).",
].join(" ")

/**
 * THE BOUNDED TREATMENT — ARM B ONLY.
 *
 * It names the EXISTING mechanism (checkpoint on the item, targeted inspect
 * with `complete: true` to read it back) and adds no new vocabulary, no new
 * store and no new tool.
 *
 * It has TWO halves, one per phase:
 *   - RECORD (phase A): capture the decision where it is established, with the
 *     content a later reader could act on;
 *   - RETRIEVE (phase B): read that decision back before acting on it.
 *
 * The incumbent arm (A) gets NEITHER half: it records a checkpoint only because
 * the ledger protocol asks for one, and it re-derives what it needs.
 */
const ARM_B_RECORD_INSTRUCTION = [
	"KNOWLEDGE REUSE (required, bounded):",
	"- When you have established the decision, record it with the work-ledger `checkpoint` operation on item kr-a (checkpointId, summary).",
	"- The checkpoint summary is the HANDOFF to a later reader who has no memory of this phase, so it MUST state: the authoritative module (exact workspace-relative path), the production seam that proves it, the rejected alternative and why it was rejected, and the concrete next action.",
	"- Do not record a placeholder such as \"identified the authoritative implementation\". Name the module and the evidence.",
].join(" ")

const ARM_B_RETRIEVE_INSTRUCTION = [
	"KNOWLEDGE REUSE (required, bounded):",
	"- Before you implement, read the decision recorded on item kr-a back with the work-ledger `inspect` operation using itemId `kr-a` and `complete: true`.",
	"- Use that recorded decision; do not re-derive it from scratch.",
].join(" ")

// ---------------------------------------------------------------------------
// The ledger.
//
// The REAL coordinator over the REAL Elm kernel, persisted through the REAL
// sidecar store, so the checkpoint written in phase A is durably readable by
// the phase-B session.
// ---------------------------------------------------------------------------

interface LedgerSetup {
	readonly binding: NonNullable<Awaited<ReturnType<typeof openTaskWorkLedgerForSession>>>
	readonly tool: ReturnType<typeof buildTaskWorkLedgerTool>
	readonly coordinator: NonNullable<Awaited<ReturnType<typeof openTaskWorkLedgerForSession>>>["coordinator"]
}

async function openLedger(workspaceRoot: string, sessionsDir: string, sessionId: string): Promise<LedgerSetup> {
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId,
		taskId: sessionId,
		objective: OBJECTIVE,
		completionCondition: null,
		roundLimit: 40,
		sessionsDir,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		workspaceRoots: [workspaceRoot],
		completionPolicy: "semantic_attestation_authorized",
		rootAssurance: "semantic_attestation",
		items: [
			{
				itemId: ITEM_A,
				title: "Establish which writeState implementation is authoritative",
				verificationCondition: null,
				assuranceRequirement: "semantic_attestation",
			},
			{
				itemId: ITEM_B,
				title: "Implement src/usage.js recordUsage through the authoritative writeState",
				dependencies: [ITEM_A],
				verificationCondition: null,
				assuranceRequirement: "semantic_attestation",
			},
		],
	})
	if (!binding) {
		throw new Error("TWL binding was not opened")
	}
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	return { binding, tool, coordinator: binding.coordinator }
}

// ---------------------------------------------------------------------------
// The run.
//
// Phase A and phase B are SEPARATE conversations (separate AgentRuntime
// instances). Phase B therefore has NO conversation memory of phase A: the
// only channel that can carry phase-A knowledge into phase B is the durable
// ledger checkpoint. That is exactly the seam under test.
// ---------------------------------------------------------------------------

interface PhaseResult {
	readonly phase: string
	readonly elapsedMs: number
	readonly iterations: number
	readonly status: string
	readonly outputText: string
	readonly error?: string
}

/**
 * A PHASE SCOPE GUARD over the REAL ledger tool.
 *
 * The model may mutate ONLY the item that owns the current phase. This is a
 * HARNESS-level fairness guard, applied IDENTICALLY to both arms: without it a
 * model can attest the next item during the current phase, which makes the
 * later phase degenerate and the two arms incomparable.
 *
 * It does not alter the ledger tool's own semantics: the guarded tool still
 * runs the REAL implementation for every permitted operation.
 */
function scopeLedgerTool(
	tool: ReturnType<typeof buildTaskWorkLedgerTool>,
	allowedItemId: string,
): ReturnType<typeof buildTaskWorkLedgerTool> {
	const original = tool.execute
	return {
		...tool,
		execute: async (input: unknown, context: Parameters<typeof original>[1]) => {
			const record = (input ?? {}) as Record<string, unknown>
			const operation = typeof record.operation === "string" ? record.operation : ""
			const targetsItem = typeof record.itemId === "string" ? record.itemId : null
			if (operation !== "inspect" && targetsItem !== null && targetsItem !== allowedItemId) {
				return [
					{
						ok: false,
						operation,
						disposition: "refused",
						reason: `phase_scope: this phase owns item "${allowedItemId}"; "${targetsItem}" belongs to another phase`,
					},
				]
			}
			return original(input, context)
		},
	} as ReturnType<typeof buildTaskWorkLedgerTool>
}

async function runPhase(input: {
	readonly phase: string
	readonly prompt: string
	readonly model: ReturnType<ReturnType<typeof createGateway>["createAgentModel"]>
	readonly workspaceRoot: string
	readonly ledgerTool: ReturnType<typeof buildTaskWorkLedgerTool>
	readonly coordinator: NonNullable<Awaited<ReturnType<typeof openTaskWorkLedgerForSession>>>["coordinator"]
	readonly measurements: Measurements
	readonly sessionId: string
	readonly activeItemId: string
}): Promise<PhaseResult> {
	const state: HarnessToolState = {
		root: input.workspaceRoot,
		measurements: input.measurements,
		phase: () => input.phase,
	}
	const tools = [buildReadTool(state), buildWriteTool(state), buildListTool(state), input.ledgerTool]
	const runtime = createAgentRuntime({
		model: input.model,
		tools,
		systemPrompt:
			"You are an engineer working in a workspace. Use the tools to read the workspace and to record work in the task-work ledger. " +
			"Every work-ledger mutation must send expectedRevision = the token from the ledger instruction or the last ledger result.",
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
				// injection seam. Identical in both arms.
				const instruction = renderActiveObjectiveInstruction({
					snapshot: input.coordinator.model(),
					engineeringRevision: input.coordinator.engineeringRevisionValue(),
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
				input.measurements.toolCalls.push({ name: context.tool.name, phase: input.phase })
				if (context.tool.name === "task_work_ledger") {
					const record = (context.input ?? {}) as Record<string, unknown>
					const operation = record.operation
					// The OUTCOME, not just the request: a checkpoint that was
					// REFUSED (e.g. a stale revision token) is not a persisted
					// checkpoint, and the two must never be conflated.
					const outcome = readOutcome(context.result)
					input.measurements.ledgerCalls.push({
						operation: typeof operation === "string" ? operation : "unknown",
						phase: input.phase,
						itemId: typeof record.itemId === "string" ? record.itemId : null,
						complete: record.complete === true,
						summaryChars:
							typeof record.summary === "string" ? record.summary.length : null,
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
		input.measurements.phaseElapsedMs[input.phase] = elapsedMs
		const reasoning = result.usage?.reasoningTokenCount
		if (typeof reasoning === "number") {
			input.measurements.reasoningTokens = (input.measurements.reasoningTokens ?? 0) + reasoning
		} else {
			input.measurements.usageMissing = true
		}
		return {
			phase: input.phase,
			elapsedMs,
			iterations: result.iterations,
			status: result.status,
			outputText: result.outputText ?? "",
		}
	} catch (error) {
		const elapsedMs = Date.now() - started
		input.measurements.phaseElapsedMs[input.phase] = elapsedMs
		return {
			phase: input.phase,
			elapsedMs,
			iterations: 0,
			status: "error",
			outputText: "",
			error: (error as Error).message,
		}
	}
}

// ---------------------------------------------------------------------------
// The arm.
//
// The two arms differ ONLY in the phase-B instruction block. Everything else
// — model, route, reasoning setting, task, acceptance criteria, quantum,
// output ceiling, workspace fixture — is identical.
// ---------------------------------------------------------------------------

interface ArmReport {
	readonly arm: string
	readonly accepted: boolean
	readonly acceptanceOutput: string
	readonly elapsedMs: number
	readonly phases: PhaseResult[]
	readonly providerAttempts: number
	readonly wireObservationCount: number
	readonly wireReasoningEfforts: string[]
	readonly wireOutputTokenLimits: number[]
	readonly reasoningTokens: number | null
	readonly usageMissing: boolean
	readonly readInvocations: number
	readonly reconInvocations: number
	readonly repeatedUnchangedReads: number
	readonly ledgerCalls: Array<{ operation: string; phase: string }>
	readonly checkpointCalls: number
	readonly checkpointElapsedShare: number
	readonly toolCallCount: number
	readonly checkpointSummary: string | null
	readonly itemStates: Record<string, string>
}

function countRepeatedUnchangedReads(reads: ReadObservation[]): number {
	let repeated = 0
	for (let i = 0; i < reads.length; i++) {
		for (let j = 0; j < i; j++) {
			const earlier = reads[j]
			const later = reads[i]
			if (
				earlier.path === later.path &&
				earlier.startLine === later.startLine &&
				earlier.endLine === later.endLine &&
				earlier.contentHash === later.contentHash
			) {
				repeated += 1
				break
			}
		}
	}
	return repeated
}

async function runArm(arm: string, apiKey: string): Promise<ArmReport> {
	const workspaceRoot = join(OUT_DIR, `workspace-${arm}`)
	const sessionsDir = join(OUT_DIR, `sessions-${arm}`)
	const sessionId = `kr01-${arm}`
	mkdirSync(OUT_DIR, { recursive: true })
	createFixture(workspaceRoot)

	const measurements = newMeasurements()
	const ledger = await openLedger(workspaceRoot, sessionsDir, sessionId)

	// The REAL wire-level reasoning observation seam. It carries ONLY the
	// reasoning-relevant control fields of the serialized body.
	const unregister = registerModelBehaviorWireReasoningObserver((observation) => {
		measurements.providerAttempts += 1
		measurements.wireObservations.push({ ...observation })
	})

	const gateway = createGateway({
		providerConfigs: [{ providerId: PROVIDER_ID, apiKey }],
	})
	const model = gateway.createAgentModel({ providerId: PROVIDER_ID, modelId: MODEL_ID })

	const phaseAPrompt = arm === "B" ? `${PHASE_A_PROMPT} ${ARM_B_RECORD_INSTRUCTION}` : PHASE_A_PROMPT
	const phaseA = await runPhase({
		phase: "A",
		prompt: phaseAPrompt,
		model,
		workspaceRoot,
		ledgerTool: scopeLedgerTool(ledger.tool, ITEM_A),
		coordinator: ledger.coordinator,
		measurements,
		sessionId: `${sessionId}-a`,
		activeItemId: ITEM_A,
	})

	const phaseBPrompt = arm === "B" ? `${PHASE_B_PROMPT_BASE} ${ARM_B_RETRIEVE_INSTRUCTION}` : PHASE_B_PROMPT_BASE
	const phaseB = await runPhase({
		phase: "B",
		prompt: phaseBPrompt,
		model,
		workspaceRoot,
		ledgerTool: scopeLedgerTool(ledger.tool, ITEM_B),
		coordinator: ledger.coordinator,
		measurements,
		sessionId: `${sessionId}-b`,
		activeItemId: ITEM_B,
	})

	unregister()

	// The EXECUTABLE acceptance criterion.
	const acceptance = spawnSync(process.execPath, ["check.mjs"], { cwd: workspaceRoot, encoding: "utf8" })
	const accepted = acceptance.status === 0

	const checkpointCalls = measurements.ledgerCalls.filter((call) => call.operation === "checkpoint")
	const inspectCalls = measurements.ledgerCalls.filter((call) => call.operation === "inspect")
	const snapshot = ledger.coordinator.model()
	const itemA = snapshot.items.find((item) => item.itemId === ITEM_A)
	const wireEfforts = measurements.wireObservations
		.map((observation) => observation.wireReasoningEffort)
		.filter((value): value is string => typeof value === "string")
	const wireLimits = measurements.wireObservations
		.map((observation) => observation.wireOutputTokenLimit)
		.filter((value): value is number => typeof value === "number")

	const totalElapsed = phaseA.elapsedMs + phaseB.elapsedMs
	const checkpointElapsedShare =
		totalElapsed === 0 ? 0 : measurements.phaseElapsedMs.B === undefined ? 0 : phaseB.elapsedMs / totalElapsed

	return {
		arm,
		accepted,
		acceptanceOutput: `${acceptance.stdout ?? ""}${acceptance.stderr ?? ""}`.trim(),
		elapsedMs: totalElapsed,
		phases: [phaseA, phaseB],
		providerAttempts: measurements.providerAttempts,
		wireObservationCount: measurements.wireObservations.length,
		wireReasoningEfforts: [...new Set(wireEfforts)],
		wireOutputTokenLimits: [...new Set(wireLimits)],
		reasoningTokens: measurements.reasoningTokens,
		usageMissing: measurements.usageMissing,
		readInvocations: measurements.reads.length,
		reconInvocations: measurements.reads.filter((read) => read.phase === "B").length,
		repeatedUnchangedReads: countRepeatedUnchangedReads(measurements.reads),
		ledgerCalls: measurements.ledgerCalls,
		checkpointCalls: checkpointCalls.length,
		checkpointElapsedShare,
		toolCallCount: measurements.toolCalls.length,
		checkpointSummary: itemA?.checkpoint?.summary ?? null,
		itemStates: Object.fromEntries(snapshot.items.map((item) => [item.itemId, item.state])),
		inspectCalls: inspectCalls.length,
	} as ArmReport
}

async function main(): Promise<void> {
	const secretsPath = arg("secrets") ?? `${process.env.HOME}/.cline/data/secrets.json`
	const secrets = JSON.parse(readFileSync(secretsPath, "utf8")) as Record<string, string>
	const apiKey =
		arg("api-key") ??
		process.env.OPENROUTER_API_KEY ??
		secrets.openRouterApiKey ??
		secrets.openAiApiKey ??
		""
	if (!apiKey) {
		throw new Error("No API key available for the harness")
	}
	mkdirSync(OUT_DIR, { recursive: true })
	const report = await runArm(ARM, apiKey)
	const outPath = join(OUT_DIR, `arm-${ARM}.json`)
	writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8")
	console.log(JSON.stringify({ arm: ARM, accepted: report.accepted, outPath }, null, 2))
}

await main()