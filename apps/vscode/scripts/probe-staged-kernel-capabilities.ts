/**
 * ACT-CLINEMM-DEV-02A-C4-C2 (F78) — HEADLESS RELEASE-PREPARATION CAPABILITY PROBE.
 *
 * The actual release-preparation consumer is `scripts/build_dogfood_vsix_lib.py`,
 * whose `stage_elm_kernel_runtime_asset` copies a kernel artifact set into
 * `runtime-assets/`. A successful file copy alone is NOT release qualification:
 * it proves the bytes moved, not that the artifact implements the authority
 * vocabulary this host requires.
 *
 * This entrypoint lets that Python consumer REUSE the incumbent capability probe
 * (`loadTaskWorkLedgerKernel(...).probeAuthorityCapabilities()`) instead of
 * duplicating Elm transition semantics. It loads the STAGED artifact exactly the
 * way a source-free installed runtime does, runs the side-effect-free capability
 * declaration, and reports a classified outcome:
 *
 *   exit 0  {"ok":true,"capabilities":[...]}            — qualified
 *   exit 3  {"ok":false,"stage":"<classified stage>"}   — refused before authority
 *   exit 4  {"ok":false,"stage":"probe_execution_failure"} — the probe itself failed
 *
 * Run with `bun` (the repo toolchain) because the loader is TypeScript. The
 * kernel chain imports only node built-ins and erased type-only modules, so it
 * runs headless with no `vscode` host.
 */
import { loadTaskWorkLedgerKernel, TWLKernelUnavailableError } from "../src/sdk/task-work-ledger/elm-bridge"

async function main(): Promise<void> {
	const target = process.argv[2]
	if (!target) {
		process.stdout.write(JSON.stringify({ ok: false, stage: "probe_invocation_missing_path" }))
		process.exit(2)
	}
	try {
		const kernel = loadTaskWorkLedgerKernel(target, { consumer: "installed" })
		const capabilities = await kernel.probeAuthorityCapabilities()
		process.stdout.write(JSON.stringify({ ok: true, capabilities }))
		process.exit(0)
	} catch (error) {
		const stage =
			error instanceof TWLKernelUnavailableError ? error.stage : "probe_execution_failure"
		const detail = error instanceof Error ? error.message : String(error)
		process.stdout.write(JSON.stringify({ ok: false, stage, detail: detail.slice(0, 400) }))
		process.exit(error instanceof TWLKernelUnavailableError ? 3 : 4)
	}
}

void main()
