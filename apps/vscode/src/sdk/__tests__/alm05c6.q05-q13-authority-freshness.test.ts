/**
 * ACT-CLINEMM-ALM-05-C6 (W2b) — the REAL authority owner, when authority is
 * captured and compared at the awaited receiving seam, and the
 * generation-bound consent artifacts (Q05, Q11, Q13).
 *
 * SOURCE DATAFLOW (traced, not invented):
 *  - OWNER: `SessionAutoApprovalStore.boundAuthorityGeneration`
 *    (session-auto-approval.ts:448), read by `getAuthorityGeneration()`
 *    (:485) and advanced by `bumpAuthorityGeneration()` (:600-602) on every
 *    bound-authority write — `setOverride` (:744-748),
 *    `clearActiveOverride` (:762-771), global-Learn revocation (:499-520) and
 *    the global-Learn promotion path (:590-597).
 *  - WIRING: SdkController passes
 *    `getAuthorityGeneration: () => this.sessionAutoApproval.getAuthorityGeneration()`
 *    (SdkController.ts:3394). The historically differently-cased
 *    `getActivationGeneration` accessor (SdkController.ts:3405) resolves to
 *    the SAME owner — it feeds only the telemetry projection
 *    (`activationGeneration` in alm04.learn-corpus-telemetry.ts:416), not the
 *    refusal DTO.
 *  - CAPTURE/COMPARE AT THE AWAITED SEAM: `captureAdmissionGuard()`
 *    (SdkController.ts:749-756) captures the live session id AND the write
 *    generation at decision-composition time and returns a synchronous guard
 *    the runtime invokes immediately before the executor; the guard re-reads
 *    the session, `isAllAuthorityOverride` and the CURRENT generation, so an
 *    ABA (loss-then-re-enable) advances the generation and the old guard
 *    reads false. The same generation is revalidated after the parser-helper
 *    await (`authorityLost`, SdkController.ts:1204-1207) and after the
 *    Learn-envelope awaits (:7576-7589, :7630-7642, :7674-7706).
 *  - GENERATION-BOUND ARTIFACTS: Learn consent token (validity compares the
 *    generation, :882-891), envelope binding (:1003-1018, :1026-1040) and the
 *    operator-visible proposal (:965-980, stale OR foreign => undefined).
 *
 * NARROW NON-COMPARABLE PROJECTION (recorded, never fabricated): the trusted
 * `policyRefusal` DTO carries {status, reason, executed, recovery} only — it
 * has NO generation field, and this witness does not invent one. Freshness is
 * enforced by the OWNER's generation compare at the real seam above, and the
 * occurrence/session/tool identity is carried by the real toolCallId.
 */
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it, vi } from "vitest"
import { buildSdkControllerPathAuthorityEvidence, buildSdkControllerResolveHostAuthorization } from "../SdkController"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"
import { emitAlm05Observation } from "./alm05.observations.emitter"

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

const SESSION = "session-alm05c6-q05"
const WORKSPACE = process.cwd()

function harness() {
	const store = new SessionAutoApprovalStore()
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
	return { store, resolveHostAuthorization }
}

describe("ACT-CLINEMM-ALM-05-C6 (W2b) / real authority owner generation", () => {
	it("the OWNER's generation advances on every bound-authority write (including ABA)", () => {
		const { store } = harness()
		const g0 = store.getAuthorityGeneration()
		store.setOverride(SESSION, "all")
		const g1 = store.getAuthorityGeneration()
		expect(g1).toBeGreaterThan(g0)
		// Learn is ALL authority too (isAllAuthorityOverride includes all-learn).
		store.setOverride(SESSION, LEARN_OVERRIDE)
		const g2 = store.getAuthorityGeneration()
		expect(g2).toBeGreaterThan(g1)
		// OFF clears the bound override and advances again.
		store.setOverride(SESSION, "none")
		const g3 = store.getAuthorityGeneration()
		expect(g3).toBeGreaterThan(g2)
		expect(store.getOverride(SESSION)).toBe("none")
		// ABA: OFF -> ON -> OFF never returns to an earlier generation.
		store.setOverride(SESSION, "all")
		store.setOverride(SESSION, "none")
		expect(store.getAuthorityGeneration()).toBeGreaterThan(g3)
	})

	it("the captured admission guard reads TRUE while bound and FALSE after Learn->OFF and after an ABA cycle", async () => {
		const { store, resolveHostAuthorization } = harness()
		store.setOverride(SESSION, LEARN_OVERRIDE)
		const bound = await resolveHostAuthorization("run_commands", {
			command: "echo inert",
			cwd: WORKSPACE,
		})
		const guard = bound.authorityRevalidation?.captureAdmissionGuard()
		expect(guard).toBeDefined()
		// Fresh bound authority: the guard permits.
		expect(guard?.()).toBe(true)

		// Learn -> OFF: the OLD captured guard must now read false.
		const generationBeforeOff = store.getAuthorityGeneration()
		store.setOverride(SESSION, "none")
		const generationAdvanced = store.getAuthorityGeneration() > generationBeforeOff
		const guardAfterGenerationAdvance = guard?.()
		expect(guardAfterGenerationAdvance).toBe(false)

		emitAlm05Observation({
			arm: "R",
			key: "Q05c",
			facts: {
				generationAdvancesOnEveryWrite: String(generationAdvanced),
				guardAfterGenerationAdvance: String(guardAfterGenerationAdvance),
			},
			metadata: { witness: "alm05c6.q05-q13-authority-freshness.test.ts" },
		})

		// A FRESH capture under the new OFF state is a different authority: it
		// carries no all-authority guard at all.
		const afterOff = await resolveHostAuthorization("run_commands", {
			command: "echo inert",
			cwd: WORKSPACE,
		})
		expect(afterOff.authorityRevalidation).toBeUndefined()

		// ABA: re-enable then disable again — a guard captured while enabled
		// must read false even though the override LOOKS the same as before.
		store.setOverride(SESSION, "all")
		const abaBound = await resolveHostAuthorization("run_commands", {
			command: "echo inert",
			cwd: WORKSPACE,
		})
		const abaGuard = abaBound.authorityRevalidation?.captureAdmissionGuard()
		expect(abaGuard?.()).toBe(true)
		store.setOverride(SESSION, "none")
		store.setOverride(SESSION, "all")
		expect(abaGuard?.()).toBe(false)
		// ...while a FRESH capture under the re-enabled authority permits.
		const fresh = await resolveHostAuthorization("run_commands", {
			command: "echo inert",
			cwd: WORKSPACE,
		})
		expect(fresh.authorityRevalidation?.captureAdmissionGuard()?.()).toBe(true)
	})
})

describe("ACT-CLINEMM-ALM-05-C6 (W2b) / generation-bound consent artifacts", () => {
	it("a STALE or FOREIGN proposal cannot be read back; a current one can", () => {
		const { store } = harness()
		store.setOverride(SESSION, LEARN_OVERRIDE)
		const digest = "a".repeat(64)
		const proposal = store.proposeLearnEnvelope(SESSION, digest, "ws:/", "proposal-1")
		expect(proposal).toBeDefined()
		// Current: readable.
		const currentReadback = store.getLearnEnvelopeProposal(SESSION, "proposal-1") !== undefined
		expect(currentReadback).toBe(true)
		// FOREIGN session: never.
		expect(store.getLearnEnvelopeProposal("some-other-session", "proposal-1")).toBeUndefined()
		// Unknown proposal id: never.
		expect(store.getLearnEnvelopeProposal(SESSION, "proposal-unknown")).toBeUndefined()
		// STALE: any bound-authority write advances the generation and the
		// previously-visible proposal disappears.
		store.setOverride(SESSION, "none")
		const staleReadback = store.getLearnEnvelopeProposal(SESSION, "proposal-1") !== undefined
		expect(staleReadback).toBe(false)

		// ACTUAL observed readback for the joined correspondence: the current
		// proposal read back, the stale one did not.
		emitAlm05Observation({
			arm: "R",
			key: "Q05b",
			facts: {
				staleProposalReadback: String(staleReadback),
				currentProposalReadback: String(currentReadback),
			},
			metadata: { witness: "alm05c6.q05-q13-authority-freshness.test.ts" },
		})
	})

	it("a captured Learn consent token and envelope binding are invalidated by a generation advance", () => {
		const { store } = harness()
		store.setOverride(SESSION, LEARN_OVERRIDE)
		const digest = "b".repeat(64)
		const binding = store.bindLearnEnvelope(SESSION, digest, "ws:/")
		const token = store.getLearnConsentToken(SESSION)
		expect(binding).toBeDefined()
		expect(token).toBeDefined()
		// Fresh bound Learn consent: valid.
		expect(store.isLearnConsentTokenValid(token)).toBe(true)
		expect(store.getLearnEnvelopeBinding(SESSION)).toBeDefined()
		expect(store.isLearnEnvelopeBindingValid(binding, digest)).toBe(true)

		// Learn -> OFF advances the owner's generation: BOTH stale artifacts die.
		store.setOverride(SESSION, "none")
		expect(store.isLearnConsentTokenValid(token)).toBe(false)
		expect(store.getLearnEnvelopeBinding(SESSION)).toBeUndefined()
		expect(store.isLearnEnvelopeBindingValid(binding, digest)).toBe(false)

		// A FRESH Learn selection mints a NEW generation: the OLD token stays
		// dead (ABA), a NEW token is valid.
		store.setOverride(SESSION, LEARN_OVERRIDE)
		store.bindLearnEnvelope(SESSION, digest, "ws:/")
		const freshToken = store.getLearnConsentToken(SESSION)
		expect(freshToken).toBeDefined()
		expect(store.isLearnConsentTokenValid(freshToken)).toBe(true)
		expect(store.isLearnConsentTokenValid(token)).toBe(false)
	})
})
