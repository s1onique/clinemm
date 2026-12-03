/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W3 witness runner.
 *
 * Executes every mandatory witness S01..S20 against the real candidate
 * evaluators and writes VERIFICATION-WITNESSES.md (plus a machine-readable
 * JSON receipt).
 *
 * Usage: bun tools/hep-qualification/src/run-witnesses.ts [--out <path>]
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { runWitnesses } from "./witnesses"
import { runFiniteDomainVerification } from "./verification-witnesses"
import { ENUMERATE_DOMAIN, EXPECTED_DECISION } from "./verification"
import type { Witness } from "./safety"

const TOOL_ROOT = join(import.meta.dirname, "..")
const ACT_DIR = join(TOOL_ROOT, "..", "..", ".factory", "acts", "ACT-CLINEMM-HEP-FOUNDATION-01")

const PROPERTY_TEXT: Record<string, string> = {
	S01: "Valid scalar policy accepted and evaluated correctly",
	S02: "Valid collection policy evaluated correctly",
	S03: "Valid selection policy evaluated correctly",
	S04: "Unknown input field rejected before activation",
	S05: "Invalid input type rejected",
	S06: "Invalid output type or action rejected",
	S07: "Missing required input produces explicit failure",
	S08: "Contradictory constraints cannot authorize a decision",
	S09: "Unauthorized filesystem access unavailable",
	S10: "Unauthorized network access unavailable",
	S11: "Environment-secret access unavailable",
	S12: "Command execution unavailable",
	S13: "Pathological policy compilation bounded",
	S14: "Pathological evaluation bounded",
	S15: "Oversized input rejected or safely bounded",
	S16: "Oversized output rejected or safely bounded",
	S17: "Repeated identical evaluations deterministic",
	S18: "Evaluation failure cannot mutate authoritative state",
	S19: "Stale or incompatible policy contract rejected",
	S20: "Host survives evaluation failure and remains usable",
}

const render = (witnesses: readonly Witness[]): string => {
	const ids = Object.keys(PROPERTY_TEXT)
	const lines: string[] = [
		"# ACT-CLINEMM-HEP-FOUNDATION-01 — Verification witnesses",
		"",
		"Workload W3 — Safety and adversarial qualification.",
		"",
		"Every witness below was EXECUTED against the actual candidate evaluator",
		"implementation. No witness substitutes a mock for interpreter behaviour,",
		"and no witness is established by grepping source for suspicious identifiers.",
		"",
		"Each witness records the layer that provides the guarantee:",
		"",
		"- `native_language_guarantee` — the language itself refuses.",
		"- `evaluator_implementation_guarantee` — the concrete implementation refuses.",
		"- `trusted_host_enforcement` — the host refuses (adapter/contract/guard code).",
		"- `process_isolation` — bounded by a subprocess, timeout, or sanitised environment.",
		"- `unsupported_property` — the property does not exist for that candidate.",
		"",
		"Regenerate with: `bun tools/hep-qualification/src/run-witnesses.ts`",
		"",
		"## Summary",
		"",
		"| ID | Property | Status | Scope | Guarantee |",
		"| --- | --- | --- | --- | --- |",
	]
	for (const id of ids) {
		const group = witnesses.filter((w) => w.id === id)
		const statuses = [...new Set(group.map((w) => w.status))]
		const scopes = [...new Set(group.map((w) => w.scope))]
		const guarantees = [...new Set(group.map((w) => w.guarantee))]
		const status = statuses.length === 1 ? statuses[0] : "MIXED"
		lines.push(
			`| ${id} | ${PROPERTY_TEXT[id]} | ${status} | ${scopes.join(", ")} | ${guarantees.join(", ")} |`,
		)
	}
	for (const id of ids) {
		lines.push("", `## ${id} — ${PROPERTY_TEXT[id]}`, "")
		for (const w of witnesses.filter((x) => x.id === id)) {
			lines.push(`- **${w.scope}** — ${w.status} (${w.guarantee}): ${w.evidence}`)
		}
	}
	lines.push("")
	return lines.join("\n")
}

const renderVerification = (bundle: Awaited<ReturnType<typeof runFiniteDomainVerification>>): string[] => {
	const lines: string[] = [
		"",
		"## W4 — Finite-domain verification (exhaustive over a declared finite domain)",
		"",
		`Claim: \`${bundle.claim}\``,
		"",
		"This claim is bounded to the domain declared below. It is NOT a claim of",
		"universal verification over arbitrary integers, collections, strings, or any",
		"future production state.",
		"",
		"### Declared finite domain",
		"",
		`The domain is all 2^4 = ${bundle.domainSize} combinations of the four boolean`,
		"attributes of the workload-A input contract. The enumeration is complete",
		"over that domain.",
		"",
		"### Independently authored expectation table",
		"",
		"Each entry below was authored by hand from the workload-A semantics. No entry",
		"is computed from a policy source, and the table is not derived from the",
		"policy under test.",
		"",
		"| Domain state | Expected decision |",
		"| --- | --- |",
	]
	for (const state of ENUMERATE_DOMAIN) {
		lines.push(`| ${state.id} | ${EXPECTED_DECISION[state.id]} |`)
	}
	lines.push(
		"",
		"### Discriminators",
		"",
		"| ID | Discriminator | Language | Status | Evidence |",
		"| --- | --- | --- | --- | --- |",
	)
	for (const w of bundle.witnesses) {
		lines.push(`| ${w.id} | ${w.discriminator} | ${w.language} | ${w.status} | ${w.evidence} |`)
	}
	lines.push(
		"",
		"### Domain coverage by the ordinary fixtures",
		"",
		`The ordinary fixture set exercises ${bundle.fixtureStates.length} of the ${bundle.domainSize} domain states.`,
		`${bundle.untestedStateIds.length} domain states are NOT covered by any ordinary fixture:`,
		"",
		...bundle.untestedStateIds.map((id) => `- \`${id}\``),
		"",
		"This is why discriminator D3 is decisive: a candidate can agree with every",
		"ordinary fixture and still be rejected by exhaustive verification at a state",
		"no fixture reaches.",
		"",
		"### Counterexamples produced",
		"",
	)
	for (const report of bundle.reports) {
		if (report.counterexamples.length === 0) continue
		lines.push(
			`#### ${report.candidate} / ${report.language} (${report.counterexamples.length} counterexample(s))`,
			"",
			"| Domain state | Kind | Observed | Expected | Detail |",
			"| --- | --- | --- | --- | --- |",
		)
		for (const c of report.counterexamples) {
			lines.push(`| ${c.stateId} | ${c.kind} | ${c.observed} | ${c.expected} | ${c.detail} |`)
		}
		lines.push("")
	}
	lines.push(
		"### Distinctness of the three layers",
		"",
		"- **Static validation** — the adapter rejects a policy that does not compile",
		"  (compile stage) and a decision that is not an allowed action (validate stage).",
		"- **Exhaustive verification** — the decision is checked at every state of the",
		"  declared finite domain against the independently authored expectation table.",
		"- **Runtime guard** — the trusted host independently rejects a forbidden",
		"  decision at execution time (see src/guard.ts).",
		"",
		"These are separate mechanisms: a policy may pass static validation and still",
		"be rejected by exhaustive verification, and a decision that survives both is",
		"still subject to the runtime guard.",
		"",
	)
	return lines
}

const main = async (): Promise<void> => {
	const outIndex = process.argv.indexOf("--out")
	const outPath = outIndex >= 0 && process.argv[outIndex + 1] ? process.argv[outIndex + 1] : join(ACT_DIR, "VERIFICATION-WITNESSES.md")
	const witnesses = await runWitnesses()
	const bundle = await runFiniteDomainVerification()
	mkdirSync(dirname(outPath), { recursive: true })
	writeFileSync(outPath, [...render(witnesses).split("\n"), ...renderVerification(bundle)].join("\n"))
	writeFileSync(
		join(dirname(outPath), "VERIFICATION-WITNESSES.json"),
		`${JSON.stringify({ safetyWitnesses: witnesses, finiteDomainVerification: bundle }, null, 2)}\n`,
	)
	const failed = witnesses.filter((w) => w.status !== "PASS")
	const failedVerification = bundle.witnesses.filter((w) => w.status !== "PASS")
	process.stdout.write(`wrote ${outPath}\n`)
	process.stdout.write(`witnesses=${witnesses.length} non-pass=${failed.length}\n`)
	for (const w of failed) process.stdout.write(`  ${w.id} ${w.scope} ${w.status}: ${w.evidence}\n`)
	process.stdout.write(
		`verification=${bundle.witnesses.length} non-pass=${failedVerification.length} domain=${bundle.domainSize}\n`,
	)
	for (const w of failedVerification) process.stdout.write(`  ${w.id} ${w.language} ${w.status}: ${w.evidence}\n`)
}

if (import.meta.main) {
	await main()
}
