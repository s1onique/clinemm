/**
 * ACT-CLINEMM-LRI-01-C2-C2-COMPARATOR-INTEGRITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 * W1a — FOUR MANDATORY COMPARATOR WITNESSES (R1–R4).
 *
 * These are CONTROLS OF THE COMPARATOR, not correspondence evidence. No
 * production observation is claimed and no expected row is derived from
 * production. They import the ACTUAL comparator and the ACTUAL frozen roster
 * extractor — never a replica — and use the true 49 canonical keys with
 * separately constructed synthetic control rows.
 *
 *   R1  expected/observed sourceDigest MISMATCH            -> must REFUSE
 *   R2  required case outcome fields MISSING on both sides  -> must REFUSE
 *   R3  expected FOREIGN rosterDigest (observed correct)    -> must REFUSE
 *   R4  frozen C06 protectedStateBefore/After               -> must ACCEPT a
 *                                                              valid complete
 *                                                              pair, and REFUSE
 *                                                              mismatch/missing
 *
 * A witness FAILS when the comparator does not produce the REQUIRED result.
 * The process exits non-zero when any witness fails, so the baseline (which
 * demonstrably accepts R1–R3 and refuses R4) is an honest RED.
 */

import {
	type CorrespondenceRow,
	CorrespondenceRefusal,
	type QualificationContext,
	compareRoster,
	createQualificationContext,
	validateRow,
} from "./lri01c2.correspondence-compare"
import { FROZEN_CORRESPONDENCE_PATH } from "./lri01c2.correspondence-roster"
import { contractIndex } from "./lri01c2c2.case-contract"
import { CONTROL_SUBJECT, buildControlRow } from "./lri01c2c2.comparator-control-fixtures"

/** A value that is NOT the admitted control subject's source digest. */
const FOREIGN_SOURCE_DIGEST = "foreign-source-digest-NOT-THE-ADMITTED-SUBJECT"
/** A value that is NOT the frozen roster digest. */
const FOREIGN_ROSTER_DIGEST = "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"

interface WitnessResult {
	name: string
	required: string
	observed: string
	ok: boolean
}

const results: WitnessResult[] = []

function record(name: string, required: string, observed: string, ok: boolean): void {
	results.push({ name, required, observed, ok })
}

/** Summarise a verdict for the witness report. */
function summarize(verdict: { pass: boolean; agreedCount: number; discrepancies: string[] }): string {
	return `pass=${verdict.pass} agreedCount=${verdict.agreedCount} discrepancies=${verdict.discrepancies.length}`
}

function main(): number {
	const rosterPath = `${process.cwd()}/${FROZEN_CORRESPONDENCE_PATH}`
	const context: QualificationContext = createQualificationContext(rosterPath, CONTROL_SUBJECT)
	const keys = context.roster.rows.map((row) => row.caseKey)
	const contract = contractIndex()
	if (keys.length !== 49 || new Set(keys).size !== 49) {
		console.log(`[witness] ROSTER PREREQUISITE BROKEN — ${keys.length} keys`)
		return 1
	}
	console.log(`[witness] roster: ${keys.length} canonical keys, route=${CONTROL_SUBJECT.route}`)

	// The COMPLETE, WELL-FORMED control baseline. Every required per-case field
	// and every required typed evidence fact is present; the comparator must
	// ACCEPT it. If this is broken the witnesses below mean nothing.
	const expectedSide: CorrespondenceRow[] = keys.map((key) =>
		buildControlRow(context.roster, contract.get(key)!, key, "expected"),
	)
	const observedSide: CorrespondenceRow[] = keys.map((key) =>
		buildControlRow(context.roster, contract.get(key)!, key, "observed"),
	)
	const baseline = compareRoster(expectedSide, observedSide, context)
	if (!baseline.pass) {
		console.log(
			`[witness] BASELINE CONTROL BROKEN — a complete control row must be accepted: ${baseline.discrepancies.slice(0, 5).join(" | ")}`,
		)
		return 1
	}
	console.log(
		`[witness] baseline control accepted: ${baseline.agreedCount}/${keys.length} complete control rows agree`,
	)

	// ---- R1 — expected/observed sourceDigest MISMATCH ----------------------
	// The expected side claims a source digest that is NOT the admitted subject.
	{
		const mismatchedExpected = expectedSide.map((row) =>
			row.caseKey === keys[0]
				? ({
						...row,
						provenance: { ...row.provenance, sourceDigest: FOREIGN_SOURCE_DIGEST },
					} as CorrespondenceRow)
				: row,
		)
		const verdict = compareRoster(mismatchedExpected, observedSide, context)
		record(
			"R1 mismatched expected/observed sourceDigest",
			"REFUSE",
			verdict.pass ? `ACCEPTED (${summarize(verdict)})` : `REFUSED (${verdict.discrepancies[0] ?? ""})`,
			!verdict.pass,
		)
	}

	// ---- R2 — missing required case outcome fields on BOTH sides -----------
	// Both sides carry the SAME incomplete outcome (only result=success). Two
	// equally incomplete records must NOT agree.
	{
		const stripped = (rows: CorrespondenceRow[]): CorrespondenceRow[] =>
			rows.map((row) => ({ ...row, outcome: { result: "success" } }) as CorrespondenceRow)
		const verdict = compareRoster(stripped(expectedSide), stripped(observedSide), context)
		record(
			"R2 missing required outcome fields (both sides)",
			"REFUSE",
			verdict.pass ? `ACCEPTED (${summarize(verdict)})` : `REFUSED (${verdict.discrepancies[0] ?? ""})`,
			!verdict.pass,
		)
	}

	// ---- R3 — expected FOREIGN rosterDigest, observed correct --------------
	{
		const foreignExpected = expectedSide.map(
			(row) =>
				({
					...row,
					provenance: { ...row.provenance, rosterDigest: FOREIGN_ROSTER_DIGEST },
				}) as CorrespondenceRow,
		)
		const verdict = compareRoster(foreignExpected, observedSide, context)
		record(
			"R3 expected foreign rosterDigest",
			"REFUSE",
			verdict.pass ? `ACCEPTED (${summarize(verdict)})` : `REFUSED (${verdict.discrepancies[0] ?? ""})`,
			!verdict.pass,
		)
	}

	// ---- R4 — frozen C06 protectedStateBefore / protectedStateAfter --------
	// (a) a valid, complete, independently observed pair must be ACCEPTED;
	// (b) a changed value, a missing side, an empty placeholder and a copied
	//     snapshot reference must all be REFUSED.
	{
		const c06Key = "C06.listFleet.protectedStateConserved"
		const c06Entry = contract.get(c06Key)!
		const c06Row = (outcome: Record<string, unknown>): CorrespondenceRow =>
			buildControlRow(context.roster, c06Entry, c06Key, "observed", { outcome })

		let accepted = false
		let acceptDetail = ""
		try {
			validateRow(
				c06Row({
					protectedStateBefore: {
						taskState: "idle",
						approvalState: "none",
						mutationState: "unchanged",
					},
					protectedStateAfter: {
						taskState: "idle",
						approvalState: "none",
						mutationState: "unchanged",
					},
				}),
				context,
			)
			accepted = true
			acceptDetail = "ACCEPTED"
		} catch (error) {
			acceptDetail = `REFUSED (${error instanceof CorrespondenceRefusal ? error.message : String(error)})`
		}
		record(
			"R4a C06 protectedStateBefore/After (valid, complete, independent)",
			"ACCEPT",
			acceptDetail,
			accepted,
		)

		const negatives: Array<{ name: string; row: CorrespondenceRow }> = [
			{
				name: "R4b C06 protected state CHANGED after the observation",
				row: c06Row({
					protectedStateBefore: {
						taskState: "idle",
						approvalState: "none",
						mutationState: "unchanged",
					},
					protectedStateAfter: {
						taskState: "active",
						approvalState: "none",
						mutationState: "unchanged",
					},
				}),
			},
			{
				name: "R4c C06 protected state MISSING the after snapshot",
				row: c06Row({
					protectedStateBefore: {
						taskState: "idle",
						approvalState: "none",
						mutationState: "unchanged",
					},
				}),
			},
			{
				name: "R4d C06 protected state EMPTY placeholder",
				row: c06Row({ protectedStateBefore: {}, protectedStateAfter: {} }),
			},
			{
				name: "R4e C06 protected state SAME snapshot object in both slots",
				row: (() => {
					const shared = { taskState: "idle", approvalState: "none", mutationState: "unchanged" }
					return c06Row({ protectedStateBefore: shared, protectedStateAfter: shared })
				})(),
			},
		]
		for (const negative of negatives) {
			let refused = false
			let detail = ""
			try {
				validateRow(negative.row, context)
				detail = "ACCEPTED (the comparator accepted it)"
			} catch (error) {
				refused = true
				detail = `REFUSED (${error instanceof CorrespondenceRefusal ? error.message : String(error)})`
			}
			record(negative.name, "REFUSE", detail, refused)
		}
	}

	const failed = results.filter((r) => !r.ok)
	for (const r of results) {
		console.log(
			`[witness] ${r.ok ? "OK" : "FAIL"} ${r.name} :: required=${r.required} observed=${r.observed}`,
		)
	}
	console.log(
		`[witness] witnesses=${results.length} satisfied=${results.length - failed.length} failed=${failed.length}`,
	)
	return failed.length === 0 ? 0 : 1
}

if (import.meta.main) {
	process.exit(main())
}

