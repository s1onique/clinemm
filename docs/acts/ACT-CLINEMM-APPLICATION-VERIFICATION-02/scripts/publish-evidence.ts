#!/usr/bin/env bun
/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-02 (W6) — the evidence publisher.
 *
 * It runs AFTER the qualification gates have finished and publishes the evidence
 * inventory: every preserved file with its byte size and SHA-256. The inventory EXCLUDES
 * itself, so the publication cannot create a self-referential hash cycle.
 *
 * Usage: publish-evidence.ts <evidence-dir> <inventory-out>
 */

import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"

const evidenceDir = resolve(process.argv[2] ?? ".")
const inventoryPath = resolve(process.argv[3] ?? join(process.cwd(), "evidence-inventory.json"))

const inventory: { path: string; bytes: number; sha256: string }[] = []
const walk = (directory: string): void => {
	for (const name of readdirSync(directory)) {
		const absolute = join(directory, name)
		if (absolute === inventoryPath) continue
		if (statSync(absolute).isDirectory()) {
			walk(absolute)
			continue
		}
		const bytes = readFileSync(absolute)
		inventory.push({
			path: relative(evidenceDir, absolute),
			bytes: bytes.length,
			sha256: createHash("sha256").update(bytes).digest("hex"),
		})
	}
}
if (existsSync(evidenceDir)) walk(evidenceDir)
inventory.sort((left, right) => left.path.localeCompare(right.path))

mkdirSync(join(inventoryPath, ".."), { recursive: true })
writeFileSync(
	inventoryPath,
	`${JSON.stringify({ evidenceDir, files: inventory.length, inventory }, null, 2)}\n`,
	"utf8",
)

// The published inventory is verified against the bytes on disk, immediately, in this
// same process: a mismatch means the publication is not trustworthy.
let mismatches = 0
for (const entry of inventory) {
	const absolute = join(evidenceDir, entry.path)
	const bytes = readFileSync(absolute)
	if (bytes.length !== entry.bytes || createHash("sha256").update(bytes).digest("hex") !== entry.sha256) {
		mismatches += 1
		console.error(`MISMATCH ${entry.path}`)
	}
}
console.log(`evidence published: files=${inventory.length} mismatches=${mismatches}`)
process.exit(mismatches === 0 ? 0 : 1)
