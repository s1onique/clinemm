/**
 * ACT-CLINEMM-HAA-04-03-C7 — TRANSLATED-ORACLE CORRESPONDENCE.
 *
 * The oracle rows come from EXECUTING the verified Dafny C7 model
 * (`tools/formal-verification/verification/haa0403c7.harness.dfy`, translated
 * with `dafny translate js --include-runtime`). This suite decides EVERY row
 * with the REAL production seam: `observePreparationAttribution` /
 * `observeSubmittedRequestLineage`
 * (sdk/packages/core/src/observability/context-economics-preparation-capture.ts,
 * resolved through the real `@cline/core` vitest stub re-export).
 *
 * Without `HAA0403C7_ORACLE_PATH` the suite is SKIPPED (it never pretends to
 * have executed the oracle). With it, a missing/extra/duplicate row fails.
 */
import { readFileSync } from "node:fs"
import {
	clearPreparationAttribution,
	getPreparationAttributionRecords,
	observePreparationAttribution,
	observeSubmittedRequestLineage,
	setPreparationAttributionCaptureArmed,
} from "@cline/core"
import { describe, expect, it } from "vitest"

const ORACLE_PATH = process.env.HAA0403C7_ORACLE_PATH ?? ""
const HAS_ORACLE = ORACLE_PATH.length > 0

interface RepFact {
	readonly fingerprint?: string
	readonly representation?: string
	readonly representationVersion?: number
}

/** Map the harness's canonical representation code to the production input. */
function repFromCode(code: string): RepFact | undefined {
	if (code === "A") return undefined
	const parts = code.split(":")
	if (parts[0] === "p") return { fingerprint: parts[1] as string }
	if (parts[0] === "c") {
		return {
			fingerprint: parts[1] as string,
			representation: parts[2] as string,
			representationVersion: Number(parts[3]),
		}
	}
	throw new Error(`unrecognized representation code: ${code}`)
}

const BASE = { sessionId: "S-C7", taskId: "T-C7", modelId: "m1", providerId: "p" }

function arm(): void {
	clearPreparationAttribution()
	setPreparationAttributionCaptureArmed(true)
}

function prep(preparationRequestId: string | undefined, over: Record<string, unknown> = {}): void {
	observePreparationAttribution({
		context: {
			...(preparationRequestId !== undefined ? { preparationRequestId } : {}),
			...BASE,
			...over,
		},
		originalBytes: 10,
		projectedBytes: 8,
		compositeEdge: false,
		observedAt: 1,
	} as never)
}

function submit(
	preparationRequestId: string | undefined,
	attemptId: string | undefined,
	finalRepresentation: RepFact | undefined,
	over: Record<string, unknown> = {},
): boolean {
	return observeSubmittedRequestLineage({
		...BASE,
		...(preparationRequestId !== undefined ? { preparationRequestId } : {}),
		...(attemptId !== undefined ? { attemptId } : {}),
		...(finalRepresentation !== undefined ? { finalRepresentation } : {}),
		observedAt: 2,
		...over,
	} as never)
}

function lastRecord() {
	const records = getPreparationAttributionRecords()
	return records[records.length - 1]!
}

/** REL|<prev>|<cur> -> the production FINAL representation equality relation. */
function decideRelation(prevCode: string, curCode: string): string {
	arm()
	if (prevCode !== "A") {
		prep("PREP-0")
		submit("PREP-0", "ATT-0", repFromCode(prevCode))
	}
	prep("PREP-1")
	submit("PREP-1", "ATT-1", repFromCode(curCode))
	return lastRecord().finalRepresentationRelation ?? "unknown"
}

/** Fill the bounded scope scratch past its capacity so the target is LOST. */
function evictScopes(targetFirst: () => void): void {
	targetFirst()
	for (let i = 0; i < 32; i++) {
		const over = { sessionId: `S-C7-EVICT-${i}` }
		prep("PREP-EV", over)
		submit("PREP-EV", "ATT-EV", { fingerprint: "e", representation: "final", representationVersion: 1 }, over)
	}
}

/**
 * LINEAGE|<state>|<prev>|<cur>|<scope>|<id> -> the production transition facts:
 * predecessor|classification|surface|finalRepresentationRelation.
 */
function decideLineage(state: string, prevCode: string, curCode: string, scope: string, identity: string): string {
	arm()
	const prevRep = repFromCode(prevCode)
	const curRep = repFromCode(curCode)
	if (state === "N") {
		prep("PREP-1")
		submit("PREP-1", "ATT-1", curRep)
	} else if (state === "L") {
		evictScopes(() => {
			prep("PREP-0")
			submit("PREP-0", "ATT-0", prevRep)
		})
		prep("PREP-1")
		submit("PREP-1", "ATT-1", curRep)
	} else if (state === "H") {
		prep("PREP-0")
		submit("PREP-0", "ATT-0", prevRep)
		prep("PREP-1")
		submit("PREP-1", "ATT-1", curRep)
	} else if (state === "HX") {
		prep("PREP-0", { modelId: "m1" })
		submit("PREP-0", "ATT-0", prevRep, { modelId: "m1" })
		prep("PREP-1", { modelId: "m2" })
		submit("PREP-1", "ATT-1", curRep, { modelId: "m2" })
	} else {
		throw new Error(`unrecognized lineage state ${state}`)
	}
	const record = lastRecord()
	// The scope/identity facts the model key declares must be the PRODUCTION
	// facts too: the harness key is not a permission to assume them.
	expect(record.scope).toBe(scope)
	expect(record.identity).toBe(identity)
	return [record.predecessor, record.classification, record.surface, record.finalRepresentationRelation ?? "unknown"].join("|")
}

/** BIND|<tag>|<mask> -> whether the production seam NEWLY binds the submission. */
function decideBind(tag: string): string {
	arm()
	let bound = false
	if (tag === "b1") {
		prep("PREP-1")
		bound = submit("PREP-1", "ATT-1", repFromCode("c:x:final:1"))
	} else if (tag === "b2") {
		prep("PREP-1")
		bound = submit("PREP-1", undefined, repFromCode("c:x:final:1"))
	} else if (tag === "b3") {
		prep(undefined)
		bound = submit(undefined, "ATT-1", repFromCode("c:x:final:1"))
	} else if (tag === "b4") {
		prep("PREP-1", { sessionId: undefined })
		bound = submit("PREP-1", "ATT-1", repFromCode("c:x:final:1"), { sessionId: undefined })
	} else if (tag === "b5") {
		prep("PREP-X")
		bound = submit("PREP-Y", "ATT-1", repFromCode("c:x:final:1"))
	} else if (tag === "b6") {
		prep("PREP-1", { modelId: "m1" })
		bound = submit("PREP-1", "ATT-1", repFromCode("c:x:final:1"), { modelId: "m2" })
	} else if (tag === "b7") {
		prep("PREP-1")
		expect(submit("PREP-1", "ATT-1", repFromCode("c:x:final:1"))).toBe(true)
		bound = submit("PREP-1", "ATT-1", repFromCode("c:x:final:1"))
	} else if (tag === "b8") {
		prep("PREP-1")
		expect(submit("PREP-1", "ATT-1", repFromCode("c:x:final:1"))).toBe(true)
		bound = submit("PREP-1", "ATT-2", repFromCode("c:x:final:1"))
		// No second E2 row for a distinct retry attempt of ONE preparation.
		expect(getPreparationAttributionRecords()).toHaveLength(1)
	} else {
		throw new Error(`unrecognized bind tag ${tag}`)
	}
	return String(bound)
}

function rowKey(line: string): { key: string; value: string } {
	const f = line.split("|")
	if (f[0] === "REL") return { key: f.slice(0, 3).join("|"), value: f[3] as string }
	if (f[0] === "LINEAGE") return { key: f.slice(0, 6).join("|"), value: f.slice(6).join("|") }
	if (f[0] === "BIND") return { key: f.slice(0, 3).join("|"), value: f[3] as string }
	throw new Error(`unrecognized oracle row: ${line}`)
}

function loadOracle(): Map<string, string> {
	const rows = new Map<string, string>()
	for (const raw of readFileSync(ORACLE_PATH, "utf8").split("\n")) {
		const line = raw.trim()
		if (line.length === 0) continue
		const { key, value } = rowKey(line)
		expect(rows.has(key), `duplicate oracle row ${key}`).toBe(false)
		rows.set(key, value)
	}
	return rows
}

const oracle = HAS_ORACLE ? loadOracle() : new Map<string, string>()
const grid = HAS_ORACLE ? describe : describe.skip

function decide(key: string): string {
	const f = key.split("|")
	if (f[0] === "REL") return decideRelation(f[1] as string, f[2] as string)
	if (f[0] === "LINEAGE") {
		return decideLineage(f[1] as string, f[2] as string, f[3] as string, f[4] as string, f[5] as string)
	}
	if (f[0] === "BIND") return decideBind(f[1] as string)
	throw new Error(`unrecognized oracle key: ${key}`)
}

grid("ACT-CLINEMM-HAA-04-03-C7 — translated Dafny oracle vs the actual TS capture seam", () => {
	it("ORACLE_ROSTER: the executed model rows are exactly the rows this suite decides", () => {
		expect(oracle.size).toBe(94)
	})

	for (const key of HAS_ORACLE ? [...oracle.keys()] : []) {
		it(key, () => {
			const expected = oracle.get(key)
			expect(expected, `missing oracle row ${key}`).toBeDefined()
			expect(decide(key)).toBe(expected)
		})
	}
})
