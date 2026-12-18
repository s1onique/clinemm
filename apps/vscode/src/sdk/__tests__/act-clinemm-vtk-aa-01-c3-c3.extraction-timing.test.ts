/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3 (W0) — extraction evaluation-timing witness.
 *
 * C3-C2 extracted `SdkController.buildPathAuthorityEvidence` into
 * `buildSdkControllerPathAuthorityEvidence`. The original private method read
 * `this.lastKnownWorkspaceRoot` AFTER awaiting the workspace paths / fallback;
 * the extracted builder initially received a VALUE captured at entry.
 *
 * The fallback branch mutates the field: a `getWorkspaceRoot()` that resolves
 * the workspace root (or the no-workspace fallback) republishes
 * `lastKnownWorkspaceRoot`. With a value captured at entry a STALE anchor read
 * before the awaits wins over the freshly resolved fallback root; the original
 * post-await read observed the fresh value.
 *
 * The correction passes a GETTER evaluated at the original post-await point.
 * This witness drives the real extracted builder with a controlled deferred
 * workspace resolution and distinct valid anchors:
 *
 *   - `staleAnchor` exists on disk (a valid directory, NOT the fallback root)
 *   - `fallbackRoot` exists on disk and is what `getWorkspaceRoot()` resolves
 *     and republishes into the `lastKnownWorkspaceRoot` source during the await
 *
 * Discriminating assertion: evidence.cwd === fallbackRoot (post-await
 * semantics). A value captured at entry would yield evidence.cwd === staleAnchor.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (production-owned builder, real
 * filesystem/realpath, infrastructure double for the extension-host workspace
 * API). NOT LIVE.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { buildSdkControllerPathAuthorityEvidence } from "../SdkController"

let baseDir: string
let staleAnchor: string
let fallbackRoot: string

beforeAll(() => {
	baseDir = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa01c3c3-timing-")))
	staleAnchor = join(baseDir, "stale-anchor")
	fallbackRoot = join(baseDir, "fallback-root")
	mkdirSync(staleAnchor, { recursive: true })
	mkdirSync(fallbackRoot, { recursive: true })
})

afterAll(() => {
	try {
		rmSync(baseDir, { recursive: true, force: true })
	} catch {
		// best effort
	}
})

describe("ACT-CLINEMM-VTK-AA-01-C3-C3 W0 extraction evaluation timing", () => {
	it("fallback branch observes the freshly published anchor at the ORIGINAL post-await evaluation point", async () => {
		// The controller-side field, mutating exactly like
		// `SdkController.lastKnownWorkspaceRoot` does inside getWorkspaceRoot().
		let lastKnownWorkspaceRoot: string | undefined = staleAnchor
		let releasePaths!: () => void
		const pathsResolved = new Promise<void>((resolve) => {
			releasePaths = resolve
		})

		const evidencePromise = buildSdkControllerPathAuthorityEvidence({
			toolInput: "ls",
			temporaryExternalCanonicalRoots: [],
			// GETTER: evaluated after the awaits (the original evaluation point).
			getLastKnownWorkspaceRoot: () => lastKnownWorkspaceRoot,
			// Controlled deferred workspace resolution: no workspace folder is
			// reported, so the fallback branch runs.
			getWorkspacePaths: async () => {
				await pathsResolved
				return []
			},
			// Production getWorkspaceRoot() republishes the resolved fallback
			// root into the last-known anchor before returning it.
			getWorkspaceRoot: async () => {
				lastKnownWorkspaceRoot = fallbackRoot
				return fallbackRoot
			},
		})

		// Let the builder enter the deferred workspace-paths await.
		await Promise.resolve()
		releasePaths()
		const evidence = await evidencePromise

		expect(evidence).toBeDefined()
		expect(evidence?.roots).toEqual([fallbackRoot])
		// Post-await evaluation: the fresh fallback anchor wins over the stale one.
		expect(evidence?.cwd).toBe(fallbackRoot)
		expect(evidence?.cwd).not.toBe(staleAnchor)
	})

	it("non-fallback branch still reads the current anchor (getter at the same point)", async () => {
		const evidence = await buildSdkControllerPathAuthorityEvidence({
			toolInput: "ls",
			temporaryExternalCanonicalRoots: [],
			getLastKnownWorkspaceRoot: () => fallbackRoot,
			getWorkspacePaths: async () => [fallbackRoot],
			getWorkspaceRoot: async () => fallbackRoot,
		})
		expect(evidence).toBeDefined()
		expect(evidence?.roots).toEqual([fallbackRoot])
		expect(evidence?.cwd).toBe(fallbackRoot)
	})
})
