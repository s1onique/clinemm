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

// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W2/W3): the PACKAGED POLICY is
// shipped as an asset too, so the extension carries a FIXED, reviewed
// policy rather than reading one from the workspace.
await mkdir(join(outdir, "policies"), { recursive: true });
await cp(
	join(here, "policies", "compaction-shadow-v1.cel"),
	join(outdir, "policies", "compaction-shadow-v1.cel"),
);

// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W2/W3): the OPERATOR APPROVAL
// RECORD is minted HERE, from the bytes that are ACTUALLY shipped.
//
// It is minted at BUILD time rather than committed, so the approval is
// always bound to the exact worker, schema and policy bytes this build
// produces. A record committed to the repository would drift from the
// shipped bytes the moment any of them changed.
const { createAdmissionRecord } = await import("./src/admission.ts");
const { computeEvaluatorArtifactIdentity } = await import("./src/artifacts.ts");
const { CONTRACT_VERSION } = await import("./src/transport.ts");

const packagedPolicySource = await Bun.file(join(outdir, "policies", "compaction-shadow-v1.cel")).text();
const packagedApproval = createAdmissionRecord({
	source: packagedPolicySource,
	hook: "compactionProduction",
	contractVersion: CONTRACT_VERSION,
	authority: {
		id: "hep-production-shadow-operator",
		description: "the operator who approved the first packaged compaction shadow policy",
	},
	verifierIdentity: "hep-production-shadow-verifier-v1",
	evaluatorArtifact: computeEvaluatorArtifactIdentity({
		workerPath: join(outdir, "worker.mjs"),
		schemaPath: join(outdir, "schemas.json"),
	}),
});
await Bun.write(
	join(outdir, "policies", "compaction-shadow-v1.admission.json"),
	JSON.stringify(packagedApproval, null, 2),
);
