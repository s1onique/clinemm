/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — W3 decision-ownership witnesses.
 *
 * Exercises the ACTUAL reusable host (`src/host.ts`), not a second disposable
 * imitation of it.
 *
 * The witnesses establish that the HOST owns the decision: the policy only
 * proposes, the host validates the proposal independently, and every refusal
 * leaves the incumbent behaviour exactly as it was.
 *
 * Usage:
 *   bun sdk/packages/policy-host/scripts/run-decision-witnesses.ts [--out <path>]
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { createAdmissionRecord, type AdmissionRegistry } from "../src/admission"
import { TrustedPolicyHost, runDomainThroughHost } from "../src/host"
import { CONTRACT_VERSION, DEFAULT_LIMITS } from "../src/transport"
import type { CompactionState } from "../src/invariants"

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

const AUTHORITY = { id: "operator", description: "the repository operator" }
const VERIFIER = "hep-domain-verifier-v1"

const VALID_POLICY = `
h.measurementAvailable && h.pressureHigh
  ? (h.experimentActive ? (h.atWorkBoundary ? "COMPACT" : "DEFER") : "COMPACT")
  : "USE_DEFAULT"
`

/** A policy that proposes DEFER unconditionally: validly typed, semantically wrong. */
const ALWAYS_DEFER = '"DEFER"'

/** A policy that proposes a well-typed string that is not a decision at all. */
const NOT_A_DECISION = '"COMPACT_NOW"'

/** A policy whose evaluation is pathological: it admits, then hangs. */
const PATHOLOGICAL = `"${"a".repeat(30)}!".matches("^(a+)+$") ? "COMPACT" : "USE_DEFAULT"`

/**
 * A policy that SUCCEEDS but takes a couple of seconds.
 *
 * It is used for the stale-result witness: the old invocation must still be
 * RUNNING when the newer invocation completes, and it must still SUCCEED, so
 * that what is refused is a genuinely successful-but-late result rather than
 * a failure.
 *
 * The size is chosen from a MEASURED run: in the evaluator child (a cold
 * JIT, and slower than an in-process evaluation) 25 repetitions of the
 * catastrophic-backtracking pattern take roughly three seconds, which is
 * comfortably longer than a normal evaluation and comfortably inside the
 * raised budget used by the witness.
 */
const SLOW_OK = `"${"a".repeat(25)}!".matches("^(a+)+$") ? "COMPACT" : "USE_DEFAULT"`

const MANDATORY_STATE: CompactionState = {
	measurementAvailable: true,
	pressureHigh: true,
	experimentActive: false,
	atWorkBoundary: false,
}

const DEFER_STATE: CompactionState = {
	measurementAvailable: true,
	pressureHigh: true,
	experimentActive: true,
	atWorkBoundary: false,
}

const invocation = (revision: number, taskId = "task-a", sessionId = "session-a") => ({
	taskId,
	sessionId,
	hookName: "PreCompact",
	revision,
})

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
					"DECISION-WITNESSES.json",
				)

	const root = mkdtempSync(join(tmpdir(), "hep-decision-registry-"))
	const registry: AdmissionRegistry = { root, authority: AUTHORITY, verifierIdentity: VERIFIER }

	const admit = (source: string) => {
		writeFileSync(
			join(root, `${Buffer.from(source, "utf8").toString("base64").replace(/[^a-zA-Z0-9]/g, "_")}.json`),
			`${JSON.stringify(
				createAdmissionRecord({
					source,
					hook: "compaction",
					contractVersion: CONTRACT_VERSION,
					authority: AUTHORITY,
					verifierIdentity: VERIFIER,
				}),
				null,
				2,
			)}\n`,
			"utf8",
		)
	}
	for (const source of [VALID_POLICY, ALWAYS_DEFER, NOT_A_DECISION, PATHOLOGICAL, SLOW_OK]) {
		admit(source)
	}

	// W3-01 a successful OLD invocation completing after a successful NEWER
	// invocation is refused as stale.
	{
		const host = new TrustedPolicyHost({
			registry,
			// The old invocation must SUCCEED, slowly: what is refused is a
			// successful-but-late result, not a failure. The budget is raised
			// so the slow policy completes rather than being terminated.
			limits: { ...DEFAULT_LIMITS, maxEvaluateMs: 15000 },
		})
		const oldRun = host.decide({
			source: SLOW_OK,
			state: MANDATORY_STATE,
			invocation: invocation(1),
		})
		const newer = await host.decide({
			source: VALID_POLICY,
			state: MANDATORY_STATE,
			invocation: invocation(2),
		})
		const older = await oldRun
		const ok =
			newer.disposition === "DECISION_APPLIED" &&
			older.disposition === "FALLBACK_STALE_RESULT" &&
			host.state().decision === "COMPACT" &&
			host.state().appliedCount === 1
		record(
			"W3-01",
			"an old invocation completing after a newer one is refused as stale",
			ok ? "PASS" : "FAIL",
			"host_decision_authority",
			ok
				? "the newer invocation was applied and the older one was refused without changing the state"
				: "the stale result was not refused correctly",
			{
				newerDisposition: newer.disposition,
				olderDisposition: older.disposition,
				olderReason: older.reason ?? null,
				finalDecision: host.state().decision,
				appliedCount: host.state().appliedCount,
			},
		)
		await host.dispose()
	}

	// W3-02 invocations in DIFFERENT scopes do not supersede one another.
	{
		const host = new TrustedPolicyHost({ registry })
		const a = await host.decide({
			source: VALID_POLICY,
			state: MANDATORY_STATE,
			invocation: invocation(1, "task-a", "session-a"),
		})
		const b = await host.decide({
			source: VALID_POLICY,
			state: DEFER_STATE,
			invocation: invocation(1, "task-b", "session-b"),
		})
		const ok =
			a.disposition === "DECISION_APPLIED" && b.disposition === "DECISION_APPLIED" && host.state().appliedCount === 2
		record(
			"W3-02",
			"independent task invocations do not supersede each other",
			ok ? "PASS" : "FAIL",
			"host_decision_authority",
			ok
				? "both invocations were applied; neither scope cancelled the other"
				: "an independent invocation was wrongly superseded",
			{
				aDisposition: a.disposition,
				bDisposition: b.disposition,
				appliedCount: host.state().appliedCount,
			},
		)
		await host.dispose()
	}

	// W3-03 a CONTRACT REVISION CHANGE during the evaluation is detected.
	{
		let reads = 0
		const host = new TrustedPolicyHost({
			registry,
			// The FIRST read is the admission check; every read after that is
			// the re-check that happens when the evaluation result arrives.
			// The revision changes in between, exactly as a deployment would.
			contractVersionProvider: () => {
				reads += 1
				return reads <= 1 ? CONTRACT_VERSION : "hep-compaction-contract-v2"
			},
		})
		const result = await host.decide({
			source: VALID_POLICY,
			state: MANDATORY_STATE,
			invocation: invocation(1),
		})
		const ok =
			result.disposition === "FALLBACK_ADMISSION_CHANGED" &&
			result.applied === false &&
			host.state().decision === "USE_DEFAULT" &&
			host.state().appliedCount === 0
		record(
			"W3-03",
			"a contract revision change during the evaluation is detected and the result is not adopted",
			ok ? "PASS" : "FAIL",
			"host_admission_recheck",
			ok
				? "the admission no longer held when the result arrived, so the candidate was not adopted"
				: "the contract change was not detected",
			{
				disposition: result.disposition,
				admissionReason: result.admissionReason ?? null,
				reason: result.reason ?? null,
				finalDecision: host.state().decision,
				appliedCount: host.state().appliedCount,
			},
		)
		await host.dispose()
	}

	// W3-04 HOST DISPOSAL during an evaluation preserves the incumbent.
	{
		const host = new TrustedPolicyHost({
			registry,
			limits: { ...DEFAULT_LIMITS, maxEvaluateMs: 5000 },
		})
		const running = host.decide({
			source: SLOW_OK,
			state: MANDATORY_STATE,
			invocation: invocation(1),
		})
		// Dispose while the evaluation is still running.
		await new Promise((resolve) => setTimeout(resolve, 150))
		await host.dispose()
		const result = await running
		const ok =
			result.disposition === "FALLBACK_HOST_DISPOSED" &&
			result.applied === false &&
			host.state().decision === "USE_DEFAULT" &&
			host.state().appliedCount === 0
		record(
			"W3-04",
			"host disposal during an evaluation preserves the incumbent behaviour",
			ok ? "PASS" : "FAIL",
			"host_lifecycle",
			ok ? "the disposed host adopted nothing and the incumbent stood" : "the disposed host did not preserve the incumbent",
			{
				disposition: result.disposition,
				applied: result.applied,
				finalDecision: host.state().decision,
				appliedCount: host.state().appliedCount,
			},
		)
	}

	// W3-05 a GENUINE evaluator failure is followed by a successful recovery.
	{
		const host = new TrustedPolicyHost({ registry })
		const failed = await host.decide({
			source: PATHOLOGICAL,
			state: MANDATORY_STATE,
			invocation: invocation(1),
		})
		const afterFailure = host.state()
		const recovered = await host.decide({
			source: VALID_POLICY,
			state: MANDATORY_STATE,
			invocation: invocation(2),
		})
		const ok =
			failed.disposition === "FALLBACK_EVALUATION_FAILED" &&
			failed.applied === false &&
			afterFailure.decision === "USE_DEFAULT" &&
			afterFailure.appliedCount === 0 &&
			recovered.disposition === "DECISION_APPLIED" &&
			host.state().decision === "COMPACT"
		record(
			"W3-05",
			"a genuine evaluator failure is followed by a successful recovery",
			ok ? "PASS" : "FAIL",
			"host_decision_authority",
			ok
				? "the failure preserved the incumbent and the next invocation succeeded"
				: "the failure/recovery sequence was not handled correctly",
			{
				failedDisposition: failed.disposition,
				decisionAfterFailure: afterFailure.decision,
				appliedCountAfterFailure: afterFailure.appliedCount,
				recoveredDisposition: recovered.disposition,
				finalDecision: host.state().decision,
			},
		)
		await host.dispose()
	}

	// W3-06 a VALIDLY TYPED but SEMANTICALLY INVALID decision is refused.
	{
		const host = new TrustedPolicyHost({ registry })
		const result = await host.decide({
			source: NOT_A_DECISION,
			state: MANDATORY_STATE,
			invocation: invocation(1),
		})
		const ok =
			result.disposition === "FALLBACK_INVALID_CANDIDATE" &&
			result.applied === false &&
			result.candidate === "COMPACT_NOW" &&
			host.state().decision === "USE_DEFAULT" &&
			host.state().appliedCount === 0
		record(
			"W3-06",
			"a validly typed but semantically invalid decision is refused by the host",
			ok ? "PASS" : "FAIL",
			"host_invariants",
			ok
				? "the host judged the candidate itself and refused it; the incumbent stood"
				: "the invalid candidate was not refused",
			{
				disposition: result.disposition,
				candidate: result.candidate,
				reason: result.reason ?? null,
				finalDecision: host.state().decision,
				appliedCount: host.state().appliedCount,
			},
		)
		await host.dispose()
	}

	// W3-07 a MANDATORY-COMPACTION INVARIANT VIOLATION is refused.
	{
		const host = new TrustedPolicyHost({ registry })
		const violating = await host.decide({
			source: ALWAYS_DEFER,
			state: MANDATORY_STATE,
			invocation: invocation(1),
		})
		// The state is captured HERE, before the next invocation runs: the
		// incumbent must still be the default after the refusal.
		const afterViolation = host.state()
		// The same policy in a state where DEFER is admissible IS adopted:
		// the refusal is about the invariant, not about the policy.
		const permitted = await host.decide({
			source: ALWAYS_DEFER,
			state: DEFER_STATE,
			invocation: invocation(2),
		})
		const ok =
			violating.disposition === "FALLBACK_INVARIANT_VIOLATION" &&
			violating.applied === false &&
			afterViolation.decision === "USE_DEFAULT" &&
			afterViolation.appliedCount === 0 &&
			permitted.disposition === "DECISION_APPLIED" &&
			host.state().decision === "DEFER"
		record(
			"W3-07",
			"a mandatory-compaction invariant violation is refused",
			ok ? "PASS" : "FAIL",
			"host_invariants",
			ok
				? "DEFER was refused where compaction is mandatory and adopted where it is permitted"
				: "the invariant violation was not refused correctly",
			{
				violatingDisposition: violating.disposition,
				violatingReason: violating.reason ?? null,
				permittedDisposition: permitted.disposition,
				finalDecision: host.state().decision,
			},
		)
		await host.dispose()
	}

	// W3-08 the 16-state compaction domain, run THROUGH THE TRUSTED HOST.
	{
		const host = new TrustedPolicyHost({ registry })
		const outcomes = await runDomainThroughHost({ host, source: VALID_POLICY })
		const matched = outcomes.filter((outcome) => outcome.match)
		const applied = outcomes.filter((outcome) => outcome.applied)
		const ok = outcomes.length === 16 && matched.length === 16 && applied.length === 16
		// The per-state outcomes are retained as a MACHINE-READABLE artefact
		// in their own right, so that the finite-domain result can be
		// consumed without parsing this witness file.
		const domainPath = join(dirname(outPath), "DOMAIN-RESULTS.json")
		writeFileSync(
			domainPath,
			`${JSON.stringify(
				{
					act: "ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01",
					phase: "W3",
					subject: "sdk/packages/policy-host (trusted decision authority)",
					evaluator: "@marcbachmann/cel-js@8.0.0",
					domain: "the declared 16-state compaction domain, all 2^4 combinations of the four booleans",
					expectationSource:
						"an independently authored literal table (src/host.ts EXPECTED_DECISION), not a formula and not the policy's own output",
					summary: {
						states: outcomes.length,
						matched: matched.length,
						applied: applied.length,
						exhaustive: outcomes.length === 16,
					},
					outcomes,
				},
				null,
				2,
			)}\n`,
			"utf8",
		)
		record(
			"W3-08",
			"the 16-state compaction domain is reproduced through the trusted host",
			ok ? "PASS" : "FAIL",
			"host_decision_authority",
			ok
				? "all 16 states produced the independently authored expected decision through the host"
				: "the domain run did not reproduce the expected decisions",
			{
				states: outcomes.length,
				matched: matched.length,
				applied: applied.length,
				perState: outcomes.map((outcome) => ({
					stateId: outcome.stateId,
					expected: outcome.expected,
					observed: outcome.observed,
					disposition: outcome.disposition,
					match: outcome.match,
				})),
			},
		)
		await host.dispose()
	}

	rmSync(root, { recursive: true, force: true })

	const passed = witnesses.filter((witness) => witness.status === "PASS").length
	const failed = witnesses.filter((witness) => witness.status === "FAIL").length
	const payload = {
		act: "ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01",
		phase: "W3",
		subject: "sdk/packages/policy-host (trusted decision authority)",
		summary: { total: witnesses.length, passed, failed },
		witnesses,
	}
	mkdirSync(dirname(outPath), { recursive: true })
	writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8")
	process.stdout.write(`${JSON.stringify(payload.summary)}\n${outPath}\n`)
	if (failed > 0) process.exitCode = 1
}

await main()


