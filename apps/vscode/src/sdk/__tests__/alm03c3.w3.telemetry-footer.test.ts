/**
 * ACT-CLINEMM-ALM-03-C3 (W3, N13) — the host-generated deterministic terminal
 * footer controls: duplicate occurrence dedup, foreign-scope isolation, and
 * idempotent readback of the terminal section.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (pure host functions;
 * no controller, no card publisher, no OS effect).
 */
import { describe, expect, it } from "vitest"
import {
	APPROVAL_LEARNING_SECTION_HEADING,
	buildApprovalLearningSummary,
	cutApprovalLearningTelemetryForSession,
	getApprovalLearningTelemetryRecords,
	recordApprovalLearningOccurrence,
	renderApprovalLearningTelemetrySection,
	resetApprovalLearningTelemetryForTests,
} from "../alm01c1.learning-telemetry"

const BASE = {
	mode: "learn",
	shadowKind: "ask",
	shadowSource: "host_mode_all_opaque_authority_indeterminate",
	shadowReason: "mode_all_opaque",
	refusalClasses: ["path-authority-unbound"],
	subjectDigest: "a".repeat(64),
	disposition: "admitted",
	reason: "execute",
	admitted: true,
} as const

describe("ALM-03-C3 W3 — telemetry footer determinism controls", () => {
	it("deduplicates a duplicate occurrence callback and never inflates the counts", () => {
		resetApprovalLearningTelemetryForTests()
		recordApprovalLearningOccurrence({ ...BASE, sessionId: "s-dup", toolCallId: "tc_dup" })
		recordApprovalLearningOccurrence({ ...BASE, sessionId: "s-dup", toolCallId: "tc_dup" })
		expect(getApprovalLearningTelemetryRecords().length).toBe(1)
		const summary = buildApprovalLearningSummary("s-dup")
		expect(summary.totalRecords).toBe(1)
		expect(summary.admissions).toBe(1)
		expect(summary.duplicateCallbacks).toBe(1)
	})

	it("isolates a foreign scope: another session's occurrences never leak into this session's footer", () => {
		resetApprovalLearningTelemetryForTests()
		recordApprovalLearningOccurrence({ ...BASE, sessionId: "s-own", toolCallId: "tc_own" })
		recordApprovalLearningOccurrence({ ...BASE, sessionId: "s-foreign", toolCallId: "tc_foreign" })
		const own = buildApprovalLearningSummary("s-own")
		expect(own.totalRecords).toBe(1)
		expect(own.admissions).toBe(1)
		const foreign = buildApprovalLearningSummary("s-foreign")
		expect(foreign.totalRecords).toBe(1)
		const unknownScope = buildApprovalLearningSummary("s-nobody")
		expect(unknownScope.totalRecords).toBe(0)
		expect(unknownScope.coverage).toBe("unavailable")
		// an unknown scope produces NO footer at all
		expect(cutApprovalLearningTelemetryForSession("s-nobody")).toBeUndefined()
	})

	it("cuts a deterministic, idempotent terminal footer: repeated cuts are byte-identical", () => {
		resetApprovalLearningTelemetryForTests()
		recordApprovalLearningOccurrence({ ...BASE, sessionId: "s-term", toolCallId: "tc_term_1" })
		recordApprovalLearningOccurrence({
			...BASE,
			disposition: "protected",
			reason: "authority_not_established",
			admitted: false,
			sessionId: "s-term",
			toolCallId: "tc_term_2",
			subjectDigest: "b".repeat(64),
		})
		const first = cutApprovalLearningTelemetryForSession("s-term")
		const second = cutApprovalLearningTelemetryForSession("s-term")
		expect(first).toBeDefined()
		expect(second).toBeDefined()
		expect(first!.markdown).toBe(second!.markdown)
		expect(first!.markdown).toContain(APPROVAL_LEARNING_SECTION_HEADING)
		// the refused occurrence is NOT counted as an admission
		expect(first!.admissions).toBe(1)
		expect(first!.protectedRefusals).toBe(1)
		expect(first!.totalRecords).toBe(2)
		// the footer states the boundary honestly: dump not yet observed, cards UNKNOWN
		expect(first!.markdown).toContain("incident dump observed: UNKNOWN")
		expect(first!.markdown).toContain("card publication=UNKNOWN")
		expect(first!.markdown).toContain("NOT a count of approval cards saved")
		// a blank / missing session produces no footer
		expect(cutApprovalLearningTelemetryForSession("")).toBeUndefined()
		expect(cutApprovalLearningTelemetryForSession(undefined)).toBeUndefined()
		// the rendered section of a fresh summary is deterministic too
		const summary = buildApprovalLearningSummary("s-term")
		expect(renderApprovalLearningTelemetrySection(summary)).toBe(renderApprovalLearningTelemetrySection(summary))
	})
})
