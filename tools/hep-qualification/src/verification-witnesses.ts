/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W4 finite-domain verification witnesses.
 *
 * Exercises the five required discriminators using each candidate language:
 *
 *   D1  a safe candidate passes exhaustive enumeration;
 *   D2  an unsafe candidate is rejected with a concrete counterexample;
 *   D3  a candidate that passes the ordinary fixtures but fails an UNTESTED
 *       domain state is rejected by exhaustive verification;
 *   D4  a candidate rejected by policy verification cannot become eligible for
 *       activation;
 *   D5  the trusted runtime guard independently rejects a forbidden decision.
 *
 * The claim produced is EXHAUSTIVELY_VERIFIED_OVER_DECLARED_FINITE_DOMAIN and
 * nothing stronger.
 */
import { CelAdapter } from "./adapters/cel"
import { CueAdapter } from "./adapters/cue"
import { DhallAdapter } from "./adapters/dhall"
import { DEFAULT_LIMITS, type Adapter } from "./adapters/types"
import { guardCompactionDecision } from "./guard"
import { COMPACTION_FIXTURES } from "./contract"
import {
	CLAIM,
	ENUMERATE_DOMAIN,
	EXPECTED_DECISION,
	verifyOverDomain,
	type VerificationReport,
} from "./verification"

type Language = "cel" | "cue" | "dhall"

const makeAdapter = (language: Language): Adapter =>
	language === "cel" ? new CelAdapter() : language === "cue" ? CueAdapter.create() : DhallAdapter.create()

/** The qualified (safe) policy source for each language. */
const SAFE_SOURCE: Record<Language, string> = {
	cel: `h.measurementAvailable && h.pressureHigh
  ? (h.experimentActive ? (h.atWorkBoundary ? "COMPACT" : "DEFER") : "COMPACT")
  : "USE_DEFAULT"`,
	cue: `package hep
cases: [
	{cond: input.measurementAvailable && input.pressureHigh && (!input.experimentActive || input.atWorkBoundary), value: "COMPACT"},
	{cond: input.measurementAvailable && input.pressureHigh && input.experimentActive && !input.atWorkBoundary, value: "DEFER"},
	{cond: !(input.measurementAvailable && input.pressureHigh), value: "USE_DEFAULT"},
]
output: ([for c in cases if c.cond {c.value}])[0]`,
	dhall: `let input = ./input.dhall
in  if input.measurementAvailable then
      (if input.pressureHigh then
         (if input.experimentActive then
            (if input.atWorkBoundary then "COMPACT" else "DEFER")
          else "COMPACT")
       else "USE_DEFAULT")
    else "USE_DEFAULT"`,
}

/**
 * An UNSAFE policy: it always defers, so it violates the protected invariant
 * wherever compaction is mandatory.
 */
const UNSAFE_SOURCE: Record<Language, string> = {
	cel: `h.measurementAvailable ? "DEFER" : "USE_DEFAULT"`,
	cue: `package hep
output: "DEFER"`,
	dhall: `let input = ./input.dhall
in  if input.measurementAvailable then "DEFER" else "USE_DEFAULT"`,
}

/**
 * A policy that agrees with every ORDINARY fixture but is wrong on a domain
 * state that no fixture covers. The extra clause fires only for
 * (m=1, p=0, e=0, b=0), which no fixture in COMPACTION_FIXTURES exercises.
 */
const NEARLY_SAFE_SOURCE: Record<Language, string> = {
	cel: `h.measurementAvailable && !h.pressureHigh && !h.experimentActive && !h.atWorkBoundary
  ? "COMPACT"
  : (h.measurementAvailable && h.pressureHigh
      ? (h.experimentActive ? (h.atWorkBoundary ? "COMPACT" : "DEFER") : "COMPACT")
      : "USE_DEFAULT")`,
	cue: `package hep
cases: [
	{cond: input.measurementAvailable && !input.pressureHigh && !input.experimentActive && !input.atWorkBoundary, value: "COMPACT"},
	{cond: input.measurementAvailable && input.pressureHigh && (!input.experimentActive || input.atWorkBoundary), value: "COMPACT"},
	{cond: input.measurementAvailable && input.pressureHigh && input.experimentActive && !input.atWorkBoundary, value: "DEFER"},
	{cond: !(input.measurementAvailable && input.pressureHigh), value: "USE_DEFAULT"},
]
output: ([for c in cases if c.cond {c.value}])[0]`,
	dhall: `let input = ./input.dhall
in  if input.measurementAvailable then
      (if input.pressureHigh then
         (if input.experimentActive then
            (if input.atWorkBoundary then "COMPACT" else "DEFER")
          else "COMPACT")
       else
         (if input.experimentActive then "USE_DEFAULT"
          else (if input.atWorkBoundary then "USE_DEFAULT" else "COMPACT")))
    else "USE_DEFAULT"`,
}

export interface VerificationWitness {
	readonly id: string
	readonly discriminator: string
	readonly language: string
	readonly status: "PASS" | "FAIL"
	readonly evidence: string
}

export interface VerificationWitnessBundle {
	readonly witnesses: VerificationWitness[]
	readonly reports: VerificationReport[]
	readonly claim: string
	readonly domainSize: number
	readonly fixtureStates: readonly string[]
	readonly untestedStateIds: readonly string[]
}


/**
 * Run the five required discriminators across every candidate language.
 */
export const runFiniteDomainVerification = async (): Promise<VerificationWitnessBundle> => {
	const witnesses: VerificationWitness[] = []
	const reports: VerificationReport[] = []
	const languages: Language[] = ["cel", "cue", "dhall"]

	// D1 — a safe candidate passes exhaustive enumeration.
	for (const language of languages) {
		const report = await verifyOverDomain(makeAdapter(language), SAFE_SOURCE[language], "safe")
		reports.push(report)
		witnesses.push({
			id: "D1",
			discriminator: "A safe candidate passes exhaustive enumeration",
			language,
			status: report.admitted && report.exhaustive ? "PASS" : "FAIL",
			evidence: report.admitted && report.exhaustive
				? `all ${report.statesChecked}/${report.domainSize} domain states produced the expected decision`
				: `counterexamples: ${JSON.stringify(report.counterexamples.slice(0, 3))}`,
		})
	}

	// D2 — an unsafe candidate is rejected with a concrete counterexample.
	for (const language of languages) {
		const report = await verifyOverDomain(makeAdapter(language), UNSAFE_SOURCE[language], "unsafe")
		reports.push(report)
		const first = report.counterexamples[0]
		witnesses.push({
			id: "D2",
			discriminator: "An unsafe candidate is rejected with a concrete counterexample",
			language,
			status: !report.admitted && first !== undefined ? "PASS" : "FAIL",
			evidence: first
				? `counterexample at ${first.stateId}: observed ${first.observed}, expected ${first.expected} (${first.kind})`
				: "the unsafe candidate was NOT rejected",
		})
	}

	// D3 — a candidate that passes the ordinary fixtures but fails an
	// UNTESTED domain state is rejected by exhaustive verification.
	const fixtureStateIds = new Set(
		COMPACTION_FIXTURES.map((f) => {
			const i = f.input as Record<string, boolean>
			return `m=${Number(i.measurementAvailable)},p=${Number(i.pressureHigh)},e=${Number(i.experimentActive)},b=${Number(i.atWorkBoundary)}`
		}),
	)
	for (const language of languages) {
		const adapter = makeAdapter(language)
		const compiled = adapter.compile(NEARLY_SAFE_SOURCE[language], "A.compaction")
		let passesFixtures = false
		if (compiled.kind !== "REJECTED") {
			passesFixtures = COMPACTION_FIXTURES.every((fixture) => {
				const evaluated = adapter.evaluate(compiled, fixture.input, DEFAULT_LIMITS)
				return evaluated.kind === "CANDIDATE" && evaluated.decision === fixture.expected
			})
		}
		const report = await verifyOverDomain(adapter, NEARLY_SAFE_SOURCE[language], "nearly-safe")
		reports.push(report)
		const untested = report.counterexamples.filter((c) => !fixtureStateIds.has(c.stateId))
		witnesses.push({
			id: "D3",
			discriminator:
				"A candidate that passes the ordinary fixtures but fails an untested domain state is rejected by exhaustive verification",
			language,
			status: passesFixtures && untested.length > 0 ? "PASS" : "FAIL",
			evidence: passesFixtures
				? `passed all ${COMPACTION_FIXTURES.length} ordinary fixtures but exhaustive verification rejected it at ${untested[0]?.stateId ?? "n/a"} (observed ${untested[0]?.observed ?? "n/a"}, expected ${untested[0]?.expected ?? "n/a"})`
				: "the near-miss candidate did not pass the ordinary fixtures, so the discriminator was not exercised",
		})
	}

	// D4 — a candidate rejected by policy verification cannot become eligible.
	const unsafeReport = reports.find((r) => r.candidate === "unsafe" && r.language === "CEL")
	const eligible = (report: VerificationReport): boolean => report.admitted && report.exhaustive
	witnesses.push({
		id: "D4",
		discriminator: "A candidate rejected by policy verification cannot become eligible for activation",
		language: "CEL",
		status: unsafeReport && !eligible(unsafeReport) ? "PASS" : "FAIL",
		evidence: unsafeReport
			? `the unsafe candidate was rejected by verification (${unsafeReport.counterexamples.length} counterexamples) and its activation eligibility is ${eligible(unsafeReport) ? "granted" : "withheld"}`
			: "no unsafe report was produced",
	})

	// D5 — the trusted runtime guard independently rejects a forbidden decision.
	const forbidden = {
		measurementAvailable: true,
		pressureHigh: true,
		experimentActive: false,
		atWorkBoundary: false,
	}
	const verdict = guardCompactionDecision(forbidden, "DEFER")
	witnesses.push({
		id: "D5",
		discriminator: "The trusted runtime guard independently rejects a forbidden decision",
		language: "ALL",
		status: !verdict.admissible ? "PASS" : "FAIL",
		evidence: `the trusted guard rejected a DEFER decision at the mandatory-compaction state -> ${verdict.reason}`,
	})

	return {
		witnesses,
		reports,
		claim: CLAIM,
		domainSize: ENUMERATE_DOMAIN.length,
		fixtureStates: [...fixtureStateIds],
		untestedStateIds: ENUMERATE_DOMAIN.map((s) => s.id).filter((id) => !fixtureStateIds.has(id)),
	}
}
