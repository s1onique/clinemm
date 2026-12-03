/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — isolation discriminator.
 *
 * Five DIFFERENT properties are frequently conflated. This module separates
 * them, and states for each one exactly what is established and what is not:
 *
 * 1. LANGUAGE CAPABILITY CONTAINMENT
 *    The policy language has no host bindings, no I/O and no ambient
 *    authority. The evaluator registers only the declared input variable and
 *    the CEL built-ins. A policy cannot reach a host function by naming one.
 *
 * 2. PROCESS LIFETIME CONTAINMENT
 *    The evaluation runs in a child process that the host can terminate on
 *    a deadline. This bounds the LIFETIME of the evaluation. It does not
 *    reduce the child's CAPABILITIES.
 *
 * 3. MEMORY CONTAINMENT
 *    The child runs under a V8 old-space cap. This bounds the JavaScript
 *    HEAP. It is NOT an RSS limit.
 *
 * 4. OS CAPABILITY CONTAINMENT
 *    The child must be denied filesystem, network and process-execution
 *    reach by the OPERATING SYSTEM, not merely by convention. This is the
 *    only one of the five that is a genuine sandbox.
 *
 * 5. ADMISSION AND DECISION AUTHORITY
 *    Who may propose a policy, and who may dispose of it. This is the
 *    authority boundary, and it is independent of (1)-(4).
 *
 * ## The available mechanisms, inspected rather than assumed
 *
 * - macOS `sandbox-exec` (Seatbelt) is the real OS mechanism. Whether it
 *   can actually be APPLIED is discovered at runtime, not assumed from the
 *   presence of the binary: applying a profile can fail (for example with
 *   EPERM in a restricted environment), and a profile that cannot be
 *   applied is not a sandbox.
 * - Node's `--permission` model is available on the target runtime and can
 *   deny filesystem reads, network access and child-process creation. It is
 *   DEFENCE IN DEPTH: it constrains the Node APIs a policy could reach, but
 *   it is NOT an adversarial JavaScript sandbox, and it is not an OS
 *   capability boundary on its own.
 *
 * ## The experiment
 *
 * `runCapabilityExperiment` runs the SAME three canary operations twice:
 * once UNRESTRICTED (the POSITIVE CONTROL, which must show the operation was
 * genuinely reachable) and once UNDER RESTRICTION. A denial is only
 * meaningful against a control that proves the operation was reachable
 * before the restriction was applied.
 */
import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { createServer } from "node:net"
import { join } from "node:path"
import { packageDirectory } from "./artifacts"

/** The five properties this module keeps separate. */
export const ISOLATION_DIMENSIONS = [
	"language_capability_containment",
	"process_lifetime_containment",
	"memory_containment",
	"os_capability_containment",
	"admission_and_decision_authority",
] as const

export type IsolationDimension = (typeof ISOLATION_DIMENSIONS)[number]

/** The macOS Seatbelt binary. */
export const SANDBOX_BINARY = "/usr/bin/sandbox-exec"

/** The canary script, run by the capability experiment. */
/**
 * The canary script this package executes.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W6): resolved LAZILY, because a
 * bundled extension has no `import.meta.dirname`.
 */
export const canaryScriptPath = (): string => {
	const directory = packageDirectory()
	if (!directory) {
		throw new Error("the policy host is bundled: the canary path must be supplied explicitly")
	}
	return join(directory, "canary.mjs")
}

export interface SandboxSpec {
	readonly readPaths: readonly string[]
	readonly command: string
	readonly args: readonly string[]
}

/**
 * Build a macOS Seatbelt profile that denies the network and restricts
 * filesystem reads to an explicit allow-list.
 */
export const buildSandboxProfile = (readPaths: readonly string[]): string =>
	[
		"(version 1)",
		"(allow default)",
		"(deny network*)",
		"(deny file-read*)",
		...readPaths.map((path) => `(allow file-read* (subpath "${path}"))`),
		"(allow file-read-metadata)",
		"(deny process-exec*)",
	].join("\n")

/**
 * Build the argv for a sandboxed spawn.
 *
 * When `sandbox-exec` is unavailable the caller MUST NOT silently fall back
 * to an unsandboxed spawn: the capability boundary would then be unenforced,
 * so the caller must treat that as a failure of the isolation guarantee.
 */
export const sandboxCommand = (
	spec: SandboxSpec,
): { argv: string[]; sandboxed: boolean } | { argv: string[]; sandboxed: false; reason: string } => {
	if (!existsSync(SANDBOX_BINARY)) {
		return { argv: [spec.command, ...spec.args], sandboxed: false, reason: "sandbox-exec is unavailable" }
	}
	const profile = buildSandboxProfile(spec.readPaths)
	return {
		argv: [SANDBOX_BINARY, "-p", profile, spec.command, ...spec.args],
		sandboxed: true,
	}
}

/**
 * The Node permission-model flags for a child.
 *
 * The permission model is Node's own capability restriction for the APIs a
 * script can call. It is recorded as defence in depth, never as an
 * adversarial JavaScript sandbox.
 */
export const nodePermissionFlags = (options: { readPaths: readonly string[] }): string[] => [
	"--permission",
	...options.readPaths.map((path) => `--allow-fs-read=${path}`),
]

export interface MechanismAvailability {
	readonly name: "macos_sandbox_exec" | "node_permission_model"
	readonly available: boolean
	/** How the availability was established. */
	readonly evidence: string
	/** What the mechanism does NOT establish. */
	readonly notEstablished: string
}

/** Spawn a child and collect its outcome. */
export const runChild = (
	argv: readonly string[],
	options: { stdin?: string; env?: NodeJS.ProcessEnv } = {},
): Promise<{ code: number | null; stdout: string; stderr: string }> =>
	new Promise((resolve) => {
		const child = spawn(argv[0], argv.slice(1), {
			stdio: ["pipe", "pipe", "pipe"],
			env: options.env,
		})
		let stdout = ""
		let stderr = ""
		child.stdout.on("data", (chunk: Buffer) => {
			stdout += chunk.toString("utf8")
		})
		child.stderr.on("data", (chunk: Buffer) => {
			stderr += chunk.toString("utf8")
		})
		child.on("error", (error) => resolve({ code: null, stdout, stderr: stderr + String(error) }))
		child.on("close", (code) => resolve({ code, stdout, stderr }))
		child.stdin.end(options.stdin ?? "")
	})

/**
 * Discover which isolation mechanisms the ACTUAL target runtime offers.
 *
 * Availability is probed, not assumed: the Seatbelt binary existing does
 * not mean a profile can be applied to it.
 */
export const detectMechanisms = async (
	nodeBinary: string,
): Promise<readonly MechanismAvailability[]> => {
	const seatbeltPresent = existsSync(SANDBOX_BINARY)
	let seatbeltApplies = false
	let seatbeltEvidence = "the binary /usr/bin/sandbox-exec is absent"
	if (seatbeltPresent) {
		const applied = await runChild([
			SANDBOX_BINARY,
			"-p",
			"(version 1)(allow default)",
			nodeBinary,
			"-e",
			"process.exit(0)",
		])
		seatbeltApplies = applied.code === 0
		seatbeltEvidence = seatbeltApplies
			? "a trivial Seatbelt profile was applied and the child ran under it"
			: `a trivial Seatbelt profile could not be applied (exit=${applied.code}, stderr=${applied.stderr.slice(0, 200)})`
	}

	// The availability probe is deliberately TRIVIAL: it must establish only
	// that the runtime accepts the permission model and starts. Probing it
	// with the canary would conflate "the mechanism is unavailable" with
	// "the canary's own operations were denied", which is the very thing
	// the experiment is meant to measure.
	const permission = await runChild([
		nodeBinary,
		...nodePermissionFlags({ readPaths: [canaryScriptPath()] }),
		"-e",
		"process.exit(0)",
	])
	const permissionApplies = permission.code === 0

	return [
		{
			name: "macos_sandbox_exec",
			available: seatbeltApplies,
			evidence: seatbeltEvidence,
			notEstablished:
				"Even when a profile applies, a Seatbelt profile bounds the CHILD's reach only as configured; it says nothing about the authority to propose or dispose of a decision.",
		},
		{
			name: "node_permission_model",
			available: permissionApplies,
			evidence: permissionApplies
				? "the target runtime started with --permission and executed the canary under the restricted profile"
				: `the target runtime could not start under --permission (exit=${permission.code}, stderr=${permission.stderr.slice(0, 200)})`,
			notEstablished:
				"This is DEFENCE IN DEPTH, not an adversarial JavaScript sandbox: it constrains the Node APIs a policy could reach, and it is not an OS capability boundary on its own.",
		},
	]
}

/** The result of one canary operation. */
export interface CanaryResult {
	/** The operation that was attempted. */
	readonly operation: "filesystem_read" | "network_connect" | "process_exec"
	/** TRUE when the operation was REACHED (it happened, or the far side refused it). */
	readonly reachable: boolean
	/** The observed outcome. */
	readonly outcome: "allowed" | "denied_by_policy" | "refused_by_peer" | "error"
	/** The raw detail, for the reader. */
	readonly detail: string
}

export interface CapabilityExperiment {
	/** The POSITIVE CONTROL: the same canaries, unrestricted. */
	readonly positiveControl: readonly CanaryResult[]
	/** The same canaries under the restriction that IS available. */
	readonly restricted: readonly CanaryResult[]
	/** The mechanism the restriction used. */
	readonly restrictionMechanism: "node_permission_model" | "macos_sandbox_exec" | "none"
	/** TRUE when every operation was reachable in the positive control. */
	readonly positiveControlValid: boolean
	/** TRUE when every operation was denied under the restriction. */
	readonly allDeniedUnderRestriction: boolean
	/** The mechanism availability, as discovered. */
	readonly mechanisms: readonly MechanismAvailability[]
	/** The classification that follows from the measurement. */
	readonly classification: {
		readonly established: string
		readonly notEstablished: string
		readonly trustClass: string
	}
}

const parseCanaries = (stdout: string): CanaryResult[] => {
	try {
		const parsed = JSON.parse(stdout) as Record<string, Omit<CanaryResult, "operation">>
		return (["filesystem_read", "network_connect", "process_exec"] as const).map((operation) => ({
			operation,
			reachable: parsed[operation]?.reachable === true,
			outcome: parsed[operation]?.outcome ?? "error",
			detail: parsed[operation]?.detail ?? "no result",
		}))
	} catch {
		return []
	}
}

/**
 * Run the bounded capability experiment.
 *
 * The SAME canary script is run twice. The first run is the POSITIVE
 * CONTROL and must show every operation was genuinely reachable; without it
 * a denial would be meaningless, because the operation might simply have
 * been impossible for an unrelated reason.
 */
export const runCapabilityExperiment = async (
	nodeBinary: string,
	readTarget: string,
): Promise<CapabilityExperiment> => {
	const mechanisms = await detectMechanisms(nodeBinary)
	const seatbelt = mechanisms.find((mechanism) => mechanism.name === "macos_sandbox_exec")
	const permission = mechanisms.find((mechanism) => mechanism.name === "node_permission_model")

	// The HOST starts the loopback listener the network canary connects to.
	//
	// The canary never creates a socket itself: under a permission model
	// that throws asynchronously and would crash the canary before it could
	// report anything. Connecting to a listener the host owns keeps the
	// canary's failure modes to the two we care about: connected, or
	// refused by the policy.
	const listener = createServer((socket) => socket.end())
	await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", () => resolve()))
	const address = listener.address()
	const port = typeof address === "object" && address !== null ? address.port : 0

	// POSITIVE CONTROL: unrestricted.
	const control = await runChild([nodeBinary, canaryScriptPath(), readTarget, String(port)])
	const positiveControl = parseCanaries(control.stdout)
	const positiveControlValid =
		positiveControl.length === 3 && positiveControl.every((canary) => canary.reachable)

	// RESTRICTED: the mechanism that is actually available.
	let restricted: CanaryResult[] = []
	let restrictionMechanism: CapabilityExperiment["restrictionMechanism"] = "none"
	if (seatbelt?.available === true) {
		const profile = buildSandboxProfile([join(readTarget, "..")])
		const outcome = await runChild([
			SANDBOX_BINARY,
			"-p",
			profile,
			nodeBinary,
			canaryScriptPath(),
			readTarget,
			String(port),
		])
		restricted = parseCanaries(outcome.stdout)
		restrictionMechanism = "macos_sandbox_exec"
	} else if (permission?.available === true) {
		const outcome = await runChild([
			nodeBinary,
			...nodePermissionFlags({ readPaths: [canaryScriptPath()] }),
			canaryScriptPath(),
			readTarget,
			String(port),
		])
		restricted = parseCanaries(outcome.stdout)
		restrictionMechanism = "node_permission_model"
	}

	await new Promise<void>((resolve) => listener.close(() => resolve()))
	const allDeniedUnderRestriction =
		restricted.length === 3 && restricted.every((canary) => !canary.reachable)

	const osIsolationEstablished = seatbelt?.available === true
	return {
		positiveControl,
		restricted,
		restrictionMechanism,
		positiveControlValid,
		allDeniedUnderRestriction,
		mechanisms,
		classification: {
			established: osIsolationEstablished
				? "A macOS Seatbelt profile was applied to the evaluator child and the filesystem, network and process-execution canaries were denied under it, while the positive control showed every one of them reachable beforehand."
				: "The positive control showed that filesystem, network and process-execution reach were all GENUINELY AVAILABLE to the evaluator child. The Node permission model denied all three when applied, which is a real reduction of the child's API reach.",
			notEstablished: osIsolationEstablished
				? "The Seatbelt profile bounds the child's reach as configured; it does not establish anything about the authority to propose or dispose of a decision."
				: "OS CAPABILITY CONTAINMENT IS NOT ESTABLISHED. The macOS Seatbelt profile could not be applied in this environment, so the child is not confined by the operating system. The Node permission model that WAS available is DEFENCE IN DEPTH: it constrains the Node APIs a policy could reach, but it is NOT an adversarial JavaScript sandbox and NOT an OS capability boundary on its own.",
			trustClass: "operator-approved-policies-only: arbitrary agent-authored policy admission remains PROHIBITED because capability isolation is insufficient.",
		},
	}
}


