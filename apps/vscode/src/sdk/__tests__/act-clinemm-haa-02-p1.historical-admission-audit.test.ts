/**
 * ACT-CLINEMM-HAA-02-P1 — HISTORICAL ADMISSION AUDIT OBSERVATION (passive).
 *
 * BOUNDED QUESTION. Does the incumbent host-generated v2-capture diagnostic
 * JSONL support a truthful, privacy-minimized, retrospective passive audit
 * observation for human review — without fabricating admission semantics?
 *
 * EVIDENCE CLASSES USED HERE (honest classification)
 * --------------------------------------------------
 *   REAL_PRODUCTION_SEAM   Q1 emits through the REAL production emitter
 *                          `emitV2Capture` into a test-owned disposable path
 *                          and reads it back through the REAL passive reader.
 *                          Q0 is a structural conservation check on the
 *                          production module source (imports only node:fs; no
 *                          write/dispatch/emission primitives).
 *   SYNTHETIC_INERT        All record values are synthetic inert tokens; the
 *                          test-owned `mkdtempSync(tmpdir())` root is removed
 *                          after every case. No real task/session, no real
 *                          command, no provider, no network, no credentials.
 *   SOURCE_SUBSTITUTED     The SdkController call-site that emits
 *                          `hostDecision.compose.v2` in production is NOT run
 *                          here (no real approval flow). In Q1 the test supplies
 *                          synthetic arguments to the REAL emitter; in the other
 *                          cases the test writes JSONL text with the exact
 *                          emitter record shape. That substitution is declared
 *                          in the ACT evidence, never reported as a live run.
 *
 * PRODUCER CORRESPONDENCE. HAA-02-06/07/08/10 established that no incumbent
 * record carries an occurrence-correlated admission decision. The selected
 * source observes the composed host POLICY decision only. Every observation
 * therefore keeps `event.admissionFact === "NotEstablished"`.
 *
 * FAILURE SEMANTICS / NON-INTERFERENCE. The reader never writes, dispatches,
 * schedules or retries. Reading an archive leaves the file and directory
 * untouched.
 */
import { appendFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	formatHaa02p1ObservationForHuman,
	observeHaa02p1HistoricalAudit,
	observeHaa02p1HistoricalAuditFromFile,
	readHaa02p1AuditArchiveFromText,
	readHaa02p1ObservationFromText,
	serializeHaa02p1Observation,
} from "../historical-admission-audit"
import { __resetV2CaptureForTests, emitV2Capture } from "../v2-capture"

const CORR = "SYNTHCORR01"
const DIGEST = "a1b2c3d4e5f6"
const OTHER_DIGEST = "0f1e2d3c4b5a"

function line(record: unknown): string {
	return JSON.stringify(record)
}

function archive(...records: string[]): string {
	return records.join("\n")
}

function recordEntry(correlationId: string, commandDigest: string) {
	return {
		codePoint: "approval.entry.v2",
		correlationId,
		commandDigest,
		scope: "request",
		data: { toolName: "synthetic_probe", isCommand: true },
	}
}

function recordDecision(correlationId: string, commandDigest: string, finalDecision?: string, finalSource?: string) {
	const data: Record<string, unknown> = {}
	if (finalDecision !== undefined) data.finalDecision = finalDecision
	if (finalSource !== undefined) data.finalSource = finalSource
	return { codePoint: "hostDecision.compose.v2", correlationId, commandDigest, scope: "request", data }
}

function recordTerminal(correlationId: string, commandDigest: string) {
	return { codePoint: "approval.terminal.v2", correlationId, commandDigest, scope: "request", data: {} }
}

describe("ACT-CLINEMM-HAA-02-P1 historical admission audit (passive)", () => {
	let tempRoot: string
	let originalCapturePath: string | undefined

	beforeEach(() => {
		originalCapturePath = process.env.CLINEMM_CAPTURE_V2_PATH
		tempRoot = mkdtempSync(join(tmpdir(), "haa02p1-audit-"))
	})

	afterEach(() => {
		if (originalCapturePath === undefined) delete process.env.CLINEMM_CAPTURE_V2_PATH
		else process.env.CLINEMM_CAPTURE_V2_PATH = originalCapturePath
		__resetV2CaptureForTests()
		try {
			rmSync(tempRoot, { recursive: true, force: true })
		} catch {
			// best-effort cleanup of test-owned storage
		}
	})

	function recordObservation(name: string, observation: unknown): void {
		const target = process.env.HAA02P1_OBSERVATION_FILE
		if (!target) return
		try {
			appendFileSync(target, `${JSON.stringify({ name, observation })}\n`, { encoding: "utf8" })
		} catch {
			// observation receipt is best-effort evidence only
		}
	}

	it("Q0 baseline conservation: the audit module is passive and has no operational coupling", () => {
		const moduleSource = readFileSync(new URL("../historical-admission-audit.ts", import.meta.url), "utf8")
		const importLines = moduleSource.split("\n").filter((line) => line.trimStart().startsWith("import "))
		expect(importLines).toHaveLength(1)
		expect(importLines[0]).toContain('"node:fs"')
		expect(moduleSource).not.toMatch(/appendFileSync|writeFileSync|unlinkSync|rmSync|child_process|emitV2Capture\(|fetch\(/)
	})

	it("Q1 supported host policy decision observation is interpreted with explicit provenance scope", () => {
		const archivePath = join(tempRoot, "real-emitter.jsonl")
		process.env.CLINEMM_CAPTURE_V2_PATH = archivePath
		__resetV2CaptureForTests()
		emitV2Capture({
			codePoint: "approval.entry.v2",
			correlationId: CORR,
			commandDigest: DIGEST,
			data: { toolName: "synthetic_probe", isCommand: true },
		})
		emitV2Capture({
			codePoint: "hostDecision.compose.v2",
			correlationId: CORR,
			commandDigest: DIGEST,
			data: { finalDecision: "ask", finalSource: "host_mode_manual" },
		})
		emitV2Capture({
			codePoint: "approval.terminal.v2",
			correlationId: CORR,
			commandDigest: DIGEST,
			data: {},
		})
		const observation = observeHaa02p1HistoricalAuditFromFile(archivePath, { correlationId: CORR })
		expect(observation.evidence.availability).toBe("ReadableEvidence")
		expect(observation.event.semantics).toBe("ComposedHostPolicyDecisionObservation")
		expect(observation.event.policyDecision).toEqual({
			status: "Recorded",
			decision: "ask",
			source: "host_mode_manual",
		})
		expect(observation.event.admissionFact).toBe("NotEstablished")
		expect(observation.event.entryObserved).toBe(true)
		expect(observation.event.terminalObserved).toBe(true)
		expect(observation.source.provenance).toBe("HostEmitterContractShape")
		expect(observation.source.authenticity).toBe("NotAuthenticated")
		recordObservation("Q1-real-emitter", observation)

		// no claim based solely on a source label: an unvalidated payload field
		// makes the archive incompatible instead of producing a positive fact
		const labelledOnly = readHaa02p1AuditArchiveFromText(
			line({
				codePoint: "hostDecision.compose.v2",
				correlationId: CORR,
				commandDigest: DIGEST,
				scope: "request",
				data: { finalDecision: "allow", note: "admitted" },
			}),
		)
		expect(labelledOnly.status).toBe("incompatible")
		const labelledObservation = observeHaa02p1HistoricalAudit(labelledOnly, { correlationId: CORR })
		expect(labelledObservation.evidence.availability).toBe("IncompatibleEvidence")
		expect(labelledObservation.event.policyDecision).toEqual({ status: "Unavailable" })
		expect(labelledObservation.attribution.correlation).toBe("Unavailable")
	})

	it("Q2 passive output/readback preserves the supported fact and attributable identity", () => {
		const assembled = archive(
			line(recordEntry(CORR, DIGEST)),
			line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
			line(recordTerminal(CORR, DIGEST)),
		)
		const observation = observeHaa02p1HistoricalAudit(readHaa02p1AuditArchiveFromText(assembled), {
			correlationId: CORR,
			commandDigest: DIGEST,
		})
		const readback = readHaa02p1ObservationFromText(serializeHaa02p1Observation(observation))
		expect(readback.status).toBe("readable")
		if (readback.status !== "readable") return
		expect(readback.observation).toEqual(observation)
		expect(readback.observation.selection).toEqual({ correlationId: CORR, commandDigest: DIGEST })
		expect(readback.observation.event.policyDecision).toEqual({
			status: "Recorded",
			decision: "allow",
			source: "host_mode_all",
		})
		expect(readback.observation.attribution.correlation).toBe("Attributed")
		recordObservation("Q2-readback", readback.observation)
		const human = formatHaa02p1ObservationForHuman(readback.observation)
		expect(human).toContain("policy decision observation: Recorded decision=allow source=host_mode_all")
		expect(human).toContain("admission fact: NotEstablished")
		expect(human).toContain("acknowledgment: RecordingAckUnknown")
		expect(human).toContain("durability=DurabilityNotEstablished")
	})

	it("Q3 other occurrence/session, ambiguous identity or unknown revision cannot yield false positive attribution", () => {
		const assembled = archive(
			line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
			line(recordDecision(CORR, OTHER_DIGEST, "allow", "host_mode_all")),
		)
		const read = readHaa02p1AuditArchiveFromText(assembled)
		// a different correlation id is unrelated and records nothing for the selection
		const unrelated = observeHaa02p1HistoricalAudit(read, { correlationId: "OTHERREQ99" })
		expect(unrelated.attribution.correlation).toBe("Unrelated")
		expect(unrelated.event.policyDecision).toEqual({ status: "NotRecorded" })
		// the same correlation id with two digests is ambiguous, never a positive attribution
		const ambiguous = observeHaa02p1HistoricalAudit(read, { correlationId: CORR })
		expect(ambiguous.attribution.correlation).toBe("AmbiguousIdentity")
		expect(ambiguous.attribution.correlationIdReuse).toBe(true)
		// narrowing by digest must not assume unique attribution either
		const byDigest = observeHaa02p1HistoricalAudit(read, { correlationId: CORR, commandDigest: DIGEST })
		expect(byDigest.attribution.correlation).toBe("AmbiguousIdentity")
		// absent session / occurrence / revision scope stays unavailable, never positive
		expect(byDigest.attribution.correlationScope).toBe("RequestScopeOnly")
		expect(byDigest.attribution.occurrence).toBe("NotEstablishableFromSelectedSource")
		expect(byDigest.attribution.session).toBe("NotRecordedBySelectedSource")
		expect(byDigest.attribution.revisionCorrespondence).toBe("RevisionUnknown")
		// a smuggled session field makes the record incompatible rather than attributable
		const smuggled = readHaa02p1AuditArchiveFromText(
			line({ ...recordDecision(CORR, DIGEST, "allow", "host_mode_all"), sessionId: "sess_synthetic_01" }),
		)
		expect(smuggled.status).toBe("incompatible")
	})

	it("Q4 approval-only, intent-only, outcome-only and unavailable evidence cannot become a positive admission fact", () => {
		const entryOnly = observeHaa02p1HistoricalAudit(readHaa02p1AuditArchiveFromText(line(recordEntry(CORR, DIGEST))), {
			correlationId: CORR,
		})
		expect(entryOnly.event.semantics).toBe("ApprovalRequestEntryObservationOnly")
		expect(entryOnly.event.policyDecision).toEqual({ status: "NotRecorded" })
		expect(entryOnly.event.admissionFact).toBe("NotEstablished")

		const terminalOnly = observeHaa02p1HistoricalAudit(readHaa02p1AuditArchiveFromText(line(recordTerminal(CORR, DIGEST))), {
			correlationId: CORR,
		})
		expect(terminalOnly.event.semantics).toBe("ApprovalRequestTerminalObservationOnly")

		const outcomeOnly = observeHaa02p1HistoricalAudit(
			readHaa02p1AuditArchiveFromText(
				line({
					codePoint: "commandRisk.structured.v2",
					correlationId: CORR,
					commandDigest: DIGEST,
					scope: "request",
					data: { decision: "allow" },
				}),
			),
			{ correlationId: CORR },
		)
		expect(outcomeOnly.evidence.excludedOtherCodePointRecordCount).toBe(1)
		expect(outcomeOnly.event.policyDecision).toEqual({ status: "NotRecorded" })

		const unavailable = observeHaa02p1HistoricalAudit(readHaa02p1AuditArchiveFromText(undefined), {
			correlationId: CORR,
		})
		expect(unavailable.evidence.availability).toBe("AbsentEvidence")
		expect(unavailable.attribution.correlation).toBe("Unavailable")
		expect(unavailable.event.policyDecision).toEqual({ status: "Unavailable" })

		const policyRecorded = observeHaa02p1HistoricalAudit(
			readHaa02p1AuditArchiveFromText(line(recordDecision(CORR, DIGEST, "allow", "host_mode_all"))),
			{ correlationId: CORR },
		)
		expect(policyRecorded.event.policyDecision).toEqual({
			status: "Recorded",
			decision: "allow",
			source: "host_mode_all",
		})
		expect(policyRecorded.event.admissionFact).toBe("NotEstablished")
	})

	it("Q5 missing/invalid/incompatible/conflicting evidence stays uncertain and legacy data is unchanged", () => {
		expect(readHaa02p1AuditArchiveFromText("{not json").status).toBe("malformed")
		expect(readHaa02p1AuditArchiveFromText(line({ correlationId: CORR })).status).toBe("incompatible")
		expect(
			readHaa02p1AuditArchiveFromText(
				line({ ...recordDecision(CORR, DIGEST, "allow", "host_mode_all"), timestamp: "2026-01-01T00:00:00Z" }),
			).status,
		).toBe("incompatible")

		const conflicting = observeHaa02p1HistoricalAudit(
			readHaa02p1AuditArchiveFromText(
				archive(
					line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
					line(recordDecision(CORR, DIGEST, "deny", "host_hard_deny")),
				),
			),
			{ correlationId: CORR },
		)
		expect(conflicting.event.policyDecision).toEqual({ status: "Conflicting", decisions: ["allow", "deny"] })
		expect(conflicting.event.semantics).toBe("ConflictingRequestScopeObservations")
		expect(conflicting.attribution.correlation).toBe("AmbiguousIdentity")

		const noValue = observeHaa02p1HistoricalAudit(
			readHaa02p1AuditArchiveFromText(line(recordDecision(CORR, DIGEST))),
			{ correlationId: CORR },
		)
		expect(noValue.event.policyDecision).toEqual({ status: "ValueNotRecorded" })

		// reading a legacy-shaped archive does not mutate the file or backfill it
		const archivePath = join(tempRoot, "legacy.jsonl")
		const legacyText = line(recordDecision(CORR, DIGEST, "ask", "host_mode_manual"))
		writeFileSync(archivePath, legacyText, "utf8")
		observeHaa02p1HistoricalAuditFromFile(archivePath, { correlationId: CORR })
		expect(readFileSync(archivePath, "utf8")).toBe(legacyText)
		expect(readdirSync(tempRoot)).toEqual(["legacy.jsonl"])
	})

	it("Q6 recording failure is represented honestly; acknowledgment cannot transfer; no false durability", () => {
		const missingParentPath = join(tempRoot, "missing-parent", "capture.jsonl")
		process.env.CLINEMM_CAPTURE_V2_PATH = missingParentPath
		__resetV2CaptureForTests()
		expect(() =>
			emitV2Capture({
				codePoint: "hostDecision.compose.v2",
				correlationId: CORR,
				commandDigest: DIGEST,
				data: { finalDecision: "allow", finalSource: "host_mode_all" },
			}),
		).not.toThrow()
		expect(existsSync(missingParentPath)).toBe(false)

		const absent = observeHaa02p1HistoricalAuditFromFile(missingParentPath, { correlationId: CORR })
		expect(absent.evidence.availability).toBe("AbsentEvidence")
		expect(absent.acknowledgment).toBe("RecordingAckUnknown")
		expect(absent.durabilityClaim).toBe("DurabilityNotEstablished")

		// readable evidence still carries no record-specific acknowledgment
		const readable = observeHaa02p1HistoricalAudit(
			readHaa02p1AuditArchiveFromText(line(recordDecision(CORR, DIGEST, "allow", "host_mode_all"))),
			{ correlationId: CORR },
		)
		expect(readable.acknowledgment).toBe("RecordingAckUnknown")
		expect(readable.durabilityClaim).toBe("DurabilityNotEstablished")
		// the aggregation of a different record's readability does not acknowledge this fact
		expect(absent.acknowledgment).toBe(readable.acknowledgment)

		// an inflated readback document (durability / authority claim) is rejected
		const inflated = JSON.parse(serializeHaa02p1Observation(readable)) as Record<string, unknown>
		inflated.durabilityClaim = "DurabilityEstablished"
		expect(readHaa02p1ObservationFromText(JSON.stringify(inflated)).status).toBe("incompatible")
		const elevated = JSON.parse(serializeHaa02p1Observation(readable)) as Record<string, unknown>
		elevated.currentAuthorization = "AuthorizationConferred"
		expect(readHaa02p1ObservationFromText(JSON.stringify(elevated)).status).toBe("incompatible")
	})

	it("Q7 privacy/minimization controls reject or exclude unnecessary content", () => {
		const sentinel = "SYNTHETIC_SECRET_SENTINEL_DO_NOT_ECHO"
		const rejectedData = readHaa02p1AuditArchiveFromText(
			line({
				codePoint: "approval.entry.v2",
				correlationId: CORR,
				commandDigest: DIGEST,
				scope: "request",
				data: { isCommand: true, command: `echo ${sentinel}` },
			}),
		)
		expect(rejectedData.status).toBe("incompatible")
		const rejectedToolName = readHaa02p1AuditArchiveFromText(
			line({
				codePoint: "approval.entry.v2",
				correlationId: CORR,
				commandDigest: DIGEST,
				scope: "request",
				data: { toolName: `bad tool ${sentinel}`, isCommand: true },
			}),
		)
		expect(rejectedToolName.status).toBe("incompatible")
		const rejectedDigest = readHaa02p1AuditArchiveFromText(
			line({
				codePoint: "hostDecision.compose.v2",
				correlationId: CORR,
				commandDigest: sentinel,
				scope: "request",
				data: { finalDecision: "allow" },
			}),
		)
		expect(rejectedDigest.status).toBe("incompatible")

		// other code-point data is excluded from the observation and never echoed;
		// the validated entry toolName is likewise not carried
		const excludedArchive = archive(
			line({
				codePoint: "commandRisk.structured.v2",
				correlationId: CORR,
				commandDigest: DIGEST,
				scope: "request",
				data: { raw: sentinel },
			}),
			line(recordEntry(CORR, DIGEST)),
			line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
		)
		const observation = observeHaa02p1HistoricalAudit(readHaa02p1AuditArchiveFromText(excludedArchive), {
			correlationId: CORR,
		})
		expect(observation.evidence.excludedOtherCodePointRecordCount).toBe(1)
		const serialized = serializeHaa02p1Observation(observation)
		const human = formatHaa02p1ObservationForHuman(observation)
		expect(serialized).not.toContain(sentinel)
		expect(human).not.toContain(sentinel)
		expect(serialized).not.toContain("synthetic_probe")
		expect(human).not.toContain("synthetic_probe")
	})

	it("Q8 audit inspection is retrospective and descriptive with no side effect from reading", () => {
		const archivePath = join(tempRoot, "read-stability.jsonl")
		const archiveText = archive(
			line(recordEntry(CORR, DIGEST)),
			line(recordDecision(CORR, DIGEST, "deny", "host_hard_deny")),
			line(recordTerminal(CORR, DIGEST)),
		)
		writeFileSync(archivePath, archiveText, "utf8")
		const first = observeHaa02p1HistoricalAuditFromFile(archivePath, { correlationId: CORR })
		const second = observeHaa02p1HistoricalAuditFromFile(archivePath, { correlationId: CORR })
		expect(second).toEqual(first)
		expect(readFileSync(archivePath, "utf8")).toBe(archiveText)
		expect(readdirSync(tempRoot)).toEqual(["read-stability.jsonl"])
		expect(first.retryPosture).toBe("NoRetryRecommended")
		expect(first.currentAuthorization).toBe("AuthorizationNeverConferred")
		expect(first.externalEffect).toBe("EffectNotEstablished")
	})

	it("Q9 safe fixture isolation and explicit substitution labeling", () => {
		// All records are synthetic inert values under the per-test disposable root.
		const archivePath = join(tempRoot, "isolated.jsonl")
		const text = line(recordDecision(CORR, DIGEST, "ask", "host_mode_manual"))
		writeFileSync(archivePath, text, "utf8")
		expect(archivePath.startsWith(tempRoot)).toBe(true)
		const observation = observeHaa02p1HistoricalAuditFromFile(archivePath, { correlationId: CORR })
		expect(observation.selection.correlationId).toBe(CORR)
		expect(observation.evidence.decisionChainRecordCount).toBe(1)
		// the reader proves shape-based provenance only; producer authenticity is NOT claimed
		expect(observation.source.authenticity).toBe("NotAuthenticated")
		rmSync(tempRoot, { recursive: true, force: true })
		expect(existsSync(tempRoot)).toBe(false)
	})
})
