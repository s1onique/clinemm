#!/usr/bin/env bun
/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-01 (W5) — the feature-map consistency check.
 *
 * WHAT IT CHECKS (deterministic, source-only)
 * -------------------------------------------
 * 1. Every feature file named by the map README exists, and every feature file in the
 *    directory is named by the README (no orphan, no dangling entry).
 * 2. Every feature id (`F1`, `F2`, …) used in the README matches the id used inside its
 *    own file, and the ids are unique.
 * 2b. ROW-TO-FILE IDENTITY: every index ROW links a file whose OWN id is the row's id.
 *     A row that labels `F1` but links F3's file is drift — the id and the file must be
 *     the same feature.
 * 3. Every repository path referenced by a feature file's "Implementation authority" /
 *    "Driving it" sections exists on disk — a stale invocation is drift.
 *
 * WHAT IT DELIBERATELY DOES NOT DO
 * --------------------------------
 * It does not read the product source to re-derive behaviour. It does not change an
 * expected behaviour, and it can never make a regression pass. It reports DRIFT; a human
 * (or a future maintenance ACT) decides whether the map or the product moved.
 *
 * Usage:
 *   bun .cline/skills/verify-clinemm/scripts/check-feature-map.ts
 * Exit code 0 = consistent, 1 = drift detected.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

// .cline/skills/verify-clinemm/scripts/check-feature-map.ts -> the repository root.
const skillDir = fileURLToPath(new URL("..", import.meta.url))
// The features directory and the repository root can be overridden so the check's own
// NEGATIVE behaviour can be exercised against a synthetic drifting fixture without
// touching the real map.
const featuresDir = process.argv[2]
	? resolve(process.argv[2])
	: join(skillDir, "features")
const repoRoot = process.argv[3]
	? resolve(process.argv[3])
	: fileURLToPath(new URL("../../../../", import.meta.url))

const problems: string[] = []

const readme = readFileSync(join(featuresDir, "README.md"), "utf8")
const files = readdirSync(featuresDir).filter((name) => name.endsWith(".md") && name !== "README.md")

// (1) README <-> directory agreement.
const linked = [...readme.matchAll(/\]\((f[0-9a-z-]+\.md)\)/g)].map((m) => m[1])
for (const name of linked) {
	if (!files.includes(name)) problems.push(`README links ${name}, which does not exist`)
}
for (const name of files) {
	if (!linked.includes(name)) problems.push(`${name} exists but the README does not link it`)
}

// (2) Feature id agreement and uniqueness.
const ids = new Map<string, string>()
for (const name of files) {
	const body = readFileSync(join(featuresDir, name), "utf8")
	const heading = /^#\s+(F\d+)\b/m.exec(body)
	if (!heading) {
		problems.push(`${name} has no "F<n> — <title>" heading`)
		continue
	}
	const id = heading[1]
	if (ids.has(id)) problems.push(`feature id ${id} is used by both ${ids.get(id)} and ${name}`)
	else ids.set(id, name)
	const row = new RegExp(`\\*\\*${id}\\*\\*`).test(readme)
	if (!row) problems.push(`the README index does not list feature id ${id}`)
}

// (2b) ROW-TO-FILE IDENTITY: the id a row claims must be the id of the file it links.
//
// The previous check only asked "does the README mention this id ANYWHERE?". A row could
// therefore claim `F1` while linking another feature's file, and the map would still pass
// while pointing a reader at the wrong recipe.
// The index row is parsed LINE-WISE and column-layout independently: the id is the bold
// token in the first column and the linked file is the FIRST feature link in that row.
const rowFiles = new Set<string>()
for (const line of readme.split("\n")) {
	if (!/^\|\s*\*\*F\d+\*\*\s*\|/.test(line)) continue
	const rowId = /\*\*(F\d+)\*\*/.exec(line)?.[1]
	const rowFile = /\]\((f[0-9a-z-]+\.md)\)/.exec(line)?.[1]
	if (!rowId || !rowFile) {
		problems.push(`the README index row for ${rowId ?? "an unknown id"} does not link a feature file`)
		continue
	}
	if (rowFiles.has(rowFile)) problems.push(`the README index links ${rowFile} from more than one row`)
	rowFiles.add(rowFile)
	if (!files.includes(rowFile)) {
		// Already reported by (1); do not report it twice.
		continue
	}
	const body = readFileSync(join(featuresDir, rowFile), "utf8")
	const heading = /^#\s+(F\d+)\b/m.exec(body)
	if (!heading) {
		// Already reported by (2).
		continue
	}
	if (heading[1] !== rowId) {
		problems.push(`the README row for ${rowId} links ${rowFile}, whose own id is ${heading[1]}`)
	}
}

// (3) Referenced repository paths must exist.
for (const name of files) {
	const body = readFileSync(join(featuresDir, name), "utf8")
	for (const match of body.matchAll(/`([A-Za-z0-9_./@-]+\.(?:ts|tsx|mjs|js|json|elm|proto))`/g)) {
		const ref = match[1]
		if (!ref.includes("/")) continue
		if (!existsSync(join(repoRoot, ref))) problems.push(`${name} references a missing path: ${ref}`)
	}
}

if (problems.length > 0) {
	console.error("verify-clinemm feature-map consistency: DRIFT")
	for (const problem of problems) console.error(`  - ${problem}`)
	process.exit(1)
}
console.log(`verify-clinemm feature-map consistency: OK (${files.length} features, ${ids.size} ids)`)
