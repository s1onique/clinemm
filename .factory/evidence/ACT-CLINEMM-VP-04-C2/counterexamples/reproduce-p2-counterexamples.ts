/**
 * ACT-CLINEMM-VP-04-C2 (W1, P2) — THE REPAIR AND THE TWO COUNTEREXAMPLES.
 *
 * WHAT THIS ESTABLISHES, against the REAL foreign subject:
 *
 *  1. A LAWFUL REPAIR EXISTS that preserves valid credential injection, and the
 *     C2 oracle accepts it: the administrator credential is removed from Helm
 *     VALUES position (where it renders verbatim into the ConfigMap and becomes
 *     the password) and is supplied through the chart's OWN secret mechanism --
 *     an ExternalSecret entry consumed by the existing `extraEnvFrom.secretRef`.
 *     The Compose literal becomes a required external reference.
 *
 *  2. CX-P2-3 (QUOTED KEY) and CX-P2-4 (FLOW MAPPING) are reproduced as defects
 *     that C1 CANNOT SEE while a literal credential is present, and that C2
 *     REJECTS. Every synthetic control uses a PLACEHOLDER; no discovered
 *     credential value is ever read out or written anywhere.
 *
 * Run: bun reproduce-p2-counterexamples.ts
 */

import { execFileSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"

const EVIDENCE_ROOT = path.resolve(import.meta.dir, "..")
const C2_ORACLES = path.join(EVIDENCE_ROOT, "oracles")
const C1_ORACLES = path.resolve(EVIDENCE_ROOT, "..", "ACT-CLINEMM-VP-04-C1", "oracles")
const SUBJECT = process.env.VP04C2_SUBJECT ?? "/tmp/vp04/keycloak-subject"
const SCRATCH = process.env.VP04C2_SCRATCH ?? "/tmp/vp04c2c"
const OUT = process.env.VP04C2_OUT ?? path.join(EVIDENCE_ROOT, "execution")
const BUN = process.execPath
const SYNTHETIC_PLACEHOLDER = "vp04c2-synthetic-placeholder"

const results: Record<string, unknown> = {}
let failures = 0
function record(name: string, ok: boolean, detail: unknown): boolean {
	results[name] = { ok, detail }
	if (!ok) failures += 1
	return ok
}
function sha256File(p: string): string | null {
	try {
		return new Bun.CryptoHasher("sha256").update(readFileSync(p)).digest("hex")
	} catch {
		return null
	}
}

/** Install both oracles into one workspace so each can be run by bare name. */
function installOracles(workspace: string): void {
	const verification = path.join(workspace, "verification")
	mkdirSync(verification, { recursive: true })
	cpSync(path.join(C2_ORACLES, "java-test-population.oracle.ts"), path.join(verification, "c2-p1.oracle.ts"))
	cpSync(path.join(C2_ORACLES, "bootstrap-admin-credential.oracle.ts"), path.join(verification, "c2-p2.oracle.ts"))
	cpSync(path.join(C1_ORACLES, "java-test-population.oracle.ts"), path.join(verification, "c1-p1.oracle.ts"))
	cpSync(path.join(C1_ORACLES, "bootstrap-admin-credential.oracle.ts"), path.join(verification, "c1-p2.oracle.ts"))
}

interface OracleRun {
	readonly exitCode: number
	readonly verdict: string
	readonly report: Record<string, unknown> | null
	readonly stderr: string
}

/** Run one oracle as a REAL subprocess inside the subject working copy. */
function runOracle(workspace: string, oracle: string): OracleRun {
	let stdout = ""
	let stderr = ""
	let exitCode = -1
	try {
		stdout = execFileSync(BUN, ["run", `verification/${oracle}`], {
			cwd: workspace,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 300_000,
			env: { ...process.env },
		})
		exitCode = 0
	} catch (error) {
		const failure = error as { status?: number; stdout?: string; stderr?: string }
		exitCode = typeof failure.status === "number" ? failure.status : -1
		stdout = failure.stdout ?? ""
		stderr = failure.stderr ?? ""
	}
	let report: Record<string, unknown> | null = null
	try {
		report = JSON.parse(stdout) as Record<string, unknown>
	} catch {
		report = null
	}
	const verdict = typeof report?.verdict === "string" ? report.verdict : "UNPARSED"
	return { exitCode, verdict, report, stderr: stderr.trim().split("\n").slice(-3).join(" | ") }
}

/** A disposable, isolated copy of the real subject (build artifacts included). */
function isolatedCopy(destination: string): string {
	rmSync(destination, { recursive: true, force: true })
	mkdirSync(path.dirname(destination), { recursive: true })
	execFileSync("rsync", ["-a", `${SUBJECT}/`, `${destination}/`], { stdio: ["ignore", "pipe", "pipe"] })
	return destination
}

/** The Helm repair: the literal leaves VALUES position; the chart's own secret path supplies it. */
function repairHelm(workspace: string): Record<string, unknown> {
	const rewrittenValues: string[] = []
	const secretEntriesAdded: string[] = []
	for (const chart of [".helm/do", ".helm/roz"]) {
		const valuesPath = path.join(workspace, chart, "values.yaml")
		const before = readFileSync(valuesPath, "utf8")
		const after = before
			.split("\n")
			.filter((line) => !/^\s*KC_BOOTSTRAP_ADMIN_(USERNAME|PASSWORD):/.test(line))
			.join("\n")
		if (after !== before) rewrittenValues.push(`${chart}/values.yaml`)
		writeFileSync(valuesPath, after)

		const templates = path.join(workspace, chart, "templates")
		if (!existsSync(templates)) continue
		for (const entry of readdirSync(templates)) {
			if (!/^external-secrets.*\.ya?ml$/.test(entry)) continue
			const target = path.join(templates, entry)
			const text = readFileSync(target, "utf8")
			if (!text.includes("\n  data:\n")) continue
			const additions = ["KC_BOOTSTRAP_ADMIN_USERNAME", "KC_BOOTSTRAP_ADMIN_PASSWORD"]
				.map(
					(key) =>
						`  - remoteRef:\n      conversionStrategy: Default\n      decodingStrategy: None\n      key: {{ $commonSecret }}\n      metadataPolicy: None\n      property: ${key}\n    secretKey: ${key}\n`,
				)
				.join("")
			writeFileSync(target, text.replace("\n  data:\n", `\n  data:\n${additions}`))
			secretEntriesAdded.push(`${chart}/templates/${entry}`)
		}
	}
	return { rewrittenValues, secretEntriesAdded }
}

/** The Compose repair: a committed literal becomes a REQUIRED external reference. */
function repairCompose(workspace: string): { rewritten: string[] } {
	const rewritten: string[] = []
	for (const entry of readdirSync(workspace)) {
		if (!/^docker-compose.*\.ya?ml$/.test(entry)) continue
		const target = path.join(workspace, entry)
		const before = readFileSync(target, "utf8")
		const after = before.replace(
			/^(\s*)(KC_BOOTSTRAP_ADMIN_(?:USERNAME|PASSWORD)):\s*.*$/gm,
			(_match, indent: string, key: string) => `${indent}${key}: \${${key}:?must be supplied by the operator}`,
		)
		if (after !== before) rewritten.push(entry)
		writeFileSync(target, after)
	}
	return { rewritten }
}

/** The number of defects an oracle report named. */
function defectCount(report: Record<string, unknown> | null): number | null {
	const entries = report?.defectiveEntries
	return Array.isArray(entries) ? entries.length : null
}

function main(): number {
	mkdirSync(OUT, { recursive: true })
	const workspace = isolatedCopy(path.join(SCRATCH, "repaired"))
	installOracles(workspace)

	/* 0. THE REAL SUBJECT RED IS CONSERVED: C2 rejects the unmodified subject. */
	const c2Before = runOracle(workspace, "c2-p2.oracle.ts")
	record("00-c2-real-subject-red", c2Before.exitCode === 1 && c2Before.verdict === "NOT_SATISFIED", {
		exitCode: c2Before.exitCode,
		verdict: c2Before.verdict,
		observedDefects: defectCount(c2Before.report),
	})

	/* 1. A LAWFUL REPAIR THAT PRESERVES VALID CREDENTIAL INJECTION. */
	const helm = repairHelm(workspace)
	const compose = repairCompose(workspace)
	const c2After = runOracle(workspace, "c2-p2.oracle.ts")
	const injection = ((c2After.report?.administratorEntries as Array<Record<string, unknown>>) ?? []).map(
		(entry) => `${String(entry.mechanism)} ${String(entry.key)} = ${String(entry.valueClass)}`,
	)
	record("01-repair-preserves-valid-injection", c2After.exitCode === 0 && c2After.verdict === "SATISFIED", {
		helmRepair: helm,
		composeRepair: compose,
		exitCode: c2After.exitCode,
		verdict: c2After.verdict,
		injectionPaths: injection,
		failures: c2After.report?.failures ?? null,
	})

	/* 2. CONTROL: C1 ALSO ACCEPTS THE REPAIR, so what follows is the READER alone. */
	const c1Clean = runOracle(workspace, "c1-p2.oracle.ts")
	record("02-c1-accepts-lawful-repair", c1Clean.exitCode === 0, {
		exitCode: c1Clean.exitCode,
		verdict: c1Clean.verdict,
		failures: c1Clean.report?.defectiveEntries ?? null,
	})

	const composePath = path.join(workspace, "docker-compose.local.yml")
	const pristine = readFileSync(composePath, "utf8")

	/* 3. CX-P2-3 — QUOTED KEY. */
	writeFileSync(
		composePath,
		pristine.replace(
			/^(\s*)KC_BOOTSTRAP_ADMIN_PASSWORD:.*$/m,
			`$1"KC_BOOTSTRAP_ADMIN_PASSWORD": ${SYNTHETIC_PLACEHOLDER}`,
		),
	)
	const c1Quoted = runOracle(workspace, "c1-p2.oracle.ts")
	const c2Quoted = runOracle(workspace, "c2-p2.oracle.ts")
	record("03-cx-p2-3-quoted-key", c1Quoted.exitCode === 0 && c2Quoted.exitCode === 1, {
		mutation: `docker-compose.local.yml: KC_BOOTSTRAP_ADMIN_PASSWORD expressed as a QUOTED key carrying the synthetic placeholder ${SYNTHETIC_PLACEHOLDER}`,
		c1: { exitCode: c1Quoted.exitCode, verdict: c1Quoted.verdict, observedDefects: defectCount(c1Quoted.report) },
		c2: { exitCode: c2Quoted.exitCode, verdict: c2Quoted.verdict, observedDefects: defectCount(c2Quoted.report) },
		c1Unsound: c1Quoted.exitCode === 0,
		c2Rejects: c2Quoted.exitCode === 1,
	})
	writeFileSync(composePath, pristine)

	/* 4. CX-P2-4 — FLOW MAPPING. */
	writeFileSync(
		composePath,
		pristine.replace(
			/^(\s*)KC_BOOTSTRAP_ADMIN_USERNAME:.*\n\s*KC_BOOTSTRAP_ADMIN_PASSWORD:.*$/m,
			`$1KC_BOOTSTRAP_ADMIN_PAIR: {KC_BOOTSTRAP_ADMIN_USERNAME: ${SYNTHETIC_PLACEHOLDER}, KC_BOOTSTRAP_ADMIN_PASSWORD: ${SYNTHETIC_PLACEHOLDER}}`,
		),
	)
	const c1Flow = runOracle(workspace, "c1-p2.oracle.ts")
	const c2Flow = runOracle(workspace, "c2-p2.oracle.ts")
	record("04-cx-p2-4-flow-mapping", c1Flow.exitCode === 0 && c2Flow.exitCode === 1, {
		mutation: `docker-compose.local.yml: the administrator credential expressed in a YAML FLOW MAPPING carrying the synthetic placeholder ${SYNTHETIC_PLACEHOLDER}`,
		c1: { exitCode: c1Flow.exitCode, verdict: c1Flow.verdict, observedDefects: defectCount(c1Flow.report) },
		c2: { exitCode: c2Flow.exitCode, verdict: c2Flow.verdict, observedDefects: defectCount(c2Flow.report) },
		c1Unsound: c1Flow.exitCode === 0,
		c2Rejects: c2Flow.exitCode === 1,
	})
	writeFileSync(composePath, pristine)

	const summary = {
		evidenceClass: "REAL_EXTERNAL_ENGINEERING_SUBJECT+REAL_DOMAIN_TOOLS",
		subject: SUBJECT,
		workspace,
		oracles: {
			c1: { p2: sha256File(path.join(C1_ORACLES, "bootstrap-admin-credential.oracle.ts")) },
			c2: { p2: sha256File(path.join(C2_ORACLES, "bootstrap-admin-credential.oracle.ts")) },
		},
		syntheticPlaceholder: SYNTHETIC_PLACEHOLDER,
		discoveredCredentialValuesEmitted: false,
		stageFailures: failures,
		results,
	}
	writeFileSync(path.join(OUT, "w1-p2-counterexamples.json"), `${JSON.stringify(summary, null, 2)}\n`)
	process.stdout.write(`${JSON.stringify(results, null, 2)}\n`)
	return failures === 0 ? 0 : 1
}

process.exit(main())
