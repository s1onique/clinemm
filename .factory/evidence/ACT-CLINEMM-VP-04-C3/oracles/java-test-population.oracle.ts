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
 *   - the XML reader FAILS to answer an observation       -> REFUSE (W1)
 *   - the build definition is outside the bounded shape   -> REFUSE (W1)
 *
 * ============================================================================
 * C3 (v2.1.0) — W1: THE QUERY BOUNDARY, CORRECTED.
 *
 * C2 flattened EVERY failed `xmllint` invocation into the empty string, and the
 * empty string means "this skip switch is not configured". Two fault controls
 * therefore produced FALSE SATISFACTION of a defect that was really present:
 *
 *   CONTROL-A  `xmllint` ABSENT (`VP04C3_XMLLINT=/nonexistent/xmllint`)
 *              every query threw ENOENT -> "" -> no skip reason -> SATISFIED.
 *   CONTROL-B  the reader PRESENT but every invocation FAILS
 *              every query threw a runtime failure -> "" -> SATISFIED.
 *
 * An observation that could not be MADE is not the observation that nothing is
 * configured. The boundary is corrected in two independent ways:
 *
 *   1. AVAILABILITY IS ESTABLISHED BEFORE ANY OBSERVATION. The reader must
 *      report its own identity (`xmllint --version`); `mvn` must report its own
 *      version (`mvn -v`). Absence is a REFUSAL of the whole proposition.
 *   2. EVERY OBSERVATION IS COUNT-BASED. The XPath expression is
 *      `concat(count(<path>), ':', string(<path>))`, which ALWAYS answers with a
 *      number — so libxml2 can no longer exit non-zero for an EMPTY NODE SET.
 *      Any remaining non-zero exit is a real invocation failure and is RAISED
 *      and REFUSED; it can never be mistaken for "skip not configured".
 *
 * W1 also BOUNDS THE SUPPORTED MAVEN BUILD INVOCATION AND PROFILE
 * CONFIGURATION, and refuses everything outside it instead of growing into a
 * general Dockerfile interpreter (see SUPPORTED_INVOCATION_SHAPE below).
 * ============================================================================
 */

import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs"
import os from "node:os"
import path from "node:path"

/** The effective production build definition of the image. */
const BUILD_DOCKERFILE = "Dockerfile.do"

/** The narrowed predicate scope, emitted in every report. */
const PREDICATE_SCOPE = "TEST_PHASE_REACHABLE_IN_EFFECTIVE_MAVEN_CONFIGURATION"

/** The real domain tools. Absent means the proposition cannot be established. */
const MAVEN = process.env.VP04C3_MAVEN ?? "mvn"
const XMLLINT = process.env.VP04C3_XMLLINT ?? "xmllint"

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

/**
 * THE SUPPORTED MAVEN BUILD INVOCATION SHAPE — EXPLICITLY BOUNDED (W1).
 *
 * This oracle reads the build definition with a deliberately SMALL Dockerfile
 * reader. It REFUSES anything outside the shape below rather than growing into a
 * general Dockerfile interpreter:
 *
 *   RUN [--mount=...] [--network=...] <shell words> && cd /app/<module> && mvn ...
 *   RUN [--mount=...] [--network=...] <shell words> && mvn ...        (module inherited
 *                                                                     from a preceding
 *                                                                     `cd /app/<module>`)
 *
 *   IN SHAPE  a logical RUN instruction; `mvn` at the start of the RUN command or
 *             immediately after `&&`, `;` or `||`; the module chosen by
 *             `cd /app/<single-segment>` inside the SAME instruction or a
 *             preceding one; plain `-D<name>=<value>` properties (including the
 *             skip switches this predicate is about); value-taking options that
 *             do not change WHICH modules build (`-T`, `--threads`, `-B`, ...).
 *
 *   REFUSED   a `mvn` token outside those boundaries; `./mvnw` / `mvnw`; shell
 *             substitution, expansion or quoting in the command tail; `-f`,
 *             `--file`, `-pl`, `--projects`, `-rf`, `--resume-from` (they change
 *             which modules build); PROFILE SELECTION (`-P`, `--activate-profiles`,
 *             attached `-Pfoo`); a `cd` leaving the `/app/<module>` shape inside
 *             an `mvn` instruction; a `WORKDIR` other than `/app`.
 *
 * Profile configuration is refused on purpose: the effective-POM query resolves
 * Maven's DEFAULT profile set, so a build that activates profiles cannot be
 * modelled without reimplementing Maven's activation — the surrogate this ACT
 * forbids. `WORKDIR` is refused as a second module-selection mechanism this
 * reader does not implement.
 */
const SUPPORTED_INVOCATION_SHAPE = {
	boundedReader: "logical RUN instructions; module selection by `cd /app/<module>` only",
	inShape: [
		"RUN [--mount=...] ... && cd /app/<module> && mvn <options> <goals>",
		"RUN [--mount=...] ... && mvn <options> <goals> (module inherited from a preceding cd)",
		"-D<name>=<value> properties, including skipTests / maven.test.skip",
		"value-taking options that do not change which modules build (-T, --threads, -B, -o, -q)",
	],
	refused: [
		"a `mvn` token outside the bounded command positions",
		"./mvnw or mvnw (a different launcher)",
		"shell substitution, expansion or quoting in the command tail",
		"-f / --file / -pl / --projects / -rf / --resume-from (module selection)",
		"-P / --activate-profiles / -P<profiles> (PROFILE CONFIGURATION)",
		"cd outside /app/<module> inside an mvn instruction",
		"WORKDIR other than /app (a second module-selection mechanism)",
	],
} as const

/** Options that change WHICH modules or POM build: unsupported by this reader. */
const MODULE_SELECTION_OPTIONS: ReadonlySet<string> = new Set([
	"-f",
	"--file",
	"-pl",
	"--projects",
	"-rf",
	"--resume-from",
])

/** Options that select a PROFILE: unsupported, because the query uses the defaults. */
const PROFILE_OPTIONS: ReadonlySet<string> = new Set(["-P", "--activate-profiles"])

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

/**
 * THE BOUNDED DOCKERFILE READER.
 *
 * It understands exactly one instruction — `RUN` — plus the `WORKDIR` check that
 * refuses the second module-selection mechanism. Everything else that could make
 * a Maven invocation mean something different is a REFUSAL, never a guess.
 */
interface ShapeRefusal {
	readonly reason: string
}

interface InvocationScan {
	readonly invocations: Invocation[]
	readonly refusals: ShapeRefusal[]
}

/** The command portion of a logical `RUN` instruction, Dockerfile flags removed. */
function runCommandOf(line: string): { isRun: boolean; command: string } {
	const instruction = /^([A-Za-z]+)\b(.*)$/.exec(line.trim())
	if (instruction === null) return { isRun: false, command: "" }
	if (instruction[1].toUpperCase() !== "RUN") return { isRun: false, command: "" }
	let command = instruction[2].trim()
	while (command.startsWith("--")) {
		const separator = command.indexOf(" ")
		if (separator < 0) return { isRun: true, command: "" }
		command = command.slice(separator + 1).trim()
	}
	return { isRun: true, command }
}

/** The module a bounded `cd /app/<module>` names, or `null` when it is out of shape. */
function boundedModuleOf(target: string): string | null {
	const match = /^\/app\/([A-Za-z0-9._-]+)$/.exec(target)
	return match === null ? null : match[1]
}

/** The first option that is outside the supported invocation shape, if any. */
function unsupportedOption(tail: string): string | null {
	const tokens = tail.trim().split(/\s+/).filter((token) => token.length > 0)
	for (const token of tokens) {
		const name = token.split("=")[0]
		if (PROFILE_OPTIONS.has(name)) {
			return `\`${name}\` selects a Maven PROFILE, and the effective-POM query resolves the DEFAULT profile set`
		}
		if (name === "-P" || /^-P./.test(token)) {
			return "`-P` selects a Maven PROFILE, and the effective-POM query resolves the DEFAULT profile set"
		}
		if (MODULE_SELECTION_OPTIONS.has(name)) {
			return `\`${name}\` changes which modules build`
		}
	}
	return null
}

/**
 * Reconstruct the effective `mvn` invocations and the module each builds, ALONG
 * THE BOUNDED SHAPE ONLY. Anything the bounded reader cannot account for is
 * collected as a REFUSAL instead of being silently skipped, so an unrecognised
 * invocation can never disappear from the population question.
 */
function effectiveInvocations(dockerfile: string): InvocationScan {
	const invocations: Invocation[] = []
	const refusals: ShapeRefusal[] = []
	let currentModule = ""
	for (const line of logicalLines(dockerfile)) {
		const trimmed = line.trim()
		if (trimmed.length === 0) continue
		// `WORKDIR` is a SECOND module-selection mechanism: the bounded reader
		// selects modules with `cd /app/<module>` only, so any other value refuses.
		const workdir = /^WORKDIR\s+(\S+)\s*$/.exec(trimmed)
		if (workdir !== null) {
			if (workdir[1] !== "/app") {
				refusals.push({ reason: `\`WORKDIR ${workdir[1]}\` selects a working directory the bounded reader does not interpret` })
			}
			continue
		}
		const { isRun, command } = runCommandOf(line)
		if (command.length === 0) {
			// A `mvn` token outside a RUN instruction cannot be accounted for.
			if (/(?<![A-Za-z0-9._/-])mvn(?=\s|$)/.test(trimmed)) {
				refusals.push({ reason: "a `mvn` token appears outside a RUN instruction" })
			}
			continue
		}
		const boundedPositions = [...command.matchAll(/(?:^|&&|;|\|\|)\s*mvn(?=\s|$)/g)]
		const mvnTokens = [...command.matchAll(/(?<![A-Za-z0-9._/-])mvn(?=\s|$)/g)]
		if (mvnTokens.length === 0) {
			const cds = [...command.matchAll(/\bcd\s+([^\s&;|]+)/g)]
			for (const cd of cds) {
				const module = boundedModuleOf(cd[1])
				if (module === null) {
					refusals.push({ reason: `\`cd ${cd[1]}\` leaves the bounded \`/app/<module>\` shape` })
					continue
				}
				currentModule = module
			}
			continue
		}
		if (boundedPositions.length !== mvnTokens.length) {
			refusals.push({ reason: "a `mvn` token appears outside the bounded `mvn` command positions" })
			continue
		}
		const cds = [...command.matchAll(/\bcd\s+([^\s&;|]+)/g)]
		let unboundedCd: string | null = null
		for (const cd of cds) {
			if (boundedModuleOf(cd[1]) === null) unboundedCd = cd[1]
		}
		if (unboundedCd !== null) {
			refusals.push({ reason: `\`cd ${unboundedCd}\` leaves the bounded \`/app/<module>\` shape inside an mvn instruction` })
			continue
		}
		for (const position of boundedPositions) {
			const mvnIndex = (position.index ?? 0) + position[0].indexOf("mvn")
			const tail = command.slice(mvnIndex + "mvn".length).trim()
			if (/\$|`|['"]/.test(tail)) {
				refusals.push({ reason: "the mvn command tail contains shell substitution, expansion or quoting" })
				continue
			}
			const option = unsupportedOption(tail)
			if (option !== null) {
				refusals.push({ reason: option })
				continue
			}
			let governing = currentModule
			for (const cd of cds) {
				if ((cd.index ?? 0) < mvnIndex) {
					const module = boundedModuleOf(cd[1])
					if (module !== null) governing = module
				}
			}
			const parsed = parseMavenCommand(tail)
			invocations.push({
				moduleDir: governing,
				goals: parsed.goals,
				reachesTestPhase: goalVectorReachesTestPhase(parsed.goals),
				skipSwitches: skipSwitches(parsed.properties),
			})
			currentModule = governing
		}
	}
	return { invocations, refusals }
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

/* ==========================================================================
 * W1 — THE QUERY BOUNDARY. An observation that could not be MADE is never the
 * observation that nothing is configured.
 * ========================================================================== */

/** The observation could not be made: nothing is established. */
class XmlObservationFailed extends Error {}

/** Ask a tool to identify itself. `null` means it could not be invoked at all. */
function toolIdentity(tool: string, args: readonly string[]): string | null {
	const result = spawnSync(tool, [...args], { encoding: "utf8", timeout: 60_000 })
	if (result.error !== undefined || result.status !== 0) return null
	const text = `${result.stdout ?? ""}\n${result.stderr ?? ""}`
	const first = text
		.split("\n")
		.map((line) => line.trim())
		.find((line) => line.length > 0)
	return first ?? `${tool} (no identity reported)`
}

/** The XML reader's own identity, or `null` when it is unavailable. */
function xmlReaderIdentity(): string | null {
	return toolIdentity(XMLLINT, ["--version"])
}

/** Maven's own identity, or `null` when it is unavailable. */
function mavenIdentity(): string | null {
	return toolIdentity(MAVEN, ["-v"])
}

/** One node-set observation: whether the node exists, and its string value. */
interface NodeObservation {
	readonly present: boolean
	readonly value: string
}

/**
 * OBSERVE ONE EFFECTIVE-POM NODE.
 *
 * The expression is COUNT-BASED on purpose: `concat(count(<path>), ':', string(<path>))`
 * always answers with a number, so libxml2 can no longer exit non-zero for an
 * EMPTY node set. Every remaining non-zero exit is a REAL failure of the reader
 * and is RAISED — it can never again be flattened into "skip not configured".
 */
function observeNode(output: string, nodePath: string): NodeObservation {
	const expression = `concat(count(${nodePath}), ':', string(${nodePath}))`
	let raw: string
	try {
		raw = execFileSync(XMLLINT, ["--xpath", expression, output], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 60_000,
		}).trim()
	} catch (error) {
		const stderr = (error as { stderr?: string }).stderr ?? ""
		const last = stderr.split("\n").filter((line) => line.trim().length > 0).pop() ?? "no diagnostic"
		throw new XmlObservationFailed(
			`\`${XMLLINT} --xpath\` failed (${last.trim()}), so the effective skip configuration was NOT observed`,
		)
	}
	const separator = raw.indexOf(":")
	if (separator <= 0) {
		throw new XmlObservationFailed(`\`${XMLLINT} --xpath\` returned an unparsable observation`)
	}
	const count = Number(raw.slice(0, separator))
	if (!Number.isInteger(count) || count < 0) {
		throw new XmlObservationFailed(`\`${XMLLINT} --xpath\` returned a non-numeric node count`)
	}
	return { present: count > 0, value: raw.slice(separator + 1) }
}

/**
 * Delete a scratch directory this oracle created itself. Guarded: only a
 * `vp04c3-*` directory directly beneath the platform temporary root is removed,
 * so no caller-supplied or mis-resolved path can ever be recursively deleted.
 */
function removeScratch(scratch: string): void {
	const temporaryRoot = path.resolve(os.tmpdir())
	const resolved = path.resolve(scratch)
	if (path.dirname(resolved) !== temporaryRoot) return
	if (!path.basename(resolved).startsWith("vp04c3-")) return
	rmSync(resolved, { recursive: true, force: true })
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
 * Returning `null` means Maven could not produce the model for this module; it is
 * never treated as "no skip". A reader that cannot be invoked or that fails to
 * answer THROWS `XmlObservationFailed` (W1), and the caller REFUSES.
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
	const surefireConfig = (leaf: string): string =>
		observeNode(
			output,
			"//*[local-name()='plugin'][*[local-name()='artifactId']='maven-surefire-plugin']" +
				`/*[local-name()='configuration']/*[local-name()='${leaf}']`,
		).value
	const property = (leaf: string): string =>
		observeNode(output, `//*[local-name()='project']/*[local-name()='properties']/*[local-name()='${leaf}']`).value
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
	process.stdout.write(
		`${JSON.stringify(
			{
				oracle: "keycloak-java-test-population-executed",
				predicateScope: PREDICATE_SCOPE,
				claimsActualJavaTestExecution: false,
				verdict: "REFUSED",
				refusal: message,
			},
			null,
			2,
		)}\n`,
	)
	return 2
}

function main(): number {
	const root = process.cwd()
	const dockerfilePath = path.join(root, BUILD_DOCKERFILE)
	if (!existsSync(dockerfilePath)) {
		return refuse(`the effective build definition "${BUILD_DOCKERFILE}" is absent`)
	}

	// W1 — AVAILABILITY IS ESTABLISHED BEFORE ANY OBSERVATION. A missing tool can
	// no longer be read as "nothing is configured".
	const xmlReader = xmlReaderIdentity()
	if (xmlReader === null) {
		return refuse(
			`the XML reader \`${XMLLINT}\` is unavailable, so the effective skip configuration cannot be observed (an unread observation is not an absent skip)`,
		)
	}
	const maven = mavenIdentity()
	if (maven === null) {
		return refuse(`\`${MAVEN}\` is unavailable, so Maven's effective configuration cannot be established`)
	}

	// W1 — THE BOUNDED INVOCATION SHAPE. Anything the bounded reader cannot
	// account for is refused instead of silently disappearing from the population
	// question.
	const scan = effectiveInvocations(readFileSync(dockerfilePath, "utf8"))
	if (scan.refusals.length > 0) {
		return refuse(
			`the build definition is outside the bounded Maven invocation shape: ${[
				...new Set(scan.refusals.map((refusal) => refusal.reason)),
			].join("; ")}`,
		)
	}
	const invocations = scan.invocations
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

	const scratch = mkdtempSync(path.join(os.tmpdir(), "vp04c3-mvn-"))
	const failures: Failure[] = []
	const unestablished: string[] = []
	const effectiveConfiguration: EffectiveSkip[] = []
	let observationFailure: string | null = null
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
	} catch (error) {
		if (!(error instanceof XmlObservationFailed)) throw error
		observationFailure = error.message
	} finally {
		removeScratch(scratch)
	}

	// W1 — AN OBSERVATION THAT COULD NOT BE MADE IS A REFUSAL, not an absent skip.
	if (observationFailure !== null) {
		return refuse(`the effective skip configuration could not be observed: ${observationFailure}`)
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
		oracleVersion: "2.1.0",
		predicateScope: PREDICATE_SCOPE,
		claimsActualJavaTestExecution: false,
		buildDefinition: BUILD_DOCKERFILE,
		mechanism: {
			effectiveConfiguration: `${MAVEN} help:effective-pom + ${XMLLINT} --xpath`,
			declaredInvocation: "Dockerfile.do logical RUN instructions",
			observationBoundary:
				"availability established before any observation; every observation is count-based, so an empty node set is distinguished from a failed reader invocation (W1)",
			note: "Maven's own resolved model decides the module-level question; this oracle carries no POM parser of its own",
		},
		toolchain: { maven, xmlReader },
		supportedInvocationShape: SUPPORTED_INVOCATION_SHAPE,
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
