// ACT-CLINEMM-MPS-02-SKILL-INVOCATION-MODE-AND-DISCOVERY-INTEROPERABILITY-01
//
// EXECUTED FORMAL <-> PRODUCTION CORRESPONDENCE RUNNER.
//
// It proves NOTHING itself. It:
//   1. runs `dafny verify` on the bounded model (verification ENABLED);
//   2. runs `dafny audit` and requires ZERO findings;
//   3. compiles the verified model's EXECUTABLE harness
//      (`dafny translate js --include-runtime`, never --no-verify) into a clean
//      disposable directory and EXECUTES it under bun, capturing the model
//      decision rows (64 rows: 4 raw x 2 enabled x 2 admitted x 2 channels x 2
//      origins);
//   4. enumerates the SAME population through the ACTUAL production functions
//      (`sdk/packages/core/src/extensions/config/skill-invocation-mode.ts`:
//      `parseSkillInvocationMode`, `isSkillModelAdmissible`) and compares each
//      row: model decision must equal the production decision, and the model
//      catalogue membership must equal the production model-admissible
//      projection.
//
// The receiving ROUTES (native/strict loader, skills tool, combined service,
// hub snapshot, CLI prompt, extension slash expansion) are qualified by the
// executable witness suite, not by this runner.
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/mps02.formal-correspondence.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "mps02.skill-invocation-mode.dfy")
const HARNESS = join(HERE, "mps02.correspondence-harness.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "/run/current-system/sw/bin/dafny"
const BUN = process.env.BUN_BIN ?? join(process.env.HOME ?? "", ".bun/bin/bun")
const PRODUCTION = join(
	REPO,
	"sdk/packages/core/src/extensions/config/skill-invocation-mode.ts",
)
const TOOLCHAIN_DIR = join(REPO, "tools/formal-verification")
// ACT-CLINEMM-MPS-02-C1: the ACTUAL production catalogue renderer.
const TOOLS_DEFINITIONS = join(
	REPO,
	"sdk/packages/core/src/extensions/tools/definitions.ts",
)

const sha256 = (v: string | Buffer): string =>
	createHash("sha256").update(v).digest("hex")

function run(cmd: string[], cwd: string, timeout = 600_000) {
	const p = spawnSync(cmd[0]!, cmd.slice(1), { cwd, encoding: "utf8", timeout })
	return { status: p.status, out: `${p.stdout ?? ""}${p.stderr ?? ""}` }
}

const failures: string[] = []
const check = (ok: boolean, msg: string) => {
	if (!ok) failures.push(msg)
}

// ---- 1. verify ------------------------------------------------------------
const verify = run([DAFNY, "verify", "--cores", "1", MODEL], REPO)
check(verify.status === 0, `dafny verify exited ${String(verify.status)}`)
const verifiedCount = /finished with (\d+) verified, 0 errors/.exec(verify.out)
check(verifiedCount !== null, "dafny verify did not report a clean verified count")

// ---- 2. audit -------------------------------------------------------------
const audit = run([DAFNY, "audit", MODEL], REPO)
check(
	/Dafny auditor completed with 0 findings/.test(audit.out),
	`dafny audit reported findings: ${audit.out.trim()}`,
)

// ---- 3. compile + execute the verified model -------------------------------
const work = mkdtempSync(join(tmpdir(), "mps02corr-"))
let rows: string[] = []
try {
	// The Dafny JS runtime imports `bignumber.js`, a dependency of the isolated
	// formal-verification toolchain. Translating inside that toolchain tree lets
	// bun resolve it without touching the repo workspace dependency graph.
	const outDir = join(TOOLCHAIN_DIR, `.tmp-mps02-corr-${process.pid}`)
	mkdirSync(outDir, { recursive: true })
	try {
		const translate = run(
			[DAFNY, "translate", "js", "--include-runtime", HARNESS, "-o", join(outDir, "witness")],
			REPO,
		)
		check(translate.status === 0, `dafny translate exited ${String(translate.status)}`)
		const built = join(outDir, "witness.js")
		check(existsSync(built), "translated harness missing")
		if (existsSync(built)) {
			const exec = run([BUN, built], TOOLCHAIN_DIR)
			check(exec.status === 0, `harness execution exited ${String(exec.status)}`)
			rows = exec.out
				.split("\n")
				.map((l) => l.trim())
				.filter((l) => l.length > 0)
		}
	} finally {
		rmSync(outDir, { recursive: true, force: true })
	}
} finally {
	rmSync(work, { recursive: true, force: true })
}
// ACT-CLINEMM-MPS-02-C1: the harness now also emits the C1 roster. The
// ORIGINAL 64-row normalizer/model-admissibility population keeps its own
// scope and is still required in full.
const c1Rows = rows.filter((l) => l.startsWith("C1|"))
const e1Rows = rows.filter((l) => l.startsWith("E1|"))
const b1Rows = rows.filter((l) => l.startsWith("B1|"))
rows = rows.filter(
	(l) => !l.startsWith("C1|") && !l.startsWith("E1|") && !l.startsWith("B1|"),
)
check(rows.length === 64, `expected 64 model rows, observed ${rows.length}`)

// ---- 4. production comparison ---------------------------------------------
const prod = await import(PRODUCTION)
const parseSkillInvocationMode = prod.parseSkillInvocationMode as (v: unknown) => string
const isSkillModelAdmissible = prod.isSkillModelAdmissible as (r: {
	disabled?: boolean
	invocationMode?: string
}) => boolean

type Raw = "absent" | "false" | "true" | "malformed"
const RAW_VALUE: Record<Raw, unknown> = {
	absent: undefined,
	false: false,
	true: true,
	// Any present non-boolean is malformed: production must THROW, never coerce.
	malformed: "true",
}

let compared = 0
let mismatches = 0
let refuseCount = 0
let invokeCount = 0
for (const line of rows) {
	const [rawName, enabledName, admittedName, channelName, originName, catName, decName] =
		line.split("|")
	const raw = rawName as Raw
	const enabled = enabledName === "true"
	const admitted = admittedName === "true"
	compared += 1

	// Production normalization at the metadata boundary.
	let malformed = false
	let mode: string | undefined
	try {
		mode = parseSkillInvocationMode(RAW_VALUE[raw])
	} catch {
		malformed = true
	}
	check(malformed === (raw === "malformed"), `normalization disagreement on ${line}`)

	const record = { disabled: !enabled, invocationMode: mode }
	const admissible = isSkillModelAdmissible(record)

	// Production decision composed from the real production predicates.
	let prodDecision: "invoke" | "refuse"
	if (malformed || !enabled) prodDecision = "refuse"
	else if (channelName === "model") prodDecision = admissible && admitted ? "invoke" : "refuse"
	else prodDecision = originName === "host" ? "invoke" : "refuse"

	const prodCatalog = !malformed && admissible && admitted

	if (prodDecision !== decName || String(prodCatalog) !== catName) {
		mismatches += 1
	}
	if (decName === "invoke") invokeCount += 1
	else refuseCount += 1
}

// A user-only record must never be model-invoked nor exposed in the catalogue,
// and must remain user-reachable — asserted from the SAME emitted population.
const userOnlyModelRows = rows.filter((l) => l.startsWith("true|") && l.split("|")[3] === "model")
check(
	userOnlyModelRows.length === 8,
	`user-only model-channel population unexpected: ${userOnlyModelRows.length}`,
)
check(
	userOnlyModelRows.every((l) => l.endsWith("|refuse") && l.includes("|false|")),
	"a user-only record was model-invoked or catalogued",
)
const userOnlyUserHostRows = rows.filter(
	(l) => l.startsWith("true|true|") && l.includes("|user|host|"),
)
check(
	userOnlyUserHostRows.length === 2 &&
		userOnlyUserHostRows.every((l) => l.endsWith("|invoke")),
	"an enabled user-only record is not user-reachable",
)

// ---- C1: competing candidates, expansion mode, abstract budget -------------
// The independent ORACLE roster (declared here, derived from the frozen
// contract — never from the model output). The model rows must match it
// exactly, and the ACTUAL production seams are executed on the same cases by
// the C1 witness suite (`mps02c1-…test.ts`) and, for the budget, right here.

type C1Candidate = {
	address: number
	bare: number
	recordId: number
	raw: Raw
	enabled: boolean
	admitted: boolean
}

const C1_CANDIDATES: Record<string, C1Candidate> = {
	nativeUserOnly: { address: 7, bare: 7, recordId: 7, raw: "true", enabled: true, admitted: true },
	pluginOrdinary: { address: 2, bare: 7, recordId: 2, raw: "false", enabled: true, admitted: true },
	privateShared: { address: 3, bare: 7, recordId: 3, raw: "true", enabled: true, admitted: true },
	disabledShared: { address: 4, bare: 7, recordId: 4, raw: "false", enabled: false, admitted: true },
	hiddenShared: { address: 5, bare: 7, recordId: 5, raw: "true", enabled: true, admitted: true },
	plainOrdinary: { address: 6, bare: 7, recordId: 6, raw: "false", enabled: true, admitted: true },
}

const C1_CASES: Record<string, { candidates: string[]; req: number }> = {
	R1_exact_native_user_only_with_plugin_ordinary: {
		candidates: ["nativeUserOnly", "pluginOrdinary"],
		req: 7,
	},
	R1_explicit_ordinary_address: { candidates: ["nativeUserOnly", "pluginOrdinary"], req: 2 },
	R1_reversed_order_exact_user_only: {
		candidates: ["pluginOrdinary", "nativeUserOnly"],
		req: 7,
	},
	R1_mixed_ambiguity: { candidates: ["privateShared", "pluginOrdinary"], req: 7 },
	R1_all_restricted_collision: { candidates: ["privateShared", "hiddenShared"], req: 7 },
	R1_disabled_shadow_ambiguity: { candidates: ["disabledShared", "pluginOrdinary"], req: 7 },
	R1_ordinary_bare_unique: { candidates: ["nativeUserOnly", "plainOrdinary"], req: 6 },
	R1_ordinary_only_exact: { candidates: ["plainOrdinary"], req: 6 },
	R1_unknown_request: { candidates: ["nativeUserOnly", "pluginOrdinary"], req: 99 },
}

/** Production-derived admissibility of ONE candidate (real production predicates). */
function candidateAdmissible(c: C1Candidate): boolean {
	const mode = parseSkillInvocationMode(RAW_VALUE[c.raw])
	return isSkillModelAdmissible({ disabled: c.enabled !== true, invocationMode: mode })
}

/** Independent re-derivation of the contract for one competing-candidate case. */
function expectC1(spec: { candidates: string[]; req: number }): {
	identities: string[]
	decision: string
	offered: number[]
} {
	const cs = spec.candidates.map((name) => C1_CANDIDATES[name]!)
	const identities = cs.map((c) => `${c.address}:${c.bare}:${c.recordId}`)
	const exact = cs.filter((c) => c.address === spec.req)
	const matched = exact.length > 0 ? exact : cs.filter((c) => c.bare === spec.req)
	if (matched.length === 0) return { identities, decision: "refuse", offered: [] }
	if (matched.length > 1) {
		return {
			identities,
			decision: "refuse",
			offered: matched.filter(candidateAdmissible).map((c) => c.address),
		}
	}
	const only = matched[0]!
	const invocable =
		only.raw !== "malformed" && only.enabled && candidateAdmissible(only) && only.admitted
	return {
		identities,
		decision: invocable ? `invoke:${only.recordId}` : "refuse",
		offered: [],
	}
}

check(
	c1Rows.length === Object.keys(C1_CASES).length,
	`expected ${Object.keys(C1_CASES).length} C1 candidate rows, observed ${c1Rows.length}`,
)
const seenC1CaseIds = new Set<string>()
for (const line of c1Rows) {
	const parts = line.split("|")
	const caseId = parts[1] ?? ""
	check(caseId in C1_CASES, `C1 row has an undeclared case id: ${caseId}`)
	check(!seenC1CaseIds.has(caseId), `duplicate C1 case id: ${caseId}`)
	seenC1CaseIds.add(caseId)
	const spec = C1_CASES[caseId]
	if (!spec) continue
	const expected = expectC1(spec)
	const identities = parts.filter((p) => /^c\d/.test(p)).map((p) => p.replace(/^c/, ""))
	const reqField = parts.find((p) => p.startsWith("req=")) ?? ""
	const decField = parts.find((p) => p.startsWith("dec=")) ?? ""
	// The offered choices are emitted as ONE token: `off=<count>[:<id>...]`.
	const offField = parts.find((p) => p.startsWith("off=")) ?? ""
	const offMatch = /^off=(\d+)((?::\d+)*)$/.exec(offField)
	const offeredCount = offMatch ? Number(offMatch[1]) : -1
	const offered = offMatch && offMatch[2] ? offMatch[2].slice(1).split(":").map(Number) : []
	check(
		identities.join("|") === expected.identities.join("|"),
		`C1 candidate identities disagree for ${caseId}: ${identities.join(",")}`,
	)
	check(reqField === `req=${spec.req}`, `C1 request disagrees for ${caseId}: ${reqField}`)
	check(
		decField === `dec=${expected.decision}`,
		`C1 decision disagrees for ${caseId}: model=${decField} oracle=dec=${expected.decision}`,
	)
	check(
		offeredCount === expected.offered.length &&
			offered.join(",") === expected.offered.join(","),
		`C1 offered choices disagree for ${caseId}: model=${offered.join(",")} oracle=${expected.offered.join(",")}`,
	)
}
check(seenC1CaseIds.size === Object.keys(C1_CASES).length, "C1 candidate population incomplete")

// The expansion roster (FC1-3): mode x kind x expandSkillCommands = 8 rows.
const EXPANSION_KEYS = new Set<string>()
for (const line of e1Rows) {
	const [, mode, kind, expand, expanded, count] = line.split("|")
	const key = `${mode}/${kind}/${expand}`
	check(!EXPANSION_KEYS.has(key), `duplicate expansion row: ${key}`)
	EXPANSION_KEYS.add(key)
	const expected = kind === "workflow" ? true : expand === "true" ? true : mode === "user-only"
	check(
		expanded === String(expected),
		`expansion decision disagrees for ${key}: model=${expanded} oracle=${expected}`,
	)
	check(count === (expected ? "1" : "0"), `expansion cardinality disagrees for ${key}: model=${count}`)
}
check(EXPANSION_KEYS.size === 8, `expected 8 expansion rows, observed ${EXPANSION_KEYS.size}`)

// The abstract budget rows (FC1-4), BOUND to the ACTUAL production renderer.
const budgetByLabel = new Map<
	string,
	{ floor: number; spend: number; rendered: number; n: number }
>()
for (const line of b1Rows) {
	const parts = line.split("|")
	const label = parts[1] ?? ""
	const read = (prefix: string): number =>
		Number(
			(parts.find((p) => p.startsWith(prefix)) ?? `${prefix}-1`).slice(prefix.length),
		)
	budgetByLabel.set(label, {
		n: read("n="),
		floor: read("floor="),
		spend: read("spend="),
		rendered: read("rendered="),
	})
}
check(budgetByLabel.size === 5, `expected 5 budget rows, observed ${budgetByLabel.size}`)

const toolsModule = (await import(TOOLS_DEFINITIONS)) as {
	formatSkillsCatalogue: (
		entries: ReadonlyArray<{
			id: string
			name: string
			description?: string
			disabled: boolean
		}>,
	) => string | undefined
}

// 20 ordinary entries: address length 38, compact description length 100.
const rosterNames = Array.from(
	{ length: 20 },
	(_, index) => `name-${String(index).padStart(2, "0")}-${"x".repeat(30)}`,
)
const rosterDescription = `${"a ".repeat(49)}b.`
const rosterFloorRender = toolsModule.formatSkillsCatalogue(
	rosterNames.map((name) => ({ id: name, name, description: undefined, disabled: false })),
)
const rosterRender = toolsModule.formatSkillsCatalogue(
	rosterNames.map((name) => ({
		id: name,
		name,
		description: rosterDescription,
		disabled: false,
	})),
)
const rosterModel = budgetByLabel.get("roster20")
check(rosterModel?.floor === 798, `model roster20 floor unexpected: ${rosterModel?.floor}`)
check(
	rosterFloorRender?.length === rosterModel?.floor,
	`production name-only floor disagrees: ${rosterFloorRender?.length} vs model ${rosterModel?.floor}`,
)
check(
	rosterRender?.length === rosterModel?.rendered,
	`production described render disagrees: ${rosterRender?.length} vs model ${rosterModel?.rendered}`,
)
check((rosterRender?.length ?? Infinity) <= 1200, "production catalogue exceeded 1200 chars")
const renderedAddresses = (rosterRender ?? "")
	.split(", ")
	.map((segment) => segment.split(" — ")[0] ?? "")
check(
	renderedAddresses.slice().sort().join("|") === rosterNames.slice().sort().join("|"),
	"production catalogue lost or duplicated an addressable name",
)

// 40 entries of 40-char addresses: the name floor alone exceeds the budget.
const floodNames = Array.from(
	{ length: 40 },
	(_, index) => `floor-${String(index).padStart(2, "0")}-${"x".repeat(31)}`,
)
const floodRender = toolsModule.formatSkillsCatalogue(
	floodNames.map((name) => ({
		id: name,
		name,
		description: rosterDescription,
		disabled: false,
	})),
)
const floodModel = budgetByLabel.get("flood40")
check(
	floodRender?.length === floodModel?.rendered,
	`production flood render disagrees: ${floodRender?.length} vs model ${floodModel?.rendered}`,
)
check(
	(floodRender?.length ?? 0) > 1200 && !(floodRender ?? "").includes(" — "),
	"the over-budget name floor did not stay names-only",
)
check(floodModel?.floor === 1678, `model flood40 floor unexpected: ${floodModel?.floor}`)
check(floodModel?.spend === 0, `model flood40 spend unexpected: ${floodModel?.spend}`)

// ---- receipt ---------------------------------------------------------------
const receipt = {
	act: "ACT-CLINEMM-MPS-02-SKILL-INVOCATION-MODE-AND-DISCOVERY-INTEROPERABILITY-01",
	dafnyVersion: run([DAFNY, "--version"], REPO).out.trim(),
	model: {
		path: "tools/formal-verification/verification/mps02.skill-invocation-mode.dfy",
		sha256: sha256(readFileSync(MODEL)),
	},
	harness: {
		path: "tools/formal-verification/verification/mps02.correspondence-harness.dfy",
		sha256: sha256(readFileSync(HARNESS)),
	},
	verify: { exit: verify.status, verifiedDeclarations: Number(verifiedCount?.[1] ?? -1) },
	audit: { exit: audit.status, findings: /0 findings/.test(audit.out) ? 0 : -1 },
	population: { rows: rows.length, compared, invoke: invokeCount, refuse: refuseCount },
	mismatches,
	failures,
	status: failures.length === 0 && mismatches === 0 ? "PASS" : "FAIL",
}
process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`)
process.exit(receipt.status === "PASS" ? 0 : 1)

