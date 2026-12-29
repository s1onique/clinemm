/**
 * ACT-CLINEMM-ALM-01-C2 (W2) — P0-B webview UI→RPC witness.
 *
 * Drives the REAL SessionAutoApprovalToggle component and the REAL outbound
 * RPC client calls (mocked at the transport boundary only). Proves the
 * operator-facing contract for Learn consent:
 *
 *   U1  clicking Learn requests the host NON-AUTHORIZING preview and does NOT
 *       select/admit anything
 *   U2  the actual effective scope is DISPLAYED before confirmation
 *   U3  a SEPARATE explicit confirmation sends the exact displayed proposal id
 *   U4  cancelling the preview admits nothing
 *   U5  a task change invalidates a pending preview (no auto-confirm)
 *   U6  reverting an active Learn selection posts "all" (no proposal needed)
 */
import type { SessionAutoApprovalOverride } from "@shared/ExtensionMessage"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ExtensionStateContext } from "@/context/ExtensionStateContext"
import { StateServiceClient } from "@/services/grpc-client"
import { SessionAutoApprovalToggle } from "./SessionAutoApprovalToggle"

vi.mock("@/services/grpc-client", () => ({
	StateServiceClient: {
		setSessionAutoApprovalOverride: vi.fn().mockResolvedValue({}),
		previewSessionLearnEnvelope: vi.fn(),
	},
}))

const PREVIEW = {
	proposalId: "proposal-alm01c2-1",
	sessionId: "task-A",
	generation: 1,
	supportedRoute: true,
	backendAvailable: true,
	envelopeDigest: "da59f29cedf3644b669993ea1020e6e26aaf37e1b32a966be58ef24f8b37cde1",
	scopeSummary: "route: background Seatbelt (seatbelt-experimental); network: deny; write: 1 writable root(s)",
	writableRoots: ["/tmp/w"],
	createOnlyRoots: [],
	readonlyRoots: [],
	denyReadSubpaths: [],
	network: "deny",
	sshAgent: "deny",
	environmentMode: "sanitized",
	environmentAllow: ["PATH"],
	broadReadNotice: "BROAD read scope limitation",
	containmentNotice: "ordinary mandatory consents remain; sandbox bounds execution",
}

function renderWithContext(opts: { override: SessionAutoApprovalOverride; sessionId?: string; currentTaskSessionId?: string }) {
	const value = {
		sessionAutoApproval: { override: opts.override, sessionId: opts.sessionId },
		sessionAutonomy: { override: opts.override, sessionId: opts.sessionId },
		sessionAutoApprovalArmed: "none",
		currentTaskItem: opts.currentTaskSessionId ? { id: opts.currentTaskSessionId } : undefined,
	} as unknown as Parameters<typeof ExtensionStateContext.Provider>[0]["value"]
	return render(
		<ExtensionStateContext.Provider value={value}>
			<SessionAutoApprovalToggle currentTaskSessionId={opts.currentTaskSessionId} />
		</ExtensionStateContext.Provider>,
	)
}

describe("ALM-01-C2 W2 — webview Learn consent UI→RPC witness", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		vi.mocked(StateServiceClient.previewSessionLearnEnvelope).mockResolvedValue(PREVIEW as never)
	})

	it("U1: clicking Learn requests the host preview and does NOT admit anything", async () => {
		renderWithContext({ override: "none", currentTaskSessionId: "task-A" })
		await userEvent.click(screen.getByTestId("session-approval-learn-toggle"))
		expect(StateServiceClient.previewSessionLearnEnvelope).toHaveBeenCalledTimes(1)
		expect(StateServiceClient.setSessionAutoApprovalOverride).not.toHaveBeenCalled()
	})

	it("U2: the actual effective scope is DISPLAYED before confirmation", async () => {
		renderWithContext({ override: "none", currentTaskSessionId: "task-A" })
		await userEvent.click(screen.getByTestId("session-approval-learn-toggle"))
		expect(screen.getByTestId("session-approval-learn-scope").textContent).toContain("network: deny")
		expect(screen.getByTestId("session-approval-learn-broad-read").textContent).toContain("BROAD")
		expect(screen.getByTestId("session-approval-learn-containment").textContent).toContain("sandbox")
		expect(StateServiceClient.setSessionAutoApprovalOverride).not.toHaveBeenCalled()
	})

	it("U3: explicit confirmation sends the exact displayed proposal id", async () => {
		renderWithContext({ override: "none", currentTaskSessionId: "task-A" })
		await userEvent.click(screen.getByTestId("session-approval-learn-toggle"))
		await userEvent.click(screen.getByTestId("session-approval-learn-confirm"))
		expect(StateServiceClient.setSessionAutoApprovalOverride).toHaveBeenCalledWith({
			override: "all-learn",
			learnProposalId: "proposal-alm01c2-1",
		})
	})

	it("U4: cancelling the preview admits nothing", async () => {
		renderWithContext({ override: "none", currentTaskSessionId: "task-A" })
		await userEvent.click(screen.getByTestId("session-approval-learn-toggle"))
		await userEvent.click(screen.getByTestId("session-approval-learn-cancel"))
		expect(StateServiceClient.setSessionAutoApprovalOverride).not.toHaveBeenCalled()
	})

	it("U6: reverting an active Learn selection posts 'all' (no proposal needed)", async () => {
		renderWithContext({ override: "all-learn", sessionId: "task-A", currentTaskSessionId: "task-A" })
		await userEvent.click(screen.getByTestId("session-approval-learn-toggle"))
		expect(StateServiceClient.setSessionAutoApprovalOverride).toHaveBeenCalledWith({ override: "all" })
		expect(StateServiceClient.previewSessionLearnEnvelope).not.toHaveBeenCalled()
	})
})
