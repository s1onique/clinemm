/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) — W6.
 *
 * The executable guard on `docs/diagnostics.md`.
 *
 * The operator reference must describe the ACTUAL SHIPPED behaviour.
 * This suite fails when the document drifts from the implementation,
 * so the two primary diagnostic commands, the capture-first flow and
 * the evidence-classification vocabulary cannot silently regress.
 *
 * The document is the canonical operator reference; it is NOT a
 * competing hierarchy: the TEL-01 reconnaissance material stays where
 * it is, labelled as historical evidence.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const DOC = readFileSync(join(process.cwd(), "../../docs/diagnostics.md"), "utf8")

describe("TEL-02 W6 — the canonical operator reference", () => {
	it("starts with the compact quick start: bug icon -> verify retained -> open/export -> provide", () => {
		// The quick start is the FIRST section after the contents list.
		const quickStart = DOC.indexOf("## Quick start")
		const catalog = DOC.indexOf("## Diagnostic catalog")
		expect(quickStart).toBeGreaterThan(0)
		expect(catalog).toBeGreaterThan(quickStart)

		const section = DOC.slice(quickStart, catalog)
		// The four steps of the one-click workflow.
		expect(section).toContain("bug button")
		expect(section).toContain("Capture retained")
		expect(section).toContain("Open Diagnostics")
		expect(section).toContain("Export selected incident")
		expect(section).toContain("Provide the artifact")
		// The capture is durable and the export is separate.
		expect(section).toContain("no preview dialog and no Save")
	})

	it("keeps the full collector catalog BELOW the quick start", () => {
		const catalog = DOC.indexOf("## Diagnostic catalog")
		expect(catalog).toBeGreaterThan(DOC.indexOf("## Quick start"))
		// The catalog still enumerates the individual dump mechanisms.
		for (const mechanism of [
			"Dump Completion Incident Bundle",
			"Dump Background Job Liveness Authority",
			"Dump Background Owner Correlation",
			"Dump Completion Continuation Delivery",
			"Dump Completion Continuation Upstream",
			"Dump Model Behavior Trace",
			"Dump Lifecycle Clear",
			"Dump Turn State Writer Provenance Diagnostic",
			"Dump BCB Observation-Unavailable Capture",
			"Dump TaskHeader Selector Input Diagnostic",
			"Dump Host Ownership Diagnostic",
			"Dump Post-Terminal Authority Diagnostic",
			"Dump Extension Host Hotloop Diagnostic",
			"Dump Cancel Liveness Diagnostic",
			"Dump Continuation Cardinality Authority",
			"Dump Completion Authority Elm Authority",
			"Dump W Carrier Trace",
			// The shipped title is "Dump Latency Trace" (the command id is
			// cline.debug.dumpRoundcLatencyTrace).
			"Dump Latency Trace",
		]) {
			expect(DOC, `the catalog must still document "${mechanism}"`).toContain(mechanism)
		}
	})

	it("reconciles the command visibility with the shipped contribution", () => {
		// The two primary entries are documented.
		expect(DOC).toContain("ClineMM: Capture Task Incident")
		expect(DOC).toContain("ClineMM: Open Diagnostics")
		// The legacy ids are documented as hidden-but-callable, and the
		// stale "the bug button cannot capture" claim is gone.
		expect(DOC).toContain("hidden from the Command Palette but still")
		expect(DOC).not.toContain("the bug button does\n> not capture anything")
		expect(DOC).not.toContain("**Does clicking the bug button capture?** | **No.**")
	})

	it("reconciles capture versus export, exact versus contextual evidence, privacy and retention", () => {
		// Capture vs export.
		expect(DOC).toContain("It captures; it does not export.")
		// The evidence classification vocabulary.
		for (const token of [
			"EXACT_SUBJECT",
			"TASK_SCOPED",
			"SESSION_SCOPED",
			"HOST_SCOPED",
			"IDENTITY_UNBOUND",
			"AVAILABLE",
			"ENABLED_NO_EVENTS",
			"DISABLED",
			"EVICTED",
			"NOT_APPLICABLE",
			"CAPTURE_FAILED",
			"LIVE_UNOBSERVABLE",
		]) {
			expect(DOC, `the classification vocabulary must include ${token}`).toContain(token)
		}
		// The privacy contract and the provider exclusion.
		expect(DOC).toContain("Provider request capture (raw payloads)")
		expect(DOC).toContain("excluded")
		// The retention bounds.
		for (const bound of ["**4** incidents", "**2 MiB**", "**12 MiB**", "**8 MiB**"]) {
			expect(DOC, `the retention table must still state ${bound}`).toContain(bound)
		}
	})

	it("states the remaining unobservable boundaries and preserves the TEL-01 material as history", () => {
		expect(DOC).toContain("## Remaining unobservable boundaries")
		expect(DOC).toContain("Historical evidence (TEL-01)")
		expect(DOC).toContain("docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/")
	})
})
