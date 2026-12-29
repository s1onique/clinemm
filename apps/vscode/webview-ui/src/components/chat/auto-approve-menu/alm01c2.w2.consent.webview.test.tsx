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
		// ACT-CLINEMM-ALM-02: the ONE persistent global Learn control writes
		// only through the operator settings boundary.
		updateSettings: vi.fn().mockResolvedValue({}),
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

function renderWithContext(opts: {
	override: SessionAutoApprovalOverride
	sessionId?: string
	currentTaskSessionId?: string
	globalLearn?: boolean
}) {
	const value = {
		sessionAutoApproval: { override: opts.override, sessionId: opts.sessionId },
		sessionAutonomy: { override: opts.override, sessionId: opts.sessionId },
		sessionAutoApprovalArmed: "none",
		clinemmApprovalLearningEnabled: opts.globalLearn === true,
		currentTaskItem: opts.currentTaskSessionId ? { id: opts.currentTaskSessionId } : undefined,
	} as unknown as Parameters<typeof ExtensionStateContext.Provider>[0]["value"]
	return render(
		<ExtensionStateContext.Provider value={value}>
			<SessionAutoApprovalToggle currentTaskSessionId={opts.currentTaskSessionId} />
		</ExtensionStateContext.Provider>,
	)
}

/**
 * ACT-CLINEMM-ALM-02 replaces the per-task Learn preview/confirmation UX
 * policy. The global control is available BEFORE any task, writes ONLY through
 * the operator settings boundary, and needs no preview/confirm ritual.
 */
describe("ALM-02 — persistent GLOBAL Learn control UI→RPC witness", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		vi.mocked(StateServiceClient.updateSettings).mockResolvedValue({} as never)
	})

	it("G1: the global Learn control is available on the home view (no task) and OFF by default", () => {
		renderWithContext({ override: "none" })
		expect(screen.getByTestId("session-approval-learn-toggle")).toBeInTheDocument()
		expect(screen.getByTestId("session-approval-learn-status").textContent).toContain("OFF")
	})

	it("G2: enabling global Learn writes through the operator settings boundary ONLY (no preview, no override RPC)", async () => {
		renderWithContext({ override: "none", currentTaskSessionId: "task-A" })
		await userEvent.click(screen.getByTestId("session-approval-learn-toggle"))
		expect(StateServiceClient.updateSettings).toHaveBeenCalledWith({ clinemmApprovalLearningEnabled: true })
		expect(StateServiceClient.previewSessionLearnEnvelope).not.toHaveBeenCalled()
		expect(StateServiceClient.setSessionAutoApprovalOverride).not.toHaveBeenCalled()
	})

	it("G3: a selected-but-inactive global preference is disclosed truthfully for an active task", () => {
		renderWithContext({ override: "none", currentTaskSessionId: "task-A", globalLearn: true })
		expect(screen.getByTestId("session-approval-learn-status").textContent).toContain("INACTIVE")
	})

	it("G4: an effective global Learn task shows the active status and the ALL-basis disclosure", () => {
		renderWithContext({
			override: "all-learn",
			sessionId: "task-A",
			currentTaskSessionId: "task-A",
			globalLearn: true,
		})
		expect(screen.getByTestId("session-approval-learn-status").textContent).toContain("active for this task")
		expect(screen.getByTestId("session-approval-learn-disclosure").textContent).toContain("ALL authority basis")
	})

	it("G5: disabling global Learn writes the acknowledged OFF intent (no per-task confirmation)", async () => {
		renderWithContext({ override: "none", globalLearn: true })
		await userEvent.click(screen.getByTestId("session-approval-learn-toggle"))
		expect(StateServiceClient.updateSettings).toHaveBeenCalledWith({ clinemmApprovalLearningEnabled: false })
	})

	it("G6: no per-task Learn preview/confirm control exists in the approval menu", () => {
		renderWithContext({ override: "none", currentTaskSessionId: "task-A" })
		expect(screen.queryByTestId("session-approval-learn-confirm")).toBeNull()
		expect(screen.queryByTestId("session-approval-learn-scope")).toBeNull()
		expect(screen.getByTestId("session-approval-learn-toggle").textContent).toContain("Learn — global")
	})
})
