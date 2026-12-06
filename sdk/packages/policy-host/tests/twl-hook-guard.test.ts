/**
 * ACT-CLINEMM-HEP-TWL-HOOK-GUARD-01 — the HOOK-SPECIFIC GUARD DISPATCH.
 *
 * THE DEFECT THIS FILE WITNESSES
 * ------------------------------
 * The trusted policy host dispatched its candidate validation and its
 * invariant guarding by a TWO-WAY branch:
 *
 *     hook === "compactionProduction" ? productionGuard : compactionGuard
 *
 * The TWL ALLOCATION hook (`twlAllocationProduction`) therefore fell through
 * to the SYNTHETIC COMPACTION guard, whose admissible vocabulary is
 * `COMPACT | DEFER | USE_DEFAULT`. Every TWL advisory recommendation
 * (`CONTINUE`, `RECOMMEND_YIELD`, `RECOMMEND_DECOMPOSITION`,
 * `RECOMMEND_BLOCKER_ESCALATION`) is outside that vocabulary, so the host
 * refused a VALID, ADMITTED, EVALUATED candidate with `unknown_action`.
 *
 * The refusal is a DISPATCH error, not a policy error: the candidate was
 * admitted, the CEL evaluation succeeded, and the candidate reached the
 * host's guard — where the WRONG guard rejected it.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   the PACKAGED TWL policy bytes      (policies/twl-allocation-shadow-v1.cel)
 *   the PACKAGED admission record      (the operator's own approval)
 *   the REAL bounded child evaluator   (BoundedEvaluatorTransport)
 *   the REAL trusted policy host       (TrustedPolicyHost)
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { admitPolicy, createAdmissionRecord, type AdmissionRegistry } from "../src/admission"
import { computeEvaluatorArtifactIdentity } from "../src/artifacts"
import { TrustedPolicyHost, type HostDecision } from "../src/host"
import { BoundedEvaluatorTransport, CONTRACT_VERSION } from "../src/transport"

const PACKAGE_ROOT = join(import.meta.dirname, "..")
const PACKAGED_POLICY_PATH = join(PACKAGE_ROOT, "policies", "twl-allocation-shadow-v1.cel")

const TWL_HOOK = "twlAllocationProduction" as const

const OPERATOR_AUTHORITY = {
	id: "hep-twl-hook-guard-operator",
	description: "the operator who approved the TWL allocation shadow policy candidate",
}
const VERIFIER_IDENTITY = "hep-twl-allocation-shadow-verifier-v1"

/**
 * The REAL TWL input contract — exactly the scalars the allocation seam
 * computes from committed, kernel-owned state.
 */
interface TwlAllocationState {
	readonly isSameItemRenewal: boolean
	readonly incumbentBlockers: number
	readonly incumbentOwnedWait: boolean
	readonly incumbentDistinctReceiptIds: number
	readonly incumbentNegativeReceiptIds: number
	readonly incumbentObservationCovered: boolean
	readonly incumbentDeclaredProgress: boolean
	readonly independentAlternativeCount: number
	readonly incumbentChildCount: number
	readonly incumbentRenewalCount: number
	readonly incumbentExpiryCount: number
}

/**
 * The DECLARED FINITE domain of the TWL allocation hook: 256 states.
 *
 * It is a declared, enumerable set — not a sample — so the qualification
 * is exhaustive over it.
 */
const TWL_DOMAIN: readonly TwlAllocationState[] = (() => {
	const states: TwlAllocationState[] = []
	for (const isSameItemRenewal of [false, true]) {
		for (const incumbentBlockers of [0, 2]) {
			for (const incumbentOwnedWait of [false, true]) {
				for (const incumbentDistinctReceiptIds of [0, 1]) {
					for (const incumbentNegativeReceiptIds of [0, 1]) {
						for (const incumbentObservationCovered of [true, false]) {
							for (const independentAlternativeCount of [0, 1]) {
								for (const incumbentDeclaredProgress of [false, true]) {
									states.push({
										isSameItemRenewal,
										incumbentBlockers,
										incumbentOwnedWait,
										incumbentDistinctReceiptIds,
										incumbentNegativeReceiptIds,
										incumbentObservationCovered,
										incumbentDeclaredProgress,
										independentAlternativeCount,
										incumbentChildCount: 0,
										incumbentRenewalCount: 0,
										incumbentExpiryCount: 0,
									})
								}
							}
						}
					}
				}
			}
		}
	}
	return states
})()

/**
 * The EXPECTED candidate for ONE state.
 *
 * It is the reference semantics of the packaged policy, written
 * independently of the policy's source text, so the qualification is a
 * real discriminator and not a restatement of the thing under test.
 */
const expectedCandidateFor = (state: TwlAllocationState): string => {
	if (!state.isSameItemRenewal) return "USE_DEFAULT"
	if (state.incumbentBlockers > 0) return "RECOMMEND_BLOCKER_ESCALATION"
	if (state.incumbentOwnedWait) return "CONTINUE"
	if (state.independentAlternativeCount > 0) return "RECOMMEND_YIELD"
	if (!state.incumbentObservationCovered && state.incumbentNegativeReceiptIds > 0) {
		return "RECOMMEND_DECOMPOSITION"
	}
	if (state.incumbentDistinctReceiptIds > 0 || state.incumbentNegativeReceiptIds > 0) return "CONTINUE"
	if (state.incumbentDeclaredProgress) return "CONTINUE"
	return "USE_DEFAULT"
}

const roots: string[] = []

afterEach(() => {
	for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

interface HostFixture {
	readonly host: TrustedPolicyHost
	readonly registry: AdmissionRegistry
	readonly source: string
}

/**
 * Admit a policy source into the registry under a hook.
 *
 * The operator's approval is per (source, hook) pair, so a source that is
 * exercised under a hook it was not admitted for is refused AT ADMISSION —
 * which is a different refusal from the guard's. Each cross-hook case
 * therefore admits its own source under its own hook, so the candidate
 * really REACHES the guard and the guard is what refuses it.
 */
const admitSource = (registry: AdmissionRegistry, source: string, hook: string): void => {
	const artifact = computeEvaluatorArtifactIdentity()
	const record = createAdmissionRecord({
		source,
		hook: hook as never,
		contractVersion: CONTRACT_VERSION,
		authority: OPERATOR_AUTHORITY,
		verifierIdentity: VERIFIER_IDENTITY,
		evaluatorArtifact: artifact,
	})
	writeFileSync(
		join(registry.root, `${record.policySourceSha256.slice(0, 16)}.json`),
		JSON.stringify(record, null, 2),
		"utf8",
	)
}

/**
 * Build a REAL trusted host for a hook, admitting the REAL packaged policy
 * through the REAL admission registry.
 */
const buildHost = async (hook: string = TWL_HOOK): Promise<HostFixture> => {
	const source = readFileSync(PACKAGED_POLICY_PATH, "utf8")
	const artifact = computeEvaluatorArtifactIdentity()
	const registryRoot = mkdtempSync(join(tmpdir(), "hep-twl-hook-guard-"))
	roots.push(registryRoot)
	const registry: AdmissionRegistry = {
		root: registryRoot,
		authority: OPERATOR_AUTHORITY,
		verifierIdentity: VERIFIER_IDENTITY,
	}
	admitSource(registry, source, hook)
	const transport = new BoundedEvaluatorTransport({
		maxCompileMs: 10_000,
		maxEvaluateMs: 10_000,
		maxConcurrentEvaluators: 1,
		maxSourceBytes: 64 * 1024,
		maxInputBytes: 64 * 1024,
		maxOutputBytes: 64 * 1024,
		maxIpcBytes: 64 * 1024,
		maxCollectionCardinality: 1_000,
	})
	const host = new TrustedPolicyHost({
		registry,
		hook: hook as never,
		transport,
		evaluatorArtifact: artifact,
	})
	return { host, registry, source }
}

/**
 * Observe ONE state through the REAL host's OBSERVATIONAL entry point.
 *
 * The TWL production runtime calls `observe()`, never `decide()`: the TWL
 * hook OBSERVES the allocation decision and never changes it. `observe()`
 * is therefore the path a real TWL advisory travels, and it is the path
 * that guarantees an advisory can never become a ledger transition — the
 * disposition is `CANDIDATE_OBSERVED` and the effective decision stays
 * the incumbent.
 */
const observeThroughHost = async (
	fixture: HostFixture,
	state: TwlAllocationState,
	revision: number,
): Promise<HostDecision> =>
	fixture.host.observe({
		source: fixture.source,
		state: state as never,
		invocation: {
			taskId: "TASK-TWL-HOOK-GUARD",
			sessionId: "SESSION-TWL-HOOK-GUARD",
			hookName: TWL_HOOK,
			revision,
		},
		incumbent: "USE_DEFAULT",
	})

/** A same-item renewal with an established blocker: a valid NON-ABSTENTION advisory. */
const BLOCKER_ESCALATION_STATE: TwlAllocationState = {
	isSameItemRenewal: true,
	incumbentBlockers: 2,
	incumbentOwnedWait: false,
	incumbentDistinctReceiptIds: 0,
	incumbentNegativeReceiptIds: 0,
	incumbentObservationCovered: true,
	incumbentDeclaredProgress: false,
	independentAlternativeCount: 0,
	incumbentChildCount: 0,
	incumbentRenewalCount: 0,
	incumbentExpiryCount: 0,
}

// ---------------------------------------------------------------------------
// 1. RED — a valid non-abstention recommendation is refused by the WRONG guard
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-HEP-TWL-HOOK-GUARD-01 — the TWL hook's own guard", () => {
	it("admits, evaluates and ACCEPTS a valid non-abstention TWL recommendation", async () => {
		const fixture = await buildHost()

		// 1. ADMISSION succeeds.
		const admission = admitPolicy(
			fixture.registry,
			fixture.source,
			TWL_HOOK,
			fixture.host.liveIdentities(),
		)
		expect(admission.admitted).toBe(true)

		// 2. CEL EVALUATION succeeds, and 3. the candidate REACHES the host
		//    guard — proven by the candidate being carried on the outcome.
		const outcome = await observeThroughHost(fixture, BLOCKER_ESCALATION_STATE, 1)
		expect(outcome.candidate).toBe("RECOMMEND_BLOCKER_ESCALATION")

		// 4. The host's guard ACCEPTS it. Before the repair, the WRONG
		//    (compaction) guard rejected it with `unknown_action`.
		expect(outcome.reason ?? "").not.toContain("unknown_action")
		expect(outcome.disposition).toBe("CANDIDATE_OBSERVED")
		// The advisory is a RECOMMENDATION, never a ledger transition.
		expect(outcome.applied).toBe(false)
		expect(outcome.decision).toBe("USE_DEFAULT")
	})

	// -----------------------------------------------------------------------
	// 2. The FIVE TWL candidate classes are handled correctly at the TWL hook
	// -----------------------------------------------------------------------

	it("handles ALL FIVE TWL candidate classes correctly at the TWL hook", async () => {
		const fixture = await buildHost()
		const base: TwlAllocationState = {
			isSameItemRenewal: true,
			incumbentBlockers: 0,
			incumbentOwnedWait: false,
			incumbentDistinctReceiptIds: 0,
			incumbentNegativeReceiptIds: 0,
			incumbentObservationCovered: true,
			incumbentDeclaredProgress: false,
			independentAlternativeCount: 0,
			incumbentChildCount: 0,
			incumbentRenewalCount: 0,
			incumbentExpiryCount: 0,
		}
		const cases: { readonly expected: string; readonly state: TwlAllocationState }[] = [
			{
				expected: "RECOMMEND_BLOCKER_ESCALATION",
				state: { ...base, incumbentBlockers: 2 },
			},
			{ expected: "CONTINUE", state: { ...base, incumbentOwnedWait: true } },
			{ expected: "RECOMMEND_YIELD", state: { ...base, independentAlternativeCount: 1 } },
			{
				expected: "RECOMMEND_DECOMPOSITION",
				state: { ...base, incumbentObservationCovered: false, incumbentNegativeReceiptIds: 1 },
			},
			// USE_DEFAULT is the ABSTENTION: it is NOT a recommendation.
			{ expected: "USE_DEFAULT", state: { ...base, isSameItemRenewal: false } },
		]

		for (const [index, testCase] of cases.entries()) {
			const outcome = await observeThroughHost(fixture, testCase.state, index + 1)
			expect(outcome.candidate).toBe(testCase.expected)
			// Every declared TWL advisory is ACCEPTED by the TWL hook's guard.
			expect(outcome.reason ?? "").not.toContain("unknown_action")
			expect(outcome.disposition).toBe("CANDIDATE_OBSERVED")
			// The advisory is a RECOMMENDATION, never a ledger transition: the
			// host OBSERVED a candidate, it did not APPLY one.
			expect(outcome.applied).toBe(false)
		}
	})

	// -----------------------------------------------------------------------
	// 3. A COMPACTION candidate is rejected at the TWL hook
	// -----------------------------------------------------------------------

	it("rejects a COMPACTION candidate at the TWL hook", async () => {
		const fixture = await buildHost()
		// The COMPACTION source is admitted under the TWL hook, so the
		// candidate really REACHES the TWL guard.
		const source = '"COMPACT"'
		admitSource(fixture.registry, source, TWL_HOOK)
		const outcome = await fixture.host.observe({
			source,
			state: BLOCKER_ESCALATION_STATE as never,
			invocation: {
				taskId: "TASK-TWL-HOOK-GUARD",
				sessionId: "SESSION-TWL-HOOK-GUARD",
				hookName: TWL_HOOK,
				revision: 100,
			},
			incumbent: "USE_DEFAULT",
		})
		expect(outcome.reason ?? "").toContain("unknown_action")
		expect(outcome.disposition).toBe("FALLBACK_INVALID_CANDIDATE")
		expect(outcome.applied).toBe(false)
	})

	// -----------------------------------------------------------------------
	// 4. A TWL candidate is rejected at the COMPACTION hook
	// -----------------------------------------------------------------------

	it("rejects a TWL candidate at the COMPACTION hook", async () => {
		const fixture = await buildHost("compaction")
		const source = '"RECOMMEND_YIELD"'
		admitSource(fixture.registry, source, "compaction")
		const outcome = await fixture.host.observe({
			source,
			state: {
				measurementAvailable: true,
				pressureHigh: true,
				experimentActive: false,
				atWorkBoundary: false,
			} as never,
			invocation: {
				taskId: "TASK-TWL-HOOK-GUARD",
				sessionId: "SESSION-TWL-HOOK-GUARD",
				hookName: "compaction",
				revision: 1,
			},
			incumbent: "USE_DEFAULT",
		})
		expect(outcome.reason ?? "").toContain("unknown_action")
		expect(outcome.disposition).toBe("FALLBACK_INVALID_CANDIDATE")
		expect(outcome.applied).toBe(false)
	})

	// -----------------------------------------------------------------------
	// 5. A TWL candidate is rejected at the PRODUCTION COMPACTION hook
	// -----------------------------------------------------------------------

	it("rejects a TWL candidate at the PRODUCTION COMPACTION hook", async () => {
		const fixture = await buildHost("compactionProduction")
		const source = '"RECOMMEND_YIELD"'
		admitSource(fixture.registry, source, "compactionProduction")
		const outcome = await fixture.host.observe({
			source,
			state: {
				requestInputTokens: 800,
				requestTriggerTokens: 900,
				maxInputTokens: 1_000,
				underestimateFactor: 1,
				effectiveMode: "auto",
				shouldCompact: false,
				compactionInitiated: false,
			} as never,
			invocation: {
				taskId: "TASK-TWL-HOOK-GUARD",
				sessionId: "SESSION-TWL-HOOK-GUARD",
				hookName: "compactionProduction",
				revision: 1,
			},
			incumbent: "NO_COMPACT",
		})
		expect(outcome.reason ?? "").toContain("unknown_action")
		expect(outcome.disposition).toBe("FALLBACK_INVALID_CANDIDATE")
		expect(outcome.applied).toBe(false)
	})

	// -----------------------------------------------------------------------
	// 6. An UNKNOWN action is rejected at the TWL hook
	// -----------------------------------------------------------------------

	it("rejects an UNKNOWN action at the TWL hook", async () => {
		const fixture = await buildHost()
		const source = '"FORCE_RENEWAL"'
		admitSource(fixture.registry, source, TWL_HOOK)
		const outcome = await fixture.host.observe({
			source,
			state: BLOCKER_ESCALATION_STATE as never,
			invocation: {
				taskId: "TASK-TWL-HOOK-GUARD",
				sessionId: "SESSION-TWL-HOOK-GUARD",
				hookName: TWL_HOOK,
				revision: 200,
			},
			incumbent: "USE_DEFAULT",
		})
		expect(outcome.reason ?? "").toContain("unknown_action")
		expect(outcome.disposition).toBe("FALLBACK_INVALID_CANDIDATE")
		expect(outcome.applied).toBe(false)
	})

	// -----------------------------------------------------------------------
	// 7. The WHOLE 256-STATE TWL DOMAIN through the TRUSTED HOST
	//
	// The domain is exercised through the HOST, not only through the
	// evaluator: every state goes through admission, evaluation, the host's
	// OWN guard and the host's disposition. The reference expectation is
	// written independently of the policy source, so this is a real
	// discriminator.
	// -----------------------------------------------------------------------

	it("exercises the WHOLE 256-STATE TWL domain through the TRUSTED HOST", async () => {
		const fixture = await buildHost()
		expect(TWL_DOMAIN).toHaveLength(256)

		let nonAbstaining = 0
		for (const [index, state] of TWL_DOMAIN.entries()) {
			const expected = expectedCandidateFor(state)
			const outcome = await observeThroughHost(fixture, state, index + 1)

			// The candidate reached the host and is the reference candidate.
			expect(outcome.candidate).toBe(expected)
			// The host's guard ACCEPTED every declared TWL advisory: no
			// candidate in the domain is refused as an unknown action.
			expect(outcome.reason ?? "").not.toContain("unknown_action")
			expect(outcome.disposition).toBe("CANDIDATE_OBSERVED")
			// The advisory is never applied: the incumbent stands.
			expect(outcome.applied).toBe(false)
			expect(outcome.decision).toBe("USE_DEFAULT")
			if (expected !== "USE_DEFAULT") nonAbstaining += 1
		}
		// The domain contains non-abstaining recommendations, so the
		// qualification is not vacuously satisfied by abstentions alone.
		expect(nonAbstaining).toBeGreaterThan(0)
	}, 300_000)

	// -----------------------------------------------------------------------
	// 8. An UNKNOWN hook FAILS CLOSED
	// -----------------------------------------------------------------------

	it("fails CLOSED for an UNKNOWN hook", async () => {
		const fixture = await buildHost()
		// The host is asked to serve a hook it has no contract for. It must
		// refuse the candidate rather than fall through to another hook's
		// guard.
		const host = new TrustedPolicyHost({
			registry: fixture.registry,
			hook: "notARealHook" as never,
			transport: new BoundedEvaluatorTransport({
				maxCompileMs: 10_000,
				maxEvaluateMs: 10_000,
				maxConcurrentEvaluators: 1,
				maxSourceBytes: 64 * 1024,
				maxInputBytes: 64 * 1024,
				maxOutputBytes: 64 * 1024,
				maxIpcBytes: 64 * 1024,
				maxCollectionCardinality: 1_000,
			}),
			evaluatorArtifact: computeEvaluatorArtifactIdentity(),
		})
		const outcome = await host.observe({
			source: '"RECOMMEND_YIELD"',
			state: BLOCKER_ESCALATION_STATE as never,
			invocation: {
				taskId: "TASK-TWL-HOOK-GUARD",
				sessionId: "SESSION-TWL-HOOK-GUARD",
				hookName: "notARealHook",
				revision: 1,
			},
			incumbent: "USE_DEFAULT",
		})
		// FAIL CLOSED: the unknown hook is refused outright, and nothing is
		// applied.
		expect(outcome.applied).toBe(false)
		expect(outcome.disposition).not.toBe("CANDIDATE_OBSERVED")
		expect(outcome.disposition).not.toBe("DECISION_APPLIED")
	})
})
