/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6 — SP-MKT-ROOT-DOWNSTREAM local scope
 * receipt producer + validator (+ negative controls).
 *
 * Modes:
 *   bun sp-mkt-root-downstream-receipt.ts produce
 *   bun sp-mkt-root-downstream-receipt.ts validate
 *   bun sp-mkt-root-downstream-receipt.ts negatives
 *
 * The receipt is a LOCAL scope receipt (not a canonical machine join). The
 * validator re-derives the expected subject/gates from the CURRENT committed
 * HEAD/TREE and the actual report/evidence bytes — never from the receipt's
 * own self-certification.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const HERE = import.meta.dir
const REPO = join(HERE, "../../../..")

const SOURCE_ROSTER = [
	"apps/vscode/src/sdk/command-job-manager.ts",
	"apps/vscode/src/sdk/sandbox-policy.ts",
	"apps/vscode/src/sdk/vscode-run-commands-tool.ts",
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c6.sp-mkt-root-downstream.host.test.ts",
	"sdk/packages/core/src/runtime/sandbox/canonical-paths.ts",
	"sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts",
	"sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile.ts",
]

const REQUIRED_CASES = ["MKT-D1", "MKT-D2", "MKT-D3", "MKT-D4"]

function sha256File(path: string): string {
	return createHash("sha256").update(readFileSync(path)).digest("hex")
}

function git(args: string[]): string {
	return execFileSync("git", ["-C", REPO, ...args], { encoding: "utf8" }).trim()
}

function readJson(path: string): any {
	return JSON.parse(readFileSync(path, "utf8"))
}

function sourceIdentities(): { path: string; sha256: string }[] {
	return SOURCE_ROSTER.map((p) => ({ path: p, sha256: sha256File(join(REPO, p)) }))
}

type Token = string

type ValidateArgs = {
	subject: { head: string; tree: string }
	expected: { head: string; tree: string }
	report: any
	d1: any
	d2: any
	d3: any
	d4: any
	sourceFiles: { path: string; sha256: string }[]
	expectedSources?: { path: string; sha256: string }[]
	runId: string
	expectedRunId: string
	bindTokens: Token[]
}

function validate(d: ValidateArgs): { ok: boolean; tokens: Token[] } {
	const tokens: Token[] = []

	if (d.subject.head !== d.expected.head) tokens.push("SUBJECT_HEAD_MISMATCH")
	if (d.subject.tree !== d.expected.tree) tokens.push("SUBJECT_TREE_MISMATCH")
	if (d.runId !== d.expectedRunId) tokens.push("RUN_ID_MISMATCH")

	const results: any[] = d.report?.testResults?.[0]?.assertionResults ?? []
	if (results.length !== REQUIRED_CASES.length) tokens.push("REPORT_CASE_COUNT_MISMATCH")
	const titles: string[] = results.map((r) => String(r.title))
	for (const c of REQUIRED_CASES) {
		if (!titles.some((t) => t.startsWith(c))) tokens.push(`MISSING_REQUIRED_CASE:${c}`)
	}
	if (results.some((r) => r.status !== "passed")) tokens.push("REPORT_CASE_NOT_PASSED")
	if ((d.report?.numPendingTests ?? 0) !== 0) tokens.push("REPORT_HAS_SKIPPED_OR_PENDING")
	if ((d.report?.numTodoTests ?? 0) !== 0) tokens.push("REPORT_HAS_TODO")

	// D1 canonical positive.
	if (d.d1?.classification !== "CANONICAL_POSITIVE") tokens.push("D1_CLASSIFICATION_MISMATCH")
	if (!String(d.d1?.profileRule ?? "").includes(`(subpath "${d.d1?.capabilityRoot}")`)) tokens.push("D1_CANONICAL_ROOT_NOT_BOUND")
	if (d.d1?.supervisorCount !== 1) tokens.push("D1_SUPERVISOR_COUNT_MISMATCH")

	// D2 raw host fallback alias -> canonicalized at backend.
	if (d.d2?.classification !== "CANONICALIZED_AT_BACKEND") tokens.push("D2_CLASSIFICATION_MISMATCH")
	if (d.d2?.rawHostGetconfRoot === d.d2?.independentExpectedCanonical) tokens.push("D2_RAW_EQUALS_CANONICAL_NOT_DISTINGUISHED")
	const d2Rule = String(d.d2?.profileRule ?? "")
	if (!d2Rule.includes(`(subpath "${d.d2?.independentExpectedCanonical}")`)) tokens.push("D2_PROFILE_NOT_BOUND_TO_CANONICAL")
	if (d2Rule.includes(`(subpath "${d.d2?.rawHostGetconfRoot}")`)) tokens.push("D2_PROFILE_BOUND_TO_RAW_ALIAS")
	if (d.d2?.collectorRealpathOutcome !== "override-throw") tokens.push("D2_COLLECTOR_FAILURE_NOT_OBSERVED")

	// D3 unresolvable raw root -> refused at backend.
	if (d.d3?.classification !== "REFUSED_AT_BACKEND") tokens.push("D3_CLASSIFICATION_MISMATCH")
	if (d.d3?.supervisorCount !== 0) tokens.push("D3_SUPERVISOR_ON_REFUSAL")
	const d3Refusal = JSON.stringify(d.d3?.refusalJobResult ?? [])
	if (!d3Refusal.includes("canonicalization-failed")) tokens.push("D3_REFUSAL_NOT_CANONICALIZATION")
	if (d.d3?.rawHostGetconfRoot !== d.d3?.capabilityRoot) tokens.push("D3_CAPABILITY_ROOT_MISMATCH")

	// D4 isolation: neighbor/later have no create-only rule; forged refused.
	if (d.d4?.neighborCreateOnlyRule !== null) tokens.push("D4_NEIGHBOR_HAS_CREATE_ONLY_RULE")
	if (d.d4?.laterCreateOnlyRule !== null) tokens.push("D4_LATER_HAS_CREATE_ONLY_RULE")
	if (d.d4?.forgedDecisions !== 0) tokens.push("D4_FORGED_DECISIONS_NONZERO")
	const caps: any[] = d.d4?.contextCaps ?? []
	if (!caps[0] || caps[0].kind !== "filesystem-create-only") tokens.push("D4_REVIEWED_CAPABILITY_MISSING")
	if (caps[1] !== null) tokens.push("D4_NEIGHBOR_CAPABILITY_PRESENT")

	// Source identity conservation (validator recomputes current source bytes).
	if (d.expectedSources) {
		for (const es of d.expectedSources) {
			const found = d.sourceFiles.find((s) => s.path === es.path)
			if (!found) tokens.push(`SOURCE_MISSING:${es.path}`)
			else if (found.sha256 !== es.sha256) tokens.push(`SOURCE_HASH_MISMATCH:${es.path}`)
		}
	}

	for (const b of d.bindTokens) {
		if (b && b.length > 0) tokens.push(b)
	}
	return { ok: tokens.length === 0, tokens }
}

const REPORT = join(HERE, "mkt-report.json")
const D1 = join(HERE, "D1-canonical-positive.evidence.json")
const D2 = join(HERE, "D2-raw-fallback-alias.evidence.json")
const D3 = join(HERE, "D3-unresolvable-raw-root.evidence.json")
const D4 = join(HERE, "D4-isolation.evidence.json")
const RECEIPT = join(HERE, "sp-mkt-root-downstream-receipt.json")

function subject(): { head: string; tree: string } {
	return { head: git(["rev-parse", "HEAD"]), tree: git(["rev-parse", "HEAD^{tree}"]) }
}

function expectedRunId(report: any): string {
	return `c6mkt-${report?.startTime ?? "unknown"}`
}

function boundDigests(): { name: string; sha256: string }[] {
	const names = [
		"mkt-report.json",
		"mkt-run.log",
		"D1-canonical-positive.evidence.json",
		"D1-canonical-positive.profile.txt",
		"D2-raw-fallback-alias.evidence.json",
		"D2-raw-fallback-alias.profile.txt",
		"D3-unresolvable-raw-root.evidence.json",
		"D4-isolation.evidence.json",
	]
	return names.map((n) => ({ name: n, sha256: sha256File(join(HERE, n)) }))
}

function produce(): void {
	const s = subject()
	const report = readJson(REPORT)
	const sources = sourceIdentities()
	writeFileSync(join(HERE, "source-identities.json"), JSON.stringify({ subject: s, sources }, null, 2) + "\n")
	const receipt = {
		actId: "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6",
		scope: "SP-MKT-ROOT-DOWNSTREAM",
		row: "C-MKTEMP-EVIDENCE-SCOPE",
		subject: s,
		runId: expectedRunId(report),
		requiredCases: REQUIRED_CASES,
		boundDigests: boundDigests(),
		sources,
		note: "LOCAL scope receipt only (not a canonical machine join). Downstream real backend canonicalizeSandboxRoot + generateSeatbeltProfile; no native Seatbelt enforcement or OS execution claimed.",
	}
	writeFileSync(RECEIPT, JSON.stringify(receipt, null, 2) + "\n")
	console.log("SP_MKT_RECEIPT_PRODUCED=" + sha256File(RECEIPT))
}

function validateCurrent(): { ok: boolean; tokens: Token[] } {
	const s = subject()
	const report = readJson(REPORT)
	const receipt = readJson(RECEIPT)
	const bindTokens = boundDigests().map((b) => {
		const r = (receipt.boundDigests as { name: string; sha256: string }[]).find((x) => x.name === b.name)
		return r && r.sha256 === b.sha256 ? "" : `BIND_DIGEST_MISMATCH:${b.name}`
	})
	return validate({
		subject: receipt.subject,
		expected: s,
		report,
		d1: readJson(D1),
		d2: readJson(D2),
		d3: readJson(D3),
		d4: readJson(D4),
		sourceFiles: sourceIdentities(),
		expectedSources: receipt.sources,
		runId: receipt.runId,
		expectedRunId: expectedRunId(report),
		bindTokens,
	})
}

function print(outcome: { ok: boolean; tokens: Token[] }, label: string): void {
	console.log(`${label}=${outcome.ok ? "ACCEPTED" : "REJECTED"}`)
	if (!outcome.ok) console.log("TOKENS=" + outcome.tokens.join(","))
}

function negatives(): void {
	const base = (): ValidateArgs => {
		const report = readJson(REPORT)
		const receipt = readJson(RECEIPT)
		const bindTokens = boundDigests().map((b) => {
			const r = (receipt.boundDigests as { name: string; sha256: string }[]).find((x) => x.name === b.name)
			return r && r.sha256 === b.sha256 ? "" : `BIND_DIGEST_MISMATCH:${b.name}`
		})
		return {
			subject: { ...receipt.subject },
			expected: subject(),
			report,
			d1: readJson(D1),
			d2: readJson(D2),
			d3: readJson(D3),
			d4: readJson(D4),
			sourceFiles: sourceIdentities(),
			expectedSources: receipt.sources,
			runId: receipt.runId,
			expectedRunId: expectedRunId(report),
			bindTokens,
		}
	}
	// Positive control: unmutated bundle accepted.
	print(validate(base()), "NEG_POSITIVE_CONTROL")
	const cases: Array<[string, (d: ValidateArgs) => void, string]> = [
		["wrong_subject_head", (d) => { d.expected.head = "0".repeat(40) }, "SUBJECT_HEAD_MISMATCH"],
		["wrong_subject_tree", (d) => { d.expected.tree = "1".repeat(40) }, "SUBJECT_TREE_MISMATCH"],
		["wrong_run_id", (d) => { d.expectedRunId = "c6mkt-wrong" }, "RUN_ID_MISMATCH"],
		["d2_raw_equals_canonical", (d) => { d.d2.independentExpectedCanonical = d.d2.rawHostGetconfRoot }, "D2_RAW_EQUALS_CANONICAL_NOT_DISTINGUISHED"],
		["d2_profile_bound_to_raw", (d) => { d.d2.profileRule = `(allow file-write-create\n  (subpath "${d.d2.rawHostGetconfRoot}"))` }, "D2_PROFILE_BOUND_TO_RAW_ALIAS"],
		["d3_supervisor_on_refusal", (d) => { d.d3.supervisorCount = 1 }, "D3_SUPERVISOR_ON_REFUSAL"],
		["d4_neighbor_rule_present", (d) => { d.d4.neighborCreateOnlyRule = "(allow file-write-create)" }, "D4_NEIGHBOR_HAS_CREATE_ONLY_RULE"],
		["report_case_skipped", (d) => { d.report.testResults[0].assertionResults[0].status = "skipped" }, "REPORT_CASE_NOT_PASSED"],
		["report_missing_case", (d) => { d.report.testResults[0].assertionResults.pop() }, "REPORT_CASE_COUNT_MISMATCH"],
		["source_hash_changed", (d) => { d.expectedSources![0].sha256 = "2".repeat(64) }, "SOURCE_HASH_MISMATCH"],
		["bind_digest_missing", (d) => { d.bindTokens[0] = "BIND_DIGEST_MISMATCH:mkt-report.json" }, "BIND_DIGEST_MISMATCH"],
	]
	let allRejected = true
	for (const [name, mutate, expectedToken] of cases) {
		const d = base()
		mutate(d)
		const outcome = validate(d)
		const rejected = !outcome.ok && outcome.tokens.some((t) => t.includes(expectedToken))
		if (!rejected) allRejected = false
		console.log(`NEG_${name}=${rejected ? "REJECTED_AS_EXPECTED" : "UNEXPECTED_RESULT"} tokens=${outcome.tokens.join(",")}`)
	}
	console.log(`NEGATIVES_ALL_REJECTED=${allRejected}`)
}

const mode = process.argv[2] ?? "validate"
if (mode === "produce") produce()
else if (mode === "validate") print(validateCurrent(), "SP_MKT_RECEIPT")
else if (mode === "negatives") negatives()
else {
	console.error(`unknown mode ${mode}`)
	process.exit(2)
}
