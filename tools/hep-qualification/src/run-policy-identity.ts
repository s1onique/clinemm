/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W7 policy identity runner.
 *
 * Binds the policy identity and writes the machine-readable receipt that
 * THREAT-MODEL.md cites. Every value in the receipt is computed here, so the
 * document and the receipt cannot disagree.
 *
 * Usage: bun tools/hep-qualification/src/run-policy-identity.ts [--out <path>]
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { bindPolicyIdentity } from "./policy-identity"

const TOOL_ROOT = join(import.meta.dirname, "..")
const ACT_DIR = join(TOOL_ROOT, "..", "..", ".factory", "acts", "ACT-CLINEMM-HEP-FOUNDATION-01")

/** The policy whose identity is bound: the SELECTED language's policy. */
const POLICY_PATH = "policies/cel/compaction.cel"

const main = (): void => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0 && process.argv[outIndex + 1]
			? process.argv[outIndex + 1]
			: join(ACT_DIR, "POLICY-IDENTITY.json")

	const identity = bindPolicyIdentity(POLICY_PATH)
	const payload = {
		act: "ACT-CLINEMM-HEP-FOUNDATION-01",
		workload: "W7",
		generatedBy: "tools/hep-qualification/src/run-policy-identity.ts",
		identity,
	}
	mkdirSync(dirname(outPath), { recursive: true })
	writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`)
	process.stdout.write(
		`wrote ${outPath}\n` +
			`policy=${identity.policySourcePath} sha256=${identity.policySourceSha256}\n` +
			`evaluator=${identity.evaluatorPackage.name}@${identity.evaluatorPackage.version} ` +
			`entrySha256=${identity.evaluatorPackage.entryPointSha256}\n` +
			`hostIdentifiersRefused=${identity.enabledLanguageSurface.hostIdentifiersProbed.filter((p) => p.outcome === "REFUSED").length}/` +
			`${identity.enabledLanguageSurface.hostIdentifiersProbed.length}\n`,
	)
}

if (import.meta.main) {
	main()
}
