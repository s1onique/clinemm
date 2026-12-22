#!/usr/bin/env bun
/**
 * ACT-CLINEMM-DHP-02 — semantic comparison validator fixtures (RED / GREEN).
 *
 * Small inert document sets: no upstream checkout, no install, no network, no
 * harness execution. Every RED case names the stable code it must produce.
 *
 *   GREEN  controlled source-admissible comparison (positive control)
 *   GREEN  unresolved-scope record is admissible and carries no verdict
 *   GREEN  deterministic repeated render is byte-identical
 *   RED    missing inherited id / duplicate id            -> ID_CONSERVATION
 *   RED    wrong frozen-sidecar digest                   -> EPOCH_IDENTITY
 *   RED    stale object id / absent path                -> ANCHOR_RESOLVES
 *   RED    activation anchor only / bad profile         -> SCOPE_PROFILE
 *   RED    empty justification / unknown review status  -> REVIEW_STATE
 *   RED    verdict on an UNKNOWN slot                   -> UNKNOWN_NOT_ABSENCE
 *   RED    verdict with a missing second-side anchor    -> REVIEW_STATE
 *   RED    *_ONLY without negative-search scope         -> UNKNOWN_NOT_ABSENCE
 *   RED    *_ONLY on a present slot                     -> UNKNOWN_NOT_ABSENCE
 *   RED    static promotion to LIVE evidence            -> QUALIFICATION_BOUNDARY
 *   RED    adoption intent promoted                     -> INTENT_GUARD
 *   RED    cohort not in the ledger                     -> COHORT_LEDGER
 *   RED    addition colliding with a parent id          -> ID_CONSERVATION
 *   RED    projection missing a canonical row           -> RENDER_COVER
 */

import { describe, expect, test } from "bun:test";
import { renderCsv, renderMarkdown, semanticRows } from "./render-dsh02-matrix";
import type { ComparisonEpoch, SemanticRow, SemanticSide, SemanticSidecar } from "./validate-dsh02";
import { validateDsh02 } from "./validate-dsh02";

const DSH_TREE = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const DSH_COMMIT = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const CM_TREE = "cccccccccccccccccccccccccccccccccccccccc";
const CM_COMMIT = "dddddddddddddddddddddddddddddddddddddddd";
const OID_A = "1111111111111111111111111111111111111111";
const OID_B = "2222222222222222222222222222222222222222";
const OID_C = "3333333333333333333333333333333333333333";

const DSH_SHA = "e".repeat(64);
const CHP_SHA = "f".repeat(64);

const PARENTS = ["surface.cli", "surface.tui", "tool.read"];
const ACCEPTED = ["surface.cli", "surface.tui", "tool.read"];

const EPOCH: ComparisonEpoch = {
	epochId: "dsh02-fixture",
	dsh: {
		repository: "deepseek-ai/deepseek-harness",
		commit: DSH_COMMIT,
		tree: DSH_TREE,
		pinKind: "PREVIEW_PINNED",
		manifestVersion: "0.3.0-rc.4",
	},
	clinemm: { repository: "s1onique/clinemm", ref: "main", commit: CM_COMMIT, tree: CM_TREE },
	opencodeReference: { repository: "anomalyco/opencode", ref: "v2.6.6", commit: "9".repeat(40), tree: "8".repeat(40) },
	dshInventory: {
		path: "factory/inventories/harness-parity/dsh/capabilities.dsh.json",
		actId: "ACT-CLINEMM-DHP-01",
		sha256: DSH_SHA,
		rowCount: PARENTS.length,
	},
	chpCatalogue: {
		path: "factory/inventories/harness-parity/capabilities.json",
		actId: "ACT-CLINEMM-CHP-02-C8",
		sha256: CHP_SHA,
		capabilityCount: ACCEPTED.length,
	},
	cohorts: [{ id: "A", title: "Completion, verification and execution accounting" }],
	selectableProfiles: ["base"],
};

const DSH_LEAVES = new Map<string, string>([
	["apps/cli/package.json", OID_A],
	["apps/cli/src/index.ts", OID_B],
	["packages/core/src/consumer.ts", OID_C],
]);

const CM_BLOBS = new Map<string, string>([
	["apps/vscode/src/extension.ts", OID_A],
	["apps/vscode/src/sdk/consumer.ts", OID_B],
]);

function dshSide(over: Partial<SemanticSide> = {}): SemanticSide {
	return {
		availability: "REACHABLE_GATED",
		evidence: "STATIC_PRODUCTION_PATH",
		subject: { commit: DSH_COMMIT, tree: DSH_TREE },
		profile: "base",
		platform: "node",
		anchors: [
			{ path: "apps/cli/package.json", objectType: "blob", objectId: OID_A, kind: "REGISTRATION", symbol: null, lineRange: null },
			{ path: "apps/cli/src/index.ts", objectType: "blob", objectId: OID_B, kind: "ENTRYPOINT", symbol: null, lineRange: null },
			{ path: "packages/core/src/consumer.ts", objectType: "blob", objectId: OID_C, kind: "CONSUMER", symbol: null, lineRange: null },
		],
		dependencies: [],
		negativeSearchScope: null,
		limitations: [],
		unknowns: [],
		...over,
	};
}

function cmSide(over: Partial<SemanticSide> = {}): SemanticSide {
	return {
		availability: "REACHABLE_GATED",
		evidence: "STATIC_PRODUCTION_PATH",
		subject: { commit: CM_COMMIT, tree: CM_TREE },
		profile: null,
		platform: "vscode-extension-host",
		anchors: [
			{ path: "apps/vscode/src/extension.ts", objectType: "blob", objectId: OID_A, kind: "ENTRYPOINT", symbol: null, lineRange: null },
			{ path: "apps/vscode/src/sdk/consumer.ts", objectType: "blob", objectId: OID_B, kind: "CONSUMER", symbol: null, lineRange: null },
		],
		dependencies: [],
		negativeSearchScope: null,
		limitations: [],
		unknowns: [],
		...over,
	};
}

/** An UNKNOWN comparison-pending slot: no anchor, no evidence. */
function unknownSide(subject: { commit: string; tree: string }): SemanticSide {
	return {
		availability: "UNKNOWN",
		evidence: null,
		subject,
		profile: null,
		platform: null,
		anchors: [],
		dependencies: [],
		negativeSearchScope: "pinned tree package manifests and entrypoints",
		limitations: [],
		unknowns: [],
	};
}

function baseRow(id: string, over: Partial<SemanticRow> = {}): SemanticRow {
	return {
		id,
		lineage: { parentId: id, relation: "INHERITED_CHP" },
		cohort: "A",
		label: `fixture ${id}`,
		domain: "Surface",
		dsh_led: false,
		contract: { actor: "a", precondition: "p", action: "x", outcome: "o", failureAuthority: "f" },
		scope: "shared comparison scope",
		dsh: dshSide(),
		clinemm: cmSide(),
		comparison: "UNQUALIFIED",
		comparisonScope: null,
		differentiator: null,
		review: { status: "STATIC_REVIEWED", confidence: "MEDIUM", justification: "read both pinned seams" },
		selfUseValue: null,
		investigationPriority: "HOLD",
		predecessors: [],
		intent: "UNREVIEWED",
		...over,
	};
}

function baseline(): SemanticSidecar {
	return { schema_version: 1, epoch: EPOCH, rows: PARENTS.map((id) => baseRow(id)) };
}

const ids = (sidecar: SemanticSidecar): string[] => semanticRows(sidecar).map((r) => r.id);

function run(sidecar: SemanticSidecar, renderedIds?: readonly string[]) {
	return validateDsh02({
		sidecar,
		parentIds: PARENTS,
		acceptedIds: ACCEPTED,
		dshInventorySha256: DSH_SHA,
		chpCatalogueSha256: CHP_SHA,
		dshLeaves: DSH_LEAVES,
		clinemmBlobs: CM_BLOBS,
		renderedIds: renderedIds ?? ids(sidecar),
	});
}

const codes = (sidecar: SemanticSidecar, renderedIds?: readonly string[]): string[] =>
	run(sidecar, renderedIds).failures.map((f) => f.code);

function replaceRow(sidecar: SemanticSidecar, index: number, row: SemanticRow): SemanticSidecar {
	const rows = [...sidecar.rows];
	rows[index] = row;
	return { ...sidecar, rows };
}

describe("ACT-CLINEMM-DHP-02 — semantic comparison validator", () => {
	test("GREEN: controlled source-admissible comparison validates", () => {
		const result = run(baseline());
		expect(result.failures).toEqual([]);
		expect(result.ok).toBe(true);
	});

	test("GREEN: an unresolved-scope record is admissible and carries no verdict", () => {
		const sidecar = replaceRow(
			baseline(),
			0,
			baseRow("surface.cli", {
				dsh: dshSide(),
				clinemm: cmSide(),
				comparison: "UNQUALIFIED",
				review: { status: "REVIEWED_UNRESOLVED", confidence: "LOW", justification: "selected DSH profile route not established" },
			}),
		);
		expect(codes(sidecar)).toEqual([]);
	});

	test("GREEN: a settled verdict with both-side evidence validates", () => {
		const sidecar = replaceRow(
			baseline(),
			0,
			baseRow("surface.cli", {
				comparison: "PARTIAL_OVERLAP",
				comparisonScope: "default-reachable surface at both pins",
				differentiator: "DSH gates the row behind a bundle profile, ClineMM does not",
			}),
		);
		expect(codes(sidecar)).toEqual([]);
	});

	test("GREEN: *_ONLY with a bounded negative-search scope validates", () => {
		const sidecar = replaceRow(
			baseline(),
			0,
			baseRow("surface.cli", {
				clinemm: cmSide({
					availability: "ABSENT_WITHIN_DECLARED_SCOPE",
					evidence: "STATIC_PRODUCTION_PATH",
					anchors: [{ path: "apps/vscode/src/extension.ts", objectType: "blob", objectId: OID_A, kind: "ENTRYPOINT", symbol: null, lineRange: null }],
					negativeSearchScope: "pinned extension entrypoints and command registry",
				}),
				comparison: "DSH_ONLY",
				comparisonScope: "default-reachable at both pins",
				differentiator: "bounded search found no ClineMM equivalent",
			}),
		);
		// the positive side must still carry a chain anchor: DSH side does.
		expect(codes(sidecar)).toEqual([]);
	});

	test("RED: a missing inherited id is refused", () => {
		const sidecar = baseline();
		sidecar.rows.pop();
		expect(codes(sidecar)).toContain("ID_CONSERVATION");
	});

	test("RED: a duplicate id is refused", () => {
		const sidecar = baseline();
		(sidecar.rows as SemanticRow[]).push(baseRow("surface.cli"));
		expect(codes(sidecar)).toContain("ID_CONSERVATION");
	});

	test("RED: a wrong frozen-sidecar digest is refused", () => {
		const sidecar = { ...baseline(), epoch: { ...EPOCH, dshInventory: { ...EPOCH.dshInventory, sha256: "0".repeat(64) } } };
		expect(codes(sidecar)).toContain("EPOCH_IDENTITY");
	});

	test("RED: a stale anchor object id is refused", () => {
		const sidecar = replaceRow(
			baseline(),
			0,
			baseRow("surface.cli", {
				dsh: dshSide({ anchors: [{ path: "apps/cli/src/index.ts", objectType: "blob", objectId: OID_A, kind: "ENTRYPOINT", symbol: null, lineRange: null }] }),
			}),
		);
		expect(codes(sidecar)).toContain("ANCHOR_RESOLVES");
	});

	test("RED: an anchor absent from the pinned tree is refused", () => {
		const sidecar = replaceRow(
			baseline(),
			0,
			baseRow("surface.cli", {
				clinemm: cmSide({
					anchors: [{ path: "apps/vscode/src/does-not-exist.ts", objectType: "blob", objectId: OID_A, kind: "ENTRYPOINT", symbol: null, lineRange: null }],
				}),
			}),
		);
		expect(codes(sidecar)).toContain("ANCHOR_RESOLVES");
	});

	test("RED: an unrelated activation anchor alone cannot authorize a positive availability", () => {
		const sidecar = replaceRow(
			baseline(),
			0,
			baseRow("surface.cli", {
				dsh: dshSide({
					anchors: [{ path: "apps/cli/package.json", objectType: "blob", objectId: OID_A, kind: "REGISTRATION", symbol: null, lineRange: null }],
				}),
			}),
		);
		expect(codes(sidecar)).toContain("SCOPE_PROFILE");
	});

	test("RED: a profile that is not a declared selectable route is refused", () => {
		const sidecar = replaceRow(baseline(), 0, baseRow("surface.cli", { dsh: dshSide({ profile: "web-app" }) }));
		expect(codes(sidecar)).toContain("SCOPE_PROFILE");
	});

	test("RED: an empty review justification is refused", () => {
		const sidecar = replaceRow(baseline(), 0, baseRow("surface.cli", { review: { status: "STATIC_REVIEWED", confidence: "MEDIUM", justification: "" } }));
		expect(codes(sidecar)).toContain("REVIEW_STATE");
	});

	test("RED: an unknown review status is refused", () => {
		const sidecar = replaceRow(baseline(), 0, baseRow("surface.cli", { review: { status: "LIVE_QUALIFIED", confidence: "HIGH", justification: "x" } }));
		expect(codes(sidecar)).toContain("REVIEW_STATE");
	});

	test("RED: a verdict on an UNKNOWN slot is refused", () => {
		const sidecar = replaceRow(
			baseline(),
			0,
			baseRow("surface.cli", {
				dsh: unknownSide({ commit: DSH_COMMIT, tree: DSH_TREE }),
				comparison: "EQUIVALENT",
				comparisonScope: "shared",
				differentiator: "x",
			}),
		);
		expect(codes(sidecar)).toContain("UNKNOWN_NOT_ABSENCE");
	});

	test("RED: a verdict with a missing second-side anchor set is refused", () => {
		const sidecar = replaceRow(
			baseline(),
			0,
			baseRow("surface.cli", {
				clinemm: cmSide({ anchors: [], evidence: null, availability: "REACHABLE_GATED" }),
				comparison: "PARTIAL_OVERLAP",
				comparisonScope: "shared",
				differentiator: "x",
			}),
		);
		expect(codes(sidecar)).toContain("REVIEW_STATE");
	});

	test("RED: *_ONLY without a bounded negative-search scope is refused", () => {
		const sidecar = replaceRow(
			baseline(),
			0,
			baseRow("surface.cli", {
				clinemm: cmSide({ availability: "ABSENT_WITHIN_DECLARED_SCOPE", negativeSearchScope: null }),
				comparison: "DSH_ONLY",
				comparisonScope: "shared",
				differentiator: "x",
			}),
		);
		expect(codes(sidecar)).toContain("UNKNOWN_NOT_ABSENCE");
	});

	test("RED: *_ONLY on a present (not absent) slot is refused", () => {
		const sidecar = replaceRow(
			baseline(),
			0,
			baseRow("surface.cli", {
				clinemm: cmSide({ availability: "REACHABLE_GATED", negativeSearchScope: "bounded" }),
				comparison: "DSH_ONLY",
				comparisonScope: "shared",
				differentiator: "x",
			}),
		);
		expect(codes(sidecar)).toContain("UNKNOWN_NOT_ABSENCE");
	});

	test("RED: static promotion to LIVE evidence is refused", () => {
		const sidecar = replaceRow(
			baseline(),
			0,
			baseRow("surface.cli", {
				dsh: dshSide({ evidence: "LIVE" }),
			}),
		);
		expect(codes(sidecar)).toContain("QUALIFICATION_BOUNDARY");
	});

	test("RED: a promoted adoption intent is refused", () => {
		const sidecar = replaceRow(baseline(), 0, baseRow("surface.cli", { intent: "ADOPT" }));
		expect(codes(sidecar)).toContain("INTENT_GUARD");
	});

	test("RED: a cohort outside the ledger is refused", () => {
		const sidecar = replaceRow(baseline(), 0, baseRow("surface.cli", { cohort: "Z" }));
		expect(codes(sidecar)).toContain("COHORT_LEDGER");
	});

	test("RED: an addition colliding with a parent id is refused", () => {
		const sidecar = baseline();
		const addition = baseRow("surface.cli", {
			lineage: { parentId: "surface.cli", relation: "ADDED_CONTRACT" },
			dsh_led: true,
		});
		return expect(codes({ ...sidecar, additions: [addition] })).toContain("ID_CONSERVATION");
	});

	test("RED: an addition without an existing lineage parent is refused", () => {
		const sidecar = baseline();
		const addition = baseRow("dsh.fixture.addition", {
			lineage: { parentId: "dsh.fixture.missing-parent", relation: "ADDED_CONTRACT" },
			dsh_led: true,
		});
		expect(codes({ ...sidecar, additions: [addition] })).toContain("ID_CONSERVATION");
	});

	test("RED: a projection missing a canonical row is refused", () => {
		const sidecar = baseline();
		expect(codes(sidecar, ids(sidecar).slice(1))).toContain("RENDER_COVER");
	});

	test("GREEN: repeated render is byte-identical and covers every canonical row", () => {
		const sidecar = baseline();
		const rows = semanticRows(sidecar);
		expect(renderCsv(rows)).toBe(renderCsv(rows));
		expect(renderMarkdown(sidecar, rows)).toBe(renderMarkdown(sidecar, rows));
		const csv = renderCsv(rows);
		for (const id of ids(sidecar)) expect(csv).toContain(`"${id}"`);
		expect(csv.trimEnd().split("\n")).toHaveLength(rows.length + 1);
	});
});
