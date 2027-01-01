/**
 * ALM-05 typed policy refusal — MODEL_VERIFY_AUDIT summary child (C9/R4).
 *
 * ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
 *
 * Derives `summary-model-verify-audit.json` from the ACTUAL verify/audit logs
 * the six pinned dafny children already wrote into the invocation root. It never
 * invents a verdict: a missing or unparseable log is recorded as such.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const LOGS = [
	"model.verify.log",
	"model.audit.log",
	"oracle.verify.log",
	"oracle.audit.log",
	"restore.verify.log",
	"restore.audit.log",
] as const

const SUMMARY_RE = /(\d+)\s+verified,\s+(\d+)\s+errors?/i
const FINDINGS_RE = /(\d+)\s+findings?/i

function main(): number {
	const argv = process.argv.slice(2)
	let outDir: string | undefined
	for (let i = 0; i < argv.length; i += 1) {
		if (argv[i] === "--out-dir") {
			outDir = argv[i + 1]
			i += 1
		}
	}
	if (outDir === undefined || outDir.trim() === "") {
		process.stderr.write("alm05_model_summary: --out-dir is required\n")
		return 2
	}
	const facts: Record<string, unknown> = {}
	for (const name of LOGS) {
		const abs = join(outDir, name)
		if (!existsSync(abs)) {
			facts[name] = { present: false }
			continue
		}
		const text = readFileSync(abs, "utf8")
		if (name.endsWith(".verify.log")) {
			const match = SUMMARY_RE.exec(text)
			facts[name] = match === null
				? { present: true, parsed: false }
				: { present: true, parsed: true, verified: Number(match[1]), errors: Number(match[2]) }
		} else {
			const match = FINDINGS_RE.exec(text)
			facts[name] = match === null
				? { present: true, parsed: false }
				: { present: true, parsed: true, findings: Number(match[1]) }
		}
	}
	writeFileSync(
		join(outDir, "summary-model-verify-audit.json"),
		JSON.stringify({ schema: "ALM05_MODEL_VERIFY_AUDIT_SUMMARY", logs: facts }, null, 2),
		"utf8",
	)
	const allParsed = LOGS.every((name) => {
		const fact = facts[name] as { present: boolean; parsed?: boolean }
		return fact.present && fact.parsed === true
	})
	return allParsed ? 0 : 1
}

if (import.meta.main) {
	process.exit(main())
}
