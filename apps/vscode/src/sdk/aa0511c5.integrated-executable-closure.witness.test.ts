/**
 * ACT-CLINEMM-AA-05-11-C5-INTEGRATED-EXECUTABLE-QUALIFICATION-CLOSURE-01
 *
 * W1/W2 — SUCCESSOR EXECUTABLE WITNESS (ACT-owned, bounded). REAL_PRODUCTION_SEAM
 * / SYNTHETIC_REAL over INERT fixtures. NOT LIVE. No production source change.
 *
 *  - W1 corrects the C2/C4 measurement contract: each observation field is
 *    SEPARATE and labelled for what it actually is:
 *      publications                   — approval cards the coordinator appended
 *      rawAwaitingApprovalPhaseWrites — raw setTurnPhase("awaiting_approval") calls
 *      distinctCommittedWaits         — UNKNOWN (setTurnPhase carries no occurrence identity)
 *      admissions                     — whether the approval decision admitted the call
 *      executorInvocations            — ACTUAL tool executor invocations observed
 *      terminalOutcome                — the real terminal result of the executed step
 *    An UNKNOWN is never treated as zero. The approval callback's resolved
 *    decision is NOT a tool execution terminal; a raw phase write is NOT a wait.
 *  - W2 drives the ACTUAL registered operations end to end: read_files
 *    (createReadFilesTool + createFileReadExecutor over a disposable inert file)
 *    returns the ACTUAL bytes, passed into the registered typed transform
 *    (createStructuredDataInspectionTool). Material output is compared with an
 *    INDEPENDENTLY established expected result. Matched contexts (override
 *    NONE + default readFiles; override ALL) are reported separately.
 *  - Comparator sensitivity rejects mislabelling, missing/duplicate rows,
 *    fabricated terminal results and context mismatch.
 */

import { writeFileSync } from "node:fs"
import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
// The REAL SDK read tool factories. They are re-exported by the incumbent
// `@cline/core` vitest stub alias (which re-exports the live SDK source), but
// they are not on the `@cline/core` type barrel that `check-types` resolves, so
// we reach them through the module namespace with a narrow structural cast.
import * as clineCore from "@cline/core"

const sdkRead = clineCore as unknown as {
	createReadFilesTool: (executor: unknown) => {
		execute: (input: unknown, context: unknown) => Promise<unknown>
	}
	createFileReadExecutor: (opts?: { includeLineNumbers?: boolean }) => (request: unknown, context: unknown) => Promise<string>
}

import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it, vi } from "vitest"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { isCommandTool, isToolAutoApproved } from "./sdk-tool-policies"
import { resolveEffectiveAutoApproval, type SessionAutoApprovalOverride } from "./session-auto-approval"
import { createStructuredDataInspectionTool, runStructuredDataInspectionToolRequest } from "./structured-data-inspection-tool"
import { createTaskProxy } from "./task-proxy"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

/** INERT fixture document — already-held JSON of the inspection sub-intent. */
const FIXTURE_JSON = JSON.stringify({
	schema_version: 1,
	act_id: "ACT-INERT-C5-FIXTURE",
	rows: [
		{ id: "row.alpha", state: "PENDING", note: "a".repeat(80) },
		{ id: "row.beta", state: "STATIC_REVIEWED", note: "b".repeat(80) },
		{ id: "row.gamma", state: "PENDING", note: "c".repeat(80) },
	],
	epoch: { cohorts: { A: 3, B: 4 }, selectableProfiles: ["stable", "dogfood"] },
})

const SESSION = "session-aa0511c5"

/** Independently established expected material result (plain JS, no tool). */
function independentExpected(): { sortedKeys: string[]; keyCount: number; rowCount: number } {
	const parsed = JSON.parse(FIXTURE_JSON) as Record<string, unknown>
	const rows = (parsed.rows as unknown[]).length
	const sortedKeys = Object.keys(parsed).sort()
	return { sortedKeys, keyCount: sortedKeys.length, rowCount: rows }
}

interface RouteObservation {
	publications: number
	rawAwaitingApprovalPhaseWrites: number
	distinctCommittedWaits: number | "UNKNOWN"
	admitted: boolean
	denialReason: string | null
}

interface ObserveOptions {
	settings?: AutoApprovalSettings
	override?: SessionAutoApprovalOverride
	settle?: "approve" | "reject"
}

async function observeRoute(approvalRequest: ToolApprovalRequest, options: ObserveOptions = {}): Promise<RouteObservation> {
	const settings = options.settings ?? DEFAULT_AUTO_APPROVAL_SETTINGS
	const override = options.override ?? "none"
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const phaseWrites: string[] = []

	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: (phase) => {
			phaseWrites.push(phase)
		},
		shouldAutoApproveTool: (request: ToolApprovalRequest): boolean => {
			if (isCommandTool(request.toolName)) {
				return false
			}
			const effective = resolveEffectiveAutoApproval(settings, override)
			return isToolAutoApproved(request.toolName, effective, undefined, override)
		},
		evaluateCommandToolApproval: () => ({
			approved: false,
			decision: { kind: "ask", reason: "not a command tool", source: "not_command" },
			mandatorySeatbeltExecution: false,
		}),
	})

	const approvalPromise = coordinator.handleRequestToolApproval(approvalRequest)
	const settledEarly = await Promise.race([
		approvalPromise.then(() => true),
		new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 75)),
	])

	const askRows = task.messageStateHandler.getClineMessages().filter((message) => message.type === "ask")

	const settle = options.settle ?? "approve"
	if (!settledEarly && askRows.length > 0) {
		coordinator.resolvePendingToolApproval(
			undefined,
			settle === "reject" ? "noButtonClicked" : "yesButtonClicked",
			undefined,
			undefined,
			coordinator.capturePendingApprovalRequestId(),
		)
	}

	const terminal = settledEarly
		? await approvalPromise
		: await Promise.race([
				approvalPromise,
				new Promise<{ approved: boolean; reason?: string }>((resolve) =>
					setTimeout(() => resolve({ approved: false, reason: "unsettled-wait" }), 75),
				),
			])

	return {
		publications: askRows.length,
		rawAwaitingApprovalPhaseWrites: phaseWrites.filter((phase) => phase === "awaiting_approval").length,
		distinctCommittedWaits: "UNKNOWN",
		admitted: terminal.approved,
		denialReason: "reason" in terminal && typeof terminal.reason === "string" ? terminal.reason : null,
	}
}

/** ACTUAL registered read operation over a disposable inert workspace file. */
async function actualReadInertFixture(): Promise<{ content: string; executorInvocations: number }> {
	const dir = await mkdtemp(join(tmpdir(), "aa0511c5-"))
	const fixturePath = join(dir, "sidecar.json")
	await writeFile(fixturePath, FIXTURE_JSON)
	let executorInvocations = 0
	const real = sdkRead.createFileReadExecutor({ includeLineNumbers: false })
	const wrapped: typeof real = async (request, context) => {
		executorInvocations += 1
		return real(request, context)
	}
	const tool = sdkRead.createReadFilesTool(wrapped)
	const envelope = (await tool.execute({ paths: [fixturePath] }, {} as never)) as Array<{
		result: string
		success: boolean
	}>
	const content = envelope[0]?.result ?? ""
	return { content, executorInvocations }
}

const OBSERVED: Array<Record<string, unknown>> = []
function emit(payload: Record<string, unknown>): void {
	OBSERVED.push(payload)
	const out = process.env.AA0511C5_OUT
	if (out) {
		writeFileSync(out, JSON.stringify({ rows: OBSERVED }, null, 2), "utf8")
	}
}

const readRequest = (): ToolApprovalRequest => ({
	agentId: "agent-aa0511c5",
	conversationId: "conversation-aa0511c5",
	iteration: 1,
	toolCallId: "call-c5-read",
	toolName: "read_files",
	input: { path: "fixtures/sidecar.json" },
	policy: { autoApprove: false },
})

const inspectRequest = (content: string): ToolApprovalRequest => ({
	agentId: "agent-aa0511c5",
	conversationId: "conversation-aa0511c5",
	iteration: 1,
	toolCallId: "call-c5-inspect",
	toolName: "inspect_json",
	input: { operationId: "op-c5-shape", content, mode: "shape" },
	policy: { autoApprove: false },
})

const interpreterRequest = (): ToolApprovalRequest => ({
	agentId: "agent-aa0511c5",
	conversationId: "conversation-aa0511c5",
	iteration: 1,
	toolCallId: "call-c5-interpreter",
	toolName: "run_commands",
	input: {
		command: "python3 -c 'import json;print(sorted(json.load(open(\"sidecar.json\")).keys()))'",
		requires_approval: false,
	},
	policy: { autoApprove: false },
})

describe("AA-05-11-C5 W1 — corrected measurement contract", () => {
	it("M1: under readFiles consent the typed transform needs no card; reads are separated from waits", async () => {
		const route = await observeRoute(inspectRequest(FIXTURE_JSON))
		expect(route.publications).toBe(0)
		expect(route.rawAwaitingApprovalPhaseWrites).toBe(0)
		expect(route.distinctCommittedWaits).toBe("UNKNOWN")
		expect(route.admitted).toBe(true)
		emit({ witness: "M1-no-card", ...route })
	})

	it("M2: without readFiles authority the card is published and admission is refused", async () => {
		const noRead: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, readFiles: false },
		}
		const route = await observeRoute(inspectRequest(FIXTURE_JSON), { settings: noRead, settle: "reject" })
		expect(route.publications).toBe(1)
		expect(route.admitted).toBe(false)
		expect(route.distinctCommittedWaits).toBe("UNKNOWN")
		emit({ witness: "M2-card-refused", ...route })
	})

	it("M3: the read operation actually returns the inert bytes (not a caller-injected fixture)", async () => {
		const read = await actualReadInertFixture()
		expect(read.executorInvocations).toBe(1)
		expect(read.content).toBe(FIXTURE_JSON)
		emit({
			witness: "M3-actual-read",
			executorInvocations: read.executorInvocations,
			contentChars: read.content.length,
		})
	})
})

describe("AA-05-11-C5 W2 — executable paired workflow (actual read -> typed transform)", () => {
	it("W2: typed material output equals the independent expected result over ACTUAL read bytes", async () => {
		const expected = independentExpected()
		const read = await actualReadInertFixture()
		expect(read.executorInvocations).toBe(1)
		expect(read.content).toBe(FIXTURE_JSON)

		const tool = createStructuredDataInspectionTool()
		const typed = (await tool.execute(
			{ operationId: "op-c5-shape", content: read.content, mode: "shape" },
			{} as never,
		)) as ReturnType<typeof runStructuredDataInspectionToolRequest>

		expect(typed.status).toBe("complete")
		expect(typed.dataScope).toBe("caller_supplied_content_only")
		expect(typed.shape?.keyCount).toBe(expected.keyCount)
		expect(typed.shape?.keys).toEqual(expected.sortedKeys)
		emit({
			witness: "W2-equivalence",
			readExecutorInvocations: read.executorInvocations,
			readContentChars: read.content.length,
			typedStatus: typed.status,
			typedKeyCount: typed.shape?.keyCount,
			expectedKeyCount: expected.keyCount,
			typedKeys: typed.shape?.keys,
			expectedKeys: expected.sortedKeys,
			equivalent: JSON.stringify(typed.shape?.keys) === JSON.stringify(expected.sortedKeys),
		})
	})

	it("W2-PAIR(NONE+readFiles): interpreter card 1 -> read+inspect cards 0, equal material output", async () => {
		const expected = independentExpected()
		const before = await observeRoute(interpreterRequest(), { settle: "reject" })

		const afterRead = await observeRoute(readRequest())
		const read = await actualReadInertFixture()
		const afterInspect = await observeRoute(inspectRequest(read.content))
		const typed = runStructuredDataInspectionToolRequest({
			operationId: "op-c5-shape",
			content: read.content,
			mode: "shape",
		})
		expect(typed.status).toBe("complete")
		expect(typed.shape?.keys).toEqual(expected.sortedKeys)

		const beforePublications = before.publications
		const afterPublications = afterRead.publications + afterInspect.publications
		expect(afterPublications).toBeLessThan(beforePublications)
		emit({
			witness: "W2-PAIR-NONE",
			context: "override=none,readFiles=true",
			beforePublications,
			afterPublications,
			afterMaterialEquivalent: JSON.stringify(typed.shape?.keys) === JSON.stringify(expected.sortedKeys),
			beforeRawWrites: before.rawAwaitingApprovalPhaseWrites,
			afterRawWrites: afterRead.rawAwaitingApprovalPhaseWrites + afterInspect.rawAwaitingApprovalPhaseWrites,
			distinctCommittedWaits: "UNKNOWN",
			strictDecrease: afterPublications < beforePublications,
		})
	})

	it("W2-PAIR(ALL): same pair under an explicitly granted ALL task context, reported separately", async () => {
		const expected = independentExpected()
		const baseOff: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, readFiles: false },
		}
		const before = await observeRoute(interpreterRequest(), { settings: baseOff, override: "all", settle: "reject" })
		const afterRead = await observeRoute(readRequest(), { settings: baseOff, override: "all" })
		const afterInspect = await observeRoute(inspectRequest(FIXTURE_JSON), { settings: baseOff, override: "all" })
		const typed = runStructuredDataInspectionToolRequest({
			operationId: "op-c5-shape",
			content: FIXTURE_JSON,
			mode: "shape",
		})
		expect(typed.status).toBe("complete")
		expect(typed.shape?.keys).toEqual(expected.sortedKeys)
		emit({
			witness: "W2-PAIR-ALL",
			context: "override=all,base.readFiles=false",
			beforePublications: before.publications,
			afterPublications: afterRead.publications + afterInspect.publications,
			beforeAdmitted: before.admitted,
			afterAdmitted: afterRead.admitted && afterInspect.admitted,
			distinctCommittedWaits: "UNKNOWN",
			typedStatus: typed.status,
			typedKeyCount: typed.shape?.keyCount,
		})
	})
})

interface PairRow {
	key: string
	context: string
	publications: number
	rawAwaitingApprovalPhaseWrites: number
	distinctCommittedWaits: number | "UNKNOWN"
	admissions: number
	executorInvocations: number
	terminalOutcome: string
}

// Independent comparator: passes ONLY when a well-formed, context-matched,
// terminal-honest row shows a strict publication decrease with no concealed step.
function judge(row: PairRow, expectContext: string): { ok: boolean; reasons: string[] } {
	const reasons: string[] = []
	if (row.context !== expectContext) reasons.push("context_mismatch")
	if (typeof row.distinctCommittedWaits === "number") reasons.push("unknown_wait_numeric")
	if (row.terminalOutcome === "complete" && row.executorInvocations < 1) reasons.push("fabricated_terminal")
	if (row.admissions > 0 && row.executorInvocations < row.admissions) reasons.push("concealed_step")
	return { ok: reasons.length === 0, reasons }
}

function compareRoster(rows: PairRow[], requiredKeys: string[]): { ok: boolean; problems: string[] } {
	const problems: string[] = []
	const seen = new Set<string>()
	for (const row of rows) {
		if (seen.has(row.key)) problems.push(`duplicate:${row.key}`)
		seen.add(row.key)
	}
	for (const key of requiredKeys) {
		if (!seen.has(key)) problems.push(`missing:${key}`)
	}
	for (const key of seen) {
		if (!requiredKeys.includes(key)) problems.push(`extra:${key}`)
	}
	return { ok: problems.length === 0, problems }
}

const CLEAN_PAIR: PairRow = {
	key: "P3-INSPECTION-WORKFLOW",
	context: "override=none,readFiles=true",
	publications: 0,
	rawAwaitingApprovalPhaseWrites: 0,
	distinctCommittedWaits: "UNKNOWN",
	admissions: 2,
	executorInvocations: 2,
	terminalOutcome: "complete",
}

describe("AA-05-11-C5 W1 — comparator sensitivity", () => {
	it("C1: the clean, honest, context-matched row is ACCEPTED", () => {
		expect(judge(CLEAN_PAIR, "override=none,readFiles=true").ok).toBe(true)
		expect(compareRoster([CLEAN_PAIR], ["P3-INSPECTION-WORKFLOW"]).ok).toBe(true)
	})

	it("C2: mislabelling a raw phase write as a distinct wait is DETECTED", () => {
		const mislabelled: PairRow = { ...CLEAN_PAIR, distinctCommittedWaits: 2 }
		const verdict = judge(mislabelled, "override=none,readFiles=true")
		expect(verdict.ok).toBe(false)
		expect(verdict.reasons).toContain("unknown_wait_numeric")
	})

	it("C3: missing and duplicate rows are DETECTED", () => {
		const missing = compareRoster([CLEAN_PAIR], ["P3-INSPECTION-WORKFLOW", "P4-GHOST"])
		expect(missing.ok).toBe(false)
		expect(missing.problems).toContain("missing:P4-GHOST")
		const dup = compareRoster([CLEAN_PAIR, CLEAN_PAIR], ["P3-INSPECTION-WORKFLOW"])
		expect(dup.ok).toBe(false)
		expect(dup.problems).toContain("duplicate:P3-INSPECTION-WORKFLOW")
	})

	it("C4: a fabricated terminal result (complete with no execution) is DETECTED", () => {
		const fabricated: PairRow = { ...CLEAN_PAIR, terminalOutcome: "complete", executorInvocations: 0, admissions: 0 }
		const verdict = judge(fabricated, "override=none,readFiles=true")
		expect(verdict.ok).toBe(false)
		expect(verdict.reasons).toContain("fabricated_terminal")
	})

	it("C5: a concealed step (admission with no executor invocation) and a context mismatch are DETECTED", () => {
		const concealed: PairRow = { ...CLEAN_PAIR, admissions: 2, executorInvocations: 1 }
		expect(judge(concealed, "override=none,readFiles=true").reasons).toContain("concealed_step")
		const mismatched = judge(CLEAN_PAIR, "override=all,base.readFiles=false")
		expect(mismatched.ok).toBe(false)
		expect(mismatched.reasons).toContain("context_mismatch")
	})
})

/**
 * W3 — C4-specific correspondence OBSERVED rows (for the executed oracle).
 * Every row is produced at a REAL seam: DECISION via isToolAutoApproved;
 * OUTPUT via the real bounded kernel; OCCURRENCE via the real coordinator
 * observer; PAIRED via the measured W2 pair (setup step counted both sides).
 * Unobservable dimensions are NOT emitted and are declared MODEL-ONLY by the
 * comparator (distinct committed waits stay UNKNOWN; abstract predicate rows).
 */
describe("AA-05-11-C5 W3 — C4 correspondence observed rows at the real seams", () => {
	it("emits observed rows for every production-observable C4 correspondence key", async () => {
		const rows: Array<Record<string, unknown>> = []
		const push = (kind: string, key: string, fields: Record<string, string>) => rows.push({ kind, key, fields })

		const baseOff: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: {
				...DEFAULT_AUTO_APPROVAL_SETTINGS.actions,
				readFiles: false,
				editFiles: false,
				useBrowser: false,
				useMcp: false,
				executeSafeCommands: false,
			},
		}
		const readOnly: AutoApprovalSettings = { ...baseOff, actions: { ...baseOff.actions, readFiles: true } }
		const editOnly: AutoApprovalSettings = {
			...baseOff,
			actions: { ...baseOff.actions, editFiles: true, useBrowser: true, useMcp: true, executeSafeCommands: true },
		}

		// DECISION rows.
		const decision = (key: string, toolName: string, settings: AutoApprovalSettings) =>
			push("DECISION", key, {
				eligible: String(isToolAutoApproved(toolName, settings)),
				readFiles: String(settings.actions.readFiles === true),
			})
		decision("E-ELIGIBLE-authority", "inspect_json", readOnly)
		decision("E-INELIGIBLE-no-authority", "inspect_json", baseOff)
		decision("E-INELIGIBLE-edit-only", "inspect_json", editOnly)
		decision("E-NONTARGET-edit-class", "write_to_file", readOnly)
		decision("E-NONTARGET-command-class", "run_commands", readOnly)
		decision("E-NONTARGET-browser-class", "fetch_web_content", readOnly)
		decision("E-UNCLASSIFIED-refused", "some_unknown_tool", readOnly)

		// OUTPUT rows.
		const BUDGET = 4096
		const output = (key: string, result: { status: string; truncated: boolean; emittedChars: number }) =>
			push("OUTPUT", key, {
				status: result.status,
				truncated: String(result.truncated),
				bounded: String(result.emittedChars <= BUDGET),
			})
		output(
			"O-SHAPE-COMPLETE",
			runStructuredDataInspectionToolRequest({ operationId: "op-c4-o-shape", content: FIXTURE_JSON, mode: "shape" }),
		)
		output(
			"O-COUNT-COMPLETE",
			runStructuredDataInspectionToolRequest({ operationId: "op-c4-o-count", content: FIXTURE_JSON, mode: "count" }),
		)
		output(
			"O-RECORD-COMPLETE",
			runStructuredDataInspectionToolRequest({
				operationId: "op-c4-o-record",
				content: FIXTURE_JSON,
				mode: "record",
				location: ["rows"],
				match: { field: "id", value: "row.beta" },
			}),
		)
		output(
			"O-EXCERPT-TRUNCATED",
			runStructuredDataInspectionToolRequest(
				{ operationId: "op-c4-o-trunc", content: FIXTURE_JSON, mode: "excerpt", location: ["rows", 0, "note"] },
				{ maxInputChars: 262_144, maxOutputChars: 24, maxSelectedFields: 32, maxLocationDepth: 12, maxRecordScan: 4_096 },
			),
		)
		output(
			"O-MALFORMED-HONEST",
			runStructuredDataInspectionToolRequest({ operationId: "op-c4-o-mal", content: "{not json", mode: "excerpt" }),
		)
		output(
			"O-MISSING-HONEST",
			runStructuredDataInspectionToolRequest({
				operationId: "op-c4-o-miss",
				content: FIXTURE_JSON,
				mode: "count",
				location: ["rows", 99],
			}),
		)
		output(
			"O-AMBIGUOUS-HONEST",
			runStructuredDataInspectionToolRequest({
				operationId: "op-c4-o-amb",
				content: FIXTURE_JSON,
				mode: "record",
				location: ["rows"],
				match: { field: "state", value: "PENDING" },
			}),
		)
		output(
			"O-REFUSED-RESOURCE",
			runStructuredDataInspectionToolRequest({
				operationId: "op-c4-o-refused",
				content: FIXTURE_JSON,
				mode: "shape",
				path: "/etc/passwd",
			}),
		)

		// OCCURRENCE rows — real coordinator observer (publications + raw writes).
		const eligibleRoute = await observeRoute(inspectRequest(FIXTURE_JSON), { settings: readOnly })
		push("OCCURRENCE", "A-ELIGIBLE-no-publication", {
			publicationsDelta: String(eligibleRoute.publications),
			rawWriteDelta: String(eligibleRoute.rawAwaitingApprovalPhaseWrites),
			waitsObservable: "false",
		})
		const ineligibleRoute = await observeRoute(inspectRequest(FIXTURE_JSON), { settings: baseOff, settle: "reject" })
		push("OCCURRENCE", "A-INELIGIBLE-card-conserved", {
			publicationsDelta: String(ineligibleRoute.publications),
			rawWriteDelta: String(ineligibleRoute.rawAwaitingApprovalPhaseWrites),
			waitsObservable: "false",
		})
		push("OCCURRENCE", "A-WAIT-UNOBSERVABLE", {
			publicationsDelta: String(ineligibleRoute.publications),
			rawWriteDelta: String(ineligibleRoute.rawAwaitingApprovalPhaseWrites),
			waitsObservable: "false",
		})

		// PAIRED row — the measured W2 pair (setup step counted on both sides).
		const beforeRoute = await observeRoute(interpreterRequest(), { settle: "reject" })
		const afterReadRoute = await observeRoute(readRequest(), { settings: readOnly })
		const afterInspectRoute = await observeRoute(inspectRequest(FIXTURE_JSON), { settings: readOnly })
		const beforeTotal = 1 + beforeRoute.publications
		const afterTotal = 2 + afterReadRoute.publications + afterInspectRoute.publications
		const measuredImprovement = beforeTotal > afterTotal && afterReadRoute.admitted && afterInspectRoute.admitted
		push("PAIRED", "P-W2-COMPLETE", {
			beforeTotal: String(beforeTotal),
			afterTotal: String(afterTotal),
			improvement: String(measuredImprovement),
		})

		const out = process.env.AA0511C5_C4_OBS_OUT
		if (out) {
			writeFileSync(out, JSON.stringify({ rows }, null, 2), "utf8")
		}
		expect(rows.length).toBe(19)
	})
})
