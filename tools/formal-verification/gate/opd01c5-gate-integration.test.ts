/**
 * ACT-CLINEMM-OPD-01-C5 — OPD CANONICAL GATE INTEGRATION CONTROLS.
 *
 * These controls exercise the SAME validator/executor/roster functions the
 * native OPD stage uses (no test-only copy of an acceptance condition):
 *   - exact witness-set integrity (missing / duplicate / unmapped / skipped /
 *     substituted / malformed) — the W2 corpus-integrity defect;
 *   - real A02 source admission (tampered / missing / extra / duplicate /
 *     malformed / mismatched);
 *   - the native gate receipt acceptance + failure PROVENANCE/propagation;
 *   - the real driver's A02 rejection path through a subprocess exit.
 */
import { describe, expect, it } from "bun:test"
import { spawnSync } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	OPD_EXPECTED_WITNESSES,
	parseVitestWitnessReport,
	validateWitnessSet,
	WitnessReportSchemaError,
} from "../verification/opd01c5.witness.roster"
import { OPD_C5_REPO_ROOT, sha256Hex, validateOpdSourceManifest } from "../verification/opd01c5.source-admission"
import { OPD_TARGET } from "./kernels"
import { GateFailure, executeOpdExternalGate, opdScopeSelection, validateOpdGateReceipt } from "./vtk-qualify"

const CORP_IDS = [
	"B01a", "B01b", "B01c", "B01d", "B01e", "B01f", "B01g", "B01h", "B01i",
	"B01j", "B01k", "B01l", "B01m", "B01n", "B01o", "B01p", "B01q", "B01r",
	"MV1", "MV2", "MV3", "MV4", "W2b", "QF4a", "D02a", "D02b", "QF7",
]

function transition(file: string, title: string, status = "passed") {
	return { file, title, status }
}
function allExpected(status = "passed") {
	return OPD_EXPECTED_WITNESSES.map((w) => ({ file: w.file, title: w.title, status }))
}

describe("OPD C5 — exact witness-set validator (W2)", () => {
	it("accepts the exact 33 expected witnesses with status passed", () => {
		const v = validateWitnessSet(OPD_EXPECTED_WITNESSES, allExpected())
		expect(v.ok).toBe(true)
		expect(v.matchedIds.length).toBe(33)
		expect(v.expectedCount).toBe(33)
	})

	it("rejects a MISSING witness (count 32, same expectation otherwise)", () => {
		const obs = allExpected().slice(0, -1)
		const v = validateWitnessSet(OPD_EXPECTED_WITNESSES, obs)
		expect(v.ok).toBe(false)
		expect(v.missingIds).toEqual(["E2-b"])
	})

	it("rejects a DUPLICATE witness identity (count 34)", () => {
		const obs = [...allExpected(), transition(OPD_EXPECTED_WITNESSES[0]!.file, OPD_EXPECTED_WITNESSES[0]!.title)]
		const v = validateWitnessSet(OPD_EXPECTED_WITNESSES, obs)
		expect(v.ok).toBe(false)
		expect(v.duplicateIds).toEqual(["C1"])
	})

	it("rejects an UNMAPPED/unknown extra witness (never silently counted)", () => {
		const obs = [...allExpected(), transition("apps/vscode/src/sdk/__tests__/other.test.ts", "unrelated passing case")]
		const v = validateWitnessSet(OPD_EXPECTED_WITNESSES, obs)
		expect(v.ok).toBe(false)
		expect(v.unexpected.length).toBe(1)
	})

	it("rejects a SKIPPED/pending/todo witness (status not passed)", () => {
		const obs = allExpected()
		obs[3] = { ...obs[3]!, status: "pending" }
		const v = validateWitnessSet(OPD_EXPECTED_WITNESSES, obs)
		expect(v.ok).toBe(false)
		expect(v.nonPassed).toEqual(["C3=pending"])
	})

	it("rejects a SUBSTITUTED witness with the same total count (missing + unexpected)", () => {
		const obs = allExpected()
		const idx = obs.findIndex((o) => o.title.startsWith("T1a:"))
		obs[idx] = { ...obs[idx]!, title: "T1a: a different-looking but substituted title" }
		const v = validateWitnessSet(OPD_EXPECTED_WITNESSES, obs)
		expect(v.ok).toBe(false)
		expect(v.missingIds).toEqual(["T1a"])
		expect(v.unexpected.length).toBe(1)
	})

	it("rejects a malformed observation and reports malformed JSON report schema", () => {
		const obs = [...allExpected(), { file: "", title: "x", status: "passed" }]
		expect(validateWitnessSet(OPD_EXPECTED_WITNESSES, obs).ok).toBe(false)
		expect(() => parseVitestWitnessReport("not-json")).toThrow(WitnessReportSchemaError)
		expect(() => parseVitestWitnessReport(JSON.stringify({ testResults: [] }))).toThrow(WitnessReportSchemaError)
	})
})

function readCanonical(): string {
	return require("node:fs").readFileSync(join(OPD_C5_REPO_ROOT, OPD_TARGET.manifest), "utf8") as string
}

describe("OPD C5 — A02 REAL source admission", () => {
	it("accepts the canonical manifest (positive, all required subjects)", () => {
		const v = validateOpdSourceManifest(readCanonical(), OPD_C5_REPO_ROOT)
		expect(v.ok).toBe(true)
		expect(v.checked).toBeGreaterThanOrEqual(35)
	})

	it("rejects a TAMPERED expected hash (mismatch) — the real rejection path", () => {
		const man = JSON.parse(readCanonical())
		man.subjects["model:c8"] = "deadbeef".repeat(8)
		const v = validateOpdSourceManifest(JSON.stringify(man), OPD_C5_REPO_ROOT)
		expect(v.ok).toBe(false)
		expect(v.mismatched).toEqual(["model:c8"])
	})

	it("rejects a MISSING / EXTRA / MALFORMED / DUPLICATE subject", () => {
		const missing = JSON.parse(readCanonical())
		delete missing.subjects["model:c3c3"]
		expect(validateOpdSourceManifest(JSON.stringify(missing), OPD_C5_REPO_ROOT).missing).toEqual(["model:c3c3"])

		const extra = JSON.parse(readCanonical())
		extra.subjects["extra:subject"] = "0".repeat(64)
		expect(validateOpdSourceManifest(JSON.stringify(extra), OPD_C5_REPO_ROOT).extra).toEqual(["extra:subject"])

		const malformed = JSON.parse(readCanonical())
		malformed.subjects["model:c3c3"] = "not-a-sha256"
		expect(validateOpdSourceManifest(JSON.stringify(malformed), OPD_C5_REPO_ROOT).malformedHashes).toEqual(["model:c3c3"])

		const raw = readCanonical().replace('"model:c8":', '"model:c8": "' + "0".repeat(64) + '",\n    "model:c8":')
		expect(validateOpdSourceManifest(raw, OPD_C5_REPO_ROOT).duplicateKeys).toContain("model:c8")
	})
})

describe("OPD C5 — native gate receipt acceptance + failure propagation", () => {
	const gate = OPD_TARGET.externalGates[0]!
	function exactReceipt(): string {
		return [
			"OPD_C5_CORRESPONDENCE=PASS",
			"A02_MISMATCHES=0",
			"A02_MALFORMED=0",
			"A02_MISSING=0",
			"A02_EXTRA=0",
			"A02_DUPLICATE=0",
			"CORP_RESULT=PASS",
			`CORP_ROWS_EXPECTED=${OPD_TARGET.expectedCorpRows}`,
			`CORP_ROWS_PASSED=${OPD_TARGET.expectedCorpRows}`,
			"SEAM_RESULT=PASS",
			`SEAM_WITNESSES_EXPECTED=${OPD_TARGET.expectedSeamWitnesses}`,
			`SEAM_WITNESSES_MATCHED=${OPD_TARGET.expectedSeamWitnesses}`,
			"SEAM_VITEST_EXIT=0",
			`SEAM_WITNESS_IDS=${OPD_EXPECTED_WITNESSES.map((w) => w.id).join(",")}`,
			`CORP_ROW_IDS=${CORP_IDS.join(",")}`,
			`GATE=${gate.gate}`,
		].join("\n") + "\n"
	}
	function boundaryOf(fn: () => unknown): string {
		try {
			fn()
			return "NO_THROW"
		} catch (error) {
			return (error as GateFailure).boundary ?? "?"
		}
	}

	it("accepts the exact receipt and rejects corruption arms", () => {
		expect(validateOpdGateReceipt(gate, OPD_TARGET, exactReceipt())).toMatch(/^[0-9a-f]{64}$/)
		expect(boundaryOf(() => validateOpdGateReceipt(gate, OPD_TARGET, exactReceipt().replace("GATE=" + gate.gate, "GATE=other.ts")))).toBe("OPD_EXTERNAL_GATE_RECEIPT")
		expect(boundaryOf(() => validateOpdGateReceipt(gate, OPD_TARGET, exactReceipt() + "FAILURE=x\n"))).toBe("OPD_EXTERNAL_GATE_RECEIPT")
		expect(boundaryOf(() => validateOpdGateReceipt(gate, OPD_TARGET, exactReceipt().replace("SEAM_VITEST_EXIT=0", "SEAM_VITEST_EXIT=1")))).toBe("OPD_EXTERNAL_GATE_RECEIPT")
		expect(boundaryOf(() => validateOpdGateReceipt(gate, OPD_TARGET, exactReceipt().replace(/SEAM_WITNESS_IDS=[^\n]+/, "SEAM_WITNESS_IDS=C1,C2")))).toBe("OPD_EXTERNAL_GATE_RECEIPT")
		expect(boundaryOf(() => validateOpdGateReceipt(gate, OPD_TARGET, "not-a-receipt-line"))).toBe("OPD_EXTERNAL_GATE_RECEIPT")
	})

	it("propagates a child failure to a non-success native stage (never a silent pass)", () => {
		const dir = mkdtempSync(join(tmpdir(), "opd01c5-gate-"))
		expect(boundaryOf(() => executeOpdExternalGate(OPD_TARGET, gate, dir, () => ({ status: 1, signal: null, spawnFailed: false, out: "OPD_C5_CORRESPONDENCE=PASS" })))).toBe("OPD_EXTERNAL_GATE_EXECUTION")
		expect(boundaryOf(() => executeOpdExternalGate(OPD_TARGET, gate, dir, () => ({ status: null, signal: "SIGTERM", spawnFailed: false, out: "" })))).toBe("OPD_EXTERNAL_GATE_EXECUTION")
		expect(boundaryOf(() => executeOpdExternalGate(OPD_TARGET, gate, dir, () => ({ status: null, signal: null, spawnFailed: true, out: "boom" })))).toBe("OPD_EXTERNAL_GATE_EXECUTION")
		expect(boundaryOf(() => executeOpdExternalGate(OPD_TARGET, gate, dir, () => ({ status: 0, signal: null, spawnFailed: false, out: "--- PASS" })))).toBe("OPD_EXTERNAL_GATE_RECEIPT")
	})

	it("selection: unscoped includes OPD, scoped excludes it", () => {
		expect(opdScopeSelection(null).run).toBe(true)
		expect(opdScopeSelection("vtk04.editor-auto-approval").run).toBe(false)
	})
})

describe("OPD C5 — real driver A02 rejection through a subprocess exit", () => {
	it("the real driver exits non-zero and records FAILURE on a tampered manifest (not a relabelled pass)", () => {
		const dir = mkdtempSync(join(tmpdir(), "opd01c5-tamper-"))
		const man = JSON.parse(readCanonical())
		man.subjects["model:c8"] = "deadbeef".repeat(8)
		const tamperedPath = join(dir, "tampered.manifest.json")
		writeFileSync(tamperedPath, JSON.stringify(man, null, 2), "utf8")
		const driver = join(OPD_C5_REPO_ROOT, OPD_TARGET.driver)
		const r = spawnSync(process.execPath, [driver], {
			cwd: OPD_C5_REPO_ROOT,
			encoding: "utf8",
			env: { ...process.env, OPD_MANIFEST_PATH: tamperedPath },
		})
		expect(r.status).not.toBe(0)
		expect(r.stdout).toContain("OPD_C5_CORRESPONDENCE=FAIL")
		expect(r.stdout).not.toContain("OPD_C5_CORRESPONDENCE=PASS")
	}, 180000)
})
