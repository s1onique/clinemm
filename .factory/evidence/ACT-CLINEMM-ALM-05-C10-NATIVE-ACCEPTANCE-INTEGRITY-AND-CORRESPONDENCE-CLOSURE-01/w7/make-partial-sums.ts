/**
 * ACT-CLINEMM-ALM-05-C10 W7 — self-excluding PARTIAL/D2 checksum manifest.
 *
 * Hashes ONLY the durable evidence files committed under this evidence root.
 * Excludes the manifest itself and the untracked generated probe fixtures.
 */
import { createHash } from "node:crypto"
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"

const ROOT =
	".factory/evidence/ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01"
const EXCLUDED_DIRS = [
	`${ROOT}/w0/probe-witness-root`,
	`${ROOT}/w0/probe-witness-root-global`,
]
const EXCLUDED_FILES = [`${ROOT}/SHA256SUMS.partial`]

function walk(dir: string, out: string[]): void {
	for (const name of readdirSync(dir)) {
		const full = join(dir, name)
		if (EXCLUDED_DIRS.includes(full)) continue
		if (statSync(full).isDirectory()) walk(full, out)
		else out.push(full)
	}
}

const files: string[] = []
walk(ROOT, files)
const lines = files
	.filter((f) => !EXCLUDED_FILES.includes(f))
	.sort()
	.map((f) => `${createHash("sha256").update(readFileSync(f)).digest("hex")}  ${relative(process.cwd(), f)}`)

writeFileSync(`${ROOT}/SHA256SUMS.partial`, `${lines.join("\n")}\n`, "utf8")
process.stdout.write(`${JSON.stringify({ members: lines.length, excludedDirs: EXCLUDED_DIRS, excludedFiles: EXCLUDED_FILES }, null, 2)}\n`)
for (const line of lines) process.stdout.write(`${line}\n`)
