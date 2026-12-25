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
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { RECEIPT_SCHEMA, sha256File } from "../../../factory/scripts/sdk-artifact-freshness"
import { OPD_CORP_EXPECTED_ROW_IDS, OPD_EXPECTED_SEAM_WITNESS_IDS } from "../verification/opd01c5.identity-sets"
import {
	OPD_EXPECTED_WITNESSES,
	parseVitestWitnessReport,
	validateWitnessSet,
	WitnessReportSchemaError,
} from "../verification/opd01c5.witness.roster"
import { OPD_C5_REPO_ROOT, OPD_SUBJECT_PATHS, sha256Hex, validateOpdSourceManifest } from "../verification/opd01c5.source-admission"
import { OPD_C5C5_CONTROL_COUNT, OPD_C5C5_ROW_COUNT, OPD_TARGET } from "./kernels"

// ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01 — the
// SUCCESSOR correspondence markers the canonical driver emits and the native
// consumer requires (registry: OPD_TARGET.externalGates[0].markers). A receipt
// without them cannot compose a canonical result.
function successorMarkers(): string[] {
	return [
		"C5C5_RESULT=PASS",
		"C5C5_ROWS_RESULT=PASS",
		`C5C5_ROWS_EXPECTED=${OPD_C5C5_ROW_COUNT}`,
		`C5C5_ROWS_PASSED=${OPD_C5C5_ROW_COUNT}`,
		"C5C5_CONTROLS_RESULT=PASS",
		`C5C5_CONTROLS_EXPECTED=${OPD_C5C5_CONTROL_COUNT}`,
		`C5C5_CONTROLS_REJECTED=${OPD_C5C5_CONTROL_COUNT}`,
	]
}
import {
	GateFailure,
	assertOpdIdentityUnchanged,
	executeOpdExternalGate,
	opdAfvPreflight,
	opdIdentitySnapshot,
	opdRunAdmittedCorrespondence,
	opdScopeSelection,
	opdSourceAdmissionPreflight,
	opdSubjectIdentity,
	opdUnscopedEarlySourceAdmissionPreflight,
	qualifyOpdTarget,
	validateOpdGateReceipt,
} from "./vtk-qualify"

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

// Observe actual bytes independently of either the historical or the active manifest.
function currentControllerDigestPrefix(): string {
	return sha256Hex(readFileSync(join(OPD_C5_REPO_ROOT, OPD_SUBJECT_PATHS["production:SdkController"]!))).slice(0, 16)
}

// ACT-CLINEMM-OPD-01-C5-C2 — the canonical native A02 authority (digest + checked
// count) that a child correspondence receipt must equal to compose a canonical
// result. Computed from the SAME canonical manifest the native registry selects.
function canonicalA02(): { sha: string; checked: number } {
	const text = readCanonical()
	return { sha: sha256Hex(text), checked: validateOpdSourceManifest(text, OPD_C5_REPO_ROOT).checked }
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
			`A02_MANIFEST_SHA256=${canonicalA02().sha}`,
			`A02_CHECKED=${canonicalA02().checked}`,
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
			...successorMarkers(),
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

// ---------------------------------------------------------------------------
// ACT-CLINEMM-OPD-01-C5-C1 — NATIVE GATE RECEIPT AUTHORITY CONSERVATION.
// R-AFV and R-ROSTER discriminators at the REAL native consumer seams
// (opdAfvPreflight / validateOpdGateReceipt / executeOpdExternalGate).
// Synthetic receipt inputs on disposable local fixtures = SYNTHETIC_REAL through
// a REAL_PRODUCTION_SEAM; no production false-PASS claim is made here.
// ---------------------------------------------------------------------------

function thrownBoundary(fn: () => unknown): string {
	try {
		fn()
		return "NO_THROW"
	} catch (error) {
		return (error as GateFailure).boundary ?? "?"
	}
}

const OPD_AFV_SPEC_REAL: Record<string, string> = {
	"@cline/shared": "sdk/packages/shared/dist/index.js",
	"@cline/llms": "sdk/packages/llms/dist/index.js",
	"@cline/agents": "sdk/packages/agents/dist/index.js",
	"@cline/core": "sdk/packages/core/dist/index.js",
}

interface AfvOverrides {
	subjectHead?: string | null
	subjectTree?: string | null
	config?: string
	configDigest?: string | null
	requestedSpecifiers?: string[]
	artifacts?: unknown[]
	packages?: unknown[]
	outcome?: string
	ok?: boolean
}

function madeArtifacts(specs: readonly string[], digestOverride?: string): unknown[] {
	return specs.map((s) => {
		const real = resolve(OPD_C5_REPO_ROOT, OPD_AFV_SPEC_REAL[s]!)
		return {
			specifier: s,
			packageName: s,
			packageDir: "",
			resolvedPath: real,
			realPath: real,
			kind: "compiled-dist",
			fileSha256: digestOverride ?? sha256File(real),
		}
	})
}

function afvPayload(current: { head: string; tree: string }, o: AfvOverrides = {}): string {
	const configPath = o.config ?? resolve(OPD_C5_REPO_ROOT, OPD_TARGET.afvRoute)
	const configDigest = "configDigest" in o ? o.configDigest : sha256File(configPath)
	const specs = o.requestedSpecifiers ?? [...OPD_TARGET.afvSpecifiers]
	const artifacts = o.artifacts ?? madeArtifacts(OPD_TARGET.afvSpecifiers)
	const packages = o.packages ?? OPD_TARGET.afvSpecifiers.map((s) => ({ name: s, distDigest: "a".repeat(64) }))
	const outcome = o.outcome ?? "FRESH_AFTER_REBUILD"
	return JSON.stringify({
		outcome,
		ok: o.ok === undefined ? true : o.ok,
		correctiveAction: null,
		receipt: {
			schema: RECEIPT_SCHEMA,
			outcome,
			routeProfile: null,
			subjectHead: o.subjectHead === undefined ? current.head : o.subjectHead,
			subjectTree: o.subjectTree === undefined ? current.tree : o.subjectTree,
			config: configPath,
			configDigest,
			baseDir: resolve(OPD_C5_REPO_ROOT, "apps/vscode"),
			requestedSpecifiers: specs,
			artifacts,
			packages,
		},
	})
}


describe("OPD C5-C1 — R-AFV: subject/route/artifact authority through native admission", () => {
	const subject = opdSubjectIdentity()
	function attempt(payload: string, status = 0) {
		const dir = mkdtempSync(join(tmpdir(), "opd-c5c1-afv-"))
		return () => opdAfvPreflight(OPD_TARGET, dir, subject, () => ({ status, out: payload }))
	}

	it("positive: a valid current-subject, current-route, current-artifact receipt is admissible", () => {
		const r = attempt(afvPayload(subject))()
		expect(r.outcome).toBe("FRESH_AFTER_REBUILD")
		expect(r.subjectHead).toBe(subject.head)
		expect(r.subjectTree).toBe(subject.tree)
	})

	it("R-AFV RED: a structurally valid but WRONG-subject receipt is rejected at the native admission boundary", () => {
		const payload = afvPayload(subject, { subjectHead: "f".repeat(40), subjectTree: "e".repeat(40) })
		expect(thrownBoundary(attempt(payload))).toBe("OPD_AFV_ADMISSION")
	})

	it("R-AFV: missing/null/malformed subject identities are rejected", () => {
		expect(thrownBoundary(attempt(afvPayload(subject, { subjectHead: null, subjectTree: null })))).toBe("OPD_AFV_ADMISSION")
		expect(thrownBoundary(attempt(afvPayload(subject, { subjectTree: "0".repeat(40) })))).toBe("OPD_AFV_ADMISSION")
		expect(thrownBoundary(attempt(afvPayload(subject, { subjectHead: "not-a-sha" })))).toBe("OPD_AFV_ADMISSION")
	})

	it("R-AFV: non-qualifying outcome / nonzero exit are rejected", () => {
		expect(thrownBoundary(attempt(afvPayload(subject, { outcome: "STALE_OR_UNBOUND", ok: false }), 1))).toBe("OPD_AFV_ADMISSION")
		expect(thrownBoundary(attempt(afvPayload(subject), 1))).toBe("OPD_AFV_ADMISSION")
	})

	it("R-AFV: wrong route config, wrong specifiers or incomplete artifact identities are rejected", () => {
		expect(thrownBoundary(attempt(afvPayload(subject, { config: resolve(OPD_C5_REPO_ROOT, "apps/vscode/vitest.config.ts") })))).toBe("OPD_AFV_ADMISSION")
		expect(thrownBoundary(attempt(afvPayload(subject, { configDigest: "0".repeat(64) })))).toBe("OPD_AFV_ADMISSION")
		expect(thrownBoundary(attempt(afvPayload(subject, { requestedSpecifiers: ["@cline/shared"] })))).toBe("OPD_AFV_ADMISSION")
		expect(thrownBoundary(attempt(afvPayload(subject, { artifacts: madeArtifacts([OPD_TARGET.afvSpecifiers[0]!]) })))).toBe("OPD_AFV_ADMISSION")
		expect(thrownBoundary(attempt(afvPayload(subject, { artifacts: madeArtifacts(OPD_TARGET.afvSpecifiers, "0".repeat(64)) })))).toBe("OPD_AFV_ADMISSION")
		expect(thrownBoundary(attempt(afvPayload(subject, { packages: [] })))).toBe("OPD_AFV_ADMISSION")
	})
})


describe("OPD C5-C1 — R-ROSTER: exact CORP/SEAM identity conservation at the native consumer", () => {
	const gate = OPD_TARGET.externalGates[0]!

	function receipt(o: { corp?: string | null; seam?: string | null } = {}): string {
		const corp = o.corp === undefined ? OPD_CORP_EXPECTED_ROW_IDS.join(",") : o.corp
		const seam = o.seam === undefined ? OPD_EXPECTED_SEAM_WITNESS_IDS.join(",") : o.seam
		const lines = [
			"OPD_C5_CORRESPONDENCE=PASS",
			`A02_MANIFEST_SHA256=${canonicalA02().sha}`,
			`A02_CHECKED=${canonicalA02().checked}`,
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
			...(seam === null ? [] : [`SEAM_WITNESS_IDS=${seam}`]),
			...(corp === null ? [] : [`CORP_ROW_IDS=${corp}`]),
			...successorMarkers(),
			`GATE=${gate.gate}`,
		]
		return lines.join("\n") + "\n"
	}

	it("positive: the exact CORP 27 + SEAM 33 sets are accepted (order-insensitive set contract)", () => {
		expect(validateOpdGateReceipt(gate, OPD_TARGET, receipt())).toMatch(/^[0-9a-f]{64}$/)
		expect(
			validateOpdGateReceipt(
				gate,
				OPD_TARGET,
				receipt({
					corp: [...OPD_CORP_EXPECTED_ROW_IDS].reverse().join(","),
					seam: [...OPD_EXPECTED_SEAM_WITNESS_IDS].reverse().join(","),
				}),
			),
		).toMatch(/^[0-9a-f]{64}$/)
	})

	it("R-ROSTER RED: a same-count CORP substitution is rejected", () => {
		const corp = [...OPD_CORP_EXPECTED_ROW_IDS]
		corp[0] = "ZZZ"
		expect(thrownBoundary(() => validateOpdGateReceipt(gate, OPD_TARGET, receipt({ corp: corp.join(",") })))).toBe(
			"OPD_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("R-ROSTER RED: a same-count SEAM substitution is rejected", () => {
		const seam = [...OPD_EXPECTED_SEAM_WITNESS_IDS]
		seam[0] = "ZZZ"
		expect(thrownBoundary(() => validateOpdGateReceipt(gate, OPD_TARGET, receipt({ seam: seam.join(",") })))).toBe(
			"OPD_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("R-ROSTER RED: a same-count duplicate replacing a different expected id is rejected", () => {
		const corp = [...OPD_CORP_EXPECTED_ROW_IDS]
		corp[corp.length - 1] = corp[0]!
		expect(thrownBoundary(() => validateOpdGateReceipt(gate, OPD_TARGET, receipt({ corp: corp.join(",") })))).toBe(
			"OPD_EXTERNAL_GATE_RECEIPT",
		)
		const seam = [...OPD_EXPECTED_SEAM_WITNESS_IDS]
		seam[seam.length - 1] = seam[0]!
		expect(thrownBoundary(() => validateOpdGateReceipt(gate, OPD_TARGET, receipt({ seam: seam.join(",") })))).toBe(
			"OPD_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("R-ROSTER: missing/absent/malformed id lists are rejected", () => {
		expect(
			thrownBoundary(() =>
				validateOpdGateReceipt(gate, OPD_TARGET, receipt({ corp: OPD_CORP_EXPECTED_ROW_IDS.slice(0, -1).join(",") })),
			),
		).toBe("OPD_EXTERNAL_GATE_RECEIPT")
		expect(thrownBoundary(() => validateOpdGateReceipt(gate, OPD_TARGET, receipt({ seam: null })))).toBe(
			"OPD_EXTERNAL_GATE_RECEIPT",
		)
		expect(
			thrownBoundary(() =>
				validateOpdGateReceipt(gate, OPD_TARGET, receipt({ corp: `${OPD_CORP_EXPECTED_ROW_IDS.join(",")},` })),
			),
		).toBe("OPD_EXTERNAL_GATE_RECEIPT")
	})

	it("R-ROSTER: native stage cannot qualify from an invalid receipt even if the child reports exit 0", () => {
		const dir = mkdtempSync(join(tmpdir(), "opd-c5c1-exit0-"))
		const badCorp = [...OPD_CORP_EXPECTED_ROW_IDS]
		badCorp[0] = "ZZZ"
		writeFileSync(join(dir, gate.receiptName), receipt({ corp: badCorp.join(",") }), "utf8")
		expect(
			thrownBoundary(() =>
				executeOpdExternalGate(OPD_TARGET, gate, dir, () => ({
					status: 0,
					signal: null,
					spawnFailed: false,
					out: "OPD_C5_CORRESPONDENCE=PASS",
				})),
			),
		).toBe("OPD_EXTERNAL_GATE_RECEIPT")
	})
})


function validCorrespondenceReceipt(): string {
	const gate = OPD_TARGET.externalGates[0]!
	return (
		[
			"OPD_C5_CORRESPONDENCE=PASS",
			`A02_MANIFEST_SHA256=${canonicalA02().sha}`,
			`A02_CHECKED=${canonicalA02().checked}`,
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
			`SEAM_WITNESS_IDS=${OPD_EXPECTED_SEAM_WITNESS_IDS.join(",")}`,
			`CORP_ROW_IDS=${OPD_CORP_EXPECTED_ROW_IDS.join(",")}`,
			...successorMarkers(),
			`GATE=${gate.gate}`,
		].join("\n") + "\n"
	)
}

describe("OPD C5-C1 — pre-import admission: no correspondence launch on invalid AFV", () => {
	const subject = opdSubjectIdentity()
	const gate = OPD_TARGET.externalGates[0]!

	it("a wrong-subject AFV receipt prevents ANY correspondence child from launching", () => {
		const dir = mkdtempSync(join(tmpdir(), "opd-c5c1-nolaunch-"))
		let launched = 0
		const afvRunner = () => ({ status: 0, out: afvPayload(subject, { subjectHead: "f".repeat(40), subjectTree: "e".repeat(40) }) })
		const gateRunner = () => {
			launched += 1
			return { status: 0, signal: null, spawnFailed: false, out: "OPD_C5_CORRESPONDENCE=PASS" }
		}
		expect(thrownBoundary(() => opdRunAdmittedCorrespondence(OPD_TARGET, dir, subject, afvRunner, gateRunner))).toBe("OPD_AFV_ADMISSION")
		expect(launched).toBe(0)
	})

	it("a valid current AFV receipt launches the correspondence gate exactly once (positive)", () => {
		const dir = mkdtempSync(join(tmpdir(), "opd-c5c1-launch-"))
		let launched = 0
		const afvRunner = () => ({ status: 0, out: afvPayload(subject) })
		const gateRunner = (_g: unknown, outDir: string) => {
			launched += 1
			writeFileSync(join(outDir, gate.receiptName), validCorrespondenceReceipt(), "utf8")
			return { status: 0, signal: null, spawnFailed: false, out: "OPD_C5_CORRESPONDENCE=PASS" }
		}
		const r = opdRunAdmittedCorrespondence(OPD_TARGET, dir, subject, afvRunner, gateRunner)
		expect(launched).toBe(1)
		expect(r.statuses[0]!.status).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-OPD-01-C5-C2 — CANONICAL SUBJECT-AUTHORITY EQUALITY.
// The native consumer must compose a canonical result ONLY when the child
// admitted the SAME canonical manifest the native stage admitted: exact digest
// and exact checked subject count. A different (even otherwise valid) manifest
// cannot compose, and an inherited override cannot make the child diverge.
// ---------------------------------------------------------------------------
describe("OPD C5-C2 — child A02 manifest/digest must equal the native canonical subject", () => {
	const gate = OPD_TARGET.externalGates[0]!

	function withA02(overrides: { sha?: string | null; checked?: string | null }): string {
		const canonical = canonicalA02()
		const lines = validCorrespondenceReceipt().split("\n")
		const sha = overrides.sha === undefined ? canonical.sha : overrides.sha
		const checked = overrides.checked === undefined ? String(canonical.checked) : overrides.checked
		const kept = lines.filter((l) => !l.startsWith("A02_MANIFEST_SHA256=") && !l.startsWith("A02_CHECKED="))
		const insertAt = kept.findIndex((l) => l.startsWith("A02_MISMATCHES="))
		const extra: string[] = []
		if (sha !== null) extra.push(`A02_MANIFEST_SHA256=${sha}`)
		if (checked !== null) extra.push(`A02_CHECKED=${checked}`)
		kept.splice(insertAt < 0 ? 0 : insertAt, 0, ...extra)
		return kept.join("\n")
	}

	it("positive: canonical digest + checked count is accepted", () => {
		expect(validateOpdGateReceipt(gate, OPD_TARGET, withA02({}))).toMatch(/^[0-9a-f]{64}$/)
	})

	it("RED: a child receipt with a DIFFERENT manifest digest is rejected (even with an exact roster)", () => {
		const otherDigest = "a".repeat(64)
		expect(thrownBoundary(() => validateOpdGateReceipt(gate, OPD_TARGET, withA02({ sha: otherDigest })))).toBe(
			"OPD_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("RED: an OTHERWISE VALID alternate manifest digest cannot compose the canonical result", () => {
		// Build a genuinely different but valid manifest (same subjects, a harmless
		// `_note` change) and prove its real digest is refused: a divergent manifest
		// cannot be composed even though it would pass A02 on its own.
		const dir = mkdtempSync(join(tmpdir(), "opd-c5c2-altmanifest-"))
		const alt = JSON.parse(readCanonical())
		alt._note = "alternate-but-valid manifest for the negative control"
		const altPath = join(dir, "alt.manifest.json")
		const altText = JSON.stringify(alt, null, 2)
		writeFileSync(altPath, altText, "utf8")
		expect(validateOpdSourceManifest(altText, OPD_C5_REPO_ROOT).ok).toBe(true)
		const altDigest = sha256Hex(altText)
		expect(altDigest).not.toBe(canonicalA02().sha)
		expect(thrownBoundary(() => validateOpdGateReceipt(gate, OPD_TARGET, withA02({ sha: altDigest })))).toBe(
			"OPD_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("RED: a child receipt with a DIFFERENT checked subject count is rejected", () => {
		expect(
			thrownBoundary(() => validateOpdGateReceipt(gate, OPD_TARGET, withA02({ checked: String(canonicalA02().checked - 1) }))),
		).toBe("OPD_EXTERNAL_GATE_RECEIPT")
	})

	it("RED: an ABSENT A02 digest or checked count is rejected (never treated as zero/fine)", () => {
		expect(thrownBoundary(() => validateOpdGateReceipt(gate, OPD_TARGET, withA02({ sha: null })))).toBe("OPD_EXTERNAL_GATE_RECEIPT")
		expect(thrownBoundary(() => validateOpdGateReceipt(gate, OPD_TARGET, withA02({ checked: null })))).toBe(
			"OPD_EXTERNAL_GATE_RECEIPT",
		)
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-OPD-01-C5-C3 — HAA-04-03-C7 SUBJECT-DRIFT RECOVERY + FAIL-FAST.
// E1–E6 controls drive the REAL orchestration (qualifyOpdTarget /
// opdUnscopedEarlySourceAdmissionPreflight) and the REAL validator
// (validateOpdSourceManifest). SYNTHETIC_REAL through the REAL_PRODUCTION_SEAM;
// no LIVE claim. The seam is observation/negative-control ONLY and cannot admit.
// ---------------------------------------------------------------------------
function readC5c2Manifest(): string {
	return readFileSync(
		join(OPD_C5_REPO_ROOT, "tools/formal-verification/verification/opd01c5c2.correspondence.manifest.json"),
		"utf8",
	)
}

describe("OPD C5-C3 — E1 incident manifest mismatch reproduces at the OPD route boundary", () => {
	it("the incident key/expected/actual reproduces, and the route rejects it at OPD_A02_SOURCE_ADMISSION", () => {
		// The preserved C5-C2 manifest still identifies the incident key.
		const c2 = validateOpdSourceManifest(readC5c2Manifest(), OPD_C5_REPO_ROOT)
		expect(c2.ok).toBe(false)
		expect(c2.mismatched).toContain("production:agent-runtime")
		// A focused incident manifest (canonical successor + the pre-HAA-04-C7
		// expectation for production:agent-runtime) reproduces exactly one mismatch.
		const incident = JSON.parse(readCanonical())
		incident.subjects["production:agent-runtime"] = "a489785e69b22515f19d75510ae5aa01e13abdf602bfa1a8ee7b4e8361905942"
		const incidentText = JSON.stringify(incident, null, 2)
		const v = validateOpdSourceManifest(incidentText, OPD_C5_REPO_ROOT)
		expect(v.mismatched).toEqual(["production:agent-runtime"])
		expect(v.reasons.join("; ")).toContain(
			"subject 'production:agent-runtime' hash mismatch: expected a489785e69b22515… actual c503bbd95643a384…",
		)
		const dir = mkdtempSync(join(tmpdir(), "opd-c5c3-e1-"))
		let boundary = "NO_THROW"
		let detail = ""
		try {
			qualifyOpdTarget(dir, undefined, undefined, { manifestText: incidentText })
		} catch (error) {
			boundary = (error as GateFailure).boundary ?? "?"
			detail = (error as GateFailure).detail ?? String(error)
		}
		expect(boundary).toBe("OPD_A02_SOURCE_ADMISSION")
		expect(detail).toContain("production:agent-runtime")
		expect(detail).toContain("a489785e69b22515")
		expect(detail).toContain("c503bbd95643a384")
	})
})

describe("OPD C5-C3 — E2 fail-fast: bad selected manifest rejected before any costly layer", () => {
	function staleText(): string {
		const m = JSON.parse(readCanonical())
		m.subjects["model:c8"] = "deadbeef".repeat(8)
		return JSON.stringify(m, null, 2)
	}
	const cases: Array<{ label: string; manifestText: string | null }> = [
		{ label: "stale", manifestText: staleText() },
		{ label: "malformed", manifestText: "{ not-json" },
		{ label: "missing", manifestText: null },
	]
	for (const c of cases) {
		it(`scoped OPD route: ${c.label} manifest => OPD_A02_SOURCE_ADMISSION, zero costly calls`, () => {
			const dir = mkdtempSync(join(tmpdir(), "opd-c5c3-e2-"))
			let costly = 0
			let boundary = "NO_THROW"
			try {
				qualifyOpdTarget(dir, undefined, undefined, {
					manifestText: c.manifestText,
					onCostlyCall: () => {
						costly += 1
						throw new GateFailure("TEST_SEAM_ABORT", "costly layer reached")
					},
				})
			} catch (error) {
				boundary = (error as GateFailure).boundary ?? "?"
			}
			expect(boundary).toBe("OPD_A02_SOURCE_ADMISSION")
			expect(costly).toBe(0)
		})
		it(`unscoped orchestration: ${c.label} manifest => fails fast before costly work`, () => {
			let boundary = "NO_THROW"
			try {
				opdUnscopedEarlySourceAdmissionPreflight(null, { manifestText: c.manifestText })
			} catch (error) {
				boundary = (error as GateFailure).boundary ?? "?"
			}
			expect(boundary).toBe("OPD_A02_SOURCE_ADMISSION")
		})
	}
})

describe("OPD C5-C3 — E3 valid canonical manifest admits; work proceeds; later identity mismatch blocks PASS", () => {
	it("the canonical successor manifest admits all 56 required subjects", () => {
		const r = opdSourceAdmissionPreflight(OPD_TARGET)
		expect(r.checked).toBe(56)
		expect(r.manifestSha256).toBe(sha256Hex(readCanonical()))
		expect(opdUnscopedEarlySourceAdmissionPreflight(null).run).toBe(true)
	})

	it("with a valid manifest the orchestration proceeds to the first costly layer (model verify)", () => {
		const dir = mkdtempSync(join(tmpdir(), "opd-c5c3-e3-"))
		const seen: string[] = []
		let boundary = "NO_THROW"
		try {
			qualifyOpdTarget(dir, undefined, undefined, {
				manifestText: readCanonical(),
				onCostlyCall: (layer) => {
					seen.push(layer)
					throw new GateFailure("TEST_SEAM_ABORT", layer)
				},
			})
		} catch (error) {
			boundary = (error as GateFailure).boundary ?? "?"
		}
		expect(boundary).toBe("TEST_SEAM_ABORT")
		expect(seen[0]).toBe("model:c3c3")
	})

	it("a later source-identity mismatch still prevents terminal PASS (OPD_IDENTITY_DRIFT)", () => {
		const before = opdIdentitySnapshot(OPD_TARGET)
		const firstKey = Object.keys(before)[0]!
		const after = { ...before, [firstKey]: "0".repeat(64) }
		expect(thrownBoundary(() => assertOpdIdentityUnchanged(before, after, "e3"))).toBe("OPD_IDENTITY_DRIFT")
	})
})

describe("OPD C5-C3 — E4 excluded OPD scope never runs OPD admission or claims OPD", () => {
	it("a scoped kernel selection that excludes OPD does not run admission even with a bad manifest", () => {
		const sel = opdUnscopedEarlySourceAdmissionPreflight("vtk04.editor-auto-approval", { manifestText: "{ bad" })
		expect(sel.run).toBe(false)
		expect(opdScopeSelection("vtk04.editor-auto-approval").run).toBe(false)
		expect(opdScopeSelection(null).run).toBe(true)
	})
})

describe("OPD C5-C4 — E5 canonical successor wiring (native/child select the same manifest)", () => {
	it("the native registry selects the C5-C5 successor manifest; it admits 56 subjects", () => {
		expect(OPD_TARGET.manifest).toBe(
			"tools/formal-verification/verification/opd01c5c4.correspondence.manifest.json".replace(
				"opd01c5c4",
				"opd01c5c5",
			),
		)
		const v = validateOpdSourceManifest(readCanonical(), OPD_C5_REPO_ROOT)
		expect(v.ok).toBe(true)
		expect(v.checked).toBe(56)
	})
})

describe("OPD C5-C4 — E6 successor conserves the OPD obligations (changed-digest ledger)", () => {
	it("only the three intended subject digests changed vs C5-C3; model/oracle/mutant/roster bytes conserved", () => {
		const c3 = JSON.parse(readC5c3Manifest())
		const c4 = JSON.parse(readC5c4Manifest())
		expect(Object.keys(c4.subjects).sort()).toEqual(Object.keys(c3.subjects).sort())
		expect(Object.keys(c4.subjects).length).toBe(40)
		const changed = Object.keys(c3.subjects)
			.filter((k) => c3.subjects[k] !== c4.subjects[k])
			.sort()
		expect(changed).toEqual(["driver:c5", "gate:kernels", "production:SdkController"])
		for (const k of ["model:c3c3", "model:c8", "oracle:c3c3", "roster:c5", "admission:c5", "identity-sets:c5"]) {
			expect(c4.subjects[k]).toBe(c3.subjects[k])
		}
	})

	it("the preserved C5-C3 manifest remains byte-exact and still rejects the current SdkController bytes", () => {
		const c3Text = readC5c3Manifest()
		expect(sha256Hex(c3Text)).toBe("5fa71063ef181d92c30e29423491aeddb381c591bc2c9990d79c65022bd0af1c")
		const v = validateOpdSourceManifest(c3Text, OPD_C5_REPO_ROOT)
		expect(v.ok).toBe(false)
		// The preserved C5-C3 manifest must still refuse the current
		// SdkController, regardless of later legitimate source changes.
		expect(v.mismatched).toContain("production:SdkController")
		expect(v.reasons.join("; ")).toContain(
			`subject 'production:SdkController' hash mismatch: expected efff5b66f14deb30… actual ${currentControllerDigestPrefix()}…`,
		)
	})
})

function readC5c3Manifest(): string {
	return readFileSync(
		join(OPD_C5_REPO_ROOT, "tools/formal-verification/verification/opd01c5c3.correspondence.manifest.json"),
		"utf8",
	)
}

// ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01 — the
// PRESERVED C5-C4 predecessor manifest (byte-exact; the canonical manifest is now
// the C5-C5 successor).
function readC5c4Manifest(): string {
	return readFileSync(
		join(OPD_C5_REPO_ROOT, "tools/formal-verification/verification/opd01c5c4.correspondence.manifest.json"),
		"utf8",
	)
}

// Preserve the original C5-C5 changed-digest ledger on the sealed predecessor,
// and verify this deliberate current-source admission renewal separately.
function readArchivedC5c5Manifest(): string {
	return readFileSync(
		join(OPD_C5_REPO_ROOT, ".factory/evidence/ACT-CLINEMM-OPD-01-A02-DOGFOOD-SOURCE-DRIFT-RECOVERY-01/predecessor-opd01c5c5.correspondence.manifest.json"),
		"utf8",
	)
}

describe("OPD C5-C5 — successor qualification of the genuine changed source (changed-digest ledger)", () => {
	it("binds 56 subjects: 4 changed digests + 16 added successor bindings; no subject removed", () => {
		const c4 = JSON.parse(readC5c4Manifest()).subjects as Record<string, string>
		const archived = readArchivedC5c5Manifest()
		expect(sha256Hex(archived)).toBe("bc8b52c424c008b3b011854dc8b573845b9e0a61a708066eaa098d478967816f")
		const c5 = JSON.parse(archived).subjects as Record<string, string>
		expect(Object.keys(c5).length).toBe(56)
		// No predecessor subject key is dropped.
		expect(Object.keys(c4).filter((k) => !(k in c5))).toEqual([])
		const changed = Object.keys(c4).filter((k) => c5[k] !== c4[k]).sort()
		expect(changed).toEqual([
			"admission:c5",
			"driver:c5",
			"gate:kernels",
			"production:sdk-session-event-coordinator",
		])
		const added = Object.keys(c5)
			.filter((k) => !(k in c4))
			.sort()
		expect(added).toEqual([
			"driver:c5c5",
			"model:c5c5",
			"mutant:c5c5_m1",
			"mutant:c5c5_m10",
			"mutant:c5c5_m11",
			"mutant:c5c5_m12",
			"mutant:c5c5_m2",
			"mutant:c5c5_m3",
			"mutant:c5c5_m4",
			"mutant:c5c5_m5",
			"mutant:c5c5_m6",
			"mutant:c5c5_m7",
			"mutant:c5c5_m8",
			"mutant:c5c5_m9",
			"oracle:c5c5",
			"production:terminal-occurrence-attribution",
		])
	})

	it("dogfood source-admission renewal changes exactly the two authorized digests, preserving the original 56-subject roster", () => {
		const prior = readArchivedC5c5Manifest()
		const active = readCanonical()
		const before = JSON.parse(prior).subjects as Record<string, string>
		const after = JSON.parse(active).subjects as Record<string, string>
		expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort())
		const changed = Object.keys(before).filter((key) => before[key] !== after[key]).sort()
		expect(changed).toEqual(["gate:vtk-qualify", "production:SdkController"])
		const oldVerdict = validateOpdSourceManifest(prior, OPD_C5_REPO_ROOT)
		const newVerdict = validateOpdSourceManifest(active, OPD_C5_REPO_ROOT)
		expect(oldVerdict.ok).toBe(false)
		expect(oldVerdict.checked).toBe(56)
		expect([...oldVerdict.mismatched].sort()).toEqual(changed)
		expect(newVerdict.ok).toBe(true)
		expect(newVerdict.checked).toBe(56)
		expect(newVerdict.reasons).toEqual([])
	})

	it("the frozen predecessor models/digests are conserved byte-exact and the C5-C4 manifest still admits only its own subject", () => {
		const c4 = JSON.parse(readC5c4Manifest()).subjects as Record<string, string>
		const c5 = JSON.parse(readCanonical()).subjects as Record<string, string>
		for (const k of ["model:c3c3", "model:c8", "oracle:c3c3", "roster:c5", "identity-sets:c5"]) {
			expect(c5[k]).toBe(c4[k])
		}
		const frozen = validateOpdSourceManifest(readC5c4Manifest(), OPD_C5_REPO_ROOT)
		expect(frozen.ok).toBe(false)
		expect(frozen.mismatched).toContain("production:sdk-session-event-coordinator")
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-OPD-01-C5-C4 — AA-05-09 SUBJECT-DRIFT RECOVERY + FAIL-CLOSED.
// F1–F2 drive the REAL orchestration (`qualifyOpdTarget` /
// `opdUnscopedEarlySourceAdmissionPreflight`) and the REAL validator
// (`validateOpdSourceManifest`). SYNTHETIC_REAL through the REAL_PRODUCTION_SEAM;
// no LIVE claim. The seam is observation/negative-control ONLY and cannot admit.
// ---------------------------------------------------------------------------
describe("OPD C5-C4 — F1 incident manifest mismatch reproduces at the OPD route boundary", () => {
	it("the SdkController incident key/expected/actual reproduces, and the route rejects it at OPD_A02_SOURCE_ADMISSION", () => {
		// A focused incident manifest (canonical successor + the pre-AA-05-09
		// expectation for production:SdkController) reproduces exactly one mismatch.
		const incident = JSON.parse(readCanonical())
		incident.subjects["production:SdkController"] = "efff5b66f14deb302f4535f4a20d80e0df381aa113130ecaa9e7624a7b9c2d81"
		const incidentText = JSON.stringify(incident, null, 2)
		const v = validateOpdSourceManifest(incidentText, OPD_C5_REPO_ROOT)
		expect(v.mismatched).toEqual(["production:SdkController"])
		expect(v.reasons.join("; ")).toContain(
			`subject 'production:SdkController' hash mismatch: expected efff5b66f14deb30… actual ${currentControllerDigestPrefix()}…`,
		)
		const dir = mkdtempSync(join(tmpdir(), "opd-c5c4-f1-"))
		let boundary = "NO_THROW"
		let detail = ""
		try {
			qualifyOpdTarget(dir, undefined, undefined, { manifestText: incidentText })
		} catch (error) {
			boundary = (error as GateFailure).boundary ?? "?"
			detail = (error as GateFailure).detail ?? String(error)
		}
		expect(boundary).toBe("OPD_A02_SOURCE_ADMISSION")
		expect(detail).toContain("production:SdkController")
		expect(detail).toContain("efff5b66f14deb30")
		expect(detail).toContain(currentControllerDigestPrefix())
	})
})

describe("OPD C5-C4 — F2 fail-closed: stale/rejected/mismatched subjects halt before any costly layer", () => {
	function staleText(): string {
		const m = JSON.parse(readCanonical())
		m.subjects["production:SdkController"] = "deadbeef".repeat(8)
		return JSON.stringify(m, null, 2)
	}
	const cases: Array<{ label: string; manifestText: string | null }> = [
		{ label: "stale SdkController subject", manifestText: staleText() },
		{ label: "malformed", manifestText: "{ not-json" },
		{ label: "missing", manifestText: null },
	]
	for (const c of cases) {
		it(`scoped OPD route: ${c.label} => OPD_A02_SOURCE_ADMISSION, zero costly calls`, () => {
			const dir = mkdtempSync(join(tmpdir(), "opd-c5c4-f2-"))
			let costly = 0
			let boundary = "NO_THROW"
			try {
				qualifyOpdTarget(dir, undefined, undefined, {
					manifestText: c.manifestText,
					onCostlyCall: () => {
						costly += 1
						throw new GateFailure("TEST_SEAM_ABORT", "costly layer reached")
					},
				})
			} catch (error) {
				boundary = (error as GateFailure).boundary ?? "?"
			}
			expect(boundary).toBe("OPD_A02_SOURCE_ADMISSION")
			expect(costly).toBe(0)
		})
		it(`unscoped orchestration: ${c.label} => fails fast before costly work`, () => {
			let boundary = "NO_THROW"
			try {
				opdUnscopedEarlySourceAdmissionPreflight(null, { manifestText: c.manifestText })
			} catch (error) {
				boundary = (error as GateFailure).boundary ?? "?"
			}
			expect(boundary).toBe("OPD_A02_SOURCE_ADMISSION")
		})
	}

	it("admission never yields a false PASS: the canonical successor admits; a bad subject is refused", () => {
		expect(opdSourceAdmissionPreflight(OPD_TARGET).checked).toBe(56)
		expect(opdUnscopedEarlySourceAdmissionPreflight(null).run).toBe(true)
		const bad = JSON.parse(readCanonical())
		bad.subjects["production:SdkController"] = "0".repeat(64)
		expect(validateOpdSourceManifest(JSON.stringify(bad), OPD_C5_REPO_ROOT).ok).toBe(false)
		expect(opdUnscopedEarlySourceAdmissionPreflight("vtk04.editor-auto-approval", { manifestText: "{ bad" }).run).toBe(false)
	})
})

