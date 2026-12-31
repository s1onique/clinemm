#!/usr/bin/env bun
/**
 * ACT-CLINEMM-BACKGROUND-NOTIFY-MARKER-INTEGRITY-01 (BNMI-01)
 *
 * Fail-closed precondition check for the Elm POLICY KERNELS.
 *
 * WHY THIS EXISTS
 * ---------------
 * The compiled Elm kernel is the AUTHORITY for several production
 * policies — including the background-notify admission policy
 * (`background-notify-authority`, consulted by
 * `BackgroundNotifyCoordinator.consumeTerminal`).
 *
 * The compiled kernel is a BUILD ARTIFACT: it is produced by
 * `elm/<kernel>/scripts/build-elm.sh` and is gitignored
 * (`elm/<kernel>/.gitignore`: `vendor/*.js`). A clone that has
 * never compiled Elm therefore has NO kernel at all.
 *
 * When the kernel is absent, the adapter reports a `kernel_offline`
 * audit (`background-notify-authority-elm.ts` —
 * `ensureElmKernelEvaluated` returns false on `KERNEL_FILE_MISSING`),
 * and the coordinator's effect interpreter maps that classified
 * infrastructure failure to the `no_marker` verdict while RESTORING
 * the marker for Path B recovery. The observable consequence is that a
 * notify-owned background job never drains: no wake is dispatched,
 * the owning task stays parked, and the terminal obligation is
 * stranded until a later `command_status` observation recovers it.
 *
 * That degradation is SILENT from the caller's point of view: the
 * `no_marker` verdict is indistinguishable from "this job was never
 * notify-owned". The AVHC01 witness observed exactly this — a
 * GREEN-looking registration (`hasActiveNotify === true`) followed by
 * `expected 'no_marker' to be 'drained'`.
 *
 * This check makes the missing artifact LOUD and FAIL-CLOSED at the
 * boundary where the qualification run starts, instead of letting it
 * masquerade as a policy decision. It mirrors the precedent already
 * established in `scripts/build_dogfood_vsix_lib.py`
 * (`_stage_elm_kernels`), which raises `BuildError` when a kernel's
 * `source_js` or `source_sha` is missing:
 *
 *     raise BuildError(
 *         f"Elm kernel source missing in worktree: {source_js} — "
 *         f"did {kernel['build_script']} run?"
 *     )
 *
 * WHAT IT CHECKS (per kernel)
 * ---------------------------
 *   1. `elm/<kernel>/vendor/<kernel>.js` exists and is non-empty.
 *   2. `elm/<kernel>/vendor/<kernel>.js.sha256` exists.
 *   3. The SHA-256 of the produced `.js` equals the sidecar's value
 *      (the sidecar format is `<lowercase-hex-sha256>\n`, exactly as
 *      `build-elm.sh`'s `emit_sha` writes it).
 *
 * A mismatch means the artifact is STALE relative to the tracked Elm
 * sources — the kernel would then decide policy from code that does
 * not match the sources under review, which is at least as dangerous
 * as a missing kernel.
 *
 * WHAT IT DOES NOT DO
 * -------------------
 * It does NOT change production semantics, does NOT build anything,
 * does NOT mutate the worktree, and does NOT add a fallback policy.
 * It is a read-only precondition gate.
 *
 * EXIT CODES
 * ----------
 *   0 — every listed kernel is present and its hash matches.
 *   1 — at least one kernel is missing, empty, or stale.
 *   2 — the check itself could not run (infrastructure failure).
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * The Elm policy kernels, by directory name under `apps/vscode/elm/`.
 *
 * The compiled file is always `vendor/<name>.js` and the sidecar is
 * `vendor/<name>.js.sha256` — the same convention every kernel's
 * `build-elm.sh` uses, and the same convention
 * `scripts/build_dogfood_vsix_lib.py::_ELM_KERNELS` records in its
 * `source_js` / `source_sha` rows.
 *
 * Only the kernels actually consulted as a POLICY AUTHORITY are
 * listed. The list is intentionally explicit (not a directory scan)
 * so that adding a kernel is a deliberate, reviewable act.
 */
const ELM_POLICY_KERNELS = [
	"background-notify-authority",
	"completion-authority",
	"completion-continuation-control",
	"deferred-completion-barrier",
	// ACT-CLINEMM-OPD-02: the pause-authority kernel is the SOLE classification
	// authority for the pause diagnosis published with every committed
	// `resumable` phase. Added here because it is now a consulted production
	// policy authority: a missing or stale bundle would otherwise degrade every
	// pause to a fail-closed `kernel_execution_failure`.
	"pause-authority",
	"prompt-work-scope-admission",
	"task-header-orchestration",
	"task-work-ledger",
] as const

type ElmPolicyKernel = (typeof ELM_POLICY_KERNELS)[number]

interface KernelDefect {
	readonly kernel: ElmPolicyKernel
	readonly reason: "missing_bundle" | "empty_bundle" | "missing_sidecar" | "hash_mismatch"
	readonly detail: string
	readonly remedy: string
}

/**
 * Read the sidecar's expected hash. The sidecar format is a single
 * lowercase hex SHA-256 followed by a newline (see `emit_sha` in
 * `build-elm.sh`). Anything else is a defect, not a hash to compare.
 */
function readExpectedHash(sidecarPath: string): string | undefined {
	const raw = readFileSync(sidecarPath, "utf8").trim()
	if (!/^[0-9a-f]{64}$/.test(raw)) {
		return undefined
	}
	return raw
}

function sha256OfFile(filePath: string): string {
	return createHash("sha256").update(readFileSync(filePath)).digest("hex")
}

function inspectKernel(appsVscodeRoot: string, kernel: ElmPolicyKernel): KernelDefect | undefined {
	const kernelRoot = join(appsVscodeRoot, "elm", kernel)
	const bundlePath = join(kernelRoot, "vendor", `${kernel}.js`)
	const sidecarPath = join(kernelRoot, "vendor", `${kernel}.js.sha256`)
	const buildScript = `apps/vscode/elm/${kernel}/scripts/build-elm.sh`

	if (!existsSync(bundlePath)) {
		return {
			kernel,
			reason: "missing_bundle",
			detail: `the compiled policy kernel is absent: ${bundlePath}`,
			remedy: `run ${buildScript} (it needs the pinned Elm 0.19.2 compiler) to produce it`,
		}
	}
	if (!statSync(bundlePath).isFile() || statSync(bundlePath).size === 0) {
		return {
			kernel,
			reason: "empty_bundle",
			detail: `the compiled policy kernel is empty: ${bundlePath}`,
			remedy: `run ${buildScript} to regenerate it`,
		}
	}
	if (!existsSync(sidecarPath)) {
		return {
			kernel,
			reason: "missing_sidecar",
			detail: `the policy kernel hash sidecar is absent: ${sidecarPath}`,
			remedy: `run ${buildScript} — it emits both the .js and the .js.sha256 sidecar`,
		}
	}
	const expected = readExpectedHash(sidecarPath)
	if (expected === undefined) {
		return {
			kernel,
			reason: "hash_mismatch",
			detail: `the policy kernel hash sidecar is malformed (expected 64 lowercase hex chars): ${sidecarPath}`,
			remedy: `run ${buildScript} to regenerate the sidecar`,
		}
	}
	const actual = sha256OfFile(bundlePath)
	if (actual !== expected) {
		return {
			kernel,
			reason: "hash_mismatch",
			detail: `the compiled policy kernel is STALE relative to its sidecar: ${bundlePath}\n       expected ${expected}\n       actual   ${actual}`,
			remedy: `run ${buildScript} to recompile the kernel from the tracked Elm sources`,
		}
	}
	return undefined
}

/**
 * ACT-CLINEMM-DEV-02C-04-C6 (W2.1 / F129) — THE PROVENANCE SCRIPT RESOLVES ITS
 * OWN REAL LOCATION, AND IT PUBLISHES THE DIGESTS IT VERIFIED.
 *
 * The predecessor derived `appsVscodeRoot` from
 * `new URL(import.meta.url).pathname`. That is wrong twice over:
 *
 *   1. `pathname` is a URL component, not a filesystem path — it is
 *      percent-encoded, so any checkout whose path contains a space or a
 *      non-ASCII character resolves to a nonexistent directory;
 *   2. it is NOT symlink-resolved, so invoking this script through a symlink
 *      (a supported, ordinary invocation) anchors the check at the SYMLINK's
 *      directory instead of the script's real one. Every kernel then appears
 *      `missing_bundle` and a HEALTHY tree is reported as defective — a false
 *      negative on the provenance authority that gates qualification.
 *
 * `fileURLToPath` + `realpathSync` fixes both: the anchor is the script's REAL
 * directory, whatever path was used to reach it.
 *
 * ON SUCCESS the verified artifact digest of every kernel is PUBLISHED, so the
 * provenance claim is carried by an observed value rather than by the absence
 * of a defect. Refusal (exit 1) and infrastructure failure (exit 2) are
 * unchanged.
 */
function main(): number {
	const appsVscodeRoot = resolve(dirname(realpathSync(fileURLToPath(import.meta.url))), "..")
	const defects: KernelDefect[] = []

	for (const kernel of ELM_POLICY_KERNELS) {
		const defect = inspectKernel(appsVscodeRoot, kernel)
		if (defect) {
			defects.push(defect)
		}
	}

	if (defects.length === 0) {
		console.log(`Elm policy kernels: OK (${ELM_POLICY_KERNELS.length} kernels present and hash-verified)`)
		for (const kernel of ELM_POLICY_KERNELS) {
			const artifact = sha256OfFile(join(appsVscodeRoot, "elm", kernel, "vendor", `${kernel}.js`))
			console.log(`elm_policy_kernel=${kernel} artifact_sha256=${artifact}`)
		}
		console.log(`ELM_POLICY_KERNEL_PROVENANCE=PUBLISHED kernels=${ELM_POLICY_KERNELS.length}`)
		console.log(`ELM_POLICY_KERNEL_ROOT=${appsVscodeRoot}`)
		return 0
	}

	console.error("Elm policy kernels: FAILED")
	console.error("")
	console.error("The Elm policy kernels are the AUTHORITY for several production policies")
	console.error("(including the background-notify admission policy). A missing or stale kernel")
	console.error("degrades those decisions to a fail-closed `no_marker`, which is SILENT: it is")
	console.error("indistinguishable from a job that was never notify-owned.")
	console.error("")
	for (const defect of defects) {
		console.error(`  - [${defect.kernel}] ${defect.reason}`)
		console.error(`       ${defect.detail}`)
		console.error(`       remedy: ${defect.remedy}`)
	}
	console.error("")
	console.error("Refusing to run a qualification that would silently mis-report policy decisions.")
	return 1
}

try {
	process.exit(main())
} catch (error) {
	console.error("Elm policy kernels: CHECK FAILED TO RUN")
	console.error(error instanceof Error ? error.message : String(error))
	// 2 is distinct from 1: an infrastructure failure must never be
	// mistaken for "the kernels are fine" nor for "the kernels are bad".
	process.exit(2)
}
