/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C4 — W2 CANONICAL CORRESPONDENCE
 * LAYER ACCEPTANCE + INDEPENDENT REPLAY + BOUNDED NEGATIVES.
 *
 * 1. REPLAY: replays the ALREADY-PRODUCED producer evidence directory through
 *    the ACTUAL full correspondence acceptance boundary (`validateAa01GateReceipt`
 *    with the registered correspondence gate, the independently supplied subject
 *    HEAD/TREE and the independently supplied invocation run id). `requireScopes`
 *    is left at its default (true): the mandatory six-scope guard runs.
 * 2. CANONICAL EXECUTION: the actual canonical external-gate entry point
 *    (`executeAa01ExternalGate`) executes the registered correspondence gate in a
 *    FRESH owned directory under the same independently supplied subject/run.
 * 3. NEGATIVES: bounded owned-copy controls (omission of a required scope,
 *    foreign run/subject, report/reference substitution, P06 contradictions in
 *    scope/family/source/observed effect binding). Rejection must be at the
 *    INTENDED validation boundary; a malformed fixture is not semantic evidence.
 *
 *   bun w2-canonical-gate.ts replay <producerDir> <runId> <head40> <tree40>
 *   bun w2-canonical-gate.ts execute <freshOutDir> <runId> <head40> <tree40>
 *   bun w2-canonical-gate.ts negatives <producerDir> <runId> <head40> <tree40>
 */
import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const sha256 = (v: Buffer | string): string => createHash("sha256").update(v).digest("hex")

const mode = process.argv[2] ?? ""
const arg3 = resolve(process.argv[3] ?? "")
const runId = process.argv[4] ?? ""
const head = process.argv[5] ?? ""
const tree = process.argv[6] ?? ""
if (mode.length === 0 || arg3.length === 0 || runId.length === 0 || !/^[0-9a-f]{40}$/.test(head) || !/^[0-9a-f]{40}$/.test(tree)) {
	process.stderr.write("FAIL-CLOSED: <mode> <dir> <runId> <head40> <tree40> are required\n")
	process.exit(4)
}

const gateModule = await import("../../../tools/formal-verification/gate/vtk-qualify.ts")
const kernels = await import("../../../tools/formal-verification/gate/kernels.ts")
const validateGateReceipt = gateModule.validateAa01GateReceipt as (
	gate: unknown,
	target: unknown,
	text: string,
	expectedSubject?: { head: string; tree: string },
	outDir?: string,
	options?: { requireScopes?: boolean; expectedRun?: string },
) => string
const executeExternalGate = gateModule.executeAa01ExternalGate as (
	target: unknown,
	gate: unknown,
	outDir: string,
	runner?: undefined,
	expectedSubject?: { head: string; tree: string },
	expectedRun?: string,
) => { gateId: string; status: number | null; receiptSha256: string; outDir: string }
const target = kernels.VTK_AA_01_TARGET as { externalGates: Array<{ gateId: string }> }
const corrGate = target.externalGates.find((g) => g.gateId === "correspondence")
if (corrGate === undefined) {
	process.stderr.write("FAIL-CLOSED: correspondence gate is not registered\n")
	process.exit(4)
}
const subject = { head, tree }
const substituteHead = `${head[0] === "a" ? "b" : "a"}${head.slice(1)}`
const detailName = "correspondence-detail.txt"
const receiptName = "correspondence-receipt.txt"

const boundaryOf = (body: () => void): string | null => {
	try {
		body()
		return null
	} catch (error) {
		return (error as { boundary?: string }).boundary ?? "UNKNOWN"
	}
}

if (mode === "replay") {
	const text = readFileSync(join(arg3, receiptName), "utf8")
	const boundary = boundaryOf(() => {
		const digest = validateGateReceipt(corrGate, target, text, subject, arg3, { expectedRun: runId })
		process.stdout.write(`CANONICAL_CORRESPONDENCE_RECEIPT_SHA256=${digest}\n`)
	})
	if (boundary !== null) {
		process.stdout.write(`REPLAY_REJECTED boundary=${boundary}\n`)
		process.exit(1)
	}
	process.stdout.write(`REPLAY_ACCEPTED runId=${runId} head=${head} tree=${tree}\n`)
	process.exit(0)
}

if (mode === "execute") {
	if (existsSync(join(arg3, receiptName))) {
		process.stderr.write(`FAIL-CLOSED: '${arg3}' already holds a receipt; a fresh directory is required\n`)
		process.exit(4)
	}
	const out = executeExternalGate(target, corrGate, arg3, undefined, subject, runId)
	process.stdout.write(
		[
			`CANONICAL_EXTERNAL_GATE_EXECUTED gate=${out.gateId}`,
			`CANONICAL_EXTERNAL_GATE_STATUS=${String(out.status)}`,
			`CANONICAL_EXTERNAL_GATE_RECEIPT_SHA256=${out.receiptSha256}`,
			`CANONICAL_EXTERNAL_GATE_DIR=${out.outDir}`,
			`CANONICAL_EXTERNAL_GATE_RUN=${runId}`,
			`CANONICAL_EXTERNAL_GATE_HEAD=${head}`,
			`CANONICAL_EXTERNAL_GATE_TREE=${tree}`,
		].join("\n") + "\n",
	)
	process.exit(0)
}

if (mode === "negatives") {
	const base = mkdtempSync(join(tmpdir(), "aa01-c4-w2-neg-"))
	const results: string[] = []
	let allOk = true
	const copy = (name: string): string => {
		const d = join(base, name)
		cpSync(arg3, d, { recursive: true })
		return d
	}
	/** Rewrite the detail and rebind its digest into the receipt (rehashed). */
	const redetail = (dir: string, mutate: (lines: string[]) => string[]): void => {
		const lines = readFileSync(join(dir, detailName), "utf8").split("\n")
		const detailBytes = Buffer.from(`${mutate(lines).join("\n")}`, "utf8")
		writeFileSync(join(dir, detailName), detailBytes)
		const receiptPath = join(dir, receiptName)
		const receipt = readFileSync(receiptPath, "utf8").replace(
			/^AA01C3C4_DETAIL_SHA256=[0-9a-f]{64}$/m,
			`AA01C3C4_DETAIL_SHA256=${sha256(detailBytes)}`,
		)
		writeFileSync(receiptPath, receipt, "utf8")
	}
	const expectReject = (label: string, expectedBoundary: string, dir: string): void => {
		const text = readFileSync(join(dir, receiptName), "utf8")
		const boundary = boundaryOf(() => {
			validateGateReceipt(corrGate, target, text, subject, dir, { expectedRun: runId })
		})
		const ok = boundary === expectedBoundary
		if (!ok) allOk = false
		results.push(
			`REPLAY_NEG ${label}=${ok ? "REJECTED_AS_EXPECTED" : "UNEXPECTED"} boundary=${String(boundary)} expected=${expectedBoundary}`,
		)
	}
	// 0. positive control on a clean copy
	{
		const d = copy("positive")
		const text = readFileSync(join(d, receiptName), "utf8")
		const boundary = boundaryOf(() => {
			validateGateReceipt(corrGate, target, text, subject, d, { expectedRun: runId })
		})
		if (boundary !== null) allOk = false
		results.push(`REPLAY_NEG positive_control=${boundary === null ? "ACCEPTED" : `REJECTED boundary=${boundary}`}`)
	}
	// 1. omission of a required scope (P06) with rehashed detail
	{
		const d = copy("omit-p06-scope")
		redetail(d, (lines) => lines.filter((l) => !l.startsWith("SCOPE SP-P06-A2-A7-SCOPE ")))
		expectReject("omit_required_scope_p06", "AA01_DETAIL_INTEGRITY", d)
	}
	// 2. omission of the MKT scope with rehashed detail
	{
		const d = copy("omit-mkt-scope")
		redetail(d, (lines) => lines.filter((l) => !l.startsWith("SCOPE SP-MKT-ROOT-DOWNSTREAM ")))
		expectReject("omit_required_scope_mkt", "AA01_DETAIL_INTEGRITY", d)
	}
	// 3. foreign invocation run in the receipt
	{
		const d = copy("foreign-run")
		const receiptPath = join(d, receiptName)
		writeFileSync(
			receiptPath,
			readFileSync(receiptPath, "utf8").replace(/^AA01C3C4_RUN_ID=.*$/m, "AA01C3C4_RUN_ID=foreign-run-0001"),
			"utf8",
		)
		expectReject("foreign_run_id", "AA01_EXTERNAL_GATE_RECEIPT", d)
	}
	// 4. foreign subject head in the receipt
	{
		const d = copy("foreign-subject")
		const receiptPath = join(d, receiptName)
		writeFileSync(
			receiptPath,
			readFileSync(receiptPath, "utf8").replace(/^AA01C3C4_SUBJECT_HEAD=.*$/m, `AA01C3C4_SUBJECT_HEAD=${substituteHead}`),
			"utf8",
		)
		expectReject("foreign_subject_head", "AA01_SUBJECT_MISMATCH", d)
	}
	// 5. report substitution: the P06 SCOPE report points at a DIFFERENT green report
	{
		const d = copy("p06-report-substitution")
		redetail(d, (lines) =>
			lines.map((l) =>
				l.startsWith("SCOPE SP-P06-A2-A7-SCOPE ")
					? l.replace(
							/REPORT=\S+ REPORT_SHA256=[0-9a-f]{64}/,
							`REPORT=mkt-report.json REPORT_SHA256=${sha256(readFileSync(join(d, "mkt-report.json")))}`,
						)
					: l,
			),
		)
		expectReject("p06_report_substitution", "AA01_DETAIL_INTEGRITY", d)
	}
	// 6. semantic reference substitution for the P06 SCOPE
	{
		const d = copy("p06-semantic-ref-substitution")
		redetail(d, (lines) =>
			lines.map((l) =>
				l.startsWith("SCOPE SP-P06-A2-A7-SCOPE ")
					? l.replace(
							/SEMANTIC=\S+ SEMANTIC_SHA256=[0-9a-f]{64}/,
							`SEMANTIC=scope-sp-mkt-root-downstream-receipt.json SEMANTIC_SHA256=${sha256(readFileSync(join(d, "scope-sp-mkt-root-downstream-receipt.json")))}`,
						)
					: l,
			),
		)
		expectReject("p06_semantic_reference_substitution", "AA01_DETAIL_INTEGRITY", d)
	}
	// 7. P06 contradiction in SCOPE (parent row) — rehashed semantic receipt
	{
		const d = copy("p06-scope-contradiction")
		const p = join(d, "scope-sp-p06-a2-a7-scope-receipt.json")
		const receipt = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>
		receipt.parent_row = "P15"
		const bytes = Buffer.from(`${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
		writeFileSync(p, bytes)
		redetail(d, (lines) =>
			lines.map((l) =>
				l.startsWith("SCOPE SP-P06-A2-A7-SCOPE ")
					? l.replace(/SEMANTIC_SHA256=[0-9a-f]{64}/, `SEMANTIC_SHA256=${sha256(bytes)}`)
					: l,
			),
		)
		expectReject("p06_scope_contradiction", "AA01_DETAIL_INTEGRITY", d)
	}
	// 8. P06 contradiction in OBSERVED EFFECT binding: the AIO observation claims a
	//    stale subject executor ran; artifact digest rebound into the P06 receipt
	//    and the receipt digest into the detail line.
	{
		const d = copy("p06-effect-contradiction")
		const obsPath = join(d, "sp-aio-identity-order-artifact.json")
		const obs = JSON.parse(readFileSync(obsPath, "utf8")) as { cases: Array<Record<string, unknown>> }
		const one = obs.cases.find((c) => c.caseId === "SP-AIO-1") as { events: Array<Record<string, unknown>> }
		one.events.push({ seq: 99, kind: "executor", role: "subject", toolCallId: "tc_sp_aio1_a" })
		const obsBytes = Buffer.from(`${JSON.stringify(obs)}\n`, "utf8")
		writeFileSync(obsPath, obsBytes)
		const p = join(d, "scope-sp-p06-a2-a7-scope-receipt.json")
		const receipt = JSON.parse(readFileSync(p, "utf8")) as { artifacts: Array<{ role: string; sha256: string }> }
		for (const a of receipt.artifacts) if (a.role === "a2-identity-observation") a.sha256 = sha256(obsBytes)
		const receiptBytes = Buffer.from(`${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
		writeFileSync(p, receiptBytes)
		redetail(d, (lines) =>
			lines.map((l) =>
				l.startsWith("SCOPE SP-P06-A2-A7-SCOPE ")
					? l.replace(/SEMANTIC_SHA256=[0-9a-f]{64}/, `SEMANTIC_SHA256=${sha256(receiptBytes)}`)
					: l,
			),
		)
		expectReject("p06_observed_effect_contradiction", "AA01_DETAIL_INTEGRITY", d)
	}
	process.stdout.write(`${results.join("\n")}\nREPLAY_NEGATIVES_ALL_OK=${allOk}\n`)
	try {
		rmSync(base, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
	process.exit(allOk ? 0 : 1)
}
