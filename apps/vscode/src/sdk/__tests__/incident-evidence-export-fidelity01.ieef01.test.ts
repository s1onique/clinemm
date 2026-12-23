/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-EXPORT-FIDELITY-01 (IEEF-01)
 *
 * THE RECORDER-TO-ZIP FIDELITY WITNESS.
 *
 * WHY THIS EXISTS
 * ---------------
 * A real operator incident archive
 * (`clinemm-incident-manual-incident-mxn7g6xu-2-l86fqq.zip`) carried 107
 * completion flight-recorder records and NOT ONE of them carried
 * `predicates`, `detail` or `markerIdentity`. The archive could therefore
 * answer "which stage ran" but NOT "why was completion withheld", which is
 * exactly the question the completion-authority evidence exists to answer.
 *
 * WHAT IS REAL
 * ------------
 * Every boundary exercised here is the REAL production one:
 *
 *   1. `recordCompletionIncident`  — the incumbent causal recorder;
 *   2. `captureManualIncident`     — the REAL manual capture seam, which
 *      seals the canonical evidence inventory;
 *   3. `collectEvidenceInventory`  — the REAL source selection and the
 *      REAL privacy projection (this is where the loss lives);
 *   4. `buildAutomaticIncidentExportBundle` — the REAL bundle builder;
 *   5. `writeAutomaticIncidentZip` — the REAL archive writer;
 *   6. `unzip`                     — the archive is REOPENED from disk and
 *      the serialized member is inspected.
 *
 * No newly written serializer is tested. The input records are produced by
 * the incumbent recorder's own public API, with the same field shapes the
 * production coordinator stamps at the completion-authority boundary.
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 * The STIMULI are synthetic (`SYNTHETIC_REAL`): the decision values are safe
 * test values. The RECORDING, SELECTION, PROJECTION, SERIALIZATION and
 * ARCHIVE boundaries are the real production ones.
 *
 * This is NOT a live dogfood UI qualification.
 */

import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearCompletionIncidentRecorder,
	getCompletionIncidentRecords,
	recordCompletionIncident,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

// --- THE SUBJECT EXECUTION ----------------------------------------------
const TASK = "task-ieef-fidelity"
const SESSION = "session-ieef-fidelity"
const EPOCH = 9

// A FOREIGN execution that shares the very same recorder ring.
const FOREIGN_TASK = "task-ieef-foreign"
const FOREIGN_SESSION = "session-ieef-foreign"
const FOREIGN_EPOCH = 3

const BARRIER = "barrier-ieef-fidelity-9"

// Safe, distinguishable decision values. They are the INCUMBENT producer's
// own codes — one Elm `holdReasons` code (`Authority.holdReasonName`) and the
// Elm `authorize` reason the runtime returns when the hold list is empty.
// They are NOT arbitrary tokens: the export projects a reason against a CLOSED
// vocabulary, not against an identifier grammar.
const SAFE_HELD_REASON = "pending_prompt"
const SAFE_AUTHORIZED_REASON = "no_hold_reasons"
const SAFE_MARKER_SESSION = "session-ieef-marker"
const SAFE_MARKER_TASK = "task-ieef-marker"

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-ieef",
	extensionVersion: "0.0.0-ieef",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

const CIFR_MEMBER = "evidence-completion-flight-recorder.jsonl"

let tmp: string

const readJsonlMember = (archiveDir: string, member: string): Record<string, unknown>[] => {
	const raw = readFileSync(join(archiveDir, member), "utf8")
	return raw
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

/**
 * Reopen the REAL written archive and read one member.
 */
const reopenArchive = (zipPath: string, member: string): Record<string, unknown>[] => {
	const out = mkdtempSync(join(tmpdir(), "ieef01-unzip-"))
	execFileSync("unzip", ["-q", "-o", zipPath, "-d", out], { stdio: "pipe" })
	try {
		return readJsonlMember(out, member)
	} finally {
		rmSync(out, { recursive: true, force: true })
	}
}

/**
 * Reopen the REAL written archive and return EVERY member path it carries.
 *
 * This is the archive-compatibility surface (A09): the set of members must
 * not change when the projection is repaired.
 */
const reopenArchiveMembers = (zipPath: string): string[] => {
	const out = mkdtempSync(join(tmpdir(), "ieef01-list-"))
	execFileSync("unzip", ["-q", "-o", zipPath, "-d", out], { stdio: "pipe" })
	try {
		return execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" })
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line.length > 0)
			.sort()
	} finally {
		rmSync(out, { recursive: true, force: true })
	}
}

/**
 * Seed the REAL completion flight recorder with the decision shapes the
 * production coordinator stamps at the completion-authority boundary.
 *
 * The field names and value types are exactly the incumbent recorder's:
 * `predicates` is the recorder's own map, `markerIdentity` /
 * `activeIdentity` are the recorder's own identity triples and `detail` is
 * the recorder's own bounded detail map.
 */
const seedCompletionEvidence = () => {
	// (1) WITHHELD — Elm held the completion, with its reason code.
	recordCompletionIncident({
		stage: "completion_authority",
		outcome: "withheld",
		sessionId: SESSION,
		taskId: TASK,
		epoch: EPOCH,
		barrierId: BARRIER,
		markerIdentity: { sessionId: SAFE_MARKER_SESSION, taskId: SAFE_MARKER_TASK, epoch: EPOCH },
		activeIdentity: { sessionId: SESSION, taskId: TASK, epoch: EPOCH },
		phaseWriter: "session-event-turn-complete-completed",
		predicates: {
			elmDecision: "hold",
			elmReason: SAFE_HELD_REASON,
			// A05: false, zero and absent must stay DISTINCT.
			sessionMatched: false,
			unconsumedOwnedTerminalResultCount: 0,
			// deliberately absent: `heldObligation`
		},
		detail: {
			holdReason: SAFE_HELD_REASON,
			// A08: this must NEVER reach the archive.
			rawPrompt: "SUPER_SECRET_PROMPT_TEXT",
		},
	})

	// (2) AUTHORIZED — Elm authorized the completion, different reason.
	recordCompletionIncident({
		stage: "completion_authority",
		outcome: "authorized",
		sessionId: SESSION,
		taskId: TASK,
		epoch: EPOCH,
		barrierId: BARRIER,
		markerIdentity: { sessionId: SAFE_MARKER_SESSION, taskId: SAFE_MARKER_TASK, epoch: EPOCH },
		activeIdentity: { sessionId: SESSION, taskId: TASK, epoch: EPOCH },
		phaseWriter: "session-event-turn-complete-completed",
		predicates: {
			elmDecision: "authorize",
			elmReason: SAFE_AUTHORIZED_REASON,
			sessionMatched: true,
			unconsumedOwnedTerminalResultCount: 1,
		},
	})

	// (3) COMMITTED — the completion effect was committed.
	recordCompletionIncident({
		stage: "completion_attempt",
		outcome: "committed",
		sessionId: SESSION,
		taskId: TASK,
		epoch: EPOCH,
		barrierId: BARRIER,
		predicates: { elmDecision: "commit" },
	})

	// (4) FOREIGN execution — same ring, DIFFERENT task and epoch.
	recordCompletionIncident({
		stage: "completion_authority",
		outcome: "withheld",
		sessionId: FOREIGN_SESSION,
		taskId: FOREIGN_TASK,
		epoch: FOREIGN_EPOCH,
		barrierId: "barrier-ieef-foreign-3",
		predicates: { elmDecision: "hold", elmReason: "foreign_reason" },
	})
}

/**
 * Write the REAL archive for the subject through the incumbent exporter.
 *
 * Returns the ZIP path and the reopened flight-recorder member.
 */
const exportAndReopen = async () => {
	const captured = await captureManualIncident({
		operatorObservedTaskId: TASK,
		liveIdentity: { taskId: TASK, sessionId: SESSION, epoch: EPOCH },
	})
	expect(captured.incident).toBeDefined()
	const incident = captured.incident!
	const bundle = buildAutomaticIncidentExportBundle({
		incident,
		buildIdentity: BUILD_IDENTITY,
		evidenceInventory: collectEvidenceInventory({ taskId: TASK, sessionId: SESSION, epoch: EPOCH }, incident.sealedEvidence),
	})
	const zipPath = join(tmp, `clinemm-incident-${incident.incidentId}.zip`)
	await writeAutomaticIncidentZip(bundle, zipPath)
	return {
		zipPath,
		records: reopenArchive(zipPath, CIFR_MEMBER),
		members: reopenArchiveMembers(zipPath),
		incident,
	}
}

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "ieef01-"))
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
	clearManualIncidents()
})

afterEach(() => {
	clearCompletionIncidentRecorder()
	resetCompletionIncidentRecorderForTests()
	clearManualIncidents()
	rmSync(tmp, { recursive: true, force: true })
})

/** The authority-stage record carrying the given outcome. */
const authorityOf = (records: readonly Record<string, unknown>[], outcome: string) =>
	records.find((r) => r.stage === "completion_authority" && r.outcome === outcome)

describe("IEEF-01 — the recorder-to-ZIP evidence fidelity", () => {
	it("A01/A02 — the evidence present at the SOURCE is preserved in the REAL archive", async () => {
		seedCompletionEvidence()

		// --- EVIDENCE_PRESENT_AT_SOURCE --------------------------------
		// The incumbent recorder is read through its OWN public read API.
		const source = getCompletionIncidentRecords() as unknown as Record<string, unknown>[]
		const sourceWithheld = authorityOf(source, "withheld")
		expect(sourceWithheld).toBeDefined()
		expect(sourceWithheld?.predicates).toMatchObject({
			elmDecision: "hold",
			elmReason: SAFE_HELD_REASON,
		})
		expect(sourceWithheld?.markerIdentity).toBeDefined()
		// The SUBJECT's own records at source. The fourth record belongs to
		// a FOREIGN execution and is correctly excluded by subject selection
		// (A07), so it is not part of the expected archive count.
		const sourceSubjectRecordCount = source.filter((r) => r.taskId === TASK).length
		expect(sourceSubjectRecordCount).toBeGreaterThan(0)

		// --- THE REAL EXPORT -------------------------------------------
		const { records } = await exportAndReopen()

		// The member carries the subject's OWN records.
		expect(records.length).toBeGreaterThan(0)

		// A02 — the safe decision predicates survive the archive. This is
		// the load-bearing assertion: it FAILS on the pre-repair projection
		// and PASSES only when the allowlisted causal fields are carried.
		const exportedWithheld = authorityOf(records, "withheld")
		expect(exportedWithheld).toBeDefined()
		expect(exportedWithheld?.predicates).toBeDefined()
		expect(exportedWithheld?.predicates).toMatchObject({
			elmDecision: "hold",
			elmReason: SAFE_HELD_REASON,
		})

		// The projection does not DROP the subject's records: every one of
		// the subject's own source records reaches the archive.
		expect(records.length).toBe(sourceSubjectRecordCount)
	})

	it("A03 — withheld and authorized reasons remain DISTINGUISHABLE in the archive", async () => {
		seedCompletionEvidence()
		const { records } = await exportAndReopen()

		const withheld = authorityOf(records, "withheld")
		const authorized = authorityOf(records, "authorized")
		expect(withheld).toBeDefined()
		expect(authorized).toBeDefined()

		const withheldPredicates = withheld?.predicates as Record<string, unknown> | undefined
		const authorizedPredicates = authorized?.predicates as Record<string, unknown> | undefined
		expect(withheldPredicates?.elmReason).toBe(SAFE_HELD_REASON)
		expect(authorizedPredicates?.elmReason).toBe(SAFE_AUTHORIZED_REASON)
		// The two decisions are NOT collapsed into one indistinguishable
		// "completion_authority" fact.
		expect(withheldPredicates?.elmReason).not.toBe(authorizedPredicates?.elmReason)
		expect(withheldPredicates?.elmDecision).toBe("hold")
		expect(authorizedPredicates?.elmDecision).toBe("authorize")
	})

	it("A04 — marker identity and lifecycle identity remain CORRELATABLE", async () => {
		seedCompletionEvidence()
		const { records } = await exportAndReopen()

		const withheld = authorityOf(records, "withheld")
		const markerIdentity = withheld?.markerIdentity as Record<string, unknown> | undefined
		expect(markerIdentity).toBeDefined()
		expect(markerIdentity?.sessionId).toBe(SAFE_MARKER_SESSION)

		// The existing lifecycle / sequence identities are CONSERVED.
		expect(withheld?.taskId).toBe(TASK)
		expect(withheld?.sessionId).toBe(SESSION)
		expect(withheld?.epoch).toBe(EPOCH)
		expect(withheld?.barrierId).toBe(BARRIER)
		expect(typeof withheld?.eventSeq).toBe("number")

		// A reader can CORRELATE the marker identity with the lifecycle
		// identity: both are present on the same record.
		expect(markerIdentity?.epoch).toBe(withheld?.epoch)
	})

	it("A05 — false, zero and ABSENT predicate values stay DISTINCT", async () => {
		seedCompletionEvidence()
		const { records } = await exportAndReopen()

		const withheld = authorityOf(records, "withheld")
		const predicates = withheld?.predicates as Record<string, unknown> | undefined
		expect(predicates).toBeDefined()

		// `false` is a VALUE, not an absence.
		expect(predicates?.sessionMatched).toBe(false)
		expect(Object.hasOwn(predicates ?? {}, "sessionMatched")).toBe(true)

		// `0` is a VALUE, not an absence and not `false`.
		expect(predicates?.unconsumedOwnedTerminalResultCount).toBe(0)
		expect(Object.hasOwn(predicates ?? {}, "unconsumedOwnedTerminalResultCount")).toBe(true)

		// ABSENT stays absent — it is never manufactured as `false` or `0`.
		expect(Object.hasOwn(predicates ?? {}, "heldObligation")).toBe(false)

		// The three are mutually distinguishable.
		expect(predicates?.sessionMatched).not.toBe(0)
		expect(predicates?.unconsumedOwnedTerminalResultCount).not.toBe(false)
	})

	it("A06 — a missing source is NOT represented as an authoritative zero-event capture", async () => {
		// No completion evidence is recorded at all.
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK,
			liveIdentity: { taskId: TASK, sessionId: SESSION, epoch: EPOCH },
		})
		const incident = captured.incident!
		const inventory = collectEvidenceInventory({ taskId: TASK, sessionId: SESSION, epoch: EPOCH }, incident.sealedEvidence)
		const flight = inventory.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")
		expect(flight).toBeDefined()
		// The source reports ZERO selected records — and its availability
		// vocabulary says WHY. It is never `AVAILABLE` with zero records.
		expect(flight?.selectedRecordCount).toBe(0)
		expect(flight?.availability).not.toBe("AVAILABLE")
		// The unavailability carries an explicit reason.
		expect(typeof flight?.reason).toBe("string")
		expect(flight?.reason?.length).toBeGreaterThan(0)
	})

	it("A07 — a FOREIGN task/epoch is never included", async () => {
		seedCompletionEvidence()
		const { records } = await exportAndReopen()

		// The subject's own evidence is present...
		expect(records.some((r) => r.taskId === TASK)).toBe(true)
		// ...and the foreign execution's record is NOT.
		expect(records.some((r) => r.taskId === FOREIGN_TASK)).toBe(false)
		expect(records.some((r) => r.sessionId === FOREIGN_SESSION)).toBe(false)
		// A foreign predicate reason never appears anywhere in the member.
		expect(JSON.stringify(records)).not.toContain("foreign_reason")
	})

	it("A08 — sensitive fields remain EXCLUDED from the archive", async () => {
		seedCompletionEvidence()
		const { zipPath } = await exportAndReopen()

		// The whole ARCHIVE (not just one member) must be free of the
		// sensitive value and of any non-allowlisted detail key.
		const out = mkdtempSync(join(tmpdir(), "ieef01-a08-"))
		execFileSync("unzip", ["-q", "-o", zipPath, "-d", out], { stdio: "pipe" })
		try {
			const members = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" })
				.split("\n")
				.map((l) => l.trim())
				.filter((l) => l.length > 0)
			const combined = members
				.filter((m) => !m.endsWith("/"))
				.map((m) => {
					try {
						return readFileSync(join(out, m), "utf8")
					} catch {
						return ""
					}
				})
				.join("\n")
			// The non-allowlisted sensitive value never reaches the archive.
			expect(combined).not.toContain("SUPER_SECRET_PROMPT_TEXT")
			// The key itself is not forwarded either.
			expect(combined).not.toContain("rawPrompt")
		} finally {
			rmSync(out, { recursive: true, force: true })
		}
	})

	it("A09 — the EXISTING archive members are conserved", async () => {
		seedCompletionEvidence()
		const { members } = await exportAndReopen()

		// The canonical archive shape is unchanged by the repair.
		for (const required of [
			"manifest.json",
			"evidence-index.json",
			"evidence-completion-flight-recorder.jsonl",
			"evidence-turn-state-writers.jsonl",
		]) {
			expect(members).toContain(required)
		}
	})

	it("A10 — the recorder's own record shape is UNCHANGED by the export projection", async () => {
		seedCompletionEvidence()
		const before = getCompletionIncidentRecords()

		await exportAndReopen()

		// The export never mutates the recorder: the source-of-truth records
		// are identical after a dump (dump != clear, and projection is a
		// pure read).
		const after = getCompletionIncidentRecords()
		expect(after.length).toBe(before.length)
		expect(JSON.stringify(after)).toBe(JSON.stringify(before))
	})
	/**
	 * C1/W1 — ADVERSARIAL: sensitive text under an ALLOWED key.
	 *
	 * IEEF-01 closed the KEY surface and nothing else. The pre-C1 projection
	 * forwarded ANY string of up to 512 characters under an allowlisted key, so
	 * a free-form VALUE that landed in `elmReason` / `holdReason` escaped the
	 * exporter through the real archive.
	 *
	 * This is the PRODUCTION shape, not a contrived one: the failure path of the
	 * authority runtime stamps an arbitrary message into `elmReason`
	 * (`reason: err instanceof Error ? err.message : String(err)`), and an error
	 * message can carry a provider response body, a filesystem path or a
	 * credential fragment.
	 *
	 * The stimuli are adversarial; the RECORDING, SELECTION, PROJECTION,
	 * SERIALIZATION and ARCHIVE boundaries are the real production ones.
	 */
	it("C1-W1 — sensitive text under an ALLOWED key does not escape the exporter", async () => {
		const SENSITIVE_PROMPT = "please summarise the customer private statement for me"
		const SENSITIVE_CREDENTIAL = "sk-ant-api03-LEAKEDCREDENTIALVALUE"
		const SENSITIVE_PATH = "/Users/operator/private/secrets.env"

		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "withheld",
			sessionId: SESSION,
			taskId: TASK,
			epoch: EPOCH,
			barrierId: BARRIER,
			predicates: {
				// LEGITIMATE — the decision itself is a bounded vocabulary value.
				elmDecision: "hold",
				// UNSAFE — free-form PROSE in an allowed reason slot.
				elmReason: SENSITIVE_PROMPT,
				// UNSAFE — a CREDENTIAL in an allowed reason slot.
				holdReason: SENSITIVE_CREDENTIAL,
				// UNSAFE — a boolean slot carrying a coerced string.
				sessionMatched: "false",
				// UNSAFE — corrupt cardinalities.
				unconsumedOwnedTerminalResultCount: 2.5,
				heldJobIdsCount: -1,
				activeNotifyCount: Number.NaN,
				// LEGITIMATE — `0` and `false` must survive AS THEMSELVES.
				unresolvedContainmentFailureCount: 0,
				heldObligation: false,
			},
			detail: {
				// UNSAFE — a filesystem PATH in an allowed reason slot.
				commitOrigin: SENSITIVE_PATH,
				// UNSAFE — a STRUCTURED value in a scalar slot.
				preservedPreviousReason: ["an", "array"],
				// LEGITIMATE — a bounded reason token survives.
				holdReason: "unresolved_containment_failure",
			},
		})

		// --- THE PRE-CORRECTION REASON GRAMMAR ---------------------------
		// The pre-correction projection accepted any value satisfying this
		// IDENTIFIER grammar. Every synthetic credential below satisfies it,
		// which is precisely the P0: an arbitrary alphanumeric PASSWORD and an
		// underscore-prefixed TOKEN are well-formed identifiers, so an
		// arbitrary credential could leave the host under an ALLOWED key.
		const PRE_CORRECTION_REASON_GRAMMAR = /^[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*$/
		const SYNTHETIC_PASSWORD = "correcthorsebatterystaple"
		// The `ghp_` prefix is the GitHub token convention and the body is
		// deliberately a synthetic placeholder: the value must be SHAPED like
		// a credential (so the pre-correction grammar accepts it) without
		// matching a real-credential detector, so the repository's own
		// pre-commit secret scan stays armed.
		const SYNTHETIC_GITHUB_TOKEN = "ghp_SYNTHETICTOKENVALUE"
		const SYNTHETIC_AWS_ACCESS_KEY = "AKIAIOSFODNN7EXAMPLE"
		for (const credentialShaped of [SYNTHETIC_PASSWORD, SYNTHETIC_GITHUB_TOKEN, SYNTHETIC_AWS_ACCESS_KEY]) {
			expect(PRE_CORRECTION_REASON_GRAMMAR.test(credentialShaped)).toBe(true)
		}

		// Each credential-shaped value is stamped into BOTH reason slots the
		// coordinator can write: the decision reason and the detail reason.
		for (const credentialShaped of [SYNTHETIC_PASSWORD, SYNTHETIC_GITHUB_TOKEN, SYNTHETIC_AWS_ACCESS_KEY]) {
			recordCompletionIncident({
				stage: "completion_authority",
				outcome: "withheld",
				sessionId: SESSION,
				taskId: TASK,
				epoch: EPOCH,
				barrierId: BARRIER,
				predicates: { elmDecision: "hold", elmReason: credentialShaped },
				detail: { holdReason: credentialShaped },
			})
		}

		// The INCUMBENT FAILURE path: `elmReason` carries the RAW ERROR
		// MESSAGE (`reason: err instanceof Error ? err.message : String(err)`)
		// while `elmClassification` is the bounded classification. Only the
		// classified decision may be exported.
		const FAILURE_MESSAGE = `kernel decode failed: password=${SYNTHETIC_PASSWORD} token=${SYNTHETIC_GITHUB_TOKEN} key=${SYNTHETIC_AWS_ACCESS_KEY}`
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "failed",
			sessionId: SESSION,
			taskId: TASK,
			epoch: EPOCH,
			barrierId: BARRIER,
			predicates: {
				elmDecision: "failure",
				elmClassification: "elm_authority_kernel_error",
				elmReason: FAILURE_MESSAGE,
			},
		})

		// A LEGITIMATE completion reason travels beside them, so the witness
		// proves availability is CONSERVED, not traded away for privacy.
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "withheld",
			sessionId: SESSION,
			taskId: TASK,
			epoch: EPOCH,
			barrierId: BARRIER,
			predicates: { elmDecision: "hold", elmReason: "scheduled_continuation" },
			detail: { holdReason: "unresolved_containment_failure" },
		})

		const { zipPath, records } = await exportAndReopen()

		// THE ADVERSARIAL ASSERTION: the sensitive values reach NO member of
		// the REAL archive on disk, under ANY key.
		const out = mkdtempSync(join(tmpdir(), "ieef01-c1w1-"))
		execFileSync("unzip", ["-q", "-o", zipPath, "-d", out], { stdio: "pipe" })
		try {
			const members = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" })
				.split("\n")
				.map((line) => line.trim())
				.filter((line) => line.length > 0)
			const combined = members
				.filter((member) => !member.endsWith("/"))
				.map((member) => {
					try {
						return readFileSync(join(out, member), "utf8")
					} catch {
						return ""
					}
				})
				.join("\n")
			expect(combined).not.toContain(SENSITIVE_PROMPT)
			expect(combined).not.toContain(SENSITIVE_CREDENTIAL)
			expect(combined).not.toContain(SENSITIVE_PATH)
			expect(combined).not.toContain("LEAKEDCREDENTIALVALUE")
			// The credential-shaped values that satisfied the PRE-CORRECTION
			// grammar are absent from EVERY member of the real archive.
			expect(combined).not.toContain(SYNTHETIC_PASSWORD)
			expect(combined).not.toContain(SYNTHETIC_GITHUB_TOKEN)
			expect(combined).not.toContain(SYNTHETIC_AWS_ACCESS_KEY)
			expect(combined).not.toContain(FAILURE_MESSAGE)
		} finally {
			rmSync(out, { recursive: true, force: true })
		}

		// The unsafe VALUES are OMITTED — not coerced, not truncated, not
		// re-typed into a neighbouring fact.
		const exported = authorityOf(records, "withheld")
		expect(exported).toBeDefined()
		const predicates = exported?.predicates as Record<string, unknown> | undefined
		expect(predicates).toBeDefined()
		expect(Object.hasOwn(predicates ?? {}, "elmReason")).toBe(false)
		expect(Object.hasOwn(predicates ?? {}, "holdReason")).toBe(false)
		expect(Object.hasOwn(predicates ?? {}, "sessionMatched")).toBe(false)
		expect(Object.hasOwn(predicates ?? {}, "unconsumedOwnedTerminalResultCount")).toBe(false)
		expect(Object.hasOwn(predicates ?? {}, "heldJobIdsCount")).toBe(false)
		expect(Object.hasOwn(predicates ?? {}, "activeNotifyCount")).toBe(false)

		const detail = exported?.detail as Record<string, unknown> | undefined
		expect(Object.hasOwn(detail ?? {}, "commitOrigin")).toBe(false)
		expect(Object.hasOwn(detail ?? {}, "preservedPreviousReason")).toBe(false)

		// FIDELITY IS CONSERVED beside the privacy tightening: the bounded
		// decision, the `false`, the `0` and the safe detail reason survive.
		expect(predicates?.elmDecision).toBe("hold")
		expect(predicates?.heldObligation).toBe(false)
		expect(predicates?.unresolvedContainmentFailureCount).toBe(0)
		expect(detail?.holdReason).toBe("unresolved_containment_failure")

		// --- THE FAILURE PATH ------------------------------------------
		// The bounded CLASSIFICATION is preserved...
		const failed = authorityOf(records, "failed")
		expect(failed).toBeDefined()
		const failedPredicates = failed?.predicates as Record<string, unknown> | undefined
		expect(failedPredicates?.elmClassification).toBe("elm_authority_kernel_error")
		// ...and the arbitrary failure MESSAGE is never exported as a reason:
		// `elmReason` is stamped by the HOLD producer only, so the failure
		// path cannot export its error text through it.
		expect(Object.hasOwn(failedPredicates ?? {}, "elmReason")).toBe(false)

		// Every credential-shaped reason record is OMITTED — not coerced and
		// not truncated into a neighbouring fact.
		const credentialShapedRecords = records.filter((record) => {
			const recordPredicates = record.predicates as Record<string, unknown> | undefined
			return [SYNTHETIC_PASSWORD, SYNTHETIC_GITHUB_TOKEN, SYNTHETIC_AWS_ACCESS_KEY].some(
				(value) => recordPredicates?.elmReason === value,
			)
		})
		expect(credentialShapedRecords).toHaveLength(0)

		// --- LEGITIMATE REASONS REMAIN AVAILABLE -----------------------
		// The privacy tightening costs no fidelity: a real Elm hold reason and
		// a real C10 detail reason both survive the same archive write.
		const legitimate = records.filter(
			(record) => (record.predicates as Record<string, unknown> | undefined)?.elmReason === "scheduled_continuation",
		)
		expect(legitimate).toHaveLength(1)
		expect((legitimate[0]?.detail as Record<string, unknown> | undefined)?.holdReason).toBe("unresolved_containment_failure")
	})

	/**
	 * C1/W1 — SAME TASK, DIFFERENT EPOCH: isolation on the INCUMBENT selection
	 * path.
	 *
	 * The subject's epoch is authoritative here, so the completion evidence is
	 * selected `EXACT_SUBJECT` through `matchesSubject(record, subject,
	 * epochRequired = true)` over the LIVE recorder ring. A record of the SAME
	 * task and the SAME session that belongs to a DIFFERENT epoch is a
	 * DIFFERENT execution of that task, so the incumbent selector must EXCLUDE
	 * it: nothing the other execution decided may be attributed to this
	 * incident.
	 */
	it("C1-W1 — a same-task different-epoch record is EXCLUDED by the incumbent selection", async () => {
		const OTHER_EPOCH = EPOCH + 1
		// Distinct LEGITIMATE reason codes discriminate the EPOCH axis: a
		// reason is projected only from its closed vocabulary, so the marker
		// must be a code the incumbent producer can actually emit.
		const THIS_EPOCH_MARKER = "pending_prompt"
		const OTHER_EPOCH_MARKER = "running_background_job"

		// THIS epoch — the subject's own execution.
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "withheld",
			sessionId: SESSION,
			taskId: TASK,
			epoch: EPOCH,
			barrierId: BARRIER,
			predicates: { elmDecision: "hold", elmReason: THIS_EPOCH_MARKER },
		})
		// SAME task, SAME session, DIFFERENT epoch — a different execution.
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "withheld",
			sessionId: SESSION,
			taskId: TASK,
			epoch: OTHER_EPOCH,
			barrierId: BARRIER,
			predicates: { elmDecision: "hold", elmReason: OTHER_EPOCH_MARKER },
		})

		// --- 1. The subject's epoch IS authoritative -> EXACT isolation ----
		// `collectEvidenceInventory(subject, undefined)` is the INCUMBENT
		// live-join selection: every canonical source is filtered by
		// `matchesSubject(record, subject, epochRequired = true)`.
		const exact = collectEvidenceInventory({ taskId: TASK, sessionId: SESSION, epoch: EPOCH }, undefined)
		const exactFlight = exact.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")
		expect(exactFlight).toBeDefined()
		// The scope is DECLARED as exact because the subject's epoch is known.
		expect(exactFlight?.identityScope).toBe("EXACT_SUBJECT")

		const exactRecords = (exactFlight?.records ?? []) as readonly Record<string, unknown>[]
		// The epoch axis is the ONLY axis that differs, so its exclusion is
		// demonstrated independently of task and session.
		const exactEpochs = exactRecords.filter((r) => r.taskId === TASK).map((r) => r.epoch)
		expect(exactEpochs).toContain(EPOCH)
		expect(exactEpochs).not.toContain(OTHER_EPOCH)

		// The excluded execution's decision evidence never appears.
		const exactSerialized = JSON.stringify(exactRecords)
		expect(exactSerialized).toContain(THIS_EPOCH_MARKER)
		expect(exactSerialized).not.toContain(OTHER_EPOCH_MARKER)

		// --- 2. The subject's epoch is NOT authoritative -> the selector is
		// HONEST about the WEAKER scope -----------------------------------
		// The manual seal is deliberately TASK-scoped: it is taken at the
		// capture boundary, when the epoch may not be authoritative yet. The
		// incumbent selector then retains both executions of the task and
		// DECLARES that weaker scope — it never reports EXACT_SUBJECT while
		// carrying a different epoch.
		const taskScoped = collectEvidenceInventory({ taskId: TASK, sessionId: SESSION }, undefined)
		const taskScopedFlight = taskScoped.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")
		expect(taskScopedFlight).toBeDefined()
		expect(taskScopedFlight?.identityScope).toBe("TASK_SCOPED")
	})
})

/**
 * ACT-CLINEMM-OPD-01-C8-C1-C1-C1-TERMINAL-CAPTURE-EXPORT-FIDELITY-01
 *
 * THE C8 TERMINAL-ATTRIBUTION ARCHIVE-FIDELITY WITNESS.
 *
 * The C8/C1/C1 terminal attribution capture stamps SEVEN bounded, finite
 * classified fields into the `terminal_occurrence_admission` CIFR detail map.
 * The production archive projection is a CLOSED key-and-value-domain
 * projection, so a field the projection does not DECLARE never reaches the
 * incident ZIP at all.
 *
 * This witness therefore exercises the ACTUAL archive seam — manual capture,
 * sealed evidence inventory, bundle builder, ZIP writer, then `unzip` and the
 * parsed JSONL member — and asserts the seven bounded fields survive it, that
 * absence stays absent, and that an unsupported value under a new allowed name
 * is OMITTED from the archive on disk.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. The stimulus is an
 * inert, stage-correct CIFR capsule; the recording, selection, projection,
 * serialization and archive boundaries are the real production ones. This
 * verifies EXPORT FIDELITY, never runtime emitter attribution.
 */
describe("ACT-CLINEMM-OPD-01-C8-C1-C1-C1 — the bounded C8 terminal attribution archive fidelity", () => {
	const TERMINAL_STAGE = "terminal_occurrence_admission" as const
	const OCCURRENCE = "run-ieef-c8-owner-1"

	/** Record ONE inert, stage-correct terminal admission capsule. */
	const recordTerminalAdmission = (detail: Record<string, unknown>, outcome: "admitted" | "rejected" = "admitted") => {
		recordCompletionIncident({
			stage: TERMINAL_STAGE,
			outcome,
			sessionId: SESSION,
			taskId: TASK,
			epoch: EPOCH,
			barrierId: BARRIER,
			predicates: {
				acceptedOwnerBound: true,
				incomingOccurrencePresent: true,
				occurrenceMatchesAcceptedOwner: true,
				acceptedOwnerPendingStart: false,
				admissionAuthorized: outcome === "admitted",
			},
			detail: detail as Parameters<typeof recordCompletionIncident>[0]["detail"],
		})
	}

	/** The ARCHIVED terminal-admission records of the subject. */
	const terminalAdmissionsOf = (records: readonly Record<string, unknown>[]) =>
		records.filter((r) => r.stage === TERMINAL_STAGE)

	const detailOf = (record: Record<string, unknown> | undefined) => record?.detail as Record<string, unknown> | undefined

	/** Every member's text, read back from the ZIP ON DISK. */
	const archiveTextOnDisk = (zipPath: string): string => {
		const out = mkdtempSync(join(tmpdir(), "ieef01-c8-read-"))
		execFileSync("unzip", ["-q", "-o", zipPath, "-d", out], { stdio: "pipe" })
		try {
			const members = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" })
				.split("\n")
				.map((line) => line.trim())
				.filter((line) => line.length > 0)
			return members
				.filter((member) => !member.endsWith("/"))
				.map((member) => {
					try {
						return readFileSync(join(out, member), "utf8")
					} catch {
						return ""
					}
				})
				.join("\n")
		} finally {
			rmSync(out, { recursive: true, force: true })
		}
	}

	it("C8-C1-C1-C1 — the SEVEN bounded attribution fields survive the REAL archive", async () => {
		// The BOUND projection an occurrence-bound runtime terminal produces:
		// every value is a member of its OWN finite module vocabulary.
		const BOUND_DETAIL = {
			acceptedOwnerGeneration: 2,
			acceptedOwnerOccurrence: OCCURRENCE,
			incomingTerminalOccurrence: OCCURRENCE,
			terminalEventKind: "done",
			terminalReasonClass: "aborted",
			terminalProducerOrigin: "RUNTIME_TERMINAL_RECORD",
			terminalProducerIngressLinkage: "BOUND_EXACT_OCCURRENCE",
			runtimeTerminalStatusClass: "aborted",
			runtimeStopReasonClass: "execution_stagnation_recovery_exhausted",
			runtimeStagnationOutcomeClass: "applied",
		}
		recordTerminalAdmission(BOUND_DETAIL)

		// EVIDENCE_PRESENT_AT_SOURCE — the incumbent recorder's own read API.
		const source = terminalAdmissionsOf(getCompletionIncidentRecords() as unknown as Record<string, unknown>[])
		expect(source).toHaveLength(1)
		expect(detailOf(source[0])).toMatchObject(BOUND_DETAIL)

		const { records } = await exportAndReopen()
		const archived = terminalAdmissionsOf(records)
		expect(archived).toHaveLength(1)
		const detail = detailOf(archived[0])
		expect(detail).toBeDefined()

		// Each of the SEVEN survives with its EXACT value and its own type.
		expect(detail?.terminalEventKind).toBe("done")
		expect(detail?.terminalReasonClass).toBe("aborted")
		expect(detail?.terminalProducerOrigin).toBe("RUNTIME_TERMINAL_RECORD")
		expect(detail?.terminalProducerIngressLinkage).toBe("BOUND_EXACT_OCCURRENCE")
		expect(detail?.runtimeTerminalStatusClass).toBe("aborted")
		expect(detail?.runtimeStopReasonClass).toBe("execution_stagnation_recovery_exhausted")
		expect(detail?.runtimeStagnationOutcomeClass).toBe("applied")
		for (const key of [
			"terminalEventKind",
			"terminalReasonClass",
			"terminalProducerOrigin",
			"terminalProducerIngressLinkage",
			"runtimeTerminalStatusClass",
			"runtimeStopReasonClass",
			"runtimeStagnationOutcomeClass",
		]) {
			expect(typeof detail?.[key]).toBe("string")
		}

		// The EXISTING occurrence fields are conserved beside them.
		expect(detail?.acceptedOwnerGeneration).toBe(2)
		expect(detail?.acceptedOwnerOccurrence).toBe(OCCURRENCE)
		expect(detail?.incomingTerminalOccurrence).toBe(OCCURRENCE)
	})

	it("C8-C1-C1-C1 — UNKNOWN / UNBOUND and ABSENT runtime fields stay faithful", async () => {
		// The UNBOUND projection: no occurrence-bound runtime record exists.
		// The optional runtime fields are ABSENT at source and must stay so.
		recordTerminalAdmission({
			acceptedOwnerGeneration: 0,
			terminalEventKind: "UNKNOWN",
			terminalReasonClass: "UNKNOWN",
			terminalProducerOrigin: "UNKNOWN",
			terminalProducerIngressLinkage: "UNBOUND",
		})

		const { records } = await exportAndReopen()
		const archived = terminalAdmissionsOf(records)
		expect(archived).toHaveLength(1)
		const detail = detailOf(archived[0])
		expect(detail).toBeDefined()

		expect(detail?.terminalEventKind).toBe("UNKNOWN")
		expect(detail?.terminalReasonClass).toBe("UNKNOWN")
		expect(detail?.terminalProducerOrigin).toBe("UNKNOWN")
		expect(detail?.terminalProducerIngressLinkage).toBe("UNBOUND")
		expect(detail?.acceptedOwnerGeneration).toBe(0)

		// ABSENT stays ABSENT: no occurrence, producer association or runtime
		// class is MANUFACTURED by the export.
		for (const absentKey of [
			"runtimeTerminalStatusClass",
			"runtimeStopReasonClass",
			"runtimeStagnationOutcomeClass",
			"acceptedOwnerOccurrence",
			"incomingTerminalOccurrence",
		]) {
			expect(Object.hasOwn(detail ?? {}, absentKey)).toBe(false)
		}
	})

	it("C8-C1-C1-C1 — a legitimate REASON_REDACTED class is RETAINED exactly", async () => {
		// The source legitimately stamps the bounded redaction sentinel when the
		// raw terminal reason was outside the recognised vocabulary. The export
		// carries THAT class; it never substitutes UNKNOWN or the raw value.
		recordTerminalAdmission({
			acceptedOwnerGeneration: 1,
			terminalEventKind: "UNKNOWN",
			terminalReasonClass: "REASON_REDACTED",
			terminalProducerOrigin: "RUNTIME_TERMINAL_RECORD",
			terminalProducerIngressLinkage: "BOUND_EXACT_OCCURRENCE",
			runtimeTerminalStatusClass: "failed",
			runtimeStopReasonClass: "REASON_REDACTED",
			runtimeStagnationOutcomeClass: "REASON_REDACTED",
		})

		const { records } = await exportAndReopen()
		const detail = detailOf(terminalAdmissionsOf(records)[0])
		expect(detail?.terminalReasonClass).toBe("REASON_REDACTED")
		expect(detail?.runtimeStopReasonClass).toBe("REASON_REDACTED")
		expect(detail?.runtimeStagnationOutcomeClass).toBe("REASON_REDACTED")
		expect(detail?.terminalProducerOrigin).toBe("RUNTIME_TERMINAL_RECORD")
		expect(detail?.runtimeTerminalStatusClass).toBe("failed")
	})

	it("C8-C1-C1-C1 — unsupported values under the NEW allowed names are OMITTED from the REAL archive", async () => {
		// A private/free-form sentinel under each new allowed name. None of these
		// values belongs to its OWN field's finite vocabulary, so NONE may reach
		// any member of the archive on disk.
		const PRIVATE_SENTINEL = "sk-ant-api03-TERMINALSENTINELLE4K"
		const PROSE_SENTINEL = "please summarise the private statement for me"
		const PATH_SENTINEL = "/Users/operator/private/terminal.env"

		// (1) Free-form / credential-shaped text under EVERY new name.
		recordTerminalAdmission({
			acceptedOwnerGeneration: 1,
			acceptedOwnerOccurrence: OCCURRENCE,
			incomingTerminalOccurrence: OCCURRENCE,
			terminalEventKind: PRIVATE_SENTINEL,
			terminalReasonClass: PROSE_SENTINEL,
			terminalProducerOrigin: PATH_SENTINEL,
			terminalProducerIngressLinkage: PRIVATE_SENTINEL,
			runtimeTerminalStatusClass: PROSE_SENTINEL,
			runtimeStopReasonClass: PRIVATE_SENTINEL,
			runtimeStagnationOutcomeClass: PATH_SENTINEL,
		})

		// (2) WRONG TYPES under every new name (a structured value, a number, a
		// boolean, a stringified boolean). None is a finite class string.
		recordTerminalAdmission({
			acceptedOwnerGeneration: 1,
			terminalEventKind: ["done"],
			terminalReasonClass: 42,
			terminalProducerOrigin: true,
			terminalProducerIngressLinkage: "false",
			runtimeTerminalStatusClass: { class: "aborted" },
			runtimeStopReasonClass: 0,
			runtimeStagnationOutcomeClass: null,
		})

		// (3) OTHER-FIELD values: each value is a REAL member of a DIFFERENT
		// finite vocabulary, so only the FIELD-SPECIFIC domain can reject it.
		recordTerminalAdmission({
			acceptedOwnerGeneration: 1,
			// `aborted` is a legacy reason class, NOT a terminal event kind.
			terminalEventKind: "aborted",
			// A runtime stop reason is NOT a legacy terminal reason class.
			terminalReasonClass: "execution_stagnation_recovery_exhausted",
			// A linkage verdict is NOT a producer origin.
			terminalProducerOrigin: "BOUND_EXACT_OCCURRENCE",
			// A producer origin is NOT a linkage verdict.
			terminalProducerIngressLinkage: "RUNTIME_TERMINAL_RECORD",
			// A legacy reason class is NOT a runtime status class.
			runtimeTerminalStatusClass: "aborted_done",
			// A stagnation outcome is NOT a runtime stop reason class.
			runtimeStopReasonClass: "applied",
			// A runtime status class is NOT a stagnation outcome.
			runtimeStagnationOutcomeClass: "aborted",
		})

		// (4) A valid record beside them, so availability is CONSERVED rather
		// than traded away for privacy, and an UNKNOWN field name is omitted.
		recordTerminalAdmission({
			acceptedOwnerGeneration: 1,
			terminalEventKind: "done",
			terminalReasonClass: "completed",
			terminalProducerOrigin: "UNKNOWN",
			terminalProducerIngressLinkage: "UNBOUND",
			// An UNKNOWN detail name is never forwarded, whatever its value.
			terminalRawReason: PRIVATE_SENTINEL,
			privateTerminalNote: PROSE_SENTINEL,
		})

		const { zipPath, records } = await exportAndReopen()

		// THE ARCHIVE ON DISK carries none of the private / free-form content,
		// under ANY key of ANY member.
		const combined = archiveTextOnDisk(zipPath)
		expect(combined).not.toContain(PRIVATE_SENTINEL)
		expect(combined).not.toContain(PROSE_SENTINEL)
		expect(combined).not.toContain(PATH_SENTINEL)
		expect(combined).not.toContain("terminalRawReason")
		expect(combined).not.toContain("privateTerminalNote")

		const archived = terminalAdmissionsOf(records)
		expect(archived).toHaveLength(4)
		const SEVEN_KEYS = [
			"terminalEventKind",
			"terminalReasonClass",
			"terminalProducerOrigin",
			"terminalProducerIngressLinkage",
			"runtimeTerminalStatusClass",
			"runtimeStopReasonClass",
			"runtimeStagnationOutcomeClass",
		]

		// Records (1), (2) and (3): EVERY new name is OMITTED — the export
		// never coerces, truncates or re-types an unsupported value.
		for (const record of archived.slice(0, 3)) {
			const detail = detailOf(record)
			for (const key of SEVEN_KEYS) {
				expect(Object.hasOwn(detail ?? {}, key)).toBe(false)
			}
		}

		// Record (4): the legitimate finite values SURVIVE...
		const legitimate = detailOf(archived[3])
		expect(legitimate?.terminalEventKind).toBe("done")
		expect(legitimate?.terminalReasonClass).toBe("completed")
		expect(legitimate?.terminalProducerOrigin).toBe("UNKNOWN")
		expect(legitimate?.terminalProducerIngressLinkage).toBe("UNBOUND")
		// ...and the ABSENT optional runtime fields stay absent.
		expect(Object.hasOwn(legitimate ?? {}, "runtimeTerminalStatusClass")).toBe(false)
		expect(Object.hasOwn(legitimate ?? {}, "runtimeStopReasonClass")).toBe(false)
		expect(Object.hasOwn(legitimate ?? {}, "runtimeStagnationOutcomeClass")).toBe(false)
	})
})
