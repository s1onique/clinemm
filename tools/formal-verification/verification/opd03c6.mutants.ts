/**
 * ACT-CLINEMM-OPD-03-C6 — SEMANTIC MUTANT CAMPAIGN (proof layer), SUCCESSOR of
 * opd03c4.mutants.ts (preserved byte-exact as C4 history).
 *
 * WHY A SUCCESSOR RUNNER IS REQUIRED AND NOT OPTIONAL: the C4 runner anchors
 * each mutant by LITERAL TEXT against opd03c4.lifecycle-authority.dfy. The C6
 * successor model changed the very constructs several of those anchors target
 * — `Applied(occ)` gained a cause argument and `TerminalOutcomeFor(h)` became
 * `TerminalOutcomeFor(h, cause)` with a three-branch body — so those anchors
 * no longer occur in opd03c6.lifecycle-authority.dfy and the C4 rejections
 * CANNOT be reused as C6 proof. The semantic TARGET of every mutant is
 * unchanged; only the anchor text is re-bound to the successor source.
 *
 * Each mutant is a PRECISE textual mutation of the verified Dafny model. The
 * runner copies the model to an isolated file, applies the mutation, runs a
 * fresh `dafny verify`, and records whether the INTENDED semantic lemma was
 * rejected. A parse/build failure is NOT semantic detection and is reported
 * separately. The base model is never modified: the runner asserts its hash is
 * unchanged after the campaign and deletes every isolated copy.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, unlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const DIR = join(process.cwd(), "tools/formal-verification/verification")
const BASE = join(DIR, "opd03c6.lifecycle-authority.dfy")
const MUTANT = join(DIR, "opd03c6.mutant.dfy")
const DAFNY = "/run/current-system/sw/bin/dafny"
const ENV_PATH = "/opt/homebrew/bin:/run/current-system/sw/bin:/usr/bin:/bin"

interface Mutant {
	readonly id: string
	readonly invariant: string
	readonly find: string
	readonly replace: string
	/** The lemma expected to reject this mutation. */
	readonly expectLemma: string
	/** Records WHICH anchor changed relative to the C4 runner, and why. */
	readonly reanchor?: string
}

const MUTANTS: readonly Mutant[] = [
	{
		id: "M01",
		invariant: "I04 applied dead end must be a terminal non-success, not a pause",
		find: "      else PublishTerminal(TerminalOutcomeFor(h, cause))",
		replace: "      else AdmitActionablePause(0)",
		expectLemma: "AppliedDeadEndIsTerminal",
		reanchor: "TerminalOutcomeFor gained the cause argument in the C6 successor",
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
		replace: "    case PRequestedOnly => Applied(r.acceptedOccurrence, CompletionHoldDeadEnd)",
		expectLemma: "RequestedOnlyNeverEstablishesAppliedStop",
		reanchor: "the applied constructor now carries a cause",
	},
	{
		id: "M04",
		invariant: "I03 a foreign occurrence must be rejected",
		find: "      if occ != h.acceptedOccurrence then FailClosed",
		replace: "      if occ != h.acceptedOccurrence then PublishTerminal(TerminalOutcomeFor(h, cause))",
		expectLemma: "ForeignOccurrenceRejected",
		reanchor: "TerminalOutcomeFor gained the cause argument",
	},
	{
		id: "M05",
		invariant: "I03 a stale/superseded occurrence must not be accepted",
		find: "      if occ == r.acceptedOccurrence then Applied(occ, cause) else NoMatchingAppliedTerminal",
		replace: "      Applied(occ, cause)",
		expectLemma: "ForeignProvenanceNeverEstablishesAppliedStop",
		reanchor: "the applied constructor now carries a cause",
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
		find: "    if h.deliveryEstablished then PartiallyDelivered(0)",
		replace: "    if true then PartiallyDelivered(0)",
		expectLemma: "PartialDeliveryRequiresDeliveryFact",
		reanchor: "the outcome function is now a three-branch cause-sensitive body",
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
		replace: "    case PMissing => Applied(r.acceptedOccurrence, CompletionHoldDeadEnd)",
		expectLemma: "MissingOrAmbiguousProvenanceIsAFault",
		reanchor: "the applied constructor now carries a cause",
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
			expected: m.expectLemma,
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

	const isParseFailure = /parse error|resolution error|cannot resolve|not found/i.test(output)
	// DAFNY DOES NOT PRINT THE LEMMA NAME. It prints the LINE of the failing
	// postcondition/assertion. So the intended target is recognised by mapping
	// the reported error lines onto the lemma's own line span in the source.
	// (This replaces an earlier name-match check that could never succeed and
	// whose fallback silently classified everything as REJECTED.)
	const rejectedAtLemma = errorLines(output).some((ln) => withinLemma(m.expectLemma, ln))
	let outcome: Result["outcome"]
	if (exitCode === 0) {
		outcome = "SURVIVED"
	} else if (isParseFailure) {
		outcome = "NOT_APPLIED_OR_PARSE"
	} else if (rejectedAtLemma) {
		outcome = "REJECTED"
	} else {
		// Failed, but NOT at the intended lemma. This is NOT success: it is
		// reported distinctly so it can never be counted as semantic detection.
		outcome = "REJECTED_ELSEWHERE"
	}

	attemptedCleanup()

	results.push({
		id: m.id,
		outcome,
		expected: m.expectLemma,
		detail:
			outcome === "REJECTED"
				? `rejected inside ${m.expectLemma} (error lines ${errorLines(output).join(",")})`
				: outcome === "SURVIVED"
					? "no lemma rejected the mutation"
					: outcome === "NOT_APPLIED_OR_PARSE"
						? "parse/resolution failure — not semantic detection"
						: `rejected, but outside ${m.expectLemma} (error lines ${errorLines(output).join(",")})`,
	})
}

/** The line numbers Dafny reported an error against. */
function errorLines(output: string): readonly number[] {
	const lines: number[] = []
	const re = /\.dfy\((\d+),/g
	let hit: RegExpExecArray | null
	while ((hit = re.exec(output)) !== null) {
		lines.push(Number(hit[1]))
	}
	return lines
}

/**
 * Does `lineNumber` fall inside the declared span of lemma `name` in the base
 * model? The span runs from the `lemma <name>` line to the lemma body's closing
 * brace, and the postcondition lines Dafny cites sit inside it.
 */
function withinLemma(name: string, lineNumber: number): boolean {
	const lines = baseText.split("\n")
	const start = lines.findIndex((l) => l.trim().startsWith(`lemma ${name}(`))
	if (start < 0) return false
	let end = start
	for (let i = start + 1; i < lines.length; i++) {
		if (lines[i].trim() === "}") {
			end = i
			break
		}
		// A new declaration means we ran past this lemma.
		if (/^\s*(lemma|function|predicate|method|ghost predicate|datatype)\b/.test(lines[i])) {
			end = i
			break
		}
	}
	// Dafny reports one-based line numbers; the array is zero-based.
	return lineNumber - 1 >= start && lineNumber - 1 <= end
}

function attemptedCleanup(): boolean {
	try {
		unlinkSync(MUTANT)
		return true
	} catch {
		return false
	}
}

// The base model must be untouched by the campaign.
const afterHash = sha(readFileSync(BASE, "utf8"))
const baseUnchanged = afterHash === baseHash

const rejected = results.filter((r) => r.outcome === "REJECTED")
const survived = results.filter((r) => r.outcome === "SURVIVED")
const notApplied = results.filter((r) => r.outcome === "NOT_APPLIED_OR_PARSE")

console.log("C6_PROOF_MUTANTS " + JSON.stringify({
	total: MUTANTS.length,
	rejected: rejected.length,
	survived: survived.length,
	notAppliedOrParse: notApplied.length,
	baseUnchanged,
	baseHash,
	rows: results,
}, null, 2))

if (!baseUnchanged || survived.length > 0 || notApplied.length > 0 || rejected.length !== MUTANTS.length) {
	process.exitCode = 1
}
