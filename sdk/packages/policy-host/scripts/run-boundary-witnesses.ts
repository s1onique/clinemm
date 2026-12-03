/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — W1 boundary witnesses.
 *
 * Executable witnesses against the PROMOTED implementation
 * (`sdk/packages/policy-host/src/transport.ts`).
 *
 * Usage:
 *   bun sdk/packages/policy-host/scripts/run-boundary-witnesses.ts [--out <path>]
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { BoundedEvaluatorTransport, DEFAULT_LIMITS, resolveNodeBinary, validateOutput } from "../src/transport"
import { probeHeapCapEnforcement } from "../src/heap"
import { computeEvaluatorArtifactIdentity } from "../src/artifacts"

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

const VALID_POLICY = `
h.measurementAvailable && h.pressureHigh
  ? (h.experimentActive ? (h.atWorkBoundary ? "COMPACT" : "DEFER") : "COMPACT")
  : "USE_DEFAULT"
`

const STATE = {
	measurementAvailable: true,
	pressureHigh: true,
	experimentActive: false,
	atWorkBoundary: false,
}

/** TRUE when the process with this pid no longer exists. */
const pidGone = (pid: number | undefined): boolean => {
	if (pid === undefined) return false
	try {
		process.kill(pid, 0)
		return false
	} catch {
		return true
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
					"BOUNDARY-WITNESSES.json",
				)

	const transport = new BoundedEvaluatorTransport(DEFAULT_LIMITS)

	// W1-01 a valid policy is admitted and returns the expected decision.
	{
		const compiled = await transport.compile(VALID_POLICY, "compaction")
		const evaluated = await transport.evaluate(VALID_POLICY, "compaction", STATE)
		const ok = compiled.kind === "ADMITTED" && evaluated.kind === "DECISION" && evaluated.value === "COMPACT"
		record(
			"W1-01",
			"a valid policy is admitted and evaluated to the expected decision",
			ok ? "PASS" : "FAIL",
			"child_process_worker",
			ok ? "admitted and evaluated in a bounded child" : "the expected admission/decision did not occur",
			{
				compiled: compiled.kind,
				outputType: compiled.outputType,
				decision: evaluated.kind === "DECISION" ? evaluated.value : null,
				evaluatorMs: evaluated.child.evaluatorMs,
				hostVisibleMs: evaluated.elapsedMs,
			},
		)
	}

	// W1-02 a policy referencing an UNDECLARED field is refused at admission.
	{
		const compiled = await transport.compile('h.notDeclaredField ? "COMPACT" : "USE_DEFAULT"', "compaction")
		const ok = compiled.kind === "REJECTED"
		record(
			"W1-02",
			"an undeclared field reference is refused at admission",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the static type check refused the policy" : "the policy was admitted",
			{ kind: compiled.kind, detail: compiled.detail ?? null },
		)
	}

	// W1-03 a policy whose INFERRED output type is not the declared one is
	// refused at admission.
	{
		const compiled = await transport.compile("h.measurementAvailable", "compaction")
		const ok = compiled.kind === "REJECTED" && compiled.reason === "output_invalid"
		record(
			"W1-03",
			"a declared-output-type mismatch is refused at admission",
			ok ? "PASS" : "FAIL",
			"admission",
			ok ? "the inferred type did not match the declared output type" : "the mismatch was not refused",
			{ kind: compiled.kind, reason: compiled.reason ?? null, inferred: compiled.outputType },
		)
	}

	// W1-04 a pathological COMPILATION is terminated by the enforced budget.
	{
		const deep = `${"(".repeat(4000)}true${")".repeat(4000)}`
		const compiled = await transport.compile(deep, "compaction")
		const ok = compiled.kind === "REJECTED"
		record(
			"W1-04",
			"a pathological compilation is terminated by the enforced budget",
			ok ? "PASS" : "FAIL",
			"child_process_worker",
			ok ? "the compile was refused" : "the compile was not refused",
			{
				kind: compiled.kind,
				reason: compiled.reason ?? null,
				elapsedMs: compiled.elapsedMs,
				childExited: compiled.child.exited,
			},
		)
	}

	// W1-05 a pathological EVALUATION is terminated, and evaluation is proven
	// to have begun.
	//
	// The expression is CATASTROPHIC BACKTRACKING: a literal of N 'a'
	// characters followed by a character that cannot match, against the
	// regex "^(a+)+$". The expression ADMITS cleanly (it is a well-typed
	// string expression), and only its EVALUATION is pathological. That
	// distinction matters: a witness that only used a policy which fails to
	// admit would never exercise the evaluation budget at all.
	{
		const pathological = `"${"a".repeat(30)}!".matches("^(a+)+$") ? "COMPACT" : "USE_DEFAULT"`
		const compiled = await transport.compile(pathological, "compaction")
		const evaluated = await transport.evaluate(pathological, "compaction", STATE)
		const ok =
			compiled.kind === "ADMITTED" &&
			evaluated.kind === "FAILURE" &&
			evaluated.reason === "evaluation_budget_exhausted" &&
			evaluated.evaluationStarted &&
			evaluated.budgetEnforced
		record(
			"W1-05",
			"the evaluation budget is enforced against a running evaluation",
			ok ? "PASS" : "FAIL",
			"child_process_worker",
			ok
				? "the policy admitted, the evaluation began, and the budget was enforced against it"
				: "the pathological evaluation was not terminated by an enforced budget",
			{
				admitted: compiled.kind === "ADMITTED",
				kind: evaluated.kind,
				reason: evaluated.reason ?? null,
				evaluationStarted: evaluated.evaluationStarted,
				budgetEnforced: evaluated.budgetEnforced,
				hostVisibleMs: evaluated.elapsedMs,
				childExited: evaluated.child.exited,
			},
		)
	}

	// W1-06 an input with an UNDECLARED field is refused.
	{
		const evaluated = await transport.evaluate(VALID_POLICY, "compaction", { ...STATE, extra: true })
		const ok = evaluated.kind === "FAILURE" && evaluated.reason === "input_rejected"
		record(
			"W1-06",
			"an input outside the closed schema is refused",
			ok ? "PASS" : "FAIL",
			"host_input_validation",
			ok ? "the closed schema refused the input" : "the input was not refused",
			{ kind: evaluated.kind, reason: evaluated.reason ?? null, detail: evaluated.detail ?? null },
		)
	}

	// W1-07 a runtime output outside the declared output TYPE is refused.
	//
	// The declared output type of the contract is `string`. The transport
	// enforces exactly that, and nothing more: whether a well-typed string
	// is a SEMANTICALLY admissible decision is the HOST's judgement, which
	// the host must be able to make on its own (W3 witnesses that path).
	{
		const notAString = validateOutput("compaction", 42)
		const aString = validateOutput("compaction", "NOT_A_DECISION")
		const ok = !notAString.ok && aString.ok
		record(
			"W1-07",
			"a runtime output outside the declared output type is refused",
			ok ? "PASS" : "FAIL",
			"host_output_validation",
			ok
				? "a non-string output is refused; a well-typed string is passed through for the host to judge"
				: "the runtime output type check did not behave as declared",
			{
				nonStringRejected: !notAString.ok,
				nonStringReason: notAString.reason ?? null,
				wellTypedStringAccepted: aString.ok,
				note: "semantic admissibility is decided by the host (src/invariants.ts guardDecision), witnessed in W3",
			},
		)
	}

	// W1-08 the source size limit is enforced.
	{
		const huge = `"${"x".repeat(DEFAULT_LIMITS.maxSourceBytes + 10)}"`
		const compiled = await transport.compile(huge, "compaction")
		const ok = compiled.kind === "REJECTED" && compiled.reason === "source_too_large"
		record(
			"W1-08",
			"the policy source size limit is enforced before any child is started",
			ok ? "PASS" : "FAIL",
			"host_preflight",
			ok ? "the source was refused" : "the source was not refused",
			{ kind: compiled.kind, reason: compiled.reason ?? null },
		)
	}

	// W1-09 the concurrency bound is enforced.
	{
		const bounded = new BoundedEvaluatorTransport({ ...DEFAULT_LIMITS, maxConcurrentEvaluators: 1 })
		const results = await Promise.all([
			bounded.compile(VALID_POLICY, "compaction"),
			bounded.compile(VALID_POLICY, "compaction"),
		])
		const refused = results.filter((result) => result.reason === "concurrency_limit_exceeded")
		const ok = refused.length >= 1
		record(
			"W1-09",
			"the number of concurrent evaluator children is bounded",
			ok ? "PASS" : "FAIL",
			"host_preflight",
			ok ? "a second concurrent child was refused" : "no concurrent child was refused",
			{ outcomes: results.map((result) => result.reason ?? result.kind) },
		)
		await bounded.dispose()
	}

	// W1-10 every evaluator child was REAPED.
	{
		const records = transport.childRecords
		const allExited = records.every((child) => child.exited)
		const allGone = records.every((child) => pidGone(child.pid))
		const ok = allExited && allGone
		record(
			"W1-10",
			"every evaluator child is reaped",
			ok ? "PASS" : "FAIL",
			"child_process_worker",
			ok ? "no evaluator child is alive" : "an evaluator child is still alive",
			{ children: records.length, allExited, allGone },
		)
	}

	// W1-11 the host stays RESPONSIVE while an evaluation is running.
	{
		const ticks: number[] = []
		let last = performance.now()
		const timer = setInterval(() => {
			const now = performance.now()
			ticks.push(now - last)
			last = now
		}, 5)
		await transport.evaluate(VALID_POLICY, "compaction", STATE)
		clearInterval(timer)
		const largest = Math.max(...ticks)
		const ok = largest < 200
		record(
			"W1-11",
			"the host stays responsive during an evaluation",
			ok ? "PASS" : "FAIL",
			"host_event_loop",
			ok ? "no timer tick exceeded the responsiveness budget" : "the event loop stalled",
			{ ticks: ticks.length, largestStallMs: Number(largest.toFixed(2)) },
		)
	}

	// W1-12 the heap cap is ENFORCED, with a discriminating control and the
	// actual failure cause.
	{
		const heap = await probeHeapCapEnforcement(resolveNodeBinary(), 64)
		record(
			"W1-12",
			"the evaluator heap cap is enforced against a retained-heap allocation",
			heap.enforced ? "PASS" : "FAIL",
			"child_process_worker",
			heap.enforced
				? "the violating child aborted on the heap cap while the control exited cleanly"
				: "the heap cap was not proven enforced",
			{
				violatingExitCode: heap.violatingExitCode,
				controlExitCode: heap.controlExitCode,
				failureCause: heap.failureCause,
				cappedHeapLimitMiB: heap.cappedHeapLimitMiB,
				defaultHeapLimitMiB: heap.defaultHeapLimitMiB,
				classification: heap.classification,
			},
		)
	}

	// W1-13 the evaluator artefact closure is bound, not just an entry point.
	{
		const identity = computeEvaluatorArtifactIdentity()
		const ok = identity.closure.length > 3 && identity.closureDigest.length === 64
		record(
			"W1-13",
			"the evaluator artefact identity covers the whole participating closure",
			ok ? "PASS" : "FAIL",
			"admission_identity",
			ok ? "the closure digest covers every participating module" : "the closure is too small",
			{
				implementation: identity.implementation,
				closureDigest: identity.closureDigest,
				closureEntries: identity.closure.length,
				sample: identity.closure.slice(0, 4),
			},
		)
	}

	// W1-14 disposal leaves no orphaned work.
	{
		const disposable = new BoundedEvaluatorTransport(DEFAULT_LIMITS)
		await disposable.compile(VALID_POLICY, "compaction")
		await disposable.dispose()
		const after = await disposable.compile(VALID_POLICY, "compaction")
		const ok = after.kind === "REJECTED" && after.reason === "cancelled"
		record(
			"W1-14",
			"a disposed transport refuses further work and orphans nothing",
			ok ? "PASS" : "FAIL",
			"host_lifecycle",
			ok ? "the disposed transport refused the call" : "the disposed transport did not refuse the call",
			{ kind: after.kind, reason: after.reason ?? null },
		)
	}

	await transport.dispose()

	const passed = witnesses.filter((witness) => witness.status === "PASS").length
	const failed = witnesses.filter((witness) => witness.status === "FAIL").length
	const payload = {
		act: "ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01",
		phase: "W1",
		subject: "sdk/packages/policy-host (promoted boundary)",
		evaluator: "@marcbachmann/cel-js@8.0.0",
		runtime: resolveNodeBinary(),
		summary: { total: witnesses.length, passed, failed },
		witnesses,
	}
	mkdirSync(dirname(outPath), { recursive: true })
	writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8")
	process.stdout.write(`${JSON.stringify(payload.summary)}\n${outPath}\n`)
	if (failed > 0) process.exitCode = 1
}

if (!existsSync(resolveNodeBinary())) {
	process.stderr.write("no node runtime resolved\n")
	process.exit(2)
}

await main()

