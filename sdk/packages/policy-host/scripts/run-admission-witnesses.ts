/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — W2 admission witnesses.
 *
 * Adversarial witnesses against the promoted admission implementation
 * (`sdk/packages/policy-host/src/admission.ts`).
 *
 * The witnesses are ADVERSARIAL: each one substitutes or forges exactly one
 * bound identity and shows that the host refuses the policy. A witness that
 * only shows the happy path would not establish that the binding holds.
 *
 * Usage:
 *   bun sdk/packages/policy-host/scripts/run-admission-witnesses.ts [--out <path>]
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import {
	ENABLED_CEL_FEATURES,
	ENABLED_CEL_FUNCTIONS,
	admitPolicy,
	createAdmissionRecord,
	type AdmissionRegistry,
	type AdmissionRecord,
} from "../src/admission"
import { computeEvaluatorArtifactIdentity } from "../src/artifacts"
import { invariantContractIdentity, verificationDomainIdentity } from "../src/invariants"
import { CONTRACT_VERSION, contractIdentity } from "../src/transport"

type Status = "PASS" | "FAIL" | "UNSUPPORTED"

interface Witness {
	readonly id: string
	readonly property: string
	readonly status: Status
	readonly boundary: string
	readonly evidence: string
	readonly detail: Record<string, unknown>
}

const witnesses: Witness[] = []
const record = (
	id: string,
	property: string,
	status: Status,
	boundary: string,
	evidence: string,
	detail: Record<string, unknown> = {},
) => {
	witnesses.push({ id, property, status, boundary, evidence, detail })
}

const POLICY = `
h.measurementAvailable && h.pressureHigh
  ? (h.experimentActive ? (h.atWorkBoundary ? "COMPACT" : "DEFER") : "COMPACT")
  : "USE_DEFAULT"
`

const SUBSTITUTED = `${POLICY}\n// substituted`

const AUTHORITY = { id: "operator", description: "the repository operator" }
const VERIFIER = "hep-domain-verifier-v1"

const liveIdentities = () => {
	const artifact = computeEvaluatorArtifactIdentity()
	return {
		contractVersion: CONTRACT_VERSION,
		contractDigest: contractIdentity("compaction", CONTRACT_VERSION),
		evaluatorImplementation: artifact.implementation,
		evaluatorArtifactDigest: artifact.closureDigest,
		enabledFunctions: [...ENABLED_CEL_FUNCTIONS],
		enabledFeatures: [...ENABLED_CEL_FEATURES],
		verificationDomain: verificationDomainIdentity(),
		verifierIdentity: VERIFIER,
		invariantContract: invariantContractIdentity(),
	}
}

const main = async () => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0
			? process.argv[outIndex + 1]
			: join(
					import.meta.dirname,
					"..",
					"..",
					"..",
					"..",
					".factory",
					"acts",
					"ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01",
					"ADMISSION-WITNESSES.json",
				)

	// The operator-controlled registry: a directory the host only reads.
	const root = mkdtempSync(join(tmpdir(), "hep-admission-registry-"))
	const registry: AdmissionRegistry = { root, authority: AUTHORITY, verifierIdentity: VERIFIER }

	const write = (name: string, entry: AdmissionRecord) => {
		writeFileSync(join(root, name), `${JSON.stringify(entry, null, 2)}\n`, "utf8")
	}

	const approved = createAdmissionRecord({
		source: POLICY,
		hook: "compaction",
		contractVersion: CONTRACT_VERSION,
		authority: AUTHORITY,
		verifierIdentity: VERIFIER,
	})
	write("approved.json", approved)

	// W2-01 the approved policy is admitted.
	{
		const verdict = admitPolicy(registry, POLICY, "compaction", liveIdentities())
		const ok = verdict.admitted
		record(
			"W2-01",
			"an operator-approved policy is admitted",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the record was resolved and every bound identity matched" : "the approved policy was not admitted",
			{ admitted: verdict.admitted, reason: verdict.reason ?? null },
		)
	}

	// W2-02 SOURCE SUBSTITUTION: different bytes, same hook.
	{
		const verdict = admitPolicy(registry, SUBSTITUTED, "compaction", liveIdentities())
		const ok = !verdict.admitted && verdict.reason === "no_admission_record"
		record(
			"W2-02",
			"a substituted policy source is refused",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "no record matches the substituted bytes" : "the substituted source was not refused",
			{ admitted: verdict.admitted, reason: verdict.reason ?? null },
		)
	}

	// W2-03 FORGED ADMISSION: a caller-supplied record that claims approval
	// for source bytes the operator never approved.
	{
		const forged = createAdmissionRecord({
			source: SUBSTITUTED,
			hook: "compaction",
			contractVersion: CONTRACT_VERSION,
			authority: AUTHORITY,
			verifierIdentity: VERIFIER,
		})
		// The forged record is NOT written to the operator registry: the
		// point is that a caller holding a self-consistent, correctly-digested
		// record proves nothing, because the host never reads it from the
		// caller.
		const verdict = admitPolicy(registry, SUBSTITUTED, "compaction", liveIdentities())
		const ok = !verdict.admitted
		record(
			"W2-03",
			"a forged admission object supplied by a caller is not authority",
			ok ? "PASS" : "FAIL",
			"admission",
			ok
				? "the host resolved the admission from the operator registry and found nothing for these bytes"
				: "the forged admission was accepted",
			{
				admitted: verdict.admitted,
				reason: verdict.reason ?? null,
				forgedRecordWasSelfConsistent: forged.recordDigest.length === 64,
				forgedRecordWasInRegistry: false,
			},
		)
	}

	// W2-04 CONTRACT SUBSTITUTION: the host's contract revision changes.
	{
		const live = { ...liveIdentities(), contractVersion: "hep-compaction-contract-v2" }
		const verdict = admitPolicy(registry, POLICY, "compaction", live)
		const ok = !verdict.admitted && verdict.reason === "contract_mismatch"
		record(
			"W2-04",
			"a policy admitted under a different contract revision is refused",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the live contract revision differs from the record" : "the contract change was not detected",
			{ admitted: verdict.admitted, reason: verdict.reason ?? null },
		)
	}

	// W2-05 EVALUATOR SUBSTITUTION: the evaluator artefact closure changes
	// while the implementation identity stays the same.
	{
		const live = { ...liveIdentities(), evaluatorArtifactDigest: "f".repeat(64) }
		const verdict = admitPolicy(registry, POLICY, "compaction", live)
		const ok = !verdict.admitted && verdict.reason === "evaluator_artifact_mismatch"
		record(
			"W2-05",
			"an evaluator whose artefact closure differs is refused",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the live closure digest differs from the record" : "the evaluator substitution was not detected",
			{ admitted: verdict.admitted, reason: verdict.reason ?? null },
		)
	}

	// W2-06 EVALUATOR IMPLEMENTATION SUBSTITUTION: a different version.
	{
		const live = { ...liveIdentities(), evaluatorImplementation: "@marcbachmann/cel-js@9.9.9" }
		const verdict = admitPolicy(registry, POLICY, "compaction", live)
		const ok = !verdict.admitted && verdict.reason === "evaluator_implementation_mismatch"
		record(
			"W2-06",
			"a different evaluator implementation is refused",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the live implementation differs from the record" : "the implementation change was not detected",
			{ admitted: verdict.admitted, reason: verdict.reason ?? null },
		)
	}

	// W2-07 A REVOKED ADMISSION is refused.
	{
		const revoked = createAdmissionRecord({
			source: POLICY,
			hook: "compaction",
			contractVersion: CONTRACT_VERSION,
			authority: AUTHORITY,
			verifierIdentity: VERIFIER,
			approvalState: "revoked",
		})
		write("revoked.json", revoked)
		const verdict = admitPolicy(registry, POLICY, "compaction", liveIdentities())
		const ok = !verdict.admitted && verdict.reason === "not_approved"
		record(
			"W2-07",
			"a revoked admission is refused",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the revoked record was refused" : "the revoked record was not refused",
			{ admitted: verdict.admitted, reason: verdict.reason ?? null },
		)
		rmSync(join(root, "revoked.json"), { force: true })
	}

	// W2-08 A TAMPERED RECORD (content altered after approval) is refused.
	{
		const tampered: AdmissionRecord = { ...approved, invariantContract: "0".repeat(64) }
		write("tampered.json", tampered)
		const verdict = admitPolicy(registry, POLICY, "compaction", liveIdentities())
		const ok = !verdict.admitted && verdict.reason === "record_digest_mismatch"
		record(
			"W2-08",
			"a record whose content was altered after approval is refused",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the record's self-digest no longer matches its content" : "the tampering was not detected",
			{ admitted: verdict.admitted, reason: verdict.reason ?? null },
		)
		rmSync(join(root, "tampered.json"), { force: true })
	}

	// W2-09 A RECORD APPROVED BY AN UNRECOGNISED AUTHORITY is refused.
	{
		const foreign = createAdmissionRecord({
			source: POLICY,
			hook: "compaction",
			contractVersion: CONTRACT_VERSION,
			authority: { id: "self-asserted", description: "the policy author" },
			verifierIdentity: VERIFIER,
		})
		write("foreign.json", foreign)
		const verdict = admitPolicy(registry, POLICY, "compaction", liveIdentities())
		const ok = !verdict.admitted && verdict.reason === "not_approved"
		record(
			"W2-09",
			"an admission approved by an unrecognised authority is refused",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the authority did not match the recognised operator" : "the foreign authority was accepted",
			{ admitted: verdict.admitted, reason: verdict.reason ?? null },
		)
		rmSync(join(root, "foreign.json"), { force: true })
	}

	// W2-10 A DIFFERENT VERIFIER is refused.
	{
		const live = { ...liveIdentities(), verifierIdentity: "someone-else" }
		const verdict = admitPolicy(registry, POLICY, "compaction", live)
		const ok = !verdict.admitted && verdict.reason === "verifier_mismatch"
		record(
			"W2-10",
			"a different verifier identity is refused",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the verifier identity differs from the record" : "the verifier change was not detected",
			{ admitted: verdict.admitted, reason: verdict.reason ?? null },
		)
	}

	// W2-11 A DIFFERENT INVARIANT CONTRACT is refused.
	{
		const live = { ...liveIdentities(), invariantContract: "1".repeat(64) }
		const verdict = admitPolicy(registry, POLICY, "compaction", live)
		const ok = !verdict.admitted && verdict.reason === "invariant_contract_mismatch"
		record(
			"W2-11",
			"a different invariant contract identity is refused",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the invariant contract differs from the record" : "the invariant change was not detected",
			{ admitted: verdict.admitted, reason: verdict.reason ?? null },
		)
	}

	// W2-12 A DIFFERENT VERIFICATION DOMAIN is refused.
	{
		const live = { ...liveIdentities(), verificationDomain: "2".repeat(64) }
		const verdict = admitPolicy(registry, POLICY, "compaction", live)
		const ok = !verdict.admitted && verdict.reason === "verification_domain_mismatch"
		record(
			"W2-12",
			"a different verification domain is refused",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the verification domain differs from the record" : "the domain change was not detected",
			{ admitted: verdict.admitted, reason: verdict.reason ?? null },
		)
	}

	// W2-13 A DIFFERENT ENABLED FUNCTION SET is refused.
	{
		const live = { ...liveIdentities(), enabledFunctions: ["size"] }
		const verdict = admitPolicy(registry, POLICY, "compaction", live)
		const ok = !verdict.admitted && verdict.reason === "enabled_functions_mismatch"
		record(
			"W2-13",
			"a different enabled CEL function set is refused",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the enabled function set differs from the record" : "the function set change was not detected",
			{ admitted: verdict.admitted, reason: verdict.reason ?? null },
		)
	}

	rmSync(root, { recursive: true, force: true })

	const passed = witnesses.filter((witness) => witness.status === "PASS").length
	const failed = witnesses.filter((witness) => witness.status === "FAIL").length
	const payload = {
		act: "ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01",
		phase: "W2",
		subject: "sdk/packages/policy-host (trusted admission)",
		trustClass: "operator-approved-policies-only",
		summary: { total: witnesses.length, passed, failed },
		witnesses,
	}
	mkdirSync(dirname(outPath), { recursive: true })
	writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8")
	process.stdout.write(`${JSON.stringify(payload.summary)}\n${outPath}\n`)
	if (failed > 0) process.exitCode = 1
}

await main()

