#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-04-B — periodic comparison drift detection, private staging
 * and controlled publication.
 *
 * One CLI over the CHP-01..CHP-04-A substrate.
 *
 *   --mode detect    READ-ONLY. Compare the accepted comparison epoch with an
 *                    explicit candidate committed tree and report drift.
 *   --mode stage     Create a fresh private staging root, mechanically advance
 *                    the ClineMM snapshot with advance-comparison-snapshot.ts,
 *                    rebind ONLY unchanged anchors, and (with --review) apply a
 *                    review receipt, validate and render the candidate.
 *   --mode publish   Controlled NON-MUTATING proposal gate (ACT-CLINEMM-CHP-04-B-C1).
 *                    A validated candidate is NOT an accepted epoch. With the
 *                    explicit operator authorization --authorize-publish the
 *                    tool prepares ONE immutable local proposal commit OBJECT
 *                    (plumbing only: read-tree + write-tree + commit-tree in a
 *                    temporary index). It NEVER moves the checked-out branch,
 *                    NEVER writes the index or worktree and never pushes. A
 *                    proposal is reported as PROPOSAL_READY with its exact
 *                    identity for operator-owned integration; the tool itself
 *                    never reports ACCEPTED. Legacy semantics of
 *                    --authorize-publish (branch update + reset --hard) are
 *                    RETIRED: the flag now only authorizes a proposal object.
 *
 * What the machine does NOT do: fetch, install, execute upstream code, push,
 * release, dereference symlinks, attribute submodule contents, or decide that
 * two capabilities are equivalent. It detects drift and manages evidence
 * identity. Equivalence, uniqueness, runtime behaviour and any downgrade of a
 * claim are reviewer decisions recorded in a review receipt.
 *
 * ---------------------------------------------------------------------------
 * Stable-release observation contract (metadata only; an offline run is a
 * first-class mode and never blocks local ClineMM drift accounting).
 * ---------------------------------------------------------------------------
 *
 * Permitted metadata endpoint (documented; never called by this ACT):
 *   https://api.github.com/repos/anomalyco/opencode/releases?per_page=10
 *   fields used: tag_name, draft, prerelease, target_commitish
 *
 * Stable selection rules:
 *   - only a non-draft, non-prerelease tag is an admissible stable candidate;
 *   - a dev/prerelease/rc/alpha/beta/nightly/canary/next tag is NEVER stable;
 *   - the newest release is chosen by the release metadata order returned by
 *     the endpoint, NEVER by lexical string sorting of tag names;
 *   - a stable candidate is NOT a comparison pin until its commit and tree are
 *     independently verified to exist in approved local object custody.
 *
 * Outcome vocabulary:
 *   SAME_VERIFIED_STABLE     latest admissible stable metadata observed AND it
 *                            carries a commit identity equal to the accepted
 *                            commit (and matching tree when supplied)
 *   STABLE_METADATA_UNVERIFIED release metadata names the accepted stable tag
 *                            but supplies no verified commit/tree identity
 *                            (a tag name or target_commitish is NOT identity);
 *                            retain the pin, freshness UNKNOWN
 *   NEW_STABLE_OBSERVED      a different stable release candidate exists;
 *                            pending until commit/tree + local object custody
 *                            are verified
 *   METADATA_UNAVAILABLE     no observation (offline / failed / invalid /
 *                            rate-limited) or not admissible; retain the
 *                            existing stable pin and say freshness is UNKNOWN
 *   TAG_IDENTITY_CONFLICT    an existing tag points to a different object, or
 *                            the observation conflicts with custody; refuse
 *                            advancement
 *
 * The bounded metadata read lives in observe-release.ts (fixed canonical
 * endpoint https://api.github.com/repos/anomalyco/opencode/releases/latest,
 * no credentials, bounded timeout and response size) and emits exactly the
 * observation JSON consumed by --release-observation. Retrieval time is
 * recorded ONLY in that observation file, never in the deterministic report.
 *
 * ---------------------------------------------------------------------------
 * Drift dispositions (machine) are separate from semantic dispositions (review
 * receipt). Machine dispositions:
 *   NO_CHANGE                 pins identical, no new epoch
 *   UNCHANGED_REBOUND         anchors/docs conserved for this ID
 *   CHANGED_REVIEW_REQUIRED   affected comparison blocked from carry-forward
 *   STALE_UNQUALIFIED         a supporting anchor is absent; review/downgrade
 *   DISCOVERY_REVIEW_REQUIRED new/changed candidate-bearing area not covered by
 *                             any existing ID anchor
 *   METADATA_UNAVAILABLE      release freshness unknown (dimension level)
 *   BLOCKED                   concrete reason recorded; no publication
 *
 * Usage:
 *   bun factory/scripts/harness-parity/maintain-comparison.ts --mode detect [--root .]
 *   bun factory/scripts/harness-parity/maintain-comparison.ts --mode stage \
 *     --candidate-commit <oid> --stage-root <private dir> --review <receipt.json>
 *   bun factory/scripts/harness-parity/maintain-comparison.ts --mode publish \
 *     --stage-root <private dir> --authorize-publish
 *
 * Operator-owned integration of a PROPOSAL_READY proposal (exact safe manual
 * procedure, normal repository policy — no force, no reset):
 *   1. verify the reviewed base is still the checked-out commit:
 *        git rev-parse HEAD            == publication.base_commit
 *   2. fast-forward only (refuses on a dirty worktree or a moved HEAD):
 *        git merge --ff-only <publication.proposal_commit>
 *   3. verify and re-validate:
 *        git rev-parse HEAD            == publication.proposal_commit
 *        git status --porcelain --untracked-files=no   (empty)
 *        bun factory/scripts/harness-parity/validate.ts
 * The tool itself never performs any of these steps.
 *
 * Exit codes: 0 = report emitted, state is not BLOCKED; 3 = state BLOCKED;
 * 1 = internal error; 2 = usage error.
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve as resolvePath, sep } from "node:path";
import { type InventoryRepository, type LeafClass, classifyLeaf, isProductBearingLeaf } from "./classify";
import { parseLsTreeLong } from "./collect-source-inventory";
import {
	PROJECTION_CARDS,
	PROJECTION_CSV,
	PROJECTION_MD,
	PROJECTION_SUMMARY,
	renderClaimCards,
	renderCsv,
	renderDecisionSummary,
	renderMarkdown,
} from "./render-matrix";
import {
	type Anchor,
	type CapabilityRecord,
	type CatalogueDocument,
	loadRepositoryDocuments,
	validate,
} from "./validate";

export const ACT_ID = "ACT-CLINEMM-CHP-04-B-C1";
export const INVENTORY_DIR = "factory/inventories/harness-parity";
export const LEAVES_DIR = `${INVENTORY_DIR}/leaves`;
export const PINS_PATH = `${INVENTORY_DIR}/pins.json`;
export const INVENTORY_PATH = `${INVENTORY_DIR}/source-inventory.json`;
export const CATALOGUE_PATH = `${INVENTORY_DIR}/capabilities.json`;
export const COVERAGE_PATH = `${INVENTORY_DIR}/coverage.json`;
export const PROJECTION_DIR = "docs/upstream-parity";

/** Path prefixes a publication proposal is allowed to touch (non-product delta). */
export const PUBLICATION_ALLOWED_PREFIXES = [
	`${INVENTORY_DIR}/`,
	`${PROJECTION_DIR}/`,
	`.factory/evidence/${ACT_ID}/`,
] as const;

/** Repository roots a stage root or a report destination must never write into. */
export const ACCEPTED_SUBSTRATE_DIRS = [INVENTORY_DIR, PROJECTION_DIR] as const;

const ADVANCE_SCRIPT = join(import.meta.dir, "advance-comparison-snapshot.ts");

// ---------------------------------------------------------------------------
// git / hashing primitives (read-only plumbing; the only write is publication)
// ---------------------------------------------------------------------------

function git(repo: string, args: readonly string[], env?: Record<string, string>) {
	const r = spawnSync("git", ["-C", repo, ...args], {
		encoding: "utf8",
		maxBuffer: 1024 * 1024 * 256,
		env: env ? { ...process.env, ...env } : process.env,
	});
	return { status: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function sha256(text: string | Buffer): string {
	return createHash("sha256").update(text).digest("hex");
}

function sha256File(path: string): string {
	return sha256(readFileSync(path));
}

export interface LeafEntry {
	readonly path: string;
	readonly mode: string;
	readonly objectType: "blob" | "commit";
	readonly objectId: string;
	readonly sizeBytes: number | null;
}

export interface ChangeRow {
	readonly path: string;
	readonly status: "ADDED" | "REMOVED" | "CHANGED" | "RENAMED";
	readonly objectType: "blob" | "commit";
	readonly mode: string;
	readonly previousObjectId: string | null;
	readonly objectId: string | null;
	readonly modeChanged: boolean;
	readonly typeChanged: boolean;
	readonly identityChanged: boolean;
	readonly classification: LeafClass;
	readonly ruleId: string;
	readonly productBearing: boolean;
	readonly reviewDomain: string;
	readonly renamedFrom?: string;
}

export interface TreeDiff {
	readonly added: readonly string[];
	readonly removed: readonly string[];
	readonly changed: readonly string[];
	readonly renamed: readonly { from: string; to: string; score: number }[];
	readonly changes: readonly ChangeRow[];
}

function reviewDomain(path: string): string {
	const parts = path.split("/");
	if (parts[0] === "sdk" && parts[1] === "packages" && parts.length > 2) return `${parts[0]}/${parts[1]}/${parts[2]}`;
	if (parts.length > 1) return `${parts[0]}/${parts[1]}`;
	return parts[0] as string;
}

/** `git ls-tree -r -l <commit>` -> path -> leaf entry (committed tree only). */
function lsTreeEntries(repo: string, commit: string): Map<string, LeafEntry> {
	const r = git(repo, ["-c", "core.quotepath=false", "ls-tree", "-r", "-l", commit]);
	if (r.status !== 0) throw new Error(`ls-tree failed for ${commit}: ${r.stderr.trim()}`);
	const out = new Map<string, LeafEntry>();
	for (const line of parseLsTreeLong("clinemm", r.stdout)) {
		out.set(line.path, {
			path: line.path,
			mode: line.mode,
			objectType: line.objectType,
			objectId: line.objectId,
			sizeBytes: line.sizeBytes,
		});
	}
	return out;
}

/** `git ls-tree -r -t -d <commit>` -> directory path -> tree object id. */
function lsTreeDirs(repo: string, commit: string): Map<string, string> {
	const r = git(repo, ["-c", "core.quotepath=false", "ls-tree", "-r", "-t", "-d", commit]);
	if (r.status !== 0) throw new Error(`ls-tree -d failed for ${commit}: ${r.stderr.trim()}`);
	const out = new Map<string, string>();
	for (const line of r.stdout.split("\n")) {
		if (line.length === 0) continue;
		const tab = line.indexOf("\t");
		if (tab < 0) continue;
		const [, objectType, objectId] = line.slice(0, tab).trim().split(/\s+/);
		if (objectType !== "tree" || !objectId) continue;
		out.set(line.slice(tab + 1), objectId);
	}
	return out;
}

/** Recorded rename correspondence from `git diff --find-renames`. */
function detectRenames(repo: string, base: string, cand: string): Map<string, { from: string; score: number }> {
	const r = git(repo, ["diff", "--find-renames", "--name-status", "-z", "--no-abbrev", base, cand]);
	const out = new Map<string, { from: string; score: number }>();
	if (r.status !== 0) return out;
	const tokens = r.stdout.split("\0");
	let i = 0;
	while (i < tokens.length) {
		const status = tokens[i] as string;
		if (status.length === 0) {
			i += 1;
			continue;
		}
		if (status.startsWith("R")) {
			const from = tokens[i + 1] as string;
			const to = tokens[i + 2] as string;
			const score = Number.parseInt(status.slice(1), 10);
			if (from && to) out.set(to, { from, score: Number.isFinite(score) ? score : 0 });
			i += 3;
			continue;
		}
		i += 2;
	}
	return out;
}

/** Diff two committed trees by path, object type, mode and object identity. */
export function diffTrees(repo: string, repository: InventoryRepository, baseCommit: string, candCommit: string): TreeDiff {
	const base = lsTreeEntries(repo, baseCommit);
	const cand = lsTreeEntries(repo, candCommit);
	const renames = detectRenames(repo, baseCommit, candCommit);
	const renameSources = new Set<string>();
	for (const v of renames.values()) renameSources.add(v.from);

	const allPaths = [...new Set([...base.keys(), ...cand.keys()])].sort();
	const changes: ChangeRow[] = [];
	const added: string[] = [];
	const removed: string[] = [];
	const changed: string[] = [];
	const renamed: { from: string; to: string; score: number }[] = [];

	for (const path of allPaths) {
		const b = base.get(path);
		const c = cand.get(path);
		const cls = classifyLeaf(repository, path);
		const baseFields = {
			classification: cls.classification,
			ruleId: cls.ruleId,
			productBearing: isProductBearingLeaf(repository, path),
			reviewDomain: reviewDomain(path),
		};
		if (b && !c) {
			if (renameSources.has(path)) continue;
			removed.push(path);
			changes.push({
				path,
				status: "REMOVED",
				objectType: b.objectType,
				mode: b.mode,
				previousObjectId: b.objectId,
				objectId: null,
				modeChanged: false,
				typeChanged: false,
				identityChanged: false,
				...baseFields,
			});
			continue;
		}
		if (c && !b) {
			const rename = renames.get(path);
			if (rename) {
				renamed.push({ from: rename.from, to: path, score: rename.score });
				changes.push({
					path,
					status: "RENAMED",
					objectType: c.objectType,
					mode: c.mode,
					previousObjectId: base.get(rename.from)?.objectId ?? null,
					objectId: c.objectId,
					modeChanged: false,
					typeChanged: false,
					identityChanged: true,
					renamedFrom: rename.from,
					...baseFields,
				});
				continue;
			}
			added.push(path);
			changes.push({
				path,
				status: "ADDED",
				objectType: c.objectType,
				mode: c.mode,
				previousObjectId: null,
				objectId: c.objectId,
				modeChanged: false,
				typeChanged: false,
				identityChanged: false,
				...baseFields,
			});
			continue;
		}
		if (!b || !c) continue;
		const modeChanged = b.mode !== c.mode;
		const typeChanged = b.objectType !== c.objectType;
		const identityChanged = b.objectId !== c.objectId;
		if (!modeChanged && !typeChanged && !identityChanged) continue;
		changed.push(path);
		changes.push({
			path,
			status: "CHANGED",
			objectType: c.objectType,
			mode: c.mode,
			previousObjectId: b.objectId,
			objectId: c.objectId,
			modeChanged,
			typeChanged,
			identityChanged,
			...baseFields,
		});
	}
	return { added, removed, changed, renamed, changes };
}

// ---------------------------------------------------------------------------
// deterministic path-token extraction (declared dependency perimeter)
// ---------------------------------------------------------------------------

const TOKEN_RE = /[A-Za-z0-9_./-]+/g;
const FILE_EXT_RE = /\.(ts|tsx|js|jsx|mjs|cjs|json|md|mdx|yml|yaml|rs|elm|dfy|toml|sh|tsv)$/i;

/**
 * Deterministic extraction of repository-path-like tokens from a free-text
 * reference (negative-search perimeter or normative contract text). These are
 * DECLARED REFERENCES, not inferred dependencies: whenever a referenced path
 * changed in the candidate tree the referring claim is invalidated for review.
 */
export function extractPathTokens(text: string | null | undefined): string[] {
	if (!text) return [];
	const out = new Set<string>();
	for (const m of String(text).matchAll(TOKEN_RE)) {
		const token = (m[0] as string).replace(/[.,;:)]+$/g, "");
		if (token.length < 3) continue;
		if (token.startsWith("http")) continue;
		if (/^[0-9a-f]{7,40}$/i.test(token)) continue;
		const hasSlash = token.includes("/");
		if (!hasSlash && !FILE_EXT_RE.test(token)) continue;
		out.add(token);
	}
	return [...out].sort();
}

/** Does a declared path token reference a changed candidate path? */
export function tokenMatchesChange(token: string, changePath: string): boolean {
	if (changePath === token) return true;
	if (changePath.startsWith(token + "/")) return true;
	if (changePath.endsWith("/" + token)) return true;
	return false;
}

function tokensAffected(tokens: readonly string[], changedPaths: readonly string[]): string[] {
	const matched: string[] = [];
	for (const token of tokens) {
		if (changedPaths.some((p) => tokenMatchesChange(token, p))) matched.push(token);
	}
	return matched.sort();
}

function contractTextOf(cap: CapabilityRecord): string {
	const c = cap.contract;
	if (!c) return "";
	const parts: string[] = [];
	for (const v of [c.actor, c.precondition, c.action, c.observableResult, c.failureAuthority]) {
		if (typeof v === "string") parts.push(v);
	}
	for (const v of [...(c.commonDimensions ?? []), ...(c.differingDimensions ?? [])]) parts.push(v);
	return parts.join("\n");
}

// ---------------------------------------------------------------------------
// canonical accepted-epoch state (read-only)
// ---------------------------------------------------------------------------

interface SnapshotMeta {
	readonly key: string;
	readonly repository?: string;
	readonly commit: string;
	readonly tree: string;
	readonly leafCount: number;
	readonly pendingCount?: number;
	readonly leavesFile?: string;
}

interface CanonicalState {
	readonly inventory: Record<string, any>;
	readonly catalogue: Record<string, any>;
	readonly coverage: Record<string, any>;
	readonly pins: Record<string, any>;
	readonly clinemmKey: string;
	readonly clinemmCommit: string;
	readonly clinemmTree: string;
	readonly opencodeKey: string;
	readonly opencodeCommit: string;
	readonly opencodeTree: string;
	readonly opencodeTag: string;
	readonly digests: { catalogue_sha256: string; coverage_sha256: string; inventory_sha256: string; pins_sha256: string };
}

function snapshotSide(snap: SnapshotMeta, repos: Record<string, any>): string | null {
	if (snap.repository) {
		for (const [k, v] of Object.entries(repos)) {
			if (v.repository === snap.repository) return k;
		}
		if (snap.repository.endsWith("/clinemm")) return "clinemm";
		if (snap.repository.endsWith("/opencode")) return "opencode";
	}
	for (const k of Object.keys(repos)) {
		if (snap.key === k || snap.key.startsWith(k + "-")) return k;
	}
	return null;
}

function activeSnapshot(inventory: Record<string, any>, side: string): SnapshotMeta {
	const pin = inventory.repositories[side] as { commit: string; tree: string };
	const snapshots = inventory.snapshots as SnapshotMeta[];
	const matches = snapshots.filter(
		(s) => snapshotSide(s, inventory.repositories) === side && s.commit === pin.commit && s.tree === pin.tree,
	);
	if (matches.length !== 1) {
		throw new Error(
			`active ${side} pin ${pin.commit}/${pin.tree} resolves to ${matches.length} snapshots (expected exactly 1)`,
		);
	}
	return matches[0] as SnapshotMeta;
}

function readCanonical(root: string): CanonicalState {
	const read = (rel: string) => readFileSync(join(root, rel), "utf8");
	const inventory = JSON.parse(read(INVENTORY_PATH)) as Record<string, any>;
	const catalogue = JSON.parse(read(CATALOGUE_PATH)) as Record<string, any>;
	const coverage = JSON.parse(read(COVERAGE_PATH)) as Record<string, any>;
	const pins = JSON.parse(read(PINS_PATH)) as Record<string, any>;
	const clinemm = activeSnapshot(inventory, "clinemm");
	const opencode = activeSnapshot(inventory, "opencode");
	return {
		inventory,
		catalogue,
		coverage,
		pins,
		clinemmKey: clinemm.key,
		clinemmCommit: clinemm.commit,
		clinemmTree: clinemm.tree,
		opencodeKey: opencode.key,
		opencodeCommit: opencode.commit,
		opencodeTree: opencode.tree,
		opencodeTag: String(pins.repositories.opencode.ref),
		digests: {
			catalogue_sha256: sha256(read(CATALOGUE_PATH)),
			coverage_sha256: sha256(read(COVERAGE_PATH)),
			inventory_sha256: sha256(read(INVENTORY_PATH)),
			pins_sha256: sha256(read(PINS_PATH)),
		},
	};
}

function readLeafTsv(file: string): Map<string, LeafEntry> {
	const out = new Map<string, LeafEntry>();
	if (!existsSync(file)) return out;
	for (const line of readFileSync(file, "utf8").split("\n").slice(1)) {
		if (!line) continue;
		const [path, mode, objectType, objectId, size] = line.split("\t");
		if (!path || !mode || !objectId) continue;
		out.set(path, {
			path,
			mode,
			objectType: objectType === "commit" ? "commit" : "blob",
			objectId,
			sizeBytes: size === "" || size === undefined ? null: Number.parseInt(size, 10),
		});
	}
	return out;
}

function readDirsTsv(file: string): Map<string, string> {
	const out = new Map<string, string>();
	if (!existsSync(file)) return out;
	for (const line of readFileSync(file, "utf8").split("\n").slice(1)) {
		if (!line) continue;
		const [path, objectId] = line.split("\t");
		if (!path || !objectId) continue;
		out.set(path, objectId);
	}
	return out;
}

// ---------------------------------------------------------------------------
// stable-release observation (metadata only; offline is a first-class mode)
// ---------------------------------------------------------------------------

export type ReleaseOutcome =
	| "SAME_VERIFIED_STABLE"
	| "STABLE_METADATA_UNVERIFIED"
	| "NEW_STABLE_OBSERVED"
	| "METADATA_UNAVAILABLE"
	| "TAG_IDENTITY_CONFLICT";

export interface ReleaseObservation {
	/** Retrieval time is recorded in the observation file only, never in the report. */
	readonly retrieval_time?: string;
	readonly source?: string;
	/** OBSERVED | UNAVAILABLE | RATE_LIMITED | HTTP_ERROR | TIMEOUT | INVALID_RESPONSE */
	readonly observation_status?: string;
	readonly reason?: string;
	/** Release METADATA tag name only. Not a verified identity. */
	readonly tag?: string | null;
	/** Verified commit identity, only when independently supplied/verified. */
	readonly commit?: string | null;
	readonly tree?: string | null;
	readonly prerelease?: boolean;
	readonly draft?: boolean;
}

export interface ReleaseEvaluation {
	readonly outcome: ReleaseOutcome;
	readonly accepted_stable_tag: string;
	readonly accepted_stable_commit: string;
	readonly accepted_stable_tree: string;
	readonly admitted_stable_tag: string | null;
	readonly admitted_stable_commit: string | null;
	readonly admitted_stable_tree: string | null;
	readonly verified_in_local_custody: boolean;
	readonly acquisition_requirement: string | null;
	readonly rejected_candidates: readonly { tag: string; reason: string }[];
	readonly refused_advancement: string | null;
	readonly custody: {
		readonly repo: string | null;
		readonly available: boolean;
		readonly accepted_pin_verified: boolean;
		readonly tag_ref_commit: string | null;
	};
	readonly retention: string;
	readonly detail: readonly string[];
}

const PRERELEASE_TAG_RE = /(?:^|[.\-_/])(dev|next|nightly|canary|alpha|beta|rc|pre|preview|snapshot|insiders?)(?:[.\-_/]|\d|$)/i;

/** A candidate tag is admissible as STABLE only when it is not dev/prerelease-like. */
export function isAdmissibleStableTag(tag: string): boolean {
	if (!tag || tag.trim().length === 0) return false;
	if (tag === "dev" || tag === "main" || tag === "master" || tag === "HEAD") return false;
	return !PRERELEASE_TAG_RE.test(tag);
}

function verifyCustody(
	repo: string | null,
	tag: string,
	commit: string | null,
	tree: string | null,
): { available: boolean; tagRefCommit: string | null; objectVerified: boolean; conflict: boolean } {
	if (!repo || !existsSync(repo)) return { available: false, tagRefCommit: null, objectVerified: false, conflict: false };
	const tagRef = git(repo, ["rev-parse", "--verify", `refs/tags/${tag}^{commit}`]);
	const tagRefCommit = tagRef.status === 0 ? tagRef.stdout.trim() : null;
	if (commit && tagRefCommit && tagRefCommit !== commit) {
		return { available: true, tagRefCommit, objectVerified: false, conflict: true };
	}
	if (!commit) return { available: true, tagRefCommit, objectVerified: false, conflict: false };
	const type = git(repo, ["cat-file", "-t", commit]);
	if (type.status !== 0 || type.stdout.trim() !== "commit") {
		return { available: true, tagRefCommit, objectVerified: false, conflict: false };
	}
	const resolvedTree = git(repo, ["rev-parse", `${commit}^{tree}`]);
	const treeOk = tree ? resolvedTree.status === 0 && resolvedTree.stdout.trim() === tree : resolvedTree.status === 0;
	return { available: true, tagRefCommit, objectVerified: treeOk, conflict: !treeOk };
}

function releaseBase(
	args: { acceptedTag: string; acceptedCommit: string; acceptedTree: string },
	outcome: ReleaseOutcome,
	custody: ReleaseEvaluation["custody"],
	over: Partial<ReleaseEvaluation>,
): ReleaseEvaluation {
	return {
		outcome,
		accepted_stable_tag: args.acceptedTag,
		accepted_stable_commit: args.acceptedCommit,
		accepted_stable_tree: args.acceptedTree,
		admitted_stable_tag: null,
		admitted_stable_commit: null,
		admitted_stable_tree: null,
		verified_in_local_custody: false,
		acquisition_requirement: null,
		rejected_candidates: [],
		refused_advancement: null,
		custody,
		retention: "RETAIN_EXISTING_STABLE_PIN",
		detail: [],
		...over,
	};
}

export function evaluateRelease(args: {
	readonly observation: ReleaseObservation | null;
	readonly acceptedTag: string;
	readonly acceptedCommit: string;
	readonly acceptedTree: string;
	readonly opencodeRepo: string | null;
	readonly candidateTag?: string | null;
	readonly candidateCommit?: string | null;
	readonly candidateTree?: string | null;
}): ReleaseEvaluation {
	const { observation, acceptedTag, acceptedCommit, acceptedTree, opencodeRepo } = args;
	const applied = { acceptedTag, acceptedCommit, acceptedTree };
	const rejected: { tag: string; reason: string }[] = [];
	const detail: string[] = [];

	// A metadata read that failed (timeout, HTTP error, rate limit, invalid
	// shape) is NOT an observation: retain the accepted stable pin and report
	// freshness UNKNOWN rather than claiming a fresh upstream.
	const observationStatus = observation?.observation_status;
	if (observation && observationStatus !== undefined && observationStatus !== "OBSERVED") {
		detail.push(
			`release metadata observation not usable (${observationStatus}${observation.reason ? `: ${observation.reason}` : ""}); stable pin retained and freshness unknown`,
		);
		return releaseBase(applied, "METADATA_UNAVAILABLE", {
			repo: opencodeRepo,
			available: false,
			accepted_pin_verified: false,
			tag_ref_commit: null,
		}, {
			retention: "RETAIN_EXISTING_STABLE_PIN_FRESHNESS_UNKNOWN",
			detail,
		});
	}

	const custodyRaw = verifyCustody(opencodeRepo, acceptedTag, acceptedCommit, acceptedTree);
	const custody = {
		repo: opencodeRepo,
		available: custodyRaw.available,
		accepted_pin_verified: custodyRaw.available && custodyRaw.objectVerified && !custodyRaw.conflict,
		tag_ref_commit: custodyRaw.tagRefCommit,
	};
	if (custodyRaw.conflict && custodyRaw.tagRefCommit) {
		return releaseBase(applied, "TAG_IDENTITY_CONFLICT", custody, {
			refused_advancement: `local tag ${acceptedTag} resolves to ${custodyRaw.tagRefCommit}, not the accepted commit ${acceptedCommit}`,
			retention: "RETAIN_EXISTING_STABLE_PIN",
			detail: ["existing tag points to a different object; advancement refused"],
		});
	}

	// An explicit, independently supplied stable candidate overrides a metadata
	// observation (used when an operator has verified a candidate independently).
	let tag = args.candidateTag ?? null;
	let commit = args.candidateCommit ?? null;
	let tree = args.candidateTree ?? null;
	let prerelease = false;
	let draft = false;
	if (!tag && !commit && observation) {
		tag = observation.tag ?? null;
		commit = observation.commit ?? null;
		tree = observation.tree ?? null;
		prerelease = observation.prerelease === true;
		draft = observation.draft === true;
	}
	// NOTE: no lexical sort of tag names anywhere. The observation supplies the
	// single tag the release metadata reports as newest; a list is not ranked by
	// string comparison.
	if (!tag && !commit) {
		detail.push("no release observation supplied (offline) or no admissible stable tag; stable pin retained");
		return releaseBase(applied, "METADATA_UNAVAILABLE", custody, {
			retention: "RETAIN_EXISTING_STABLE_PIN_FRESHNESS_UNKNOWN",
			detail,
		});
	}
	if (draft) rejected.push({ tag: tag ?? "(unknown)", reason: "DRAFT_NOT_STABLE" });
	if (prerelease) rejected.push({ tag: tag ?? "(unknown)", reason: "PRERELEASE_NOT_STABLE" });
	if (tag && !isAdmissibleStableTag(tag)) rejected.push({ tag, reason: "DEV_OR_PRERELEASE_TAG_NOT_STABLE" });
	if (rejected.length > 0) {
		detail.push("observation is not an admissible stable release; stable pin retained and freshness unknown");
		return releaseBase(applied, "METADATA_UNAVAILABLE", custody, {
			rejected_candidates: rejected,
			retention: "RETAIN_EXISTING_STABLE_PIN_FRESHNESS_UNKNOWN",
			detail,
		});
	}
	// A tag name alone (or a target_commitish / branch name) is release
	// METADATA, never a verified identity. SAME_VERIFIED_STABLE requires the
	// observed commit identity to equal the accepted commit (and the tree to
	// match whenever a tree is supplied).
	const isAcceptedIdentity =
		tag === acceptedTag && commit !== null && commit === acceptedCommit && (tree === null || tree === acceptedTree);
	if (isAcceptedIdentity) {
		detail.push(`latest admissible stable metadata resolves to accepted ${acceptedTag} ${acceptedCommit}`);
		return releaseBase(applied, "SAME_VERIFIED_STABLE", custody, {
			admitted_stable_tag: acceptedTag,
			admitted_stable_commit: acceptedCommit,
			admitted_stable_tree: acceptedTree,
			verified_in_local_custody: custody.accepted_pin_verified,
			retention: "SAME_STABLE_PIN",
			detail,
		});
	}
	// The accepted stable tag name was observed but carries no verified commit
	// identity (or a differing commit identity that did not resolve to custody
	// conflict): NOT SAME_VERIFIED_STABLE and NOT a new candidate.
	if (tag === acceptedTag) {
		detail.push(
			`release metadata observes the accepted stable tag ${acceptedTag} without a verified commit/tree identity; a tag name is metadata, not identity — stable pin retained and freshness unknown`,
		);
		return releaseBase(applied, "STABLE_METADATA_UNVERIFIED", custody, {
			admitted_stable_tag: acceptedTag,
			retention: "RETAIN_EXISTING_STABLE_PIN_FRESHNESS_UNKNOWN",
			detail,
		});
	}
	// A different admissible stable candidate exists. It is NOT a pin until
	// commit/tree and local object custody are verified. Never fetched implicitly.
	const c = verifyCustody(opencodeRepo, tag ?? "", commit, tree);
	if (c.conflict) {
		detail.push("observation conflicts with local object custody");
		return releaseBase(applied, "TAG_IDENTITY_CONFLICT", custody, {
			admitted_stable_tag: tag,
			admitted_stable_commit: commit,
			admitted_stable_tree: tree,
			refused_advancement: `stable candidate ${tag ?? commit} conflicts with local object custody`,
			detail,
		});
	}
	if (commit && tree && c.objectVerified) {
		detail.push(`stable candidate ${tag} ${commit}/${tree} verified in local object custody`);
		return releaseBase(applied, "NEW_STABLE_OBSERVED", custody, {
			admitted_stable_tag: tag,
			admitted_stable_commit: commit,
			admitted_stable_tree: tree,
			verified_in_local_custody: true,
			retention: "STABLE_CANDIDATE_PENDING_REVIEW",
			detail,
		});
	}
	detail.push("stable candidate not verified in approved local object custody; left pending");
	return releaseBase(applied, "NEW_STABLE_OBSERVED", custody, {
		admitted_stable_tag: tag,
		admitted_stable_commit: commit,
		admitted_stable_tree: tree,
		acquisition_requirement: `acquire commit ${commit ?? "<unknown>"} (tag ${tag ?? "<unknown>"}) and its tree ${tree ?? "<unknown>"} into approved local object custody; not fetched or installed by this tool`,
		retention: "RETAIN_EXISTING_STABLE_PIN_CANDIDATE_PENDING",
		detail,
	});
}

// ---------------------------------------------------------------------------
// drift analysis: affected capabilities, dimensions and discovery leads
// ---------------------------------------------------------------------------

export type DriftDisposition =
	| "NO_CHANGE"
	| "UNCHANGED_REBOUND"
	| "CHANGED_REVIEW_REQUIRED"
	| "STALE_UNQUALIFIED"
	| "DISCOVERY_REVIEW_REQUIRED"
	| "METADATA_UNAVAILABLE"
	| "BLOCKED";

const REGISTRATION_KINDS = new Set(["REGISTRATION", "ACTIVATION", "ENTRYPOINT", "CONFIG_DEFAULT"]);
const CONSUMER_KINDS = new Set(["CONSUMER", "EFFECT", "POLICY_DECISION", "STATE_PERSISTENCE"]);

export interface AffectedCapability {
	readonly id: string;
	readonly disposition: DriftDisposition;
	readonly reasons: readonly string[];
	readonly changed_direct_anchors: readonly {
		side: string;
		path: string;
		kind: string;
		previous_object_id: string;
		object_id: string | null;
	}[];
	readonly changed_dependencies: {
		readonly gate_default: readonly string[];
		readonly registration: readonly string[];
		readonly consumer: readonly string[];
		readonly negative_scope: readonly string[];
		readonly contract_text: readonly string[];
	};
	readonly reopen_requirement: string | null;
}

export interface SideDrift {
	readonly status: "SAME_PIN" | "DRIFT";
	readonly old_commit: string;
	readonly old_tree: string;
	readonly new_commit: string;
	readonly new_tree: string;
	readonly old_leaf_count: number;
	readonly new_leaf_count: number;
	readonly added: number;
	readonly changed: number;
	readonly removed: number;
	readonly renamed: number;
	readonly pending_count: number;
	readonly added_by_classification: Record<string, number>;
	readonly changed_by_classification: Record<string, number>;
	readonly removed_by_classification: Record<string, number>;
	readonly changes: readonly ChangeRow[];
}

function classifyCounts(changes: readonly ChangeRow[], status: ChangeRow["status"]): Record<string, number> {
	const out: Record<string, number> = {};
	for (const c of changes) {
		if (c.status !== status) continue;
		out[c.classification] = (out[c.classification] ?? 0) + 1;
	}
	return Object.fromEntries(Object.entries(out).sort());
}

export function analyseSide(
	repo: string,
	repository: InventoryRepository,
	oldCommit: string,
	oldTree: string,
	newCommit: string,
	newTree: string,
	pendingCount: number,
): SideDrift {
	const oldLeaves = lsTreeEntries(repo, oldCommit).size;
	if (oldCommit === newCommit && oldTree === newTree) {
		return {
			status: "SAME_PIN",
			old_commit: oldCommit,
			old_tree: oldTree,
			new_commit: newCommit,
			new_tree: newTree,
			old_leaf_count: oldLeaves,
			new_leaf_count: oldLeaves,
			added: 0,
			changed: 0,
			removed: 0,
			renamed: 0,
			pending_count: pendingCount,
			added_by_classification: {},
			changed_by_classification: {},
			removed_by_classification: {},
			changes: [],
		};
	}
	const diff = diffTrees(repo, repository, oldCommit, newCommit);
	return {
		status: "DRIFT",
		old_commit: oldCommit,
		old_tree: oldTree,
		new_commit: newCommit,
		new_tree: newTree,
		old_leaf_count: oldLeaves,
		new_leaf_count: lsTreeEntries(repo, newCommit).size,
		added: diff.added.length,
		changed: diff.changed.length,
		removed: diff.removed.length,
		renamed: diff.renamed.length,
		pending_count: pendingCount,
		added_by_classification: classifyCounts(diff.changes, "ADDED"),
		changed_by_classification: classifyCounts(diff.changes, "CHANGED"),
		removed_by_classification: classifyCounts(diff.changes, "REMOVED"),
		changes: diff.changes,
	};
}

function anchorsOf(cap: CapabilityRecord, side: "clinemm" | "opencode"): readonly Anchor[] {
	return cap.harness[side].anchors;
}

function anchorCoveredPaths(catalogue: CatalogueDocument, side: "clinemm" | "opencode"): Set<string> {
	const covered = new Set<string>();
	for (const cap of catalogue.capabilities) {
		for (const a of anchorsOf(cap, side)) covered.add(a.path);
	}
	return covered;
}

export interface DriftAnalysis {
	readonly affected: readonly AffectedCapability[];
	readonly discovery_leads: readonly string[];
	readonly dispositions: Record<string, number>;
	readonly unchanged_ids: readonly string[];
	readonly review_required_ids: readonly string[];
	readonly stale_unqualified_ids: readonly string[];
	readonly unknown_ids: readonly string[];
}

export function analyseCapabilities(
	catalogue: CatalogueDocument,
	sideDrift: { clinemm: SideDrift; opencode: SideDrift },
): DriftAnalysis {
	const clinemmChanged = new Set(sideDrift.clinemm.changes.filter((c) => c.status !== "REMOVED").map((c) => c.path));
	const clinemmRemoved = new Set(sideDrift.clinemm.changes.filter((c) => c.status === "REMOVED").map((c) => c.path));
	const opencodeChanged = new Set(sideDrift.opencode.changes.filter((c) => c.status !== "REMOVED").map((c) => c.path));
	const opencodeRemoved = new Set(sideDrift.opencode.changes.filter((c) => c.status === "REMOVED").map((c) => c.path));
	const clinemmAllChanged = [...new Set([...clinemmChanged, ...clinemmRemoved])];
	const opencodeAllChanged = [...new Set([...opencodeChanged, ...opencodeRemoved])];

	const affected: AffectedCapability[] = [];
	const dispositions: Record<string, number> = {};
	const unchangedIds: string[] = [];
	const reviewRequiredIds: string[] = [];
	const staleIds: string[] = [];

	for (const cap of catalogue.capabilities) {
		const reasons: string[] = [];
		const changedAnchors: AffectedCapability["changed_direct_anchors"][number][] = [];
		const gateDefault: string[] = [];
		const registration: string[] = [];
		const consumer: string[] = [];
		const negativeScope: string[] = [];
		const contractText: string[] = [];
		let stale = false;

		for (const side of ["clinemm", "opencode"] as const) {
			const changedSet = side === "clinemm" ? clinemmChanged : opencodeChanged;
			const removedSet = side === "clinemm" ? clinemmRemoved : opencodeRemoved;
			const allChanged = side === "clinemm" ? clinemmAllChanged : opencodeAllChanged;
			for (const anchor of anchorsOf(cap, side)) {
				if (anchor.objectType === "tree") {
					if (!allChanged.some((p) => p.startsWith(anchor.path + "/"))) continue;
				} else if (!changedSet.has(anchor.path) && !removedSet.has(anchor.path)) {
					continue;
				}
				if (removedSet.has(anchor.path)) {
					stale = true;
					reasons.push(`ANCHOR_REMOVED:${side}:${anchor.path}`);
				} else {
					reasons.push(`ANCHOR_CHANGED:${side}:${anchor.path}:${anchor.kind}`);
				}
				changedAnchors.push({
					side,
					path: anchor.path,
					kind: anchor.kind,
					previous_object_id: anchor.objectId,
					object_id: null,
				});
				if (REGISTRATION_KINDS.has(anchor.kind)) registration.push(`${side}:${anchor.path}`);
				else if (CONSUMER_KINDS.has(anchor.kind)) consumer.push(`${side}:${anchor.path}`);
			}
			const gateSource = cap.gate ? (cap.gate as unknown as Record<string, unknown>).source : undefined;
			if (typeof gateSource === "string" && allChanged.includes(gateSource)) {
				gateDefault.push(`${side}:${gateSource}`);
				reasons.push(`GATE_DEFAULT_CHANGED:${side}:${gateSource}`);
			}
			const nsHits = tokensAffected(extractPathTokens(cap.harness[side].negativeSearchScope), allChanged);
			for (const hit of nsHits) {
				negativeScope.push(`${side}:${hit}`);
				reasons.push(`NEGATIVE_SCOPE_CHANGED:${side}:${hit}`);
			}
			const ctHits = tokensAffected(extractPathTokens(contractTextOf(cap)), allChanged);
			for (const hit of ctHits) {
				contractText.push(`${side}:${hit}`);
				reasons.push(`CONTRACT_TEXT_DEPENDENCY_CHANGED:${side}:${hit}`);
			}
		}

		let disposition: DriftDisposition;
		let reopen: string | null = null;
		if (stale) {
			disposition = "STALE_UNQUALIFIED";
			reopen = "re-run the affected anchor against the candidate pin and review or downgrade the claim";
			staleIds.push(cap.id);
		} else if (reasons.length > 0) {
			disposition = "CHANGED_REVIEW_REQUIRED";
			reopen = "review the changed anchor/dependency and record a new or conserved claim in a review receipt";
			reviewRequiredIds.push(cap.id);
		} else {
			disposition = "UNCHANGED_REBOUND";
			unchangedIds.push(cap.id);
		}
		dispositions[disposition] = (dispositions[disposition] ?? 0) + 1;
		affected.push({
			id: cap.id,
			disposition,
			reasons: reasons.sort(),
			changed_direct_anchors: changedAnchors,
			changed_dependencies: {
				gate_default: [...new Set(gateDefault)].sort(),
				registration: [...new Set(registration)].sort(),
				consumer: [...new Set(consumer)].sort(),
				negative_scope: [...new Set(negativeScope)].sort(),
				contract_text: [...new Set(contractText)].sort(),
			},
			reopen_requirement: reopen,
		});
	}

	// Discovery leads: changed candidate-bearing product leaves that no anchor covers.
	const covered = anchorCoveredPaths(catalogue, "clinemm");
	const discoveryLeads: string[] = [];
	for (const change of sideDrift.clinemm.changes) {
		if (change.status === "REMOVED") continue;
		if (change.classification !== "EXAMINED_CANDIDATE_BEARING") continue;
		if (!change.productBearing) continue;
		if (covered.has(change.path)) continue;
		discoveryLeads.push(change.path);
	}
	discoveryLeads.sort();
	if (discoveryLeads.length > 0) dispositions["DISCOVERY_REVIEW_REQUIRED"] = discoveryLeads.length;

	return {
		affected,
		discovery_leads: discoveryLeads,
		dispositions: Object.fromEntries(Object.entries(dispositions).sort()),
		unchanged_ids: unchangedIds,
		review_required_ids: reviewRequiredIds,
		stale_unqualified_ids: staleIds,
		unknown_ids: [],
	};
}

// ---------------------------------------------------------------------------
// deterministic report construction + concise human summary
// ---------------------------------------------------------------------------

export type PublicationState =
	| "NO_CHANGE"
	| "DRIFT_REVIEW_REQUIRED"
	| "CANDIDATE_VALIDATED"
	| "PROPOSAL_READY"
	| "BLOCKED";

export interface DriftReport {
	readonly schema_version: 1;
	readonly act_id: string;
	readonly mode: "detect" | "stage" | "publish";
	readonly dry_run: boolean;
	readonly accepted_epoch: {
		readonly clinemm_snapshot_key: string;
		readonly clinemm_commit: string;
		readonly clinemm_tree: string;
		readonly opencode_snapshot_key: string;
		readonly opencode_tag: string;
		readonly opencode_commit: string;
		readonly opencode_tree: string;
		readonly catalogue_sha256: string;
		readonly coverage_sha256: string;
		readonly inventory_sha256: string;
		readonly pins_sha256: string;
	};
	readonly candidate_epoch: {
		readonly clinemm_commit: string;
		readonly clinemm_tree: string;
		readonly proposed_snapshot_key: string;
		readonly opencode_commit: string;
		readonly opencode_tree: string;
	};
	readonly release_observation: ReleaseEvaluation;
	readonly freshness: { readonly clinemm: "SAME_PIN" | "DIFFERENT_PIN"; readonly opencode: ReleaseOutcome };
	readonly drift: { readonly clinemm: SideDrift; readonly opencode: SideDrift };
	readonly affected_capabilities: readonly AffectedCapability[];
	readonly discovery_leads: readonly string[];
	readonly scopes: {
		readonly unchanged: readonly string[];
		readonly review_required: readonly string[];
		readonly stale_unqualified: readonly string[];
		readonly unknown: readonly string[];
	};
	readonly dispositions: Record<string, number>;
	readonly publication_state: PublicationState;
	readonly blocked_reasons: readonly string[];
	readonly reopen_requirements: readonly string[];
	readonly content_reviewed_count: number;
	readonly pending_leaf_count: number;
	readonly unaccounted_leaf_count: number;
}

function humanSummary(report: DriftReport): string {
	const lines: string[] = [];
	lines.push(`${ACT_ID} — comparison drift report (${report.mode}${report.dry_run ? ", read-only" : ""})`);
	lines.push(`publication_state=${report.publication_state}`);
	lines.push(
		`accepted: clinemm ${report.accepted_epoch.clinemm_commit.slice(0, 12)}/${report.accepted_epoch.clinemm_tree.slice(0, 12)} key=${report.accepted_epoch.clinemm_snapshot_key}`,
	);
	lines.push(
		`candidate: clinemm ${report.candidate_epoch.clinemm_commit.slice(0, 12)}/${report.candidate_epoch.clinemm_tree.slice(0, 12)} key=${report.candidate_epoch.proposed_snapshot_key}`,
	);
	lines.push(
		`clinemm drift: added=${report.drift.clinemm.added} changed=${report.drift.clinemm.changed} removed=${report.drift.clinemm.removed} renamed=${report.drift.clinemm.renamed} pending=${report.drift.clinemm.pending_count} unaccounted=${report.unaccounted_leaf_count}`,
	);
	lines.push(
		`opencode drift: status=${report.drift.opencode.status} added=${report.drift.opencode.added} changed=${report.drift.opencode.changed} removed=${report.drift.opencode.removed}`,
	);
	lines.push(
		`release observation: ${report.release_observation.outcome} (stable pin ${report.release_observation.accepted_stable_tag} retained; retention=${report.release_observation.retention})`,
	);
	lines.push(`freshness: clinemm=${report.freshness.clinemm} opencode=${report.freshness.opencode}`);
	if (report.release_observation.acquisition_requirement) {
		lines.push(`acquisition requirement: ${report.release_observation.acquisition_requirement}`);
	}
	lines.push(`dispositions: ${JSON.stringify(report.dispositions)}`);
	lines.push(`discovery leads: ${report.discovery_leads.length === 0 ? "none" : report.discovery_leads.join(", ")}`);
	if (report.blocked_reasons.length > 0) lines.push(`blocked: ${report.blocked_reasons.join("; ")}`);
	if (report.reopen_requirements.length > 0) lines.push(`reopen: ${report.reopen_requirements.join("; ")}`);
	lines.push("NOT a parity, equivalence or runtime claim; drift detection does not adjudicate semantics.");
	return lines.join("\n") + "\n";
}

function epochBlock(state: CanonicalState) {
	return {
		clinemm_snapshot_key: state.clinemmKey,
		clinemm_commit: state.clinemmCommit,
		clinemm_tree: state.clinemmTree,
		opencode_snapshot_key: state.opencodeKey,
		opencode_tag: state.opencodeTag,
		opencode_commit: state.opencodeCommit,
		opencode_tree: state.opencodeTree,
		catalogue_sha256: state.digests.catalogue_sha256,
		coverage_sha256: state.digests.coverage_sha256,
		inventory_sha256: state.digests.inventory_sha256,
		pins_sha256: state.digests.pins_sha256,
	};
}

function buildReport(args: {
	readonly state: CanonicalState;
	readonly mode: "detect" | "stage" | "publish";
	readonly dryRun: boolean;
	readonly candidateCommit: string;
	readonly candidateTree: string;
	readonly proposedKey: string;
	readonly clinemm: SideDrift;
	readonly opencode: SideDrift;
	readonly release: ReleaseEvaluation;
	readonly analysis: DriftAnalysis;
	readonly contentReviewedCount: number;
	readonly pendingLeafCount: number;
	readonly unaccountedLeafCount: number;
	readonly blockedReasons: readonly string[];
	readonly reopenRequirements: readonly string[];
}): DriftReport {
	const { state, release, analysis } = args;
	const driftExists =
		args.clinemm.status === "DRIFT" || args.opencode.status === "DRIFT" || analysis.discovery_leads.length > 0;
	let publicationState: PublicationState;
	if (args.blockedReasons.length > 0) publicationState = "BLOCKED";
	else if (driftExists) publicationState = "DRIFT_REVIEW_REQUIRED";
	else publicationState = "NO_CHANGE";
	return {
		schema_version: 1,
		act_id: ACT_ID,
		mode: args.mode,
		dry_run: args.dryRun,
		accepted_epoch: epochBlock(state),
		candidate_epoch: {
			clinemm_commit: args.candidateCommit,
			clinemm_tree: args.candidateTree,
			proposed_snapshot_key: args.proposedKey,
			opencode_commit: args.opencode.new_commit,
			opencode_tree: args.opencode.new_tree,
		},
		release_observation: release,
		freshness: {
			clinemm: args.clinemm.status === "SAME_PIN" ? "SAME_PIN" : "DIFFERENT_PIN",
			opencode: release.outcome,
		},
		drift: { clinemm: args.clinemm, opencode: args.opencode },
		affected_capabilities: analysis.affected,
		discovery_leads: analysis.discovery_leads,
		scopes: {
			unchanged: analysis.unchanged_ids,
			review_required: analysis.review_required_ids,
			stale_unqualified: analysis.stale_unqualified_ids,
			unknown: analysis.unknown_ids,
		},
		dispositions: analysis.dispositions,
		publication_state: publicationState,
		blocked_reasons: [...args.blockedReasons],
		reopen_requirements: [...args.reopenRequirements],
		content_reviewed_count: args.contentReviewedCount,
		pending_leaf_count: args.pendingLeafCount,
		unaccounted_leaf_count: args.unaccountedLeafCount,
	};
}

// ---------------------------------------------------------------------------
// argument parsing
// ---------------------------------------------------------------------------

interface Args {
	readonly mode: string | null;
	readonly root: string;
	readonly clinemmRepo: string;
	readonly candidateCommit: string | null;
	readonly candidateTree: string | null;
	readonly opencodeRepo: string | null;
	readonly releaseObservation: string | null;
	readonly opencodeCandidateTag: string | null;
	readonly opencodeCandidateCommit: string | null;
	readonly opencodeCandidateTree: string | null;
	readonly stageRoot: string | null;
	readonly key: string | null;
	readonly contentReviewed: string | null;
	readonly review: string | null;
	readonly authorizePublish: boolean;
	readonly out: string | null;
	readonly summaryOut: string | null;
	readonly runLog: string | null;
}

function flag(argv: readonly string[], name: string): string | null {
	const i = argv.indexOf(name);
	return i === -1 ? null : (argv[i + 1] ?? null);
}

function parseArgs(argv: readonly string[]): Args {
	const root = flag(argv, "--root") ?? process.cwd();
	return {
		mode: flag(argv, "--mode"),
		root,
		clinemmRepo: flag(argv, "--clinemm-repo") ?? root,
		candidateCommit: flag(argv, "--candidate-commit"),
		candidateTree: flag(argv, "--candidate-tree"),
		opencodeRepo: flag(argv, "--opencode-repo"),
		releaseObservation: flag(argv, "--release-observation"),
		opencodeCandidateTag: flag(argv, "--opencode-candidate-tag"),
		opencodeCandidateCommit: flag(argv, "--opencode-candidate-commit"),
		opencodeCandidateTree: flag(argv, "--opencode-candidate-tree"),
		stageRoot: flag(argv, "--stage-root"),
		key: flag(argv, "--key"),
		contentReviewed: flag(argv, "--content-reviewed"),
		review: flag(argv, "--review"),
		authorizePublish: argv.includes("--authorize-publish"),
		out: flag(argv, "--out"),
		summaryOut: flag(argv, "--summary-out"),
		runLog: flag(argv, "--run-log"),
	};
}

const OID_RE = /^[0-9a-f]{40}$/;
const KEY_RE = /^[a-z0-9][a-z0-9._-]*$/;

function samePinDrift(commit: string, tree: string, leafCount: number, pendingCount: number): SideDrift {
	return {
		status: "SAME_PIN",
		old_commit: commit,
		old_tree: tree,
		new_commit: commit,
		new_tree: tree,
		old_leaf_count: leafCount,
		new_leaf_count: leafCount,
		added: 0,
		changed: 0,
		removed: 0,
		renamed: 0,
		pending_count: pendingCount,
		added_by_classification: {},
		changed_by_classification: {},
		removed_by_classification: {},
		changes: [],
	};
}

function countPending(repo: string, commit: string, repository: InventoryRepository): number {
	const r = git(repo, ["-c", "core.quotepath=false", "ls-tree", "-r", "-l", commit]);
	if (r.status !== 0) return 0;
	let n = 0;
	for (const line of parseLsTreeLong(repository, r.stdout)) {
		if (line.classification === "PENDING") n += 1;
	}
	return n;
}

function loadObservation(path: string | null): ReleaseObservation | null {
	if (!path) return null;
	const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, any>;
	const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
	return {
		retrieval_time: typeof parsed.retrieval_time === "string" ? parsed.retrieval_time : undefined,
		source: typeof parsed.source === "string" ? parsed.source : undefined,
		observation_status: str(parsed.observation_status) ?? undefined,
		reason: str(parsed.reason) ?? undefined,
		tag: str(parsed.tag) ?? str(parsed.latest_stable_tag) ?? str(parsed.tag_name),
		// `target_commitish` is release METADATA (usually a branch name), never a
		// verified commit identity: it is deliberately NOT read as `commit`.
		commit: str(parsed.commit),
		tree: str(parsed.tree),
		prerelease: parsed.prerelease === true,
		draft: parsed.draft === true,
	};
}

interface DriftInputs {
	readonly report: DriftReport;
	readonly state: CanonicalState;
	readonly candidateCommit: string;
	readonly candidateTree: string;
	readonly proposedKey: string;
	readonly analysis: DriftAnalysis;
	readonly release: ReleaseEvaluation;
	readonly blockedReasons: string[];
}

function computeDrift(args: Args, state: CanonicalState, mode: "detect" | "stage"): DriftInputs {
	const blockedReasons: string[] = [];
	const candidateCommit = args.candidateCommit ?? git(args.clinemmRepo, ["rev-parse", "HEAD"]).stdout.trim();
	if (!OID_RE.test(candidateCommit)) {
		throw new Error(`cannot resolve candidate ClineMM commit: ${JSON.stringify(candidateCommit)}`);
	}
	const candidateTreeResolved = git(args.clinemmRepo, ["rev-parse", `${candidateCommit}^{tree}`]);
	const candidateTree = candidateTreeResolved.status === 0 ? candidateTreeResolved.stdout.trim() : "";
	if (args.candidateTree && args.candidateTree !== candidateTree) {
		blockedReasons.push(`CANDIDATE_TREE_MISMATCH: declared ${args.candidateTree}, actual ${candidateTree || "ABSENT"}`);
	}
	const candidateType = git(args.clinemmRepo, ["cat-file", "-t", candidateCommit]);
	if (candidateType.status !== 0 || candidateType.stdout.trim() !== "commit") {
		blockedReasons.push(`CANDIDATE_COMMIT_ABSENT: ${candidateCommit}`);
	}
	const oldType = git(args.clinemmRepo, ["cat-file", "-t", state.clinemmCommit]);
	if (oldType.status !== 0) blockedReasons.push(`ACCEPTED_PIN_OBJECT_ABSENT: ${state.clinemmCommit} not in ${args.clinemmRepo}`);
	const proposedKey = args.key ?? `clinemm-${candidateCommit}`;
	if (!KEY_RE.test(proposedKey) || proposedKey.includes("..")) {
		blockedReasons.push(`INVALID_SNAPSHOT_KEY: ${JSON.stringify(proposedKey)}`);
	}

	const observation = loadObservation(args.releaseObservation);
	const release = evaluateRelease({
		observation,
		acceptedTag: state.opencodeTag,
		acceptedCommit: state.opencodeCommit,
		acceptedTree: state.opencodeTree,
		opencodeRepo: args.opencodeRepo,
		candidateTag: args.opencodeCandidateTag,
		candidateCommit: args.opencodeCandidateCommit,
		candidateTree: args.opencodeCandidateTree,
	});
	if (release.outcome === "TAG_IDENTITY_CONFLICT") {
		blockedReasons.push(`TAG_IDENTITY_CONFLICT: ${release.refused_advancement ?? "tag/custody conflict"}`);
	}

	let clinemm: SideDrift;
	let candidatePending = 0;
	if (blockedReasons.length === 0) {
		candidatePending = countPending(args.clinemmRepo, candidateCommit, "clinemm");
		clinemm = analyseSide(
			args.clinemmRepo,
			"clinemm",
			state.clinemmCommit,
			state.clinemmTree,
			candidateCommit,
			candidateTree,
			candidatePending,
		);
	} else {
		clinemm = samePinDrift(state.clinemmCommit, state.clinemmTree, 0, 0);
	}

	let opencode: SideDrift;
	const verifiedCandidate =
		release.outcome === "NEW_STABLE_OBSERVED" &&
		release.verified_in_local_custody &&
		release.admitted_stable_commit !== null &&
		release.admitted_stable_tree !== null &&
		release.admitted_stable_commit !== state.opencodeCommit &&
		args.opencodeRepo !== null;
	if (verifiedCandidate && args.opencodeRepo) {
		const ocCommit = release.admitted_stable_commit as string;
		const ocTree = release.admitted_stable_tree as string;
		const ocPending = countPending(args.opencodeRepo, ocCommit, "opencode");
		opencode = analyseSide(args.opencodeRepo, "opencode", state.opencodeCommit, state.opencodeTree, ocCommit, ocTree, ocPending);
	} else {
		const snap = (state.inventory.snapshots as SnapshotMeta[]).find((s) => s.key === state.opencodeKey);
		opencode = samePinDrift(state.opencodeCommit, state.opencodeTree, snap?.leafCount ?? 0, snap?.pendingCount ?? 0);
	}

	const analysis = analyseCapabilities(state.catalogue as unknown as CatalogueDocument, { clinemm, opencode });

	const reopen: string[] = [];
	for (const a of analysis.affected) {
		if (a.disposition === "CHANGED_REVIEW_REQUIRED" || a.disposition === "STALE_UNQUALIFIED") {
			reopen.push(`${a.id}: ${a.reopen_requirement}`);
		}
	}
	if (analysis.discovery_leads.length > 0) {
		reopen.push(`discovery leads require review: ${analysis.discovery_leads.join(", ")}`);
	}
	if (release.acquisition_requirement) reopen.push(release.acquisition_requirement);

	const report = buildReport({
		state,
		mode,
		dryRun: mode === "detect",
		candidateCommit,
		candidateTree,
		proposedKey,
		clinemm,
		opencode,
		release,
		analysis,
		contentReviewedCount: 0,
		pendingLeafCount: candidatePending,
		unaccountedLeafCount: candidatePending,
		blockedReasons,
		reopenRequirements: reopen,
	});
	return { report, state, candidateCommit, candidateTree, proposedKey, analysis, release, blockedReasons };
}

// ---------------------------------------------------------------------------
// review receipt binding, application and candidate rendering
// ---------------------------------------------------------------------------

interface ReviewReceipt {
	readonly schema_version?: number;
	readonly act_id?: string;
	readonly reviewer?: string;
	readonly reviewed_at?: string;
	readonly baseline?: Record<string, any>;
	readonly candidate?: Record<string, any>;
	readonly affected?: readonly Record<string, any>[];
	readonly discovery_leads?: readonly Record<string, any>[];
	readonly id_lineage?: readonly Record<string, any>[];
	readonly stale_rows?: readonly Record<string, any>[];
}

const REVIEW_DISPOSITIONS = new Set([
	"UNCHANGED_REBOUND_CONSERVED",
	"CHANGED_REVIEWED",
	"STALE_UNQUALIFIED",
	"REOPENED",
	"UNQUALIFIED_REVIEWED",
	"DISCOVERY_REVIEWED",
]);

function verifyReceiptBinding(
	receipt: ReviewReceipt,
	state: CanonicalState,
	candidate: { commit: string; tree: string; key: string },
): string[] {
	const out: string[] = [];
	// An explicit reviewer identity is mandatory: a receipt without an
	// accountable reviewer is not a review.
	const reviewer = (receipt as { reviewer?: unknown }).reviewer;
	if (typeof reviewer !== "string" || reviewer.trim().length === 0) {
		out.push("MISSING_REVIEWER_IDENTITY");
	}
	const b = receipt.baseline ?? {};
	if (b.clinemm_snapshot_key !== state.clinemmKey) out.push("STALE_REVIEW: baseline snapshot key mismatch");
	if (b.clinemm_commit !== state.clinemmCommit) out.push("STALE_REVIEW: baseline clinemm commit mismatch");
	if (b.clinemm_tree !== state.clinemmTree) out.push("STALE_REVIEW: baseline clinemm tree mismatch");
	for (const k of ["catalogue_sha256", "coverage_sha256", "inventory_sha256", "pins_sha256"] as const) {
		if (b[k] !== state.digests[k]) out.push(`STALE_REVIEW: baseline ${k} mismatch`);
	}
	const c = receipt.candidate ?? {};
	if (c.clinemm_commit !== candidate.commit) out.push("STALE_REVIEW: candidate commit mismatch");
	if (c.clinemm_tree !== candidate.tree) out.push("STALE_REVIEW: candidate tree mismatch");
	if (typeof c.snapshot_key !== "string" || c.snapshot_key.length === 0) {
		out.push("STALE_REVIEW: candidate snapshot key absent");
	} else if (c.snapshot_key !== candidate.key) {
		out.push("STALE_REVIEW: candidate snapshot key mismatch");
	}
	return out;
}

function applyReviewToCatalogue(
	catalogueIn: Record<string, any>,
	receipt: ReviewReceipt,
	analysis: DriftAnalysis,
	baselineIds: readonly string[],
): { catalogue: Record<string, any>; problems: string[] } {
	const catalogue = JSON.parse(JSON.stringify(catalogueIn)) as Record<string, any>;
	const problems: string[] = [];
	const caps = catalogue.capabilities as Record<string, any>[];
	const byId = new Map<string, Record<string, any>>();
	for (const cap of caps) byId.set(String(cap.id), cap);

	const affectedEntries = new Map<string, Record<string, any>>();
	const seenAffected = new Set<string>();
	for (const entry of receipt.affected ?? []) {
		const id = String(entry.id ?? "");
		if (seenAffected.has(id)) {
			// Contradictory or repeated entries for one ID are refused, never
			// resolved by last-writer-wins.
			problems.push(`REVIEW_DUPLICATE_ID: ${id}`);
			continue;
		}
		seenAffected.add(id);
		const cap = byId.get(id);
		if (!cap) {
			problems.push(`REVIEW_UNKNOWN_ID: ${id}`);
			continue;
		}
		affectedEntries.set(id, entry);
		// A reviewed row needs a recognized disposition AND a non-empty
		// reason/justification. An ID-only or annotation-only entry is not a
		// review and never satisfies coverage.
		const disposition = entry.disposition;
		if (disposition === undefined || disposition === null || String(disposition).trim().length === 0) {
			problems.push(`REVIEW_MISSING_DISPOSITION: ${id}`);
		} else if (!REVIEW_DISPOSITIONS.has(String(disposition))) {
			problems.push(`REVIEW_BAD_DISPOSITION: ${id}: ${String(disposition)}`);
		}
		const justification = entry.justification ?? entry.reason;
		if (typeof justification !== "string" || justification.trim().length === 0) {
			problems.push(`REVIEW_MISSING_JUSTIFICATION: ${id}`);
		}
		const harnessUpdate = entry.harness as Record<string, Record<string, unknown>> | undefined;
		if (harnessUpdate) {
			for (const side of ["clinemm", "opencode"] as const) {
				const update = harnessUpdate[side];
				if (!update) continue;
				const target = cap.harness[side] as Record<string, unknown>;
				for (const field of ["availability", "evidence", "anchors", "negativeSearchScope"]) {
					if (field in update) target[field] = update[field];
				}
			}
		}
		const claim = entry.claim as Record<string, unknown> | undefined;
		if (claim) {
			for (const field of ["comparison", "intent", "contract", "gate", "disposition", "reviewedAt"]) {
				if (field in claim) cap[field] = claim[field];
			}
		}
	}

	// Every machine-flagged ID must be explicitly addressed.
	for (const a of analysis.affected) {
		if (a.disposition === "CHANGED_REVIEW_REQUIRED" || a.disposition === "STALE_UNQUALIFIED") {
			if (!affectedEntries.has(a.id)) problems.push(`INCOMPLETE_REVIEW: ${a.id} not addressed`);
		}
	}

	// Every RECOMPUTED discovery lead must be explicitly handled; unknown or
	// duplicate lead paths are refused (a lead cannot be invented away).
	const leadEntries = new Map<string, Record<string, any>>();
	const seenLeads = new Set<string>();
	for (const lead of receipt.discovery_leads ?? []) {
		const p = String(lead.path ?? "");
		if (p.length === 0) {
			problems.push("BAD_DISCOVERY_LEAD: missing path");
			continue;
		}
		if (seenLeads.has(p)) {
			problems.push(`DUPLICATE_DISCOVERY_LEAD: ${p}`);
			continue;
		}
		seenLeads.add(p);
		if (!analysis.discovery_leads.includes(p)) {
			problems.push(`UNKNOWN_DISCOVERY_LEAD: ${p}`);
			continue;
		}
		leadEntries.set(p, lead);
		const disp = String(lead.disposition ?? "");
		if (!["REVIEWED_NO_NEW_ID", "PROPOSED_NEW_ID", "DEFERRED"].includes(disp)) {
			problems.push(`BAD_DISCOVERY_DISPOSITION: ${p}: ${disp}`);
		}
		const note = lead.note ?? lead.justification ?? lead.reason;
		if (typeof note !== "string" || note.trim().length === 0) {
			problems.push(`MISSING_DISCOVERY_JUSTIFICATION: ${p}`);
		}
	}
	for (const leadPath of analysis.discovery_leads) {
		if (!leadEntries.has(leadPath)) problems.push(`UNHANDLED_DISCOVERY_LEAD: ${leadPath}`);
	}

	// A declared negative perimeter affected by drift must be re-run or marked stale.
	for (const a of analysis.affected) {
		const needsNegative = a.reasons.some(
			(r) => r.startsWith("NEGATIVE_SCOPE_CHANGED") || r.startsWith("CONTRACT_TEXT_DEPENDENCY_CHANGED"),
		);
		if (!needsNegative) continue;
		const entry = affectedEntries.get(a.id);
		if (!entry) continue;
		const ns = (entry.negative_search ?? entry.negativeSearch) as Record<string, any> | undefined;
		const status = ns ? String(ns.status ?? "") : "";
		if (String(entry.disposition ?? "") === "STALE_UNQUALIFIED") continue;
		if (!["RE_RUN", "STALE", "NOT_AFFECTED"].includes(status)) {
			problems.push(
				`UNHANDLED_NEGATIVE_SCOPE: ${a.id} (declare negative_search.status RE_RUN|STALE|NOT_AFFECTED or disposition STALE_UNQUALIFIED)`,
			);
			continue;
		}
		if (["RE_RUN", "STALE"].includes(status)) {
			const note = ns?.note ?? ns?.justification ?? ns?.reason;
			if (typeof note !== "string" || note.trim().length === 0) {
				problems.push(
					`NEGATIVE_SCOPE_RECEIPT_UNBOUND: ${a.id} (negative_search.status ${status} requires a non-empty note for the candidate scope)`,
				);
			}
		}
	}

	// STALE_UNQUALIFIED must be an ACTUAL downgrade of the resulting candidate
	// record, not an annotation: the comparison must be UNQUALIFIED, the stale
	// side must not keep a positive availability claim, the removed anchor path
	// must no longer be asserted, and qualifying evidence may remain only on a
	// negative-search basis (which the incumbent validator then checks for a
	// bound scope). No classification promotion without supported evidence.
	const POSITIVE_AVAILABILITY = new Set(["REACHABLE_GATED", "REACHABLE_DEFAULT"]);
	const NEGATIVE_SEARCH_AVAILABILITY = new Set([
		"ABSENT_WITHIN_DECLARED_SCOPE",
		"CODE_PRESENT_UNREACHABLE",
		"REMOVED",
	]);
	const QUALIFYING_EVIDENCE = new Set([
		"STATIC_PRODUCTION_PATH",
		"TEST_EXECUTED",
		"REAL_PRODUCTION_SEAM",
		"LIVE",
		"FORMAL_MODEL",
		"FORMAL_CORRESPONDENCE",
	]);
	for (const a of analysis.affected) {
		const entry = affectedEntries.get(a.id);
		if (!entry) continue;
		if (String(entry.disposition ?? "") !== "STALE_UNQUALIFIED") continue;
		const cap = byId.get(a.id) as Record<string, any>;
		if (cap.comparison !== "UNQUALIFIED") {
			problems.push(
				`STALE_REQUIRES_UNQUALIFIED: ${a.id} comparison is ${String(cap.comparison)} (a stale claim must be explicitly downgraded to UNQUALIFIED)`,
			);
		}
		for (const reason of a.reasons) {
			if (!reason.startsWith("ANCHOR_REMOVED:")) continue;
			const rest = reason.slice("ANCHOR_REMOVED:".length);
			const sep = rest.indexOf(":");
			const side = (sep < 0 ? rest : rest.slice(0, sep)) as "clinemm" | "opencode";
			const path = sep < 0 ? "" : rest.slice(sep + 1);
			const state = cap.harness?.[side] as Record<string, any> | undefined;
			if (!state) {
				problems.push(`STALE_SIDE_ABSENT: ${a.id}/${side}`);
				continue;
			}
			const availability = String(state.availability);
			if (POSITIVE_AVAILABILITY.has(availability)) {
				problems.push(`STALE_NOT_DOWNGRADED: ${a.id}/${side} still claims availability ${availability}`);
			}
			if ((state.anchors ?? []).some((anchor: Record<string, any>) => String(anchor.path) === path)) {
				problems.push(
					`STALE_ANCHOR_RETAINED: ${a.id}/${side}:${path} is still asserted after the path was removed at the candidate`,
				);
			}
			if (QUALIFYING_EVIDENCE.has(String(state.evidence)) && !NEGATIVE_SEARCH_AVAILABILITY.has(availability)) {
				problems.push(
					`STALE_EVIDENCE_NOT_DEMOTED: ${a.id}/${side} keeps ${String(state.evidence)} under ${availability}`,
				);
			}
		}
	}

	// No silent ID additions/removals: every change must carry declared lineage.
	const lineage = receipt.id_lineage ?? [];
	const candidateIds = new Set(caps.map((c) => String(c.id)));
	const baselineSet = new Set(baselineIds);
	const added = [...candidateIds].filter((id) => !baselineSet.has(id)).sort();
	const removed = [...baselineSet].filter((id) => !candidateIds.has(id)).sort();
	const declared = (id: string): boolean =>
		lineage.some((l) => {
			if (String(l.id ?? "") === id) return true;
			if (Array.isArray(l.to) && (l.to as unknown[]).includes(id)) return true;
			if (Array.isArray(l.from) && (l.from as unknown[]).includes(id)) return true;
			return false;
		});
	for (const id of added) if (!declared(id)) problems.push(`SILENT_ID_ADDITION: ${id}`);
	for (const id of removed) if (!declared(id)) problems.push(`SILENT_ID_REMOVAL: ${id}`);

	return { catalogue, problems };
}

function renderCandidate(catalogue: CatalogueDocument): Record<string, string> {
	return {
		[PROJECTION_MD]: renderMarkdown(catalogue),
		[PROJECTION_CSV]: renderCsv(catalogue),
		[PROJECTION_SUMMARY]: renderDecisionSummary(catalogue),
		[PROJECTION_CARDS]: renderClaimCards(catalogue),
	};
}

function walkFiles(dir: string, prefix: string, out: Map<string, string>): void {
	if (!existsSync(dir)) return;
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, entry.name);
		const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
		if (entry.isDirectory()) walkFiles(p, rel, out);
		else out.set(rel, sha256File(p));
	}
}

function collectStageDocuments(stageRoot: string): Record<string, string> {
	const out = new Map<string, string>();
	walkFiles(join(stageRoot, INVENTORY_DIR), INVENTORY_DIR, out);
	walkFiles(join(stageRoot, PROJECTION_DIR), PROJECTION_DIR, out);
	return Object.fromEntries([...out.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** Refuse symlinks anywhere in a staged candidate: no symlink escape. */
function scanStageSymlinks(stageRoot: string): string[] {
	const problems: string[] = [];
	const scan = (dir: string, prefix: string): void => {
		if (!existsSync(dir)) return;
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const p = join(dir, entry.name);
			const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
			if (entry.isSymbolicLink()) {
				problems.push(`STAGE_SYMLINK_FORBIDDEN: ${rel}`);
				continue;
			}
			if (entry.isDirectory()) scan(p, rel);
		}
	};
	scan(join(stageRoot, INVENTORY_DIR), INVENTORY_DIR);
	scan(join(stageRoot, PROJECTION_DIR), PROJECTION_DIR);
	return problems.sort();
}

/** Declared accepted-document set (the canonical substrate present in the root). */
function acceptedSubstrateDocuments(root: string): string[] {
	const out: string[] = [];
	const walk = (dir: string, prefix: string): void => {
		if (!existsSync(dir)) return;
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const p = join(dir, entry.name);
			const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
			if (entry.isDirectory()) walk(p, rel);
			else out.push(rel);
		}
	};
	for (const dir of ACCEPTED_SUBSTRATE_DIRS) walk(join(root, dir), dir);
	return out.sort();
}

/** Is a destination path inside the accepted canonical substrate? */
export function isInsideAcceptedSubstrate(root: string, path: string): boolean {
	const abs = resolvePath(path);
	const roots = ACCEPTED_SUBSTRATE_DIRS.map((d) => resolvePath(join(root, d)));
	return roots.some((r) => abs === r || abs.startsWith(r + sep));
}

function writeCandidateProjections(stageRoot: string, catalogue: CatalogueDocument): {
	problems: string[];
	hashes: Record<string, string>;
} {
	const problems: string[] = [];
	const first = renderCandidate(catalogue);
	const second = renderCandidate(catalogue);
	const hashes: Record<string, string> = {};
	for (const [rel, content] of Object.entries(first)) {
		if (second[rel] !== content) problems.push(`NONDETERMINISTIC_RENDER: ${rel}`);
		const dir = join(stageRoot, ...rel.split("/").slice(0, -1));
		mkdirSync(dir, { recursive: true });
		writeFileSync(join(stageRoot, rel), content, "utf8");
		hashes[rel] = sha256(content);
	}
	return { problems, hashes };
}

interface EmittedReport extends DriftReport {
	readonly stage?: Record<string, unknown>;
	readonly publication?: Record<string, unknown>;
}

function usage(): string {
	return [
		"usage: maintain-comparison.ts --mode detect|stage|publish [options]",
		"  --root <dir> --clinemm-repo <dir> --candidate-commit <oid> --candidate-tree <oid>",
		"  --opencode-repo <dir> --release-observation <json> (written by observe-release.ts)",
		"  --opencode-candidate-tag <tag> --opencode-candidate-commit <oid> --opencode-candidate-tree <oid>",
		"  --stage-root <dir> --key <key> --content-reviewed <json> --review <json>",
		"  --authorize-publish --out <file> --summary-out <file> --run-log <file>",
		"",
		"--authorize-publish now authorizes a NON-MUTATING proposal: the tool prepares",
		"one immutable local proposal commit object and reports PROPOSAL_READY. It never",
		"moves the checked-out branch, never writes the index or worktree and never pushes.",
		"Integrate a proposal with the documented operator-owned fast-forward:",
		"  git rev-parse HEAD == publication.base_commit",
		"  git merge --ff-only <publication.proposal_commit>",
	].join("\n");
}

// ---------------------------------------------------------------------------
// W2 — private staging: mechanical advance + review application + validation
// ---------------------------------------------------------------------------

function runStage(args: Args): { emitted: EmittedReport; exitCode: number } {
	const state = readCanonical(args.root);
	const d = computeDrift(args, state, "stage");
	const blocked = [...d.blockedReasons];
	const reopen = [...d.report.reopen_requirements];
	const stageInfo: Record<string, unknown> = { stage_root: args.stageRoot };
	let contentReviewed = 0;
	let pendingLeaves = d.report.pending_leaf_count;

	const emit = (publicationState: PublicationState): EmittedReport => ({
		...d.report,
		mode: "stage",
		dry_run: false,
		publication_state: publicationState,
		blocked_reasons: [...blocked],
		reopen_requirements: [...reopen],
		content_reviewed_count: contentReviewed,
		pending_leaf_count: pendingLeaves,
		stage: stageInfo,
	});

	if (blocked.length > 0) return { emitted: emit("BLOCKED"), exitCode: 3 };
	if (args.stageRoot && isInsideAcceptedSubstrate(args.root, args.stageRoot)) {
		blocked.push(`STAGE_ROOT_IN_ACCEPTED_SUBSTRATE: ${args.stageRoot}`);
		return { emitted: emit("BLOCKED"), exitCode: 3 };
	}
	if (d.report.publication_state === "NO_CHANGE") {
		stageInfo.reason = "NO_CHANGE: no redundant comparison epoch is generated";
		return { emitted: emit("NO_CHANGE"), exitCode: 0 };
	}
	if (!args.stageRoot) {
		blocked.push("STAGE_ROOT_REQUIRED");
		return { emitted: emit("BLOCKED"), exitCode: 3 };
	}
	const key = d.proposedKey;
	const existingKeys = (state.inventory.snapshots as Record<string, any>[]).map((s) => String(s.key));
	if (existingKeys.includes(key)) blocked.push(`SNAPSHOT_KEY_COLLISION: ${key}`);
	if (state.pins.successor_comparison_pins && state.pins.successor_comparison_pins[key]) {
		blocked.push(`SNAPSHOT_KEY_COLLISION: ${key}`);
	}
	if (state.inventory.superseded_comparison_pins && state.inventory.superseded_comparison_pins[key]) {
		blocked.push(`SNAPSHOT_KEY_COLLISION: ${key}`);
	}
	if (existsSync(args.stageRoot) && readdirSync(args.stageRoot).length > 0) {
		blocked.push(`STAGE_ROOT_EXISTS: ${args.stageRoot}`);
	}
	if (blocked.length > 0) return { emitted: emit("BLOCKED"), exitCode: 3 };

	mkdirSync(join(args.stageRoot, INVENTORY_DIR.split("/").slice(0, -1).join("/")), { recursive: true });
	cpSync(join(args.root, INVENTORY_DIR), join(args.stageRoot, INVENTORY_DIR), { recursive: true });
	if (existsSync(join(args.root, PROJECTION_DIR))) {
		mkdirSync(join(args.stageRoot, PROJECTION_DIR.split("/").slice(0, -1).join("/")), { recursive: true });
		cpSync(join(args.root, PROJECTION_DIR), join(args.stageRoot, PROJECTION_DIR), { recursive: true });
	} else {
		mkdirSync(join(args.stageRoot, PROJECTION_DIR), { recursive: true });
	}

	const advArgs = [
		ADVANCE_SCRIPT,
		"--clinemm-repo",
		args.clinemmRepo,
		"--commit",
		d.candidateCommit,
		"--tree",
		d.candidateTree,
		"--key",
		key,
		"--act-id",
		ACT_ID,
		"--root",
		args.stageRoot,
		"--ref",
		String(state.pins.repositories?.clinemm?.ref ?? "main"),
	];
	if (args.contentReviewed) advArgs.push("--content-reviewed", args.contentReviewed);
	const adv = spawnSync(process.execPath, advArgs, { encoding: "utf8" });
	if ((adv.status ?? 1) !== 0) {
		blocked.push(`ADVANCE_FAILED: ${(adv.stderr || adv.stdout || "").trim()}`);
		return { emitted: emit("BLOCKED"), exitCode: 3 };
	}

	const stageInv = JSON.parse(readFileSync(join(args.stageRoot, INVENTORY_PATH), "utf8")) as Record<string, any>;
	const newSnap = (stageInv.snapshots as Record<string, any>[]).find((s) => s.key === key);
	contentReviewed = Number(newSnap?.contentReviewedCount ?? 0);
	pendingLeaves = Number(newSnap?.pendingCount ?? 0);
	stageInfo.candidate_key = key;
	stageInfo.content_reviewed_count = contentReviewed;
	stageInfo.pending_leaf_count = pendingLeaves;

	// Mechanical rebind: ONLY anchors whose path/object is unchanged at the
	// candidate are rebound. Changed or removed anchors are left for review.
	const leavesMap = readLeafTsv(join(args.stageRoot, LEAVES_DIR, `${key}.leaves.tsv`));
	const dirsMap = readDirsTsv(join(args.stageRoot, LEAVES_DIR, `${key}.dirs.tsv`));
	const stageCatalogue = JSON.parse(readFileSync(join(args.stageRoot, CATALOGUE_PATH), "utf8")) as Record<string, any>;
	let rebound = 0;
	const pendingChanged: Record<string, unknown>[] = [];
	const pendingRemoved: Record<string, unknown>[] = [];
	for (const cap of stageCatalogue.capabilities as Record<string, any>[]) {
		for (const anchor of cap.harness.clinemm.anchors as Record<string, any>[]) {
			if (anchor.snapshot !== state.clinemmKey) continue;
			const fresh =
				anchor.objectType === "tree"
					? (dirsMap.get(anchor.path) ?? null)
					: (leavesMap.get(anchor.path)?.objectId ?? null);
			if (fresh === null) {
				pendingRemoved.push({ id: cap.id, path: anchor.path });
				continue;
			}
			if (fresh === anchor.objectId) {
				anchor.snapshot = key;
				rebound += 1;
			} else {
				pendingChanged.push({
					id: cap.id,
					path: anchor.path,
					previous_object_id: anchor.objectId,
					new_object_id: fresh,
				});
			}
		}
	}
	writeFileSync(join(args.stageRoot, CATALOGUE_PATH), JSON.stringify(stageCatalogue, null, "\t") + "\n", "utf8");
	stageInfo.mechanically_rebound_anchors = rebound;
	stageInfo.pending_changed_anchors = pendingChanged;
	stageInfo.pending_removed_anchors = pendingRemoved;
	stageInfo.pending_review_ids = d.analysis.affected.filter((a) => a.disposition !== "UNCHANGED_REBOUND").map((a) => a.id);

	if (!args.review) {
		stageInfo.review = "NOT_SUPPLIED";
		return { emitted: emit("DRIFT_REVIEW_REQUIRED"), exitCode: 0 };
	}
	return applyStageReview(args, state, d, stageCatalogue, blocked, reopen, stageInfo, emit);
}

function applyStageReview(
	args: Args,
	state: CanonicalState,
	d: DriftInputs,
	stageCatalogue: Record<string, any>,
	blocked: string[],
	reopen: string[],
	stageInfo: Record<string, unknown>,
	emit: (publicationState: PublicationState) => EmittedReport,
): { emitted: EmittedReport; exitCode: number } {
	const stageRoot = args.stageRoot as string;
	const receiptBytes = readFileSync(args.review as string);
	const receipt = JSON.parse(receiptBytes.toString("utf8")) as ReviewReceipt;
	blocked.push(
		...verifyReceiptBinding(receipt, state, { commit: d.candidateCommit, tree: d.candidateTree, key: d.proposedKey }),
	);
	const baselineIds = ((state.catalogue as unknown as CatalogueDocument).capabilities ?? []).map((c) => c.id);
	const applied = applyReviewToCatalogue(stageCatalogue, receipt, d.analysis, baselineIds);
	blocked.push(...applied.problems);
	if (blocked.length > 0) return { emitted: emit("BLOCKED"), exitCode: 3 };

	writeFileSync(join(stageRoot, CATALOGUE_PATH), JSON.stringify(applied.catalogue, null, "\t") + "\n", "utf8");
	const candidateCat = applied.catalogue as unknown as CatalogueDocument;
	const proj = writeCandidateProjections(stageRoot, candidateCat);
	blocked.push(...proj.problems);

	const input = loadRepositoryDocuments(stageRoot);
	const validation = validate(input);
	if (!validation.ok) {
		for (const f of validation.failures.slice(0, 50)) blocked.push(`VALIDATION_FAILED:${f.code}:${f.message}`);
	}
	const validatorInfo = {
		result: validation.ok ? "PASS" : "FAIL",
		capabilities: input.catalogue.capabilities.length,
		coverageRows: input.coverage.rows.length,
		failureCount: validation.failures.length,
	};
	stageInfo.validator = validatorInfo;
	if (blocked.length > 0) return { emitted: emit("BLOCKED"), exitCode: 3 };

	const documents = collectStageDocuments(stageRoot);
	// The reviewed base Git commit/tree of the accepted repository is bound into
	// the manifest so a later proposal cannot be prepared against a moved base.
	const baseHead = git(args.root, ["rev-parse", "--verify", "HEAD"]).stdout.trim();
	const baseTree = git(args.root, ["rev-parse", "--verify", "HEAD^{tree}"]).stdout.trim();
	if (!/^[0-9a-f]{40}$/.test(baseHead) || !/^[0-9a-f]{40}$/.test(baseTree)) {
		blocked.push("BASELINE_GIT_IDENTITY_UNAVAILABLE: cannot resolve the reviewed base commit/tree");
		return { emitted: emit("BLOCKED"), exitCode: 3 };
	}
	const manifest = {
		schema_version: 1,
		act_id: ACT_ID,
		state: "CANDIDATE_VALIDATED",
		baseline: {
			clinemm_snapshot_key: state.clinemmKey,
			clinemm_commit: state.clinemmCommit,
			clinemm_tree: state.clinemmTree,
			opencode_snapshot_key: state.opencodeKey,
			opencode_tag: state.opencodeTag,
			opencode_commit: state.opencodeCommit,
			opencode_tree: state.opencodeTree,
			catalogue_sha256: state.digests.catalogue_sha256,
			coverage_sha256: state.digests.coverage_sha256,
			inventory_sha256: state.digests.inventory_sha256,
			pins_sha256: state.digests.pins_sha256,
			git_head: baseHead,
			git_tree: baseTree,
		},
		candidate: {
			clinemm_commit: d.candidateCommit,
			clinemm_tree: d.candidateTree,
			snapshot_key: d.proposedKey,
		},
		review_receipt_sha256: sha256(receiptBytes),
		documents,
		projections: {
			md: documents[PROJECTION_MD],
			csv: documents[PROJECTION_CSV],
			summary: documents[PROJECTION_SUMMARY],
			cards: documents[PROJECTION_CARDS],
		},
		validator: validatorInfo,
		content_reviewed_count: Number(stageInfo.content_reviewed_count ?? 0),
		pending_leaf_count: Number(stageInfo.pending_leaf_count ?? 0),
		affected_review_required_ids: d.analysis.affected
			.filter((a) => a.disposition !== "UNCHANGED_REBOUND")
			.map((a) => a.id),
		discovery_leads: d.analysis.discovery_leads,
	};
	const manifestPath = join(stageRoot, "candidate-manifest.json");
	writeFileSync(manifestPath, JSON.stringify(manifest, null, "\t") + "\n", "utf8");
	stageInfo.manifest = manifestPath;
	stageInfo.manifest_sha256 = sha256File(manifestPath);
	stageInfo.candidate_digests = {
		catalogue_sha256: documents[CATALOGUE_PATH],
		coverage_sha256: documents[COVERAGE_PATH],
		inventory_sha256: documents[INVENTORY_PATH],
		pins_sha256: documents[PINS_PATH],
	};
	stageInfo.projections = manifest.projections;
	return { emitted: emit("CANDIDATE_VALIDATED"), exitCode: 0 };
}

// ---------------------------------------------------------------------------
// W3 — controlled publication gate
// ---------------------------------------------------------------------------

interface CandidateManifest {
	readonly schema_version: number;
	readonly act_id: string;
	readonly state: string;
	readonly baseline: Record<string, any>;
	readonly candidate: Record<string, any>;
	readonly review_receipt_sha256: string;
	readonly documents: Record<string, string>;
	readonly projections: Record<string, string>;
}

function checkImmutability(root: string, stageRoot: string, state: CanonicalState): string[] {
	const out: string[] = [];
	const stageInv = JSON.parse(readFileSync(join(stageRoot, INVENTORY_PATH), "utf8")) as Record<string, any>;
	const stagePins = JSON.parse(readFileSync(join(stageRoot, PINS_PATH), "utf8")) as Record<string, any>;
	for (const cs of state.inventory.snapshots as Record<string, any>[]) {
		const ss = (stageInv.snapshots as Record<string, any>[]).find((s) => s.key === cs.key);
		if (!ss) {
			out.push(`IMMUTABILITY_VIOLATION: snapshot ${cs.key} missing at candidate`);
			continue;
		}
		if (ss.commit !== cs.commit || ss.tree !== cs.tree || ss.leafCount !== cs.leafCount) {
			out.push(`IMMUTABILITY_VIOLATION: snapshot ${cs.key} changed`);
		}
		for (const suffix of ["leaves", "dirs", "pending"]) {
			const rel = `${LEAVES_DIR}/${cs.key}.${suffix}.tsv`;
			const canonFile = join(root, rel);
			if (!existsSync(canonFile)) continue;
			const stageFile = join(stageRoot, rel);
			if (!existsSync(stageFile) || sha256File(stageFile) !== sha256File(canonFile)) {
				out.push(`IMMUTABILITY_VIOLATION: ${rel} changed`);
			}
		}
	}
	const canonSup = (state.inventory.superseded_comparison_pins ?? {}) as Record<string, any>;
	for (const k of Object.keys(canonSup)) {
		if (JSON.stringify(stageInv.superseded_comparison_pins?.[k]) !== JSON.stringify(canonSup[k])) {
			out.push(`IMMUTABILITY_VIOLATION: superseded epoch ${k} changed`);
		}
	}
	const canonSucc = (state.pins.successor_comparison_pins ?? {}) as Record<string, any>;
	for (const k of Object.keys(canonSucc)) {
		if (JSON.stringify(stagePins.successor_comparison_pins?.[k]) !== JSON.stringify(canonSucc[k])) {
			out.push(`IMMUTABILITY_VIOLATION: successor pin ${k} changed`);
		}
	}
	return out;
}

function runPublish(args: Args): { emitted: EmittedReport; exitCode: number } {
	const state = readCanonical(args.root);
	const blocked: string[] = [];
	const publication: Record<string, unknown> = { status: "NOT_PUBLISHED" };
	const stageRoot = args.stageRoot;
	let manifest: CandidateManifest | null = null;
	if (!stageRoot) blocked.push("STAGE_ROOT_REQUIRED");
	else if (!existsSync(join(stageRoot, "candidate-manifest.json"))) blocked.push("NO_CANDIDATE_MANIFEST");
	else manifest = JSON.parse(readFileSync(join(stageRoot, "candidate-manifest.json"), "utf8")) as CandidateManifest;

	const candidateCommit = String(manifest?.candidate?.clinemm_commit ?? state.clinemmCommit);
	const candidateTree = String(manifest?.candidate?.clinemm_tree ?? state.clinemmTree);
	const candidateKey = String(manifest?.candidate?.snapshot_key ?? state.clinemmKey);
	const d = computeDrift({ ...args, candidateCommit, candidateTree, key: candidateKey }, state, "detect");
	const emit = (stateName: PublicationState): EmittedReport => ({
		...d.report,
		mode: "publish",
		dry_run: false,
		publication_state: stateName,
		blocked_reasons: [...blocked],
		publication: { ...publication },
	});
	if (blocked.length > 0 || !manifest || !stageRoot) return { emitted: emit("BLOCKED"), exitCode: 3 };
	if (manifest.state !== "CANDIDATE_VALIDATED") {
		blocked.push(`NOT_VALIDATED_CANDIDATE: ${manifest.state}`);
		return { emitted: emit("BLOCKED"), exitCode: 3 };
	}
	if (!args.review) {
		blocked.push("REVIEW_RECEIPT_REQUIRED");
		return { emitted: emit("BLOCKED"), exitCode: 3 };
	}
	const receiptBytes = readFileSync(args.review);
	if (sha256(receiptBytes) !== manifest.review_receipt_sha256) {
		blocked.push("REVIEW_BINDING_MISMATCH: receipt bytes do not match the validated candidate manifest");
	}
	const receipt = JSON.parse(receiptBytes.toString("utf8")) as ReviewReceipt;
	blocked.push(
		...verifyReceiptBinding(receipt, state, { commit: candidateCommit, tree: candidateTree, key: candidateKey }),
	);

	// Bind the reviewed base Git commit/tree recorded in the candidate manifest.
	// A moved base (concurrent actor) or a manifest without a recorded base is
	// refused — the operator tree is never clobbered.
	const baseHead = String(manifest.baseline?.git_head ?? "");
	const baseTree = String(manifest.baseline?.git_tree ?? "");
	const currentHead = git(args.root, ["rev-parse", "--verify", "HEAD"]).stdout.trim();
	const currentTree = git(args.root, ["rev-parse", "--verify", "HEAD^{tree}"]).stdout.trim();
	if (!/^[0-9a-f]{40}$/.test(baseHead) || !/^[0-9a-f]{40}$/.test(baseTree)) {
		blocked.push("STALE_BASE_BINDING: candidate manifest records no reviewed base commit/tree");
	} else if (currentHead !== baseHead) {
		blocked.push(`BASE_MOVED: reviewed base ${baseHead}, current HEAD ${currentHead}`);
	} else if (currentTree !== baseTree) {
		blocked.push(`BASE_TREE_MISMATCH: reviewed base tree ${baseTree}, current HEAD tree ${currentTree}`);
	}

	// The staged candidate must still be exactly the validated bytes.
	blocked.push(...scanStageSymlinks(stageRoot));
	const stageDocs = collectStageDocuments(stageRoot);
	const docKeys = new Set([...Object.keys(stageDocs), ...Object.keys(manifest.documents ?? {})]);
	for (const rel of [...docKeys].sort()) {
		if (stageDocs[rel] !== manifest.documents[rel]) blocked.push(`STALE_CANDIDATE_DOCUMENT: ${rel}`);
	}
	// No arbitrary extra files, no manifest path outside the allowed non-product
	// prefixes and no undeclared deletion of an accepted substrate document.
	for (const rel of Object.keys(manifest.documents ?? {})) {
		if (!PUBLICATION_ALLOWED_PREFIXES.some((p) => rel.startsWith(p))) {
			blocked.push(`MANIFEST_PATH_OUTSIDE_ALLOWED: ${rel}`);
		}
	}
	for (const rel of acceptedSubstrateDocuments(args.root)) {
		if (stageDocs[rel] === undefined) blocked.push(`UNDECLARED_DELETE: ${rel}`);
	}

	// Re-run validator and determinism checks.
	const input = loadRepositoryDocuments(stageRoot);
	const validation = validate(input);
	if (!validation.ok) {
		for (const f of validation.failures.slice(0, 50)) blocked.push(`VALIDATION_FAILED:${f.code}:${f.message}`);
	}
	const candidateCatalogue = JSON.parse(readFileSync(join(stageRoot, CATALOGUE_PATH), "utf8")) as CatalogueDocument;
	const render1 = renderCandidate(candidateCatalogue);
	const render2 = renderCandidate(candidateCatalogue);
	const expectedByRel: Record<string, string | undefined> = {
		[PROJECTION_MD]: manifest.projections?.md,
		[PROJECTION_CSV]: manifest.projections?.csv,
		[PROJECTION_SUMMARY]: manifest.projections?.summary,
		[PROJECTION_CARDS]: manifest.projections?.cards,
	};
	for (const [rel, content] of Object.entries(render1)) {
		if (render2[rel] !== content) blocked.push(`NONDETERMINISTIC_RENDER: ${rel}`);
		const h = sha256(content);
		if (expectedByRel[rel] !== h) blocked.push(`PROJECTION_DIGEST_MISMATCH: ${rel}`);
		const stageFile = join(stageRoot, rel);
		if (!existsSync(stageFile) || sha256File(stageFile) !== h) blocked.push(`PROJECTION_FILE_MISMATCH: ${rel}`);
	}

	// Immutability and non-product delta.
	blocked.push(...checkImmutability(args.root, stageRoot, state));
	const changedFiles: string[] = [];
	for (const [rel, hash] of Object.entries(stageDocs)) {
		const canonPath = join(args.root, rel);
		if (!existsSync(canonPath) || sha256File(canonPath) !== hash) changedFiles.push(rel);
	}
	changedFiles.sort();
	for (const rel of changedFiles) {
		if (!PUBLICATION_ALLOWED_PREFIXES.some((p) => rel.startsWith(p))) blocked.push(`PRODUCT_DELTA: ${rel}`);
	}
	const st = git(args.root, ["status", "--porcelain", "--untracked-files=no"]);
	if (st.status !== 0) blocked.push("GIT_STATUS_FAILED");
	else if (st.stdout.trim().length > 0) blocked.push("WORKTREE_DIRTY: tracked/staged changes present");
	if (blocked.length > 0) return { emitted: emit("BLOCKED"), exitCode: 3 };

	if (!args.authorizePublish) {
		publication.status = "NOT_PUBLISHED";
		publication.reason = "operator authorization required (--authorize-publish); validated candidate left staged";
		publication.candidate_snapshot_key = candidateKey;
		publication.files = changedFiles;
		return { emitted: emit("CANDIDATE_VALIDATED"), exitCode: 0 };
	}
	return prepareProposal(
		args,
		state,
		stageRoot,
		changedFiles,
		candidateKey,
		manifest,
		baseHead,
		baseTree,
		blocked,
		publication,
		emit,
	);
}

/** Deterministic tool identity for a prepared proposal commit object. */
const PROPOSAL_IDENTITY = { name: "ClineMM maintenance", email: "maintenance@clinemm.invalid" } as const;

/**
 * Prepare ONE immutable local proposal commit OBJECT (ACT-CLINEMM-CHP-04-B-C1).
 *
 * Non-mutating by construction: only plumbing object writes happen
 * (read-tree into a TEMPORARY index, hash-object -w, write-tree, commit-tree).
 * No ref is updated, no index entry of the operator's index is written and no
 * worktree file is touched or reset. The commit point is `commit-tree`: before
 * it any failure leaves the accepted HEAD/ref/index/worktree/epoch untouched;
 * after it the outcome is PROPOSAL_READY with a recoverable identity.
 */
function prepareProposal(
	args: Args,
	state: CanonicalState,
	stageRoot: string,
	changedFiles: readonly string[],
	candidateKey: string,
	manifest: CandidateManifest,
	baseCommit: string,
	baseTree: string,
	blocked: string[],
	publication: Record<string, unknown>,
	emit: (publicationState: PublicationState) => EmittedReport,
): { emitted: EmittedReport; exitCode: number } {
	const message =
		`${ACT_ID}: comparison epoch ${candidateKey} (successor of ${state.clinemmKey} at ${state.clinemmCommit})\n\n` +
		"Validated local proposal for operator-owned fast-forward integration. The preparing tool moved no branch, index or worktree and published nothing remotely.";
	const tmpIndex = join(tmpdir(), `chp04b-index-${process.pid}-${Date.now()}`);
	const tmpEnv = { GIT_INDEX_FILE: tmpIndex };
	// Deterministic proposal commit OID: fixed tool identity and a date derived
	// from the reviewed base commit's committer timestamp, so re-running the
	// authorized gate over the same reviewed base and candidate yields the SAME
	// proposal object (idempotent, no duplicate acceptance).
	const baseTime = git(args.root, ["show", "-s", "--format=%ct", baseCommit]).stdout.trim();
	const date = /^\d+$/.test(baseTime) ? `@${baseTime} +0000` : "0 +0000";
	const identityEnv = {
		GIT_AUTHOR_NAME: PROPOSAL_IDENTITY.name,
		GIT_AUTHOR_EMAIL: PROPOSAL_IDENTITY.email,
		GIT_COMMITTER_NAME: PROPOSAL_IDENTITY.name,
		GIT_COMMITTER_EMAIL: PROPOSAL_IDENTITY.email,
		GIT_AUTHOR_DATE: date,
		GIT_COMMITTER_DATE: date,
	};
	let proposalTree = "";
	let proposalCommit = "";
	try {
		const rt = git(args.root, ["read-tree", baseCommit], tmpEnv);
		if (rt.status !== 0) blocked.push(`READ_TREE_FAILED: ${rt.stderr.trim()}`);
		for (const rel of changedFiles) {
			if (blocked.length > 0) break;
			const h = git(args.root, ["hash-object", "-w", join(stageRoot, rel)]);
			if (h.status !== 0) {
				blocked.push(`HASH_OBJECT_FAILED: ${rel}`);
				break;
			}
			const oid = h.stdout.trim();
			const ui = git(args.root, ["update-index", "--add", "--cacheinfo", `100644,${oid},${rel}`], tmpEnv);
			if (ui.status !== 0) {
				blocked.push(`UPDATE_INDEX_FAILED: ${rel}: ${ui.stderr.trim()}`);
				break;
			}
		}
		if (blocked.length === 0) {
			const wt = git(args.root, ["write-tree"], tmpEnv);
			if (wt.status !== 0) blocked.push(`WRITE_TREE_FAILED: ${wt.stderr.trim()}`);
			else proposalTree = wt.stdout.trim();
		}
		if (blocked.length === 0) {
			const ct = git(args.root, ["commit-tree", proposalTree, "-p", baseCommit, "-m", message], identityEnv);
			if (ct.status !== 0) blocked.push(`COMMIT_TREE_FAILED: ${ct.stderr.trim()}`);
			else proposalCommit = ct.stdout.trim();
		}
	} finally {
		try {
			rmSync(tmpIndex, { force: true });
		} catch {
			/* temp index cleanup is best-effort */
		}
	}
	if (blocked.length > 0 || proposalCommit.length === 0) {
		// Failure BEFORE the commit point: nothing on the operator tree moved.
		return { emitted: emit("BLOCKED"), exitCode: 3 };
	}
	// ---- COMMIT POINT PASSED: the proposal object exists -------------------
	publication.status = "PROPOSAL_PREPARED";
	publication.proposal_commit = proposalCommit;
	publication.proposal_tree = proposalTree;
	publication.base_commit = baseCommit;
	publication.base_tree = baseTree;
	publication.branch = git(args.root, ["rev-parse", "--abbrev-ref", "HEAD"]).stdout.trim();
	publication.previous_snapshot_key = state.clinemmKey;
	publication.candidate_snapshot_key = candidateKey;
	publication.candidate_digest = manifest.documents?.[CATALOGUE_PATH] ?? null;
	publication.review_receipt_sha256 = manifest.review_receipt_sha256;
	publication.message = message;
	publication.files = [...changedFiles];
	publication.moved_branch = false;
	publication.wrote_index_or_worktree = false;
	publication.operator_handoff = {
		base_commit: baseCommit,
		proposal_commit: proposalCommit,
		steps: [
			"git rev-parse HEAD   (must equal publication.base_commit)",
			`git merge --ff-only ${proposalCommit}`,
			`git rev-parse HEAD   (must equal ${proposalCommit})`,
			"git status --porcelain --untracked-files=no   (must be empty)",
			"bun factory/scripts/harness-parity/validate.ts",
		],
		note: "operator-owned fast-forward integration; the maintenance tool never moves the checked-out branch, index or worktree and never pushes",
	};
	publication.verification = { proposal_verified: false };
	const type = git(args.root, ["cat-file", "-t", proposalCommit]);
	if (type.status !== 0 || type.stdout.trim() !== "commit") {
		publication.ancillary_failure = `PROPOSAL_VERIFICATION_FAILED: ${type.stderr.trim() || type.stdout.trim() || "cat-file failed"}`;
		// Truthful: the proposal identity stands; verification is ancillary and
		// this is NOT an unchanged BLOCKED state.
		return { emitted: emit("PROPOSAL_READY"), exitCode: 0 };
	}
	const pt = git(args.root, ["rev-parse", `${proposalCommit}^{tree}`]);
	const verified = pt.status === 0 && pt.stdout.trim() === proposalTree;
	publication.verification = {
		proposal_verified: verified,
		lineage_parent: baseCommit,
		base_tree: baseTree,
	};
	if (!verified) {
		publication.ancillary_failure =
			"PROPOSAL_TREE_MISMATCH: the prepared proposal tree does not match the validated candidate tree";
	}
	return { emitted: emit("PROPOSAL_READY"), exitCode: 0 };
}

// ---------------------------------------------------------------------------
// entry point
// ---------------------------------------------------------------------------

function emitResult(args: Args, payload: EmittedReport, exitCode: number): number {
	// Output destinations must never overwrite accepted canonical substrate files.
	for (const [flag, path] of [
		["--out", args.out],
		["--summary-out", args.summaryOut],
		["--run-log", args.runLog],
	] as const) {
		if (path && isInsideAcceptedSubstrate(args.root, path)) {
			process.stderr.write(`refusing to write ${flag} into the accepted canonical substrate: ${path}\n`);
			return 2;
		}
	}
	const text = JSON.stringify(payload, null, 1) + "\n";
	process.stdout.write(text);
	const human = humanSummary(payload);
	if (args.summaryOut) writeFileSync(args.summaryOut, human, "utf8");
	else process.stderr.write(human);
	if (args.out) writeFileSync(args.out, text, "utf8");
	if (args.runLog) {
		const line = `${JSON.stringify({
			timestamp: new Date().toISOString(),
			act_id: ACT_ID,
			mode: args.mode,
			publication_state: payload.publication_state,
			blocked_reasons: payload.blocked_reasons,
			exit_code: exitCode,
		})}\n`;
		writeFileSync(args.runLog, line, "utf8");
	}
	return exitCode;
}

function main(): number {
	const args = parseArgs(process.argv.slice(2));
	if (!args.mode || !["detect", "stage", "publish"].includes(args.mode)) {
		process.stderr.write(usage() + "\n");
		return 2;
	}
	try {
		if (args.mode === "detect") {
			const state = readCanonical(args.root);
			const d = computeDrift(args, state, "detect");
			const exitCode = d.report.publication_state === "BLOCKED" ? 3 : 0;
			return emitResult(args, d.report, exitCode);
		}
		if (args.mode === "stage") {
			const r = runStage(args);
			return emitResult(args, r.emitted, r.exitCode);
		}
		const r = runPublish(args);
		return emitResult(args, r.emitted, r.exitCode);
	} catch (error) {
		process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
		return 1;
	}
}

if (import.meta.main) {
	process.exit(main());
}
