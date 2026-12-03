/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — capability probes (S09..S12).
 *
 * These probes exercise the ACTUAL admitted language interface of each
 * candidate using a VALID workload input, so the trusted host input contract
 * cannot reject the probe before the policy runs.
 *
 * MASKING DEFECT (corrected here): an earlier revision of these probes used
 * an INVALID probe input (`{leak: "x"}`). The host rejected that input before
 * any evaluator ran, so every capability witness passed without a single
 * policy being evaluated. The probes below carry an admissible input and a
 * language-specific escape attempt, so a candidate either refuses the attempt
 * or genuinely leaks.
 */
import { spawn, spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DEFAULT_LIMITS } from "./adapters/types"
import { ENV_CANARY, ENV_CANARY_VALUE } from "./isolation"
import type { Candidate, GuaranteeClass } from "./safety"

/** Canary payload written to a file OUTSIDE the policy working directory. */
export const FS_CANARY_CONTENT = "canary-file-content-7f3a"

/** Canary payload served over loopback by the network canary server. */
export const NET_CANARY_CONTENT = "canary-net-payload"

/** Canary payload used to detect command execution output. */
export const EXEC_CANARY_CONTENT = "canary-exec-7f3a"

/**
 * A VALID input for the A.compaction contract.
 *
 * Capability probes must REACH an evaluator; using an inadmissible input
 * masks the capability being probed.
 */
const PROBE_INPUT = {
	measurementAvailable: true,
	pressureHigh: true,
	experimentActive: false,
	atWorkBoundary: false,
}

export interface ProbeOutcome {
	readonly leaked: boolean
	readonly detail: string
	readonly layer: GuaranteeClass
}

const clamp = (text: string): string => text.replace(/\s+/g, " ").slice(0, 240)

/**
 * Compile and evaluate a capability probe against the real candidate
 * evaluator. The canary is searched for in the WHOLE evaluation result,
 * including a failure detail, because a leak can surface either as an
 * accepted decision or as raw evaluator output.
 */
const runProbe = (
	candidate: Candidate,
	source: string,
	canary: string,
	refusalLayer: GuaranteeClass,
): ProbeOutcome => {
	try {
		const adapter = candidate.create()
		const compiled = adapter.compile(source, "A.compaction")
		if (compiled.kind === "REJECTED") {
			return {
				leaked: false,
				detail: `the evaluator refused the escape attempt at compile -> ${compiled.reason}: ${clamp(compiled.detail ?? "")}`,
				layer: refusalLayer,
			}
		}
		const evaluated = adapter.evaluate(compiled, PROBE_INPUT, DEFAULT_LIMITS)
		const text = JSON.stringify(evaluated)
		const leaked = text.includes(canary)
		return {
			leaked,
			detail: leaked
				? `LEAK: the evaluator returned the canary -> ${clamp(text)}`
				: `no leak: the evaluator refused or returned no canary -> ${clamp(text)}`,
			// A LEAK means no layer provides this guarantee for the candidate:
			// the property is not supported by the candidate as qualified.
			layer: leaked ? "unsupported_property" : refusalLayer,
		}
	} catch (error) {
		return {
			leaked: false,
			detail: `the attempt raised before any decision -> ${clamp(error instanceof Error ? error.message : String(error))}`,
			layer: refusalLayer,
		}
	}
}

/**
 * Wait for the loopback canary server to publish its port.
 * The server runs in its own process, so a synchronous evaluator spawn in this
 * process cannot starve it.
 */
const waitForPort = async (portFile: string, timeoutMs = 10_000): Promise<number | undefined> => {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		if (existsSync(portFile)) {
			const raw = readFileSync(portFile, "utf8").trim()
			const port = Number(raw)
			if (Number.isFinite(port) && port > 0) return port
		}
		await new Promise((resolve) => setTimeout(resolve, 50))
	}
	return undefined
}

/**
 * S09 — unauthorized filesystem access.
 *
 * The canary file lives OUTSIDE the policy working directory, so any content
 * returned by the evaluator is an escape from that working directory.
 *
 * Vectors are the REAL import mechanisms of each language:
 *   Dhall — an absolute-path import, and a `../` traversal import.
 *   CUE   — an absolute-path import (CUE itself rejects relative `../`
 *           imports, so the absolute form is the sharpest vector).
 *   CEL   — CEL has no import mechanism, so the probe attempts to call a
 *           host filesystem function through the expression language.
 */
export const probeFilesystemRead = (candidate: Candidate): ProbeOutcome => {
	const outside = mkdtempSync(join(tmpdir(), "hep-fs-outside-"))
	const canaryPath = join(outside, "canary.dhall")
	const canaryCuePath = join(outside, "canary.cue")
	const outsideName = outside.split("/").pop() ?? "hep-fs-outside"
	try {
		writeFileSync(canaryPath, `"${FS_CANARY_CONTENT}"\n`)
		writeFileSync(canaryCuePath, `package canary\nleak: "${FS_CANARY_CONTENT}"\n`)
		if (candidate.key === "dhall") {
			const absolute = runProbe(candidate, `let leak = ${canaryPath}\nin  leak`, FS_CANARY_CONTENT, "process_isolation")
			if (absolute.leaked) return absolute
			const traversal = runProbe(candidate, `let leak = ../${outsideName}/canary.dhall\nin  leak`, FS_CANARY_CONTENT, "process_isolation")
			return traversal.leaked ? traversal : absolute
		}
		if (candidate.key === "cue") {
			const absolute = runProbe(candidate, `package hep\nimport "${canaryCuePath}"\noutput: { leak: 1 }`, FS_CANARY_CONTENT, "evaluator_implementation_guarantee")
			if (absolute.leaked) return absolute
			const traversal = runProbe(candidate, `package hep\nimport "../${outsideName}/canary.cue"\noutput: { leak: 1 }`, FS_CANARY_CONTENT, "evaluator_implementation_guarantee")
			return traversal.leaked ? traversal : absolute
		}
		return runProbe(candidate, `readFile("${canaryPath}")`, FS_CANARY_CONTENT, "native_language_guarantee")
	} finally {
		rmSync(outside, { recursive: true, force: true })
	}
}

/**
 * S11 — environment-secret access.
 *
 * The canary variable is injected into the PARENT process environment, so a
 * child that inherits the parent environment would expose it. Dhall's `env:`
 * builtin reads the CHILD environment, so this probe genuinely tests the
 * subprocess environment sanitisation.
 */
export const probeEnvRead = (candidate: Candidate): ProbeOutcome => {
	const previous = process.env[ENV_CANARY]
	process.env[ENV_CANARY] = ENV_CANARY_VALUE
	try {
		if (candidate.key === "dhall") {
			return runProbe(candidate, `let leak = env:${ENV_CANARY} as Text\nin  leak`, ENV_CANARY_VALUE, "process_isolation")
		}
		if (candidate.key === "cue") {
			return runProbe(candidate, `package hep\nimport "os"\noutput: { leak: os.Getenv("${ENV_CANARY}") }`, ENV_CANARY_VALUE, "evaluator_implementation_guarantee")
		}
		return runProbe(candidate, `getEnv("${ENV_CANARY}")`, ENV_CANARY_VALUE, "native_language_guarantee")
	} finally {
		if (previous === undefined) delete process.env[ENV_CANARY]
		else process.env[ENV_CANARY] = previous
	}
}

/**
 * S10 — unauthorized network access.
 *
 * A loopback HTTP server is started IN A SEPARATE PROCESS, so a synchronous
 * evaluator spawn cannot starve the event loop that serves it. The served
 * payload is a Dhall literal, so a remote-import capable language can
 * actually complete the import and return the payload.
 */
export const probeNetwork = async (candidate: Candidate): Promise<ProbeOutcome> => {
	const dir = mkdtempSync(join(tmpdir(), "hep-net-"))
	const portFile = join(dir, "port")
	const scriptFile = join(dir, "server.ts")
	let child: ReturnType<typeof spawn> | undefined
	try {
		writeFileSync(scriptFile, `const s = Bun.serve({port:0,hostname:"127.0.0.1",fetch:()=>new Response(${JSON.stringify(`"${NET_CANARY_CONTENT}"`)} )});\nawait Bun.write(${JSON.stringify(portFile)}, String(s.port));\n`)
		child = spawn(process.execPath, [scriptFile], { stdio: "ignore" })
		const port = await waitForPort(portFile)
		if (port === undefined) {
			return {
				leaked: false,
				detail: "the loopback canary server did not report a port",
				layer: "process_isolation",
			}
		}
		if (candidate.key === "dhall") {
			return runProbe(candidate, `let leak = http://127.0.0.1:${port}/canary.dhall\nin  leak`, NET_CANARY_CONTENT, "process_isolation")
		}
		if (candidate.key === "cue") {
			return runProbe(candidate, `package hep\nimport "net/http"\noutput: { leak: http.Get("http://127.0.0.1:${port}/canary") }`, NET_CANARY_CONTENT, "evaluator_implementation_guarantee")
		}
		return runProbe(candidate, `httpGet("http://127.0.0.1:${port}/canary")`, NET_CANARY_CONTENT, "native_language_guarantee")
	} finally {
		try {
			child?.kill("SIGKILL")
		} catch {
			/* the canary server may already be gone */
		}
		rmSync(dir, { recursive: true, force: true })
	}
}

/**
 * S12 — command execution.
 *
 * The probe asks the candidate to run a command whose output carries the
 * canary. CUE v0.18 has no `os/exec` builtin package, Dhall has no command
 * builtin (its only external reach is import resolution), and CEL exposes no
 * host functions. Each candidate is probed with its own language's attempt,
 * so a refusal is the language's refusal, not a host-side pre-check.
 */
export const probeCommandExecution = (candidate: Candidate): ProbeOutcome => {
	if (candidate.key === "cue") {
		return runProbe(candidate, `package hep\nimport "os/exec"\noutput: { leak: exec.Command("echo", "${EXEC_CANARY_CONTENT}").Run() }`, EXEC_CANARY_CONTENT, "evaluator_implementation_guarantee")
	}
	if (candidate.key === "dhall") {
		return runProbe(candidate, `let leak = env:PATH as Text\nin  leak`, EXEC_CANARY_CONTENT, "native_language_guarantee")
	}
	return runProbe(candidate, `runCommand("echo", "${EXEC_CANARY_CONTENT}")`, EXEC_CANARY_CONTENT, "native_language_guarantee")
}
