/**
 * ACE-02-C8 W0 — compact negative controls for the narrow C8 scanner exception.
 *
 * Uses the SAME pre-commit mode the repository hook uses
 * (`gitleaks git --pre-commit --staged`), because the anchored path scope in
 * the allowlist matches repository-relative staged paths.
 *
 * Demonstrates, with the installed gitleaks:
 *   A. the C8 allowlist is load-bearing: with the block removed (baseline
 *      config) the SAME staged files report the inert case identifiers;
 *   B. the C8 allowlist is not a blanket bypass: a DIFFERENT credential-shaped
 *      value placed in the SAME C8 path scope is still reported.
 *
 * No secret value is printed or written: only counts, rule ids, file names and
 * booleans are recorded.
 */
const { readFileSync, writeFileSync, rmSync } = require("node:fs")
const { execFileSync } = require("node:child_process")

const ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
const C8 =
	".factory/evidence/ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01"
const GITLEAKS = "/opt/homebrew/bin/gitleaks"

function git(args: string[]): void {
	execFileSync("git", args, { cwd: ROOT, stdio: "pipe" })
}

function scan(config: string, report: string): Array<Record<string, unknown>> {
	try {
		execFileSync(GITLEAKS, ["git", "--pre-commit", "--staged", "--config", config, "--report-format", "json", "--report-path", report, "--exit-code", "0"], {
			cwd: ROOT,
			stdio: "pipe",
		})
	} catch {
		/* gitleaks exits non-zero when it finds leaks; the report carries the facts */
	}
	return JSON.parse(readFileSync(report, "utf8")) as Array<Record<string, unknown>>
}

function summarize(findings: Array<Record<string, unknown>>) {
	return findings.map((f) => ({
		rule: f.RuleID,
		file: String(f.File).split("/").slice(-2).join("/"),
		line: f.StartLine,
	}))
}

// A. baseline config without the C8 allowlist block
const configText = readFileSync(`${ROOT}/.gitleaks.toml`, "utf8")
const marker = "# ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01"
const cut = configText.indexOf(marker)
if (cut < 0) throw new Error("C8 allowlist block marker not found in .gitleaks.toml")
writeFileSync("/tmp/c8-baseline.gitleaks.toml", configText.slice(0, cut), "utf8")

const baselineFindings = scan("/tmp/c8-baseline.gitleaks.toml", "/tmp/c8-gl-baseline.json")
const repairedFindings = scan(`${ROOT}/.gitleaks.toml`, "/tmp/c8-gl-repaired.json")

// B. a different credential-shaped value inside the SAME C8 path scope.
// NOTE: a `.txt` control is confounded by an INCUMBENT global allowlist
// (`\.factory/evidence/.*\.txt$` in .gitleaks.toml line 21), so the control
// uses the `.jsonl` extension the real C8 rows use.
const controlRel = `${C8}/w0/c8-w0.control-transient-credential.jsonl`
const controlPath = `${ROOT}/${controlRel}`
// The control value is assembled at runtime from short inert fragments so the
// committer source itself carries no credential-shaped literal.
const controlValue = ["a9f4", "KxT2", "mQ7p", "LwZ3", "vR8c", "Yb1n", "D6hJ", "0sEo"].join("")
writeFileSync(controlPath, `{"api_key":"${controlValue}"}\n`, "utf8")
git(["add", controlRel])
const injectedFindings = scan(`${ROOT}/.gitleaks.toml`, "/tmp/c8-gl-injected.json")
git(["rm", "--cached", "--force", controlRel])
rmSync(controlPath, { force: true })

const receipt = {
	act: "ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01",
	stage: "W0",
	kind: "compact negative controls for the narrow C8 scanner exception",
	scanner: { executable: GITLEAKS, mode: "git --pre-commit --staged (the repository hook mode)" },
	config:
		".gitleaks.toml (C8 block: condition=AND, targetRules=generic-api-key, regexTarget=secret, 3 exact identifiers, anchored C8 path)",
	controlA_baselineWithoutC8Block: {
		findings: baselineFindings.length,
		byRule: summarize(baselineFindings),
	},
	controlA_repairedWithC8Block: {
		findings: repairedFindings.length,
	},
	controlB_differentCredentialInSameC8Path: {
		findings: injectedFindings.length,
		byRule: summarize(injectedFindings),
		note: "transient control file removed and unstaged before commit; only the counts are recorded",
	},
	verdict:
		baselineFindings.length > 0 && repairedFindings.length === 0 && injectedFindings.length > 0
			? "PASS"
			: "FAIL",
}
writeFileSync(`${ROOT}/${C8}/w0/c8-w0.gitleaks-controls.receipt.json`, JSON.stringify(receipt, null, 2))
// eslint-disable-next-line no-console
console.log(JSON.stringify(receipt))
if (receipt.verdict !== "PASS") process.exitCode = 1
