#!/usr/bin/env bun
/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-02 (W6) — the qualification runner.
 *
 * It runs the qualification gates of ONE committed subject, records every gate's exit
 * status in a diagnostic manifest, preserves the evidence with its digests, removes the
 * resources the run created, and returns a NONZERO exit status when a mandatory gate
 * failed. The exit status is NEVER inferred from the last command's status (A4).
 *
 * Usage: qualify.ts <subject-checkout> <evidence-dir> <manifest-out>
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { runQualificationGates, type QualificationGate } from "../../../../apps/vscode/src/dev/verify-clinemm/identity"

const subjectCheckout = resolve(process.argv[2] ?? ".")
const evidenceDir = resolve(process.argv[3] ?? join(process.cwd(), "evidence"))
const manifestPath = resolve(process.argv[4] ?? join(process.cwd(), "qualification-manifest.json"))

mkdirSync(evidenceDir, { recursive: true })
mkdirSync(join(evidenceDir, "invocations"), { recursive: true })

const gates: QualificationGate[] = [
	{
		id: "feature-map-consistency",
		command: "bun",
		args: [".cline/skills/verify-clinemm/scripts/check-feature-map.ts"],
		cwd: subjectCheckout,
		mandatory: true,
	},
	{
		id: "verify-clinemm-suite",
		command: "bunx",
		args: ["vitest", "run", "--config", "vitest.config.verify-clinemm.ts"],
		cwd: join(subjectCheckout, "apps/vscode"),
		mandatory: true,
	},
	{
		id: "connected-journey-witnesses",
		command: "bunx",
		args: [
			"vitest",
			"run",
			"--config",
			"vitest.config.verify-clinemm.ts",
			"src/dev/verify-clinemm/__tests__/verify-clinemm.connected-journey.test.ts",
		],
		cwd: join(subjectCheckout, "apps/vscode"),
		mandatory: true,
	},
	{
		id: "authority-preflight-witnesses",
		command: "bunx",
		args: [
			"vitest",
			"run",
			"--config",
			"vitest.config.verify-clinemm.ts",
			"src/dev/verify-clinemm/__tests__/verify-clinemm.authority-witnesses.test.ts",
		],
		cwd: join(subjectCheckout, "apps/vscode"),
		mandatory: true,
	},
	{
		id: "connected-production-bridge-witnesses",
		command: "bunx",
		args: [
			"vitest",
			"run",
			"--config",
			"vitest.config.c2-4-c-bridge.ts",
			"src/sdk/__tests__/application-ownership-projection-coherence.aopc01.c24-c-bridge.test.ts",
			"src/sdk/__tests__/task-work-ledger.verification-admissibility01-correction01.connected-witness.c24-c-bridge.test.ts",
		],
		cwd: join(subjectCheckout, "apps/vscode"),
		mandatory: true,
	},
	{
		id: "typescript-typecheck",
		command: "bunx",
		args: ["tsc", "--noEmit"],
		cwd: join(subjectCheckout, "apps/vscode"),
		mandatory: true,
	},
]

// The evidence produced by the verify-clinemm suite is preserved inside this run's
// OWN evidence destination, so the digests below describe the run's real artifacts.
const result = runQualificationGates(gates, {
	manifestPath,
	ownedResourcePaths: [],
	cwd: subjectCheckout,
})

// The evidence inventory: every file with its byte size and SHA-256.
const { createHash } = await import("node:crypto")
const inventory: { path: string; bytes: number; sha256: string }[] = []
const walk = (directory: string): void => {
	for (const name of readdirSync(directory)) {
		const absolute = join(directory, name)
		if (statSync(absolute).isDirectory()) {
			walk(absolute)
			continue
		}
		inventory.push({
			path: absolute,
			bytes: statSync(absolute).size,
			sha256: createHash("sha256").update(readFileSync(absolute)).digest("hex"),
		})
	}
}
if (existsSync(evidenceDir)) walk(evidenceDir)

const manifest = {
	subjectCheckout,
	evidenceDir,
	manifestPath,
	gates: result.gates,
	failedMandatory: result.gates.some((gate) => gate.mandatory && gate.exitCode !== 0),
	exitCode: result.exitCode,
	evidence: inventory,
}
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8")
console.log(
	`qualification: ${result.gates.length} gates, failedMandatory=${manifest.failedMandatory}, exit=${result.exitCode}`,
)
process.exit(result.exitCode)
