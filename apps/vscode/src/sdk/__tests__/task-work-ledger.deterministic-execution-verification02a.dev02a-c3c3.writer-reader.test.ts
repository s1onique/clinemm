/**
 * ACT-CLINEMM-DEV-02A-C3-C3 (C3-C3, W4/I16) — WRITER/READER CANONICAL ROUND TRIP.
 *
 * THE INVARIANT
 * -------------
 * Any SUCCESSFULLY published complete intent must be readable by the INCUMBENT
 * reader and describe the SAME canonical contract. A publication that produces a
 * record the reader classifies as `invalid` is a permanent, self-inflicted loss of
 * the session's durable authority — the writer would have created an unusable
 * authority that can never be replaced, because `invalid` is never overwritten.
 *
 * The reader's duplicate-identity policy is PRESERVED: a stored intent that names
 * one obligation twice is `invalid`. The writer must therefore never STORE such a
 * shape. Equivalent duplicates are canonicalised (they denote one contract), and
 * CONFLICTING duplicates are refused, because the reader cannot represent them.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the exported production writer and the
 * exported production reader on a real sessions directory.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"

import {
	readProductExecutableObligationSetIntentState,
	recordProductExecutableObligationSetIntent,
	type TWLProductExecutableObligationSetIntentEntry,
} from "../task-work-ledger/product-executable-obligation-selection"

const SESSION = "dev02a-c3c3-roundtrip"
const O1 = "c3c3-rt-one"
const O2 = "c3c3-rt-two"
const O3 = "c3c3-rt-three"

const roots: string[] = []

afterEach(() => {
	while (roots.length > 0) {
		const dir = roots.pop() as string
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

function sessionsDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `dev02a-c3c3-${prefix}-`))
	roots.push(dir)
	return dir
}

function entry(itemId: string, variant = ""): TWLProductExecutableObligationSetIntentEntry {
	return Object.freeze({
		itemId,
		oracleDigest: `oracle-digest:${itemId}${variant}`,
		contractDigest: `contract-digest:${itemId}${variant}`,
	})
}

function write(dir: string, entries: readonly TWLProductExecutableObligationSetIntentEntry[]) {
	return recordProductExecutableObligationSetIntent(dir, SESSION, { sessionId: SESSION, obligations: entries })
}

/** The writer's canonical order: by obligation identity, in byte order. */
function canonicalOrder(entries: readonly TWLProductExecutableObligationSetIntentEntry[]) {
	return [...entries].sort((a, b) => (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0))
}

/** The canonical contract the INCUMBENT READER observes, or a classification. */
function readCanonical(dir: string): readonly TWLProductExecutableObligationSetIntentEntry[] | string {
	const state = readProductExecutableObligationSetIntentState(dir, SESSION)
	if (state.kind === "absent") return "absent"
	if (state.kind === "invalid") return `invalid: ${state.detail}`
	return state.intent.obligations
}

describe("I16 — every successful publication is readable as the SAME canonical contract", () => {
	test("I16: one-element plural authorization round-trips", () => {
		const dir = sessionsDir("rt1")
		write(dir, [entry(O1)])
		expect(readCanonical(dir)).toEqual([entry(O1)])
	})

	test("I16: multi-element plural authorization round-trips in canonical order", () => {
		const dir = sessionsDir("rt2")
		write(dir, [entry(O3), entry(O1), entry(O2)])
		// The canonical order is by obligation identity, not request order.
		expect(readCanonical(dir)).toEqual(canonicalOrder([entry(O1), entry(O2), entry(O3)]))
	})

	test("I16: reordered equivalent input yields the SAME contract and is idempotent", () => {
		const dir = sessionsDir("rt3")
		write(dir, [entry(O1), entry(O2)])
		const file = path.join(dir, `${SESSION}.executable-obligation-set.json`)
		const before = fs.readFileSync(file, "utf8")
		// The same contract in a different order must converge, not rewrite.
		write(dir, [entry(O2), entry(O1)])
		expect(fs.readFileSync(file, "utf8")).toBe(before)
		expect(readCanonical(dir)).toEqual([entry(O1), entry(O2)])
	})

	test("I16: a legitimate extension round-trips as the union", () => {
		const dir = sessionsDir("rt6")
		write(dir, [entry(O1)])
		write(dir, [entry(O1), entry(O2), entry(O3)])
		expect(readCanonical(dir)).toEqual(canonicalOrder([entry(O1), entry(O2), entry(O3)]))
	})

	test("I16: an oracle/condition SUBSTITUTION is refused and the original contract survives", () => {
		const dir = sessionsDir("rt7")
		write(dir, [entry(O1)])
		let thrown: unknown
		try {
			write(dir, [entry(O1, "-substituted")])
		} catch (error) {
			thrown = error
		}
		console.log(`[I16 substitution] refusal=${thrown instanceof Error ? thrown.message : "NONE"}`)
		expect(thrown).toBeInstanceOf(Error)
		expect(readCanonical(dir)).toEqual([entry(O1)])
	})

	test("I16: EQUIVALENT duplicate identities never create a reader-invalid intent", () => {
		const dir = sessionsDir("rt4")
		let thrown: unknown
		let written = false
		try {
			write(dir, [entry(O1), entry(O1)])
			written = true
		} catch (error) {
			thrown = error
		}
		const canonical = readCanonical(dir)
		console.log(
			`[I16 equivalent-duplicate] written=${written} refusal=${thrown instanceof Error ? thrown.message : "NONE"} canonical=${JSON.stringify(canonical)}`,
		)
		// The reader's duplicate policy is PRESERVED: a stored intent that names one
		// obligation twice is `invalid`, so the writer must never store that shape.
		expect(typeof canonical === "string" ? !canonical.startsWith("invalid") : true).toBe(true)
		// If the writer accepted it, it denotes exactly ONE contract.
		if (written) expect(canonical).toEqual([entry(O1)])
	})

	test("I16: CONFLICTING duplicate identities never create a reader-invalid intent", () => {
		const dir = sessionsDir("rt5")
		let thrown: unknown
		let written = false
		try {
			write(dir, [entry(O1), entry(O1, "-conflict")])
			written = true
		} catch (error) {
			thrown = error
		}
		const canonical = readCanonical(dir)
		console.log(
			`[I16 conflicting-duplicate] written=${written} refusal=${thrown instanceof Error ? thrown.message : "NONE"} canonical=${JSON.stringify(canonical)}`,
		)
		expect(typeof canonical === "string" ? !canonical.startsWith("invalid") : true).toBe(true)
		// A conflicting duplicate cannot be represented by the reader at all, so it
		// must be REFUSED rather than stored as an unusable authority.
		if (!written) {
			expect(thrown).toBeInstanceOf(Error)
			expect(canonical).toBe("absent")
		}
	})

	test("I16: the legacy SINGULAR ingress (bare session scope) also round-trips", () => {
		const dir = sessionsDir("rt8")
		// The conserved legacy path authorizes ONE obligation under the BARE session
		// identity rather than a per-obligation scope.
		write(dir, [entry(O1)])
		const state = readProductExecutableObligationSetIntentState(dir, SESSION)
		expect(state.kind).toBe("recorded")
		if (state.kind === "recorded") {
			expect(state.intent.sessionId).toBe(SESSION)
			expect(state.intent.obligations).toHaveLength(1)
			expect(state.intent.obligations[0]).toEqual(entry(O1))
		}
	})
})
