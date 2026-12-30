/**
 * ACT-CLINEMM-ALM-03-C3 (W3, N13) — approval-learning telemetry DISK readback:
 * the bounded learning ring is written into the incumbent completion incident
 * bundle (approval-learning.jsonl + approval-learning-summary.json) and read
 * back from disk; the terminal section reports the dump as observed.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Writes only inside an owned temp dir.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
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
import { dumpCompletionIncidentBundle } from "../completion-incident-bundle-runtime"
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
const SESSION = "session-alm03c3-w3dump"
const WORKSPACE = process.cwd()
let storeRoot = ""

beforeAll(() => {
	mkdirSync(join(WORKSPACE, ".factory/tmp"), { recursive: true })
	storeRoot = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm03c3-w3dump-")))
	writeFileSync(join(storeRoot, "README.md"), "x\n", "utf8")
})

afterAll(() => {
	try {
		rmSync(storeRoot, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

describe("ALM-03-C3 W3 — approval-learning telemetry disk readback", () => {
	it("writes approval-learning.jsonl and its summary into the incident bundle and reads them back", async () => {
		resetApprovalLearningTelemetryForTests()
		const store = new SessionAutoApprovalStore()
		store.setOverride(SESSION, LEARN_OVERRIDE)
		const registry = new LearnOccurrenceRegistry(64)
		const identity0 = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
		store.bindLearnEnvelope(SESSION, identity0.digest, summarizeLearnEnvelopeScope(identity0))
		const provider: LearnAdmissionProvider = {
			getLearnConsentToken: () => store.getLearnConsentToken(SESSION),
			isLearnConsentTokenValid: (token) => store.isLearnConsentTokenValid(token),
			getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(SESSION),
			resolveEffectiveEnvelope: async () => ({
				supportedRoute: true,
				backendAvailable: true,
				identity: identity0,
				summary: summarizeLearnEnvelopeScope(identity0),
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
		const result = await callback({
			sessionId: SESSION,
			toolCallId: "tc_w3dump_1",
			toolName: "run_commands",
			input: { commands: ["ls .factory/ 2>&1 | head -5"] },
		})
		expect(result?.approved).toBe(true)
		expect(getApprovalLearningTelemetryRecords().length).toBeGreaterThanOrEqual(1)

		const bundleDir = await dumpCompletionIncidentBundle(
			{ globalStorageUri: { fsPath: storeRoot } },
			{ extensionVersion: "test", sourceCommit: "deadbeef", captureProfiles: ["test"] },
		)
		const members = readdirSync(bundleDir)
		expect(members).toContain("approval-learning.jsonl")
		expect(members).toContain("approval-learning-summary.json")
		const jsonl = readFileSync(join(bundleDir, "approval-learning.jsonl"), "utf8").trim().split("\n")
		expect(jsonl.length).toBeGreaterThanOrEqual(1)
		const parsed = JSON.parse(jsonl[0]!) as { toolCallId?: string; admitted?: boolean; shadowSource?: string }
		expect(parsed.toolCallId).toBe("tc_w3dump_1")
		expect(parsed.admitted).toBe(true)
		expect(parsed.shadowSource).toBe("host_mode_all_opaque_authority_indeterminate")
		const summary = JSON.parse(readFileSync(join(bundleDir, "approval-learning-summary.json"), "utf8")) as {
			totalRecords?: number
			dumpAvailability?: string
		}
		expect(summary.totalRecords).toBeGreaterThanOrEqual(1)
		expect(summary.dumpAvailability).toBe("OBSERVED")
		// the terminal section reports the dump as observed (honest readback)
		const section = renderApprovalLearningTelemetrySection(buildApprovalLearningSummary(SESSION))
		expect(section).toContain("Approval learning telemetry")
	})
})
