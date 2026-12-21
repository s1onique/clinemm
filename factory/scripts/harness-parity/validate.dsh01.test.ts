#!/usr/bin/env bun
/**
 * ACT-CLINEMM-DHP-01 — DSH sidecar validator fixtures (RED / GREEN).
 *
 * Small in-memory document sets: no upstream checkout, no install, no network.
 * Every RED case names the stable code it must produce.
 *
 *   GREEN  valid baseline (positive control)
 *   RED    duplicate capability id                      -> ID_CONSERVATION
 *   RED    missing accepted id                          -> ID_CONSERVATION
 *   RED    new candidate collides with accepted id      -> ID_CONSERVATION
 *   RED    anchor at a wrong pin / absent path          -> ANCHOR_RESOLVES
 *   RED    stale object id on an anchor                 -> ANCHOR_RESOLVES
 *   RED    package declared mounted but not in bundle   -> MOUNT_GUARD
 *   RED    REACHABLE_DEFAULT with no mounted plugin     -> MOUNT_GUARD
 *   RED    UNKNOWN without a bounded search scope       -> NEGATIVE_SCOPE
 *   RED    unsupported comparison promotion             -> NO_PROMOTION
 *   RED    new candidate with a promoted ClineMM slot   -> NO_PROMOTION
 *   RED    projection missing a canonical row           -> RENDER_COVER
 */

import { describe, expect, test } from "bun:test";
import { validateDsh, type DshCompositionIndex, type DshRow, type DshSidecar } from "./validate-dsh";

const OID_A = "1111111111111111111111111111111111111111";
const OID_B = "2222222222222222222222222222222222222222";
const ACCEPTED = ["surface.cli", "surface.tui", "tool.read"];

const COMPOSITION: DshCompositionIndex = {
	packages: [
		{ dir: "apps/cli", name: "@deepseek-ai/dsh", mountedBy: ["@deepseek-ai/dsh-base"] },
		{ dir: "packages/tools/tool-fs", name: "@deepseek-ai/dsh-tool-fs", mountedBy: [] },
	],
	bundles: [{ package: "@deepseek-ai/dsh-base", registrations: [{ name: "@deepseek-ai/dsh" }] }],
};

const LEAVES = new Map<string, string>([
	["apps/cli/package.json", OID_A],
	["apps/cli/src/index.ts", OID_B],
	["packages/tools/tool-fs/package.json", OID_A],
]);

const UNKNOWN_SIDE = {
	availability: "UNKNOWN",
	evidence: null,
	anchors: [],
	negativeSearchScope: "pinned tree package manifests",
};

function row(over: Partial<DshRow> & { id: string }): DshRow {
	return {
		id_origin: "INHERITED_CHP",
		domain: "Surface",
		dsh: {
			availability: "REACHABLE_GATED",
			evidence: "STATIC_PRODUCTION_PATH",
			anchors: [
				{ path: "apps/cli/package.json", objectType: "blob", objectId: OID_A, kind: "REGISTRATION" },
				{ path: "apps/cli/src/index.ts", objectType: "blob", objectId: OID_B, kind: "ENTRYPOINT" },
			],
			mappedPackageDirs: ["apps/cli"],
			mountedPluginNames: ["@deepseek-ai/dsh"],
			negativeSearchScope: null,
		},
		comparison: "UNQUALIFIED",
		intent: "UNREVIEWED",
		...over,
	};
}

function baseline(): DshSidecar {
	return {
		schema_version: 1,
		snapshot_key: "dsh-test",
		rows: [
			row({ id: "surface.cli" }),
			row({ id: "surface.tui", dsh: { ...UNKNOWN_SIDE } as DshRow["dsh"] }),
			row({
				id: "tool.read",
				dsh: {
					availability: "DECLARED_ONLY",
					evidence: "STRUCTURAL",
					anchors: [{ path: "packages/tools/tool-fs/package.json", objectType: "blob", objectId: OID_A, kind: "REGISTRATION" }],
					mappedPackageDirs: ["packages/tools/tool-fs"],
					mountedPluginNames: [],
					negativeSearchScope: null,
				} as DshRow["dsh"],
			}),
		],
		newCandidates: [
			row({
				id: "dsh.extensibility.config.hmr",
				id_origin: "DSH_FIRST",
				clinemm: { ...UNKNOWN_SIDE } as DshRow["dsh"],
				opencode: { ...UNKNOWN_SIDE } as DshRow["dsh"],
			}),
		],
	};
}

const ids = (sidecar: DshSidecar): string[] => [...sidecar.rows, ...(sidecar.newCandidates ?? [])].map((r) => r.id);

describe("ACT-CLINEMM-DHP-01 — DSH sidecar validator", () => {
	test("GREEN: the baseline sidecar validates and covers every canonical row", () => {
		const sidecar = baseline();
		const result = validateDsh({
			sidecar,
			acceptedIds: ACCEPTED,
			composition: COMPOSITION,
			leaves: LEAVES,
			renderedIds: ids(sidecar),
		});
		expect(result.failures).toEqual([]);
		expect(result.ok).toBe(true);
	});

	test("RED: a duplicate capability id is refused", () => {
		const sidecar = baseline();
		sidecar.rows.push(row({ id: "surface.cli" }));
		const result = validateDsh({ sidecar, acceptedIds: ACCEPTED, composition: COMPOSITION, leaves: LEAVES });
		expect(result.ok).toBe(false);
		expect(result.failures.some((f) => f.code === "ID_CONSERVATION" && f.message.includes("duplicate row id"))).toBe(true);
	});

	test("RED: a missing accepted capability id is refused", () => {
		const sidecar = baseline();
		sidecar.rows = sidecar.rows.filter((r) => r.id !== "tool.read");
		const result = validateDsh({ sidecar, acceptedIds: ACCEPTED, composition: COMPOSITION, leaves: LEAVES });
		expect(result.failures.some((f) => f.code === "ID_CONSERVATION" && f.message.includes("tool.read"))).toBe(true);
	});

	test("RED: a new candidate id colliding with an accepted id is refused", () => {
		const sidecar = baseline();
		(sidecar.newCandidates as DshRow[])[0] = row({
			id: "surface.cli",
			id_origin: "DSH_FIRST",
			clinemm: { ...UNKNOWN_SIDE } as DshRow["dsh"],
			opencode: { ...UNKNOWN_SIDE } as DshRow["dsh"],
		});
		const result = validateDsh({ sidecar, acceptedIds: ACCEPTED, composition: COMPOSITION, leaves: LEAVES });
		expect(result.failures.some((f) => f.code === "ID_CONSERVATION" && f.message.includes("collides"))).toBe(true);
	});

	test("RED: an anchor at a wrong pin or absent path is refused", () => {
		const sidecar = baseline();
		sidecar.rows[0] = row({
			id: "surface.cli",
			dsh: {
				availability: "REACHABLE_GATED",
				evidence: "STATIC_PRODUCTION_PATH",
				anchors: [
					{ path: "apps/cli/package.json", objectType: "blob", objectId: OID_A, kind: "REGISTRATION" },
					{ path: "apps/cli/src/other-pin.ts", objectType: "blob", objectId: OID_B, kind: "ENTRYPOINT" },
				],
				mappedPackageDirs: ["apps/cli"],
				mountedPluginNames: ["@deepseek-ai/dsh"],
				negativeSearchScope: null,
			} as DshRow["dsh"],
		});
		const result = validateDsh({ sidecar, acceptedIds: ACCEPTED, composition: COMPOSITION, leaves: LEAVES });
		expect(result.failures.some((f) => f.code === "ANCHOR_RESOLVES" && f.message.includes("absent from the pinned tree"))).toBe(true);
	});

	test("RED: a stale object id on an anchor is refused", () => {
		const sidecar = baseline();
		sidecar.rows[0] = row({
			id: "surface.cli",
			dsh: {
				availability: "REACHABLE_GATED",
				evidence: "STATIC_PRODUCTION_PATH",
				anchors: [
					{ path: "apps/cli/package.json", objectType: "blob", objectId: OID_B, kind: "REGISTRATION" },
					{ path: "apps/cli/src/index.ts", objectType: "blob", objectId: OID_B, kind: "ENTRYPOINT" },
				],
				mappedPackageDirs: ["apps/cli"],
				mountedPluginNames: ["@deepseek-ai/dsh"],
				negativeSearchScope: null,
			} as DshRow["dsh"],
		});
		const result = validateDsh({ sidecar, acceptedIds: ACCEPTED, composition: COMPOSITION, leaves: LEAVES });
		expect(result.failures.some((f) => f.code === "ANCHOR_RESOLVES" && f.message.includes("stale object id"))).toBe(true);
	});
});

describe("ACT-CLINEMM-DHP-01 — DSH sidecar validator (mount, scope, promotion, render)", () => {
	test("RED: a package recorded as mounted that no shipped bundle names is refused", () => {
		const sidecar = baseline();
		sidecar.rows[2] = row({
			id: "tool.read",
			dsh: {
				availability: "DECLARED_ONLY",
				evidence: "STRUCTURAL",
				anchors: [{ path: "packages/tools/tool-fs/package.json", objectType: "blob", objectId: OID_A, kind: "REGISTRATION" }],
				mappedPackageDirs: ["packages/tools/tool-fs"],
				mountedPluginNames: ["@deepseek-ai/dsh-tool-fs"],
				negativeSearchScope: null,
			} as DshRow["dsh"],
		});
		const result = validateDsh({ sidecar, acceptedIds: ACCEPTED, composition: COMPOSITION, leaves: LEAVES });
		expect(result.failures.some((f) => f.code === "MOUNT_GUARD" && f.message.includes("no shipped bundle patch names it"))).toBe(true);
	});

	test("RED: REACHABLE_DEFAULT without a bundle-mounted plugin name is refused", () => {
		const sidecar = baseline();
		sidecar.rows[2] = row({
			id: "tool.read",
			dsh: {
				availability: "REACHABLE_DEFAULT",
				evidence: "STATIC_PRODUCTION_PATH",
				anchors: [
					{ path: "packages/tools/tool-fs/package.json", objectType: "blob", objectId: OID_A, kind: "REGISTRATION" },
					{ path: "apps/cli/src/index.ts", objectType: "blob", objectId: OID_B, kind: "ENTRYPOINT" },
				],
				mappedPackageDirs: ["packages/tools/tool-fs"],
				mountedPluginNames: [],
				negativeSearchScope: null,
			} as DshRow["dsh"],
		});
		const result = validateDsh({ sidecar, acceptedIds: ACCEPTED, composition: COMPOSITION, leaves: LEAVES });
		expect(result.failures.some((f) => f.code === "MOUNT_GUARD" && f.message.includes("REACHABLE_DEFAULT"))).toBe(true);
	});

	test("RED: UNKNOWN availability without a bounded search scope is refused", () => {
		const sidecar = baseline();
		sidecar.rows[1] = row({
			id: "surface.tui",
			dsh: { availability: "UNKNOWN", evidence: null, anchors: [], negativeSearchScope: null } as DshRow["dsh"],
		});
		const result = validateDsh({ sidecar, acceptedIds: ACCEPTED, composition: COMPOSITION, leaves: LEAVES });
		expect(result.failures.some((f) => f.code === "NEGATIVE_SCOPE")).toBe(true);
	});

	test("RED: an unsupported comparison promotion is refused", () => {
		const sidecar = baseline();
		sidecar.rows[0] = { ...row({ id: "surface.cli" }), comparison: "EQUIVALENT", intent: "ADOPT" };
		const result = validateDsh({ sidecar, acceptedIds: ACCEPTED, composition: COMPOSITION, leaves: LEAVES });
		expect(result.failures.some((f) => f.code === "NO_PROMOTION" && f.message.includes("comparison EQUIVALENT"))).toBe(true);
		expect(result.failures.some((f) => f.code === "NO_PROMOTION" && f.message.includes("intent ADOPT"))).toBe(true);
	});

	test("RED: a new candidate with a promoted ClineMM slot is refused", () => {
		const sidecar = baseline();
		(sidecar.newCandidates as DshRow[])[0] = row({
			id: "dsh.extensibility.config.hmr",
			id_origin: "DSH_FIRST",
			clinemm: {
				availability: "REACHABLE_DEFAULT",
				evidence: "STATIC_PRODUCTION_PATH",
				anchors: [],
				negativeSearchScope: null,
			} as DshRow["dsh"],
			opencode: { ...UNKNOWN_SIDE } as DshRow["dsh"],
		});
		const result = validateDsh({ sidecar, acceptedIds: ACCEPTED, composition: COMPOSITION, leaves: LEAVES });
		expect(result.failures.some((f) => f.code === "NO_PROMOTION" && f.message.includes("comparison-pending clinemm"))).toBe(true);
	});

	test("RED: a projection that omits a canonical row is refused", () => {
		const sidecar = baseline();
		const rendered = ids(sidecar).filter((id) => id !== "tool.read");
		const result = validateDsh({ sidecar, acceptedIds: ACCEPTED, composition: COMPOSITION, leaves: LEAVES, renderedIds: rendered });
		expect(result.failures.some((f) => f.code === "RENDER_COVER")).toBe(true);
	});
});

