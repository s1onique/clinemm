/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W1) — SP-S02-BARRIER scope receipt
 * VALIDATOR + negative self-controls. NOT a generalized framework: it
 * validates ONE invocation-bound receipt against independently supplied
 * expected proof context (env) and the ACTUAL raw bytes. It never trusts a
 * producer-declared success string and never derives its expectations from
 * the receipt being validated.
 *
 * Positive:
 *   SP_EXPECT_HEAD=<40hex> SP_EXPECT_TREE=<40hex> SP_EXPECT_RUN_ID=<runId> \
 *   SP_EXPECT_TOOL_CALL_ID=tc_sp_s02_barrier SP_EXPECT_OWNER=task-aa01-c3c3c5 \
 *   bun validate-sp-s02-barrier-receipt.ts [evidenceDir]
 *
 * Negative self-controls:
 *   ... bun validate-sp-s02-barrier-receipt.ts --self-controls [evidenceDir]
 */
import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

const sha256 = (v: Buffer | string): string => createHash("sha256").update(v).digest("hex")
const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

class Reject extends Error {
	constructor(
		readonly token: string,
		detail: string,
	) {
		super(`${token}: ${detail}`)
	}
}
const fail = (token: string, detail: string): never => {
	throw new Reject(token, detail)
}

const FILES = {
	receipt: "sp-s02-barrier-receipt.json",
	observation: "sp-s02-barrier-observation.json",
	report: "sp-s02-barrier-report.json",
} as const

export interface SpExpect {
	head: string
	tree: string
	runId: string
	toolCallId: string
	owner: string
	requiredCases: string[]
}

const readJson = (dir: string, name: string): { bytes: Buffer; value: Record<string, unknown> } => {
	const p = path.join(dir, name)
	if (!existsSync(p)) fail("MISSING_ARTIFACT", name)
	const bytes = readFileSync(p)
	let parsed: unknown
	try {
		parsed = JSON.parse(bytes.toString("utf8"))
	} catch {
		fail("ARTIFACT_UNREADABLE", name)
	}
	if (!isRecord(parsed)) fail("ARTIFACT_NOT_OBJECT", name)
	return { bytes, value: parsed as Record<string, unknown> }
}

export function validateReceipt(dir: string, expect: SpExpect): string {
	const receipt = readJson(dir, FILES.receipt)
	const observation = readJson(dir, FILES.observation)
	const report = readJson(dir, FILES.report)
	const r = receipt.value
	const o = observation.value

	// --- independent invocation identity ----------------
	if (r.scope_id !== "SP-S02-BARRIER") fail("WRONG_SCOPE", String(r.scope_id))
	if (r.run_id !== expect.runId) fail("WRONG_RUN_ID", `receipt=${String(r.run_id)} expected=${expect.runId}`)
	if (o.run_id !== expect.runId) fail("OBSERVATION_WRONG_RUN_ID", `observation=${String(o.run_id)}`)
	const subj = r.subject
	if (!isRecord(subj)) fail("SUBJECT_MISSING", "receipt.subject")
	if (subj.head !== expect.head) fail("WRONG_SUBJECT_HEAD", `receipt=${String(subj.head)}`)
	if (subj.tree !== expect.tree) fail("WRONG_SUBJECT_TREE", `receipt=${String(subj.tree)}`)
	const oSubj = o.subject
	if (!isRecord(oSubj) || oSubj.head !== expect.head || oSubj.tree !== expect.tree)
		fail("OBSERVATION_SUBJECT_MISMATCH", JSON.stringify(oSubj))

	// --- raw byte binding ---------------------------------
	const obsRef = r.observation
	if (!isRecord(obsRef)) fail("OBSERVATION_REF_MISSING", "receipt.observation")
	if (obsRef.sha256 !== sha256(observation.bytes)) fail("OBSERVATION_DIGEST_MISMATCH", "receipt vs bytes")
	const repRef = r.raw_report
	if (!isRecord(repRef)) fail("RAW_REPORT_REF_MISSING", "receipt.raw_report")
	if (repRef.sha256 !== sha256(report.bytes)) fail("RAW_REPORT_DIGEST_MISMATCH", "receipt vs bytes")

	// --- exact case roster + zero skips -------------------
	if (report.value.numFailedTests !== 0) fail("RAW_REPORT_FAILED_CASES", String(report.value.numFailedTests))
	if (report.value.numPendingTests !== 0) fail("RAW_REPORT_SKIPPED_CASES", String(report.value.numPendingTests))
	if (report.value.numTotalTests !== report.value.numPassedTests)
		fail("RAW_REPORT_NOT_ALL_PASSED", `${String(report.value.numPassedTests)}/${String(report.value.numTotalTests)}`)
	const results = report.value.testResults
	if (!Array.isArray(results)) fail("RAW_REPORT_NO_RESULTS", "testResults")
	const titles: Array<{ title: string; status: string }> = []
	for (const f of results as Array<Record<string, unknown>>) {
		for (const a of (f.assertionResults ?? []) as Array<Record<string, unknown>>) {
			titles.push({ title: String(a.title ?? ""), status: String(a.status ?? "") })
		}
	}
	for (const required of expect.requiredCases) {
		const matches = titles.filter((t) => t.title.startsWith(required))
		if (matches.length !== 1) fail("REQUIRED_CASE_ROSTER", `${required} matched ${matches.length}`)
		if (matches[0]!.status !== "passed") fail("REQUIRED_CASE_NOT_PASSED", `${required}:${matches[0]!.status}`)
	}
	if (titles.some((t) => t.status === "skipped" || t.status === "pending" || t.status === "todo"))
		fail("SKIPPED_CASE_PRESENT", "raw report contains a skipped/pending case")

	// --- occurrence identity ------------------------------
	const occ = o.occurrence
	if (!isRecord(occ)) fail("OCCURRENCE_MISSING", "observation.occurrence")
	if (occ.toolCallId !== expect.toolCallId) fail("WRONG_OCCURRENCE_TOOL_CALL_ID", String(occ.toolCallId))
	if (occ.admittedToolCallId !== expect.toolCallId)
		fail("ADMITTED_OCCURRENCE_MISMATCH", String(occ.admittedToolCallId))
	if (occ.owner !== expect.owner) fail("WRONG_OCCURRENCE_OWNER", String(occ.owner))
	if (occ.runtimeStatus !== "completed") fail("OCCURRENCE_NOT_COMPLETED", String(occ.runtimeStatus))

	// --- ordered observations (observer order, not identity) ---
	const ordered = o.ordered_observations
	if (!Array.isArray(ordered)) fail("ORDERED_OBSERVATIONS_MISSING", "observation.ordered_observations")
	const stages = (ordered as Array<Record<string, unknown>>).map((x) => String(x.stage ?? ""))
	const expectedStages = [
		"authorization-decision",
		"barrier-before-availability-write",
		"barrier-after-availability-write",
		"manager-start-entry",
		"manager-outcome",
	]
	if (stages.join("|") !== expectedStages.join("|")) fail("WRONG_OBSERVATION_ORDER", stages.join("|"))
	for (let i = 0; i < (ordered as Array<Record<string, unknown>>).length; i++) {
		const seq = (ordered as Array<Record<string, unknown>>)[i]!.sequence
		if (seq !== i + 1) fail("WRONG_SEQUENCE_LABEL", `index ${i} has sequence ${String(seq)}`)
	}
	const byStage = (name: string): Record<string, unknown> =>
		(ordered as Array<Record<string, unknown>>).find((x) => x.stage === name) ?? {}

	// --- authorization decision ----------------------------
	const dec = byStage("authorization-decision")
	if (dec.decisionApproved !== true) fail("DECISION_NOT_APPROVED", String(dec.decisionApproved))
	if (dec.decisionKind !== "allow") fail("DECISION_KIND", String(dec.decisionKind))
	if (dec.decisionSource !== "host_mode_all_seatbelt_required")
		fail("DECISION_SOURCE", String(dec.decisionSource))
	if (dec.mandatorySeatbeltExecution !== true)
		fail("OBLIGATION_NOT_TYPED_AT_DECISION", String(dec.mandatorySeatbeltExecution))

	// --- availability transition ---------------------------
	const before = byStage("barrier-before-availability-write")
	const after = byStage("barrier-after-availability-write")
	if (before.availability !== "seatbelt-experimental")
		fail("AVAILABILITY_NOT_SELECTED_BEFORE_WRITE", String(before.availability))
	if (after.availability !== null) fail("NO_AVAILABILITY_TRANSITION", `after=${String(after.availability)}`)

	// --- manager entry + outcome ---------------------------
	const entry = byStage("manager-start-entry")
	if (entry.toolCallId !== expect.toolCallId) fail("MANAGER_ENTRY_WRONG_OCCURRENCE", String(entry.toolCallId))
	if (entry.mandatorySeatbeltExecutionOnContext !== true)
		fail("MANAGER_ENTRY_OBLIGATION_MISSING", String(entry.mandatorySeatbeltExecutionOnContext))
	const outcome = byStage("manager-outcome")
	if (outcome.prepares !== 0) fail("NONZERO_PREPARE_ON_UNAVAILABLE", String(outcome.prepares))
	if (outcome.supervisors !== 0) fail("NONZERO_SUPERVISOR_ON_UNAVAILABLE", String(outcome.supervisors))
	if (outcome.resultContainsRefusal !== true) fail("REFUSAL_SIGNAL_ABSENT", String(outcome.resultContainsRefusal))

	// --- counts conservation -------------------------------
	const counts = o.counts
	if (!isRecord(counts)) fail("COUNTS_MISSING", "observation.counts")
	if (counts.sdkAdmissions !== 1) fail("SDK_ADMISSION_COUNT", String(counts.sdkAdmissions))
	if (counts.managerStarts !== 1) fail("MANAGER_START_COUNT", String(counts.managerStarts))
	if (counts.prepares !== 0) fail("COUNT_PREPARES_NONZERO", String(counts.prepares))
	if (counts.supervisors !== 0) fail("COUNT_SUPERVISORS_NONZERO", String(counts.supervisors))

	return sha256(receipt.bytes)
}

function rebindDigest(dir: string, field: "observation" | "raw_report", digest: string): void {
	const p = path.join(dir, FILES.receipt)
	const receipt = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>
	const ref = receipt[field]
	if (isRecord(ref)) ref.sha256 = digest
	writeFileSync(p, JSON.stringify(receipt, null, "\t"), "utf8")
}

function selfControls(dir: string, expect: SpExpect): string[] {
	const results: string[] = []
	const base = mkdtempSync(path.join(tmpdir(), "sp-s02-barrier-selfcontrols-"))
	try {
		const copy = (name: string): string => {
			const d = path.join(base, name)
			cpSync(dir, d, { recursive: true })
			return d
		}
		const mutateObservation = (name: string, fn: (o: Record<string, unknown>) => void): string => {
			const d = copy(name)
			const p = path.join(d, FILES.observation)
			const o = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>
			fn(o)
			const bytes = Buffer.from(JSON.stringify(o, null, "\t"), "utf8")
			writeFileSync(p, bytes, "utf8")
			// COHERENT tamper: a producer that emits the mutated observation
			// MUST also bind its digest into the receipt, otherwise the raw-byte
			// binding rejects first and the semantic guard is never exercised.
			rebindDigest(d, "observation", sha256(bytes))
			return d
		}
		const mutateReport = (name: string, fn: (rep: Record<string, unknown>) => void): string => {
			const d = copy(name)
			const p = path.join(d, FILES.report)
			const rep = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>
			fn(rep)
			const bytes = Buffer.from(JSON.stringify(rep, null, "\t"), "utf8")
			writeFileSync(p, bytes, "utf8")
			rebindDigest(d, "raw_report", sha256(bytes))
			return d
		}
		const expectReject = (label: string, d: string, token: string): void => {
			try {
				validateReceipt(d, expect)
				results.push(`SELF_CONTROL_ACCEPTED ${label}`)
			} catch (e) {
				if (e instanceof Reject && e.token === token) {
					results.push(`REJECTED ${label} token=${e.token}`)
					return
				}
				if (e instanceof Reject) {
					results.push(`REJECTED_WRONG_TOKEN ${label} got=${e.token} want=${token}`)
					return
				}
				results.push(`SELF_CONTROL_ERROR ${label} ${String(e)}`)
			}
		}

		expectReject(
			"wrong-order",
			mutateObservation("wrong-order", (o) => {
				const arr = o.ordered_observations as Array<Record<string, unknown>>
				const tmp = arr[1]!
				arr[1] = arr[2]!
				arr[2] = tmp
			}),
			"WRONG_OBSERVATION_ORDER",
		)
		expectReject(
			"no-transition",
			mutateObservation("no-transition", (o) => {
				const arr = o.ordered_observations as Array<Record<string, unknown>>
				arr[2]!.availability = "seatbelt-experimental"
			}),
			"NO_AVAILABILITY_TRANSITION",
		)
		expectReject(
			"wrong-occurrence",
			mutateObservation("wrong-occurrence", (o) => {
				;(o.occurrence as Record<string, unknown>).toolCallId = "tc_other"
			}),
			"WRONG_OCCURRENCE_TOOL_CALL_ID",
		)
		expectReject(
			"wrong-subject",
			mutateObservation("wrong-subject", (o) => {
				;(o.subject as Record<string, unknown>).head = "0".repeat(40)
			}),
			"OBSERVATION_SUBJECT_MISMATCH",
		)
		expectReject(
			"wrong-run",
			mutateObservation("wrong-run", (o) => {
				o.run_id = "other-run"
			}),
			"OBSERVATION_WRONG_RUN_ID",
		)
		expectReject(
			"nonzero-supervisor",
			mutateObservation("nonzero-supervisor", (o) => {
				const arr = o.ordered_observations as Array<Record<string, unknown>>
				arr[4]!.supervisors = 1
			}),
			"NONZERO_SUPERVISOR_ON_UNAVAILABLE",
		)
		expectReject(
			"omitted-obligation",
			mutateObservation("omitted-obligation", (o) => {
				const arr = o.ordered_observations as Array<Record<string, unknown>>
				arr[0]!.mandatorySeatbeltExecution = false
			}),
			"OBLIGATION_NOT_TYPED_AT_DECISION",
		)
		expectReject(
			"altered-raw-report",
			mutateReport("altered-raw-report", (rep) => {
				rep.numTotalTests = 50
			}),
			"RAW_REPORT_NOT_ALL_PASSED",
		)
		expectReject(
			"skipped-case",
			mutateReport("skipped-case", (rep) => {
				rep.numPendingTests = 1
			}),
			"RAW_REPORT_SKIPPED_CASES",
		)
	} finally {
		rmSync(base, { recursive: true, force: true })
	}
	return results
}

const isMain = process.argv[1] !== undefined && import.meta.url.endsWith(path.basename(process.argv[1]))
if (isMain) {
	const dir = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? import.meta.dir
	const expect: SpExpect = {
		head: process.env.SP_EXPECT_HEAD ?? "",
		tree: process.env.SP_EXPECT_TREE ?? "",
		runId: process.env.SP_EXPECT_RUN_ID ?? "",
		toolCallId: process.env.SP_EXPECT_TOOL_CALL_ID ?? "",
		owner: process.env.SP_EXPECT_OWNER ?? "",
		requiredCases: (process.env.SP_EXPECT_CASES ?? "SP-S02-BARRIER,RP-17").split(","),
	}
	if (process.argv.includes("--self-controls")) {
		const results = selfControls(dir, expect)
		for (const line of results) console.log(line)
		const bad = results.filter((l) => !l.startsWith("REJECTED "))
		console.log(bad.length === 0 ? "SP_S02_BARRIER_SELF_CONTROLS=PASS" : "SP_S02_BARRIER_SELF_CONTROLS=FAIL")
		process.exitCode = bad.length === 0 ? 0 : 1
	} else {
		try {
			const digest = validateReceipt(dir, expect)
			console.log(`SP_S02_BARRIER_RECEIPT_ACCEPTED=${digest}`)
		} catch (e) {
			if (e instanceof Reject) console.log(`SP_S02_BARRIER_RECEIPT_REJECTED=${e.token} ${e.message}`)
			else console.log(`SP_S02_BARRIER_RECEIPT_ERROR=${String(e)}`)
			process.exitCode = 1
		}
	}
}
