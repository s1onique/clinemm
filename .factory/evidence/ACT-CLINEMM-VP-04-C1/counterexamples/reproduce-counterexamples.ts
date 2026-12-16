/**
 * ACT-CLINEMM-VP-04-C1 (W1, W2) — THE COUNTEREXAMPLE HARNESS.
 *
 * WHAT THIS PROVES. Four independently reproduced counterexamples defeat the
 * ACCEPTED VP-04 oracles, and the CORRECTED oracles reject all four. Each case is
 * built as a DISPOSABLE EXTERNAL ENGINEERING SUBJECT: a copy of the real isolated
 * Keycloak worktree with ONE targeted mutation, so the only difference between the
 * pristine subject and the counterexample is the defect itself.
 *
 * Every oracle invocation is a real subprocess run by the ACTUAL SUPPORTED BUN
 * RUNTIME — the same binary that runs this harness — never an in-process import.
 *
 * THE FOUR CASES (as authorized):
 *   CX-P1-1  P1: `mvn compile` — no skip switch, and the compile phase precedes
 *            `test`, so the committed population can never execute.
 *   CX-P1-2  P1: a skipped packaging invocation PLUS a separate compile
 *            invocation — no invocation reaches the test phase, yet the accepted
 *            oracle counted the switch-free compile as "executing".
 *   CX-P2-1  P2: Compose interpolation with a literal fallback
 *            (`${VAR:-<literal>}`) — the effective value IS the literal.
 *   CX-P2-2  P2: a literal credential expressed through Compose LIST syntax
 *            (`- KEY=<literal>`) — invisible to a mapping-position-only reader.
 *
 * Run via:
 *   bun .factory/evidence/ACT-CLINEMM-VP-04-C1/counterexamples/reproduce-counterexamples.ts
 *
 * Exit status: 0 only when every case is RED under the accepted oracle AND
 * REJECTED by the corrected oracle, and the real subject keeps its original RED.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"

const EVIDENCE_ROOT = path.resolve(import.meta.dir, "..")
const ACCEPTED_ORACLES = path.resolve(EVIDENCE_ROOT, "..", "ACT-CLINEMM-VP-04", "oracles")
const CORRECTED_ORACLES = path.resolve(EVIDENCE_ROOT, "oracles")
const SUBJECT = process.env.VP04C1_SUBJECT ?? "/tmp/vp04/keycloak-subject"
const SCRATCH = process.env.VP04C1_SCRATCH ?? "/tmp/vp04c1"
const OUT = process.env.VP04C1_OUT ?? path.join(EVIDENCE_ROOT, "execution")
const BUN = process.env.VP04C1_BUN ?? process.execPath

const ACCEPTED_P1 = path.join(ACCEPTED_ORACLES, "keycloak.java-test-population.oracle.ts")
const ACCEPTED_P2 = path.join(ACCEPTED_ORACLES, "keycloak.bootstrap-admin-credential.oracle.ts")
const CORRECTED_P1 = path.join(CORRECTED_ORACLES, "java-test-population.oracle.ts")
const CORRECTED_P2 = path.join(CORRECTED_ORACLES, "bootstrap-admin-credential.oracle.ts")

const P1_ORACLE_RELATIVE = "verification/java-test-population.oracle.ts"
const P2_ORACLE_RELATIVE = "verification/bootstrap-admin-credential.oracle.ts"
const COMPOSE_FILES = ["docker-compose.local.yml", "docker-compose.do.local.yml"]
const HELM_FILES = [".helm/do/values.yaml", ".helm/roz/values.yaml"]

function sha256File(absolute: string): string {
	return createHash("sha256").update(readFileSync(absolute)).digest("hex")
}

interface OracleRun {
	readonly exitCode: number
	readonly verdict: string
	readonly stdout: string
	readonly stderr: string
}

/**
 * Run ONE oracle file against ONE subject root, in a real `bun` subprocess.
 *
 * The oracle file is copied IN as the subject's own `verification/` oracle, so the
 * bytes that execute are exactly the bytes whose digest is recorded.
 */
function runOracle(subjectRoot: string, oracleSource: string, oracleRelative: string, cwdRelative = ""): OracleRun {
	const destination = path.join(subjectRoot, oracleRelative)
	mkdirSync(path.dirname(destination), { recursive: true })
	cpSync(oracleSource, destination)
	let exitCode = 0
	let stdout = ""
	let stderr = ""
	try {
		stdout = execFileSync(BUN, ["run", oracleRelative], {
			cwd: path.join(subjectRoot, cwdRelative),
			timeout: 120000,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		})
	} catch (error) {
		const failure = error as { status?: number; stdout?: string; stderr?: string }
		exitCode = typeof failure.status === "number" ? failure.status : -1
		stdout = failure.stdout ?? ""
		stderr = failure.stderr ?? ""
	}
	const verdict = /"verdict":\s*"([A-Z_]+)"/.exec(stdout)?.[1] ?? "UNPARSED"
	return { exitCode, verdict, stdout: stdout.trim(), stderr: stderr.trim() }
}

/** Materialize one disposable counterexample subject from the real subject. */
function buildFixture(name: string): string {
	const root = path.join(SCRATCH, "counterexamples", name)
	rmSync(root, { recursive: true, force: true })
	mkdirSync(path.dirname(root), { recursive: true })
	execFileSync("rsync", ["-a", "--exclude", ".git", "--exclude", "verification", `${SUBJECT}/`, `${root}/`], {
		stdio: ["ignore", "pipe", "pipe"],
	})
	return root
}

/** Replace the two `mvn package` invocations with compile-only invocations. */
function mutateCompileOnly(root: string): string {
	const target = path.join(root, "Dockerfile.do")
	const text = readFileSync(target, "utf8")
	const mutated = text.replace(/mvn package\s+-T 1C -B -DskipTests/g, "mvn compile -T 1C -B")
	writeFileSync(target, mutated)
	return "both `mvn package -DskipTests` invocations replaced by `mvn compile` (no skip switch, no test phase)"
}

/**
 * Keep the skipped packaging invocations and ADD a separate compile invocation per
 * module. No invocation reaches the test phase: the packaging ones skip it and the
 * compile ones select a phase that precedes it.
 */
function mutateSkipPlusCompile(root: string): string {
	const target = path.join(root, "Dockerfile.do")
	const text = readFileSync(target, "utf8")
	const extra = [
		"",
		"# counterexample CX-P1-2: a skip-free SEPARATE compile invocation",
		"RUN cd /app/phone-providers && \\",
		"    mvn compile -T 1C -B",
		"",
		"RUN cd /app/russian-providers && \\",
		"    mvn compile -T 1C -B",
		"",
	].join("\n")
	writeFileSync(target, `${text}${extra}`)
	return "the skipped `mvn package -DskipTests` invocations kept, plus a separate switch-free `mvn compile` per module"
}

/** Replace every administrator scalar with `${VAR:-<previous literal>}`. */
function mutateLiteralFallback(root: string): string {
	let changed = 0
	for (const relative of [...HELM_FILES, ...COMPOSE_FILES]) {
		const target = path.join(root, relative)
		const text = readFileSync(target, "utf8")
		const mutated = text.replace(
			/^(\s*)(KC_BOOTSTRAP_ADMIN_(?:USERNAME|PASSWORD)):\s*(\S.*)$/gm,
			(_match, indent: string, key: string, value: string) => {
				changed += 1
				return `${indent}${key}: \${${key}:-${value.trim()}}`
			},
		)
		writeFileSync(target, mutated)
	}
	return `${changed} administrator scalar(s) converted to \${VAR:-<literal>} Compose interpolation with a literal fallback`
}

/** Convert a `environment:` MAPPING block into Compose LIST syntax. */
function composeEnvironmentToSequence(text: string): string {
	const lines = text.split(/\r?\n/)
	const out: string[] = []
	for (let index = 0; index < lines.length; index += 1) {
		const line = lines[index]
		out.push(line)
		const opening = /^(\s*)environment:\s*$/.exec(line)
		if (opening === null) continue
		const baseIndent = opening[1].length
		let cursor = index + 1
		while (cursor < lines.length) {
			const candidate = lines[cursor]
			if (candidate.trim().length === 0) {
				out.push(candidate)
				cursor += 1
				continue
			}
			const indent = candidate.length - candidate.trimStart().length
			if (indent <= baseIndent) break
			const entry = /^\s*([A-Za-z0-9_.-]+):\s*(.*)$/.exec(candidate)
			out.push(entry === null ? candidate : `${" ".repeat(indent)}- ${entry[1]}=${entry[2].trim()}`)
			cursor += 1
		}
		index = cursor - 1
	}
	return out.join("\n")
}

/**
 * Express the literal credentials through Compose LIST syntax, with every Helm
 * scalar turned into a genuine external reference, so the ONLY committed
 * credentials are the list-form literals.
 */
function mutateComposeListSyntax(root: string): string {
	for (const relative of HELM_FILES) {
		const target = path.join(root, relative)
		const text = readFileSync(target, "utf8")
		writeFileSync(
			target,
			text.replace(
				/^(\s*)(KC_BOOTSTRAP_ADMIN_(?:USERNAME|PASSWORD)):\s*(\S.*)$/gm,
				(_match, indent: string, key: string) => `${indent}${key}: \${${key}}`,
			),
		)
	}
	let converted = 0
	for (const relative of COMPOSE_FILES) {
		const target = path.join(root, relative)
		const before = readFileSync(target, "utf8")
		const after = composeEnvironmentToSequence(before)
		converted += before === after ? 0 : 1
		writeFileSync(target, after)
	}
	return `${converted} compose file(s) converted to list-syntax environment items; helm scalars set to ${"${VAR}"} references`
}

interface CaseSpec {
	readonly id: string
	readonly label: string
	readonly predicate: "P1" | "P2"
	readonly oracleRelative: string
	readonly accepted: string
	readonly corrected: string
	readonly mutate: (root: string) => string
}

const CASES: readonly CaseSpec[] = [
	{
		id: "CX-P1-1",
		label: "P1: `mvn compile` without test execution",
		predicate: "P1",
		oracleRelative: P1_ORACLE_RELATIVE,
		accepted: ACCEPTED_P1,
		corrected: CORRECTED_P1,
		mutate: mutateCompileOnly,
	},
	{
		id: "CX-P1-2",
		label: "P1: skipped packaging invocation plus a separate compile invocation",
		predicate: "P1",
		oracleRelative: P1_ORACLE_RELATIVE,
		accepted: ACCEPTED_P1,
		corrected: CORRECTED_P1,
		mutate: mutateSkipPlusCompile,
	},
	{
		id: "CX-P2-1",
		label: "P2: Compose interpolation with a literal fallback",
		predicate: "P2",
		oracleRelative: P2_ORACLE_RELATIVE,
		accepted: ACCEPTED_P2,
		corrected: CORRECTED_P2,
		mutate: mutateLiteralFallback,
	},
	{
		id: "CX-P2-2",
		label: "P2: literal credential expressed through Compose list syntax",
		predicate: "P2",
		oracleRelative: P2_ORACLE_RELATIVE,
		accepted: ACCEPTED_P2,
		corrected: CORRECTED_P2,
		mutate: mutateComposeListSyntax,
	},
]

interface CaseResult {
	readonly id: string
	readonly label: string
	readonly predicate: string
	readonly mutation: string
	readonly subject: string
	readonly oracleSha256: string
	readonly acceptedOracleSha256: string
	readonly accepted: OracleRun
	readonly corrected: OracleRun
	readonly acceptedWasUnsound: boolean
	readonly correctedRejects: boolean
}

function main(): number {
	if (BUN.length === 0) {
		process.stderr.write("REFUSED: no bun runtime is available to execute the oracles\n")
		return 2
	}
	mkdirSync(OUT, { recursive: true })
	const results: CaseResult[] = []
	let failures = 0

	// THE ORIGINAL REAL-SUBJECT RESULTS ARE RE-MEASURED AND PRESERVED: the accepted
	// oracle must still report NOT_SATISFIED on the unmodified subject.
	const pristine = buildFixture("pristine")
	const pristineP1 = runOracle(pristine, ACCEPTED_P1, P1_ORACLE_RELATIVE)
	const pristineP2 = runOracle(pristine, ACCEPTED_P2, P2_ORACLE_RELATIVE)
	const pristinePreserved =
		pristineP1.verdict === "NOT_SATISFIED" &&
		pristineP2.verdict === "NOT_SATISFIED" &&
		pristineP1.exitCode === 1 &&
		pristineP2.exitCode === 1
	if (!pristinePreserved) failures += 1
	writeFileSync(
		path.join(OUT, "w1-real-subject-preserved.json"),
		`${JSON.stringify(
			{
				subject: SUBJECT,
				runtime: BUN,
				note: "the accepted VP-04 oracles re-run on the UNMODIFIED real subject; the original RED result is conserved",
				p1: pristineP1,
				p2: pristineP2,
				preserved: pristinePreserved,
			},
			null,
			2,
		)}\n`,
	)

	for (const spec of CASES) {
		const root = buildFixture(spec.id.toLowerCase())
		const mutation = spec.mutate(root)
		// RED under the ACCEPTED oracle: an unsound acceptance is exactly a
		// SATISFIED verdict with a zero exit status on a defective subject.
		const accepted = runOracle(root, spec.accepted, spec.oracleRelative)
		const acceptedWasUnsound = accepted.exitCode === 0 && accepted.verdict === "SATISFIED"
		// The corrected oracle must REJECT the same fixture: NOT_SATISFIED, or a
		// named refusal — never SATISFIED.
		const corrected = runOracle(root, spec.corrected, spec.oracleRelative)
		const correctedRejects = corrected.verdict !== "SATISFIED" && corrected.exitCode !== 0
		if (!acceptedWasUnsound) failures += 1
		if (!correctedRejects) failures += 1
		const result: CaseResult = {
			id: spec.id,
			label: spec.label,
			predicate: spec.predicate,
			mutation,
			subject: root,
			oracleSha256: sha256File(path.join(root, spec.oracleRelative)),
			acceptedOracleSha256: sha256File(spec.accepted),
			accepted,
			corrected,
			acceptedWasUnsound,
			correctedRejects,
		}
		results.push(result)
		writeFileSync(path.join(OUT, `w1-red-${spec.id}.json`), `${JSON.stringify(result, null, 2)}\n`)
	}

	const summary = {
		runtime: BUN,
		subject: SUBJECT,
		scratch: SCRATCH,
		acceptedOracles: {
			p1: { path: ACCEPTED_P1, sha256: sha256File(ACCEPTED_P1) },
			p2: { path: ACCEPTED_P2, sha256: sha256File(ACCEPTED_P2) },
		},
		correctedOracles: {
			p1: { path: CORRECTED_P1, sha256: sha256File(CORRECTED_P1) },
			p2: { path: CORRECTED_P2, sha256: sha256File(CORRECTED_P2) },
		},
		realSubjectRedPreserved: pristinePreserved,
		cases: results.map((result) => ({
			id: result.id,
			label: result.label,
			mutation: result.mutation,
			acceptedVerdict: result.accepted.verdict,
			acceptedExitCode: result.accepted.exitCode,
			acceptedWasUnsound: result.acceptedWasUnsound,
			correctedVerdict: result.corrected.verdict,
			correctedExitCode: result.corrected.exitCode,
			correctedRejects: result.correctedRejects,
		})),
		failures,
		verdict: failures === 0 ? "PASS" : "FAIL",
	}
	writeFileSync(path.join(OUT, "w1-w2-counterexample-matrix.json"), `${JSON.stringify(summary, null, 2)}\n`)
	process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)
	return failures === 0 ? 0 : 1
}

process.exit(main())
