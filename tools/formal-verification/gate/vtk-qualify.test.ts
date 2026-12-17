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
import { describe, expect, it } from "bun:test"
import { readFileSync } from "node:fs"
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
	checkProductionAuthority,
	checkSourceBinding,
	classifyDomainGuard,
	compositionScopeSelection,
	syntheticExecutableEvidenceReport,
	type CampaignEntry,
	type CompositionScopeSelection,
	type ModelHandle,
} from "./vtk-qualify"
import {
	budgetCaseKeys,
	classifierCaseKeys,
	compositionCaseKeys,
	decisionCaseKeys,
	editorAutoApprovalCaseKeys,
} from "./caseKeys"
import { DOMAIN_EXPECTED_REJECTIONS, EXECUTABLE_EVIDENCE, OVERLAYS, PRODUCTION_AUTHORITY, type OverlaySpec } from "./kernels"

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

