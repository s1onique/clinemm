/**
 * ACT-CLINEMM-LRI-01-C2-C2 — W2 OBSERVED-SIDE QUALIFICATION RUNNER.
 *
 * The real qualification seam for W2. It:
 *   1. derives the TRUSTED subject from ACTUAL source bytes and the ACTUAL
 *      compiled-oracle artifact on disk (never a self-declared row digest);
 *   2. decodes the ACTUAL captured compiled-oracle output into frozen typed
 *      EXPECTED rows through the strict decoder (W1b.5);
 *   3. drives the ACTUAL production collector (real endpoints, real AF_UNIX
 *      sockets, real authenticated probes) for the families it implements;
 *   4. wraps each REAL observation into a typed OBSERVED row bound to the same
 *      subject (toObservedRow);
 *   5. compares both sides through the REAL repaired strict comparator
 *      (compareRoster) and reports the measured verdict.
 *
 * It never receives a model output on the observed side (N3), never fabricates
 * an observation, and never turns an unexecuted case into a PASS.
 *
 * Run: bun tools/formal-verification/verification/lri01c2c2.observed-side-check.ts
 */
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import {
	compareRoster,
	createQualificationContext,
	type RequiredSubject,
} from "./lri01c2.correspondence-compare.ts"
import { FROZEN_CORRESPONDENCE_PATH } from "./lri01c2.correspondence-roster.ts"
import {
	decodeOracleExpectedRowsReport,
	loadFrozenRosterForDecode,
} from "./lri01c2c2.oracle-output-decoder.ts"
import {
	collectC01,
	collectC02,
	collectC03,
	collectC03Authority,
	collectC04,
	PRODUCTION_COLLECTOR_IDENTITY,
	toObservedRow,
	type CollectedCase,
} from "./lri01c2c2.production-collector.ts"

const REPO_ROOT = process.cwd()
const ACT_DIR =
	"docs/acts/ACT-CLINEMM-LRI-01-C2-C2-COMPARATOR-INTEGRITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01"
const ACTUAL_OUTPUT = join(REPO_ROOT, ACT_DIR, "W2-oracle-actual-output.txt")
const ORACLE_ARTIFACT = "/tmp/lri01c2c2-oracle/lri01c2c2_oracle.js"
const HARNESS =
	"tools/formal-verification/verification/lri01c2.correspondence-harness.dfy"
const COLLECTOR =
	"tools/formal-verification/verification/lri01c2c2.production-collector.ts"
const ORACLE_COLLECTOR_IDENTITY = "lri01c2.compiled-oracle"
const OBSERVED_RUNTIME_CLASS = "BUN_1_4_4"
const ORACLE_RUNTIME_CLASS = "NODE_CANONICAL"

function sha256OfFile(relativeOrAbsolute: string): string {
	const hasher = new Bun.CryptoHasher("sha256")
	hasher.update(readFileSync(relativeOrAbsolute))
	return hasher.digest("hex")
}

/** Derive the source-closure digest from the ACTUAL source bytes on disk. */
function sourceClosureDigest(): string {
	const hasher = new Bun.CryptoHasher("sha256")
	for (const relative of [HARNESS, COLLECTOR]) {
		hasher.update(relative)
		hasher.update("\u0000")
		hasher.update(sha256OfFile(join(REPO_ROOT, relative)))
		hasher.update("\u0000")
	}
	return hasher.digest("hex")
}

const roster = loadFrozenRosterForDecode(REPO_ROOT)

const subject: RequiredSubject = {
	sourceDigest: sourceClosureDigest(),
	rosterDigest: roster.sourceSha256,
	harnessDigest: sha256OfFile(join(REPO_ROOT, HARNESS)),
	oracleArtifactDigest: existsSync(ORACLE_ARTIFACT)
		? sha256OfFile(ORACLE_ARTIFACT)
		: "0".repeat(64),
	collectorArtifactDigest: sha256OfFile(join(REPO_ROOT, COLLECTOR)),
	oracleCollector: ORACLE_COLLECTOR_IDENTITY,
	productionCollector: PRODUCTION_COLLECTOR_IDENTITY,
	oracleInvocation: ["node", "lri01c2c2_oracle.js"],
	collectorInvocation: ["bun", "lri01c2c2.observed-side-check.ts"],
	admittedRuntimeClasses: [OBSERVED_RUNTIME_CLASS, ORACLE_RUNTIME_CLASS],
	route: "QUALIFICATION",
}

// ---- 1. EXPECTED SIDE: decode the ACTUAL compiled-oracle output -------------
const expectedReport = decodeOracleExpectedRowsReport(
	readFileSync(ACTUAL_OUTPUT, "utf8"),
	roster,
	{
		subject,
		oracleRuntimeClass: ORACLE_RUNTIME_CLASS,
		evidenceClass: "REAL_PROC",
	},
)

// ---- 2. OBSERVED SIDE: drive the ACTUAL production collector ----------------
const collected: CollectedCase[] = []
const collectionErrors: string[] = []

async function runFamily(
	name: string,
	run: () => Promise<readonly CollectedCase[]>,
): Promise<void> {
	try {
		const cases = await run()
		collected.push(...cases)
		console.log(`[observed] ${name}: ${cases.length} real observations`)
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error)
		collectionErrors.push(`${name}: ${message}`)
		console.log(`[observed] ${name}: COLLECTION FAILED — ${message}`)
	}
}

await runFamily("C01", collectC01)
await runFamily("C02", collectC02)
await runFamily("C03", collectC03)
await runFamily("C03-authority", collectC03Authority)
await runFamily("C04", collectC04)

const observedRows = collected.map((one) =>
	toObservedRow(one, roster, subject, OBSERVED_RUNTIME_CLASS),
)

// ---- 3. STRICT COMPARISON through the REAL repaired comparator --------------
const context = createQualificationContext(
	join(REPO_ROOT, FROZEN_CORRESPONDENCE_PATH),
	subject,
)
const verdict = compareRoster(expectedReport.accepted, observedRows, context)

console.log(
	`EXPECTED-SIDE: frozen=${roster.rows.length} accepted=${expectedReport.accepted.length} refused=${expectedReport.refusals.length}`,
)
console.log(
	`OBSERVED-SIDE: collected=${observedRows.length} of ${roster.rows.length} frozen keys`,
)
for (const error of collectionErrors) {
	console.log(`  COLLECTION-ERROR ${error}`)
}
console.log(
	`COMPARE: expected=${verdict.expectedCount} observed=${verdict.observedCount} agreed=${verdict.agreedCount} discrepancies=${verdict.discrepancies.length} pass=${verdict.pass}`,
)
for (const one of verdict.discrepancies) {
	console.log(`  DISCREPANCY ${one}`)
}
if (!verdict.pass) {
	process.exitCode = 1
}
