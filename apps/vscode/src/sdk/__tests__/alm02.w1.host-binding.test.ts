/**
 * ACT-CLINEMM-ALM-02 (W1c/W1d) — host-level automatic per-task binding and
 * revocation witness.
 *
 * Exercises the REAL production seams:
 *   SessionAutoApprovalStore (global preference + generation)
 *     → SdkController.prototype.ensureGlobalLearnBinding (resolve effective
 *       envelope → revalidate session/generation/preference → bind)
 *     → composeLearnAdmission with the optional `ensureCurrentLearnBinding`
 *       hook (automatic binding BEFORE the token is captured; selector,
 *       envelope match and record-before-suppression still decide)
 *
 * Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. No live model, no
 * OS command launch.
 */
import { describe, expect, it } from "vitest"
import { composeLearnAdmission, computeLearnEnvelopeIdentity, LearnOccurrenceRegistry } from "../alm01c1.learn-admission"
import { Controller as SdkController } from "../SdkController"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"

const SESSION = "session-alm02-host"
const WORKSPACE_A = "/tmp/alm02-host-workspace-A"
const WORKSPACE_B = "/tmp/alm02-host-workspace-B"

function envelopeFor(workspace: string) {
	const identity = computeLearnEnvelopeIdentity({ cwd: workspace, workspaceRoots: [workspace] })
	return { supportedRoute: true, backendAvailable: true, identity, summary: "scope" }
}

function buildHostSeam(options?: { readonly workspace?: () => string }) {
	const store = new SessionAutoApprovalStore()
	const registry = new LearnOccurrenceRegistry()
	const activeSessionId: string | undefined = SESSION
	const workspace = options?.workspace ?? (() => WORKSPACE_A)
	const thisObj = {
		sessionAutoApproval: store,
		sessions: { getActiveSession: () => (activeSessionId ? { sessionId: activeSessionId } : undefined) },
		resolveLearnEffectiveEnvelope: async () => envelopeFor(workspace()),
	}
	const ensure = async () =>
		(
			SdkController.prototype as unknown as {
				ensureGlobalLearnBinding: (this: unknown) => Promise<void>
			}
		).ensureGlobalLearnBinding.call(thisObj)
	const provider = {
		getLearnConsentToken: () => store.getLearnConsentToken(activeSessionId),
		isLearnConsentTokenValid: (token: Parameters<SessionAutoApprovalStore["isLearnConsentTokenValid"]>[0]) =>
			store.isLearnConsentTokenValid(token),
		getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(activeSessionId),
		resolveEffectiveEnvelope: async () => envelopeFor(workspace()),
		reserveOccurrence: (draft: Parameters<LearnOccurrenceRegistry["reserve"]>[0]) => registry.reserve(draft),
		ensureCurrentLearnBinding: ensure,
	}
	const admit = () =>
		composeLearnAdmission({
			provider,
			shadow: {
				kind: "ask",
				source: "host_mode_all_opaque_authority_indeterminate",
				reason: "opaque",
				refusalClasses: ["composition-leaf-refusal"],
			},
			hostMode: "all",
			hostMandatorySeatbelt: true,
			hasExecutionPlan: true,
			sessionId: activeSessionId,
			toolCallId: "tc-alm02",
			subjectDigest: "subject-alm02",
		})
	return { store, registry, ensure, admit }
}

describe("ALM-02 W1 — host-owned automatic binding and revocation", () => {
	it("H1: global enable → next task resolves and binds the CURRENT envelope with no operator confirmation", async () => {
		const seam = buildHostSeam()
		seam.store.setGlobalLearnPreference(true)
		// C1 (P0-B): pre-task peek reports only the ordinary one-shot arm;
		// the persistent preference is visible via isGlobalLearnEnabled().
		expect(seam.store.isGlobalLearnEnabled()).toBe(true)
		expect(seam.store.peekArmed()).toBe("none")
		expect(seam.store.consumePendingOverride(SESSION)).toBe(true)
		// Preference selected for the session, effective override NOT ALL yet.
		expect(seam.store.isGlobalLearnSelectedForSession(SESSION)).toBe(true)
		expect(seam.store.getOverride(SESSION)).toBe("none")
		// No binding exists yet and no proposal was ever issued.
		expect(seam.store.getLearnEnvelopeBinding(SESSION)).toBeUndefined()
		expect(seam.store.getLearnEnvelopeProposal(SESSION, "anything")).toBeUndefined()
		await seam.ensure()
		// Applicability established ⇒ the resolved envelope promoted Learn.
		expect(seam.store.getOverride(SESSION)).toBe(LEARN_OVERRIDE)
		const binding = seam.store.getLearnEnvelopeBinding(SESSION)
		expect(binding).toBeDefined()
		expect(binding?.envelopeDigest).toBe(envelopeFor(WORKSPACE_A).identity.digest)
	})

	it("H2: an eligible discretionary ASK is admitted automatically (record reserved), zero preview/confirm", async () => {
		const seam = buildHostSeam()
		seam.store.setGlobalLearnPreference(true)
		seam.store.consumePendingOverride(SESSION)
		const composed = await seam.admit()
		expect(composed.admitted).toBe(true)
		expect(composed.occurrence).toBeDefined()
		expect(seam.registry.all()).toHaveLength(1)
		expect(composed.authorizedCapabilityDigest).toBeDefined()
		expect(seam.store.getLearnEnvelopeProposal(SESSION, "anything")).toBeUndefined()
	})

	it("H3: a capability/scope change re-binds with a FRESH generation and invalidates the captured token", async () => {
		let workspace = WORKSPACE_A
		const seam = buildHostSeam({ workspace: () => workspace })
		seam.store.setGlobalLearnPreference(true)
		seam.store.consumePendingOverride(SESSION)
		await seam.ensure()
		const tokenBefore = seam.store.getLearnConsentToken(SESSION)
		expect(seam.store.isLearnConsentTokenValid(tokenBefore)).toBe(true)
		const bindingBefore = seam.store.getLearnEnvelopeBinding(SESSION)
		workspace = WORKSPACE_B
		await seam.ensure()
		const bindingAfter = seam.store.getLearnEnvelopeBinding(SESSION)
		expect(bindingAfter?.envelopeDigest).toBe(envelopeFor(WORKSPACE_B).identity.digest)
		expect(bindingAfter?.envelopeDigest).not.toBe(bindingBefore?.envelopeDigest)
		expect(bindingAfter?.generation).not.toBe(bindingBefore?.generation)
		expect(seam.store.isLearnConsentTokenValid(tokenBefore)).toBe(false)
	})

	it("H4: global OFF during envelope resolution binds nothing and revokes the Learn binding", async () => {
		const seam = buildHostSeam()
		seam.store.setGlobalLearnPreference(true)
		seam.store.consumePendingOverride(SESSION)
		const pending = seam.ensure()
		seam.store.setGlobalLearnPreference(false)
		await pending
		expect(seam.store.getLearnEnvelopeBinding(SESSION)).toBeUndefined()
		expect(seam.store.getOverride(SESSION)).toBe("none")
		const composed = await seam.admit()
		expect(composed.admitted).toBe(false)
		expect(seam.registry.all()).toHaveLength(0)
	})
})
