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

// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the OPERATOR
// APPROVAL RECORD is minted HERE, but it is minted ONLY for a subject that
// IS the operator-approved subject.
//
// The predecessor minted the approval from whatever bytes were on disk, so
// changing the packaged CEL policy and rebuilding produced a NEW APPROVED
// admission for the new bytes, with no renewed operator approval. Approval
// was a function of the build rather than of an operator's decision.
//
// The approval is now FIXED in the operator-approved SUBJECT MANIFEST, and
// the build VERIFIES the live bytes against it:
//
//   - the exact policy source (digest and size);
//   - the evaluator implementation and its artefact closure;
//   - the hook contract identity;
//   - the verification domain and the invariant contract;
//   - the SUCCESSFUL VERIFICATION RECEIPT that qualified the subject.
//
// The build FAILS CLOSED when any bound component differs. Changing an
// approved component therefore requires an explicit requalification and a
// renewed operator approval — which is a change to the manifest and to the
// receipt it names — not a rebuild.
//
// This is NOT adversarial same-user filesystem protection: the manifest and
// the receipt live beside the policy, so a party who can edit all of them
// can also edit the manifest. What it establishes is that approval is a
// deliberate, reviewed artefact rather than a build side-effect.
const {
	createAdmissionRecord,
	invariantContractIdentityFor,
	sourceDigest,
	verificationDomainIdentityFor,
} = await import("./src/admission.ts");
const { computeEvaluatorArtifactIdentity } = await import("./src/artifacts.ts");
const { CONTRACT_VERSION, contractIdentity } = await import("./src/transport.ts");
const {
	readApprovedSubjectManifest,
	readApprovedSubjectReceipt,
	verifyApprovedSubject,
} = await import("./src/approved-subject.ts");

const HOOK = "compactionProduction" as const;

const manifestRead = readApprovedSubjectManifest(
	join(here, "policies", "compaction-shadow-v1.approved-subject.json"),
);
if (!manifestRead.approved || !manifestRead.manifest) {
	throw new Error(
		`[policy-host] the operator-approved subject manifest is unusable: ${manifestRead.reason} (${manifestRead.detail}); refusing to ship an admission`,
	);
}
const approvedSubject = manifestRead.manifest;

const receiptRead = readApprovedSubjectReceipt(join(here, approvedSubject.verificationReceipt.path));
if (!receiptRead.approved || !receiptRead.receipt) {
	throw new Error(
		`[policy-host] the verification receipt is unusable: ${receiptRead.reason} (${receiptRead.detail}); refusing to ship an admission`,
	);
}

const packagedPolicySource = await Bun.file(join(outdir, "policies", "compaction-shadow-v1.cel")).text();
const liveEvaluatorArtifact = computeEvaluatorArtifactIdentity({
	workerPath: join(outdir, "worker.mjs"),
	schemaPath: join(outdir, "schemas.json"),
});

// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the admission
// record the LIVE bytes mint is computed BEFORE the verification, so the
// verification can bind the receipt's admission-record digest against it.
//
// The record is derived entirely from the FIXED manifest (authority,
// verifier identity, approval time) and the LIVE bytes (policy source,
// evaluator closure), so computing it earlier does not make it less
// operator-controlled: it is the same record, and it is the record whose
// digest the reviewed receipt must already name.
const packagedApproval = createAdmissionRecord({
	source: packagedPolicySource,
	hook: HOOK,
	contractVersion: CONTRACT_VERSION,
	// The authority, the approval time and the verifier identity come from
	// the FIXED manifest, so the build can never restate or renew them.
	authority: approvedSubject.authority,
	verifierIdentity: approvedSubject.verifierIdentity,
	approvalState: "approved",
	approvedAt: approvedSubject.approvedAt,
	evaluatorArtifact: liveEvaluatorArtifact,
});

const verdict = verifyApprovedSubject(approvedSubject, receiptRead.receipt, {
	policySourceSha256: sourceDigest(packagedPolicySource),
	policySourceBytes: Buffer.byteLength(packagedPolicySource, "utf8"),
	evaluatorImplementation: liveEvaluatorArtifact.implementation,
	evaluatorClosureDigest: liveEvaluatorArtifact.closureDigest,
	hookContractDigest: contractIdentity(HOOK, CONTRACT_VERSION),
	verificationDomain: verificationDomainIdentityFor(HOOK),
	invariantContract: invariantContractIdentityFor(HOOK),
	admissionRecordDigest: packagedApproval.recordDigest,
});
if (!verdict.approved) {
	throw new Error(
		`[policy-host] the packaged subject is NOT the operator-approved subject: ${verdict.reason} (${verdict.detail}); refusing to mint an admission. Changing an approved component requires an explicit requalification and a renewed operator approval.`,
	);
}

await Bun.write(
	join(outdir, "policies", "compaction-shadow-v1.admission.json"),
	JSON.stringify(packagedApproval, null, 2),
);
