/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W2) — the verification of the
 * FIRST packaged compaction shadow policy.
 *
 * It verifies the EXACT packaged policy file — the bytes on disk, not a
 * copy — through the EXACT selected evaluator (the real bounded child
 * process) over the DECLARED FINITE domain of the production hook, and it
 * writes a receipt that binds the successful verification to that exact
 * approved policy.
 *
 * The identities it FREEZES are:
 *
 *   source identity         SHA-256 over the exact policy bytes
 *   hook contract identity  compactionProduction@<contract>#<schemaDigest>
 *   evaluator closure       the digest of the evaluator artefact closure
 *   verification domain     the production domain's identity
 *   invariant contract      the production invariant contract's identity
 *   operator approval       the approving authority and the approval state
 *   receipt identity        SHA-256 over this receipt's own content
 *
 * The policy is a CANDIDATE only. Running it changes nothing: it is
 * evaluated in a bounded child and its output is compared with the
 * incumbent, never applied.
 *
 * Usage:
 *   bun sdk/packages/policy-host/scripts/run-policy-verification.ts [--out <path>]
 */
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { computeEvaluatorArtifactIdentity } from "../src/artifacts"
import { admitPolicy, createAdmissionRecord, type AdmissionRegistry } from "../src/admission"
import { ENABLED_CEL_FEATURES, ENABLED_CEL_FUNCTIONS } from "../src/capabilities"
import {
	deriveProductionIncumbent,
	guardProductionDecision,
	isMandatoryProductionCompaction,
	productionDomainStateId,
	productionInvariantContractIdentity,
	productionVerificationDomainIdentity,
	PRODUCTION_DOMAIN,
	type ProductionCompactionState,
} from "../src/production"
import { BoundedEvaluatorTransport, CONTRACT_VERSION, contractIdentity } from "../src/transport"

const PACKAGE_ROOT = join(import.meta.dirname, "..")
const REPO_ROOT = join(PACKAGE_ROOT, "..", "..", "..")

/**
 * The packaged policy.
 *
 * It is a FIXED file inside the package. It is never read from the
 * workspace, and it is never hot-reloaded: the bytes are hashed and
 * admitted at verification time, and the extension admits exactly this
 * file's identity (see W3/W6).
 */
const PACKAGED_POLICY_PATH = join(PACKAGE_ROOT, "policies", "compaction-shadow-v1.cel")
const PACKAGED_POLICY_ID = "compaction-shadow-v1"

const HOOK = "compactionProduction" as const

const OPERATOR_AUTHORITY = {
	id: "hep-production-shadow-operator",
	description: "the operator who approved the first packaged compaction shadow policy",
}
const VERIFIER_IDENTITY = "hep-production-shadow-verifier-v1"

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

const main = async () => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0
			? outPathAt(process.argv[outIndex + 1])
			: join(
					REPO_ROOT,
					".factory",
					"acts",
					"ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01",
					"POLICY-VERIFICATION-RECEIPT.json",
				)

	// The EXACT packaged bytes.
	const source = readFileSync(PACKAGED_POLICY_PATH, "utf8")
	const sourceSha256 = createHash("sha256").update(source, "utf8").digest("hex")

	// The evaluator closure that will actually run.
	//
	// ACT-HEP-TWL-EVALUATOR-IDENTITY-01: the closure identity is HOOK-BOUND,
	// so the receipt binds the evaluator identity of the hook it qualifies.
	const artifact = computeEvaluatorArtifactIdentity({ hook: HOOK })

	// The frozen identities.
	const hookContractIdentity = contractIdentity(HOOK, CONTRACT_VERSION)
	const verificationDomain = productionVerificationDomainIdentity()
	const invariantContract = productionInvariantContractIdentity()

	// The operator approval of THIS exact policy.
	const registryRoot = mkdtempSync(join(tmpdir(), "hep-policy-verification-"))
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
		verificationDomain,
		verifierIdentity: VERIFIER_IDENTITY,
		invariantContract,
	}

	const admission = admitPolicy(registry, source, HOOK, live)
	if (!admission.admitted) {
		writeFileSync(
			outPath,
			JSON.stringify(
				{
					act: "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01",
					workItem: "W2 packaged policy verification",
					status: "FAILED",
					reason: "admission",
					admissionReason: admission.reason,
					admissionDetail: admission.detail ?? null,
					policy: { id: PACKAGED_POLICY_ID, sourceSha256 },
					identities: {
						hookContractIdentity,
						evaluatorClosureDigest: artifact.closureDigest,
						verificationDomain,
						invariantContract,
					},
				},
				null,
				2,
			),
			"utf8",
		)
		process.stdout.write(`policy verification: FAILED at admission (${admission.reason})\n`)
		process.exitCode = 1
		return
	}

	// The EXACT selected evaluator: the real bounded child process.
	const transport = new BoundedEvaluatorTransport(VERIFICATION_LIMITS)

	const compiled = await transport.compile(source, HOOK)
	if (compiled.kind !== "ADMITTED") {
		process.stdout.write(`policy verification: FAILED at compile (${compiled.reason})\n`)
		process.exitCode = 1
		return
	}

	// The DECLARED FINITE domain, evaluated exhaustively.
	const states: {
		stateId: string
		state: ProductionCompactionState
		incumbent: string
		candidate: string | null
		guard: string
		agreement: "agreement" | "disagreement" | "no-opinion"
	}[] = []

	for (const state of PRODUCTION_DOMAIN) {
		const outcome = await transport.evaluate(source, HOOK, state)
		const incumbent = deriveProductionIncumbent(state)
		if (outcome.kind !== "DECISION") {
			states.push({
				stateId: productionDomainStateId(state),
				state,
				incumbent,
				candidate: null,
				guard: `evaluation_failed:${outcome.reason}`,
				agreement: "no-opinion",
			})
			continue
		}
		const candidate = outcome.value as string
		const verdict = guardProductionDecision(state, candidate)
		// The production vocabulary is COMPACT | NO_COMPACT | NO_OPINION.
		// The shadow candidate is compared with the PRODUCTION OUTCOME:
		// agreement means the policy reached the same outcome production
		// reached, disagreement means it reached the opposite one, and a
		// candidate that expresses no opinion is neither.
		const agreement = !verdict.admissible
			? "no-opinion"
			: candidate === "NO_OPINION"
				? "no-opinion"
				: candidate === incumbent
					? "agreement"
					: "disagreement"
		states.push({
			stateId: productionDomainStateId(state),
			state,
			incumbent,
			candidate,
			guard: verdict.reason,
			agreement,
		})
	}

	await transport.dispose()
	rmSync(registryRoot, { recursive: true, force: true })

	const agreements = states.filter((entry) => entry.agreement === "agreement").length
	const disagreements = states.filter((entry) => entry.agreement === "disagreement").length
	const inadmissible = states.filter((entry) => entry.guard !== "admissible").length
	const failed = states.filter((entry) => entry.candidate === null).length
	const allAdmissible = inadmissible === 0 && failed === 0

	// The policy must never propose a DEFER where compaction is mandatory.
	// The policy must never propose NO_COMPACT where compaction is
	// mandatory: that would decline a compaction production forces.
	const declinedMandatory = states.filter(
		(entry) => entry.candidate === "NO_COMPACT" && isMandatoryProductionCompaction(entry.state),
	)

	const body = {
		act: "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01",
		workItem: "W2 packaged policy verification",
		status: allAdmissible && declinedMandatory.length === 0 ? "VERIFIED" : "FAILED",
		policy: {
			id: PACKAGED_POLICY_ID,
			packagedPath: "sdk/packages/policy-host/policies/compaction-shadow-v1.cel",
			sourceSha256,
			sourceBytes: Buffer.byteLength(source, "utf8"),
			role: "shadow candidate only; the production incumbent remains exclusively authoritative",
			inputs: [
				"requestInputTokens",
				"requestTriggerTokens",
				"maxInputTokens",
				"underestimateFactor",
				"effectiveMode",
				"shouldCompact",
				"compactionInitiated",
			],
			note: "the policy does not read shouldCompact or compactionInitiated, so it is an independent observation rather than a restatement of the incumbent",
		},
		identities: {
			hookContractIdentity,
			evaluatorImplementation: artifact.implementation,
			evaluatorClosureDigest: artifact.closureDigest,
			evaluatorClosureEntries: artifact.closure,
			verificationDomain,
			invariantContract,
			contractVersion: CONTRACT_VERSION,
		},
		approval: {
			authority: OPERATOR_AUTHORITY,
			approvalState: admissionRecord.approvalState,
			approvedAt: admissionRecord.approvedAt,
			admissionRecordDigest: admissionRecord.recordDigest,
			admissionBindsSourceSha256: admissionRecord.policySourceSha256 === sourceSha256,
			admissionBindsHookContract: admissionRecord.contractDigest === hookContractIdentity,
			admissionBindsVerificationDomain: admissionRecord.verificationDomain === verificationDomain,
			admissionBindsInvariantContract: admissionRecord.invariantContract === invariantContract,
			admissionBindsEvaluatorClosure: admissionRecord.evaluatorArtifactDigest === artifact.closureDigest,
		},
		domain: {
			identity: verificationDomain,
			size: PRODUCTION_DOMAIN.length,
			exhaustive: true,
			note: "every state of the declared finite domain was evaluated through the real evaluator",
		},
		results: {
			agreements,
			disagreements,
			inadmissibleCandidates: inadmissible,
			failedEvaluations: failed,
			declinedMandatoryCompaction: declinedMandatory.length,
			allCandidatesAdmissible: allAdmissible,
		},
		states,
	}

	const receiptIdentity = createHash("sha256").update(JSON.stringify(body, null, 2), "utf8").digest("hex")
	const receipt = { ...body, receiptIdentity }
	writeFileSync(outPath, JSON.stringify(receipt, null, 2), "utf8")

	process.stdout.write(
		`policy verification: ${receipt.status} (${agreements} agreement / ${disagreements} disagreement / ${inadmissible} inadmissible / ${failed} failed)\n`,
	)
	process.stdout.write(`receipt: ${outPath}\n`)
	if (receipt.status !== "VERIFIED") process.exitCode = 1
}

const outPathAt = (value: string): string => (value.startsWith("/") ? value : join(process.cwd(), value))

await main()
