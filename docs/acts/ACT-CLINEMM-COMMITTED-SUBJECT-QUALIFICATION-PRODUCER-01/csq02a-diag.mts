/**
 * CSQ-02A diagnostic: WHICH committed files does `git archive` export with
 * different bytes than the committed blob?
 *
 * Usage: bun /tmp/csq02a-diag.mts <repository> <export-root>
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const repository = process.argv[2]
const exportRoot = process.argv[3]
const raw = execFileSync("git", ["ls-tree", "-r", "-z", "--full-tree", "HEAD"], {
	cwd: repository,
	encoding: "utf8",
	maxBuffer: 1024 * 1024 * 1024,
})
let checked = 0
let mismatched = 0
const samples: string[] = []
for (const record of raw.split("\0")) {
	if (record.length === 0) continue
	const tab = record.indexOf("\t")
	const [mode, type, oid] = record.slice(0, tab).split(" ")
	if (type !== "blob") continue
	const path = record.slice(tab + 1)
	let bytes: Buffer
	try {
		bytes = readFileSync(join(exportRoot, path))
	} catch {
		if (samples.length < 12) samples.push(`MISSING ${path}`)
		mismatched += 1
		continue
	}
	checked += 1
	const observed = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex")
	if (observed !== oid) {
		mismatched += 1
		if (samples.length < 12) {
			const text = bytes.includes(0) ? "<binary>" : bytes.toString("utf8").slice(0, 60).replace(/\r/g, "\\r").replace(/\n/g, "\\n")
			samples.push(`DIFF mode=${mode} size=${bytes.length} ${path} :: ${text}`)
		}
	}
}
process.stdout.write(`checked=${checked} mismatched=${mismatched}\n`)
for (const sample of samples) process.stdout.write(`${sample}\n`)
