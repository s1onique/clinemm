/**
 * ACT-CLINEMM-DEV-02A-C3-C3 (C3-C3, W2/W4) — PUBLICATION DURABILITY, ORPHAN
 * RECOVERY AND CONCURRENT-EXTENSION CONSERVATION OF THE COMPLETE INTENT.
 *
 * THE INVARIANT
 * -------------
 * No publication attempt — successful, failed or UNCERTAIN — may leave the
 * authoritative complete-intent record WEAKER than the contract that was already
 * durable, and no ORPHAN temporary file may ever become authority or permanently
 * prevent a legitimate publication.
 *
 * FAMILIES
 *   I06-I10  every stage of the atomic publication fails deterministically and the
 *            authoritative target record is observed before and after.
 *   I11-I13  competing and interrupted EXTENSIONS: an acknowledged mandatory
 *            extension is never lost and a conflicting contract is never
 *            substituted.
 *   I14-I15  orphan temporary file and temporary-name collision.
 *   D        the declared durability contract, and the observation that the
 *            directory synchronization ACTUALLY RUNS on the success path.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the exported production publication
 * function on a real sessions directory. The stage hook is a TEST SEAM in the
 * incumbent `beforeObligationRecord` style: production never supplies it, and it
 * can only make a publication FAIL.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"

import {
	readProductExecutableObligationSetIntentState,
	recordProductExecutableObligationSetIntent,
	TWL_SET_INTENT_DURABILITY_CONTRACT,
	type TWLProductExecutableObligationSetIntentEntry,
	type TWLProductExecutableObligationSetIntentPublicationStage,
} from "../task-work-ledger/product-executable-obligation-selection"

const INTENT_SUFFIX = ".executable-obligation-set.json"
const SESSION = "dev02a-c3c3-session"
const O1 = "c3c3-obligation-one"
const O2 = "c3c3-obligation-two"
const O3 = "c3c3-obligation-three"

const roots: string[] = []

afterEach(() => {
	while (roots.length > 0) {
		const dir = roots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// already writable or already gone
		}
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

function publish(
	dir: string,
	entries: readonly TWLProductExecutableObligationSetIntentEntry[],
	fault?: (stage: TWLProductExecutableObligationSetIntentPublicationStage) => void,
): readonly string[] {
	const recorded = recordProductExecutableObligationSetIntent(dir, SESSION, { sessionId: SESSION, obligations: entries }, fault)
	return recorded.obligations.map((obligation) => obligation.itemId)
}

/** The authoritative target record exactly as the INCUMBENT READER classifies it. */
function authoritative(dir: string): string[] | "absent" | string {
	const state = readProductExecutableObligationSetIntentState(dir, SESSION)
	if (state.kind === "absent") return "absent"
	if (state.kind === "invalid") return `invalid: ${state.detail}`
	return state.intent.obligations.map((obligation) => obligation.itemId)
}

function temporaryNames(dir: string): string[] {
	return fs
		.readdirSync(dir)
		.filter((name) => name.includes(".tmp."))
		.sort()
}

/** A publication that must FAIL at `stage`, with the target observed before/after. */
function expectPublicationRefusal(
	dir: string,
	stage: TWLProductExecutableObligationSetIntentPublicationStage,
	classification: string,
): void {
	const before = authoritative(dir)
	expect(before).toEqual([O1])
	let thrown: unknown
	try {
		publish(dir, [entry(O1), entry(O2)], (reached) => {
			if (reached === stage) throw new Error(`fixture: publication stage ${stage} failed`)
		})
	} catch (error) {
		thrown = error
	}
	const after = authoritative(dir)
	console.log(`[${stage}] before=${JSON.stringify(before)} after=${JSON.stringify(after)}`)
	expect(thrown).toBeInstanceOf(Error)
	expect((thrown as Error).message).toContain(classification)
	// The authoritative record is never WEAKER after a failed publication.
	expect(Array.isArray(after) ? after : []).toEqual(expect.arrayContaining([O1]))
	// A failed publication never leaves our own temporary file behind.
	expect(temporaryNames(dir)).toEqual([])
}

describe("I06-I09 — a failed publication stage conserves the previous complete intent", () => {
	test("I06: temporary-file creation failure leaves the previous intent authoritative", () => {
		const dir = sessionsDir("i06")
		publish(dir, [entry(O1)])
		expectPublicationRefusal(dir, "temporary_file_creation", "could not be created")
		expect(authoritative(dir)).toEqual([O1])
	})

	test("I07: payload write failure leaves the previous intent authoritative", () => {
		const dir = sessionsDir("i07")
		publish(dir, [entry(O1)])
		expectPublicationRefusal(dir, "payload_write", "could not be written durably")
		expect(authoritative(dir)).toEqual([O1])
	})

	test("I08: file-synchronization failure leaves the previous intent authoritative", () => {
		const dir = sessionsDir("i08")
		publish(dir, [entry(O1)])
		expectPublicationRefusal(dir, "file_synchronization", "could not be written durably")
		expect(authoritative(dir)).toEqual([O1])
	})

	test("I09: publication rename failure leaves the previous intent authoritative", () => {
		const dir = sessionsDir("i09")
		publish(dir, [entry(O1)])
		expectPublicationRefusal(dir, "publication_rename", "could not be published")
		expect(authoritative(dir)).toEqual([O1])
	})
})

describe("I10 — an UNCERTAIN publication is reported and is never weaker", () => {
	test("I10: directory-synchronization failure is an explicit refusal, not an acknowledgement", () => {
		const dir = sessionsDir("i10")
		publish(dir, [entry(O1)])
		const before = authoritative(dir)
		let thrown: unknown
		try {
			publish(dir, [entry(O1), entry(O2)], (stage) => {
				if (stage === "directory_synchronization") throw new Error("fixture: rename durability unproven")
			})
		} catch (error) {
			thrown = error
		}
		const after = authoritative(dir)
		console.log(`[I10] before=${JSON.stringify(before)} after=${JSON.stringify(after)}`)
		// The actor is NOT told the intent is durable.
		expect(thrown).toBeInstanceOf(Error)
		expect((thrown as Error).message).toContain("durability could not be established")
		// The published record is the NEW COMPLETE set: an uncertain publication can
		// only ever be MORE demanding, never weaker.
		expect(after).toEqual([O1, O2])
		expect(temporaryNames(dir)).toEqual([])
	})

	test("I10b: the directory synchronization ACTUALLY RUNS on the success path", () => {
		const dir = sessionsDir("i10b")
		publish(dir, [entry(O1)])
		const reached: TWLProductExecutableObligationSetIntentPublicationStage[] = []
		publish(dir, [entry(O1), entry(O2)], (stage) => {
			reached.push(stage)
		})
		console.log(`[I10b] stages reached on a successful publication: ${JSON.stringify(reached)}`)
		expect(reached).toEqual([
			"temporary_file_creation",
			"payload_write",
			"file_synchronization",
			"publication_rename",
			"directory_synchronization",
		])
		expect(authoritative(dir)).toEqual([O1, O2])
	})
})
describe("I11-I13 — competing and interrupted extensions conserve the acknowledged contract", () => {
	test("I11: two competing legitimate extensions never lose an acknowledged authorization", async () => {
		const dir = sessionsDir("i11")
		publish(dir, [entry(O1)])
		const attempt = async (add: string) => {
			try {
				return { add, admitted: true, result: publish(dir, [entry(O1), entry(add)]) }
			} catch (error) {
				return { add, admitted: false, detail: error instanceof Error ? error.message : String(error) }
			}
		}
		const outcomes = await Promise.all([attempt(O2), attempt(O3)])
		const after = authoritative(dir)
		console.log(`[I11] outcomes=${JSON.stringify(outcomes)} after=${JSON.stringify(after)}`)
		const admitted = outcomes.filter((outcome) => outcome.admitted)
		// The incumbent read-validate-merge-publish is SYNCHRONOUS, so exactly ONE
		// extension establishes the durable set and the other is EXPLICITLY refused
		// (its request now omits the winner's obligation, which is a contraction).
		expect(admitted).toHaveLength(1)
		expect(after).toEqual([O1, admitted[0].add].sort())
		// No acknowledged authorization disappeared.
		expect(after).toContain(O1)
	})

	test("I12: a conflicting contract for the same identity is refused, never last-writer-wins", () => {
		const dir = sessionsDir("i12")
		publish(dir, [entry(O1)])
		let thrown: unknown
		try {
			publish(dir, [entry(O1, "-substituted")])
		} catch (error) {
			thrown = error
		}
		console.log(`[I12] substitution refusal: ${thrown instanceof Error ? thrown.message : "NONE"}`)
		expect(thrown).toBeInstanceOf(Error)
		expect((thrown as Error).message).toContain("WEAKER or DIFFERENT")
		const state = readProductExecutableObligationSetIntentState(dir, SESSION)
		expect(state.kind).toBe("recorded")
		if (state.kind === "recorded") {
			// The ORIGINAL pinned oracle and predicate survive the refusal.
			expect(state.intent.obligations).toEqual([entry(O1)])
		}
	})

	test("I13: an interrupted extension leaves the mandatory extension required", () => {
		const dir = sessionsDir("i13")
		publish(dir, [entry(O1)])
		let thrown: unknown
		try {
			publish(dir, [entry(O1), entry(O2)], (stage) => {
				if (stage === "directory_synchronization") throw new Error("fixture: extension publication interrupted")
			})
		} catch (error) {
			thrown = error
		}
		expect(thrown).toBeInstanceOf(Error)
		const after = authoritative(dir)
		console.log(`[I13] after interrupted extension=${JSON.stringify(after)}`)
		// The unacknowledged extension is nevertheless REQUIRED: dropping back to the
		// previous set is a contraction and must be refused.
		expect(after).toEqual([O1, O2])
		let contraction: unknown
		try {
			publish(dir, [entry(O1)])
		} catch (error) {
			contraction = error
		}
		expect(contraction).toBeInstanceOf(Error)
		expect((contraction as Error).message).toContain("WEAKER or DIFFERENT")
		expect(authoritative(dir)).toEqual([O1, O2])
	})
})

describe("I14-I15 — orphan temporary files never become authority and never block recovery", () => {
	test("I14: an orphan temporary file is not authority and does not prevent publication", () => {
		const dir = sessionsDir("i14")
		const orphan = path.join(dir, `${SESSION}${INTENT_SUFFIX}.tmp.0123456789abcdef`)
		fs.writeFileSync(orphan, "{ this is not a published intent")
		// The orphan is not authority: this session still has NO complete intent.
		expect(authoritative(dir)).toBe("absent")
		expect(publish(dir, [entry(O1)])).toEqual([O1])
		expect(authoritative(dir)).toEqual([O1])
		// The orphan is left alone: it is not this writer's file.
		expect(fs.existsSync(orphan)).toBe(true)
	})

	test("I15: a stale temporary file under the OLD pid-derived name cannot block recovery", () => {
		const dir = sessionsDir("i15")
		// The predecessor's temporary name was `${target}.tmp.${process.pid}`. A stale
		// file at exactly that path collided with the exclusive create and refused
		// every later publication for the life of the process.
		const colliding = path.join(dir, `${SESSION}${INTENT_SUFFIX}.tmp.${process.pid}`)
		const foreignPayload = "foreign writer payload — must never be deleted or adopted"
		fs.writeFileSync(colliding, foreignPayload)
		expect(publish(dir, [entry(O1)])).toEqual([O1])
		expect(publish(dir, [entry(O1), entry(O2)])).toEqual([O1, O2])
		expect(authoritative(dir)).toEqual([O1, O2])
		// Another writer's temporary file is neither adopted nor deleted.
		expect(fs.readFileSync(colliding, "utf8")).toBe(foreignPayload)
		// Our own temporary files are cleaned up.
		expect(temporaryNames(dir)).toEqual([path.basename(colliding)])
	})
})

describe("D — the declared durability contract", () => {
	test("D: the publication declares atomic visibility, file and directory synchronization", () => {
		console.log(`[D] contract=${JSON.stringify(TWL_SET_INTENT_DURABILITY_CONTRACT)}`)
		expect(TWL_SET_INTENT_DURABILITY_CONTRACT.atomicVisibility).toBe("temp-sibling+rename")
		expect(TWL_SET_INTENT_DURABILITY_CONTRACT.fileSynchronization).toContain("before rename")
		expect(TWL_SET_INTENT_DURABILITY_CONTRACT.directorySynchronization).toContain("after rename")
		// The honesty boundary: physical power-loss durability is NOT claimed here.
		expect(TWL_SET_INTENT_DURABILITY_CONTRACT.powerLossQualification).toBe("not claimed in this environment")
	})
})
