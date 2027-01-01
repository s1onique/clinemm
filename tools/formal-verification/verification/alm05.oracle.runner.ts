/**
 * ALM-05 typed policy refusal — ORACLE_GENERATION phase child (C9/R4).
 *
 * ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
 *
 * Executes the ACTUAL verified oracle with the supported Python backend from a
 * CONFINED build directory inside the invocation root, so the generated build
 * tree never lands in the repository worktree. Captures the oracle's direct
 * exit, stdout (the 13 D subkey rows) and stderr.
 *
 * Writes into `--out-dir`:
 *   oracle.stdout.log   the oracle's ACTUAL stdout
 *   oracle.stderr.log   the oracle's ACTUAL stderr
 *   summary-oracle-generation.json  the observed invocation facts
 * Exit 0 ONLY when the oracle ran and exited 0.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

export const ALM05_ORACLE_SOURCE =
	"tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy"
export const ALM05_ORACLE_MODEL_SOURCE =
	"tools/formal-verification/verification/alm05.typed-policy-refusal.dfy"
export const ALM05_ORACLE_SHA256 =
	"fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1"

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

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
		process.stderr.write("alm05_oracle_runner: --out-dir is required\n")
		return 2
	}
	const repoRoot = process.cwd()
	const sourceAbs = join(repoRoot, ALM05_ORACLE_SOURCE)
	const sourceText = readFileSync(sourceAbs, "utf8")
	const sourceSha = sha256(sourceText)
	if (sourceSha !== ALM05_ORACLE_SHA256) {
		writeFileSync(
			join(outDir, "summary-oracle-generation.json"),
			JSON.stringify({ ran: false, cause: `oracle_source_hash_mismatch:${sourceSha}` }, null, 2),
			"utf8",
		)
		return 1
	}
	// confined build dir: the generated `-py` tree stays INSIDE the invocation root.
	// The oracle `include`s the model, so BOTH files are copied here — nothing is
	// written into the repository worktree.
	const buildDir = join(outDir, "oracle-build")
	mkdirSync(buildDir, { recursive: true })
	const copyName = "alm05.typed-policy-refusal.oracle.dfy"
	copyFileSync(sourceAbs, join(buildDir, copyName))
	copyFileSync(
		join(repoRoot, ALM05_ORACLE_MODEL_SOURCE),
		join(buildDir, "alm05.typed-policy-refusal.dfy"),
	)
	const child = spawnSync(
		process.env.VTK_DAFNY_BIN?.trim() || "dafny",
		["run", "--no-verify", "--target", "py", copyName],
		{ cwd: buildDir, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
	)
	const stdout = child.stdout ?? ""
	const stderr = child.stderr ?? ""
	writeFileSync(join(outDir, "oracle.stdout.log"), stdout, "utf8")
	writeFileSync(join(outDir, "oracle.stderr.log"), stderr, "utf8")
	// The strict exit evidence the joined correspondence run consumes: the bare
	// direct exit code and newline, nothing else (see parseAlm05OracleExitEvidence).
	writeFileSync(join(outDir, "oracle.exit"), `${child.status ?? -1}\n`, "utf8")
	const exit = child.status ?? -1
	const executed = child.status !== null
	const summary = {
		schema: "ALM05_ORACLE_GENERATION_SUMMARY",
		executed,
		backend: "--target py",
		command: `dafny run --no-verify --target py ${copyName}`,
		exit,
		oracleSource: ALM05_ORACLE_SOURCE,
		oracleSourceSha256: sourceSha,
		stdoutSha256: sha256(stdout),
		stderrSha256: sha256(stderr),
		...(child.error !== undefined ? { error: String(child.error) } : {}),
	}
	writeFileSync(
		join(outDir, "summary-oracle-generation.json"),
		JSON.stringify(summary, null, 2),
		"utf8",
	)
	return executed && exit === 0 ? 0 : 1
}

if (import.meta.main) {
	process.exit(main())
}
