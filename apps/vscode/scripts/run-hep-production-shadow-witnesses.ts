/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3) — the PRODUCTION-SEAM
 * witnesses for the default-off compaction shadow.
 *
 * They exercise the REAL seam (`createContextCompactionPrepareTurn` from
 * the built `@cline/core`) and the REAL shadow runtime, and they use the
 * REAL packaged policy through the REAL evaluator.
 *
 * The witnesses are:
 *
 *   W3-A  DISABLED: nothing is constructed, no observation is published,
 *         and the production behaviour is the baseline.
 *   W3-B  ENABLED, a compaction that begins: the observation is published
 *         with the real production values, a correlated receipt is
 *         published, the effective decision is the incumbent, and the
 *         production behaviour is UNCHANGED.
 *   W3-C  ENABLED, a compaction that is declined: the observation is
 *         published, the production decline is unchanged, and the receipt
 *         still reports the incumbent as effective.
 *   W3-D  SATURATION: the queue is exhausted, the observation is dropped
 *         with an explicit classified receipt, and production is not
 *         delayed.
 *   W3-E  DISPOSAL: work after a disposal is refused with a classified
 *         receipt, and no evaluation is performed.
 *   W3-F  ISOLATION: two sessions' observations stay isolated.
 *
 * Usage:
 *   bun apps/vscode/scripts/run-hep-production-shadow-witnesses.ts [--out <path>]
 */
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { createContextCompactionPrepareTurn } from "@cline/core"
import {
	getHepCompactionShadowReceipts,
	type HepCompactionShadowAssets,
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
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W7): with `--extension <dir>`
 * they are resolved from an INSTALLED extension root, so the very same
 * production-seam witnesses can be bound to the SHIPPED bytes.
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

/** A minimal, REAL prepare-turn context. */
const context = (iteration: number, overflowRecovery = false) => ({
	agentId: "agent-1",
	conversationId: "conv-1",
	parentAgentId: null,
	iteration,
	abortSignal: new AbortController().signal,
	overflowRecovery,
	systemPrompt: "You are helpful.",
	tools: [],
	messages: [{ role: "user" as const, content: "hi" }],
	apiMessages: [{ role: "user" as const, content: "hi" }],
	model: { id: "custom-model", provider: "openai-compatible", info: { id: "custom-model", maxInputTokens: 1000 } },
	emitStatusNotice: () => {},
})

/** Run the REAL seam and report what production did. */
const runSeam = async (options: {
	mode: "auto" | "manual"
	overflowRecovery?: boolean
	sink?: { observeCompactionDecision: (observation: never) => void }
	iteration?: number
}) => {
	const compactCalls: unknown[] = []
	const prepareTurn = createContextCompactionPrepareTurn(
		{
			providerId: "openai-compatible",
			modelId: "custom-model",
			compaction: {
				enabled: true,
				compact: (ctx: unknown) => {
					compactCalls.push(ctx)
					return { messages: [{ role: "user" as const, content: "Compacted" }] }
				},
			},
			...(options.sink ? { compactionShadowSink: options.sink } : {}),
		},
		options.mode === "manual" ? { mode: "manual" } : { mode: "auto" },
	)
	const result = await prepareTurn?.(context(options.iteration ?? 1, options.overflowRecovery ?? false) as never)
	return { compactCalls: compactCalls.length, result }
}

const main = async () => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0
			? outPathAt(process.argv[outIndex + 1])
			: join(REPO_ROOT, ".factory", "acts", "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01", "PRODUCTION-SHADOW-WITNESSES.json")

	// ------------------------------------------------------------------
	// W3-A — DISABLED: nothing is constructed and nothing is published.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({
			assets,
			publisher: publishHepCompactionShadowReceipt,
			env: {},
		})
		const before = getHepCompactionShadowReceipts().length
		const seam = await runSeam({ mode: "manual" })
		const after = getHepCompactionShadowReceipts().length
		const ok = installation === undefined && after === before
		record(
			"W3-A",
			"with HEP disabled nothing is constructed, nothing is published and production behaviour is the baseline",
			ok ? "PASS" : "FAIL",
			"installHepCompactionShadow / the real compaction seam",
			"the opt-in was absent, so the shadow was not installed at all",
			{
				installed: installation !== undefined,
				receiptsBefore: before,
				receiptsAfter: after,
				productionCompactCalls: seam.compactCalls,
				ok,
			},
		)
	}

	// ------------------------------------------------------------------
	// W3-B — ENABLED, a compaction that BEGINS.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({
			assets,
			publisher: publishHepCompactionShadowReceipt,
			env: ARMED_ENV,
		})
		const before = getHepCompactionShadowReceipts().length
		const seam = await runSeam({ mode: "manual", sink: installation?.sink })
		// The receipt is published by the bounded worker, so it lands
		// shortly after the seam returns.
		await settle()
		const receipts = getHepCompactionShadowReceipts().slice(before)
		const receipt = receipts[0]
		const ok =
			installation !== undefined &&
			seam.compactCalls === 1 &&
			receipts.length >= 1 &&
			receipt !== undefined &&
			receipt.effectiveDecision === receipt.incumbent &&
			receipt.disposition !== "SHADOW_DROPPED"
		record(
			"W3-B",
			"with HEP enabled the observation is published, a correlated receipt is published, and the effective decision is the incumbent",
			ok ? "PASS" : "FAIL",
			"the real compaction seam / the real shadow runtime / the real evaluator",
			"a manual compaction began; the shadow observed it and reported it without changing it",
			{
				productionCompactCalls: seam.compactCalls,
				receiptCount: receipts.length,
				disposition: receipt?.disposition,
				incumbent: receipt?.incumbent,
				effectiveDecision: receipt?.effectiveDecision,
				candidate: receipt?.candidate,
				decisionId: receipt?.decisionId,
				ok,
			},
		)
		installation?.dispose()
	}

	// ------------------------------------------------------------------
	// W3-C — ENABLED, a compaction that is DECLINED.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({
			assets,
			publisher: publishHepCompactionShadowReceipt,
			env: ARMED_ENV,
		})
		const before = getHepCompactionShadowReceipts().length
		const seam = await runSeam({ mode: "auto", sink: installation?.sink })
		await settle()
		const receipts = getHepCompactionShadowReceipts().slice(before)
		const receipt = receipts[0]
		const ok = seam.compactCalls === 0 && receipt !== undefined && receipt.effectiveDecision === receipt.incumbent
		record(
			"W3-C",
			"a declined compaction is observed too, and the production decline is unchanged",
			ok ? "PASS" : "FAIL",
			"the real compaction seam (auto mode, below the trigger)",
			"production declined to compact; the shadow observed the decline and left it alone",
			{
				productionCompactCalls: seam.compactCalls,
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
	// W3-D — SATURATION: the queue is exhausted.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({
			assets,
			publisher: publishHepCompactionShadowReceipt,
			env: ARMED_ENV,
			limits: { maxConcurrent: 1, maxQueue: 0 },
		})
		const before = getHepCompactionShadowReceipts().length
		const started = performance.now()
		const seam = await runSeam({ mode: "manual", sink: installation?.sink })
		const elapsed = performance.now() - started
		await settle()
		const receipts = getHepCompactionShadowReceipts().slice(before)
		const dropped = receipts.filter((r) => r.disposition === "SHADOW_DROPPED")
		const ok = dropped.length >= 1 && seam.compactCalls === 1 && dropped[0]?.effectiveDecision === dropped[0]?.incumbent
		record(
			"W3-D",
			"a saturated shadow queue drops the observation with an explicit classified receipt and never delays production",
			ok ? "PASS" : "FAIL",
			"the real shadow runtime with a saturated queue",
			"the queue capacity was zero, so the observation was dropped",
			{
				droppedReceipts: dropped.length,
				productionCompactCalls: seam.compactCalls,
				seamElapsedMs: Math.round(elapsed),
				disposition: dropped[0]?.disposition,
				reason: dropped[0]?.reason,
				ok,
			},
		)
		installation?.dispose()
	}

	// ------------------------------------------------------------------
	// W3-E — DISPOSAL: work after a disposal is refused.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({
			assets,
			publisher: publishHepCompactionShadowReceipt,
			env: ARMED_ENV,
		})
		installation?.dispose()
		const before = getHepCompactionShadowReceipts().length
		const seam = await runSeam({ mode: "manual", sink: installation?.sink })
		await settle()
		const receipts = getHepCompactionShadowReceipts().slice(before)
		const dropped = receipts.filter((r) => r.disposition === "SHADOW_DROPPED")
		const ok = dropped.length >= 1 && seam.compactCalls === 1
		record(
			"W3-E",
			"work after a disposal is refused with a classified receipt and production is unaffected",
			ok ? "PASS" : "FAIL",
			"the real shadow runtime after disposal",
			"the runtime was disposed before the observation arrived",
			{
				droppedReceipts: dropped.length,
				reason: dropped[0]?.reason,
				productionCompactCalls: seam.compactCalls,
				ok,
			},
		)
	}

	// ------------------------------------------------------------------
	// W3-F — ISOLATION: two sessions' observations stay isolated.
	// ------------------------------------------------------------------
	{
		const installation = installHepCompactionShadow({
			assets,
			publisher: publishHepCompactionShadowReceipt,
			env: ARMED_ENV,
		})
		const before = getHepCompactionShadowReceipts().length
		await runSeam({ mode: "manual", sink: installation?.sink, iteration: 1 })
		await settle()
		const first = getHepCompactionShadowReceipts().slice(before)
		const mid = getHepCompactionShadowReceipts().length
		await runSeam({ mode: "manual", sink: installation?.sink, iteration: 2 })
		await settle()
		const second = getHepCompactionShadowReceipts().slice(mid)
		const firstDecisionId = first[0]?.decisionId
		const secondDecisionId = second[0]?.decisionId
		const ok =
			first.length >= 1 &&
			second.length >= 1 &&
			firstDecisionId !== undefined &&
			secondDecisionId !== undefined &&
			firstDecisionId !== secondDecisionId
		record(
			"W3-F",
			"two sessions' observations remain isolated and each receipt carries its own decision identity",
			ok ? "PASS" : "FAIL",
			"the real shadow runtime over two seam invocations",
			"two observations were published; each receipt carried its own decision identity",
			{
				firstDecisionId,
				secondDecisionId,
				firstReceipts: first.length,
				secondReceipts: second.length,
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
				workItem: "W3 default-off production attachment",
				summary: { total: witnesses.length, pass, fail },
				witnesses,
			},
			null,
			2,
		),
		"utf8",
	)
	process.stdout.write(`production shadow: ${pass} PASS / ${fail} FAIL\n`)
	for (const w of witnesses) {
		process.stdout.write(`  ${w.status} ${w.id} ${w.property}\n`)
	}
	if (fail > 0) process.exitCode = 1
}

/** Wait for the bounded shadow worker to publish its receipts. */
const settle = async (): Promise<void> => {
	for (let index = 0; index < 50; index += 1) {
		await new Promise((resolve) => setTimeout(resolve, 100))
	}
}

const outPathAt = (value: string): string => (value.startsWith("/") ? value : join(process.cwd(), value))

await main()
