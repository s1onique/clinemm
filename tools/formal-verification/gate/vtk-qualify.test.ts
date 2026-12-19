/**
 * ACT-CLINEMM-VTK-03-C2 — PERMANENT GATE REGRESSION SUITE (C209).
 *
 * Every test below exercises the ACTUAL shared validator the qualification gate
 * uses. There is NO test-only copy of an acceptance condition: the RED witnesses
 * reproduced during C2 are submitted to the same functions the ordinary run and
 * the adversarial campaign call.
 *
 *   RED01  the numeric-domain challenge threw SEMANTIC_DOMAIN in BOTH branches,
 *          so a failed driver and a driver that admitted every invalid fixture
 *          were indistinguishable from a genuine rejection.
 *   RED02  the sorted-token multiset accepted `a: boolean; b: number` as
 *          `a: number; b: boolean`.
 *   RED03  the same multiset dropped `?`, so `a?: boolean` matched `a: boolean`.
 *   RED04  the closure SKIPPED a production declaration the overlay omitted.
 *   RED05  the differential compared the two streams only to EACH OTHER, so a
 *          substitution applied to both was invisible.
 *   RED06  campaign settlement did not require the expected population.
 *
 * Run with: bun test tools/formal-verification/gate/vtk-qualify.test.ts
 */
import { buildCaseIndex } from "../verification/vtk_toca.committed-handoff.case-index"
import { describe, expect, it } from "bun:test"
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import {
	GateFailure,
	admitExecutableEvidence,
	assertCampaignSettled,
	assertCompositionEvidenceComplete,
	assertDomainGuardDiscriminating,
	assertExactCasePopulation,
	checkContractIntegrity,
	checkDeclarationClosure,
	checkRidModelIdentity,
	checkProductionAuthority,
	checkSourceBinding,
	classifyDomainGuard,
	compositionScopeSelection,
	syntheticExecutableEvidenceReport,
	assertRidSelectorConsistency,
	executeRidExternalGate,
	parseRidReceiptStrict,
	ridScopeSelection,
	syntheticRidGateReceipt,
	validateRidCorrespondenceRoster,
	validateRidGateReceipt,
	executeTocaExternalGate,
	executeTocaHandoffExternalGate,
	tocaScopeSelection,
	validateTocaGateReceipt,
	validateTocaHandoffGateReceipt,
	executeVtk08ExternalGate,
	validateVtk08GateReceipt,
	vtk08IdentitySnapshot,
	assertVtk08IdentityUnchanged,
	vtk09VerifyProductionDetail,
	vtk08RequiredCaseRoster,
	vtk08ValidateSubjectIdentity,
	vtk08WitnessRosterDigest,
	aa01SyntheticReceipt,
	aa01VerifyCorrespondenceScopeRecord,
	runAa01AdversarialControls,
	validateAa01GateReceipt,
	diagnoseAa01RequiredCoverage,
	assertAa01RequiredCoverage,
	checkAa01RequiredLayers,
	diagnoseAa01StructuralCoverage,
	assertAa01StructuralCoverage,
	validateAa01NonMutantRecords,
	deriveAa01ExecutedCoverage,
	assertAa01ExecutedCoverage,
	type CampaignEntry,
	type CompositionScopeSelection,
	type ModelHandle,
	type RidGateRunner,
	type TocaGateRunner,
} from "./vtk-qualify"
import { AA01_SCOPE_IDS, AA01_SCOPE_REGISTRY } from "../verification/aa01c3c4.roster"
import { AA01_SCOPE_ADAPTERS } from "../verification/aa01c3c4c1c2c7c3c2c1.scope-adapters"
import {
	budgetCaseKeys,
	classifierCaseKeys,
	compositionCaseKeys,
	decisionCaseKeys,
	editorAutoApprovalCaseKeys,
} from "./caseKeys"
import {
	DOMAIN_EXPECTED_REJECTIONS,
	EXECUTABLE_EVIDENCE,
	OVERLAYS,
	PRODUCTION_AUTHORITY,
	TOCA_COMMITTED_HANDOFF_TARGET,
	TOCA_HANDOFF_BRIDGE,
	TOCA_HANDOFF_BRIDGE_CONFIG,
	TOCA_HANDOFF_CORRESPONDENCE_ROW_IDS,
	TOCA_HANDOFF_CORRESPONDENCE_ROWS,
	TOCA_HANDOFF_MODEL,
	TOCA_HANDOFF_MODEL_SHA,
	VTK_08_COMPLETION_ADMISSION_TARGET,
	VTK_09_PUBLICATION_FENCING_TARGET,
	VTK09_PRODUCTION_MUTANT_SPECS,
	TOCA_HANDOFF_TYPECHECK_PROJECT,
	VTK_RID_TARGET,
	VTK_AA_01_TARGET,
	VTK_TOCA_BRIDGE_FILES,
	VTK_TOCA_TARGET,
	type OverlaySpec,
} from "./kernels"
import {
	BRIDGES as CORRESPONDENCE_BRIDGES,
	EXPECTED_FILES as CORRESPONDENCE_EXPECTED_FILES,
	EXPECTED_TESTS as CORRESPONDENCE_EXPECTED_TESTS,
	SCENARIO_IDS as CORRESPONDENCE_SCENARIO_IDS,
	TOTAL_STEPS as CORRESPONDENCE_STEP_COUNT,
} from "../verification/vtk_toca.correspondence.roster"
import {
	admitVitestRun,
	colorDisabledVitestEnvironment,
	normalizeVitestOutput,
} from "../verification/vtk_toca.correspondence.vitest"
import {
	classifyProductionBaseline,
	classifyProductionRun,
} from "../verification/vtk09c1.production-mutants"
import { AA01C3C4C1_PRODUCTION_DISPOSITIONS } from "../verification/aa01c3c4c1.required-coverage"
import { AA01C3C4_PRODUCTION_VARIANTS } from "../verification/aa01c3c4.production-mutants.roster"
import {
	AA01C3C4C1_NON_MUTANT_PROTECTIONS,
	AA01C3C4C1_RP08_EVENT_ENV,
	AA01C3C4C1_RP14_EFFECT_ENV,
	AA01C3C4C1_RP03_BARRIER_ENV,
} from "../verification/aa01c3c4c1.non-mutant-protections"
import {
	AA01C3C4C1_REQUIRED_PROOF_FAMILIES,
	AA01C3C4C1_REQUIRED_PROTECTIONS,
} from "../verification/aa01c3c4c1.required-coverage"
import {
	classifyKill,
	designatedMatches,
	parseVitestReport,
	suiteFileResolvesUnder,
	suiteGreen,
	validateReportSchema,
} from "../verification/aa01c3c4.production-mutants.report"

const GATE_DIR = dirname(new URL(import.meta.url).pathname)
const ROOT = resolve(GATE_DIR, "../../..")
const PRODUCTION = join(ROOT, "apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts")
const OVERLAY_VTK03 = join(ROOT, "tools/formal-verification/verification/vtk03.renewal-decision-core.annotated-source.ts")

/** A minimal OverlaySpec carrying only what the declaration binder reads. */
function overlayWith(expectedDeclarations: string[]): OverlaySpec {
	return { expectedDeclarations } as unknown as OverlaySpec
}

const VTK03_CLOSURE = [
	"TWLProgressClassification",
	"TWLRenewalDecision",
	"RenewalProgressFacts",
	"RenewalDecisionFacts",
]

/** Capture the boundary a validator throws at, or null when it ACCEPTED. */
function boundaryOf(body: () => void): string | null {
	try {
		body()
		return null
	} catch (error) {
		return (error as GateFailure).boundary ?? "UNKNOWN"
	}
}

describe("RED01 — the numeric-domain challenge is DISCRIMINATING", () => {
	it("classifies a FAILED driver process as DRIVER_EXECUTION_FAILED", () => {
		const verdict = classifyDomainGuard({ status: 1, signal: null, spawnFailed: false, out: "counterexample failed" })
		expect(verdict.disposition).toBe("DRIVER_EXECUTION_FAILED")
		expect(boundaryOf(() => assertDomainGuardDiscriminating(verdict))).toBe("SEMANTIC_DOMAIN")
	})

	it("classifies a driver that rejected NOTHING as INVALID_FIXTURE_ACCEPTED", () => {
		const verdict = classifyDomainGuard({
			status: 0,
			signal: null,
			spawnFailed: false,
			out: "gate_ok=true counterexamples_ok=true",
		})
		expect(verdict.disposition).toBe("INVALID_FIXTURE_ACCEPTED")
		expect(boundaryOf(() => assertDomainGuardDiscriminating(verdict))).toBe("SEMANTIC_DOMAIN")
	})

	it("classifies a driver that rejected a SUBSET as INVALID_FIXTURE_ACCEPTED", () => {
		const partial = DOMAIN_EXPECTED_REJECTIONS.slice(1)
			.map((id) => `REJECTED (${id}): invalid`)
			.join("\n")
		const verdict = classifyDomainGuard({ status: 0, signal: null, spawnFailed: false, out: partial })
		expect(verdict.disposition).toBe("INVALID_FIXTURE_ACCEPTED")
		expect(verdict.missing).toEqual([DOMAIN_EXPECTED_REJECTIONS[0]!])
	})

	it("classifies a genuine rejection of EVERY intended fixture as INVALID_FIXTURE_REJECTED", () => {
		const full = DOMAIN_EXPECTED_REJECTIONS.map((id) => `REJECTED (${id}): invalid`).join("\n")
		const verdict = classifyDomainGuard({ status: 0, signal: null, spawnFailed: false, out: full })
		expect(verdict.disposition).toBe("INVALID_FIXTURE_REJECTED")
		expect(boundaryOf(() => assertDomainGuardDiscriminating(verdict))).toBeNull()
		expect(assertDomainGuardDiscriminating(verdict)).toBe(DOMAIN_EXPECTED_REJECTIONS.length)
	})
})

describe("RED02/RED03/RED04 — the AST declaration binder refuses substitutions", () => {
	const prod = readFileSync(PRODUCTION, "utf8")
	const overlay = readFileSync(OVERLAY_VTK03, "utf8")

	it("binds the UNALTERED overlay (positive control)", () => {
		const entries = checkDeclarationClosure(overlayWith(VTK03_CLOSURE), prod, overlay)
		expect(entries.map((e) => e.name).sort()).toEqual([...VTK03_CLOSURE].sort())
	})

	it("RED02 — rejects a MEMBER TYPE substitution that keeps the token multiset", () => {
		const tampered = overlay.replace("readonly policyEnabled: boolean", "readonly policyEnabled: string")
		expect(tampered).not.toBe(overlay)
		expect(boundaryOf(() => checkDeclarationClosure(overlayWith(VTK03_CLOSURE), prod, tampered))).toBe("SOURCE_BINDING")
	})

	it("RED03 — rejects an OPTIONALITY substitution", () => {
		const tampered = overlay.replace("readonly withinGrace: boolean", "readonly withinGrace?: boolean")
		expect(tampered).not.toBe(overlay)
		expect(boundaryOf(() => checkDeclarationClosure(overlayWith(VTK03_CLOSURE), prod, tampered))).toBe("SOURCE_BINDING")
	})

	it("RED04 — rejects a MISSING required declaration", () => {
		const start = overlay.indexOf("export interface RenewalDecisionFacts {")
		const end = overlay.indexOf("}", overlay.indexOf("readonly withinGrace: boolean")) + 1
		expect(start).toBeGreaterThan(0)
		const tampered = `${overlay.slice(0, start)}${overlay.slice(end)}`
		expect(tampered).not.toContain("export interface RenewalDecisionFacts")
		expect(boundaryOf(() => checkDeclarationClosure(overlayWith(VTK03_CLOSURE), prod, tampered))).toBe("SOURCE_BINDING")
	})

	it("rejects a DUPLICATE declaration", () => {
		const tampered = `${overlay}\nexport interface RenewalDecisionFacts { readonly extra: boolean }\n`
		expect(boundaryOf(() => checkDeclarationClosure(overlayWith(VTK03_CLOSURE), prod, tampered))).toBe("SOURCE_BINDING")
	})

	it("rejects an UNEXPECTED declaration inside the selected closure", () => {
		const tampered = `${overlay}\nexport interface UnselectedDeclaration { readonly x: boolean }\n`
		expect(boundaryOf(() => checkDeclarationClosure(overlayWith(VTK03_CLOSURE), prod, tampered))).toBe("SOURCE_BINDING")
	})
})

describe("RED05 — the finite-domain differential rejects a same-cardinality substitution", () => {
	const expected = classifierCaseKeys()
	const rows = expected.map((key) => `${key}|observation_recorded`)

	it("accepts the exact population (positive control)", () => {
		const checked = assertExactCasePopulation({
			label: "#CLASSIFY",
			cases: expected.length,
			inputFields: null,
			expected,
			modelRows: rows,
			prodRows: rows,
		})
		expect(checked.keys).toBe(expected.length)
	})

	it("rejects a substitution applied IDENTICALLY to both streams", () => {
		// Substitute ONE identity in BOTH streams: row counts and output agreement
		// are preserved, so only the INDEPENDENT expected set can detect it.
		// The substitute is OUT OF DOMAIN (the guarded case is not a Boolean), so
		// the identity set stays cardinality-exact and duplicate-free.
		const victim = expected[0]!
		const outOfDomain = "guarded,false,false,false,false"
		expect(expected).not.toContain(outOfDomain)
		const substituted = [outOfDomain, ...expected.slice(1)]
		expect(substituted).toHaveLength(expected.length)
		expect(new Set(substituted).size).toBe(expected.length)
		expect(substituted).not.toContain(victim)
		const substitutedRows = substituted.map((key) => `${key}|observation_recorded`)
		expect(
			boundaryOf(() =>
				assertExactCasePopulation({
					label: "#CLASSIFY",
					cases: expected.length,
					inputFields: null,
					expected,
					modelRows: substitutedRows,
					prodRows: substitutedRows,
				}),
			),
		).toBe("DIFFERENTIAL")
	})

	it("rejects a DUPLICATE case identity", () => {
		const duplicated = [...expected.slice(0, -1), expected[0]!]
		const duplicatedRows = duplicated.map((key) => `${key}|observation_recorded`)
		expect(
			boundaryOf(() =>
				assertExactCasePopulation({
					label: "#CLASSIFY",
					cases: expected.length,
					inputFields: null,
					expected,
					modelRows: duplicatedRows,
					prodRows: duplicatedRows,
				}),
			),
		).toBe("DIFFERENTIAL")
	})

	it("rejects a swallowed OUTPUT mismatch", () => {
		const drifted = rows.map((row, i) => (i === 0 ? `${expected[0]!}|owned_wait` : row))
		expect(
			boundaryOf(() =>
				assertExactCasePopulation({
					label: "#CLASSIFY",
					cases: expected.length,
					inputFields: null,
					expected,
					modelRows: drifted,
					prodRows: rows,
				}),
			),
		).toBe("DIFFERENTIAL")
	})

	it("constructs the frozen 504/32/40/256 populations independently", () => {
		expect(budgetCaseKeys()).toHaveLength(504)
		expect(classifierCaseKeys()).toHaveLength(32)
		expect(decisionCaseKeys()).toHaveLength(40)
		expect(compositionCaseKeys()).toHaveLength(256)
		// Independence: the expected sets are distinct from one another.
		expect(new Set(classifierCaseKeys()).size).toBe(32)
		expect(new Set(compositionCaseKeys()).size).toBe(256)
	})
})
/**
 * ACT-CLINEMM-VTK-04 — PERMANENT REGRESSION WITNESS FOR THE DEMONSTRATED
 * REGISTRATION DEFECT.
 *
 * RED07. Until VTK-04 the gate carried ONE module-level `PRODUCTION_SOURCE` and
 * ONE hardcoded production-authority witness (the renewal adapter/coordinator
 * strings). A kernel belonging to an INDEPENDENT production module therefore
 * could not be registered at all: `checkSourceBinding` would bind its overlay
 * against the WRONG file, and `checkProductionAuthority` would assert the renewal
 * relationship against it.
 *
 * These witnesses drive the SAME shared validators the qualification run uses.
 * The first case is DISCRIMINATING: the renewal overlay pointed at the editor
 * policy source must be REFUSED, which can only happen if the binding follows
 * the overlay's OWN declared source rather than a single global path.
 */
describe("RED07 — a kernel from an INDEPENDENT production source is registerable", () => {
	const RENEWAL_OVERLAY = OVERLAYS.find((o) => o.id === "vtk03.renewal-decision-core")!
	const EDITOR_OVERLAY = OVERLAYS.find((o) => o.id === "vtk04.editor-auto-approval")!

	it("refuses an overlay bound against a production source that does not declare its symbol", () => {
		const misbound: OverlaySpec = { ...RENEWAL_OVERLAY, productionSource: EDITOR_OVERLAY.productionSource }
		expect(boundaryOf(() => checkSourceBinding(misbound, undefined, false))).toBe("SOURCE_BINDING")
	})

	it("binds the second, INDEPENDENT production family against its own source", () => {
		expect(boundaryOf(() => checkSourceBinding(EDITOR_OVERLAY, undefined, false))).toBeNull()
		expect(boundaryOf(() => checkContractIntegrity(EDITOR_OVERLAY, undefined, false))).toBeNull()
	})

	it("witnesses the production authority of EVERY registered production source", () => {
		const sources = [...new Set(OVERLAYS.map((o) => o.productionSource))].sort()
		expect(PRODUCTION_AUTHORITY.map((s) => s.source).sort()).toEqual(sources)
		expect(boundaryOf(() => checkProductionAuthority())).toBeNull()
	})

	it("constructs the frozen 12-case host-policy population independently", () => {
		const keys = editorAutoApprovalCaseKeys()
		expect(keys).toHaveLength(12)
		expect(new Set(keys).size).toBe(12)
		// Each identity is `<editFiles>,<editFilesExternally>,<classification>`.
		expect(keys).toContain("false,false,inside")
		expect(keys).toContain("true,true,unavailable")
	})
})

/**
 * ACT-CLINEMM-VTK-07-C2-EXECUTABLE-COMPOSITION-QUALIFICATION-01 — RED08.
 *
 * The C1 composition step was invoked UNCONDITIONALLY, while a `--kernel <id>`
 * selection filters the model map to ONE overlay. A previously working positive
 * scoped invocation (`qualify.sh --kernel editor-auto-approval`) therefore
 * FAILED at the COMPOSITION boundary with `MISSING MEMBER MODEL`.
 *
 * These witnesses drive the SAME selection rule the gate's driver uses. They
 * discriminate the three selection states and can only pass if:
 *   - the unscoped canonical run ALWAYS requires composition (so a missing
 *     member is still a hard failure at COMPOSITION);
 *   - a scoped selection that includes BOTH members runs composition;
 *   - a scoped selection that excluded a member does not require the absent
 *     member AND does not claim composition qualification.
 */
describe("RED08 — scoped --kernel selection preserves composition semantics", () => {
	const MEMBER_A = "vtk04.editor-auto-approval"
	const MEMBER_B = "vtk07.multi-target-authorization"
	const stubModel = (id: string): ModelHandle => ({
		dir: `/nonexistent/${id}`,
		modelPath: `/nonexistent/${id}/model.dfy`,
		modelSha: "00",
		overlaySha: "00",
	})

	it("UNSCOPED canonical run requires composition and fails closed on a missing member", () => {
		const onlyOne: Record<string, ModelHandle> = { [MEMBER_A]: stubModel(MEMBER_A) }
		const selection = compositionScopeSelection(onlyOne, null)
		expect(selection.run).toBe(true)
		expect(selection.required).toBe(true)
		expect(selection.missingMembers).toEqual([MEMBER_B])
		expect(selection.reason).toBe("UNSCOPED_CANONICAL_RUN_REQUIRES_COMPOSITION")
		// With both members present the unscoped run still runs composition.
		const both: Record<string, ModelHandle> = {
			[MEMBER_A]: stubModel(MEMBER_A),
			[MEMBER_B]: stubModel(MEMBER_B),
		}
		const full = compositionScopeSelection(both, null)
		expect(full.run).toBe(true)
		expect(full.required).toBe(true)
		expect(full.missingMembers).toEqual([])
	})

	it("SCOPED selection that EXCLUDES a member does not require it and does NOT claim qualification", () => {
		const onlyOne: Record<string, ModelHandle> = { [MEMBER_A]: stubModel(MEMBER_A) }
		const selection = compositionScopeSelection(onlyOne, "editor-auto-approval")
		expect(selection.run).toBe(false)
		expect(selection.required).toBe(false)
		expect(selection.missingMembers).toEqual([MEMBER_B])
		expect(selection.reason).toContain("SCOPED_SELECTION_EXCLUDES_COMPOSITION_MEMBERS")
		expect(selection.reason).toContain("NOT QUALIFIED")
	})

	it("SCOPED selection that INCLUDES both members runs the composition proof", () => {
		const both: Record<string, ModelHandle> = {
			[MEMBER_A]: stubModel(MEMBER_A),
			[MEMBER_B]: stubModel(MEMBER_B),
		}
		const selection = compositionScopeSelection(both, "multi-target-aggregation")
		expect(selection.run).toBe(true)
		expect(selection.required).toBe(true)
		expect(selection.missingMembers).toEqual([])
		expect(selection.reason).toBe("SCOPED_SELECTION_INCLUDES_BOTH_COMPOSITION_MEMBERS")
	})
})




/**
 * ACT-CLINEMM-VTK-07-C3-CANONICAL-EVIDENCE-INTEGRATION-01 — RED09.
 *
 * R01: the C2 executable witnesses (Q06 P01–P12 and Q07 boundary fixtures) were
 * executed OUTSIDE the canonical gate, so an unscoped PASS was emitted while
 * their evidence was never required (the executed full unscoped gate receipt
 * carried NO executable_evidence key). These witnesses drive the SAME admission
 * and final-composition predicates the ordinary gate run uses — there is no
 * test-only replica — and discriminate:
 *   - a complete 12/12 + 8/8 roster is ADMITTED (positive control);
 *   - a missing, truncated, duplicated, skipped, malformed, stale or wrong-suite
 *     evidence is REFUSED at the COMPOSITION boundary;
 *   - the final-composition predicate refuses a canonical run that omits any of
 *     Q04/Q05/Q06/Q07, and refuses a scoped run claiming qualification.
 */
describe("RED09 — mandatory Q06/Q07 executable evidence is fail-closed", () => {
	const expected = EXECUTABLE_EVIDENCE
	const now = Date.now()
	const base = syntheticExecutableEvidenceReport(now)
	const startedAt = now - 5
	const mutate = (fn: (doc: Record<string, unknown>) => void): string => {
		const doc = JSON.parse(base) as Record<string, unknown>
		fn(doc)
		return JSON.stringify(doc)
	}
	const suiteOf = (doc: Record<string, unknown>, index: number): Array<Record<string, unknown>> =>
		(doc.testResults as Array<Record<string, unknown>>).filter((tr) => String(tr.name).endsWith(expected[index]!.suite))
	const complete: CompositionScopeSelection = {
		run: true,
		required: true,
		missingMembers: [],
		reason: "UNSCOPED_CANONICAL_RUN_REQUIRES_COMPOSITION",
	}

	it("admits the frozen 12(Q06)+8(Q07) roster (positive control)", () => {
		const admitted = admitExecutableEvidence({ reportText: base, expected, startedAtMs: startedAt })
		expect(admitted.rows).toBe(20)
		expect(admitted.suites["Q06"]!.cases).toBe(12)
		expect(admitted.suites["Q07"]!.cases).toBe(8)
		expect(new Set(admitted.identities).size).toBe(20)
	})

	it("REFUSES a missing Q06 suite / truncated P identity", () => {
		const withoutQ06 = mutate((d) => {
			d.testResults = (d.testResults as Array<Record<string, unknown>>).filter((tr) => !String(tr.name).endsWith(expected[0]!.suite))
			d.numTotalTests = (d.numTotalTests as number) - expected[0]!.expected.length
		})
		expect(boundaryOf(() => admitExecutableEvidence({ reportText: withoutQ06, expected, startedAtMs: startedAt }))).toBe("COMPOSITION")
		const truncated = mutate((d) => {
			const tr = suiteOf(d, 0)[0]!
			;(tr.assertionResults as Array<Record<string, unknown>>).pop()
			d.numTotalTests = (d.numTotalTests as number) - 1
		})
		expect(boundaryOf(() => admitExecutableEvidence({ reportText: truncated, expected, startedAtMs: startedAt }))).toBe("COMPOSITION")
	})

	it("REFUSES a missing Q07 suite / one boundary identity", () => {
		const withoutQ07 = mutate((d) => {
			d.testResults = (d.testResults as Array<Record<string, unknown>>).filter((tr) => !String(tr.name).endsWith(expected[1]!.suite))
			d.numTotalTests = (d.numTotalTests as number) - expected[1]!.expected.length
		})
		expect(boundaryOf(() => admitExecutableEvidence({ reportText: withoutQ07, expected, startedAtMs: startedAt }))).toBe("COMPOSITION")
		const truncated = mutate((d) => {
			const tr = suiteOf(d, 1)[0]!
			;(tr.assertionResults as Array<Record<string, unknown>>).pop()
			d.numTotalTests = (d.numTotalTests as number) - 1
		})
		expect(boundaryOf(() => admitExecutableEvidence({ reportText: truncated, expected, startedAtMs: startedAt }))).toBe("COMPOSITION")
	})


	it("REFUSES a duplicate identity, skipped status, malformed or empty report", () => {
		const dup = mutate((d) => {
			const arr = suiteOf(d, 0)[0]!.assertionResults as Array<Record<string, unknown>>
			arr[arr.length - 1]!.fullName = arr[0]!.fullName
		})
		expect(boundaryOf(() => admitExecutableEvidence({ reportText: dup, expected, startedAtMs: startedAt }))).toBe("COMPOSITION")
		const skipped = mutate((d) => {
			;(suiteOf(d, 0)[0]!.assertionResults as Array<Record<string, unknown>>)[0]!.status = "pending"
		})
		expect(boundaryOf(() => admitExecutableEvidence({ reportText: skipped, expected, startedAtMs: startedAt }))).toBe("COMPOSITION")
		expect(boundaryOf(() => admitExecutableEvidence({ reportText: "not-json", expected, startedAtMs: startedAt }))).toBe("COMPOSITION")
		const empty = JSON.stringify({
			success: true,
			startTime: now,
			numTotalTests: 0,
			numFailedTests: 0,
			numPendingTests: 0,
			numTodoTests: 0,
			testResults: [],
		})
		expect(boundaryOf(() => admitExecutableEvidence({ reportText: empty, expected, startedAtMs: startedAt }))).toBe("COMPOSITION")
	})

	it("REFUSES stale output and a wrong suite identity", () => {
		const stale = syntheticExecutableEvidenceReport(now - 600_000)
		expect(boundaryOf(() => admitExecutableEvidence({ reportText: stale, expected, startedAtMs: startedAt }))).toBe("COMPOSITION")
		const wrongSuite = mutate((d) => {
			;(d.testResults as Array<Record<string, unknown>>)[0]!.name = "/repo/apps/vscode/src/sdk/__tests__/WRONG.qual.test.ts"
		})
		expect(boundaryOf(() => admitExecutableEvidence({ reportText: wrongSuite, expected, startedAtMs: startedAt }))).toBe("COMPOSITION")
	})

	it("REQUIRES all Q04–Q07 at canonical final acceptance and never claims on scoped", () => {
		expect(
			boundaryOf(() =>
				assertCompositionEvidenceComplete(
					{ composition: { verified: 26 }, composition_campaigns: { rows: 146 }, executable_evidence: { qualified: true } },
					complete,
				),
			),
		).toBeNull()
		expect(
			boundaryOf(() =>
				assertCompositionEvidenceComplete({ composition: { verified: 26 }, executable_evidence: { qualified: true } }, complete),
			),
		).toBe("COMPOSITION")
		expect(
			boundaryOf(() =>
				assertCompositionEvidenceComplete({ composition: { verified: 26 }, composition_campaigns: { rows: 146 } }, complete),
			),
		).toBe("COMPOSITION")
		const scoped: CompositionScopeSelection = {
			run: false,
			required: false,
			missingMembers: ["vtk07.multi-target-authorization"],
			reason: "SCOPED_SELECTION_EXCLUDES_COMPOSITION_MEMBERS",
		}
		expect(
			boundaryOf(() =>
				assertCompositionEvidenceComplete(
					{
						composition: { qualified: false, skipped: true },
						composition_campaigns: { qualified: false, skipped: true },
						executable_evidence: { qualified: false, skipped: true },
					},
					scoped,
				),
			),
		).toBeNull()
		expect(boundaryOf(() => assertCompositionEvidenceComplete({ composition: { qualified: true } }, scoped))).toBe(
			"COMPOSITION",
		)
	})
})

describe("VTK-RID-C3 — fresh execution authority, strict receipts and selector contract", () => {
	const target = VTK_RID_TARGET
	const formalGate = target.externalGates.find((g) => g.gateId === "formal-verify")!
	const mutationGate = target.externalGates.find((g) => g.gateId === "mutation-campaign")!
	const corrGate = target.externalGates.find((g) => g.gateId === "correspondence")!
	const mkDir = (): string => mkdtempSync(join(tmpdir(), "vtk-rid-test-"))
	const writeRunner =
		(text: string): RidGateRunner =>
		(g, dir) => {
			writeFileSync(join(dir, g.receiptName), text, "utf8")
			return { status: 0, signal: null, spawnFailed: false, out: "CONTROLLED_FIXTURE" }
		}

	it("parseRidReceiptStrict rejects duplicates, malformed keys and empty values; accepts exact KEY=VALUE", () => {
		expect(boundaryOf(() => parseRidReceiptStrict("A=1\nA=2\n"))).toBe("RID_EXTERNAL_GATE_RECEIPT")
		expect(boundaryOf(() => parseRidReceiptStrict("not-a-receipt-line\n"))).toBe("RID_EXTERNAL_GATE_RECEIPT")
		expect(boundaryOf(() => parseRidReceiptStrict("A=\n"))).toBe("RID_EXTERNAL_GATE_RECEIPT")
		expect(boundaryOf(() => parseRidReceiptStrict("lowercase_key=1\n"))).toBe("RID_EXTERNAL_GATE_RECEIPT")
		expect(parseRidReceiptStrict("A=1\nB=two\n").get("B")).toBe("two")
	})

	it("validateRidGateReceipt admits the exact receipt and rejects every spoof/corruption arm", () => {
		const good = syntheticRidGateReceipt(formalGate, target)
		expect(validateRidGateReceipt(formalGate, target, good)).toMatch(/^[0-9a-f]{64}$/)
		expect(
			boundaryOf(() =>
				validateRidGateReceipt(
					formalGate,
					target,
					good.replace("VTK_RID_FORMAL_VERIFY=PASS", "VTK_RID_FORMAL_VERIFY=PASS_EXTRA"),
				),
			),
		).toBe("RID_EXTERNAL_GATE_RECEIPT")
		expect(boundaryOf(() => validateRidGateReceipt(formalGate, target, `${good}GATE=${formalGate.gate}\n`))).toBe(
			"RID_EXTERNAL_GATE_RECEIPT",
		)
		expect(boundaryOf(() => validateRidGateReceipt(formalGate, target, good.replace(formalGate.gate, "other.ts")))).toBe(
			"RID_EXTERNAL_GATE_RECEIPT",
		)
		expect(
			boundaryOf(() => validateRidGateReceipt(formalGate, target, good.replace(target.modelSha256, "0".repeat(64)))),
		).toBe("RID_EXTERNAL_GATE_RECEIPT")
		expect(boundaryOf(() => validateRidGateReceipt(formalGate, target, `${good}FAILURE=x\n`))).toBe(
			"RID_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("validateRidGateReceipt enforces THE EXACT correspondence roster and arithmetic (A08/A09)", () => {
		const good = syntheticRidGateReceipt(corrGate, target)
		expect(validateRidGateReceipt(corrGate, target, good)).toMatch(/^[0-9a-f]{64}$/)
		expect(boundaryOf(() => validateRidGateReceipt(corrGate, target, good.replace(/^GROUP_CP01=.*\n/m, "")))).toBe(
			"RID_CORRESPONDENCE_ROSTER",
		)
		expect(
			boundaryOf(() =>
				validateRidGateReceipt(
					corrGate,
					target,
					good.replace(
						"GROUP_CP01=cases:10,three_way:10,model_only:0,mismatches:0",
						"GROUP_CP01=cases:10,three_way:10,model_only:0,mismatches:1",
					),
				),
			),
		).toBe("RID_CORRESPONDENCE_ROSTER")
		expect(
			boundaryOf(() =>
				validateRidGateReceipt(
					corrGate,
					target,
					good.replace("GROUP_CP03=cases:5,three_way:5,model_only:0", "GROUP_CP03=cases:5,three_way:4,model_only:0"),
				),
			),
		).toBe("RID_CORRESPONDENCE_ROSTER")
		expect(
			boundaryOf(() =>
				validateRidGateReceipt(corrGate, target, good.replace("COMPARATOR_NEGATIVE_CONTROL=DETECTED", "COMPARATOR_NEGATIVE_CONTROL=MISSED")),
			),
		).toBe("RID_EXTERNAL_GATE_RECEIPT")
		expect(
			boundaryOf(() => validateRidCorrespondenceRoster(target, parseRidReceiptStrict("CASE_CASES=1\n"))),
		).toBe("RID_CORRESPONDENCE_ROSTER")
	})

	it("executeRidExternalGate FAILS on nonzero exit, signal, spawn failure and missing receipt (A05)", () => {
		const passLooking: RidGateRunner = (g, dir) => {
			writeFileSync(join(dir, g.receiptName), syntheticRidGateReceipt(g, target), "utf8")
			return { status: 2, signal: null, spawnFailed: false, out: "VTK_RID_FORMAL_VERIFY=PASS" }
		}
		expect(boundaryOf(() => executeRidExternalGate(target, formalGate, mkDir(), passLooking))).toBe(
			"RID_EXTERNAL_GATE_EXECUTION",
		)
		const signalled: RidGateRunner = (g, dir) => {
			writeFileSync(join(dir, g.receiptName), syntheticRidGateReceipt(g, target), "utf8")
			return { status: null, signal: "SIGKILL", spawnFailed: false, out: "VTK_RID_FORMAL_VERIFY=PASS" }
		}
		expect(boundaryOf(() => executeRidExternalGate(target, formalGate, mkDir(), signalled))).toBe(
			"RID_EXTERNAL_GATE_EXECUTION",
		)
		const spawnFailed: RidGateRunner = () => ({ status: null, signal: null, spawnFailed: true, out: "ENOENT" })
		expect(boundaryOf(() => executeRidExternalGate(target, formalGate, mkDir(), spawnFailed))).toBe(
			"RID_EXTERNAL_GATE_EXECUTION",
		)
		const silent: RidGateRunner = () => ({ status: 0, signal: null, spawnFailed: false, out: "did nothing" })
		expect(boundaryOf(() => executeRidExternalGate(target, formalGate, mkDir(), silent))).toBe(
			"RID_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("executeRidExternalGate ACCEPTS a correct fresh receipt and binds the invocation-owned destination", () => {
		const dir = mkDir()
		const executed = executeRidExternalGate(target, formalGate, dir, writeRunner(syntheticRidGateReceipt(formalGate, target)))
		expect(executed.outDir).toBe(dir)
		expect(executed.receiptSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(executed.status).toBe(0)
		expect(executed.gateId).toBe("formal-verify")
	})

	it("a stale historical receipt cannot authorize a gate whose fresh execution did not run (A01/A02)", () => {
		const staleDir = mkDir()
		writeFileSync(join(staleDir, formalGate.receiptName), syntheticRidGateReceipt(formalGate, target), "utf8")
		const freshDir = mkDir()
		const omitted: RidGateRunner = () => ({ status: 0, signal: null, spawnFailed: false, out: "did nothing" })
		expect(boundaryOf(() => executeRidExternalGate(target, formalGate, freshDir, omitted))).toBe(
			"RID_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("ridScopeSelection includes RID in default dispatch and excludes it under a scoped kernel", () => {
		expect(ridScopeSelection(null).run).toBe(true)
		expect(ridScopeSelection("vtk04.editor-auto-approval").run).toBe(false)
	})

	it("assertRidSelectorConsistency rejects conflicting and incomplete selectors, accepts valid scoped target", () => {
		expect(boundaryOf(() => assertRidSelectorConsistency(["bun", "gate", "--target", target.targetId, "--kernel", "k"]))).toBe(
			"MANIFEST",
		)
		expect(boundaryOf(() => assertRidSelectorConsistency(["bun", "gate", "--target"]))).toBe("MANIFEST")
		expect(boundaryOf(() => assertRidSelectorConsistency(["bun", "gate", "--target", "--kernel", "k"]))).toBe("MANIFEST")
		expect(boundaryOf(() => assertRidSelectorConsistency(["bun", "gate", "--target", target.targetId]))).toBeNull()
		expect(boundaryOf(() => assertRidSelectorConsistency(["bun", "gate"]))).toBeNull()
	})

	it("the mutation roster admits the exact 8-id / 9-arm shape and rejects a mutated arm count", () => {
		expect(target.mutationIds.length).toBe(8)
		expect(target.mutationArmCount).toBe(9)
		const goodMut = syntheticRidGateReceipt(mutationGate, target)
		expect(validateRidGateReceipt(mutationGate, target, goodMut)).toMatch(/^[0-9a-f]{64}$/)
		expect(
			boundaryOf(() =>
				validateRidGateReceipt(mutationGate, target, goodMut.replace("MUTATION_ARM_COUNT=9/9", "MUTATION_ARM_COUNT=8/9")),
			),
		).toBe("RID_EXTERNAL_GATE_RECEIPT")
	})
})

describe("VTK-TOCA-C4 — registered target, strict receipts and fresh gate execution", () => {
	const target = VTK_TOCA_TARGET
	const formalGate = target.externalGates.find((g) => g.gateId === "formal-verify")!
	const mutationGate = target.externalGates.find((g) => g.gateId === "mutation-campaign")!
	const corrGate = target.externalGates.find((g) => g.gateId === "correspondence")!

	const tocaFormalReceipt = (): string =>
		[
			"VTK_TOCA_FORMAL_VERIFY=PASS",
			`MODEL_SHA256=${target.modelSha256}`,
			`HARNESS_SHA256=${target.harnessSha256}`,
			`VERIFIED=${target.expectedVerified}`,
			`EXECUTED_ROWS=${target.expectedRows}`,
			"ERRORS=0",
			"TIMEOUTS=0",
			"AUDIT_FINDINGS=0",
			"NO_BYPASS_STATIC_SCAN=CLEAN",
			"HARNESS_EXPECTED_EQUALITY=EXACT",
			"SEMANTIC_PAIR_SENSITIVITY=ALL_DIFFER",
			"DAFNY_VERSION=4.11.0",
			`GATE=${formalGate.gate}`,
		].join("\n")
	const tocaMutationReceipt = (): string =>
		[
			"VTK_TOCA_MUTANTS=PASS",
			`MODEL_SHA256=${target.modelSha256}`,
			"MODEL_MUTANTS_KILLED=10/10",
			"M11_PROJECTION_COMPARATOR=DETECTED",
			"M12_NON_VACUITY=DETECTED",
			"M13_STALE_MISMATCHED_RECEIPT=REJECTED",
		].join("\n")
	const tocaCorrReceipt = (): string =>
		[
			"VTK_TOCA_CORRESPONDENCE=PASS",
			"INVOCATION_NONCE=0123456789abcdef0123456789abcdef",
			`MODEL_SHA256=${target.modelSha256}`,
			`SCENARIO_COUNT=${target.scenarioIds.length}`,
			`SCENARIO_IDS=${target.scenarioIds.join(",")}`,
			`STEP_COUNT=${target.stepCount}`,
			"EXACT_ORDERED_EQUALITY=EXACT",
			`SCENARIOS_VERIFIED=${target.scenarioIds.length}`,
			"CONTROLS_DETECTED=7/7",
			"GATE_CONTROLS_DETECTED=7/7",
			"VITEST_EXIT=0",
			`BRIDGE_COUNT=${target.bindingFiles.filter((f) => f.includes("vtk-toca-correspondence.")).length}`,
			`TEST_FILES_PASSED=${target.bindingFiles.filter((f) => f.includes("vtk-toca-correspondence.")).length}`,
			`TESTS_PASSED=${target.expectedTestsPassed}`,
			"EVIDENCE_CLASS=REAL_PRODUCTION_SEAM",
			`GATE=${corrGate.gate}`,
		].join("\n")

	it("VTK_TOCA_TARGET is registered exactly once with the frozen model/harness identity and 22-scenario roster", () => {
		expect(target.targetId).toBe("vtk-toca-terminal-authority")
		expect(target.modelSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(target.harnessSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(target.scenarioIds.length).toBe(22)
		expect(target.stepCount).toBe(162)
		expect(target.expectedTestsPassed).toBe(18)
		expect(target.mutationIds.length).toBe(13)
		expect(target.externalGates.map((g) => g.gateId)).toEqual(["formal-verify", "mutation-campaign", "correspondence"])
	})

	it("validateTocaGateReceipt admits the exact receipts and rejects spoof/corruption arms", () => {
		expect(validateTocaGateReceipt(formalGate, target, tocaFormalReceipt())).toMatch(/^[0-9a-f]{64}$/)
		expect(validateTocaGateReceipt(mutationGate, target, tocaMutationReceipt())).toMatch(/^[0-9a-f]{64}$/)
		expect(validateTocaGateReceipt(corrGate, target, tocaCorrReceipt())).toMatch(/^[0-9a-f]{64}$/)
		expect(
			boundaryOf(() =>
				validateTocaGateReceipt(
					formalGate,
					target,
					tocaFormalReceipt().replace("VTK_TOCA_FORMAL_VERIFY=PASS", "VTK_TOCA_FORMAL_VERIFY=PASS_EXTRA"),
				),
			),
		).toBe("TOCA_EXTERNAL_GATE_RECEIPT")
		// Wrong model sha.
		expect(
			boundaryOf(() => validateTocaGateReceipt(formalGate, target, tocaFormalReceipt().replace(target.modelSha256, "0".repeat(64)))),
		).toBe("TOCA_EXTERNAL_GATE_RECEIPT")
		// Forbidden FAILURE key present.
		expect(boundaryOf(() => validateTocaGateReceipt(formalGate, target, `${tocaFormalReceipt()}\nFAILURE=x`))).toBe(
			"TOCA_EXTERNAL_GATE_RECEIPT",
		)
		// Wrong gate path.
		expect(
			boundaryOf(() => validateTocaGateReceipt(formalGate, target, tocaFormalReceipt().replace(formalGate.gate, "other.ts"))),
		).toBe("TOCA_EXTERNAL_GATE_RECEIPT")
		// Mutation campaign partial: killed fewer than 10/10.
		expect(
			boundaryOf(() =>
				validateTocaGateReceipt(
					mutationGate,
					target,
					tocaMutationReceipt().replace("MODEL_MUTANTS_KILLED=10/10", "MODEL_MUTANTS_KILLED=9/10"),
				),
			),
		).toBe("TOCA_EXTERNAL_GATE_RECEIPT")
		// Correspondence roster: a missing scenario id is refused.
		expect(
			boundaryOf(() =>
				validateTocaGateReceipt(
					corrGate,
					target,
					tocaCorrReceipt().replace(
						`SCENARIO_IDS=${target.scenarioIds.join(",")}`,
						`SCENARIO_IDS=${target.scenarioIds.slice(0, 7).join(",")}`,
					),
				),
			),
		).toBe("TOCA_EXTERNAL_GATE_RECEIPT")
		// Duplicate key / malformed line.
		expect(boundaryOf(() => validateTocaGateReceipt(formalGate, target, `${tocaFormalReceipt()}\nERRORS=0`))).toBe(
			"TOCA_EXTERNAL_GATE_RECEIPT",
		)
		expect(boundaryOf(() => validateTocaGateReceipt(formalGate, target, tocaFormalReceipt().replace("ERRORS=0", "not-a-line")))).toBe(
			"TOCA_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("executeTocaExternalGate FAILS on nonzero exit, signal, spawn failure and missing receipt", () => {
		const mkDir = (): string => mkdtempSync(join(tmpdir(), "vtk-toca-test-"))
		const passLooking: TocaGateRunner = (g, dir) => {
			writeFileSync(join(dir, g.receiptName), tocaFormalReceipt(), "utf8")
			return { status: 2, signal: null, spawnFailed: false, out: "VTK_TOCA_FORMAL_VERIFY=PASS" }
		}
		expect(boundaryOf(() => executeTocaExternalGate(target, formalGate, mkDir(), passLooking))).toBe("TOCA_EXTERNAL_GATE_EXECUTION")
		const signalled: TocaGateRunner = (g, dir) => {
			writeFileSync(join(dir, g.receiptName), tocaFormalReceipt(), "utf8")
			return { status: null, signal: "SIGKILL", spawnFailed: false, out: "VTK_TOCA_FORMAL_VERIFY=PASS" }
		}
		expect(boundaryOf(() => executeTocaExternalGate(target, formalGate, mkDir(), signalled))).toBe("TOCA_EXTERNAL_GATE_EXECUTION")
		const spawnFailed: TocaGateRunner = () => ({ status: null, signal: null, spawnFailed: true, out: "" })
		expect(boundaryOf(() => executeTocaExternalGate(target, formalGate, mkDir(), spawnFailed))).toBe("TOCA_EXTERNAL_GATE_EXECUTION")
		const silent: TocaGateRunner = () => ({ status: 0, signal: null, spawnFailed: false, out: "ok" })
		expect(boundaryOf(() => executeTocaExternalGate(target, formalGate, mkDir(), silent))).toBe("TOCA_EXTERNAL_GATE_RECEIPT")
		// A correct fresh receipt is ACCEPTED and binds a fresh stdout log in the invocation-owned dir.
		const dir = mkDir()
		const writeRunner: TocaGateRunner = (g, d) => {
			writeFileSync(join(d, g.receiptName), tocaFormalReceipt(), "utf8")
			return { status: 0, signal: null, spawnFailed: false, out: "controlled" }
		}
		const executed = executeTocaExternalGate(target, formalGate, dir, writeRunner)
		expect(executed.receiptSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(readFileSync(executed.stdoutPath, "utf8")).toBe("controlled")
	})

	it("tocaScopeSelection includes TOCA in the unscoped default and excludes it under a scoped kernel", () => {
		expect(tocaScopeSelection(null).run).toBe(true)
		expect(tocaScopeSelection("vtk04.editor-auto-approval").run).toBe(false)
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-TOCA-01-C5 — PACKAGING QUALIFICATION REPRODUCIBILITY CONTROLS.
//
// Executable regression controls for the two established defects:
//   1. ANSI-colored Vitest output caused 39 admission failures at EXIT=0.
//   2. The canonical registry stayed stale at 20 scenarios / 140 steps / 16 tests.
// Every control exercises the REAL production helpers the gate runs.
// ---------------------------------------------------------------------------

const ANSI_GREEN = (text: string): string => `\u001b[32m${text}\u001b[39m`
const ANSI_BOLD = (text: string): string => `\u001b[1m${text}\u001b[22m`
const ANSI_DIM = (text: string): string => `\u001b[2m${text}\u001b[22m`

interface ColoredVitestFixtureOptions {
	readonly omitFile?: string
	readonly failFile?: string
	readonly testsPassed?: number
	readonly testsTotal?: number
}

function coloredVitestOutput(opts: ColoredVitestFixtureOptions = {}): string {
	const totalFiles = CORRESPONDENCE_EXPECTED_FILES
	const totalTests = opts.testsTotal ?? CORRESPONDENCE_EXPECTED_TESTS
	const passedTests = opts.testsPassed ?? totalTests
	const lines: string[] = [ANSI_BOLD(" RUN ") + " v4.1.10 /controlled"]
	for (const bridge of CORRESPONDENCE_BRIDGES) {
		if (bridge.file === opts.omitFile) continue
		const mark = bridge.file === opts.failFile ? ANSI_GREEN("×") : ANSI_GREEN("✓")
		lines.push(` ${mark} ${bridge.file} ${ANSI_DIM(`(${bridge.tests} tests)`)} 12ms`)
	}
	lines.push("")
	lines.push(` ${ANSI_BOLD("Test Files")}  ${ANSI_GREEN(`${totalFiles} passed`)} ${ANSI_DIM(`(${totalFiles})`)}`)
	lines.push(` ${ANSI_BOLD("Tests")}  ${ANSI_GREEN(`${passedTests} passed`)} ${ANSI_DIM(`(${totalTests})`)}`)
	return lines.join("\n")
}

const exitZeroRun = (out: string) => ({ status: 0, signal: null, error: null, out })

describe("VTK-TOCA-C5 — packaging qualification reproducibility controls", () => {
	const target = VTK_TOCA_TARGET
	const corrGate = target.externalGates.find((g) => g.gateId === "correspondence")!
	const corrReceipt = (overrides: { ids?: readonly string[]; count?: number; steps?: number; tests?: number } = {}): string => {
		const ids = overrides.ids ?? target.scenarioIds
		return [
			"VTK_TOCA_CORRESPONDENCE=PASS",
			"INVOCATION_NONCE=0123456789abcdef0123456789abcdef",
			`MODEL_SHA256=${target.modelSha256}`,
			`SCENARIO_COUNT=${overrides.count ?? ids.length}`,
			`SCENARIO_IDS=${ids.join(",")}`,
			`STEP_COUNT=${overrides.steps ?? target.stepCount}`,
			"EXACT_ORDERED_EQUALITY=EXACT",
			`SCENARIOS_VERIFIED=${ids.length}`,
			"CONTROLS_DETECTED=7/7",
			"GATE_CONTROLS_DETECTED=7/7",
			"VITEST_EXIT=0",
			`BRIDGE_COUNT=${CORRESPONDENCE_EXPECTED_FILES}`,
			`TEST_FILES_PASSED=${CORRESPONDENCE_EXPECTED_FILES}`,
			`TESTS_PASSED=${overrides.tests ?? target.expectedTestsPassed}`,
			"EVIDENCE_CLASS=REAL_PRODUCTION_SEAM",
			`GATE=${corrGate.gate}`,
		].join("\n")
	}

	it("colored VALID Vitest output is admitted with zero failures (raw preserved, parser normalized)", () => {
		const colored = coloredVitestOutput()
		expect(colored).toMatch(/\u001b\[/)
		// Normalization is applied to a LOCAL view; the raw string is untouched.
		expect(normalizeVitestOutput(colored)).not.toBe(colored)
		expect(normalizeVitestOutput(colored)).not.toMatch(/\u001b\[/)
		const admission = admitVitestRun(exitZeroRun(colored), CORRESPONDENCE_BRIDGES)
		expect(admission.failures).toEqual([])
		expect(admission.filesPassed).toBe(CORRESPONDENCE_EXPECTED_FILES)
		expect(admission.testsPassed).toBe(CORRESPONDENCE_EXPECTED_TESTS)
		expect(admission.passedByFile.size).toBe(CORRESPONDENCE_EXPECTED_FILES)
		expect(admission.parserView).toBe(normalizeVitestOutput(colored))
	})

	it("colored CORRUPTED Vitest output is still rejected", () => {
		const missing = admitVitestRun(
			exitZeroRun(coloredVitestOutput({ omitFile: CORRESPONDENCE_BRIDGES[0]!.file })),
			CORRESPONDENCE_BRIDGES,
		)
		expect(missing.failures.some((f) => f.includes("missing from passing roster"))).toBe(true)
		const failed = admitVitestRun(
			exitZeroRun(coloredVitestOutput({ failFile: CORRESPONDENCE_BRIDGES[0]!.file })),
			CORRESPONDENCE_BRIDGES,
		)
		expect(failed.failures.some((f) => f.includes("failed file result present"))).toBe(true)
		const wrongCount = admitVitestRun(
			exitZeroRun(coloredVitestOutput({ testsPassed: CORRESPONDENCE_EXPECTED_TESTS - 1 })),
			CORRESPONDENCE_BRIDGES,
		)
		expect(wrongCount.failures.some((f) => f.includes("passed test count"))).toBe(true)
	})

	it("a MISSING scenario in the correspondence receipt is rejected", () => {
		const omitted = CORRESPONDENCE_SCENARIO_IDS.filter((id) => id !== "SCN_C09_PROMPT_RETIREMENT")
		expect(boundaryOf(() => validateTocaGateReceipt(corrGate, target, corrReceipt({ ids: omitted })))).toBe(
			"TOCA_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("a NONZERO subprocess exit is rejected even with valid colored output", () => {
		const colored = coloredVitestOutput()
		const admission = admitVitestRun({ status: 1, signal: null, error: null, out: colored }, CORRESPONDENCE_BRIDGES)
		expect(admission.failures).toContain("VITEST: non-zero exit status 1")
		const signalled = admitVitestRun({ status: null, signal: "SIGKILL", error: null, out: colored }, CORRESPONDENCE_BRIDGES)
		expect(signalled.failures).toContain("VITEST: terminated by signal SIGKILL")
	})

	it("a STALE registry roster is refused and the registry equals the live correspondence roster", () => {
		// The canonical registry must equal the exact ordered producer roster.
		expect(target.scenarioIds).toEqual(CORRESPONDENCE_SCENARIO_IDS)
		expect(target.scenarioIds.length).toBe(22)
		expect(target.stepCount).toBe(CORRESPONDENCE_STEP_COUNT)
		expect(target.stepCount).toBe(162)
		expect(target.expectedTestsPassed).toBe(CORRESPONDENCE_EXPECTED_TESTS)
		expect(target.expectedTestsPassed).toBe(18)
		expect(VTK_TOCA_BRIDGE_FILES).toEqual(CORRESPONDENCE_BRIDGES.map((b) => `apps/vscode/${b.file}`))
		// The two newly added scenarios are explicit members of the ordered roster.
		expect(target.scenarioIds).toContain("SCN_C09_PROMPT_RETIREMENT")
		expect(target.scenarioIds).toContain("SCN_C09_PUBLICATION_AUTHORITY")
		// A STALE 20-scenario receipt (the predecessor registry) is rejected.
		const staleIds = target.scenarioIds.filter(
			(id) => id !== "SCN_C09_PROMPT_RETIREMENT" && id !== "SCN_C09_PUBLICATION_AUTHORITY",
		)
		expect(staleIds.length).toBe(20)
		const staleReceipt = corrReceipt({ ids: staleIds, count: 20, steps: 140, tests: 16 })
		expect(boundaryOf(() => validateTocaGateReceipt(corrGate, target, staleReceipt))).toBe(
			"TOCA_EXTERNAL_GATE_RECEIPT",
		)
		// The current receipt is admitted.
		expect(validateTocaGateReceipt(corrGate, target, corrReceipt())).toMatch(/^[0-9a-f]{64}$/)
	})

	it("the child Vitest environment explicitly disables color and strips inherited FORCE_COLOR", () => {
		const env = colorDisabledVitestEnvironment({ ...process.env, FORCE_COLOR: "1", CLICOLOR_FORCE: "1" })
		expect(env.FORCE_COLOR).toBeUndefined()
		expect(env.CLICOLOR_FORCE).toBeUndefined()
		expect(env.NO_COLOR).toBe("1")
		expect(env.NODE_DISABLE_COLORS).toBe("1")
		expect(env.CLICOLOR).toBe("0")
		expect(env.TERM).toBe("dumb")
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-EAC-TOCA-C5-C3-C5 — CORRESPONDENCE ACCEPTANCE AUTHORITY (W1).
//
// `validateTocaHandoffGateReceipt` is the ACCEPTANCE AUTHORITY of the canonical
// committed-handoff target. A producer's `=PASS` string is NOT acceptance.
//
// P0 (reproduced here): the `correspondence` branch bound the model / bridge /
// bridge-config digests and the generic markers, but NEVER checked the
// correspondence ROW ROSTER. A receipt that established NO rows — or a strict
// subset — was accepted as a PASS.
//
// The roster expectation below is written from the ACT contract
// (L01–L08, R01–R07, D01–D09, Q03/Q04–Q08) and is deliberately NOT derived
// from the registry, so the test is not a tautology.
// ---------------------------------------------------------------------------

const CORRESPONDENCE_CONTRACT_ROWS = [
	"L01",
	"L02",
	"L03",
	"L04",
	"L05",
	"L06",
	"L07",
	"L08",
	"R01",
	"R02",
	"R03",
	"R04",
	"R05",
	"R06",
	"R07",
	"D01",
	"D02",
	"D03",
	"D04",
	"D05",
	"D06",
	"D07",
	"D08",
	"D09",
	"Q03",
	"Q04",
	"Q05",
	"Q06",
	"Q07",
	"Q08",
] as const

describe("TOCA-C5-C5 — the correspondence acceptance authority enforces the COMPLETE required row roster", () => {
	const target = TOCA_COMMITTED_HANDOFF_TARGET
	const gate = target.externalGates.find((g) => g.gateId === "correspondence")!
	const sha256Of = (rel: string): string => createHash("sha256").update(readFileSync(join(ROOT, rel))).digest("hex")

	const receipt = (opts: {
		established?: readonly string[]
		notEstablished?: string
		dropRowsEstablished?: boolean
		dropRowsNotEstablished?: boolean
		extra?: readonly string[]
		override?: Record<string, string>
	} = {}): string => {
		const fields: Array<[string, string]> = [
			["VTK_TOCA_HANDOFF_CORRESPONDENCE", "PASS"],
			["MODEL_SHA256", TOCA_HANDOFF_MODEL_SHA],
			["BRIDGE_SHA256", sha256Of(TOCA_HANDOFF_BRIDGE)],
			["BRIDGE_CONFIG_SHA256", sha256Of(TOCA_HANDOFF_BRIDGE_CONFIG)],
			["TYPECHECK_PROJECT_SHA256", sha256Of(TOCA_HANDOFF_TYPECHECK_PROJECT)],
			["GATE_SHA256", sha256Of(gate.gate)],
			["INVOCATION_NONCE", "0123456789abcdef0123456789abcdef"],
			["BRIDGE_EXIT", "0"],
			["TYPECHECK_EXIT", "0"],
			["WITNESS_IN_PROGRAM", "YES"],
			["EVIDENCE_CLASS", "REAL_PRODUCTION_SEAM"],
			["ROWS_ESTABLISHED", (opts.established ?? []).join(",")],
			["ROWS_NOT_ESTABLISHED", opts.notEstablished ?? "NONE"],
			["GATE", gate.gate],
		]
		const lines = fields
			.filter(([k]) => !(opts.dropRowsEstablished === true && k === "ROWS_ESTABLISHED"))
			.filter(([k]) => !(opts.dropRowsNotEstablished === true && k === "ROWS_NOT_ESTABLISHED"))
			.map(([k, v]) => `${k}=${opts.override?.[k] ?? v}`)
		return [...lines, ...(opts.extra ?? [])].join("\n")
	}

	it("positive control: a receipt establishing the COMPLETE contract roster is ACCEPTED", () => {
		expect(
			boundaryOf(() =>
				validateTocaHandoffGateReceipt(gate, target, receipt({ established: CORRESPONDENCE_CONTRACT_ROWS })),
			),
		).toBeNull()
	})

	it("P0 RED: a receipt carrying every marker but ZERO established rows is REJECTED", () => {
		// An EMPTY `ROWS_ESTABLISHED=` value is a receipt-grammar violation (the
		// strict parser refuses an empty value) …
		expect(
			boundaryOf(() =>
				validateTocaHandoffGateReceipt(
					gate,
					target,
					receipt({ established: [], notEstablished: CORRESPONDENCE_CONTRACT_ROWS.join(",") }),
				),
			),
		).toBe("TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT")
		// … and a receipt that OMITS the row keys altogether is rejected by the
		// correspondence ROW ROSTER acceptance authority itself.
		expect(
			boundaryOf(() =>
				validateTocaHandoffGateReceipt(
					gate,
					target,
					receipt({ dropRowsEstablished: true, dropRowsNotEstablished: true }),
				),
			),
		).toBe("TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER")
	})

	it("P0 RED: a STRICT SUBSET of the required roster is REJECTED", () => {
		const subset = CORRESPONDENCE_CONTRACT_ROWS.filter((r) => r !== "L04" && r !== "R01" && r !== "R04")
		expect(
			boundaryOf(() =>
				validateTocaHandoffGateReceipt(gate, target, receipt({ established: subset, notEstablished: "L04,R01,R04" })),
			),
		).toBe("TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER")
	})

	it("rejects an UNEXPECTED row, a DUPLICATE row and a PARTIAL verdict", () => {
		expect(
			boundaryOf(() =>
				validateTocaHandoffGateReceipt(gate, target, receipt({ established: [...CORRESPONDENCE_CONTRACT_ROWS, "Z99"] })),
			),
		).toBe("TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER")
		expect(
			boundaryOf(() =>
				validateTocaHandoffGateReceipt(gate, target, receipt({ established: [...CORRESPONDENCE_CONTRACT_ROWS, "L01"] })),
			),
		).toBe("TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER")
		expect(
			boundaryOf(() =>
				validateTocaHandoffGateReceipt(
					gate,
					target,
					receipt({
						established: CORRESPONDENCE_CONTRACT_ROWS.map((r) => (r === "D06" ? "D06=PARTIAL" : r)),
					}),
				),
			),
		).toBe("TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER")
	})

	it("rejects a contradictory NOT_ESTABLISHED roster and a FAIL marker beside PASS", () => {
		expect(
			boundaryOf(() =>
				validateTocaHandoffGateReceipt(
					gate,
					target,
					receipt({ established: CORRESPONDENCE_CONTRACT_ROWS, notEstablished: "D06" }),
				),
			),
		).toBe("TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER")
		expect(
			boundaryOf(() =>
				validateTocaHandoffGateReceipt(
					gate,
					target,
					receipt({ established: CORRESPONDENCE_CONTRACT_ROWS, extra: ["ROW_FAILED=L06"] }),
				),
			),
		).toBe("TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT")
	})

	it("rejects a STALE producer / typecheck-project / bridge-config digest and a missing nonce", () => {
		expect(
			boundaryOf(() =>
				validateTocaHandoffGateReceipt(
					gate,
					target,
					receipt({ established: CORRESPONDENCE_CONTRACT_ROWS, override: { GATE_SHA256: "0".repeat(64) } }),
				),
			),
		).toBe("TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT")
		expect(
			boundaryOf(() =>
				validateTocaHandoffGateReceipt(
					gate,
					target,
					receipt({
						established: CORRESPONDENCE_CONTRACT_ROWS,
						override: { TYPECHECK_PROJECT_SHA256: "1".repeat(64) },
					}),
				),
			),
		).toBe("TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT")
		expect(
			boundaryOf(() =>
				validateTocaHandoffGateReceipt(
					gate,
					target,
					receipt({ established: CORRESPONDENCE_CONTRACT_ROWS, override: { BRIDGE_CONFIG_SHA256: "2".repeat(64) } }),
				),
			),
		).toBe("TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT")
		const noNonce = receipt({ established: CORRESPONDENCE_CONTRACT_ROWS }).replace(/^INVOCATION_NONCE=.*\n/m, "")
		expect(boundaryOf(() => validateTocaHandoffGateReceipt(gate, target, noNonce))).toBe(
			"TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("the REGISTERED correspondence roster equals the ACT contract roster (independent expectation)", () => {
		// Independent expectation declared above from the ACT contract text.
		expect([...TOCA_HANDOFF_CORRESPONDENCE_ROW_IDS]).toEqual([...CORRESPONDENCE_CONTRACT_ROWS])
		expect([...gate.carriesRows]).toEqual([...CORRESPONDENCE_CONTRACT_ROWS])
		// Every row declares an obligation; a PARTIAL/COMPLETE row MUST name at
		// least one witness case identity, an UNWITNESSED row MUST name none.
		const bridgeSource = readFileSync(join(ROOT, TOCA_HANDOFF_BRIDGE), "utf8")
		for (const row of TOCA_HANDOFF_CORRESPONDENCE_ROWS) {
			expect(row.obligation.length).toBeGreaterThan(0)
			if (row.scope === "UNWITNESSED") {
				expect(row.cases.length).toBe(0)
			} else {
				expect(row.cases.length).toBeGreaterThan(0)
			}
			for (const c of row.cases) {
				// the declared case identity must ACTUALLY EXIST as a test title
				// in the canonical composed-witness bridge source
				expect(bridgeSource.includes(c)).toBe(true)
			}
		}
	})

	it("PRODUCER CONTROL: case identity index rejects wrong-file same-title, duplicate, skipped and missing cases", () => {
		const canonical = join(ROOT, TOCA_HANDOFF_BRIDGE)
		const title = TOCA_HANDOFF_CORRESPONDENCE_ROWS[0]!.cases[0]!
		const good = [{ title, fullName: `ACT-C5 — composed > ${title}`, status: "passed" }]

		// positive control: canonical file + exact title in fullName + passed
		const ok = buildCaseIndex([{ name: canonical, assertions: good }], canonical)
		expect(ok.passed.has(title)).toBe(true)
		expect(ok.nonCanonicalFiles).toHaveLength(0)
		expect(ok.duplicates).toHaveLength(0)

		// wrong file with the SAME title is NOT evidence
		const other = buildCaseIndex([{ name: "/tmp/other.test.ts", assertions: good }], canonical)
		expect(other.passed.has(title)).toBe(false)
		expect(other.nonCanonicalFiles).toEqual(["/tmp/other.test.ts"])

		// duplicate identity in the canonical bridge is reported
		const dup = buildCaseIndex([{ name: canonical, assertions: [...good, ...good] }], canonical)
		expect(dup.duplicates).toContain(title)

		// skipped and failed assertions do not establish a row
		const skipped = buildCaseIndex(
			[{ name: canonical, assertions: [{ title, fullName: `x > ${title}`, status: "skipped" }] }],
			canonical,
		)
		expect(skipped.passed.has(title)).toBe(false)
		const failed = buildCaseIndex(
			[{ name: canonical, assertions: [{ title, fullName: `x > ${title}`, status: "failed" }] }],
			canonical,
		)
		expect(failed.passed.has(title)).toBe(false)

		// a full name that does not carry the exact title is not the identity
		const wrongFull = buildCaseIndex(
			[{ name: canonical, assertions: [{ title, fullName: "x > some-other-case", status: "passed" }] }],
			canonical,
		)
		expect(wrongFull.passed.has(title)).toBe(false)

		// missing case: no assertions reported at all
		const missing = buildCaseIndex([{ name: canonical, assertions: [] }], canonical)
		expect(missing.passed.size).toBe(0)
	})

	it("CONTROL: a disposable SEMANTIC type error fails real checking while listing alone succeeds", () => {
		// TypeScript documents that `--listFilesOnly` STOPS processing; it can
		// therefore list a broken file without reporting its diagnostics. This
		// proves the two-run typecheck contract the producer depends on.
		const dir = mkdtempSync(join(tmpdir(), "toca-c5c5-tsc-"))
		writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true }, include: ["bad.ts"] }), "utf8")
		writeFileSync(join(dir, "bad.ts"), "export const n: number = \"not-a-number\"\n", "utf8")
		const tsc = join(ROOT, "node_modules/typescript/bin/tsc")
		const real = spawnSync(process.execPath, [tsc, "-p", join(dir, "tsconfig.json"), "--noEmit"], { encoding: "utf8" })
		const list = spawnSync(process.execPath, [tsc, "-p", join(dir, "tsconfig.json"), "--noEmit", "--listFilesOnly"], {
			encoding: "utf8",
		})
		expect(real.status).not.toBe(0)
		expect(`${real.stdout}${real.stderr}`).toContain("TS2322")
		expect(list.status).toBe(0)
		expect(`${list.stdout}${list.stderr}`).not.toContain("TS2322")
	})

	it("a nonzero producing child cannot be admitted even with a PASS receipt", () => {
		const dir = mkdtempSync(join(tmpdir(), "toca-c5c5-"))
		const runner = (g: { receiptName: string }, outDir: string) => {
			writeFileSync(join(outDir, g.receiptName), receipt({ established: CORRESPONDENCE_CONTRACT_ROWS }), "utf8")
			return { status: 3, signal: null, spawnFailed: false, out: "VTK_TOCA_HANDOFF_CORRESPONDENCE=PASS" }
		}
		expect(boundaryOf(() => executeTocaHandoffExternalGate(target, gate, dir, runner))).toBe(
			"TOCA_HANDOFF_EXTERNAL_GATE_EXECUTION",
		)
	})
})

describe("TOCA-C5-C3-C5 correction — model identity diagnostic is target-scoped", () => {
	const modelPath = join(ROOT, TOCA_HANDOFF_MODEL)

	it("the frozen committed-handoff identity matches the current model bytes", () => {
		expect(TOCA_HANDOFF_MODEL_SHA).toMatch(/^[0-9a-f]{64}$/)
		expect(checkRidModelIdentity(modelPath, TOCA_HANDOFF_MODEL_SHA, "TOCA_HANDOFF_MODEL_IDENTITY")).toBe(
			TOCA_HANDOFF_MODEL_SHA,
		)
	})

	it("a committed-handoff identity mismatch reports the committed-handoff boundary, not RID_TARGET_IDENTITY", () => {
		const dir = mkdtempSync(join(tmpdir(), "toca-identity-"))
		const tampered = join(dir, "tampered-model.dfy")
		writeFileSync(tampered, `${readFileSync(modelPath, "utf8")}\n// tampered\n`, "utf8")
		expect(
			boundaryOf(() => checkRidModelIdentity(tampered, TOCA_HANDOFF_MODEL_SHA, "TOCA_HANDOFF_MODEL_IDENTITY")),
		).toBe("TOCA_HANDOFF_MODEL_IDENTITY")
		// The incumbent RID target keeps its own boundary token by default.
		expect(boundaryOf(() => checkRidModelIdentity(tampered, VTK_RID_TARGET.modelSha256))).toBe("RID_TARGET_IDENTITY")
	})
})


// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-08-C7 W1 — REGISTERED COMPOSITE VTK-08 TARGET (`--target`).
//
// The C6 RED was: `--target vtk-08-completion-admission` exited 1 with
// `MANIFEST: unknown target`. The target is now REGISTERED and fails closed on
// every missing, failed, stale, malformed or unbound layer. Registration is
// reported separately from the qualification verdict: a registered target that
// cannot establish its mandatory roster must NEVER report a PASS.
// ---------------------------------------------------------------------------

describe("VTK-08-C7 W1 — the composite vtk-08-completion-admission target is REGISTERED and fails closed", () => {
	const target = VTK_08_COMPLETION_ADMISSION_TARGET
	const sha256Of = (rel: string): string => createHash("sha256").update(readFileSync(join(ROOT, rel))).digest("hex")
	const witnessGate = target.externalGates.find((g) => g.gateId === "witness-correspondence")!
	const modelGate = target.externalGates.find((g) => g.gateId === "model-mutation")!

	// ACT-CLINEMM-VTK-08-C8 W2 — a NAMED qualification subject, not forty zeroes.
	const SUBJECT = { head: "a".repeat(40), tree: "b".repeat(40) }
	const witnessReceipt = (
		opts: { dropCase?: string; dropKey?: string; override?: Record<string, string> } = {},
	): string => {
		const counts = target.witnessSuites
			.map((s) => `${s.suite.split("/").pop()}=${s.requiredCaseIds.length}/${s.requiredCaseIds.length}`)
			.join(",")
		const required = vtk08RequiredCaseRoster(target)
		let fields: Array<[string, string]> = [
			["VTK08C7_WITNESS_CORRESPONDENCE", "PASS"],
			["VTK08C7_MODEL_SHA256", target.modelSha256],
			["VTK08C7_GATE_SHA256", sha256Of(witnessGate.gate)],
			["VTK08C7_GATE", witnessGate.gate],
			["VTK08C7_WITNESS_ROSTER_DIGEST", vtk08WitnessRosterDigest(target)],
			["VTK08C7_WITNESS_SUITE_COUNTS", counts],
			["VTK08C7_WITNESS_REQUIRED_PASSED", `${required.length}/${required.length}`],
			["VTK08C7_WITNESS_REQUIRED_FAILED", "0"],
			["VTK08C7_WITNESS_TESTS_TOTAL", String(required.length)],
			["VTK08C7_WITNESS_TESTS_FAILED", "0"],
			["VTK08C7_WITNESS_VITEST_EXIT", "0"],
			["VTK08C7_WITNESS_SUBJECT_HEAD", SUBJECT.head],
			["VTK08C7_WITNESS_SUBJECT_TREE", SUBJECT.tree],
		]
		for (const id of required) {
			if (id === opts.dropCase) continue
			fields.push([`VTK08C7_CASE_${id.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}`, "PASS"])
		}
		if (opts.dropKey !== undefined) fields = fields.filter(([key]) => key !== opts.dropKey)
		for (const [k, v] of Object.entries(opts.override ?? {})) {
			const i = fields.findIndex(([key]) => key === k)
			if (i >= 0) fields[i] = [k, v]
			else fields.push([k, v])
		}
		return `${fields.map(([k, v]) => `${k}=${v}`).join("\n")}\n`
	}

	it("registration: exact target id, frozen C5 model identity, required layers and unique rosters", () => {
		expect(target.targetId).toBe("vtk-08-completion-admission")
		expect(target.modelSha256).toBe("d620d6ab5bfc2f29e916d746e0976a895352b13dc740ae8102721c94e243e0c6")
		expect(checkRidModelIdentity(join(ROOT, target.model), target.modelSha256, "VTK08_MODEL_IDENTITY")).toBe(
			target.modelSha256,
		)
		expect(target.requiredExternalGateIds).toEqual(["witness-correspondence", "model-mutation", "production-mutation"])
		for (const id of target.requiredExternalGateIds) {
			expect(target.externalGates.some((g) => g.gateId === id)).toBe(true)
		}
		expect(new Set(target.modelMutantIds).size).toBe(target.modelMutantIds.length)
		expect(new Set(target.productionMutantIds).size).toBe(target.productionMutantIds.length)
		const cases = vtk08RequiredCaseRoster(target)
		expect(new Set(cases).size).toBe(cases.length)
		expect(cases.length).toBe(33)
	})

	it("K07-control: a COMPLETE witness receipt bound to the expected subject is accepted and its digest returned", () => {
		const text = witnessReceipt()
		expect(validateVtk08GateReceipt(witnessGate, target, text, SUBJECT)).toBe(
			createHash("sha256").update(text, "utf8").digest("hex"),
		)
	})

	it("K02: a receipt observed for a DIFFERENT committed subject (head or tree) is refused", () => {
		const text = witnessReceipt()
		expect(
			boundaryOf(() =>
				validateVtk08GateReceipt(witnessGate, target, text, { head: "c".repeat(40), tree: SUBJECT.tree }),
			),
		).toBe("VTK08_SUBJECT_MISMATCH")
		expect(
			boundaryOf(() =>
				validateVtk08GateReceipt(witnessGate, target, text, { head: SUBJECT.head, tree: "d".repeat(40) }),
			),
		).toBe("VTK08_SUBJECT_MISMATCH")
	})

	it("K02: zero, malformed, UNAVAILABLE or ABSENT subject identities are refused", () => {
		for (const bad of ["0".repeat(40), "UNAVAILABLE", "not-a-sha"]) {
			expect(
				boundaryOf(() =>
					validateVtk08GateReceipt(
						witnessGate,
						target,
						witnessReceipt({ override: { VTK08C7_WITNESS_SUBJECT_HEAD: bad } }),
						SUBJECT,
					),
				),
			).toBe("VTK08_SUBJECT_IDENTITY")
		}
		expect(boundaryOf(() => vtk08ValidateSubjectIdentity("0".repeat(40), "HEAD"))).toBe("VTK08_SUBJECT_IDENTITY")
		expect(
			boundaryOf(() => validateVtk08GateReceipt(witnessGate, target, witnessReceipt({ dropKey: "VTK08C7_WITNESS_SUBJECT_TREE" }), SUBJECT)),
		).toBe("VTK08_SUBJECT_IDENTITY")
	})

	it("K05: a witness receipt with a non-zero runner exit or a short test total is refused", () => {
		expect(
			boundaryOf(() =>
				validateVtk08GateReceipt(witnessGate, target, witnessReceipt({ override: { VTK08C7_WITNESS_VITEST_EXIT: "1" } }), SUBJECT),
			),
		).toBe("VTK08_EXTERNAL_GATE_RECEIPT")
		expect(
			boundaryOf(() =>
				validateVtk08GateReceipt(witnessGate, target, witnessReceipt({ override: { VTK08C7_WITNESS_TESTS_TOTAL: "5" } }), SUBJECT),
			),
		).toBe("VTK08_WITNESS_CASE_ROSTER")
	})

	it("K01: a MISSING required witness case is refused as an unbound roster", () => {
		expect(boundaryOf(() => validateVtk08GateReceipt(witnessGate, target, witnessReceipt({ dropCase: "CP11b" })))).toBe(
			"VTK08_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("K05: a FAILED required case cannot ride a PASS marker", () => {
		expect(
			boundaryOf(() =>
				validateVtk08GateReceipt(witnessGate, target, witnessReceipt({ override: { VTK08C7_CASE_A01: "FAIL" } })),
			),
		).toBe("VTK08_EXTERNAL_GATE_RECEIPT")
	})

	it("K02: a STALE subject-bound roster digest is refused", () => {
		expect(
			boundaryOf(() =>
				validateVtk08GateReceipt(
					witnessGate,
					target,
					witnessReceipt({ override: { VTK08C7_WITNESS_ROSTER_DIGEST: "f".repeat(64) } }),
				),
			),
		).toBe("VTK08_EXTERNAL_GATE_RECEIPT")
	})

	it("K06: a forged self-reported suite roster does not satisfy the registered roster", () => {
		const forged = witnessReceipt({
			override: { VTK08C7_WITNESS_SUITE_COUNTS: "vtk08c2.mandatory-work-authority.discriminator.test.ts=4/4" },
		})
		expect(boundaryOf(() => validateVtk08GateReceipt(witnessGate, target, forged))).toBe("VTK08_WITNESS_CASE_ROSTER")
	})

	it("K05: a model-mutation receipt with a surviving variant cannot be a PASS layer", () => {
		const fields: Array<[string, string]> = [
			["VTK08C7_MODEL_MUTATION_LAYER", "PASS"],
			["VTK08C7_MODEL_SHA256", target.modelSha256],
			["VTK08C7_GATE_SHA256", sha256Of(modelGate.gate)],
			["VTK08C7_GATE", modelGate.gate],
			["VTK08C7_MODEL_MUTANT_IDS", target.modelMutantIds.join(",")],
			["VTK08C7_MODEL_MUTANTS_KILLED", "8/9"],
			["VTK08C7_MODEL_BASELINE", "PASS"],
			["VTK08C7_MODEL_RESTORED_BASELINE", "PASS"],
			["VTK08C7_DAFNY_VERSION", target.dafnyVersion],
			["VTK08C7_MODEL_SUBJECT_HEAD", SUBJECT.head],
			["VTK08C7_MODEL_SUBJECT_TREE", SUBJECT.tree],
		]
		expect(
			boundaryOf(() =>
				validateVtk08GateReceipt(modelGate, target, `${fields.map(([k, v]) => `${k}=${v}`).join("\n")}\n`),
			),
		).toBe("VTK08_EXTERNAL_GATE_RECEIPT")
	})

	// ACT-CLINEMM-VTK-08-C8 W2 — PRODUCTION-MUTATION receipt controls. These are
	// controlled validation fixtures; the canonical positive (K07) is a FRESH
	// real producer run through the target, never this fixture.
	const productionGate = target.externalGates.find((g) => g.gateId === "production-mutation")!
	const productionReceipt = (
		opts: { dropId?: string; dropKey?: string; override?: Record<string, string> } = {},
	): string => {
		const ids = target.productionMutantIds.filter((id) => id !== opts.dropId)
		let fields: Array<[string, string]> = [
			["VTK08C7_PRODUCTION_MUTATION_LAYER", "PASS"],
			["VTK08C7_MODEL_SHA256", target.modelSha256],
			["VTK08C7_GATE_SHA256", sha256Of(productionGate.gate)],
			["VTK08C7_GATE", productionGate.gate],
			["VTK08C7_PRODUCTION_MUTANT_IDS", ids.join(",")],
			["VTK08C7_PRODUCTION_MUTANTS_KILLED", `${ids.length}/${target.productionMutantIds.length}`],
			["VTK08C7_PRODUCTION_BASELINE", "PASS"],
			["VTK08C7_PRODUCTION_RESTORED_POSITIVE", "PASS"],
			["VTK08C7_PRODUCTION_SUBJECT_HEAD", SUBJECT.head],
			["VTK08C7_PRODUCTION_SUBJECT_TREE", SUBJECT.tree],
			["VTK08C7_PRODUCTION_DETAIL", "production-mutants-detail.txt"],
			["VTK08C7_PRODUCTION_DETAIL_SHA256", "e".repeat(64)],
		]
		if (opts.dropKey !== undefined) fields = fields.filter(([key]) => key !== opts.dropKey)
		for (const [k, v] of Object.entries(opts.override ?? {})) {
			const i = fields.findIndex(([key]) => key === k)
			if (i >= 0) fields[i] = [k, v]
			else fields.push([k, v])
		}
		return `${fields.map(([k, v]) => `${k}=${v}`).join("\n")}\n`
	}

	it("K07-control: a COMPLETE production receipt bound to the expected subject is accepted", () => {
		expect(validateVtk08GateReceipt(productionGate, target, productionReceipt(), SUBJECT)).toBe(
			createHash("sha256").update(productionReceipt(), "utf8").digest("hex"),
		)
	})

	it("K01: a production receipt MISSING the independently isolated per-job variant is refused", () => {
		expect(
			boundaryOf(() => validateVtk08GateReceipt(productionGate, target, productionReceipt({ dropId: "M07-per-job" }), SUBJECT)),
		).toBe("VTK08_EXTERNAL_GATE_RECEIPT")
	})

	it("K05/K06: a partial kill count or an unbound per-variant detail digest is refused", () => {
		expect(
			boundaryOf(() =>
				validateVtk08GateReceipt(
					productionGate,
					target,
					productionReceipt({ override: { VTK08C7_PRODUCTION_MUTANTS_KILLED: "8/9" } }),
					SUBJECT,
				),
			),
		).toBe("VTK08_EXTERNAL_GATE_RECEIPT")
		expect(
			boundaryOf(() =>
				validateVtk08GateReceipt(
					productionGate,
					target,
					productionReceipt({ override: { VTK08C7_PRODUCTION_DETAIL_SHA256: "not-a-digest" } }),
					SUBJECT,
				),
			),
		).toBe("VTK08_EXTERNAL_GATE_RECEIPT")
		expect(
			boundaryOf(() =>
				validateVtk08GateReceipt(
					productionGate,
					target,
					productionReceipt({ override: { VTK08C7_PRODUCTION_BASELINE: "FAIL" } }),
					SUBJECT,
				),
			),
		).toBe("VTK08_EXTERNAL_GATE_RECEIPT")
	})
})


describe("VTK-08-C7 W1 — the REGISTERED target's execution and dispatch fail closed", () => {
	const target = VTK_08_COMPLETION_ADMISSION_TARGET
	const witnessGate = target.externalGates.find((g) => g.gateId === "witness-correspondence")!

	it("K01: an ABSENT registered producer is refused, never skipped", () => {
		const dir = mkdtempSync(join(tmpdir(), "vtk08-absent-"))
		const absent = { ...witnessGate, gate: "tools/formal-verification/verification/vtk08c7.absent-producer.ts" }
		expect(boundaryOf(() => executeVtk08ExternalGate(target, absent, dir))).toBe("VTK08_REQUIRED_GATE_MISSING")
	})

	it("K05: a non-zero producing child cannot be admitted even with a PASS receipt", () => {
		const dir = mkdtempSync(join(tmpdir(), "vtk08-nonzero-"))
		const runner = (g: { receiptName: string }, outDir: string) => {
			writeFileSync(join(outDir, g.receiptName), "VTK08C7_WITNESS_CORRESPONDENCE=PASS\n", "utf8")
			return { status: 3, signal: null, spawnFailed: false, out: "VTK08C7_WITNESS_CORRESPONDENCE=PASS" }
		}
		expect(boundaryOf(() => executeVtk08ExternalGate(target, witnessGate, dir, runner))).toBe(
			"VTK08_EXTERNAL_GATE_EXECUTION",
		)
	})

	it("K03: a zero exit without a fresh receipt is refused", () => {
		const dir = mkdtempSync(join(tmpdir(), "vtk08-noreceipt-"))
		const runner = () => ({ status: 0, signal: null, spawnFailed: false, out: "VTK08C7_WITNESS_CORRESPONDENCE=PASS" })
		expect(boundaryOf(() => executeVtk08ExternalGate(target, witnessGate, dir, runner))).toBe(
			"VTK08_EXTERNAL_GATE_RECEIPT",
		)
	})

	it("the REGISTERED target is recognized by the REAL dispatch (no longer unknown) and fails closed", () => {
		// A non-empty run directory is a used evidence destination: the target is
		// reached, reports REGISTERED, and refuses BEFORE any producer runs.
		const dir = mkdtempSync(join(tmpdir(), "vtk08-dispatch-"))
		writeFileSync(join(dir, "occupied.txt"), "stale evidence\n", "utf8")
		const receiptPath = join(dir, "receipt.txt")
		const res = spawnSync(process.execPath, [join(GATE_DIR, "vtk-qualify.ts"), "--target", target.targetId], {
			cwd: ROOT,
			encoding: "utf8",
			env: { ...process.env, VTK08_RUN_OUT: dir, VTK08_RECEIPT_OUT: receiptPath },
		})
		const out = `${res.stdout ?? ""}${res.stderr ?? ""}`
		expect(out).toContain("VTK-08 completion-admission target qualification")
		expect(out).not.toContain("unknown target")
		expect(res.status).not.toBe(0)
		const receipt = readFileSync(receiptPath, "utf8")
		expect(receipt).toContain("VTK08_TARGET=REGISTERED")
		expect(receipt).toContain("VTK_CANONICAL_QUALIFICATION=FAIL")
		expect(receipt).toContain("FAILURE=VTK08_EVIDENCE_DESTINATION")
	})

	it("K08: an unknown target still fails with the incumbent MANIFEST boundary", () => {
		const res = spawnSync(process.execPath, [join(GATE_DIR, "vtk-qualify.ts"), "--target", "vtk-08-not-registered"], {
			cwd: ROOT,
			encoding: "utf8",
		})
		expect(res.status).toBe(1)
		expect(`${res.stdout ?? ""}${res.stderr ?? ""}`).toContain("MANIFEST: unknown target 'vtk-08-not-registered'")
	})
})


// ACT-CLINEMM-VTK-08-C8-C1 — K06 PRODUCTION-MUTATION DETAIL INTEGRITY.
//
// The production-mutation layer is admitted through the ACTUAL external-gate
// execution path (executeVtk08ExternalGate). Everything that is NOT K06 is held
// fixed and valid: the receipt carries a well-formed subject, every mandatory
// marker, the full registered variant roster, 9/9 kills, baseline and restored
// positive, and the injected producer fixture reports a controlled zero exit and
// writes its own deterministic detail bytes. Only the detail binding moves.
//
// SYNTHETIC validator controls (an injected producer fixture), NOT a new real
// mutation campaign: the canonical positive is a FRESH real producer run.
describe("ACT-CLINEMM-VTK-08-C8-C1 — K06: the production-mutation detail digest is recomputed from the ACTUAL artefact bytes", () => {
	const target = VTK_08_COMPLETION_ADMISSION_TARGET
	const productionGate = target.externalGates.find((g) => g.gateId === "production-mutation")!
	const SUBJECT = { head: "a".repeat(40), tree: "b".repeat(40) }
	const DETAIL = "production-mutants-detail.txt"
	const sha256Of = (rel: string): string => createHash("sha256").update(readFileSync(join(ROOT, rel))).digest("hex")
	const sha256Bytes = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex")

	// Deterministic producer detail bytes, INCLUDING the terminal newline the real
	// producer writes, so the digest covers the exact stored byte sequence.
	const detailBytes = (): Buffer =>
		Buffer.from(
			[
				"MODEL=tools/formal-verification/verification/vtk08c5.completion-admission-qualification.dfy",
				"BASELINE=PASS",
				"VARIANT M01 VERDICT=KILLED",
				"RESTORED=PASS",
			].join("\n") + "\n",
			"utf8",
		)

	const receiptText = (digest: string): string => {
		const fields: Array<[string, string]> = [
			["VTK08C7_PRODUCTION_MUTATION_LAYER", "PASS"],
			["VTK08C7_MODEL_SHA256", target.modelSha256],
			["VTK08C7_GATE_SHA256", sha256Of(productionGate.gate)],
			["VTK08C7_GATE", productionGate.gate],
			["VTK08C7_PRODUCTION_MUTANT_IDS", target.productionMutantIds.join(",")],
			[
				"VTK08C7_PRODUCTION_MUTANTS_KILLED",
				`${target.productionMutantIds.length}/${target.productionMutantIds.length}`,
			],
			["VTK08C7_PRODUCTION_BASELINE", "PASS"],
			["VTK08C7_PRODUCTION_RESTORED_POSITIVE", "PASS"],
			["VTK08C7_PRODUCTION_SUBJECT_HEAD", SUBJECT.head],
			["VTK08C7_PRODUCTION_SUBJECT_TREE", SUBJECT.tree],
			["VTK08C7_PRODUCTION_DETAIL", DETAIL],
			["VTK08C7_PRODUCTION_DETAIL_SHA256", digest],
		]
		return `${fields.map(([k, v]) => `${k}=${v}`).join("\n")}\n`
	}

	/** Run the ACTUAL production-layer acceptance path with an injected producer fixture. */
	const runLayer = (dir: string, receipt: string): string | null =>
		boundaryOf(() => {
			executeVtk08ExternalGate(target, productionGate, dir, () => {
				writeFileSync(join(dir, productionGate.receiptName), receipt, "utf8")
				return { status: 0, signal: null, spawnFailed: false, out: "SYNTHETIC-K06-FIXTURE" }
			})
		})




	it("K06-A: the actual detail bytes and their matching SHA-256 are ACCEPTED", () => {
		const dir = mkdtempSync(join(tmpdir(), "vtk08-k06-a-"))
		const bytes = detailBytes()
		writeFileSync(join(dir, DETAIL), bytes)
		expect(runLayer(dir, receiptText(sha256Bytes(bytes)))).toBeNull()
	})

	it("K06-B: a syntactically valid but WRONG 64-hex digest is REFUSED at the detail-integrity boundary", () => {
		const dir = mkdtempSync(join(tmpdir(), "vtk08-k06-b-"))
		const bytes = detailBytes()
		writeFileSync(join(dir, DETAIL), bytes)
		const correct = sha256Bytes(bytes)
		// Well-formed 64 hexadecimal characters, but NOT the digest of the artefact.
		const wrong = `${correct.startsWith("0") ? "1" : "0"}${correct.slice(1)}`
		expect(wrong).not.toBe(correct)
		expect(wrong).toMatch(/^[0-9a-f]{64}$/)
		expect(runLayer(dir, receiptText(wrong))).toBe("VTK08_PRODUCTION_DETAIL_INTEGRITY")
	})

	it("K06-C: a correct receipt with ONE detail byte mutated after hashing is REFUSED", () => {
		const dir = mkdtempSync(join(tmpdir(), "vtk08-k06-c-"))
		const bytes = detailBytes()
		const receipt = receiptText(sha256Bytes(bytes))
		const mutated = Buffer.from(bytes)
		mutated[0] = mutated[0] === 0x4d ? 0x4e : 0x4d
		writeFileSync(join(dir, DETAIL), mutated)
		expect(runLayer(dir, receipt)).toBe("VTK08_PRODUCTION_DETAIL_INTEGRITY")
	})

	it("K06-D: a correct receipt whose detail artefact is missing, not a regular file, or an escaping symlink is REFUSED", () => {
		const bytes = detailBytes()
		const receipt = receiptText(sha256Bytes(bytes))
		// absent artefact
		const missingDir = mkdtempSync(join(tmpdir(), "vtk08-k06-d-missing-"))
		expect(runLayer(missingDir, receipt)).toBe("VTK08_PRODUCTION_DETAIL_INTEGRITY")
		// wrong kind: a DIRECTORY at the registered detail path
		const dirKind = mkdtempSync(join(tmpdir(), "vtk08-k06-d-dir-"))
		mkdirSync(join(dirKind, DETAIL))
		expect(runLayer(dirKind, receipt)).toBe("VTK08_PRODUCTION_DETAIL_INTEGRITY")
		// symlink resolving OUTSIDE the invocation-owned output directory
		const outside = mkdtempSync(join(tmpdir(), "vtk08-k06-d-outside-"))
		writeFileSync(join(outside, DETAIL), bytes)
		const linkDir = mkdtempSync(join(tmpdir(), "vtk08-k06-d-link-"))
		symlinkSync(join(outside, DETAIL), join(linkDir, DETAIL))
		expect(runLayer(linkDir, receipt)).toBe("VTK08_PRODUCTION_DETAIL_INTEGRITY")
	})

	it("K06-E: changing ONLY the terminal newline is REFUSED", () => {
		const bytes = detailBytes()
		const withoutNewline = bytes.subarray(0, bytes.length - 1)
		// (1) receipt hashes the newline-terminated bytes; the file LOST the newline.
		const droppedDir = mkdtempSync(join(tmpdir(), "vtk08-k06-e-dropped-"))
		writeFileSync(join(droppedDir, DETAIL), withoutNewline)
		expect(runLayer(droppedDir, receiptText(sha256Bytes(bytes)))).toBe("VTK08_PRODUCTION_DETAIL_INTEGRITY")
		// (2) receipt hashes the newline-free bytes; the file still CARRIES it.
		const addedDir = mkdtempSync(join(tmpdir(), "vtk08-k06-e-added-"))
		writeFileSync(join(addedDir, DETAIL), bytes)
		expect(runLayer(addedDir, receiptText(sha256Bytes(withoutNewline)))).toBe("VTK08_PRODUCTION_DETAIL_INTEGRITY")
	})

	it("K06-F: restoring the original exact bytes and receipt is ACCEPTED again", () => {
		const dir = mkdtempSync(join(tmpdir(), "vtk08-k06-f-"))
		const bytes = detailBytes()
		const receipt = receiptText(sha256Bytes(bytes))
		// damage -> refuse, restore -> accept
		writeFileSync(join(dir, DETAIL), Buffer.from(`${bytes.toString("utf8")}\n`, "utf8"))
		expect(runLayer(dir, receipt)).toBe("VTK08_PRODUCTION_DETAIL_INTEGRITY")
		writeFileSync(join(dir, DETAIL), bytes)
		expect(runLayer(dir, receipt)).toBeNull()
	})
})

// ACT-CLINEMM-VTK-09-C2-C1-QUALIFICATION-INTEGRITY-CLOSURE-01 — K01..K10
// CRAFTED-HASH ADVERSARIAL CONTROLS for the VTK-09 production-mutation detail.
//
// Every control submits a COMPLETE, valid-shaped detail whose claimed SHA-256 is
// RECOMPUTED from its own bytes, so nothing is refused merely because a hash
// changed: only the ONE named property moves, and the ACTUAL exported validator
// (`vtk09VerifyProductionDetail`) must refuse it at the detail-integrity boundary.
// K01 is the untouched valid control and must be ACCEPTED.
const VTK09_FAILED_CASES: Record<string, readonly string[]> = {
	P01_EPOCH_FENCE_REMOVED: ["VTK09C1-F02", "VTK09C1-F03", "VTK09C1-F08"],
	P02_NEST_IDENTITY: ["VTK09C1-F02", "VTK09C1-F03", "VTK09C1-F08"],
	P03_REVERSE_ORDER: ["VTK09C1-F04", "VTK09C1-F05"],
	P04_CONSERVE_BROKEN: ["VTK09C1-F02", "VTK09C1-F03", "VTK09C1-F08"],
	P05_READFENCE_IDENTITY: ["VTK09C1-F09"],
	P06_READFENCE_EPOCH: ["VTK09C1-F07", "VTK09C1-F09", "VTK09C1-F11"],
	P07_REJECT_ALL: [
		"VTK09C1-F01", "VTK09C1-F02", "VTK09C1-F03", "VTK09C1-F04", "VTK09C1-F05", "VTK09C1-F06",
		"VTK09C1-F07", "VTK09C1-F08", "VTK09C1-F09", "VTK09C1-F10", "VTK09C1-F11",
	],
	P08_PROVENANCE_CORRUPT: ["VTK09C1-F08"],
	P09_OWNERSHIP_EPOCH_ADVANCE_REMOVED: ["VTK09C2-P02", "VTK09C2-P04", "VTK09C2-P05", "VTK09C2-P06"],
}

describe("ACT-CLINEMM-VTK-09-C2-C1 — K01..K10: crafted-hash production-detail integrity", () => {
	const target = VTK_09_PUBLICATION_FENCING_TARGET
	const DETAIL = "production-mutants-detail.txt"
	const sha256Bytes = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex")
	const roster = vtk08RequiredCaseRoster(target)

	/** The COMPLETE valid detail per the registered specs (the C2-observed failing sets). */
	const validLines = (): string[] => {
		const lines = ["BASELINE_EXIT=0", "BASELINE_FAILED=0", `BASELINE_TOTAL=${roster.length}`]
		for (const spec of VTK09_PRODUCTION_MUTANT_SPECS) {
			const failed = VTK09_FAILED_CASES[spec.id]
			if (failed === undefined) throw new Error(`no fixture failing set for ${spec.id}`)
			lines.push(
				`VARIANT ${spec.id} FILE=${spec.file}`,
				`VARIANT ${spec.id} DEFECT=${spec.defect}`,
				`VARIANT ${spec.id} MUTANT_SHA256=${"ab".repeat(32)}`,
				`VARIANT ${spec.id} DESIGNATED_CASE=${spec.designatedCase}`,
				`VARIANT ${spec.id} FAILED_CASES=${failed.join(",")}`,
				`VARIANT ${spec.id} EXIT=1`,
				`VARIANT ${spec.id} VERDICT=KILLED`,
			)
		}
		lines.push("RESTORED_EXIT=0", "RESTORED_FAILED=0", `RESTORED_TOTAL=${roster.length}`)
		return lines
	}

	/** Write the lines with a RECOMPUTED claimed digest, then run the ACTUAL validator. */
	const runDetail = (lines: readonly string[], outDir?: string): string | null => {
		const dir = outDir ?? mkdtempSync(join(tmpdir(), "vtk09-k-detail-"))
		const bytes = Buffer.from(`${lines.join("\n")}\n`, "utf8")
		if (outDir === undefined) writeFileSync(join(dir, DETAIL), bytes)
		const receipt = `VTK09C1_PRODUCTION_DETAIL_SHA256=${sha256Bytes(bytes)}\n`
		return boundaryOf(() => vtk09VerifyProductionDetail(dir, receipt, target))
	}
	const replaceLine = (lines: readonly string[], from: string, to: string): string[] =>
		lines.map((l) => (l === from ? to : l))

	it("K01: the complete valid detail with its matching recomputed digest is ACCEPTED", () => {
		expect(runDetail(validLines())).toBeNull()
	})

	it("K02: a missing, duplicate, extra or omitted VARIANT block/field is REFUSED", () => {
		const base = validLines()
		// (a) a mandatory field omitted from a registered block
		expect(runDetail(base.filter((l) => l !== "VARIANT P03_REVERSE_ORDER DEFECT=same-epoch ordering reversed"))).toBe(
			"VTK09_PRODUCTION_DETAIL_INTEGRITY",
		)
		// (b) a duplicate field inside a block
		const dupField = [...base]
		dupField.splice(dupField.indexOf("VARIANT P03_REVERSE_ORDER FILE=apps/vscode/src/sdk/published-task-state.ts"), 0, "VARIANT P03_REVERSE_ORDER DEFECT=second defect")
		expect(runDetail(dupField)).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
		// (c) an unregistered/extra mutant block
		expect(runDetail([...base, "VARIANT P99_EXTRA FILE=apps/vscode/src/sdk/published-task-state.ts"])).toBe(
			"VTK09_PRODUCTION_DETAIL_INTEGRITY",
		)
		// (d) a duplicate (non-contiguous) block for a registered mutant
		const dupBlock = [...base, "VARIANT P01_EPOCH_FENCE_REMOVED DEFECT=duplicate block"]
		expect(runDetail(dupBlock)).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
		// (e) a whole registered block omitted
		expect(runDetail(base.filter((l) => !l.startsWith("VARIANT P09_OWNERSHIP_EPOCH_ADVANCE_REMOVED ")))).toBe(
			"VTK09_PRODUCTION_DETAIL_INTEGRITY",
		)
	})

	it("K03: a duplicated or conflicting baseline/restoration scalar is REFUSED", () => {
		const base = validLines()
		expect(runDetail([...base, "BASELINE_EXIT=1"])).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
		expect(runDetail([...base, "BASELINE_EXIT=0"])).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
		expect(runDetail([...base, "RESTORED_FAILED=3"])).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
		expect(runDetail(replaceLine(base, "BASELINE_EXIT=0", "BASELINE_EXIT=00"))).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
	})
})


describe("ACT-CLINEMM-VTK-09-C2-C1 — K04..K07: semantic field contract of the production detail", () => {
	const target = VTK_09_PUBLICATION_FENCING_TARGET
	const DETAIL = "production-mutants-detail.txt"
	const sha256Bytes = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex")
	const roster = vtk08RequiredCaseRoster(target)
	const validLines = (): string[] => {
		const lines = ["BASELINE_EXIT=0", "BASELINE_FAILED=0", `BASELINE_TOTAL=${roster.length}`]
		for (const spec of VTK09_PRODUCTION_MUTANT_SPECS) {
			lines.push(
				`VARIANT ${spec.id} FILE=${spec.file}`,
				`VARIANT ${spec.id} DEFECT=${spec.defect}`,
				`VARIANT ${spec.id} MUTANT_SHA256=${"cd".repeat(32)}`,
				`VARIANT ${spec.id} DESIGNATED_CASE=${spec.designatedCase}`,
				`VARIANT ${spec.id} FAILED_CASES=${VTK09_FAILED_CASES[spec.id]!.join(",")}`,
				`VARIANT ${spec.id} EXIT=1`,
				`VARIANT ${spec.id} VERDICT=KILLED`,
			)
		}
		lines.push("RESTORED_EXIT=0", "RESTORED_FAILED=0", `RESTORED_TOTAL=${roster.length}`)
		return lines
	}
	const runDetail = (lines: readonly string[]): string | null => {
		const dir = mkdtempSync(join(tmpdir(), "vtk09-k-detail-"))
		const bytes = Buffer.from(`${lines.join("\n")}\n`, "utf8")
		writeFileSync(join(dir, DETAIL), bytes)
		const receipt = `VTK09C1_PRODUCTION_DETAIL_SHA256=${sha256Bytes(bytes)}\n`
		return boundaryOf(() => vtk09VerifyProductionDetail(dir, receipt, target))
	}
	const swap = (lines: readonly string[], from: string, to: string): string[] => lines.map((l) => (l === from ? to : l))

	it("K04: EXIT=0, empty, non-numeric or a non-semantic exit value is REFUSED", () => {
		const base = validLines()
		const original = "VARIANT P05_READFENCE_IDENTITY EXIT=1"
		for (const bad of ["EXIT=0", "EXIT=", "EXIT=abc", "EXIT=01", "EXIT=2", "EXIT=-1", "EXIT= 1"]) {
			expect(runDetail(swap(base, original, `VARIANT P05_READFENCE_IDENTITY ${bad}`))).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
		}
	})

	it("K05: a wrong or unregistered designated witness is REFUSED even when echoed in FAILED_CASES", () => {
		const base = validLines()
		// a REGISTERED witness that is not the registered designated case for P01
		const wrongRegistered = base.map((l) => {
			if (l === "VARIANT P01_EPOCH_FENCE_REMOVED DESIGNATED_CASE=VTK09C1-F02") return "VARIANT P01_EPOCH_FENCE_REMOVED DESIGNATED_CASE=VTK09C1-F05"
			if (l === "VARIANT P01_EPOCH_FENCE_REMOVED FAILED_CASES=VTK09C1-F02,VTK09C1-F03,VTK09C1-F08") return "VARIANT P01_EPOCH_FENCE_REMOVED FAILED_CASES=VTK09C1-F05"
			return l
		})
		expect(runDetail(wrongRegistered)).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
		// an UNREGISTERED witness echoed in the detail's own FAILED_CASES
		const bogus = base.map((l) => {
			if (l === "VARIANT P05_READFENCE_IDENTITY DESIGNATED_CASE=VTK09C1-F09") return "VARIANT P05_READFENCE_IDENTITY DESIGNATED_CASE=VTK09C1-F99"
			if (l === "VARIANT P05_READFENCE_IDENTITY FAILED_CASES=VTK09C1-F09") return "VARIANT P05_READFENCE_IDENTITY FAILED_CASES=VTK09C1-F99"
			return l
		})
		expect(runDetail(bogus)).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
	})

	it("K06: an incorrect target file or a malformed digest field is REFUSED", () => {
		const base = validLines()
		expect(
			runDetail(
				swap(
					base,
					"VARIANT P01_EPOCH_FENCE_REMOVED FILE=apps/vscode/src/sdk/published-task-state.ts",
					"VARIANT P01_EPOCH_FENCE_REMOVED FILE=apps/vscode/src/sdk/SdkController.ts",
				),
			),
		).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
		expect(
			runDetail(
				swap(
					base,
					`VARIANT P01_EPOCH_FENCE_REMOVED MUTANT_SHA256=${"cd".repeat(32)}`,
					"VARIANT P01_EPOCH_FENCE_REMOVED MUTANT_SHA256=not-a-digest",
				),
			),
		).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
	})

	it("K07: a non-KILLED verdict, a missing designated failing case or a bad baseline/restoration is REFUSED", () => {
		const base = validLines()
		expect(runDetail(swap(base, "VARIANT P02_NEST_IDENTITY VERDICT=KILLED", "VARIANT P02_NEST_IDENTITY VERDICT=SURVIVED"))).toBe(
			"VTK09_PRODUCTION_DETAIL_INTEGRITY",
		)
		expect(
			runDetail(swap(base, "VARIANT P05_READFENCE_IDENTITY FAILED_CASES=VTK09C1-F09", "VARIANT P05_READFENCE_IDENTITY FAILED_CASES=VTK09C1-F01")),
		).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
		expect(
			runDetail(
				swap(base, "VARIANT P05_READFENCE_IDENTITY FAILED_CASES=VTK09C1-F09", "VARIANT P05_READFENCE_IDENTITY FAILED_CASES=VTK09C1-F09,VTK09C1-F09"),
			),
		).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
		expect(runDetail(swap(base, "BASELINE_FAILED=0", "BASELINE_FAILED=2"))).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
		expect(runDetail(swap(base, "RESTORED_EXIT=0", "RESTORED_EXIT=1"))).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
		expect(runDetail(swap(base, `BASELINE_TOTAL=${roster.length}`, "BASELINE_TOTAL=17"))).toBe("VTK09_PRODUCTION_DETAIL_INTEGRITY")
	})
})


// K08/K09 — the ACTUAL production-mutation classifier must not confuse a
// process/test-infrastructure outcome with a semantic kill. These are the real
// exported classifier functions of the producer, not an imitation of the parser.
describe("ACT-CLINEMM-VTK-09-C2-C1 — K08/K09: authentic semantic failure at the production mutation producer", () => {
	const SUITE = "apps/vscode/src/sdk/__tests__/vtk09c1.lifecycle.witness.test.ts"
	const file = (assertions: unknown[]): unknown => ({ name: `/repo/${SUITE}`, assertionResults: assertions })
	const assertion = (title: string, status: string, failureMessages: string[] = []): unknown => ({
		title,
		status,
		failureMessages,
	})
	const base = (overrides: Record<string, unknown>): Record<string, unknown> => ({
		exitCode: 1,
		signal: null,
		spawnFailed: false,
		timedOut: false,
		report: { testResults: [file([assertion("VTK09C1-F02 — lower epoch rejected", "failed", ["AssertionError: expected true to be false"])])] },
		...overrides,
	})
	const classify = (run: Record<string, unknown>): string =>
		classifyProductionRun(run as never, "VTK09C1-F02", SUITE).verdict

	it("K08: a skipped/pending/nonexecuted, missing, ambiguous or wrong-suite designated case is NOT a kill", () => {
		expect(classify(base({ report: { testResults: [file([assertion("VTK09C1-F02 — lower epoch rejected", "skipped")])] } }))).toBe("NOT_EXECUTED")
		expect(classify(base({ report: { testResults: [file([assertion("VTK09C1-F02 — lower epoch rejected", "pending")])] } }))).toBe("NOT_EXECUTED")
		expect(classify(base({ report: { testResults: [file([assertion("VTK09C1-F02 — lower epoch rejected", "todo")])] } }))).toBe("NOT_EXECUTED")
		expect(classify(base({ report: { testResults: [file([assertion("VTK09C1-F03 — other case", "failed", ["AssertionError: x"])])] } }))).toBe(
			"NOT_EXECUTED",
		)
		expect(
			classify(
				base({
					report: {
						testResults: [
							file([
								assertion("VTK09C1-F02 — lower epoch rejected", "failed", ["AssertionError: x"]),
								assertion("VTK09C1-F02 — lower epoch rejected", "failed", ["AssertionError: x"]),
							]),
						],
					},
				}),
			),
		).toBe("NOT_EXECUTED")
		expect(
			classify(
				base({
					report: {
						testResults: [
							{
								name: "/repo/apps/vscode/src/sdk/__tests__/vtk09c2.superseded-identity.witness.test.ts",
								assertionResults: [assertion("VTK09C1-F02 — lower epoch rejected", "failed", ["AssertionError: x"])],
							},
						],
					},
				}),
			),
		).toBe("NOT_EXECUTED")
	})

	it("K09: a signal, timeout, spawn failure, absent status, unreadable report or non-assertion exception is NOT a kill", () => {
		expect(classify(base({ signal: "SIGTERM" }))).toBe("INFRASTRUCTURE_FAILURE")
		expect(classify(base({ timedOut: true }))).toBe("INFRASTRUCTURE_FAILURE")
		expect(classify(base({ spawnFailed: true }))).toBe("INFRASTRUCTURE_FAILURE")
		expect(classify(base({ exitCode: null }))).toBe("INFRASTRUCTURE_FAILURE")
		expect(classify(base({ report: null }))).toBe("INFRASTRUCTURE_FAILURE")
		expect(
			classify(
				base({
					report: {
						testResults: [
							file([assertion("VTK09C1-F02 — lower epoch rejected", "failed", ["TypeError: cannot read properties of undefined"])]),
						],
					},
				}),
			),
		).toBe("INFRASTRUCTURE_FAILURE")
		expect(
			classify(base({ report: { testResults: [file([assertion("VTK09C1-F02 — lower epoch rejected", "failed", [])])] } })),
		).toBe("INFRASTRUCTURE_FAILURE")
		expect(classify(base({ exitCode: 0 }))).toBe("INFRASTRUCTURE_FAILURE")
		expect(classify(base({ exitCode: 2 }))).toBe("INFRASTRUCTURE_FAILURE")
	})

	it("K09-POSITIVE: an authentic assertion failure at the semantic exit code IS the only kill", () => {
		const c = classifyProductionRun(base({}) as never, "VTK09C1-F02", SUITE)
		expect(c.verdict).toBe("KILLED")
		expect(c.failedCases).toEqual(["VTK09C1-F02"])
	})

	it("K08/K09-BASELINE: a skipped case, a non-zero exit or a wrong population is never a baseline positive", () => {
		const okReport = {
			testResults: [
				file([assertion("VTK09C1-F01 — a", "passed"), assertion("VTK09C1-F02 — b", "passed")]),
			],
		}
		const baseRun = { exitCode: 0, signal: null, spawnFailed: false, timedOut: false, report: okReport }
		expect(classifyProductionBaseline(baseRun as never, ["VTK09C1-F01", "VTK09C1-F02"]).ok).toBe(true)
		expect(classifyProductionBaseline({ ...baseRun, exitCode: 1 } as never, ["VTK09C1-F01", "VTK09C1-F02"]).ok).toBe(false)
		expect(classifyProductionBaseline({ ...baseRun, signal: "SIGSEGV" } as never, ["VTK09C1-F01", "VTK09C1-F02"]).ok).toBe(false)
		expect(
			classifyProductionBaseline(
				{
					...baseRun,
					report: { testResults: [file([assertion("VTK09C1-F01 — a", "passed"), assertion("VTK09C1-F02 — b", "skipped")])] },
				} as never,
				["VTK09C1-F01", "VTK09C1-F02"],
			).ok,
		).toBe(false)
		expect(classifyProductionBaseline(baseRun as never, ["VTK09C1-F01"]).ok).toBe(false)
	})
})


// W2 — PRODUCTION LIFECYCLE SOURCE-BINDING CLOSURE.
//
// Exact committed-subject custody conserves files DURING an invocation; it does
// not by itself detect a semantic change in the production declarations that
// supply an admitted premise. The bound identity roster therefore carries the
// load-bearing production files (SdkController.ts owns the real ownership-epoch
// transition, message-id-minter.ts owns the epoch it advances) and the ordinary
// qualification asserts the bound identity is UNCHANGED after every layer. These
// controls exercise the real snapshot and drift predicates.
describe("ACT-CLINEMM-VTK-09-C2-C1 W2 — the bound identity carries the lifecycle premises and detects drift", () => {
	const target = VTK_09_PUBLICATION_FENCING_TARGET
	const SdkController = "apps/vscode/src/sdk/SdkController.ts"
	const MessageIdMinter = "apps/vscode/src/sdk/message-id-minter.ts"
	const sha256Of = (rel: string): string => createHash("sha256").update(readFileSync(join(ROOT, rel))).digest("hex")

	it("W2-POSITIVE: the bound identity includes the epoch/lifecycle declaration files with their real digests", () => {
		const snap = vtk08IdentitySnapshot(target)
		expect(snap[SdkController]).toBe(sha256Of(SdkController))
		expect(snap[MessageIdMinter]).toBe(sha256Of(MessageIdMinter))
		expect(snap["apps/vscode/src/sdk/published-task-state.ts"]).toBe(sha256Of("apps/vscode/src/sdk/published-task-state.ts"))
		expect(snap["apps/vscode/src/sdk/control-seam/control-seam-authority.ts"]).toBe(
			sha256Of("apps/vscode/src/sdk/control-seam/control-seam-authority.ts"),
		)
		// the unchanged snapshot is NOT drift
		expect(boundaryOf(() => assertVtk08IdentityUnchanged(snap, vtk08IdentitySnapshot(target), "W2 positive"))).toBeNull()
	})

	it("W2-DRIFT: a semantic change to a bound lifecycle premise is detected as identity drift", () => {
		const before = vtk08IdentitySnapshot(target)
		for (const premise of [SdkController, MessageIdMinter]) {
			const after = { ...before, [premise]: "0".repeat(64) }
			expect(boundaryOf(() => assertVtk08IdentityUnchanged(before, after, `W2 drift ${premise}`))).toBe("VTK08_IDENTITY_DRIFT")
		}
	})

	it("W2-MISSING: a binding entry whose file is absent is refused, not silently skipped", () => {
		const broken = { ...target, bindingFiles: [...target.bindingFiles, "apps/vscode/src/sdk/__no-such-premise__.ts"] }
		expect(boundaryOf(() => vtk08IdentitySnapshot(broken))).toBe("VTK08_IDENTITY_BINDING")
	})
})

describe("ACT-CLINEMM-VTK-AA-01-C3-C4 W3 — canonical AA target registration and negative controls", () => {
	const target = VTK_AA_01_TARGET
	const subject = { head: "a".repeat(40), tree: "b".repeat(40) }

	it("AA01-REG: registers the AA target with all mandatory layers and rosters", () => {
		expect(target.targetId).toBe("vtk-aa-01-auto-approval-authority")
		expect(target.requiredExternalGateIds).toEqual([
			"formal-verify",
			"proof-mutation",
			"correspondence",
			"production-mutation",
		])
		expect(target.proofMutantIds.length).toBe(22)
		expect(target.productionMutantIds.length).toBeGreaterThan(0)
		expect(target.requiredRowIds).toContain("P01")
		expect(target.requiredRowIds).toContain("P16")
		expect(target.rosterRowIds).toContain("P15")
	})

	it("AA01-POSITIVE: a well-formed synthetic receipt is accepted for every registered layer", () => {
		for (const gate of target.externalGates) {
			const dir = mkdtempSync(join(tmpdir(), `aa01-gate-${gate.gateId}-`))
			const fixture = aa01SyntheticReceipt(gate, target, subject)
			if (fixture.detail !== undefined) writeFileSync(join(dir, fixture.detail.name), fixture.detail.bytes)
			for (const art of fixture.artifacts ?? []) writeFileSync(join(dir, art.name), art.bytes)
			// ACT-C7-C3-C2-C2: the correspondence layer is FAIL-CLOSED while the scope
			// adapter registry is incomplete, and its source roster binds committed
			// blobs at an independently supplied subject. The synthetic fixture (fake
			// subject, report-only scopes) is therefore REFUSED, never silently accepted.
			if (gate.gateId === "correspondence") {
				expect(boundaryOf(() => validateAa01GateReceipt(gate, target, fixture.text, subject, dir))).toBe(
					"AA01_DETAIL_INTEGRITY",
				)
				continue
			}
			expect(validateAa01GateReceipt(gate, target, fixture.text, subject, dir)).toMatch(/^[0-9a-f]{64}$/)
		}
	})

	it("AA01-POSITIVE: a wrong subject identity is rejected at the subject boundary", () => {
		const gate = target.externalGates.find((g) => g.gateId === "formal-verify")!
		const dir = mkdtempSync(join(tmpdir(), "aa01-gate-wrong-subject-"))
		const fixture = aa01SyntheticReceipt(gate, target, subject, { AA01_SUBJECT_HEAD: "c".repeat(40) })
		expect(boundaryOf(() => validateAa01GateReceipt(gate, target, fixture.text, subject, dir))).toBe(
			"AA01_SUBJECT_MISMATCH",
		)
	})

	it("AA01-NEGATIVE-CONTROLS: every adversarial control rejects at its intended boundary", () => {
		const work = mkdtempSync(join(tmpdir(), "aa01-controls-"))
		const results = runAa01AdversarialControls(target, work, subject)
		expect(results.length).toBeGreaterThan(20)
		expect(results.some((r) => r.startsWith("AA01_CONTROL_WRONG_SUBJECT_HEAD=REJECTED"))).toBe(true)
		expect(results.some((r) => r.startsWith("AA01_CONTROL_IDENTITY_DRIFT=REJECTED"))).toBe(true)
		expect(results).toContain("AA01_CONTROL_UNRELATED_TARGET_CONSERVED=ACCEPTED")
	})
})

describe("ACT-CLINEMM-VTK-AA-01-C3-C4-C1 W0 — independent required-coverage guard (P0-Q1 RED/GREEN)", () => {
	const target = VTK_AA_01_TARGET

	it("RED: the six-variant roster cannot satisfy the independent required proof-family contract", () => {
		const sixFamilies = ["M01", "M-CAUSAL", "M02", "M04", "M14", "M17", "M20", "M06", "M11", "M12", "M07"]
		const diag = diagnoseAa01RequiredCoverage(target, undefined, sixFamilies)
		expect(diag.ok).toBe(false)
		expect(diag.missingProofFamilies).toContain("M03")
		expect(diag.missingProofFamilies).toContain("M05")
		expect(diag.missingProofFamilies).toContain("M20b")
		expect(diag.missingProofFamilies).toContain("M21")
	})

	it("RED: the actual canonical target is NOT credited coverage from the static roster alone (ACT-C7-C2)", () => {
		// Structural preflight now validates the CONTRACT/registrations/permissible
		// dispositions and admits the actual producers without claiming coverage.
		const structural = diagnoseAa01StructuralCoverage(target)
		expect(structural.ok).toBe(true)
		expect(() => checkAa01RequiredLayers(target)).not.toThrow()
		// Executed coverage without accepted records still fails closed: the static
		// disposition map / roster alone earns ZERO family credit.
		const diag = diagnoseAa01RequiredCoverage(target)
		expect(diag.ok).toBe(false)
		expect(diag.missingProofFamilies.length).toBe(AA01C3C4C1_REQUIRED_PROOF_FAMILIES.length)
		expect(boundaryOf(() => assertAa01RequiredCoverage(target))).toBe("AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY")
	})

	it("RED: omitting one mandatory proof family from an otherwise-complete roster still rejects", () => {
		const allButOne = [
			"M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08", "M09", "M10",
			"M11", "M12", "M13", "M14", "M15", "M16", "M17", "M18", "M19", "M20",
			"M20b", "M-CAUSAL",
		]
		const diag = diagnoseAa01RequiredCoverage(target, undefined, allButOne)
		expect(diag.missingProofFamilies).toEqual(["M21"])
	})

	it("RED: omitting one mandatory scope row from the target is rejected with that row", () => {
		const withoutP08 = { ...target, requiredRowIds: target.requiredRowIds.filter((r) => r !== "P08") }
		const diag = diagnoseAa01RequiredCoverage(withoutP08, undefined, [
			"M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08", "M09", "M10",
			"M11", "M12", "M13", "M14", "M15", "M16", "M17", "M18", "M19", "M20",
			"M20b", "M21", "M-CAUSAL",
		])
		expect(diag.missingRows).toContain("P08")
		expect(diag.ok).toBe(false)
	})

	it("GREEN: a fully resolved coverage fixture is accepted by the same validator", () => {
		const fullFamilies = [
			"M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08", "M09", "M10",
			"M11", "M12", "M13", "M14", "M15", "M16", "M17", "M18", "M19", "M20",
			"M20b", "M21", "M-CAUSAL",
		]
		const resolved = AA01C3C4C1_PRODUCTION_DISPOSITIONS.map((d) => ({
			...d,
			disposition: d.protection === "RP-03-BLOCKED-ASK-SEPARATE"
				? ("ABSTRACT_ONLY_EXCLUSION" as const)
				: ("KILLED_CONCRETE_MUTANT" as const),
		}))
		const diag = diagnoseAa01RequiredCoverage(target, resolved, fullFamilies)
		expect(diag.ok).toBe(true)
		expect(() => assertAa01RequiredCoverage(target, resolved, fullFamilies)).not.toThrow()
	})
})

// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C1 W1 — CANONICAL PRODUCTION-REPORT JOIN.
// RED/GREEN controls for the integration between the isolated producer's raw
// Vitest reports and the canonical validator. The synthetic positive control is
// SCHEMA-VALID but synthetic only (never actual qualification).
describe("ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C1 W1 — canonical production-report join (RED/GREEN)", () => {
	const target = VTK_AA_01_TARGET
	const productionGate = target.externalGates.find((g) => g.gateId === "production-mutation")!
	const subject = { head: "a".repeat(40), tree: "b".repeat(40) }
	const sha256Bytes = (b: Buffer): string => createHash("sha256").update(b).digest("hex")
	const DETAIL = "production-mutants-detail.txt"
	type MutAssertion = { title: string; status: string; failureMessages: string[] }
	type MutReport = {
		numTotalTests: number
		numPassedTests: number
		numFailedTests: number
		numPendingTests: number
		success: boolean
		testResults: Array<{ name: string; status: string; message: string; assertionResults: MutAssertion[] }>
	}

	/** Write a synthetic positive fixture into a fresh dir and return its parts. */
	const build = (): { dir: string; text: string; detail: string } => {
		const dir = mkdtempSync(join(tmpdir(), "aa01-w1-"))
		const fixture = aa01SyntheticReceipt(productionGate, target, subject)
		writeFileSync(join(dir, fixture.detail!.name), fixture.detail!.bytes)
		for (const art of fixture.artifacts ?? []) writeFileSync(join(dir, art.name), art.bytes)
		return { dir, text: fixture.text, detail: fixture.detail!.bytes.toString("utf8") }
	}

	/** Locate the report file bound to an alias from the detail ARTIFACT rows. */
	const artifactFile = (detail: string, alias: string): string => {
		for (const line of detail.split("\n")) {
			const m = /^ARTIFACT (\S+) file=(\S+) sha256=[0-9a-f]{64}$/.exec(line)
			if (m !== null && m[1] === alias) return m[2]!
		}
		throw new Error(`no artifact alias ${alias}`)
	}

	/** Rewrite a raw report (mutating assertions) and re-derive counters + success. */
	const rewriteReport = (
		dir: string,
		detail: string,
		alias: string,
		mutate: (assertions: MutAssertion[]) => void,
	): { file: string; sha: string } => {
		const file = artifactFile(detail, alias)
		const report = JSON.parse(readFileSync(join(dir, file), "utf8")) as MutReport
		for (const tr of report.testResults) mutate(tr.assertionResults)
		let total = 0
		let failed = 0
		let passed = 0
		let pending = 0
		for (const tr of report.testResults) {
			for (const a of tr.assertionResults) {
				total += 1
				if (a.status === "failed") failed += 1
				else if (a.status === "passed") passed += 1
				else pending += 1
			}
			tr.status = failed === 0 ? "passed" : "failed"
		}
		report.numTotalTests = total
		report.numFailedTests = failed
		report.numPassedTests = passed
		report.numPendingTests = pending
		report.success = failed === 0
		const bytes = Buffer.from(`${JSON.stringify(report)}\n`, "utf8")
		writeFileSync(join(dir, file), bytes)
		return { file, sha: sha256Bytes(bytes) }
	}

	/** Replace the digest of an artifact alias in the detail and rewrite the detail. */
	const redetail = (dir: string, detail: string, alias: string, newSha: string): string => {
		const out = detail.split("\n").map((line) => {
			const m = /^ARTIFACT (\S+) file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
			if (m !== null && m[1] === alias) return `ARTIFACT ${alias} file=${m[2]} sha256=${newSha}`
			return line
		})
		const bytes = Buffer.from(out.join("\n"), "utf8")
		writeFileSync(join(dir, DETAIL), bytes)
		return sha256Bytes(bytes)
	}

	/** Recompute the detail digest carried by the receipt. */
	const withDetailSha = (text: string, detailSha: string): string =>
		text.replace(/^AA01C3C4_PRODUCTION_DETAIL_SHA256=.*$/m, `AA01C3C4_PRODUCTION_DETAIL_SHA256=${detailSha}`)

	const accept = (dir: string, text: string): string | null =>
		boundaryOf(() => validateAa01GateReceipt(productionGate, target, text, subject, dir))

	const specOf = (id: string): (typeof AA01C3C4_PRODUCTION_VARIANTS)[number] =>
		AA01C3C4_PRODUCTION_VARIANTS.find((v) => v.id === id)!

	it("GREEN: schema-valid synthetic positive control is accepted by the same validator", () => {
		const { dir, text } = build()
		expect(accept(dir, text)).toBeNull()
	})

	// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1: CROSS-PACKAGE SOURCE BINDING.
	// The synthetic positive control (all registered variants, including the
	// bound cross-package PM-M09) must be accepted; any unobserved / main-dist
	// import binding must be refused with AA01_SOURCE_BINDING.
	const rewriteTrace = (
		dir: string,
		detail: string,
		alias: string,
		mutate: (records: Array<{ role?: string; path?: string; sha256?: string }>) => void,
	): string => {
		const file = artifactFile(detail, alias)
		const parsed = JSON.parse(readFileSync(join(dir, file), "utf8")) as {
			records: Array<{ role?: string; path?: string; sha256?: string }>
		}
		mutate(parsed.records)
		const bytes = Buffer.from(`${JSON.stringify(parsed)}\n`, "utf8")
		writeFileSync(join(dir, file), bytes)
		return redetail(dir, detail, alias, sha256Bytes(bytes))
	}

	it("GREEN: the bound cross-package variant PM-M09 is admitted ONLY with its loader trace + BINDING rows", () => {
		const { detail } = build()
		expect(specOf("PM-M09").vitestConfig).toBe("apps/vscode/vitest.config.aa01-agents-source.ts")
		expect(detail).toMatch(/^BINDING phase=baseline-act-clinemm-vtk-aa-01-c3-c3-c3-c1\.p09-readmission\.host\.test\.ts config=/m)
		expect(detail).toMatch(/^BINDING phase=variant-PM-M09-mutant loaded role=runtime file=sdk\/packages\/agents\/src\/agent-runtime\.ts sha256=[0-9a-f]{64}$/m)
		expect(detail).toMatch(/^ARTIFACT TRACE:variant-PM-M09-mutant file=pm-synthetic-variant-PM-M09-mutant-load-trace\.json sha256=[0-9a-f]{64}$/m)
	})

	it("RED: a bound variant whose loader trace loads the AUTHORITATIVE (non-worktree) runtime is refused", () => {
		const { dir, text, detail } = build()
		const detailSha = rewriteTrace(dir, detail, "TRACE:variant-PM-M09-mutant", (records) => {
			for (const r of records) {
				if (r.role === "runtime") r.path = `/main-checkout/${"sdk/packages/agents/src/agent-runtime.ts"}`
			}
		})
		expect(accept(dir, withDetailSha(text, detailSha))).toBe("AA01_SOURCE_BINDING")
	})

	it("RED: a bound variant whose loader trace loads the prebuilt dist runtime identity is refused", () => {
		const { dir, text, detail } = build()
		const detailSha = rewriteTrace(dir, detail, "TRACE:baseline-act-clinemm-vtk-aa-01-c3-c3-c3-c1.p09-readmission.host.test.ts", (records) => {
			records.push({ role: "escape", path: "/repo/sdk/packages/agents/dist/index.js", sha256: "3".repeat(64) })
		})
		expect(accept(dir, withDetailSha(text, detailSha))).toBe("AA01_SOURCE_BINDING")
	})

	it("RED: a loader trace with a runtime digest that is not the phase's expected source digest is refused", () => {
		const { dir, text, detail } = build()
		const detailSha = rewriteTrace(dir, detail, "TRACE:variant-PM-M09-mutant", (records) => {
			for (const r of records) {
				if (r.role === "runtime") r.sha256 = "4".repeat(64)
			}
		})
		expect(accept(dir, withDetailSha(text, detailSha))).toBe("AA01_SOURCE_BINDING")
	})

	it("RED: dropping the BINDING identity row for a bound phase is refused (fail closed)", () => {
		const { dir, text, detail } = build()
		const out = detail
			.split("\n")
			.filter((line) => !line.startsWith("BINDING phase=restore-"))
		const bytes = Buffer.from(out.join("\n"), "utf8")
		writeFileSync(join(dir, DETAIL), bytes)
		expect(accept(dir, withDetailSha(text, sha256Bytes(bytes)))).toBe("AA01_SOURCE_BINDING")
	})

	it("RED: a BINDING row naming an unregistered config is refused", () => {
		const { dir, text, detail } = build()
		const out = detail
			.split("\n")
			.map((line) =>
				line.startsWith("BINDING phase=variant-PM-M09-mutant config=")
					? line.replace("config=apps/vscode/vitest.config.aa01-agents-source.ts", "config=apps/vscode/vitest.config.ts")
					: line,
			)
		const bytes = Buffer.from(out.join("\n"), "utf8")
		writeFileSync(join(dir, DETAIL), bytes)
		expect(accept(dir, withDetailSha(text, sha256Bytes(bytes)))).toBe("AA01_SOURCE_BINDING")
	})

	// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2: SUITE-LEVEL SOURCE BINDING.
	// A mixed P09 roster (host-source coordinator mutation PM-M05 + agents
	// runtime mutation PM-M09) is bound by the REGISTERED SUITE. Both variants
	// run under the same registered binding config; the host-source variant
	// must still load the FROZEN runtime digest while only the runtime mutant
	// loads its recomputed mutant digest. These controls are synthetic only.
	const subsetIds = ["PM-M05", "PM-M09"] as const
	const combined = { ...target, productionMutantIds: [...subsetIds] }
	const combinedGate = {
		...productionGate,
		markers: productionGate.markers.map((m) => {
			if (m.startsWith("AA01C3C4_PRODUCTION_MUTANT_IDS=")) return `AA01C3C4_PRODUCTION_MUTANT_IDS=${subsetIds.join(",")}`
			if (m.startsWith("AA01C3C4_PRODUCTION_MUTANTS_KILLED=")) return `AA01C3C4_PRODUCTION_MUTANTS_KILLED=${subsetIds.length}/${subsetIds.length}`
			return m
		}),
	}
	const buildFor = (): { dir: string; text: string; detail: string } => {
		const dir = mkdtempSync(join(tmpdir(), "aa01-w1-suite-"))
		const fixture = aa01SyntheticReceipt(combinedGate, combined, subject)
		writeFileSync(join(dir, fixture.detail!.name), fixture.detail!.bytes)
		for (const art of fixture.artifacts ?? []) writeFileSync(join(dir, art.name), art.bytes)
		return { dir, text: fixture.text, detail: fixture.detail!.bytes.toString("utf8") }
	}
	const acceptCombined = (dir: string, text: string): string | null =>
		boundaryOf(() => validateAa01GateReceipt(combinedGate, combined, text, subject, dir))

	it("GREEN: combined PM-M05/PM-M09 under ONE suite-level source binding is accepted", () => {
		const { dir, text, detail } = buildFor()
		// both variants share the P09 suite and every bound phase binds the same config
		expect(detail).toMatch(/^BINDING phase=variant-PM-M05-mutant config=apps\/vscode\/vitest\.config\.aa01-agents-source\.ts config_sha256=[0-9a-f]{64}/m)
		expect(detail).toMatch(/^BINDING phase=variant-PM-M09-mutant config=apps\/vscode\/vitest\.config\.aa01-agents-source\.ts config_sha256=[0-9a-f]{64}/m)
		// host-source PM-M05 loads the FROZEN runtime digest; PM-M09 the mutant digest
		expect(detail).toMatch(/^BINDING phase=variant-PM-M05-mutant loaded role=runtime file=sdk\/packages\/agents\/src\/agent-runtime\.ts sha256=[0-9a-f]{64}$/m)
		expect(detail).toMatch(/^ARTIFACT TRACE:variant-PM-M05-mutant file=pm-synthetic-variant-PM-M05-mutant-load-trace\.json sha256=[0-9a-f]{64}$/m)
		expect(acceptCombined(dir, text)).toBeNull()
	})

	it("RED: a host-mutant phase (PM-M05) importing a WRONG runtime digest is still refused", () => {
		const { dir, text, detail } = buildFor()
		const detailSha = rewriteTrace(dir, detail, "TRACE:variant-PM-M05-mutant", (records) => {
			for (const r of records) {
				if (r.role === "runtime") r.sha256 = "5".repeat(64)
			}
		})
		expect(acceptCombined(dir, withDetailSha(text, detailSha))).toBe("AA01_SOURCE_BINDING")
	})

	it("GREEN: the real producer row format (BASELINE/RESTORED ... skipped=0 ...) is parsed", () => {
		const { detail } = build()
		expect(detail).toMatch(/^BASELINE suite=\S+ exit=0 failed=0 skipped=0 PASS$/m)
		expect(detail).toMatch(/^RESTORED suite=\S+ exit=0 failed=0 skipped=0 PASS$/m)
	})

	it("RED→GREEN: rehashed mutant report whose DESIGNATED assertion PASSED is refused", () => {
		const { dir, text, detail } = build()
		const variant = target.productionMutantIds[0]!
		const spec = specOf(variant)
		const alias = `REPORT:variant-${variant}-mutant`
		const rewritten = rewriteReport(dir, detail, alias, (assertions) => {
			for (const a of assertions) if (designatedMatches(a.title, spec.designatedCase)) a.status = "passed"
		})
		const detailSha = redetail(dir, detail, alias, rewritten.sha)
		expect(accept(dir, withDetailSha(text, detailSha))).toBe("AA01_DETAIL_INTEGRITY")
	})

	it("RED→GREEN: rehashed mutant report whose DESIGNATED assertion is SKIPPED is refused", () => {
		const { dir, text, detail } = build()
		const variant = target.productionMutantIds[0]!
		const spec = specOf(variant)
		const alias = `REPORT:variant-${variant}-mutant`
		const rewritten = rewriteReport(dir, detail, alias, (assertions) => {
			for (const a of assertions) {
				if (designatedMatches(a.title, spec.designatedCase)) {
					a.status = "skipped"
					a.failureMessages = []
				}
			}
		})
		const detailSha = redetail(dir, detail, alias, rewritten.sha)
		expect(accept(dir, withDetailSha(text, detailSha))).toBe("AA01_DETAIL_INTEGRITY")
	})

	it("RED→GREEN: rehashed mutant report where an UNRELATED case failed (designated PASS) is refused", () => {
		const { dir, text, detail } = build()
		const variant = target.productionMutantIds[0]!
		const spec = specOf(variant)
		const alias = `REPORT:variant-${variant}-mutant`
		const rewritten = rewriteReport(dir, detail, alias, (assertions) => {
			let marked = false
			for (const a of assertions) {
				if (designatedMatches(a.title, spec.designatedCase)) {
					a.status = "passed"
					a.failureMessages = []
				} else if (!marked) {
					marked = true
					a.status = "failed"
					a.failureMessages = ["AssertionError: unrelated control failed"]
				}
			}
		})
		const detailSha = redetail(dir, detail, alias, rewritten.sha)
		expect(accept(dir, withDetailSha(text, detailSha))).toBe("AA01_DETAIL_INTEGRITY")
	})

	it("RED→GREEN: a placeholder synthetic report is refused when the detail claims a kill", () => {
		const { dir, text, detail } = build()
		const variant = target.productionMutantIds[0]!
		const alias = `REPORT:variant-${variant}-mutant`
		const file = artifactFile(detail, alias)
		const bytes = Buffer.from('{"synthetic":true}\n', "utf8")
		writeFileSync(join(dir, file), bytes)
		const detailSha = redetail(dir, detail, alias, sha256Bytes(bytes))
		expect(accept(dir, withDetailSha(text, detailSha))).toBe("AA01_DETAIL_INTEGRITY")
	})

	it("RED→GREEN: a baseline report missing a REQUIRED second designated case of a shared suite is refused", () => {
		const { dir, text, detail } = build()
		const shared = specOf("PM-M01")
		const base = shared.suite.split("/").pop()!
		const alias = `REPORT:baseline-${base}`
		const file = artifactFile(detail, alias)
		const report = JSON.parse(readFileSync(join(dir, file), "utf8")) as MutReport
		const tr = report.testResults[0]!
		const drop = tr.assertionResults.findIndex((a) => designatedMatches(a.title, "E01-A-NEG"))
		expect(drop).toBeGreaterThanOrEqual(0)
		tr.assertionResults.splice(drop, 1)
		let total = 0
		for (const r of report.testResults) {
			for (const a of r.assertionResults) {
				void a
				total += 1
			}
		}
		report.numTotalTests = total
		report.numPassedTests = total
		report.numFailedTests = 0
		report.numPendingTests = 0
		report.success = true
		const bytes = Buffer.from(`${JSON.stringify(report)}\n`, "utf8")
		writeFileSync(join(dir, file), bytes)
		const detailSha = redetail(dir, detail, alias, sha256Bytes(bytes))
		expect(accept(dir, withDetailSha(text, detailSha))).toBe("AA01_DETAIL_INTEGRITY")
	})

	it("RED→GREEN: a wrong actual SUBJECT in the detail (receipt unchanged) is refused", () => {
		const { dir, text, detail } = build()
		const wrong = detail.replace(/^SUBJECT_HEAD=.*$/m, `SUBJECT_HEAD=${"c".repeat(40)}`)
		const bytes = Buffer.from(wrong, "utf8")
		writeFileSync(join(dir, DETAIL), bytes)
		expect(accept(dir, withDetailSha(text, sha256Bytes(bytes)))).toBe("AA01_DETAIL_INTEGRITY")
	})

	it("RED→GREEN: a wrong recorded RUN identity in the receipt is refused", () => {
		const { dir, text } = build()
		expect(accept(dir, text.replace(/^AA01C3C4_PM_RUN_ID=.*$/m, "AA01C3C4_PM_RUN_ID=otherrun"))).toBe(
			"AA01_DETAIL_INTEGRITY",
		)
	})

	it("RED→GREEN: an empty/whitespace discriminator token cannot support a kill", () => {
		const spec = specOf("PM-M04")
		const report = {
			numTotalTests: 1,
			numFailedTests: 1,
			numPassedTests: 0,
			numPendingTests: 0,
			success: false,
			testResults: [
				{
					name: `/.worktrees/aa01c3c4-pm-r/${spec.suite}`,
					status: "failed",
					message: "",
					assertionResults: [
						{
							title: `${spec.designatedCase} synthetic`,
							status: "failed",
							failureMessages: [`AssertionError: ${(spec.expectedTokens ?? [])[0]}`],
						},
					],
				},
			],
		}
		const run = { exit: 1, signal: null, timedOut: false, report: report as never }
		expect(classifyKill(run, { ...spec, expectedTokens: ["   "], runId: "r" }).killed).toBe(false)
		expect(classifyKill(run, { ...spec, expectedTokens: [], runId: "r" }).killed).toBe(false)
		expect(classifyKill(run, { ...spec, runId: "r" }).killed).toBe(true)
	})

	it("interpreter negatives: placeholder schema, prefix collision, wrong worktree bind", () => {
		expect(validateReportSchema(parseVitestReport('{"synthetic":true}'))).toMatchObject({ ok: false })
		expect(designatedMatches("R16-20: other", "R16-2")).toBe(false)
		expect(designatedMatches("E01-A-NEG manual", "E01-A")).toBe(false)
		expect(designatedMatches("R16-2: delayed", "R16-2:")).toBe(true)
		expect(suiteFileResolvesUnder("/x/apps/vscode/a.test.ts", "apps/vscode/a.test.ts", "run1")).toBe(false)
		expect(
			suiteFileResolvesUnder("/x/.worktrees/aa01c3c4-pm-run1/apps/vscode/a.test.ts", "apps/vscode/a.test.ts", "run1"),
		).toBe(true)
	})
})

// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1 — RP-13 PM-M19 canonical adapter
// regression: the canonical validator accepts a SCOPED M19 receipt built from
// the synthetic REAL-FORMAT fixture and rejects each semantic negative.
describe("ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1 — canonical M19 admission (RED/GREEN)", () => {
	const productionGate = VTK_AA_01_TARGET.externalGates.find((g) => g.gateId === "production-mutation")!
	const target = { ...VTK_AA_01_TARGET, productionMutantIds: ["PM-M19"] }
	const subject = { head: "a".repeat(40), tree: "b".repeat(40) }
	const DETAIL = "production-mutants-detail.txt"
	const sha256Bytes = (b: Buffer): string => createHash("sha256").update(b).digest("hex")
	type MutAssertion = { title: string; status: string; failureMessages: string[] }
	type MutReport = {
		numTotalTests: number
		numPassedTests: number
		numFailedTests: number
		numPendingTests: number
		success: boolean
		testResults: Array<{ name: string; status: string; message: string; assertionResults: MutAssertion[] }>
	}
	type Fixture = { dir: string; text: string; detail: string }
	const build = (): Fixture => {
		const dir = mkdtempSync(join(tmpdir(), "aa01-m19-"))
		const fixture = aa01SyntheticReceipt(productionGate, target, subject)
		writeFileSync(join(dir, fixture.detail!.name), fixture.detail!.bytes)
		for (const art of fixture.artifacts ?? []) writeFileSync(join(dir, art.name), art.bytes)
		return { dir, text: fixture.text, detail: fixture.detail!.bytes.toString("utf8") }
	}
	// Predecessor scoped-replay pattern (ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1):
	// the invocation supplies the scoped set; markers that name the FULL roster
	// are canonicalised to the invocation's scoped set. Order/set never widens.
	const scopedGate = {
		...productionGate,
		markers: productionGate.markers.map((m) =>
			m.startsWith("AA01C3C4_PRODUCTION_MUTANT_IDS=")
				? "AA01C3C4_PRODUCTION_MUTANT_IDS=PM-M19"
				: m.startsWith("AA01C3C4_PRODUCTION_MUTANTS_KILLED=")
					? "AA01C3C4_PRODUCTION_MUTANTS_KILLED=1/1"
					: m,
		),
	}
	const accept = (dir: string, text: string): string | null =>
		boundaryOf(() => validateAa01GateReceipt(scopedGate, target, text, subject, dir))
	const artifactFile = (detail: string, alias: string): string => {
		for (const line of detail.split("\n")) {
			const m = /^ARTIFACT (\S+) file=(\S+) sha256=[0-9a-f]{64}$/.exec(line)
			if (m !== null && m[1] === alias) return m[2]!
		}
		throw new Error(`no artifact alias ${alias}`)
	}
	const withDetail = (fx: Fixture, lines: string[]): string => {
		const bytes = Buffer.from(lines.join("\n"), "utf8")
		writeFileSync(join(fx.dir, DETAIL), bytes)
		return fx.text.replace(/^AA01C3C4_PRODUCTION_DETAIL_SHA256=.*$/m, `AA01C3C4_PRODUCTION_DETAIL_SHA256=${sha256Bytes(bytes)}`)
	}
	const rewriteArtifact = (fx: Fixture, file: string, bytes: Buffer): string => {
		writeFileSync(join(fx.dir, file), bytes)
		const newSha = sha256Bytes(bytes)
		const lines = fx.detail.split("\n").map((line) => {
			const m = /^ARTIFACT (\S+) file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
			return m !== null && m[2] === file ? `ARTIFACT ${m[1]} file=${file} sha256=${newSha}` : line
		})
		return withDetail(fx, lines)
	}
	const rewriteVariantReport = (fx: Fixture, mutate: (assertions: MutAssertion[]) => void): string => {
		const file = artifactFile(fx.detail, "REPORT:variant-PM-M19-mutant")
		const report = JSON.parse(readFileSync(join(fx.dir, file), "utf8")) as MutReport
		for (const tr of report.testResults) mutate(tr.assertionResults)
		let total = 0
		let failed = 0
		let passed = 0
		let pending = 0
		for (const tr of report.testResults) {
			for (const a of tr.assertionResults) {
				total += 1
				if (a.status === "failed") failed += 1
				else if (a.status === "passed") passed += 1
				else pending += 1
			}
			tr.status = failed === 0 ? "passed" : "failed"
		}
		report.numTotalTests = total
		report.numFailedTests = failed
		report.numPassedTests = passed
		report.numPendingTests = pending
		report.success = failed === 0
		return rewriteArtifact(fx, file, Buffer.from(`${JSON.stringify(report)}\n`, "utf8"))
	}
	const editLine = (fx: Fixture, prefix: string, edit: (line: string) => string): string =>
		withDetail(
			fx,
			fx.detail.split("\n").map((line) => (line.startsWith(prefix) ? edit(line) : line)),
		)

	it("GREEN: a scoped PM-M19 canonical receipt from the real-format fixture is accepted", () => {
		const fx = build()
		expect(accept(fx.dir, fx.text)).toBeNull()
	})

	it("RED: M19 variant / report omissions and designated pass/skip/unrelated-failure are refused", () => {
		const om = build()
		const noVariant = withDetail(
			om,
			om.detail.split("\n").filter((l) => !l.startsWith("VARIANT PM-M19 ")),
		)
		expect(accept(om.dir, noVariant)).not.toBeNull()
		const rep = build()
		const noReport = withDetail(
			rep,
			rep.detail.split("\n").filter((l) => !l.startsWith("ARTIFACT REPORT:variant-PM-M19-mutant ")),
		)
		expect(accept(rep.dir, noReport)).not.toBeNull()
		const pass = build()
		expect(
			accept(
				pass.dir,
				rewriteVariantReport(pass, (as) => {
					for (const a of as) {
						a.status = "passed"
						a.failureMessages = []
					}
				}),
			),
		).not.toBeNull()
		const skip = build()
		expect(
			accept(
				skip.dir,
				rewriteVariantReport(skip, (as) => {
					const d = as.find((a) => a.title.startsWith("QP-3"))
					if (d) {
						d.status = "skipped"
						d.failureMessages = []
					}
				}),
			),
		).not.toBeNull()
		const unrel = build()
		expect(
			accept(
				unrel.dir,
				rewriteVariantReport(unrel, (as) => {
					for (const a of as) if (a.title.startsWith("QP-3")) { a.status = "passed"; a.failureMessages = [] }
					const other = as.find((a) => a.title.startsWith("QP-1"))
					if (other) {
						other.status = "failed"
						other.failureMessages = ["AssertionError: unrelated"]
					}
				}),
			),
		).not.toBeNull()
	})

	it("RED: host drift, reducer/config/suite/run mismatch and an omitted join are refused (rehashed detail)", () => {
		const hostDrift = build()
		expect(
			accept(
				hostDrift.dir,
				editLine(hostDrift, "RP13_PHASE phase=baseline-", (l) =>
					l.replace(/host_artifact_sha256=[0-9a-f]{64}/, `host_artifact_sha256=${"9".repeat(64)}`),
				),
			),
		).not.toBeNull()
		const reducer = build()
		expect(
			accept(
				reducer.dir,
				editLine(reducer, "RP13_PHASE phase=variant-PM-M19-mutant ", (l) =>
					l.replace(/reducer_sha256=[0-9a-f]{64}/, `reducer_sha256=${"8".repeat(64)}`),
				),
			),
		).not.toBeNull()
		const config = build()
		expect(
			accept(
				config.dir,
				editLine(config, "RP13_PHASE phase=restore-", (l) =>
					l.replace(/config_sha256=[0-9a-f]{64}/, `config_sha256=${"7".repeat(64)}`),
				),
			),
		).not.toBeNull()
		const suite = build()
		expect(
			accept(
				suite.dir,
				editLine(suite, "RP13_PHASE phase=baseline-", (l) =>
					l.replace(/suite_sha256=[0-9a-f]{64}/, `suite_sha256=${"6".repeat(64)}`),
				),
			),
		).not.toBeNull()
		const hostRun = build()
		expect(
			accept(
				hostRun.dir,
				editLine(hostRun, "RP13_HOST ", (l) => l.replace(/head=[0-9a-f]{40}/, `head=${"c".repeat(40)}`)),
			),
		).not.toBeNull()
		const join = build()
		const noJoin = withDetail(
			join,
			join.detail
				.split("\n")
				.filter((l) => !(l.startsWith("RP13_JOIN phase=baseline-") && l.includes("consumer_role=M_YES "))),
		)
		expect(accept(join.dir, noJoin)).not.toBeNull()
	})
})

// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C2 — CANONICAL GUARD/EXCLUSION ADMISSION
// AND EXECUTED COVERAGE. Every fixture below is a SYNTHETIC TEST FIXTURE
// (labelled as a test); it is never actual qualification evidence.
describe("ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C2 — non-mutant protection admission + executed coverage (RED/GREEN)", () => {
	const target = VTK_AA_01_TARGET
	const subject = { head: "a".repeat(40), tree: "b".repeat(40) }
	const SPECS = AA01C3C4C1_NON_MUTANT_PROTECTIONS
	const shaOf = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex")
	const readRel = (p: string): Buffer => readFileSync(join(ROOT, p))
	const PRODUCER = "tools/formal-verification/verification/aa01c3c4c1.non-mutant-protections.produce.ts"
	const REGISTRY = "tools/formal-verification/verification/aa01c3c4c1.non-mutant-protections.ts"
	const MODEL = "tools/formal-verification/verification/aa01.auto-approval-authority.dfy"
	type SpecLike = (typeof SPECS)[number]
	interface SynthReport {
		numTotalTests: number
		numPassedTests: number
		numFailedTests: number
		numPendingTests: number
		numTodoTests: number
		success: boolean
		testResults: Array<{
			name: string
			status: string
			message: string
			assertionResults: Array<{
				ancestorTitles: string[]
				fullName: string
				status: string
				title: string
				failureMessages: string[]
			}>
		}>
	}
	const stemOf = (spec: SpecLike): string =>
		spec.protection.startsWith("RP-08") ? "rp08" : spec.protection.startsWith("RP-14") ? "rp14" : "rp03"
	const reportFor = (spec: SpecLike, mutate?: (r: SynthReport) => void): Buffer => {
		const titles: string[] = spec.requiredCases.map((id) => `${id} synthetic required case`)
		for (let i = titles.length; i < spec.suiteTotal; i++) titles.push(`SYN-FILLER-${i} synthetic filler`)
		const report: SynthReport = {
			numTotalTests: spec.suiteTotal,
			numPassedTests: spec.suiteTotal,
			numFailedTests: 0,
			numPendingTests: 0,
			numTodoTests: 0,
			success: true,
			testResults: [
				{
					name: `/.worktrees/synthetic/${spec.witnessSuite}`,
					status: "passed",
					message: "",
					assertionResults: titles.map((t) => ({
						ancestorTitles: ["synthetic"],
						fullName: `synthetic ${t}`,
						status: "passed",
						title: t,
						failureMessages: [],
					})),
				},
			],
		}
		mutate?.(report)
		return Buffer.from(`${JSON.stringify(report)}\n`, "utf8")
	}
	const eventFor = (
		spec: SpecLike,
		runId: string,
		subj: { head: string; tree: string },
		mutate?: (ev: Record<string, unknown>) => void,
	): Buffer => {
		let ev: Record<string, unknown>
		if (spec.eventRole === "rp08-event") {
			ev = {
				scopeId: "RP08-PENDING-CONSERVATION",
				proofFamily: "M08",
				runId,
				subject: { ...subj, trackedClean: true },
				cases: [
					{
						caseId: "RP08-1",
						verdict: "GREEN",
						events: [{ seq: 1 }, { seq: 2 }],
						counts: {
							mAdmissions: 1,
							aAdmissions: 1,
							executorInvocations: 2,
							preSettlementClaimed: 0,
							preSettlementRuntimeTurnsStarted: 1,
						},
						identities: {
							m: { approvalRequestId: "apv1.synthetic.m" },
							a: { approvalRequestId: "apv1.synthetic.a" },
						},
					},
					{ caseId: "RP08-2", verdict: "GREEN", events: [{ seq: 1 }], counts: { mAdmissions: 0 }, identities: {} },
				],
			}
		} else if (spec.eventRole === "rp14-effect") {
			ev = {
				scopeId: "RP14-FRESH-OCCURRENCE-ADMISSIBLE",
				proofFamily: "M20b",
				runId,
				subject: subj,
				cases: spec.requiredCases.map((caseId) => ({
					caseId,
					verdict: "GREEN",
					effects: { ...(spec.requiredEffects?.[caseId] ?? {}) },
					identities: { aApprovalRequestId: "apv1.synthetic.a", bApprovalRequestId: "apv1.synthetic.b" },
				})),
			}
		} else {
			ev = {
				scope_id: "SP-S02-BARRIER",
				run_id: runId,
				subject: subj,
				ordered_observations: [
					{ sequence: 2, stage: "barrier-before-availability-write", availability: "seatbelt-experimental" },
					{ sequence: 3, stage: "barrier-after-availability-write", availability: null },
					{ sequence: 4, stage: "manager-start-entry", mandatorySeatbeltExecutionOnContext: true },
					{ sequence: 5, stage: "manager-outcome", prepares: 0, supervisors: 0, resultContainsRefusal: true },
				],
				counts: { prepares: 0, supervisors: 0, managerStarts: 1 },
			}
		}
		mutate?.(ev)
		return Buffer.from(`${JSON.stringify(ev, null, "\t")}\n`, "utf8")
	}

	interface SynthOpts {
		runId?: string
		subj?: { head: string; tree: string }
		mutateReport?: (protection: string, r: SynthReport) => void
		mutateEvent?: (protection: string, ev: Record<string, unknown>) => void
		mutateDetail?: (lines: string[]) => string[]
		mutateReceipt?: (lines: string[]) => string[]
	}

	const build = (opts?: SynthOpts): { dir: string; receipt: string; detail: string } => {
		const runId = opts?.runId ?? "c7c2synth01"
		const subj = opts?.subj ?? subject
		const dir = mkdtempSync(join(tmpdir(), "aa01-c7c2-"))
		const headLines: string[] = [`RUN=${runId}`, `SUBJECT_HEAD=${subj.head}`, `SUBJECT_TREE=${subj.tree}`, `GATE=${PRODUCER}`]
		const artifactLines: string[] = []
		const put = (name: string, bytes: Buffer): { name: string; sha: string } => {
			writeFileSync(join(dir, name), bytes)
			return { name, sha: shaOf(bytes) }
		}
		for (const spec of SPECS) {
			const stem = stemOf(spec)
			const reportFile = put(
				`nm-${runId}-${stem}-report.json`,
				reportFor(spec, opts?.mutateReport ? (r) => opts.mutateReport!(spec.protection, r) : undefined),
			)
			const logFile = put(`nm-${runId}-${stem}.log`, Buffer.from(`synthetic log for ${spec.protection}\n`, "utf8"))
			const eventFile = put(
				`nm-${runId}-${stem}-event.json`,
				eventFor(spec, runId, subj, opts?.mutateEvent ? (ev) => opts.mutateEvent!(spec.protection, ev) : undefined),
			)
			headLines.push(
				`PROTECTION ${spec.protection} DISPOSITION=${spec.disposition} FAMILIES=${spec.proofFamilies.join(",")}`,
				`RECORD ${spec.protection} SUITE=${spec.witnessSuite} CONFIG=${spec.suiteConfig} SUITE_SHA256=${shaOf(readRel(spec.witnessSuite))} CONFIG_SHA256=${shaOf(readRel(spec.suiteConfig))} TOTAL=${spec.suiteTotal}`,
				...spec.requiredCases.map((c) => `CASE ${spec.protection} id=${c} status=passed`),
				...spec.governingSources.map((s) => `SOURCE ${spec.protection} file=${s.file} sha256=${shaOf(readRel(s.file))}`),
			)
			artifactLines.push(
				`ARTIFACT REPORT:${spec.protection} file=${reportFile.name} sha256=${reportFile.sha}`,
				`ARTIFACT LOG:${spec.protection} file=${logFile.name} sha256=${logFile.sha}`,
				`ARTIFACT EVENT:${spec.protection} file=${eventFile.name} sha256=${eventFile.sha}`,
			)
		}
		let lines = [...headLines, ...artifactLines]
		if (opts?.mutateDetail) lines = opts.mutateDetail(lines)
		const detailBytes = Buffer.from(`${lines.join("\n")}\n`, "utf8")
		writeFileSync(join(dir, "non-mutant-detail.txt"), detailBytes)
		let receiptLines = [
			"AA01C3C4C1_NON_MUTANT_RECORDS=PASS",
			`AA01C3C4C1_NON_MUTANT_GATE=${PRODUCER}`,
			`AA01C3C4C1_NON_MUTANT_GATE_SHA256=${shaOf(readRel(PRODUCER))}`,
			`AA01C3C4C1_NON_MUTANT_REGISTRY_SHA256=${shaOf(readRel(REGISTRY))}`,
			`AA01C3C4C1_NON_MUTANT_MODEL_SHA256=${shaOf(readRel(MODEL))}`,
			`AA01C3C4C1_NON_MUTANT_RUN_ID=${runId}`,
			`AA01C3C4C1_NON_MUTANT_SUBJECT_HEAD=${subj.head}`,
			`AA01C3C4C1_NON_MUTANT_SUBJECT_TREE=${subj.tree}`,
			`AA01C3C4C1_NON_MUTANT_PROTECTIONS=${SPECS.map((s) => s.protection).join(",")}`,
			`AA01C3C4C1_NON_MUTANT_FAMILIES=${SPECS.flatMap((s) => [...s.proofFamilies]).join(",")}`,
			"AA01C3C4C1_NON_MUTANT_DETAIL=non-mutant-detail.txt",
			`AA01C3C4C1_NON_MUTANT_DETAIL_SHA256=${shaOf(detailBytes)}`,
		]
		if (opts?.mutateReceipt) receiptLines = opts.mutateReceipt(receiptLines)
		const receipt = `${receiptLines.join("\n")}\n`
		writeFileSync(join(dir, "non-mutant-receipt.txt"), receipt, "utf8")
		return { dir, receipt, detail: detailBytes.toString("utf8") }
	}

	const allConcreteKills = (): Array<{ variantId: string; designatedCase: string; families: string[] }> =>
		AA01C3C4_PRODUCTION_VARIANTS.map((v) => ({
			variantId: v.id,
			designatedCase: v.designatedCase,
			families: [...v.families],
		}))
	it("GREEN: canonically validated guard/exclusion records earn EXACTLY their five family identities", () => {
		expect([AA01C3C4C1_RP08_EVENT_ENV, AA01C3C4C1_RP14_EFFECT_ENV, AA01C3C4C1_RP03_BARRIER_ENV]).toEqual([
			"AA01C3C4C2_RP08_EVENT_OUT",
			"AA01C3C4C1_RP14_EFFECT_OUT",
			"AA01C5_SP_S02_BARRIER_OUT",
		])
		const f = build()
		const result = validateAa01NonMutantRecords(f.dir, subject)
		expect(result.records.map((r) => r.protection).sort()).toEqual(SPECS.map((s) => s.protection).sort())
		expect([...result.families].sort()).toEqual(["M03", "M08", "M13", "M20b", "M21"])
		const coverage = deriveAa01ExecutedCoverage({ target, concreteKills: [], nonMutantRecords: result.records })
		expect(coverage.creditedFamilies).toEqual(["M03", "M08", "M13", "M20b", "M21"])
		expect([...coverage.creditedGuards].sort()).toEqual(["RP-08-PENDING-CONSERVATION", "RP-14-FRESH-OCCURRENCE-ADMISSIBLE"])
		expect(coverage.creditedExclusions).toEqual(["RP-03-BLOCKED-ASK-SEPARATE"])
		expect(coverage.missingFamilies.length).toBe(AA01C3C4C1_REQUIRED_PROOF_FAMILIES.length - 5)
	})

	it("RED: omitting each record loses exactly its family identities; static roster alone earns ZERO", () => {
		const f = build()
		const all = validateAa01NonMutantRecords(f.dir, subject).records
		const without = (p: string) => all.filter((r) => r.protection !== p)
		const c1 = deriveAa01ExecutedCoverage({ target, concreteKills: [], nonMutantRecords: without("RP-08-PENDING-CONSERVATION") })
		expect(c1.missingFamilies).toContain("M08")
		expect(c1.creditedFamilies).toContain("M20b")
		const c2 = deriveAa01ExecutedCoverage({ target, concreteKills: [], nonMutantRecords: without("RP-14-FRESH-OCCURRENCE-ADMISSIBLE") })
		expect(c2.missingFamilies).toContain("M20b")
		const c3 = deriveAa01ExecutedCoverage({ target, concreteKills: [], nonMutantRecords: without("RP-03-BLOCKED-ASK-SEPARATE") })
		expect([...c3.missingFamilies].sort()).toEqual(expect.arrayContaining(["M03", "M13", "M21"]))
		const none = deriveAa01ExecutedCoverage({ target, concreteKills: [], nonMutantRecords: [] })
		expect(none.creditedFamilies).toEqual([])
		expect(none.creditedProtections).toEqual([])
		const omitted = build({
			mutateDetail: (lines) => lines.filter((l) => !l.includes("RP-14-FRESH-OCCURRENCE-ADMISSIBLE")),
		})
		expect(boundaryOf(() => validateAa01NonMutantRecords(omitted.dir, subject))).toBe("AA01_NON_MUTANT_DETAIL")
	})
	it("RED: wrong subject/run, skipped/missing case, fabricated effect or identity, omitted control are refused", () => {
		const f = build()
		expect(boundaryOf(() => validateAa01NonMutantRecords(f.dir, { head: "c".repeat(40), tree: subject.tree }))).toBe(
			"AA01_SUBJECT_MISMATCH",
		)
		const historicRun = build({
			mutateReceipt: (l) => l.map((x) => (x.startsWith("AA01C3C4C1_NON_MUTANT_RUN_ID=") ? "AA01C3C4C1_NON_MUTANT_RUN_ID=rp08run1" : x)),
		})
		expect(boundaryOf(() => validateAa01NonMutantRecords(historicRun.dir, subject))).toBe("AA01_NON_MUTANT_RECEIPT")
		const skipped = build({
			mutateReport: (protection, r) => {
				if (!protection.startsWith("RP-14")) return
				const a = r.testResults[0]!.assertionResults.find((x) => x.title.startsWith("A09-10 "))!
				a.status = "skipped"
				r.numPendingTests = 1
				r.numPassedTests -= 1
			},
		})
		expect(boundaryOf(() => validateAa01NonMutantRecords(skipped.dir, subject))).toBe("AA01_NON_MUTANT_REPORT")
		const missingCase = build({
			mutateReport: (protection, r) => {
				if (!protection.startsWith("RP-14")) return
				const a = r.testResults[0]!.assertionResults.find((x) => x.title.startsWith("A09-12 "))!
				a.title = "SYN-RENAMED-12 filler"
			},
		})
		expect(boundaryOf(() => validateAa01NonMutantRecords(missingCase.dir, subject))).toBe("AA01_NON_MUTANT_REPORT")
		const noHardDeny = build({
			mutateReport: (protection, r) => {
				if (!protection.startsWith("RP-03")) return
				const a = r.testResults[0]!.assertionResults.find((x) => x.title.startsWith("X04-4 "))!
				a.title = "SYN-RENAMED-X filler"
			},
		})
		expect(boundaryOf(() => validateAa01NonMutantRecords(noHardDeny.dir, subject))).toBe("AA01_NON_MUTANT_REPORT")
		const omitRp082 = build({
			mutateEvent: (protection, ev) => {
				if (!protection.startsWith("RP-08")) return
				ev.cases = (ev.cases as Array<Record<string, unknown>>).filter((c) => c.caseId !== "RP08-2")
			},
		})
		expect(boundaryOf(() => validateAa01NonMutantRecords(omitRp082.dir, subject))).toBe("AA01_NON_MUTANT_EFFECT")
		const fabricatedCount = build({
			mutateEvent: (protection, ev) => {
				if (!protection.startsWith("RP-08")) return
				;((ev.cases as Array<Record<string, unknown>>)[0]!.counts as Record<string, unknown>).executorInvocations = 3
			},
		})
		expect(boundaryOf(() => validateAa01NonMutantRecords(fabricatedCount.dir, subject))).toBe("AA01_NON_MUTANT_EFFECT")
		const forgedIdentity = build({
			mutateEvent: (protection, ev) => {
				if (!protection.startsWith("RP-08")) return
				const ids = (ev.cases as Array<Record<string, unknown>>)[0]!.identities as Record<string, Record<string, string>>
				ids.a!.approvalRequestId = ids.m!.approvalRequestId!
			},
		})
		expect(boundaryOf(() => validateAa01NonMutantRecords(forgedIdentity.dir, subject))).toBe("AA01_NON_MUTANT_EFFECT")
		const swappedFresh = build({
			mutateEvent: (protection, ev) => {
				if (!protection.startsWith("RP-14")) return
				const c = (ev.cases as Array<Record<string, unknown>>).find((x) => x.caseId === "A09-12")!
				;(c.effects as Record<string, unknown>).freshBAdmissions = 0
			},
		})
		expect(boundaryOf(() => validateAa01NonMutantRecords(swappedFresh.dir, subject))).toBe("AA01_NON_MUTANT_EFFECT")
		const noBarrierRefusal = build({
			mutateEvent: (protection, ev) => {
				if (!protection.startsWith("RP-03")) return
				const o = (ev.ordered_observations as Array<Record<string, unknown>>).find((x) => x.stage === "manager-outcome")!
				o.resultContainsRefusal = false
			},
		})
		expect(boundaryOf(() => validateAa01NonMutantRecords(noBarrierRefusal.dir, subject))).toBe("AA01_NON_MUTANT_EFFECT")
		const extraProtection = build({
			mutateDetail: (lines) => [...lines, "PROTECTION RP-01-CONTEXT-LOSS DISPOSITION=VERIFIED_ACTUAL_GUARD FAMILIES=M01,M-CAUSAL"],
		})
		expect(boundaryOf(() => validateAa01NonMutantRecords(extraProtection.dir, subject))).toBe("AA01_NON_MUTANT_DETAIL")
	})
	it("W1.5 RED→GREEN: an independent production invocation run must match the non-mutant RUN (foreign-run record refused even after rehash)", () => {
		const f = build({ runId: "c7c3c2run1" })
		const accepted = validateAa01NonMutantRecords(f.dir, subject, "c7c3c2run1")
		expect(accepted.runId).toBe("c7c3c2run1")
		expect(accepted.receiptSha256).toHaveLength(64)
		expect(accepted.detailSha256).toHaveLength(64)
		expect(boundaryOf(() => validateAa01NonMutantRecords(f.dir, subject, "foreignrun"))).toBe(
			"AA01_NON_MUTANT_RUN_MISMATCH",
		)
		// a fully self-consistent REHASHED foreign-run record (detail RUN == receipt RUN
		// == foreignrun, detail digest re-derived) is still refused by the INDEPENDENT
		// expected production invocation run — the record's own receipt cannot self-approve.
		const g = build({
			runId: "c7c3c2run1",
			mutateDetail: (lines) => lines.map((l) => (l === "RUN=c7c3c2run1" ? "RUN=foreignrun" : l)),
			mutateReceipt: (l) =>
				l.map((x) => (x.startsWith("AA01C3C4C1_NON_MUTANT_RUN_ID=") ? "AA01C3C4C1_NON_MUTANT_RUN_ID=foreignrun" : x)),
		})
		expect(boundaryOf(() => validateAa01NonMutantRecords(g.dir, subject, "c7c3c2run1"))).toBe(
			"AA01_NON_MUTANT_RUN_MISMATCH",
		)
	})
	it("RED: illegal generic guard/exclusion, foreign ownership and missing RP-15..19 variants are refused", () => {
		const guardRp01 = AA01C3C4C1_PRODUCTION_DISPOSITIONS.map((d) =>
			d.protection === "RP-01-CONTEXT-LOSS" ? { ...d, disposition: "VERIFIED_ACTUAL_GUARD" as const, variants: [] } : d,
		)
		expect(boundaryOf(() => assertAa01StructuralCoverage(target, guardRp01))).toBe("AA01_REQUIRED_COVERAGE_ILLEGAL_DISPOSITION")
		const absRp02 = AA01C3C4C1_PRODUCTION_DISPOSITIONS.map((d) =>
			d.protection === "RP-02-DENY-ABSORPTION" ? { ...d, disposition: "ABSTRACT_ONLY_EXCLUSION" as const, variants: [] } : d,
		)
		expect(boundaryOf(() => assertAa01StructuralCoverage(target, absRp02))).toBe("AA01_REQUIRED_COVERAGE_ILLEGAL_DISPOSITION")
		const dup = [...AA01C3C4C1_PRODUCTION_DISPOSITIONS, AA01C3C4C1_PRODUCTION_DISPOSITIONS[0]!]
		expect(boundaryOf(() => assertAa01StructuralCoverage(target, dup))).toBe("AA01_REQUIRED_COVERAGE_DUPLICATE_MAPPING")
		const wrongOwner = AA01C3C4C1_PRODUCTION_DISPOSITIONS.map((d) =>
			d.protection === "RP-16-CREATE-ONLY-ROOT" ? { ...d, variants: ["PM-M19"] } : d,
		)
		expect(diagnoseAa01StructuralCoverage(target, wrongOwner).ok).toBe(false)
		const kills = allConcreteKills().filter((k) => k.variantId !== "PM-RP16-LEAK")
		const coverage = deriveAa01ExecutedCoverage({ target, concreteKills: kills, nonMutantRecords: [] })
		expect(coverage.missingVariants).toEqual(["PM-RP16-LEAK"])
		expect(coverage.missingProtections).toContain("RP-16-CREATE-ONLY-ROOT")
		// forged concrete kill: a mismatched family claim is never credited
		const forged = allConcreteKills().map((k) =>
			k.variantId === "PM-RP16-LEAK" ? { ...k, families: ["M01"] as string[] } : k,
		)
		const forgedCoverage = deriveAa01ExecutedCoverage({ target, concreteKills: forged, nonMutantRecords: [] })
		expect(forgedCoverage.creditedVariants).not.toContain("PM-RP16-LEAK")
	})

	it("RED→GREEN: a scoped receipt cannot pass the full target; a full represented fixture validates 19/23/24", () => {
		const f = build()
		const records = validateAa01NonMutantRecords(f.dir, subject).records
		const scoped = deriveAa01ExecutedCoverage({ target, concreteKills: [], nonMutantRecords: records })
		expect(boundaryOf(() => assertAa01ExecutedCoverage(scoped))).toBe("AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY")
		expect(boundaryOf(() => assertAa01RequiredCoverage(target))).toBe("AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY")
		const full = deriveAa01ExecutedCoverage({ target, concreteKills: allConcreteKills(), nonMutantRecords: records })
		expect(full.ok).toBe(true)
		expect(full.creditedProtections.length).toBe(AA01C3C4C1_REQUIRED_PROTECTIONS.length)
		expect(full.creditedFamilies.length).toBe(AA01C3C4C1_REQUIRED_PROOF_FAMILIES.length)
		expect(full.creditedVariants.length).toBe(AA01C3C4_PRODUCTION_VARIANTS.length)
		expect(full.missingFamilies).toEqual([])
		expect(() => assertAa01ExecutedCoverage(full)).not.toThrow()
		// an illegal non-mutant record for another RP is rejected, never credited
		const illegal = {
			protection: "RP-01-CONTEXT-LOSS",
			disposition: "VERIFIED_ACTUAL_GUARD" as const,
			proofFamilies: ["M01", "M-CAUSAL"],
			witnessSha256: "0".repeat(64),
			configSha256: "0".repeat(64),
			governingSourceDigests: [],
			rawReportSha256: "0".repeat(64),
			rawLogSha256: "0".repeat(64),
			eventArtifactSha256: "0".repeat(64),
			runId: "x",
			subjectHead: subject.head,
			subjectTree: subject.tree,
			recordDigest: "0".repeat(64),
		}
		expect(boundaryOf(() => deriveAa01ExecutedCoverage({ target, concreteKills: [], nonMutantRecords: [illegal] }))).toBe(
			"AA01_NON_MUTANT_RECORD_ILLEGAL",
		)
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C1 — CANONICAL RAW CORRESPONDENCE.
//
// RED: the canonical correspondence acceptance historically accepted a
// `correspondence-detail.txt` that merely carried `ROW <id> … VERDICT=PASS`
// TEXT for every row. No raw Vitest report was parsed, no run envelope was
// bound, and P15 was carried by a bare QUALIFIED line. A hand-written detail
// therefore qualified the correspondence layer.
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C1 W1 — canonical raw correspondence evidence (RED/GREEN)", () => {
	const target = VTK_AA_01_TARGET
	const gate = target.externalGates.find((g) => g.gateId === "correspondence")!
	const subject = { head: "a".repeat(40), tree: "b".repeat(40) }

	it("RED: legacy ROW-PASS text-only correspondence detail is NOT accepted as correspondence evidence", () => {
		const dir = mkdtempSync(join(tmpdir(), "aa01-c7c3c1-red-"))
		const fixture = aa01SyntheticReceipt(gate, target, subject)
		writeFileSync(join(dir, fixture.detail!.name), fixture.detail!.bytes)
		const boundary = boundaryOf(() => validateAa01GateReceipt(gate, target, fixture.text, subject, dir))
		expect(boundary).not.toBeNull()
	})

	/** Build the synthetic SCHEMA-VALID raw-evidence fixture into a fresh dir. */
	const build = (): { dir: string; text: string; detail: string } => {
		const dir = mkdtempSync(join(tmpdir(), "aa01-c7c3c1-"))
		const fixture = aa01SyntheticReceipt(gate, target, subject)
		writeFileSync(join(dir, fixture.detail!.name), fixture.detail!.bytes)
		for (const art of fixture.artifacts ?? []) writeFileSync(join(dir, art.name), art.bytes)
		return { dir, text: fixture.text, detail: fixture.detail!.bytes.toString("utf8") }
	}
	const sha256Bytes = (b: Buffer): string => createHash("sha256").update(b).digest("hex")
	/** Rewrite the detail and re-derive the receipt's detail digest. */
	const redetail = (dir: string, text: string, detail: string): string => {
		const bytes = Buffer.from(detail, "utf8")
		writeFileSync(join(dir, "correspondence-detail.txt"), bytes)
		return text.replace(/^AA01C3C4_DETAIL_SHA256=.*$/m, `AA01C3C4_DETAIL_SHA256=${sha256Bytes(bytes)}`)
	}
	const accept = (dir: string, text: string): string | null =>
		boundaryOf(() => validateAa01GateReceipt(gate, target, text, subject, dir))

	it("GREEN: the exact-format synthetic raw-evidence fixture is accepted", () => {
		const { dir, text } = build()
		// ACT-C7-C3-C2-C2: the correspondence layer is now FAIL-CLOSED — every
		// registered SP must be backed by an EXECUTED semantic adapter bound to the
		// independently supplied committed subject. The synthetic fixture (fake
		// subject, report-only scopes, incomplete adapter registry) is REFUSED at
		// AA01_DETAIL_INTEGRITY until all six adapters land.
		expect(accept(dir, text)).toBe("AA01_DETAIL_INTEGRITY")
	})

	it("RED: a missing or duplicate ROW / raw case JOIN is refused", () => {
		const a = build()
		const missingRow = a.detail.split("\n").filter((l) => !l.startsWith("ROW P01 ")).join("\n")
		expect(accept(a.dir, redetail(a.dir, a.text, missingRow))).not.toBeNull()
		const b = build()
		const dupRow = `${b.detail.trimEnd()}\nROW P01 KIND=required DISPOSITION=ESTABLISHED_REAL_PRODUCTION_SEAM VERDICT=PASS PROPERTY=x\n`
		expect(accept(b.dir, redetail(b.dir, b.text, dupRow))).not.toBeNull()
		const c = build()
		const firstJoin = c.detail.split("\n").find((l) => l.startsWith("JOIN P01 "))!
		expect(accept(c.dir, redetail(c.dir, c.text, c.detail.replace(`${firstJoin}\n`, "")))).not.toBeNull()
		const d = build()
		expect(accept(d.dir, redetail(d.dir, d.text, `${d.detail.trimEnd()}\n${firstJoin}\n`))).not.toBeNull()
	})

	it("RED: a wrong full suite path, a same-prefix different case and a failed/skipped designated case are refused", () => {
		type Assertion = { title: string; status: string }
		type Rep = {
			testResults: Array<{ name: string; assertionResults: Assertion[] }>
			numFailedTests: number
			numPendingTests: number
			numPassedTests: number
			success: boolean
		}
		const rewriteReport = (
			dir: string,
			detail: string,
			name: string,
			mutate: (rep: Rep) => void,
		): string => {
			const path = join(dir, name)
			const rep = JSON.parse(readFileSync(path, "utf8")) as Rep
			mutate(rep)
			const bytes = Buffer.from(`${JSON.stringify(rep)}\n`, "utf8")
			writeFileSync(path, bytes)
			const escaped = name.replace(/[.]/g, "\\.")
			return detail.replace(new RegExp(`report=${escaped} report_sha256=[0-9a-f]{64}`), `report=${name} report_sha256=${sha256Bytes(bytes)}`)
		}
		// wrong full suite path (same basename, different directory)
		const a = build()
		const detailA = rewriteReport(a.dir, a.detail, "vitest-default.json", (rep) => {
			rep.testResults[0]!.name = "/wrong/checkout/apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c2.e01a-executor-witness.test.ts"
		})
		expect(accept(a.dir, redetail(a.dir, a.text, detailA))).not.toBeNull()
		// same-prefix different case (X14-2 -> X14-2b)
		const b = build()
		const detailB = rewriteReport(b.dir, b.detail, "vitest-agents-source.json", (rep) => {
			for (const tr of rep.testResults) {
				for (const assert of tr.assertionResults) if (assert.title.startsWith("X14-2:")) assert.title = "X14-2b: synthetic case"
			}
		})
		expect(accept(b.dir, redetail(b.dir, b.text, detailB))).not.toBeNull()
		// designated case failed / skipped
		for (const status of ["failed", "skipped"] as const) {
			const c = build()
			const detailC = rewriteReport(c.dir, c.detail, "vitest-default.json", (rep) => {
				let done = false
				for (const tr of rep.testResults) {
					for (const assert of tr.assertionResults) {
						if (!done && assert.title.startsWith("E01-A:")) {
							assert.status = status
							done = true
						}
					}
				}
				if (status === "failed") {
					rep.numFailedTests += 1
					rep.numPassedTests -= 1
					rep.success = false
				} else {
					rep.numPendingTests += 1
					rep.numPassedTests -= 1
				}
			})
			expect(accept(c.dir, redetail(c.dir, c.text, detailC))).not.toBeNull()
		}
	})

	it("RED: wrong run/subject, tampered raw bytes, wrong config/source binding and a log-only P15 are refused", () => {
		const a = build()
		expect(accept(a.dir, a.text.replace(/^AA01C3C4_RUN_ID=.*$/m, "AA01C3C4_RUN_ID=otherrun"))).not.toBeNull()
		const b = build()
		const wrongHead = b.detail.replace(/^SUBJECT_HEAD=.*$/m, `SUBJECT_HEAD=${"c".repeat(40)}`)
		expect(accept(b.dir, redetail(b.dir, b.text, wrongHead))).not.toBeNull()
		const c = build()
		const bytes = readFileSync(join(c.dir, "vitest-queue.json"))
		writeFileSync(join(c.dir, "vitest-queue.json"), Buffer.concat([bytes, Buffer.from(" ")]))
		expect(accept(c.dir, c.text)).not.toBeNull()
		const d = build()
		const wrongConfig = d.detail.replace(
			"GROUP queue config=apps/vscode/vitest.config.aa01c3c3c4c1.ts",
			"GROUP queue config=apps/vscode/vitest.config.ts",
		)
		expect(accept(d.dir, redetail(d.dir, d.text, wrongConfig))).not.toBeNull()
		const e = build()
		const badConfigSha = e.detail.replace(/config_sha256=[0-9a-f]{64}/, `config_sha256=${"0".repeat(64)}`)
		expect(accept(e.dir, redetail(e.dir, e.text, badConfigSha))).not.toBeNull()
		const f = build()
		expect(accept(f.dir, redetail(f.dir, f.text, f.detail.replace(/^PAIR .*$/m, "PAIR QUALIFIED")))).not.toBeNull()
		const g = build()
		const noPair = g.detail
			.split("\n")
			.filter((l) => !l.startsWith("PAIR "))
			.join("\n")
		expect(accept(g.dir, redetail(g.dir, g.text, noPair))).not.toBeNull()
		const h = build()
		const pairRun = h.detail.replace(/^PAIR run=\S+/m, "PAIR run=different-run")
		expect(accept(h.dir, redetail(h.dir, h.text, pairRun))).not.toBeNull()
	})

	it("RED: a rehashed contradictory paired report and a missing/foreign paired artifact are refused", () => {
		type Rep = { testResults: Array<{ assertionResults: Array<{ title: string; status: string }> }> }
		const a = build()
		const consumerPath = join(a.dir, "pair-consumer-report.json")
		const consumer = JSON.parse(readFileSync(consumerPath, "utf8")) as Rep
		for (const tr of consumer.testResults) {
			for (const assert of tr.assertionResults) if (assert.title.startsWith("Q15-1:")) assert.status = "skipped"
		}
		const bytes = Buffer.from(`${JSON.stringify(consumer)}\n`, "utf8")
		writeFileSync(consumerPath, bytes)
		const rehashed = a.detail.replace(/consumer_report_sha256=[0-9a-f]{64}/, `consumer_report_sha256=${sha256Bytes(bytes)}`)
		expect(accept(a.dir, redetail(a.dir, a.text, rehashed))).not.toBeNull()
		const b = build()
		const foreign = b.detail.replace(/artifact=pair-host-state\.json/, "artifact=foreign-host-state.json")
		expect(accept(b.dir, redetail(b.dir, b.text, foreign))).not.toBeNull()
	})

	it("W1.1 RED: 24/24 rows present but a MISSING or invalid SP scope record is refused at the mandatory six-scope boundary", () => {
		expect(AA01_SCOPE_IDS).toEqual([
			"SP-X14-3D-REAL-PARSER",
			"SP-S02-BARRIER",
			"SP-MKT-ROOT-DOWNSTREAM",
			"SP-AUTO-IDENTITY-ORDER",
			"SP-QUEUE-PROJECTION-JOIN",
			"SP-P06-A2-A7-SCOPE",
		])
		// exact missing-one-SP control for every registered SP: rows stay 24/24
		for (const id of AA01_SCOPE_IDS) {
			const b = build()
			const dropped = b.detail.split("\n").filter((l) => !l.startsWith(`SCOPE ${id} `)).join("\n")
			expect(accept(b.dir, redetail(b.dir, b.text, dropped))).toBe("AA01_DETAIL_INTEGRITY")
		}
		// duplicate SCOPE
		const c = build()
		const firstScope = c.detail.split("\n").find((l) => l.startsWith("SCOPE "))!
		expect(accept(c.dir, redetail(c.dir, c.text, `${c.detail.trimEnd()}\n${firstScope}\n`))).not.toBeNull()
		// unregistered SCOPE
		const d = build()
		const bogus = firstScope.replace(/^SCOPE \S+/, "SCOPE SP-UNKNOWN")
		expect(accept(d.dir, redetail(d.dir, d.text, `${d.detail.trimEnd()}\n${bogus}\n`))).not.toBeNull()
		// wrong parent row
		const e = build()
		const wrongParent = e.detail.replace(/^SCOPE SP-S02-BARRIER ROW=\S+/m, "SCOPE SP-S02-BARRIER ROW=P01")
		expect(accept(e.dir, redetail(e.dir, e.text, wrongParent))).not.toBeNull()
		// wrong run (rehashed detail)
		const f = build()
		const wrongRun = f.detail.replace(/(SCOPE SP-S02-BARRIER ROW=\S+ RUN=)\S+/, "$1foreignrun")
		expect(accept(f.dir, redetail(f.dir, f.text, wrongRun))).not.toBeNull()
		// wrong subject (rehashed detail)
		const g = build()
		const wrongHead = g.detail.replace(/(SCOPE SP-S02-BARRIER ROW=\S+ RUN=\S+ HEAD=)[0-9a-f]{40}/, `$1${"c".repeat(40)}`)
		expect(accept(g.dir, redetail(g.dir, g.text, wrongHead))).not.toBeNull()
	})

	it("W1.1 RED: a rehashed semantic contradiction in a raw scope report or an absent scope asset is refused", () => {
		type Rep = {
			testResults: Array<{ assertionResults: Array<{ title: string; status: string }> }>
			numPendingTests: number
			numPassedTests: number
		}
		const a = build()
		const reportName = "scope-sp_mkt_root_downstream-report.json"
		const path = join(a.dir, reportName)
		const rep = JSON.parse(readFileSync(path, "utf8")) as Rep
		for (const tr of rep.testResults) {
			for (const as of tr.assertionResults) if (as.title.startsWith("MKT-D1")) as.status = "skipped"
		}
		rep.numPendingTests = 1
		rep.numPassedTests -= 1
		const bytes = Buffer.from(`${JSON.stringify(rep)}\n`, "utf8")
		writeFileSync(path, bytes)
		const rehashedReport = a.detail.replace(
			new RegExp(`(SCOPE SP-MKT-ROOT-DOWNSTREAM .*REPORT=${reportName.replace(/[.]/g, "\\.")} REPORT_SHA256=)[0-9a-f]{64}`),
			`$1${sha256Bytes(bytes)}`,
		)
		expect(accept(a.dir, redetail(a.dir, a.text, rehashedReport))).not.toBeNull()
		// absent scope report asset
		const b = build()
		const missingAsset = b.detail.replace(/^SCOPE SP-S02-BARRIER .*$/m, (l) => l.replace(/REPORT=\S+/, "REPORT=absent-scope-report.json"))
		expect(accept(b.dir, redetail(b.dir, b.text, missingAsset))).not.toBeNull()
		// the six-scope registry stays frozen to the required-subproperty parent rows
		expect(AA01_SCOPE_REGISTRY.map((s) => `${s.id}:${s.parentRow}`).join("|")).toBe(
			"SP-X14-3D-REAL-PARSER:P14|SP-S02-BARRIER:C-SEATBELT|SP-MKT-ROOT-DOWNSTREAM:C-MKTEMP-EVIDENCE-SCOPE|SP-AUTO-IDENTITY-ORDER:P09|SP-QUEUE-PROJECTION-JOIN:P15|SP-P06-A2-A7-SCOPE:P06",
		)
	})

	it("W2.1 RED→GREEN: a report-only SCOPE (schema-valid green report, no semantic receipt) and a fully rehashed semantic contradiction are refused by the EXECUTED registered adapter", () => {
		const digest = (b: Buffer): string => sha256Bytes(b)
		// (1) report-only SCOPE: the SEMANTIC suffix is stripped while the raw case
		// report stays schema-valid and green. The gate must refuse it because it
		// EXECUTES the registered adapter rather than accepting the green report.
		const a = build()
		const stripped = a.detail
			.split("\n")
			.map((l) => l.replace(/ SEMANTIC=\S+ SEMANTIC_SHA256=[0-9a-f]{64}$/, ""))
			.join("\n")
		expect(stripped.includes("SEMANTIC=")).toBe(false)
		expect(accept(a.dir, redetail(a.dir, a.text, stripped))).toBe("AA01_DETAIL_INTEGRITY")

		// (2) semantic contradiction, FULLY rehashed: the D1 raw profile is rewritten
		// so it no longer binds the canonical root; the evidence profileSha256, the
		// receipt artifact digests and the SCOPE SEMANTIC_SHA256 are all recomputed,
		// and the sidecar classification strings are left UNCHANGED.
		const b = build()
		const receiptName = "scope-sp-mkt-root-downstream-receipt.json"
		const profileName = "scope-mkt-d1-profile.txt"
		const d1Name = "scope-mkt-d1-evidence.json"
		const profilePath = join(b.dir, profileName)
		const mutatedProfile = readFileSync(profilePath, "utf8").replace(
			'(subpath "/synthetic/mkt-canonical-root")',
			'(subpath "/tmp/not-the-canonical-root")',
		)
		writeFileSync(profilePath, mutatedProfile, "utf8")
		const d1Path = join(b.dir, d1Name)
		const d1 = JSON.parse(readFileSync(d1Path, "utf8")) as Record<string, unknown>
		d1.profileSha256 = digest(Buffer.from(mutatedProfile, "utf8"))
		const d1Bytes = Buffer.from(`${JSON.stringify(d1)}\n`, "utf8")
		writeFileSync(d1Path, d1Bytes)
		const receiptPath = join(b.dir, receiptName)
		const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as {
			artifacts: Array<{ role: string; file: string; sha256: string }>
		}
		for (const art of receipt.artifacts) {
			if (art.role === "d1-evidence") art.sha256 = digest(d1Bytes)
			if (art.role === "d1-profile") art.sha256 = digest(Buffer.from(mutatedProfile, "utf8"))
		}
		const receiptBytes = Buffer.from(`${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
		writeFileSync(receiptPath, receiptBytes)
		const rehashed = b.detail.replace(
			/(SEMANTIC=scope-sp-mkt-root-downstream-receipt\.json SEMANTIC_SHA256=)[0-9a-f]{64}/,
			`$1${digest(receiptBytes)}`,
		)
		expect(accept(b.dir, redetail(b.dir, b.text, rehashed))).toBe("AA01_DETAIL_INTEGRITY")
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C3 — PROMOTED P09/P15 SCOPE ADAPTERS.
//
// Bounded gate regressions for the two newly integrated semantic scopes:
//   * SP-AUTO-IDENTITY-ORDER   (P09) — actual committed scope evidence
//   * SP-QUEUE-PROJECTION-JOIN (P15) — actual committed host/consumer evidence
// The POSITIVE case calls the ACTUAL shared per-scope acceptance function the
// canonical gate executes, under the recorded invocation identity. The NEGATIVE
// cases operate on owned COPIES of that evidence and REHASH the mutated artifact
// digest into the semantic receipt first, so a rejection is SEMANTIC rather than
// checksum-only.
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C3 W3 — promoted P09/P15 scope adapters in the canonical per-scope acceptance path", () => {
	const EVIDENCE = join(ROOT, ".factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C3")
	const shaOf = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex")
	type ScopeRec = {
		row: string
		run: string
		head: string
		tree: string
		report: string
		reportSha: string
		semantic: string | undefined
		semanticSha: string | undefined
	}
	const specFor = (id: string) => {
		const s = AA01_SCOPE_REGISTRY.find((x) => x.id === id)
		if (s === undefined) throw new Error(`missing scope spec ${id}`)
		return s
	}
	const AIO = {
		id: "SP-AUTO-IDENTITY-ORDER",
		row: "P09",
		run: "c7c3c2c3w1run1",
		head: "505ae2f8d17b8e490d93e09b633c70147128bf1c",
		tree: "d47489ec12e8cdba857869df7bc5e985fd5f453b",
		report: "sp-aio-source-bound-report.json",
		semantic: "scope-sp-auto-identity-order-receipt.json",
		artifactRole: "observation",
		artifactFile: "sp-aio-identity-order-artifact.json",
		dir: join(EVIDENCE, "w1-sp-auto-identity-order"),
	} as const
	const QUEUE = {
		id: "SP-QUEUE-PROJECTION-JOIN",
		row: "P15",
		run: "c7c3c2c3w2run2",
		head: "9c37b5bf07fd1451c34ec56f4f43bfad3886e60d",
		tree: "d8b4e7075a781f4ba52b96c968c877f7d4ec7288",
		report: "sp-queue-consumer-report.json",
		semantic: "scope-sp-queue-projection-join-receipt.json",
		artifactRole: "consumer-out",
		artifactFile: "sp-queue-consumer-out.json",
		dir: join(EVIDENCE, "w2-sp-queue-projection-join"),
	} as const
	type Scope = typeof AIO | typeof QUEUE
	const recFor = (dir: string, sc: Scope, over: Partial<ScopeRec> = {}): ScopeRec => ({
		row: sc.row,
		run: sc.run,
		head: sc.head,
		tree: sc.tree,
		report: sc.report,
		reportSha: shaOf(readFileSync(join(dir, sc.report))),
		semantic: sc.semantic,
		semanticSha: shaOf(readFileSync(join(dir, sc.semantic))),
		...over,
	})
	const verify = (sc: Scope, dir: string, rec: ScopeRec): string | null =>
		boundaryOf(() => aa01VerifyCorrespondenceScopeRecord(specFor(sc.id), rec, dir, sc.run, sc.head, sc.tree))
	/** Mutate an artifact on an owned copy and REHASH it into the semantic receipt. */
	const rehashArtifact = (dir: string, sc: Scope, mutate: (artifact: Record<string, unknown>) => void): string => {
		const artPath = join(dir, sc.artifactFile)
		const art = JSON.parse(readFileSync(artPath, "utf8")) as Record<string, unknown>
		mutate(art)
		const artBytes = Buffer.from(`${JSON.stringify(art, null, "\t")}\n`, "utf8")
		writeFileSync(artPath, artBytes)
		const receiptPath = join(dir, sc.semantic)
		const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as {
			artifacts: Array<{ role: string; file: string; sha256: string }>
		}
		for (const a of receipt.artifacts) if (a.role === sc.artifactRole) a.sha256 = shaOf(artBytes)
		const receiptBytes = Buffer.from(`${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
		writeFileSync(receiptPath, receiptBytes)
		return shaOf(receiptBytes)
	}

	it("GREEN: the actual committed P09/P15 scope evidence is ACCEPTED by the shared per-scope acceptance function", () => {
		for (const sc of [AIO, QUEUE] as const) {
			expect(verify(sc, sc.dir, recFor(sc.dir, sc))).toBeNull()
		}
	})

	it("RED: raw-semantic, ref-binding and invocation-envelope contradictions on owned copies are refused at AA01_DETAIL_INTEGRITY", () => {
		for (const sc of [AIO, QUEUE] as const) {
			// (1) report-only SCOPE (SEMANTIC stripped) is never acceptance
			expect(verify(sc, sc.dir, recFor(sc.dir, sc, { semantic: undefined, semanticSha: undefined }))).toBe(
				"AA01_DETAIL_INTEGRITY",
			)
			// (2) alternate semantic receipt filename (same bytes, rehashed)
			const altSemanticDir = mkdtempSync(join(tmpdir(), "aa01-c7c3c2c3-alt-sem-"))
			cpSync(sc.dir, altSemanticDir, { recursive: true })
			const altSemantic = `scope-alt-${sc.id.toLowerCase()}-receipt.json`
			writeFileSync(join(altSemanticDir, altSemantic), readFileSync(join(altSemanticDir, sc.semantic)))
			expect(verify(sc, altSemanticDir, recFor(altSemanticDir, sc, { semantic: altSemantic }))).toBe(
				"AA01_DETAIL_INTEGRITY",
			)
			// (3) wrong invocation run: the receipt binds the invocation identity
			expect(verify(sc, sc.dir, recFor(sc.dir, sc, { run: "foreign-run-0000" }))).toBe("AA01_DETAIL_INTEGRITY")
			// (4) REHASHED raw-semantic contradiction: the artifact and the semantic
			// receipt digest are recomputed so rejection must be SEMANTIC.
			const mutatedDir = mkdtempSync(join(tmpdir(), "aa01-c7c3c2c3-rehash-"))
			cpSync(sc.dir, mutatedDir, { recursive: true })
			const semanticSha = rehashArtifact(mutatedDir, sc, (artifact) => {
				if (sc.id === AIO.id) {
					const cases = artifact.cases as Array<Record<string, unknown>>
					const one = cases.find((c) => c.caseId === "SP-AIO-1")!
					const events = one.events as Array<Record<string, unknown>>
					const d = events.find((e) => e.kind === "decision" && e.role === "subject")!
					d.decisionKind = "ask"
					d.approved = false
				} else {
					const emissions = artifact.emissions as Array<Record<string, unknown>>
					const aYes = emissions.find((e) => e.role === "A_YES")!
					aYes.approvalRequestId = "foreign-approval-identity-000"
				}
			})
			expect(verify(sc, mutatedDir, recFor(mutatedDir, sc, { semanticSha }))).toBe("AA01_DETAIL_INTEGRITY")
		}
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C4 W2 — COMPOSED SIX-SCOPE
// CORRESPONDENCE ACCEPTANCE (SP-P06-A2-A7-SCOPE + SP-MKT-ROOT-DOWNSTREAM
// canonical emission).
//
// Small independent regression roster protecting the NEW integration only:
//   * the six-scope semantic adapter registry is COMPLETE;
//   * the ACTUAL composed correspondence evidence (committed bytes, full
//     correspondence acceptance boundary, independently supplied subject/run)
//     is accepted — 24 rows and all six scopes;
//   * omission of a required scope, a report substitution and a P06 observed
//     effect contradiction are refused at the INTENDED boundary on owned copies
//     with rehashed digests (semantic rejection, never checksum-only).
// The synthetic correspondence fixture is NOT a production receipt: it stays
// refused (see AA01-NEGATIVE-CONTROLS / AA01-POSITIVE above).
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C4 W2 — composed six-scope correspondence acceptance", () => {
	const EVIDENCE = join(ROOT, ".factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C4/w2-correspondence-run2")
	const RUN = "aa01c7c3c2c4run2"
	const SUBJECT = {
		head: "30e8331e94a32f2d6cb211325ad843bda05796df",
		tree: "1ce762f58890ea00251aefe30be6e0dab667aa61",
	}
	const gate = VTK_AA_01_TARGET.externalGates.find((g) => g.gateId === "correspondence")!
	const sha = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex")
	const accept = (dir: string): string | null =>
		boundaryOf(() => {
			validateAa01GateReceipt(gate, VTK_AA_01_TARGET, readFileSync(join(dir, "correspondence-receipt.txt"), "utf8"), SUBJECT, dir, {
				expectedRun: RUN,
			})
		})
	const redetail = (dir: string, mutate: (lines: string[]) => string[]): void => {
		const lines = readFileSync(join(dir, "correspondence-detail.txt"), "utf8").split("\n")
		const detailBytes = Buffer.from(mutate(lines).join("\n"), "utf8")
		writeFileSync(join(dir, "correspondence-detail.txt"), detailBytes)
		const receiptPath = join(dir, "correspondence-receipt.txt")
		writeFileSync(
			receiptPath,
			readFileSync(receiptPath, "utf8").replace(
				/^AA01C3C4_DETAIL_SHA256=[0-9a-f]{64}$/m,
				`AA01C3C4_DETAIL_SHA256=${sha(detailBytes)}`,
			),
			"utf8",
		)
	}

	it("W2.1: all six registered scopes own a semantic adapter (complete registry)", () => {
		expect(AA01_SCOPE_IDS).toEqual([
			"SP-X14-3D-REAL-PARSER",
			"SP-S02-BARRIER",
			"SP-MKT-ROOT-DOWNSTREAM",
			"SP-AUTO-IDENTITY-ORDER",
			"SP-QUEUE-PROJECTION-JOIN",
			"SP-P06-A2-A7-SCOPE",
		])
		for (const id of AA01_SCOPE_IDS) {
			expect(AA01_SCOPE_ADAPTERS.has(id)).toBe(true)
		}
	})

	it("W2.2: the ACTUAL composed correspondence evidence is accepted (24 rows, six scopes, independent subject/run)", () => {
		const detail = readFileSync(join(EVIDENCE, "correspondence-detail.txt"), "utf8")
		expect(detail.split("\n").filter((l) => l.startsWith("ROW ")).length).toBe(24)
		expect(detail.split("\n").filter((l) => l.startsWith("SCOPE ")).length).toBe(6)
		expect(accept(EVIDENCE)).toBeNull()
	})

	it("W2.3: omission of a required scope, report substitution and a P06 effect contradiction are refused", () => {
		const copy = (name: string): string => {
			const d = mkdtempSync(join(tmpdir(), `aa01-c7c3c2c4-${name}-`))
			cpSync(EVIDENCE, d, { recursive: true })
			return d
		}
		// (1) omission of a required scope (P06) with rehashed detail
		const omitted = copy("omitted")
		redetail(omitted, (lines) => lines.filter((l) => !l.startsWith("SCOPE SP-P06-A2-A7-SCOPE ")))
		expect(accept(omitted)).toBe("AA01_DETAIL_INTEGRITY")
		// (2) report substitution: the P06 SCOPE report is another green report
		const substituted = copy("substituted")
		redetail(substituted, (lines) =>
			lines.map((l) =>
				l.startsWith("SCOPE SP-P06-A2-A7-SCOPE ")
					? l.replace(
							/REPORT=\S+ REPORT_SHA256=[0-9a-f]{64}/,
							`REPORT=mkt-report.json REPORT_SHA256=${sha(readFileSync(join(substituted, "mkt-report.json")))}`,
						)
					: l,
			),
		)
		expect(accept(substituted)).toBe("AA01_DETAIL_INTEGRITY")
		// (3) P06 contradiction in the observed effect binding (rehashed)
		const contradiction = copy("contradiction")
		const obsPath = join(contradiction, "sp-aio-identity-order-artifact.json")
		const obs = JSON.parse(readFileSync(obsPath, "utf8")) as { cases: Array<Record<string, unknown>> }
		const one = obs.cases.find((c) => c.caseId === "SP-AIO-1") as { events: Array<Record<string, unknown>> }
		one.events.push({ seq: 99, kind: "executor", role: "subject", toolCallId: "tc_sp_aio1_a" })
		const obsBytes = Buffer.from(`${JSON.stringify(obs)}\n`, "utf8")
		writeFileSync(obsPath, obsBytes)
		const p = join(contradiction, "scope-sp-p06-a2-a7-scope-receipt.json")
		const p06 = JSON.parse(readFileSync(p, "utf8")) as { artifacts: Array<{ role: string; sha256: string }> }
		for (const a of p06.artifacts) if (a.role === "a2-identity-observation") a.sha256 = sha(obsBytes)
		const p06Bytes = Buffer.from(`${JSON.stringify(p06, null, "\t")}\n`, "utf8")
		writeFileSync(p, p06Bytes)
		redetail(contradiction, (lines) =>
			lines.map((l) =>
				l.startsWith("SCOPE SP-P06-A2-A7-SCOPE ")
					? l.replace(/SEMANTIC_SHA256=[0-9a-f]{64}/, `SEMANTIC_SHA256=${sha(p06Bytes)}`)
					: l,
			),
		)
		expect(accept(contradiction)).toBe("AA01_DETAIL_INTEGRITY")
	})
})
