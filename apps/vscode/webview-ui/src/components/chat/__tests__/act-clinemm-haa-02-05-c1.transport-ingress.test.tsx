/**
 * ACT-CLINEMM-HAA-02-05-C1 — PRESENTATION TRANSPORT (P1-T, UI ingress half).
 *
 * Form B consumer of the EXACT wire bytes the host half produced
 * (`apps/vscode/src/sdk/__tests__/act-clinemm-haa-02-05-c1.transport.test.ts`
 * -> the file named by `HAA0205C1_TRANSPORT_ARTIFACT_PATH`).
 *
 * REAL path exercised here:
 *
 *   StateServiceClient.subscribeToState   (transport replaced: the external
 *     VS Code transport the ACT permits substituting)
 *     -> JSON.parse(response.stateJson)   (ExtensionStateContext.tsx:626)
 *     -> the real snapshot reducer + ExtensionStateContext.Provider
 *     -> the real useExtensionState() hook (committed React state)
 *     -> the real ChatRowContent -> CommandOutputRow (rendered DOM text)
 *
 * The state bytes come ONLY from the host artifact: no field is recreated by
 * this fixture. When the artifact route is not selected (ordinary default
 * suite) the cases are VISIBLY skipped; the paired qualification route sets
 * the env var and requires them to run.
 */

import fs from "node:fs"
import { render, screen, waitFor, act } from "@testing-library/react"
import { useEffect } from "react"
import { useExtensionState, ExtensionStateContextProvider } from "@/context/ExtensionStateContext"
import type { ExtensionState, ClineMessage } from "@shared/ExtensionMessage"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ChatRowContent } from "../ChatRow"

const STATUS_TEXT = "No recorded result — outcome unknown"
const UNKNOWN_RESULT_MARKER = /no recorded result|outcome unknown/i

interface TransportArtifact {
	stateJson: string
	wireBase64: string
	sourceHead: string
}

const ARTIFACT_PATH = process.env.HAA0205C1_TRANSPORT_ARTIFACT_PATH

const artifact: TransportArtifact | undefined = ARTIFACT_PATH
	? (JSON.parse(fs.readFileSync(ARTIFACT_PATH, "utf8")) as TransportArtifact)
	: undefined

// ---------------------------------------------------------------------------
// Transport substitution: the single seam this harness owns (the external
// VS Code extension-host <-> webview transport).
// ---------------------------------------------------------------------------
let stateEmit: ((response: { stateJson?: string }) => void) | null = null

vi.mock("@/services/grpc-client", () => {
	const makeService = (): Record<string, unknown> =>
		new Proxy(
			{},
			{
				get: (_target, prop) => {
					if (prop === "subscribeToState") {
						return (
							_request: unknown,
							handlers: { onResponse: (response: { stateJson?: string }) => void },
						): (() => void) => {
							stateEmit = (response) => handlers.onResponse(response)
							return () => {
								stateEmit = null
							}
						}
					}
					if (typeof prop === "string" && prop.startsWith("subscribe")) return () => () => {}
					return () => Promise.resolve(undefined)
				},
			},
		)
	return {
		StateServiceClient: makeService(),
		UiServiceClient: makeService(),
		TaskServiceClient: makeService(),
		ModelsServiceClient: makeService(),
		McpServiceClient: makeService(),
		AccountServiceClient: makeService(),
		SlashServiceClient: makeService(),
		HookServiceClient: makeService(),
		TerminalServiceClient: makeService(),
		CheckpointsServiceClient: makeService(),
		FileServiceClient: makeService(),
	}
})

vi.mock("../../common/CodeBlock", () => ({
	default: ({ source }: { source: string }) => <pre data-testid="code-block">{source}</pre>,
	CODE_BLOCK_BG_COLOR: "transparent",
}))

vi.mock("@/components/chat/chat-view/utils/messageUtils", () => ({
	canRestoreWorkspaceFromMessage: () => false,
}))

// ---------------------------------------------------------------------------
// The REAL receiver + the REAL renderer, fed ONLY from the committed state.
// ---------------------------------------------------------------------------
let committed: ExtensionState | undefined
let committedVersion = 0

function rowProps(message: ClineMessage, isLast = true) {
	return {
		message,
		isExpanded: true,
		onToggleExpand: vi.fn(),
		lastModifiedMessage: message,
		isLast,
		onSetQuote: vi.fn(),
		onCancelCommand: undefined,
		inputValue: "",
		sendMessageFromChatRow: undefined,
		onLastRowContentChange: undefined,
	}
}

function CommittedView(): JSX.Element {
	const state = useExtensionState()
	useEffect(() => {
		committed = state
		committedVersion += 1
	}, [state])
	const commands = (state.clineMessages ?? []).filter((row) => row.say === "command")
	return (
		<div>
			{commands.map((row, index) => (
				<ChatRowContent key={row.ts} {...rowProps(row, index === commands.length - 1)} />
			))}
		</div>
	)
}

function mount(): void {
	render(
		<ExtensionStateContextProvider>
			<CommittedView />
		</ExtensionStateContextProvider>,
	)
}

function requireArtifact(): TransportArtifact {
	if (artifact === undefined) {
		throw new Error(
			"transport artifact not provided (set HAA0205C1_TRANSPORT_ARTIFACT_PATH from the paired host half)",
		)
	}
	return artifact
}

async function deliver(): Promise<void> {
	const frame = requireArtifact()
	if (stateEmit === null) throw new Error("the real receiver has not subscribed yet")
	const before = committedVersion
	await act(async () => {
		stateEmit?.({ stateJson: frame.stateJson })
	})
	await waitFor(() => {
		expect(committedVersion).toBeGreaterThan(before)
	})
}

function commandRows(): ClineMessage[] {
	return (committed?.clineMessages ?? []).filter((row) => row.say === "command")
}

function resultNotRecorded(row: ClineMessage): boolean {
	return (row as unknown as { resultNotRecorded?: unknown }).resultNotRecorded === true
}

beforeEach(() => {
	stateEmit = null
	committed = undefined
	committedVersion = 0
})

const describeQualification = artifact === undefined ? describe.skip : describe

describeQualification("ACT-CLINEMM-HAA-02-05-C1 transport ingress + renderer", () => {
	it("X1: the host-published marker reaches the committed state and the rendered status of the same row", async () => {
		mount()
		await waitFor(() => {
			expect(stateEmit).not.toBeNull()
		})
		await deliver()

		const commands = commandRows()
		expect(commands).toHaveLength(2)
		// Attribution survives ingress: matched row clean, unmatched row annotated.
		expect(commands[0].text).toBe("echo artifact\nOutput:\nARTIFACT-OBSERVED")
		expect(resultNotRecorded(commands[0])).toBe(false)
		expect(commands[1].text).toBe("echo artifact-missing")
		expect(resultNotRecorded(commands[1])).toBe(true)

		// The real renderer states the annotation at the real consumer.
		const rendered = document.body.textContent ?? ""
		expect(rendered).toContain(STATUS_TEXT)
		expect(rendered.match(/No recorded result/g) ?? []).toHaveLength(1)
		expect(rendered).toContain("ARTIFACT-OBSERVED")
		// Copyable command text is unchanged by the annotation: one command block
		// per row (+ the matched row's own observed output block).
		const codeBlocks = screen.getAllByTestId("code-block").map((el) => el.textContent)
		expect(codeBlocks).toHaveLength(3)
		expect(codeBlocks[0]).toBe("```shell\necho artifact\n```")
		expect(codeBlocks[2]).toBe("```shell\necho artifact-missing\n```")
	})

	it("X2: the ordinary matched row keeps its incumbent status and gains no unknown-outcome text", async () => {
		mount()
		await waitFor(() => {
			expect(stateEmit).not.toBeNull()
		})
		await deliver()

		// One "Completed" pill, for the matched row only.
		expect(screen.getAllByText("Completed")).toHaveLength(1)
		const rendered = document.body.textContent ?? ""
		expect(rendered).toContain("ARTIFACT-OBSERVED")
		expect(rendered).toMatch(UNKNOWN_RESULT_MARKER)
	})

	it("X3: an absent optional field is unclassified at the consumer (incumbent presentation, no unknown-outcome claim)", async () => {
		mount()
		await waitFor(() => {
			expect(stateEmit).not.toBeNull()
		})
		await deliver()

		const matched = commandRows()[0]
		expect(Object.hasOwn(matched, "resultNotRecorded")).toBe(false)
		// The matched row renders the incumbent "Completed" status: absence of the
		// field is NOT read as a missing result nor as a known result claim.
		const completed = screen.getAllByText("Completed")
		expect(completed).toHaveLength(1)
		expect(completed[0].textContent).toBe("Completed")
	})

	it("X4: no new action affordance is introduced and existing row content/status are conserved", async () => {
		mount()
		await waitFor(() => {
			expect(stateEmit).not.toBeNull()
		})
		await deliver()

		expect(screen.queryByRole("button", { name: /retry|replay|resume|recover|start new task/i })).toBeNull()
		expect(screen.queryByRole("button", { name: /cancel|stop/i })).toBeNull()
		const rendered = document.body.textContent ?? ""
		// The annotation never leaks into the copyable command text or an output section.
		expect(rendered).not.toContain("Output:\nNo recorded result")
		expect(screen.getAllByTestId("code-block")).toHaveLength(3)
	})
})
