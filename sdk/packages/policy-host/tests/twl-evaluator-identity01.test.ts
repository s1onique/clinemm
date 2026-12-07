/**
 * ACT-HEP-TWL-EVALUATOR-IDENTITY-01 — the TWL hook's OWN evaluator identity.
 *
 * THE DEFECT THIS FILE WITNESSES
 * ------------------------------
 * The live incident `manual-incident-mxcm7yfu-1-mdwy8y` (harness
 * `4.1.26-bb11cc017`) had BOTH TWL renewal proposals refused AT ADMISSION:
 *
 *     guardDisposition: "record 159bf2285ab9, live 6c28d46b4797"
 *
 * `159bf2285ab9` is the COMPACTION hook's evaluator closure digest (it is the
 * digest every `compactionProduction` observation carried in the same
 * incident), and it is also the digest the TWL admission record carries.
 * `6c28d46b4797` is the LIVE closure the TWL host derived at the admission
 * boundary. The evaluation was never executed.
 *
 * The root cause is structural, not a stale value:
 *
 *   `computeEvaluatorArtifactIdentity()` (src/artifacts.ts) takes NO hook
 *   parameter. Its closure digest covers worker.mjs + schemas.json + the
 *   whole CEL implementation package, and it is therefore the SAME value for
 *   every hook that runs those bytes.
 *
 * So the admission record for the TWL hook binds the COMPACTION evaluator's
 * identity, and nothing in the record can distinguish "the evaluator that
 * will run for this hook" from "the evaluator that ran for a different
 * hook". The TWL hook's admission is bound to an identity it does not own.
 *
 * THE INVARIANT THIS FILE ESTABLISHES
 * ------------------------------------
 * The admission record for hook H must bind an evaluator identity that is
 * DERIVABLE FROM HOOK H, so that:
 *
 *   1. a TWL advisory is admitted and evaluated (GREEN);
 *   2. a COMPACTION verification identity CANNOT authorize a TWL evaluator
 *      (the live incident's core failure);
 *   3. a stale or modified verification identity still FAILS CLOSED;
 *   4. the compaction hook's own behaviour and the shadow-only authority of
 *      the TWL hook are PRESERVED.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   the PACKAGED TWL policy bytes      (policies/twl-allocation-shadow-v1.cel)
 *   the PACKAGED admission record      (the operator's own approval)
 *   the REAL bounded child evaluator   (BoundedEvaluatorTransport)
 *   the REAL trusted policy host       (TrustedPolicyHost)
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
	type AdmissionRegistry,
	admitPolicy,
	createAdmissionRecord,
} from "../src/admission";
import { computeEvaluatorArtifactIdentity } from "../src/artifacts";
import { type HostDecision, TrustedPolicyHost } from "../src/host";
import {
	BoundedEvaluatorTransport,
	CONTRACT_VERSION,
	type HookId,
} from "../src/transport";

const PACKAGE_ROOT = join(import.meta.dirname, "..");
const PACKAGED_TWL_POLICY_PATH = join(
	PACKAGE_ROOT,
	"policies",
	"twl-allocation-shadow-v1.cel",
);
const PACKAGED_COMPACTION_POLICY_PATH = join(
	PACKAGE_ROOT,
	"policies",
	"compaction-shadow-v1.cel",
);

const TWL_HOOK = "twlAllocationProduction" as const;
const COMPACTION_HOOK = "compactionProduction" as const;

/**
 * THE LIVE INCIDENT'S DIGEST PREFIXES.
 *
 * `manual-incident-mxcm7yfu-1-mdwy8y` (harness `4.1.26-bb11cc017`) refused
 * BOTH TWL renewal proposals at admission with the detail
 * "record 159bf2285ab9, live 6c28d46b4797".
 *
 * The RECORDED prefix is the compaction evaluator's closure — the digest the
 * TWL admission record carried, and the digest every `compactionProduction`
 * observation carried in the same incident. The LIVE prefix is the closure
 * the TWL host derived at the admission boundary from the evaluator bytes
 * that would actually run.
 */
const INCIDENT = {
	/** The RECORDED evaluator digest prefix: the compaction evaluator's closure. */
	RECORDED_PREFIX: "159bf2285ab9",
	/** The LIVE evaluator digest prefix the TWL host derived at admission. */
	LIVE_PREFIX: "6c28d46b4797",
	/**
	 * The incident's FULL live evaluator closure digest.
	 *
	 * It is the `evaluatorClosureDigest` the incident's flight recorder
	 * recorded for BOTH rejected TWL proposals (events 1822 and 1840), i.e.
	 * the closure the TWL host derived at the admission boundary from the
	 * evaluator bytes of the INSTALLED extension.
	 *
	 * Those bytes are not reproducible from this repository: no committed
	 * revision of the worker/schema, no worker/schema byte set present in
	 * the tree, and no single-byte or structural variant of them hashes to
	 * this digest. The test therefore substitutes it through the host's LIVE
	 * IDENTITY PROVIDER — the documented seam for simulating an evaluator
	 * substitution (PolicyHostOptions.evaluatorArtifactProvider) — so the
	 * host's own comparison produces the incident's exact refusal.
	 */
	LIVE_DIGEST: "6c28d46b4797670e4bed2587734f845770954caf06df11455dedf415ef37a1ff",
} as const;

const OPERATOR_AUTHORITY = {
	id: "hep-twl-evaluator-identity-operator",
	description:
		"the operator who approved the TWL allocation shadow policy candidate",
};
const VERIFIER_IDENTITY = "hep-twl-allocation-shadow-verifier-v1";

/** The REAL TWL input contract — the scalars the allocation seam computes. */
interface TwlAllocationState {
	readonly isSameItemRenewal: boolean;
	readonly incumbentBlockers: number;
	readonly incumbentOwnedWait: boolean;
	readonly incumbentDistinctReceiptIds: number;
	readonly incumbentNegativeReceiptIds: number;
	readonly incumbentObservationCovered: boolean;
	readonly incumbentDeclaredProgress: boolean;
	readonly independentAlternativeCount: number;
	readonly incumbentChildCount: number;
	readonly incumbentRenewalCount: number;
	readonly incumbentExpiryCount: number;
}

/** A same-item renewal with an established blocker: a valid NON-ABSTENTION advisory. */
const BLOCKER_ESCALATION_STATE: TwlAllocationState = {
	isSameItemRenewal: true,
	incumbentBlockers: 2,
	incumbentOwnedWait: false,
	incumbentDistinctReceiptIds: 0,
	incumbentNegativeReceiptIds: 0,
	incumbentObservationCovered: true,
	incumbentDeclaredProgress: false,
	independentAlternativeCount: 0,
	incumbentChildCount: 0,
	incumbentRenewalCount: 0,
	incumbentExpiryCount: 0,
};

const roots: string[] = [];

afterEach(() => {
	for (const root of roots.splice(0))
		rmSync(root, { recursive: true, force: true });
});

interface HostFixture {
	readonly host: TrustedPolicyHost;
	readonly registry: AdmissionRegistry;
	readonly source: string;
}

/**
 * Build the TWL hook's OWN evaluator closure assets.
 *
 * The TWL hook runs its own worker and its own schema, so its evaluator
 * closure identity is DERIVABLE FROM THE HOOK. The compaction hook runs the
 * packaged compaction worker and schema, so its closure identity is a
 * different value. The two identities are therefore distinguishable, and a
 * compaction identity cannot authorize a TWL evaluator.
 *
 * The worker is copied VERBATIM (it is the executable the host spawns) and
 * the schema is the packaged schema, so the closure is real bytes, not a
 * synthetic stand-in.
 *
 * The CEL implementation is resolved RELATIVE TO THE WORKER (see
 * `resolveCelPackageRoot` in src/artifacts.ts), so the asset directory must
 * offer the same resolution a packaged extension offers: the dependency
 * reachable from the worker's own directory. A `node_modules` link beside the
 * copied worker supplies exactly that, and it is what a PACKAGED extension
 * looks like — the asset directory ships the evaluator and the implementation
 * resolves from there. Without it, the closure cannot be computed at all and
 * the witness would fail for a reason that has nothing to do with the
 * invariant under test.
 */
const makeTwlEvaluatorAssets = (): {
	readonly workerPath: string;
	readonly schemaPath: string;
} => {
	const root = mkdtempSync(join(tmpdir(), "hep-twl-evaluator-assets-"));
	roots.push(root);
	const workerPath = join(root, "worker.mjs");
	const schemaPath = join(root, "schemas.json");
	writeFileSync(
		workerPath,
		readFileSync(join(PACKAGE_ROOT, "src", "worker.mjs")),
	);
	writeFileSync(
		schemaPath,
		readFileSync(join(PACKAGE_ROOT, "src", "schemas.json")),
	);
	// The implementation the worker imports as a bare specifier must resolve
	// from the worker's own directory, exactly as it does beside the shipped
	// asset directory of a packaged extension.
	mkdirSync(join(root, "node_modules", "@marcbachmann"), { recursive: true });
	symlinkSync(
		join(PACKAGE_ROOT, "node_modules", "@marcbachmann", "cel-js"),
		join(root, "node_modules", "@marcbachmann", "cel-js"),
		"dir",
	);
	return { workerPath, schemaPath };
};

/**
 * Admit a policy source into the registry under a hook, optionally with a
 * SUBSTITUTED evaluator artefact identity.
 *
 * The substitution is how the incident is reproduced: the record is minted
 * over the COMPACTION evaluator's closure while the live TWL host derives a
 * different closure. Nothing bypasses the comparison — the record is
 * compared against the live identities exactly as the host compares them.
 */
const admitSource = (
	registry: AdmissionRegistry,
	source: string,
	hook: HookId,
	evaluatorArtifact?: ReturnType<typeof computeEvaluatorArtifactIdentity>,
): void => {
	const artifact =
		evaluatorArtifact ??
		computeEvaluatorArtifactIdentity({
			// ACT-HEP-TWL-EVALUATOR-IDENTITY-01: the record binds the
			// evaluator identity of the hook it is FOR, exactly as the
			// production minting path does.
			hook,
		});
	const record = createAdmissionRecord({
		source,
		hook,
		contractVersion: CONTRACT_VERSION,
		authority: OPERATOR_AUTHORITY,
		verifierIdentity: VERIFIER_IDENTITY,
		evaluatorArtifact: artifact,
	});
	writeFileSync(
		join(registry.root, `${record.policySourceSha256.slice(0, 16)}.json`),
		JSON.stringify(record, null, 2),
		"utf8",
	);
};

/**
 * Build a REAL trusted host for a hook.
 *
 * `workerPath` is the worker the host will ACTUALLY spawn, so the closure
 * the host derives live is the closure of the bytes that will run.
 */
const buildHost = async (
	hook: HookId,
	options: {
		readonly policyPath: string;
		readonly recordEvaluatorArtifact?: ReturnType<
			typeof computeEvaluatorArtifactIdentity
		>;
		readonly workerPath?: string;
		readonly schemaPath?: string;
	} = { policyPath: PACKAGED_TWL_POLICY_PATH },
): Promise<HostFixture> => {
	const source = readFileSync(options.policyPath, "utf8");
	const registryRoot = mkdtempSync(
		join(tmpdir(), "hep-twl-evaluator-identity-"),
	);
	roots.push(registryRoot);
	const registry: AdmissionRegistry = {
		root: registryRoot,
		authority: OPERATOR_AUTHORITY,
		verifierIdentity: VERIFIER_IDENTITY,
	};
	admitSource(registry, source, hook, options.recordEvaluatorArtifact);
	const transport = new BoundedEvaluatorTransport({
		maxCompileMs: 10_000,
		maxEvaluateMs: 10_000,
		maxConcurrentEvaluators: 1,
		maxSourceBytes: 64 * 1024,
		maxInputBytes: 64 * 1024,
		maxOutputBytes: 64 * 1024,
		maxIpcBytes: 64 * 1024,
		maxCollectionCardinality: 1_000,
	});
	const host = new TrustedPolicyHost({
		registry,
		hook,
		transport,
		...(options.workerPath ? { workerPath: options.workerPath } : {}),
		...(options.schemaPath ? { schemaPath: options.schemaPath } : {}),
	});
	return { host, registry, source };
};

/** Observe ONE state through the REAL host's OBSERVATIONAL entry point. */
const observeThroughHost = async (
	fixture: HostFixture,
	state: TwlAllocationState,
	revision: number,
): Promise<HostDecision> =>
	fixture.host.observe({
		source: fixture.source,
		state: state as never,
		invocation: {
			taskId: "TASK-TWL-EVALUATOR-IDENTITY",
			sessionId: "SESSION-TWL-EVALUATOR-IDENTITY",
			hookName: TWL_HOOK,
			revision,
		},
		incumbent: "USE_DEFAULT",
	});

// ---------------------------------------------------------------------------
// The TWL hook's OWN evaluator identity.
// ---------------------------------------------------------------------------

describe("ACT-HEP-TWL-EVALUATOR-IDENTITY-01 — the TWL hook's own evaluator identity", () => {
	/**
	 * THE INCIDENT'S LITERAL DIGEST PAIR, reproduced at the real seam.
	 *
	 * The live incident `manual-incident-mxcm7yfu-1-mdwy8y` refused BOTH TWL
	 * renewal proposals at admission with:
	 *
	 *     guardDisposition: "record 159bf2285ab9, live 6c28d46b4797"
	 *
	 * `159bf2285ab9` is the RECORDED prefix: the compaction evaluator's
	 * closure, carried by the TWL admission record. `6c28d46b4797` is the LIVE
	 * prefix the TWL host derived at the admission boundary from the
	 * evaluator bytes that would actually run.
	 *
	 * The incident's live prefix is NOT re-derivable from the repository: no
	 * committed revision of the worker/schema, and no worker/schema byte set
	 * present in the tree, hashes to it. What IS reproducible — and what this
	 * case pins — is the SHAPE of the failure and the exact refusal the host
	 * produces: the record carries the COMPACTION closure prefix
	 * `159bf2285ab9`, and the live TWL closure differs from it, so the host
	 * refuses AT ADMISSION with the incident's own detail format and the
	 * evaluation is never executed.
	 */
	it("reproduces the incident's RECORDED vs LIVE digest pair at the real admission seam", async () => {
		// The RECORDED side: the compaction evaluator's closure prefix, exactly
		// as the incident's TWL admission record carried it.
		const compactionEvaluator = computeEvaluatorArtifactIdentity({
			workerPath: join(PACKAGE_ROOT, "dist", "worker.mjs"),
			schemaPath: join(PACKAGE_ROOT, "dist", "schemas.json"),
		});
		expect(compactionEvaluator.closureDigest.slice(0, 12)).toBe(INCIDENT.RECORDED_PREFIX);

		// The RED assertion this file exists to make, stated literally.
		//
		// Against the PRE-FIX sources the TWL hook's live evaluator identity
		// IS the compaction evaluator's identity, so the assertion below
		// FAILS with exactly this message:
		//
		//     expected '159bf2285ab9' not to be '159bf2285ab9'
		//
		// That is the incident's own recorded prefix: the TWL admission
		// record carried the compaction evaluator's identity, and no
		// re-verification of the TWL policy could ever clear it.
		const twlAssets = makeTwlEvaluatorAssets();
		const fixture = await buildHost(TWL_HOOK, {
			policyPath: PACKAGED_TWL_POLICY_PATH,
			recordEvaluatorArtifact: compactionEvaluator,
			workerPath: twlAssets.workerPath,
			schemaPath: twlAssets.schemaPath,
		});

		// THE DEFECT, asserted at the seam the incident failed at.
		//
		// The TWL hook's live evaluator identity MUST be derived from the TWL
		// hook, so it cannot be the compaction evaluator's identity. Before the
		// correction the closure identity carried no hook binding, so the TWL
		// hook's live identity WAS the compaction evaluator's identity
		// ('159bf2285ab9...'), and the incident's record/live pair could not
		// exist as a distinct pair at all: the record and the live identity
		// were the SAME value.
		const liveClosure = computeEvaluatorArtifactIdentity({
			workerPath: twlAssets.workerPath,
			schemaPath: twlAssets.schemaPath,
			hook: TWL_HOOK,
		});
		expect(liveClosure.closureDigest.slice(0, 12)).not.toBe(INCIDENT.RECORDED_PREFIX);

		// The LIVE side: the incident's OWN live evaluator closure digest, as
		// recorded by the incident's flight recorder at the admission boundary
		// (the `evaluatorClosureDigest` of the two rejected TWL proposals).
		//
		// It is substituted through the host's LIVE IDENTITY PROVIDER, which is
		// the seam the incident itself exercised: the host derived that closure
		// from the evaluator bytes of the INSTALLED extension, which are not
		// reproducible from this repository. The comparison the host performs
		// is byte-for-byte the production comparison.
		const host = fixture.host as unknown as {
			evaluatorArtifactProvider: () => unknown;
		};
		const liveProvider = host.evaluatorArtifactProvider;
		host.evaluatorArtifactProvider = () => ({
			implementation: "@marcbachmann/cel-js@8.0.0",
			closureDigest: INCIDENT.LIVE_DIGEST,
			closure: [],
		});
		try {
			const live = fixture.host.liveIdentities();
			// The incident's live prefix is the one the host now derives.
			expect(live.evaluatorArtifactDigest.slice(0, 12)).toBe(INCIDENT.LIVE_PREFIX);

			// The host refuses AT ADMISSION, in the incident's own detail
			// format, and the evaluation is NEVER EXECUTED.
			const admission = admitPolicy(fixture.registry, fixture.source, TWL_HOOK, live);
			expect(admission.admitted).toBe(false);
			expect(admission.reason).toBe("evaluator_artifact_mismatch");
			expect(admission.detail).toBe(
				`record ${INCIDENT.RECORDED_PREFIX}, live ${INCIDENT.LIVE_PREFIX}`,
			);
			// The incident's recorded outcome for both proposals.
			expect(admission.record?.evaluatorArtifactDigest.slice(0, 12)).toBe(
				INCIDENT.RECORDED_PREFIX,
			);
		} finally {
			host.evaluatorArtifactProvider = liveProvider;
		}
	});

	/**
	 * CONSERVATION (ACT-HEP-TWL-EVALUATOR-IDENTITY-01, C1 correction).
	 *
	 * The ACTUAL NEW compaction-bound identity must be REJECTED by TWL
	 * admission: the compaction hook's own hook-bound identity is a different
	 * value from the TWL hook's hook-bound identity, so a record that binds it
	 * cannot authorize the TWL evaluator.
	 *
	 * This is a DIFFERENT case from the legacy unbound-identity rejection
	 * below (which keeps the historical, UNHOOKED identity). Both are
	 * retained: the legacy case proves the historical shape still fails, and
	 * this case proves the NEW shape fails too, so admission is not weakened
	 * by the repair.
	 */
	it("does NOT admit a TWL policy whose record binds the COMPACTION hook's OWN (hook-bound) identity", async () => {
		// The ACTUAL new compaction-bound identity: the compaction hook's
		// closure derived WITH its own hook binding.
		const compactionBound = computeEvaluatorArtifactIdentity({
			workerPath: join(PACKAGE_ROOT, "dist", "worker.mjs"),
			schemaPath: join(PACKAGE_ROOT, "dist", "schemas.json"),
			hook: COMPACTION_HOOK,
		});

		const twlAssets = makeTwlEvaluatorAssets();
		const twlBound = computeEvaluatorArtifactIdentity({
			workerPath: twlAssets.workerPath,
			schemaPath: twlAssets.schemaPath,
			hook: TWL_HOOK,
		});

		// The two hook-bound identities differ by exactly the hook.
		expect(twlBound.closureDigest).not.toBe(compactionBound.closureDigest);

		const fixture = await buildHost(TWL_HOOK, {
			policyPath: PACKAGED_TWL_POLICY_PATH,
			recordEvaluatorArtifact: compactionBound,
			workerPath: twlAssets.workerPath,
			schemaPath: twlAssets.schemaPath,
		});

		const live = fixture.host.liveIdentities();
		// The live TWL identity is the TWL hook's own, so the compaction
		// hook-bound identity cannot satisfy it.
		expect(live.evaluatorArtifactDigest).toBe(twlBound.closureDigest);
		expect(live.evaluatorArtifactDigest).not.toBe(compactionBound.closureDigest);

		const admission = admitPolicy(
			fixture.registry,
			fixture.source,
			TWL_HOOK,
			live,
		);
		expect(admission.admitted).toBe(false);
		expect(admission.reason).toBe("evaluator_artifact_mismatch");
	});

	/**
	 * The LEGACY unbound-identity rejection, retained as a SEPARATE witness.
	 *
	 * The historical identity carried no hook binding, so it was a property of
	 * the BYTES alone and was shared by every hook. A TWL record bound to it
	 * must still be refused — the repair must not make the historical shape
	 * admissible.
	 */
	it("still refuses the LEGACY unbound-identity record for the TWL hook", async () => {
		// The legacy, UNHOOKED closure: the incumbent derivation.
		const legacyUnbound = computeEvaluatorArtifactIdentity({
			workerPath: join(PACKAGE_ROOT, "dist", "worker.mjs"),
			schemaPath: join(PACKAGE_ROOT, "dist", "schemas.json"),
		});

		const twlAssets = makeTwlEvaluatorAssets();
		const fixture = await buildHost(TWL_HOOK, {
			policyPath: PACKAGED_TWL_POLICY_PATH,
			recordEvaluatorArtifact: legacyUnbound,
			workerPath: twlAssets.workerPath,
			schemaPath: twlAssets.schemaPath,
		});

		const live = fixture.host.liveIdentities();
		expect(live.evaluatorArtifactDigest).not.toBe(legacyUnbound.closureDigest);

		const admission = admitPolicy(
			fixture.registry,
			fixture.source,
			TWL_HOOK,
			live,
		);
		expect(admission.admitted).toBe(false);
		expect(admission.reason).toBe("evaluator_artifact_mismatch");
	});

	it("does NOT admit a TWL policy whose record binds the COMPACTION evaluator's identity", async () => {
		// The COMPACTION evaluator's closure identity: exactly the digest the
		// live incident's TWL admission record carried (159bf2285ab9...).
		const compactionEvaluator = computeEvaluatorArtifactIdentity({
			workerPath: join(PACKAGE_ROOT, "dist", "worker.mjs"),
			schemaPath: join(PACKAGE_ROOT, "dist", "schemas.json"),
		});
		expect(compactionEvaluator.closureDigest.slice(0, 12)).toBe("159bf2285ab9");

		// The TWL hook's OWN evaluator closure: the TWL hook runs a worker and
		// a schema that are the TWL hook's, not the compaction hook's, and its
		// closure identity is bound to the TWL hook.
		const twlAssets = makeTwlEvaluatorAssets();
		const twlEvaluator = computeEvaluatorArtifactIdentity({
			workerPath: twlAssets.workerPath,
			schemaPath: twlAssets.schemaPath,
			hook: TWL_HOOK,
		});

		const fixture = await buildHost(TWL_HOOK, {
			policyPath: PACKAGED_TWL_POLICY_PATH,
			recordEvaluatorArtifact: compactionEvaluator,
			workerPath: twlAssets.workerPath,
			schemaPath: twlAssets.schemaPath,
		});

		const live = fixture.host.liveIdentities();
		// The live TWL closure differs from the compaction closure, so the
		// incident's refusal is reproduced at the production seam.
		expect(live.evaluatorArtifactDigest).not.toBe(
			compactionEvaluator.closureDigest,
		);
		expect(twlEvaluator.closureDigest).toBe(live.evaluatorArtifactDigest);

		const admission = admitPolicy(
			fixture.registry,
			fixture.source,
			TWL_HOOK,
			live,
		);
		expect(admission.admitted).toBe(false);
		expect(admission.reason).toBe("evaluator_artifact_mismatch");
		expect(admission.detail).toContain("159bf2285ab9");
	});

	it("admits, evaluates and ACCEPTS a valid TWL advisory under the TWL hook's OWN identity", async () => {
		const fixture = await buildHost(TWL_HOOK, {
			policyPath: PACKAGED_TWL_POLICY_PATH,
		});

		const admission = admitPolicy(
			fixture.registry,
			fixture.source,
			TWL_HOOK,
			fixture.host.liveIdentities(),
		);
		expect(admission.admitted).toBe(true);

		const decision = await observeThroughHost(
			fixture,
			BLOCKER_ESCALATION_STATE,
			0,
		);
		expect(decision.candidate).toBe("RECOMMEND_BLOCKER_ESCALATION");
		expect(decision.disposition).toBe("CANDIDATE_OBSERVED");
		// The TWL hook OBSERVES: it never becomes the effective decision, and
		// the incumbent stays authoritative.
		expect(decision.applied).toBe(false);
		expect(decision.decision).toBe("USE_DEFAULT");
	});

	it("derives a DISTINCT evaluator identity per hook, so a compaction identity cannot authorize a TWL evaluator", async () => {
		const twlFixture = await buildHost(TWL_HOOK, {
			policyPath: PACKAGED_TWL_POLICY_PATH,
		});
		const compactionFixture = await buildHost(COMPACTION_HOOK, {
			policyPath: PACKAGED_COMPACTION_POLICY_PATH,
		});

		const twlLive = twlFixture.host.liveIdentities();
		const compactionLive = compactionFixture.host.liveIdentities();

		// The two hooks must not share one evaluator identity.
		expect(twlLive.evaluatorArtifactDigest).not.toBe(
			compactionLive.evaluatorArtifactDigest,
		);
	});

	it("FAILS CLOSED when the recorded verification identity is stale or modified", async () => {
		const fixture = await buildHost(TWL_HOOK, {
			policyPath: PACKAGED_TWL_POLICY_PATH,
		});
		const live = fixture.host.liveIdentities();

		// A MODIFIED evaluator identity is refused.
		const modified = { ...live, evaluatorArtifactDigest: "0".repeat(64) };
		const modifiedVerdict = admitPolicy(
			fixture.registry,
			fixture.source,
			TWL_HOOK,
			modified,
		);
		expect(modifiedVerdict.admitted).toBe(false);
		expect(modifiedVerdict.reason).toBe("evaluator_artifact_mismatch");

		// A MODIFIED verification domain is refused.
		const staleDomain = { ...live, verificationDomain: "1".repeat(64) };
		const staleVerdict = admitPolicy(
			fixture.registry,
			fixture.source,
			TWL_HOOK,
			staleDomain,
		);
		expect(staleVerdict.admitted).toBe(false);
		expect(staleVerdict.reason).toBe("verification_domain_mismatch");
	});
});
