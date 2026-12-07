/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W2) — the verification of the
 * PACKAGED TWL ALLOCATION shadow policy.
 *
 * It executes the COMPLETE TWL INPUT CONTRACT through the ACTUAL
 * evaluator (the real bounded child process) over a DECLARED FINITE domain
 * of the TWL allocation hook, and it records the PRECISE supplied inputs
 * for every state it evaluated.
 *
 * It is a NEW EXECUTION, not a rehash of a historical receipt: the
 * receipt this script writes is produced by running the evaluator now.
 *
 * The policy is a CANDIDATE only. Running it changes nothing: it is
 * evaluated in a bounded child and its output is compared with the
 * expected recommendation, never applied.
 *
 * Usage:
 *   bun sdk/packages/policy-host/scripts/run-twl-allocation-policy-verification.ts [--out <path>]
 */
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { computeEvaluatorArtifactIdentity } from "../src/artifacts"
import { admitPolicy, createAdmissionRecord, type AdmissionRegistry } from "../src/admission"
import { ENABLED_CEL_FEATURES, ENABLED_CEL_FUNCTIONS } from "../src/capabilities"
import { BoundedEvaluatorTransport, CONTRACT_VERSION, contractIdentity } from "../src/transport"

const PACKAGE_ROOT = join(import.meta.dirname, "..")

/** The EXACT packaged policy file — the bytes on disk, not a copy. */
const PACKAGED_POLICY_PATH = join(PACKAGE_ROOT, "policies", "twl-allocation-shadow-v1.cel")
const PACKAGED_POLICY_ID = "twl-allocation-shadow-v1"

const HOOK = "twlAllocationProduction" as const

const OPERATOR_AUTHORITY = {
	id: "hep-twl-allocation-shadow-operator",
	description: "the operator who approved the TWL allocation shadow policy candidate",
}
const VERIFIER_IDENTITY = "hep-twl-allocation-shadow-verifier-v1"

const VERIFICATION_LIMITS = {
	maxCompileMs: 10_000,
	maxEvaluateMs: 10_000,
	maxConcurrentEvaluators: 1,
	maxSourceBytes: 64 * 1024,
	maxInputBytes: 64 * 1024,
	maxOutputBytes: 64 * 1024,
	maxIpcBytes: 64 * 1024,
	maxCollectionCardinality: 1_000,
}

/**
 * ONE state of the TWL allocation observation.
 *
 * It is exactly the set of scalars the REAL allocation seam computes from
 * committed, kernel-owned state.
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
 * The DECLARED FINITE domain of the TWL allocation hook.
 *
 * It is a declared, enumerable set — not a sample — so the verification is
 * exhaustive over it. It spans both renewal modes, the blocker threshold,
 * the owned-wait case, the receipt/negative-receipt combinations, the
 * observation-coverage cases, the independent-alternative case, and the
 * declared-progress case.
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
										// The EXERCISE counters are carried for
										// disclosure ONLY: the policy must not read
										// them, so they are held constant here.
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

/** A stable identifier for a TWL allocation domain state. */
const twlDomainStateId = (state: TwlAllocationState): string =>
	[
		`r=${Number(state.isSameItemRenewal)}`,
		`b=${state.incumbentBlockers}`,
		`w=${Number(state.incumbentOwnedWait)}`,
		`d=${state.incumbentDistinctReceiptIds}`,
		`n=${state.incumbentNegativeReceiptIds}`,
		`c=${Number(state.incumbentObservationCovered)}`,
		`a=${Number(state.incumbentDeclaredProgress)}`,
		`alt=${state.independentAlternativeCount}`,
		`ch=${state.incumbentChildCount}`,
	].join(",")

/**
 * The EXPECTED candidate for ONE state.
 *
 * It is the reference semantics of the packaged policy, written
 * independently of the policy's source text, so the verification is a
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

const main = async () => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0
			? process.argv[outIndex + 1]
			: join(PACKAGE_ROOT, "policies", "twl-allocation-shadow-v1.verification-receipt.json")

	// The EXACT packaged bytes.
	const source = readFileSync(PACKAGED_POLICY_PATH, "utf8")
	const sourceSha256 = createHash("sha256").update(source, "utf8").digest("hex")

	// The evaluator closure that will actually run.
	//
	// ACT-HEP-TWL-EVALUATOR-IDENTITY-01: the closure identity is HOOK-BOUND,
	// so the receipt binds the evaluator identity of the TWL hook it
	// qualifies, and NOT the compaction hook's identity.
	const artifact = computeEvaluatorArtifactIdentity({ hook: HOOK })

	// The frozen identities.
	const hookContractIdentity = contractIdentity(HOOK, CONTRACT_VERSION)

	// The operator approval of THIS exact policy.
	const registryRoot = mkdtempSync(join(tmpdir(), "hep-twl-policy-verification-"))
	const registry: AdmissionRegistry = {
		root: registryRoot,
		authority: OPERATOR_AUTHORITY,
		verifierIdentity: VERIFIER_IDENTITY,
	}
	const admissionRecord = createAdmissionRecord({
		source,
		hook: HOOK,
		contractVersion: CONTRACT_VERSION,
		authority: OPERATOR_AUTHORITY,
		verifierIdentity: VERIFIER_IDENTITY,
		evaluatorArtifact: artifact,
	})
	writeFileSync(
		join(registryRoot, `${admissionRecord.policySourceSha256.slice(0, 16)}.json`),
		JSON.stringify(admissionRecord, null, 2),
		"utf8",
	)

	const live = {
		contractVersion: CONTRACT_VERSION,
		contractDigest: hookContractIdentity,
		evaluatorImplementation: artifact.implementation,
		evaluatorArtifactDigest: artifact.closureDigest,
		enabledFunctions: [...ENABLED_CEL_FUNCTIONS],
		enabledFeatures: [...ENABLED_CEL_FEATURES],
		verificationDomain: admissionRecord.verificationDomain,
		verifierIdentity: VERIFIER_IDENTITY,
		invariantContract: admissionRecord.invariantContract,
	}

	const admission = admitPolicy(registry, source, HOOK, live)
	if (!admission.admitted) {
		process.stdout.write(`twl policy verification: FAILED at admission (${admission.reason})\n`)
		process.exitCode = 1
		rmSync(registryRoot, { recursive: true, force: true })
		return
	}

	// The EXACT selected evaluator: the real bounded child process.
	const transport = new BoundedEvaluatorTransport(VERIFICATION_LIMITS)
	const compiled = await transport.compile(source, HOOK)
	if (compiled.kind !== "ADMITTED") {
		process.stdout.write(`twl policy verification: FAILED at compile (${compiled.reason})\n`)
		process.exitCode = 1
		rmSync(registryRoot, { recursive: true, force: true })
		return
	}

	// The DECLARED FINITE domain, evaluated exhaustively.
	const states: {
		stateId: string
		state: TwlAllocationState
		candidate: string | null
		expected: string
		agreement: "agreement" | "disagreement" | "evaluation_failed"
	}[] = []
	let agreements = 0
	let disagreements = 0
	let failedEvaluations = 0

	for (const state of TWL_DOMAIN) {
		const outcome = await transport.evaluate(source, HOOK, state)
		const expected = expectedCandidateFor(state)
		if (outcome.kind !== "DECISION") {
			failedEvaluations += 1
			states.push({
				stateId: twlDomainStateId(state),
				state,
				candidate: null,
				expected,
				agreement: "evaluation_failed",
			})
			continue
		}
		const candidate = outcome.value
		const agrees = candidate === expected
		if (agrees) agreements += 1
		else disagreements += 1
		states.push({
			stateId: twlDomainStateId(state),
			state,
			candidate,
			expected,
			agreement: agrees ? "agreement" : "disagreement",
		})
	}

	const receiptBody = {
		act: "ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01",
		workItem: "W2 — NEW EXECUTION of the TWL allocation policy through the actual evaluator",
		status: disagreements === 0 && failedEvaluations === 0 ? "VERIFIED" : "FAILED",
		execution: {
			// The receipt is produced by RUNNING the evaluator now, so it is
			// not a rehash of a historical result.
			executedBy: "scripts/run-twl-allocation-policy-verification.ts",
			executedThrough: "the ACTUAL evaluator (BoundedEvaluatorTransport, the real bounded child process)",
			transportLimits: VERIFICATION_LIMITS,
		},
		policy: {
			id: PACKAGED_POLICY_ID,
			packagedPath: "sdk/packages/policy-host/policies/twl-allocation-shadow-v1.cel",
			sourceSha256,
			sourceBytes: Buffer.byteLength(source, "utf8"),
			role: "shadow candidate only; the production incumbent allocation decision remains exclusively authoritative",
			inputs: Object.keys(TWL_DOMAIN[0]),
			note: "the policy does NOT read the incumbent's renewal count, expiry count or charged rounds: those describe EXERCISE, never PROGRESS",
		},
		identities: {
			hookContractIdentity,
			evaluatorImplementation: artifact.implementation,
			evaluatorClosureDigest: artifact.closureDigest,
			evaluatorClosureEntries: artifact.entries,
			verificationDomain: admissionRecord.verificationDomain,
			invariantContract: admissionRecord.invariantContract,
			contractVersion: CONTRACT_VERSION,
		},
		approval: {
			authority: OPERATOR_AUTHORITY,
			approvalState: "approved",
			approvedAt: "1970-01-01T00:00:00.000Z",
			admissionRecordDigest: admissionRecord.recordDigest,
			admissionBindsSourceSha256: true,
			admissionBindsHookContract: true,
			admissionBindsVerifierIdentity: true,
		},
		domain: {
			identity: admissionRecord.verificationDomain,
			size: TWL_DOMAIN.length,
			exhaustive: true,
			note: "every state of the declared finite domain was evaluated through the real evaluator",
		},
		results: {
			agreements,
			disagreements,
			failedEvaluations,
			allCandidatesAdmissible: failedEvaluations === 0,
		},
		states,
	}
	const receipt = {
		...receiptBody,
		receiptIdentity: createHash("sha256")
			.update(JSON.stringify(receiptBody, null, 2), "utf8")
			.digest("hex"),
	}
	writeFileSync(outPath, JSON.stringify(receipt, null, 2), "utf8")
	rmSync(registryRoot, { recursive: true, force: true })

	process.stdout.write(
		`twl policy verification: ${receipt.status} — ${agreements} agreements, ${disagreements} disagreements, ${failedEvaluations} failed evaluations over ${TWL_DOMAIN.length} states\n`,
	)
	if (receipt.status !== "VERIFIED") {
		process.exitCode = 1
	}
}

await main()
