/**
 * ALM-05 C8 W3b — T arm (CONSERVATION) observation producer.
 *
 * ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
 *
 * The T arm of the frozen correspondence manifest (Q17) asserts that existing
 * authority and ordinary independently authorized work were CONSERVED. Those
 * facts are not produced by a witness test: they are measured by ACTUALLY
 * running the ALM-03 and ALM-04 rosters and by ACTUALLY hashing the frozen
 * workload-ledger corpus. This producer does exactly that and emits ONE
 * observation into the same JSONL the witness emitter writes.
 *
 * Nothing here invents a number: the test counts come from the real vitest
 * run and the corpus token comes from the real SHA-256 of the frozen file.
 *
 * Usage:
 *   bun tools/formal-verification/status/alm05.correspondence.conservation.ts \
 *     --out <observations.jsonl>
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { appendFileSync, readFileSync } from "node:fs"
import {
	bindAlm05ObservationContext,
	emitAlm05Observation,
} from "../../../apps/vscode/src/sdk/__tests__/alm05.observations.emitter"

const CORPUS =
	".factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json"
const FROZEN_CORPUS_SHA256 = "bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad"

/** The preserved ALM-03 roster (11 files). */
const ALM03_ROSTER = [
	"src/sdk/__tests__/alm03.w2.learn-decision-kernel.test.ts",
	"src/sdk/__tests__/alm03c1.w2.discriminators.test.ts",
	"src/sdk/__tests__/alm03c3.w2b.fact-projection.test.ts",
	"src/sdk/__tests__/alm03c3.w2b.receiving-gate.test.ts",
	"src/sdk/__tests__/alm03c3.w3.publication-fence.test.ts",
	"src/sdk/__tests__/alm03c3.w3.receiver-controls.test.ts",
	"src/sdk/__tests__/alm03c3.w3.telemetry-and-scope.test.ts",
	"src/sdk/__tests__/alm03c3.w3.telemetry-dump.test.ts",
	"src/sdk/__tests__/alm03c3.w3.telemetry-footer.test.ts",
	"src/sdk/__tests__/alm03c3.w3.transitions.test.ts",
	"src/sdk/__tests__/alm03c4.w1.transitions.test.ts",
] as const

/** The preserved ALM-04 roster (4 files). */
const ALM04_ROSTER = [
	"src/sdk/__tests__/alm04.c1.p0-repair.test.ts",
	"src/sdk/__tests__/alm04.c2.residual-repair.test.ts",
	"src/sdk/__tests__/alm04.w0.host-learn-section.red.test.ts",
	"src/sdk/__tests__/alm04.w1.learn-corpus-telemetry.test.ts",
] as const

/** ACTUALLY run a roster and return the real number of passing tests. */
function countPassingTests(roster: readonly string[]): number {
	const output = execFileSync(process.execPath, ["x", "vitest", "run", ...roster], {
		cwd: `${process.cwd()}/apps/vscode`,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	})
	const matches = [...output.matchAll(/Tests\s+(\d+)\s+passed/g)]
	const last = matches.at(-1)
	if (last === undefined) throw new Error(`no passing test count in the vitest output for ${roster.length} files`)
	return Number.parseInt(last[1]!, 10)
}

function main(): number {
	const argv = process.argv.slice(2)
	const index = argv.indexOf("--out")
	const out = index < 0 ? process.env.ALM05_OBSERVATIONS_OUT : argv[index + 1]
	if (out === undefined || out.length === 0) {
		process.stderr.write("usage: --out <observations.jsonl>\n")
		return 2
	}

	const alm03Tests = countPassingTests(ALM03_ROSTER)
	const alm04Tests = countPassingTests(ALM04_ROSTER)
	const corpusDigest = createHash("sha256").update(readFileSync(`${process.cwd()}/${CORPUS}`)).digest("hex")
	const corpusUnchanged = corpusDigest === FROZEN_CORPUS_SHA256 ? "true" : "false"

	const observation = {
		arm: "T",
		key: "Q17",
		facts: {
			alm03Tests: String(alm03Tests),
			alm04Tests: String(alm04Tests),
			corpusUnchanged,
		},
		metadata: {
			witness: "tools/formal-verification/status/alm05.correspondence.conservation.ts",
			corpusDigest,
		},
	}
	// C10/W1d — the T observation carries the PRODUCER PROVENANCE the runner
	// installed (frozen subject digest, run identity, witness identity), so the
	// joined run can bind it instead of accepting an unattributed row.
	const sourceDigest = process.env.ALM05_OBSERVATION_SOURCE_DIGEST
	const runId = process.env.ALM05_OBSERVATION_RUN_ID
	const witnessId = process.env.ALM05_OBSERVATION_WITNESS_ID
	if (sourceDigest !== undefined && runId !== undefined && witnessId !== undefined) {
		bindAlm05ObservationContext({ sourceDigest, runId, witnessId })
		emitAlm05Observation({
			arm: "T",
			key: "Q17",
			facts: observation.facts,
			metadata: observation.metadata,
		})
		process.stdout.write(`${JSON.stringify(observation)}\n`)
		return 0
	}
	// No producer binding installed: emit the unbound row exactly as before so an
	// ordinary standalone run keeps its historical shape (and the collector
	// refuses it for missing provenance — fail closed, never invented).
	appendFileSync(out, `${JSON.stringify(observation)}\n`, "utf8")
	process.stdout.write(`${JSON.stringify(observation)}\n`)
	return 0
}

process.exit(main())
