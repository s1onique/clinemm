/**
 * ACT-CLINEMM-VTK-CQ-05-C2 — P0-A: repository-owned EXTERNAL DEPENDENCY CONTENT
 * COMMITMENT for the canonical compiled-artifact route.
 *
 * WHY THIS EXISTS
 * ---------------
 * The predecessor (C1) reported `COMPLETE_WHOLE_FILE` while binding only the
 * COMMITTED repository closure. The actual bytes compiled by `elm make` also
 * include the EXTERNAL Elm packages (elm/core, elm/json, ... elm-explorations/test)
 * resolved from an ELM_HOME cache. Those package bytes were NOT committed and
 * were never content-pinned: a changed or substituted package would silently
 * produce a different artifact while the descriptor still looked complete.
 *
 * This module makes the external dependency set a CONTENT COMMITMENT owned by
 * the repository (a versioned committed file) and provides the deterministic
 * content digest used to verify the bytes actually consumed by the build and L2.
 *
 * WHAT IS PINNED / WHAT IS EXCLUDED
 * ---------------------------------
 * Material (pinned) bytes per package = `elm.json` + every file under `src/**`.
 * Those are the bytes `elm make` reads to compile. Everything else in a package
 * directory (artifacts.dat, docs.json, README.md, LICENSE) is excluded, and the
 * resolver cache metadata (registry.dat, lock) is excluded — a missing registry
 * prevents *offline resolution* (a preflight failure) but its bytes are not
 * compiled into the artifact, so it is not a content-commitment input.
 *
 * HONEST LIMIT: this is a deterministic content digest over DECLARED material
 * bytes, computed from cache content. It is not an authenticated supply-chain
 * attestation; it detects missing, unexpected or differing content and resolver
 * drift against the committed set, bounded to the declared environment.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** Repository-owned commitment path (relative to the repo root). */
export const ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH =
	"apps/vscode/elm/task-work-ledger/elm-external-packages.commitment.json";

/** Schema this module understands. */
export const ELM_EXTERNAL_DEPENDENCY_COMMITMENT_SCHEMA = "cq05c2-elm-external-package-content-commitment-v1";

/** The pinned Elm compiler major.minor.patch the commitment is declared against. */
export const ELM_COMMITTED_VERSION = "0.19.2";

export interface ExternalDependencyPackage {
	readonly name: string;
	readonly version: string;
	readonly materialFileCount: number;
	readonly contentDigest: string;
}

export interface ExternalDependencyExclusion {
	readonly pattern: string;
	readonly reason: string;
}

export interface ExternalDependencyCommitment {
	readonly schema: string;
	readonly elmVersion: string;
	readonly resolvedFrom: string;
	readonly digestAlgorithm: string;
	readonly packages: readonly ExternalDependencyPackage[];
	readonly exclusions: readonly ExternalDependencyExclusion[];
}

export interface CommitmentReason {
	readonly code: string;
	readonly detail?: string;
}

export interface ParsedCommitment {
	readonly commitment: ExternalDependencyCommitment | null;
	readonly reasons: readonly CommitmentReason[];
	/** Set fingerprint over the committed package set (for descriptor binding). */
	readonly setFingerprint: string | null;
}

const PACKAGE_NAME = /^[a-z0-9-]+\/[a-z0-9-]+$/;
const PACKAGE_VERSION = /^\d+\.\d+\.\d+$/;

function sha256Hex(data: Buffer | string): string {
	return createHash("sha256").update(data).digest("hex");
}

function isObj(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Deterministic, sorted material-file discovery for one package version dir. */
function collectMaterialPaths(packageDir: string): string[] {
	const out: string[] = [];
	const walk = (absDir: string, prefix: string): void => {
		for (const entry of readdirSync(absDir, { withFileTypes: true })) {
			const rel = prefix.length > 0 ? `${prefix}/${entry.name}` : entry.name;
			const abs = join(absDir, entry.name);
			if (entry.isDirectory()) walk(abs, rel);
			else if (entry.isFile() && (rel === "elm.json" || rel.startsWith("src/"))) out.push(rel);
		}
	};
	walk(packageDir, "");
	out.sort();
	return out;
}

/**
 * The canonical material content digest of one package version directory.
 * Throws when the package directory cannot be enumerated (a read failure must
 * refuse, never shrink the input set to empty).
 */
export function materialPackageContentDigest(packageDir: string): string {
	if (!statSync(packageDir).isDirectory()) {
		throw new Error(`not a package directory: ${packageDir}`);
	}
	const files = collectMaterialPaths(packageDir);
	if (files.length === 0) {
		throw new Error(`no material files (elm.json/src/**) under ${packageDir}`);
	}
	const lines = files.map((f) => `${f}\t${sha256Hex(readFileSync(join(packageDir, f)))}`);
	return `sha256:${sha256Hex(lines.join("\n"))}`;
}

/**
 * ACT-CLINEMM-VTK-CQ-05-C3 — the ACTUAL material-file count of a package version
 * directory (`elm.json` + `src/**`). Used to verify the committed
 * `materialFileCount`; an added/deleted material file changes the count and is
 * detected independently of the digest. Throws on an unreadable package dir (a
 * read failure must refuse, never shrink the set).
 */
export function materialPackageFileCount(packageDir: string): number {
	if (!statSync(packageDir).isDirectory()) {
		throw new Error(`not a package directory: ${packageDir}`);
	}
	const files = collectMaterialPaths(packageDir);
	if (files.length === 0) {
		throw new Error(`no material files (elm.json/src/**) under ${packageDir}`);
	}
	return files.length;
}

/** The deterministic set fingerprint of a parsed commitment. */
export function externalDependencySetFingerprint(commitment: ExternalDependencyCommitment): string {
	const lines = [...commitment.packages]
		.map((p) => `${p.name}@${p.version}\t${p.contentDigest}`)
		.sort();
	return `sha256:${sha256Hex(lines.join("\n"))}`;
}

/** Strict, versioned parser. Never infers validity from a self-report. */
export function parseExternalDependencyCommitment(text: string): ParsedCommitment {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return { commitment: null, reasons: [{ code: "COMMITMENT_PARSE_ERROR" }], setFingerprint: null };
	}
	if (!isObj(json)) {
		return { commitment: null, reasons: [{ code: "COMMITMENT_NOT_OBJECT" }], setFingerprint: null };
	}
	const reasons: CommitmentReason[] = [];
	if (json.schema !== ELM_EXTERNAL_DEPENDENCY_COMMITMENT_SCHEMA) {
		reasons.push({ code: "COMMITMENT_SCHEMA_MISMATCH", detail: String(json.schema) });
	}
	if (json.elmVersion !== ELM_COMMITTED_VERSION) {
		reasons.push({ code: "COMMITMENT_ELM_VERSION_MISMATCH", detail: String(json.elmVersion) });
	}
	if (typeof json.resolvedFrom !== "string" || json.resolvedFrom.length === 0) {
		reasons.push({ code: "COMMITMENT_RESOLVED_FROM_MISSING" });
	}
	if (typeof json.digestAlgorithm !== "string" || json.digestAlgorithm.length === 0) {
		reasons.push({ code: "COMMITMENT_DIGEST_ALGORITHM_MISSING" });
	}
	const packagesRaw = json.packages;
	const packages: ExternalDependencyPackage[] = [];
	if (!Array.isArray(packagesRaw) || packagesRaw.length === 0) {
		reasons.push({ code: "COMMITMENT_PACKAGES_EMPTY" });
	} else {
		const seen = new Set<string>();
		for (const p of packagesRaw) {
			if (!isObj(p)) {
				reasons.push({ code: "COMMITMENT_PACKAGE_INVALID" });
				continue;
			}
			const name = p.name;
			const version = p.version;
			if (typeof name !== "string" || !PACKAGE_NAME.test(name)) {
				reasons.push({ code: "COMMITMENT_PACKAGE_NAME_INVALID", detail: String(name) });
				continue;
			}
			if (typeof version !== "string" || !PACKAGE_VERSION.test(version)) {
				reasons.push({ code: "COMMITMENT_PACKAGE_VERSION_INVALID", detail: String(version) });
				continue;
			}
			const key = `${name}@${version}`;
			if (seen.has(key)) {
				reasons.push({ code: "COMMITMENT_PACKAGE_DUPLICATE", detail: key });
				continue;
			}
			seen.add(key);
			const digest = p.contentDigest;
			if (typeof digest !== "string" || !/^sha256:[0-9a-f]{64}$/.test(digest)) {
				reasons.push({ code: "COMMITMENT_PACKAGE_DIGEST_INVALID", detail: key });
				continue;
			}
			const count = p.materialFileCount;
			if (typeof count !== "number" || !Number.isInteger(count) || count <= 0) {
				reasons.push({ code: "COMMITMENT_PACKAGE_FILE_COUNT_INVALID", detail: key });
				continue;
			}
			packages.push({ name, version, materialFileCount: count, contentDigest: digest });
		}
	}
	const exclusionsRaw = json.exclusions;
	const exclusions: ExternalDependencyExclusion[] = [];
	if (!Array.isArray(exclusionsRaw) || exclusionsRaw.length === 0) {
		reasons.push({ code: "COMMITMENT_EXCLUSIONS_MISSING" });
	} else {
		for (const e of exclusionsRaw) {
			if (!isObj(e) || typeof e.pattern !== "string" || typeof e.reason !== "string") {
				reasons.push({ code: "COMMITMENT_EXCLUSION_INVALID" });
				continue;
			}
			exclusions.push({ pattern: e.pattern, reason: e.reason });
		}
	}
	if (reasons.length > 0) return { commitment: null, reasons, setFingerprint: null };
	const commitment: ExternalDependencyCommitment = {
		schema: json.schema as string,
		elmVersion: json.elmVersion as string,
		resolvedFrom: json.resolvedFrom as string,
		digestAlgorithm: json.digestAlgorithm as string,
		packages,
		exclusions,
	};
	return { commitment, reasons: [], setFingerprint: externalDependencySetFingerprint(commitment) };
}

export interface ResolvedDependency {
	readonly name: string;
	readonly version: string;
}

/** Resolve the exact dependency set declared by elm.json (direct + indirect). */
export function resolvedDependencySetFromElmJson(elmJsonText: string): ResolvedDependency[] {
	const parsed = JSON.parse(elmJsonText) as unknown;
	if (!isObj(parsed)) throw new Error("elm.json is not an object");
	const deps = parsed.dependencies;
	if (!isObj(deps)) throw new Error("elm.json declares no dependencies");
	const out: ResolvedDependency[] = [];
	for (const group of ["direct", "indirect"]) {
		const g = deps[group];
		if (!isObj(g)) continue;
		for (const [name, version] of Object.entries(g)) {
			if (typeof version === "string") out.push({ name, version });
		}
	}
	return out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** Resolver drift / incomplete closure: the resolved set must equal the commitment set exactly. */
export function verifyResolverCorrespondence(
	elmJsonText: string,
	commitment: ExternalDependencyCommitment,
): { ok: boolean; reasons: CommitmentReason[] } {
	const reasons: CommitmentReason[] = [];
	let resolved: ResolvedDependency[];
	try {
		resolved = resolvedDependencySetFromElmJson(elmJsonText);
	} catch (error) {
		return { ok: false, reasons: [{ code: "RESOLVER_ELM_JSON_UNREADABLE", detail: String(error) }] };
	}
	const committed = new Map(commitment.packages.map((p) => [`${p.name}@${p.version}`, p]));
	const resolvedKeys = new Set(resolved.map((r) => `${r.name}@${r.version}`));
	for (const r of resolved) {
		const key = `${r.name}@${r.version}`;
		if (!committed.has(key)) reasons.push({ code: "RESOLVER_DEPENDENCY_UNPINNED", detail: key });
	}
	for (const key of committed.keys()) {
		if (!resolvedKeys.has(key)) reasons.push({ code: "COMMITMENT_PACKAGE_NOT_RESOLVED", detail: key });
	}
	return { ok: reasons.length === 0, reasons };
}

export interface ExternalDependencyVerification {
	readonly ok: boolean;
	readonly reasons: readonly CommitmentReason[];
	readonly observed: readonly { name: string; version: string; contentDigest: string }[];
}

/**
 * Independently verify that an ELM_HOME package root actually contains EXACTLY
 * the committed material content. Detects missing packages, differing content,
 * unreadable packages and an unexpected version of a committed package name.
 */
export function verifyExternalDependencyContents(
	elmHomePackagesDir: string,
	commitment: ExternalDependencyCommitment,
): ExternalDependencyVerification {
	const reasons: CommitmentReason[] = [];
	const observed: { name: string; version: string; contentDigest: string }[] = [];
	for (const p of commitment.packages) {
		const dir = join(elmHomePackagesDir, p.name, p.version);
		let digest: string;
		try {
			digest = materialPackageContentDigest(dir);
		} catch (error) {
			reasons.push({ code: "EXTERNAL_PACKAGE_MISSING", detail: `${p.name}@${p.version}: ${String(error)}` });
			continue;
		}
		if (digest !== p.contentDigest) {
			reasons.push({
				code: "EXTERNAL_PACKAGE_CONTENT_MISMATCH",
				detail: `${p.name}@${p.version} committed=${p.contentDigest.slice(0, 23)} actual=${digest.slice(0, 23)}`,
			});
		}
		// ACT-CLINEMM-VTK-CQ-05-C3 — verify the ACTUAL material-file count against the
		// committed count. An added/removed material file is detected even if a digest
		// collision were possible, and the count is the declared set size.
		try {
			const actualCount = materialPackageFileCount(dir);
			if (actualCount !== p.materialFileCount) {
				reasons.push({
					code: "EXTERNAL_PACKAGE_FILE_COUNT_MISMATCH",
					detail: `${p.name}@${p.version} committed=${p.materialFileCount} actual=${actualCount}`,
				});
			}
		} catch (error) {
			reasons.push({ code: "EXTERNAL_PACKAGE_MISSING", detail: `${p.name}@${p.version}: ${String(error)}` });
		}
		observed.push({ name: p.name, version: p.version, contentDigest: digest });
	}
	// An unexpected version of a committed package name is resolver drift.
	const committedNames = new Set(commitment.packages.map((p) => p.name));
	for (const name of committedNames) {
		const nameDir = join(elmHomePackagesDir, name);
		let versions: string[] = [];
		try {
			versions = readdirSync(nameDir, { withFileTypes: true })
				.filter((e) => e.isDirectory())
				.map((e) => e.name);
		} catch {
			continue;
		}
		const allowed = new Set(commitment.packages.filter((p) => p.name === name).map((p) => p.version));
		for (const v of versions) {
			if (!allowed.has(v)) reasons.push({ code: "EXTERNAL_UNEXPECTED_VERSION", detail: `${name}@${v}` });
		}
	}
	return { ok: reasons.length === 0, reasons, observed };
}
