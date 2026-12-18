import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import HomeHeader from "./HomeHeader"

// ACT-CLINEMM-BRAND-WELCOME-01: production-seam witness for the initial/empty-chat
// welcome heading. The heading is rendered by the production `HomeHeader`
// component that `WelcomeSection` mounts on the empty-chat surface.
vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: vi.fn(() => ({ environment: undefined })),
}))

vi.mock("@/services/grpc-client", () => ({
	UiServiceClient: {
		openWalkthrough: vi.fn(),
	},
}))

describe("HomeHeader", () => {
	it("renders the approved welcome heading copy", () => {
		render(<HomeHeader />)

		const heading = screen.getByRole("heading", { level: 1 })
		expect(heading).toHaveTextContent(/^Reality is a side effect\.$/)
		expect(screen.queryByText("What can I do for you?")).not.toBeInTheDocument()
	})

	it("keeps the monogram above the heading when quick wins are shown", () => {
		render(<HomeHeader shouldShowQuickWins />)

		expect(screen.getByRole("img")).toBeInTheDocument()
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Reality is a side effect.")
		expect(screen.getByRole("button", { name: /Take a Tour/ })).toBeInTheDocument()
	})
})
