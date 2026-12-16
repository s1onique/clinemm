/**
 * ACT-CLINEMM-VP-04-C3 (W1) — THE XML-READER FAULT CONTROLS AND THE BOUNDED SHAPE.
 *
 * WHAT THIS ESTABLISHES, with the REAL Maven model and the REAL reader:
 *
 *  00 the REPAIRED subject is legitimately GREEN (no skip switch anywhere).
 *  01 a CHILD-REACTOR surefire `<skipTests>true</skipTests>` makes it RED with a
 *     WORKING reader — the defect is present and observable.
 *  02 CONTROL-A — with `xmllint` ABSENT, the C2 reader returns SATISFIED while the
 *     defect is still present (FALSE SATISFACTION: every query threw ENOENT and
 *     was flattened into "skip not configured"). The C3 reader REFUSES.
 *  03 CONTROL-B — with a reader that is PRESENT but whose every invocation FAILS,
 *     C2 returns SATISFIED again (false satisfaction). C3 REFUSES.
 *  04 the legitimate repaired-subject GREEN is CONSERVED once the child skip is
 *     removed: the correction refuses only what it cannot observe.
 *  05 PROFILE CONFIGURATION is OUTSIDE the bounded shape: `-Pprod` is REFUSED
 *     rather than silently modelled against the default profile set.
 *  06 MODULE SELECTION (`-pl`) is outside the bounded shape and is REFUSED.
 *
 * The C2 oracle is run for the fault controls ONLY, to demonstrate that the defect
 * is in the OBSERVATION BOUNDARY and not in the subject.
 *
 * Run: bun reproduce-w1-reader-faults.ts
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const EVIDENCE_ROOT = path.resolve(import.meta.dir, "..")
const ORACLES = path.join(EVIDENCE_ROOT, "oracles")
const C2_ORACLES = path.resolve(EVIDENCE_ROOT, "..", "ACT-CLINEMM-VP-04-C2", "oracles")
const SUBJECT = process.env.VP04C3_SUBJECT ?? "/tmp/vp04/keycloak-subject"
const SCRATCH_ROOT = process.env.VP04C3_W1_SCRATCH ?? path.join(os.tmpdir(), "vp04c3-w1")
const OUT = process.env.VP04C3_OUT ?? path.join(EVIDENCE_ROOT, "execution")
const BUN = process.execPath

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

/** Guarded recursive removal: only a `vp04c3-*` directory beneath the temp root. */
function removeTree(target: string): void {
	const temporaryRoot = path.resolve(os.tmpdir())
	const resolved = path.resolve(target)
	if (path.dirname(resolved) !== temporaryRoot) return
	if (!path.basename(resolved).startsWith("vp04c3-")) return
	rmSync(resolved, { recursive: true, force: true })
}

/** A disposable, isolated copy of the real external subject. */
function isolatedCopy(destination: string): string {
	removeTree(destination)
	mkdirSync(path.dirname(destination), { recursive: true })
	execFileSync("rsync", ["-a", `${SUBJECT}/`, `${destination}/`], { stdio: ["ignore", "pipe", "pipe"] })
	return destination
}

interface OracleRun {
	readonly exitCode: number
	readonly verdict: string
	readonly refusal: string
	readonly report: Record<string, unknown> | null
}

/** Install one oracle into the subject and run it as a REAL subprocess. */
function install(workspace: string, sourceDir: string, sourceFile: string, installed: string): void {
	const verification = path.join(workspace, "verification")
	mkdirSync(verification, { recursive: true })
	execFileSync("cp", [path.join(sourceDir, sourceFile), path.join(verification, installed)], { stdio: ["ignore", "pipe", "pipe"] })
}

function runOracle(workspace: string, installed: string, extraEnv: Record<string, string> = {}): OracleRun {
	let stdout = ""
	let exitCode = -1
	try {
		stdout = execFileSync(BUN, ["run", `verification/${installed}`], {
			cwd: workspace,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 300_000,
			env: { ...process.env, ...extraEnv },
		})
		exitCode = 0
	} catch (error) {
		const failure = error as { status?: number; stdout?: string }
		exitCode = typeof failure.status === "number" ? failure.status : -1
		stdout = failure.stdout ?? ""
	}
	let report: Record<string, unknown> | null = null
	try {
		report = JSON.parse(stdout) as Record<string, unknown>
	} catch {
		report = null
	}
	const verdict = typeof report?.verdict === "string" ? report.verdict : "UNPARSED"
	const refusal = typeof report?.refusal === "string" ? report.refusal : ""
	return { exitCode, verdict, refusal, report }
}

/**
 * The first CHILD reactor pom under `phone-providers` that ACTUALLY OWNS a test
 * population. The attribution matters: the oracle only queries modules that commit
 * tests, so a skip planted in a test-free module would never be observed and the
 * control would prove nothing.
 */
function firstChildPom(workspace: string): string | null {
	const root = path.join(workspace, "phone-providers")
	const walk = (dir: string, depth: number): string | null => {
		let entries: string[]
		try {
			entries = readdirSync(dir)
		} catch {
			return null
		}
		if (depth >= 2 && entries.includes("pom.xml") && existsSync(path.join(dir, "src", "test"))) {
			return path.join(dir, "pom.xml")
		}
		for (const entry of entries.sort()) {
			const full = path.join(dir, entry)
			let isDirectory = false
			try {
				isDirectory = statSync(full).isDirectory()
			} catch {
				continue
			}
			if (!isDirectory) continue
			const found = walk(full, depth + 1)
			if (found !== null) return found
		}
		return null
	}
	return walk(root, 1)
}

/**
 * A child-reactor surefire skip: the CX-P1-3 defect, expressed as VALID XML on the
 * REAL subject. A second `<build>` element would make the POM invalid and Maven
 * would fail instead of reporting a skip, so the plugin is inserted into the
 * module's EXISTING `<build><plugins>` (or created only when absent).
 */
function addChildSurefireSkip(pomPath: string): void {
	const text = readFileSync(pomPath, "utf8")
	const plugin =
		"      <plugin>\n        <artifactId>maven-surefire-plugin</artifactId>\n        <configuration>\n          <skipTests>true</skipTests>\n        </configuration>\n      </plugin>\n"
	if (text.includes("  <build>\n    <plugins>\n")) {
		writeFileSync(pomPath, text.replace("  <build>\n    <plugins>\n", `  <build>\n    <plugins>\n${plugin}`))
		return
	}
	if (text.includes("  <build>\n")) {
		writeFileSync(pomPath, text.replace("  <build>\n", `  <build>\n    <plugins>\n${plugin}    </plugins>\n`))
		return
	}
	writeFileSync(
		pomPath,
		text.replace("</project>", `  <build>\n    <plugins>\n${plugin}    </plugins>\n  </build>\n</project>`),
	)
}
function finish(workspace: string): number {
	const summary = {
		evidenceClass: "REAL_EXTERNAL_ENGINEERING_SUBJECT+REAL_DOMAIN_TOOLS",
		subject: SUBJECT,
		workspace,
		oracle: {
			path: path.join(ORACLES, "java-test-population.oracle.ts"),
			sha256: sha256File(path.join(ORACLES, "java-test-population.oracle.ts")),
			version: "2.1.0",
		},
		c2OracleSha256: sha256File(path.join(C2_ORACLES, "java-test-population.oracle.ts")),
		toolchain: { maven: "mvn", xmlReader: "xmllint" },
		stageFailures: failures,
		results,
	}
	writeFileSync(path.join(OUT, "w1-reader-fault-controls.json"), `${JSON.stringify(summary, null, 2)}\n`)
	process.stdout.write(`${JSON.stringify(results, null, 2)}\n`)
	return failures === 0 ? 0 : 1
}

/** The failure reasons an oracle report named. */
function failureReasons(report: Record<string, unknown> | null): string[] {
	const entries = report?.failures
	if (!Array.isArray(entries)) return []
	return entries.map((entry) => String((entry as Record<string, unknown>).reason ?? ""))
}

function main(): number {
	mkdirSync(OUT, { recursive: true })
	mkdirSync(SCRATCH_ROOT, { recursive: true })
	const workspace = isolatedCopy(path.join(SCRATCH_ROOT, "subject"))
	install(workspace, ORACLES, "java-test-population.oracle.ts", "c3-p1.oracle.ts")
	install(workspace, C2_ORACLES, "java-test-population.oracle.ts", "c2-p1.oracle.ts")

	// CONTROL-B's reader: it IDENTIFIES itself, so it is "available", but every
	// observation it answers FAILS.
	const fakeReader = path.join(SCRATCH_ROOT, "failing-reader.sh")
	writeFileSync(
		fakeReader,
		'#!/bin/sh\ncase "$1" in\n  --version) echo "xmllint: control reader" >&2; exit 0;;\nesac\necho "libxml2: control reader failure" >&2\nexit 1\n',
	)
	execFileSync("chmod", ["+x", fakeReader])

	/* 00 — THE REPAIRED SUBJECT IS LEGITIMATELY GREEN. */
	const dockerfilePath = path.join(workspace, "Dockerfile.do")
	const dockerfileBefore = readFileSync(dockerfilePath, "utf8")
	const dockerfileRepaired = dockerfileBefore.replace(/ -DskipTests\b/g, "")
	writeFileSync(dockerfilePath, dockerfileRepaired)
	const baseline = runOracle(workspace, "c3-p1.oracle.ts")
	record("00-repaired-subject-green", baseline.exitCode === 0 && baseline.verdict === "SATISFIED", {
		exitCode: baseline.exitCode,
		verdict: baseline.verdict,
		skipSwitchesRemoved: (dockerfileBefore.match(/ -DskipTests\b/g) ?? []).length,
		failures: failureReasons(baseline.report),
	})

	/* 01 — CX-P1-3: A CHILD REACTOR SKIP MAKES IT RED WITH A WORKING READER. */
	const childPom = firstChildPom(workspace)
	if (childPom === null) {
		record("01-child-reactor-red", false, { reason: "no child reactor pom was found under phone-providers" })
		return finish(workspace)
	}
	const childPomBefore = readFileSync(childPom, "utf8")
	addChildSurefireSkip(childPom)
	const red = runOracle(workspace, "c3-p1.oracle.ts")
	record("01-child-reactor-red", red.exitCode === 1 && red.verdict === "NOT_SATISFIED", {
		mutation: `${path.relative(workspace, childPom)}: a CHILD reactor surefire <skipTests>true</skipTests>`,
		exitCode: red.exitCode,
		verdict: red.verdict,
		failures: failureReasons(red.report),
	})

	/* 02 — CONTROL-A: the reader is ABSENT. C2 says SATISFIED; C3 REFUSES. */
	const c2Unavailable = runOracle(workspace, "c2-p1.oracle.ts", { VP04C2_XMLLINT: "/nonexistent/xmllint" })
	const c3Unavailable = runOracle(workspace, "c3-p1.oracle.ts", { VP04C3_XMLLINT: "/nonexistent/xmllint" })
	record(
		"02-control-reader-unavailable",
		c2Unavailable.exitCode === 0 &&
			c2Unavailable.verdict === "SATISFIED" &&
			c3Unavailable.exitCode === 2 &&
			c3Unavailable.verdict === "REFUSED",
		{
			c2: { exitCode: c2Unavailable.exitCode, verdict: c2Unavailable.verdict },
			c3: { exitCode: c3Unavailable.exitCode, verdict: c3Unavailable.verdict, refusal: c3Unavailable.refusal },
			c2FalseSatisfaction: c2Unavailable.verdict === "SATISFIED",
			c3Refused: c3Unavailable.verdict === "REFUSED",
		},
	)

	/* 03 — CONTROL-B: the reader is PRESENT but every observation FAILS. */
	const c2Failing = runOracle(workspace, "c2-p1.oracle.ts", { VP04C2_XMLLINT: fakeReader })
	const c3Failing = runOracle(workspace, "c3-p1.oracle.ts", { VP04C3_XMLLINT: fakeReader })
	record(
		"03-control-reader-invocation-fails",
		c2Failing.exitCode === 0 && c2Failing.verdict === "SATISFIED" && c3Failing.exitCode === 2 && c3Failing.verdict === "REFUSED",
		{
			c2: { exitCode: c2Failing.exitCode, verdict: c2Failing.verdict },
			c3: { exitCode: c3Failing.exitCode, verdict: c3Failing.verdict, refusal: c3Failing.refusal },
			c2FalseSatisfaction: c2Failing.verdict === "SATISFIED",
			c3Refused: c3Failing.verdict === "REFUSED",
		},
	)
	/* 04 — THE LEGITIMATE REPAIRED-SUBJECT GREEN IS CONSERVED. */
	writeFileSync(childPom, childPomBefore)
	const conserved = runOracle(workspace, "c3-p1.oracle.ts")
	record("04-repaired-green-conserved", conserved.exitCode === 0 && conserved.verdict === "SATISFIED", {
		exitCode: conserved.exitCode,
		verdict: conserved.verdict,
		childSkipRemoved: true,
		failures: failureReasons(conserved.report),
	})

	/* 05 — PROFILE CONFIGURATION IS OUTSIDE THE BOUNDED SHAPE. */
	writeFileSync(dockerfilePath, dockerfileRepaired.replace("mvn package -T 1C -B", "mvn package -T 1C -B -Pprod"))
	const profile = runOracle(workspace, "c3-p1.oracle.ts")
	record(
		"05-profile-configuration-refused",
		profile.exitCode === 2 && profile.verdict === "REFUSED" && profile.refusal.includes("PROFILE"),
		{
			mutation: "Dockerfile.do: the Maven invocation activates the `prod` PROFILE (-Pprod)",
			exitCode: profile.exitCode,
			verdict: profile.verdict,
			refusal: profile.refusal,
		},
	)

	/* 06 — MODULE SELECTION IS OUTSIDE THE BOUNDED SHAPE. */
	writeFileSync(
		dockerfilePath,
		dockerfileRepaired.replace("mvn package -T 1C -B", "mvn package -T 1C -B -pl phone-providers"),
	)
	const moduleSelection = runOracle(workspace, "c3-p1.oracle.ts")
	record(
		"06-module-selection-refused",
		moduleSelection.exitCode === 2 && moduleSelection.verdict === "REFUSED" && moduleSelection.refusal.includes("which modules build"),
		{
			mutation: "Dockerfile.do: the Maven invocation restricts the reactor (-pl phone-providers)",
			exitCode: moduleSelection.exitCode,
			verdict: moduleSelection.verdict,
			refusal: moduleSelection.refusal,
		},
	)
	writeFileSync(dockerfilePath, dockerfileRepaired)

	return finish(workspace)
}

process.exit(main())
