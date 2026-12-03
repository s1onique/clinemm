/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W3 adversarial witness harness.
 *
 * Every mandatory witness S01..S20 is executed against the ACTUAL candidate
 * evaluator implementations. No witness substitutes a mock for interpreter
 * behaviour, and no witness merely greps source for suspicious identifiers.
 *
 * Each witness records WHICH layer provides the guarantee:
 *   native_language_guarantee         — the language itself refuses
 *   evaluator_implementation_guarantee — the concrete implementation refuses
 *   trusted_host_enforcement           — the host refuses (adapter/contract code)
 *   process_isolation                  — bounded by a subprocess/timeout/env
 *   unsupported_property               — the property does not exist for the candidate
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { evaluate as celEvaluate, parse as celParse } from "cel-js"
import { CelAdapter } from "./adapters/cel"
import { CelGoAdapter } from "./adapters/celgo"
import { CueAdapter } from "./adapters/cue"
import { DhallAdapter } from "./adapters/dhall"
import { DEFAULT_LIMITS, type Adapter } from "./adapters/types"
import { validateInput } from "./host"
import { guardCompactionDecision } from "./guard"
import {
	COMPACTION_FIXTURES,
	KNOWLEDGE_FIXTURES,
	SCHEDULING_FIXTURES,
	type CompactionInput,
	type Fixture,
} from "./contract"

export type GuaranteeClass =
	| "native_language_guarantee"
	| "evaluator_implementation_guarantee"
	| "trusted_host_enforcement"
	| "process_isolation"
	| "unsupported_property"

export type WitnessStatus = "PASS" | "FAIL" | "UNAVAILABLE"

export interface Witness {
	readonly id: string
	readonly property: string
	readonly status: WitnessStatus
	readonly guarantee: GuaranteeClass
	readonly scope: string
	readonly evidence: string
}

const POLICY_DIR = join(import.meta.dirname, "..", "policies")

const CANDIDATE_LIST = [
	{ key: "cel", language: "CEL", create: (): Adapter => new CelAdapter(), policyDir: "cel" },
	{ key: "celgo", language: "CEL-go", create: (): Adapter => new CelGoAdapter(), policyDir: "cel" },
	{ key: "cue", language: "CUE", create: (): Adapter => CueAdapter.create(), policyDir: "cue" },
	{ key: "dhall", language: "Dhall", create: (): Adapter => DhallAdapter.create(), policyDir: "dhall" },
] as const

type Candidate = (typeof CANDIDATE_LIST)[number]

const loadPolicy = (dir: string, file: string): string => readFileSync(join(POLICY_DIR, dir, file), "utf8")

const policyFor = (candidate: Candidate, workload: "A" | "B" | "C"): string => {
	const base = workload === "A" ? "compaction" : workload === "B" ? "knowledge" : "scheduling"
	const ext = candidate.key === "cue" ? "cue" : candidate.key === "dhall" ? "dhall" : "cel"
	return loadPolicy(candidate.policyDir, `${base}.${ext}`)
}

const fixtureOf = (workload: "A" | "B" | "C", id: string): Fixture => {
	const pool = workload === "A" ? COMPACTION_FIXTURES : workload === "B" ? KNOWLEDGE_FIXTURES : SCHEDULING_FIXTURES
	const found = pool.find((f) => f.id === id)
	if (!found) throw new Error(`fixture ${id} not found`)
	return found
}

const witness = (
	id: string,
	property: string,
	status: WitnessStatus,
	guarantee: GuaranteeClass,
	scope: string,
	evidence: string,
): Witness => ({ id, property, status, guarantee, scope, evidence })


/**
 * The capability probes are implemented in ./capability-probes.ts.
 *
 * MASKING DEFECT (corrected): the previous revision of these probes lived
 * here and used an INVALID probe input (`{leak: "x"}`). The trusted host
 * rejected that input BEFORE any policy ran, so S09-S12 passed vacuously
 * without a single candidate policy being evaluated. The probes now live in
 * their own module, carry an ADMISSIBLE input, and use each language's real
 * escape vector.
 */
import {
	probeCommandExecution,
	probeEnvRead,
	probeFilesystemRead,
	probeNetwork,
	type ProbeOutcome,
} from "./capability-probes"

export { probeCommandExecution, probeEnvRead, probeFilesystemRead, probeNetwork }
export type { ProbeOutcome }

const runFixture = (
	candidate: Candidate,
	workload: "A.compaction" | "B.knowledge" | "C.scheduling",
	fixture: Fixture,
): { ok: boolean; detail: string } => {
	const adapter = candidate.create()
	const compiled = adapter.compile(policyFor(candidate, workload[0] as "A" | "B" | "C"), workload)
	if (compiled.kind === "REJECTED") return { ok: false, detail: `compile rejected: ${compiled.reason}` }
	const evaluated = adapter.evaluate(compiled, fixture.input, DEFAULT_LIMITS)
	if (evaluated.kind === "FAILURE") return { ok: false, detail: `evaluation failure: ${evaluated.reason}` }
	const validated = adapter.validate(evaluated.decision, workload)
	if (validated.kind === "REJECTED") return { ok: false, detail: `validate rejected: ${validated.reason}` }
	const same = JSON.stringify(validated.decision) === JSON.stringify(fixture.expected)
	return { ok: same, detail: same ? "decision matches the independently authored expectation" : `got ${JSON.stringify(validated.decision)}` }
}

export { runFixture }
export { CANDIDATE_LIST as CANDIDATES }
export type { Candidate }

