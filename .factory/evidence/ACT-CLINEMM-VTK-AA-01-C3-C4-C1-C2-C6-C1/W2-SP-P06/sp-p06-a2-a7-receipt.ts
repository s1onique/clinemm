/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6-C1 — SP-P06-A2-A7-SCOPE local receipt
 * producer + validator + negative controls.
 *
 * Modes (expected subject/run are INDEPENDENTLY SUPPLIED by the invocation):
 *   bun sp-p06-a2-a7-receipt.ts produce   --subject-head=<h> --subject-tree=<t> --run-id=<id>
 *   bun sp-p06-a2-a7-receipt.ts validate  --subject-head=<h> --subject-tree=<t> --run-id=<id>
 *   bun sp-p06-a2-a7-receipt.ts negatives --subject-head=<h> --subject-tree=<t> --run-id=<id>
 *
 * LOCAL scope receipt only (not a canonical machine join). The validator re-derives
 * every expected fact from the supplied committed subject, the committed blobs at
 * that subject, the frozen required-coverage contract and the actual report /
 * artifact bytes — never from the receipt's own self-certification.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const HERE = import.meta.dir
const REPO = join(HERE, "../../../..")

const ROW = "P06"
const SCOPE = "SP-P06-A2-A7-SCOPE"
const REQUIRED_FAMILIES = ["M03", "M13", "M21"] as const
const RP03_PROTECTION = "RP-03-BLOCKED-ASK-SEPARATE"
const CONTRACT_PATH = "tools/formal-verification/verification/aa01c3c4c1.required-coverage.ts"

/** Independent literal source-domain roster (never read from the receipt). */
const INGRESS_ROSTER: readonly { id: string; path: string }[] = [
	{ id: "typed-policy-decisions", path: "apps/vscode/src/sdk/sdk-tool-policies.ts" },
	{ id: "canonical-command-policy", path: "sdk/packages/core/src/runtime/command-policy/command-policy.ts" },
	{ id: "command-policy-types", path: "sdk/packages/core/src/runtime/command-policy/command-policy-types.ts" },
	{ id: "coordinator-settle", path: "apps/vscode/src/sdk/sdk-interaction-coordinator.ts" },
	{ id: "approval-request-identity", path: "apps/vscode/src/sdk/approval-request-identity.ts" },
	{ id: "executor-obligation", path: "apps/vscode/src/sdk/command-job-manager.ts" },
	{ id: "operator-ingress", path: "apps/vscode/src/core/controller/task/askResponse.ts" },
	{ id: "ask-response-type", path: "apps/vscode/src/shared/WebviewMessage.ts" },
	{ id: "host-auth-collector", path: "apps/vscode/src/sdk/SdkController.ts" },
	{ id: "sandbox-policy", path: "apps/vscode/src/sdk/sandbox-policy.ts" },
	{ id: "canonical-paths", path: "sdk/packages/core/src/runtime/sandbox/canonical-paths.ts" },
	{ id: "seatbelt-backend", path: "sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts" },
	{ id: "seatbelt-profile", path: "sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile.ts" },
	{ id: "temp-authorities", path: "apps/vscode/src/shared/storage/temporaryExternalPathAuthorities.ts" },
	{ id: "structured-command-risk", path: "sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts" },
]

/** The three reachable production decision classes (allow | ask | deny). */
const ALLOWED_PRODUCTION_CLASSES = ["allow", "ask", "deny"]
/** Tokens that would indicate a FABRICATED separate-authority production ingress. */
const FORBIDDEN_PRODUCTION_TOKENS = ["blockedask", "esatisfy", "separategranted", "separateauthority"]

const MKT_WITNESS =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c6.sp-mkt-root-downstream.host.test.ts"

type ReportSpec = {
	id: string
	file: string
	configPath: string
	suites: readonly string[]
	requiredCases: readonly string[]
}

/** Independent literal report roster (relative to HERE). */
const REPORT_ROSTER: readonly ReportSpec[] = [
	{
		id: "A2-lifecycle-retention",
		file: "a2-lifecycle.report.json",
		configPath: "apps/vscode/vitest.config.ts",
		suites: [
			"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2-c2.approval-lifecycle.host.test.ts",
			"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2.response-ownership.host.test.ts",
			"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3.host-authority-revocation.host.test.ts",
			"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.p09-readmission.host.test.ts",
		],
		requiredCases: ["R16", "R11", "A09"],
	},
	{
		id: "A2-identity-order-sourcebound",
		file: "a2-sp-identity-sourcebound.report.json",
		configPath: "apps/vscode/vitest.config.aa01-agents-source.ts",
		suites: [
			"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c2-c3-c1.sp-identity-order.host.test.ts",
			"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c2-c3.r11p5-residual.host.test.ts",
		],
		requiredCases: ["SP-AIO-1", "SP-AIO-2", "SP-AIO-3", "SP-AIO-4", "SP-AIO-5", "SP-AIO-6", "R11-P5a", "R11-P5d"],
	},
	{
		id: "A7-execution-constraint",
		file: "a7-execution-constraint.report.json",
		configPath: "apps/vscode/vitest.config.ts",
		suites: [
			"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts",
		],
		requiredCases: [
			"X04-4",
			"S04a",
			"X04-3a",
			"X04-3b",
			"S04c",
			"S04b",
			"X14-4a",
			"X14-4b",
			"X14-4c",
			"X14-4d",
			"T02",
			"T03",
			"T04",
			"S02",
			"S03a",
			"S03b",
			"SP-S02-BARRIER",
		],
	},
	{
		id: "A7-mkt-fresh",
		file: "../MKT/mkt-report.json",
		configPath: "apps/vscode/vitest.config.ts",
		suites: [MKT_WITNESS],
		requiredCases: ["MKT-D1", "MKT-D2", "MKT-D3", "MKT-D4"],
	},
]

type Join =
	| { id: string; kind: "jsonPath"; source: string; path: string; expected: unknown }
	| { id: string; kind: "eventCount"; source: string; caseId: string; eventKind: string; role: string; expected: number }
	| { id: string; kind: "distinctToolCallIds"; source: string; caseId: string; eventKind: string; expected: number }

const MKT_EVIDENCE = (n: string) => `../MKT/${n}`

/** Independent literal join roster: occurrence / authority / fact / effect facts. */
const JOINS: readonly Join[] = [
	{ id: "A7-MKT-D1-supervisor-one", kind: "jsonPath", source: MKT_EVIDENCE("D1-canonical-positive.evidence.json"), path: "supervisorCount", expected: 1 },
	{ id: "A7-MKT-D1-no-native-spawn", kind: "jsonPath", source: MKT_EVIDENCE("D1-canonical-positive.evidence.json"), path: "sandboxExecSpawnCount", expected: 0 },
	{ id: "A7-MKT-D3-refusal-zero-supervisor", kind: "jsonPath", source: MKT_EVIDENCE("D3-unresolvable-raw-root.evidence.json"), path: "supervisorCount", expected: 0 },
	{ id: "A7-MKT-D4-forged-zero-decisions", kind: "jsonPath", source: MKT_EVIDENCE("D4-isolation.evidence.json"), path: "forgedDecisions", expected: 0 },
	{ id: "A7-MKT-D4-neighbor-null-rule", kind: "jsonPath", source: MKT_EVIDENCE("D4-isolation.evidence.json"), path: "neighborCreateOnlyRule", expected: null },
	{ id: "A7-S02-barrier-sdk-admissions", kind: "jsonPath", source: "sp-s02-barrier.artifact.json", path: "counts.sdkAdmissions", expected: 1 },
	{ id: "A7-S02-barrier-prepares-zero", kind: "jsonPath", source: "sp-s02-barrier.artifact.json", path: "counts.prepares", expected: 0 },
	{ id: "A7-S02-barrier-supervisors-zero", kind: "jsonPath", source: "sp-s02-barrier.artifact.json", path: "counts.supervisors", expected: 0 },
	{ id: "A2-SP-AIO-1-subject-zero-entry", kind: "eventCount", source: "sp-event-artifact.json", caseId: "SP-AIO-1", eventKind: "executor", role: "subject", expected: 0 },
	{ id: "A2-SP-AIO-1-manual-no-zero-entry", kind: "eventCount", source: "sp-event-artifact.json", caseId: "SP-AIO-1", eventKind: "executor", role: "control_no", expected: 0 },
	{ id: "A2-SP-AIO-1-own-yes-once", kind: "eventCount", source: "sp-event-artifact.json", caseId: "SP-AIO-1", eventKind: "executor", role: "control_yes", expected: 1 },
	{ id: "A2-SP-AIO-5-distinct-toolcallids", kind: "distinctToolCallIds", source: "sp-event-artifact.json", caseId: "SP-AIO-5", eventKind: "executor", expected: 2 },
	{ id: "A2-SP-AIO-2-epoch-fence", kind: "eventCount", source: "sp-event-artifact.json", caseId: "SP-AIO-2", eventKind: "epoch_fence", role: "subject", expected: 1 },
	{ id: "A2-SP-AIO-3-terminal-fence", kind: "eventCount", source: "sp-event-artifact.json", caseId: "SP-AIO-3", eventKind: "epoch_fence", role: "subject", expected: 1 },
]

/** Predecessor receipts cited with their OWN subject identity (never relabelled fresh). */
const PREDECESSORS: readonly string[] = [
	"../../../evidence/ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C2/SHA-256SUMS",
	"../../../evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1/SHA-256SUMS",
	"../../../evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1/w2-sp-identity-order/sp-auto-identity-order-receipt.json",
]

const RECEIPT = join(HERE, "sp-p06-a2-a7-receipt.json")
const MKT_RECEIPT = join(HERE, "../MKT/sp-mkt-root-downstream-receipt.json")

type Invocation = { head: string; tree: string; runId: string }

function sha256Hex(buf: Buffer | string): string {
	return createHash("sha256").update(buf).digest("hex")
}

function git(args: string[]): string {
	return execFileSync("git", ["-C", REPO, ...args], { encoding: "utf8" }).trim()
}

function readJson(path: string): any {
	return JSON.parse(readFileSync(path, "utf8"))
}

function blobAt(head: string, repoPath: string): { blobSha: string; sha256: string } {
	try {
		const blobSha = git(["rev-parse", `${head}:${repoPath}`])
		const bytes = execFileSync("git", ["-C", REPO, "cat-file", "blob", blobSha], {
			encoding: "utf8",
			maxBuffer: 64 * 1024 * 1024,
		})
		return { blobSha, sha256: sha256Hex(Buffer.from(bytes, "utf8")) }
	} catch {
		return { blobSha: "", sha256: "" }
	}
}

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

/** Read a JSON value at a dot path (e.g. "counts.supervisors"). Returns undefined if absent. */
function atPath(root: any, path: string): unknown {
	let cur: any = root
	for (const part of path.split(".")) {
		if (cur === null || cur === undefined) return undefined
		cur = cur[part]
	}
	return cur
}

type Args = {
	expected: Invocation
	receipt: any
	reports: { spec: ReportSpec; report: any; sha256: string }[]
	artifacts: Map<string, any>
	artifactDigests: Map<string, string>
	predecessorDigests: Map<string, string>
	committedIngress: Map<string, { blobSha: string; sha256: string }>
	committedReportBlobs: Map<string, { blobSha: string; sha256: string }>
	contractText: string
	mktReceipt: any
	mktReceiptSha256: string
	mktReport: any
	mktRosterConserved: boolean
}

/** Parse the frozen contract's RP-03 protection + disposition map entry. */
function contractFacts(text: string): {
	families: string[]
	abstractPermitted: boolean | null
	disposition: string | null
	variants: string[]
} {
	const fam = new RegExp(
		`id:\\s*"${RP03_PROTECTION}"[\\s\\S]*?proofFamilies:\\s*\\[([^\\]]*)\\][\\s\\S]*?abstractExclusionPermitted:\\s*(true|false)`,
	).exec(text)
	const families = fam ? fam[1].split(",").map((s) => s.trim().replaceAll('"', "")).filter(Boolean) : []
	const abstractPermitted = fam ? fam[2] === "true" : null
	const disp = new RegExp(
		`protection:\\s*"${RP03_PROTECTION}"[\\s\\S]*?disposition:\\s*"([A-Z_]+)"[\\s\\S]*?variants:\\s*\\[([^\\]]*)\\]`,
	).exec(text)
	return {
		families,
		abstractPermitted,
		disposition: disp ? disp[1] : null,
		variants: disp ? disp[2].split(",").map((s) => s.trim().replaceAll('"', "")).filter(Boolean) : [],
	}
}

function validate(a: Args): { ok: boolean; tokens: string[] } {
	const t: string[] = []

	// ---- Subject / run identity (independently supplied) -------------------
	if (a.receipt?.subject?.head !== a.expected.head) t.push("SUBJECT_HEAD_MISMATCH")
	if (a.receipt?.subject?.tree !== a.expected.tree) t.push("SUBJECT_TREE_MISMATCH")
	if (a.receipt?.runId !== a.expected.runId) t.push("RUN_ID_MISMATCH")
	if (a.receipt?.row !== ROW) t.push("ROW_MISMATCH")
	if (a.receipt?.scope !== SCOPE) t.push("SCOPE_MISMATCH")

	// ---- Frozen contract: families + permitted exclusion type -------------
	const cf = contractFacts(a.contractText)
	if (JSON.stringify([...cf.families].sort()) !== JSON.stringify([...REQUIRED_FAMILIES].sort())) {
		t.push("CONTRACT_FAMILY_MISMATCH")
	}
	if (cf.abstractPermitted !== true) t.push("CONTRACT_ABSTRACT_EXCLUSION_NOT_PERMITTED")
	if (cf.disposition !== "ABSTRACT_ONLY_EXCLUSION") t.push("CONTRACT_DISPOSITION_NOT_ABSTRACT_EXCLUSION")
	if (cf.variants.length !== 0) t.push("CONTRACT_FAUX_MUTANT_VARIANTS")
	if (JSON.stringify([...(a.receipt?.families ?? [])].sort()) !== JSON.stringify([...REQUIRED_FAMILIES].sort())) {
		t.push("RECEIPT_FAMILY_MISMATCH")
	}
	const rp03 = a.receipt?.rp03 ?? {}
	if (rp03.protection !== RP03_PROTECTION) t.push("RP03_PROTECTION_MISMATCH")
	if (rp03.disposition !== "ABSTRACT_ONLY_EXCLUSION") t.push("RP03_DISPOSITION_UNSUPPORTED")
	if ((rp03.variants ?? []).length !== 0) t.push("RP03_FAUX_MUTANT_KILL")
	if (rp03.disposition === "KILLED_CONCRETE_MUTANT" && (rp03.variants ?? []).length === 0) {
		t.push("RP03_UNSUPPORTED_EXCLUSION_TYPE")
	}

	// ---- Typed source-domain ingress map (committed blob bound) -----------
	const ingress: any[] = Array.isArray(a.receipt?.ingressMap) ? a.receipt.ingressMap : []
	if (ingress.length !== INGRESS_ROSTER.length) t.push("INGRESS_ROSTER_COUNT_MISMATCH")
	for (const row of ingress) {
		const id = String(row?.id ?? "")
		const spec = INGRESS_ROSTER.find((r) => r.id === id)
		if (!spec) { t.push(`INGRESS_UNEXPECTED:${id}`); continue }
		if (row.path !== spec.path) t.push(`INGRESS_PATH_MISMATCH:${id}`)
		const env = a.committedIngress.get(id)
		if (!env || env.sha256 === "") { t.push(`INGRESS_SOURCE_NOT_COMMITTED:${spec.path}`); continue }
		if (row.sha256 !== env.sha256) t.push(`INGRESS_DIGEST_MISMATCH:${id}`)
		const classes = (row.decisionClasses ?? []) as string[]
		for (const c of classes) {
			if (!ALLOWED_PRODUCTION_CLASSES.includes(String(c).toLowerCase())) {
				t.push(`INGRESS_DISALLOWED_DECISION_CLASS:${id}:${c}`)
			}
		}
		for (const tok of FORBIDDEN_PRODUCTION_TOKENS) {
			if (String(row.governing ?? "").toLowerCase().includes(tok)) {
				t.push(`INGRESS_FABRICATED_SEPARATE_AUTHORITY_TOKEN:${id}:${tok}`)
			}
		}
		if (String(row.governing ?? "").trim() === "") t.push(`INGRESS_GOVERNING_EMPTY:${id}`)
		if (String(row.admittedTransition ?? "").trim() === "") t.push(`INGRESS_TRANSITION_EMPTY:${id}`)
	}

	// ---- Reports: exact designated zero-skip, digest + committed blobs ---
	for (const spec of REPORT_ROSTER) {
		const found = a.reports.find((r) => r.spec.id === spec.id)
		if (!found) { t.push(`REPORT_MISSING:${spec.id}`); continue }
		const rep = found.report
		if ((rep?.numFailedTests ?? 0) !== 0) t.push(`REPORT_HAS_FAILED_TESTS:${spec.id}`)
		if ((rep?.numPendingTests ?? 0) !== 0) t.push(`REPORT_HAS_SKIPPED_OR_PENDING:${spec.id}`)
		if ((rep?.numTodoTests ?? 0) !== 0) t.push(`REPORT_HAS_TODO:${spec.id}`)
		if (rep?.success !== true) t.push(`REPORT_NOT_SUCCESS:${spec.id}`)
		const suites: any[] = Array.isArray(rep?.testResults) ? rep.testResults : []
		if (suites.length !== spec.suites.length) t.push(`REPORT_SUITE_COUNT_MISMATCH:${spec.id}`)
		for (const s of suites) {
			const nm = String(s?.name ?? "").replaceAll("\\", "/")
			if (!spec.suites.some((expected) => nm.endsWith(expected))) {
				t.push(`REPORT_SUITE_UNRELATED:${spec.id}:${nm.split("/").slice(-1)[0]}`)
			}
			for (const ar of (s?.assertionResults ?? []) as any[]) {
				if (ar?.status !== "passed") t.push(`REPORT_CASE_NOT_PASSED:${spec.id}:${ar?.title}`)
			}
		}
		const titles: string[] = suites.flatMap((s: any) =>
			(s?.assertionResults ?? []).map((r: any) => String(r?.title ?? "")),
		)
		for (const rc of spec.requiredCases) {
			const hits = titles.filter((x) => x.startsWith(rc))
			if (hits.length === 0) t.push(`REPORT_REQUIRED_CASE_MISSING:${spec.id}:${rc}`)
		}
		const rr = (a.receipt?.reports ?? []).find((r: any) => r?.id === spec.id)
		if (!rr) t.push(`RECEIPT_REPORT_ROW_MISSING:${spec.id}`)
		else {
			if (rr.sha256 !== found.sha256) t.push(`RECEIPT_REPORT_DIGEST_MISMATCH:${spec.id}`)
			const cb = a.committedReportBlobs.get(`config:${spec.id}`)
			if (!cb || cb.sha256 === "") t.push(`CONFIG_NOT_COMMITTED:${spec.configPath}`)
			else if (rr.configSha256 !== cb.sha256) t.push(`RECEIPT_CONFIG_DIGEST_MISMATCH:${spec.id}`)
			for (const suite of spec.suites) {
				const sb = a.committedReportBlobs.get(`suite:${spec.id}:${suite}`)
				if (!sb || sb.sha256 === "") { t.push(`SUITE_NOT_COMMITTED:${suite}`); continue }
				const row = (rr.suiteDigests ?? []).find((x: any) => x?.path === suite)
				if (!row) t.push(`RECEIPT_SUITE_ROW_MISSING:${spec.id}:${suite}`)
				else if (row.sha256 !== sb.sha256) t.push(`RECEIPT_SUITE_DIGEST_MISMATCH:${spec.id}:${suite}`)
			}
		}
	}

	// ---- Joins: actual occurrence/authority/fact/effect observations ------
	const joinRows: any[] = Array.isArray(a.receipt?.joins) ? a.receipt.joins : []
	if (joinRows.length !== JOINS.length) t.push("JOIN_ROSTER_COUNT_MISMATCH")
	for (const j of JOINS) {
		const row = joinRows.find((r) => r?.id === j.id)
		if (!row) { t.push(`JOIN_MISSING:${j.id}`); continue }
		const art = a.artifacts.get(j.source)
		if (art === undefined) { t.push(`JOIN_ARTIFACT_MISSING:${j.source}`); continue }
		const actualDigest = a.artifactDigests.get(j.source) ?? ""
		if (row.source !== j.source) t.push(`JOIN_SOURCE_MISMATCH:${j.id}`)
		if (row.sourceSha256 !== actualDigest) t.push(`JOIN_ARTIFACT_DIGEST_MISMATCH:${j.id}`)
		let observed: unknown = undefined
		if (j.kind === "jsonPath") {
			observed = atPath(art, j.path)
		} else if (j.kind === "eventCount") {
			const c = (art?.cases ?? []).filter((c: any) => c?.caseId === j.caseId)
			observed = c
				.flatMap((c: any) => c?.events ?? [])
				.filter((e: any) => e?.kind === j.eventKind && e?.role === j.role).length
		} else {
			const c = (art?.cases ?? []).filter((c: any) => c?.caseId === j.caseId)
			const ids = c
				.flatMap((c: any) => c?.events ?? [])
				.filter((e: any) => e?.kind === j.eventKind)
				.map((e: any) => String(e?.toolCallId ?? ""))
			observed = new Set(ids.filter(Boolean)).size
		}
		if (JSON.stringify(observed) !== JSON.stringify(j.expected)) {
			t.push(`JOIN_OBSERVATION_MISMATCH:${j.id}`)
		}
		if (JSON.stringify(row.observed) !== JSON.stringify(observed)) {
			t.push(`JOIN_RECEIPT_CLAIM_MISMATCH:${j.id}`)
		}
		if (row.expected !== undefined && JSON.stringify(row.expected) !== JSON.stringify(j.expected)) {
			t.push(`JOIN_EXPECTED_MISMATCH:${j.id}`)
		}
	}

	// ---- Predecessor receipts (cited with their OWN subject identity) -----
	const predRows: any[] = Array.isArray(a.receipt?.predecessors) ? a.receipt.predecessors : []
	if (predRows.length !== PREDECESSORS.length) t.push("PREDECESSOR_COUNT_MISMATCH")
	for (const p of PREDECESSORS) {
		const row = predRows.find((r) => r?.path === p)
		if (!row) { t.push(`PREDECESSOR_MISSING:${p}`); continue }
		const actual = a.predecessorDigests.get(p) ?? ""
		if (row.sha256 !== actual) t.push(`PREDECESSOR_DIGEST_MISMATCH:${p}`)
		if (row.fresh === true) t.push(`PREDECESSOR_RELABELLED_FRESH:${p}`)
	}

	// ---- Fresh corrected MKT reference + roster conservation --------------
	const mr = a.receipt?.mktReference ?? {}
	if (mr.receiptPath !== "../MKT/sp-mkt-root-downstream-receipt.json") t.push("MKT_REFERENCE_PATH_MISMATCH")
	if (mr.receiptSha256 !== a.mktReceiptSha256) t.push("MKT_REFERENCE_DIGEST_MISMATCH")
	if (mr.subject?.head !== a.mktReceipt?.subject?.head) t.push("MKT_REFERENCE_SUBJECT_HEAD_MISMATCH")
	if (mr.subject?.tree !== a.mktReceipt?.subject?.tree) t.push("MKT_REFERENCE_SUBJECT_TREE_MISMATCH")
	if (mr.runId !== a.mktReceipt?.runId) t.push("MKT_REFERENCE_RUN_ID_MISMATCH")
	if(!a.mktRosterConserved) t.push("MKT_ROSTER_NOT_CONSERVED_TO_SUBJECT")
	// The fresh MKT report must itself be designated 4/4 zero-skip.
	if ((a.mktReport?.numFailedTests ?? 0) !== 0 || (a.mktReport?.numPendingTests ?? 0) !== 0) {
		t.push("MKT_REPORT_NOT_ZERO_SKIP")
	}

	return { ok: t.length === 0, tokens: t }
}

function joinObservations(): { artifacts: Map<string, any>; artifactDigests: Map<string, string> } {
	const artifacts = new Map<string, any>()
	const artifactDigests = new Map<string, string>()
	for (const j of JOINS) {
		const abs = join(HERE, j.source)
		if (!artifacts.has(j.source)) {
			artifacts.set(j.source, readJson(abs))
			artifactDigests.set(j.source, sha256Hex(readFileSync(abs) as Buffer))
		}
	}
	return { artifacts, artifactDigests }
}

function evalJoin(j: Join, art: any): unknown {
	if (j.kind === "jsonPath") return atPath(art, j.path)
	const cases = (art?.cases ?? []).filter((c: any) => c?.caseId === j.caseId)
	if (j.kind === "eventCount") {
		return cases
			.flatMap((c: any) => c?.events ?? [])
			.filter((e: any) => e?.kind === j.eventKind && e?.role === j.role).length
	}
	const ids = cases
		.flatMap((c: any) => c?.events ?? [])
		.filter((e: any) => e?.kind === j.eventKind)
		.map((e: any) => String(e?.toolCallId ?? ""))
	return new Set(ids.filter(Boolean)).size
}

/** Load every report/artifact/predecessor byte and the committed-blob bindings. */
function buildArgs(inv: Invocation): Args {
	const reports = REPORT_ROSTER.map((spec) => {
		const abs = join(HERE, spec.file)
		return { spec, report: readJson(abs), sha256: sha256Hex(readFileSync(abs) as Buffer) }
	})
	const { artifacts, artifactDigests } = joinObservations()
	const predecessorDigests = new Map<string, string>()
	for (const p of PREDECESSORS) {
		predecessorDigests.set(p, sha256Hex(readFileSync(join(HERE, p)) as Buffer))
	}
	const committedIngress = new Map<string, { blobSha: string; sha256: string }>()
	for (const r of INGRESS_ROSTER) committedIngress.set(r.id, blobAt(inv.head, r.path))
	const committedReportBlobs = new Map<string, { blobSha: string; sha256: string }>()
	for (const spec of REPORT_ROSTER) {
		committedReportBlobs.set(`config:${spec.id}`, blobAt(inv.head, spec.configPath))
		for (const suite of spec.suites) committedReportBlobs.set(`suite:${spec.id}:${suite}`, blobAt(inv.head, suite))
	}
	const contractBlob = blobAt(inv.head, CONTRACT_PATH)
	const contractText = contractBlob.sha256
		? execFileSync("git", ["-C", REPO, "cat-file", "blob", contractBlob.blobSha], { encoding: "utf8" })
		: ""
	const mktReceipt = readJson(MKT_RECEIPT)
	const mktReceiptSha256 = sha256Hex(readFileSync(MKT_RECEIPT) as Buffer)
	const mktReport = readJson(join(HERE, "../MKT/mkt-report.json"))
	let mktRosterConserved = true
	for (const row of (mktReceipt?.sources ?? []) as any[]) {
		const atMkt = blobAt(mktReceipt.subject.head, row.path)
		const atHere = blobAt(inv.head, row.path)
		if (atMkt.sha256 === "" || atHere.sha256 === "" || atMkt.sha256 !== atHere.sha256) {
			mktRosterConserved = false
		}
	}
	return {
		expected: inv,
		receipt: readJson(RECEIPT),
		reports,
		artifacts,
		artifactDigests,
		predecessorDigests,
		committedIngress,
		committedReportBlobs,
		contractText,
		mktReceipt,
		mktReceiptSha256,
		mktReport,
		mktRosterConserved,
	}
}

function assertCommittedTrackedCleanSubject(inv: Invocation): void {
	const head = git(["rev-parse", "HEAD"])
	const tree = git(["rev-parse", "HEAD^{tree}"])
	if (head !== inv.head || tree !== inv.tree) {
		console.error(`FAIL-CLOSED: invocation subject ${inv.head}/${inv.tree} is not HEAD/TREE ${head}/${tree}`)
		process.exit(5)
	}
	const dirty = git(["status", "--porcelain", "--untracked-files=no"]).trim()
	if (dirty !== "") {
		console.error("FAIL-CLOSED: tracked working tree is NOT clean:\n" + dirty)
		process.exit(6)
	}
}

function print(outcome: { ok: boolean; tokens: string[] }, label: string): void {
	console.log(`${label}=${outcome.ok ? "ACCEPTED" : "REJECTED"}`)
	if (!outcome.ok) console.log("TOKENS=" + outcome.tokens.join(","))
}

function validateCurrent(inv: Invocation): void {
	print(validate(buildArgs(inv)), "SP_P06_RECEIPT")
}

function produce(inv: Invocation): void {
	assertCommittedTrackedCleanSubject(inv)
	const reports = REPORT_ROSTER.map((spec) => {
		const abs = join(HERE, spec.file)
		return {
			id: spec.id,
			file: spec.file,
			sha256: sha256Hex(readFileSync(abs) as Buffer),
			configPath: spec.configPath,
			configSha256: blobAt(inv.head, spec.configPath).sha256,
			suiteDigests: spec.suites.map((p) => ({ path: p, sha256: blobAt(inv.head, p).sha256 })),
		}
	})
	const { artifacts, artifactDigests } = joinObservations()
	const joins = JOINS.map((j) => ({
		id: j.id,
		source: j.source,
		sourceSha256: artifactDigests.get(j.source),
		observed: evalJoin(j, artifacts.get(j.source)),
		expected: j.expected,
	}))
	const ingress = INGRESS_ROSTER.map((r) => {
		const b = blobAt(inv.head, r.path)
		return {
			id: r.id,
			path: r.path,
			blobSha: b.blobSha,
			sha256: b.sha256,
			governing: "typed host authority consumer (ordinary allow/ask/deny only; no separate-authority transition in production source)",
			admittedTransition: "ordinary webview YES/NO settles only an own identity-matched pending occurrence",
			decisionClasses: ["allow", "ask", "deny"],
		}
	})
	const mktReceipt = readJson(MKT_RECEIPT)
	const receipt = {
		actId: "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6-C1",
		scope: SCOPE,
		row: ROW,
		subject: { head: inv.head, tree: inv.tree },
		runId: inv.runId,
		families: [...REQUIRED_FAMILIES],
		rp03: { protection: RP03_PROTECTION, disposition: "ABSTRACT_ONLY_EXCLUSION", variants: [] as string[] },
		ingressMap: ingress,
		reports,
		joins,
		predecessors: PREDECESSORS.map((p) => ({
			path: p,
			sha256: sha256Hex(readFileSync(join(HERE, p)) as Buffer),
			fresh: false,
		})),
		mktReference: {
			receiptPath: "../MKT/sp-mkt-root-downstream-receipt.json",
			receiptSha256: sha256Hex(readFileSync(MKT_RECEIPT) as Buffer),
			subject: mktReceipt.subject,
			runId: mktReceipt.runId,
		},
		scopeLimits: [
			"A2: actual demonstrated lifecycle/nonreuse/teardown domain only; not an unrestricted claim about all external identifiers.",
			"A7: authoritative selected realpath evidence construction and host-controlled prepared plan identity; NOT OS-level TOCTOU immunity, NOT native Seatbelt enforcement, NOT globally unique file identity, NOT arbitrary trusted-host compromise resistance.",
		],
		note: "LOCAL scope receipt only (not a canonical machine join).",
	}
	writeFileSync(RECEIPT, JSON.stringify(receipt, null, 2) + "\n")
	console.log("SP_P06_RECEIPT_SHA256=" + sha256Hex(readFileSync(RECEIPT) as Buffer))
}

type Mutation = (a: Args) => void

function negatives(inv: Invocation): void {
	print(validate(buildArgs(inv)), "NEG_POSITIVE_CONTROL")

	const cases: Array<[string, Mutation, string]> = [
		["wrong_subject_head", (a) => { a.receipt.subject.head = "0".repeat(40) }, "SUBJECT_HEAD_MISMATCH"],
		["wrong_subject_tree", (a) => { a.receipt.subject.tree = "1".repeat(40) }, "SUBJECT_TREE_MISMATCH"],
		["wrong_run_id", (a) => { a.receipt.runId = "wrong-run" }, "RUN_ID_MISMATCH"],
		["missing_family", (a) => { a.receipt.families = ["M03", "M13"] }, "RECEIPT_FAMILY_MISMATCH"],
		[
			"unsupported_exclusion_type",
			(a) => { a.receipt.rp03.disposition = "KILLED_CONCRETE_MUTANT" },
			"RP03_DISPOSITION_UNSUPPORTED",
		],
		[
			"faux_mutant_kill",
			(a) => { a.receipt.rp03.variants = ["PM-RP03"] },
			"RP03_FAUX_MUTANT_KILL",
		],
		[
			"fabricated_separate_ingress",
			(a) => { a.receipt.ingressMap[0].governing = "BlockedAsk / ESatisfy separate authority" },
			"INGRESS_FABRICATED_SEPARATE_AUTHORITY_TOKEN",
		],
		[
			"disallowed_production_decision_class",
			(a) => { a.receipt.ingressMap[0].decisionClasses = ["allow", "ask", "blocked"] },
			"INGRESS_DISALLOWED_DECISION_CLASS",
		],
		[
			"ingress_digest_mismatch",
			(a) => { a.receipt.ingressMap[0].sha256 = "2".repeat(64) },
			"INGRESS_DIGEST_MISMATCH",
		],
		[
			"report_suite_unrelated",
			(a) => {
				const r = a.reports.find((x) => x.spec.id === "A7-execution-constraint")!
				r.report.testResults[0].name = "/tmp/some-unrelated-suite.test.ts"
			},
			"REPORT_SUITE_UNRELATED",
		],
		[
			"report_has_skipped",
			(a) => {
				const r = a.reports.find((x) => x.spec.id === "A7-execution-constraint")!
				r.report.numPendingTests = 1
			},
			"REPORT_HAS_SKIPPED_OR_PENDING",
		],
		[
			"report_case_not_passed",
			(a) => {
				const r = a.reports.find((x) => x.spec.id === "A2-lifecycle-retention")!
				r.report.testResults[0].assertionResults[0].status = "failed"
			},
			"REPORT_CASE_NOT_PASSED",
		],
		[
			"report_missing_required_case",
			(a) => {
				const r = a.reports.find((x) => x.spec.id === "A7-execution-constraint")!
				const arr = r.report.testResults[0].assertionResults
				const idx = arr.findIndex((x: any) => String(x.title).startsWith("X04-4"))
				arr.splice(idx, 1)
			},
			"REPORT_REQUIRED_CASE_MISSING:A7-execution-constraint:X04-4",
		],
		[
			"report_digest_tampered",
			(a) => {
				const r = a.reports.find((x) => x.spec.id === "A7-mkt-fresh")!
				r.sha256 = "3".repeat(64)
			},
			"RECEIPT_REPORT_DIGEST_MISMATCH:A7-mkt-fresh",
		],
		[
			"mismatched_join_occurrence",
			(a) => {
				const row = (a.receipt.joins as any[]).find((j) => j.id === "A2-SP-AIO-1-own-yes-once")!
				row.observed = 2
			},
			"JOIN_RECEIPT_CLAIM_MISMATCH:A2-SP-AIO-1-own-yes-once",
		],
		[
			"preddecessor_relabelled_fresh",
			(a) => { (a.receipt.predecessors as any[])[0].fresh = true },
			"PREDECESSOR_RELABELLED_FRESH",
		],
		[
			"mkt_reference_digest_mismatch",
			(a) => { a.receipt.mktReference.receiptSha256 = "4".repeat(64) },
			"MKT_REFERENCE_DIGEST_MISMATCH",
		],
		[
			"mkt_roster_not_conserved",
			(a) => { a.mktRosterConserved = false },
			"MKT_ROSTER_NOT_CONSERVED_TO_SUBJECT",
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
