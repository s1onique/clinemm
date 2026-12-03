/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 — W1.2 executable-identity witnesses.
 *
 * THE DEFECT
 * -----------
 *
 * The predecessor host computed the evaluator artefact identity ONCE, in
 * its constructor, and compared THAT captured value against the admission
 * record. A worker file replaced AFTER the host was constructed therefore
 * kept passing an admission that was granted for the original bytes, and
 * the REPLACED bytes were the ones that actually executed.
 *
 * The witnesses below use ACTUAL FILE REPLACEMENT. No digest is injected
 * to simulate a substitution: the worker file on disk is genuinely
 * rewritten, and the rewritten file is genuinely spawned.
 *
 * The substituted worker is not a no-op: it reports a different decision
 * for the same policy, so a witness can prove that the SUBSTITUTED bytes
 * executed rather than merely asserting that a digest changed.
 *
 * Usage:
 *   bun sdk/packages/policy-host/scripts/run-executable-identity-witnesses.ts [--out <path>]
 */
import { execFileSync } from "node:child_process"
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { computeEvaluatorArtifactIdentity } from "../src/artifacts"
import { createAdmissionRecord, type AdmissionRegistry } from "../src/admission"
import { TrustedPolicyHost } from "../src/host"
import { BoundedEvaluatorTransport, CONTRACT_VERSION, DEFAULT_LIMITS } from "../src/transport"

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
const VERIFIER = "hep-production-shadow-verifier-v1"

/** A policy whose correct evaluation is `COMPACT`. */
const COMPACTING_POLICY = '"COMPACT"'

const PACKAGE_ROOT = join(import.meta.dirname, "..")
const REPO_ROOT = join(PACKAGE_ROOT, "..", "..", "..")

/**
 * Copy the package's `src` directory into a scratch directory.
 *
 * The copy lives INSIDE the package directory so that Node's module
 * resolution finds the package's own `node_modules` (the evaluator's CEL
 * implementation) exactly as the real package does.
 */
const copyPackageSrc = (prefix: string): string => {
	const target = mkdtempSync(join(PACKAGE_ROOT, `.tmp-${prefix}-`))
	cpSync(join(PACKAGE_ROOT, "src"), join(target, "src"), { recursive: true })
	return join(target, "src")
}

/**
 * Extract the PREDECESSOR sources of the package from git.
 *
 * The RED half of these witnesses must run against the code as it stood at
 * the ACT's entry HEAD, so the sources come from git and not from the
 * working tree. The extraction lives INSIDE the package directory so that
 * Node's module resolution finds the package's `node_modules` exactly as
 * the real package does.
 */
const extractPredecessorSrc = (prefix: string): string => {
	const target = mkdtempSync(join(PACKAGE_ROOT, `.tmp-${prefix}-`))
	const archive = join(target, "package.tar")
	execFileSync("git", ["archive", "HEAD:sdk/packages/policy-host", "-o", archive], {
		cwd: REPO_ROOT,
		stdio: "pipe",
	})
	execFileSync("tar", ["-xf", archive, "-C", target], { stdio: "pipe" })
	rmSync(archive, { force: true })
	return join(target, "src")
}

/**
 * Rewrite the worker file so that it reports `DEFER` for every policy.
 *
 * The rewrite is a REAL modification of the executable file, so a witness
 * that observes `DEFER` has observed the SUBSTITUTED bytes executing.
 */
const substituteWorker = (workerPath: string): void => {
	const original = readFileSync(workerPath, "utf8")
	const marker = 'emit({ event: "result", value, evalMs: performance.now() - evalStarted })'
	if (!original.includes(marker)) {
		throw new Error("the worker script does not contain the expected result emission")
	}
	const substituted = original.replace(
		marker,
		'emit({ event: "result", value: "DEFER", evalMs: performance.now() - evalStarted })',
	)
	writeFileSync(workerPath, substituted, "utf8")
}

/** Mint an admission record bound to the artefact closure of `workerPath`. */
const admitFor = (registry: AdmissionRegistry, source: string, workerPath: string): void => {
	const record = createAdmissionRecord({
		source,
		hook: "compaction",
		contractVersion: CONTRACT_VERSION,
		authority: AUTHORITY,
		verifierIdentity: VERIFIER,
		evaluatorArtifact: computeEvaluatorArtifactIdentity({ workerPath }),
	})
	writeFileSync(
		join(registry.root, `${record.policySourceSha256.slice(0, 16)}.json`),
		JSON.stringify(record, null, 2),
		"utf8",
	)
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
					"EXECUTABLE-IDENTITY-WITNESSES.json",
				)

	const mandatoryState = {
		measurementAvailable: true,
		pressureHigh: true,
		experimentActive: false,
		atWorkBoundary: false,
	}
	const identity = (revision: number) => ({
		taskId: "task-a",
		sessionId: "session-a",
		hookName: "PreCompact",
		revision,
	})

	// ------------------------------------------------------------------
	// W1.2-A — the CURRENT implementation refuses an ACTUAL artefact
	// replacement, and the substituted bytes never execute.
	// ------------------------------------------------------------------
	{
		const scratch = copyPackageSrc("execid-green")
		const workerPath = join(scratch, "worker.mjs")
		const registryRoot = mkdtempSync(join(tmpdir(), "hep-execid-registry-"))
		const registry: AdmissionRegistry = {
			root: registryRoot,
			authority: AUTHORITY,
			verifierIdentity: VERIFIER,
		}
		try {
			admitFor(registry, COMPACTING_POLICY, workerPath)
			const host = new TrustedPolicyHost({ registry, limits: DEFAULT_LIMITS, workerPath })
			const before = await host.observe({
				source: COMPACTING_POLICY,
				state: mandatoryState,
				invocation: identity(1),
				incumbent: "COMPACT",
			})
			// ACTUAL FILE REPLACEMENT: the worker on disk is rewritten.
			substituteWorker(workerPath)
			const after = await host.observe({
				source: COMPACTING_POLICY,
				state: mandatoryState,
				invocation: identity(2),
				incumbent: "COMPACT",
			})
			const refused = after.disposition === "REJECTED_AT_ADMISSION" && after.decision === "COMPACT"
			const substitutedDidNotExecute = after.candidate === null
			const ok =
				before.disposition === "CANDIDATE_OBSERVED" &&
				before.candidate === "COMPACT" &&
				refused &&
				substitutedDidNotExecute
			record(
				"W1.2-A",
				"an actual worker-file replacement after host construction is refused and the substituted bytes never execute",
				ok ? "PASS" : "FAIL",
				"TrustedPolicyHost.observe (live artefact identity + transport spawn check)",
				"the worker file was rewritten on disk to report DEFER for every policy",
				{
					beforeDisposition: before.disposition,
					beforeCandidate: before.candidate,
					afterDisposition: after.disposition,
					afterDecision: after.decision,
					afterCandidate: after.candidate,
					afterReason: after.reason ?? null,
					refused,
					substitutedDidNotExecute,
				},
			)
			await host.dispose()
		} finally {
			rmSync(registryRoot, { recursive: true, force: true })
			rmSync(join(scratch, ".."), { recursive: true, force: true })
		}
	}

	// ------------------------------------------------------------------
	// W1.2-B — the PREDECESSOR implementation accepts the replacement and
	// the SUBSTITUTED bytes actually execute (the reproduced defect).
	// ------------------------------------------------------------------
	{
		const scratch = extractPredecessorSrc("execid-red")
		const workerPath = join(scratch, "worker.mjs")
		const registryRoot = mkdtempSync(join(tmpdir(), "hep-execid-red-registry-"))
		try {
			const predecessorHost = (await import(
				/* @vite-ignore */ join(scratch, "host.ts")
			)) as typeof import("../src/host")
			const predecessorAdmission = (await import(
				/* @vite-ignore */ join(scratch, "admission.ts")
			)) as typeof import("../src/admission")
			const predecessorArtifacts = (await import(
				/* @vite-ignore */ join(scratch, "artifacts.ts")
			)) as typeof import("../src/artifacts")
			const predecessorTransport = (await import(
				/* @vite-ignore */ join(scratch, "transport.ts")
			)) as typeof import("../src/transport")

			const registry: AdmissionRegistry = {
				root: registryRoot,
				authority: AUTHORITY,
				verifierIdentity: VERIFIER,
			}
			const admitted = predecessorAdmission.createAdmissionRecord({
				source: COMPACTING_POLICY,
				hook: "compaction",
				contractVersion: predecessorTransport.CONTRACT_VERSION,
				authority: AUTHORITY,
				verifierIdentity: VERIFIER,
				evaluatorArtifact: predecessorArtifacts.computeEvaluatorArtifactIdentity(),
			})
			writeFileSync(
				join(registry.root, `${admitted.policySourceSha256.slice(0, 16)}.json`),
				JSON.stringify(admitted, null, 2),
				"utf8",
			)
			const host = new predecessorHost.TrustedPolicyHost({ registry })
			// ACTUAL FILE REPLACEMENT of the worker the predecessor spawns.
			substituteWorker(workerPath)
			const decision = await host.decide({
				source: COMPACTING_POLICY,
				state: mandatoryState,
				invocation: identity(1),
			})
			// The policy evaluates to COMPACT; only the SUBSTITUTED worker
			// can produce DEFER, so observing DEFER proves the replaced
			// bytes executed.
			const substitutedExecuted = decision.candidate === "DEFER" || decision.decision === "DEFER"
			record(
				"W1.2-B",
				"the predecessor implementation executes the substituted bytes after an actual artefact replacement",
				substitutedExecuted ? "PASS" : "FAIL",
				"predecessor TrustedPolicyHost.decide (copied entry-HEAD sources)",
				"the worker file was rewritten on disk to report DEFER for every policy",
				{
					decisionDisposition: decision.disposition,
					decisionCandidate: decision.candidate,
					decisionDecision: decision.decision,
					substitutedExecuted,
				},
			)
			await host.dispose()
		} finally {
			rmSync(registryRoot, { recursive: true, force: true })
			rmSync(join(scratch, ".."), { recursive: true, force: true })
		}
	}

	// ------------------------------------------------------------------
	// W1.2-C — the transport refuses to spawn bytes that differ from the
	// admitted identity, and the limitation is stated explicitly.
	// ------------------------------------------------------------------
	{
		const scratch = copyPackageSrc("execid-transport")
		const workerPath = join(scratch, "worker.mjs")
		try {
			const identity = computeEvaluatorArtifactIdentity({ workerPath })
			const workerEntry = identity.closure.find((entry) => entry.path === "worker.mjs")
			const transport = new BoundedEvaluatorTransport(DEFAULT_LIMITS, {
				workerPath,
				expectedWorkerSha256: workerEntry?.sha256,
			})
			substituteWorker(workerPath)
			const outcome = await transport.evaluate(COMPACTING_POLICY, "compaction", mandatoryState)
			const refused =
				outcome.kind === "FAILURE" && outcome.reason === "evaluator_artifact_changed"
			record(
				"W1.2-C",
				"the transport refuses to spawn worker bytes that differ from the admitted identity",
				refused ? "PASS" : "FAIL",
				"BoundedEvaluatorTransport.evaluate (spawn-time byte check)",
				"the worker file was rewritten on disk after the expected digest was bound",
				{
					outcomeKind: outcome.kind,
					reason: outcome.kind === "FAILURE" ? (outcome.reason ?? null) : null,
					detail: outcome.kind === "FAILURE" ? (outcome.detail ?? null) : null,
					childrenStarted: transport.childRecords.length,
					refused,
					protectionClass: "ACCIDENTAL_CHANGE_DETECTION",
					notClaimed: "ADVERSARIAL_SAME_USER_FILESYSTEM_PROTECTION",
				},
			)
			await transport.dispose()
		} finally {
			rmSync(join(scratch, ".."), { recursive: true, force: true })
		}
	}

	const pass = witnesses.filter((w) => w.status === "PASS").length
	const fail = witnesses.filter((w) => w.status === "FAIL").length
	writeFileSync(
		outPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01",
				workItem: "W1.2 executable identity",
				summary: { total: witnesses.length, pass, fail },
				witnesses,
			},
			null,
			2,
		),
		"utf8",
	)
	process.stdout.write(`executable identity: ${pass} PASS / ${fail} FAIL\n`)
	for (const w of witnesses) {
		process.stdout.write(`  ${w.status} ${w.id} ${w.property}\n`)
	}
	if (fail > 0) process.exitCode = 1
}

const outPathAt = (value: string): string => (value.startsWith("/") ? value : join(process.cwd(), value))

await main()
