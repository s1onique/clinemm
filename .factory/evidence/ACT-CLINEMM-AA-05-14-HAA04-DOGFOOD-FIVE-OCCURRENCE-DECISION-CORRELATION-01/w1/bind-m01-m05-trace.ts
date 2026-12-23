/**
 * ACT-CLINEMM-AA-05-14-HAA04-DOGFOOD-FIVE-OCCURRENCE-DECISION-CORRELATION-01
 * W0/W1 — screenshot key -> exact occurrence binding for the frozen M01..M05 cohort.
 *
 * Reads the operator-supplied incident session trace (read-only) and binds each
 * frozen screenshot key to ONE occurrence identity (tool_use id) plus the digest
 * of its command payload. It exports NO command output, NO raw path, NO
 * environment, NO credential: digests, identifiers and timestamps only.
 *
 * Usage: bun bind-m01-m05-trace.ts <messages.json> <out.json>
 */
import { createHash } from "node:crypto"
import * as fs from "node:fs"

const MESSAGES_PATH = process.argv[2]
const OUT_PATH = process.argv[3]

if (!MESSAGES_PATH || !OUT_PATH) {
	console.error("usage: bun bind-m01-m05-trace.ts <messages.json> <out.json>")
	process.exit(2)
}

type Block = { type?: string; id?: string; name?: string; input?: unknown; tool_use_id?: string; content?: unknown; text?: string }
type Message = { id?: string; role?: string; content?: Block[]; ts?: number }

const trace = JSON.parse(fs.readFileSync(MESSAGES_PATH, "utf8")) as {
	messages: Message[]
	origin?: Record<string, unknown>
	sessionId?: string
}
const messages = trace.messages

/**
 * The frozen cohort. `screenshot` is the operator clock label in the screenshot
 * filename, expressed on the machine's local zone (Europe/Moscow, UTC+3, read
 * from /etc/localtime on the observation host). The label is NOT an authority;
 * it is used ONLY as the containment probe described below.
 */
const COHORT = [
	{ key: "M01", screenshot: "Screenshot 2026-12-23 at 08.20.58", elapsedLabel: "00:14" },
	{ key: "M02", screenshot: "Screenshot 2026-12-23 at 08.21.04", elapsedLabel: "00:20" },
	{ key: "M03", screenshot: "Screenshot 2026-12-23 at 08.21.11", elapsedLabel: "00:27" },
	{ key: "M04", screenshot: "Screenshot 2026-12-23 at 08.21.29", elapsedLabel: "00:45" },
	{ key: "M05", screenshot: "Screenshot 2026-12-23 at 08.21.35", elapsedLabel: "00:51" },
] as const

/** Local (Europe/Moscow = UTC+3) -> epoch ms. */
function localLabelToEpochMs(label: string): number {
	const m = /^(\d{2})\.(\d{2})\.(\d{2})$/.exec(label)
	if (!m) throw new Error(`bad clock label: ${label}`)
	return Date.UTC(2026, 11, 23, Number(m[1]) - 3, Number(m[2]), Number(m[3]))
}

function sha256(value: string): string {
	return createHash("sha256").update(value, "utf8").digest("hex")
}

function iso(ts: number | undefined): string | null {
	return typeof ts === "number" ? new Date(ts).toISOString() : null
}

/** Collect every run_commands occurrence: tool_use + its first matching tool_result. */
type Occurrence = {
	messageIndex: number
	toolUseId: string
	toolName: string
	payloadDigest: string
	useTs: number
	resultTs: number | null
	resultMessageIndex: number | null
	resultSuccessFlag: boolean | null
	resultRecordCount: number | null
}

const occurrences: Occurrence[] = []
const resultsByToolUseId = new Map<string, { messageIndex: number; ts: number | undefined; block: Block }>()

for (let i = 0; i < messages.length; i++) {
	const m = messages[i]
	for (const b of m.content ?? []) {
		if (b?.type === "tool_result" && typeof b.tool_use_id === "string") {
			if (!resultsByToolUseId.has(b.tool_use_id)) {
				resultsByToolUseId.set(b.tool_use_id, { messageIndex: i, ts: m.ts, block: b })
			}
		}
	}
}

for (let i = 0; i < messages.length; i++) {
	const m = messages[i]
	for (const b of m.content ?? []) {
		if (b?.type !== "tool_use") continue
		if (b.name !== "run_commands") continue
		const bound = resultsByToolUseId.get(String(b.id))
		let successFlag: boolean | null = null
		let recordCount: number | null = null
		if (bound && Array.isArray(bound.block.content)) {
			const records = bound.block.content as Array<{ success?: unknown }>
			recordCount = records.length
			successFlag = records.length > 0 && records.every((r) => r && r.success === true)
		}
		occurrences.push({
			messageIndex: i,
			toolUseId: String(b.id),
			toolName: String(b.name),
			payloadDigest: sha256(JSON.stringify(b.input ?? null)),
			useTs: Number(m.ts),
			resultTs: bound?.ts ?? null,
			resultMessageIndex: bound?.messageIndex ?? null,
			resultSuccessFlag: successFlag,
			resultRecordCount: recordCount,
		})
	}
}

/** The header elapsed counter is derived from the first assistant message. */
const firstAssistant = messages.find((m) => m.role === "assistant" && typeof m.ts === "number")
const firstAssistantTs = firstAssistant?.ts ?? null

const rows = COHORT.map((entry) => {
	const pendingAt = localLabelToEpochMs(entry.screenshot.slice("Screenshot 2026-12-23 at ".length))
	const containing = occurrences.filter((o) => {
		const end = o.resultTs ?? Number.POSITIVE_INFINITY
		return o.useTs <= pendingAt && pendingAt <= end
	})
	const headerElapsedPredictedMs = firstAssistantTs === null ? null : pendingAt - firstAssistantTs
	const predictedLabel =
		headerElapsedPredictedMs === null
			? null
			: (() => {
					const s = Math.round(headerElapsedPredictedMs / 1000)
					return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
				})()
	const bound = containing.length === 1 ? containing[0] : null
	return {
		key: entry.key,
		screenshot_label: entry.screenshot,
		screenshot_clock_label_local: entry.screenshot.slice(-8),
		screenshot_pending_epoch_ms: pendingAt,
		screenshot_pending_utc: iso(pendingAt),
		elapsed_label_from_screenshot: entry.elapsedLabel,
		elapsed_label_predicted_from_trace: predictedLabel,
		elapsed_label_matches: predictedLabel === entry.elapsedLabel,
		containment_candidates: containing.length,
		occurrence_identity: bound
			? {
					tool_use_id: bound.toolUseId,
					message_index: bound.messageIndex,
					result_message_index: bound.resultMessageIndex,
					payload_digest_sha256: bound.payloadDigest,
					use_utc: iso(bound.useTs),
					result_utc: iso(bound.resultTs ?? undefined),
					pending_to_result_ms: bound.resultTs === null ? null : bound.resultTs - bound.useTs,
					result_record_count: bound.resultRecordCount,
					result_success_flag: bound.resultSuccessFlag,
				}
			: null,
	}
})

const out = {
	schema: "aa0514.m01-m05-occurrence-binding.v1",
	act_id: "ACT-CLINEMM-AA-05-14-HAA04-DOGFOOD-FIVE-OCCURRENCE-DECISION-CORRELATION-01",
	trace: {
		session_id: trace.sessionId ?? null,
		origin: trace.origin ?? null,
		message_count: messages.length,
		first_assistant_utc: iso(firstAssistantTs ?? undefined),
	},
	method: {
		binding_rule:
			"a screenshot key binds to the unique run_commands occurrence whose tool_use -> tool_result window contains the screenshot's pending clock label (local zone Europe/Moscow, UTC+3, read from /etc/localtime); containment is corroborated by the header elapsed counter being reproduced from the first assistant message timestamp",
		privacy:
			"no command output, raw path, environment value, credential, or unrelated session data is exported; only identifiers, timestamps and SHA-256 digests of the command payload",
	},
	cohort: rows,
	distinct_occurrence_identities: new Set(
		rows.map((r) => r.occurrence_identity?.tool_use_id).filter((v): v is string => typeof v === "string"),
	).size,
	all_keys_bound_uniquely: rows.every((r) => r.occurrence_identity !== null && r.containment_candidates === 1),
	all_elapsed_labels_match: rows.every((r) => r.elapsed_label_matches),
}

fs.writeFileSync(OUT_PATH, JSON.stringify(out, null, 1) + "\n", "utf8")
console.log(
	JSON.stringify(
		{
			out: OUT_PATH,
			distinct: out.distinct_occurrence_identities,
			all_bound: out.all_keys_bound_uniquely,
			all_elapsed: out.all_elapsed_labels_match,
		},
		null,
		1,
	),
)
