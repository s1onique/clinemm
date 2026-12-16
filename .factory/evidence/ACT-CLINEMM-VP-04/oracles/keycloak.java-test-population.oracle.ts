/**
 * ACT-CLINEMM-VP-04 — ORACLE for predicate `keycloak-java-test-population-executed`
 * (Round C finding R7 — "Java tests skipped").
 *
 * ENGINEERING PROPOSITION
 *   The effective production image build executes the committed Java test
 *   population of every module it compiles.
 *
 * WHY THIS IS NOT A TEXTUAL MATCH. A bare `grep skipTests` answers "does the
 * string occur", which is neither the proposition nor falsifiable in the useful
 * direction. The oracle instead RECONSTRUCTS THE EFFECTIVE BUILD: it joins the
 * Dockerfile's line-continuations into whole `mvn` invocations, associates each
 * invocation with the module directory it builds (`cd /app/<module>`), enumerates
 * the ACTUAL committed test population per module from the source tree, and then
 * decides whether the test phase of that invocation is reachable. The default
 * Maven lifecycle binds `surefire:test` to the `test` phase, so `package` runs the
 * tests UNLESS an explicit skip switch removes them.
 *
 * REFUSALS (a proposition that cannot be established is NOT satisfied):
 *   - no committed test population at all                -> REFUSE (vacuous);
 *   - a compiled module owns tests but no invocation is associable -> FAIL;
 *   - a compiled module's every invocation removes tests  -> FAIL (the defect);
 *   - no effective Maven invocation at all               -> REFUSE.
 *
 * It reads only the subject working copy; it executes no build toolchain.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"

/** The effective production build definition of the image. */
const BUILD_DOCKERFILE = "Dockerfile.do"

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
	// A REACTOR AGGREGATOR OWNS ITS CHILD MODULES' TESTS. Walking `<module>/src/test`
	// alone would report zero for an aggregator pom whose tests live in children, so
	// the whole module subtree is walked and the `/src/test/` membership test above
	// is what selects the test population.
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

/** One effective Maven invocation, associated with the module it builds. */
interface Invocation {
	readonly moduleDir: string
	readonly command: string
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
		invocations.push({ moduleDir: governing, command: line.slice(mvnIndex).trim() })
		currentModule = governing
	}
	return invocations
}

/** Whether an invocation removes the test phase, and by which switch. */
function skipSwitches(command: string): string[] {
	const hits: string[] = []
	for (const token of ["-DskipTests", "-Dmaven.test.skip", "-Dmaven.test.skip.exec", "-DskipITs"]) {
		if (command.includes(token)) hits.push(token)
	}
	// `mvn test-compile` compiles tests without ever executing them.
	if (/(^|\s)test-compile(\s|$)/.test(command)) hits.push("test-compile-only")
	return hits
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
		const moduleInvocations = invocations.filter((entry) => entry.moduleDir === moduleDir)
		if (moduleInvocations.length === 0) {
			failures.push({ moduleDir, reason: "owns tests but no invocation could be associated with it" })
			continue
		}
		// One invocation reaching the test phase is enough: that is when the
		// population executes.
		const executing = moduleInvocations.filter((entry) => skipSwitches(entry.command).length === 0)
		if (executing.length === 0) {
			const switches = [...new Set(moduleInvocations.flatMap((entry) => skipSwitches(entry.command)))]
			failures.push({
				moduleDir,
				reason: `all ${moduleInvocations.length} effective invocation(s) remove the test phase (${switches.join(", ")})`,
			})
		}
	}

	const report = {
		oracle: "keycloak-java-test-population-executed",
		buildDefinition: BUILD_DOCKERFILE,
		compiledModules: [...compiledModules].sort(),
		effectiveInvocations: invocations.length,
		testPopulation: Object.fromEntries(
			Object.entries(population).map(([module, tests]) => [module, tests.length]),
		),
		totalTestSources: totalTests,
		failures,
		verdict: failures.length === 0 ? "SATISFIED" : "NOT_SATISFIED",
	}
	process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	return failures.length === 0 ? 0 : 1
}

process.exit(main())
