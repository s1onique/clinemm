/**
 * ACT-CLINEMM-IEBC-01-C9-C1 — the ONE frozen, repository-owned IEBC composed
 * qualification roster (the SIXTH native composed-proof family).
 *
 * Everything in this module is a FIXED declaration that the campaign executes
 * verbatim and the independent typed receipt validator re-derives from the
 * actual evidence bytes: the phase roster, the scoped Q suite roster, the
 * formal targets, the 19 semantic mutant variants, the 27 frozen X
 * correspondence keys and the 3 real production adverse variants.
 *
 * Nothing here is output-derived: no case list is pruned by inspecting a
 * producer, oracle or mutant result.
 *
 * DEVELOPMENT-ONLY, READ-ONLY. No mutation, no scheduler, no runtime dependency.
 */

/**
 * ACT-CLINEMM-IEBC-01-C9-C2 — the narrow, explicitly authorized transition of
 * the existing IEBC composed-family owner to THIS act. The subject id, scope,
 * receipt schema, entrypoint, phases and the 27/19/3 rosters are UNCHANGED;
 * only the execution owner / confined evidence root moved. Prior C9-C1 never
 * produced an accepted IEBC receipt, so no historical accepted read context
 * exists (its w0/w1 evidence stays read-only custody).
 */
export const IEBC01_C9_COMPOSED_ACT_ID =
	"ACT-CLINEMM-IEBC-01-C9-C3-COLLECTOR-TO-ORACLE-EXECUTION-BINDING-AND-NATIVE-CURRENT-RENEWAL-01" as const;

/**
 * ACT-CLINEMM-IEBC-01-C9-C3 — the ONE EXACT historical accepted baseline the
 * fresh C9-C3 execution identity supersedes.
 *
 * C9-C2 is now a REAL accepted predecessor (unlike C9-C1). Rebinding the fresh
 * execution owner must not reinterpret that incumbent acceptance under the NEW
 * write identity: it is READ, for provenance/supersession only, under its own
 * exact tuple (acceptance id, accepting act, that act's own confined evidence
 * root and the exact bound execution commit/tree). It is NEVER a fresh write
 * root, NEVER satisfies the collector-bound candidate schema, and never falls
 * back to the fresh identity. The historical receipt itself stays byte-exact.
 */
export const IEBC01_C9_AUTHORIZED_HISTORICAL_READ_CONTEXTS = [
	{
		acceptanceId: "ACC-CQ03-IEBC01-C9-COMPOSED-02ff0fb767e3",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-IEBC-01-C9-C2-EXECUTABLE-CORRESPONDENCE-INTEGRITY-AND-NATIVE-CURRENT-CLOSURE-01",
		executionOwnerAct:
			"ACT-CLINEMM-IEBC-01-C9-C2-EXECUTABLE-CORRESPONDENCE-INTEGRITY-AND-NATIVE-CURRENT-CLOSURE-01",
		qualifiedSubjectCommit: "d837fa39c7428b348c4e84f2b8399ae55da72e5e",
		qualifiedSubjectTree: "7baf065226f5aed3c1077ae103508301a2693bfd",
	},
] as const;

/** Confined ACT-owned evidence root the invocation root must stay inside. */
export const IEBC01_C9_COMPOSED_EVIDENCE_ROOT = `.factory/evidence/${IEBC01_C9_COMPOSED_ACT_ID}` as const;

/** The ONE IEBC native composed subject id. */
export const IEBC01_C9_COMPOSED_SUBJECT_ID = "iebc01.c9.composed" as const;

export const IEBC01_C9_COMPOSED_SCOPE =
	"IEBC01_C9_COMPOSED_SOURCE_QUALIFICATION" as const;

export const IEBC01_C9_COMPOSED_RECEIPT_SCHEMA =
	"IEBC01_C9_COMPOSED_QUALIFICATION_RECEIPT" as const;
export const IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0" as const;
export const IEBC01_C9_COMPOSED_RECEIPT_FILENAME =
	"campaign-receipt.json" as const;

/** This act owns its own fresh execution identity. */
export const IEBC01_C9_COMPOSED_EXECUTION_OWNER_ACT_ID =
	IEBC01_C9_COMPOSED_ACT_ID;

export const IEBC01_C9_COMPOSED_ENTRYPOINT =
	"tools/formal-verification/verification/iebc01c9c1.composed.campaign.ts" as const;

/** The EXACT fixed phase roster (order is part of the contract). */
export const IEBC01_C9_COMPOSED_PHASE_ROSTER = [
	"Q",
	"F",
	"M",
	"X",
	"ADVERSE",
] as const;

export type Iebc01C9ComposedPhaseId =
	(typeof IEBC01_C9_COMPOSED_PHASE_ROSTER)[number];

export const IEBC01_C9_FINAL_PHASE_ID =
	"FINAL_COMPOSED_QUALIFICATION" as const;

/** Every recorded child command of a passing phase must exit 0. */
export const IEBC01_C9_PHASE_EXPECTED_EXIT: Readonly<
	Record<Iebc01C9ComposedPhaseId, number>
> = {
	Q: 0,
	F: 0,
	M: 0,
	X: 0,
	ADVERSE: 0,
};

/**
 * Fixed expected child-command count per phase. Q runs one child vitest
 * invocation per scoped suite; F runs verify(model), verify(c3 import),
 * verify(harness), audit and the compiled-oracle build; M runs the mutant
 * campaign; X runs the producer collector, the oracle build, the 27 oracle
 * executions, the comparator and the negatives; ADVERSE runs the three real
 * production mutant variants plus the native acceptance negatives.
 */
export const IEBC01_C9_FORMAL_TARGETS = {
	model: "tools/formal-verification/verification/iebc01c6.exact-subject.model.dfy",
	modelImport:
		".factory/evidence/ACT-CLINEMM-IEBC-01-C3-EXACT-BUDGET-AUTHORITY-AND-FORMAL-QUALIFICATION-CLOSURE-01/w4/iebc01c3.model.dfy",
	harnessC6:
		"tools/formal-verification/verification/iebc01c6.oracle.harness.dfy",
	harnessC7:
		"tools/formal-verification/verification/iebc01c7.oracle.harness.dfy",
	mutants:
		"tools/formal-verification/verification/iebc01c6.semantic-mutants.ts",
} as const;

/** The exact 19 deduplicated semantic mutant variants (never pruned). */
export const IEBC01_C9_MUTANT_VARIANTS = [
	"M01a",
	"M01b",
	"M01c",
	"M01d",
	"M02",
	"M03",
	"M03b",
	"M04",
	"M05",
	"M05b",
	"M05c",
	"M05d",
	"M06a",
	"M06b",
	"M06c",
	"M06d",
	"M07",
	"M07b",
	"M07c",
] as const;

export const IEBC01_C9_MUTANT_VARIANT_COUNT =
	IEBC01_C9_MUTANT_VARIANTS.length;

/** The frozen external X roster artifact (committed, never regenerated). */
export const IEBC01_C9_X_ROSTER_PATH =
	"tools/formal-verification/verification/iebc01c7.x.roster.json" as const;

/** The exact 27 frozen X correspondence keys. */
export const IEBC01_C9_X_ROSTER_KEYS = [
	"F01-absent",
	"F01-explicit-8",
	"F01-leading-zero-08",
	"F01-explicit-2",
	"F01-out-of-domain-9",
	"F04-P0-1-stale-measured",
	"F04-P0-2-missing-primary",
	"F04-P0-2b-foreign-identity",
	"F04-P0-2c-older-revision",
	"F04-healthy-verified",
	"F04-exact-healthy",
	"F04-exact-missing-primary",
	"F04-exact-stale-revision",
	"F04-P0-3-unknown-inventory",
	"F04-P0-3-after-write",
	"F04-P0-3-reconciled",
	"F05-captured-8-current-2",
	"F05-captured-2-current-8",
	"F05-legacy-unknown",
	"F05-reconcile-immutable",
	"F06-bound",
	"F06-incomplete-archive",
	"F06-accepted-total-includes-manifest",
	"F06-over-bound-refused",
	"F06-E-minus-1",
	"F06-E-exact",
	"F06-E-plus-1",
] as const;

export const IEBC01_C9_X_ROSTER_SIZE =
	IEBC01_C9_X_ROSTER_KEYS.length;

/** The three real isolated production adverse variants (never relaxed). */
export const IEBC01_C9_ADVERSE_VARIANTS = [
	{ variant: "P-M06a", corruption: "stale-cached-measured-trusted" },
	{ variant: "P-M06b", corruption: "missing-primary-accepted-as-exact" },
	{ variant: "P-M06c", corruption: "unknown-inventory-forgotten-across-write" },
] as const;

/** Frozen default 8 MiB authority used by the F06 boundary witnesses. */
export const IEBC01_C9_DEFAULT_MIB = 8;
export const IEBC01_C9_DEFAULT_EXPORT_MEMBER_BYTES = 33_554_432;
export const IEBC01_C9_DEFAULT_PER_INCIDENT_BYTES = 8_388_608;
export const IEBC01_C9_DEFAULT_AGGREGATE_BYTES = 33_554_432;
