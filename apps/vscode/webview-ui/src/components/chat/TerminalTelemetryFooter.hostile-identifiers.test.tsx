/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 — TERMINAL ADDENDUM A (W2.4).
 *
 * Hostile DISTRIBUTION IDENTIFIERS through the ACTUAL Markdown renderer.
 *
 * The existing footer consumer witnesses replace `MarkdownRow` with a `<div>`, which
 * is exactly the boundary this witness must NOT mock: the question is whether a
 * ledger-controlled identifier (an item id, which the distribution line renders OUTSIDE
 * an inline-code span) can become a live link, real emphasis, or injected structure once
 * the REAL `react-markdown` pipeline sees it.
 *
 * The markdown below is produced by the PRODUCTION projection + footer renderer — not
 * hand-written — so this witness cannot drift from what the host actually publishes.
 */

import type { ClineTerminalTelemetryReport } from "@shared/ExtensionMessage"
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import {
	projectTerminalTelemetry,
	type TWLTerminalTelemetry,
} from "../../../../src/sdk/task-work-ledger/terminal-telemetry-projection"
import { renderTerminalTelemetryFooter } from "../../../../src/sdk/task-work-ledger/terminal-telemetry-report"
import { TerminalTelemetryFooter } from "./TerminalTelemetryFooter"

/** One ledger item whose ID is the hostile value, with a charged round so it renders. */
function projectionWithHostileItemId(itemId: string): TWLTerminalTelemetry {
	return projectTerminalTelemetry({
		schemaVersion: 3,
		sessionId: "ses-hostile",
		taskId: "task-hostile",
		revision: 4,
		status: { kind: "initialized", disposition: null, reason: null },
		parent: { objective: "hostile identifiers", completionCondition: null },
		items: [
			{
				itemId,
				title: itemId,
				state: "in_progress",
				parentItemId: null,
				dependencies: [],
				blockers: [],
				evidenceRefs: [],
				checkpoint: null,
				nextAction: null,
				verificationCondition: null,
				conditionId: `cond:${itemId}`,
				pendingRequestRevision: null,
				receipts: [],
				childItemIds: [],
				withdrawalReason: null,
				yieldCount: 0,
				chargedRoundIds: ["round-1"],
				assuranceRequirement: "host_verification",
				attestations: [],
				createdRevision: 1,
				updatedRevision: 1,
			},
		],
		activeItemId: null,
		quantum: { roundsUsed: 0, roundLimit: 8 },
		suspended: false,
		lastTransitionId: "ses-hostile:4:init",
		terminalReason: null,
		completionPolicy: "host_verification_only",
	} as never)
}

const HOSTILE_IDS = [
	"https://evil.example/pwn",
	"*emphasis*_and_underscores_",
	"[bracketed](https://evil.example/link)",
	"![img](https://evil.example/x.png)",
	"a\u0000b\u0007c\u001bd",
	"back`tick` and <script>alert(1)</script>",
]

describe("terminal telemetry footer — hostile identifiers through the REAL MarkdownRow", () => {
	for (const hostileId of HOSTILE_IDS) {
		it(`renders ${JSON.stringify(hostileId)} as literal text`, () => {
			const markdown = renderTerminalTelemetryFooter(projectionWithHostileItemId(hostileId))
			const report: ClineTerminalTelemetryReport = {
				markdown,
				runtimeOutcome: "completed",
				availability: "available",
				ledgerRevision: 4,
				sessionId: "ses-hostile",
				successfulCompletion: false,
				counts: null,
			}

			const { container } = render(<TerminalTelemetryFooter report={report} />)

			// ONE footer, rendered through the real consumer.
			expect(screen.getAllByTestId("terminal-telemetry-footer")).toHaveLength(1)
			// No live link, no image, no emphasis, no raw markup.
			expect(container.querySelectorAll("a")).toHaveLength(0)
			expect(container.querySelectorAll("img")).toHaveLength(0)
			expect(container.querySelectorAll("em")).toHaveLength(0)
			expect(container.querySelectorAll("strong")).toHaveLength(1) // only the footer heading
			expect(container.querySelectorAll("script")).toHaveLength(0)
			// The escaped identifier is still VISIBLE as text: escaping never hides data.
			const text = container.textContent ?? ""
			expect(text).toContain("round distribution (most expensive first)")
			expect(text).toContain("[in_progress] 1")
		})
	}
})
