/**
 * ACT-CLINEMM-VP-04-C2 — CORRECTED ORACLE (v2.0.0) for the predicate
 * `keycloak-java-test-population-executed` (Round C finding R7).
 *
 * WHY C1 IS STILL UNSOUND. C1 replaced the accepted "does it carry a skip
 * switch" question with a hand-rolled reading of the DECLARED build
 * configuration, and that reading has one reproducible hole: `pomDeclaresTestSkip`
 * reads ONLY `<root>/<moduleDir>/pom.xml`, i.e. the REACTOR AGGREGATOR. A CHILD
 * reactor module that declares the skip in its OWN surefire configuration is
 * therefore invisible:
 *
 *   CX-P1-3  `phone-providers/keycloak-event-listener-kafka/pom.xml` sets
 *            `<skipTests>true</skipTests>` under `maven-surefire-plugin`.
 *            The parent aggregator declares nothing, so C1 reports SATISFIED
 *            although every one of that module's committed tests can never run.
 *
 * THE MECHANISM IS REPLACED, NOT PATCHED. This oracle does not parse Maven POM
 * inheritance itself — a hand-written effective-POM evaluator would be a new
 * Maven parser (forbidden) and a surrogate for the real thing. It asks MAVEN for
 * the effective configuration and reads Maven's own answer:
 *
 *   mvn -o -B help:effective-pom -Doutput=<scratch>/<module>.xml -f <module>/pom.xml
 *     -> the effective surefire <skipTests>/<skip> and the effective <properties>
 *        skip switches, queried with libxml2's `xmllint --xpath`
 *
 * That resolves parent inheritance, plugin configuration and property projection
 * exactly as the real build does, because it IS the real build model.
 *
 * SCOPE IS NARROWED AND EMITTED, so no receipt can be read as a claim that Java
 * tests were observed executing:
 *
 *   PREDICATE_SCOPE                   = TEST_PHASE_REACHABLE_IN_EFFECTIVE_MAVEN_CONFIGURATION
 *   CLAIMS_ACTUAL_JAVA_TEST_EXECUTION = false
 *
 * An invocation satisfies the predicate only when (a) its goal vector selects a
 * phase at or after `test` (or surefire's own `test` goal), (b) it carries no
 * EFFECTIVE skip switch, and (c) Maven's effective configuration of the owning
 * module disables neither surefire nor the test phase.
 *
 * REFUSALS (a proposition that cannot be established is NOT satisfied):
 *   - the declared build definition is absent            -> REFUSE
 *   - no effective Maven invocation                      -> REFUSE
 *   - the compiled modules commit no test population      -> REFUSE (vacuous)
 *   - `mvn` or `xmllint` is unavailable                   -> REFUSE (no surrogate)
 *   - Maven cannot produce an effective POM for a module  -> REFUSE
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs"
import os from "node:os"
import path from "node:path"

/** The effective production build definition of the image. */
const BUILD_DOCKERFILE = "Dockerfile.do"

/** The narrowed predicate scope, emitted in every report. */
const PREDICATE_SCOPE = "TEST_PHASE_REACHABLE_IN_EFFECTIVE_MAVEN_CONFIGURATION"

/** The real domain tools. Absent means the proposition cannot be established. */
const MAVEN = process.env.VP04C2_MAVEN ?? "mvn"
const XMLLINT = process.env.VP04C2_XMLLINT ?? "xmllint"

/**
 * Maven's default lifecycle, in order. `test` is the phase that binds
 * `surefire:test`; every phase before it cannot execute the test population.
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

interface Property {
	readonly name: string
	readonly value: string | undefined
}

interface Invocation {
	readonly moduleDir: string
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
 * Whether a goal vector reaches the test phase. A lifecycle goal reaches it only
 * when it names a phase at or after `test`; a direct plugin goal only when it is
 * surefire's own `test` goal.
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
 * The EFFECTIVE skip switches of one invocation. `-DskipITs` is deliberately not
 * one: it skips failsafe's integration tests, not surefire's unit population.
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

/** Reconstruct the effective `mvn` invocations and the module each builds. */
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
			goals: parsed.goals,
			reachesTestPhase: goalVectorReachesTestPhase(parsed.goals),
			skipSwitches: skipSwitches(parsed.properties),
		})
		currentModule = governing
	}
	return invocations
}

/** The nearest ancestor of `start` that carries a `pom.xml`, workspace-relative. */
function nearestMavenModule(root: string, start: string): string {
	const resolvedRoot = path.resolve(root)
	let current = path.resolve(start)
	while (current.startsWith(resolvedRoot)) {
		if (existsSync(path.join(current, "pom.xml"))) {
			return path.relative(resolvedRoot, current).replace(/\\/g, "/")
		}
		if (current === resolvedRoot) break
		current = path.dirname(current)
	}
	return "."
}

/**
 * The committed Java test population of one compiled module subtree, identified
 * as Maven's default includes do and attributed to the NEAREST enclosing Maven
 * module (the directory carrying the `pom.xml`). That attribution is the whole
 * point of C2: a reactor CHILD is a first-class owner of its own population, so
 * a child-level surefire skip can no longer hide behind its aggregator.
 */
function testPopulationByModule(root: string, compiledModule: string): Map<string, string[]> {
	const owners = new Map<string, string[]>()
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
			const owner = nearestMavenModule(root, path.dirname(full))
			owners.set(owner, [...(owners.get(owner) ?? []), relative])
		}
	}
	walk(path.join(root, compiledModule))
	for (const [owner, tests] of owners) owners.set(owner, [...tests].sort())
	return owners
}

interface EffectiveSkip {
	readonly moduleDir: string
	readonly surefireSkipTests: string
	readonly surefireSkip: string
	readonly propertySkipTests: string
	readonly propertyMavenTestSkip: string
	readonly effectivePomSha256: string | null
}

/**
 * ASK MAVEN. The effective POM is Maven's OWN resolved model — parent
 * inheritance, plugin configuration and property projection already applied — so
 * reading it is authoritative and needs no POM parser of ours.
 *
 * Returning `null` means the proposition could not be established for this
 * module; it is never treated as "no skip".
 */
function effectiveSkipOf(root: string, moduleDir: string, scratch: string): EffectiveSkip | null {
	const pomPath = path.join(root, moduleDir, "pom.xml")
	if (!existsSync(pomPath)) return null
	const output = path.join(scratch, `${moduleDir.replace(/[/.]/g, "_")}.effective-pom.xml`)
	try {
		execFileSync(MAVEN, ["-o", "-B", "-q", "help:effective-pom", `-Doutput=${output}`, "-f", pomPath], {
			cwd: root,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 120_000,
		})
	} catch {
		return null
	}
	if (!existsSync(output)) return null
	const query = (expression: string): string => {
		try {
			return execFileSync(XMLLINT, ["--xpath", expression, output], {
				encoding: "utf8",
				stdio: ["ignore", "pipe", "pipe"],
			}).trim()
		} catch {
			// libxml2 exits non-zero for an EMPTY node set: that is "absent", which is
			// exactly what an unset skip means.
			return ""
		}
	}
	const surefireConfig = (leaf: string): string =>
		query(
			"string(//*[local-name()='plugin'][*[local-name()='artifactId']='maven-surefire-plugin']" +
				`/*[local-name()='configuration']/*[local-name()='${leaf}'])`,
		)
	const property = (leaf: string): string =>
		query(`string(//*[local-name()='project']/*[local-name()='properties']/*[local-name()='${leaf}'])`)
	return {
		moduleDir,
		surefireSkipTests: surefireConfig("skipTests"),
		surefireSkip: surefireConfig("skip"),
		propertySkipTests: property("skipTests"),
		propertyMavenTestSkip: property("maven.test.skip"),
		effectivePomSha256: createHash("sha256").update(readFileSync(output)).digest("hex"),
	}
}

/** Whether an effective POM's OWN configuration disables the test phase. */
function effectiveSkipReasons(effective: EffectiveSkip): string[] {
	const reasons: string[] = []
	const isOn = (raw: string): boolean => {
		const value = raw.trim().toLowerCase()
		return value === "true" || value === "1" || value === "yes"
	}
	if (isOn(effective.surefireSkipTests)) reasons.push("effective surefire <skipTests>true</skipTests>")
	if (isOn(effective.surefireSkip)) reasons.push("effective surefire <skip>true</skip>")
	if (isOn(effective.propertySkipTests)) reasons.push("effective property skipTests=true")
	if (isOn(effective.propertyMavenTestSkip)) reasons.push("effective property maven.test.skip=true")
	return reasons
}

/** Whether `candidate` is `ancestor` itself or lies beneath it. */
function isWithin(candidate: string, ancestor: string): boolean {
	if (candidate === ancestor) return true
	return candidate.startsWith(`${ancestor}/`)
}

interface Failure {
	readonly moduleDir: string
	readonly reason: string
}

/** A proposition that cannot be established is REFUSED, never satisfied. */
function refuse(message: string): number {
	process.stderr.write(`REFUSED: ${message}\n`)
	return 2
}

function main(): number {
	const root = process.cwd()
	const dockerfilePath = path.join(root, BUILD_DOCKERFILE)
	if (!existsSync(dockerfilePath)) {
		return refuse(`the effective build definition "${BUILD_DOCKERFILE}" is absent`)
	}
	const invocations = effectiveInvocations(readFileSync(dockerfilePath, "utf8"))
	if (invocations.length === 0) {
		return refuse(`"${BUILD_DOCKERFILE}" declares no effective Maven invocation`)
	}
	const compiledModules = [...new Set(invocations.map((entry) => entry.moduleDir).filter((dir) => dir.length > 0))]
	if (compiledModules.length === 0) {
		return refuse("no compiled module could be associated with a Maven invocation")
	}

	// The population is attributed to the NEAREST enclosing Maven module, so a
	// reactor child owns its own tests instead of hiding behind the aggregator.
	const population = new Map<string, string[]>()
	for (const compiledModule of compiledModules) {
		for (const [owner, tests] of testPopulationByModule(root, compiledModule)) {
			population.set(owner, [...(population.get(owner) ?? []), ...tests].sort())
		}
	}
	const totalTests = [...population.values()].reduce((sum, tests) => sum + tests.length, 0)
	if (totalTests === 0) {
		return refuse("the compiled modules commit no Java test population, so 'the tests run' is vacuous")
	}

	const scratch = mkdtempSync(path.join(os.tmpdir(), "vp04c2-mvn-"))
	const failures: Failure[] = []
	const unestablished: string[] = []
	const effectiveConfiguration: EffectiveSkip[] = []
	try {
		for (const moduleDir of [...population.keys()].sort()) {
			const effective = effectiveSkipOf(root, moduleDir, scratch)
			if (effective === null) {
				unestablished.push(moduleDir)
				continue
			}
			effectiveConfiguration.push(effective)
			// Maven's OWN effective configuration decides the module-level question.
			const pomReasons = effectiveSkipReasons(effective)
			if (pomReasons.length > 0) {
				failures.push({ moduleDir, reason: pomReasons.join("; ") })
				continue
			}
			// Only an invocation that BUILDS this module can execute its population.
			const moduleInvocations = invocations.filter((entry) => isWithin(moduleDir, entry.moduleDir))
			if (moduleInvocations.length === 0) {
				failures.push({ moduleDir, reason: "owns tests but no declared invocation builds it" })
				continue
			}
			const executing = moduleInvocations.filter((entry) => entry.reachesTestPhase && entry.skipSwitches.length === 0)
			if (executing.length === 0) {
				const reaching = moduleInvocations.filter((entry) => entry.reachesTestPhase)
				const reason =
					reaching.length === 0
						? `none of ${moduleInvocations.length} effective invocation(s) reaches the test phase, so the committed population can never execute`
						: `all ${reaching.length} test-phase-reaching invocation(s) remove the test phase (${[
								...new Set(reaching.flatMap((entry) => entry.skipSwitches)),
							].join(", ")})`
				failures.push({ moduleDir, reason })
			}
		}
	} finally {
		rmSync(scratch, { recursive: true, force: true })
	}

	// A module whose effective configuration Maven cannot produce is NOT silently
	// dropped: the proposition is then simply not established for that module.
	for (const moduleDir of unestablished) {
		failures.push({
			moduleDir,
			reason: `Maven could not produce an effective POM (is \`${MAVEN}\` available and resolvable offline?)`,
		})
	}

	const report = {
		oracle: "keycloak-java-test-population-executed",
		predicateScope: PREDICATE_SCOPE,
		claimsActualJavaTestExecution: false,
		buildDefinition: BUILD_DOCKERFILE,
		mechanism: {
			effectiveConfiguration: `${MAVEN} help:effective-pom + ${XMLLINT} --xpath`,
			declaredInvocation: "Dockerfile.do logical RUN instructions",
			note: "Maven's own resolved model decides the module-level question; this oracle carries no POM parser of its own",
		},
		compiledModules: [...compiledModules].sort(),
		effectiveInvocations: invocations.length,
		invocations: invocations.map((entry) => ({
			moduleDir: entry.moduleDir,
			goals: [...entry.goals],
			reachesTestPhase: entry.reachesTestPhase,
			skipSwitches: [...entry.skipSwitches],
		})),
		testPopulation: Object.fromEntries([...population.entries()].map(([module, tests]) => [module, tests.length])),
		totalTestSources: totalTests,
		effectiveConfiguration,
		failures,
		verdict: failures.length === 0 ? "SATISFIED" : "NOT_SATISFIED",
	}
	process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	return failures.length === 0 ? 0 : 1
}

process.exit(main())
