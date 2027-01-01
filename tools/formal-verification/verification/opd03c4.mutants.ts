/**
 * ACT-CLINEMM-OPD-03-C4 — SEMANTIC MUTANT CAMPAIGN (proof layer).
 *
 * Each mutant is a PRECISE textual mutation of the verified Dafny model. The
 * runner copies the model to an isolated file, applies the mutation, runs a
 * fresh `dafny verify`, and records whether the INTENDED semantic lemma was
 * rejected. A parse/build failure is NOT semantic detection and is reported
 * separately.
 *
 * The base model is never modified: the runner asserts its hash is unchanged
 * after the campaign and deletes every isolated copy.
 *
 * A mutant with no covering lemma SURVIVES — that is a real finding about the
 * model (a missing proof obligation), reported honestly, never hidden.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const DIR = join(process.cwd(), "tools/formal-verification/verification")
const BASE = join(DIR, "opd03c4.lifecycle-authority.dfy")
const MUTANT = join(DIR, "opd03c4.mutant.dfy")
const DAFNY = "/run/current-system/sw/bin/dafny"
const ENV_PATH = "/opt/homebrew/bin:/run/current-system/sw/bin:/usr/bin:/bin"

interface Mutant {
	readonly id: string
	readonly invariant: string
	readonly find: string
	readonly replace: string
	/** The lemma expected to reject this mutation, or null if none covers it. */
	readonly expectLemma: string | null
}

const MUTANTS: readonly Mutant[] = [
	{
		id: "M01",
		invariant: "I04 applied dead end must be a terminal non-success, not a pause",
		find: "      else PublishTerminal(TerminalOutcomeFor(h))",
		replace: "      else AdmitActionablePause(0)",
		expectLemma: "AppliedDeadEndIsTerminal", // lemma added after this mutant SURVIVED
	},
	{
		id: "M02",
		invariant: "I02 non-success terminal must not grant success authority",
		find: "  function PublishNonSuccess(sa: SuccessAuthority): SuccessAuthority\n  {\n    sa\n  }",
		replace:
			"  function PublishNonSuccess(sa: SuccessAuthority): SuccessAuthority\n  {\n    SuccessAuthority(true, true, true)\n  }",
		expectLemma: "NonSuccessNeverGrantsSuccessAuthority",
	},
	{
		id: "M03",
		invariant: "I03 requested-only stop is never an applied terminal",
		find: "    case PRequestedOnly => MissingExpectedOccurrence",
		replace: "    case PRequestedOnly => Applied(r.acceptedOccurrence)",
		expectLemma: "RequestedOnlyNeverEstablishesAppliedStop",
	},
	{
		id: "M04",
		invariant: "I03 a foreign occurrence must be rejected",
		find: "      if occ != h.acceptedOccurrence then FailClosed",
		replace: "      if occ != h.acceptedOccurrence then PublishTerminal(TerminalOutcomeFor(h))",
		expectLemma: "ForeignOccurrenceRejected",
	},
	{
		id: "M05",
		invariant: "I03 a stale/superseded occurrence must not be accepted",
		find: "      if occ == r.acceptedOccurrence then Applied(occ) else NoMatchingAppliedTerminal",
		replace: "      Applied(occ)",
		expectLemma: "ForeignProvenanceNeverEstablishesAppliedStop",
	},
	{
		id: "M06",
		invariant: "I09 pending drain / recoverable hold is never a dead end",
		find: "      else if h.heldOwnerResultConsumable then HoldFinalization",
		replace: "      else if h.heldOwnerResultConsumable then PublishTerminal(Blocked(0))",
		expectLemma: "PendingDrainIsNotTerminal",
	},
	{
		id: "M07",
		invariant: "I04 partial delivery must be inferred from a delivery fact, not prose",
		find: "    if h.deliveryEstablished then PartiallyDelivered(0) else Blocked(0)",
		replace: "    PartiallyDelivered(0)",
		expectLemma: "PartialDeliveryRequiresDeliveryFact", // lemma added after this mutant SURVIVED
	},
	{
		id: "M08",
		invariant: "I12 at most ONE reconciliation attempt per occurrence",
		find: "  predicate MayAdmitAttempt(s: RunState)\n  {\n    s.attempts == 0\n  }",
		replace: "  predicate MayAdmitAttempt(s: RunState)\n  {\n    true\n  }",
		expectLemma: "AtMostOneAttempt",
	},
	{
		id: "M09",
		invariant: "I08 a duplicate/straggler must not overwrite a terminal outcome",
		find: "    case Published(_) => s",
		replace: "    case Published(_) => RunState(Published(o), s.attempts, s.dispatches)",
		expectLemma: "StragglerCannotOverwrite",
	},
	{
		id: "M10",
		invariant: "I05 a legitimate operator-actionable pause must not be terminalised",
		find: "      if h.independentlyActionableOperatorPause then AdmitActionablePause(0)",
		replace: "      if h.independentlyActionableOperatorPause then PublishTerminal(Blocked(0))",
		expectLemma: "LegitimateOperatorPauseConserved",
	},
	{
		id: "M17",
		invariant: "I05/I11 a diagnosis fault ALONE never admits an actionable pause",
		find: "      else FailClosed",
		replace: "      else AdmitActionablePause(0)",
		expectLemma: "FaultAloneNeverAdmitsActionablePause",
	},
	{
		id: "M18",
		invariant: "I03 missing/ambiguous evidence is a fault, not an applied stop",
		find: "    case PMissing => MissingExpectedOccurrence",
		replace: "    case PMissing => Applied(r.acceptedOccurrence)",
		expectLemma: "MissingOrAmbiguousProvenanceIsAFault",
	},
	{
		id: "M19",
		invariant: "I08/I12 eviction must never renew the recovery allowance",
		find: "    RecoveryState(trimmed, r.retiredCount + dropped, r.unknown)",
		replace: "    RecoveryState(trimmed, r.retiredCount, r.unknown)",
		expectLemma: "EvictionNeverRenews",
	},
	{
		id: "M20",
		invariant: "I08 an unknown/unreadable durable record never grants an allowance",
		find: "    r.unknown || (occ in r.retained) || r.retiredCount > 0",
		replace: "    (occ in r.retained) || r.retiredCount > 0",
		expectLemma: "UnknownDurableRecordNeverGrants",
	},
]

const sha = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

interface Result {
	readonly id: string
	readonly outcome: "REJECTED" | "SURVIVED" | "NOT_APPLIED_OR_PARSE"
	readonly expected: string
	readonly detail: string
}

const baseText = readFileSync(BASE, "utf8")
const baseHash = sha(baseText)

const results: Result[] = []

for (const m of MUTANTS) {
	const occurrences = baseText.split(m.find).length - 1
	if (occurrences !== 1) {
		results.push({
			id: m.id,
			outcome: "NOT_APPLIED_OR_PARSE",
			expected: m.expectLemma ?? "(no covering lemma)",
			detail: `mutation site occurred ${occurrences} times (must be exactly 1)`,
		})
		continue
	}

	writeFileSync(MUTANT, baseText.replace(m.find, m.replace), "utf8")

	let output = ""
	let exitCode = 0
	try {
		execFileSync(DAFNY, ["verify", MUTANT], {
			env: { ...process.env, PATH: ENV_PATH },
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		})
	} catch (error) {
		const e = error as { status?: number; stdout?: string; stderr?: string }
		exitCode = e.status ?? 1
		output = `${e.stdout ?? ""}${e.stderr ?? ""}`
	}

	const isParseFailure = /parse error|resolution error|cannot resolve|Duplicate|not found/i.test(output)
	const rejected = exitCode !== 0 && !isParseFailure
	const expected = m.expectLemma ?? "(no covering lemma)"

	let outcome: Result["outcome"]
	let detail: string
	if (isParseFailure) {
		outcome = "NOT_APPLIED_OR_PARSE"
		detail = `well-formedness failure (NOT semantic detection): ${output.split("\n")[0]?.slice(0, 120) ?? ""}`
	} else if (!rejected) {
		outcome = "SURVIVED"
		detail = m.expectLemma === null ? "no lemma covers this behaviour (model gap)" : "expected lemma did not reject"
	} else if (m.expectLemma !== null && output.includes(m.expectLemma)) {
		outcome = "REJECTED"
		detail = `rejected by ${m.expectLemma}`
	} else {
		outcome = "REJECTED"
		const firstError = output
			.split("\n")
			.filter((l) => /Error|Related location|ensures|requires/.test(l))
			.slice(0, 2)
			.join(" | ")
			.slice(0, 200)
		detail = `rejected (exit ${exitCode}); expected ${expected}${output.includes(expected) ? " NAMED in output" : " not named"}; ${firstError}`
	}

	results.push({ id: m.id, outcome, expected, detail })
	unlinkSync(MUTANT)
}

if (existsSync(MUTANT)) unlinkSync(MUTANT)

const afterHash = sha(readFileSync(BASE, "utf8"))
console.log("\n=== OPD-03 C4 PROOF MUTANT CAMPAIGN ===")
console.log(`base model sha256 = ${baseHash}`)
console.log(`restored  sha256 = ${afterHash}`)
console.log(`base model unchanged = ${baseHash === afterHash}`)
console.log("")
for (const r of results) {
	console.log(`${r.id}  ${r.outcome.padEnd(20)}  expect=${r.expected}  ${r.detail}`)
}
const rejectedCount = results.filter((r) => r.outcome === "REJECTED").length
const survivedCount = results.filter((r) => r.outcome === "SURVIVED").length
const brokenCount = results.filter((r) => r.outcome === "NOT_APPLIED_OR_PARSE").length
console.log("")
console.log(`executed=${results.length} rejected=${rejectedCount} survived=${survivedCount} not_applied_or_parse=${brokenCount}`)
if (baseHash !== afterHash) process.exit(2)

