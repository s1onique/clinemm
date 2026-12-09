/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04) — the bridge between a
 * discovered instruction DOCUMENT and the provenance of an effective
 * instruction COMPOSITION.
 *
 * WHY THIS MODULE EXISTS
 * ----------------------
 * The user-instruction watcher already knows, for every discovered rule
 * document:
 *
 *   - the document's file path (so its identity is known), and
 *   - the parsed instruction content (so the content the model was actually
 *     instructed with is known).
 *
 * But the rendered rule section (`formatRulesForSystemPrompt`) drops BOTH:
 * it renders `## name` + the instruction body and keeps no trace of which
 * document the body came from. That is exactly the information AG-04 needs
 * to answer "which instruction composition was associated with an observed
 * model request".
 *
 * The functions here close that gap. They read the SAME watcher snapshot that
 * the rule selection reads (`listEnabledRulesFromRecords`), so the document
 * list and the rendered content are guaranteed to describe the SAME effective
 * selection — a document can never be reported as contributing when it was
 * not selected, or selected when it was not rendered.
 *
 * THE CONTENT DIGEST IS OF THE CONSUMED CONTENT
 * ---------------------------------------------
 * The digest is computed over the rule's `instructions` — the body that
 * `formatRulesForSystemPrompt` actually renders into the system prompt. It is
 * NOT a digest of the file on disk at some later moment. That distinction is
 * load-bearing: a digest of the CURRENT file would describe a revision that
 * may post-date the request, and would silently mislabel history.
 *
 * SCOPED, RELATIVE IDENTITY
 * -------------------------
 * The source identity is workspace-RELATIVE and scope-qualified. An absolute
 * operator filesystem path is never exported: the provenance must be portable
 * and must not leak the operator's directory layout. A workspace document and
 * a global document that share the file name `AGENTS.md` therefore remain
 * distinguishable.
 */

import { relative, resolve, sep } from "node:path";
import {
	type InstructionDocumentProvenance,
	type InstructionDocumentScope,
	sha256Hex,
} from "@cline/shared";
import { resolveGlobalAgentsRulesPath } from "@cline/shared/storage";
import {
	formatRulesForSystemPrompt,
	listEnabledRulesFromRecords,
} from "../../runtime/safety/rules";
import type {
	RuleConfig,
	UserInstructionConfigWatcher,
} from "./user-instruction-config-loader";

/**
 * A watcher rule record together with the file it was discovered from.
 */
export interface RuleDocumentRecord {
	/** The record's watcher id (the resolved rule id). */
	readonly id: string;
	/** The absolute path of the file the rule was discovered from. */
	readonly filePath: string;
	/** The parsed rule. */
	readonly item: RuleConfig;
}

/**
 * Normalize a path for use as a relative source identity.
 *
 * Windows separators are normalized to `/` so the identity is stable across
 * platforms and can be compared with a repository-relative path.
 */
function toPortableRelativePath(root: string, target: string): string {
	const relativePath = relative(resolve(root), resolve(target));
	if (!relativePath || relativePath.startsWith("..")) {
		return "";
	}
	return relativePath.split(sep).join("/");
}

/**
 * Resolve the scope of a document and its scoped, relative identity.
 *
 * The scope is decided by the document's LOCATION relative to the workspace
 * root, not by its file name:
 *
 *   - inside the workspace root → `workspace`, identity is the
 *     workspace-relative path;
 *   - the operator's global rules location → `global`, identity is a stable
 *     scope-qualified label;
 *   - anywhere else → `unknown`, identity is the file's base name.
 *
 * A document that cannot be placed in a scope keeps the `unknown` scope
 * rather than being misfiled as a workspace document.
 */
export function resolveInstructionDocumentScope(
	filePath: string,
	options?: { workspacePath?: string },
): { scope: InstructionDocumentScope; sourceId: string } {
	const absolute = resolve(filePath);
	const workspacePath = options?.workspacePath;
	if (workspacePath) {
		const relativePath = toPortableRelativePath(workspacePath, absolute);
		if (relativePath) {
			return { scope: "workspace", sourceId: relativePath };
		}
	}
	if (absolute === resolve(resolveGlobalAgentsRulesPath())) {
		return { scope: "global", sourceId: "global/AGENTS.md" };
	}
	return {
		scope: "unknown",
		sourceId: absolute.split(sep).pop() ?? absolute,
	};
}

/**
 * The provenance of ONE contributing instruction document.
 *
 * The content digest is computed over the rule's instruction body — the
 * content that is actually rendered into the composed result.
 */
export function toInstructionDocumentProvenance(
	record: RuleDocumentRecord,
	options?: { workspacePath?: string },
): InstructionDocumentProvenance {
	const { scope, sourceId } = resolveInstructionDocumentScope(
		record.filePath,
		options,
	);
	return {
		sourceId,
		scope,
		contentSha256: sha256Hex(record.item.instructions),
		name: record.item.name,
	};
}

/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the ATOMIC observation of the
 * effective rule selection of a watcher snapshot.
 *
 * WHY THIS EXISTS
 * ---------------
 * The rendered rule section and the rule-document provenance used to be read
 * through TWO independent observations of the SAME watcher: one read
 * rendered the content, a second read resolved the document list. Two
 * observations are two snapshots, so the rendered content could be revision A
 * while the recorded provenance described revision B — the composition
 * identity then named a composition that was never sent to the model.
 *
 * The operation below performs ONE snapshot read, selects the enabled
 * records ONCE, and derives BOTH the rendered content and the document
 * provenance from those SAME selected records. Content and provenance can
 * therefore never describe different instruction revisions.
 *
 * The rendered content is produced by the INCUMBENT renderer
 * (`formatRulesForSystemPrompt`) over the incumbent selection
 * (`listEnabledRulesFromRecords`), so the rendered prompt is unchanged.
 */
export interface RuleSelectionObservation {
	/** The rendered rules section, exactly as the incumbent renderer emits it. */
	readonly content: string;
	/** The ordered contributing documents of the SAME selection. */
	readonly documents: InstructionDocumentProvenance[];
}

/**
 * The ATOMIC observation of the effective rule selection of ONE watcher
 * snapshot.
 *
 * The snapshot is read ONCE and the enabled records are selected ONCE. The
 * rendered content and the document provenance are both derived from those
 * same selected records, so they describe the SAME effective selection.
 */
export function observeRuleSelectionFromWatcher(
	watcher: UserInstructionConfigWatcher,
	options?: { workspacePath?: string },
): RuleSelectionObservation {
	const snapshot = watcher.getSnapshot("rule");
	const records: RuleDocumentRecord[] = [...snapshot.entries()].map(
		([id, record]) => ({
			id,
			filePath: record.filePath,
			item: record.item as RuleConfig,
		}),
	);
	// Select the enabled records ONCE. The rendered content and the document
	// provenance are both derived from THIS selection.
	const enabled = listEnabledRulesFromRecords(records as never);
	const content = formatRulesForSystemPrompt(enabled);
	const documents = enabled.map((rule) => {
		const source = records.find((candidate) => candidate.item === rule);
		return toInstructionDocumentProvenance(
			source ?? { id: rule.name, filePath: rule.name, item: rule },
			options,
		);
	});
	return { content, documents };
}

/**
 * The ordered contributing documents of the EFFECTIVE rule selection.
 *
 * The order is the effective composition order: the same stable name order
 * that `listEnabledRulesFromRecords` renders, so the document list and the
 * rendered rule section always describe the same selection in the same order.
 *
 * Disabled rules are excluded, exactly as the renderer excludes them.
 */
export function listRuleDocumentsFromRecords(
	records: ReadonlyArray<RuleDocumentRecord>,
	options?: { workspacePath?: string },
): InstructionDocumentProvenance[] {
	const enabled = listEnabledRulesFromRecords(records as never);
	return enabled.map((rule) => {
		const source = records.find((candidate) => candidate.item === rule);
		return toInstructionDocumentProvenance(
			source ?? { id: rule.name, filePath: rule.name, item: rule },
			options,
		);
	});
}

/**
 * The ordered contributing documents of the effective rule selection, read
 * from a live watcher snapshot.
 *
 * The snapshot is read ONCE, so the returned documents describe exactly the
 * selection the renderer will use for the same snapshot.
 */
export function listRuleDocumentsFromWatcher(
	watcher: UserInstructionConfigWatcher,
	options?: { workspacePath?: string },
): InstructionDocumentProvenance[] {
	const snapshot = watcher.getSnapshot("rule");
	const records: RuleDocumentRecord[] = [...snapshot.entries()].map(
		([id, record]) => ({
			id,
			filePath: record.filePath,
			item: record.item as RuleConfig,
		}),
	);
	return listRuleDocumentsFromRecords(records, options);
}
