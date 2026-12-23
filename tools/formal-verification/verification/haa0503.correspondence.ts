/**
 * ACT-CLINEMM-HAA-05-03 — EXECUTED correspondence for the bounded
 * host-mediated extension hook admission contract.
 *
 * THREE-WAY check over ONE finite bounded grid:
 *   1. an INDEPENDENT expected-outcome table (hand-derived here);
 *   2. the EXECUTED Dafny oracle (`dafny run --target js` on
 *      `haa0503.correspondence-harness.dfy`, which includes the verified
 *      model `haa0503.host-mediated-extension-hook-contract.dfy`);
 *   3. the REAL production seam (`resolveExtensionHookAdmission` and
 *      `isManagedAfterToolRoute` in
 *      `sdk/packages/shared/src/extensions/extension-hook-admission.ts`).
 *
 * Scope is FINITE: correspondence for the grid below and nothing about
 * extension code safety, isolation or model behaviour.
 */
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
	isManagedAfterToolRoute,
	resolveExtensionHookAdmission,
} from "../../../sdk/packages/shared/src/extensions/extension-hook-admission"

const HERE = __dirname
const MODEL = join(HERE, "haa0503.host-mediated-extension-hook-contract.dfy")
const HARNESS = join(HERE, "haa0503.correspondence-harness.dfy")

type Entry = "true" | "false" | "none"

interface Row {
	readonly key: string
	readonly name: string
	readonly declHooks: boolean
	readonly hasHook: boolean
	readonly disabled: boolean
	readonly named: Entry
	readonly wildcard: Entry
	readonly managed: boolean
	readonly hostCore: boolean
	readonly expected: {
		readonly admitted: string
		readonly reason: string
		readonly route: string
		readonly applies: string
		readonly effective: string
		readonly effectiveLegacy: string
	}
}

const row = (
	key: string,
	input: Omit<Row, "key" | "expected">,
	expected: Row["expected"],
): Row => ({ key, ...input, expected })

const ROWS: readonly Row[] = [
	row(
		"k01-admitted",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: false, named: "true", wildcard: "none", managed: true, hostCore: true },
		{ admitted: "true", reason: "admitted", route: "managed", applies: "true", effective: "extension", effectiveLegacy: "extension" },
	),
	row(
		"k02-grant-absent",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: false, named: "none", wildcard: "none", managed: true, hostCore: true },
		{ admitted: "false", reason: "operator_grant_absent", route: "managed", applies: "false", effective: "host_core", effectiveLegacy: "extension" },
	),
	row(
		"k03-denied",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: false, named: "false", wildcard: "none", managed: true, hostCore: true },
		{ admitted: "false", reason: "operator_denied", route: "managed", applies: "false", effective: "host_core", effectiveLegacy: "extension" },
	),
	row(
		"k04-decl-absent",
		{ name: "ext-a", declHooks: false, hasHook: true, disabled: false, named: "true", wildcard: "none", managed: true, hostCore: true },
		{ admitted: "false", reason: "declaration_absent", route: "managed", applies: "false", effective: "host_core", effectiveLegacy: "extension" },
	),
	row(
		"k05-hook-absent",
		{ name: "ext-a", declHooks: true, hasHook: false, disabled: false, named: "true", wildcard: "none", managed: true, hostCore: true },
		{ admitted: "false", reason: "hook_absent", route: "managed", applies: "false", effective: "host_core", effectiveLegacy: "extension" },
	),
	row(
		"k06-disabled",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: true, named: "true", wildcard: "none", managed: true, hostCore: true },
		{ admitted: "false", reason: "lifecycle_disabled", route: "managed", applies: "false", effective: "host_core", effectiveLegacy: "extension" },
	),
	row(
		"k07-invalid-id",
		{ name: "   ", declHooks: true, hasHook: true, disabled: false, named: "true", wildcard: "none", managed: true, hostCore: true },
		{ admitted: "false", reason: "invalid_identity", route: "managed", applies: "false", effective: "host_core", effectiveLegacy: "extension" },
	),
	row(
		"k08-invalid-id-precedence",
		{ name: "   ", declHooks: false, hasHook: false, disabled: true, named: "false", wildcard: "none", managed: true, hostCore: false },
		{ admitted: "false", reason: "invalid_identity", route: "managed", applies: "false", effective: "none", effectiveLegacy: "extension" },
	),
	row(
		"k09-admitted-no-core",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: false, named: "true", wildcard: "none", managed: true, hostCore: false },
		{ admitted: "true", reason: "admitted", route: "managed", applies: "true", effective: "extension", effectiveLegacy: "extension" },
	),
	row(
		"k10-declined-no-core",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: false, named: "none", wildcard: "none", managed: true, hostCore: false },
		{ admitted: "false", reason: "operator_grant_absent", route: "managed", applies: "false", effective: "none", effectiveLegacy: "extension" },
	),
	row(
		"k11-legacy-conserved",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: false, named: "none", wildcard: "none", managed: false, hostCore: true },
		{ admitted: "false", reason: "operator_grant_absent", route: "legacy", applies: "true", effective: "extension", effectiveLegacy: "extension" },
	),
	row(
		"k12-legacy-with-core",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: false, named: "none", wildcard: "none", managed: false, hostCore: true },
		{ admitted: "false", reason: "operator_grant_absent", route: "legacy", applies: "true", effective: "extension", effectiveLegacy: "extension" },
	),
	row(
		"g01-named-deny",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: false, named: "false", wildcard: "true", managed: true, hostCore: true },
		{ admitted: "false", reason: "operator_denied", route: "managed", applies: "false", effective: "host_core", effectiveLegacy: "extension" },
	),
	row(
		"g02-wildcard-allow",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: false, named: "none", wildcard: "true", managed: true, hostCore: true },
		{ admitted: "true", reason: "admitted", route: "managed", applies: "true", effective: "extension", effectiveLegacy: "extension" },
	),
	row(
		"g03-none",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: false, named: "none", wildcard: "none", managed: true, hostCore: true },
		{ admitted: "false", reason: "operator_grant_absent", route: "managed", applies: "false", effective: "host_core", effectiveLegacy: "extension" },
	),
	row(
		"g04-named-allow",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: false, named: "true", wildcard: "false", managed: true, hostCore: true },
		{ admitted: "true", reason: "admitted", route: "managed", applies: "true", effective: "extension", effectiveLegacy: "extension" },
	),
	row(
		"g05-wildcard-deny",
		{ name: "ext-a", declHooks: true, hasHook: true, disabled: false, named: "none", wildcard: "false", managed: true, hostCore: true },
		{ admitted: "false", reason: "operator_denied", route: "managed", applies: "false", effective: "host_core", effectiveLegacy: "extension" },
	),
]

function productionOutcome(r: Row): Record<string, string> {
	const grants: Record<string, { admitted?: boolean }> = {}
	if (r.named !== "none") grants["ext-a"] = { admitted: r.named === "true" }
	if (r.wildcard !== "none") grants["*"] = { admitted: r.wildcard === "true" }
	const policy = r.managed ? { afterToolResultTransform: grants } : undefined
	const decision = resolveExtensionHookAdmission({
		observation: {
			extensionName: r.name,
			declaredCapabilities: r.declHooks ? ["hooks"] : [],
			disabled: r.disabled,
			hasHook: r.hasHook,
		},
		policy,
	})
	const managedRoute = isManagedAfterToolRoute(policy)
	const applies = managedRoute ? decision.admitted : true
	const effective = applies
		? "extension"
		: r.hostCore
			? "host_core"
			: "none"
	return {
		admitted: String(decision.admitted),
		reason: decision.reason,
		route: managedRoute ? "managed" : "legacy",
		applies: String(applies),
		effective,
		effectiveLegacy: "extension",
	}
}

function parseOracle(stdout: string): Map<string, Record<string, string>> {
	const parsed = new Map<string, Record<string, string>>()
	for (const line of stdout.split("\n")) {
		if (!line.startsWith("HAA0503_ROW|")) continue
		const parts = line.split("|")
		const key = parts[1]
		const fields: Record<string, string> = {}
		for (const part of parts.slice(2)) {
			const eq = part.indexOf("=")
			if (eq > 0) fields[part.slice(0, eq)] = part.slice(eq + 1)
		}
		parsed.set(key, fields)
	}
	return parsed
}

let failures = 0
const lines: string[] = []
const fail = (label: string, detail: string) => {
	failures += 1
	lines.push(`MISMATCH | ${label} | ${detail}`)
}

// --- 0. Proof-bypass audit (code lines only) ----------------------------
for (const [label, path] of [
	["model", MODEL],
	["harness", HARNESS],
] as const) {
	const text = readFileSync(path, "utf8")
	const code = text
		.split("\n")
		.filter((line) => !line.trimStart().startsWith("//"))
		.join("\n")
	for (const forbidden of ["assume ", "axiom ", "verify false"]) {
		if (code.includes(forbidden)) fail(`audit-${label}`, `forbidden '${forbidden}'`)
	}
}
lines.push("AUDIT | proof-bypass scan | OK")

// --- 1. Execute the Dafny oracle ----------------------------------------
let oracleStdout = ""
try {
	oracleStdout = execFileSync("dafny", ["run", "--target", "js", HARNESS], {
		cwd: HERE,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	})
} catch (error) {
	fail("dafny-oracle", `dafny run failed: ${String(error)}`)
}
const oracle = parseOracle(oracleStdout)
if (oracle.size !== ROWS.length) {
	fail("dafny-oracle-row-count", `expected ${ROWS.length}, got ${oracle.size}`)
}

// --- 2. Three-way comparison --------------------------------------------
for (const r of ROWS) {
	const oracleRow = oracle.get(r.key)
	if (!oracleRow) {
		fail(r.key, "no executed Dafny oracle row")
		continue
	}
	const production = productionOutcome(r)
	for (const field of [
		"admitted",
		"reason",
		"route",
		"applies",
		"effective",
	] as const) {
		const expectedField = r.expected[field]
		const oracleField = oracleRow[field]
		const prodField = production[field]
		if (oracleField !== expectedField) {
			fail(r.key, `dafny ${field}: oracle=${oracleField} expected=${expectedField}`)
		}
		if (prodField !== expectedField) {
			fail(r.key, `production ${field}: actual=${prodField} expected=${expectedField}`)
		}
		if (oracleField !== prodField) {
			fail(r.key, `${field}: oracle=${oracleField} production=${prodField}`)
		}
	}
	if (oracleRow["effective_legacy"] !== r.expected.effectiveLegacy) {
		fail(r.key, `dafny effectiveLegacy: oracle=${oracleRow["effective_legacy"]} expected=${r.expected.effectiveLegacy}`)
	}
	lines.push(
		`MATCH | ${r.key} | admitted=${production.admitted} | reason=${production.reason} | route=${production.route} | effective=${production.effective}`,
	)
}

for (const line of lines) console.log(line)
console.log(`HAA0503_CORRESPONDENCE_ROWS=${ROWS.length}`)
console.log(`HAA0503_CORRESPONDENCE_FAILURES=${failures}`)
process.exit(failures === 0 ? 0 : 1)

