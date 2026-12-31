// ACT-CLINEMM-OPD-02-C1 — bounded evidence seal.
//
// Computes a real SHA-256 manifest over the ACT-owned evidence tree. Excludes
// the gitignored per-run Nix scratch cache (generated scratch, never committed)
// and the manifest/script themselves. Read-only over every hashed member.
import { createHash } from "node:crypto"
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, relative, sep } from "node:path"

const ROOT = new URL(".", import.meta.url).pathname
const EXCLUDE_DIR_SEGMENTS = new Set(["nix-cache"])
const SELF = new Set(["SHA256SUMS", "seal-evidence.mjs"])

/** @param {string} dir @returns {string[]} */
function walk(dir) {
	const out = []
	for (const name of readdirSync(dir).sort()) {
		const abs = join(dir, name)
		const st = statSync(abs)
		if (st.isDirectory()) {
			if (EXCLUDE_DIR_SEGMENTS.has(name)) continue
			out.push(...walk(abs))
		} else {
			out.push(abs)
		}
	}
	return out
}

const files = walk(ROOT)
	.map((abs) => relative(ROOT, abs).split(sep).join("/"))
	.filter((rel) => !SELF.has(rel))
	.sort()

const lines = []
for (const rel of files) {
	const digest = createHash("sha256")
		.update(readFileSync(join(ROOT, rel)))
		.digest("hex")
	lines.push(`${digest}  ${rel}`)
}

writeFileSync(join(ROOT, "SHA256SUMS"), `${lines.join("\n")}\n`)
process.stdout.write(`sealed ${lines.length} members -> SHA256SUMS\n`)
