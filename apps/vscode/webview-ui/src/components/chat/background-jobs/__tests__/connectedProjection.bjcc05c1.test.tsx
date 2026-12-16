/**
 * ACT-CLINEMM-BJCC-05-C1 — Q1_CONNECTED_PROJECTION, WEBVIEW-SIDE CONSUMER.
 *
 * Second half of the split witness (Form B). It does NOT build a host snapshot
 * and it does NOT mock `useExtensionState`. It reads the artifact the REAL host
 * producer wrote
 * (`apps/vscode/src/sdk/__tests__/connected-projection-host-producer.bjcc05c1.test.ts`
 * → `tmp/bjcc05c1-connected-projection/artifact.json`), refuses an artifact
 * produced under a different source identity, and feeds each snapshot's exact
 * wire bytes (`stateJson`) into the REAL reception path:
 *
 *   `StateServiceClient.subscribeToState` (transport replaced by this harness —
 *   the "external transport infrastructure" the ACT permits substituting)
 *     → `JSON.parse(response.stateJson)`      (ExtensionStateContext.tsx:626)
 *     → the real snapshot reducer + `ExtensionStateContext.Provider`
 *     → the real `useExtensionState()` hook
 *     → the real `BackgroundJobPanel` + the real `QueuedPrompts`.
 *
 * No receiving fixture recreates a field the host did not publish: every value
 * asserted below comes from the parsed `stateJson` or the rendered REAL
 * component.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import path from "node:path"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ExtensionStateContextProvider, useExtensionState } from "@/context/ExtensionStateContext"
import { QueuedPrompts } from "../../chat-view/components/layout/QueuedPrompts"
import { BackgroundJobPanel } from "../BackgroundJobPanel"

const REPO_ROOT = path.resolve(__dirname, "../../../../../../../..")
const ARTIFACT_PATH = path.join(REPO_ROOT, "tmp", "bjcc05c1-connected-projection", "artifact.json")

interface ArtifactSnapshot {
	label: string
	stateJson: string
	sha256: string
}

interface Artifact {
	source: { head: string; tree: string; worktree: string }
	sessions: { active: string; foreign: string; replacement: string }
	wakeJobIds: string[]
	snapshots: ArtifactSnapshot[]
}

const artifact = JSON.parse(readFileSync(ARTIFACT_PATH, "utf8")) as Artifact
const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

/** Wire payloads, parsed exactly as the reception path parses them. */
const published = new Map<string, Record<string, any>>(
	artifact.snapshots.map((snapshot) => [snapshot.label, JSON.parse(snapshot.stateJson)]),
)

// ---------------------------------------------------------------------------
// Transport substitution: the single seam this harness owns.
// ---------------------------------------------------------------------------
let stateEmit: ((response: { stateJson?: string }) => void) | null = null

vi.mock("@/services/grpc-client", async (importOriginal) => {
	const actual = await importOriginal<Record<string, unknown>>()
	// ONLY the state transport is replaced. Every other service client stays the
	// module's own export, so no unrelated subscription is invented here.
	const stateClient: Record<string, unknown> = new Proxy(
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
				// Every other StateServiceClient call the provider makes at mount is
				// a one-shot RPC. It is answered with an empty successful result so
				// the unrelated subscription/RPC surface cannot fail the mount; no
				// state field asserted below comes from here.
				return () => Promise.resolve({ profiles: [] })
			},
		},
	)
	return { ...actual, StateServiceClient: stateClient }
})

/** Deliver ONE published snapshot through the real reception path. */
function deliver(label: string): void {
	const snapshot = artifact.snapshots.find((entry) => entry.label === label)
	if (snapshot === undefined) {
		throw new Error(`artifact has no snapshot "${label}"`)
	}
	if (stateEmit === null) {
		throw new Error("the real receiver has not subscribed yet")
	}
	act(() => {
		stateEmit?.({ stateJson: snapshot.stateJson })
	})
}

/** Drives BOTH surfaces from the REAL hook — no value is substituted. */
function Probe(): React.ReactElement {
	const state = useExtensionState()
	return (
		<>
			<BackgroundJobPanel messages={state.clineMessages} />
			<QueuedPrompts items={state.queuedPrompts} />
			<output data-testid="published-queue-ids">
				{JSON.stringify((state.queuedPrompts ?? []).map((entry) => entry.id))}
			</output>
			<output data-testid="published-active-session">{state.backgroundCommandActiveSessionId ?? ""}</output>
		</>
	)
}

function mount(): void {
	render(
		<ExtensionStateContextProvider>
			<Probe />
		</ExtensionStateContextProvider>,
	)
}

function expandPanel(): void {
	const toggle = screen.queryByTestId("background-job-panel-toggle")
	// IDEMPOTENT: only open the disclosure, never toggle it shut — the panel's
	// expanded state is presentation state and must not change between reads.
	if (toggle?.getAttribute("aria-expanded") === "false") {
		fireEvent.click(toggle)
	}
	// The panel legitimately caps its visible rows (MAX_VISIBLE_ROWS) and offers
	// its own "Show N more" control. Reveal the rest through that real control —
	// every identity published in scope must be presentable.
	const showMore = screen.queryByText(/^Show \d+ more$/)
	if (showMore) {
		fireEvent.click(showMore)
	}
}

function renderedJobIds(): string[] {
	expandPanel()
	return screen.queryAllByTestId("background-job-id").map((node) => node.textContent ?? "")
}

function rowFor(jobId: string): HTMLElement | undefined {
	expandPanel()
	return screen.queryAllByTestId("background-job-row-toggle").find((candidate) => candidate.textContent?.includes(jobId))
}

beforeEach(() => {
	stateEmit = null
})

describe("ACT-CLINEMM-BJCC-05-C1 Q1 — connected projection over the real reception path", () => {
	it("binds the artifact to the tested source identity and to its recorded bytes", () => {
		const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" }).trim()
		const tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: REPO_ROOT, encoding: "utf8" }).trim()
		expect(artifact.source.head).toBe(head)
		expect(artifact.source.tree).toBe(tree)
		expect(artifact.snapshots).toHaveLength(4)
		for (const snapshot of artifact.snapshots) {
			expect(sha256(snapshot.stateJson)).toBe(snapshot.sha256)
		}
	})

	it("EXACT_JOB_IDENTITY_CONSERVATION + FOREIGN_ROW_EXCLUSION: every in-scope identity renders once, verbatim", () => {
		const initial = published.get("initial") as Record<string, any>
		mount()
		deliver("initial")
		expect(screen.getByTestId("published-active-session").textContent).toBe(artifact.sessions.active)

		const publishedStates = Object.keys(initial.backgroundCommandJobStates)
		const foreignId = Object.entries(initial.backgroundCommandJobOwnerSessionIds).find(
			([, owner]) => owner === artifact.sessions.foreign,
		)?.[0]
		expect(foreignId).toBeDefined()
		const expected = publishedStates.filter((jobId) => jobId !== foreignId).sort()

		const ids = renderedJobIds()
		expect(ids.slice().sort()).toEqual(expected)
		// No identity is duplicated and none is invented.
		expect(new Set(ids).size).toBe(ids.length)
		// The identity the host recorded as FOREIGN never renders.
		expect(ids).not.toContain(foreignId)
	})

	it("OWNER_METADATA_CONSERVATION + UNKNOWN_OWNER_TRUTHFUL_PRESENTATION", () => {
		const initial = published.get("initial") as Record<string, any>
		mount()
		deliver("initial")

		for (const jobId of ["cmd_active_a", "cmd_active_b"]) {
			expect(initial.backgroundCommandJobOwnerSessionIds[jobId]).toBe(artifact.sessions.active)
			expect(rowFor(jobId)?.querySelector('[data-testid="background-job-provenance"]')?.textContent).toBe(
				"Launched by this session (live)",
			)
		}
		// A terminal row is presented as task-correlated evidence, not ownership.
		expect(rowFor("cmd_exited")?.querySelector('[data-testid="background-job-provenance"]')?.textContent).toBe(
			"Terminal result correlated to this task",
		)
		// The UNKNOWN-owner row is presented, is NOT claimed as owned, and is
		// NOT relabelled as a terminal result.
		expect(initial.backgroundCommandJobOwnerSessionIds.cmd_unknown).toBeUndefined()
		expect(renderedJobIds()).toContain("cmd_unknown")
		expect(rowFor("cmd_unknown")?.querySelector('[data-testid="background-job-provenance"]')?.textContent).toBe(
			"Ownership not published by the host",
		)
		expect(rowFor("cmd_unknown")?.querySelector('[data-testid="background-job-state"]')?.textContent).toBe("Running")
	})

	it("QUEUE_METADATA_CONSERVATION + RUNTIME_OWNED_QUEUE_CONTROL_EXCLUSION", () => {
		const initial = published.get("initial") as Record<string, any>
		mount()
		deliver("initial")

		const publishedQueueIds = (initial.queuedPrompts as Array<{ id: string }>).map((entry) => entry.id)
		expect(publishedQueueIds).toHaveLength(11)
		expect(JSON.parse(screen.getByTestId("published-queue-ids").textContent ?? "[]")).toEqual(publishedQueueIds)

		// Nine terminal wakes + one runtime continuation are presented ONCE as a
		// grouped, host-owned summary; the operator entry stays individual.
		const grouped = screen.getByTestId("queued-prompts-runtime-owned")
		expect(grouped.textContent).toContain("9 background results pending delivery")
		expect(grouped.textContent).toContain("1 runtime continuation entry")
		expect(grouped.textContent).toContain("Host-owned")
		// No control that could suppress a host-owned obligation is offered.
		expect(grouped.querySelectorAll("button")).toHaveLength(0)
		// Exactly ONE cancel affordance: the ordinary operator prompt.
		expect(screen.getAllByLabelText("Cancel queued message")).toHaveLength(1)
	})

	it("QUEUE_DRAIN_RECONCILIATION: the drained wakes disappear from the presentation too", () => {
		const drained = published.get("queue_drainage") as Record<string, any>
		mount()
		deliver("initial")
		expect(screen.getByTestId("queued-prompts-runtime-owned")).toBeTruthy()

		deliver("queue_drainage")

		const remaining = (drained.queuedPrompts as Array<{ id: string }>).map((entry) => entry.id)
		expect(remaining).toHaveLength(2)
		expect(JSON.parse(screen.getByTestId("published-queue-ids").textContent ?? "[]")).toEqual(remaining)
		// The runtime-owned group is gone; the operator entry and the runtime
		// continuation remain (the continuation is still host-owned, and the
		// operator entry keeps its single control).
		const grouped = screen.getByTestId("queued-prompts-runtime-owned")
		expect(grouped.textContent).not.toContain("background results pending delivery")
		expect(grouped.textContent).not.toContain("background result pending delivery")
		expect(grouped.textContent).toContain("1 runtime continuation entry")
		expect(screen.getAllByLabelText("Cancel queued message")).toHaveLength(1)
	})

	it("TERMINAL_STATE_UPDATE: the running rows follow the host's published transition", () => {
		mount()
		deliver("initial")
		expect(rowFor("cmd_active_a")?.querySelector('[data-testid="background-job-state"]')?.textContent).toBe("Running")

		deliver("running_to_terminal")

		expandPanel()
		expect(rowFor("cmd_active_a")?.querySelector('[data-testid="background-job-state"]')?.textContent).not.toBe("Running")
		expect(rowFor("cmd_active_b")?.querySelector('[data-testid="background-job-state"]')?.textContent).toBe("Cancelled")
	})

	it("SESSION_REPLACEMENT_NO_STALE_ROWS: a replacement snapshot leaves no previous-session row", () => {
		const replacement = published.get("session_replacement") as Record<string, any>
		mount()
		deliver("initial")
		expect(renderedJobIds()).toContain("cmd_active_a")

		deliver("session_replacement")

		expect(screen.getByTestId("published-active-session").textContent).toBe(artifact.sessions.replacement)
		expect(Object.keys(replacement.backgroundCommandJobStates)).toEqual(["cmd_replacement"])
		const ids = renderedJobIds()
		expect(ids).toEqual(["cmd_replacement"])
		// No stale row from the previous session survives the replacement.
		expect(document.body.textContent).not.toContain("cmd_active_a")
		expect(document.body.textContent).not.toContain("cmd_foreign")
	})
})
