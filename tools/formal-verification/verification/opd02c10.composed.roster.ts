/**
 * ACT-CLINEMM-OPD-02-C10 — bounded OPD02 composed-proof family roster.
 *
 * ONE typed subject, ONE frozen ORDERED phase roster and ONE committed whole-file
 * source-input closure for the OPD02 C10 composed qualification. Nothing here
 * asserts CURRENT and nothing here mints acceptance: the incumbent status
 * authority decides CURRENT from a genuinely executed, independently accepted
 * receipt.
 *
 * QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE; EXISTING_FORMAL_MODEL_DELTA=NONE.
 * No frozen model, no production source and no C7/C8/C9 qualification byte is
 * edited by this family. The legacy `vtk-target.opd01-canonical-adversarial-gate`
 * registration stays explicitly unbound (`binding: { kind: "none" }`).
 */

/** The ACT that owns this qualification family. */
export const OPD02_C10_COMPOSED_ACT_ID =
	"ACT-CLINEMM-OPD-02-C10-LOCKED-TOOLCHAIN-DRIFT-NATIVE-REGISTRATION-AND-CURRENT-CLOSURE-01";

/** The ACT that owns a FRESH write of this family's receipt. */
export const OPD02_C10_COMPOSED_EXECUTION_OWNER_ACT_ID = OPD02_C10_COMPOSED_ACT_ID;

/** The narrow typed composed subject id enrolled in the native registry. */
export const OPD02_C10_COMPOSED_SUBJECT_ID = "opd02c10.canonical-adversarial-gate";

/** The exact declared qualification scope. */
export const OPD02_C10_COMPOSED_SCOPE = "OPD02C10_LOCKED_TOOLCHAIN_DRIFT_NATIVE_QUALIFICATION";

export const OPD02_C10_COMPOSED_RECEIPT_SCHEMA = "OPD02C10_COMPOSED_PROOF_RECEIPT";
export const OPD02_C10_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0";

/**
 * The ONE authoritative ORDERED phase roster. Order is load-bearing: the C10
 * validator refuses a receipt whose recorded phases are not this exact
 * sequence (no omission, duplication, extra member or permutation).
 *
 *  TRUSTED_COMPILED_CORRESPONDENCE — trusted compiled policy+transport oracle,
 *    the complete C9/C10 raw pair, the real production-seam observation and the
 *    pure comparator (56 policy ids / 137 fields, 19 strict, 12 semantic,
 *    9 wrapper, 25 additive + 3 length).
 *  BINDING_DRIFT_CONTROLS — the frozen C9 byte-level drift corpus (14 arms) plus
 *    the admitted native boundary controls.
 *  PROOF_VERIFY / PROOF_AUDIT — fresh per-file pinned Dafny verify AND audit over
 *    the whole transitive closure, with assumption closure.
 *  PROOF_MUTANTS — the affected proof-level mutants with exact byte restore.
 *  EXECUTABLE_MUTANTS — affected executable/control/transport mutations through
 *    the real complete dispatcher with exact restore and replay.
 *  CTX_OWNER_CONSUME — independently admitted external CTX owner segment /
 *    composed closure and owning conservation.
 *  NATIVE_SCOPED_PASS — the scoped native PASS with A02 source admission and
 *    AFV freshness from the real bound gate.
 */
export const OPD02_C10_COMPOSED_PHASE_ROSTER = [
	"TRUSTED_COMPILED_CORRESPONDENCE",
	"BINDING_DRIFT_CONTROLS",
	"PROOF_VERIFY",
	"PROOF_AUDIT",
	"PROOF_MUTANTS",
	"EXECUTABLE_MUTANTS",
	"CTX_OWNER_CONSUME",
	"NATIVE_SCOPED_PASS",
] as const;

export type Opd02C10ComposedPhaseId = (typeof OPD02_C10_COMPOSED_PHASE_ROSTER)[number];

/** The FINAL phase, executed by the independent validator only. */
export const OPD02_C10_FINAL_PHASE_ID = "FINAL_COMPOSED_QUALIFICATION";

/** The ACT-owned, confined evidence root every receipt artefact lives under. */
export const OPD02_C10_COMPOSED_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-OPD-02-C10-LOCKED-TOOLCHAIN-DRIFT-NATIVE-REGISTRATION-AND-CURRENT-CLOSURE-01";

export const OPD02_C10_COMPOSED_RECEIPT_FILENAME = "campaign-receipt.json";

export const OPD02_C10_COMPOSED_ENTRYPOINT =
	"tools/formal-verification/verification/opd02c10.composed.campaign.ts";

export interface Opd02C10SourceInput {
	readonly path: string;
	readonly role: string;
}

/**
 * The committed whole-file closure this family binds. Every entry is a COMMITTED
 * file, so the incumbent closure check observes all of them (no gitignored
 * artifact is recorded here — a gitignored build product would be unobservable
 * and would force INCOMPLETE).
 */
export const OPD02_C10_COMPOSED_SOURCE_INPUTS: readonly Opd02C10SourceInput[] = [
	// --- frozen formal model and harnesses (never edited by C10) ---
	{ path: "tools/formal-verification/verification/opd02.pause-authority.dfy", role: "proof-model" },
	{
		path: "tools/formal-verification/verification/opd02c1.compiled-oracle.harness.dfy",
		role: "proof-harness-c1",
	},
	{ path: "tools/formal-verification/verification/opd02c4.transport.dfy", role: "proof-model-transport" },
	{
		path: "tools/formal-verification/verification/opd02c6.transport.harness.dfy",
		role: "proof-harness-c6",
	},
	// --- frozen C7/C8/C9 qualification sources (imported, never edited) ---
	{ path: "tools/formal-verification/verification/opd02c7.semantic-oracle.ts", role: "qualification-c7" },
	{
		path: "tools/formal-verification/verification/opd02c7.trusted-invocation.ts",
		role: "qualification-c7",
	},
	{
		path: "tools/formal-verification/verification/opd02c8.trusted-invocation.ts",
		role: "qualification-c8",
	},
	{ path: "tools/formal-verification/verification/opd02c9.receipt-binding.ts", role: "qualification-c9" },
	{
		path: "tools/formal-verification/verification/opd02c9.trusted-invocation.ts",
		role: "qualification-c9",
	},
	{ path: "tools/formal-verification/verification/opd02c9.controls.ts", role: "qualification-c9" },
	{ path: "tools/formal-verification/verification/opd02c9.replay.ts", role: "qualification-c9" },
	{ path: "tools/formal-verification/verification/opd02c9.drift-controls.ts", role: "drift-corpus" },
	// --- this family ---
	{ path: "tools/formal-verification/verification/opd02c10.composed.roster.ts", role: "family-roster" },
	{ path: "tools/formal-verification/verification/opd02c10.composed.campaign.ts", role: "family-campaign" },
	{ path: "tools/formal-verification/status/opd02c10.composed.receipt.ts", role: "receipt-parser" },
	{ path: "tools/formal-verification/status/composed-proof-family.ts", role: "family-adapter-registry" },
	{ path: "tools/formal-verification/status/registrations.ts", role: "status-registrations" },
	// --- pinned toolchain manifests ---
	{ path: "tools/formal-verification/flake.lock", role: "toolchain-lock" },
	{ path: "tools/formal-verification/flake.nix", role: "toolchain-flake" },
	{ path: "tools/formal-verification/package.json", role: "toolchain-package" },
	{ path: "tools/formal-verification/package-lock.json", role: "toolchain-lockfile" },
	{ path: "tools/formal-verification/qualify.sh", role: "native-gate" },
];
