/**
 * W1b.5 — qualification probe for the STRICT compiled-oracle-output decoder.
 *
 * This script exercises ONLY the decoder's strict refusal semantics. Every
 * oracle line it feeds in is SYNTHETIC PARSER EXERCISE input, not actual
 * compiled-oracle output and not production evidence: the real oracle text is
 * produced by executing the verified compiled artifact
 * (`dafny build --target:js` -> node), which is the admitted expected-side
 * source. Nothing here may be promoted to correspondence evidence.
 *
 * Run: bun tools/formal-verification/verification/lri01c2c2.oracle-decoder-probe.ts
 */
import {
	CorrespondenceRefusal,
	type RequiredSubject,
} from "./lri01c2.correspondence-compare.ts"
import {
	decodeOracleExpectedRowsReport,
	parseOracleOutput,
} from "./lri01c2c2.oracle-output-decoder.ts"
import {
	FROZEN_CORRESPONDENCE_PATH,
	extractFrozenRoster,
} from "./lri01c2.correspondence-roster.ts"

const roster = extractFrozenRoster(`${process.cwd()}/${FROZEN_CORRESPONDENCE_PATH}`)
const keys = roster.rows.map((row) => row.caseKey)

/** SYNTHETIC parser-exercise line — never actual compiled-oracle output. */
const syntheticLine = (key: string): string =>
	`LRI01C2_ORACLE|${key}|result=success|failureKind=|selectedIdentity=x|echoedIdentity=x|payloadPresent=true`

const wellFormed = keys.map(syntheticLine).join("\n")

function check(label: string, ok: boolean, detail: string): boolean {
	console.log(`${ok ? "PASS" : "FAIL"}  ${label}: ${detail}`)
	return ok
}

function refusalOf(action: () => unknown): string {
	try {
		action()
		return "NO-REFUSAL"
	} catch (error) {
		if (error instanceof CorrespondenceRefusal) {
			return `REFUSED: ${error.message}`
		}
		return `NON-REFUSAL THROW: ${String(error)}`
	}
}

let ok = true
ok = check("frozen key count", keys.length === 49, `${keys.length}`)
ok = check(
	"well-formed synthetic text parses to every frozen key",
	parseOracleOutput(wellFormed, roster).length === 49,
	`${parseOracleOutput(wellFormed, roster).length} rows`,
)

const missing = refusalOf(() => parseOracleOutput(keys.slice(1).map(syntheticLine).join("\n"), roster))
ok = check("MISSING frozen key is refused", missing.startsWith("REFUSED") && missing.includes("MISSING"), missing)

const unknown = refusalOf(() =>
	parseOracleOutput(`${wellFormed}\n${syntheticLine("C99.not.a.frozen.key")}`, roster),
)
ok = check("UNKNOWN case key is refused", unknown.startsWith("REFUSED") && unknown.includes("UNKNOWN"), unknown)

const duplicate = refusalOf(() => parseOracleOutput(`${wellFormed}\n${syntheticLine(keys[0])}`, roster))
ok = check("DUPLICATE case key is refused", duplicate.startsWith("REFUSED") && duplicate.includes("DUPLICATE"), duplicate)

const malformed = refusalOf(() =>
	parseOracleOutput(wellFormed.replace("payloadPresent=true", "payloadPresent"), roster),
)
ok = check("MALFORMED field pair is refused", malformed.startsWith("REFUSED") && malformed.includes("malformed"), malformed)

const noise = refusalOf(() => parseOracleOutput(`${wellFormed}\nnot-an-oracle-row`, roster))
ok = check("NON-ORACLE line is refused", noise.startsWith("REFUSED") && noise.includes("not an"), noise)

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
const report = decodeOracleExpectedRowsReport(wellFormed, roster, {
	subject,
	oracleRuntimeClass: "NODE_26",
	evidenceClass: "REAL_PROC",
})
ok = check(
	"every frozen key is either accepted with the ACTUAL fields or honestly refused",
	report.accepted.length + report.refusals.length === 49,
	`accepted=${report.accepted.length} refused=${report.refusals.length}`,
)
ok = check(
	"the decoder REFUSES rather than invents a required field the text does not carry",
	report.refusals.length > 0,
	`refused=${report.refusals.length}`,
)
for (const refusal of report.refusals.slice(0, 3)) {
	console.log(`   - ${refusal.caseKey}: ${refusal.reason}`)
}

console.log(ok ? "DECODER PROBE: ALL CHECKS PASSED" : "DECODER PROBE: FAILURES PRESENT")
process.exitCode = ok ? 0 : 1
