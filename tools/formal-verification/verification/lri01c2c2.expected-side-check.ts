/**
 * ACT-CLINEMM-LRI-01-C2-C2 — W2 EXPECTED-SIDE RE-VERIFICATION RUNNER.
 *
 * Decodes the ACTUAL captured compiled-oracle output through the strict decoder
 * and reports accepted/refused counts. Test-only qualification code: it makes no
 * decision about production, it only runs the real decode over real bytes and
 * prints what the decoder did.
 *
 * Run: bun tools/formal-verification/verification/lri01c2c2.expected-side-check.ts
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { RequiredSubject } from "./lri01c2.correspondence-compare.ts"
import {
	decodeOracleExpectedRowsReport,
	loadFrozenRosterForDecode,
} from "./lri01c2c2.oracle-output-decoder.ts"

const REPO_ROOT = process.cwd()
const ACTUAL_OUTPUT = join(
	REPO_ROOT,
	"docs/acts/ACT-CLINEMM-LRI-01-C2-C2-COMPARATOR-INTEGRITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01/W2-oracle-actual-output.txt",
)

const roster = loadFrozenRosterForDecode(REPO_ROOT)
const text = readFileSync(ACTUAL_OUTPUT, "utf8")

// CONTROL-LABELLED qualification subject: this runner exercises the DECODE only,
// never production admission. The real native route binds the true digests.
const subject: RequiredSubject = {
	sourceDigest: "a".repeat(64),
	rosterDigest: roster.sourceSha256,
	harnessDigest: "b".repeat(64),
	oracleArtifactDigest: "c".repeat(64),
	collectorArtifactDigest: "d".repeat(64),
	oracleCollector: "lri01c2.compiled-oracle",
	productionCollector: "lri01c2c2.production-collector",
	oracleInvocation: ["node", "lri01c2c2_oracle.js"],
	collectorInvocation: ["bun", "lri01c2c2.production-collector.ts"],
	admittedRuntimeClasses: ["NODE_26"],
	route: "QUALIFICATION",
}

const report = decodeOracleExpectedRowsReport(text, roster, {
	subject,
	oracleRuntimeClass: "NODE_26",
	evidenceClass: "REAL_PROC",
})

console.log(
	`EXPECTED-SIDE: frozen keys=${roster.rows.length} accepted=${report.accepted.length} refused=${report.refusals.length}`,
)
for (const refusal of report.refusals.slice(0, 10)) {
	console.log(`  REFUSED ${JSON.stringify(refusal)}`)
}
// C02 parametric path-anchor rows must render as the measured RELATION verdict.
for (const row of report.accepted) {
	if (row.caseKey === "C02.canonicalB.direct.stable") {
		console.log(`  ${row.caseKey} caseEvidence=${JSON.stringify(row.caseEvidence)}`)
	}
	if (row.caseKey === "C02.discoveryP.redirected.bridgeSubstitution") {
		console.log(`  ${row.caseKey} caseEvidence=${JSON.stringify(row.caseEvidence)}`)
	}
}
if (report.accepted.length !== 49 || report.refusals.length !== 0) {
	process.exitCode = 1
}
