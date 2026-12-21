#!/usr/bin/env bun
/**
 * ACT-CLINEMM-DHP-01 — DSH sidecar validator.
 *
 * PURE over the documents it is given: no fetch, no install, no network, no
 * mutation. It reuses the accepted CHP enumerations (`validate.ts`) and the
 * pinned-leaf index produced by `dsh-inventory.ts leaves`.
 *
 * Invariants (each failure carries a stable code):
 *
 *   ID_CONSERVATION  every accepted CHP capability id is present exactly once;
 *                    no duplicate row id; no new candidate collides with an
 *                    accepted id
 *   STATE_ENUM       availability / evidence / comparison / intent are the
 *                    accepted closed sets; a row without anchors carries no
 *                    evidence and cannot assert positive availability
 *   ANCHOR_RESOLVES  every anchor resolves in the pinned leaves index with the
 *                    recorded object id (a wrong-pin or missing path is refused)
 *   MOUNT_GUARD      a package that no shipped bundle patch names cannot be
 *                    recorded as mounted/default-reachable
 *   NO_PROMOTION     DHP-01 awards no qualification: comparison must be
 *                    UNQUALIFIED, intent UNREVIEWED, and a new candidate's
 *                    ClineMM/OpenCode slots must stay comparison-pending
 *   NEGATIVE_SCOPE   an UNKNOWN state records its bounded search scope
 *   RENDER_COVER     the projection has exactly one row per canonical record
 */

import { AVAILABILITY_STATES, COMPARISON_STATES, EVIDENCE_STRENGTHS, INTENT_STATES } from "./validate";

export interface DshAnchor {
	readonly path: string;
	readonly objectType: string;
	readonly objectId: string;
	readonly kind: string;
}

export interface DshSide {
	readonly availability: string;
	readonly evidence: string | null;
	readonly anchors: readonly DshAnchor[];
	readonly mappedPackageDirs?: readonly string[];
	readonly mountedPluginNames?: readonly string[];
	readonly negativeSearchScope: string | null;
}

export interface DshRow {
	readonly id: string;
	readonly id_origin: string;
	readonly domain: string;
	readonly dsh: DshSide;
	readonly clinemm?: DshSide;
	readonly opencode?: DshSide;
	readonly comparison: string;
	readonly intent: string;
}

export interface DshSidecar {
	readonly schema_version: number;
	readonly snapshot_key: string;
	readonly rows: readonly DshRow[];
	readonly newCandidates?: readonly DshRow[];
}

export interface DshCompositionIndex {
	readonly packages: ReadonlyArray<{ readonly dir: string; readonly name: string; readonly mountedBy?: readonly string[] }>;
	readonly bundles: ReadonlyArray<{
		readonly package: string;
		readonly registrations: ReadonlyArray<{ readonly name: string | null }>;
	}>;
}

export interface DshValidationInput {
	readonly sidecar: DshSidecar;
	readonly acceptedIds: readonly string[];
	readonly composition: DshCompositionIndex;
	/** pinned leaf index: path -> blob object id. */
	readonly leaves: ReadonlyMap<string, string>;
	/** rendered projection rows (id per row) for the render-coverage check. */
	readonly renderedIds?: readonly string[];
}

export interface DshValidationResult {
	readonly ok: boolean;
	readonly failures: readonly { readonly code: string; readonly message: string }[];
}

const POSITIVE = new Set<string>(["REACHABLE_GATED", "REACHABLE_DEFAULT"]);
const ACTIVATION_ROLES = new Set<string>(["REGISTRATION", "CONFIG_DEFAULT", "ACTIVATION", "ENTRYPOINT"]);
const CHAIN_ROLES = new Set<string>(["CONSUMER", "POLICY_DECISION", "EFFECT", "STATE_PERSISTENCE", "ACTIVATION", "ENTRYPOINT"]);

export function validateDsh(input: DshValidationInput): DshValidationResult {
	const failures: { code: string; message: string }[] = [];
	const fail = (code: string, message: string) => failures.push({ code, message });
	const accepted = new Set(input.acceptedIds);
	const inherited = input.sidecar.rows;
	const fresh = input.sidecar.newCandidates ?? [];

	// --- ID conservation ------------------------------------------------
	const seen = new Set<string>();
	for (const row of [...inherited, ...fresh]) {
		if (seen.has(row.id)) fail("ID_CONSERVATION", `duplicate row id ${row.id}`);
		seen.add(row.id);
	}
	for (const id of accepted) {
		if (!inherited.some((r) => r.id === id)) fail("ID_CONSERVATION", `accepted CHP id missing from the DSH sidecar: ${id}`);
	}
	for (const row of inherited) {
		if (!accepted.has(row.id)) {
			fail("ID_CONSERVATION", `sidecar row ${row.id} is not an accepted CHP id and is not a declared new candidate`);
		}
	}
	for (const row of fresh) {
		if (accepted.has(row.id)) fail("ID_CONSERVATION", `new candidate ${row.id} collides with an accepted CHP id`);
	}

	// --- names actually mounted by a shipped bundle patch ---------------
	const mountedNames = new Set<string>();
	for (const b of input.composition.bundles) for (const r of b.registrations) if (r.name) mountedNames.add(r.name);
	const pkgByDir = new Map(input.composition.packages.map((p) => [p.dir, p]));

	for (const row of [...inherited, ...fresh]) {
		const side = row.dsh;
		if (!(AVAILABILITY_STATES as readonly string[]).includes(side.availability)) {
			fail("STATE_ENUM", `${row.id}: unknown availability ${side.availability}`);
		}
		if (side.evidence !== null && !(EVIDENCE_STRENGTHS as readonly string[]).includes(side.evidence)) {
			fail("STATE_ENUM", `${row.id}: unknown evidence ${side.evidence}`);
		}
		if (!(COMPARISON_STATES as readonly string[]).includes(row.comparison)) {
			fail("STATE_ENUM", `${row.id}: unknown comparison ${row.comparison}`);
		}
		if (!(INTENT_STATES as readonly string[]).includes(row.intent)) {
			fail("STATE_ENUM", `${row.id}: unknown intent ${row.intent}`);
		}

		for (const a of side.anchors) {
			const oid = input.leaves.get(a.path);
			if (!oid) fail("ANCHOR_RESOLVES", `${row.id}: anchor path absent from the pinned tree: ${a.path}`);
			else if (oid !== a.objectId) {
				fail("ANCHOR_RESOLVES", `${row.id}: stale object id for ${a.path} (recorded ${a.objectId}, pinned ${oid})`);
			}
		}

		if (side.anchors.length === 0 && side.evidence !== null) {
			fail("STATE_ENUM", `${row.id}: declares evidence ${side.evidence} with no anchor`);
		}
		if (POSITIVE.has(side.availability)) {
			const hasActivation = side.anchors.some((a) => a.objectType === "blob" && ACTIVATION_ROLES.has(a.kind));
			const hasChain = side.anchors.some((a) => a.objectType === "blob" && CHAIN_ROLES.has(a.kind));
			if (!hasActivation || !hasChain) {
				fail("MOUNT_GUARD", `${row.id}: positive availability ${side.availability} without an activation and a production-chain anchor`);
			}
		}

		for (const name of side.mountedPluginNames ?? []) {
			if (!mountedNames.has(name)) {
				fail("MOUNT_GUARD", `${row.id}: ${name} is recorded as mounted but no shipped bundle patch names it`);
			}
		}
		if (side.availability === "REACHABLE_DEFAULT" && (side.mountedPluginNames ?? []).length === 0) {
			fail("MOUNT_GUARD", `${row.id}: REACHABLE_DEFAULT with no bundle-mounted plugin name`);
		}
		for (const dir of side.mappedPackageDirs ?? []) {
			if (!pkgByDir.has(dir)) fail("MOUNT_GUARD", `${row.id}: mapped package dir ${dir} is not a pinned first-party package`);
		}

		if (side.availability === "UNKNOWN" && (side.negativeSearchScope === null || side.negativeSearchScope.length === 0)) {
			fail("NEGATIVE_SCOPE", `${row.id}: UNKNOWN availability without a recorded bounded search scope`);
		}

		if (row.comparison !== "UNQUALIFIED") fail("NO_PROMOTION", `${row.id}: comparison ${row.comparison} is not allowed in DHP-01`);
		if (row.intent !== "UNREVIEWED") fail("NO_PROMOTION", `${row.id}: intent ${row.intent} is not allowed in DHP-01`);
	}

	for (const row of fresh) {
		const slots: Array<[string, DshSide | undefined]> = [
			["clinemm", row.clinemm],
			["opencode", row.opencode],
		];
		for (const [sideName, slot] of slots) {
			if (!slot) {
				fail("NO_PROMOTION", `${row.id}: new candidate must carry an explicit comparison-pending ${sideName} slot`);
				continue;
			}
			if (slot.availability !== "UNKNOWN" || slot.evidence !== null) {
				fail("NO_PROMOTION", `${row.id}: comparison-pending ${sideName} slot must stay UNKNOWN with no evidence in DHP-01`);
			}
		}
	}

	if (input.renderedIds) {
		const canonical = [...inherited, ...fresh].map((r) => r.id);
		if (input.renderedIds.length !== canonical.length) {
			fail("RENDER_COVER", `projection has ${input.renderedIds.length} rows for ${canonical.length} canonical records`);
		}
		for (const id of canonical) {
			if (!input.renderedIds.includes(id)) fail("RENDER_COVER", `projection omits canonical record ${id}`);
		}
	}

	return { ok: failures.length === 0, failures };
}

