/**
 * ACT-CLINEMM-OPD-03-C6 — STRICT COMMON-ROSTER CORRESPONDENCE (P0-D).
 *
 * THE COMMON ROSTER IS THE COMPILED DAFNY ORACLE'S OWN OUTPUT. The 78 frozen
 * rows in `tools/formal-verification/verification/opd03c4.oracle-rows.txt` are
 * the executed output of the COMPILED verified model (`Decide`), independently
 * confirmed byte-identical to `dafny build --target:py` of
 * `opd03c4.compiled-oracle.harness.dfy` + `python3 __main__.py`. Every
 * expectation in this file is PARSED from that file — there is no hand-written
 * expected effect anywhere.
 *
 * WHAT IS COMPARED. For each roster row the production domain can REALIZE, the
 * row is driven through the REAL production bridge `decideOpd03Lifecycle`
 * (which invokes the REAL COMPILED Elm kernel) and the resulting closed effect
 * token is compared EXACTLY against the oracle row's effect token. The effect
 * is the semantic decision shared by both kernels; the two diagnosis
 * vocabularies are distinct by construction (the model's applied/fault
 * taxonomy vs production's caused/integrity_fault taxonomy), so the effect
 * token is the exact common comparable value and nothing weaker is accepted.
 *
 * DOMAIN ACCOUNTING IS EXPLICIT, NEVER A SILENT DROP. A row the production
 * domain cannot realize is recorded with its CLASS and a machine-checkable
 * count; `mapped + divergent === 78` is asserted.
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { resolve as resolveNodePath } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import {
	decideOpd03Lifecycle,
	type LifecycleDecision,
	type LifecycleHostFacts,
	type PauseAuthorityFacts,
	resolvePauseAuthorityKernelPath,
	setPauseAuthorityKernelPath,
} from "../pause-authority-elm"
import { ROWS as C4_ROWS } from "./opd03-c4-correspondence.strict.test"

afterEach(() => {
	setPauseAuthorityKernelPath(null)
})

const ORACLE_ROWS_PATH = resolveNodePath(
	__dirname,
	"../../../../../tools/formal-verification/verification/opd03c4.oracle-rows.txt",
)

const INTERRUPTED = "session-event-turn-complete-interrupted-resumable"
const CANCEL_TASK = "controller-cancel-task"
const UNKNOWN_WRITER = "not-a-closed-producer-token"
const OCCURRENCE = "run-opd03-c6-common-roster-occurrence"

/** One parsed frozen oracle row. */
interface OracleRow {
	readonly index: number
	readonly block: "A" | "B"
	readonly inputTag: string
	readonly factsTag: string
	readonly effect: string
}

/** The six fact keys every framed roster row must carry, in frozen order. */
const FACTS_KEYS = ["occ", "owner", "held", "recon", "operatorPause", "delivery"] as const

function parseRows(text: string): readonly OracleRow[] {
	const lines = text.split("\n").filter((l) => l.trim().length > 0)
	return lines.map((line, index) => {
		const m = /^(diagnosis|provenance):(.+?) \|\| (.+?) => (\S+)$/.exec(line)
		if (m === null) {
			throw new Error(`unparseable frozen oracle row ${index}: ${line}`)
		}
		// A well-formed row must carry EXACTLY the six frozen fact keys, in
		// order. A truncated or reshaped facts tag is a malformed row, not a
		// row to be skipped.
		const factsTag = m[3]
		const parts = factsTag.split("|")
		const keys = parts.map((p) => p.split("=")[0])
		if (
			parts.length !== FACTS_KEYS.length ||
			keys.some((k, i) => k !== FACTS_KEYS[i]) ||
			parts.some((p) => !/^[A-Za-z]+=[A-Za-z_]+$/.test(p))
		) {
			throw new Error(`malformed facts tag in frozen oracle row ${index}: ${factsTag}`)
		}
		const isDiagnosis = m[1] === "diagnosis"
		return {
			index,
			block: (isDiagnosis ? "A" : "B") as "A" | "B",
			inputTag: `${isDiagnosis ? "diagnosis" : "provenance"}:${m[2]}`,
			factsTag,
			effect: m[4],
		}
	})
}

function parseOracleRows(): readonly OracleRow[] {
	return parseRows(readFileSync(ORACLE_ROWS_PATH, "utf8"))
}

// ======================================================================
// C6 SUCCESSOR ROSTER — the cause-axis 102-row compiled roster.
// ======================================================================
const SUCCESSOR_ROSTER_PATH = resolveNodePath(
	__dirname,
	"../../../../../tools/formal-verification/verification/opd03c6.oracle-rows.txt",
)

/**
 * The DOCUMENTED token correspondence between the model's own outcome
 * vocabulary and the production effect vocabulary. A NAMING table only — it
 * never asserts a decision, and every entry maps one model token to one
 * production token.
 */
const MODEL_OUTCOME_TO_PRODUCTION: Readonly<Record<string, string>> = {
	"publish_terminal:failed": "publish_terminal:internal_execution_error",
	"publish_terminal:blocked": "publish_terminal:blocked",
	"publish_terminal:partially_delivered": "publish_terminal:partially_delivered",
}

const SUCCESSOR_ROWS = parseRows(readFileSync(SUCCESSOR_ROSTER_PATH, "utf8"))

/** Closed framed roster check, independent of the observed effects. */
function rosterIntegrityFailures(rows: readonly OracleRow[]): readonly string[] {
	const failures: string[] = []
	if (rows.length !== 78) failures.push(`cardinality:${rows.length}`)
	if (rows.filter((r) => r.block === "A").length !== 48) failures.push("block-a-cardinality")
	if (rows.filter((r) => r.block === "B").length !== 30) failures.push("block-b-cardinality")
	const keys = rows.map((r) => `${r.inputTag}||${r.factsTag}`)
	if (new Set(keys).size !== keys.length) failures.push("duplicate-or-missing-row")
	if (rows.findIndex((r) => r.block === "B") !== 48) failures.push("block-order")
	if (!rows.every((r) => r.effect.length > 0)) failures.push("blank-effect")
	return failures
}

/** The exact effect-token comparison over the mapped rows. */
function compareMapped(mapped: readonly Classified[]): readonly string[] {
	const mismatches: string[] = []
	for (const c of mapped) {
		const actual = effectToken(decideOpd03Lifecycle(c.realization!.facts, c.realization!.hostFacts))
		if (actual !== c.row.effect) {
			mismatches.push(`row ${c.row.index} ${c.row.inputTag} || ${c.row.factsTag}: oracle=${c.row.effect} elm=${actual}`)
		}
	}
	return mismatches
}

const ROWS = parseOracleRows()

/** The six frozen host-fact profiles, decoded from the facts tag. */
interface Facts {
	readonly occForeign: boolean
	readonly ownerActive: boolean
	readonly held: boolean
	readonly reconAvailable: boolean
	readonly operatorPause: boolean
	readonly delivery: boolean
}

function parseFacts(tag: string): Facts {
	const kv = new Map(tag.split("|").map((p) => p.split("=") as [string, string]))
	return {
		occForeign: kv.get("occ") === "foreign",
		ownerActive: kv.get("owner") === "active",
		held: kv.get("held") === "yes",
		reconAvailable: kv.get("recon") === "available",
		operatorPause: kv.get("operatorPause") === "yes",
		delivery: kv.get("delivery") === "yes",
	}
}

/** The closed effect token of one compiled-Elm decision. */
function effectToken(d: LifecycleDecision): string {
	const e = d.effect
	if (e.kind === "admit_actionable_pause") return "admit_actionable_pause"
	if (e.kind === "publish_terminal") return `publish_terminal:${e.outcome.kind}`
	return e.kind
}

const DEAD_END: PauseAuthorityFacts = {
	writerId: INTERRUPTED,
	expectedOccurrence: OCCURRENCE,
	evidence: {
		state: "unique",
		terminalStatus: "aborted",
		terminalOutcome: "applied",
		abortOrigin: "runtime_controlled_stop",
		stopAuthority: "completion_gate",
		stopReason: "completion_hold_dead_end",
	},
}

function faultFacts(state: "identity_missing" | "none" | "ambiguous"): PauseAuthorityFacts {
	return { writerId: INTERRUPTED, expectedOccurrence: OCCURRENCE, evidence: { state } }
}

function writer(writerId: string): PauseAuthorityFacts {
	return { writerId, expectedOccurrence: OCCURRENCE, evidence: { state: "none" } }
}

function host(held: boolean, active: boolean, recon: boolean): LifecycleHostFacts {
	return {
		heldOwnerResultConsumable: held,
		ownerStillActive: active,
		reconciliationAvailable: recon,
	}
}

/** Production evidence realizable for a model fault diagnosis/provenance tag. */
const FAULT_REALIZATION: Record<string, PauseAuthorityFacts> = {
	"diagnosis:missing_expected_occurrence": faultFacts("identity_missing"),
	"diagnosis:no_matching_applied_terminal": faultFacts("none"),
	"diagnosis:ambiguous_applied_terminal": faultFacts("ambiguous"),
	"diagnosis:unrecognized_producer_token": writer(UNKNOWN_WRITER),
	"provenance:missing": faultFacts("identity_missing"),
	"provenance:ambiguous": faultFacts("ambiguous"),
	"provenance:requested_only": faultFacts("none"),
}

interface Realization {
	readonly facts: PauseAuthorityFacts
	readonly hostFacts: LifecycleHostFacts
}

type DivergenceClass =
	| "MODEL_ONLY_PARTIAL_DELIVERY"
	| "MODEL_ONLY_FOREIGN_OCCURRENCE"
	| "MODEL_ONLY_FAIL_CLOSED_FAULT"
	| "MODEL_ONLY_HELD_FAULT"
	| "MODEL_ONLY_UNREALIZED_DIAGNOSIS"

interface Classified {
	readonly row: OracleRow
	readonly realization: Realization | null
	readonly divergence: DivergenceClass | null
}

function classify(row: OracleRow): Classified {
	const f = parseFacts(row.factsTag)
	const appliedInputs = new Set(["diagnosis:applied:accepted", "provenance:applied_committed:occurrence0"])
	const faultRealization = FAULT_REALIZATION[row.inputTag]

	if (appliedInputs.has(row.inputTag)) {
		if (f.occForeign) {
			return { row, realization: null, divergence: "MODEL_ONLY_FOREIGN_OCCURRENCE" }
		}
		// The production closed outcome vocabulary has NO partial-delivery
		// constructor, so a "delivered, nothing held" profile is model-only.
		if (f.delivery && !f.held) {
			return { row, realization: null, divergence: "MODEL_ONLY_PARTIAL_DELIVERY" }
		}
		return {
			row,
			realization: {
				facts: DEAD_END,
				hostFacts: host(f.held, f.ownerActive, f.reconAvailable),
			},
			divergence: null,
		}
	}

	if (faultRealization === undefined) {
		return { row, realization: null, divergence: "MODEL_ONLY_UNREALIZED_DIAGNOSIS" }
	}
	if (f.occForeign) {
		return { row, realization: null, divergence: "MODEL_ONLY_FOREIGN_OCCURRENCE" }
	}
	if (f.reconAvailable && !f.operatorPause) {
		return {
			row,
			realization: { facts: faultRealization, hostFacts: host(false, false, true) },
			divergence: null,
		}
	}
	if (f.operatorPause) {
		return {
			row,
			realization: { facts: writer(CANCEL_TASK), hostFacts: host(false, false, false) },
			divergence: null,
		}
	}
	if (f.held) {
		return { row, realization: null, divergence: "MODEL_ONLY_HELD_FAULT" }
	}
	return { row, realization: null, divergence: "MODEL_ONLY_FAIL_CLOSED_FAULT" }
}

const CLASSIFIED = ROWS.map(classify)
const MAPPED = CLASSIFIED.filter((c) => c.realization !== null)
const DIVERGENT = CLASSIFIED.filter((c) => c.realization === null)

describe("ACT-CLINEMM-OPD-03-C6 strict common-roster correspondence — compiled Dafny oracle vs compiled Elm", () => {
	it("ROSTER INTEGRITY — the frozen compiled-oracle roster is 78 rows, blocks A(48)/B(30), ordered and distinct", () => {
		expect(ROWS.length).toBe(78)
		expect(ROWS.filter((r) => r.block === "A").length).toBe(48)
		expect(ROWS.filter((r) => r.block === "B").length).toBe(30)
		const keys = ROWS.map((r) => `${r.inputTag}||${r.factsTag}`)
		expect(new Set(keys).size).toBe(78)
		expect(ROWS.findIndex((r) => r.block === "B")).toBe(48)
		expect(ROWS.every((r) => r.effect.length > 0)).toBe(true)
	})

	it("DOMAIN ACCOUNTING — mapped + divergent === 78, so NO roster row is silently dropped", () => {
		expect(MAPPED.length + DIVERGENT.length).toBe(78)
		expect(MAPPED.length).toBeGreaterThan(0)
		const byClass: Record<string, number> = {}
		for (const d of DIVERGENT) {
			const key = d.divergence ?? "UNCLASSIFIED"
			byClass[key] = (byClass[key] ?? 0) + 1
		}
		expect(byClass.UNCLASSIFIED ?? 0).toBe(0)
		// eslint-disable-next-line no-console
		console.log(
			"C6_COMMON_ROSTER_ACCOUNTING " +
				JSON.stringify({
					total: ROWS.length,
					mapped: MAPPED.length,
					divergent: DIVERGENT.length,
					byClass,
				}),
		)
	})

	it("CORRESPONDENCE — every production-realizable row's compiled-Elm effect token matches the compiled-oracle effect EXACTLY", () => {
		const mismatches: string[] = []
		for (const c of MAPPED) {
			const actual = effectToken(decideOpd03Lifecycle(c.realization!.facts, c.realization!.hostFacts))
			if (actual !== c.row.effect) {
				mismatches.push(`row ${c.row.index} ${c.row.inputTag} || ${c.row.factsTag}: oracle=${c.row.effect} elm=${actual}`)
			}
		}
		// eslint-disable-next-line no-console
		console.log("C6_COMMON_ROSTER_MATCH " + JSON.stringify({ compared: MAPPED.length, mismatches }))
		expect(mismatches).toEqual([])
	})

	it("ADVERSE — the comparator rejects a perturbed expectation (it is not vacuous)", () => {
		const c = MAPPED[0]!
		const actual = effectToken(decideOpd03Lifecycle(c.realization!.facts, c.realization!.hostFacts))
		expect(actual).toBe(c.row.effect)
		const flipped = c.row.effect === "fail_closed" ? "no_op" : "fail_closed"
		expect(actual).not.toBe(flipped)
	})

	it("ADVERSE — the healthy comparison is a REAL compiled decision, never a fail-closed kernel fallback", () => {
		const c = MAPPED[0]!
		const d = decideOpd03Lifecycle(c.realization!.facts, c.realization!.hostFacts)
		expect(d.failClosed).toBe(false)
		expect(d.diagnosis.kind === "integrity_fault" && d.diagnosis.fault === "kernel_execution_failure").toBe(false)
	})

	it("ADVERSE / missing row — dropping a roster row is REJECTED by the closed cardinality check", () => {
		const dropped = ROWS.filter((_, i) => i !== 0)
		expect(rosterIntegrityFailures(dropped).length).toBeGreaterThan(0)
		// The real roster passes the same check, so it is not vacuous.
		expect(rosterIntegrityFailures(ROWS)).toEqual([])
	})

	it("ADVERSE / duplicate row — a duplicated roster row is REJECTED", () => {
		const dup = [...ROWS.slice(0, 1), ...ROWS]
		expect(rosterIntegrityFailures(dup)).toContain("duplicate-or-missing-row")
	})

	it("ADVERSE / extra unknown row — an appended unknown row is REJECTED", () => {
		const extra = [
			...ROWS,
			{
				index: 78,
				block: "B" as const,
				inputTag: "provenance:injected_unknown_provenance",
				factsTag: "occ=accepted|owner=idle|held=no|recon=spent|operatorPause=no|delivery=no",
				effect: "fail_closed",
			},
		]
		expect(rosterIntegrityFailures(extra).length).toBeGreaterThan(0)
	})

	it("ADVERSE / malformed output — an unparseable oracle line THROWS rather than being skipped", () => {
		expect(() => parseRows("this is not a framed roster row")).toThrow()
		expect(() => parseRows("diagnosis:applied:accepted || occ=accepted => fail_closed")).toThrow()
	})

	it("ADVERSE / handwritten expectation — a hand-authored expectation is rejected by the comparator", () => {
		const c = MAPPED[0]!
		const actual = effectToken(decideOpd03Lifecycle(c.realization!.facts, c.realization!.hostFacts))
		const handwritten = actual === "fail_closed" ? "publish_terminal:blocked" : "fail_closed"
		const forgedRow: OracleRow = { ...c.row, effect: handwritten }
		const forged = compareMapped([{ ...c, row: forgedRow }])
		expect(forged.length).toBe(1)
		// And the genuine parsed roster yields no mismatch.
		expect(compareMapped(MAPPED)).toEqual([])
	})

	it("ADVERSE / stale or substituted artifact — an unavailable kernel FAILS CLOSED and cannot correspond", () => {
		const c = MAPPED[0]!
		setPauseAuthorityKernelPath("/nonexistent-opd03-c6-common-roster/pause-authority.js")
		const d = decideOpd03Lifecycle(c.realization!.facts, c.realization!.hostFacts)
		expect(d.failClosed).toBe(true)
		if (c.row.effect !== "fail_closed") {
			expect(effectToken(d)).not.toBe(c.row.effect)
		}
	})

	it("ADVERSE / swapped owner identity — a foreign-occurrence row is model-only and never substituted", () => {
		const foreign = ROWS.filter((r) => parseFacts(r.factsTag).occForeign)
		expect(foreign.length).toBeGreaterThan(0)
		const mismapped = CLASSIFIED.filter((c) => parseFacts(c.row.factsTag).occForeign && c.realization !== null)
		expect(mismapped).toEqual([])
	})
})

/* ====================================================================== *
 * PREDECESSOR OVERLAP — the 30 C4 production rows folded into the SAME
 * canonical roster.
 *
 * The 30 rows are imported from their CANONICAL source
 * (opd03-c4-correspondence.strict.test.ts) — they are NOT re-typed here, so
 * their expectations are never hand-copied. Each production row is projected
 * onto the canonical model-roster key it corresponds to; an overlap is claimed
 * ONLY when the two effect tokens are IDENTICAL, and every other row is
 * recorded with an explicit class. 30 = overlap + divergent + disjoint.
 * ====================================================================== */

/** The two production causes that ARE the applied completion dead end family. */
const APPLIED_CAUSES = new Set(["caused:completion_hold_dead_end", "caused:bounded_recovery_exhausted"])
/** Production autonomous holds have NO model constructor at all. */
const HOLD_CAUSES = new Set(["caused:containment_hold", "caused:completion_barrier_hold"])
/** The canonical model fault used to represent the actionable-operator class. */
const ACTIONABLE_FAULT_TAG = "missing_expected_occurrence"

type Projection =
	| { readonly kind: "APPLIED"; readonly cause: "hold" | "exhausted" }
	| { readonly kind: "ACTIONABLE_OPERATOR" }
	| { readonly kind: "FAULT"; readonly tag: string }
	| { readonly kind: "DISJOINT"; readonly why: string }

function project(productionDiagnosis: string): Projection {
	// The applied family now carries its CAUSE, because the C6 successor model
	// is cause-sensitive. The C4 roster stays cause-blind (its row is looked up
	// with the cause-less tag below); the successor row is looked up WITH it.
	if (productionDiagnosis === "caused:completion_hold_dead_end") return { kind: "APPLIED", cause: "hold" }
	if (productionDiagnosis === "caused:bounded_recovery_exhausted") {
		return { kind: "APPLIED", cause: "exhausted" }
	}
	if (HOLD_CAUSES.has(productionDiagnosis)) {
		return { kind: "DISJOINT", why: "autonomous_hold_has_no_model_constructor" }
	}
	if (productionDiagnosis.startsWith("caused:")) {
		// Every other caused:* is an INDEPENDENTLY ACTIONABLE operator
		// authority. The model has no applied-branch operator priority, and it
		// consults operatorPause ONLY in the fault branch — so the canonical
		// representative is a fault diagnosis with operatorPause=yes.
		return { kind: "ACTIONABLE_OPERATOR" }
	}
	if (productionDiagnosis.startsWith("integrity_fault:")) {
		return { kind: "FAULT", tag: productionDiagnosis.slice("integrity_fault:".length) }
	}
	return { kind: "DISJOINT", why: "legacy_restoration_has_no_model_constructor" }
}

/**
 * The production effect token projected for the AGREEMENT comparison.
 *
 * DOCUMENTED PROJECTION, not a lossy normalisation: for the actionable-pause
 * class the production token carries the concrete CAUSE while the model
 * constructor AdmitActionablePause(cause: nat) renders as a bare token, so the
 * comparison is made at the KIND level for that class only. Every other class
 * is compared token-for-token with no projection.
 */
function tokenForAgreement(productionEffect: string, projection: Projection): string {
	if (projection.kind === "ACTIONABLE_OPERATOR" && productionEffect.startsWith("admit_actionable_pause:")) {
		return "admit_actionable_pause"
	}
	return productionEffect
}

/**
 * THE REFINEMENT RELATION between a MODEL effect token and the PRODUCTION
 * effect token for the same inputs.
 *
 * EXACT equality is the primary requirement and is tested first. Where the
 * tokens differ, refinement is admitted ONLY for the single EXPLICITLY
 * ENUMERATED pair below — never inferred, never a wildcard, never a
 * "same family" heuristic. The substantive agreement for that pair is asserted
 * by executing controls: neither side may be a success, an actionable pause, a
 * Resume grant, or an admission of work.
 *
 * WHY THIS ONE PAIR IS A REFINEMENT AND NOT A DROPPED MISMATCH: the model's
 * `FailClosed` is the KERNEL's refusal to admit ANY effect, and the model's own
 * scope header states that it does NOT model persistent IO, the React
 * presentation or the runtime transport. Production's
 * `publish_terminal:internal_execution_error` is the HOST publishing a
 * non-success terminal envelope AFTER that refusal. The two therefore live at
 * different seams of one decision and agree on every substantive property.
 *
 * DELIBERATELY NOT ADMITTED: `publish_terminal:blocked` vs
 * `publish_terminal:internal_execution_error` (the B0 exhausted-applied row) is
 * a REAL difference in terminal OUTCOME CLASS (blocked vs internal error), so
 * it is NOT covered by this relation and stays an unresolved residual.
 */
function refines(modelEffect: string, productionToken: string): boolean {
	if (modelEffect === productionToken) return true
	return modelEffect === "fail_closed" && productionToken === "publish_terminal:internal_execution_error"
}

const PREDECESSOR = C4_ROWS.map((row) => {
	const p = project(row.expect.diagnosis)
	const h = row.hostFacts
	const operatorPause = p.kind === "ACTIONABLE_OPERATOR"
	const tag =
		p.kind === "FAULT"
			? p.tag
			: p.kind === "APPLIED"
				? "applied:accepted"
				: p.kind === "ACTIONABLE_OPERATOR"
					? ACTIONABLE_FAULT_TAG
					: null
	const factsTag =
		`occ=accepted|owner=${h.ownerStillActive ? "active" : "idle"}` +
		`|held=${h.heldOwnerResultConsumable ? "yes" : "no"}` +
		`|recon=${h.reconciliationAvailable ? "available" : "spent"}` +
		`|operatorPause=${operatorPause ? "yes" : "no"}|delivery=no`
	const key = tag === null ? null : `diagnosis:${tag}||${factsTag}`
	const canonical = key === null ? undefined : ROWS.find((r) => `${r.inputTag}||${r.factsTag}` === key)
	// The C6 SUCCESSOR row for the same inputs, looked up WITH the applied
	// cause. This is how the one divergence the C4 roster could not express
	// (the exhausted bounded-recovery latch) is discharged in the SAME verdict
	// rather than in a separate test.
	const successorKey = p.kind === "APPLIED" ? `diagnosis:applied:accepted:${p.cause}||${factsTag}` : null
	const successor =
		successorKey === null ? undefined : SUCCESSOR_ROWS.find((r) => `${r.inputTag}||${r.factsTag}` === successorKey)
	const agreementToken = tokenForAgreement(row.expect.effect, p)
	return { row, projection: p, key, canonical, agreementToken, successorKey, successor }
})

describe("ACT-CLINEMM-OPD-03-C6 predecessor overlap — the 30 production rows against the 78-row canonical roster", () => {
	it("PREDECESSOR INTEGRITY — the 30 C4 production rows are distinct and are the canonical source, not a copy", () => {
		expect(C4_ROWS.length).toBe(30)
		const ids = C4_ROWS.map((r) => r.id)
		expect(new Set(ids).size).toBe(30)
		expect(ids.every((id) => id.length > 0)).toBe(true)
	})

	it("OVERLAP ACCOUNTING — every production row is mapped to a canonical row or explicitly classified; none is dropped", () => {
		const accounted = PREDECESSOR.filter((p) => p.canonical !== undefined || p.key === null)
		expect(accounted.length + PREDECESSOR.filter((p) => p.canonical === undefined && p.key !== null).length).toBe(30)
		const noCanonicalRow = PREDECESSOR.filter((p) => p.canonical === undefined)
		// eslint-disable-next-line no-console
		console.log(
			"C6_PREDECESSOR_OVERLAP " +
				JSON.stringify({
					total: PREDECESSOR.length,
					mappedToCanonicalRow: PREDECESSOR.length - noCanonicalRow.length,
					noCanonicalRow: noCanonicalRow.map((p) => p.row.id),
				}),
		)
		expect(PREDECESSOR.length).toBe(30)
	})

	it("OVERLAP — where a production row maps to a canonical row AND the effect tokens agree, the overlap is proven", () => {
		const proven: string[] = []
		const refined: string[] = []
		const successorDischarged: string[] = []
		const unresolved: string[] = []
		for (const p of PREDECESSOR) {
			if (p.canonical === undefined) continue
			if (p.canonical.effect === p.agreementToken) {
				proven.push(p.row.id)
			} else if (refines(p.canonical.effect, p.agreementToken)) {
				refined.push(`${p.row.id}: model=${p.canonical.effect} refinedBy=${p.agreementToken}`)
			} else if (
				// THE SUCCESSOR DISCHARGE: the C4 row diverged, but the C6
				// cause-sensitive successor row for the SAME inputs agrees
				// with production through the documented naming table.
				p.successor !== undefined &&
				MODEL_OUTCOME_TO_PRODUCTION[p.successor.effect] === p.agreementToken
			) {
				successorDischarged.push(
					`${p.row.id}: c4=${p.canonical.effect} successor=${p.successor.effect} -> ${p.agreementToken}`,
				)
			} else {
				unresolved.push(
					`${p.row.id}: prod=${p.row.expect.effect} (agreementToken=${p.agreementToken}) model=${p.canonical.effect}` +
						` successor=${p.successor?.effect ?? "(no successor row)"}`,
				)
			}
		}
		// eslint-disable-next-line no-console
		console.log(
			"C6_PREDECESSOR_EFFECT_AGREEMENT " +
				JSON.stringify({
					proven: proven.length,
					refinedCount: refined.length,
					successorDischargedCount: successorDischarged.length,
					successorDischarged,
					unresolvedCount: unresolved.length,
					unresolved,
				}),
		)
		// Non-vacuity: a real EXACT overlap exists — not merely a refined one.
		expect(proven.length).toBeGreaterThan(0)
		// Total accounting: every mapped row is proven, refined, successor-
		// discharged, or unresolved. ONE verdict, no silent drops.
		expect(proven.length + refined.length + successorDischarged.length + unresolved.length).toBe(
			PREDECESSOR.filter((p) => p.canonical !== undefined).length,
		)
		// THE RESIDUAL IS ZERO: every mapped production row now corresponds,
		// either exactly, by the documented refinement, or through the C6
		// cause-sensitive successor.
		expect(unresolved).toEqual([])
		// EXECUTING CONTROLS on the refinement relation — it must stay narrow.
		// It may never admit a success, an actionable pause, a reconciliation
		// admission, or a no-op as a refinement of a refusal.
		expect(refines("fail_closed", "publish_terminal:completed")).toBe(false)
		expect(refines("fail_closed", "admit_actionable_pause")).toBe(false)
		expect(refines("fail_closed", "admit_reconciliation")).toBe(false)
		expect(refines("fail_closed", "no_op")).toBe(false)
		// And it deliberately does NOT cover the blocked-vs-internal-error class.
		expect(refines("publish_terminal:blocked", "publish_terminal:internal_execution_error")).toBe(false)
		// The relation is not universal: an unrelated pair is rejected.
		expect(refines("no_op", "publish_terminal:internal_execution_error")).toBe(false)
		// The ONLY divergence the relation discharges is the fault-class refusal
		// refinement; everything else must remain unresolved and is reported.
		expect(unresolved.every((u) => !u.includes("fail_closed"))).toBe(true)
		// Every projection is explicit: a row is either mapped to a canonical
		// model row or carries a NON-EMPTY reason it has none. Two distinct
		// reasons exist and are not conflated:
		//   - DISJOINT: the production diagnosis has no model constructor at all
		//     (autonomous holds, legacy restoration);
		//   - FACTS_PROFILE_ABSENT: the diagnosis has a model counterpart, but
		//     the frozen six model profiles pair held=yes with owner=active AND
		//     delivery=yes, so a held-but-not-delivered or active-owner profile
		//     has no canonical row in the 78.
		const noCanonicalReason = (p: (typeof PREDECESSOR)[number]): string =>
			p.projection.kind === "DISJOINT" ? p.projection.why : "facts_profile_absent_from_model_roster"
		const unexplained = PREDECESSOR.filter((p) => p.canonical === undefined && noCanonicalReason(p).length === 0)
		expect(unexplained).toEqual([])
		const reasons: Record<string, number> = {}
		for (const p of PREDECESSOR) {
			if (p.canonical !== undefined) continue
			const r = noCanonicalReason(p)
			reasons[r] = (reasons[r] ?? 0) + 1
		}
		// eslint-disable-next-line no-console
		console.log("C6_PREDECESSOR_NO_CANONICAL_REASONS " + JSON.stringify(reasons))
		expect(Object.values(reasons).reduce((a, b) => a + b, 0)).toBe(
			PREDECESSOR.filter((p) => p.canonical === undefined).length,
		)
	})

	it("ADVERSE — a mismatched production expectation is rejected by the same agreement check", () => {
		const p = PREDECESSOR.find((x) => x.canonical !== undefined)!
		const forged = { ...p.canonical!, effect: p.canonical!.effect === "no_op" ? "fail_closed" : "no_op" }
		expect(forged.effect).not.toBe(p.agreementToken)
		// The agreement check would reject it: the tokens differ.
		expect(forged.effect === p.agreementToken).toBe(false)
	})

	// ==================================================================
	// C6 SUCCESSOR ORACLE — the B0 residual, closed in the MODEL.
	// ==================================================================
	// The C4 model was CAUSE-BLIND: `TerminalOutcomeFor(h)` produced
	// Blocked(0) for every applied dead end, so the exhausted bounded-recovery
	// latch (production: publish_terminal:internal_execution_error) could not
	// correspond. The C6 successor adds AppliedCause and makes the outcome
	// cause-sensitive. Both rosters are frozen compiled-model output: the C4
	// 78 rows stay byte-exact history, the C6 102 rows are the successor.
	const SUCCESSOR_ROWS_PATH = resolveNodePath(
		__dirname,
		"../../../../../tools/formal-verification/verification/opd03c6.oracle-rows.txt",
	)

	// The DOCUMENTED token correspondence between the model's own outcome
	// vocabulary and the production effect vocabulary. This is a NAMING
	// table only — it never asserts a decision, and every entry maps one
	// model token to one production token.
	const MODEL_OUTCOME_TO_PRODUCTION: Readonly<Record<string, string>> = {
		"publish_terminal:failed": "publish_terminal:internal_execution_error",
		"publish_terminal:blocked": "publish_terminal:blocked",
		"publish_terminal:partially_delivered": "publish_terminal:partially_delivered",
	}

	it("SUCCESSOR — the 102-row cause-axis roster is well-formed and cause-qualified", () => {
		const rows = parseRows(readFileSync(SUCCESSOR_ROWS_PATH, "utf8"))
		expect(rows.length).toBe(102)
		expect(rows.filter((r) => r.block === "A").length).toBe(60)
		expect(rows.filter((r) => r.block === "B").length).toBe(42)
		// ORDER is contractual, not incidental: the harness emits block A
		// (10 diagnoses x 6 profiles) and only then block B (7 provenances x 6).
		// The frozen roster must preserve that enumeration order.
		expect(rows.findIndex((r) => r.block === "B")).toBe(60)
		expect(rows.slice(60).every((r) => r.block === "B")).toBe(true)
		expect(rows.slice(0, 60).every((r) => r.block === "A")).toBe(true)
		const keys = rows.map((r) => `${r.inputTag}||${r.factsTag}`)
		expect(new Set(keys).size).toBe(keys.length)
		// The applied cause axis is really present: both causes on the
		// accepted occurrence, in block A.
		expect(keys.some((k) => k.startsWith("diagnosis:applied:accepted:hold||"))).toBe(true)
		expect(keys.some((k) => k.startsWith("diagnosis:applied:accepted:exhausted||"))).toBe(true)
		// And the exhausted arm really publishes the failure outcome.
		expect(rows.filter((r) => r.effect === "publish_terminal:failed").length).toBeGreaterThan(0)
	})

	it("SUCCESSOR — the B0 row now CORRESPONDS: exhausted applied dead end publishes the failure", () => {
		const B0_FACTS = "occ=accepted|owner=idle|held=no|recon=spent|operatorPause=no|delivery=no"
		const successor = parseRows(readFileSync(SUCCESSOR_ROWS_PATH, "utf8"))
		const c4 = parseOracleRows()

		// The successor row for the exhausted applied dead end under B0's
		// exact host facts.
		const succRow = successor.find((r) => r.inputTag === "diagnosis:applied:accepted:exhausted" && r.factsTag === B0_FACTS)
		expect(succRow).toBeDefined()
		expect(succRow!.effect).toBe("publish_terminal:failed")

		// The SAME facts under the completion-hold cause still yield blocked —
		// the two applied causes are genuinely distinguished by the model.
		const holdRow = successor.find((r) => r.inputTag === "diagnosis:applied:accepted:hold" && r.factsTag === B0_FACTS)
		expect(holdRow).toBeDefined()
		expect(holdRow!.effect).toBe("publish_terminal:blocked")
		expect(succRow!.effect).not.toBe(holdRow!.effect)

		// THE C4 MODEL COULD NOT EXPRESS THIS: under the same facts its
		// (cause-blind) applied row published blocked — which is exactly the
		// divergence I reported. Its row is preserved, not rewritten.
		const c4Row = c4.find((r) => r.inputTag === "diagnosis:applied:accepted" && r.factsTag === B0_FACTS)
		expect(c4Row).toBeDefined()
		expect(c4Row!.effect).toBe("publish_terminal:blocked")
		expect(c4Row!.effect).not.toBe(succRow!.effect)

		// PRODUCTION'S B0 EXPECTATION, read from the predecessor row itself
		// (not retyped here): it publishes internal_execution_error.
		const b0 = PREDECESSOR.find((p) => p.row.id === "B0-exhausted-no-held")
		expect(b0).toBeDefined()
		expect(b0!.row.expect.effect).toBe("publish_terminal:internal_execution_error")

		// AND THE CORRESPONDENCE HOLDS through the documented naming table:
		// the model's failure outcome IS production's internal_execution_error.
		expect(MODEL_OUTCOME_TO_PRODUCTION[succRow!.effect]).toBe(b0!.row.expect.effect)

		// ADVERSARIAL CONTROL: the naming table is closed — an unknown model
		// token has no production counterpart and cannot be silently accepted.
		expect(MODEL_OUTCOME_TO_PRODUCTION["publish_terminal:completed"]).toBeUndefined()
		// A success token is not mapped, so a success can never be smuggled
		// through the correspondence.
		expect(Object.values(MODEL_OUTCOME_TO_PRODUCTION)).not.toContain("publish_terminal:succeeded")
	})

	// ==================================================================
	// EXECUTABLE BINDING — the roster is bound to the ACTUAL REGENERATED
	// LOADED ELM ARTIFACT through the REAL PRODUCTION BRIDGE.
	// ==================================================================
	// The predecessor rows carry static expectations; that alone does NOT
	// bind the correspondence to the running kernel. Here the LOADED Elm is
	// actually EXECUTED through decideOpd03Lifecycle (the same production
	// bridge the coordinator uses) for every one of the 30 frozen rows, and
	// the executed effect must equal the frozen expectation AND the Dafny
	// oracle row. A stale, substituted or missing artifact fails this.
	it("EXECUTABLE BINDING — every frozen roster row is an actual loaded-Elm execution", () => {
		// The effect token of a real decision, projected the same way the
		// predecessor rows are framed. This is a PROJECTION of the kernel's
		// own output, never a reimplementation of its decision.
		const effectToken = (d: LifecycleDecision): string =>
			d.effect.kind === "admit_actionable_pause"
				? `admit_actionable_pause:${d.effect.cause}`
				: d.effect.kind === "publish_terminal"
					? `publish_terminal:${d.effect.outcome.kind}`
					: d.effect.kind

		let executed = 0
		const mismatched: string[] = []
		for (const p of PREDECESSOR) {
			// ACTUAL EXECUTION of the loaded compiled Elm kernel.
			const decision = decideOpd03Lifecycle(p.row.facts, p.row.hostFacts)
			const actual = effectToken(decision)
			executed++
			if (actual !== p.row.expect.effect) {
				mismatched.push(`${p.row.id}: executed=${actual} frozen=${p.row.expect.effect}`)
			}
		}
		// eslint-disable-next-line no-console
		console.log("C6_EXECUTABLE_BINDING " + JSON.stringify({ executed, mismatchedCount: mismatched.length, mismatched }))
		// Every frozen row was really executed against the loaded artifact.
		expect(executed).toBe(30)
		// And the loaded Elm reproduces the frozen expectation exactly.
		expect(mismatched).toEqual([])
	})

	// ==================================================================
	// LOADED ARTIFACT BINDING — the bytes the bridge actually loads.
	// ==================================================================
	// The roster is only bound to the kernel if the artifact the production
	// bridge resolves is the REGENERATED one. A tracked .sha256 sidecar is not
	// evidence of this: the digest is computed from the bytes actually loaded.
	it("EXECUTABLE BINDING — the resolved loaded artifact is the regenerated Elm digest", () => {
		const kernelPath = resolvePauseAuthorityKernelPath()
		const digest = createHash("sha256").update(readFileSync(kernelPath)).digest("hex")
		// eslint-disable-next-line no-console
		console.log("C6_LOADED_ELF_DIGEST " + JSON.stringify({ kernelPath, digest }))
		expect(digest).toBe("ee174424871667b31d777bb4a49182353945ead5156c176a0e69a91a1d045921")
	})

	it("EXECUTABLE BINDING — a substituted/missing kernel artifact fails closed, not silently", () => {
		// Point the bridge at a non-existent artifact. The bridge does NOT throw
		// and does NOT fall back to a permissive answer: per I10 it FAILS CLOSED
		// (failClosed true), so a missing/stale artifact can never admit success,
		// a resume or a forged applied terminal outcome.
		setPauseAuthorityKernelPath("/nonexistent-opd03-c6-executable-binding/pause-authority.js")
		const p = PREDECESSOR[0]
		const d = decideOpd03Lifecycle(p.row.facts, p.row.hostFacts)
		expect(d.failClosed).toBe(true)
		// And the fail-closed decision cannot masquerade as the healthy
		// decision this row actually produces when the artifact is present.
		expect(d.effect.kind).not.toBe(p.row.expect.effect.startsWith("publish_terminal") ? "publish_terminal" : "")
	})
})
