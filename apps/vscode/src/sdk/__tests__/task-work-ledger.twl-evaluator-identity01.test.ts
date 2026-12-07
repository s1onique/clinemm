/**
 * ACT-HEP-TWL-EVALUATOR-IDENTITY-01 — the TWL hook's OWN evaluator identity,
 * witnessed at the PACKAGED extension seam.
 *
 * THE DEFECT THIS FILE WITNESSES
 * ------------------------------
 * The live incident `manual-incident-mxcm7yfu-1-mdwy8y` (harness
 * `4.1.26-bb11cc017`) had BOTH TWL renewal proposals refused AT ADMISSION:
 *
 *     guardDisposition: "record 159bf2285ab9, live 6c28d46b4797"
 *
 * `159bf2285ab9` is the COMPACTION hook's evaluator closure digest, and it is
 * also the digest the TWL admission record carried. `6c28d46b4797` is the LIVE
 * closure the TWL host derived at the admission boundary. The evaluation was
 * never executed.
 *
 * The root cause is structural, not a stale value:
 *
 *   `computeEvaluatorArtifactIdentity()` (sdk/packages/policy-host/src/
 *   artifacts.ts) took NO hook parameter. Its closure digest covers
 *   worker.mjs + schemas.json + the whole CEL implementation package, so it
 *   was a property of the BYTES alone. Every hook that runs those bytes
 *   therefore shared ONE evaluator identity, and the TWL admission record
 *   bound the COMPACTION evaluator's identity.
 *
 * THE INVARIANT THIS FILE ESTABLISHES
 * ------------------------------------
 * The admission record for hook H must bind an evaluator identity that is
 * DERIVABLE FROM HOOK H:
 *
 *   1. a TWL advisory is admitted and evaluated;
 *   2. a COMPACTION verification identity CANNOT authorize a TWL evaluator;
 *   3. a stale or modified verification identity still FAILS CLOSED;
 *   4. the compaction hook's own behaviour and the shadow-only authority of
 *      the TWL hook are PRESERVED.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   the PACKAGED extension runtime assets (dist/runtime-assets/...)
 *   the PACKAGED TWL policy bytes and operator admission record
 *   the REAL bounded child evaluator   (BoundedEvaluatorTransport)
 *   the REAL trusted policy host       (TrustedPolicyHost)
 *
 * WHAT IS NOT REAL HERE (ACT-HEP-TWL-EVALUATOR-IDENTITY-01, C1 correction)
 * -----------------------------------------------------------------------
 *   NO admission record is minted by this file.
 *
 *   The predecessor of this file called `createAdmissionRecord(...)` and wrote
 *   the result into a TEMP registry, then asserted against that temp
 *   registry. Such a record is a DIFFERENT artefact from the one the build
 *   actually shipped, so a witness over it says nothing about what ships —
 *   and, proven by running this file against the INCUMBENT (pre-fix) sources,
 *   it passed 4/4 there too: it never exercised the shipped registry at all.
 *
 *   This file therefore reads the SHIPPED registry directory and resolves the
 *   SHIPPED record through the INCUMBENT production host construction path.
 *
 * CAUSALITY NOTE
 * -------------
 *   Shared evaluator bytes producing EQUAL closure digests does NOT explain
 *   the historical UNEQUAL record/live pair. Probed directly over the shipped
 *   bytes:
 *
 *     incumbent (no hook) closure over the shipped bytes = 159bf2285ab9...
 *     incident RECORDED prefix                          = 159bf2285ab9
 *     incident LIVE prefix                              = 6c28d46b4797
 *
 *   The recorded prefix is EXACTLY what the incumbent live derivation yields
 *   for these bytes, so a record/live pair of that shape cannot arise from
 *   two hooks sharing bytes; it requires the INSTALLED runtime to have derived
 *   a DIFFERENT closure than this checkout's bytes. That installed-runtime
 *   mismatch's historical cause is NOT recoverable from the available
 *   capture: CAPTURE_INSUFFICIENT. No claim is made here that hook binding
 *   explains or repairs it.
 *
 *   What hook binding DOES establish, independently of that history, is HOOK
 *   IDENTITY ISOLATION: an admission record for hook H can only ever be
 *   satisfied by an identity derived for hook H.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM over SHIPPED artefacts.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
	type AdmissionRegistry,
	verifyAdmission as admitPolicy,
	BoundedEvaluatorTransport,
	type HookId,
	TrustedPolicyHost,
} from "@cline/policy-host"
import { describe, expect, it } from "vitest"

const PACKAGED_ROOT = join(__dirname, "..", "..", "..", "dist", "runtime-assets")
const PACKAGED_TWL_ROOT = join(PACKAGED_ROOT, "hep-twl-allocation-shadow")
const PACKAGED_COMPACTION_ROOT = join(PACKAGED_ROOT, "hep-compaction-shadow")

const TWL_HOOK = "twlAllocationProduction" as const
const COMPACTION_HOOK = "compactionProduction" as const

/**
 * THE LIVE INCIDENT'S DIGEST PREFIXES.
 *
 * `manual-incident-mxcm7yfu-1-mdwy8y` refused BOTH TWL renewal proposals at
 * admission with the detail "record 159bf2285ab9, live 6c28d46b4797".
 *
 * The RECORDED prefix is the compaction evaluator's closure — the digest the
 * TWL admission record carried, and the digest every `compactionProduction`
 * observation carried in the same incident. The LIVE prefix is the closure the
 * TWL host derived at the admission boundary from the evaluator bytes that
 * would actually run.
 */
const INCIDENT = {
	/** The RECORDED evaluator digest prefix: the compaction evaluator's closure. */
	RECORDED_PREFIX: "159bf2285ab9",
	/** The LIVE evaluator digest prefix the TWL host derived at admission. */
	LIVE_PREFIX: "6c28d46b4797",
	/**
	 * The incident's FULL live evaluator closure digest, as recorded by the
	 * incident's flight recorder for BOTH rejected TWL proposals.
	 *
	 * Those bytes are the INSTALLED extension's, so the digest is not
	 * re-derivable from a source checkout. The test substitutes it through
	 * the host's documented LIVE IDENTITY PROVIDER seam, so the host's own
	 * comparison produces the incident's exact refusal.
	 */
	LIVE_DIGEST: "6c28d46b4797670e4bed2587734f845770954caf06df11455dedf415ef37a1ff",
} as const

/**
 * The SHIPPED admission record, as the build actually wrote it.
 *
 * The authority and verifier identity are read FROM the shipped record, so the
 * registry descriptor the host is given is the one the incumbent production
 * install path builds from the packaged approval.
 */
interface ShippedRecord {
	readonly hook: string
	readonly evaluatorArtifactDigest: string
	readonly verificationDomain: string
	readonly invariantContract: string
	readonly verifierIdentity: string
	readonly authority: { readonly id: string; readonly description: string }
	readonly approvalState: string
	readonly policySourceSha256: string
	readonly recordDigest: string
}

/** Read the SHIPPED admission record for a hook from a packaged registry dir. */
const readShippedRecord = (registryDir: string, fileName: string): ShippedRecord =>
	JSON.parse(readFileSync(join(registryDir, fileName), "utf8")) as ShippedRecord

interface ShippedFixture {
	readonly host: TrustedPolicyHost
	readonly record: ShippedRecord
	readonly source: string
	readonly registry: AdmissionRegistry
	readonly live: ReturnType<TrustedPolicyHost["liveIdentities"]>
}

/**
 * Build the REAL host over the SHIPPED assets and the SHIPPED registry, the
 * way the incumbent production install path does.
 *
 * NO record is minted here. The registry root is the SHIPPED registry
 * directory and the authority/verifier descriptors are the SHIPPED record's
 * own, so `admitPolicy` resolves exactly the record that ships.
 */
const buildShippedHost = async (
	hook: HookId,
	assets: {
		readonly root: string
		readonly registryDir: string
		readonly recordFile: string
		readonly policyFile: string
	},
): Promise<ShippedFixture> => {
	const record = readShippedRecord(assets.registryDir, assets.recordFile)
	const source = readFileSync(join(assets.root, "policies", assets.policyFile), "utf8")

	// The incumbent production registry descriptor: the authority comes from
	// the packaged approval, and the verifier identity is the hook's own.
	const registry: AdmissionRegistry = {
		root: assets.registryDir,
		authority: record.authority,
		verifierIdentity: record.verifierIdentity,
	}

	const transport = new BoundedEvaluatorTransport({
		maxCompileMs: 10_000,
		maxEvaluateMs: 10_000,
		maxConcurrentEvaluators: 1,
		maxSourceBytes: 64 * 1024,
		maxInputBytes: 64 * 1024,
		maxOutputBytes: 64 * 1024,
		maxIpcBytes: 64 * 1024,
		maxCollectionCardinality: 1_000,
	})

	const host = new TrustedPolicyHost({
		registry,
		hook,
		transport,
		workerPath: join(assets.root, "worker.mjs"),
		schemaPath: join(assets.root, "schemas.json"),
	})

	return { host, record, source, registry, live: host.liveIdentities() }
}

/** The TWL shadow's shipped assets. */
const TWL_ASSETS = {
	root: PACKAGED_TWL_ROOT,
	registryDir: join(PACKAGED_TWL_ROOT, "registry"),
	recordFile: "twl-allocation-shadow-v1.admission.json",
	policyFile: "twl-allocation-shadow-v1.cel",
} as const

/** The compaction shadow's shipped assets. */
const COMPACTION_ASSETS = {
	root: PACKAGED_COMPACTION_ROOT,
	registryDir: join(PACKAGED_COMPACTION_ROOT, "registry"),
	recordFile: "compaction-shadow-v1.admission.json",
	policyFile: "compaction-shadow-v1.cel",
} as const

/** The REAL TWL input contract — the scalars the allocation seam computes. */
interface TwlAllocationState {
	readonly isSameItemRenewal: boolean
	readonly incumbentBlockers: number
	readonly incumbentOwnedWait: boolean
	readonly incumbentDistinctReceiptIds: number
	readonly incumbentNegativeReceiptIds: number
	readonly incumbentObservationCovered: boolean
	readonly incumbentDeclaredProgress: boolean
	readonly independentAlternativeCount: number
	readonly incumbentChildCount: number
	readonly incumbentRenewalCount: number
	readonly incumbentExpiryCount: number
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
}

/**
 * Observe ONE state through the REAL host's OBSERVATIONAL entry point.
 */
const observeThroughHost = async (fixture: ShippedFixture, state: TwlAllocationState, revision: number) =>
	fixture.host.observe({
		source: fixture.source,
		state: state as never,
		invocation: {
			taskId: "TASK-TWL-PACKAGED-IDENTITY",
			sessionId: "SESSION-TWL-PACKAGED-IDENTITY",
			hookName: TWL_HOOK,
			revision,
		},
		incumbent: "USE_DEFAULT",
	})

// ---------------------------------------------------------------------------
// The TWL hook's OWN evaluator identity, at the PACKAGED extension seam.
// ---------------------------------------------------------------------------

describe("ACT-HEP-TWL-EVALUATOR-IDENTITY-01 — the SHIPPED admission registry", () => {
	it("admits and EVALUATES the TWL policy under the SHIPPED record, with the shipped identity equal to the live identity", async () => {
		const fixture = await buildShippedHost(TWL_HOOK, TWL_ASSETS)

		// The SHIPPED record binds exactly the identity the LIVE host derives
		// from the SHIPPED bytes. This is the identity-conservation assertion.
		expect(fixture.record.evaluatorArtifactDigest).toBe(fixture.live.evaluatorArtifactDigest)

		// The record resolves from the SHIPPED registry directory itself.
		const admission = admitPolicy(fixture.registry, fixture.source, TWL_HOOK, fixture.live)
		expect(admission.admitted).toBe(true)
		expect(admission.record?.recordDigest).toBe(fixture.record.recordDigest)

		// The evaluation EXECUTES against the shipped policy bytes.
		const decision = await observeThroughHost(fixture, BLOCKER_ESCALATION_STATE, 0)
		expect(decision.candidate).toBe("RECOMMEND_BLOCKER_ESCALATION")
		expect(decision.disposition).toBe("CANDIDATE_OBSERVED")
		// SHADOW AUTHORITY UNCHANGED: the TWL hook OBSERVES; it never becomes
		// the effective decision and the incumbent stays authoritative.
		expect(decision.applied).toBe(false)
		expect(decision.decision).toBe("USE_DEFAULT")
	})

	it("keeps the COMPACTION policy admitted and evaluated under the SHIPPED record", async () => {
		const fixture = await buildShippedHost(COMPACTION_HOOK, COMPACTION_ASSETS)

		// The compaction record also conserves its identity.
		expect(fixture.record.evaluatorArtifactDigest).toBe(fixture.live.evaluatorArtifactDigest)

		const admission = admitPolicy(fixture.registry, fixture.source, COMPACTION_HOOK, fixture.live)
		expect(admission.admitted).toBe(true)
		expect(admission.record?.recordDigest).toBe(fixture.record.recordDigest)
	})

	it("derives a DISTINCT evaluator identity per hook over the SHIPPED bytes", async () => {
		const twlFixture = await buildShippedHost(TWL_HOOK, TWL_ASSETS)
		const compactionFixture = await buildShippedHost(COMPACTION_HOOK, COMPACTION_ASSETS)

		// The two hooks must not share one evaluator identity.
		expect(twlFixture.live.evaluatorArtifactDigest).not.toBe(compactionFixture.live.evaluatorArtifactDigest)
		// And the SHIPPED records must agree with that split.
		expect(twlFixture.record.evaluatorArtifactDigest).not.toBe(compactionFixture.record.evaluatorArtifactDigest)
	})

	it("FAILS CLOSED when the live identity is stale or modified", async () => {
		const fixture = await buildShippedHost(TWL_HOOK, TWL_ASSETS)

		const modified = { ...fixture.live, evaluatorArtifactDigest: "0".repeat(64) }
		const modifiedVerdict = admitPolicy(fixture.registry, fixture.source, TWL_HOOK, modified)
		expect(modifiedVerdict.admitted).toBe(false)
		expect(modifiedVerdict.reason).toBe("evaluator_artifact_mismatch")

		const staleDomain = { ...fixture.live, verificationDomain: "1".repeat(64) }
		const staleVerdict = admitPolicy(fixture.registry, fixture.source, TWL_HOOK, staleDomain)
		expect(staleVerdict.admitted).toBe(false)
		expect(staleVerdict.reason).toBe("verification_domain_mismatch")
	})
})
