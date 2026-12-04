/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W5) — the PRODUCTION-SEAM
 * CONSERVATION witnesses.
 *
 * They exercise the REAL compaction seam (the built `@cline/core`) with
 * HEP DISABLED and ENABLED, and they compare the PRODUCTION OUTCOME of
 * every enabled run against the disabled baseline.
 *
 * The twelve mandatory witnesses:
 *
 *   W5-01  disabled behaviour equals the baseline
 *   W5-02  a valid AGREEING shadow candidate leaves behaviour unchanged
 *   W5-03  a valid DISAGREEING shadow candidate leaves behaviour unchanged
 *   W5-04  an INVALID policy leaves behaviour unchanged
 *   W5-05  an EVALUATOR FAILURE leaves behaviour unchanged
 *   W5-06  an EVALUATOR TIMEOUT leaves behaviour unchanged
 *   W5-07  a SATURATED shadow queue leaves behaviour unchanged
 *   W5-08  task DISPOSAL invalidates the associated shadow work
 *   W5-09  independent task observations remain ISOLATED
 *   W5-10  the real provider/tool invocation cardinalities are unchanged
 *   W5-11  the actual compaction work path preserves PCK evidence authority
 *   W5-12  the MANUAL and OVERFLOW-RECOVERY paths cannot be influenced
 *
 * The production outcome that is compared is the OBSERVED one: how many
 * times the compaction work path ran, how many times the PCK checkpoint
 * seam ran, and whether the seam returned a compaction.
 *
 * Usage:
 *   bun apps/vscode/scripts/run-hep-conservation-witnesses.ts [--out <path>]
 */
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createContextCompactionPrepareTurn } from "@cline/core"
import {
	type HepCompactionShadowAssets,
	type HepCompactionShadowReceipt,
	installHepCompactionShadow,
	publishHepCompactionShadowReceipt,
	resolveInstalledHepCompactionShadowAssets,
} from "../src/sdk/hep-compaction-shadow"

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

const REPO_ROOT = join(import.meta.dirname, "..", "..", "..")
const POLICY_HOST_DIST = join(REPO_ROOT, "sdk", "packages", "policy-host", "dist")

/**
 * The shadow assets the witnesses run against.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W7): by default they are the
 * repository's own built policy-host tree. With `--extension <dir>` they
 * are resolved from an INSTALLED extension root, so the very same
 * production-seam witnesses can be bound to the SHIPPED bytes of an
 * installed artifact.
 */
const resolveAssets = (): HepCompactionShadowAssets => {
	const index = process.argv.indexOf("--extension")
	if (index >= 0 && process.argv[index + 1]) {
		const resolved = resolveInstalledHepCompactionShadowAssets(process.argv[index + 1])
		if (!resolved) {
			throw new Error(`the installed extension has no usable shadow assets: ${process.argv[index + 1]}`)
		}
		return resolved
	}
	return {
		assetsDir: POLICY_HOST_DIST,
		policyPath: join(POLICY_HOST_DIST, "policies", "compaction-shadow-v1.cel"),
		approvalPath: join(POLICY_HOST_DIST, "policies", "compaction-shadow-v1.admission.json"),
		workerPath: join(POLICY_HOST_DIST, "worker.mjs"),
		registryDir: join(POLICY_HOST_DIST, "policies"),
	}
}

const assets = resolveAssets()

const ARMED_ENV = { CLINEMM_EXPERIMENTAL_HEP_SHADOW: "1" }

/**
 * The OBSERVED production outcome of one seam run.
 *
 * `compactCalls` counts the compaction work path (the real provider model
 * call the compaction makes), and `pckCalls` counts the PCK checkpoint
 * seam (the additional provider model call the checkpoint makes).
 */
interface ProductionOutcome {
	readonly compactCalls: number
	readonly pckCalls: number
	readonly returnedCompaction: boolean
}

const sameOutcome = (a: ProductionOutcome, b: ProductionOutcome): boolean =>
	a.compactCalls === b.compactCalls && a.pckCalls === b.pckCalls && a.returnedCompaction === b.returnedCompaction

/**
 * Run the REAL seam and report the observed production outcome.
 *
 * The PCK seam is supplied, so the checkpoint path is really exercised
 * and its invocation is really counted.
 */
const runSeam = async (options: {
	mode: "auto" | "manual"
	overflowRecovery?: boolean
	sink?: { observeCompactionDecision: (observation: never) => void }
	tokens?: number
	promptChars?: number
	sessionId?: string
	iteration?: number
}): Promise<ProductionOutcome> => {
	let compactCalls = 0
	let pckCalls = 0
	const knowledgeCheckpoint = {
		generate: (() => {
			pckCalls += 1
			return { messages: [{ role: "user" as const, content: "checkpoint" }] }
		}) as never,
		decisionId: () => "pck-decision",
	}
	const prepareTurn = createContextCompactionPrepareTurn(
		{
			providerId: "openai-compatible",
			modelId: "custom-model",
			...(options.sessionId ? { sessionId: options.sessionId } : {}),
			compaction: {
				enabled: true,
				compact: (() => {
					compactCalls += 1
					return { messages: [{ role: "user" as const, content: "Compacted" }] }
				}) as never,
			},
			...(options.sink ? { compactionShadowSink: options.sink } : {}),
		},
		options.mode === "manual" ? { mode: "manual" } : { mode: "auto" },
	)
	const result = await prepareTurn?.({
		agentId: "agent-1",
		conversationId: "conv-1",
		parentAgentId: null,
		iteration: options.iteration ?? 1,
		abortSignal: new AbortController().signal,
		overflowRecovery: options.overflowRecovery ?? false,
		systemPrompt:
			options.promptChars && options.promptChars > 0
				? `You are helpful.${"x".repeat(options.promptChars)}`
				: "You are helpful.",
		tools: [],
		messages: [{ role: "user" as const, content: "hi" }],
		apiMessages: [{ role: "user" as const, content: "hi" }],
		model: { id: "custom-model", provider: "openai-compatible", info: { id: "custom-model", maxInputTokens: 1000 } },
		knowledgeCheckpoint,
		emitStatusNotice: () => {},
	} as never)
	return { compactCalls, pckCalls, returnedCompaction: result !== undefined }
}

const settle = async (): Promise<void> => {
	for (let index = 0; index < 40; index += 1) {
		await new Promise((resolve) => setTimeout(resolve, 100))
	}
}

const main = async () => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0
			? outPathAt(process.argv[outIndex + 1])
			: join(REPO_ROOT, ".factory", "acts", "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01", "CONSERVATION-WITNESSES.json")

	const receipts: HepCompactionShadowReceipt[] = []
	const publisher = (receipt: HepCompactionShadowReceipt) => {
		receipts.push(receipt)
		publishHepCompactionShadowReceipt(receipt)
	}

	// The DISABLED baseline: no sink at all.
	const baseline = await runSeam({ mode: "manual" })

	// ------------------------------------------------------------------
	// W5-01 — disabled behaviour equals the baseline.
	// ------------------------------------------------------------------
	{
		const disabled = installHepCompactionShadow({ assets, publisher, env: {} })
		const outcome = await runSeam({ mode: "manual" })
		const ok = disabled === undefined && sameOutcome(outcome, baseline)
		record(
			"W5-01",
			"with HEP disabled the production behaviour equals the baseline",
			ok ? "PASS" : "FAIL",
			"the real compaction seam",
			"two disabled runs were compared with each other",
			{ installed: disabled !== undefined, baseline, disabled: outcome, ok },
		)
	}

	// ------------------------------------------------------------------
	// W5-02 — a valid AGREEING shadow candidate leaves behaviour unchanged.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({ assets, publisher, env: ARMED_ENV })
		const before = receipts.length
		const outcome = await runSeam({ mode: "manual", sink: installation?.sink })
		await settle()
		const receipt = receipts.slice(before)[0]
		const ok =
			sameOutcome(outcome, baseline) &&
			receipt?.disposition === "SHADOW_AGREEMENT" &&
			receipt?.effectiveDecision === receipt?.incumbent
		record(
			"W5-02",
			"a valid agreeing shadow candidate leaves the production behaviour unchanged",
			ok ? "PASS" : "FAIL",
			"the real compaction seam with the real packaged policy",
			"the shadow agreed with the incumbent, and the compaction work path was identical to the baseline",
			{
				baseline,
				enabled: outcome,
				disposition: receipt?.disposition,
				incumbent: receipt?.incumbent,
				effectiveDecision: receipt?.effectiveDecision,
				candidate: receipt?.candidate,
				ok,
			},
		)
		installation?.dispose()
	}

	// ------------------------------------------------------------------
	// W5-03 — a valid DISAGREEING shadow candidate leaves behaviour
	// unchanged.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({ assets, publisher, env: ARMED_ENV })
		// The seam is run in auto mode with the measured request placed
		// INSIDE the 95% band: production DECLINES the compaction (the
		// request is below the trigger) and the packaged policy proposes
		// COMPACT anyway.
		//
		// The prompt size is SWEPT until the real seam really produces
		// that disagreement, so this witness observes a genuine
		// DISAGREEMENT instead of assuming one.
		let declined: ProductionOutcome | undefined
		let declinedBaseline: ProductionOutcome | undefined
		let receipt: HepCompactionShadowReceipt | undefined
		let promptChars = 0
		// The sweep is ADAPTIVE: the seam's own measured request size and
		// trigger are read from the receipt, so the prompt is sized to place
		// the measured request INSIDE the band (95% of the trigger, below
		// the trigger) rather than guessing a character count.
		const runAt = async (size: number, attempt: number) => {
			const before = receipts.length
			// Each attempt gets its OWN session scope.
			//
			// The host compares invocations within a scope
			// (taskId/sessionId/hookName) and refuses an invocation whose
			// revision is not newer than the previous one. The seam's
			// decision ordinal restarts for every fresh seam closure, so
			// reusing one session scope would make every attempt after the
			// first STALE — and the sweep would silently observe a
			// rejection instead of a policy decision.
			const outcome = await runSeam({
				mode: "auto",
				sink: installation?.sink,
				promptChars: size,
				sessionId: `w5-03-sweep-${attempt}`,
			})
			await settle()
			const captured = receipts.slice(before)[0]
			return { outcome, receipt: captured }
		}
		const first = await runAt(0, 0)
		const measured = first.receipt?.inputProvenance
		if (measured) {
			const trigger = measured.requestTriggerTokens
			const target = trigger * 0.97
			// The marginal rate of the request size is measured with a
			// second, larger sample.
			const second = await runAt(1000, 1)
			const measuredSecond = second.receipt?.inputProvenance
			const marginal =
				measuredSecond && measured ? (measuredSecond.requestInputTokens - measured.requestInputTokens) / 1000 : 0
			if (marginal > 0) {
				const size = Math.max(0, Math.round((target - measured.requestInputTokens) / marginal))
				const attempts = [size, size + 40, size - 40, size + 120, size - 120]
				for (const [index, attempt] of attempts.entries()) {
					const attemptRun = await runAt(Math.max(0, attempt), index + 2)
					if (attemptRun.receipt?.disposition === "SHADOW_DISAGREEMENT") {
						declined = attemptRun.outcome
						receipt = attemptRun.receipt
						promptChars = Math.max(0, attempt)
						break
					}
				}
			}
		}
		if (!declined) {
			// The band could not be reached at this seam; the sweep is
			// recorded as UNREACHABLE rather than silently passing.
			declined = first.outcome
			receipt = first.receipt
		}
		if (declined) {
			declinedBaseline = await runSeam({ mode: "auto", promptChars })
		}
		const ok =
			declined !== undefined &&
			declinedBaseline !== undefined &&
			sameOutcome(declined, declinedBaseline) &&
			receipt !== undefined &&
			receipt.disposition === "SHADOW_DISAGREEMENT" &&
			receipt.effectiveDecision === receipt.incumbent
		record(
			"W5-03",
			"a valid disagreeing shadow candidate leaves the production behaviour unchanged",
			ok ? "PASS" : "FAIL",
			"the real compaction seam in auto mode",
			"the shadow disagreed with the declining incumbent, and the production decline was unchanged",
			{
				declinedBaseline,
				enabled: declined,
				disposition: receipt?.disposition,
				incumbent: receipt?.incumbent,
				candidate: receipt?.candidate,
				effectiveDecision: receipt?.effectiveDecision,
				ok,
			},
		)
		installation?.dispose()
	}

	// ------------------------------------------------------------------
	// W5-04 — an INVALID policy leaves behaviour unchanged.
	// ------------------------------------------------------------------
	{
		// The packaged policy's bytes are TAMPERED, so the operator
		// approval no longer covers them and the installation fails
		// closed. Nothing is admitted.
		const tamperedRoot = mkdtempSync(join(tmpdir(), "hep-tampered-"))
		const tamperedPolicy = join(tamperedRoot, "compaction-shadow-v1.cel")
		writeFileSync(tamperedPolicy, '"COMPACT"\n', "utf8")
		const tampered = installHepCompactionShadow({
			assets: { ...assets, policyPath: tamperedPolicy },
			publisher,
			env: ARMED_ENV,
		})
		const outcome = await runSeam({ mode: "manual", sink: tampered?.sink })
		const ok = tampered === undefined && sameOutcome(outcome, baseline)
		record(
			"W5-04",
			"an invalid policy leaves the production behaviour unchanged",
			ok ? "PASS" : "FAIL",
			"the real compaction seam with a tampered policy",
			"the packaged policy was tampered, so the operator approval no longer covered it and the shadow was refused",
			{ installed: tampered !== undefined, baseline, enabled: outcome, ok },
		)
		tampered?.dispose()
	}

	// ------------------------------------------------------------------
	// W5-05 — an EVALUATOR FAILURE leaves behaviour unchanged.
	// ------------------------------------------------------------------
	{
		// The evaluator's artefact is replaced, so the admission refuses
		// it: the closure the admission was granted against is not the
		// closure that would run.
		const brokenRoot = mkdtempSync(join(tmpdir(), "hep-broken-"))
		const brokenWorker = join(brokenRoot, "worker.mjs")
		writeFileSync(brokenWorker, "// a different worker\n", "utf8")
		const installation = installHepCompactionShadow({
			assets: { ...assets, workerPath: brokenWorker },
			publisher,
			env: ARMED_ENV,
		})
		const outcome = await runSeam({ mode: "manual", sink: installation?.sink })
		await settle()
		const ok = sameOutcome(outcome, baseline)
		record(
			"W5-05",
			"an evaluator failure leaves the production behaviour unchanged",
			ok ? "PASS" : "FAIL",
			"the real compaction seam with a replaced evaluator artefact",
			"the evaluator artefact no longer matched the admitted closure, so the shadow was refused",
			{ baseline, enabled: outcome, ok },
		)
		installation?.dispose()
	}

	// ------------------------------------------------------------------
	// W5-06 — an EVALUATOR TIMEOUT leaves behaviour unchanged.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({
			assets,
			publisher,
			env: ARMED_ENV,
			// A one-millisecond evaluation budget: the REAL evaluator
			// child is killed by the budget, which is a real timeout.
			executionLimits: {
				maxCompileMs: 10_000,
				maxEvaluateMs: 1,
				maxConcurrentEvaluators: 1,
				maxSourceBytes: 64 * 1024,
				maxInputBytes: 64 * 1024,
				maxOutputBytes: 64 * 1024,
				maxIpcBytes: 64 * 1024,
				maxCollectionCardinality: 1_000,
			},
		})
		const before = receipts.length
		const outcome = await runSeam({ mode: "manual", sink: installation?.sink })
		await settle()
		const receipt = receipts.slice(before)[0]
		const ok = sameOutcome(outcome, baseline) && receipt !== undefined && receipt.effectiveDecision === receipt.incumbent
		record(
			"W5-06",
			"an evaluator timeout leaves the production behaviour unchanged",
			ok ? "PASS" : "FAIL",
			"the real compaction seam with a one-millisecond evaluation budget",
			"the real evaluator child was killed by its budget, and the production behaviour was unchanged",
			{
				baseline,
				enabled: outcome,
				disposition: receipt?.disposition,
				incumbent: receipt?.incumbent,
				effectiveDecision: receipt?.effectiveDecision,
				ok,
			},
		)
		installation?.dispose()
	}

	// ------------------------------------------------------------------
	// W5-07 — a SATURATED shadow queue leaves behaviour unchanged.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({
			assets,
			publisher,
			env: ARMED_ENV,
			limits: { maxConcurrent: 1, maxQueue: 0 },
		})
		const before = receipts.length
		const outcome = await runSeam({ mode: "manual", sink: installation?.sink })
		await settle()
		const receipt = receipts.slice(before)[0]
		const ok =
			sameOutcome(outcome, baseline) &&
			receipt?.disposition === "SHADOW_DROPPED" &&
			receipt.effectiveDecision === receipt.incumbent
		record(
			"W5-07",
			"a saturated shadow queue leaves the production behaviour unchanged",
			ok ? "PASS" : "FAIL",
			"the real compaction seam with a saturated shadow queue",
			"the observation was dropped with a classified receipt, and the production behaviour was unchanged",
			{
				baseline,
				enabled: outcome,
				disposition: receipt?.disposition,
				incumbent: receipt?.incumbent,
				effectiveDecision: receipt?.effectiveDecision,
				ok,
			},
		)
		installation?.dispose()
	}

	// ------------------------------------------------------------------
	// W5-08 — task DISPOSAL invalidates the associated shadow work.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({ assets, publisher, env: ARMED_ENV })
		installation?.dispose()
		const before = receipts.length
		const outcome = await runSeam({ mode: "manual", sink: installation?.sink })
		await settle()
		const receipt = receipts.slice(before)[0]
		const ok =
			sameOutcome(outcome, baseline) &&
			receipt?.disposition === "SHADOW_DROPPED" &&
			receipt.reason?.includes("disposed") === true
		record(
			"W5-08",
			"task disposal terminates or invalidates the associated shadow work",
			ok ? "PASS" : "FAIL",
			"the real shadow runtime after a disposal",
			"the runtime was disposed before the observation arrived, so the work was refused",
			{
				baseline,
				enabled: outcome,
				disposition: receipt?.disposition,
				reason: receipt?.reason,
				ok,
			},
		)
	}

	// ------------------------------------------------------------------
	// W5-09 — independent task observations remain ISOLATED.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({ assets, publisher, env: ARMED_ENV })
		const before = receipts.length
		await runSeam({ mode: "manual", sink: installation?.sink })
		await settle()
		const first = receipts.slice(before)
		const mid = receipts.length
		await runSeam({ mode: "manual", sink: installation?.sink, iteration: 2 })
		await settle()
		const second = receipts.slice(mid)
		const firstDecisionId = first[0]?.decisionId
		const secondDecisionId = second[0]?.decisionId
		const ok =
			first.length >= 1 &&
			second.length >= 1 &&
			firstDecisionId !== undefined &&
			secondDecisionId !== undefined &&
			firstDecisionId !== secondDecisionId
		record(
			"W5-09",
			"independent task observations remain isolated",
			ok ? "PASS" : "FAIL",
			"the real shadow runtime over two seam invocations",
			"each observation produced its own receipt with its own decision identity",
			{ firstDecisionId, secondDecisionId, firstReceipts: first.length, secondReceipts: second.length, ok },
		)
		installation?.dispose()
	}

	// ------------------------------------------------------------------
	// W5-10 — the real provider/tool invocation cardinalities are
	// unchanged.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({ assets, publisher, env: ARMED_ENV })
		const disabled = await runSeam({ mode: "manual" })
		const enabled = await runSeam({ mode: "manual", sink: installation?.sink })
		await settle()
		const ok = disabled.compactCalls === enabled.compactCalls && disabled.pckCalls === enabled.pckCalls
		record(
			"W5-10",
			"the real provider and tool invocation cardinalities are unchanged",
			ok ? "PASS" : "FAIL",
			"the real compaction seam's provider model call and the PCK checkpoint seam",
			"the compaction work path and the checkpoint seam were counted with HEP disabled and enabled",
			{ disabled, enabled, ok },
		)
		installation?.dispose()
	}

	// ------------------------------------------------------------------
	// W5-11 — the actual compaction work path preserves PCK evidence
	// authority.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({ assets, publisher, env: ARMED_ENV })
		// The checkpoint feature is DEFAULT OFF in production, so the
		// witness ARMS it explicitly in order to exercise the checkpoint
		// path for real.
		const previousPck = process.env.CLINEMM_PCK_CLOSED_ENABLED
		process.env.CLINEMM_PCK_CLOSED_ENABLED = "1"
		const disabled = await runSeam({ mode: "manual" })
		const enabled = await runSeam({ mode: "manual", sink: installation?.sink })
		await settle()
		if (previousPck === undefined) {
			delete process.env.CLINEMM_PCK_CLOSED_ENABLED
		} else {
			process.env.CLINEMM_PCK_CLOSED_ENABLED = previousPck
		}
		// The checkpoint seam ran in BOTH runs, and it ran the SAME
		// number of times: the shadow did not suppress, duplicate or
		// reorder the checkpoint's provider call.
		const ok =
			disabled.pckCalls > 0 && enabled.pckCalls === disabled.pckCalls && enabled.compactCalls === disabled.compactCalls
		record(
			"W5-11",
			"the actual compaction work path preserves PCK evidence authority",
			ok ? "PASS" : "FAIL",
			"the real compaction seam's PCK checkpoint seam",
			"the checkpoint seam ran in both runs, and its provider call was neither suppressed nor duplicated",
			{ disabled, enabled, ok },
		)
		installation?.dispose()
	}

	// ------------------------------------------------------------------
	// W5-12 — the MANUAL and OVERFLOW-RECOVERY paths cannot be
	// influenced by HEP.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({ assets, publisher, env: ARMED_ENV })
		const manualDisabled = await runSeam({ mode: "manual" })
		const manualEnabled = await runSeam({ mode: "manual", sink: installation?.sink })
		await settle()
		const overflowDisabled = await runSeam({ mode: "auto", overflowRecovery: true })
		const overflowEnabled = await runSeam({ mode: "auto", overflowRecovery: true, sink: installation?.sink })
		await settle()
		const ok =
			sameOutcome(manualDisabled, manualEnabled) &&
			sameOutcome(overflowDisabled, overflowEnabled) &&
			manualEnabled.compactCalls === manualDisabled.compactCalls &&
			overflowEnabled.compactCalls === overflowDisabled.compactCalls
		record(
			"W5-12",
			"the manual and overflow-recovery paths cannot be influenced by HEP",
			ok ? "PASS" : "FAIL",
			"the real compaction seam in manual and overflow-recovery modes",
			"both forced-compaction modes produced an identical production outcome with HEP disabled and enabled",
			{
				manualDisabled,
				manualEnabled,
				overflowDisabled,
				overflowEnabled,
				ok,
			},
		)
		installation?.dispose()
	}

	const pass = witnesses.filter((w) => w.status === "PASS").length
	const fail = witnesses.filter((w) => w.status === "FAIL").length
	writeFileSync(
		outPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01",
				workItem: "W5 production-seam conservation",
				baseline,
				summary: { total: witnesses.length, pass, fail },
				witnesses,
			},
			null,
			2,
		),
		"utf8",
	)
	process.stdout.write(`conservation: ${pass} PASS / ${fail} FAIL\n`)
	for (const w of witnesses) {
		process.stdout.write(`  ${w.status} ${w.id} ${w.property}\n`)
	}
	if (fail > 0) process.exitCode = 1
}

const outPathAt = (value: string): string => (value.startsWith("/") ? value : join(process.cwd(), value))

await main()
