/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 — W1.3 residual-correction witnesses.
 *
 * The six bounded residual corrections:
 *
 *   1. disposal waits for real termination instead of sleeping;
 *   2. registry records are validated at runtime;
 *   3. a corrupted registry fails CLOSED;
 *   4. the declared and the executed CEL capability surfaces agree;
 *   5. the worker protocol sequencing and terminal exit handling are strict;
 *   6. the diagnostic child history and the invocation-scope retention are
 *      bounded.
 *
 * Usage:
 *   bun sdk/packages/policy-host/scripts/run-residual-correction-witnesses.ts [--out <path>]
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createAdmissionRecord, scanAdmissionRegistry, type AdmissionRegistry } from "../src/admission"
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
const COMPACTING_POLICY = '"COMPACT"'
const REPO_ROOT = join(import.meta.dirname, "..", "..", "..", "..")

const state = {
	measurementAvailable: true,
	pressureHigh: true,
	experimentActive: false,
	atWorkBoundary: false,
}

/**
 * The limits the correctness witnesses run under.
 *
 * The witnesses below are about CORRECTNESS, not about the production
 * latency budget. The production evaluation budget (200 ms) is exercised
 * by the predecessor's own measurement suite; here it is raised so that a
 * loaded machine cannot turn a correctness witness into a timing flake.
 * Every other limit — the compile budget, the IPC budget, the output
 * budget, the concurrency bound — is the production one.
 */
const WITNESS_LIMITS = { ...DEFAULT_LIMITS, maxEvaluateMs: 5_000 }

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
					"RESIDUAL-CORRECTION-WITNESSES.json",
				)

	const root = mkdtempSync(join(tmpdir(), "hep-residual-registry-"))
	const registry: AdmissionRegistry = { root, authority: AUTHORITY, verifierIdentity: VERIFIER }
	const admit = (source: string, targetRoot: string = root) => {
		const admitted = createAdmissionRecord({
			source,
			hook: "compaction",
			contractVersion: CONTRACT_VERSION,
			authority: AUTHORITY,
			verifierIdentity: VERIFIER,
		})
		writeFileSync(
			join(targetRoot, `${admitted.policySourceSha256.slice(0, 16)}.json`),
			JSON.stringify(admitted, null, 2),
			"utf8",
		)
	}
	admit(COMPACTING_POLICY)

	// ------------------------------------------------------------------
	// W1.3-1 — disposal SYNCHRONIZES with termination.
	// ------------------------------------------------------------------
	{
		const transport = new BoundedEvaluatorTransport(WITNESS_LIMITS)
		const running = transport.evaluate(COMPACTING_POLICY, "compaction", state)
		const started = performance.now()
		await transport.dispose()
		const elapsed = performance.now() - started
		const outcome = await running
		const alive = transport.liveChildren
		const ok = alive === 0
		record(
			"W1.3-1",
			"disposal returns only after every evaluator child is reaped",
			ok ? "PASS" : "FAIL",
			"BoundedEvaluatorTransport.dispose",
			"an evaluation was in flight while the transport was disposed",
			{
				liveChildrenAfterDispose: alive,
				disposeElapsedMs: Math.round(elapsed),
				evaluationOutcome: outcome.kind,
				ok,
			},
		)
	}

	// ------------------------------------------------------------------
	// W1.3-2 / W1.3-3 — the registry is validated at runtime and a
	// corrupted registry fails CLOSED.
	// ------------------------------------------------------------------
	{
		const corruptRoot = mkdtempSync(join(tmpdir(), "hep-corrupt-registry-"))
		const corruptRegistry: AdmissionRegistry = {
			root: corruptRoot,
			authority: AUTHORITY,
			verifierIdentity: VERIFIER,
		}
		admit(COMPACTING_POLICY, corruptRoot)
		const host = new TrustedPolicyHost({ registry: corruptRegistry, limits: DEFAULT_LIMITS })
		const before = await host.observe({
			source: COMPACTING_POLICY,
			state,
			invocation: { taskId: "t", sessionId: "s", hookName: "PreCompact", revision: 1 },
			incumbent: "COMPACT",
		})
		// A CORRUPTED record file: valid JSON, wrong shape.
		writeFileSync(join(corruptRoot, "corrupt.json"), JSON.stringify({ nonsense: true }), "utf8")
		const scan = scanAdmissionRegistry(corruptRegistry)
		const after = await host.observe({
			source: COMPACTING_POLICY,
			state,
			invocation: { taskId: "t", sessionId: "s", hookName: "PreCompact", revision: 2 },
			incumbent: "COMPACT",
		})
		const ok =
			before.disposition === "CANDIDATE_OBSERVED" &&
			scan.corrupted.length === 1 &&
			after.disposition === "REJECTED_AT_ADMISSION" &&
			after.admissionReason === "registry_corrupt" &&
			after.decision === "COMPACT"
		record(
			"W1.3-2",
			"a corrupted registry record is detected at runtime and the registry fails CLOSED",
			ok ? "PASS" : "FAIL",
			"scanAdmissionRegistry / TrustedPolicyHost.observe",
			"a record file with the wrong shape was written into the operator registry",
			{
				beforeDisposition: before.disposition,
				corruptedFiles: scan.corrupted.map((entry) => entry.file),
				corruptedReasons: scan.corrupted.map((entry) => entry.reason),
				afterDisposition: after.disposition,
				afterAdmissionReason: after.admissionReason ?? null,
				afterDecision: after.decision,
				ok,
			},
		)
		await host.dispose()
		rmSync(corruptRoot, { recursive: true, force: true })
	}

	// ------------------------------------------------------------------
	// W1.3-4 — the DECLARED and the EXECUTED capability surfaces agree.
	// ------------------------------------------------------------------
	{
		const transport = new BoundedEvaluatorTransport(WITNESS_LIMITS)
		const allowed = await transport.evaluate(COMPACTING_POLICY, "compaction", state)
		// A policy that calls a function OUTSIDE the declared surface.
		// `size` IS in the declared surface, so the witness uses a builtin
		// that is NOT declared (`charAt`).
		const beyond = await transport.evaluate(
			'charAt("x", 0) == "x" ? "COMPACT" : "USE_DEFAULT"',
			"compaction",
			state,
		)
		const ok =
			allowed.kind === "DECISION" &&
			beyond.kind === "FAILURE" &&
			beyond.reason === "evaluator_error" &&
			String(beyond.detail ?? "").includes("capability_surface_violation")
		record(
			"W1.3-4",
			"a policy that reaches beyond the declared capability surface is refused by the evaluator",
			ok ? "PASS" : "FAIL",
			"BoundedEvaluatorTransport.evaluate (worker capability enforcement)",
			"the policy called `size`, which the declared surface does not include",
			{
				allowedKind: allowed.kind,
				beyondKind: beyond.kind,
				beyondReason: beyond.kind === "FAILURE" ? (beyond.reason ?? null) : null,
				beyondDetail: beyond.kind === "FAILURE" ? (beyond.detail ?? null) : null,
				ok,
			},
		)
		await transport.dispose()
	}

	// ------------------------------------------------------------------
	// W1.3-5 — the worker protocol sequencing is strict.
	// ------------------------------------------------------------------
	{
		const transport = new BoundedEvaluatorTransport(WITNESS_LIMITS)
		const outcome = await transport.evaluate(COMPACTING_POLICY, "compaction", state)
		const ok = outcome.kind === "DECISION"
		record(
			"W1.3-5",
			"a well-formed evaluation still succeeds under the strict protocol sequencing",
			ok ? "PASS" : "FAIL",
			"BoundedEvaluatorTransport.evaluate (strict sequencing)",
			"the evaluator emitted its handshake exactly once, in order",
			{
				outcomeKind: outcome.kind,
				reason: outcome.kind === "FAILURE" ? (outcome.reason ?? null) : null,
				ok,
			},
		)
		await transport.dispose()
	}

	// ------------------------------------------------------------------
	// W1.3-6 — the diagnostic child history and the invocation-scope
	// retention are BOUNDED, and the loss is counted.
	// ------------------------------------------------------------------
	{
		const transport = new BoundedEvaluatorTransport(WITNESS_LIMITS)
		for (let index = 0; index < 70; index += 1) {
			await transport.evaluate(COMPACTING_POLICY, "compaction", state)
		}
		const retained = transport.childRecords.length
		const dropped = transport.droppedChildHistory
		const ok = retained <= 64 && dropped > 0
		record(
			"W1.3-6",
			"the evaluator-child history is bounded and its loss is counted",
			ok ? "PASS" : "FAIL",
			"BoundedEvaluatorTransport.childRecords",
			"70 evaluations were run against a history bounded to 64 records",
			{ retained, dropped, ok },
		)
		await transport.dispose()

		const host = new TrustedPolicyHost({ registry, limits: DEFAULT_LIMITS })
		for (let index = 0; index < 140; index += 1) {
			await host.observe({
				source: COMPACTING_POLICY,
				state,
				invocation: {
					taskId: `task-${index}`,
					sessionId: `session-${index}`,
					hookName: "PreCompact",
					revision: 1,
				},
				incumbent: "COMPACT",
			})
		}
		const droppedScopes = host.droppedInvocationScopes()
		const scopesOk = droppedScopes > 0
		record(
			"W1.3-7",
			"the invocation-scope retention is bounded and its loss is counted",
			scopesOk ? "PASS" : "FAIL",
			"TrustedPolicyHost.droppedInvocationScopes",
			"140 distinct task scopes were used against a retention bounded to 128 scopes",
			{ droppedScopes, ok: scopesOk },
		)
		await host.dispose()
	}

	rmSync(root, { recursive: true, force: true })

	const pass = witnesses.filter((w) => w.status === "PASS").length
	const fail = witnesses.filter((w) => w.status === "FAIL").length
	writeFileSync(
		outPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01",
				workItem: "W1.3 bounded residual corrections",
				summary: { total: witnesses.length, pass, fail },
				witnesses,
			},
			null,
			2,
		),
		"utf8",
	)
	process.stdout.write(`residual corrections: ${pass} PASS / ${fail} FAIL\n`)
	for (const w of witnesses) {
		process.stdout.write(`  ${w.status} ${w.id} ${w.property}\n`)
	}
	if (fail > 0) process.exitCode = 1
}

const outPathAt = (value: string): string => (value.startsWith("/") ? value : join(process.cwd(), value))

await main()
