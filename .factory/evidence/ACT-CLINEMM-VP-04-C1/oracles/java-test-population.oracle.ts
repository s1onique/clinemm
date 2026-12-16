/**
 * ACT-CLINEMM-VP-04-C1 — CORRECTED ORACLE for the predicate
 * `keycloak-java-test-population-executed` (Round C finding R7).
 *
 * WHY THIS IS A CORRECTION (W2). The accepted VP-04 oracle asked only "does an
 * invocation carry a skip switch". Two reproduced counterexamples defeat it:
 *
 *   CX-P1-1  `mvn compile` carries NO skip switch, and the `compile` phase
 *            precedes `test` in Maven's default lifecycle, so the test phase is
 *            never reached — yet the accepted oracle reported SATISFIED.
 *   CX-P1-2  `mvn package -DskipTests` plus a SEPARATE `mvn compile` — the
 *            accepted oracle found one "executing" invocation (the switch-free
 *            compile) although neither invocation can run a single test.
 *
 * The proposition is therefore explicitly NARROWED to what a declared build
 * configuration can establish, and the narrowing is EMITTED so no receipt can be
 * read as a claim of observed Java test execution:
 *
 *   PREDICATE_SCOPE                   = TEST_PHASE_REACHABILITY_IN_DECLARED_BUILD_CONFIGURATION
 *   CLAIMS_ACTUAL_JAVA_TEST_EXECUTION = false
 *
 * An invocation satisfies the predicate only when ALL of the following hold:
 *   1. it selects a lifecycle phase at or AFTER `test` (or a `surefire:test`
 *      plugin goal) — a phase before `test` cannot execute the population;
 *   2. it carries no EFFECTIVE skip switch;
 *   3. the module's own pom does not declare the test phase skipped.
 *
 * REFUSALS (a proposition that cannot be established is NOT satisfied):
 *   - the effective build definition is absent      -> REFUSE (unrelated failure)
 *   - no effective Maven invocation                 -> REFUSE
 *   - no compiled module is associable              -> REFUSE
 *   - the compiled modules commit no test population-> REFUSE (vacuous: "the
 *                                                     tests run" establishes nothing)
 *
 * It reads only the subject working copy; it executes no build toolchain, and it
 * never claims a surefire report it did not observe.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"

/** The effective production build definition of the image. */
const BUILD_DOCKERFILE = "Dockerfile.do"

/** The narrowed predicate scope, emitted in every report. */
const PREDICATE_SCOPE = "TEST_PHASE_REACHABILITY_IN_DECLARED_BUILD_CONFIGURATION"

/**
 * Maven's default lifecycle, in order, up to the phases that can produce the
 * image's artifacts. `test` is the phase that binds `surefire:test`.
 */
const LIFECYCLE = [
	"validate",
	"initialize",
	"generate-sources",
	"process-sources",
	"generate-resources",
	"process-resources",
	"compile",
	"process-classes",
	"generate-test-sources",
	"process-test-sources",
	"generate-test-resources",
	"process-test-resources",
	"test-compile",
	"process-test-classes",
	"test",
	"prepare-package",
	"package",
	"pre-integration-test",
	"integration-test",
	"post-integration-test",
	"verify",
	"install",
	"deploy",
] as const
const TEST_PHASE_INDEX = LIFECYCLE.indexOf("test")

/** Committed Java tests, identified as Maven's default includes do. */
function collectJavaTests(root: string, moduleDir: string): string[] {
	const found: string[] = []
	const walk = (dir: string): void => {
		let entries: string[]
		try {
			entries = readdirSync(dir)
		} catch {
			return
		}
		for (const entry of entries) {
			const full = path.join(dir, entry)
			let isDirectory = false
			try {
				isDirectory = statSync(full).isDirectory()
			} catch {
				continue
			}
			if (isDirectory) {
				walk(full)
				continue
			}
			if (!entry.endsWith("Test.java") && !entry.endsWith("Tests.java")) continue
			const relative = path.relative(root, full).replace(/\\/g, "/")
			if (!relative.includes("/src/test/")) continue
			found.push(relative)
		}
	}
	// A REACTOR AGGREGATOR OWNS ITS CHILD MODULES' TESTS, so the whole compiled
	// module subtree is walked and the `/src/test/` membership test selects the
	// population.
	walk(path.join(root, moduleDir))
	return found.sort()
}

/** Join Dockerfile line-continuations so one entry is ONE logical instruction. */
function logicalLines(text: string): string[] {
	const logical: string[] = []
	let pending: string | null = null
	for (const line of text.split(/\r?\n/)) {
		const right = line.replace(/\s+$/, "")
		if (pending !== null) {
			const continues = right.endsWith("\\")
			pending = `${pending} ${(continues ? right.slice(0, -1) : right).trim()}`
			if (!continues) {
				logical.push(pending)
				pending = null
			}
			continue
		}
		if (right.trimStart().startsWith("#")) continue
		if (right.endsWith("\\")) {
			pending = right.slice(0, -1)
			continue
		}
		logical.push(right)
	}
	if (pending !== null) logical.push(pending)
	return logical
}

/** Maven options whose VALUE is the next token, so it is never a goal. */
const VALUE_OPTIONS: ReadonlySet<string> = new Set([
	"-f",
	"--file",
	"-s",
	"--settings",
	"-gs",
	"--global-settings",
	"-gt",
	"--global-toolchains",
	"-P",
	"--activate-profiles",
	"-pl",
	"--projects",
	"-rf",
	"--resume-from",
	"-l",
	"--log-file",
	"-t",
	"--toolchains",
	"-b",
	"--builder",
	"-T",
	"--threads",
])

/** One parsed `-D` property. */
interface Property {
	readonly name: string
	readonly value: string | undefined
}

/** A parsed effective Maven invocation: its goals, properties and phase reach. */
interface Invocation {
	readonly moduleDir: string
	readonly command: string
	readonly goals: readonly string[]
	readonly reachesTestPhase: boolean
	readonly skipSwitches: readonly string[]
}

/** A boolean Maven property: absent means "unset", `false`/`0`/`no` means off. */
function propertyIsOn(property: Property): boolean {
	const value = (property.value ?? "true").trim().toLowerCase()
	return value !== "false" && value !== "0" && value !== "no"
}

/**
 * Whether a goal vector reaches the test phase.
 *
 * A LIFECYCLE GOAL reaches it only when it names a phase at or after `test`:
 * `compile`, `process-classes` and `test-compile` all precede it and therefore
 * cannot execute a single test. A DIRECT PLUGIN GOAL reaches it only when it is
 * surefire's own `test` goal; `compiler:compile`, `jar:jar` and failsafe's
 * `integration-test` do not execute the unit-test population.
 */
function goalVectorReachesTestPhase(goals: readonly string[]): boolean {
	for (const goal of goals) {
		if (!goal.includes(":")) {
			const index = LIFECYCLE.indexOf(goal as (typeof LIFECYCLE)[number])
			if (index >= TEST_PHASE_INDEX) return true
			continue
		}
		const segments = goal.split(":").filter((segment) => segment.length > 0)
		if (segments[segments.length - 1] !== "test") continue
		const plugin = segments[0] === "org.apache.maven.plugins" ? segments[1] : segments[0]
		if (plugin === "surefire" || plugin === "maven-surefire-plugin") return true
	}
	return false
}

/** Parse the goal vector and the `-D` properties of one `mvn` command tail. */
function parseMavenCommand(tail: string): { goals: string[]; properties: Property[] } {
	const tokens = tail.trim().split(/\s+/).filter((token) => token.length > 0)
	const goals: string[] = []
	const properties: Property[] = []
	for (let index = 0; index < tokens.length; index += 1) {
		const token = tokens[index]
		if (token.startsWith("-D")) {
			const body = token.slice(2)
			const separator = body.indexOf("=")
			properties.push(
				separator < 0
					? { name: body, value: undefined }
					: { name: body.slice(0, separator), value: body.slice(separator + 1) },
			)
			continue
		}
		if (token.startsWith("-")) {
			if (VALUE_OPTIONS.has(token)) index += 1
			continue
		}
		goals.push(token)
	}
	return { goals, properties }
}

/**
 * The EFFECTIVE skip switches of one invocation.
 *
 * `-DskipITs` is deliberately NOT a switch here: it skips failsafe's integration
 * tests, not surefire's unit-test population, so treating it as a removal would
 * reject a build that does run the tests the proposition names.
 */
function skipSwitches(properties: readonly Property[]): string[] {
	const hits: string[] = []
	for (const property of properties) {
		const name = property.name.trim()
		if (name === "skipTests" || name === "maven.test.skip" || name === "maven.test.skip.exec") {
			if (propertyIsOn(property)) hits.push(`-D${name}`)
		}
	}
	return [...new Set(hits)]
}

/**
 * Reconstruct the effective `mvn` invocations and the module each compiles.
 *
 * The association follows the build's own `cd /app/<module>` statements inside
 * the same logical instruction, because THAT is what decides which module an
 * invocation builds — not the position of the word "mvn".
 */
function effectiveInvocations(dockerfile: string): Invocation[] {
	const invocations: Invocation[] = []
	let currentModule = ""
	for (const line of logicalLines(dockerfile)) {
		const cds = [...line.matchAll(/cd\s+\/app\/([A-Za-z0-9._-]+)/g)]
		const mvnMatch = /(?:^|&&|;|\|\|)\s*mvn\s+/.exec(line)
		if (mvnMatch === null) {
			if (cds.length > 0) currentModule = cds[cds.length - 1][1]
			continue
		}
		const mvnIndex = mvnMatch.index + mvnMatch[0].indexOf("mvn")
		let governing = currentModule
		for (const cd of cds) {
			if ((cd.index ?? 0) < mvnIndex) governing = cd[1]
		}
		const parsed = parseMavenCommand(line.slice(mvnIndex + "mvn".length).trim())
		invocations.push({
			moduleDir: governing,
			command: line.slice(mvnIndex).trim(),
			goals: parsed.goals,
			reachesTestPhase: goalVectorReachesTestPhase(parsed.goals),
			skipSwitches: skipSwitches(parsed.properties),
		})
		currentModule = governing
	}
	return invocations
}

/**
 * Whether the module's OWN pom removes the test phase before any invocation is
 * considered. A pom-level skip is part of the declared build configuration, so
 * it defeats "the test phase is reachable" exactly as an invocation switch does.
 */
function pomDeclaresTestSkip(root: string, moduleDir: string): string | null {
	const pomPath = path.join(root, moduleDir, "pom.xml")
	if (!existsSync(pomPath)) return null
	let text: string
	try {
		text = readFileSync(pomPath, "utf8")
	} catch {
		return null
	}
	if (/<skipTests>\s*true\s*<\/skipTests>/i.test(text)) return "the module pom sets <skipTests>true</skipTests>"
	if (/<maven\.test\.skip>\s*true\s*<\/maven\.test\.skip>/i.test(text)) {
		return "the module pom sets maven.test.skip=true"
	}
	if (/<maven-surefire-plugin>[\s\S]{0,4000}?<skip>\s*true\s*<\/skip>/i.test(text)) {
		return "the module surefire configuration sets <skip>true</skip>"
	}
	return null
}

interface Failure {
	readonly moduleDir: string
	readonly reason: string
}

function main(): number {
	const root = process.cwd()
	const dockerfilePath = path.join(root, BUILD_DOCKERFILE)
	if (!existsSync(dockerfilePath)) {
		process.stderr.write(`REFUSED: the effective build definition "${BUILD_DOCKERFILE}" is absent\n`)
		return 2
	}
	const invocations = effectiveInvocations(readFileSync(dockerfilePath, "utf8"))
	if (invocations.length === 0) {
		process.stderr.write(`REFUSED: "${BUILD_DOCKERFILE}" declares no effective Maven invocation\n`)
		return 2
	}
	const compiledModules = [...new Set(invocations.map((entry) => entry.moduleDir).filter((dir) => dir.length > 0))]
	if (compiledModules.length === 0) {
		process.stderr.write("REFUSED: no compiled module could be associated with a Maven invocation\n")
		return 2
	}

	const population: Record<string, string[]> = {}
	for (const moduleDir of [...compiledModules].sort()) population[moduleDir] = collectJavaTests(root, moduleDir)
	const totalTests = Object.values(population).reduce((sum, tests) => sum + tests.length, 0)
	if (totalTests === 0) {
		process.stderr.write("REFUSED: the compiled modules commit no Java test population, so 'the tests run' is vacuous\n")
		return 2
	}

	const failures: Failure[] = []
	for (const moduleDir of [...compiledModules].sort()) {
		const tests = population[moduleDir] ?? []
		if (tests.length === 0) continue
		const modulePomSkip = pomDeclaresTestSkip(root, moduleDir)
		if (modulePomSkip !== null) {
			failures.push({ moduleDir, reason: modulePomSkip })
			continue
		}
		const moduleInvocations = invocations.filter((entry) => entry.moduleDir === moduleDir)
		if (moduleInvocations.length === 0) {
			failures.push({ moduleDir, reason: "owns tests but no invocation could be associated with it" })
			continue
		}
		// ONE invocation reaching the test phase is enough: that is when the
		// committed population executes.
		const executing = moduleInvocations.filter((entry) => entry.reachesTestPhase && entry.skipSwitches.length === 0)
		if (executing.length === 0) {
			const reachingPhase = moduleInvocations.filter((entry) => entry.reachesTestPhase)
			const reason =
				reachingPhase.length === 0
					? `none of ${moduleInvocations.length} effective invocation(s) reaches the test phase (goals: ${[
							...new Set(moduleInvocations.flatMap((entry) => entry.goals)),
						].join(", ")}), so the committed population can never execute`
					: `all ${reachingPhase.length} test-phase-reaching invocation(s) remove the test phase (${[
							...new Set(reachingPhase.flatMap((entry) => entry.skipSwitches)),
						].join(", ")})`
			failures.push({ moduleDir, reason })
		}
	}

	const report = {
		oracle: "keycloak-java-test-population-executed",
		predicateScope: PREDICATE_SCOPE,
		claimsActualJavaTestExecution: false,
		buildDefinition: BUILD_DOCKERFILE,
		compiledModules: [...compiledModules].sort(),
		effectiveInvocations: invocations.length,
		invocations: invocations.map((entry) => ({
			moduleDir: entry.moduleDir,
			goals: [...entry.goals],
			reachesTestPhase: entry.reachesTestPhase,
			skipSwitches: [...entry.skipSwitches],
		})),
		testPopulation: Object.fromEntries(Object.entries(population).map(([module, tests]) => [module, tests.length])),
		totalTestSources: totalTests,
		failures,
		verdict: failures.length === 0 ? "SATISFIED" : "NOT_SATISFIED",
	}
	process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	return failures.length === 0 ? 0 : 1
}

process.exit(main())
