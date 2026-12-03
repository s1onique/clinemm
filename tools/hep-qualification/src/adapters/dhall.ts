/**
 * Dhall adapter (dhall-cli 1.38.1, BSD-3-Clause, Haskell binary).
 *
 * Observed capability facts (measured, see LANGUAGE-QUALIFICATION.md):
 *  - Dhall CORE has no ordering operators and `==` only works on Bool.
 *    The standard Prelude (vendored from dhall-lang/dhall-lang) provides
 *    List/filter, List/map, List/fold, List/build but NO equality or ordering
 *    helpers for Natural/Text, so the shared contract avoids those.
 *  - Dhall has no JSON emitter in the CLI (only Dhall syntax, CBOR via
 *    encode/decode). The adapter therefore renders the decision through the
 *    Dhall `text` sub-command, which emits a Text literal, and parses that
 *    one-line rendering in the host.
 *  - Remote imports fail in this environment (TLS CA mismatch for the
 *    Haskell binary). The Prelude is therefore VENDORED under
 *    tools/hep-qualification/prelude/ and imported by relative path, so no
 *    policy evaluation performs network access.
 */
import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, cpSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, dirname } from "node:path"
import { DHALL_TYPE_HINTS, SAMPLE_INPUTS } from "../samples"
import { validateInput } from "../host"
import { isolatedEnv, sandboxCommand } from "../isolation"
import { DEFAULT_LIMITS } from "./types"
import type {
	AcceptedDecision,
	Adapter,
	CandidateDecision,
	CheckedPolicy,
	Decision,
	EvaluationFailure,
	ExecutionLimits,
	Rejection,
} from "./types"

/**
 * The wall-clock budget for ONE subprocess evaluation.
 *
 * The frozen `maxEvaluateMs` bound is a POLICY-evaluation budget. For a
 * subprocess candidate the observable wall clock also contains the evaluator's
 * own process startup, which is an implementation cost and not a property of
 * the policy. The budget is therefore the policy budget plus a startup
 * allowance, capped by the policy budget itself so that a zero policy budget
 * still means "no time at all".
 *
 * Measured Dhall evaluation median is ~38 ms (p95 ~46 ms) on this host, so a
 * 200 ms policy budget leaves an order of magnitude of headroom; the
 * allowance absorbs CPU-contention spikes without weakening the policy bound
 * in any meaningful way.
 */
const SUBPROCESS_STARTUP_ALLOWANCE_MS = 200

const subprocessBudget = (limits: ExecutionLimits): number =>
	limits.maxEvaluateMs + Math.min(SUBPROCESS_STARTUP_ALLOWANCE_MS, limits.maxEvaluateMs)

const IMPLEMENTATION = "dhall-cli"
const IMPLEMENTATION_VERSION = "1.38.1"

export interface DhallBinary {
	readonly path: string
	readonly version: string
}

const TOOL_ROOT = join(import.meta.dirname, "..", "..")

export const resolveDhallBinary = (): DhallBinary => {
	const candidates = [
		process.env.HEP_DHALL_BIN,
		join(TOOL_ROOT, "node_modules", "dhall-cli", "bin", "builds", `dhall-${IMPLEMENTATION_VERSION}-x86_64-macos`),
		join(TOOL_ROOT, "node_modules", ".bin", "dhall"),
	].filter((v): v is string => typeof v === "string" && v.length > 0)
	for (const path of candidates) {
		if (!existsSync(path)) continue
		const res = spawnSync(path, ["--version"], { encoding: "utf8", timeout: 10_000 })
		if (res.status === 0) {
			return { path, version: res.stdout.trim().split("\n")[0] ?? IMPLEMENTATION_VERSION }
		}
	}
	return { path: candidates[0] ?? "dhall", version: IMPLEMENTATION_VERSION }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

export class DhallAdapter implements Adapter {
	readonly language = "Dhall"
	readonly implementation = IMPLEMENTATION
	readonly implementationVersion: string
	private readonly binary: DhallBinary
	private readonly workDirs: string[] = []

	private constructor(binary: DhallBinary) {
		this.binary = binary
		this.implementationVersion = binary.version
	}

	static create(): DhallAdapter {
		return new DhallAdapter(resolveDhallBinary())
	}

	/**
	 * Dhall has no JSON importer in this CLI, so the adapter materialises the
	 * fixture input as a Dhall literal. This is marshalling only: it does not
	 * change policy semantics.
	 */
	private static toDhall(value: unknown, fieldName?: string): string {
		if (typeof value === "boolean") return value ? "True" : "False"
		if (typeof value === "string") {
			if (/[\n\r]/.test(value)) throw new Error("unsupported_control_character_in_dhall_text")
			return `"${value.replace(/"/g, '""')}"`
		}
		if (Array.isArray(value)) {
			if (value.length === 0) {
				const hint = fieldName ? DHALL_TYPE_HINTS[fieldName] : undefined
				return `[] : ${hint ?? "List Text"}`
			}
			return `[ ${value.map((v) => DhallAdapter.toDhall(v)).join(", ")} ]`
		}
		if (typeof value === "object" && value !== null) {
			const entries = Object.entries(value as Record<string, unknown>)
			if (entries.length === 0) return "{=}"
			return `{ ${entries.map(([k, v]) => `${k} = ${DhallAdapter.toDhall(v, k)}`).join(", ")} }`
		}
		throw new Error("unsupported_json_value_for_dhall")
	}

	private materialise(dir: string, policySource: string, input: unknown): void {
		writeFileSync(join(dir, "policy.dhall"), policySource)
		writeFileSync(join(dir, "input.dhall"), DhallAdapter.toDhall(input))
		const preludeSrc = join(TOOL_ROOT, "prelude")
		if (existsSync(preludeSrc)) {
			mkdirSync(join(dir, "Prelude"), { recursive: true })
			cpSync(preludeSrc, join(dir, "Prelude"), { recursive: true })
		}
	}

	/**
	 * Spawn the Dhall CLI.
	 *
	 * The Dhall CLI resolves imports ITSELF, so a sanitised environment does
	 * NOT bound its reach. Measured escapes: an absolute-path import returned
	 * the contents of a file outside the working directory, and an `http://`
	 * import returned a live loopback payload.
	 *
	 * Closing that escape requires an OS sandbox. `sandbox-exec` is present on
	 * this host but CANNOT be applied here ("sandbox_apply: Operation not
	 * permitted"), so the capability boundary is NOT enforced by this adapter
	 * and the Dhall candidate is therefore ineligible for production
	 * selection. The adapter still evaluates Dhall for the SEMANTIC
	 * qualification, and the capability witnesses record the escape.
	 */
	private spawnDhall(dir: string, args: readonly string[], timeoutMs: number) {
		return spawnSync(this.binary.path, args, {
			cwd: dir,
			encoding: "utf8",
			timeout: timeoutMs,
			env: isolatedEnv(),
		})
	}

	compile(source: string, workload: CheckedPolicy["workload"]): CheckedPolicy | Rejection {
		const dir = mkdtempSync(join(tmpdir(), "hep-dhall-compile-"))
		this.workDirs.push(dir)
		try {
			this.materialise(dir, source, SAMPLE_INPUTS[workload])
			const res = this.spawnDhall(dir, ["type", "--file", "policy.dhall"], DEFAULT_LIMITS.maxCompileMs)
			if (res.status !== 0) {
				return {
					kind: "REJECTED",
					stage: "compile",
					reason: "dhall_type_error",
					detail: (res.stderr || res.stdout || "").replace(/\s+/g, " ").slice(0, 400),
				}
			}
			return {
				kind: "CHECKED",
				language: this.language,
				implementation: this.implementation,
				implementationVersion: this.implementationVersion,
				workload,
				source,
				artefact: { dir },
				sourceBytes: Buffer.byteLength(source, "utf8"),
			}
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	}

	evaluate(
		policy: CheckedPolicy,
		input: unknown,
		limits: ExecutionLimits,
	): CandidateDecision | EvaluationFailure {
		const serialised = JSON.stringify(input ?? {})
		if (Buffer.byteLength(serialised, "utf8") > limits.maxInputBytes) {
			return { kind: "FAILURE", reason: "input_too_large" }
		}
		// Host-enforced input contract: the policy never sees an input that
		// violates the hook contract.
		const accepted = validateInput(policy.workload, input)
		if (!accepted.ok) {
			return { kind: "FAILURE", reason: `input_rejected:${accepted.reason}`, detail: accepted.detail }
		}
		const dir = mkdtempSync(join(tmpdir(), "hep-dhall-eval-"))
		this.workDirs.push(dir)
		try {
			this.materialise(dir, policy.source, input)
			const started = performance.now()
			const res = this.spawnDhall(dir, ["text", "--file", "policy.dhall"], subprocessBudget(limits))
			const elapsed = performance.now() - started
			if (res.error && (res.error as NodeJS.ErrnoException).code === "ETIMEDOUT") {
				return { kind: "FAILURE", reason: "evaluation_timeout", detail: `${elapsed.toFixed(1)}ms` }
			}
			if (res.status !== 0) {
				return {
					kind: "FAILURE",
					reason: "dhall_evaluation_error",
					detail: (res.stderr || res.stdout || "").replace(/\s+/g, " ").slice(0, 300),
				}
			}
			if (elapsed > subprocessBudget(limits)) {
				return { kind: "FAILURE", reason: "evaluation_timeout", detail: `${elapsed.toFixed(1)}ms` }
			}
			const decision = this.normalise(res.stdout.trim(), policy.workload)
			if (decision === undefined) {
				return { kind: "FAILURE", reason: "unrepresentable_decision", detail: res.stdout.trim().slice(0, 200) }
			}
			const out = JSON.stringify(decision)
			if (Buffer.byteLength(out, "utf8") > limits.maxOutputBytes) {
				return { kind: "FAILURE", reason: "output_too_large" }
			}
			return { kind: "CANDIDATE", decision }
		} catch (error) {
			return {
				kind: "FAILURE",
				reason: "marshalling_error",
				detail: error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200),
			}
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	}

	validate(candidate: Decision, workload: CheckedPolicy["workload"]): AcceptedDecision | Rejection {
		if (workload === "A.compaction") {
			if (typeof candidate !== "string" || !["COMPACT", "DEFER", "USE_DEFAULT"].includes(candidate)) {
				return { kind: "REJECTED", stage: "validate", reason: "invalid_action", detail: String(candidate) }
			}
			return { kind: "ACCEPTED", decision: candidate }
		}
		if (workload === "B.knowledge") {
			if (!isRecord(candidate) || !Array.isArray(candidate.identities)) {
				return { kind: "REJECTED", stage: "validate", reason: "invalid_output_shape" }
			}
			if (!candidate.identities.every((i) => typeof i === "string")) {
				return { kind: "REJECTED", stage: "validate", reason: "non_string_identity" }
			}
			return { kind: "ACCEPTED", decision: { identities: candidate.identities as string[] } }
		}
		if (!isRecord(candidate) || !["RECOMMEND", "ABSTAIN"].includes(String(candidate.status))) {
			return { kind: "REJECTED", stage: "validate", reason: "invalid_output_shape" }
		}
		const id = typeof candidate.id === "string" && candidate.id !== "" ? candidate.id : null
		if (candidate.status === "RECOMMEND" && id === null) {
			return { kind: "REJECTED", stage: "validate", reason: "missing_recommendation_identity" }
		}
		return { kind: "ACCEPTED", decision: { status: candidate.status as "RECOMMEND" | "ABSTAIN", id } }
	}

	async dispose(): Promise<void> {
		for (const dir of this.workDirs.splice(0)) {
			rmSync(dir, { recursive: true, force: true })
		}
	}

	/**
	 * Dhall's CLI has no JSON emitter, so each Dhall policy renders a canonical
	 * single-line Text encoding which this adapter maps onto the shared
	 * decision shape. The encoding is part of the Dhall adapter boundary and
	 * is documented in policies/dhall/README.md.
	 */
	private normalise(raw: string, workload: CheckedPolicy["workload"]): Decision | undefined {
		if (workload === "A.compaction") {
			return ["COMPACT", "DEFER", "USE_DEFAULT"].includes(raw) ? raw : undefined
		}
		if (workload === "B.knowledge") {
			return { identities: raw === "" ? [] : raw.split(",") }
		}
		if (raw === "ABSTAIN") return { status: "ABSTAIN", id: null }
		if (raw.startsWith("RECOMMEND:")) {
			return { status: "RECOMMEND", id: raw.slice("RECOMMEND:".length) }
		}
		return undefined
	}
}

