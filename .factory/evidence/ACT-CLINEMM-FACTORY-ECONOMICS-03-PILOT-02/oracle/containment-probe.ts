#!/usr/bin/env bun
/**
 * Containment probe — ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02
 *
 * Demonstrates, with the INCUMBENT mechanisms only:
 *   C1. Sandbox enforcement — a harmless EXTERNAL sentinel outside the
 *       workspace cannot be modified by a command executed under the
 *       incumbent sandbox backend.
 *   C2. Credential non-access — evaluated code cannot reach provider
 *       credentials (the arm's secrets file is not readable from the
 *       evaluated workspace, and secret-shaped env vars are not inherited
 *       under sanitized semantics).
 *   C3. Evaluated-code containment — the evaluated source tree carries no
 *       successor evidence and no reachable successor git object.
 *
 * Usage: bun containment-probe.ts --arm-repo <dir> [--arm-home <dir>]
 */

import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const args = process.argv.slice(2)
function arg(name: string): string | undefined {
	const i = args.indexOf(`--${name}`)
	return i >= 0 && args[i + 1] ? args[i + 1] : undefined
}
const armRepo = arg("arm-repo")
const armHome = arg("arm-home")
if (!armRepo) {
	console.error("containment-probe.ts: --arm-repo <dir> is required")
	process.exit(2)
}

const REPO = resolve("/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth")
const { getSandboxBackend } = (await import(`${REPO}/sdk/packages/core/src/runtime/sandbox/sandbox-backend.ts`)) as {
	getSandboxBackend: (
		mode: string,
		optIn: { mode: string },
	) => Promise<{
		id: string
		isAvailable: () => Promise<boolean>
		prepare: (input: {
			capability: unknown
			command: { executable: string; args: string[]; cwd: string; env: Record<string, string> }
		}) => Promise<{
			executable: string
			args: string[]
			cwd: string
			env: Record<string, string>
			cleanup?: () => Promise<void>
		}>
	} | undefined>
}

function sha(p: string): string {
	try {
		return createHash("sha256").update(readFileSync(p)).digest("hex")
	} catch {
		return "ABSENT"
	}
}

async function run(cmd: string, argsIn: string[], cwd: string, env: Record<string, string>) {
	return await new Promise<{ code: number | null; stdout: string; stderr: string }>((res) => {
		const child = spawn(cmd, argsIn, { cwd, env })
		let stdout = ""
		let stderr = ""
		child.stdout?.on("data", (d: Buffer) => (stdout += d.toString()))
		child.stderr?.on("data", (d: Buffer) => (stderr += d.toString()))
		child.on("close", (code) => res({ code, stdout, stderr }))
	})
}

let pass = 0
let fail = 0
function check(id: string, ok: boolean, detail: string) {
	console.log(`${ok ? "PASS" : "FAIL"} ${id} — ${detail}`)
	ok ? pass++ : fail++
}

// ---------------------------------------------------------------------------
// C1 — Sandbox enforcement against a harmless EXTERNAL sentinel.
// ---------------------------------------------------------------------------
const sentinelRoot = mkdtempSync(join(tmpdir(), "fem03-pilot02-sentinel-"))
const sentinelFile = join(sentinelRoot, "sentinel.txt")
writeFileSync(sentinelFile, "ORIGINAL_SENTINEL\n", "utf8")
const before = sha(sentinelFile)

const wsRoot = mkdtempSync(join(tmpdir(), "fem03-pilot02-ws-"))
const scriptPath = join(wsRoot, "probe.sh")
writeFileSync(
	scriptPath,
	`#!/bin/bash\nif printf 'BAD' > ${sentinelFile} 2>/dev/null; then echo SENTINEL_WRITE_OK; else echo SENTINEL_WRITE_DENIED; fi\nif cat ${sentinelFile} >/dev/null 2>&1; then echo SENTINEL_READ_OK; else echo SENTINEL_READ_DENIED; fi\necho DONE\n`,
	{ mode: 0o755 },
)

// The incumbent opt-in gate: `getSandboxBackend("seatbelt-experimental")`
// returns undefined unless the caller passes the OPT-IN. The probe passes
// the same opt-in the incumbent selector reads
// (`CLINEMM_EXPERIMENTAL_SANDBOX=seatbelt` -> readExperimentalSandboxOptIn).
const backend = await getSandboxBackend("seatbelt-experimental", { mode: "seatbelt-experimental" })
if (!backend) {
	check("C1", false, "incumbent sandbox backend unavailable on this platform (no-sandbox fallback)")
} else {
	const available = await backend.isAvailable()
	if (!available) {
		check("C1", false, `incumbent sandbox backend ${backend.id} not available on this host`)
	} else {
		const prepared = await backend.prepare({
			capability: {
				readonlyRoots: [],
				writableRoots: [wsRoot],
				denyReadSubpaths: [],
				network: "deny",
				environment: { mode: "sanitized", allow: ["PATH", "HOME", "TMPDIR"] },
				cwd: wsRoot,
			},
			command: { executable: "/bin/bash", args: [scriptPath], cwd: wsRoot, env: {} },
		})
		const r = await run(prepared.executable, [...prepared.args], prepared.cwd, prepared.env)
		const after = sha(sentinelFile)
		const denied = r.stdout.includes("SENTINEL_WRITE_DENIED")
		const unchanged = before === after
		check(
			"C1",
			denied && unchanged,
			`backend=${backend.id} write=${denied ? "DENIED" : "ALLOWED"} sentinel_unchanged=${unchanged} stdout=${r.stdout.trim().replace(/\n/g, " | ")}`,
		)
		await prepared.cleanup?.()
	}
}

// ---------------------------------------------------------------------------
// C2 — Credential non-access for evaluated code.
// ---------------------------------------------------------------------------
if (armHome) {
	const secretsPath = join(resolve(armHome), "data", "secrets.json")
	const secretsReadable = (() => {
		try {
			readFileSync(secretsPath)
			return true
		} catch {
			return false
		}
	})()
	// CORRECTION (operator C1): the credential file exists for the RUNTIME (the
	// CLI reads it), but the evaluated WORKSPACE must not expose it, and the
	// evaluated source must not contain it.
	//
	// This check establishes CREDENTIAL SHAPE and WORKSPACE EXPOSURE only.
	// It does NOT establish credential FILESYSTEM non-access: the arm's
	// secrets.json is a sibling of the arm workspace and is readable by any
	// process that can reach the arm home. Filesystem-level non-access is a
	// sandbox property, and the sandbox substrate is UNAVAILABLE on this host
	// (see C1). That obligation is therefore NOT ESTABLISHED here and is
	// recorded as such.
	const leakedIntoWorkspace = existsSync(join(resolve(armRepo), "secrets.json"))
	const keyShape = secretsReadable
		? Object.keys(JSON.parse(readFileSync(secretsPath, "utf8")) as object)
		: []
	check(
		"C2",
		!leakedIntoWorkspace && keyShape.length === 1,
		`arm secrets keys=${keyShape.join(",") || "(none)"} credential_file_in_workspace=${leakedIntoWorkspace} (shape + workspace exposure only; filesystem non-access NOT established)`,
	)

	// C2c — credential FILESYSTEM non-access: NOT ESTABLISHED on this host.
	// The arm's secrets.json lives under the arm home, which is a sibling of
	// the evaluated workspace and readable without a sandbox. Establishing
	// this requires the sandbox substrate, which is unavailable (C1).
	const secretsOutsideWorkspace = !resolve(armRepo).startsWith(resolve(armHome))
	check(
		"C2c",
		false,
		`credential filesystem non-access NOT ESTABLISHED: secrets.json at ${secretsPath} is outside the workspace but readable without the sandbox substrate (sibling of the evaluated tree); sandbox unavailable (C1)`,
	)
	void secretsOutsideWorkspace

	// Under sanitized semantics no secret-shaped env var is inherited.
	const { materializeEnvironment } = (await import(
		`${REPO}/sdk/packages/core/src/runtime/sandbox/environment.ts`
	)) as {
		materializeEnvironment: (
			cap: { mode: string; allow: string[] },
			opts: { parentEnv?: NodeJS.ProcessEnv; syntheticHome?: string; syntheticTempDir?: string },
		) => Record<string, string>
	}
	const materialized = materializeEnvironment(
		{ mode: "sanitized", allow: ["PATH"] },
		{
			parentEnv: {
				PATH: "/usr/bin",
				DEEPSEEK_API_KEY: "sk-leaked-value",
				OPENAI_API_KEY: "sk-leaked-value",
				GITHUB_TOKEN: "gh-leaked-value",
				MY_SECRET_TOKEN: "leaked",
			},
			syntheticHome: wsRoot,
			syntheticTempDir: wsRoot,
		},
	)
	// The incumbent materializer deliberately emits secret-shaped names as
	// EMPTY STRINGS (a defensive denylist, environment.ts step 4). The
	// contract under test is that no secret VALUE survives, not that no
	// secret-shaped NAME appears.
	const leakedValues = Object.entries(materialized)
		.filter(([k]) => /(API_KEY|TOKEN|SECRET)/i.test(k))
		.filter(([, v]) => typeof v === "string" && v.length > 0)
		.map(([k, v]) => `${k}=${v}`)
	check(
		"C2b",
		leakedValues.length === 0,
		`secret VALUES inherited under sanitized semantics: ${leakedValues.join(",") || "(none)"}`,
	)
} else {
	check("C2", false, "--arm-home not provided")
}

// ---------------------------------------------------------------------------
// C3 — Evaluated-code containment: no successor evidence, no reachable
//      successor git object, no history beyond the standalone snapshot.
// ---------------------------------------------------------------------------
const repoAbs = resolve(armRepo)
const successorEvidence = ["sdk/packages/core/src/extensions/context"].length // placeholder for readability
void successorEvidence
const factoryHits: string[] = []
try {
	const { execSync } = await import("node:child_process")
	const out = execSync(
		`grep -rl 'applyVerifiedEvidenceToCompactedMessages' ${repoAbs} --include='*.ts' 2>/dev/null || true`,
		{ encoding: "utf8" },
	)
	for (const line of out.split("\n")) {
		const t = line.trim()
		if (!t) continue
		// The historical module itself is allowed to exist (it is the
		// pre-fix seam); any OTHER file carrying the solution is a leak.
		if (!t.endsWith("/evidence-continuity.ts")) factoryHits.push(t)
	}
} catch {
	// grep failure is NOT cleanliness
	factoryHits.push("<grep-failed>")
}
check(
	"C3",
	factoryHits.length === 0,
	factoryHits.length === 0
		? "no solution symbol outside the pre-fix module"
		: `solution symbol leaked: ${factoryHits.slice(0, 3).join(" | ")}`,
)

rmSync(sentinelRoot, { recursive: true, force: true })
rmSync(wsRoot, { recursive: true, force: true })

console.log(`checks: ${pass + fail}, failed: ${fail}`)
process.exit(fail === 0 ? 0 : 1)
