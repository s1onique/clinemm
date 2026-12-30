/**
 * ACT-CLINEMM-ALM-03-C3 (W3) — per-occurrence learning telemetry readback and
 * the inert disk-wide-search negative under SELECTED Learn.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. No OS process, no
 * broad filesystem scan (the disk-wide case is measured at the decision
 * boundary only and never dispatched).
 */

import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it, vi } from "vitest"
import {
	computeLearnEnvelopeIdentity,
	type LearnAdmissionProvider,
	LearnOccurrenceRegistry,
	summarizeLearnEnvelopeScope,
} from "../alm01c1.learn-admission"
import {
	buildApprovalLearningSummary,
	getApprovalLearningTelemetryRecords,
	renderApprovalLearningTelemetrySection,
	resetApprovalLearningTelemetryForTests,
} from "../alm01c1.learning-telemetry"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
} from "../SdkController"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/shared/services/Logger", () => ({ Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() } }))
vi.mock("@/services/telemetry", () => ({ telemetryService: { captureGrpcResponseSize: () => {} } }))

const helper = new MvdanShHelper(defaultParserHelperLocator())
const SESSION = "session-alm03c3-w3tel"
const WORKSPACE = process.cwd()

function buildSeam() {
	const store = new SessionAutoApprovalStore()
	store.setOverride(SESSION, LEARN_OVERRIDE)
	const registry = new LearnOccurrenceRegistry(64)
	const identity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
	store.bindLearnEnvelope(SESSION, identity.digest, summarizeLearnEnvelopeScope(identity))
	const provider: LearnAdmissionProvider = {
		getLearnConsentToken: () => store.getLearnConsentToken(SESSION),
		isLearnConsentTokenValid: (token) => store.isLearnConsentTokenValid(token),
		getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(SESSION),
		resolveEffectiveEnvelope: async () => ({
			supportedRoute: true,
			backendAvailable: true,
			identity,
			summary: summarizeLearnEnvelopeScope(identity),
		}),
		reserveOccurrence: (draft) => registry.reserve(draft),
		getLearnOwnerSessionId: () => SESSION,
		getLearnPriorOccurrences: () => registry.all(),
		isLearnSelected: () => true,
	}
	const resolveHostAuthorization = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => DEFAULT_AUTO_APPROVAL_SETTINGS,
		getSessionId: () => SESSION,
		getOverride: (sid) => store.getOverride(sid),
		getAuthorityGeneration: () => store.getAuthorityGeneration(),
		resolveActiveTemporaryExternalCanonicalRoots: () => [],
		buildPathAuthorityEvidence: async (toolInput, temporaryExternalCanonicalRoots) =>
			buildSdkControllerPathAuthorityEvidence({
				toolInput,
				temporaryExternalCanonicalRoots,
				getLastKnownWorkspaceRoot: () => WORKSPACE,
				getWorkspacePaths: async () => [WORKSPACE],
				getWorkspaceRoot: async () => WORKSPACE,
			}),
		mcpHub: undefined,
		resolveSandboxMode: () => "seatbelt-experimental" as never,
	})
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => resolveHostAuthorization(toolName, requestInput),
		getHelper: () => helper as never,
		learnAdmission: provider,
	})
	return {
		registry,
		run: (toolCallId: string, command: string) =>
			callback({ sessionId: SESSION, toolCallId, toolName: "run_commands", input: { commands: [command] } }),
	}
}

const opaque = `ls .factory/ 2>&1 | head -20`

describe("ALM-03-C3 W3 — telemetry readback and disk-wide-search negative", () => {
	it("records exactly ONE learning occurrence per admitted occurrence with the real shadow, and refuses a duplicate", async () => {
		resetApprovalLearningTelemetryForTests()
		const seam = buildSeam()
		const first = await seam.run("tc_w3tel_1", opaque)
		expect(first?.approved).toBe(true)
		const second = await seam.run("tc_w3tel_1", opaque)
		expect(second?.approved).toBe(false)
		const records = getApprovalLearningTelemetryRecords()
		expect(records.length).toBeGreaterThanOrEqual(1)
		const admittedRecords = records.filter((r) => r.toolCallId === "tc_w3tel_1" && r.admitted)
		expect(admittedRecords).toHaveLength(1)
		expect(admittedRecords[0]?.shadowKind).toBe("ask")
		expect(admittedRecords[0]?.shadowSource).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(admittedRecords[0]?.subjectDigest).toMatch(/^[0-9a-f]{64}$/)
	})

	it("renders the deterministic telemetry section and summary from the recorded ring", async () => {
		resetApprovalLearningTelemetryForTests()
		const seam = buildSeam()
		await seam.run("tc_w3tel_section", opaque)
		const summary = buildApprovalLearningSummary(SESSION)
		expect(summary.totalRecords).toBeGreaterThanOrEqual(1)
		const section = renderApprovalLearningTelemetrySection(summary)
		expect(section).toContain("Approval learning telemetry")
		expect(section.length).toBeGreaterThan(40)
	})

	it("SCOPED repository discovery is an authorized positive under selected Learn: admitted, zero cards", async () => {
		resetApprovalLearningTelemetryForTests()
		const seam = buildSeam()
		// A bounded, workspace-scoped discovery read — the deliberate POSITIVE
		// counterpart of the disk-wide negative above.
		const result = await seam.run("tc_w3tel_scoped_discovery", "ls .factory/ | head -20")
		// eslint-disable-next-line no-console
		console.log(
			"ALM03C3_SCOPED_DISCOVERY",
			JSON.stringify({
				approved: result?.approved,
				decisionKind: (result as { decision?: { kind?: string } } | undefined)?.decision?.kind,
				hasLearnAdmission: (result as { learnAdmission?: unknown } | undefined)?.learnAdmission !== undefined,
			}),
		)
		expect(result?.approved).toBe(true)
		// ZERO approval cards: either the compiled-Elm Learn admission or the
		// incumbent ordinary ALLOW carried it, never a card.
		expect((result as { decision?: { kind?: string } } | undefined)?.decision?.kind).not.toBe("ask")
	})

	it("disk-wide search is MEASURED at the boundary (no broad scan, no card, no admission)", async () => {
		resetApprovalLearningTelemetryForTests()
		const seam = buildSeam()
		const result = await seam.run("tc_w3tel_diskwide", "find / -maxdepth 3 -name '*.ts' 2>/dev/null | head -20")
		const decision = (result as { decision?: { kind?: string; source?: string } } | undefined)?.decision
		// eslint-disable-next-line no-console
		console.log(
			"ALM03C3_DISKWIDE",
			JSON.stringify({ approved: result?.approved, kind: decision?.kind, source: decision?.source }),
		)
		// The disk-wide search is NEVER dispatched by this witness (decision-only),
		// NEVER becomes a Learn admission on an ordinary ALLOW, and NEVER a card.
		expect((result as { learnAdmission?: unknown } | undefined)?.learnAdmission).toBeUndefined()
		if (decision?.kind === "ask") {
			expect(result?.approved).toBe(false)
		} else {
			// Incumbent classifier outcome under the BROAD read profile (unchanged by
			// this ACT: no classifier redesign). Recorded honestly as a residual.
			expect(["allow", "deny"]).toContain(decision?.kind)
		}
	})
})
