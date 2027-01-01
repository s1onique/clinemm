/**
 * ACT-CLINEMM-OPD-02-C6 W2 — INDEPENDENT REPLAY CONSUMER.
 *
 * W2 requires ONE versioned C6 entrypoint/dispatcher "used by the CLI, native
 * campaign, replay and every control". This module is the REPLAY consumer: it
 * drives the SAME single dispatcher (`opd02c6.trusted-dispatch.ts`) in TWO
 * FRESH, DISJOINT child processes — each with its own process-owned invocation
 * and its own scratch — and requires the two runs to agree.
 *
 * It does NOT reimplement admission, comparison or the observed seam: it only
 * launches the one dispatcher and compares what that dispatcher actually
 * printed. A replay that disagreed would be a red result, never a silent pass.
 *
 * NON-QUALIFYING BY ITSELF: it mints no receipt. It records the identities the
 * dispatcher itself printed.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"

const sha256Hex = (s: string): string => createHash("sha256").update(s).digest("hex")
const REPO_ROOT = `${import.meta.dir}/../../..`
const DISPATCHER = `${import.meta.dir}/opd02c6.trusted-dispatch.ts`
const BUN = process.env.OPD02C6_BUN ?? "/Volumes/UserData/Users/chistyakov/.bun/bin/bun"

interface Run {
	readonly label: string
	readonly exitCode: number
	readonly raw: string
	readonly rawSha256: string
}

function runDispatcher(label: string): Run {
	const env: Record<string, string> = { ...(process.env as Record<string, string>) }
	delete env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT
	try {
		const raw = execFileSync(BUN, [DISPATCHER], {
			cwd: REPO_ROOT,
			env,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		})
		return { label, exitCode: 0, raw, rawSha256: sha256Hex(raw) }
	} catch (err) {
		const e = err as { status?: number; stdout?: string; stderr?: string }
		const raw = `${e.stdout ?? ""}${e.stderr ?? ""}`
		return {
			label,
			exitCode: typeof e.status === "number" ? e.status : -1,
			raw,
			rawSha256: sha256Hex(raw),
		}
	}
}

const failures: string[] = []
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))

line("# stage=C6-replay")
const first = runDispatcher("replay-run-1")
const second = runDispatcher("replay-run-2")

line(`replay_run1_exit=${first.exitCode} replay_run1_raw_sha256=${first.rawSha256}`)
line(`replay_run2_exit=${second.exitCode} replay_run2_raw_sha256=${second.rawSha256}`)

// Both fresh invocations must be admitted and GREEN.
if (first.exitCode !== 0) failures.push(`REPLAY_RUN1_EXIT:${first.exitCode}`)
if (second.exitCode !== 0) failures.push(`REPLAY_RUN2_EXIT:${second.exitCode}`)
if (!first.raw.includes("ALL_PASS=true")) failures.push("REPLAY_RUN1_NOT_GREEN")
if (!second.raw.includes("ALL_PASS=true")) failures.push("REPLAY_RUN2_NOT_GREEN")

// The two fresh process-owned invocations must agree byte for byte: the
// dispatcher's own output (including the compiled-oracle digests and the
// per-family counts) is deterministic across disjoint scratch.
const identical = first.rawSha256 === second.rawSha256
line(`replay_deterministic=${identical}`)
if (!identical) failures.push("REPLAY_DIVERGED")

// Each run must have consumed BOTH oracles through the one dispatcher.
for (const run of [first, second]) {
	for (const expected of [
		"admission_failures=0",
		"comparator_invocations=1",
		"observed_dispatches=1",
		"post_compare_failures=0",
	]) {
		if (!run.raw.includes(expected)) failures.push(`REPLAY_${run.label}:${expected}`)
	}
}

for (const f of failures) console.error(`FAILURE ${f}`)
line(`FAILURES=${failures.length}`)
line(`ALL_PASS=${failures.length === 0}`)
if (failures.length !== 0) process.exit(1)
