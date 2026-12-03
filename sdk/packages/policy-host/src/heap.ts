/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — heap enforcement witness.
 *
 * The predecessor ACT claimed a memory bound from a V8 old-space limit. That
 * claim was wrong in kind: `--max-old-space-size` bounds the JavaScript HEAP,
 * not the process RSS, and an allocation that does not live in the old space
 * is not charged against it.
 *
 * This module produces the CORRECTED witness:
 *
 *   1. The violating child allocates **RETAINED** heap objects (strings held
 *      alive by a live array), so the allocation is charged to the old space
 *      and cannot be collected. This is the property the earlier witness
 *      lacked: it used a buffer allocation that the V8 cap does not charge,
 *      so the control aborted for an unrelated reason.
 *   2. A **discriminating control** runs the SAME script with the SAME flag
 *      but WITHOUT the allocation, and must exit cleanly. That is what
 *      proves the abort is caused by the allocation and not by the flag.
 *   3. The **actual failure cause** is read from the child's own diagnostics
 *      (the V8 fatal-error output), not inferred from the exit code.
 *
 * The claim this witness supports is stated exactly: the evaluator child's
 * JavaScript HEAP is bounded, and the bound is ENFORCED (a violation aborts
 * the child). It supports NO claim about RSS and NO claim about OS capability
 * isolation.
 */
import { spawn } from "node:child_process"
import { readFileSync } from "node:fs"
import { packageDirectory } from "./artifacts"
import { join } from "node:path"

export interface HeapEnforcementResult {
	/** TRUE when the violating child aborted and the control exited cleanly. */
	readonly enforced: boolean
	/** Exit code of the violating child (null when killed by a signal). */
	readonly violatingExitCode: number | null
	/** Exit code of the discriminating control child. */
	readonly controlExitCode: number | null
	/** The failure cause, as reported by the child's own diagnostics. */
	readonly failureCause: string | null
	/** The heap limit the violating child ran under, in MiB. */
	readonly cappedHeapLimitMiB: number
	/** The default heap limit of the same runtime, in MiB, for comparison. */
	readonly defaultHeapLimitMiB: number
	/** The classification, stated exactly. */
	readonly classification: {
		readonly established: string
		readonly notEstablished: string
	}
}

const ALLOCATING_SCRIPT = `
const retained = [];
for (let i = 0; i < 1000000; i++) {
  retained.push(("x" + i).repeat(64));
}
process.stdout.write("allocated " + retained.length + "\\n");
`

const CONTROL_SCRIPT = `process.stdout.write("control ok\\n");`

/** Run a node child with the given script and heap cap, capturing output. */
const runChild = (
	nodeBinary: string,
	script: string,
	heapCapMb: number | null,
): Promise<{ code: number | null; signal: string | null; stdout: string; stderr: string }> =>
	new Promise((resolve) => {
		const args = heapCapMb === null ? ["-e", script] : [`--max-old-space-size=${heapCapMb}`, "-e", script]
		const child = spawn(nodeBinary, args, { stdio: ["ignore", "pipe", "pipe"] })
		let stdout = ""
		let stderr = ""
		child.stdout.on("data", (chunk: Buffer) => {
			stdout += chunk.toString("utf8")
		})
		child.stderr.on("data", (chunk: Buffer) => {
			stderr += chunk.toString("utf8")
		})
		child.on("close", (code, signal) => resolve({ code, signal, stdout, stderr }))
	})

/**
 * Probe whether the heap cap is ENFORCED against a running allocation.
 *
 * The cause is read from the child's own fatal-error output: V8 prints
 * "JavaScript heap out of memory" when the old-space cap is hit. The
 * classification is derived from that text, so a child that aborted for a
 * different reason cannot be counted as a heap-cap enforcement.
 */
export const probeHeapCapEnforcement = async (
	nodeBinary: string,
	heapCapMb: number,
): Promise<HeapEnforcementResult> => {
	const violating = await runChild(nodeBinary, ALLOCATING_SCRIPT, heapCapMb)
	const control = await runChild(nodeBinary, CONTROL_SCRIPT, heapCapMb)
	const defaultLimit = await runChild(nodeBinary, "console.log(require('v8').getHeapStatistics().heap_size_limit)", null)

	const heapLimitMiB = (text: string): number => {
		const match = text.match(/heap_size_limit[^0-9]*(\d+)/)
		return match ? Math.round(Number(match[1]) / (1024 * 1024)) : 0
	}
	const defaultHeapLimitMiB = heapLimitMiB(defaultLimit.stdout)
	const cappedHeapLimitMiB = heapLimitMiB(violating.stdout + violating.stderr)

	const causeMatch = violating.stderr.match(/JavaScript heap out of memory/i)
	const failureCause = causeMatch ? "JavaScript heap out of memory" : null
	const enforced =
		failureCause !== null &&
		violating.code !== 0 &&
		control.code === 0 &&
		control.stdout.includes("control ok")

	return {
		enforced,
		violatingExitCode: violating.code,
		controlExitCode: control.code,
		failureCause,
		cappedHeapLimitMiB,
		defaultHeapLimitMiB,
		classification: {
			established:
				"The evaluator child's JavaScript OLD-SPACE heap is bounded and the bound is ENFORCED: a retained-heap allocation beyond the cap aborts the child, while the discriminating control under the same cap and the same flag exits cleanly.",
			notEstablished:
				"This is NOT an RSS limit and NOT an OS capability isolation: the V8 old-space cap bounds the JavaScript heap only, and the child still runs as the same user with that user's filesystem and network reach.",
		},
	}
}

/** The worker script this package executes. */
/**
 * The worker script this package executes.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W6): the path is resolved LAZILY.
 * A packaged extension bundles this module into a CommonJS bundle, where
 * `import.meta.dirname` is `undefined`; a module-scope
 * `join(import.meta.dirname, ...)` would throw while the extension is
 * still loading.
 */
export const workerScriptPath = (): string => {
	const directory = packageDirectory()
	if (!directory) {
		throw new Error("the policy host is bundled: the worker path must be supplied explicitly")
	}
	return join(directory, "worker.mjs")
}

/** The worker script bytes, used for the evaluator artifact closure digest. */
export const workerScriptBytes = (): Buffer => readFileSync(workerScriptPath())
