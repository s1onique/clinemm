/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 — production kernel-path resolver.
 *
 * Mirrors the resolver seam the other ClineMM kernels use:
 *
 *   - at activation, `extension.ts` pins the packaged path
 *     `<extensionRoot>/runtime-assets/task-work-ledger.js` (the path the dogfood
 *     VSIX builder stages);
 *   - before that pin — e.g. in vitest, which runs against the source tree —
 *     the default is the in-repo build output;
 *   - an empty/unresolvable path is a closed failure at the loader, never a
 *     silent fallback to some other authority.
 */

import { resolve } from "node:path"

let productionKernelPath: string | null = null

export function setTaskWorkLedgerProductionKernelPath(path: string | null): void {
	productionKernelPath = path
}

export function getTaskWorkLedgerProductionKernelPath(): string | null {
	return productionKernelPath
}

/**
 * Source-tree build output (used by tests and one-shot dev runs).
 *
 * ACT-CLINEMM-LQA-01-C3: resolved from `__dirname`, not `import.meta.url`.
 * The production esbuild bundle already substitutes `import.meta.url` with
 * `pathToFileURL(__filename)` (esbuild.mjs), and the canonical CommonJS
 * integration-test compile (`tsc --module commonjs`) cannot emit the
 * `import.meta` token. `__dirname` is the same module directory in every
 * supported context (node CJS, the esbuild bundle, vitest and bun).
 */
export function defaultTaskWorkLedgerKernelPath(): string {
	return resolve(__dirname, "../../../elm/task-work-ledger/vendor/task-work-ledger.js")
}

/** Production path when pinned; otherwise the source-tree build output. */
export function resolveTaskWorkLedgerKernelPath(): string {
	if (typeof productionKernelPath === "string" && productionKernelPath.length > 0) {
		return productionKernelPath
	}
	return defaultTaskWorkLedgerKernelPath()
}

/**
 * ACT-CLINEMM-DEV-02A-C4-C2 (F68) — THE TRUSTED CONSUMER CONTEXT.
 *
 * The kernel-integrity gate asks two different questions depending on where the
 * artifact is being consumed:
 *
 *   - a DEVELOPMENT consumer asserts that the CURRENT material build inputs still
 *     fingerprint to the recorded digest (a stale artifact must be rebuilt), and
 *     REFUSES rather than silently downgrading when its source layout cannot be
 *     resolved;
 *   - an INSTALLED distribution legitimately has no Elm source and no compiler, so
 *     it validates only the integrity and compatibility of what release
 *     preparation staged.
 *
 * The predecessor inferred that context from a PATHNAME COMPONENT named
 * `runtime-assets`. A pathname is a property of wherever a file happens to sit, so
 * a development artifact relocated under such a directory would have been granted
 * the source-free ride — omitting the freshness validation the development
 * consumer is supposed to provide. The trusted signal is instead the HOST-OBSERVED
 * fact that a PRODUCTION path was pinned: `extension.ts` pins
 * `<extensionRoot>/runtime-assets/task-work-ledger.js` at activation for the
 * packaged distribution. When nothing is pinned we are running against the
 * source-tree build output (vitest, one-shot dev runs), which is a development
 * consumer. This makes the context EXPLICIT and derived from a trusted host fact,
 * not from the artifact's path.
 */
export function resolveTaskWorkLedgerConsumerContext(): "development" | "installed" {
	return typeof productionKernelPath === "string" && productionKernelPath.length > 0
		? "installed"
		: "development"
}
