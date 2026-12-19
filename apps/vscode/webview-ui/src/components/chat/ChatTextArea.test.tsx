import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import ChatTextArea from "./ChatTextArea"

const mocks = vi.hoisted(() => ({
	supportsImages: true as boolean | undefined,
	navigateToSettingsModelPicker: vi.fn(),
	cloudState: {} as Record<string, unknown>,
}))

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: () => ({
		mode: "act",
		apiConfiguration: {},
		openRouterModels: {},
		platform: "darwin",
		localWorkflowToggles: {},
		globalWorkflowToggles: {},
		remoteWorkflowToggles: {},
		remoteConfigSettings: undefined,
		navigateToSettingsModelPicker: mocks.navigateToSettingsModelPicker,
		mcpServers: [],
		...mocks.cloudState,
	}),
}))

vi.mock("@/context/PlatformContext", () => ({
	usePlatform: () => ({ togglePlanActKeys: "Meta+Shift+a" }),
}))

vi.mock("@/hooks/useNormalizedApiConfiguration", () => ({
	useNormalizedApiConfiguration: () => ({
		selectedProvider: "anthropic",
		selectedModelId: "text-only-model",
		selectedModelInfo: { supportsImages: mocks.supportsImages },
	}),
}))

vi.mock("@/services/grpc-client", () => ({
	FileServiceClient: {
		searchCommits: vi.fn(async () => ({ commits: [] })),
		searchFiles: vi.fn(async () => ({ results: [] })),
		getRelativePaths: vi.fn(async () => ({ paths: [] })),
		openImage: vi.fn(async () => ({})),
		openFile: vi.fn(async () => ({})),
	},
	StateServiceClient: {
		togglePlanActModeProto: vi.fn(async () => ({})),
	},
}))

vi.mock("../cline-rules/ClineRulesToggleModal", () => ({ default: () => <div data-testid="rules-toggle" /> }))
vi.mock("./ServersToggleModal", () => ({ default: () => <div data-testid="mcp-toggle" /> }))

const PNG_DATA_URL = "data:image/png;base64,iVBORw0KGgo="

function renderTextArea(selectedImages: string[] = []) {
	const setSelectedImages = vi.fn()
	render(
		<ChatTextArea
			activeQuote={null}
			inputValue=""
			onSelectFilesAndImages={vi.fn()}
			onSend={vi.fn()}
			placeholderText="Type a message"
			selectedFiles={[]}
			selectedImages={selectedImages}
			sendingDisabled={false}
			setInputValue={vi.fn()}
			setSelectedFiles={vi.fn()}
			setSelectedImages={setSelectedImages}
			shouldDisableFilesAndImages={false}
		/>,
	)
	return { textarea: screen.getByPlaceholderText("Type a message"), setSelectedImages }
}

function pasteImage(target: HTMLElement) {
	const file = new File(["png"], "screenshot.png", { type: "image/png" })
	return fireEvent.paste(target, {
		clipboardData: {
			items: [{ kind: "file", type: "image/png", getAsFile: () => file }],
			getData: () => "",
		},
	})
}

describe("ChatTextArea model label", () => {
	beforeEach(() => {
		mocks.cloudState = {}
	})

	it("shows the local provider, model, and local-only controls for a local task", () => {
		const { textarea } = renderTextArea()
		expect(screen.getByTitle("Open API Settings")).toHaveTextContent("anthropic:text-only-model")
		expect(screen.getByTestId("context-button")).toBeInTheDocument()
		expect(screen.getByTestId("mcp-toggle")).toBeInTheDocument()
		expect(screen.getByTestId("rules-toggle")).toBeInTheDocument()
		expect(screen.getByText(/Type @ for context/)).toBeInTheDocument()
		fireEvent.change(textarea, { target: { value: "@", selectionStart: 1 } })
		expect(screen.getByText("Problems")).toBeInTheDocument()
	})

	it.each([
		["a new task targets Cloud", { cloudSessionsEnabled: true, cloudTaskTarget: { target: "cloud" } }],
		["a cloud task is shown", { currentCloudTask: { sessionId: "ses-1", status: "running" } }],
	])("shows the cloud model and hides local-only controls when %s", (_case, cloudState) => {
		mocks.cloudState = { ...cloudState, cloudModelId: "anthropic/claude-sonnet-4.5" }
		const { textarea } = renderTextArea()
		expect(screen.getByTitle("Open API Settings")).toHaveTextContent("cline:anthropic/claude-sonnet-4.5")
		expect(screen.queryByTestId("mode-switch")).not.toBeInTheDocument()
		expect(screen.queryByTestId("context-button")).not.toBeInTheDocument()
		expect(screen.queryByTestId("mcp-toggle")).not.toBeInTheDocument()
		expect(screen.queryByTestId("rules-toggle")).not.toBeInTheDocument()
		expect(screen.getByTestId("files-button")).toBeInTheDocument()
		expect(screen.queryByText(/Type @ for context/)).not.toBeInTheDocument()
		fireEvent.change(textarea, { target: { value: "@", selectionStart: 1 } })
		expect(screen.queryByText("Problems")).not.toBeInTheDocument()
	})
})

describe("ChatTextArea image attachments vs. model capability", () => {
	beforeEach(() => {
		mocks.supportsImages = true
		mocks.cloudState = {}
		mocks.navigateToSettingsModelPicker.mockReset()
	})

	it("renders before optional cloud state has hydrated", () => {
		renderTextArea()

		expect(screen.getByPlaceholderText("Type a message")).toBeInTheDocument()
		// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01: the Plan/Act switch
		// is retired and the build label is deferred until hydrated.
		expect(screen.queryByTestId("mode-switch")).not.toBeInTheDocument()
	})

	describe("Act-only composer + build identity", () => {
		beforeEach(() => {
			mocks.cloudState = {}
		})

		it("V01: displays the exact build label from the host projection", () => {
			mocks.cloudState = { buildDisplayIdentity: { label: "4.1.26-5c056ea5f" } }
			renderTextArea()
			const label = screen.getByTestId("build-identity-label")
			expect(label).toHaveTextContent("4.1.26-5c056ea5f")
			expect(label).toHaveAttribute("title", "4.1.26-5c056ea5f")
			expect(label).toHaveClass("text-xs")
		})

		it("V02: version-only with honest tooltip when the commit is unverified", () => {
			mocks.cloudState = {
				buildDisplayIdentity: { label: "4.1.26", tooltip: "Build provenance mismatch" },
			}
			renderTextArea()
			const label = screen.getByTestId("build-identity-label")
			expect(label).toHaveTextContent("4.1.26")
			expect(label).toHaveAttribute("title", "Build provenance mismatch")
			expect(label.textContent).not.toMatch(/[0-9a-f]{9}/i)
		})

		it("V02: an absent build identity projection defers rendering (no fabricated hash)", () => {
			renderTextArea()
			expect(screen.queryByTestId("build-identity-label")).not.toBeInTheDocument()
			expect(screen.queryByTestId("mode-switch")).not.toBeInTheDocument()
		})

		it("V03: no Plan/Act switch, tooltip or keyboard shortcut can transition mode or clear the draft", () => {
			mocks.cloudState = { buildDisplayIdentity: { label: "4.1.26-5c056ea5f" } }
			const setInputValue = vi.fn()
			const onSend = vi.fn()
			render(
				<ChatTextArea
					activeQuote={null}
					inputValue="keep my draft"
					onSelectFilesAndImages={vi.fn()}
					onSend={onSend}
					placeholderText="Type a message"
					selectedFiles={[]}
					selectedImages={[]}
					sendingDisabled={false}
					setInputValue={setInputValue}
					setSelectedFiles={vi.fn()}
					setSelectedImages={vi.fn()}
					shouldDisableFilesAndImages={false}
				/>,
			)
			const textarea = screen.getByTestId("chat-input")
			expect(screen.queryByTestId("mode-switch")).not.toBeInTheDocument()
			expect(screen.queryByRole("switch")).not.toBeInTheDocument()
			expect(screen.queryByText(/Toggle w\//)).not.toBeInTheDocument()
			// The retired Plan/Act shortcut must not submit or clear the draft.
			fireEvent.keyDown(document, { key: "a", metaKey: true, shiftKey: true })
			fireEvent.keyDown(textarea, { key: "a", metaKey: true, shiftKey: true })
			expect(setInputValue).not.toHaveBeenCalled()
			expect(onSend).not.toHaveBeenCalled()
		})

		it("V03: composer send control remains intact", () => {
			const onSend = vi.fn()
			render(
				<ChatTextArea
					activeQuote={null}
					inputValue="hello"
					onSelectFilesAndImages={vi.fn()}
					onSend={onSend}
					placeholderText="Type a message"
					selectedFiles={[]}
					selectedImages={[]}
					sendingDisabled={false}
					setInputValue={vi.fn()}
					setSelectedFiles={vi.fn()}
					setSelectedImages={vi.fn()}
					shouldDisableFilesAndImages={false}
				/>,
			)
			fireEvent.click(screen.getByTestId("send-button"))
			expect(onSend).toHaveBeenCalledTimes(1)
		})
	})

	it("still takes the image attach path on paste for a text-only model, without a refusal message", () => {
		mocks.supportsImages = false
		const { textarea } = renderTextArea()

		const notCanceled = pasteImage(textarea)

		expect(notCanceled).toBe(false) // preventDefault: the paste was handled as an image, not as text
		expect(screen.queryByText(/ignored/)).not.toBeInTheDocument()
	})

	it("badges attached images and offers a model switch when the model is text-only", () => {
		mocks.supportsImages = false
		renderTextArea([PNG_DATA_URL, PNG_DATA_URL])

		const notice = screen.getByTestId("images-unsupported-notice")
		expect(notice).toHaveTextContent("text-only-model doesn't support images, so the 2 attached images will be ignored.")
		expect(screen.getAllByTestId("image-unsupported-badge")).toHaveLength(2)

		// A native button, so keyboard users get Enter/Space activation without extra handlers.
		const chooseModel = screen.getByRole("button", { name: "Choose an image-capable model" })
		expect(chooseModel.tagName).toBe("BUTTON")
		fireEvent.click(chooseModel)
		expect(mocks.navigateToSettingsModelPicker).toHaveBeenCalledWith({ targetSection: "api-config" })
	})

	it("uses singular wording for one image", () => {
		mocks.supportsImages = false
		renderTextArea([PNG_DATA_URL])

		expect(screen.getByTestId("images-unsupported-notice")).toHaveTextContent("the attached image will be ignored")
		expect(screen.getByTestId("images-unsupported-notice")).toHaveTextContent("or remove it.")
	})

	it("shows nothing extra when the model supports images", () => {
		renderTextArea([PNG_DATA_URL])

		expect(screen.queryByTestId("images-unsupported-notice")).not.toBeInTheDocument()
		expect(screen.queryByTestId("image-unsupported-badge")).not.toBeInTheDocument()
	})

	it("fails open when the model's image support is unknown", () => {
		mocks.supportsImages = undefined
		renderTextArea([PNG_DATA_URL])

		expect(screen.queryByTestId("images-unsupported-notice")).not.toBeInTheDocument()
	})

	it("shows nothing for a text-only model while no images are attached", () => {
		mocks.supportsImages = false
		renderTextArea()

		expect(screen.queryByTestId("images-unsupported-notice")).not.toBeInTheDocument()
	})
})
