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

/**
 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W2): the PACKAGED SUBJECTS the
 * build ships an admission for.
 *
 * EACH subject is admitted independently: its own approved-subject
 * manifest, its own operator-reviewed verification receipt, its own
 * packaged policy bytes and its own hook identity. A subject that is not
 * approved FAILS THE BUILD — it is never silently skipped, because a
 * silently skipped subject is a subject the package no longer carries.
 */
const PACKAGED_SUBJECTS = [
	{
		subjectId: "compaction-shadow-v1",
		hook: "compactionProduction" as const,
		manifest: "compaction-shadow-v1.approved-subject.json",
		policy: "compaction-shadow-v1.cel",
		admission: "compaction-shadow-v1.admission.json",
	},
	{
		subjectId: "twl-allocation-shadow-v1",
		hook: "twlAllocationProduction" as const,
		manifest: "twl-allocation-shadow-v1.approved-subject.json",
		policy: "twl-allocation-shadow-v1.cel",
		admission: "twl-allocation-shadow-v1.admission.json",
	},
] as const;

/**
 * ACT-HEP-TWL-EVALUATOR-IDENTITY-01 — the LIVE evaluator artefact identity of
 * ONE packaged subject.
 *
 * The identity is HOOK-BOUND: it is derived from the subject's own hook, so
 * the record minted for a hook binds the evaluator identity of that hook. The
 * predecessor computed ONE identity for the whole package and used it for
 * every subject, so the TWL allocation subject's record bound the COMPACTION
 * evaluator's identity — and in the live incident
 * `manual-incident-mxcm7yfu-1-mdwy8y` the TWL renewal proposals were refused
 * at admission with `record 159bf2285ab9, live 6c28d46b4797`.
 *
 * Each subject's bytes are the same worker, schema and CEL closure, so the
 * identities differ by exactly the hook.
 */
const liveEvaluatorArtifactFor = (hook: "compactionProduction" | "twlAllocationProduction") =>
	computeEvaluatorArtifactIdentity({
		workerPath: join(outdir, "worker.mjs"),
		schemaPath: join(outdir, "schemas.json"),
		hook,
	});

for (const subject of PACKAGED_SUBJECTS) {
	const manifestRead = readApprovedSubjectManifest(join(here, "policies", subject.manifest));
	if (!manifestRead.approved || !manifestRead.manifest) {
		throw new Error(
			`[policy-host] the operator-approved subject manifest for ${subject.subjectId} is unusable: ${manifestRead.reason} (${manifestRead.detail}); refusing to ship an admission`,
		);
	}
	const approvedSubject = manifestRead.manifest;
	if (approvedSubject.subjectId !== subject.subjectId) {
		throw new Error(
			`[policy-host] the manifest for ${subject.subjectId} names the subject ${approvedSubject.subjectId}; refusing to ship an admission`,
		);
	}
	if (approvedSubject.hook !== subject.hook) {
		throw new Error(
			`[policy-host] the manifest for ${subject.subjectId} names the hook ${approvedSubject.hook}, not ${subject.hook}; refusing to ship an admission`,
		);
	}

	const receiptRead = readApprovedSubjectReceipt(join(here, approvedSubject.verificationReceipt.path));
	if (!receiptRead.approved || !receiptRead.receipt) {
		throw new Error(
			`[policy-host] the verification receipt for ${subject.subjectId} is unusable: ${receiptRead.reason} (${receiptRead.detail}); refusing to ship an admission`,
		);
	}

	// The PACKAGED policy bytes are copied verbatim, so the bytes the
	// admission is minted over are the bytes the package carries.
	await cp(join(here, "policies", subject.policy), join(outdir, "policies", subject.policy));
	const packagedPolicySource = await Bun.file(join(outdir, "policies", subject.policy)).text();

	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the admission
	// record the LIVE bytes mint is computed BEFORE the verification, so the
	// verification can bind the receipt's admission-record digest against it.
	//
	// The record is derived entirely from the FIXED manifest (authority,
	// verifier identity, approval time) and the LIVE bytes (policy source,
	// evaluator closure), so computing it earlier does not make it less
	// operator-controlled: it is the same record, and it is the record whose
	// digest the reviewed receipt must already name.
	const liveEvaluatorArtifact = liveEvaluatorArtifactFor(subject.hook);
	const packagedApproval = createAdmissionRecord({
		source: packagedPolicySource,
		hook: subject.hook,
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
		hookContractDigest: contractIdentity(subject.hook, CONTRACT_VERSION),
		verificationDomain: verificationDomainIdentityFor(subject.hook),
		invariantContract: invariantContractIdentityFor(subject.hook),
		admissionRecordDigest: packagedApproval.recordDigest,
	});
	if (!verdict.approved) {
		throw new Error(
			`[policy-host] the packaged subject ${subject.subjectId} is NOT the operator-approved subject: ${verdict.reason} (${verdict.detail}); refusing to mint an admission. Changing an approved component requires an explicit requalification and a renewed operator approval.`,
		);
	}

	await Bun.write(
		join(outdir, "policies", subject.admission),
		JSON.stringify(packagedApproval, null, 2),
	);
}
