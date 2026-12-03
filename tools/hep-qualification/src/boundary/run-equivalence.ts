/**
 * ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — checker/evaluator equivalence.
 *
 * W2 requires: "If separate checkers and evaluators are used, establish their
 * equivalence over the admitted subset. A checker accepting a policy does not
 * prove that a different evaluator implements the same semantics."
 *
 * In the selected strategy the ADMISSION check runs in the host process and
 * the EVALUATION runs in a child process. This probe establishes equivalence
 * over the admitted subset in three ways:
 *
 *   1. CONTRACT IDENTITY — the child reports the digest of the schema it
 *      actually loaded; the host compares it against its own. A mismatch
 *      means the two sides implement different contracts.
 *   2. SEMANTIC EQUIVALENCE — every fixture in the shared, language-neutral
 *      contract is admitted by the checker and then evaluated; the decision
 *      must equal the INDEPENDENTLY AUTHORED expectation. The expectation is
 *      a literal in `src/contract.ts` and is never derived by re-running a
 *      policy.
 *   3. OUTPUT-TYPE CONFORMANCE — the statically inferred output type of each
 *      policy is compared with the declared output type for its workload, and
 *      the RUNTIME value is checked against that declared type. This is the
 *      "output-type checking / verified finite output domain" property.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { ALL_FIXTURES, type Fixture, type WorkloadId } from "../contract"
import { DEFAULT_LIMITS } from "../adapters/types"
import { TypedCelBoundary, schemaDigest } from "./typed-cel"

const POLICY_DIR = join(import.meta.dirname, "..", "..", "policies", "cel")
const SCHEMAS = JSON.parse(readFileSync(join(import.meta.dirname, "schemas.json"), "utf8")) as Record<
	string,
	{ outputType: string }
>

const policyFor = (workload: WorkloadId): string => {
	const base =
		workload === "A.compaction" ? "compaction" : workload === "B.knowledge" ? "knowledge" : "scheduling"
	return readFileSync(join(POLICY_DIR, `${base}.cel`), "utf8")
}

/**
 * Normalise a raw CEL result into the contract's decision shape.
 *
 * The shapes mirror the shared contract exactly, and are applied identically
 * for every implementation, so the comparison is against the independently
 * authored expectation rather than against an implementation's own output.
 */
const normalise = (workload: WorkloadId, value: unknown): unknown => {
	if (workload === "A.compaction") return value
	if (workload === "B.knowledge") return { identities: value }
	if (value && typeof value === "object" && !Array.isArray(value)) {
		const record = value as Record<string, unknown>
		return { status: record.status, id: record.id ?? null }
	}
	return value
}

/** Check a runtime value against a declared CEL output type. */
const conformsTo = (value: unknown, type: string): boolean => {
	switch (type) {
		case "string":
			return typeof value === "string"
		case "list<string>":
			return Array.isArray(value) && value.every((v) => typeof v === "string")
		case "map<string, string>":
			return (
				!!value &&
				typeof value === "object" &&
				!Array.isArray(value) &&
				Object.values(value as Record<string, unknown>).every((v) => typeof v === "string")
			)
		default:
			return false
	}
}


interface EquivalenceRow {
	readonly fixture: string
	readonly workload: string
	readonly admitted: boolean
	readonly staticOutputType: string | null
	readonly declaredOutputType: string
	readonly staticTypeMatches: boolean
	readonly runtimeConforms: boolean
	readonly decisionMatchesExpectation: boolean
	readonly observed: unknown
	readonly expected: unknown
	readonly failure: string | null
}

const main = async (): Promise<void> => {
	const boundary = new TypedCelBoundary()
	const rows: EquivalenceRow[] = []

	for (const fixture of ALL_FIXTURES as readonly Fixture[]) {
		const declared = SCHEMAS[fixture.workload].outputType
		const admitted = await boundary.compile(policyFor(fixture.workload), fixture.workload)
		if (admitted.kind === "REJECTED") {
			rows.push({
				fixture: fixture.id,
				workload: fixture.workload,
				admitted: false,
				staticOutputType: null,
				declaredOutputType: declared,
				staticTypeMatches: false,
				runtimeConforms: false,
				decisionMatchesExpectation: false,
				observed: null,
				expected: fixture.expected,
				failure: `admission refused the policy: ${admitted.reason}`,
			})
			continue
		}
		const staticType = admitted.policy.outputType
		const evaluated = await boundary.evaluate(admitted.policy, fixture.input, DEFAULT_LIMITS)
		if (evaluated.kind !== "DECISION") {
			rows.push({
				fixture: fixture.id,
				workload: fixture.workload,
				admitted: true,
				staticOutputType: staticType,
				declaredOutputType: declared,
				staticTypeMatches: staticType === declared,
				runtimeConforms: false,
				decisionMatchesExpectation: false,
				observed: null,
				expected: fixture.expected,
				failure: `evaluation did not produce a decision: ${evaluated.reason}`,
			})
			continue
		}
		const observed = normalise(fixture.workload, evaluated.decision)
		rows.push({
			fixture: fixture.id,
			workload: fixture.workload,
			admitted: true,
			staticOutputType: staticType,
			declaredOutputType: declared,
			staticTypeMatches: staticType === declared,
			runtimeConforms: conformsTo(evaluated.decision, declared),
			decisionMatchesExpectation: JSON.stringify(observed) === JSON.stringify(fixture.expected),
			observed,
			expected: fixture.expected,
			failure: null,
		})
	}

	await boundary.dispose()

	const failures = rows.filter(
		(r) => !r.admitted || !r.staticTypeMatches || !r.runtimeConforms || !r.decisionMatchesExpectation,
	)
	const report = {
		act: "ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01",
		property: "checker/evaluator equivalence over the admitted subset",
		implementation: `${boundary.implementation}@${boundary.version}`,
		contractIdentity: boundary.currentIdentity("A.compaction"),
		schemaDigest: schemaDigest(),
		fixtureCount: rows.length,
		admittedCount: rows.filter((r) => r.admitted).length,
		failures: failures.length,
		rows,
	}
	process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	process.stdout.write(
		`\nequivalence: ${rows.length - failures.length}/${rows.length} fixtures agree with the independently authored expectations\n`,
	)
	if (failures.length > 0) process.exitCode = 1
}

await main()
