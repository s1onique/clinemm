/**
 * ACT-CLINEMM-ALM-01-C1 — W3 bounded Approval learning telemetry.
 *
 * Proves the INCUMBENT incident export and the host terminal completion
 * boundary carry bounded, privacy-safe Approval learning telemetry that
 * conserves distinct occurrences with explicit coverage and dedupe.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (real dumpCompletionIncidentBundle /
 * real cut renderer, filesystem read-back) / SYNTHETIC_INERT (inputs recorded
 * directly at the host-owned boundary; no OS spawn, no live model call).
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	buildApprovalLearningSummary,
	cutApprovalLearningTelemetryForSession,
	getApprovalLearningTelemetryRecords,
	recordApprovalLearningOccurrence,
	resetApprovalLearningTelemetryForTests,
} from "../alm01c1.learning-telemetry"
import { type CompletionIncidentBundleManifest, dumpCompletionIncidentBundle } from "../completion-incident-bundle-runtime"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

let tmp: string

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "alm01c1-w3-"))
	resetApprovalLearningTelemetryForTests()
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
})

afterEach(() => {
	if (existsSync(tmp)) rmSync(tmp, { recursive: true, force: true })
	resetApprovalLearningTelemetryForTests()
	resetCompletionIncidentRecorderForTests()
})

const context = () => ({ globalStorageUri: { fsPath: tmp } })
const identity = () => ({ extensionVersion: "0.0.0-test", sourceCommit: "deadbeef", captureProfiles: ["dogfood"] })

const admitted = (over: Record<string, unknown> = {}) => ({
	sessionId: "session-learn",
	toolCallId: "call-1",
	mode: "all",
	envelopeDigest: "env-digest-1",
	shadowKind: "ask",
	shadowSource: "host_mode_all_opaque_authority_indeterminate",
	shadowReason: "opaque_authority_indeterminate",
	refusalClasses: ["composition-leaf-refusal"],
	subjectDigest: "subject-digest-1",
	disposition: "learn_admitted",
	reason: "discretionary_ask_within_bound_envelope",
	admitted: true,
	...over,
})

describe("W3-1: bounded store conserves distinct occurrences", () => {
	it("W3-1.1: duplicate callback deduplicates and distinct occurrences get distinct ids", () => {
		recordApprovalLearningOccurrence(admitted())
		recordApprovalLearningOccurrence(admitted()) // duplicate callback
		recordApprovalLearningOccurrence(
			admitted({
				toolCallId: "call-2",
				subjectDigest: "subject-digest-2",
				disposition: "protected",
				admitted: false,
				reason: "independently_established:broad-read",
				refusalClasses: ["broad-read"],
			}),
		)
		const records = getApprovalLearningTelemetryRecords()
		expect(records.length).toBe(2)
		expect(records[0].occurrenceId).not.toBe(records[1].occurrenceId)
		const summary = buildApprovalLearningSummary("session-learn")
		expect(summary.totalRecords).toBe(2)
		expect(summary.admissions).toBe(1)
		expect(summary.protectedRefusals).toBe(1)
		expect(summary.duplicateCallbacks).toBe(1)
		expect(summary.coverage).toBe("available")
	})

	it("W3-1.2: unmeasured dimensions are stated UNKNOWN, not zero", () => {
		recordApprovalLearningOccurrence(admitted())
		const records = getApprovalLearningTelemetryRecords()
		expect(records[0].cardPublication).toBe("UNKNOWN")
		expect(records[0].cardSettlement).toBe("UNKNOWN")
		expect(records[0].receivingStart).toBe("UNKNOWN")
		expect(records[0].commandOutcome).toBe("UNKNOWN")
	})
})

describe("W3-2: incumbent incident export carries the member (read back independently)", () => {
	it("W3-2.1: the dump writes the member and the summary; manifest states availability", async () => {
		recordApprovalLearningOccurrence(admitted())
		recordApprovalLearningOccurrence(
			admitted({
				toolCallId: "call-2",
				subjectDigest: "subject-digest-2",
				disposition: "no_intervention",
				admitted: false,
				reason: "no_current_consent",
			}),
		)
		const dir = await dumpCompletionIncidentBundle(context(), identity())
		expect(existsSync(join(dir, "approval-learning.jsonl"))).toBe(true)
		expect(existsSync(join(dir, "approval-learning-summary.json"))).toBe(true)

		// INDEPENDENT read-back from disk (no in-memory access).
		const rows = readFileSync(join(dir, "approval-learning.jsonl"), "utf8")
			.split("\n")
			.filter((l) => l.length > 0)
			.map((l) => JSON.parse(l) as { occurrenceId: string; disposition: string })
		expect(rows.length).toBe(2)
		expect(rows[0].occurrenceId).not.toBe(rows[1].occurrenceId)

		const summary = JSON.parse(readFileSync(join(dir, "approval-learning-summary.json"), "utf8")) as {
			totalRecords: number
			admissions: number
			noIntervention: number
			dumpAvailability: string
		}
		expect(summary.totalRecords).toBe(2)
		expect(summary.admissions).toBe(1)
		expect(summary.noIntervention).toBe(1)
		expect(summary.dumpAvailability).toBe("OBSERVED")

		const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as CompletionIncidentBundleManifest
		expect(manifest.approvalLearning?.status).toBe("available")
		expect(manifest.approvalLearning?.recordCount).toBe(2)
		// the incumbent `sources` roster is unchanged by this additive member
		expect(manifest.sources.some((s) => s.file === "approval-learning.jsonl")).toBe(false)
	})

	it("W3-2.2: with NO occurrences the member is empty and stated unavailable (never a fabricated zero)", async () => {
		const dir = await dumpCompletionIncidentBundle(context(), identity())
		const summary = JSON.parse(readFileSync(join(dir, "approval-learning-summary.json"), "utf8")) as {
			totalRecords: number
			coverage: string
		}
		expect(summary.totalRecords).toBe(0)
		expect(summary.coverage).toBe("unavailable")
		const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as CompletionIncidentBundleManifest
		expect(manifest.approvalLearning?.status).toBe("unavailable")
	})
})

describe("W3-3: terminal completion boundary emits the bounded section (task-isolated, idempotent)", () => {
	it("W3-3.1: the cut renders the section for the observed scope and stays isolated", () => {
		recordApprovalLearningOccurrence(admitted())
		recordApprovalLearningOccurrence(
			admitted({ sessionId: "session-other", toolCallId: "call-z", subjectDigest: "subject-z" }),
		)
		const report = cutApprovalLearningTelemetryForSession("session-learn")
		expect(report).toBeDefined()
		expect(report!.markdown).toContain("Approval learning telemetry")
		expect(report!.markdown).toContain("host-generated — not part of the model's report")
		expect(report!.markdown).toContain("learn admissions: 1")
		expect(report!.admissions).toBe(1)
		expect(report!.totalRecords).toBe(1)
		expect(report!.availability).toBe("available")
		// cross-task isolation: the other session has its own single record
		const other = cutApprovalLearningTelemetryForSession("session-other")
		expect(other!.totalRecords).toBe(1)
		// repeated cut is idempotent (same bounded text)
		expect(cutApprovalLearningTelemetryForSession("session-learn")!.markdown).toBe(report!.markdown)
	})

	it("W3-3.2: an unobserved scope yields NO report (absent is not zero) and blank scope declines", () => {
		expect(cutApprovalLearningTelemetryForSession("session-never-seen")).toBeUndefined()
		expect(cutApprovalLearningTelemetryForSession("")).toBeUndefined()
		expect(cutApprovalLearningTelemetryForSession(undefined)).toBeUndefined()
	})

	it("W3-3.3: privacy — the section carries no raw command text and no credentials", () => {
		recordApprovalLearningOccurrence(admitted())
		const report = cutApprovalLearningTelemetryForSession("session-learn")!
		expect(report.markdown).not.toContain("API_KEY")
		expect(report.markdown).not.toContain("secret")
		// only the digest/source vocabulary is present
		expect(report.markdown).toContain("host_mode_all_opaque_authority_indeterminate")
	})
})
