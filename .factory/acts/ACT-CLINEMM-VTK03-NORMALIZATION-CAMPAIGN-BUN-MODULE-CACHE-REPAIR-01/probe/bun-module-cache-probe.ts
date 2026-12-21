// ACT-CLINEMM-VTK03-NORMALIZATION-CAMPAIGN-BUN-MODULE-CACHE-REPAIR-01
// W1 — COMPACT TEMP-MODULE RESOLVER DISCRIMINATOR.
//
// Reproduces the minimal mechanism of the observed campaign failure:
//   FAIL NORMALIZATION_CAMPAIGN ... Cannot find module '.../N02-....ts'
//
// mode=sequential : create module -> import it -> create next module -> import
//                   (the INCUMBENT campaign ordering; expected resolver RED)
// mode=materialize: materialize ALL modules first, then import each once
//                   (the POSITIVE CONTROL; exact exports verified)
//
// The generated modules are asserted to EXIST (and to resolve via realpath)
// before each import, so a "missing write" cannot be mistaken for a resolver
// defect. Every run uses a UNIQUE temporary directory and cleans it up.
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const mode = process.argv[2] ?? "sequential"
if (mode !== "sequential" && mode !== "materialize") {
	console.error(`unknown mode '${mode}' (expected 'sequential' or 'materialize')`)
	process.exit(2)
}

const NAMES = ["N01", "N02", "N03"] as const
const work = mkdtempSync(join(tmpdir(), "vtk03-norm-probe-"))
let resolved = 0

function materialize(name: string, value: number): string {
	const path = join(work, `${name}.ts`)
	writeFileSync(path, `export const identity = ${JSON.stringify(name)}\nexport const value = ${value}\n`, "utf8")
	if (!existsSync(path)) throw new Error(`module file was NOT created: ${path}`)
	return path
}

async function importOne(name: string, path: string, expectedValue: number): Promise<void> {
	const url = pathToFileURL(path).href
	const mod = (await import(url)) as { identity: string; value: number }
	if (mod.identity !== name) throw new Error(`identity mismatch: ${mod.identity} != ${name}`)
	if (mod.value !== expectedValue) throw new Error(`export value mismatch: ${mod.value} != ${expectedValue}`)
	resolved += 1
	console.log(`  RESOLVED ${name} identity=${mod.identity} value=${mod.value}`)
}

try {
	console.log(`PROBE mode=${mode} bun=${Bun.version} tmpdir=${tmpdir()} work=${work}`)
	if (mode === "sequential") {
		for (let i = 0; i < NAMES.length; i += 1) {
			const name = NAMES[i]!
			const path = materialize(name, i + 1)
			console.log(`  EXISTS ${name} path=${path} realpath=${realpathSync(path)}`)
			await importOne(name, path, i + 1)
		}
	} else {
		const paths = NAMES.map((name, i) => materialize(name, i + 1))
		for (let i = 0; i < NAMES.length; i += 1) {
			console.log(`  EXISTS ${NAMES[i]} path=${paths[i]} realpath=${realpathSync(paths[i]!)}`)
		}
		for (let i = 0; i < NAMES.length; i += 1) await importOne(NAMES[i]!, paths[i]!, i + 1)
	}
	console.log(`PROBE_RESULT mode=${mode} resolved=${resolved}/${NAMES.length} verdict=OK`)
	process.exitCode = resolved === NAMES.length ? 0 : 1
} catch (error) {
	console.log(`PROBE_RESULT mode=${mode} resolved=${resolved}/${NAMES.length} verdict=FAIL error=${String(error)}`)
	process.exitCode = 1
} finally {
	rmSync(work, { recursive: true, force: true })
}
