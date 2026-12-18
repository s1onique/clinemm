/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C1 (W1) — P15 committed approval projection and
 * P13 owned-pending conservation: WEBVIEW CONSUMER half (Form B split witness).
 *
 * This half reads ONLY the real wire artifact the host producer wrote
 * (`apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c1.committed-projection.host.test.ts`
 * -> `tmp/aa01c3c3c1-committed-projection/artifact.json`), refuses an artifact
 * produced under different source bytes, and feeds each snapshot's exact wire
 * bytes (`stateJson`) into the REAL reception path:
 *
 *   StateServiceClient.subscribeToState (transport replaced by this harness —
 *     the external VS Code transport the ACT permits substituting)
 *     -> JSON.parse(response.stateJson)      (ExtensionStateContext.tsx:626)
 *     -> the real snapshot reducer + ExtensionStateContext.Provider
 *     -> the real useExtensionState() hook (committed React state)
 *     -> the real getButtonConfigFromState() selector (actionability)
 *
 * No receiving fixture recreates a field the host did not publish: every value
 * asserted below comes from the parsed `stateJson` or the rendered REAL
 * receiver. The observations of executor admission live in the host producer
 * half (this half has no executor).
 */
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import {
	type ProjectionArtifact,
	sha256Hex,
	validateProjectionArtifact,
} from "@shared/aa01-c3c3c2-projection-artifact"
import type { ExtensionState } from "@shared/ExtensionMessage"
import { act, render, waitFor } from "@testing-library/react"
import { useEffect } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ExtensionStateContextProvider, useExtensionState } from "@/context/ExtensionStateContext"
import { getButtonConfigFromState } from "../shared/buttonConfig"

const REPO_ROOT = path.resolve(__dirname, "../../../../../../../..")
const ARTIFACT_PATH = process.env.AA01_PROJECTION_ARTIFACT_PATH
const RUN_ID = process.env.AA01_PROJECTION_RUN_ID

function currentGitIdentity() {
	const exec = (args: string[]): string => execFileSync("git", args, { cwd: REPO_ROOT, encoding: "utf8" }).trim()
	const porcelain = exec(["status", "--porcelain", "--untracked-files=no"])
	return {
		head: exec(["rev-parse", "HEAD"]),
		tree: exec(["rev-parse", "HEAD^{tree}"]),
		trackedClean: porcelain.length === 0,
	}
}

// F02: the consumer reads ONLY the exact artifact path/run identity the paired
// qualification runner passes through the environment — never a fixed
// gitignored path at module load. When the route is not selected (ordinary
// default suite) the qualification cases are VISIBLY skipped; the paired
// qualification route sets both env vars and requires the cases to run. A
// missing/invalid/altered artifact throws here (fail-closed) instead of
// silently skipping or substituting a static fixture.
const qualificationArtifact: ProjectionArtifact | undefined =
	ARTIFACT_PATH && RUN_ID
		? validateProjectionArtifact(JSON.parse(readFileSync(ARTIFACT_PATH, "utf8")), {
				runId: RUN_ID,
				source: currentGitIdentity(),
			})
		: undefined

// ---------------------------------------------------------------------------
// Transport substitution: the single seam this harness owns.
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
							handlers: {
								onResponse: (response: { stateJson?: string }) => void
								onError?: (error: unknown) => void
								onComplete?: () => void
							},
						): (() => void) => {
							stateEmit = (response) => handlers.onResponse(response)
							return () => {
								stateEmit = null
							}
						}
					}
					if (typeof prop === "string" && prop.startsWith("subscribe")) {
						return () => () => {}
					}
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
	}
})

// ---------------------------------------------------------------------------
// The REAL receiver + a real consumer of the committed context.
// ---------------------------------------------------------------------------

let committed: ExtensionState | undefined
let committedVersion = 0

// F01: the committed state is observed from a test-only post-commit effect
// (never by writing during render and never from inside a functional state
// updater). Each render commit bumps `committedVersion` AFTER React commits.
function CommittedView(): null {
	const state = useExtensionState()
	useEffect(() => {
		committed = state
		committedVersion += 1
	}, [state])
	return null
}

function mount(): void {
	render(
		<ExtensionStateContextProvider>
			<CommittedView />
		</ExtensionStateContextProvider>,
	)
}

function requireArtifact(): ProjectionArtifact {
	if (qualificationArtifact === undefined) {
		throw new Error(
			"qualification artifact not provided (set AA01_PROJECTION_ARTIFACT_PATH and AA01_PROJECTION_RUN_ID via the paired runner)",
		)
	}
	return qualificationArtifact
}

/** Deliver ONE host-produced wire frame through the real reception path and
 * await the post-commit observation through the incumbent React harness. */
async function deliver(label: string): Promise<void> {
	const frame = requireArtifact().frames.find((entry) => entry.label === label)
	if (frame === undefined) {
		throw new Error(`artifact has no frame "${label}"`)
	}
	if (stateEmit === null) {
		throw new Error("the real receiver has not subscribed yet")
	}
	const before = committedVersion
	await act(async () => {
		stateEmit?.({ stateJson: frame.stateJson })
	})
	await waitFor(() => {
		expect(committedVersion).toBeGreaterThan(before)
	})
}

function committedActionability(): { primaryAction?: string; secondaryAction?: string } {
	const view = committed
	if (view === undefined) throw new Error("no committed view")
	const config = getButtonConfigFromState(view.clineMessages ?? [], view.turnState)
	return { primaryAction: config.primaryAction, secondaryAction: config.secondaryAction }
}

beforeEach(() => {
	stateEmit = null
	committed = undefined
	committedVersion = 0
})

const describeQualification = qualificationArtifact === undefined ? describe.skip : describe

describeQualification("ACT-CLINEMM-VTK-AA-01-C3-C3-C2 committed projection — webview consumer", () => {
	it("binds the artifact to the frozen source and its recorded wire bytes", () => {
		const artifact = requireArtifact()
		expect(artifact.source.trackedClean).toBe(true)
		expect(artifact.source.head).toBe(currentGitIdentity().head)
		expect(artifact.source.tree).toBe(currentGitIdentity().tree)
		expect(artifact.frames).toHaveLength(6)
		for (const frame of artifact.frames) {
			expect(sha256Hex(frame.stateJson)).toBe(frame.sha256)
		}
		// monotonic publication identity across the produced frames
		const versions = artifact.frames.map((f) => f.stateVersion ?? 0)
		for (let i = 1; i < versions.length; i++) {
			expect(versions[i]!).toBeGreaterThan(versions[i - 1]!)
		}
	})

	it("Q15-1: occurrence A's host-produced approval is committed to the real view as A's actionable approval", async () => {
		const occurrenceA = requireArtifact().identities.occurrenceA
		mount()
		await deliver("Q15-1_A_pending")

		const view = committed
		expect(view).toBeDefined()
		expect(view?.turnState?.phase).toBe("awaiting_approval")
		expect(view?.turnState?.anchorTs).toBe(occurrenceA.messageTs)

		const ask = (view?.clineMessages ?? []).find((m) => m.ts === occurrenceA.messageTs)
		expect(ask).toMatchObject({ type: "ask", ask: "command", text: occurrenceA.command })

		// actionability through the REAL production selector
		const buttons = committedActionability()
		expect(buttons.primaryAction).toBe("approve")
		expect(buttons.secondaryAction).toBe("reject")
	})

	it("Q15-2: matching NO settlement commits, and a delayed/stale A publication cannot resurrect actionable approval", async () => {
		const occurrenceA = requireArtifact().identities.occurrenceA
		mount()
		await deliver("Q15-1_A_pending")
		await deliver("Q15-2_A_settled")

		const settled = committed
		expect(settled?.turnState?.phase).toBe("streaming")
		expect(committedActionability().primaryAction).not.toBe("approve")
		const settledVersion = settled?.stateVersion ?? 0

		// The delayed/stale A publication (older stateVersion) arrives AFTER the
		// committed view observed settlement.
		await deliver("Q15-1_A_pending")

		const afterStale = committed
		expect(afterStale?.turnState?.phase).toBe("streaming")
		expect(afterStale?.stateVersion).toBe(settledVersion)
		expect(afterStale?.turnState?.anchorTs).not.toBe(occurrenceA.messageTs)
		// A historical non-actionable card is acceptable; an actionable approval is not.
		expect(committedActionability().primaryAction).not.toBe("approve")
	})

	it("Q15-3 + Q13-1: occurrence B's pending stays owned/actionable through unrelated and stale events, then settles", async () => {
		const occurrenceB = requireArtifact().identities.occurrenceB
		mount()
		await deliver("Q15-1_A_pending")
		await deliver("Q15-2_A_settled")
		await deliver("Q15-3_B_pending")

		// B is committed as its own actionable pending
		expect(committed?.turnState?.phase).toBe("awaiting_approval")
		expect(committed?.turnState?.anchorTs).toBe(occurrenceB.messageTs)
		const askB = (committed?.clineMessages ?? []).find((m) => m.ts === occurrenceB.messageTs)
		expect(askB).toMatchObject({ type: "ask", ask: "command", text: occurrenceB.command })
		expect(committedActionability().primaryAction).toBe("approve")

		// unrelated publication while B awaits its response
		await deliver("Q13-1_B_pending_after_unrelated_publication")
		expect(committed?.turnState?.phase).toBe("awaiting_approval")
		expect(committed?.turnState?.anchorTs).toBe(occurrenceB.messageTs)
		expect(committedActionability().primaryAction).toBe("approve")

		// unrelated response (typed message) routed through the real ingress
		await deliver("Q13-1_B_pending_after_unrelated_response")
		expect(committed?.turnState?.phase).toBe("awaiting_approval")
		expect(committed?.turnState?.anchorTs).toBe(occurrenceB.messageTs)
		expect(committedActionability().primaryAction).toBe("approve")

		// a STALE A publication replayed while B is pending cannot replace B
		await deliver("Q15-1_A_pending")
		expect(committed?.turnState?.phase).toBe("awaiting_approval")
		expect(committed?.turnState?.anchorTs).toBe(occurrenceB.messageTs)
		expect(committedActionability().primaryAction).toBe("approve")

		// B's own matching settlement commits
		await deliver("Q15-3_B_settled")
		expect(committed?.turnState?.phase).toBe("streaming")
		expect(committedActionability().primaryAction).not.toBe("approve")
	})
})

