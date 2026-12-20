#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-02-C1 — evidence-integrity precondition fixtures (G1, G2, P1).
 *
 * These fixtures exercise the ACTUAL production `validate` function. They cover
 * the three bounded evidence-integrity defects CHP-02's review reproduced:
 *
 *   G1  a concrete gate default (side + profile + pin) whose observation is a
 *       bare matching string carries no provenance         -> GATE_DEFAULT
 *   G2  a concrete gate default declaring an unrelated commit, and an
 *       observation carrying only `default`               -> GATE_DEFAULT
 *   P1  REACHABLE_DEFAULT resting on a lonely REGISTRATION role label, with no
 *       consumer / activation / default source path       -> EVIDENCE_ANCHOR_BINDING
 *
 * Positive controls prove the corrected contract still admits a legitimate
 * fully-bound gate observation and a legitimate registration+consumer
 * production chain, and that per-identity disambiguation works.
 */

import { describe, expect, test } from "bun:test";
import { validate, type CapabilityRecord, type ValidationInput } from "./validate";

const OID_A = "1111111111111111111111111111111111111111";
const OID_B = "2222222222222222222222222222222222222222";
const COMMIT = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const OTHER_COMMIT = "cccccccccccccccccccccccccccccccccccccccc";
const TREE = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

const CLINEMM_PATH = "apps/cli/src/index.ts";
const CLINEMM_POLICY_PATH = "apps/vscode/src/sdk/editor-path-authority.ts";
const OPENCODE_PATH = "packages/cli/src/index.ts";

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
				anchors: [{ snapshot: "opencode", path: OPENCODE_PATH, objectType: "blob", objectId: OID_A, kind: "STRUCTURAL" }],
				negativeSearchScope: null,
			},
			clinemm: {
				availability: "UNKNOWN",
				evidence: "STRUCTURAL",
				anchors: [{ snapshot: "clinemm", path: CLINEMM_PATH, objectType: "blob", objectId: OID_B, kind: "STRUCTURAL" }],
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
				{ key: "opencode", commit: COMMIT, tree: TREE, leafCount: 1, byClassification: { EXAMINED_CANDIDATE_BEARING: 1 }, pendingCount: 0, coverageStatus: "EXAMINED_COMPLETE" },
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
				{ path: OPENCODE_PATH, mode: "100644", objectType: "blob", objectId: OID_A, sizeBytes: 10, classification: "EXAMINED_CANDIDATE_BEARING", ruleId: "opencode.product-root" },
			],
			clinemm: [
				{ path: CLINEMM_PATH, mode: "100644", objectType: "blob", objectId: OID_B, sizeBytes: 10, classification: "EXAMINED_CANDIDATE_BEARING", ruleId: "clinemm.product-root" },
				{ path: CLINEMM_POLICY_PATH, mode: "100644", objectType: "blob", objectId: OID_B, sizeBytes: 10, classification: "EXAMINED_CANDIDATE_BEARING", ruleId: "clinemm.product-root" },
			],
		},
	};
}

const codes = (input: ValidationInput): string[] => validate(input).failures.map((f) => f.code);
const cap = (input: ValidationInput): CapabilityRecord => input.catalogue.capabilities[0]!;

/** A concrete (side/profile/pin bound) gate declaration. */
function concreteGate(pin: string = COMMIT) {
	return { flag: "CLINEMM_FEATURE_X", defaultAtPin: "ON", side: "clinemm", profile: "dogfood", pin };
}

describe("CHP-02-C1 W1 — G1: a bare string observation is not gate provenance", () => {
	test("G1 RED: a matching string observation is refused for a concrete default claim", () => {
		const input = baseInput();
		(cap(input) as unknown as { gate: unknown }).gate = concreteGate();
		(input as unknown as { gateObservations?: unknown }).gateObservations = { CLINEMM_FEATURE_X: "ON" };
		expect(codes(input)).toContain("GATE_DEFAULT");
		expect(validate(input).ok).toBe(false);
	});
});

describe("CHP-02-C1 W1 — G2: a concrete default needs complete identity provenance", () => {
	test("G2 RED: a gate declaring an unrelated commit is refused even with a full observation", () => {
		const input = baseInput();
		(cap(input) as unknown as { gate: unknown }).gate = concreteGate(OTHER_COMMIT);
		(input as unknown as { gateObservations?: unknown }).gateObservations = {
			CLINEMM_FEATURE_X: { default: "ON", side: "clinemm", profile: "dogfood", pin: OTHER_COMMIT, source: CLINEMM_PATH },
		};
		expect(codes(input)).toContain("GATE_DEFAULT");
	});

	test("G2 RED: an observation carrying only `default` is refused as incomplete provenance", () => {
		const input = baseInput();
		(cap(input) as unknown as { gate: unknown }).gate = concreteGate();
		(input as unknown as { gateObservations?: unknown }).gateObservations = { CLINEMM_FEATURE_X: { default: "ON" } };
		expect(codes(input)).toContain("GATE_DEFAULT");
	});

	test("G2 RED: an observation missing the pinned source anchor is refused", () => {
		const input = baseInput();
		(cap(input) as unknown as { gate: unknown }).gate = concreteGate();
		(input as unknown as { gateObservations?: unknown }).gateObservations = {
			CLINEMM_FEATURE_X: { default: "ON", side: "clinemm", profile: "dogfood", pin: COMMIT },
		};
		expect(codes(input)).toContain("GATE_DEFAULT");
	});

	test("G2 RED: an observation whose source anchor does not resolve at the pinned tree is refused", () => {
		const input = baseInput();
		(cap(input) as unknown as { gate: unknown }).gate = concreteGate();
		(input as unknown as { gateObservations?: unknown }).gateObservations = {
			CLINEMM_FEATURE_X: { default: "ON", side: "clinemm", profile: "dogfood", pin: COMMIT, source: "apps/vscode/src/sdk/does-not-exist.ts" },
		};
		expect(codes(input)).toContain("GATE_DEFAULT");
	});

	test("G2 RED: an observation for a different profile is not authority for this profile", () => {
		const input = baseInput();
		(cap(input) as unknown as { gate: unknown }).gate = concreteGate();
		(input as unknown as { gateObservations?: unknown }).gateObservations = {
			CLINEMM_FEATURE_X: { default: "ON", side: "clinemm", profile: "production", pin: COMMIT, source: CLINEMM_PATH },
		};
		expect(codes(input)).toContain("GATE_DEFAULT");
	});
});

describe("CHP-02-C1 W1 — G positive controls", () => {
	test("POS-G1 GREEN: a fully bound observation with a resolvable source anchor is accepted", () => {
		const input = baseInput();
		(cap(input) as unknown as { gate: unknown }).gate = concreteGate();
		(input as unknown as { gateObservations?: unknown }).gateObservations = {
			CLINEMM_FEATURE_X: { default: "ON", side: "clinemm", profile: "dogfood", pin: COMMIT, source: CLINEMM_PATH },
		};
		expect(validate(input).failures).toEqual([]);
	});

	test("POS-G2 GREEN: two profiles of the same flag are disambiguated by side/profile/pin identity", () => {
		const input = baseInput();
		(cap(input) as unknown as { gate: unknown }).gate = concreteGate();
		(input as unknown as { gateObservations?: unknown }).gateObservations = {
			CLINEMM_FEATURE_X: [
				{ default: "OFF", side: "clinemm", profile: "production", pin: COMMIT, source: CLINEMM_PATH },
				{ default: "ON", side: "clinemm", profile: "dogfood", pin: COMMIT, source: CLINEMM_PATH },
			],
		};
		expect(validate(input).failures).toEqual([]);
	});

	test("POS-G3 GREEN: conflicting observations for the same identity fail closed", () => {
		const input = baseInput();
		(cap(input) as unknown as { gate: unknown }).gate = concreteGate();
		(input as unknown as { gateObservations?: unknown }).gateObservations = {
			CLINEMM_FEATURE_X: [
				{ default: "ON", side: "clinemm", profile: "dogfood", pin: COMMIT, source: CLINEMM_PATH },
				{ default: "OFF", side: "clinemm", profile: "dogfood", pin: COMMIT, source: CLINEMM_POLICY_PATH },
			],
		};
		expect(codes(input)).toContain("GATE_DEFAULT");
	});
});

describe("CHP-02-C1 W1 — P1: presence cannot rest on a role label alone", () => {
	test("P1 RED: REACHABLE_DEFAULT on a lonely REGISTRATION anchor is refused", () => {
		const input = baseInput();
		const cl = cap(input).harness.clinemm as unknown as { availability: string; evidence: string; anchors: unknown[] };
		cl.availability = "REACHABLE_DEFAULT";
		cl.evidence = "STATIC_PRODUCTION_PATH";
		cl.anchors = [{ snapshot: "clinemm", path: CLINEMM_PATH, objectType: "blob", objectId: OID_B, kind: "REGISTRATION" }];
		expect(codes(input)).toContain("EVIDENCE_ANCHOR_BINDING");
	});

	test("P1 RED: REACHABLE_GATED with registration and config-default only (no consumer path) is refused", () => {
		const input = baseInput();
		const cl = cap(input).harness.clinemm as unknown as { availability: string; evidence: string; anchors: unknown[] };
		cl.availability = "REACHABLE_GATED";
		cl.evidence = "STATIC_PRODUCTION_PATH";
		cl.anchors = [
			{ snapshot: "clinemm", path: CLINEMM_PATH, objectType: "blob", objectId: OID_B, kind: "REGISTRATION" },
			{ snapshot: "clinemm", path: CLINEMM_POLICY_PATH, objectType: "blob", objectId: OID_B, kind: "CONFIG_DEFAULT" },
		];
		expect(codes(input)).toContain("EVIDENCE_ANCHOR_BINDING");
	});

	test("POS-P1 GREEN: registration plus a consumer/decision anchor on distinct source paths is accepted", () => {
		const input = baseInput();
		const cl = cap(input).harness.clinemm as unknown as { availability: string; evidence: string; anchors: unknown[] };
		cl.availability = "REACHABLE_DEFAULT";
		cl.evidence = "STATIC_PRODUCTION_PATH";
		cl.anchors = [
			{ snapshot: "clinemm", path: CLINEMM_PATH, objectType: "blob", objectId: OID_B, kind: "REGISTRATION" },
			{ snapshot: "clinemm", path: CLINEMM_POLICY_PATH, objectType: "blob", objectId: OID_B, kind: "POLICY_DECISION" },
		];
		expect(validate(input).failures).toEqual([]);
	});
});
