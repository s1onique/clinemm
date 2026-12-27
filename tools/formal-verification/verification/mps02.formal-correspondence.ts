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

