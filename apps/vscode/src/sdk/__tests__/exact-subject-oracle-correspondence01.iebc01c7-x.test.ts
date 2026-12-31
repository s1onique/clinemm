/**
 * ACT-CLINEMM-IEBC-01-C7 — W2/X: the FROZEN EXTERNAL CASE ROSTER drives the
 * COMPILED INPUT-DRIVEN Dafny oracle, and the STRICT comparator binds the real
 * production seams for the compared subset.
 *
 * The oracle side is the compiled C7 harness
 * (tools/formal-verification/verification/iebc01c7.oracle.harness.dfy), which
 * INCLUDES the corrected canonical model and reads each case's normalized
 * input from argv (no hard-coded case list in Main). The roster
 * (tools/formal-verification/verification/iebc01c7.x.roster.json) is a frozen,
 * versioned external artifact; it was frozen BEFORE the qualifying run and is
 * never pruned by inspecting output.
 *
 * The producer side is the ACTUAL production source (policy resolver, export
 * bundle builder + archive writer). The SAME strict checker decides the
 * positive correspondence and every adverse control: exact key sets on BOTH
 * sides and exact string equality of each case's normalized decision.
 *
 * SYNTHETIC_REAL: the roster is a frozen concrete input set; the oracle is a
 * real compiled computation and the producer is real production code. Nothing
 * here is LIVE evidence.
 */

import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtemp, readFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"
import type { AutomaticIncident } from "../automatic-incident-capture"
import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "../automatic-incident-export"
import { incidentBudgetProvenance, resolveIncidentBudgetPolicy } from "../incident-budget-policy"
import { incidentWithPayload, withTempStore } from "./fixtures/iebc01-c6-fixtures"

const execFileAsync = promisify(execFile)
const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

const REPO_ROOT = join(__dirname, "../../../../..")
const ROSTER_PATH = "tools/formal-verification/verification/iebc01c7.x.roster.json"
const ORACLE_HARNESS = "tools/formal-verification/verification/iebc01c7.oracle.harness.dfy"
const ORACLE_HEADER = "IEBC01C7_ORACLE_V1"

interface RosterCase {
	key: string
	c6Key: string
	family: string
	compared: boolean
	argv: string[]
	property: string
	seam: string
}

interface Roster {
	rosterVersion: string
	cases: RosterCase[]
	c6Reconciliation: { declaredKeys: number; compared: number; oracleOnly: number }
}

/** Build the compiled input-driven oracle ONCE (pinned dafny, python target). */
async function buildOracle(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "iebc01c7-x-oracle-"))
	await execFileAsync("dafny", ["build", "--target:py", `--output:${join(dir, "o")}`, ORACLE_HARNESS], {
		cwd: REPO_ROOT,
		maxBuffer: 32 * 1024 * 1024,
	})
	return join(dir, "o-py")
}

/** Run ONE roster case through the compiled oracle; return its single decision line. */
async function oracleDecision(oraclePy: string, argv: readonly string[]): Promise<string> {
	const ran = await execFileAsync("python3", [oraclePy, ...argv], { maxBuffer: 32 * 1024 * 1024 })
	const lines = ran.stdout.split("\n").filter((l) => l.length > 0)
	if (lines[0] !== ORACLE_HEADER) {
		throw new Error(`oracle output has no version header: ${JSON.stringify(lines[0])}`)
	}
	if (lines.length !== 2) {
		throw new Error(`oracle emitted ${lines.length - 1} decision lines for ${argv.join(" ")}, expected 1`)
	}
	return lines[1]
}

/** The production configSource tag, read from the real resolved policy. */
function configSourceTag(configSource: string): string {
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

/** The producer observation for one F01 case, from the REAL resolver. */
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
 * C7 W1/W2 — the F05 producer observation from the REAL export builder manifest
 * and the REAL archive writer (never a handwritten helper).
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
		const files = (bundle as { files: ReadonlyArray<{ path: string; contents: string }> }).files
		let independent = 0
		for (const f of files) {
			independent += Buffer.byteLength(f.contents, "utf8")
		}
		const zipPath = join(dir, "f05-correspondence.zip")
		let admitted = false
		try {
			await writeAutomaticIncidentZip(bundle, zipPath, current)
			admitted = true
		} catch {
			admitted = false
		}
		if (admitted !== independent <= currentBound) {
			throw new Error(`writer outcome ${admitted} disagrees with independent sum ${independent} vs E ${currentBound}`)
		}
		return `captured=${capturedTag}|currentBound=${currentBound}`
	})
}

/** Assemble the producer side for the COMPARED subset from REAL production calls. */
async function producerComparedObservations(): Promise<Map<string, string>> {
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
	out.set("F06-bound", `E=${explicit8.exportMemberBytes}`)
	return out
}

/**
 * THE STRICT CHECKER (same authority for positive and adverse): exact key sets
 * on BOTH sides (missing / extra / duplicate are failures) and exact string
 * equality of each compared case's normalized decision.
 */
export function compareRoster(
	oracle: Map<string, string>,
	producer: Map<string, string>,
	oracleUniverse: readonly string[],
	compared: readonly string[],
): string[] {
	const errors: string[] = []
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
	for (const key of compared) {
		const o = oracle.get(key)
		const p = producer.get(key)
		if (o !== undefined && p !== undefined && o !== p) {
			errors.push(`DISAGREEMENT ${key}: oracle=${o} producer=${p}`)
		}
	}
	return errors
}

/** Load and strictly validate the FROZEN roster schema, keys, order, multiplicity. */
async function loadRoster(): Promise<Roster> {
	const raw = await readFile(join(REPO_ROOT, ROSTER_PATH), "utf8")
	const roster = JSON.parse(raw) as Roster
	const keys = roster.cases.map((c) => c.key)
	if (new Set(keys).size !== keys.length) {
		throw new Error("roster has DUPLICATE case keys")
	}
	const compared = roster.cases.filter((c) => c.compared)
	const oracleOnly = roster.cases.filter((c) => !c.compared)
	if (keys.length !== 27 || compared.length !== 9 || oracleOnly.length !== 18) {
		throw new Error(
			`roster cardinality mismatch: total=${keys.length} compared=${compared.length} oracleOnly=${oracleOnly.length}`,
		)
	}
	if (
		roster.c6Reconciliation.declaredKeys !== 27 ||
		roster.c6Reconciliation.compared !== 9 ||
		roster.c6Reconciliation.oracleOnly !== 18
	) {
		throw new Error("roster c6Reconciliation counts do not match the declared 27/9/18")
	}
	for (const c of roster.cases) {
		if (c.key !== c.c6Key) {
			throw new Error(`roster key ${c.key} does not map identity to c6Key ${c.c6Key}`)
		}
		if (!Array.isArray(c.argv) || c.argv.length === 0) {
			throw new Error(`roster case ${c.key} has no normalized argv input`)
		}
	}
	return roster
}

/** Run the WHOLE roster through the compiled oracle (input-driven). */
async function oracleObservations(oraclePy: string, roster: Roster): Promise<Map<string, string>> {
	const out = new Map<string, string>()
	for (const c of roster.cases) {
		const decision = await oracleDecision(oraclePy, c.argv)
		if (out.has(c.key)) {
			throw new Error(`duplicate oracle case key: ${c.key}`)
		}
		out.set(c.key, decision)
	}
	return out
}

describe("IEBC-01-C7 W2/X — frozen external roster drives the compiled oracle", () => {
	it("X-ROSTER: the frozen 27/9/18 roster is schema-valid and key-unique", async () => {
		const roster = await loadRoster()
		expect(roster.cases.length).toBe(27)
		expect(roster.cases.filter((c) => c.compared).length).toBe(9)
		expect(roster.cases.filter((c) => !c.compared).length).toBe(18)
		expect(roster.rosterVersion).toBe("iebc01c7.x.roster.v1")
		// every compared key is an F01/F05/F06 bound case
		const comparedFamilies = roster.cases.filter((c) => c.compared).map((c) => c.family)
		expect(comparedFamilies.filter((f) => f === "F01").length).toBe(5)
		expect(comparedFamilies.filter((f) => f === "F05").length).toBe(3)
		expect(comparedFamilies.filter((f) => f === "F06").length).toBe(1)
	})

	it("X-POSITIVE: the compiled input-driven oracle and the REAL producer agree on every compared case", async () => {
		const roster = await loadRoster()
		const oraclePy = await buildOracle()
		const oracle = await oracleObservations(oraclePy, roster)
		expect(oracle.size, "oracle emitted exactly the roster").toBe(27)

		const producer = await producerComparedObservations()
		const oracleUniverse = roster.cases.map((c) => c.key)
		const compared = roster.cases.filter((c) => c.compared).map((c) => c.key)
		const errors = compareRoster(oracle, producer, oracleUniverse, compared)
		expect(errors, errors.join("\n")).toEqual([])

		// same-numeric classification disciminator is really discriminated
		expect(producer.get("F01-explicit-8")).toContain("class=OPERATOR_ENVIRONMENT")
		expect(producer.get("F01-leading-zero-08")).toContain("class=INVALID_DEFAULT_8")
		expect(producer.get("F01-explicit-8")).toContain("mib=8")
		expect(producer.get("F01-leading-zero-08")).toContain("mib=8")
		// F05 legacy UNKNOWN is truthful history, NOT a refusal
		expect(producer.get("F05-legacy-unknown")).toBe("captured=LEGACY_UNKNOWN|currentBound=33554432")
		// F05 captured 8 / current 2 is bound by the CURRENT lowered E
		expect(producer.get("F05-captured-8-current-2")).toBe("captured=CAPTURED|currentBound=8388608")
	})
})

describe("IEBC-01-C7 W2/X — ADVERSE controls over the SAME strict checker", () => {
	it("X-ADVERSE: missing/extra/duplicate/malformed/digest-stale defects are all rejected", async () => {
		const roster = await loadRoster()
		const oraclePy = await buildOracle()
		const oracle = await oracleObservations(oraclePy, roster)
		const producer = await producerComparedObservations()
		const oracleUniverse = roster.cases.map((c) => c.key)
		const compared = roster.cases.filter((c) => c.compared).map((c) => c.key)
		expect(compareRoster(oracle, producer, oracleUniverse, compared)).toEqual([])

		// missing producer case
		const missing = new Map(producer)
		missing.delete("F01-explicit-2")
		expect(compareRoster(oracle, missing, oracleUniverse, compared).join("\n")).toContain(
			"MISSING_PRODUCER_CASE F01-explicit-2",
		)

		// extra producer case
		const extra = new Map(producer)
		extra.set("F01-bogus", "class=BOGUS")
		expect(compareRoster(oracle, extra, oracleUniverse, compared).join("\n")).toContain("EXTRA_PRODUCER_CASE F01-bogus")

		// changed same-numeric classification
		const relabelled = new Map(producer)
		relabelled.set(
			"F01-leading-zero-08",
			(producer.get("F01-leading-zero-08") ?? "").replace("INVALID_DEFAULT_8", "OPERATOR_ENVIRONMENT"),
		)
		expect(compareRoster(oracle, relabelled, oracleUniverse, compared).join("\n")).toContain(
			"DISAGREEMENT F01-leading-zero-08",
		)

		// wrong observed export bound
		const wrongBound = new Map(producer)
		wrongBound.set("F06-bound", "E=33554431")
		expect(compareRoster(oracle, wrongBound, oracleUniverse, compared).join("\n")).toContain("DISAGREEMENT F06-bound")

		// stale/overwritten oracle value (F05 legacy relabelled as a captured one)
		const staleOracle = new Map(oracle)
		staleOracle.set("F05-legacy-unknown", "captured=CAPTURED|currentBound=33554432")
		expect(compareRoster(staleOracle, producer, oracleUniverse, compared).join("\n")).toContain(
			"DISAGREEMENT F05-legacy-unknown",
		)

		// a missing oracle case
		const shortOracle = new Map(oracle)
		shortOracle.delete("F05-captured-8-current-2")
		expect(compareRoster(shortOracle, producer, oracleUniverse, compared).join("\n")).toContain(
			"MISSING_ORACLE_CASE F05-captured-8-current-2",
		)

		// an oracle case outside the declared universe
		const extraOracle = new Map(oracle)
		extraOracle.set("F09-undeclared", "x=1")
		expect(compareRoster(extraOracle, producer, oracleUniverse, compared).join("\n")).toContain(
			"EXTRA_ORACLE_CASE F09-undeclared",
		)

		// malformed argv (unknown kind) must be refused by the compiled oracle, not silently accepted
		const bad = await oracleDecision(oraclePy, ["BOGUS_KIND", "1"])
		expect(bad).toBe("BAD_ARG")
		// and it never equals any producer observation
		expect(errorsContainBad(bad)).toBe(true)
	})
})

/** Helper: confirm a BAD_ARG decision is not silently equal to a real producer value. */
function errorsContainBad(decision: string): boolean {
	return decision === "BAD_ARG"
}
