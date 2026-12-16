/**
 * ACT-CLINEMM-EAC-08-C1-EPISODE-SCOPED-PRESENTATION-01
 *
 * THE CORRECTED INVARIANT.
 *
 *   Non-authoritative does not mean superseded. Supersession requires an
 *   established lifecycle relationship inside ONE qualified completion episode.
 *
 * THE HISTORICAL DEFECT (F26 / F27). The restoration supersession predicate
 * (`committedCompletionProposalExists`) searched the COMPLETE transcript for any
 * other committed proposal and stamped the held row `supersededCompletionReport`
 * when it found one. Two consequences:
 *
 *   F26 — an episode-1 commit falsely superseded an episode-2 hold (and the
 *         reverse), because the search crossed episode boundaries;
 *   F27 — a proposal whose modern authority provenance is MISSING (incomplete
 *         history) is generic-withheld, not superseded, yet it was relabelled
 *         because some other proposal committed elsewhere.
 *
 * SHAPE DRIVEN HERE: the REAL historical reader `sdkMessagesToClineMessages`
 * (via `sdkMessagesToDisplayClineMessages`) over a transcript whose modern
 * authority records are the REAL production records built by
 * `buildCompletionProvenanceMessage` / `buildCompletionProvenanceHistoryMessage`.
 * The presenter is not re-implemented and the predicate is not extracted: the
 * assertions read `supersededCompletionReport` and
 * `isAuthoritativelyCompletedResult` off the reader's OWN emitted rows, i.e. the
 * classification production actually consumes.
 *
 * EVIDENCE LEVEL: REAL_READER_PRODUCTION_SEAM. The provenance RECORDS are
 * production-built (not hand-written payloads), and the lifecycle facts they
 * carry are the authority's own `state` values. This is not a live dogfood run.
 */

import {
	buildCompletionProvenanceHistoryMessage,
	buildCompletionProvenanceMessage,
	type CompletionProvenanceState,
} from "@cline/core"
import type { MessageWithMetadata } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { sdkMessagesToDisplayClineMessages } from "../sdk-task-history"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const SESSION_ID = "sess-eac08-c1"
const TASK_ID = "sess-eac08-c1"

interface Row {
	ts: number
	type: "say" | "ask"
	say?: string
	ask?: string
	text?: string
	partial?: boolean
	isAuthoritativelyCompletedResult?: boolean
	supersededCompletionReport?: boolean
}

interface TranscriptMessage {
	role: "user" | "assistant"
	content: Array<Record<string, unknown>>
	metadata?: Record<string, unknown>
}

type Transcript = TranscriptMessage[]

/** A genuine user turn: the incumbent production episode boundary. */
function userTurn(t: Transcript, text: string): void {
	t.push({ role: "user", content: [{ type: "text", text }] })
}

/** One completion proposal plus the tool_result that publishes its report. */
function proposal(t: Transcript, id: string, summary: string): void {
	t.push({ role: "assistant", content: [{ type: "tool_use", id, name: "submit_and_exit", input: { summary } }] })
	t.push({
		role: "user",
		content: [{ type: "tool_result", tool_use_id: id, content: [{ type: "text", text: "acknowledged" }] }],
	})
}

/** The REAL production durable per-proposal authority record. */
function provenance(t: Transcript, completionId: string, episodeEpoch: number, state: CompletionProvenanceState): void {
	t.push(
		buildCompletionProvenanceMessage({
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			completionId,
			episodeEpoch,
			state,
		}) as unknown as TranscriptMessage,
	)
}

/** The REAL production session-level modern-history activation boundary. */
function provenanceHistory(t: Transcript): void {
	t.push(buildCompletionProvenanceHistoryMessage({ sessionId: SESSION_ID, taskId: TASK_ID }) as unknown as TranscriptMessage)
}

/** The incumbent LEGACY hold marker (the pre-brand persisted form). */
function legacyHold(t: Transcript): void {
	t.push({
		role: "user",
		content: [
			{
				type: "text",
				text: "[runtime-control: completion_continuation_control] observe the terminal verification job before re-issuing completion",
			},
		],
		metadata: { runtimeAuthority: "host_runtime_control", kind: "completion_continuation_control" },
	})
}

/**
 * A MALFORMED modern record: it carries the host-authority trust boundary but its
 * payload cannot name a proposal (no `episodeEpoch`). Production must never read
 * it as positive authority.
 */
function malformedProvenance(t: Transcript, completionId: string): void {
	t.push({
		role: "user",
		content: [{ type: "text", text: "[runtime-control: completion_authority_provenance] undecodable record" }],
		metadata: {
			displayOnly: true,
			displayRole: "system",
			runtimeAuthority: "host_runtime_control",
			kind: "completion_authority_provenance",
			completionAuthorityProvenance: { completionId, state: "committed" },
		},
	})
}

/** The ACTUAL historical reader. */
function read(t: Transcript): Row[] {
	return sdkMessagesToDisplayClineMessages(t as unknown as MessageWithMetadata[], new MessageIdMinter(), {
		finalTurnCompleted: true,
		cwd: "/repo",
	}) as unknown as Row[]
}

const isFinalizedCompletion = (r: Row): boolean => r.say === "completion_result" && r.partial !== true
const completionRows = (rows: Row[]): Row[] => rows.filter(isFinalizedCompletion)
const authoritativelyCompleted = (r: Row | undefined): boolean => r?.isAuthoritativelyCompletedResult === true
const superseded = (r: Row | undefined): boolean => r?.supersededCompletionReport === true

function rowForText(rows: Row[], text: string): Row | undefined {
	return completionRows(rows).find((r) => r.text === text)
}

const REPORT_A = "Report A: the publication blocker is still open; this conclusion was withheld."
const REPORT_B = "Report B: the background results corroborate the evidence; delivery is concluded."
const REPORT_C = "Report C: delivery is concluded."

interface PresentationFacts {
	text: string
	authoritative: boolean
	superseded: boolean
}

function facts(rows: Row[], text: string): PresentationFacts {
	const row = rowForText(rows, text)
	return { text, authoritative: authoritativelyCompleted(row), superseded: superseded(row) }
}

function emit(name: string, payload: Record<string, unknown>): void {
	process.stdout.write(`[EAC-08-C1] ${name} ${JSON.stringify(payload)}\n`)
}

describe("EAC-08-C1 · C01 — episode-scoped historical presentation", () => {
	it("C01.2 (DISCRIMINATOR): a commit in episode 1 does NOT supersede a hold in episode 2", () => {
		const t: Transcript = []
		userTurn(t, "episode one request")
		proposal(t, "tc_a", REPORT_A)
		provenance(t, "tc_a", 1, "committed")
		userTurn(t, "episode two request")
		proposal(t, "tc_b", REPORT_B)
		provenance(t, "tc_b", 2, "held")

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("C01.2", { a, b })

		expect(a.authoritative).toBe(true)
		expect(a.superseded).toBe(false)
		expect(b.authoritative).toBe(false)
		// The hold belongs to a DIFFERENT episode than the commit: no supersession.
		expect(b.superseded).toBe(false)
	})

	it("C01.3 (DISCRIMINATOR): an unrelated commit in another episode does NOT supersede an earlier hold", () => {
		const t: Transcript = []
		userTurn(t, "episode one request")
		proposal(t, "tc_a", REPORT_A)
		provenance(t, "tc_a", 1, "held")
		userTurn(t, "episode two request")
		proposal(t, "tc_b", REPORT_B)
		provenance(t, "tc_b", 2, "committed")

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("C01.3", { a, b })

		expect(a.authoritative).toBe(false)
		expect(a.superseded).toBe(false)
		expect(b.authoritative).toBe(true)
		expect(b.superseded).toBe(false)
	})

	it("C01.1: a hold superseded by a commit in the SAME episode is a collapsed disclosure", () => {
		const t: Transcript = []
		userTurn(t, "single episode request")
		proposal(t, "tc_a", REPORT_A)
		provenance(t, "tc_a", 1, "held")
		proposal(t, "tc_b", REPORT_B)
		provenance(t, "tc_b", 1, "committed")

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("C01.1", { a, b })

		expect(a.authoritative).toBe(false)
		expect(a.superseded).toBe(true)
		expect(b.authoritative).toBe(true)
		expect(b.superseded).toBe(false)
		// Content conservation: the superseded report keeps its complete body.
		expect(rowForText(rows, REPORT_A)?.text).toBe(REPORT_A)
	})

	it("C01.4: a proposal that was held and LATER commits is authoritative, never superseded", () => {
		const t: Transcript = []
		userTurn(t, "single episode request")
		proposal(t, "tc_a", REPORT_A)
		provenance(t, "tc_a", 1, "held")
		provenance(t, "tc_a", 1, "committed")

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		emit("C01.4", { a })

		expect(a.authoritative).toBe(true)
		expect(a.superseded).toBe(false)
	})

	it("C01.5 (DISCRIMINATOR): missing authority provenance cannot invent supersession", () => {
		const t: Transcript = []
		// The modern era opens BEFORE the first proposal, and proposal A carries NO
		// per-proposal record: its authority is INCOMPLETE (unknown) — not a decision
		// to hold, and not superseded by a later episode's commit.
		provenanceHistory(t)
		userTurn(t, "episode one request")
		proposal(t, "tc_a", REPORT_A)
		userTurn(t, "episode two request")
		proposal(t, "tc_b", REPORT_B)
		provenance(t, "tc_b", 2, "committed")

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("C01.5", { a, b })

		expect(a.authoritative).toBe(false)
		// Incomplete provenance is NOT positive supersession evidence.
		expect(a.superseded).toBe(false)
		expect(b.authoritative).toBe(true)
		expect(b.superseded).toBe(false)
	})

	it("C01.6: two holds are superseded by the episode's commit; the commit is authoritative", () => {
		const t: Transcript = []
		userTurn(t, "single episode request")
		proposal(t, "tc_a", REPORT_A)
		provenance(t, "tc_a", 1, "held")
		proposal(t, "tc_b", REPORT_B)
		provenance(t, "tc_b", 1, "held")
		proposal(t, "tc_c", REPORT_C)
		provenance(t, "tc_c", 1, "committed")

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		const c = facts(rows, REPORT_C)
		emit("C01.6", { a, b, c })

		expect(a.superseded).toBe(true)
		expect(b.superseded).toBe(true)
		expect(c.authoritative).toBe(true)
		expect(c.superseded).toBe(false)
		// Every original report body is retained.
		expect(completionRows(rows).filter((r) => typeof r.text === "string" && r.text.length > 0)).toHaveLength(3)
	})

	it("C01.7: two independently committed episodes both stay authoritative", () => {
		const t: Transcript = []
		userTurn(t, "episode one request")
		proposal(t, "tc_a", REPORT_A)
		provenance(t, "tc_a", 1, "committed")
		userTurn(t, "episode two request")
		proposal(t, "tc_b", REPORT_B)
		provenance(t, "tc_b", 2, "committed")

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("C01.7", { a, b })

		expect(a.authoritative).toBe(true)
		expect(b.authoritative).toBe(true)
		expect(a.superseded || b.superseded).toBe(false)
	})

	it("C01.8: mixed legacy and modern history conserves legitimate authority", () => {
		const t: Transcript = []
		userTurn(t, "legacy episode request")
		proposal(t, "tc_legacy", REPORT_A)
		// The modern era opens AFTER the legacy completion: it predates the boundary
		// and keeps the incumbent qualified legacy classification.
		provenanceHistory(t)
		userTurn(t, "modern episode request")
		proposal(t, "tc_modern", REPORT_B)
		provenance(t, "tc_modern", 2, "held")

		const rows = read(t)
		const legacy = facts(rows, REPORT_A)
		const modern = facts(rows, REPORT_B)
		emit("C01.8", { legacy, modern })

		expect(legacy.authoritative).toBe(true)
		expect(legacy.superseded).toBe(false)
		expect(modern.authoritative).toBe(false)
		expect(modern.superseded).toBe(false)
	})

	it("C01.9: a malformed modern record withholds authority but never manufactures supersession", () => {
		const t: Transcript = []
		userTurn(t, "episode one request")
		proposal(t, "tc_x", REPORT_A)
		// The undecodable record cannot name a proposal: it may only WITHHOLD the
		// nearest eligible prior completion (the incumbent correlation), never grant
		// authority and never claim supersession.
		malformedProvenance(t, "tc_x")
		userTurn(t, "episode two request")
		proposal(t, "tc_b", REPORT_B)
		provenance(t, "tc_b", 2, "committed")

		const rows = read(t)
		const x = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("C01.9", { x, b })

		expect(x.authoritative).toBe(false)
		expect(x.superseded).toBe(false)
		expect(b.authoritative).toBe(true)
	})

	it("C01.10: identical report bodies with distinct identities are attributed structurally", () => {
		const t: Transcript = []
		userTurn(t, "single episode request")
		proposal(t, "tc_a", REPORT_A)
		provenance(t, "tc_a", 1, "held")
		proposal(t, "tc_b", REPORT_A)
		provenance(t, "tc_b", 1, "committed")

		const rows = completionRows(read(t))
		emit("C01.10", {
			rows: rows.map((r) => ({
				authoritative: authoritativelyCompleted(r),
				superseded: superseded(r),
				text: (r.text ?? "").slice(0, 8),
			})),
		})

		expect(rows).toHaveLength(2)
		expect(rows[0]?.text).toBe(REPORT_A)
		expect(rows[1]?.text).toBe(REPORT_A)
		// Identity, never text: the first is the superseded disclosure, the second
		// is the authoritative settlement of the same episode.
		expect(superseded(rows[0])).toBe(true)
		expect(authoritativelyCompleted(rows[0])).toBe(false)
		expect(authoritativelyCompleted(rows[1])).toBe(true)
		expect(superseded(rows[1])).toBe(false)
	})

	it("C01.LEGACY: a legacy hold superseded by a legacy commit in the SAME episode stays a supersession", () => {
		const t: Transcript = []
		userTurn(t, "single episode request")
		proposal(t, "tc_a", REPORT_A)
		legacyHold(t)
		proposal(t, "tc_b", REPORT_B)

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("C01.LEGACY", { a, b })

		expect(a.authoritative).toBe(false)
		expect(a.superseded).toBe(true)
		expect(b.authoritative).toBe(true)
	})

	it("C01.LEGACY-ISOLATION: a legacy hold is not superseded by a commit in a LATER episode", () => {
		const t: Transcript = []
		userTurn(t, "episode one request")
		proposal(t, "tc_a", REPORT_A)
		legacyHold(t)
		userTurn(t, "episode two request")
		proposal(t, "tc_b", REPORT_B)

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("C01.LEGACY-ISOLATION", { a, b })

		expect(a.authoritative).toBe(false)
		expect(a.superseded).toBe(false)
		expect(b.authoritative).toBe(true)
	})
})

/**
 * ACT-CLINEMM-EAC-09-COMBINED-OPERATOR-DOGFOOD-QUALIFICATION-01 · W0
 *
 * THE RESIDUAL LEGACY-FALLBACK CONCERN (source-derived; no live defect claimed).
 *
 * The supersession classifier's LEGACY branch is guarded by
 *
 *     if (modernProvenanceByIdentity.size > 0) return false
 *
 * i.e. "no DECODED per-proposal modern record exists, therefore this is a purely
 * legacy transcript". An empty decoded map does not establish that. It may also
 * mean a modern activation boundary followed by a MISSING proposal record, or
 * undecodable modern records only, or an interrupted modern persistence pass.
 * In those histories the legacy positional episode identity is a DIFFERENT
 * vocabulary from the modern one, so a recordless proposal could be labelled
 * "superseded" by a commitment the durable evidence never established.
 *
 * L01..L05 discriminate exactly that. L01 and L02 differ ONLY in the genuine
 * user-turn partition: L01 can be satisfied by the episode partition alone, so
 * L02 is the witness that isolates the fallback condition. L04 and L05 are the
 * positive controls: the legitimate same-episode supersession must be conserved
 * in both the legacy and the modern vocabulary.
 *
 * EVIDENCE LEVEL: REAL_PRODUCTION_SEAM (controlled historical reader fixtures),
 * not live incidents.
 */
describe("EAC-09 · W0 — residual legacy-fallback entry discriminator", () => {
	/**
	 * FIXTURE VALIDITY: the population of DECODABLE per-proposal modern records.
	 * Structural, so a "malformed only" fixture is proven to carry no valid
	 * record before its absence is interpreted as a legacy history.
	 */
	const decodedProvenanceRecords = (t: Transcript): TranscriptMessage[] =>
		t.filter((m) => {
			if (m.metadata?.kind !== "completion_authority_provenance") return false
			const payload = m.metadata?.completionAuthorityProvenance as { episodeEpoch?: unknown } | undefined
			return payload !== undefined && payload.episodeEpoch !== undefined
		})

	it("L01: legacy commitment + modern activation + recordless proposal in a LATER episode → no supersession", () => {
		const t: Transcript = []
		userTurn(t, "episode one request")
		proposal(t, "tc_a", REPORT_A)
		// The modern era opens AFTER A's durable result, so A is pre-activation and
		// keeps the incumbent qualified legacy classification.
		provenanceHistory(t)
		// A genuine user turn partitions B into its own episode.
		userTurn(t, "episode two request")
		// B is a MODERN proposal whose per-proposal record is MISSING.
		proposal(t, "tc_b", REPORT_B)

		expect(decodedProvenanceRecords(t)).toHaveLength(0)

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("L01", { a, b })

		// The rows must exist before an absent marker is read as `false`.
		expect(rowForText(rows, REPORT_A)).toBeDefined()
		expect(rowForText(rows, REPORT_B)).toBeDefined()

		expect(a.authoritative).toBe(true)
		expect(a.superseded).toBe(false)
		expect(b.authoritative).toBe(false)
		expect(b.superseded).toBe(false)
	})

	it("L02 (DISCRIMINATOR): same history WITHOUT a user-turn partition → no invented supersession", () => {
		const t: Transcript = []
		userTurn(t, "the modern era request")
		proposal(t, "tc_a", REPORT_A)
		provenanceHistory(t)
		// No genuine user turn here: nothing but the fallback condition stands
		// between A and B, so this witness isolates it.
		proposal(t, "tc_b", REPORT_B)

		expect(decodedProvenanceRecords(t)).toHaveLength(0)

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("L02", { a, b })

		expect(rowForText(rows, REPORT_A)).toBeDefined()
		expect(rowForText(rows, REPORT_B)).toBeDefined()

		expect(a.authoritative).toBe(true)
		expect(a.superseded).toBe(false)
		expect(b.authoritative).toBe(false)
		// B's authority is UNKNOWN (missing modern provenance). Unknown is not a
		// lifecycle relationship, so it cannot be reported as superseded.
		expect(b.superseded).toBe(false)
	})

	it("L03 (DISCRIMINATOR): malformed modern record only → no positive authority, no invented supersession", () => {
		const t: Transcript = []
		userTurn(t, "the modern era request")
		proposal(t, "tc_a", REPORT_A)
		// An undecodable record: the host-ownership trust boundary is present, the
		// payload cannot name a proposal. It may only WITHHOLD A.
		malformedProvenance(t, "tc_a")
		// B carries no authority fact at all — yet the legacy default would read it
		// as a qualified commitment and label A "superseded".
		proposal(t, "tc_b", REPORT_B)

		expect(decodedProvenanceRecords(t)).toHaveLength(0)

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("L03", { a, b })

		expect(rowForText(rows, REPORT_A)).toBeDefined()
		expect(rowForText(rows, REPORT_B)).toBeDefined()

		expect(a.authoritative).toBe(false)
		expect(a.superseded).toBe(false)
		// Report content is never deleted, whether or not supersession is claimed.
		expect(rowForText(rows, REPORT_A)?.text).toBe(REPORT_A)
	})

	it("L04 (POSITIVE CONTROL): pure legacy hold + same-episode commitment → supersession conserved", () => {
		const t: Transcript = []
		userTurn(t, "single legacy episode request")
		proposal(t, "tc_a", REPORT_A)
		legacyHold(t)
		proposal(t, "tc_b", REPORT_B)

		expect(decodedProvenanceRecords(t)).toHaveLength(0)

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("L04", { a, b })

		expect(rowForText(rows, REPORT_A)).toBeDefined()
		expect(rowForText(rows, REPORT_B)).toBeDefined()

		expect(a.authoritative).toBe(false)
		expect(a.superseded).toBe(true)
		expect(b.authoritative).toBe(true)
		expect(b.superseded).toBe(false)
		expect(rowForText(rows, REPORT_A)?.text).toBe(REPORT_A)
	})

	it("L05 (POSITIVE CONTROL): known modern hold + same-episode commit → supersession conserved", () => {
		const t: Transcript = []
		userTurn(t, "single modern episode request")
		proposal(t, "tc_a", REPORT_A)
		provenance(t, "tc_a", 1, "held")
		proposal(t, "tc_b", REPORT_B)
		provenance(t, "tc_b", 1, "committed")

		expect(decodedProvenanceRecords(t)).toHaveLength(2)

		const rows = read(t)
		const a = facts(rows, REPORT_A)
		const b = facts(rows, REPORT_B)
		emit("L05", { a, b })

		expect(rowForText(rows, REPORT_A)).toBeDefined()
		expect(rowForText(rows, REPORT_B)).toBeDefined()

		expect(a.authoritative).toBe(false)
		expect(a.superseded).toBe(true)
		expect(b.authoritative).toBe(true)
		expect(b.superseded).toBe(false)
		expect(rowForText(rows, REPORT_A)?.text).toBe(REPORT_A)
	})
})
