#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-01 — validator fixtures (RED / GREEN).
 *
 * Every case is a SMALL in-memory document set. No upstream checkouts, no
 * dependency installs, no network: the validator is pure over what it is given,
 * so the negative witnesses are exactly the invalid documents they claim to be.
 *
 * Fixture list (each RED case names the code it must produce):
 *
 *   GREEN  valid baseline
 *   RED    invalid / missing anchor          -> ANCHOR_EXISTS
 *   RED    stale blob id on an anchor        -> ANCHOR_EXISTS
 *   RED    duplicate capability id           -> CAP_ID
 *   RED    feature-flag default flip         -> GATE_DEFAULT
 *   RED    deleted feature (path at pin gone)-> ANCHOR_EXISTS
 *   RED    renamed source path               -> ANCHOR_EXISTS
 *   RED    new unclassified file             -> LEAF_COMPLETE
 *   RED    doc-only claim of availability    -> DOC_NOT_AVAILABILITY
 *   RED    unknown reported as absent        -> NO_UNQUALIFIED_ABSENCE
 *   RED    stronger claim without contract   -> PROMOTION_GUARD
 *   RED    alias that is also a canonical id -> ALIAS_GRAPH
 */

import { describe, expect, test } from "bun:test";
import { classifyLeaf } from "./classify";
import { validate, type CapabilityRecord, type ValidationInput } from "./validate";

const OID_A = "1111111111111111111111111111111111111111";
const OID_B = "2222222222222222222222222222222222222222";
const COMMIT = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const TREE = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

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
				{
					key: "opencode",
					commit: COMMIT,
					tree: TREE,
					leafCount: 1,
					byClassification: { EXAMINED_CANDIDATE_BEARING: 1 },
					pendingCount: 0,
					coverageStatus: "EXAMINED_COMPLETE",
				},
				{
					key: "clinemm",
					commit: COMMIT,
					tree: TREE,
					leafCount: 1,
					byClassification: { EXAMINED_CANDIDATE_BEARING: 1 },
					pendingCount: 0,
					coverageStatus: "EXAMINED_COMPLETE",
				},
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
				{
					path: "packages/cli/src/index.ts",
					mode: "100644",
					objectType: "blob",
					objectId: OID_A,
					sizeBytes: 10,
					classification: "EXAMINED_CANDIDATE_BEARING",
					ruleId: "opencode.product-root",
				},
			],
			clinemm: [
				{
					path: "apps/cli/src/index.ts",
					mode: "100644",
					objectType: "blob",
					objectId: OID_B,
					sizeBytes: 10,
					classification: "EXAMINED_CANDIDATE_BEARING",
					ruleId: "clinemm.product-root",
				},
			],
		},
	};
}

const codes = (input: ValidationInput): string[] => validate(input).failures.map((f) => f.code);

describe("CHP-01 validator fixtures", () => {
	test("GREEN: the baseline fixture validates", () => {
		const result = validate(baseInput());
		expect(result.failures).toEqual([]);
		expect(result.ok).toBe(true);
	});

	test("RED: invalid/missing anchor is refused", () => {
		const input = baseInput();
		input.catalogue.capabilities[0]!.harness.opencode.anchors = [
			{ snapshot: "opencode", path: "packages/does/not/exist.ts", objectType: "blob", objectId: OID_A, kind: "STRUCTURAL" },
		];
		expect(codes(input)).toContain("ANCHOR_EXISTS");
	});

	test("RED: anchor with a stale blob id is refused", () => {
		const input = baseInput();
		(input.catalogue.capabilities[0]!.harness.opencode.anchors as unknown as { objectId: string }[])[0]!.objectId = OID_B;
		expect(codes(input)).toContain("ANCHOR_EXISTS");
	});

	test("RED: duplicate capability id is refused", () => {
		const input = baseInput();
		(input.catalogue.capabilities as unknown as CapabilityRecord[]).push(
			structuredClone(input.catalogue.capabilities[0]!),
		);
		expect(codes(input)).toContain("CAP_ID");
	});

	test("RED: feature-flag default flip is refused", () => {
		const input = baseInput();
		const rec = input.catalogue.capabilities[0]! as unknown as { gate: unknown };
		rec.gate = { flag: "OPENCODE_EXPERIMENTAL_X", defaultAtPin: "ON" };
		input.gateObservations = { OPENCODE_EXPERIMENTAL_X: "OFF" };
		expect(codes(input)).toContain("GATE_DEFAULT");
	});

	test("RED: deleted feature (path gone at the pin) is refused", () => {
		const input = baseInput();
		input.leaves.opencode = [];
		input.inventory.snapshots[0]!.leafCount = 0;
		(input.inventory.snapshots[0] as unknown as { byClassification: Record<string, number> }).byClassification = {};
		expect(codes(input)).toContain("ANCHOR_EXISTS");
	});

	test("RED: renamed source path is refused", () => {
		const input = baseInput();
		const anchor = input.catalogue.capabilities[0]!.harness.opencode.anchors[0]! as unknown as { path: string };
		anchor.path = "packages/cli/src/renamed-index.ts";
		expect(codes(input)).toContain("ANCHOR_EXISTS");
	});

	test("RED: new unclassified file is PENDING and breaks an EXAMINED_COMPLETE claim", () => {
		const input = baseInput();
		// A brand-new top-level path no rule accounts for: not a product root, not
		// documentation, not an asset, not a build input, not a test.
		const newPath = "newrootdir/unclassified-file.xyz";
		const classification = classifyLeaf("opencode", newPath);
		expect(classification.classification).toBe("PENDING");
		expect(classification.ruleId).toBe("unmatched");
		input.leaves.opencode = [
			...input.leaves.opencode,
			{
				path: newPath,
				mode: "100644",
				objectType: "blob",
				objectId: OID_A,
				sizeBytes: 1,
				classification: "PENDING",
				ruleId: "unmatched",
			},
		];
		input.inventory.snapshots[0]!.leafCount = 2;
		(input.inventory.snapshots[0] as unknown as { byClassification: Record<string, number> }).byClassification = {
			EXAMINED_CANDIDATE_BEARING: 1,
			PENDING: 1,
		};
		(input.inventory.snapshots[0] as unknown as { pendingCount: number }).pendingCount = 1;
		expect(codes(input)).toContain("LEAF_COMPLETE");
	});

	test("RED: a documentation-only anchor cannot assert availability", () => {
		const input = baseInput();
		const side = input.catalogue.capabilities[0]!.harness.opencode as unknown as {
			availability: string;
			anchors: unknown[];
		};
		side.anchors = [
			{
				snapshot: "opencode",
				path: "packages/cli/src/index.ts",
				objectType: "blob",
				objectId: OID_A,
				kind: "DOC_READ_HEADING_INDEX",
			},
		];
		side.availability = "REACHABLE_DEFAULT";
		expect(codes(input)).toContain("DOC_NOT_AVAILABILITY");
	});

	test("RED: UNKNOWN reported as ABSENT is refused; UNKNOWN itself is accepted", () => {
		const absent = baseInput();
		const side = absent.catalogue.capabilities[0]!.harness.opencode as unknown as {
			availability: string;
			negativeSearchScope: string | null;
		};
		side.availability = "ABSENT_WITHIN_DECLARED_SCOPE";
		side.negativeSearchScope = null;
		expect(codes(absent)).toContain("NO_UNQUALIFIED_ABSENCE");

		expect(codes(baseInput())).not.toContain("NO_UNQUALIFIED_ABSENCE");
	});

	test("RED: a stronger comparison without a contract is refused", () => {
		const input = baseInput();
		(input.catalogue.capabilities[0] as unknown as { comparison: string }).comparison = "CLINEMM_STRONGER";
		expect(codes(input)).toContain("PROMOTION_GUARD");
	});

	test("RED: alias that is also a canonical id is refused", () => {
		const input = baseInput();
		(input.catalogue.capabilities as unknown as CapabilityRecord[]).push({
			...structuredClone(input.catalogue.capabilities[0]!),
			id: "surface.terminal",
		});
		(input.catalogue.capabilities[0]!.aliases as unknown as { id: string; relation: string; note: string }[]).push({
			id: "surface.terminal",
			relation: "ALIAS",
			note: "fixture",
		});
		expect(codes(input)).toContain("ALIAS_GRAPH");
	});
});
