/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6-C1 — SP-MKT-ROOT-DOWNSTREAM EXACT-SUBJECT
 * receipt producer + validator + negative controls.
 *
 * Bounded fix-forward of the C6 receipt. C6 recorded the C6 ENTRY HEAD/TREE
 * instead of the W1 commit that ADDED the witness, derived its run id from the
 * raw report startTime, iterated receipt-provided sources rather than an
 * independent exact roster, and validated `profileRule` sidecar strings
 * separately from the raw profile bytes. Corrections here:
 *
 *   - Expected SUBJECT (HEAD/TREE) and RUN ID are INDEPENDENTLY SUPPLIED by the
 *     invocation (`--subject-head= --subject-tree= --run-id=`). They are NEVER
 *     derived from the receipt or from the report's startTime.
 *   - Source identities bind to the COMMITTED BLOBS at the supplied subject
 *     (`git rev-parse <head>:<path>` + `git cat-file blob`), against ONE
 *     independent exact roster; the receipt must hold EXACTLY that roster
 *     (no missing, extra or duplicate row).
 *   - D1/D2 profile semantics are re-derived from the ACTUAL CAPTURED RAW PROFILE
 *     BYTES; the `profileRule` sidecar must equal the rule re-extracted from
 *     those bytes and the evidence `profileSha256` must equal their digest.
 *   - The report must hold exactly ONE suite naming the committed witness path,
 *     exactly one of each MKT-D1..D4, all passed, zero failed/pending/todo.
 *
 * Modes:
 *   bun sp-mkt-root-downstream-receipt.ts produce   --subject-head=<h> --subject-tree=<t> --run-id=<id>
 *   bun sp-mkt-root-downstream-receipt.ts validate  --subject-head=<h> --subject-tree=<t> --run-id=<id>
 *   bun sp-mkt-root-downstream-receipt.ts negatives --subject-head=<h> --subject-tree=<t> --run-id=<id>
 *
 * LOCAL scope receipt only (not a canonical machine join).
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const HERE = import.meta.dir
/** `.factory/evidence/<ACT>/MKT` -> repository root. */
const REPO = join(HERE, "../../../..")

/**
 * ONE independent exact roster (a literal — never read from the receipt).
 * Covers config, collector, manager, policy, tool, coordinator, the committed
 * witness and the REAL selected backend/profile validator it drives.
 */
const SOURCE_ROSTER: readonly string[] = [
	"apps/vscode/vitest.config.ts",
	"apps/vscode/src/sdk/SdkController.ts",
	"apps/vscode/src/sdk/command-job-manager.ts",
	"apps/vscode/src/sdk/sandbox-policy.ts",
	"apps/vscode/src/sdk/vscode-run-commands-tool.ts",
	"apps/vscode/src/sdk/sdk-interaction-coordinator.ts",
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c6.sp-mkt-root-downstream.host.test.ts",
	"sdk/packages/core/src/runtime/sandbox/canonical-paths.ts",
	"sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts",
	"sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile.ts",
]

/** Committed witness path — the report's single suite must name exactly this. */
const WITNESS_PATH =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c6.sp-mkt-root-downstream.host.test.ts"

const REQUIRED_CASES = ["MKT-D1", "MKT-D2", "MKT-D3", "MKT-D4"] as const

const BOUND_ARTIFACTS = [
	"mkt-report.json",
	"mkt-run.log",
	"D1-canonical-positive.evidence.json",
	"D1-canonical-positive.profile.txt",
	"D2-raw-fallback-alias.evidence.json",
	"D2-raw-fallback-alias.profile.txt",
	"D3-unresolvable-raw-root.evidence.json",
	"D4-isolation.evidence.json",
] as const

type Invocation = { head: string; tree: string; runId: string }
type SourceRow = { path: string; blobSha: string; sha256: string }
type Args = {
	expected: Invocation
	receipt: any
	report: any
	d1: any
	d2: any
	d3: any
	d4: any
	d1ProfileText: string
	d2ProfileText: string
	bound: { name: string; sha256: string }[]
	committedSources: SourceRow[]
}

function sha256Hex(buf: Buffer | string): string {
	return createHash("sha256").update(buf).digest("hex")
}

function git(args: string[]): string {
	return execFileSync("git", ["-C", REPO, ...args], { encoding: "utf8" }).trim()
}

function readJson(path: string): any {
	return JSON.parse(readFileSync(path, "utf8"))
}

/** Parse `--name=value` flags. Missing flags are an explicit fail-closed exit. */
function parseInvocation(): Invocation {
	const flags = new Map<string, string>()
	for (const a of process.argv.slice(3)) {
		const m = /^--([a-z-]+)=(.*)$/.exec(a)
		if (m) flags.set(m[1], m[2])
	}
	const head = flags.get("subject-head") ?? ""
	const tree = flags.get("subject-tree") ?? ""
	const runId = flags.get("run-id") ?? ""
	if (!/^[0-9a-f]{40}$/.test(head) || !/^[0-9a-f]{40}$/.test(tree) || runId.length === 0) {
		console.error(
			"FAIL-CLOSED: invocation must independently supply --subject-head=<40hex> --subject-tree=<40hex> --run-id=<nonempty>",
		)
		process.exit(4)
	}
	return { head, tree, runId }
}

/**
 * Committed-blob binding. For each roster path, resolve the blob at the SUPPLIED
 * subject HEAD (`<head>:<path>`) and hash the ACTUAL committed blob bytes. A
 * roster path absent from that committed tree yields an empty sha256 and is a
 * rejection (`SOURCE_NOT_IN_COMMITTED_SUBJECT`).
 */
function committedSources(subjectHead: string): SourceRow[] {
	return SOURCE_ROSTER.map((p) => {
		let blobSha = ""
		try {
			blobSha = git(["rev-parse", `${subjectHead}:${p}`])
		} catch {
			return { path: p, blobSha: "", sha256: "" }
		}
		const bytes = execFileSync("git", ["-C", REPO, "cat-file", "blob", blobSha], {
			encoding: "utf8",
			maxBuffer: 64 * 1024 * 1024,
		})
		return { path: p, blobSha, sha256: sha256Hex(Buffer.from(bytes, "utf8")) }
	})
}

/** Re-extract the create-only rule from the ACTUAL raw profile bytes. */
function extractCreateOnlyRule(profileText: string): string | undefined {
	const lines = profileText.split("\n")
	const start = lines.findIndex((l) => l.includes("(allow file-write-create"))
	if (start === -1) return undefined
	const block: string[] = [lines[start]]
	for (let i = start + 1; i < lines.length; i++) {
		block.push(lines[i])
		if (lines[i].trim() === ")") break
	}
	return block.join("\n")
}

function cleanAbsolute(p: unknown): string {
	return typeof p === "string" && p.startsWith("/") ? p : ""
}

/**
 * The validator. Every expected fact arrives from the invocation-supplied
 * subject/run, the committed blobs at that subject and the actual bytes.
 */
function validate(a: Args): { ok: boolean; tokens: string[] } {
	const t: string[] = []

	// ---- Subject / run identity (independently supplied) -------------------
	if (a.receipt?.subject?.head !== a.expected.head) t.push("SUBJECT_HEAD_MISMATCH")
	if (a.receipt?.subject?.tree !== a.expected.tree) t.push("SUBJECT_TREE_MISMATCH")
	if (a.receipt?.runId !== a.expected.runId) t.push("RUN_ID_MISMATCH")

	// ---- Report identity: one suite, exact witness, 4 designated cases ----
	const suites: any[] = Array.isArray(a.report?.testResults) ? a.report.testResults : []
	if (suites.length !== 1) t.push("REPORT_SUITE_COUNT_MISMATCH")
	const suite = suites[0]
	if (!suite || !String(suite.name ?? "").replaceAll("\\", "/").endsWith(WITNESS_PATH)) {
		t.push("REPORT_SUITE_IDENTITY_MISMATCH")
	}
	const results: any[] = Array.isArray(suite?.assertionResults) ? suite.assertionResults : []
	if (results.length !== REQUIRED_CASES.length) t.push("REPORT_CASE_COUNT_MISMATCH")
	const titles: string[] = results.map((r) => String(r?.title ?? ""))
	for (const c of REQUIRED_CASES) {
		const hits = titles.filter((x) => x.startsWith(c))
		if (hits.length === 0) t.push(`MISSING_REQUIRED_CASE:${c}`)
		if (hits.length > 1) t.push(`DUPLICATE_REQUIRED_CASE:${c}`)
	}
	if (results.some((r) => r?.status !== "passed")) t.push("REPORT_CASE_NOT_PASSED")
	if ((a.report?.numFailedTests ?? 0) !== 0) t.push("REPORT_HAS_FAILED_TESTS")
	if ((a.report?.numPendingTests ?? 0) !== 0) t.push("REPORT_HAS_SKIPPED_OR_PENDING")
	if ((a.report?.numTodoTests ?? 0) !== 0) t.push("REPORT_HAS_TODO")
	if (a.report?.success !== true) t.push("REPORT_NOT_SUCCESS")

	// ---- Bound artifact digests (actual bytes, exact roster) --------------
	const boundNames = a.bound.map((b) => b.name)
	for (const name of BOUND_ARTIFACTS) {
		const rows = boundNames.filter((x) => x === name)
		if (rows.length === 0) t.push(`BOUND_ARTIFACT_MISSING:${name}`)
		if (rows.length > 1) t.push(`BOUND_ARTIFACT_DUPLICATE:${name}`)
	}
	for (const b of a.bound) {
		if (!(BOUND_ARTIFACTS as readonly string[]).includes(b.name)) {
			t.push(`BOUND_ARTIFACT_UNEXPECTED:${b.name}`)
		}
		const rows = (a.receipt?.boundDigests as { name: string; sha256: string }[] | undefined ?? []).filter(
			(x) => x.name === b.name,
		)
		if (rows.length === 0) t.push(`BIND_DIGEST_MISSING:${b.name}`)
		else if (rows.length > 1) t.push(`BIND_DIGEST_DUPLICATE:${b.name}`)
		else if (rows[0].sha256 !== b.sha256) t.push(`BIND_DIGEST_MISMATCH:${b.name}`)
	}

	// ---- D1 canonical positive: RAW profile bytes re-derive the rule ------
	const d1Canonical = cleanAbsolute(a.d1?.capabilityRoot)
	if (a.d1?.classification !== "CANONICAL_POSITIVE") t.push("D1_CLASSIFICATION_MISMATCH")
	if (a.d1?.supervisorCount !== 1) t.push("D1_SUPERVISOR_COUNT_MISMATCH")
	if (a.d1?.sandboxExecSpawnCount !== 0) t.push("D1_NATIVE_SPAWN_OBSERVED")
	if (d1Canonical === "") t.push("D1_CAPABILITY_ROOT_NOT_ABSOLUTE")
	if (a.d1?.profileSha256 !== sha256Hex(a.d1ProfileText)) t.push("D1_RAW_PROFILE_DIGEST_MISMATCH")
	const d1RawRule = extractCreateOnlyRule(a.d1ProfileText)
	if (!d1RawRule) t.push("D1_RAW_PROFILE_RULE_ABSENT")
	if (d1RawRule && a.d1?.profileRule !== d1RawRule) t.push("D1_SIDECAR_RULE_NOT_RAW_RULE")
	if (d1RawRule && d1Canonical && !d1RawRule.includes(`(subpath "${d1Canonical}")`)) {
		t.push("D1_CANONICAL_ROOT_NOT_BOUND_IN_RAW_PROFILE")
	}

	// ---- D2 raw host fallback alias -> canonicalized at backend -----------
	if (a.d2?.classification !== "CANONICALIZED_AT_BACKEND") t.push("D2_CLASSIFICATION_MISMATCH")
	const d2Raw = cleanAbsolute(a.d2?.rawHostGetconfRoot)
	const d2Canonical = cleanAbsolute(a.d2?.independentExpectedCanonical)
	if (d2Raw === "") t.push("D2_RAW_ALIAS_NOT_ABSOLUTE")
	if (d2Canonical === "") t.push("D2_CANONICAL_NOT_ABSOLUTE")
	if (d2Raw !== "" && d2Raw === d2Canonical) t.push("D2_RAW_EQUALS_CANONICAL_NOT_DISTINGUISHED")
	if (a.d2?.collectorRealpathOutcome !== "override-throw") t.push("D2_COLLECTOR_FAILURE_NOT_OBSERVED")
	if (a.d2?.sandboxExecSpawnCount !== 0) t.push("D2_NATIVE_SPAWN_OBSERVED")
	if (a.d2?.profileSha256 !== sha256Hex(a.d2ProfileText)) t.push("D2_RAW_PROFILE_DIGEST_MISMATCH")
	const d2RawRule = extractCreateOnlyRule(a.d2ProfileText)
	if (!d2RawRule) t.push("D2_RAW_PROFILE_RULE_ABSENT")
	if (d2RawRule && a.d2?.profileRule !== d2RawRule) t.push("D2_SIDECAR_RULE_NOT_RAW_RULE")
	if (d2RawRule && d2Canonical && !d2RawRule.includes(`(subpath "${d2Canonical}")`)) {
		t.push("D2_PROFILE_NOT_BOUND_TO_CANONICAL")
	}
	if (d2RawRule && d2Raw && d2RawRule.includes(`(subpath "${d2Raw}")`)) {
		t.push("D2_PROFILE_BOUND_TO_RAW_ALIAS")
	}

	// ---- D3 unresolvable raw root -> refused at backend -------------------
	if (a.d3?.classification !== "REFUSED_AT_BACKEND") t.push("D3_CLASSIFICATION_MISMATCH")
	if (a.d3?.supervisorCount !== 0) t.push("D3_SUPERVISOR_ON_REFUSAL")
	if (a.d3?.sandboxExecSpawnCount !== 0) t.push("D3_NATIVE_SPAWN_ON_REFUSAL")
	const d3Refusal = JSON.stringify(a.d3?.refusalJobResult ?? [])
	if (!d3Refusal.includes("canonicalization-failed")) t.push("D3_REFUSAL_NOT_CANONICALIZATION")
	if (cleanAbsolute(a.d3?.rawHostGetconfRoot) !== cleanAbsolute(a.d3?.capabilityRoot)) {
		t.push("D3_CAPABILITY_ROOT_MISMATCH")
	}

	// ---- D4 isolation + forged metadata refusal --------------------------
	if (a.d4?.neighborCreateOnlyRule !== null) t.push("D4_NEIGHBOR_HAS_CREATE_ONLY_RULE")
	if (a.d4?.laterCreateOnlyRule !== null) t.push("D4_LATER_HAS_CREATE_ONLY_RULE")
	if (a.d4?.forgedDecisions !== 0) t.push("D4_FORGED_DECISIONS_NONZERO")
	if (a.d4?.sandboxExecSpawnCount !== 0) t.push("D4_NATIVE_SPAWN_OBSERVED")
	const caps: any[] = Array.isArray(a.d4?.contextCaps) ? a.d4.contextCaps : []
	if (!caps[0] || caps[0].kind !== "filesystem-create-only") {
		t.push("D4_REVIEWED_CAPABILITY_MISSING")
	}
	if (caps[1] !== null) t.push("D4_NEIGHBOR_CAPABILITY_PRESENT")

	// ---- Source roster: exact, committed-blob bound -----------------------
	const receiptSources: any[] = Array.isArray(a.receipt?.sources) ? a.receipt.sources : []
	if (receiptSources.length !== SOURCE_ROSTER.length) t.push("SOURCE_ROSTER_COUNT_MISMATCH")
	const seen = new Set<string>()
	for (const rs of receiptSources) {
		const p = String(rs?.path ?? "")
		if (!(SOURCE_ROSTER as readonly string[]).includes(p)) {
			t.push(`SOURCE_ROSTER_UNEXPECTED:${p}`)
			continue
		}
		if (seen.has(p)) t.push(`SOURCE_ROSTER_DUPLICATE:${p}`)
		seen.add(p)
	}
	for (const cs of a.committedSources) {
		if (cs.sha256 === "") {
			t.push(`SOURCE_NOT_IN_COMMITTED_SUBJECT:${cs.path}`)
			continue
		}
		const r = receiptSources.find((x) => x?.path === cs.path)
		if (!r) t.push(`SOURCE_MISSING:${cs.path}`)
		else if (r.sha256 !== cs.sha256) t.push(`SOURCE_HASH_MISMATCH:${cs.path}`)
	}

	return { ok: t.length === 0, tokens: t }
}

const REPORT = join(HERE, "mkt-report.json")
const D1 = join(HERE, "D1-canonical-positive.evidence.json")
const D2 = join(HERE, "D2-raw-fallback-alias.evidence.json")
const D3 = join(HERE, "D3-unresolvable-raw-root.evidence.json")
const D4 = join(HERE, "D4-isolation.evidence.json")
const D1_PROFILE = join(HERE, "D1-canonical-positive.profile.txt")
const D2_PROFILE = join(HERE, "D2-raw-fallback-alias.profile.txt")
const RECEIPT = join(HERE, "sp-mkt-root-downstream-receipt.json")
const SOURCE_IDENTITIES = join(HERE, "source-identities.json")

function boundDigests(): { name: string; sha256: string }[] {
	return BOUND_ARTIFACTS.map((name) => ({ name, sha256: sha256Hex(readFileSync(join(HERE, name)) as Buffer) }))
}

/** Build validator arguments from the invocation, actual bytes and receipt. */
function buildArgs(inv: Invocation): Args {
	return {
		// Copy so a negative mutation never leaks into the shared invocation.
		expected: { ...inv },
		receipt: readJson(RECEIPT),
		report: readJson(REPORT),
		d1: readJson(D1),
		d2: readJson(D2),
		d3: readJson(D3),
		d4: readJson(D4),
		d1ProfileText: readFileSync(D1_PROFILE, "utf8"),
		d2ProfileText: readFileSync(D2_PROFILE, "utf8"),
		bound: boundDigests(),
		committedSources: committedSources(inv.head),
	}
}

function assertCommittedTrackedCleanSubject(inv: Invocation): void {
	const head = git(["rev-parse", "HEAD"])
	const tree = git(["rev-parse", "HEAD^{tree}"])
	if (head !== inv.head || tree !== inv.tree) {
		console.error(
			`FAIL-CLOSED: invocation subject ${inv.head}/${inv.tree} is not the checkout HEAD/TREE ${head}/${tree}`,
		)
		process.exit(5)
	}
	const dirty = git(["status", "--porcelain", "--untracked-files=no"]).trim()
	if (dirty !== "") {
		console.error("FAIL-CLOSED: tracked working tree is NOT clean:\n" + dirty)
		process.exit(6)
	}
	// The witness must EXIST in the committed subject tree.
	try {
		git(["rev-parse", `${inv.head}:${WITNESS_PATH}`])
	} catch {
		console.error(`FAIL-CLOSED: witness ${WITNESS_PATH} is NOT committed at subject ${inv.head}`)
		process.exit(7)
	}
}

function produce(inv: Invocation): void {
	assertCommittedTrackedCleanSubject(inv)
	const sources = committedSources(inv.head).map(({ path, sha256 }) => ({ path, sha256 }))
	const receipt = {
		actId: "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6-C1",
		scope: "SP-MKT-ROOT-DOWNSTREAM",
		row: "C-MKTEMP-EVIDENCE-SCOPE",
		subject: { head: inv.head, tree: inv.tree },
		runId: inv.runId,
		requiredCases: REQUIRED_CASES,
		sourceRoster: SOURCE_ROSTER,
		boundDigests: boundDigests(),
		sources,
		note: "LOCAL scope receipt only (not a canonical machine join); fix-forward of the C6 receipt with invocation-supplied subject/run and committed-blob source binding. Downstream REAL backend canonicalizeSandboxRoot + generateSeatbeltProfile; no native Seatbelt enforcement or OS execution claimed.",
	}
	writeFileSync(
		SOURCE_IDENTITIES,
		JSON.stringify({ subject: { head: inv.head, tree: inv.tree }, runId: inv.runId, sources }, null, 2) + "\n",
	)
	writeFileSync(RECEIPT, JSON.stringify(receipt, null, 2) + "\n")
	console.log("SP_MKT_RECEIPT_SUBJECT_HEAD=" + inv.head)
	console.log("SP_MKT_RECEIPT_SUBJECT_TREE=" + inv.tree)
	console.log("SP_MKT_RECEIPT_RUN_ID=" + inv.runId)
	console.log("SP_MKT_RECEIPT_SHA256=" + sha256Hex(readFileSync(RECEIPT) as Buffer))
}

function print(outcome: { ok: boolean; tokens: string[] }, label: string): void {
	console.log(`${label}=${outcome.ok ? "ACCEPTED" : "REJECTED"}`)
	if (!outcome.ok) console.log("TOKENS=" + outcome.tokens.join(","))
}

function validateCurrent(inv: Invocation): void {
	print(validate(buildArgs(inv)), "SP_MKT_RECEIPT")
}

type Mutation = (a: Args) => void

function negatives(inv: Invocation): void {
	// Positive control: unmutated bundle must be ACCEPTED.
	print(validate(buildArgs(inv)), "NEG_POSITIVE_CONTROL")

	const cases: Array<[string, Mutation, string]> = [
		// --- 11 incumbent negative semantics -------------------------------
		["wrong_subject_head", (a) => { a.receipt.subject.head = "0".repeat(40) }, "SUBJECT_HEAD_MISMATCH"],
		["wrong_subject_tree", (a) => { a.receipt.subject.tree = "1".repeat(40) }, "SUBJECT_TREE_MISMATCH"],
		["wrong_run_id", (a) => { a.receipt.runId = "c6c1mkt-wrong" }, "RUN_ID_MISMATCH"],
		[
			"d2_raw_equals_canonical",
			(a) => { a.d2.independentExpectedCanonical = a.d2.rawHostGetconfRoot },
			"D2_RAW_EQUALS_CANONICAL_NOT_DISTINGUISHED",
		],
		[
			"d2_profile_bound_to_raw",
			(a) => {
				// Sidecar claims the canonical root, but the RAW profile actually binds the raw alias.
				const raw = a.d2.rawHostGetconfRoot
				a.d2ProfileText = a.d2ProfileText.replace(
					`(subpath "${a.d2.independentExpectedCanonical}")`,
					`(subpath "${raw}")`,
				)
				a.d2.profileSha256 = sha256Hex(a.d2ProfileText)
				a.d2.profileRule = extractCreateOnlyRule(a.d2ProfileText)
			},
			"D2_PROFILE_BOUND_TO_RAW_ALIAS",
		],
		["d3_supervisor_on_refusal", (a) => { a.d3.supervisorCount = 1 }, "D3_SUPERVISOR_ON_REFUSAL"],
		["d4_neighbor_rule_present", (a) => { a.d4.neighborCreateOnlyRule = "(allow file-write-create)" }, "D4_NEIGHBOR_HAS_CREATE_ONLY_RULE"],
		["report_case_skipped", (a) => { a.report.testResults[0].assertionResults[0].status = "skipped" }, "REPORT_CASE_NOT_PASSED"],
		["report_missing_case", (a) => { a.report.testResults[0].assertionResults.pop() }, "REPORT_CASE_COUNT_MISMATCH"],
		[
			"source_hash_changed",
			(a) => { a.receipt.sources[0].sha256 = "2".repeat(64) },
			"SOURCE_HASH_MISMATCH:apps/vscode/vitest.config.ts",
		],
		[
			"bind_digest_missing",
			(a) => { a.receipt.boundDigests = a.receipt.boundDigests.filter((b: any) => b.name !== "mkt-report.json") },
			"BIND_DIGEST_MISSING:mkt-report.json",
		],

		// --- New controls required by the C6 review finding ----------------
		[
			"absent_committed_witness",
			(a) => {
				// Simulate a subject whose committed tree does NOT contain the witness.
				a.committedSources = a.committedSources.map((s) =>
					s.path === WITNESS_PATH ? { path: s.path, blobSha: "", sha256: "" } : s,
				)
			},
			"SOURCE_NOT_IN_COMMITTED_SUBJECT",
		],
		[
			"source_roster_entry_extra",
			(a) => { a.receipt.sources.push({ path: "apps/vscode/src/sdk/extra-not-in-roster.ts", sha256: "3".repeat(64) }) },
			"SOURCE_ROSTER_COUNT_MISMATCH",
		],
		[
			"source_roster_entry_duplicate",
			(a) => { a.receipt.sources.push({ ...a.receipt.sources[0] }) },
			"SOURCE_ROSTER_DUPLICATE",
		],
		[
			"source_roster_entry_missing",
			(a) => { a.receipt.sources = a.receipt.sources.slice(1) },
			"SOURCE_MISSING",
		],
		[
			"extra_report_row",
			(a) => {
				a.report.testResults[0].assertionResults.push({
					...a.report.testResults[0].assertionResults[0],
					title: "MKT-D5 unrelated",
				})
			},
			"REPORT_CASE_COUNT_MISMATCH",
		],
		[
			"duplicate_designated_row",
			(a) => {
				// 4 rows still, but D1 duplicated and D4 absent.
				a.report.testResults[0].assertionResults[3] = {
					...a.report.testResults[0].assertionResults[0],
					title: "MKT-D1 second copy",
				}
			},
			"DUPLICATE_REQUIRED_CASE:MKT-D1",
		],
		[
			"unrelated_suite",
			(a) => {
				a.report.testResults[0].name =
					"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/apps/vscode/src/sdk/__tests__/some-other.host.test.ts"
			},
			"REPORT_SUITE_IDENTITY_MISMATCH",
		],
		[
			"modified_rehashed_raw_profile",
			(a) => {
				// The raw profile is MODIFIED (it no longer binds the canonical root) and
				// REHASHED so profileSha256 matches the new bytes. The <= sidecar classification
				// strings are left UNCHANGED. Rejection must be SEMANTIC, not a digest mismatch.
				const originalRule = extractCreateOnlyRule(a.d1ProfileText)!
				const mutatedRule = originalRule.replace(
					`(subpath "${a.d1.capabilityRoot}")`,
					`(subpath "/tmp/not-the-canonical-root")`,
				)
				a.d1ProfileText = a.d1ProfileText.replace(originalRule, mutatedRule)
				a.d1.profileSha256 = sha256Hex(a.d1ProfileText) // self-consistent rehash
				// d1.classification and d1.profileRule deliberately left as they were.
			},
			"D1_SIDECAR_RULE_NOT_RAW_RULE",
		],
	]

	let allRejected = true
	for (const [name, mutate, expectedToken] of cases) {
		const a = buildArgs(inv)
		mutate(a)
		const outcome = validate(a)
		const rejected = !outcome.ok && outcome.tokens.some((tok) => tok.includes(expectedToken))
		if (!rejected) allRejected = false
		console.log(
			`NEG_${name}=${rejected ? "REJECTED_AS_EXPECTED" : "UNEXPECTED_RESULT"} tokens=${outcome.tokens.join(",")}`,
		)
	}
	console.log(`NEGATIVES_ALL_REJECTED=${allRejected}`)
}

const mode = process.argv[2] ?? "validate"
const invocation = parseInvocation()
if (mode === "produce") produce(invocation)
else if (mode === "validate") validateCurrent(invocation)
else if (mode === "negatives") negatives(invocation)
else {
	console.error(`unknown mode ${mode}`)
	process.exit(2)
}
