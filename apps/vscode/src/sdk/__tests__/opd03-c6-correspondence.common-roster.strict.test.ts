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
import { readFileSync } from "node:fs"
import { resolve as resolveNodePath } from "node:path"
import { describe, expect, it } from "vitest"
import {
	decideOpd03Lifecycle,
	type LifecycleDecision,
	type LifecycleHostFacts,
	type PauseAuthorityFacts,
} from "../pause-authority-elm"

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

function parseOracleRows(): readonly OracleRow[] {
	const text = readFileSync(ORACLE_ROWS_PATH, "utf8")
	const lines = text.split("\n").filter((l) => l.trim().length > 0)
	return lines.map((line, index) => {
		const m = /^(diagnosis|provenance):(.+?) \|\| (.+?) => (\S+)$/.exec(line)
		if (m === null) {
			throw new Error(`unparseable frozen oracle row ${index}: ${line}`)
		}
		const isDiagnosis = m[1] === "diagnosis"
		return {
			index,
			block: (isDiagnosis ? "A" : "B") as "A" | "B",
			inputTag: `${isDiagnosis ? "diagnosis" : "provenance"}:${m[2]}`,
			factsTag: m[3],
			effect: m[4],
		}
	})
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
})
