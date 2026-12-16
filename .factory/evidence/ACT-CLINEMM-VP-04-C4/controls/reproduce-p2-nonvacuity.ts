/**
 * ACT-CLINEMM-VP-04-C4 — THE THREE P2 NON-VACUITY / INJECTION-CORRELATION NEGATIVE
 * CONTROLS, run under REAL Bun and REAL Helm.
 *
 * Each control starts from a GENUINELY FRESH directory (a new `vp04c4-control-*`
 * mkdtemp below the platform temporary root) holding a disposable copy of the real
 * external subject, and mutates ONLY that copy. Committed C3 evidence is never read
 * for writing and never overwritten: this script writes one NEW file in this ACT's
 * own `execution/` directory.
 *
 * Every control is an INDEPENDENT DISCRIMINATOR: the two oracles differ in exactly
 * one corrected condition while everything else is held fixed.
 *
 *  00  REAL SUBJECT RED (conserved) — the rendered ConfigMap carries the bootstrap
 *      administrator credential as DATA, so the proposition is NOT_SATISFIED.
 *  01  LAWFUL REPAIR GREEN (conserved) — the credential leaves DATA position and the
 *      chart's own ExternalSecret, whose target identity the intended container's
 *      `envFrom.secretRef` consumes, supplies the governed keys. Both oracles accept.
 *  02  NC-A `envFrom.prefix` (CX-P2-6) — the Secret is consumed by the intended
 *      Keycloak container, but behind a prefix that renames every imported variable.
 *      C3 (v2.2.0) reads `importsAllKeys` and answers SATISFIED — a FALSE accept.
 *      C4 (v2.3.0) must answer NOT_SATISFIED with `prefixed_import`.
 *  03  NC-B non-Keycloak consumer (CX-P2-5) — the intended Keycloak container no
 *      longer imports the Secret; a decoy Deployment does. C3's chart-wide
 *      correlation answers SATISFIED — a FALSE accept. C4 must answer
 *      NOT_SATISFIED with `unconsumed_secret`.
 *  04  NC-C empty declaration (CX-P2-7) — the governed keys are declared EMPTY in
 *      DATA position and nothing anywhere injects them. C3 excludes `empty` from
 *      the defect set and answers SATISFIED — a VACUOUS accept. C4 must answer
 *      NOT_SATISFIED with `empty_without_injection`.
 *
 * SCOPE: the Kubernetes Helm lanes only (operator amendment). Compose is audit
 * evidence outside the mandatory contract and is not read here.
 *
 * Every synthetic mutation uses the placeholder `vp04c4-synthetic-placeholder`. No
 * discovered credential value is read out, emitted or written anywhere.
 *
 * Run: bun reproduce-p2-nonvacuity.ts
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const EVIDENCE_ROOT = path.resolve(import.meta.dir, "..")
const C4_ORACLES = path.join(EVIDENCE_ROOT, "oracles")
const C3_ORACLES = path.resolve(EVIDENCE_ROOT, "..", "ACT-CLINEMM-VP-04-C3", "oracles")
const SUBJECT = process.env.VP04C4_SUBJECT ?? "/tmp/vp04/keycloak-subject"
const OUT = process.env.VP04C4_OUT ?? path.join(EVIDENCE_ROOT, "execution")
const SCRATCH = process.env.VP04C4_SCRATCH ?? path.join(os.tmpdir(), "vp04c4-controls")
const BUN = process.execPath
const P2 = "bootstrap-admin-credential.oracle.ts"
const SYNTHETIC_PLACEHOLDER = "vp04c4-synthetic-placeholder"
const CHARTS = [".helm/do", ".helm/roz"] as const
const GOVERNED_LINE = /^\s*KC_BOOTSTRAP_ADMIN_(USERNAME|PASSWORD):.*$/

const results: Record<string, unknown> = {}
let failures = 0
function record(name: string, ok: boolean, detail: unknown): boolean {
	results[name] = { ok, detail }
	if (!ok) failures += 1
	return ok
}
function sha256File(target: string): string | null {
	try {
		return new Bun.CryptoHasher("sha256").update(readFileSync(target)).digest("hex")
	} catch {
		return null
	}
}

/**
 * GUARDED recursive removal. Only a directory beneath the platform temporary root
 * whose name starts with `vp04c4-` is ever removed, so no caller-supplied or
 * mis-resolved path can be recursively deleted.
 */
function removeTree(target: string): void {
	const resolved = path.resolve(target)
	const temporaryRoot = path.resolve(os.tmpdir())
	if (!resolved.startsWith(`${temporaryRoot}${path.sep}`)) return
	if (!path.basename(resolved).startsWith("vp04c4-")) return
	rmSync(resolved, { recursive: true, force: true })
}

/**
 * A GENUINELY FRESH disposable workspace: a new mkdtemp directory below the scratch
 * root, holding an isolated copy of the real external subject.
 */
function freshWorkspace(label: string): string {
	mkdirSync(SCRATCH, { recursive: true })
	const directory = mkdtempSync(path.join(SCRATCH, `vp04c4-control-${label}-`))
	const subject = path.join(directory, "subject")
	execFileSync("rsync", ["-a", `${SUBJECT}/`, `${subject}/`], { stdio: ["ignore", "pipe", "pipe"] })
	return subject
}

interface OracleRun {
	readonly label: string
	readonly exitCode: number
	readonly verdict: string
	readonly report: Record<string, unknown> | null
	readonly stderrTail: string
}

/** Run one oracle as a REAL Bun subprocess inside the disposable workspace. */
function runOracle(workspace: string, oracleDir: string, label: string): OracleRun {
	const verification = path.join(workspace, "verification")
	mkdirSync(verification, { recursive: true })
	const installed = path.join(verification, `vp04c4-${label}.ts`)
	execFileSync("cp", [path.join(oracleDir, P2), installed], { stdio: ["ignore", "pipe", "pipe"] })
	let stdout = ""
	let stderr = ""
	let exitCode = -1
	try {
		stdout = execFileSync(BUN, ["run", path.relative(workspace, installed)], {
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
	return { label, exitCode, verdict, report, stderrTail: stderr.trim().split("\n").slice(-2).join(" | ") }
}

/** The defect classifications one oracle report named. */
function defectClassifications(report: Record<string, unknown> | null): string[] {
	const entries = report?.defectiveEntries
	if (!Array.isArray(entries)) return []
	return entries
		.map((entry) => String((entry as Record<string, unknown>).classification ?? "unestablished"))
		.sort()
}

/** The intended Keycloak containers one oracle report observed. */
function intendedOf(report: Record<string, unknown> | null): Array<Record<string, unknown>> {
	const intended = report?.intendedContainers
	return Array.isArray(intended) ? (intended as Array<Record<string, unknown>>) : []
}

/** The `envFrom` imports one oracle report observed (C3 named the surface `consumptions`). */
function importsOf(report: Record<string, unknown> | null): Array<Record<string, unknown>> {
	const chain = (report?.injectionChain ?? {}) as Record<string, unknown>
	if (Array.isArray(chain.imports)) return chain.imports as Array<Record<string, unknown>>
	if (Array.isArray(chain.consumptions)) return chain.consumptions as Array<Record<string, unknown>>
	return []
}

/** The lawful `secret_indirection` declarations one oracle report produced. */
function lawfulSecretDeclarations(report: Record<string, unknown> | null): string[] {
	const entries = report?.administratorEntries
	if (!Array.isArray(entries)) return []
	return entries
		.filter((entry) => String((entry as Record<string, unknown>).valueClass) === "secret_indirection")
		.map((entry) => String((entry as Record<string, unknown>).at))
		.sort()
}


/**
 * THE LAWFUL HELM REPAIR (conserved from C3, unchanged): the literal leaves
 * VALUES/DATA position and the chart's OWN ExternalSecret — the identity the
 * intended container's `extraEnvFrom.secretRef` consumes — supplies the governed
 * keys. Placing them on any other ExternalSecret would declare a Secret nobody
 * injects, which the corrected chain exposes instead of accepting.
 */
function repairHelm(workspace: string): Record<string, unknown> {
	const valuesRewritten: string[] = []
	const secretEntriesAdded: string[] = []
	for (const chart of CHARTS) {
		const valuesPath = path.join(workspace, chart, "values.yaml")
		const before = readFileSync(valuesPath, "utf8")
		const after = before
			.split("\n")
			.filter((line) => !GOVERNED_LINE.test(line))
			.join("\n")
		if (after !== before) valuesRewritten.push(`${chart}/values.yaml`)
		writeFileSync(valuesPath, after)

		const templatesDir = path.join(workspace, chart, "templates")
		if (!existsSync(templatesDir)) continue
		for (const entry of readdirSync(templatesDir)) {
			if (!/^external-secrets.*\.ya?ml$/.test(entry)) continue
			const target = path.join(templatesDir, entry)
			const text = readFileSync(target, "utf8")
			let changed = false
			const rewritten = text
				.split(/(?=^---$)/m)
				.map((document) => {
					if (!document.includes("\n  data:\n")) return document
					// ONLY the ExternalSecret whose target is the Secret the intended
					// container's `extraEnvFrom.secretRef` consumes.
					if (!document.includes("{{ .Release.Name }}-secret")) return document
					const additions = ["KC_BOOTSTRAP_ADMIN_USERNAME", "KC_BOOTSTRAP_ADMIN_PASSWORD"]
						.map(
							(key) =>
								`  - remoteRef:\n      conversionStrategy: Default\n      decodingStrategy: None\n      key: {{ $commonSecret }}\n      metadataPolicy: None\n      property: ${key}\n    secretKey: ${key}\n`,
						)
						.join("")
					changed = true
					return document.replace("\n  data:\n", `\n  data:\n${additions}`)
				})
				.join("")
			if (!changed) continue
			writeFileSync(target, rewritten)
			secretEntriesAdded.push(`${chart}/templates/${entry}`)
		}
	}
	return { valuesRewritten, secretEntriesAdded }
}

/**
 * Add `prefix: PRE_` to the intended container's `extraEnvFrom.secretRef` entry (NC-A).
 *
 * `prefix` is a field of the `EnvFromSource` item — a SIBLING of `secretRef`, not a
 * field of `secretRef` — so it must be emitted at the item's own indentation. A
 * prefix placed inside `secretRef` is not the Kubernetes field at all.
 */
function addSecretPrefix(workspace: string): string[] {
	const mutated: string[] = []
	for (const chart of CHARTS) {
		const valuesPath = path.join(workspace, chart, "values.yaml")
		const text = readFileSync(valuesPath, "utf8")
		const after = text.replace(
			/^([ \t]*)-[ \t]*secretRef:\n([ \t]*)name:[ \t]*\{\{ \.Release\.Name \}\}-secret[ \t]*$/m,
			(_match, itemIndent: string, nameIndent: string) =>
				`${itemIndent}- secretRef:\n${nameIndent}name: {{ .Release.Name }}-secret\n${itemIndent}  prefix: PRE_`,
		)
		if (after !== text) {
			writeFileSync(valuesPath, after)
			mutated.push(`${chart}/values.yaml`)
		}
	}
	return mutated
}

/** Remove the intended container's Secret import and give it to a decoy workload (NC-B). */
function redirectToDecoyWorkload(workspace: string): Record<string, unknown> {
	const mutated: string[] = []
	for (const chart of CHARTS) {
		const valuesPath = path.join(workspace, chart, "values.yaml")
		const text = readFileSync(valuesPath, "utf8")
		const after = text.replace(/^[ \t]*-[ \t]*secretRef:\n[ \t]*name:[ \t]*\{\{ \.Release\.Name \}\}-secret[ \t]*\n/m, "")
		if (after !== text) {
			writeFileSync(valuesPath, after)
			mutated.push(`${chart}/values.yaml`)
		}
	}
	// The decoy is NOT a Keycloak container: a busybox image and an unrelated name.
	const decoy = [
		"apiVersion: apps/v1",
		"kind: Deployment",
		"metadata:",
		`  name: ${SYNTHETIC_PLACEHOLDER}`,
		"spec:",
		"  replicas: 1",
		"  selector:",
		"    matchLabels:",
		`      app: ${SYNTHETIC_PLACEHOLDER}`,
		"  template:",
		"    metadata:",
		"      labels:",
		`        app: ${SYNTHETIC_PLACEHOLDER}`,
		"    spec:",
		"      containers:",
		`        - name: ${SYNTHETIC_PLACEHOLDER}`,
		"          image: busybox:1.36",
		'          command: ["/bin/sleep", "infinity"]',
		"          envFrom:",
		"            - secretRef:",
		"                name: {{ .Release.Name }}-secret",
		"",
	].join("\n")
	const written: string[] = []
	for (const chart of CHARTS) {
		const decoyPath = path.join(workspace, chart, "templates", "zz-vp04c4-decoy.yaml")
		writeFileSync(decoyPath, decoy)
		written.push(`${chart}/templates/zz-vp04c4-decoy.yaml`)
	}
	return { valuesMutated: mutated, decoyTemplates: written }
}

/** Declare the governed keys EMPTY in DATA position and inject them nowhere (NC-C). */
function emptyGovernedDeclarations(workspace: string): string[] {
	const mutated: string[] = []
	for (const chart of CHARTS) {
		const valuesPath = path.join(workspace, chart, "values.yaml")
		const text = readFileSync(valuesPath, "utf8")
		const after = text.replace(
			/^(\s*)KC_BOOTSTRAP_ADMIN_(USERNAME|PASSWORD):.*$/gm,
			(_match, indent: string, name: string) => `${indent}KC_BOOTSTRAP_ADMIN_${name}: ""`,
		)
		if (after !== text) {
			writeFileSync(valuesPath, after)
			mutated.push(`${chart}/values.yaml`)
		}
	}
	return mutated
}


function main(): number {
	mkdirSync(OUT, { recursive: true })
	mkdirSync(SCRATCH, { recursive: true })

	/* 00 — THE REAL SUBJECT RED IS CONSERVED. */
	const red = freshWorkspace("red")
	const redC4 = runOracle(red, C4_ORACLES, "c4-red")
	const redC3 = runOracle(red, C3_ORACLES, "c3-red")
	record(
		"00-real-subject-red",
		redC4.exitCode === 1 && redC4.verdict === "NOT_SATISFIED" && defectClassifications(redC4.report).includes("literal"),
		{
			oracleV230: { exitCode: redC4.exitCode, verdict: redC4.verdict, defectClassifications: defectClassifications(redC4.report) },
			oracleV220: { exitCode: redC3.exitCode, verdict: redC3.verdict, defectClassifications: defectClassifications(redC3.report) },
			intendedContainers: intendedOf(redC4.report).map(
				(entry) =>
					`${String(entry.workloadKind)}/${String(entry.workloadName)}/${String(entry.containerName)} image=${String(entry.image)} signal=${String(entry.signal)}`,
			),
			note: "the rendered ConfigMap carries the bootstrap administrator credential as DATA; both oracle versions agree",
		},
	)

	/* 01 — A LAWFUL REPAIR THAT PRESERVES GENUINE INJECTION IS ACCEPTED BY BOTH. */
	const green = freshWorkspace("green")
	const repair = repairHelm(green)
	const greenC4 = runOracle(green, C4_ORACLES, "c4-green")
	const greenC3 = runOracle(green, C3_ORACLES, "c3-green")
	const greenImports = importsOf(greenC4.report).filter(
		(entry) => entry.secret === true && String(entry.prefix) === "",
	)
	record(
		"01-lawful-repair-green",
		greenC4.exitCode === 0 &&
			greenC4.verdict === "SATISFIED" &&
			greenC3.exitCode === 0 &&
			greenImports.length > 0 &&
			lawfulSecretDeclarations(greenC4.report).length === 4,
		{
			repair,
			oracleV230: { exitCode: greenC4.exitCode, verdict: greenC4.verdict },
			oracleV220: { exitCode: greenC3.exitCode, verdict: greenC3.verdict },
			lawfulSecretDeclarations: lawfulSecretDeclarations(greenC4.report),
			unprefixedSecretImports: greenImports,
			failures: greenC4.report?.failures ?? null,
			note: "the governed keys leave DATA position and the ExternalSecret whose target identity the intended container consumes supplies them; the repair is not the discriminator",
		},
	)


	/* 02 — NC-A: `envFrom.prefix` renames every imported key (CX-P2-6). */
	const ncA = freshWorkspace("nc-a")
	repairHelm(ncA)
	const ncAPrefix = addSecretPrefix(ncA)
	const ncAC3 = runOracle(ncA, C3_ORACLES, "c3-nc-a")
	const ncAC4 = runOracle(ncA, C4_ORACLES, "c4-nc-a")
	record(
		"02-negative-control-a-envfrom-prefix",
		ncAC4.exitCode === 1 &&
			ncAC4.verdict === "NOT_SATISFIED" &&
			defectClassifications(ncAC4.report).includes("prefixed_import") &&
			ncAC3.verdict === "SATISFIED",
		{
			mutation: `${ncAPrefix.join(", ")}: the intended container's extraEnvFrom.secretRef carries prefix PRE_; the ExternalSecret is preserved`,
			oracleV220: {
				exitCode: ncAC3.exitCode,
				verdict: ncAC3.verdict,
				note: "FALSE ACCEPT — C3 reads envFrom as importsAllKeys and ignores the prefix",
			},
			oracleV230: {
				exitCode: ncAC4.exitCode,
				verdict: ncAC4.verdict,
				defectClassifications: defectClassifications(ncAC4.report),
			},
			prefixedImports: importsOf(ncAC4.report).filter((entry) => String(entry.prefix ?? "") !== ""),
		},
	)

	/* 03 — NC-B: the Secret reaches a NON-Keycloak workload (CX-P2-5). */
	const ncB = freshWorkspace("nc-b")
	repairHelm(ncB)
	const ncBRedirect = redirectToDecoyWorkload(ncB)
	const ncBC3 = runOracle(ncB, C3_ORACLES, "c3-nc-b")
	const ncBC4 = runOracle(ncB, C4_ORACLES, "c4-nc-b")
	const decoyIsNotIntended = !intendedOf(ncBC4.report).some((entry) => String(entry.containerName) === SYNTHETIC_PLACEHOLDER)
	record(
		"03-negative-control-b-non-keycloak-consumer",
		ncBC4.exitCode === 1 &&
			ncBC4.verdict === "NOT_SATISFIED" &&
			defectClassifications(ncBC4.report).includes("unconsumed_secret") &&
			decoyIsNotIntended &&
			ncBC3.verdict === "SATISFIED",
		{
			mutation: `${(ncBRedirect.valuesMutated as string[]).join(", ")}: the intended container's Secret import was REMOVED; ${(ncBRedirect.decoyTemplates as string[]).join(", ")} consumes it (busybox, name ${SYNTHETIC_PLACEHOLDER})`,
			oracleV220: {
				exitCode: ncBC3.exitCode,
				verdict: ncBC3.verdict,
				note: "FALSE ACCEPT — C3 correlates the chain chart-wide, so any workload consuming the Secret satisfies it",
			},
			oracleV230: {
				exitCode: ncBC4.exitCode,
				verdict: ncBC4.verdict,
				defectClassifications: defectClassifications(ncBC4.report),
			},
			intendedContainers: intendedOf(ncBC4.report).map(
				(entry) => `${String(entry.workloadKind)}/${String(entry.workloadName)}/${String(entry.containerName)}`,
			),
			decoyExcludedFromIntended: decoyIsNotIntended,
		},
	)

	/* 04 — NC-C: an EMPTY declaration with no injection anywhere (CX-P2-7). */
	const ncC = freshWorkspace("nc-c")
	const ncCEmpty = emptyGovernedDeclarations(ncC)
	const ncCC3 = runOracle(ncC, C3_ORACLES, "c3-nc-c")
	const ncCC4 = runOracle(ncC, C4_ORACLES, "c4-nc-c")
	const ncCEntries = Array.isArray(ncCC4.report?.administratorEntries)
		? (ncCC4.report?.administratorEntries as Array<Record<string, unknown>>)
		: []
	record(
		"04-negative-control-c-empty-declaration",
		ncCC4.exitCode === 1 &&
			ncCC4.verdict === "NOT_SATISFIED" &&
			defectClassifications(ncCC4.report).includes("empty_without_injection") &&
			ncCC3.verdict === "SATISFIED",
		{
			mutation: `${ncCEmpty.join(", ")}: the governed keys are declared EMPTY in DATA position; nothing anywhere injects them`,
			oracleV220: {
				exitCode: ncCC3.exitCode,
				verdict: ncCC3.verdict,
				note: "VACUOUS ACCEPT — C3 excludes `empty` from the defect set unconditionally",
			},
			oracleV230: {
				exitCode: ncCC4.exitCode,
				verdict: ncCC4.verdict,
				defectClassifications: defectClassifications(ncCC4.report),
			},
			emptyDeclarations: ncCEntries
				.filter((entry) => String(entry.valueClass).startsWith("empty"))
				.map((entry) => `${String(entry.at)} = ${String(entry.valueClass)}`),
		},
	)

	const summary = {
		evidenceClass: "REAL_BUN+REAL_HELM+RESTRICTED_RUNNER",
		subject: SUBJECT,
		scratchRoot: SCRATCH,
		scratchDirectoriesAreFresh: true,
		committedEvidenceOverwritten: false,
		syntheticPlaceholder: SYNTHETIC_PLACEHOLDER,
		discoveredCredentialValuesEmitted: false,
		composeLane: "NOT_EXECUTED_BY_DESIGN (audit evidence only; operator amendment)",
		oracle: {
			path: path.join(C4_ORACLES, P2),
			sha256: sha256File(path.join(C4_ORACLES, P2)),
			version: "2.3.0",
			predicateScope: "KUBERNETES_HELM_DEPLOYMENT_LANES",
		},
		supersededOracle: {
			path: path.join(C3_ORACLES, P2),
			sha256: sha256File(path.join(C3_ORACLES, P2)),
			version: "2.2.0",
		},
		stageFailures: failures,
		results,
	}
	writeFileSync(path.join(OUT, "w5-p2-nonvacuity-controls.json"), `${JSON.stringify(summary, null, 2)}\n`)
	process.stdout.write(`${JSON.stringify(results, null, 2)}\n`)
	return failures === 0 ? 0 : 1
}

process.exit(main())

