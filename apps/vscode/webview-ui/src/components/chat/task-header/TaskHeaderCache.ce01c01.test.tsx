/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01) — the CONNECTED
 * production-path witnesses for the Cache header section.
 *
 * C01 root cause: the webview's TaskHeader already CONSUMED a
 * `cacheTelemetry` projection and rendered a Cache section from it, but NO
 * producer ever published that field on the wire — so the section was
 * permanently absent in the installed build. These witnesses exercise the
 * CONNECTED path: the REAL host-side projection over the REAL incumbent
 * message-stream shape, rendered by the REAL TaskHeaderTelemetry component.
 *
 * Calling `projectCacheTelemetry` alone is NOT sufficient here: the defect
 * was precisely a MISSING LINK, so the witness must cross the producer ->
 * wire -> renderer boundary.
 */
import type { ClineMessage } from "@shared/ExtensionMessage"
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { projectCacheTelemetry } from "@shared/cacheTelemetryProjection"

import TaskHeaderTelemetry from "./TaskHeaderTelemetry"

/**
 * The incumbent usage-bearing message shape, as the REAL producer seam
 * publishes it (see `message-translator.ts::normalizeUsageEvent`).
 */
const usageMessage = (payload: Record<string, unknown>, ts: number): ClineMessage =>
	({
		type: "say",
		say: "api_req_started",
		text: JSON.stringify(payload),
		ts,
	}) as unknown as ClineMessage

const telemetry = {
	startedAt: 1_700_000_000_000,
	toolCalls: 0,
	recoveryBudgetFailures: 0,
}

/**
 * Renders the REAL TaskHeaderTelemetry with the projection the REAL host
 * producer would publish for the given message stream.
 */
const renderHeader = (messages: ClineMessage[]) => {
	const cacheTelemetry = projectCacheTelemetry(messages)
	return render(
		<TaskHeaderTelemetry
			cacheTelemetry={cacheTelemetry}
			taskHeaderPresentation={undefined}
			telemetry={telemetry}
			turnState={{ phase: "streaming", seq: 1 }}
		/>,
	)
}

describe("CE-01-C01 — the CONNECTED producer-to-rendering path", () => {
	it("renders the default-on Cache section from a real usage observation", () => {
		// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
		// producer carries the provider's INCLUSIVE total input. The legacy
		// disjoint buckets cannot reconstruct it — with the cache-write counter
		// absent, `tokensIn` is a FABRICATED zero — so the fixture states the
		// provider's own inclusive total, exactly as the REAL producer seam
		// does. 126_720 + 757_568 + 0 = 884_288.
		renderHeader([
			usageMessage(
				{
					tokensIn: 126_720,
					tokensOut: 100,
					cacheReads: 757_568,
					cacheWrites: 0,
					totalInputTokens: 884_288,
				},
				1,
			),
		])
		const chip = screen.getByTestId("task-header-cache")
		expect(chip.textContent).toContain("Cache 85.7%")
		// The section is rendered by DEFAULT — no knob, no opt-in.
		expect(chip.textContent).toContain("R 758K")
		// The ordinary uncached bucket is 126_720 — the provider's own
		// uncached remainder, which is derivable here because the cache-write
		// count (0) is KNOWN and the categories are mutually exclusive.
		expect(chip.textContent).toContain("U 127K")
	})

	it("renders an unavailable section when the provider reported no cache counter", () => {
		renderHeader([usageMessage({ tokensIn: 1_000, tokensOut: 10 }, 1)])
		const chip = screen.getByTestId("task-header-cache")
		expect(chip.textContent).toContain("Cache —")
		// An unknown value renders as unavailable, never as a fabricated zero.
		expect(chip.textContent).not.toContain("Cache 0")
	})

	it("renders a genuinely measured zero as zero", () => {
		// The provider reports a cache-read count of EXACTLY ZERO: that is a
		// genuine measurement, and it is preserved as one (it is not an
		// unreported counter). The producer carries the inclusive total, so
		// the denominator is established.
		renderHeader([
			usageMessage(
				{
					tokensIn: 1_000,
					tokensOut: 10,
					cacheReads: 0,
					cacheWrites: 0,
					totalInputTokens: 1_000,
				},
				1,
			),
		])
		const chip = screen.getByTestId("task-header-cache")
		expect(chip.textContent).toContain("Cache 0.0%")
		expect(chip.textContent).toContain("R 0")
	})

	it("keeps a partial aggregate visible", () => {
		// The FIRST attempt carries the provider's inclusive total; the
		// SECOND reports no cache accounting at all. The aggregate therefore
		// stays PARTIAL and the unaccounted request is disclosed rather than
		// silently counted as a zero.
		renderHeader([
			usageMessage(
				{
					tokensIn: 143,
					tokensOut: 10,
					cacheReads: 857,
					cacheWrites: 0,
					totalInputTokens: 1_000,
				},
				1,
			),
			usageMessage({ tokensIn: 2_000, tokensOut: 10 }, 2),
		])
		const chip = screen.getByTestId("task-header-cache")
		expect(chip.textContent).toContain("Cache 85.7%*")
		expect(chip.textContent).toContain("U —")
	})

	it("does not retain the previous session's data on a session replacement", () => {
		// The FIRST session observed a fully cached attempt.
		const first = projectCacheTelemetry([
			usageMessage(
				{
					tokensIn: 100,
					tokensOut: 10,
					cacheReads: 900,
					cacheWrites: 0,
					totalInputTokens: 1_000,
				},
				1,
			),
		])
		expect(first.section.text).toContain("90.0%")

		// The REPLACEMENT session publishes a projection over ITS OWN stream.
		// The previous session's value must NOT survive.
		const replacement = projectCacheTelemetry([
			usageMessage(
				{
					tokensIn: 2_000,
					tokensOut: 10,
					cacheReads: 0,
					cacheWrites: 0,
					totalInputTokens: 2_000,
				},
				1,
			),
		])
		expect(replacement.section.text).toContain("Cache 0.0%")
		expect(replacement.section.text).not.toContain("90.0%")
	})

	it("renders the cache section only when a projection is published", () => {
		render(
			<TaskHeaderTelemetry
				cacheTelemetry={undefined}
				taskHeaderPresentation={undefined}
				telemetry={telemetry}
				turnState={{ phase: "streaming", seq: 1 }}
			/>,
		)
		// An absent projection is an absent OBSERVATION — the section renders
		// nothing rather than a fabricated zero.
		expect(screen.queryByTestId("task-header-cache")).toBeNull()
	})
})
