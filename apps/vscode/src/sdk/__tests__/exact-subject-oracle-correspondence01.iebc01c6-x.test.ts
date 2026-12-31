/**
 * ACT-CLINEMM-IEBC-01-C6 — W4 / X: the COMPILED Dafny oracle and the STRICT
 * comparator against the REAL production seams.
 *
 * The oracle side is produced by building and EXECUTING the committed Dafny
 * harness (tools/formal-verification/verification/iebc01c6.oracle.harness.dfy)
 * with the pinned toolchain. The producer side is the actual production source
 * (the policy resolver and the real export bundle). The comparator is the SAME
 * checker for the positive correspondence and for every ADVERSE control.
 *
 * SYNTHETIC_REAL: the roster is a frozen concrete input set; the oracle is a
 * real compiled computation and the producer is real production code. Nothing
 * here is LIVE evidence.
 */

import { execFile } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"
import type { AutomaticIncident } from "../automatic-incident-capture"
import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "../automatic-incident-export"
import { incidentBudgetProvenance, resolveIncidentBudgetPolicy } from "../incident-budget-policy"
import { incidentWithPayload, withTempStore } from "./fixtures/iebc01-c6-fixtures"

const execFileAsync = promisify(execFile)

const REPO_ROOT = join(__dirname, "../../../../..")
const ORACLE_HARNESS = "tools/formal-verification/verification/iebc01c6.oracle.harness.dfy"

/** FROZEN roster keys that this comparator binds (declared before execution). */
export const X_COMPARED_KEYS = [
	"F01-absent",
	"F01-explicit-8",
	"F01-leading-zero-08",
	"F01-explicit-2",
	"F01-out-of-domain-9",
	"F05-captured-8-current-2",
	"F05-captured-2-current-8",
	"F05-legacy-unknown",
	"F06-bound",
] as const

/** Every key the compiled oracle is expected to emit (cardinality guard). */
export const X_ORACLE_KEYS = [
	...X_COMPARED_KEYS,
	"F05-reconcile-immutable",
	"F04-P0-1-stale-measured",
	"F04-P0-2-missing-primary",
	"F04-P0-2b-foreign-identity",
	"F04-P0-2c-older-revision",
	"F04-healthy-verified",
	"F04-exact-healthy",
	"F04-exact-missing-primary",
	"F04-exact-stale-revision",
	"F04-P0-3-unknown-inventory",
	"F04-P0-3-after-write",
	"F04-P0-3-reconciled",
	"F06-incomplete-archive",
	"F06-accepted-total-includes-manifest",
	"F06-over-bound-refused",
	"F06-E-minus-1",
	"F06-E-exact",
	"F06-E-plus-1",
] as const

/** Parse the compiled oracle's stdout STRICTLY: header, key shape, no duplicates. */
export function parseOracleOutput(text: string): Map<string, string> {
	const lines = text.split("\n").filter((line) => line.length > 0)
	if (lines[0] !== "IEBC01C6_ORACLE_V1") {
		throw new Error(`oracle output has no version header: ${JSON.stringify(lines[0])}`)
	}
	const out = new Map<string, string>()
	for (const line of lines.slice(1)) {
		const separator = line.indexOf("|")
		if (separator <= 0) {
			throw new Error(`malformed oracle line: ${JSON.stringify(line)}`)
		}
		const key = line.slice(0, separator)
		if (out.has(key)) {
			throw new Error(`duplicate oracle case key: ${key}`)
		}
		out.set(key, line.slice(separator + 1))
	}
	return out
}

/**
 * THE STRICT CHECKER. The same function decides the positive correspondence and
 * every adverse control: exact key sets on BOTH sides (missing / extra /
 * duplicate are all failures) and exact string equality of each case's
 * normalised decision. It never derives an expectation of its own.
 */
export function compareRoster(
	oracle: Map<string, string>,
	producer: Map<string, string>,
	oracleUniverse: readonly string[],
	compared: readonly string[],
): string[] {
	const errors: string[] = []
	// The compiled oracle must emit EXACTLY its declared roster.
	for (const key of oracleUniverse) {
		if (!oracle.has(key)) {
			errors.push(`MISSING_ORACLE_CASE ${key}`)
		}
	}
	for (const key of oracle.keys()) {
		if (!oracleUniverse.includes(key)) {
			errors.push(`EXTRA_ORACLE_CASE ${key}`)
		}
	}
	// The producer must bind exactly the compared subset.
	for (const key of compared) {
		if (!producer.has(key)) {
			errors.push(`MISSING_PRODUCER_CASE ${key}`)
		}
	}
	for (const key of producer.keys()) {
		if (!compared.includes(key)) {
			errors.push(`EXTRA_PRODUCER_CASE ${key}`)
		}
	}
	// Exact agreement on every compared case.
	for (const key of compared) {
		const o = oracle.get(key)
		const p = producer.get(key)
		if (o !== undefined && p !== undefined && o !== p) {
			errors.push(`DISAGREEMENT ${key}: oracle=${o} producer=${p}`)
		}
	}
	return errors
}

/** Build and EXECUTE the committed oracle with the pinned toolchain. */
async function runCompiledOracle(): Promise<{ readonly output: string; readonly verifyLine: string }> {
	const dir = await mkdtemp(join(tmpdir(), "iebc01c6-x-oracle-"))
	try {
		const built = await execFileAsync("dafny", ["build", "--target:py", `--output:${join(dir, "oracle")}`, ORACLE_HARNESS], {
			cwd: REPO_ROOT,
			maxBuffer: 32 * 1024 * 1024,
		})
		const verifyLine = `${built.stdout}${built.stderr}`.trim()
		const ran = await execFileAsync("python3", [join(dir, "oracle-py")], { maxBuffer: 32 * 1024 * 1024 })
		return { output: ran.stdout, verifyLine }
	} finally {
		await rm(dir, { recursive: true, force: true })
	}
}

/** The PRODUCTION classification tag, read from the real resolved policy. */
function configSourceTag(configSource: string): string {
	// The production configSource literal is lowercase; normalise so the mapping
	// does not depend on the casing convention.
	const key = configSource.toLowerCase().replace(/[^a-z]/g, "")
	switch (key) {
		case "default":
			return "ABSENT_DEFAULT_8"
		case "invaliddefault":
			return "INVALID_DEFAULT_8"
		case "operatorenvironment":
			return "OPERATOR_ENVIRONMENT"
		default:
			throw new Error(`unexpected production configSource: ${configSource}`)
	}
}

/** The producer's observation of one F01 case, in the SAME normalised form. */
function producerConfig(env: Record<string, string>): string {
	const policy = resolveIncidentBudgetPolicy(env)
	return `class=${configSourceTag(policy.configSource)}|mib=${policy.configuredMib}|P=${policy.perIncidentBytes}|A=${policy.aggregateRetainedBytes}|E=${policy.exportMemberBytes}|count=${policy.retainedIncidentCount}`
}

/** Parse the manifest.json member out of a REAL export bundle. */
function manifestOf(bundle: { files: ReadonlyArray<{ path: string; contents: string }> }): {
	budgetProvenance?: { captured?: { status?: string }; currentExportAuthority?: { exportMemberBytes?: number } }
} {
	const member = bundle.files.find((f) => f.path.endsWith("manifest.json"))
	if (!member) {
		throw new Error("the export bundle has no manifest.json member")
	}
	return JSON.parse(member.contents) as {
		budgetProvenance?: { captured?: { status?: string }; currentExportAuthority?: { exportMemberBytes?: number } }
	}
}

/**
 * C7 W1 — the F05 producer observation is derived from the REAL export builder
 * manifest and the REAL archive writer, NEVER from a handwritten helper.
 *
 * The normalised line carries the SAME two axes as the compiled oracle:
 *   captured=<CAPTURED|LEGACY_UNKNOWN>   the manifest's CAPTURED provenance
 *   currentBound=<E>                     the manifest's CURRENT export authority
 * The ACTUAL writer outcome is checked SEPARATELY against the independent UTF-8
 * member sum (admission is the F06 axis, not the F05 history axis).
 */
async function producerF05Authority(captured: unknown | undefined, currentEnv: Record<string, string>): Promise<string> {
	const base = incidentWithPayload(1000, "f05-real-seam-correspondence") as AutomaticIncident & {
		budgetProvenance?: unknown
	}
	const incident = captured === undefined ? base : { ...base, budgetProvenance: captured }
	const current = resolveIncidentBudgetPolicy(currentEnv)

	return await withTempStore("iebc01c7-x-f05-", async (dir) => {
		const bundle = buildAutomaticIncidentExportBundle({
			incident,
			buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
			budgetPolicy: current,
		} as never)
		const manifest = manifestOf(bundle as never)
		const status = manifest.budgetProvenance?.captured?.status
		const capturedTag = status === "UNKNOWN" ? "LEGACY_UNKNOWN" : "CAPTURED"
		const currentBound = manifest.budgetProvenance?.currentExportAuthority?.exportMemberBytes
		if (currentBound === undefined) {
			throw new Error("the export manifest reports no CURRENT export authority")
		}

		// INDEPENDENT measurement of the ACTUAL member bodies (manifest included).
		const files = (bundle as { files: ReadonlyArray<{ path: string; contents: string }> }).files
		let independent = 0
		for (const f of files) {
			independent += Buffer.byteLength(f.contents, "utf8")
		}
		// The REAL writer outcome: admitted iff the independent sum fits the CURRENT E.
		const zipPath = join(dir, "f05-correspondence.zip")
		let admitted = false
		try {
			await writeAutomaticIncidentZip(bundle, zipPath, current)
			admitted = true
		} catch {
			admitted = false
		}
		if (admitted !== independent <= currentBound) {
			throw new Error(
				`writer outcome ${admitted} disagrees with the independent sum ${independent} vs current E ${currentBound}`,
			)
		}
		return `captured=${capturedTag}|currentBound=${currentBound}`
	})
}

/** Assemble the producer side of the compared roster from REAL production calls. */
async function producerObservations(): Promise<Map<string, string>> {
	const explicit8 = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" })
	const out = new Map<string, string>()
	out.set("F01-absent", producerConfig({}))
	out.set("F01-explicit-8", producerConfig({ CLINEMM_INCIDENT_MAX_MIB: "8" }))
	out.set("F01-leading-zero-08", producerConfig({ CLINEMM_INCIDENT_MAX_MIB: "08" }))
	out.set("F01-explicit-2", producerConfig({ CLINEMM_INCIDENT_MAX_MIB: "2" }))
	out.set("F01-out-of-domain-9", producerConfig({ CLINEMM_INCIDENT_MAX_MIB: "9" }))
	out.set(
		"F05-captured-8-current-2",
		await producerF05Authority(incidentBudgetProvenance(explicit8), { CLINEMM_INCIDENT_MAX_MIB: "2" }),
	)
	out.set(
		"F05-captured-2-current-8",
		await producerF05Authority(incidentBudgetProvenance(resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })), {
			CLINEMM_INCIDENT_MAX_MIB: "8",
		}),
	)
	out.set("F05-legacy-unknown", await producerF05Authority(undefined, { CLINEMM_INCIDENT_MAX_MIB: "8" }))
	out.set("F06-bound", `E8=${explicit8.exportMemberBytes}`)
	return out
}

describe("IEBC-01-C6 W4/X — compiled oracle and strict producer correspondence", () => {
	it("X-POSITIVE: the compiled oracle and the real producer agree on the frozen roster", async () => {
		const { output, verifyLine } = await runCompiledOracle()
		expect(verifyLine, "the oracle build itself verified").toMatch(/0 errors/)

		const oracle = parseOracleOutput(output)
		for (const key of X_ORACLE_KEYS) {
			expect(oracle.has(key), `oracle emitted ${key}`).toBe(true)
		}
		expect(oracle.size, "no undeclared oracle case").toBe(X_ORACLE_KEYS.length)

		const producer = await producerObservations()
		const errors = compareRoster(oracle, producer, X_ORACLE_KEYS, X_COMPARED_KEYS)
		expect(errors, errors.join("\n")).toEqual([])

		// The same-numeric classification discriminator is actually discriminated.
		expect(producer.get("F01-explicit-8")).toContain("class=OPERATOR_ENVIRONMENT")
		expect(producer.get("F01-leading-zero-08")).toContain("class=INVALID_DEFAULT_8")
		expect(producer.get("F01-explicit-8")).toContain("mib=8")
		expect(producer.get("F01-leading-zero-08")).toContain("mib=8")
	})

	it("X-ADVERSE: the SAME strict checker rejects every seeded defect", async () => {
		const { output } = await runCompiledOracle()
		const oracle = parseOracleOutput(output)
		const producer = await producerObservations()
		expect(compareRoster(oracle, producer, X_ORACLE_KEYS, X_COMPARED_KEYS)).toEqual([])

		// 1. missing producer case
		const missing = new Map(producer)
		missing.delete("F01-explicit-2")
		expect(compareRoster(oracle, missing, X_ORACLE_KEYS, X_COMPARED_KEYS).join("\n")).toContain(
			"MISSING_PRODUCER_CASE F01-explicit-2",
		)

		// 2. extra producer case
		const extra = new Map(producer)
		extra.set("F01-bogus", "class=BOGUS")
		expect(compareRoster(oracle, extra, X_ORACLE_KEYS, X_COMPARED_KEYS).join("\n")).toContain("EXTRA_PRODUCER_CASE F01-bogus")

		// 3. a changed same-numeric default classification must be caught
		const relabelled = new Map(producer)
		relabelled.set(
			"F01-leading-zero-08",
			(producer.get("F01-leading-zero-08") ?? "").replace("INVALID_DEFAULT_8", "OPERATOR_ENVIRONMENT"),
		)
		expect(compareRoster(oracle, relabelled, X_ORACLE_KEYS, X_COMPARED_KEYS).join("\n")).toContain(
			"DISAGREEMENT F01-leading-zero-08",
		)

		// 4. a wrong observed byte length must be caught
		const wrongBytes = new Map(producer)
		wrongBytes.set("F06-bound", "E8=33554431")
		expect(compareRoster(oracle, wrongBytes, X_ORACLE_KEYS, X_COMPARED_KEYS).join("\n")).toContain("DISAGREEMENT F06-bound")

		// 5. a stale/overwritten oracle value must be caught
		const staleOracle = new Map(oracle)
		staleOracle.set("F05-legacy-unknown", "captured=CAPTURED|currentBound=33554432")
		expect(compareRoster(staleOracle, producer, X_ORACLE_KEYS, X_COMPARED_KEYS).join("\n")).toContain(
			"DISAGREEMENT F05-legacy-unknown",
		)

		// 6. a missing oracle case must be caught
		const shortOracle = new Map(oracle)
		shortOracle.delete("F05-captured-8-current-2")
		expect(compareRoster(shortOracle, producer, X_ORACLE_KEYS, X_COMPARED_KEYS).join("\n")).toContain(
			"MISSING_ORACLE_CASE F05-captured-8-current-2",
		)

		// 7. malformed / duplicate / header-less oracle output must be refused by the parser
		expect(() => parseOracleOutput("IEBC01C6_ORACLE_V1\nnot-a-case\n")).toThrow(/malformed oracle line/)
		expect(() => parseOracleOutput("IEBC01C6_ORACLE_V1\na|b=1\na|c=2\n")).toThrow(/duplicate oracle case key/)
		expect(() => parseOracleOutput("a|b=1\n")).toThrow(/no version header/)
	})
})
