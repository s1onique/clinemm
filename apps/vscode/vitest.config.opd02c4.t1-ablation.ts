/**
 * ACT-CLINEMM-OPD-02-C4 (W2b-2) — T1 ISOLATED PRODUCTION ABLATION ROUTE.
 *
 * QUALIFICATION ARTIFACT ONLY — never a default route, never a production
 * change. It is the C4 witness route with ONE alias overridden: the compiled
 * `@cline/shared` artifact is replaced by an ABLATED SCRATCH COPY in which the
 * exact-member conservation for the recognized 68-character runtime-hook reason
 * has been removed (the single anchor
 * `,"twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum"`
 * deleted from the conserved token list).
 *
 * PURPOSE: prove that the C3 transport conservation is LOAD-BEARING — with the
 * conservation removed, the C4 witness must go RED on its W4-26 positive.
 *
 * The ablated copy lives OUTSIDE the tracked tree (untracked scratch) and the
 * repository bytes are never modified. If the ablated copy is absent this
 * config fails loudly rather than silently falling back to the pristine module.
 */
import { existsSync } from "node:fs"
import path from "node:path"
import c4 from "./vitest.config.opd02c4"

interface AliasEntry {
	find: string | RegExp
	replacement: string
}

const ABLATED = path.resolve(__dirname, "../../.opd02c4-scratch/t1-ablation/index.js")
if (!existsSync(ABLATED)) {
	throw new Error(`T1 ablation copy missing: ${ABLATED} (build it before running this route)`)
}

const c4Config = c4 as unknown as {
	resolve?: { alias?: AliasEntry[] }
	test?: Record<string, unknown>
}

const aliases = c4Config.resolve?.alias ?? []

export default {
	...c4Config,
	resolve: {
		...c4Config.resolve,
		alias: [...aliases.filter((entry) => entry.find !== "@cline/shared"), { find: "@cline/shared", replacement: ABLATED }],
	},
	test: {
		...c4Config.test,
	},
}
