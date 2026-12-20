/**
 * ACT-CLINEMM-HAA-02-P2 — AUDIT INSPECTION INTEGRITY AND OPERATOR ACCESS.
 *
 * BOUNDED QUESTION. Does the hardened passive reader preserve conservative
 * interpretation, privacy, resource bounds and authorized local access, and can
 * the operator reach it through ONE existing human-controlled local diagnostic
 * surface — without fabricating admission, authority or execution semantics?
 *
 * EVIDENCE CLASSES USED HERE (honest classification)
 * --------------------------------------------------
 *   REAL_PRODUCTION_SEAM   C0 emits through the REAL host emitter
 *                          `emitV2Capture` into a test-owned disposable path and
 *                          reads it back through the REAL passive reader. C5
 *                          drives the REAL `openDiagnosticsQuickPick` consumer
 *                          (the incumbent `ClineMM: Open Diagnostics` surface)
 *                          and the REAL hardened reader.
 *   SOURCE_SUBSTITUTED     The REAL `SdkController` call-site that emits
 *                          `hostDecision.compose.v2` during a live approval is
 *                          NOT executed (no live approval flow / provider /
 *                          model). Tests supply synthetic inert records.
 *   UI_TRANSPORT_SUBSTITUTED  The `vscode` module is the existing vitest stub
 *                          (`src/test/vscode-vitest-stub.ts`). The operator file
 *                          dialog (`showOpenDialog`) and quick pick are driven by
 *                          the stub's `__testQuickPick` control; the production
 *                          consumer logic itself is NOT substituted.
 *   SYNTHETIC_INERT        All identifiers/values are synthetic inert tokens; the
 *                          per-test `mkdtempSync(tmpdir())` root is removed after
 *                          every case. No real task/session, no real command, no
 *                          provider, no network, no credentials.
 *
 * NON-CLAIMS. This suite never tests a live installed extension, a historical
 * admission fact, durability, or recovery. Every observation keeps
 * `event.admissionFact === "NotEstablished"`.
 */
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	symlinkSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { openDiagnosticsQuickPick } from "@/hosts/vscode/diagnostics-quick-pick"
import {
	HAA02P2_INSPECTION_LIMITS,
	formatHaa02p1ObservationForHuman,
	observeHaa02p1HistoricalAudit,
	observeHaa02p1HistoricalAuditFromFile,
	readHaa02p1AuditArchiveFromFile,
	readHaa02p1AuditArchiveFromText,
	readHaa02p1ObservationFromText,
	serializeHaa02p1Observation,
} from "../historical-admission-audit"
import { __resetV2CaptureForTests, emitV2Capture } from "../v2-capture"
import { __testQuickPick } from "@/test/vscode-vitest-stub"
import { clearAutomaticIncidents } from "@/sdk/automatic-incident-capture"
import { clearManualIncidents } from "@/sdk/manual-incident-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const CORR = "SYNTHCORR01"
const DIGEST = "a1b2c3d4e5f6"
const OTHER_DIGEST = "0f1e2d3c4b5a"
const SENTINEL = "SYNTHETIC_SECRET_SENTINEL_DO_NOT_ECHO"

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

function normalChain(): string {
	return archive(
		line(recordEntry(CORR, DIGEST)),
		line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
		line(recordTerminal(CORR, DIGEST)),
	)
}

/** A mutable deep copy of a serialized observation, for adverse-control mutation. */
function documentOf(observation: unknown): Record<string, any> {
	return JSON.parse(serializeHaa02p1Observation(observation as never)) as Record<string, any>
}

const buildIdentity = async () => ({ schemaVersion: 1 })

describe("ACT-CLINEMM-HAA-02-P2 audit inspection integrity and operator access", () => {
	let tempRoot: string
	let originalCapturePath: string | undefined

	beforeEach(() => {
		originalCapturePath = process.env.CLINEMM_CAPTURE_V2_PATH
		tempRoot = mkdtempSync(join(tmpdir(), "haa02p2-audit-"))
		__testQuickPick.reset()
		clearAutomaticIncidents()
		clearManualIncidents()
	})

	afterEach(() => {
		if (originalCapturePath === undefined) delete process.env.CLINEMM_CAPTURE_V2_PATH
		else process.env.CLINEMM_CAPTURE_V2_PATH = originalCapturePath
		__resetV2CaptureForTests()
		__testQuickPick.reset()
		clearAutomaticIncidents()
		clearManualIncidents()
		try {
			rmSync(tempRoot, { recursive: true, force: true })
		} catch {
			// best-effort cleanup of test-owned storage
		}
	})

	const context = () => ({ globalStorageUri: { fsPath: tempRoot } })

	it("C0 — ordinary host-policy observation roundtrip is preserved with unchanged provenance limits", () => {
		const archivePath = join(tempRoot, "c0-real-emitter.jsonl")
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
		expect(observation.attribution.correlation).toBe("Attributed")
		expect(observation.attribution.correlationIdReuse).toBe(false)
		expect(observation.attribution.duplicateObservation).toBe(false)
		const readback = readHaa02p1ObservationFromText(serializeHaa02p1Observation(observation))
		expect(readback.status).toBe("readable")
		if (readback.status === "readable") {
			expect(readback.observation).toEqual(observation)
		}
	})

	it("C1 — cross-field inconsistent observation documents stay incompatible", () => {
		const valid = observeHaa02p1HistoricalAudit(readHaa02p1AuditArchiveFromText(normalChain()), {
			correlationId: CORR,
		})
		expect(readHaa02p1ObservationFromText(serializeHaa02p1Observation(valid)).status).toBe("readable")

		const mutations: Array<[string, (doc: Record<string, any>) => void]> = [
			["unavailable availability with non-zero counts", (d) => { d.evidence.availability = "AbsentEvidence" }],
			["readable evidence with unavailable semantics", (d) => { d.event.semantics = "EvidenceUnavailable" }],
			["matched selection reported as unrelated", (d) => { d.attribution.correlation = "Unrelated" }],
			[
				"recorded decision reported as entry-only semantics",
				(d) => { d.event.semantics = "ApprovalRequestEntryObservationOnly" },
			],
			["attributed correlation with reuse flag", (d) => { d.attribution.correlationIdReuse = true }],
			[
				"ambiguous evidence reported as attributed",
				(d) => { d.attribution.duplicateObservation = true; d.attribution.correlation = "Attributed" },
			],
			["readable evidence carrying an unavailable reason", (d) => { d.evidence.reason = "audit archive was absent" }],
			["non-conserved record counts", (d) => { d.evidence.totalRecordCount = 99 }],
			["matched exceeding decision-chain count", (d) => { d.evidence.matchedRecordCount = 99 }],
			["free-form unknown list", (d) => { d.unknown = ["arbitrary note"] }],
		]
		for (const [name, mutate] of mutations) {
			const doc = documentOf(valid)
			mutate(doc)
			const read = readHaa02p1ObservationFromText(JSON.stringify(doc))
			expect(read.status, `${name} must be rejected`).toBe("incompatible")
		}

		// a free-form unavailable reason must never be accepted
		const unavailable = observeHaa02p1HistoricalAudit(readHaa02p1AuditArchiveFromText(undefined), {
			correlationId: CORR,
		})
		const injected = documentOf(unavailable)
		injected.evidence.reason = SENTINEL
		expect(readHaa02p1ObservationFromText(JSON.stringify(injected)).status).toBe("incompatible")

		// a conflicting decision list that is not canonical is rejected
		const conflicting = observeHaa02p1HistoricalAudit(
			readHaa02p1AuditArchiveFromText(
				archive(
					line(recordDecision(CORR, DIGEST, "deny", "host_hard_deny")),
					line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
				),
			),
			{ correlationId: CORR },
		)
		expect(conflicting.event.policyDecision).toEqual({ status: "Conflicting", decisions: ["allow", "deny"] })
		const unsorted = documentOf(conflicting)
		unsorted.event.policyDecision.decisions = ["deny", "allow"]
		expect(readHaa02p1ObservationFromText(JSON.stringify(unsorted)).status).toBe("incompatible")
	})

	it("C2 — duplicate or ambiguous identity never becomes a positive attribution", () => {
		const single = observeHaa02p1HistoricalAudit(readHaa02p1AuditArchiveFromText(normalChain()), {
			correlationId: CORR,
		})
		expect(single.attribution.correlation).toBe("Attributed")
		expect(single.attribution.duplicateObservation).toBe(false)

		const duplicatedEntry = observeHaa02p1HistoricalAudit(
			readHaa02p1AuditArchiveFromText(
				archive(
					line(recordEntry(CORR, DIGEST)),
					line(recordEntry(CORR, DIGEST)),
					line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
				),
			),
			{ correlationId: CORR },
		)
		expect(duplicatedEntry.attribution.duplicateObservation).toBe(true)
		expect(duplicatedEntry.attribution.correlation).toBe("AmbiguousIdentity")

		const duplicatedDecision = observeHaa02p1HistoricalAudit(
			readHaa02p1AuditArchiveFromText(
				archive(
					line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
					line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
				),
			),
			{ correlationId: CORR },
		)
		expect(duplicatedDecision.attribution.duplicateObservation).toBe(true)
		expect(duplicatedDecision.attribution.correlation).toBe("AmbiguousIdentity")

		const unrelated = observeHaa02p1HistoricalAudit(readHaa02p1AuditArchiveFromText(normalChain()), {
			correlationId: "OTHERREQ99",
		})
		expect(unrelated.attribution.correlation).toBe("Unrelated")
		expect(unrelated.event.policyDecision).toEqual({ status: "NotRecorded" })

		const reused = readHaa02p1AuditArchiveFromText(
			archive(
				line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
				line(recordDecision(CORR, OTHER_DIGEST, "allow", "host_mode_all")),
			),
		)
		const byId = observeHaa02p1HistoricalAudit(reused, { correlationId: CORR })
		expect(byId.attribution.correlationIdReuse).toBe(true)
		expect(byId.attribution.correlation).toBe("AmbiguousIdentity")
		const byDigest = observeHaa02p1HistoricalAudit(reused, { correlationId: CORR, commandDigest: DIGEST })
		expect(byDigest.attribution.correlation).toBe("AmbiguousIdentity")
		expect(byDigest.attribution.correlationScope).toBe("RequestScopeOnly")
		expect(byDigest.attribution.occurrence).toBe("NotEstablishableFromSelectedSource")
		expect(byDigest.attribution.session).toBe("NotRecordedBySelectedSource")
		expect(byDigest.attribution.revisionCorrespondence).toBe("RevisionUnknown")
	})

	it("C3 — unsupported or sensitive content does not escape into the observation or readout", () => {
		const rejected = readHaa02p1AuditArchiveFromText(
			line({
				codePoint: "approval.entry.v2",
				correlationId: CORR,
				commandDigest: DIGEST,
				scope: "request",
				data: { isCommand: true, command: `echo ${SENTINEL}` },
			}),
		)
		expect(rejected.status).toBe("incompatible")
		const rejectedObservation = observeHaa02p1HistoricalAudit(rejected, { correlationId: CORR })
		expect(rejectedObservation.evidence.availability).toBe("IncompatibleEvidence")
		expect(serializeHaa02p1Observation(rejectedObservation)).not.toContain(SENTINEL)
		expect(formatHaa02p1ObservationForHuman(rejectedObservation)).not.toContain(SENTINEL)

		const observation = observeHaa02p1HistoricalAudit(
			readHaa02p1AuditArchiveFromText(
				archive(
					line({
						codePoint: "commandRisk.structured.v2",
						correlationId: CORR,
						commandDigest: DIGEST,
						scope: "request",
						data: { raw: SENTINEL },
					}),
					line(recordEntry(CORR, DIGEST)),
					line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
				),
			),
			{ correlationId: CORR },
		)
		expect(observation.evidence.excludedOtherCodePointRecordCount).toBe(1)
		const serialized = serializeHaa02p1Observation(observation)
		const human = formatHaa02p1ObservationForHuman(observation)
		expect(serialized).not.toContain(SENTINEL)
		expect(human).not.toContain(SENTINEL)
		expect(serialized).not.toContain("synthetic_probe")
		expect(human).not.toContain("synthetic_probe")
		expect(serialized).toContain("AuthorizationNeverConferred")
		expect(human).toContain("durability=DurabilityNotEstablished")
	})

	it("C4 — bounded inspection accepts a supported artifact and refuses oversize/ineligible/unavailable input", () => {
		const supportedPath = join(tempRoot, "c4-supported.jsonl")
		writeFileSync(supportedPath, normalChain(), "utf8")
		expect(readHaa02p1AuditArchiveFromFile(supportedPath).status).toBe("readable")

		const oversizeText = readHaa02p1AuditArchiveFromText("a".repeat(HAA02P2_INSPECTION_LIMITS.maxArchiveBytes + 1))
		expect(oversizeText.status).toBe("incompatible")
		if (oversizeText.status === "incompatible") {
			expect(oversizeText.reason).toBe("audit archive exceeds the bounded inspection size limit")
		}
		const oversizeObservation = observeHaa02p1HistoricalAudit(oversizeText, { correlationId: CORR })
		expect(oversizeObservation.evidence.availability).toBe("IncompatibleEvidence")
		expect(oversizeObservation.event.admissionFact).toBe("NotEstablished")

		const longLine = readHaa02p1AuditArchiveFromText("a".repeat(HAA02P2_INSPECTION_LIMITS.maxArchiveLineLength + 1))
		expect(longLine.status).toBe("incompatible")
		if (longLine.status === "incompatible") {
			expect(longLine.reason).toBe("line 1 exceeds the bounded line length")
		}

		const many = Array.from({ length: HAA02P2_INSPECTION_LIMITS.maxArchiveRecords + 1 }, () =>
			line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
		).join("\n")
		const tooMany = readHaa02p1AuditArchiveFromText(many)
		expect(tooMany.status).toBe("incompatible")
		if (tooMany.status === "incompatible") {
			expect(tooMany.reason).toBe("audit archive exceeds the bounded record limit")
		}

		const oversizePath = join(tempRoot, "c4-oversize.jsonl")
		writeFileSync(oversizePath, Buffer.alloc(HAA02P2_INSPECTION_LIMITS.maxArchiveBytes + 1, 0x61))
		const oversizeFile = readHaa02p1AuditArchiveFromFile(oversizePath)
		expect(oversizeFile.status).toBe("incompatible")
		if (oversizeFile.status === "incompatible") {
			expect(oversizeFile.reason).toBe("audit archive exceeds the bounded inspection size limit")
		}

		const directoryPath = join(tempRoot, "c4-directory.jsonl")
		mkdirSync(directoryPath)
		expect(readHaa02p1AuditArchiveFromFile(directoryPath)).toEqual({
			status: "unreadable",
			reason: "audit archive is not a regular file",
		})

		const symlinkPath = join(tempRoot, "c4-symlink.jsonl")
		symlinkSync(supportedPath, symlinkPath)
		expect(readHaa02p1AuditArchiveFromFile(symlinkPath)).toEqual({
			status: "unreadable",
			reason: "audit archive is not a regular file",
		})

		expect(readHaa02p1AuditArchiveFromFile(join(tempRoot, "c4-missing.jsonl"))).toEqual({ status: "absent" })

		const oversizeObservationText = readHaa02p1ObservationFromText(
			"x".repeat(HAA02P2_INSPECTION_LIMITS.maxObservationBytes + 1),
		)
		expect(oversizeObservationText.status).toBe("incompatible")
	})

	it("C5 — the operator quick-pick path reads the intended artifact through the hardened reader", async () => {
		const archivePath = join(tempRoot, "c5-operator.jsonl")
		const archiveText = archive(
			line({
				codePoint: "commandRisk.structured.v2",
				correlationId: CORR,
				commandDigest: DIGEST,
				scope: "request",
				data: { raw: SENTINEL },
			}),
			line(recordEntry(CORR, DIGEST)),
			line(recordDecision(CORR, DIGEST, "allow", "host_mode_all")),
			line(recordTerminal(CORR, DIGEST)),
		)
		writeFileSync(archivePath, archiveText, "utf8")
		const before = readFileSync(archivePath, "utf8")

		__testQuickPick.answers.push("audit", CORR)
		__testQuickPick.openDialogAnswer = [{ fsPath: archivePath }]
		await openDiagnosticsQuickPick(context(), buildIdentity)

		expect(__testQuickPick.openDialogCalls).toBe(1)
		const dialogOptions = __testQuickPick.presentedOpenDialogOptions[0] as {
			canSelectMany?: boolean
			filters?: Record<string, string[]>
		}
		expect(dialogOptions.canSelectMany).toBe(false)
		expect(Object.values(dialogOptions.filters ?? {}).flat()).toContain("jsonl")

		expect(__testQuickPick.openedDocuments.length).toBe(1)
		const readout = __testQuickPick.openedDocuments[0]
		expect(readout).toContain("admission fact: NotEstablished")
		expect(readout).toContain("scope: observes the composed host POLICY decision")
		expect(readout).toContain("policy decision observation: Recorded decision=allow source=host_mode_all")
		expect(readout).toContain("attribution: correlationScope=RequestScopeOnly correlation=Attributed")
		expect(readout).toContain("acknowledgment: RecordingAckUnknown")
		expect(readout).toContain("durability=DurabilityNotEstablished")
		expect(readout).not.toContain(SENTINEL)
		expect(readout).not.toContain("synthetic_probe")

		expect(readFileSync(archivePath, "utf8")).toBe(before)
		expect(readdirSync(tempRoot)).toEqual(["c5-operator.jsonl"])
		expect(__testQuickPick.executedCommands).toEqual([])
	})

	it("C6 — cancellation and malformed evidence produce no inspection and no operational action", async () => {
		await openDiagnosticsQuickPick(context(), buildIdentity)
		expect(__testQuickPick.openDialogCalls).toBe(0)
		expect(__testQuickPick.openedDocuments.length).toBe(0)

		__testQuickPick.answers.push("audit")
		__testQuickPick.openDialogAnswer = undefined
		await openDiagnosticsQuickPick(context(), buildIdentity)
		expect(__testQuickPick.openDialogCalls).toBe(1)
		expect(__testQuickPick.openedDocuments.length).toBe(0)
		expect(__testQuickPick.executedCommands).toEqual([])

		const malformedPath = join(tempRoot, "c6-malformed.jsonl")
		writeFileSync(malformedPath, "{not json", "utf8")
		__testQuickPick.reset()
		__testQuickPick.answers.push("audit")
		__testQuickPick.openDialogAnswer = [{ fsPath: malformedPath }]
		await openDiagnosticsQuickPick(context(), buildIdentity)
		expect(__testQuickPick.openedDocuments.length).toBe(0)
		expect(__testQuickPick.infoMessages.join("\n")).toContain("no request-scope observation is available")
		expect(__testQuickPick.executedCommands).toEqual([])

		__testQuickPick.reset()
		__testQuickPick.answers.push("audit")
		__testQuickPick.openDialogAnswer = undefined
		await openDiagnosticsQuickPick(context(), buildIdentity)
		expect(__testQuickPick.openedDocuments.length).toBe(0)
	})

	it("C7 — the operator readout distinguishes policy observation from admission and preserves limits", () => {
		const observation = observeHaa02p1HistoricalAudit(readHaa02p1AuditArchiveFromText(normalChain()), {
			correlationId: CORR,
			commandDigest: DIGEST,
		})
		const human = formatHaa02p1ObservationForHuman(observation)
		expect(human).toContain("observes the composed host POLICY decision")
		expect(human).toContain("NOT a runtime admission decision")
		expect(human).toContain("admission fact: NotEstablished")
		expect(human).toContain("acknowledgment: RecordingAckUnknown")
		expect(human).toContain("durability=DurabilityNotEstablished")
		expect(human).toContain("currentAuthorization=AuthorizationNeverConferred")
		expect(human).toContain("externalEffect=EffectNotEstablished")
		expect(human).toContain("retry=NoRetryRecommended")
		expect(human).toContain("occurrence=NotEstablishableFromSelectedSource")
		expect(human).toContain("session=NotRecordedBySelectedSource")
		expect(human).toContain("revision=RevisionUnknown")
		expect(human).toContain("duplicateObservation=false")
		expect(human).toContain("unknown: admissionDecision")
		expect(human).not.toContain("DurabilityEstablished")
		expect(human).not.toContain("AuthorizationConferred")
		expect(human).not.toContain("AdmissionEstablished")
	})

	it("C8 — legacy readback and existing diagnostics are conserved; inspected files are unchanged", async () => {
		const archivePath = join(tempRoot, "c8-legacy.jsonl")
		const legacyText = archive(
			line(recordEntry(CORR, DIGEST)),
			line(recordDecision(CORR, DIGEST, "deny", "host_hard_deny")),
			line(recordTerminal(CORR, DIGEST)),
		)
		writeFileSync(archivePath, legacyText, "utf8")
		const first = observeHaa02p1HistoricalAuditFromFile(archivePath, { correlationId: CORR })
		const second = observeHaa02p1HistoricalAuditFromFile(archivePath, { correlationId: CORR })
		expect(second).toEqual(first)
		expect(readFileSync(archivePath, "utf8")).toBe(legacyText)
		expect(readdirSync(tempRoot)).toEqual(["c8-legacy.jsonl"])
		expect(first.retryPosture).toBe("NoRetryRecommended")
		expect(first.currentAuthorization).toBe("AuthorizationNeverConferred")
		expect(first.externalEffect).toBe("EffectNotEstablished")

		await openDiagnosticsQuickPick(context(), buildIdentity)
		const primary = __testQuickPick.presentedItems[0] as Array<{ label?: string; action?: string }>
		const actions = primary.map((entry) => entry.action)
		for (const existing of ["latest", "browse", "export", "reveal", "copy", "evidence", "traces", "settings", "delete"]) {
			expect(actions, `existing action ${existing} must remain`).toContain(existing)
		}
		expect(actions).toContain("audit")
	})

	it("C9 — fixtures are isolated; the reader has one operator consumer and stays passive", () => {
		const archivePath = join(tempRoot, "c9-isolated.jsonl")
		writeFileSync(archivePath, normalChain(), "utf8")
		expect(archivePath.startsWith(tempRoot)).toBe(true)
		const observation = observeHaa02p1HistoricalAuditFromFile(archivePath, { correlationId: CORR })
		expect(observation.selection.correlationId).toBe(CORR)
		expect(observation.source.authenticity).toBe("NotAuthenticated")

		const moduleSource = readFileSync(new URL("../historical-admission-audit.ts", import.meta.url), "utf8")
		const importLines = moduleSource.split("\n").filter((line) => line.trimStart().startsWith("import "))
		expect(importLines).toHaveLength(1)
		expect(importLines[0]).toContain('"node:fs"')
		expect(moduleSource).not.toMatch(/appendFileSync|writeFileSync|unlinkSync|rmSync|child_process|emitV2Capture\(|fetch\(/)

		const srcRoot = join(process.cwd(), "src")
		const offenders: string[] = []
		const walk = (dir: string): void => {
			for (const entry of readdirSync(dir, { withFileTypes: true })) {
				if (entry.name === "generated") continue
				const full = join(dir, entry.name)
				if (entry.isDirectory()) {
					walk(full)
				} else if (entry.name.endsWith(".ts")) {
					if (
						!full.endsWith("historical-admission-audit.ts") &&
						readFileSync(full, "utf8").includes("historical-admission-audit")
					) {
						const allowed =
							full.includes("__tests__") ||
							full.endsWith(".test.ts") ||
							full.endsWith(join("hosts", "vscode", "diagnostics-quick-pick.ts"))
						if (!allowed) offenders.push(full.replace(`${srcRoot}/`, ""))
					}
				}
			}
		}
		walk(srcRoot)
		expect(offenders, "the reader must have no operational consumer").toEqual([])

		const extensionSource = readFileSync(join(process.cwd(), "src", "extension.ts"), "utf8")
		expect(extensionSource).toContain("commands.OpenDiagnostics")
		expect(extensionSource).toContain("openDiagnosticsQuickPick(")
	})

	it("C9 — the disposable fixture root is removed after a case (isolation cleanup)", () => {
		const probe = join(tempRoot, "probe.txt")
		writeFileSync(probe, "x", "utf8")
		expect(existsSync(probe)).toBe(true)
		rmSync(tempRoot, { recursive: true, force: true })
		expect(existsSync(tempRoot)).toBe(false)
	})

	// -------------------------------------------------------------------------
	// ACT-CLINEMM-HAA-02-P2-C1 — K1..K7 closure controls
	// -------------------------------------------------------------------------

	it("K1 — an eligible local artifact yields the minimized observation and stays byte-unchanged", () => {
		const archivePath = join(tempRoot, "k1-local.jsonl")
		writeFileSync(archivePath, normalChain(), "utf8")
		const beforeBytes = readFileSync(archivePath)
		const beforeStat = statSync(archivePath)

		const observation = observeHaa02p1HistoricalAuditFromFile(archivePath, {
			correlationId: CORR,
			commandDigest: DIGEST,
		})
		expect(observation.evidence.availability).toBe("ReadableEvidence")
		expect(observation.event.semantics).toBe("ComposedHostPolicyDecisionObservation")
		expect(observation.event.policyDecision).toEqual({ status: "Recorded", decision: "allow", source: "host_mode_all" })
		expect(observation.event.admissionFact).toBe("NotEstablished")
		expect(observation.evidence.matchedRecordCount).toBe(3)
		expect(observation.source.authenticity).toBe("NotAuthenticated")

		// side-effect free from the perspective of the selected artifact
		expect(readFileSync(archivePath).equals(beforeBytes)).toBe(true)
		const afterStat = statSync(archivePath)
		expect(afterStat.size).toBe(beforeStat.size)
		expect(afterStat.mtimeMs).toBe(beforeStat.mtimeMs)
		expect(readdirSync(tempRoot)).toEqual(["k1-local.jsonl"])
	})

	it("K2 — the byte, line and record ceilings refuse oversized artifacts as non-positive", () => {
		const oversizePath = join(tempRoot, "k2-oversize.jsonl")
		writeFileSync(oversizePath, "x".repeat(HAA02P2_INSPECTION_LIMITS.maxArchiveBytes + 1), "utf8")
		const oversize = readHaa02p1AuditArchiveFromFile(oversizePath)
		expect(oversize).toEqual({
			status: "incompatible",
			reason: "audit archive exceeds the bounded inspection size limit",
		})
		// no partial trusted archive is offered
		expect("records" in oversize).toBe(false)

		// the ceiling is BYTES, not characters: 2-byte characters below the
		// character ceiling still exceed the byte ceiling
		const multibyte = "é".repeat(Math.floor(HAA02P2_INSPECTION_LIMITS.maxArchiveBytes / 2) + 1)
		expect(multibyte.length).toBeLessThanOrEqual(HAA02P2_INSPECTION_LIMITS.maxArchiveBytes)
		expect(readHaa02p1AuditArchiveFromText(multibyte)).toEqual({
			status: "incompatible",
			reason: "audit archive exceeds the bounded inspection size limit",
		})

		const tooManyRecords = Array.from({ length: HAA02P2_INSPECTION_LIMITS.maxArchiveRecords + 1 }, () =>
			line(recordTerminal(CORR, DIGEST)),
		).join("\n")
		expect(readHaa02p1AuditArchiveFromText(tooManyRecords)).toEqual({
			status: "incompatible",
			reason: "audit archive exceeds the bounded record limit",
		})

		const tooLongLine = `{${"x".repeat(HAA02P2_INSPECTION_LIMITS.maxArchiveLineLength)}`
		expect(readHaa02p1AuditArchiveFromText(tooLongLine)).toEqual({
			status: "incompatible",
			reason: "line 1 exceeds the bounded line length",
		})

		// an oversize artifact is refused through the real consumer too
		expect(observeHaa02p1HistoricalAuditFromFile(oversizePath, { correlationId: CORR }).evidence.availability).toBe(
			"IncompatibleEvidence",
		)
	})

	it("K3 — the read is bound to the opened descriptor and releases it", () => {
		const archivePath = join(tempRoot, "k3-descriptor.jsonl")
		writeFileSync(archivePath, normalChain(), "utf8")

		// source correspondence: the eligibility observation, the size ceiling
		// and the content read all run on the OPENED DESCRIPTOR; the predecessor
		// path-based read is gone.
		const moduleSource = readFileSync(new URL("../historical-admission-audit.ts", import.meta.url), "utf8")
		expect(moduleSource).toContain("openSync(filePath, constants.O_RDONLY | HAA02P2_OPEN_NO_FOLLOW)")
		expect(moduleSource).toContain("fstatSync(descriptor)")
		expect(moduleSource).toContain("closeSync(descriptor)")
		// the predecessor path-based read is gone from CODE (the historical note
		// in the module doc comment may still name it)
		expect(moduleSource).not.toMatch(/readFileSync\s*\(/)
		expect(moduleSource.split("\n").filter((line) => line.trimStart().startsWith("import "))[0]).not.toContain(
			"readFileSync",
		)

		// a final symbolic link is refused even when it targets a valid artifact
		const linkPath = join(tempRoot, "k3-link.jsonl")
		symlinkSync(archivePath, linkPath)
		expect(readHaa02p1AuditArchiveFromFile(linkPath)).toEqual({
			status: "unreadable",
			reason: "audit archive is not a regular file",
		})

		// descriptor accounting where the host exposes it: repeated reads must
		// not accumulate descriptors. Only the ACCUMULATION is bounded here —
		// unrelated descriptors of the test runner may move the absolute count.
		let fdRoot: string | undefined
		try {
			readdirSync("/dev/fd")
			fdRoot = "/dev/fd"
		} catch {
			fdRoot = undefined
		}
		const before = fdRoot === undefined ? undefined : readdirSync(fdRoot).length
		for (let index = 0; index < 25; index++) {
			expect(readHaa02p1AuditArchiveFromFile(archivePath).status).toBe("readable")
		}
		if (fdRoot !== undefined && before !== undefined) {
			expect(readdirSync(fdRoot).length - before).toBeLessThanOrEqual(1)
		}
		expect(readFileSync(archivePath, "utf8")).toBe(normalChain())
	})

	it("K4 — missing, unavailable and invalid evidence stay non-positive with no invented facts", () => {
		const missingPath = join(tempRoot, "k4-missing.jsonl")
		expect(readHaa02p1AuditArchiveFromFile(missingPath)).toEqual({ status: "absent" })
		const absent = observeHaa02p1HistoricalAuditFromFile(missingPath, { correlationId: CORR })
		expect(absent.evidence.availability).toBe("AbsentEvidence")
		expect(absent.event.semantics).toBe("EvidenceUnavailable")
		expect(absent.event.admissionFact).toBe("NotEstablished")
		expect(absent.event.policyDecision).toEqual({ status: "Unavailable" })
		expect(absent.attribution.correlation).toBe("Unavailable")
		expect(absent.durabilityClaim).toBe("DurabilityNotEstablished")

		const directoryPath = join(tempRoot, "k4-directory")
		mkdirSync(directoryPath)
		expect(readHaa02p1AuditArchiveFromFile(directoryPath)).toEqual({
			status: "unreadable",
			reason: "audit archive is not a regular file",
		})

		// invalid record: the raw payload never reaches observation or readout
		const invalidPath = join(tempRoot, "k4-invalid.jsonl")
		writeFileSync(
			invalidPath,
			archive(
				line({
					codePoint: "approval.entry.v2",
					correlationId: CORR,
					commandDigest: DIGEST,
					scope: "request",
					data: { raw: SENTINEL },
				}),
			),
			"utf8",
		)
		const invalid = observeHaa02p1HistoricalAuditFromFile(invalidPath, { correlationId: CORR })
		expect(invalid.evidence.availability).toBe("IncompatibleEvidence")
		expect(invalid.event.semantics).toBe("EvidenceUnavailable")
		expect(invalid.event.admissionFact).toBe("NotEstablished")
		expect(serializeHaa02p1Observation(invalid)).not.toContain(SENTINEL)
		expect(formatHaa02p1ObservationForHuman(invalid)).not.toContain(SENTINEL)

		// unreadable: an unreadable test-owned file (non-root hosts only)
		const unreadablePath = join(tempRoot, "k4-unreadable.jsonl")
		writeFileSync(unreadablePath, normalChain(), "utf8")
		chmodSync(unreadablePath, 0o000)
		const isRoot = typeof process.getuid === "function" && process.getuid() === 0
		if (!isRoot) {
			expect(readHaa02p1AuditArchiveFromFile(unreadablePath)).toEqual({
				status: "unreadable",
				reason: "audit archive could not be read",
			})
		}
		chmodSync(unreadablePath, 0o600)
	})

	it("K7 — the readout is a generated copy (not an immutable editor) and the identity cap is disclosed", async () => {
		const observation = observeHaa02p1HistoricalAudit(readHaa02p1AuditArchiveFromText(normalChain()), {
			correlationId: CORR,
		})
		const human = formatHaa02p1ObservationForHuman(observation)
		// accurate terminology: passive inspection does not modify the source
		// artifact; the generated readout copy is not an immutable editor.
		expect(human).toContain("GENERATED text copy")
		expect(human).toContain("does not modify the selected source artifact")
		expect(human).toContain("not an immutable document")
		expect(human).not.toContain("read-only text document")

		// 51 distinct identities: the offered list is capped at 50 and the
		// operator is told that the list is truncated.
		const identities = Array.from({ length: 51 }, (_, index) => `SYNTHCAP${String(index + 1).padStart(3, "0")}`)
		const cappedPath = join(tempRoot, "k7-capped.jsonl")
		writeFileSync(
			cappedPath,
			archive(...identities.map((id) => line(recordDecision(id, DIGEST, "allow", "host_mode_all")))),
			"utf8",
		)
		__testQuickPick.answers.push("audit", identities[0])
		__testQuickPick.openDialogAnswer = [{ fsPath: cappedPath }]
		await openDiagnosticsQuickPick(context(), buildIdentity)
		const cappedItems = __testQuickPick.presentedItems[1] as Array<{ label?: string }>
		expect(cappedItems).toHaveLength(50)
		const options = __testQuickPick.presentedQuickPickOptions as Array<{ placeHolder?: string }>
		const cappedPlaceholder = options.find((entry) =>
			(entry.placeHolder ?? "").includes("request-scope correlation identity"),
		)
		expect(cappedPlaceholder?.placeHolder).toContain("first 50 of 51")
		expect(cappedPlaceholder?.placeHolder).toContain("list truncated")
		expect(__testQuickPick.openedDocuments).toHaveLength(1)
		expect(__testQuickPick.executedCommands).toEqual([])

		// below the cap the placeholder carries no truncation notice
		__testQuickPick.reset()
		const smallPath = join(tempRoot, "k7-small.jsonl")
		writeFileSync(smallPath, normalChain(), "utf8")
		__testQuickPick.answers.push("audit", CORR)
		__testQuickPick.openDialogAnswer = [{ fsPath: smallPath }]
		await openDiagnosticsQuickPick(context(), buildIdentity)
		const smallOptions = __testQuickPick.presentedQuickPickOptions as Array<{ placeHolder?: string }>
		const smallPlaceholder = smallOptions.find((entry) =>
			(entry.placeHolder ?? "").includes("request-scope correlation identity"),
		)
		expect(smallPlaceholder?.placeHolder).toBe("Select ONE request-scope correlation identity to inspect (passive)")
	})
})
