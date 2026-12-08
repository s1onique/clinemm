#!/usr/bin/env bun
/**
 * ACT-CLINEMM-FACTORY-ECONOMICS-01-CORRECTION-01 — W2 OFFLINE AMPLIFICATION PROBE.
 *
 * Question: does repeated command/governance execution against UNCHANGED relevant state
 * materially contribute to the highest-cost historical sessions?
 *
 * This is a bounded read-only probe over ALREADY PERSISTED surfaces. It writes nothing
 * except its optional `--out` report, imports no production module, and calls no model.
 *
 * Surfaces read (all present before this ACT):
 *   - <clineData>/sessions/<sid>/<sid>.messages.json   tool_use inputs + exactly-joined
 *                                                     tool_result blocks (tool_use_id)
 *   - <clineData>/usage-observability/*.json          per-attempt usage (cost estimate)
 *
 * ## What it refuses to claim
 *
 * A repeated COMMAND TEXT is not waste. Identical text can be a legitimate re-verification
 * after a source change, and a `command_status` poll of a still-running job is HOW waiting
 * is implemented. The probe therefore classifies every repeat against what actually changed
 * between the two calls — an applied source mutation, a ledger progress advance, or a
 * change in the observed output — and keeps everything it cannot defend as `UNKNOWN`.
 *
 * Only `PROVEN_REDUNDANT` contributes to the avoidable lower bound. Candidate amplification
 * (`REPEATED_WITHOUT_OBSERVED_PROGRESS`) is reported SEPARATELY from proven waste.
 *
 * Run:
 *   bun factory/scripts/economics/amplification-probe.ts --summary
 *   bun factory/scripts/economics/amplification-probe.ts --out /tmp/amp.json
 */

import { mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import path from "node:path"

/** The classification vocabulary required by the ACT. */
export const FINDING_CLASSES = [
	"DISTINCT_PRODUCTIVE",
	"REPEATED_WITH_NEW_EVIDENCE",
	"REPEATED_WITHOUT_OBSERVED_PROGRESS",
	"PROVEN_REDUNDANT",
	"UNKNOWN",
] as const

export type FindingClass = (typeof FINDING_CLASSES)[number]

/** Families of repetition this probe can identify EXACTLY from the capture. */
export const REPEAT_KINDS = ["command", "jobPoll", "ledger"] as const
export type RepeatKind = (typeof REPEAT_KINDS)[number]

interface ContentBlock {
	type?: string
	id?: string
	name?: string
	input?: unknown
	tool_use_id?: string
	content?: unknown
	is_error?: boolean
	text?: unknown
}

interface CapturedMessage {
	id?: string
	role?: string
	ts?: number
	metrics?: { inputTokens?: number; outputTokens?: number; cost?: number }
	content?: unknown
}

/** One recorded tool call with its EXACTLY joined result. */
export interface ToolCall {
	readonly id: string
	readonly name: string
	/** Stable canonical form of the recorded input, used as the repetition identity. */
	readonly canonicalInput: string
	readonly resultText: string
	readonly isError: boolean
	/** Index of the assistant message that issued the call. */
	readonly messageIndex: number
}

/** A repetition verdict for one occurrence of a repeated call. */
export interface RepeatVerdict {
	readonly kind: RepeatKind
	readonly identity: string
	readonly findingClass: FindingClass
	readonly reason: string
	readonly messageIndex: number
}

export interface SessionProbe {
	readonly sessionId: string
	readonly messages: number
	readonly toolCalls: number
	readonly countsByKind: Record<RepeatKind, number>
	readonly verdicts: Record<FindingClass, number>
	/** Occurrences that are NOT the first of their identity (i.e. the repeats). */
	readonly repeats: number
	readonly provenRedundantTurns: number
	readonly nonProgressTurns: number
	/** Estimated cost of the turns that issued a PROVEN_REDUNDANT repeat. */
	readonly provenRedundantCostUsd: number
	readonly provenRedundantCostAttributed: boolean
	/** Estimated cost of the turns that issued a REPEATED_WITHOUT_OBSERVED_PROGRESS repeat. */
	readonly nonProgressCostUsd: number
	readonly nonProgressCostAttributed: boolean
	readonly unattributedTurns: number
	readonly findings: RepeatVerdict[]
	readonly notes: string[]
}

/** Stable JSON with sorted keys, so the same input always yields the same identity. */
export function canonicalize(value: unknown): string {
	if (value === null || typeof value !== "object") {
		return JSON.stringify(value) ?? "null"
	}
	if (Array.isArray(value)) {
		return `[${value.map(canonicalize).join(",")}]`
	}
	const entries = Object.entries(value as Record<string, unknown>).sort((a, b) => a[0].localeCompare(b[0]))
	return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalize(v)}`).join(",")}}`
}

/** Flatten a recorded tool result into comparable text. Numbers are preserved verbatim. */
export function resultTextOf(content: unknown): string {
	if (content === null || content === undefined) {
		return ""
	}
	if (typeof content === "string") {
		return content
	}
	return canonicalize(content)
}


/** Extract the ordered tool calls of one session, each with its exactly-joined result. */
export function extractToolCalls(messages: CapturedMessage[]): ToolCall[] {
	const results = new Map<string, { text: string; isError: boolean }>()
	messages.forEach((message) => {
		const content = message.content
		if (!Array.isArray(content)) {
			return
		}
		for (const block of content as ContentBlock[]) {
			if (!block || typeof block !== "object") {
				continue
			}
			if (block.type === "tool_result" && typeof block.tool_use_id === "string") {
				results.set(block.tool_use_id, {
					text: resultTextOf(block.content),
					isError: block.is_error === true,
				})
			}
		}
	})

	const calls: ToolCall[] = []
	messages.forEach((message, messageIndex) => {
		const content = message.content
		if (message.role !== "assistant" || !Array.isArray(content)) {
			return
		}
		for (const block of content as ContentBlock[]) {
			if (!block || typeof block !== "object" || block.type !== "tool_use") {
				continue
			}
			const id = typeof block.id === "string" ? block.id : `anon-${calls.length}`
			const result = results.get(id)
			calls.push({
				id,
				name: typeof block.name === "string" ? block.name : "unknown",
				canonicalInput: canonicalize(block.input),
				resultText: result?.text ?? "",
				isError: result?.isError ?? false,
				messageIndex,
			})
		}
	})
	return calls
}

/**
 * Commands whose result is a pure OBSERVATION of state (no execution effect). Only these can
 * ever be `PROVEN_REDUNDANT`: re-running a build or a test has an execution effect and can
 * legitimately be required even when its text repeats.
 */
const READ_ONLY_COMMAND_PATTERNS: readonly RegExp[] = [
	/^\s*git\s+(?:status|rev-parse|log|diff|show|branch|ls-files|remote)\b/,
	/^\s*(?:ls|cat|head|tail|wc|stat|file|find|pwd|echo|which)\b/,
	/^\s*(?:grep|rg|awk)\b/,
]

export function isReadOnlyCommandGroup(identity: string): boolean {
	const commands = [...identity.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) => match[1])
	if (commands.length === 0) {
		return false
	}
	return commands.every((command) =>
		command
			.split("&&")
			.map((part) => part.trim())
			.every((part) => part.length === 0 || READ_ONLY_COMMAND_PATTERNS.some((pattern) => pattern.test(part))),
	)
}

/** `run_commands` repetitions, classified against what actually changed between the calls. */
export function classifyCommandRepeats(calls: ToolCall[]): RepeatVerdict[] {
	const commandCalls = calls
		.map((call, index) => ({ call, index }))
		.filter(({ call }) => call.name === "run_commands" || call.name === "execute_command")
	const verdicts: RepeatVerdict[] = []

	for (let i = 1; i < commandCalls.length; i += 1) {
		const current = commandCalls[i]
		const previous = commandCalls
			.slice(0, i)
			.filter(({ call }) => call.canonicalInput === current.call.canonicalInput)
			.at(-1)
		if (!previous) {
			continue
		}
		const between = calls.slice(previous.index + 1, current.index)
		const ledgerChanged = between.some(
			(call) => call.name === "task_work_ledger" && call.resultText.length > 0 && call.resultText !== previous.call.resultText,
		)
		const mutationBetween = between.some(
			(call) => (call.name === "editor" || call.name === "write_to_file" || call.name === "apply_patch") && !call.isError,
		)
		const outputChanged = current.call.resultText !== previous.call.resultText
		const errorResolved = previous.call.isError && !current.call.isError

		let findingClass: FindingClass
		let reason: string
		if (outputChanged) {
			findingClass = "REPEATED_WITH_NEW_EVIDENCE"
			reason = "the repeated command produced a DIFFERENT recorded result"
		} else if (errorResolved) {
			findingClass = "REPEATED_WITH_NEW_EVIDENCE"
			reason = "the repeat turned a recorded tool error into a success"
		} else if (mutationBetween) {
			findingClass = "UNKNOWN"
			reason =
				"a source mutation was applied between the two calls, so re-observation may be legitimate and redundancy is not provable"
		} else if (ledgerChanged) {
			findingClass = "UNKNOWN"
			reason = "a ledger operation returned a different result between the two calls, so the governing state changed"
		} else if (current.call.isError && previous.call.isError) {
			findingClass = "REPEATED_WITHOUT_OBSERVED_PROGRESS"
			reason = "both calls failed with the identical recorded error and nothing changed between them"
		} else if (isReadOnlyCommandGroup(current.call.canonicalInput)) {
			findingClass = "PROVEN_REDUNDANT"
			reason =
				"a read-only observation of unchanged state with a byte-identical result, and no mutation and no ledger advance between the calls"
		} else {
			findingClass = "REPEATED_WITHOUT_OBSERVED_PROGRESS"
			reason =
				"identical command and identical recorded result with no mutation and no ledger advance, but the command has an execution effect so redundancy is not proven"
		}

		verdicts.push({
			kind: "command",
			identity: current.call.canonicalInput.slice(0, 220),
			findingClass,
			reason,
			messageIndex: current.call.messageIndex,
		})
	}
	return verdicts
}

/**
 * `command_status` polls, classified per observed JOB.
 *
 * A poll of a still-running job that returns no new output is HOW waiting is implemented, so
 * it is never `PROVEN_REDUNDANT` — it is only non-progress. A poll that returns the SAME
 * TERMINAL observation twice is genuinely redundant: the information was already delivered.
 * `elapsedMs` / `deadlineRemainingMs` advance on every poll and are therefore excluded from
 * the signature; a poll can differ in text and still say exactly the same thing.
 */
export function pollSignature(resultText: string): string {
	let parsed: unknown
	try {
		parsed = JSON.parse(resultText)
	} catch {
		return resultText
	}
	const entries = Array.isArray(parsed) ? parsed : [parsed]
	return canonicalize(
		entries.map((entry) => {
			if (!entry || typeof entry !== "object") {
				return entry
			}
			const record = entry as Record<string, unknown>
			return {
				jobId: record.jobId ?? null,
				state: record.state ?? null,
				stdout: record.stdout ?? null,
				stderr: record.stderr ?? null,
				exitCode: record.exitCode ?? null,
				outputTruncated: record.outputTruncated ?? null,
			}
		}),
	)
}

function pollStateOf(signature: string): string {
	const match = /"state":("(?:[^"\\]|\\.)*"|null)/.exec(signature)
	return match ? match[1] : "unknown"
}

const TERMINAL_POLL_STATES = new Set([
	'"completed"',
	'"failed"',
	'"cancelled"',
	'"canceled"',
	'"exited"',
	'"killed"',
	'"timeout"',
	'"timed_out"',
])

export function classifyJobPollRepeats(calls: ToolCall[]): RepeatVerdict[] {
	const polls = calls
		.map((call, index) => ({ call, index }))
		.filter(({ call }) => call.name === "command_status" || call.name === "command_output")
	const verdicts: RepeatVerdict[] = []
	const lastSignatureByJob = new Map<string, { signature: string; index: number }>()

	for (let i = 0; i < polls.length; i += 1) {
		const current = polls[i]
		const jobId = /"jobId":"((?:[^"\\]|\\.)*)"/.exec(current.call.canonicalInput)?.[1] ?? "unknown-job"
		const signature = pollSignature(current.call.resultText)
		const previous = lastSignatureByJob.get(jobId)
		lastSignatureByJob.set(jobId, { signature, index: current.index })
		if (!previous) {
			continue
		}

		const previousState = pollStateOf(previous.signature)
		const currentState = pollStateOf(signature)

		let findingClass: FindingClass
		let reason: string
		if (previous.signature === signature) {
			if (TERMINAL_POLL_STATES.has(previousState)) {
				findingClass = "PROVEN_REDUNDANT"
				reason = `job ${jobId} had already reported its terminal state ${previousState}; this poll returned the identical terminal observation`
			} else {
				findingClass = "REPEATED_WITHOUT_OBSERVED_PROGRESS"
				reason = `job ${jobId} was still ${currentState} and the poll returned no new output; this is the waiting mechanism, not proven waste`
			}
		} else if (previousState !== currentState) {
			findingClass = "DISTINCT_PRODUCTIVE"
			reason = `job ${jobId} advanced from ${previousState} to ${currentState}`
		} else {
			findingClass = "REPEATED_WITH_NEW_EVIDENCE"
			reason = `job ${jobId} stayed ${currentState} but the captured output changed`
		}

		verdicts.push({
			kind: "jobPoll",
			identity: `job:${jobId}`,
			findingClass,
			reason,
			messageIndex: current.call.messageIndex,
		})
	}
	return verdicts
}

/** `task_work_ledger` repetitions: an identical result means nothing advanced. */
export function classifyLedgerRepeats(calls: ToolCall[]): RepeatVerdict[] {
	const ledgerCalls = calls
		.map((call, index) => ({ call, index }))
		.filter(({ call }) => call.name === "task_work_ledger")
	const verdicts: RepeatVerdict[] = []
	const lastByIdentity = new Map<string, { resultText: string; index: number }>()

	for (let i = 0; i < ledgerCalls.length; i += 1) {
		const current = ledgerCalls[i]
		const previous = lastByIdentity.get(current.call.canonicalInput)
		lastByIdentity.set(current.call.canonicalInput, {
			resultText: current.call.resultText,
			index: current.index,
		})
		if (!previous) {
			continue
		}
		const identical = previous.resultText === current.call.resultText && current.call.resultText.length > 0
		verdicts.push({
			kind: "ledger",
			identity: current.call.canonicalInput.slice(0, 180),
			findingClass: identical ? "REPEATED_WITHOUT_OBSERVED_PROGRESS" : "DISTINCT_PRODUCTIVE",
			reason: identical
				? "the ledger returned a byte-identical result, so no revision, obligation or quantum state advanced"
				: "the ledger result changed, so a revision or obligation state advanced",
			messageIndex: current.call.messageIndex,
		})
	}
	return verdicts
}

export interface ProbeReport {
	readonly schemaVersion: 1
	readonly generatedAt: string
	readonly clineDataDir: string
	readonly selection: string
	readonly cohort: string[]
	readonly sessions: SessionProbe[]
	readonly totals: {
		readonly repeats: number
		readonly verdicts: Record<FindingClass, number>
		readonly provenRedundantTurns: number
		readonly nonProgressTurns: number
		readonly provenRedundantCostUsd: number
		readonly nonProgressCostUsd: number
		readonly provenRedundantCostComplete: boolean
		readonly nonProgressCostComplete: boolean
	}
	readonly limitations: string[]
}

async function readJson<T>(file: string): Promise<T | null> {
	try {
		return JSON.parse(await readFile(file, "utf8")) as T
	} catch {
		return null
	}
}

async function listDir(dir: string): Promise<string[]> {
	try {
		return await readdir(dir)
	} catch {
		return []
	}
}

interface UsageObservabilityRecord {
	sessionId?: string
	clineUsage?: { inputTokens?: number | null; outputTokens?: number | null; totalCost?: number | null } | null
}

export async function runAmplificationProbe(options: {
	clineDataDir: string
	sessionIds?: string[]
	limit?: number
	now?: Date
}): Promise<ProbeReport> {
	const limit = options.limit ?? 12
	const sessionsDir = path.join(options.clineDataDir, "sessions")
	const usageDir = path.join(options.clineDataDir, "usage-observability")
	const usageFiles = (await listDir(usageDir)).filter((file) => file.endsWith(".usage-observability.json"))

	const usageBySession = new Map<
		string,
		{ inputTokens: number | null; outputTokens: number | null; totalCost: number | null }[]
	>()
	for (const file of usageFiles) {
		const raw = await readJson<UsageObservabilityRecord>(path.join(usageDir, file))
		if (!raw || typeof raw.sessionId !== "string") {
			continue
		}
		const bucket = usageBySession.get(raw.sessionId) ?? []
		bucket.push({
			inputTokens: typeof raw.clineUsage?.inputTokens === "number" ? raw.clineUsage.inputTokens : null,
			outputTokens: typeof raw.clineUsage?.outputTokens === "number" ? raw.clineUsage.outputTokens : null,
			totalCost: typeof raw.clineUsage?.totalCost === "number" ? raw.clineUsage.totalCost : null,
		})
		usageBySession.set(raw.sessionId, bucket)
	}

	// Cohort: explicitly supplied ids, otherwise the top-N by estimated cost — the same
	// cost-ranked rule the analyzer uses, so both artifacts describe the same executions.
	let cohort: string[]
	if (options.sessionIds && options.sessionIds.length > 0) {
		cohort = options.sessionIds.slice(0, limit)
	} else {
		const ranked = [...usageBySession.entries()]
			.map(([sessionId, records]) => ({
				sessionId,
				cost: records.reduce((sum, record) => sum + (record.totalCost ?? 0), 0),
			}))
			.sort((a, b) => b.cost - a.cost)
		cohort = ranked.slice(0, limit).map((entry) => entry.sessionId)
	}

	const sessions: SessionProbe[] = []
	for (const sessionId of cohort) {
		const messagesRaw = await readJson<{ messages?: CapturedMessage[] }>(
			path.join(sessionsDir, sessionId, `${sessionId}.messages.json`),
		)
		const messages = Array.isArray(messagesRaw?.messages) ? messagesRaw.messages : []
		sessions.push(
			probeSession({
				sessionId,
				messages,
				usage: usageBySession.get(sessionId) ?? [],
			}),
		)
	}

	const verdictTotals: Record<FindingClass, number> = {
		DISTINCT_PRODUCTIVE: 0,
		REPEATED_WITH_NEW_EVIDENCE: 0,
		REPEATED_WITHOUT_OBSERVED_PROGRESS: 0,
		PROVEN_REDUNDANT: 0,
		UNKNOWN: 0,
	}
	for (const session of sessions) {
		for (const findingClass of FINDING_CLASSES) {
			verdictTotals[findingClass] += session.verdicts[findingClass]
		}
	}

	return {
		schemaVersion: 1,
		generatedAt: (options.now ?? new Date()).toISOString(),
		clineDataDir: options.clineDataDir,
		selection:
			options.sessionIds && options.sessionIds.length > 0
				? "explicit sessionIds"
				: `top ${limit} sessions by estimated cost (same rule as the economic analyzer)`,
		cohort,
		sessions,
		totals: {
			repeats: sessions.reduce((sum, session) => sum + session.repeats, 0),
			verdicts: verdictTotals,
			provenRedundantTurns: sessions.reduce((sum, session) => sum + session.provenRedundantTurns, 0),
			nonProgressTurns: sessions.reduce((sum, session) => sum + session.nonProgressTurns, 0),
			provenRedundantCostUsd:
				Math.round(sessions.reduce((sum, session) => sum + session.provenRedundantCostUsd, 0) * 1e8) / 1e8,
			nonProgressCostUsd:
				Math.round(sessions.reduce((sum, session) => sum + session.nonProgressCostUsd, 0) * 1e8) / 1e8,
			provenRedundantCostComplete: sessions.every((session) => session.provenRedundantCostAttributed),
			nonProgressCostComplete: sessions.every((session) => session.nonProgressCostAttributed),
		},
		limitations: [
			"cost is an ESTIMATE (catalog-priced clineUsage.totalCost); no invoiced amount is present in any captured surface",
			"turn cost is attributed only where the numerical fingerprint is unique on both sides; unattributed turns are counted per session",
			"a repeated command whose governing state changed between the calls is UNKNOWN, never waste",
			"the probe compares recorded tool RESULTS to judge whether anything changed; it does not interpret them semantically",
			"Flight Recorder tool lifecycle events are absent from this corpus (no incident bundle exists), so no claim is made from them",
		],
	}
}

export function renderProbeSummary(report: ProbeReport): string {
	const money = (value: number) => `$${value.toFixed(6)}`
	const lines: string[] = []
	lines.push(`W2 offline amplification probe — ${report.generatedAt}`)
	lines.push(`source: ${report.clineDataDir}`)
	lines.push(`selection: ${report.selection} (${report.cohort.length} sessions)`)
	lines.push("")
	lines.push("session                     msgs calls  cmd  poll ledg  repeats PROVEN  cand  provenCost    candCost")
	for (const session of report.sessions) {
		const candidate = session.verdicts.REPEATED_WITHOUT_OBSERVED_PROGRESS
		lines.push(
			`${session.sessionId.padEnd(26)} ${String(session.messages).padStart(5)} ${String(session.toolCalls).padStart(5)} ` +
				`${String(session.countsByKind.command).padStart(4)} ${String(session.countsByKind.jobPoll).padStart(5)} ` +
				`${String(session.countsByKind.ledger).padStart(4)} ${String(session.repeats).padStart(8)} ` +
				`${String(session.verdicts.PROVEN_REDUNDANT).padStart(6)} ${String(candidate).padStart(5)} ` +
				`${money(session.provenRedundantCostUsd).padStart(12)} ${money(session.nonProgressCostUsd).padStart(12)}`,
		)
	}
	lines.push("")
	lines.push(`repeats=${report.totals.repeats}`)
	for (const findingClass of FINDING_CLASSES) {
		lines.push(`  ${findingClass.padEnd(36)} ${String(report.totals.verdicts[findingClass]).padStart(6)}`)
	}
	lines.push(
		`PROVEN redundant (avoidable lower bound): ${money(report.totals.provenRedundantCostUsd)} ` +
			`(every turn attributed: ${report.totals.provenRedundantCostComplete})`,
	)
	lines.push(
		`candidate amplification (NOT waste): ${money(report.totals.nonProgressCostUsd)} ` +
			`(every turn attributed: ${report.totals.nonProgressCostComplete})`,
	)
	lines.push("")
	lines.push("limitations (declared):")
	for (const limitation of report.limitations) {
		lines.push(`  - ${limitation}`)
	}
	return lines.join("\n")
}

function defaultClineDataDir(): string {
	return process.env.CLINE_DIR
		? path.join(process.env.CLINE_DIR, "data")
		: path.join(homedir(), ".vscodium-clinemm4", "cline-data")
}

async function main(argv: string[]): Promise<void> {
	const args = argv.slice(2)
	const getFlag = (name: string): string | undefined => {
		const index = args.indexOf(`--${name}`)
		return index >= 0 ? args[index + 1] : undefined
	}
	const clineDataDir = getFlag("cline-data") ?? defaultClineDataDir()
	const outFile = getFlag("out")
	const limitRaw = getFlag("sessions")
	const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 12
	const sessionFlag = getFlag("session")

	const report = await runAmplificationProbe({
		clineDataDir,
		limit: Number.isFinite(limit) && limit > 0 ? limit : 12,
		...(sessionFlag ? { sessionIds: sessionFlag.split(",") } : {}),
	})

	if (outFile) {
		await mkdir(path.dirname(outFile), { recursive: true })
		await writeFile(outFile, `${JSON.stringify(report, null, 2)}\n`, "utf8")
		process.stdout.write(`wrote ${outFile}\n`)
	}
	if (args.includes("--json")) {
		process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	} else {
		process.stdout.write(`${renderProbeSummary(report)}\n`)
	}
}

if (import.meta.main) {
	main(process.argv).catch((error: unknown) => {
		process.stderr.write(`amplification-probe failed: ${String(error)}\n`)
		process.exitCode = 1
	})
}

/**
 * Per-message estimated cost, attributed ONLY where the numerical fingerprint is unique on
 * BOTH sides (the same heuristic correlation the analyzer uses). An ambiguous or absent
 * fingerprint leaves the turn unattributed and is COUNTED, never defaulted to zero.
 */
export function attributeTurnCosts(params: {
	messages: CapturedMessage[]
	usage: { inputTokens: number | null; outputTokens: number | null; totalCost: number | null }[]
}): { costByMessageIndex: Map<number, number>; unattributed: number } {
	const key = (input: number, output: number, cost: number) => `${input}|${output}|${Math.round(cost * 1e6)}`
	const usageCounts = new Map<string, number>()
	const usageCost = new Map<string, number>()
	for (const record of params.usage) {
		if (record.inputTokens === null || record.outputTokens === null || record.totalCost === null) {
			continue
		}
		const k = key(record.inputTokens, record.outputTokens, record.totalCost)
		usageCounts.set(k, (usageCounts.get(k) ?? 0) + 1)
		usageCost.set(k, record.totalCost)
	}
	const messageCounts = new Map<string, number>()
	for (const message of params.messages) {
		if (message.role !== "assistant" || !message.metrics) {
			continue
		}
		const { inputTokens, outputTokens, cost } = message.metrics
		if (typeof inputTokens !== "number" || typeof outputTokens !== "number" || typeof cost !== "number") {
			continue
		}
		const k = key(inputTokens, outputTokens, cost)
		messageCounts.set(k, (messageCounts.get(k) ?? 0) + 1)
	}

	const costByMessageIndex = new Map<number, number>()
	let unattributed = 0
	params.messages.forEach((message, index) => {
		if (message.role !== "assistant" || !message.metrics) {
			return
		}
		const { inputTokens, outputTokens, cost } = message.metrics
		if (typeof inputTokens !== "number" || typeof outputTokens !== "number" || typeof cost !== "number") {
			unattributed += 1
			return
		}
		const k = key(inputTokens, outputTokens, cost)
		if ((usageCounts.get(k) ?? 0) === 1 && (messageCounts.get(k) ?? 0) === 1) {
			costByMessageIndex.set(index, usageCost.get(k) ?? cost)
		} else {
			unattributed += 1
		}
	})
	return { costByMessageIndex, unattributed }
}

/** Assemble one session's probe result. */
export function probeSession(params: {
	sessionId: string
	messages: CapturedMessage[]
	usage: { inputTokens: number | null; outputTokens: number | null; totalCost: number | null }[]
}): SessionProbe {
	const calls = extractToolCalls(params.messages)
	const verdicts = [
		...classifyCommandRepeats(calls),
		...classifyJobPollRepeats(calls),
		...classifyLedgerRepeats(calls),
	]

	const verdictCounts: Record<FindingClass, number> = {
		DISTINCT_PRODUCTIVE: 0,
		REPEATED_WITH_NEW_EVIDENCE: 0,
		REPEATED_WITHOUT_OBSERVED_PROGRESS: 0,
		PROVEN_REDUNDANT: 0,
		UNKNOWN: 0,
	}
	const countsByKind: Record<RepeatKind, number> = { command: 0, jobPoll: 0, ledger: 0 }
	for (const verdict of verdicts) {
		verdictCounts[verdict.findingClass] += 1
		countsByKind[verdict.kind] += 1
	}

	const { costByMessageIndex, unattributed } = attributeTurnCosts({
		messages: params.messages,
		usage: params.usage,
	})
	const provenRedundantMessages = new Set<number>()
	const nonProgressMessages = new Set<number>()
	for (const verdict of verdicts) {
		if (verdict.findingClass === "PROVEN_REDUNDANT") {
			provenRedundantMessages.add(verdict.messageIndex)
		}
		if (verdict.findingClass === "REPEATED_WITHOUT_OBSERVED_PROGRESS") {
			nonProgressMessages.add(verdict.messageIndex)
		}
	}
	const sumFor = (indices: Set<number>) => {
		let total = 0
		let attributed = 0
		let missing = 0
		for (const index of indices) {
			const cost = costByMessageIndex.get(index)
			if (cost === undefined) {
				missing += 1
			} else {
				total += cost
				attributed += 1
			}
		}
		return { total, attributed, missing }
	}
	const proven = sumFor(provenRedundantMessages)
	const nonProgress = sumFor(nonProgressMessages)

	return {
		sessionId: params.sessionId,
		messages: params.messages.length,
		toolCalls: calls.length,
		countsByKind,
		verdicts: verdictCounts,
		repeats: verdicts.length,
		provenRedundantTurns: provenRedundantMessages.size,
		nonProgressTurns: nonProgressMessages.size,
		provenRedundantCostUsd: Math.round(proven.total * 1e8) / 1e8,
		provenRedundantCostAttributed: proven.missing === 0,
		nonProgressCostUsd: Math.round(nonProgress.total * 1e8) / 1e8,
		nonProgressCostAttributed: nonProgress.missing === 0,
		unattributedTurns: unattributed,
		findings: verdicts,
		notes: [
			"a repeated COMMAND TEXT is never classified as waste on its own: every repeat is judged against mutations, ledger advances and changed output between the two calls",
			"a repeated POLL of a still-running job is the waiting mechanism and is never PROVEN_REDUNDANT",
			"only PROVEN_REDUNDANT contributes to the avoidable lower bound; REPEATED_WITHOUT_OBSERVED_PROGRESS is a CANDIDATE, reported separately",
			`turn cost is attributed only where the numerical fingerprint is unique on both sides; ${unattributed} assistant turn(s) are unattributed and counted, never defaulted to zero`,
		],
	}
}
