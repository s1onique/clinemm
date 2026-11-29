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

import { fileURLToPath } from "node:url"

let productionKernelPath: string | null = null

export function setTaskWorkLedgerProductionKernelPath(path: string | null): void {
	productionKernelPath = path
}

export function getTaskWorkLedgerProductionKernelPath(): string | null {
	return productionKernelPath
}

/** Source-tree build output (used by tests and one-shot dev runs). */
export function defaultTaskWorkLedgerKernelPath(): string {
	return fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))
}

/** Production path when pinned; otherwise the source-tree build output. */
export function resolveTaskWorkLedgerKernelPath(): string {
	if (typeof productionKernelPath === "string" && productionKernelPath.length > 0) {
		return productionKernelPath
	}
	return defaultTaskWorkLedgerKernelPath()
}
