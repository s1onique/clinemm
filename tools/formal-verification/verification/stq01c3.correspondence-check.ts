// ACT-CLINEMM-STQ-01-C3 — EXECUTED COMPILED-ORACLE CORRESPONDENCE COMPARATOR
// for the bounded changed-contract model (stq01c3.completion-commit-eligibility.dfy).
//
// Compares the compiled Dafny oracle rows against the REAL production decision
// `decideCompletionCommitEligibility()` imported from
// apps/vscode/src/sdk/completion-commit-eligibility.ts — the helper BOTH
// completion-commit seams reach through
// SdkSessionEventCoordinator.acceptedControlledNonSuccessTerminalOutcome().
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA = NONE for this file.
//
// Usage:
//   bun stq01c3.correspondence-check.ts <oracle-rows.txt> [--receipt <out.json>]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { decideCompletionCommitEligibility } from "../../../apps/vscode/src/sdk/completion-commit-eligibility"

function optArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) return undefined
	return process.argv[i + 1]
}
function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

// The INDEPENDENT closed domain (defined here, never derived from the oracle).
const OUTCOMES = ["accepted_success", "accepted_non_success", "unestablished"] as const
const OCCURRENCES = ["current", "foreign"] as const
const INCUMBENTS = ["eligible", "held", "denied"] as const
const SITES = ["direct", "deferred"] as const
const MARKERS = ["absent", "this_occurrence", "another_occurrence"] as const
const EXPECTED_DECISIONS = 36
const EXPECTED_RELEASES = 18
const EXPECTED_TOTAL = 54
const EXPECTED_DECISION_PARTITION: Record<string, number> = {
	commit_success: 10,
	hold_deferred: 10,
	deny_unqualified: 10,
	withhold_resumable: 6,
}
const EXPECTED_RELEASE_PARTITION: Record<string, number> = { no_marker: 12, commit: 5, withhold: 1 }
const INCUMBENT_DECISION: Record<string, string> = {
	eligible: "commit_success",
	held: "hold_deferred",
	denied: "deny_unqualified",
}

type Row = {
	readonly kind: "decision" | "release"
	readonly key: string
	readonly o: string
	readonly occ: string
	readonly i?: string
	readonly m?: string
	readonly result: string
}

function expectedKeys(): string[] {
	const keys: string[] = []
	for (const o of OUTCOMES)
		for (const occ of OCCURRENCES)
			for (const i of INCUMBENTS)
				for (const s of SITES) keys.push(`kind=decision;o=${o};occ=${occ};i=${i};s=${s}`)
	for (const m of MARKERS)
		for (const o of OUTCOMES)
			for (const occ of OCCURRENCES) keys.push(`kind=release;m=${m};o=${o};occ=${occ}`)
	return keys
}

function parse(text: string): { rows: Row[]; begin: number; end: number; margins: string[] } {
	const rows: Row[] = []
	let begin = 0
	let end = 0
	const margins: string[] = []
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (line === "STQ01C3_ROWS_BEGIN") begin += 1
		else if (line === "STQ01C3_ROWS_END") end += 1
		else if (/^STQ01C3_(DECISIONS|RELEASES|TOTAL)=/.test(line)) margins.push(line)
		else if (line.startsWith("STQ01C3|")) {
			const parts = line.split("|")
			if (parts.length !== 3) throw new Error(`malformed row: ${line}`)
			const kv: Record<string, string> = {}
			for (const seg of parts[1]!.split(";")) {
				const eq = seg.indexOf("=")
				if (eq < 0) throw new Error(`malformed key segment in: ${line}`)
				kv[seg.slice(0, eq)] = seg.slice(eq + 1)
			}
			const resEq = parts[2]!.indexOf("=")
			if (resEq < 0) throw new Error(`malformed result field in: ${line}`)
			rows.push({
				kind: kv.kind === "release" ? "release" : "decision",
				key: parts[1]!,
				o: kv.o ?? "",
				occ: kv.occ ?? "",
				i: kv.i,
				m: kv.m,
				result: parts[2]!.slice(resEq + 1),
			})
		}
	}
	return { rows, begin, end, margins }
}

function isCurrentAcceptedNonSuccess(row: Row): boolean {
	return row.o === "accepted_non_success" && row.occ === "current"
}

function compare(text: string, perturb?: { key: string; as: string }) {
	const parsed = parse(text)
	const keys = parsed.rows.map((r) => r.key)
	const expected = expectedKeys()
	const missingKeys = expected.filter((k) => !keys.includes(k))
	const extraKeys = keys.filter((k) => !expected.includes(k))
	const duplicateKeys = keys.filter((k, idx) => keys.indexOf(k) !== idx)

	const decisionPartition: Record<string, number> = {}
	const releasePartition: Record<string, number> = {}
	let mismatches = 0
	let invariants = 0
	let compared = 0
	const failures: string[] = []

	for (const row of parsed.rows) {
		const result = perturb && row.key === perturb.key ? perturb.as : row.result
		if (row.kind === "decision") {
			decisionPartition[result] = (decisionPartition[result] ?? 0) + 1
			if (isCurrentAcceptedNonSuccess(row) && result !== "withhold_resumable") {
				invariants += 1
				failures.push(`non-success conservation violated: ${row.key} -> ${result}`)
			}
			if ((row.occ === "foreign" || row.o === "unestablished") && result !== INCUMBENT_DECISION[row.i ?? ""]) {
				invariants += 1
				failures.push(`incumbent conservation violated: ${row.key} -> ${result}`)
			}
			// PRODUCTION COMPARISON on the production-reachable slice: the seam
			// reads the CURRENT occurrence's accepted outcome only.
			if (row.occ === "current") {
				compared += 1
				const production = decideCompletionCommitEligibility({
					acceptedControlledNonSuccessTerminalOutcome: row.o === "accepted_non_success",
				})
				const productionWithholds = production === "withhold_accepted_non_success"
				if (productionWithholds !== (result === "withhold_resumable")) {
					mismatches += 1
					failures.push(`decision mismatch vs production: ${row.key} oracle=${result} production=${production}`)
				}
			}
		} else {
			releasePartition[result] = (releasePartition[result] ?? 0) + 1
			if (row.m === "this_occurrence" && row.occ === "current") {
				compared += 1
				const production = decideCompletionCommitEligibility({
					acceptedControlledNonSuccessTerminalOutcome: row.o === "accepted_non_success",
				})
				const productionWithholds = production === "withhold_accepted_non_success"
				if (productionWithholds !== (result === "withhold")) {
					mismatches += 1
					failures.push(`release mismatch vs production: ${row.key} oracle=${result} production=${production}`)
				}
			}
			if (isCurrentAcceptedNonSuccess(row) && result === "commit") {
				invariants += 1
				failures.push(`deferred non-resurrection violated: ${row.key} -> ${result}`)
			}
			if ((row.m === "absent" || row.m === "another_occurrence") && result !== "no_marker") {
				invariants += 1
				failures.push(`identity fence violated: ${row.key} -> ${result}`)
			}
		}
	}

	const decisionCount = parsed.rows.filter((r) => r.kind === "decision").length
	const releaseCount = parsed.rows.filter((r) => r.kind === "release").length
	const partitionOk =
		Object.entries(EXPECTED_DECISION_PARTITION).every(([k, n]) => decisionPartition[k] === n) &&
		Object.entries(EXPECTED_RELEASE_PARTITION).every(([k, n]) => releasePartition[k] === n) &&
		Object.keys(decisionPartition).length === Object.keys(EXPECTED_DECISION_PARTITION).length &&
		Object.keys(releasePartition).length === Object.keys(EXPECTED_RELEASE_PARTITION).length
	const structuralOk =
		missingKeys.length === 0 &&
		duplicateKeys.length === 0 &&
		extraKeys.length === 0 &&
		decisionCount === EXPECTED_DECISIONS &&
		releaseCount === EXPECTED_RELEASES &&
		parsed.rows.length === EXPECTED_TOTAL &&
		parsed.begin === 1 &&
		parsed.end === 1 &&
		partitionOk
	return {
		ok: mismatches === 0 && invariants === 0 && structuralOk,
		denominator: parsed.rows.length,
		decisionCount,
		releaseCount,
		compared,
		mismatches,
		invariants,
		missingKeys,
		duplicateKeys,
		extraKeys,
		partitionOk,
		decisionPartition,
		releasePartition,
		failures,
		margins: parsed.margins,
	}
}

function main(): void {
	const oraclePath = process.argv[2]
	if (!oraclePath || oraclePath.startsWith("--")) {
		console.error("usage: stq01c3.correspondence-check.ts <oracle-rows.txt> [--receipt <out.json>]")
		process.exit(2)
	}
	const oracleText = readFileSync(oraclePath, "utf8")
	const result = compare(oracleText)
	// NEGATIVE CONTROL: the decision row of the eligible direct seam is perturbed
	// to a successful commit; the comparator MUST detect it.
	const negative = compare(oracleText, {
		key: "kind=decision;o=accepted_non_success;occ=current;i=eligible;s=direct",
		as: "commit_success",
	})
	const negativeControlDetected = negative.ok === false && negative.mismatches + negative.invariants >= 1
	const summary = {
		comparator: "stq01c3.correspondence-check.ts",
		oraclePath,
		oracleSha256: sha256(oracleText),
		...result,
		negativeControlDetected,
		ok: result.ok && negativeControlDetected,
	}
	const receiptPath = optArg("receipt")
	if (receiptPath) writeFileSync(receiptPath, `${JSON.stringify(summary, null, 2)}\n`)
	console.log(JSON.stringify(summary))
	if (!summary.ok) process.exit(1)
}

main()
