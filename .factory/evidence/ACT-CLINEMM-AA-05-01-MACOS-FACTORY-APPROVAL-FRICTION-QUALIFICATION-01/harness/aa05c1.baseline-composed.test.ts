/**
 * ACT-CLINEMM-AA-05-01-MACOS-FACTORY-APPROVAL-FRICTION-QUALIFICATION-01 — W1 baseline.
 *
 * Measures the REAL composed approval/admission lifecycle for a BOUNDED subset
 * of the frozen AA-05 command-route roster (roster/aa05c1.command-roster.json):
 *   real host authorization closure -> SdkInteractionCoordinator ->
 *   runtime admission revalidation -> safely intercepted counted executor.
 *
 * No shell is spawned; the executor is the counted interceptor.
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import {
	buildShellRuntime,
	collectToolResultParts,
	composeAndObserve,
	createDisposableRepo,
	type DisposableRepo,
	LIVE_ALL,
	parserHelper,
	phaseProbe,
	runManual,
	waitForPendingOwner,
} from "./fixtures/aa02c3c1.composed-lifecycle-seam"
import { buildHostSeam } from "./fixtures/aa01-c3-c3-c2-host-response-seam"

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/services/telemetry", () => ({ telemetryService: { captureGrpcResponseSize: () => {} } }))
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({ apiBaseUrl: "https://api.cline.bot", appBaseUrl: "https://app.cline.bot", environment: "test" }),
	},
	ClineEndpoint: {
		initialize: vi.fn(),
		get instance() {
			return undefined
		},
		config: () => ({ isSelfHosted: () => false }),
		isSelfHosted: () => false,
	},
}))
vi.mock("../../services/banner/BannerService", () => ({
	BannerService: {
		get: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		initialize: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		reset: vi.fn(),
	},
}))

const ROSTER_PATH = join(
	process.cwd(),
	"../../.factory/evidence/ACT-CLINEMM-AA-05-01-MACOS-FACTORY-APPROVAL-FRICTION-QUALIFICATION-01/roster/aa05c1.command-roster.json",
)

interface RosterRow {
	id: string
	family: string
	commands: string[]
}

/** Disposable fixture mirroring the incident path structure (inert, non-sensitive). */
const FILES: Record<string, string> = {
	"package.json": '{ "name": "aa05c1-inert-fixture", "private": true }\n',
	"README.md": "# aa05c1 inert fixture\n",
	"src/alpha.ts": "export const alpha = 1\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/SHA256SUMS": "deadbeef  subjects.json\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/subjects.json": "{}\n",
	".factory/evidence/ACT-CLINEMM-DHP-01/raw/inventory-hashes.txt": "deadbeef  capabilities.json\n",
	".factory/acts/ACT-CLINEMM-DHP-02.md": "# DHP-02\n",
	".factory/acts/ACT-CLINEMM-HAR-01.md": "# HAR-01\n",
}

/**
 * FULL frozen-roster split by the governing evaluator-seam decision
 * (baseline/aa05c1.baseline-current.json of the same frozen roster):
 *   allow = 22, ask = 8. Every roster row is observed at the composed seam.
 */
const ALLOW_ROWS = [
	"AA05-WA-01",
	"AA05-WA-02",
	"AA05-WA-03",
	"AA05-WA-04",
	"AA05-WB-01",
	"AA05-WB-02",
	"AA05-WB-03",
	"AA05-WB-04",
	"AA05-WB-06",
	"AA05-WB-07",
	"AA05-WB-11",
	"AA05-WC-01",
	"AA05-WC-02",
	"AA05-WC-05",
	"AA05-WE-01",
	"AA05-WE-02",
	"AA05-WE-03",
	"AA05-WN-01",
	"AA05-WN-02",
	"AA05-WN-03",
	"AA05-WN-04",
	"AA05-WN-06",
]
const ASK_ROWS = ["AA05-WB-05", "AA05-WB-08", "AA05-WB-09", "AA05-WB-10", "AA05-WC-03", "AA05-WC-04", "AA05-WN-05", "AA05-WN-07"]
if (ALLOW_ROWS.length + ASK_ROWS.length !== 30) throw new Error("roster split does not cover the frozen denominator")

const roster = JSON.parse(readFileSync(ROSTER_PATH, "utf8")) as { rows: RosterRow[] }
const rowById = new Map(roster.rows.map((r) => [r.id, r]))
if (roster.rows.length !== 30) throw new Error(`frozen roster row count changed: ${roster.rows.length}`)

let repo: DisposableRepo
let repoRoot: string

beforeAll(() => {
	repo = createDisposableRepo()
	repoRoot = repo.repoRoot
	for (const [rel, content] of Object.entries(FILES)) {
		const p = join(repoRoot, rel)
		mkdirSync(dirname(p), { recursive: true })
		writeFileSync(p, content, "utf8")
	}
})

afterAll(() => repo.dispose())

const transcribe = (row: RosterRow): string[] => row.commands.map((c) => c.split("<ROOT>").join(repoRoot))
const SEATBELT = { sandboxMode: "seatbelt-experimental" as const }

describe("ACT-CLINEMM-AA-05-01 W1 — already-authorized routine rows complete with zero redundant interaction", () => {
	for (const id of ALLOW_ROWS) {
		it(`${id}: allow decision, 1 admission, 1 correlated terminal, containment obligation present, 0 approval publications`, async () => {
			const row = rowById.get(id)
			if (!row) throw new Error(`roster row missing: ${id}`)
			const toolCallId = `tc_aa05_${id.replace(/-/g, "_").toLowerCase()}`
			const { observed, status } = await composeAndObserve(
				`task-aa05-${id.toLowerCase()}`,
				toolCallId,
				{ commands: transcribe(row) },
				LIVE_ALL,
				undefined,
				SEATBELT,
			)
			const admission = observed.admissions[0]
			const ctx = admission?.context as unknown as { mandatorySeatbeltExecution?: unknown; commandExecutionPlan?: unknown }
			expect(status).toBe("completed")
			expect(observed.decision).toMatchObject({ toolCallId, approved: true, kind: "allow" })
			// A N-member batch admits exactly once per member (no duplicate, no missing) and
			// yields exactly ONE correlated terminal tool result for the single toolCallId.
			expect(observed.admissions).toHaveLength(row.commands.length)
			expect(observed.terminalParts).toHaveLength(1)
			expect(observed.terminalParts[0].toolCallId).toBe(toolCallId)
			expect(observed.terminalParts[0].isError).toBeFalsy()
			expect(Boolean(ctx?.mandatorySeatbeltExecution)).toBe(true)
			expect(observed.publishedHits).toBe(0)
			expect(observed.awaitingApprovalDistinct).toBe(0)
			console.log(
				`AA05_ROW|${id}|${row.family}|allow|admissions=${observed.admissions.length}|executorInvocations=${observed.admissions.length}|terminals=${observed.terminalParts.length}|isError=${String(observed.terminalParts[0].isError)}|seatbelt=${String(Boolean(ctx?.mandatorySeatbeltExecution))}|published=${observed.publishedHits}|phaseWrites=${observed.awaitingApprovalCommits}|distinctWaits=${observed.awaitingApprovalDistinct}|source=${String((observed.decision as { source?: string }).source)}`,
			)
		})
	}
})

describe("ACT-CLINEMM-AA-05-01 W1 — genuine ASK rows publish one card, commit one distinct wait, admit nothing on NO", () => {
	for (const id of ASK_ROWS) {
		it(`${id}: genuine ASK retained with one publication, one distinct committed wait and zero admissions`, async () => {
			const row = rowById.get(id)
			if (!row) throw new Error(`roster row missing: ${id}`)
			const toolCallId = `tc_aa05_${id.replace(/-/g, "_").toLowerCase()}`
			const outcome = await runManual(
				`task-aa05-ask-${id.toLowerCase()}`,
				toolCallId,
				{ commands: transcribe(row) },
				"noButtonClicked",
				{ sandboxMode: "seatbelt-experimental", liveAll: true },
			)
			expect(outcome.pendingOpened).toBe(true)
			expect(outcome.decisionKind).toBe("ask")
			expect(outcome.admissionsBeforeAuthorization).toBe(0)
			expect(outcome.admissionsAfterAuthorization).toBe(0)
			expect(outcome.beforeAuthorization.publishedHits).toBe(1)
			expect(outcome.beforeAuthorization.awaitingApprovalDistinct).toBe(1)
			expect(outcome.terminalParts).toHaveLength(1)
			expect(outcome.terminalParts[0].toolCallId).toBe(toolCallId)
			expect(outcome.terminalParts[0].isError).toBe(true)
			console.log(
				`AA05_ROW|${id}|${row.family}|ask|admissions=${outcome.admissionsAfterAuthorization}|published=${outcome.beforeAuthorization.publishedHits}|phaseWrites=${outcome.beforeAuthorization.awaitingApprovalCommits}|distinctWaits=${outcome.beforeAuthorization.awaitingApprovalDistinct}|terminals=${outcome.terminalParts.length}|isError=${String(outcome.terminalParts[0].isError)}|source=${String(outcome.decisionSource)}`,
			)
			expect(outcome.pendingOwnerAtEnd).toBeUndefined()
		})
	}
})
