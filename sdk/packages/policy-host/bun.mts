/// <reference types="@types/bun" />
export {};

/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — package build.
 *
 * The package is consumed as a built artefact like every other SDK package,
 * so that the SDK build gate (`bun -F './sdk/packages/*' build`) passes and
 * so that a consumer resolves the SAME bytes that were qualified.
 *
 * Two kinds of artefact are produced:
 *
 *   - the BUNDLE of the TypeScript sources, with `@marcbachmann/cel-js`
 *     kept EXTERNAL so the evaluator implementation stays a separately
 *     resolvable, separately digestable dependency rather than being
 *     inlined and unaccounted for;
 *   - the RUNTIME ASSETS the bundle loads by path at runtime: the worker
 *     script, the canary script and the declared schema file. They are
 *     copied verbatim, because their exact bytes are part of the evaluator
 *     artefact identity that admissions are bound to.
 */
import { cp, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outdir = join(here, "dist");

await mkdir(outdir, { recursive: true });

const result = await Bun.build({
	entrypoints: [join(here, "src/index.ts")],
	outdir,
	target: "node",
	format: "esm",
	packages: "external",
	sourcemap: "none",
	throw: false,
});

if (!result.success) {
	console.error(result.logs);
	throw new Error("policy-host bundle failed");
}
for (const log of result.logs) {
	console.warn(log);
}

// The runtime assets are copied VERBATIM: their bytes are bound into every
// admission record's evaluator artefact digest.
for (const asset of ["worker.mjs", "canary.mjs", "schemas.json"]) {
	await cp(join(here, "src", asset), join(outdir, asset));
}
