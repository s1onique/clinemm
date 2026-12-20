#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-02 — promotion-validator regression fixtures (PV1–PV4).
 *
 * These fixtures exercise the ACTUAL production `validate` function and its
 * JSON-loading path. They are the bounded correction requested by CHP-02 W1:
 * CHP-01's validator accepted four invalid catalogue shapes (PV1–PV4). Each
 * `PV*` case asserts the required rejection. Each `POS*` case is a positive
 * control proving a legitimate shape is still accepted.
 *
 *   PV1  CLINEMM_ONLY with UNKNOWN sides, structural-only labels, no negative
 *        search                                      -> COMPARISON_TRANSITION
 *   PV2  OpenCode side anchor refers to the ClineMM snapshot (and reverse)
 *                                                     -> SIDE_IDENTITY
 *   PV3  gate default declared with no source-bound observation
 *                                                     -> GATE_DEFAULT
 *   PV4  catalogue omits a required repository identity
 *                                                     -> IDENTITY
 *   POS1 legitimate two-sided EQUIVALENT comparison
 *   POS2 known presence one side + bounded negative search other (CLINEMM_ONLY)
 *   POS3 declared gate default with matching side/profile/pin observation
 *   POS4 honest unresolved candidate with an unmapped (anchor-less) side
 *   JSON missing repository identity / unobserved gate fail via the loader
 */

import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";
import {
	loadRepositoryDocuments,
	validate,
	type CapabilityRecord,
	type ValidationInput,
} from "./validate";

const OID_A = "1111111111111111111111111111111111111111";
const OID_B = "2222222222222222222222222222222222222222";
const COMMIT = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const TREE = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

const CONTRACT = {
	actor: "operator or agent",
	precondition: "a capability contract exists on both sides",
	action: "perform the normalized action",
	observableResult: "the normalized effect is observable",
	failureAuthority: "the actor that denies or aborts the action",
};

function baseInput(): ValidationInput {
	const record: CapabilityRecord = {
		id: "surface.cli",
		domain: "Surface",
		label: "Command-line harness",
		origin: "OPENCODE_FIRST",
		contract: null,
		surfaces: [],
		legacyStatus: "UNKNOWN",
		gate: null,
		harness: {
			opencode: {
				availability: "UNKNOWN",
				evidence: "STRUCTURAL",
				anchors: [
					{ snapshot: "opencode", path: "packages/cli/src/index.ts", objectType: "blob", objectId: OID_A, kind: "STRUCTURAL" },
				],
				negativeSearchScope: null,
			},
			clinemm: {
				availability: "UNKNOWN",
				evidence: "STRUCTURAL",
				anchors: [{ snapshot: "clinemm", path: "apps/cli/src/index.ts", objectType: "blob", objectId: OID_B, kind: "STRUCTURAL" }],
				negativeSearchScope: null,
			},
		},
		comparison: "UNQUALIFIED",
		intent: "UNREVIEWED",
		aliases: [],
		predecessor: null,
		successor: null,
		reviewedAt: null,
		disposition: "UNREVIEWED",
	};
	return {
		inventory: {
			schema_version: 1,
			repositories: {
				clinemm: { commit: COMMIT, tree: TREE, accounting: "REQUIRED_COMPLETE" },
				opencode: { commit: COMMIT, tree: TREE, accounting: "REQUIRED_COMPLETE" },
			},
			snapshots: [
				{ key: "opencode", commit: COMMIT, tree: TREE, leafCount: 2, byClassification: { EXAMINED_CANDIDATE_BEARING: 2 }, pendingCount: 0, coverageStatus: "EXAMINED_COMPLETE" },
				{ key: "clinemm", commit: COMMIT, tree: TREE, leafCount: 2, byClassification: { EXAMINED_CANDIDATE_BEARING: 2 }, pendingCount: 0, coverageStatus: "EXAMINED_COMPLETE" },
			],
		},
		catalogue: {
			schema_version: 1,
			repositories: { clinemm: { commit: COMMIT, tree: TREE }, opencode: { commit: COMMIT, tree: TREE } },
			capabilities: [record],
		},
		coverage: {
			schema_version: 1,
			rows: [{ id: "runtime.opencode", domain: "product runtime", repository: "opencode", status: "EXAMINED", note: "" }],
		},
		leaves: {
			opencode: [
				{ path: "packages/cli/src/index.ts", mode: "100644", objectType: "blob", objectId: OID_A, sizeBytes: 10, classification: "EXAMINED_CANDIDATE_BEARING", ruleId: "opencode.product-root" },
				{ path: "packages/cli/src/consumer.ts", mode: "100644", objectType: "blob", objectId: OID_A, sizeBytes: 10, classification: "EXAMINED_CANDIDATE_BEARING", ruleId: "opencode.product-root" },
			],
			clinemm: [
				{ path: "apps/cli/src/index.ts", mode: "100644", objectType: "blob", objectId: OID_B, sizeBytes: 10, classification: "EXAMINED_CANDIDATE_BEARING", ruleId: "clinemm.product-root" },
				{ path: "apps/cli/src/consumer.ts", mode: "100644", objectType: "blob", objectId: OID_B, sizeBytes: 10, classification: "EXAMINED_CANDIDATE_BEARING", ruleId: "clinemm.product-root" },
			],
		},
	};
}

const codes = (input: ValidationInput): string[] => validate(input).failures.map((f) => f.code);
const cap = (input: ValidationInput): CapabilityRecord => input.catalogue.capabilities[0]!;

describe("CHP-02 promotion-validator fixtures (PV1–PV4 + positives)", () => {
	test("GREEN: the baseline unresolved fixture validates", () => {
		const result = validate(baseInput());
		expect(result.failures).toEqual([]);
		expect(result.ok).toBe(true);
	});

	test("PV1 RED: CLINEMM_ONLY with UNKNOWN sides, structural labels and no negative-search scope is refused", () => {
		const input = baseInput();
		const record = cap(input);
		(record as unknown as { contract: unknown }).contract = { ...CONTRACT };
		(record as unknown as { comparison: string }).comparison = "CLINEMM_ONLY";
		(record.harness.opencode as unknown as { evidence: string }).evidence = "STATIC_PRODUCTION_PATH";
		(record.harness.clinemm as unknown as { evidence: string }).evidence = "STATIC_PRODUCTION_PATH";
		const found = codes(input);
		expect(found).toContain("COMPARISON_TRANSITION");
		expect(validate(input).ok).toBe(false);
	});

	test("PV2 RED: OpenCode side anchor pointing at the ClineMM snapshot is refused", () => {
		const input = baseInput();
		const anchor = cap(input).harness.opencode.anchors[0]! as unknown as { snapshot: string };
		anchor.snapshot = "clinemm";
		expect(codes(input)).toContain("SIDE_IDENTITY");
	});

	test("PV2 RED: ClineMM side anchor pointing at the OpenCode snapshot is refused", () => {
		const input = baseInput();
		const anchor = cap(input).harness.clinemm.anchors[0]! as unknown as { snapshot: string };
		anchor.snapshot = "opencode";
		expect(codes(input)).toContain("SIDE_IDENTITY");
	});

	test("PV3 RED: a declared gate default with no source-bound observation is refused", () => {
		const input = baseInput();
		const record = cap(input) as unknown as { gate: unknown };
		record.gate = { flag: "CLINEMM_FEATURE_X", defaultAtPin: "ON", side: "clinemm", profile: "dogfood", pin: COMMIT };
		(input as unknown as { gateObservations?: unknown }).gateObservations = undefined;
		expect(codes(input)).toContain("GATE_DEFAULT");
	});

	test("PV4 RED: catalogue omitting a required repository identity fails closed", () => {
		const input = baseInput();
		const repos = input.catalogue.repositories as unknown as Record<string, unknown>;
		delete repos.opencode;
		expect(codes(input)).toContain("IDENTITY");
	});

	test("POS1 GREEN: a legitimate two-sided EQUIVALENT comparison is accepted", () => {
		const input = baseInput();
		const record = cap(input);
		(record as unknown as { contract: unknown }).contract = { ...CONTRACT };
		(record as unknown as { comparison: string }).comparison = "EQUIVALENT";
		(record.harness.opencode as unknown as { availability: string }).availability = "REACHABLE_DEFAULT";
		(record.harness.opencode as unknown as { evidence: string }).evidence = "STATIC_PRODUCTION_PATH";
		(record.harness.opencode as unknown as { anchors: unknown[] }).anchors = [
			{ snapshot: "opencode", path: "packages/cli/src/index.ts", objectType: "blob", objectId: OID_A, kind: "REGISTRATION" },
			{ snapshot: "opencode", path: "packages/cli/src/consumer.ts", objectType: "blob", objectId: OID_A, kind: "CONSUMER" },
		];
		(record.harness.clinemm as unknown as { availability: string }).availability = "REACHABLE_DEFAULT";
		(record.harness.clinemm as unknown as { evidence: string }).evidence = "STATIC_PRODUCTION_PATH";
		(record.harness.clinemm as unknown as { anchors: unknown[] }).anchors = [
			{ snapshot: "clinemm", path: "apps/cli/src/index.ts", objectType: "blob", objectId: OID_B, kind: "REGISTRATION" },
			{ snapshot: "clinemm", path: "apps/cli/src/consumer.ts", objectType: "blob", objectId: OID_B, kind: "CONSUMER" },
		];
		const result = validate(input);
		expect(result.failures).toEqual([]);
		expect(result.ok).toBe(true);
	});

	test("POS2 GREEN: known presence one side + bounded negative search other is accepted", () => {
		const input = baseInput();
		const record = cap(input);
		(record as unknown as { contract: unknown }).contract = { ...CONTRACT };
		(record as unknown as { comparison: string }).comparison = "CLINEMM_ONLY";
		(record.harness.clinemm as unknown as { availability: string }).availability = "REACHABLE_DEFAULT";
		(record.harness.clinemm as unknown as { evidence: string }).evidence = "STATIC_PRODUCTION_PATH";
		(record.harness.clinemm as unknown as { anchors: unknown[] }).anchors = [
			{ snapshot: "clinemm", path: "apps/cli/src/index.ts", objectType: "blob", objectId: OID_B, kind: "REGISTRATION" },
			{ snapshot: "clinemm", path: "apps/cli/src/consumer.ts", objectType: "blob", objectId: OID_B, kind: "CONSUMER" },
		];
		(record.harness.opencode as unknown as { availability: string }).availability = "ABSENT_WITHIN_DECLARED_SCOPE";
		(record.harness.opencode as unknown as { evidence: string }).evidence = "STATIC_PRODUCTION_PATH";
		(record.harness.opencode as unknown as { negativeSearchScope: string | null }).negativeSearchScope =
			"searched packages/, sdks/, services/, specs/ at the pinned release tree for the mechanism and its aliases; none present";
		(record.harness.opencode as unknown as { anchors: unknown[] }).anchors = [
			{ snapshot: "opencode", path: "packages/cli/src/index.ts", objectType: "blob", objectId: OID_A, kind: "NEGATIVE_SEARCH" },
		];
		const result = validate(input);
		expect(result.failures).toEqual([]);
		expect(result.ok).toBe(true);
	});
});

describe("CHP-02 promotion-validator — gate provenance + JSON path", () => {
	test("POS3 GREEN: a declared gate with a matching side/profile/pin-bound observation is accepted", () => {
		const input = baseInput();
		(cap(input) as unknown as { gate: unknown }).gate = {
			flag: "CLINEMM_FEATURE_X",
			defaultAtPin: "ON",
			side: "clinemm",
			profile: "dogfood",
			pin: COMMIT,
		};
		(input as unknown as { gateObservations?: unknown }).gateObservations = {
			CLINEMM_FEATURE_X: { default: "ON", side: "clinemm", profile: "dogfood", pin: COMMIT, source: "apps/cli/src/index.ts" },
		};
		const result = validate(input);
		expect(result.failures).toEqual([]);
		expect(result.ok).toBe(true);
	});

	test("POS4 GREEN: an honest unresolved candidate with an unmapped side is accepted", () => {
		const input = baseInput();
		const record = cap(input);
		(record.harness.clinemm as unknown as { anchors: unknown[] }).anchors = [];
		(record.harness.clinemm as unknown as { evidence: string | null }).evidence = null;
		(record as unknown as { disposition: string }).disposition = "UNRESOLVED";
		const result = validate(input);
		expect(result.failures).toEqual([]);
		expect(result.ok).toBe(true);
	});

	test("JSON path: loadRepositoryDocuments surfaces a missing repository identity", () => {
		const root = mkdtempSync(join(tmpdir(), "chp02-json-"));
		try {
			writeJsonFixture(root, { omitRepo: "opencode" });
			const input = loadRepositoryDocuments(root);
			expect(validate(input).failures.map((f) => f.code)).toContain("IDENTITY");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	test("JSON path: loadRepositoryDocuments surfaces an unobserved declared gate", () => {
		const root = mkdtempSync(join(tmpdir(), "chp02-json-"));
		try {
			writeJsonFixture(root, { gate: true });
			const input = loadRepositoryDocuments(root);
			expect(validate(input).failures.map((f) => f.code)).toContain("GATE_DEFAULT");
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});

/** Write a minimal on-disk repository fixture for the JSON-loading path tests. */
function writeJsonFixture(root: string, opts: { omitRepo?: string; gate?: boolean }): void {
	const dir = join(root, "factory/inventories/harness-parity");
	mkdirSync(join(dir, "leaves"), { recursive: true });
	const repos: Record<string, { commit: string; tree: string }> = {
		clinemm: { commit: COMMIT, tree: TREE },
		opencode: { commit: COMMIT, tree: TREE },
	};
	if (opts.omitRepo) delete repos[opts.omitRepo];
	const inventory = {
		schema_version: 1,
		repositories: {
			clinemm: { commit: COMMIT, tree: TREE, accounting: "REQUIRED_COMPLETE" },
			opencode: { commit: COMMIT, tree: TREE, accounting: "REQUIRED_COMPLETE" },
		},
		snapshots: [
			{ key: "clinemm", repository: "s1onique/clinemm", commit: COMMIT, tree: TREE, leafCount: 1, byClassification: { EXAMINED_CANDIDATE_BEARING: 1 }, pendingCount: 0, coverageStatus: "EXAMINED_COMPLETE", leavesFile: "factory/inventories/harness-parity/leaves/clinemm.leaves.tsv" },
			{ key: "opencode", repository: "anomalyco/opencode", commit: COMMIT, tree: TREE, leafCount: 1, byClassification: { EXAMINED_CANDIDATE_BEARING: 1 }, pendingCount: 0, coverageStatus: "EXAMINED_COMPLETE", leavesFile: "factory/inventories/harness-parity/leaves/opencode.leaves.tsv" },
		],
	};
	const catalogue = {
		schema_version: 1,
		repositories: repos,
		capabilities: [
			{
				id: "surface.cli",
				domain: "Surface",
				label: "CLI",
				origin: "OPENCODE_FIRST",
				contract: null,
				surfaces: [],
				legacyStatus: "UNKNOWN",
				gate: opts.gate ? { flag: "CLINEMM_FEATURE_X", defaultAtPin: "ON", side: "clinemm", profile: "dogfood", pin: COMMIT } : null,
				harness: {
					opencode: { availability: "UNKNOWN", evidence: "STRUCTURAL", anchors: [{ snapshot: "opencode", path: "packages/cli/src/index.ts", objectType: "blob", objectId: OID_A, kind: "STRUCTURAL" }], negativeSearchScope: null },
					clinemm: { availability: "UNKNOWN", evidence: "STRUCTURAL", anchors: [{ snapshot: "clinemm", path: "apps/cli/src/index.ts", objectType: "blob", objectId: OID_B, kind: "STRUCTURAL" }], negativeSearchScope: null },
				},
				comparison: "UNQUALIFIED",
				intent: "UNREVIEWED",
				aliases: [],
				predecessor: null,
				successor: null,
				reviewedAt: null,
				disposition: "UNREVIEWED",
			},
		],
	};
	const coverage = {
		schema_version: 1,
		rows: [{ id: "runtime.opencode", domain: "product runtime", repository: "opencode", status: "EXAMINED", note: "" }],
	};
	writeFileSync(join(dir, "source-inventory.json"), JSON.stringify(inventory));
	writeFileSync(join(dir, "capabilities.json"), JSON.stringify(catalogue));
	writeFileSync(join(dir, "coverage.json"), JSON.stringify(coverage));
	writeFileSync(join(dir, "leaves/clinemm.leaves.tsv"), "path\tmode\ttype\tobjectId\tsize\tclassification\trule\napps/cli/src/index.ts\t100644\tblob\t" + OID_B + "\t10\tEXAMINED_CANDIDATE_BEARING\tclinemm.product-root\n");
	writeFileSync(join(dir, "leaves/opencode.leaves.tsv"), "path\tmode\ttype\tobjectId\tsize\tclassification\trule\npackages/cli/src/index.ts\t100644\tblob\t" + OID_A + "\t10\tEXAMINED_CANDIDATE_BEARING\topencode.product-root\n");
}
