/**
 * ACT-CLINEMM-VTK-TOCA-01-C3 — DEDICATED config for the Dafny-dependent
 * paired actual-production/model correspondence bridge.
 *
 * The bridge compiles and executes the PINNED Dafny model (`dafny build
 * --target:js`), so it is NOT part of the ordinary base Vitest domain (which
 * must remain runnable without the formal toolchain). It is scope-owned by the
 * formal correspondence gate
 * (`tools/formal-verification/verification/vtk_toca.correspondence.ts`), which
 * invokes it with this config and NEVER silently skips the mandatory
 * qualification. Reuses every alias/setup/optimizeDeps setting of the base
 * config so the production modules resolve identically.
 *
 * Run via:
 *
 *   bun x vitest run src/sdk/__tests__/vtk-toca-correspondence.c2.bridge.test.ts \
 *     --config vitest.config.toca-correspondence.ts
 */
import baseConfig from "./vitest.config"

const base = baseConfig as unknown as Record<string, unknown>
const baseTest = (base.test ?? {}) as Record<string, unknown>

export default {
	...base,
	test: {
		...baseTest,
		include: [
			"src/sdk/__tests__/vtk-toca-correspondence.c2.bridge.test.ts",
			"src/sdk/__tests__/vtk-toca-correspondence.c4.c01.generation-fence.bridge.test.ts",
			"src/sdk/__tests__/vtk-toca-correspondence.c4.c03.intervention-publication.bridge.test.ts",
			"src/sdk/__tests__/vtk-toca-correspondence.c4.c09.elm-hold-reasons.bridge.test.ts",
			"src/sdk/__tests__/vtk-toca-correspondence.c4.c09.commit-authorization.bridge.test.ts",
			"src/sdk/__tests__/vtk-toca-correspondence.c4.c08.recovery-allowance.bridge.test.ts",
			"src/sdk/__tests__/vtk-toca-correspondence.c4.c07.containment-reconciliation.bridge.test.ts",
			"src/sdk/__tests__/vtk-toca-correspondence.c4.c06.observation-pressure.bridge.test.ts",
			"src/sdk/__tests__/vtk-toca-correspondence.c4.c10.composed-trace.bridge.test.ts",
			"src/sdk/__tests__/vtk-toca-correspondence.c4.c11.canonical-ownership.bridge.test.ts",
			"src/sdk/__tests__/vtk-toca-correspondence.c4.c12.no-autonomous-restoration.bridge.test.ts",
		],
		exclude: [],
		testTimeout: 120_000,
		passWithNoTests: false,
	},
}
