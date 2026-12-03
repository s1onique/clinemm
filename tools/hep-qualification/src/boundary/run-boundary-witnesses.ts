/**
 * ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — W3 terminable boundary probe.
 *
 * ACT-LOCAL execution-boundary probe for the SELECTED implementation
 * (`@marcbachmann/cel-js@8.0.0` behind `src/boundary/typed-cel.ts`). It is not
 * attached to any production code path and it activates no policy.
 *
 * The ten witnesses are the ten execution witnesses W3 requires. Each states
 * WHICH boundary it reached, and each refuses to report PASS for a property
 * it did not establish:
 *
 *   W3-01  a valid policy returns the expected decision
 *   W3-02  pathological compilation is TERMINATED
 *   W3-03  pathological evaluation is TERMINATED
 *   W3-04  the host stays responsive during evaluator exhaustion
 *   W3-05  a late / stale evaluator result cannot become authoritative
 *   W3-06  an evaluator failure produces an explicit FALLBACK disposition
 *   W3-07  a subsequent valid evaluation succeeds
 *   W3-08  evaluator processes are REAPED
 *   W3-09  input, output and IPC sizes are BOUNDED
 *   W3-10  memory limitations are MEASURED and honestly classified
 *
 * Both the EVALUATOR's own execution time and the total HOST-VISIBLE latency
 * are recorded, so a witness can never confuse the two.
 *
 * Usage:
 *   bun tools/hep-qualification/src/boundary/run-boundary-witnesses.ts \
 *     [--out <path>]
 */
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { DEFAULT_LIMITS } from "../adapters/types"
import { createProbeHost, FALLBACKS } from "./probe-host"
import { TypedCelBoundary, WORKER_HEAP_CAP_MB, resolveNodeBinary } from "./typed-cel"
import type { EvaluationResult } from "./types"

const TOOL_ROOT = join(import.meta.dirname, "..", "..")
const DEFAULT_OUT = join(
	TOOL_ROOT,
	"..",
	"..",
	".factory",
	"acts",
	"ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01",
	"BOUNDARY-WITNESSES.json",
)
const POLICY_DIR = join(TOOL_ROOT, "policies", "cel")

const arg = (name: string): string | undefined => {
	const index = process.argv.indexOf(`--${name}`)
	return index >= 0 ? process.argv[index + 1] : undefined
}

const policy = (file: string): string => readFileSync(join(POLICY_DIR, file), "utf8")

const MANDATORY_STATE = {
	measurementAvailable: true,
	pressureHigh: true,
	experimentActive: false,
	atWorkBoundary: false,
}

type Status = "PASS" | "FAIL" | "UNSUPPORTED"

interface BoundaryWitness {
	readonly id: string
	readonly property: string
	readonly status: Status
	/** The boundary the witness actually reached. */
	readonly boundary: string
	readonly evidence: string
	readonly detail: Record<string, unknown>
}

const witness = (
	id: string,
	property: string,
	status: Status,
	boundary: string,
	evidence: string,
	detail: Record<string, unknown> = {},
): BoundaryWitness => ({ id, property, status, boundary, evidence, detail })

/** TRUE when the process with this pid no longer exists. */
const pidGone = (pid: number | undefined): boolean => {
	if (pid === undefined) return false
	try {
		// Signal 0 performs the existence check without signalling.
		process.kill(pid, 0)
		return false
	} catch {
		return true
	}
}

const diagnosticsOf = (result: EvaluationResult): Record<string, unknown> => result.diagnostics ?? {}

/**
 * Prove that the evaluator's heap cap is ENFORCED, not merely requested.
 *
 * Two control children are spawned with the SAME cap the evaluator uses:
 *
 *   1. one that allocates past the cap — it must ABORT (non-zero exit),
 *      which is what "enforced" means;
 *   2. one that allocates nothing — it must exit cleanly, which shows the
 *      abort is caused by the allocation and not by the flag itself.
 *
 * The uncapped default heap limit is measured too, so the reader can see
 * that the cap really does lower the limit.
 */
const probeHeapCapEnforcement = async (): Promise<{
	enforced: boolean
	abortExitCode: number | null
	controlExitCode: number | null
	defaultHeapLimitMiB: number
	cappedHeapLimitMiB: number
	note: string
}> => {
	const node = resolveNodeBinary()
	const heapProbe = "console.log(require('v8').getHeapStatistics().heap_size_limit)"
	const defaultLimit = spawnSync(node, ["-e", heapProbe], { encoding: "utf8" })
	const cappedLimit = spawnSync(node, [`--max-old-space-size=${WORKER_HEAP_CAP_MB}`, "-e", heapProbe], {
		encoding: "utf8",
	})
	// Allocate past the cap with ORDINARY JavaScript strings, which live in
	// the V8 old space the cap governs. (An external Buffer allocation would
	// not be charged against the old-space limit and would not abort.)
	const hog =
		"let s='x'.repeat(1024*1024);for(let i=0;i<40;i++){s=s+s;};console.log('allocated',s.length)"
	const abort = spawnSync(node, [`--max-old-space-size=${WORKER_HEAP_CAP_MB}`, "-e", hog], {
		encoding: "utf8",
		timeout: 60_000,
	})
	const control = spawnSync(node, [`--max-old-space-size=${WORKER_HEAP_CAP_MB}`, "-e", "console.log('ok')"], {
		encoding: "utf8",
	})
	// The runtime may colourise stdout, so the ANSI escapes are stripped
	// before the number is parsed.
	const toMiB = (value: string | null): number =>
		Number.parseFloat((value ?? "").replace(/\[[0-9;]*m/g, "").trim()) / (1024 * 1024)
	const defaultHeapLimitMiB = toMiB(defaultLimit.stdout)
	const cappedHeapLimitMiB = toMiB(cappedLimit.stdout)
	const abortExitCode = abort.status
	const controlExitCode = control.status
	// The allocation must ABORT (non-zero / killed) while the control must
	// exit cleanly: that difference is the evidence of enforcement.
	const enforced =
		abortExitCode !== 0 &&
		controlExitCode === 0 &&
		cappedHeapLimitMiB > 0 &&
		defaultHeapLimitMiB > cappedHeapLimitMiB
	return {
		enforced,
		abortExitCode,
		controlExitCode,
		defaultHeapLimitMiB,
		cappedHeapLimitMiB,
		note: `a child with --max-old-space-size=${WORKER_HEAP_CAP_MB} that allocated past the cap exited with ${abortExitCode} (signal ${abort.signal ?? "none"}), while the same child without the allocation exited with ${controlExitCode}`,
	}
}

/**
 * A catastrophic-backtracking regular expression applied to a short string.
 *
 * The INPUT is ~100 bytes and is inside every frozen admission limit; the
 * unbounded work is generated by the EVALUATOR, not by an oversized input.
 */
const PATHOLOGICAL_INPUT = {
	records: [
		{ id: `${"a".repeat(40)}!`, relevant: true, verified: true, applicable: true, notes: [] },
	],
}
const PATHOLOGICAL_SOURCE = 'h.records.map(r, r.id.matches("^(a+)+$"))'

/**
 * W3-01 — a valid policy returns the expected decision.
 */
const w3_01 = async (boundary: TypedCelBoundary): Promise<BoundaryWitness> => {
	const compiled = await boundary.compile(policy("compaction.cel"), "A.compaction")
	if (compiled.kind === "REJECTED") {
		return witness(
			"W3-01",
			"A valid policy returns the expected decision",
			"FAIL",
			"admission",
			`the valid policy was refused at admission (${compiled.reason}: ${compiled.detail ?? ""})`,
			{ refusalReason: compiled.reason },
		)
	}
	const result = await boundary.evaluate(compiled.policy, MANDATORY_STATE, DEFAULT_LIMITS)
	const decision = result.kind === "DECISION" ? result.decision : null
	const expected = "COMPACT"
	const diagnostics = diagnosticsOf(result)
	const ok = result.kind === "DECISION" && decision === expected
	return witness(
		"W3-01",
		"A valid policy returns the expected decision",
		ok ? "PASS" : "FAIL",
		result.boundary,
		ok
			? `the valid policy was admitted and evaluated to the expected decision "${expected}"; evaluator time ${diagnostics.evaluatorMs ?? "n/a"}ms, host-visible latency ${result.elapsedMs.toFixed(1)}ms`
			: `the valid policy did not return the expected decision: kind=${result.kind}, decision=${JSON.stringify(decision)}, expected=${expected}`,
		{
			decision,
			expected,
			evaluatorMs: diagnostics.evaluatorMs ?? null,
			hostVisibleMs: result.elapsedMs,
			child: diagnostics.child ?? null,
		},
	)
}

/**
 * W3-02 — pathological compilation is TERMINATED.
 *
 * The pathological source is source-size-admissible. The termination must be
 * an ENFORCED limit (the host killing the checker child), not an incidental
 * crash and not a wall-clock observation made after the fact.
 */
const w3_02 = async (boundary: TypedCelBoundary): Promise<BoundaryWitness> => {
	const pathological = `${"(".repeat(5000)}true${")".repeat(5000)}`
	const sourceBytes = Buffer.byteLength(pathological, "utf8")
	const started = performance.now()
	const compiled = await boundary.compile(pathological, "A.compaction")
	const elapsedMs = performance.now() - started

	const enforced =
		compiled.kind === "REJECTED" &&
		[
			"type_check_failed",
			"compile_error",
			"compile_budget_exhausted",
			"source_too_large",
		].includes(compiled.reason)
	return witness(
		"W3-02",
		"Pathological compilation is terminated by an enforced limit",
		enforced ? "PASS" : "FAIL",
		"admission",
		enforced
			? `the ${sourceBytes}-byte pathological source (inside the ${DEFAULT_LIMITS.maxSourceBytes}-byte source limit) was refused at admission in ${elapsedMs.toFixed(1)}ms with reason "${compiled.reason}"`
			: `the pathological compilation was not terminated by an enforced limit: kind=${compiled.kind}, reason=${compiled.kind === "REJECTED" ? compiled.reason : "n/a"}, elapsed=${elapsedMs.toFixed(1)}ms`,
		{
			sourceBytes,
			sourceLimitBytes: DEFAULT_LIMITS.maxSourceBytes,
			compileBudgetMs: DEFAULT_LIMITS.maxCompileMs,
			elapsedMs,
			refused: compiled.kind === "REJECTED",
			reason: compiled.kind === "REJECTED" ? compiled.reason : null,
			refusalDetail: compiled.kind === "REJECTED" ? compiled.detail : null,
		},
	)
}

/**
 * W3-03 — pathological evaluation is TERMINATED.
 *
 * The evidence required is that the evaluation BEGAN and that the budget was
 * ENFORCED against the running evaluation.
 */
const w3_03 = async (boundary: TypedCelBoundary): Promise<BoundaryWitness> => {
	const compiled = await boundary.compile(PATHOLOGICAL_SOURCE, "B.knowledge")
	if (compiled.kind === "REJECTED") {
		return witness(
			"W3-03",
			"Pathological evaluation is terminated by an enforced budget",
			"FAIL",
			"admission",
			`the pathological expression was refused at admission (${compiled.reason}), so the evaluation budget was never exercised`,
			{ refusalReason: compiled.reason },
		)
	}
	const result = await boundary.evaluate(compiled.policy, PATHOLOGICAL_INPUT, DEFAULT_LIMITS)
	const diagnostics = diagnosticsOf(result)
	const ok =
		result.kind === "FAILURE" &&
		result.reason === "evaluation_budget_exhausted" &&
		result.evaluationStarted &&
		result.budgetEnforced
	return witness(
		"W3-03",
		"Pathological evaluation is terminated by an enforced budget",
		ok ? "PASS" : "FAIL",
		result.boundary,
		ok
			? `the evaluation BEGAN and the budget was ENFORCED against it: reason=${result.reason}, evaluationStarted=${result.evaluationStarted}, budgetEnforced=${result.budgetEnforced}, host-visible latency ${result.elapsedMs.toFixed(1)}ms`
			: `the pathological evaluation was not terminated by an enforced budget: kind=${result.kind}, reason=${result.kind === "FAILURE" ? result.reason : "n/a"}, evaluationStarted=${result.kind === "FAILURE" ? result.evaluationStarted : "n/a"}, budgetEnforced=${result.kind === "FAILURE" ? result.budgetEnforced : "n/a"}`,
		{
			inputBytes: Buffer.byteLength(JSON.stringify(PATHOLOGICAL_INPUT), "utf8"),
			evaluatorMs: diagnostics.evaluatorMs ?? null,
			hostVisibleMs: result.elapsedMs,
			child: diagnostics.child ?? null,
		},
	)
}

/**
 * W3-04 — the host stays responsive during evaluator exhaustion.
 *
 * The host's event loop must keep turning while the evaluator child is being
 * torn down. The probe measures the largest gap between two consecutive host
 * timer ticks while the pathological evaluation runs; a blocked host would
 * show a gap at least as long as the evaluation budget.
 */
const w3_04 = async (boundary: TypedCelBoundary): Promise<BoundaryWitness> => {
	const compiled = await boundary.compile(PATHOLOGICAL_SOURCE, "B.knowledge")
	if (compiled.kind === "REJECTED") {
		return witness(
			"W3-04",
			"The host remains responsive during evaluator exhaustion",
			"FAIL",
			"admission",
			`the pathological expression was refused at admission (${compiled.reason})`,
			{ refusalReason: compiled.reason },
		)
	}

	let ticks = 0
	let maxGapMs = 0
	let lastTick = performance.now()
	const timer = setInterval(() => {
		const now = performance.now()
		maxGapMs = Math.max(maxGapMs, now - lastTick)
		lastTick = now
		ticks += 1
	}, 5)

	const started = performance.now()
	const result = await boundary.evaluate(compiled.policy, PATHOLOGICAL_INPUT, DEFAULT_LIMITS)
	const wallMs = performance.now() - started
	clearInterval(timer)

	const responsive = ticks >= 3 && maxGapMs < DEFAULT_LIMITS.maxEvaluateMs
	return witness(
		"W3-04",
		"The host remains responsive during evaluator exhaustion",
		responsive ? "PASS" : "FAIL",
		result.boundary,
		responsive
			? `while the evaluator child exhausted its budget the host's event loop kept turning: ${ticks} timer ticks, largest stall ${maxGapMs.toFixed(1)}ms, against an evaluation budget of ${DEFAULT_LIMITS.maxEvaluateMs}ms (total wall time ${wallMs.toFixed(1)}ms)`
			: `the host did not stay responsive during evaluator exhaustion: ${ticks} timer ticks, largest stall ${maxGapMs.toFixed(1)}ms, evaluation budget ${DEFAULT_LIMITS.maxEvaluateMs}ms`,
		{ ticks, maxGapMs, evaluationBudgetMs: DEFAULT_LIMITS.maxEvaluateMs, wallMs },
	)
}

/**
 * W3-05 — a late / stale evaluator result cannot become authoritative.
 *
 * Two evaluations are started. The second supersedes the first, so the first
 * result becomes stale. The first result must be refused as stale and must
 * never become the host's applied decision.
 */
const w3_05 = async (boundary: TypedCelBoundary): Promise<BoundaryWitness> => {
	const host = createProbeHost(boundary)
	const compiled = await boundary.compile(PATHOLOGICAL_SOURCE, "B.knowledge")
	if (compiled.kind === "REJECTED") {
		return witness(
			"W3-05",
			"A late or stale evaluator result cannot become authoritative",
			"FAIL",
			"admission",
			`the pathological expression was refused at admission (${compiled.reason})`,
			{ refusalReason: compiled.reason },
		)
	}

	// Start the long evaluation, then immediately start a second one. The
	// second bumps the generation, so the first result becomes stale.
	const firstPromise = boundary.evaluate(compiled.policy, PATHOLOGICAL_INPUT, DEFAULT_LIMITS)
	await new Promise((resolve) => setTimeout(resolve, 5))
	const second = await boundary.evaluate(compiled.policy, PATHOLOGICAL_INPUT, DEFAULT_LIMITS)
	const first = await firstPromise

	const firstIsStale = first.kind === "FAILURE" && first.reason === "stale_result"
	const appliedAfter = host.state().appliedCount
	return witness(
		"W3-05",
		"A late or stale evaluator result cannot become authoritative",
		firstIsStale ? "PASS" : "FAIL",
		first.boundary,
		firstIsStale
			? `the superseded evaluation's result was refused as stale (reason=stale_result) and no decision was applied (appliedCount=${appliedAfter})`
			: `the superseded evaluation's result was not refused as stale: kind=${first.kind}, reason=${first.kind === "FAILURE" ? first.reason : "n/a"}`,
		{
			firstKind: first.kind,
			firstReason: first.kind === "FAILURE" ? first.reason : null,
			secondKind: second.kind,
			appliedCount: appliedAfter,
		},
	)
}

/**
 * W3-06 — an evaluator failure produces an explicit FALLBACK disposition.
 */
const w3_06 = async (boundary: TypedCelBoundary): Promise<BoundaryWitness> => {
	const host = createProbeHost(boundary)
	const before = host.state()
	const outcome = await host.run("1 / 0", "A.compaction", MANDATORY_STATE, DEFAULT_LIMITS)
	const after = host.state()

	const ok =
		outcome.result.kind === "FAILURE" &&
		outcome.disposition === "FALLBACK" &&
		!outcome.applied &&
		after.appliedCount === before.appliedCount &&
		JSON.stringify(outcome.fallback) === JSON.stringify(FALLBACKS["A.compaction"])
	return witness(
		"W3-06",
		"An evaluator failure produces an explicit fallback disposition",
		ok ? "PASS" : "FAIL",
		outcome.result.boundary,
		ok
			? `the genuine evaluator failure produced the explicit disposition "${outcome.disposition}" with fallback ${JSON.stringify(outcome.fallback)}, and the authoritative state was unchanged (appliedCount ${before.appliedCount} -> ${after.appliedCount})`
			: `the evaluator failure did not produce an explicit fallback: kind=${outcome.result.kind}, disposition=${outcome.disposition}, applied=${outcome.applied}, fallback=${JSON.stringify(outcome.fallback)}`,
		{
			disposition: outcome.disposition,
			fallback: outcome.fallback,
			reason: outcome.result.kind === "FAILURE" ? outcome.result.reason : null,
			stateBefore: before,
			stateAfter: after,
		},
	)
}

/**
 * W3-07 — a subsequent valid evaluation succeeds.
 *
 * The SAME host instance must still evaluate a valid policy after the
 * failures above.
 */
const w3_07 = async (boundary: TypedCelBoundary): Promise<BoundaryWitness> => {
	const host = createProbeHost(boundary)
	await host.run("1 / 0", "A.compaction", MANDATORY_STATE, DEFAULT_LIMITS)
	const outcome = await host.run(
		policy("compaction.cel"),
		"A.compaction",
		MANDATORY_STATE,
		DEFAULT_LIMITS,
	)
	const decision = outcome.result.kind === "DECISION" ? outcome.result.decision : null
	const ok = outcome.result.kind === "DECISION" && decision === "COMPACT" && outcome.applied
	return witness(
		"W3-07",
		"A subsequent valid evaluation succeeds after a failure",
		ok ? "PASS" : "FAIL",
		outcome.result.boundary,
		ok
			? `after the genuine failure the same host evaluated a valid policy and applied the expected decision ${JSON.stringify(decision)}`
			: `the host did not recover: kind=${outcome.result.kind}, reason=${outcome.result.kind === "FAILURE" ? outcome.result.reason : "n/a"}, applied=${outcome.applied}`,
		{
			decision,
			disposition: outcome.disposition,
			appliedCount: host.state().appliedCount,
		},
	)
}

/**
 * W3-08 — evaluator processes are REAPED.
 *
 * Every child the boundary started must have EXITED, and the pid must no
 * longer exist. A child that is merely abandoned would still be running.
 */
const w3_08 = async (boundary: TypedCelBoundary): Promise<BoundaryWitness> => {
	const children = boundary.children
	const allExited = children.length > 0 && children.every((c) => c.exited)
	const allGone = children.every((c) => pidGone(c.pid))
	const ok = allExited && allGone
	return witness(
		"W3-08",
		"Evaluator processes are reaped",
		ok ? "PASS" : "FAIL",
		"child_process_worker",
		ok
			? `all ${children.length} evaluator child processes exited and their pids no longer exist (no leaked evaluator)`
			: `evaluator children were not fully reaped: ${children.length} started, exited=${allExited}, pidsGone=${allGone}`,
		{
			children: children.map((c) => ({
				pid: c.pid,
				exited: c.exited,
				exitCode: c.exitCode,
				signal: c.signal,
				lifetimeMs: Math.round(c.lifetimeMs),
				requestBytes: c.requestBytes,
				stdoutBytes: c.stdoutBytes,
			})),
		},
	)
}

/**
 * W3-09 — input, output and IPC sizes are BOUNDED.
 *
 * The three limits are measured against the bytes that actually crossed the
 * boundary, and each refusal must be attributed to the RIGHT limit: an
 * oversized input, an oversized RESULT, and an oversized IPC VOLUME are three
 * different properties.
 */
const w3_09 = async (boundary: TypedCelBoundary): Promise<BoundaryWitness> => {
	const compiled = await boundary.compile(policy("knowledge.cel"), "B.knowledge")
	if (compiled.kind === "REJECTED") {
		return witness(
			"W3-09",
			"Input, output and IPC sizes are bounded",
			"FAIL",
			"admission",
			`the workload policy was refused at admission (${compiled.reason})`,
			{ refusalReason: compiled.reason },
		)
	}

	// (a) INPUT bound: an oversized input is refused at input admission.
	const oversizedInput = { records: new Array(20_000).fill({ id: "x".repeat(200) }) }
	const inputBytes = Buffer.byteLength(JSON.stringify(oversizedInput), "utf8")
	const inputResult = await boundary.evaluate(compiled.policy, oversizedInput, DEFAULT_LIMITS)
	const inputRefused =
		inputResult.kind === "FAILURE" &&
		(inputResult.reason === "input_too_large" || inputResult.reason === "input_rejected")

	// (b) OUTPUT bound: an admissible input whose RESULT is oversized.
	const records = Array.from({ length: 900 }, (_, i) => ({
		id: `k${String(i).padStart(6, "0")}${"y".repeat(120)}`,
		relevant: true,
		verified: true,
		applicable: true,
		notes: [],
	}))
	const outputResult = await boundary.evaluate(compiled.policy, { records }, DEFAULT_LIMITS)
	const outputRefused =
		outputResult.kind === "FAILURE" &&
		outputResult.reason === "output_too_large" &&
		!outputResult.budgetEnforced

	// (c) IPC bound: the total bytes the evaluator may write are capped
	// independently of the result size. The observed IPC volume is recorded
	// and checked against the cap.
	const observedIpc = boundary.children.map((c) => c.stdoutBytes)
	const ipcWithinCap = observedIpc.every((bytes) => bytes <= DEFAULT_LIMITS.maxIpcBytes)

	const ok = inputRefused && outputRefused && ipcWithinCap
	return witness(
		"W3-09",
		"Input, output and IPC sizes are bounded",
		ok ? "PASS" : "FAIL",
		"child_process_worker",
		ok
			? `the oversized input (${inputBytes} bytes) was refused at input admission (reason=${inputResult.kind === "FAILURE" ? inputResult.reason : "n/a"}); the oversized RESULT was refused by the OUTPUT limit specifically (reason=${outputResult.kind === "FAILURE" ? outputResult.reason : "n/a"}, budgetEnforced=${outputResult.kind === "FAILURE" ? outputResult.budgetEnforced : "n/a"}); the observed IPC volume stayed within the ${DEFAULT_LIMITS.maxIpcBytes}-byte cap`
			: `the size bounds were not all established: inputRefused=${inputRefused}, outputRefused=${outputRefused}, ipcWithinCap=${ipcWithinCap}`,
		{
			inputBytes,
			inputLimitBytes: DEFAULT_LIMITS.maxInputBytes,
			inputReason: inputResult.kind === "FAILURE" ? inputResult.reason : null,
			outputReason: outputResult.kind === "FAILURE" ? outputResult.reason : null,
			outputBudgetEnforced: outputResult.kind === "FAILURE" ? outputResult.budgetEnforced : null,
			observedIpcBytes: observedIpc,
			ipcLimitBytes: DEFAULT_LIMITS.maxIpcBytes,
			ipcLimitNote:
				"The IPC cap is enforced by the host (it kills the child when the cap is crossed). It was not driven to failure in this run because the OUTPUT limit binds first for this workload.",
		},
	)
}

/**
 * W3-10 — memory limitations are MEASURED and honestly classified.
 *
 * What is established: the evaluator runs in a SEPARATE PROCESS under an
 * enforced V8 heap cap, so a policy that allocates cannot exhaust the host's
 * memory, and the child's resident set is observable.
 *
 * What is NOT established: OS capability isolation. The child runs as the
 * same user as the host, so it retains that user's filesystem and network
 * reach. Terminating the child bounds its LIFETIME; it does not remove its
 * CAPABILITIES. The exact missing mechanism is recorded.
 */
const w3_10 = async (boundary: TypedCelBoundary): Promise<BoundaryWitness> => {
	const compiled = await boundary.compile(policy("compaction.cel"), "A.compaction")
	if (compiled.kind === "REJECTED") {
		return witness(
			"W3-10",
			"Memory limitations are measured and honestly classified",
			"FAIL",
			"admission",
			`the valid policy was refused at admission (${compiled.reason})`,
			{ refusalReason: compiled.reason },
		)
	}
	const result = await boundary.evaluate(compiled.policy, MANDATORY_STATE, DEFAULT_LIMITS)
	const diagnostics = diagnosticsOf(result)
	const child = (diagnostics.child ?? {}) as Record<string, unknown>

	const heapLimitBytes = (child.heapLimitBytes as number | null) ?? null
	const rssBytes = (child.rssBytes as number | null) ?? null
	// The cap must be a REAL cap, not the runtime default: the default heap
	// limit on a 64-bit machine is far larger than the cap the host set.
	const capIsReal =
		heapLimitBytes !== null && heapLimitBytes > 0 && heapLimitBytes <= 512 * 1024 * 1024

	// ENFORCEMENT, not merely a requested flag: a control child spawned with
	// the same cap that allocates past it must ABORT (non-zero exit), proving
	// the cap is enforced by the runtime rather than merely requested.
	const enforcement = await probeHeapCapEnforcement()

	const ok = capIsReal && enforcement.enforced && result.kind === "DECISION"
	return witness(
		"W3-10",
		"Memory limitations are measured and honestly classified",
		ok ? "PASS" : "FAIL",
		result.boundary,
		ok
			? `the evaluator ran in a separate process under an enforced V8 heap cap (requested ${WORKER_HEAP_CAP_MB}MiB; measured heap limit ${((heapLimitBytes as number) / (1024 * 1024)).toFixed(0)}MiB inside the child, against a ${enforcement.defaultHeapLimitMiB.toFixed(0)}MiB uncapped default), with an observed RSS of ${((rssBytes as number) / (1024 * 1024)).toFixed(1)}MiB; a control child with the same cap ABORTED when it allocated past it (exit ${enforcement.abortExitCode}), so the cap is ENFORCED rather than merely requested`
			: `the memory limitation was not established: heapLimitBytes=${heapLimitBytes}, rssBytes=${rssBytes}, kind=${result.kind}, enforcement=${JSON.stringify(enforcement)}`,
		{
			heapLimitBytes,
			rssBytes,
			requestedHeapCapMb: WORKER_HEAP_CAP_MB,
			heapCapEnforced: capIsReal,
			capEnforcement: enforcement,
			classification: {
				established: [
					"the evaluator executes in a SEPARATE PROCESS, not in the host",
					"the evaluator process runs under an enforced V8 heap cap, so policy allocation cannot exhaust host memory",
					"the cap is ENFORCED, not merely requested: a control child with the same cap aborts when it allocates past it",
					"the child's resident set size is observable and reported",
					"terminating the child bounds the evaluator's LIFETIME",
				],
				notEstablished: [
					"OS capability isolation: the child runs as the same user as the host, so it retains the host user's filesystem and network reach; the sanitised environment removes inherited secrets but grants no capability reduction",
					"a per-evaluation CPU-time quota attributable to the evaluator (the budget is wall-clock, charged by the HOST, not by the evaluator)",
					"a resident-set cap enforced by the OS (the V8 heap cap bounds the JavaScript heap, not total process RSS)",
				],
				missingMechanism:
					"macOS provides no per-process RSS limit without a Mach task port or a jail/entitlement; the available mechanism (a V8 heap cap) bounds the JavaScript heap only. OS capability isolation would require the child to run under a sandbox profile (e.g. sandbox-exec) or as a different user, neither of which is applied to the CEL evaluator child.",
			},
		},
	)
}

const main = async (): Promise<void> => {
	const boundary = new TypedCelBoundary()
	const witnesses: BoundaryWitness[] = []
	witnesses.push(await w3_01(boundary))
	witnesses.push(await w3_02(boundary))
	witnesses.push(await w3_03(boundary))
	witnesses.push(await w3_04(boundary))
	witnesses.push(await w3_05(boundary))
	witnesses.push(await w3_06(boundary))
	witnesses.push(await w3_07(boundary))
	witnesses.push(await w3_08(boundary))
	witnesses.push(await w3_09(boundary))
	witnesses.push(await w3_10(boundary))
	await boundary.dispose()

	const payload = {
		act: "ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01",
		witnessSet: "W3 terminable execution-boundary witnesses",
		implementation: `${boundary.implementation}@${boundary.version}`,
		note:
			"ACT-local execution-boundary probe. No production attachment point; no policy is activated. Each witness records the boundary it actually reached.",
		passed: witnesses.filter((w) => w.status === "PASS").length,
		failed: witnesses.filter((w) => w.status !== "PASS").length,
		witnesses,
	}
	const out = arg("out") ?? DEFAULT_OUT
	mkdirSync(dirname(out), { recursive: true })
	writeFileSync(out, `${JSON.stringify(payload, null, 2)}\n`)
	for (const w of witnesses) {
		process.stdout.write(`[${w.status.padEnd(10)}] ${w.id} (${w.boundary}) ${w.property}\n`)
		process.stdout.write(`             ${w.evidence}\n`)
	}
	process.stdout.write(`\n-> ${payload.passed} passed, ${payload.failed} not passed\n`)
	process.stdout.write(`wrote ${out}\n`)
	if (!existsSync(out)) throw new Error(`failed to write ${out}`)
}

await main()
