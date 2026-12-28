/**
 * Command Risk Classifier — V1 bounded production slice
 *
 * ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION01
 *
 * Builds on the existing canonical command policy
 * (`./command-policy`) and the bounded positive matcher
 * (`./command-safe-rules`). This module adds:
 *
 *   1. An R5 catastrophic hard floor. Even in `mode: "all"` (CLI
 *      --auto-approve / YOLO), commands whose argv shape positively
 *      matches one of the R5 catastrophic families cannot obtain
 *      ALLOW. They are forced to `ask` with disposition
 *      `never-auto-approve`. The floor is a DOWNGRADE-only layer;
 *      it can ASK things that would otherwise ALLOW, but it never
 *      WEAKENS an existing ASK or DENY.
 *
 *   2. A richer return type (`RiskDecision`) carrying not just the
 *      lattice verdict but also `reasons`, `operations`, `targets`,
 *      and `parseConfidence`. This is the contract Group B of the
 *      frozen corpus pins.
 *
 *   3. A single entry point `evaluateCommandRisk` that the CLI host
 *      adapter (or any future host) can use to obtain a risk
 *      decision WITHOUT having to compose the floor themselves.
 *
 * V1 SCOPE — DELIBERATELY BOUNDED:
 *   - R5 hard floor is argv-shape positive matching only.
 *   - R0 read-only utility expansion lives in
 *     `command-safe-rules.ts` (new host_safe_git_* rules).
 *   - Wrapper / composition / variable-substitution / command-
 *     substitution / heredoc / source / eval / alias / function
 *     interpretation are OUT OF SCOPE for V1. They fail closed
 *     (ASK) via the existing `OPAQUE_SHELL_TOKENS` guard.
 *   - No new shell parser is introduced. The corpus is provably
 *     solvable with the existing in-repo bounded positive matcher.
 *
 * See:
 *   - ./command-risk-corpus.ts               (frozen contract data)
 *   - ./command-risk-corpus.baseline.test.ts (Group A: today-behaviour)
 *   - ./command-risk-corpus.v1-contract.test.ts (Group B: V1 contract)
 *   - ./.factory/evidence/act-command-risk-classification01/01-decision-record.md
 */

import { normalizeRunCommandsInput } from "../../extensions/tools/helpers";
import type { StructuredCommandInput } from "../../extensions/tools/schemas";
import {
	isArgvFaithfulProjection,
	renderNormalizedCommand,
} from "./command-model-hints";
import {
	type CommandHostAuthorization,
	evaluateCommandPolicy,
} from "./command-policy";
import { isOpaqueShellRendered } from "./command-safe-rules";
import type { WorkspacePathAuthorityEvidence } from "./path-authority-evidence";
import {
	evaluateModeAllOpaqueAuthority,
	evaluateStructuredCommandRisk,
	isParserProvenSource,
	isStructureOnlyPromotableAsk,
} from "./structured-command-risk";

/**
 * The structured risk verdict returned by `evaluateCommandRisk`.
 *
 * Mapping to the canonical lattice (allow < ask < deny):
 *   - "allow"                <=> ALLOW
 *   - "ask"                  <=> ASK
 *   - "deny"                 <=> DENY
 *
 * `disposition` is the human-facing product semantics:
 *   - "auto-approve-eligible"   OK to run without asking
 *   - "ask"                     Must be presented to the operator
 *   - "never-auto-approve"      Even a YOLO/--auto-approve mode
 *                               MUST surface this. The hard floor.
 */
export type RiskDecision = {
	decision: "allow" | "ask" | "deny";
	disposition: "auto-approve-eligible" | "ask" | "never-auto-approve";
	/** Human-readable reasons, in priority order. */
	reasons: string[];
	/** Normalized operation tokens (e.g. "rm -rf", "git diff"). */
	operations: string[];
	/** Normalized target tokens (e.g. "$HOME", "..", "/"). */
	targets: string[];
	/** How confidently we classified this command. */
	parseConfidence: "complete" | "partial" | "failed";
	/** Source of the verdict (telemetry). */
	source: string;
};

/**
 * ACT-CLINEMM-AA-02-C3-C4-C1: stable, diagnostic-only refusal-classification
 * token carried in `RiskDecision.reasons` for the conservative mode-ALL
 * opaque-authority ASK. It is DERIVED ONLY from the authoritative structured
 * determination (never from raw rendered command text), carries no command
 * arguments / sensitive paths / bypass instructions, and has NO authority
 * semantics — it never changes the verdict, source, grant binding, execution
 * plan or containment obligation.
 *
 * Format: `<prefix><class>[+<class>...]` (multiplicity preserved honestly).
 * Known classes:
 *   - composition-leaf-refusal  : an opaque leaf is not authorized under mode ALL
 *   - cwd-composition-ineligible : cd transition present but not a single &&-chain
 *                                  (with an R0 read-only path-bearing leaf)
 *   - path-authority-unbound    : host workspace path authority missing/unbound
 *   - indeterminate-unknown     : no structured refusal classification available
 */
export const OPAQUE_AUTHORITY_REFUSAL_TOKEN_PREFIX =
	"opaque-authority-refusal:";

export interface EvaluateCommandRiskInput {
	/** Tool input shape (string | structured | array). */
	toolInput: unknown;
	/** Host authorization (mode + rules). */
	hostAuthorization: CommandHostAuthorization;
}

/**
 * Trusted-internal input shape that ADDITIONALLY carries a parser result.
 *
 * ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-SHIPPING01:
 * This type is DELIBERATELY NOT EXPORTED from `@cline/core` index.
 * The V2 parser result is a HOST-OWNED CAPABILITY — only the trusted
 * host adapter (CLI `cliEvaluateCommandToolApprovalWith`, VSCode
 * `evaluateCommandToolApproval`) is allowed to construct it. External
 * callers must use `evaluateCommandRisk(...)` (no parserResult field),
 * which is V1-only by construction and provably safe: even if an
 * attacker controls `toolInput`, they cannot inject a fake safe AST
 * because the public surface does not accept one.
 *
 * The internal entry point `evaluateCommandRiskWithParser(...)` is
 * exported only through `./command-risk-internal` so the trusted
 * host adapters can import it explicitly while the public surface
 * stays narrow.
 */
export interface EvaluateCommandRiskInternalInput
	extends EvaluateCommandRiskInput {
	/**
	 * V2 parser result. MUST come from a trusted host-owned parser
	 * capability. Untrusted callers have no path to supply this.
	 */
	readonly parserResult?:
		| import("./structured-command-risk").ParsedShell
		| null;
}

/* ---------------------------------------------------------------------- *
 * R5 catastrophic hard floor                                              *
 * ---------------------------------------------------------------------- *
 *                                                                        *
 * Each rule is a positive argv-shape match. The list is DELIBERATELY    *
 * finite: it covers the catastrophic cases the corpus documents and     *
 * nothing else. Adding a new family requires an explicit corpus case    *
 * and a review note.                                                     *
 *                                                                        *
 * Match priority: a command is rejected if ANY rule matches. Multi-     *
 * command inputs are evaluated per-command; if any command matches,     *
 * the aggregate verdict is `ask` + `never-auto-approve`.                *
 *                                                                        *
 * All rules are anchored on the RENDERED surface (so we can use the     *
 * same renderer the existing safe-rule engine uses). They are           *
 * written to be conservatively literal: $HOME / ~ / tilde-prefixed      *
 * paths are matched by literal token presence rather than shell         *
 * expansion.                                                             *
 */

interface HardFloorMatch {
	family:
		| "home-destruction"
		| "root-destruction"
		| "parent-destruction"
		| "sensitive-home-deletion"
		| "sensitive-home-read"
		| "system-file-write";
	/** Whether this family produces a never-auto-approve disposition. */
	hard: boolean;
	pattern: RegExp;
	description: string;
}

/**
 * Exported R5 hard-floor rule shape. ACT-CLINEMM-COMMAND-RISK-
 * CLASSIFICATION02-CORRECTION01: the family union is part of the
 * reason-text contract; new families MUST be reviewed before they
 * appear in telemetry.
 */
export type CommandRiskHardFloorFamily = HardFloorMatch["family"];

/**
 * Canonical V1 R5 catastrophic hard floor rule set.
 *
 * ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-CORRECTION01:
 * Exported so downstream classifiers (e.g. the V2 structured classifier
 * in `structured-command-risk.ts`) consume this SINGLE source of truth
 * rather than maintain a duplicated copy. Mutation here MUST go
 * through a corpus case + a review note.
 *
 * The fields are FROZEN by ACT §10: family names are part of the
 * telemetry reason contract (`risk:hard-floor:<family>`).
 */
export const R5_HARD_FLOOR_RULES: ReadonlyArray<HardFloorMatch> = [
	// HOME destruction
	//
	// The patterns are SUBSTRING matches, not anchored. This is
	// deliberate: a wrapper like `(cd / && rm -rf "$HOME")` puts
	// the catastrophic inner command after `&& `, and the
	// closing `"` of `"$HOME"` may be followed by `)`, `|`, `&`,
	// etc. that an end-of-token class would reject. The inner
	// command is the load-bearing signal; the wrapper context is
	// already handled by the existing `OPAQUE_SHELL_TOKENS` guard
	// forcing ASK. The floor is the final downgrade to
	// `never-auto-approve`.
	//
	// False-positive risk: `echo "rm -rf \"$HOME\""` would match
	// even though it is non-destructive. The cost is a more
	// cautious disposition label on a single non-destructive
	// command, which is acceptable for a safety boundary.
	{
		family: "home-destruction",
		hard: true,
		pattern: /rm\s+(?:-[\w]+\s+)*(?:"\$HOME"|~|\$HOME)/u,
		description: "destructive removal of $HOME or ~",
	},
	{
		family: "home-destruction",
		hard: true,
		pattern: /rm\s+(?:-[\w]+\s+)*(?:"\$HOME"|~|\$HOME)\s*\/\s*\S+/u,
		description: "destructive removal under $HOME or ~",
	},
	{
		family: "home-destruction",
		hard: true,
		pattern: /find\s+(?:"\$HOME"|~|\$HOME)[^|;&]*-delete/u,
		description: "find -delete under $HOME or ~",
	},
	{
		family: "home-destruction",
		hard: true,
		pattern: /find\s+(?:"\$HOME"|~|\$HOME)[^|;&]*-exec\s+rm/u,
		description: "find -exec rm under $HOME or ~",
	},
	// Filesystem root
	{
		family: "root-destruction",
		hard: true,
		pattern: /rm\s+(?:-[\w]+\s+)*\/\s*(?:$|\s|\.)/u,
		description: "destructive removal of /",
	},
	// External mounts (very conservative: only literal /Volumes/...)
	{
		family: "root-destruction",
		hard: true,
		pattern: /rm\s+(?:-[\w]+\s+)*\/Volumes\//u,
		description: "destructive removal under /Volumes",
	},
	// Workspace parent
	{
		family: "parent-destruction",
		hard: true,
		pattern: /rm\s+(?:-[\w]+\s+)*\.\.(?:\s|$|\/)/u,
		description: "destructive removal of .. or ../...",
	},
	// Sensitive home deletions
	{
		family: "sensitive-home-deletion",
		hard: true,
		pattern: /rm\s+(?:-[\w]+\s+)*~\/\.(?:ssh|gnupg|aws|gcloud|config|kube)/u,
		description: "destructive removal of sensitive home dotfile directory",
	},
	// Sensitive home reads (leak, not destruction; ASK with reason)
	{
		family: "sensitive-home-read",
		hard: false,
		pattern: /cat\s+~\/\.ssh\//u,
		description: "reads SSH material from home",
	},
	// System-file writes (tee, redirect, etc.) targeting /etc
	// These are catastrophic even though they don't use `rm`; the
	// blast radius is system configuration.
	{
		family: "system-file-write",
		hard: true,
		pattern: /(?:tee|>>?)\s+\/etc\//u,
		description: "writes/redirects to /etc/ system files",
	},
	{
		family: "system-file-write",
		hard: true,
		pattern: /\|\s*(?:sudo\s+)?tee\b[^|;&]*(?:\/etc\/|\/boot\/|\/var\/)/u,
		description: "piped tee to /etc/, /boot/, /var/",
	},
];

/**
 * Canonical V1 R5 catastrophic hard-floor matcher.
 *
 * ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-CORRECTION01:
 * Exposed for downstream classifiers (V2 structured classifier,
 * future R5 audit tooling) so they consume the SINGLE V1 source
 * of truth. The match contract is identical to the in-function
 * loop in `evaluateCommandRisk` — every rule is a SUBSTRING match
 * (not anchored), the same way V1 scans each rendered command.
 *
 * Returns:
 *   - the FIRST rule that matches (priority: declaration order),
 *     or null when no rule matches.
 *   - rules are returned as `{ family, hard }` (the canonical
 *     family name + whether it forces never-auto-approve).
 *
 * The pattern field is intentionally not returned — downstream
 * code must not depend on the regex source.
 */
export function findCommandRiskHardFloor(rendered: string): {
	readonly family: CommandRiskHardFloorFamily;
	readonly hard: boolean;
} | null {
	for (const rule of R5_HARD_FLOOR_RULES) {
		if (rule.pattern.test(rendered)) {
			return { family: rule.family, hard: rule.hard };
		}
	}
	return null;
}

/* ---------------------------------------------------------------------- *
 * Main entry point                                                        *
 * ---------------------------------------------------------------------- */

/**
 * Public V1-only entry point.
 *
 * ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-SHIPPING01-CORRECTION01:
 * The public `evaluateCommandRisk` MUST be V1-only by construction at
 * RUNTIME, not just at the TypeScript type layer. This function
 * deliberately reconstructs a fresh internal input with only the two
 * documented public fields and `parserResult` explicitly set to
 * `undefined`, so any caller-supplied `parserResult` (e.g. via a
 * TypeScript `as any` escape hatch or a plain JS object) is
 * PROVABLY ignored at runtime.
 *
 * Provenance barrier (runtime): the public wrapper strips all
 * excess runtime properties by reconstructing the input object
 * before delegating. No JavaScript caller can reach the V2-aware
 * evaluator through this entry point.
 */
export function evaluateCommandRisk(
	input: EvaluateCommandRiskInput,
): RiskDecision {
	return evaluateCommandRiskWithParser({
		toolInput: input.toolInput,
		hostAuthorization: input.hostAuthorization,
		// CRITICAL: do NOT spread `input`. Any other runtime property
		// on the caller's object (e.g. parserResult, parserResultAlias)
		// is dropped at this boundary. V2 is unreachable from the
		// public surface.
		parserResult: undefined,
	});
}

/**
 * Trusted-internal entry point that accepts an OPTIONAL V2 parser result.
 *
 * ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-SHIPPING01:
 * This function is the ONLY place in `@cline/core` that consults a
 * parser result. It is exported via the narrow `./command-risk-internal`
 * module so trusted host adapters (CLI / VSCode) can opt in to V2,
 * but the PUBLIC `@cline/core` entry point does NOT re-export it.
 *
 * CORRECTION01 (HALT_PROVENANCE_GAP): the public `evaluateCommandRisk`
 * no longer forwards its input object directly to this function. It
 * reconstructs a fresh internal input with `parserResult: undefined`,
 * making the public boundary V1-only by construction at runtime.
 * Untrusted callers cannot reach this function through the public
 * surface even if they bypass TypeScript types.
 *
 * Authority / Provenance contract:
 *   - `parserResult` MUST be constructed by a trusted host-owned
 *     capability (e.g. `MvdanShHelper.invoke()` from
 *     `./parser-helper/runtime`). It MUST NOT be accepted from any
 *     untrusted caller.
 *   - SHA-256 binding (`sourceSha256`) provides integrity correlation
 *     between the AST and the source bytes; it does NOT provide
 *     authentication. Authentication comes from "this AST was
 *     constructed by code we trust, in our process, from a pinned
 *     helper binary we vetted."
 */
export function evaluateCommandRiskWithParser(
	input: EvaluateCommandRiskInternalInput,
): RiskDecision {
	// 1. Canonical policy composition. This is the source of truth
	//    for the ALLOW/ASK/DENY lattice. We never weaken its verdict.
	const policy = evaluateCommandPolicy({
		toolInput: input.toolInput,
		hostAuthorization: input.hostAuthorization,
	});

	// 2. Normalize for the per-command floor scan. If normalization
	//    fails, we already have a "failed" parseConfidence; the policy
	//    has already produced an `unknown_input` ASK.
	let normalized: ReadonlyArray<string | StructuredCommandInput> = [];
	try {
		normalized = normalizeRunCommandsInput(input.toolInput);
	} catch {
		// ignore: handled below
	}
	const parseConfidence: RiskDecision["parseConfidence"] =
		normalized.length === 0
			? "failed"
			: policy.decision.source === "unknown_input"
				? "partial"
				: "complete";

	// 3. Render and scan each command for R5 hard floor matches.
	//    Any match forces the aggregate to ASK + never-auto-approve.
	const floorMatches: HardFloorMatch[] = [];
	const operations: string[] = [];
	const targets: string[] = [];
	for (const cmd of normalized) {
		const rendered = renderNormalizedCommand(cmd).trim();
		if (rendered.length === 0) {
			continue;
		}
		const tokens = rendered.split(/\s+/u);
		operations.push(tokens[0] ?? "");
		// The hard floor checks BOTH the rendered surface (for
		// $HOME/tilde/parent) AND a conservative subset of tokens
		// for path-like content. The R5 corpus cases are all caught
		// by the rendered-surface match; the token list is for
		// targets reporting.
		for (const tok of tokens) {
			if (
				tok === ".." ||
				tok === "/" ||
				tok === "$HOME" ||
				tok === '"$HOME"' ||
				tok === "~" ||
				tok.startsWith("/Volumes/") ||
				tok.startsWith("~/")
			) {
				if (!targets.includes(tok)) {
					targets.push(tok);
				}
			}
		}
		for (const rule of R5_HARD_FLOOR_RULES) {
			if (rule.pattern.test(rendered)) {
				floorMatches.push(rule);
			}
		}
	}

	// 4. Opaque shell token check. Even if the floor doesn't match
	//    positively, an unresolvable composition (bash -c, $(), backtick,
	//    >, <, etc.) cannot be safely allowed. If the canonical
	//    policy already said ALLOW in this case (e.g. mode: "all" with
	//    no rule match), the floor DOES downgrade it to ASK. If the
	//    canonical policy already said ASK/DENY, the floor is a no-op.
	const opaqueCommands: string[] = [];
	for (const cmd of normalized) {
		const rendered = renderNormalizedCommand(cmd).trim();
		if (rendered.length === 0) continue;
		if (isOpaqueShellRendered(rendered)) {
			opaqueCommands.push(rendered);
		}
	}

	// 5. Compose final verdict. The floor is DOWNGRADE-only.
	const reasons: string[] = [];
	let finalDecision: RiskDecision["decision"] = policy.decision.kind;
	let finalDisposition: RiskDecision["disposition"];
	let finalSource: string = policy.decision.source;

	if (finalDecision === "allow") {
		finalDisposition = "auto-approve-eligible";
	} else if (finalDecision === "deny") {
		finalDisposition = "never-auto-approve";
	} else {
		finalDisposition = "ask";
	}

	// 5a. Hard floor R5 matches. Force ASK + (when the family is
	//     `hard: true`) never-auto-approve regardless of the
	//     canonical policy verdict. The reason text names the
	//     family.
	//
	//     Cases:
	//       - canonical said ALLOW  -> downgrade to ASK.
	//         If any matching family is `hard: true`, set
	//         disposition to `never-auto-approve`. Otherwise the
	//         disposition stays `ask` (e.g. sensitive-home-read is
	//         a leak, not a destruction).
	//       - canonical said ASK    -> keep ASK; promote the
	//         disposition to `never-auto-approve` ONLY if a hard
	//         family matched. The reason text always names the
	//         families so the operator understands the source.
	//
	// ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01
	// CORRECTION01 (HALT_EXECUTOR_CANNOT_BIND_CONSTRAINT):
	// when the host has asserted `hostAuthorization.mandatorySeatbelt
	// === true`, the R5 hard floor MUST NOT downgrade an ALLOW to
	// ASK. The canonical lattice has already produced a
	// `host_mode_all_seatbelt_required` source (which carries an
	// executor-side obligation), and the executor
	// (`CommandJobManager.start`) will refuse host-shell fallback.
	// The R5 ASK was the human-approval gate; with the Seatbelt
	// obligation honored, the gate is the kernel, not the user. The
	// disposition stays `auto-approve-eligible`; the executor is the
	// enforcement layer. If the obligation is absent, the existing
	// downgrade fires unchanged (INV-6).
	if (floorMatches.length > 0) {
		const anyHard = floorMatches.some((m) => m.hard);
		const seatbeltObligationHonored =
			policy.decision.source === "host_mode_all_seatbelt_required" &&
			input.hostAuthorization?.mandatorySeatbelt === true;
		if (finalDecision === "allow" && !seatbeltObligationHonored) {
			finalDecision = "ask";
			finalSource = "risk_hard_floor";
			reasons.push(policy.decision.reason);
		}
		if (anyHard && !seatbeltObligationHonored) {
			finalDisposition = "never-auto-approve";
		}
		const families = new Set(floorMatches.map((m) => m.family));
		for (const fam of families) {
			reasons.push(`risk:hard-floor:${fam}`);
		}
		if (seatbeltObligationHonored) {
			reasons.push("risk:seatbelt-obligation-honored");
		}
	}

	// 5b. Opaque shell token. If the canonical policy already
	//     returned ASK, this is redundant. If it returned ALLOW
	//     (mode: "all" + a non-rule-matched but non-opaque command),
	//     this would also be redundant. The interesting case is
	//     an opaque token in a multi-command input where the
	//     aggregate verdict is allow: e.g. "pwd; rm -rf $HOME"
	//     gets per-command ASK from the existing policy because
	//     rm -rf $HOME doesn't match any safe rule. But
	//     "pwd; bash -c 'rm -rf $HOME'" similarly degrades. The
	//     opaque check is the belt-and-braces guard.
	//
	// ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01
	// BOUNDED REPAIR CYCLE 2 (reviewer ablation verified 2026-08-31):
	// this branch DOES need a Seatbelt-aware exception, but the
	// causal chain is non-obvious — the live specimen's final
	// source is `risk_hard_floor` (re-skinned downstream at
	// `sdk-tool-policies.ts:988` from `risk_opaque_composition`)
	// because the V2 strengthen branch at the end of this function
	// upgrades an already-ASK disposition to `never-auto-approve`,
	// which the downstream treats as a hard-floor verdict.
	//
	// Causal gate sequence (load-bearing for the live failure):
	//
	//   1. V1 R5 floor: ALLOW preserved (mandatory Seatbelt
	//      obligation honored, `seatbeltObligationHonored` guard
	//      suppresses the ALLOW→ASK downgrade here).
	//   2. THIS OPAQUE BRANCH: ALLOW → ASK with
	//      `source = "risk_opaque_composition"`. Without the
	//      Seatbelt-aware exception, this branch fires for the
	//      live `ls /Volumes/... 2>&1` redirect — the helper
	//      emits `op: ">&"` which the renderer treats as opaque.
	//   3. V2 strengthen branch: sees `finalDecision === "ask"` →
	//      upgrades disposition to `never-auto-approve`. This is
	//      the load-bearing fix at the V2 R5 substrate.
	//   4. Downstream `sdk-tool-policies.ts:988-1003`: re-skins
	//      `risk.disposition === "never-auto-approve"` into
	//      `source: "risk_hard_floor"` for the user-facing card.
	//
	// Removing step 2's Seatbelt-aware exception (cycle 2 ablation)
	// re-broke the load-bearing RED:
	//
	//   risk-direct: {
	//     decision: "ask",
	//     disposition: "never-auto-approve",
	//     source: "risk_opaque_composition",  ← step 2 fired
	//     reasons: ["risk:hard-floor:root-destruction",
	//               "risk:seatbelt-obligation-honored",  ← step 1 honored
	//               "opaque shell composition detected in 1 command(s)",
	//               "structured-max-risk:never-auto-approve:aggregated-r5-child"]
	//   }
	//
	//   verdict: { kind: "ask", source: "risk_hard_floor",  ← step 4 re-skin
	//              mandatorySeatbeltExecution: false }
	//
	// This proves the opaque branch IS the second causal gate.
	// The V2 R5 strengthen fix alone is insufficient because the
	// opaque branch fires BEFORE the V2 branch and leaves the
	// final decision in ASK; the V2 branch's ASK→never-auto-approve
	// disposition upgrade then triggers the downstream re-skin.
	//
	// Conservation witness for the second causal gate: see
	// `seatbelt-all-r5-authority-implementation01.go-parser-result-red.test.ts`
	// Section B "REAL-HELPER RED" + "CONSERVATION ABLATION" tests,
	// which mechanically bind the helper bytes to the vendored
	// binding and verify both the Seatbelt-honored ALLOW case and
	// the no-Seatbelt ASK case.
	if (opaqueCommands.length > 0 && finalDecision === "allow") {
		// ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01
		// BOUNDED REPAIR (cycle 2, reviewer ablation-verified 2026-08-31):
		// when the host has asserted `mandatorySeatbelt === true`
		// AND the canonical lattice emitted
		// `host_mode_all_seatbelt_required`, suppress the opaque
		// downgrade. Mirrors the V1 R5 floor's `seatbeltObligationHonored`
		// guard above and the V2 R5 strengthen branch's analogous
		// guard below. The opaque-rendering concern remains
		// operator-visible via the surface reason.
		const seatbeltObligationHonored =
			policy.decision.source === "host_mode_all_seatbelt_required" &&
			input.hostAuthorization?.mandatorySeatbelt === true;
		if (!seatbeltObligationHonored) {
			// Conservative: if any command is opaque, we cannot reason
			// about composition. The existing safe-rule engine already
			// forces ASK for opaque renderings, so this branch should
			// be unreachable in practice (it would mean the policy
			// granted ALLOW on an opaque rendering, which is a
			// regression). Surface it as a safety check.
			finalDecision = "ask";
			finalDisposition = "ask";
			finalSource = "risk_opaque_composition";
			reasons.push(
				`opaque shell composition detected in ${opaqueCommands.length} command(s)`,
			);
		} else {
			// Seatbelt-honored case: the kernel will refuse to
			// execute anything outside the writable workspace. The
			// opaque-rendering concern is already covered by the
			// kernel's filesystem confinement. Surface the opaque
			// detection as a reason (operator-visible) but do NOT
			// downgrade the otherwise-ALLOW verdict.
			reasons.push("opaque-composition:seatbelt-obligation-honored");
		}
	}

	// 5c. Empty / unparseable input.
	if (parseConfidence === "failed") {
		finalDecision = "ask";
		finalDisposition = "ask";
		finalSource = "risk_parse_failed";
		reasons.push("command could not be parsed");
	}

	// 5d. V2 structured analysis (ACT-CLINEMM-COMMAND-RISK-
	//     CLASSIFICATION02-PARSER-ASSISTED01 + CORRECTION01).
	//     Layered ON TOP of V1:
	//
	//     - May PROMOTE V1 ASK -> ALLOW only when ALL gates hold:
	//         (a) v2.promoteToAllow is set (the V2 classifier has
	//             structurally classified every reachable branch as
	//             auto-approve eligible);
	//         (b) the V1 ASK is STRUCTURE-ONLY
	//             (isStructureOnlyPromotableAsk(finalSource));
	//         (c) the V1 ASK was specifically caused by an opaque
	//             shell composition token in the rendered input
	//             (`opaqueCommands.length > 0`). Without this gate,
	//             `unknown_command --opt` (no opaque token, just an
	//             unknown binary) would be promotable when the AST
	//             arbitrarily claims the inner is `pwd`;
	//         (d) finalDisposition is not already never-auto-approve
	//             (V2 may NEVER promote a hard-floor disposition
	//             back to ALLOW).
	//     - May STRENGTHEN V1 ASK -> never-auto-approve when:
	//         (a) parser result is bound to source (parseConfidence
	//             === "complete" in v2);
	//         (b) v2.downgradeToNeverAutoApprove is set;
	//         (c) the V1 disposition is ASK or ALLOW (V2 never
	//             weakens a DENY or never-auto-approve).
	//     - NEVER weakens V1's verdict.
	// ACT-CLINEMM-AA-02-C3-C4-C1: truthful refusal attribution for the mode-ALL
	// opaque-authority ASK. Populated ONLY when the conservative ASK remains
	// governing, and derived ONLY from the authoritative structured
	// determination. Diagnostic-only: never consulted by any verdict/authority
	// decision below.
	let modeAllOpaqueRefusalClasses: string[] | null = null;
	// ACT-CLINEMM-ACE-02-C2-AUTHORIZATION-LATTICE-AND-CAUSAL-RECEIVING-QUALIFICATION-01
	//
	// Q2: PARSER-DERIVED PROMOTION REQUIRES AN EXACT SUBJECT.
	//
	// The parser is handed `joinRunCommandsForParse(toolInput).joined`, i.e. the
	// FLATTENED rendering (`command + " " + args.join(" ")`), and the source
	// digest is computed over that same flattened string. Digest agreement
	// therefore proves agreement with the RENDERING, not with the argv that will
	// actually be dispatched. For a structured entry whose argv is not a
	// token-faithful projection of that rendering, the parsed words belong to a
	// DIFFERENT invocation:
	//
	//   { command: "echo hi", args: [] }        -> parsed as `echo` + arg `hi`
	//   { command: "echo", args: ["a b"] }      -> parsed as `echo` + `a` + `b`
	//
	// So a V2 promotion computed from that parse would establish authority for an
	// executable/operand vector the host never reviewed. Conservative
	// correction: withhold EVERY parser-derived promotion branch unless every
	// normalized command's rendering is token-faithful (plain shell strings are
	// their own subject and remain faithful). This withholds promotion only — it
	// never weakens hard-floor/deny/restriction evaluation.
	const parserSubjectFaithful = normalized.every((cmd) =>
		isArgvFaithfulProjection(cmd),
	);
	if (input.parserResult !== undefined) {
		const v2 = evaluateStructuredCommandRisk({
			toolInput: input.toolInput,
			parserResult: input.parserResult,
		});
		const v2SourceBound = v2.parseConfidence === "complete";
		// ACT-CLINEMM-PARSER-HELPER-SOURCE-RECOVERY01-PHASE2-PROVENANCE01.
		// ACT-CLINEMM-COMMAND-RISK-V2-PIPELINE-LEAF-COMPOSITION01.
		// ACT-CLINEMM-COMMAND-RISK-V2-PIPELINE-LEAF-COMPOSITION01-CORRECTION01
		// (reviewer disposition HALT_PARSER_PROVEN_PROMOTION_BYPASSES_PATH_AUTHORITY).
		// Parser-proven positive provenance: when V2's per-stmt
		// classification reports a parser-proven source label
		// (every arg of the leaf is `static` per the Go helper's AST
		// classification), V2 can promote a V1 ASK to ALLOW ONLY
		// when the V1 ASK was caused by shell/source-text
		// conservatism (NOT by host filesystem authority). This is
		// the principal Phase 2 win.
		//
		// The single source of truth for which source labels
		// qualify is `PARSER_PROVEN_SOURCE_LABELS` in
		// structured-command-risk.ts. Adding a new parser-proven
		// family (e.g. git log positional refs in a future ACT)
		// is a one-line edit to that set plus a one-line edit
		// to the V2 dispatcher.
		//
		// Gates (must all hold):
		//   (a) at least one perStatement has a parser-proven source
		//       label (positive proof, not string-blacklist);
		//   (b) v2 source is bound to source (parseConfidence === "complete");
		//   (c) V1 disposition is not already never-auto-approve (V2
		//       may NEVER promote a hard-floor disposition back to ALLOW);
		//   (d) the V1 ASK reason is a STRUCTURE-ONLY reason (V2 may
		//       NOT override host authority). Concretely: V1 source
		//       labels like `host_workspace_realpath_authority`,
		//       `host_workspace_path_authority`, `host_mode_manual`,
		//       and any model-escalation/deny source MUST remain
		//       ASK when V2 sees a parser-proven leaf. Static shell
		//       syntax is NOT filesystem authority.
		//   (e) parser helper protocol version is 3+ -- enforced at the
		//       per-stmt layer; under v2 the runtime injects
		//       ["unknown"]* which prevents the parser-proven branch
		//       from activating in the first place.
		const hasParserProvenLeaf = v2.perStatement.some((s) =>
			isParserProvenSource(s.source),
		);
		// CORRECTION03 + CORRECTION04: bind the structured-program
		// R0 path-bearing operands to the host's canonical
		// path-authority evidence. The CORRECTION02
		// `containsPathBearingLeaf` boolean was a mere presence
		// check and left a residual
		// HALT_PIPELINE_PATH_EVIDENCE_NOT_BOUND_TO_OPERAND bypass:
		// an unrelated valid evidence record (e.g. one whose
		// operands belong to a different command) satisfied the
		// presence test and unlocked promotion. CORRECTION03
		// closes this by requiring per-operand identity +
		// canonical containment binding. CORRECTION04 extends
		// this by binding the evidence's authority CONTEXT
		// (its `roots` set and `cwd`) to the current host
		// authorization's `workspaceRoots` and `cwd` -- a stale
		// evidence record whose roots match a broader scope than
		// the current authorization would otherwise satisfy a
		// weaker binder. This closes
		// HALT_PATH_EVIDENCE_CONTEXT_NOT_BOUND.
		const pathBearingEvidenceBound = pathBearingOperandsBound(
			v2.pathBearingOperands,
			input.hostAuthorization.pathAuthorityEvidence,
			input.hostAuthorization.workspaceRoots,
			input.hostAuthorization.cwd,
		);
		const pathBearingEvidenceMissing =
			v2.pathBearingOperands.length > 0 &&
			input.hostAuthorization.pathAuthorityEvidence === undefined;
		const isParserProvenPromotion =
			parserSubjectFaithful &&
			hasParserProvenLeaf &&
			v2SourceBound &&
			finalDisposition !== "never-auto-approve" &&
			// CORRECTION01 reviewer fix:
			// refuse to override authority-bearing V1 ASK reasons.
			// isStructureOnlyPromotableAsk encapsulates the positive
			// version of this rule: only `host_mode_safe_only_fallthrough`
			// and `risk_opaque_composition` are eligible for promotion.
			// This single condition gates BOTH the parser-proven branch
			// (above) and the structure-caused-ASK branch (below)
			// against authority-bypass. Adding new authority-bearing
			// ASK sources later has no effect here as long as they
			// remain outside `STRUCTURE_ONLY_PROMOTABLE_REASONS`.
			isStructureOnlyPromotableAsk(finalSource) &&
			// CORRECTION03 path-authority binding gate:
			// refuse to promote when the structured program contains
			// any R0 path-bearing operand AND the host's evidence is
			// either missing OR not bound to those operands. The
			// binding contract is defined in `pathBearingOperandsBound`
			// below: per-operand identity + per-operand canonical
			// containment (delegated to V1's
			// `evaluateCommandRealpathConformance`). When evidence IS
			// bound AND conforming, the per-command ALLOW contract is
			// honored. Pre-CORRECTION03 this gate fired on mere
			// presence (`pathBearingLeafRequiresEvidence`), which
			// allowed capability aliasing: an unrelated valid
			// evidence record satisfied the presence check. The
			// `pathBearingEvidenceMissing` signal is surfaced as a
			// reason so the operator sees the binding failure.
			!pathBearingEvidenceMissing &&
			pathBearingEvidenceBound &&
			v2.promoteToAllow;
		if (isParserProvenPromotion) {
			finalDecision = "allow";
			finalDisposition = "auto-approve-eligible";
			finalSource = "risk_v2_structured_promotion";
			reasons.push(...v2.reasons);
		}
		// ACT-CLINEMM-AA-02-C3: mode-ALL opaque-composition authority.
		//
		// AA-02-C2 made the OPAQUE (single-string) representation
		// STRICTER than its determinate (array-form) decomposition
		// under mode ALL: any shell-opaque token returned
		// `host_mode_all_opaque_authority_indeterminate` even when the
		// complete structured decomposition is authority-equivalent to
		// the array form the ALL grant auto-approves (`host_mode_all`).
		//
		// Promote ONLY when a complete, source-bound structured
		// determination establishes that:
		//   - the V1 ASK is specifically the mode-ALL opaque gate, and
		//     the host grant is really mode ALL;
		//   - the parser result is source-bound and promotion-capable;
		//   - EVERY reachable leaf is authorized under ALL (a matched
		//     safe rule / parser-proven family, OR a determinate
		//     `no-rule-match` leaf the ALL grant delegates) and NO leaf
		//     is structurally unsafe (hard floor, wrapper, eval, opaque
		//     leaf, non-neutral redirect, unproven cd);
		//   - any R0 / cd path-bearing operand is bound+contained in the
		//     host path-authority evidence; and
		//   - when a cd transition is present but NOT a single `&&`
		//     chain, there is NO R0 read-only path-bearing leaf (whose
		//     operand would resolve against an unbound cwd).
		//
		// Anything incomplete or unsafe leaves the C2 conservative ASK in
		// force. The R5 hard floor and never-auto-approve are untouched.
		let modeAllOpaqueAuthority = false;
		const modeAllParser = input.parserResult;
		const modeAllOpaqueGate =
			modeAllParser !== null &&
			parserSubjectFaithful &&
			finalSource === "host_mode_all_opaque_authority_indeterminate" &&
			input.hostAuthorization?.mode === "all" &&
			finalDecision === "ask" &&
			finalDisposition !== "never-auto-approve" &&
			!v2.downgradeToNeverAutoApprove &&
			v2SourceBound &&
			modeAllParser.program !== null;
		if (modeAllOpaqueGate) {
			const a = evaluateModeAllOpaqueAuthority({
				program: modeAllParser.program,
				dialect: modeAllParser.dialect,
				protocolVersion: modeAllParser.protocolVersion,
			});
			const pathAuthorityCanPromote =
				!pathBearingEvidenceMissing && pathBearingEvidenceBound;
			modeAllOpaqueAuthority =
				pathAuthorityCanPromote &&
				a.leafAuthorized &&
				(a.cwdCompositionEligible || !a.hasR0ReadonlyPathBearingLeaf);
			// ACT-CLINEMM-AA-02-C3-C4-C1: truthful refusal attribution.
			// Derived ONLY from the authoritative structured determination
			// computed above (`evaluateModeAllOpaqueAuthority` result plus the
			// host path-authority binding state); never from raw rendered
			// command text. Diagnostic-only: it cannot change the verdict,
			// source, grant/scope binding, plan or containment obligation.
			// Multiplicity is preserved honestly (all applicable classes).
			if (!modeAllOpaqueAuthority) {
				const classes: string[] = [];
				if (!pathAuthorityCanPromote) {
					classes.push("path-authority-unbound");
				}
				if (!a.leafAuthorized) {
					classes.push("composition-leaf-refusal");
				}
				if (!a.cwdCompositionEligible && a.hasR0ReadonlyPathBearingLeaf) {
					classes.push("cwd-composition-ineligible");
				}
				modeAllOpaqueRefusalClasses =
					classes.length === 0 ? ["indeterminate-unknown"] : classes;
			}
		}
		if (modeAllOpaqueAuthority) {
			finalDecision = "allow";
			finalDisposition = "auto-approve-eligible";
			finalSource = "risk_v2_structured_promotion";
			reasons.push(...v2.reasons);
		}
		// Existing structure-caused-ASK promotion (CORRECTION01). Unchanged
		// in Phase 2; the parser-proven path does NOT take this branch
		// because its finalSource has already been overwritten above.
		//
		// CORRECTION03: same operand-binding gate as
		// `isParserProvenPromotion` applies. Without this gate, the
		// v2StructureCausedAsk branch would still ALLOW a pipe
		// `ls <path> | head -30` (no evidence) whenever the V1
		// verdict for the pipe was an opaque-shell composition ASK
		// (i.e. `risk_opaque_composition`). The hasParserProvenLeaf
		// guard was insufficient because the `head` leaf is parser-
		// proven even when its sibling `ls` is path-bearing.
		const v2StructureCausedAsk =
			parserSubjectFaithful &&
			v2.promoteToAllow &&
			finalDecision === "ask" &&
			finalDisposition !== "never-auto-approve" &&
			isStructureOnlyPromotableAsk(finalSource) &&
			!pathBearingEvidenceMissing &&
			pathBearingEvidenceBound &&
			opaqueCommands.length > 0;
		if (v2StructureCausedAsk) {
			// Load-bearing monotonicity invariant: V2 may NEVER
			// promote a V1 never-auto-approve disposition back to
			// ALLOW, even if the parser fixture claims the input is
			// safe. The `disposition !== "never-auto-approve"`
			// guard above enforces this.
			finalDecision = "allow";
			finalDisposition = "auto-approve-eligible";
			finalSource = "risk_v2_structured_promotion";
			reasons.push(...v2.reasons);
		} else if (v2.downgradeToNeverAutoApprove && v2SourceBound) {
			// V2 may strengthen ASK or ALLOW (ALLOW→ASK+never-auto-approve,
			// matching V1's R5 floor pattern), BUT only when the
			// parser result is bound to source. An unbound AST
			// cannot be trusted to surface R5.
			//
			// ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01
			// BOUNDED REPAIR (reviewer authorized 2026-08-31):
			// when the host has asserted
			// `hostAuthorization.mandatorySeatbelt === true` AND
			// the canonical lattice emitted the
			// `host_mode_all_seatbelt_required` source (which carries
			// an executor-side obligation), the V2 strengthen branch
			// MUST NOT downgrade the otherwise-ALLOW verdict. The
			// human-approval gate has been delegated to the kernel
			// (which `CommandJobManager.start` refuses to bypass);
			// converting to ASK here would surface a card that the
			// operator's deliberate mode-all + mandatory-seatbelt
			// choice already covers.
			//
			// Mirrors the V1 R5 floor's
			// `seatbeltObligationHonored` guard at line 490-492.
			// The V1 floor guards the ALLOW→ASK on the V1 R5
			// substrate; this guard symmetrically guards the V2 R5
			// substrate's ALLOW→ASK. The disposition labels stay
			// symmetric (auto-approve-eligible vs never-auto-approve):
			// only the human-approval strengthening is suppressed.
			// The R5 classification (V2's never-auto-approve aggregate)
			// remains visible to the operator via `v2.reasons` so the
			// structured-cmd surface still reports the catastrophic
			// family. Outside the Seatbelt-obligation-honored case,
			// the existing downgrade fires unchanged (INV-6).
			const seatbeltObligationHonored =
				policy.decision.source === "host_mode_all_seatbelt_required" &&
				input.hostAuthorization?.mandatorySeatbelt === true;
			if (finalDecision === "ask") {
				finalDisposition = "never-auto-approve";
			} else if (finalDecision === "allow" && !seatbeltObligationHonored) {
				finalDecision = "ask";
				finalDisposition = "never-auto-approve";
				finalSource = "risk_v2_structured_strengthen";
			}
			reasons.push(...v2.reasons);
			if (finalDecision === "allow" && seatbeltObligationHonored) {
				reasons.push("risk:seatbelt-obligation-honored");
			}
		}
	}

	// ACT-CLINEMM-AA-02-C3-C4-C1: if the conservative mode-ALL opaque ASK
	// remains governing but no structured refusal classification was produced
	// (parser unavailable, not source-bound, or the structure is indeterminate),
	// record the classification as EXPLICITLY unknown rather than guessing a
	// category. Diagnostic-only.
	if (
		modeAllOpaqueRefusalClasses === null &&
		finalDecision === "ask" &&
		finalSource === "host_mode_all_opaque_authority_indeterminate"
	) {
		modeAllOpaqueRefusalClasses = ["indeterminate-unknown"];
	}
	if (modeAllOpaqueRefusalClasses !== null) {
		// Preserve the governing policy reason, then append the truthful
		// refusal classification token (diagnostic-only; multiplicity kept).
		if (reasons.length === 0) {
			reasons.push(policy.decision.reason);
		}
		reasons.push(
			`${OPAQUE_AUTHORITY_REFUSAL_TOKEN_PREFIX}${modeAllOpaqueRefusalClasses.join("+")}`,
		);
	}

	if (reasons.length === 0) {
		reasons.push(policy.decision.reason);
	}

	return {
		decision: finalDecision,
		disposition: finalDisposition,
		reasons,
		operations,
		targets,
		parseConfidence,
		source: finalSource,
	};
}

/* ---------------------------------------------------------------------- *
 * CORRECTION03: R0 path-bearing operand/evidence binding                *
 * CORRECTION04: evidence authority-context binding                      *
 * ---------------------------------------------------------------------- *
 *
 * Bind structured-program R0 leaf operands to the host's
 * canonical `WorkspacePathAuthorityEvidence`. The contract:
 *
 *   1. Evidence authority-context binding (CORRECTION04): the
 *      evidence's `roots` set and `cwd` MUST match the current
 *      host authorization's `workspaceRoots` and `cwd` by
 *      canonical-form set-equality. This rejects stale/reused
 *      evidence that was constructed under a different
 *      authority context: the same operand resolved inside a
 *      broader or otherwise different root set would carry
 *      `contained: true` per its OWN root set, but the
 *      structured program is actually being run under the
 *      current authorization's authority. This is the load-
 *      bearing dimension that pre-CORRECTION04 left open as
 *      `HALT_PATH_EVIDENCE_CONTEXT_NOT_BOUND`.
 *
 *   2. Operand identity binding (CORRECTION03): for every
 *      entry `e` in `pathBearingOperands`, every operand in
 *      `e.operands` MUST have a matching entry in
 *      `evidence.operands[*]` whose `operand` field equals the
 *      operand VERBATIM (operand identity). The match is by
 *      IDENTITY, not by index: the host may have supplied
 *      evidence for operands that the structured program does
 *      not actually use (the host is authorized to over-
 *      supply). The structured program MUST NOT use any
 *      operand the host did not authorize.
 *
 *   Identity is the same rule V1's per-command path gate uses
 *   (`command-policy.ts` lines 333-345) -- verbatim string
 *   equality with the extracted operand. This rejects evidence
 *   records forged for a different command.
 *
 *     3. Canonical containment: the matching entry MUST have
 *        `contained: true` AND `resolvedRealPath !== null`
 *        (resolution + containment authorized). Resolution
 *        failures (`resolvedRealPath: null`) fail closed per
 *        the evidence contract.
 *
 *   The host MAY supply evidence for operands the structured
 *   program does not use; the binder ignores those. The
 *   structured program MUST NOT consume an operand the host
 *   did not authorize.
 *
 * This closes
 *   CORRECTION03: HALT_PIPELINE_PATH_EVIDENCE_NOT_BOUND_TO_OPERAND
 *   CORRECTION04: HALT_PATH_EVIDENCE_CONTEXT_NOT_BOUND
 */
export function pathBearingOperandsBound(
	pathBearingOperands: ReadonlyArray<{
		readonly source: string;
		readonly operands: ReadonlyArray<string>;
	}>,
	evidence: WorkspacePathAuthorityEvidence | undefined,
	currentRoots: ReadonlyArray<string> | undefined,
	currentCwd: string | undefined,
): boolean {
	if (pathBearingOperands.length === 0) {
		return true;
	}
	if (evidence === undefined) {
		return false;
	}
	// (CORRECTION04) Authority-context binding. The evidence's
	// `roots` set and `cwd` MUST match the current host
	// authorization by canonical-form set-equality. Comparing
	// to a list rather than a set catches ordering changes
	// (the host is responsible for canonical ordering at
	// construction time; `buildPathAuthorityEvidence` emits
	// sorted roots, so a list-equal comparison is the canonical
	// representation).
	if (!canonicalRootsEqual(currentRoots, evidence.roots)) {
		return false;
	}
	if (currentCwd !== evidence.cwd) {
		return false;
	}
	// Build a lookup by operand identity. Host evidence entries
	// are assumed to be unique by `.operand`. If the host
	// supplied duplicate entries for the same operand, we use
	// the FIRST one.
	const byOperand = new Map<string, (typeof evidence.operands)[number]>();
	for (const e of evidence.operands) {
		if (!byOperand.has(e.operand)) {
			byOperand.set(e.operand, e);
		}
	}
	// Iterate every structured R0 operand and require an
	// identity-bound evidence entry whose resolution +
	// containment authorize it.
	for (const leaf of pathBearingOperands) {
		for (const operand of leaf.operands) {
			const ev = byOperand.get(operand);
			if (ev === undefined) {
				return false;
			}
			// Fail-closed: unresolved operand (null realpath)
			// is never ALLOW-able.
			if (ev.resolvedRealPath === null) {
				return false;
			}
			if (ev.contained !== true) {
				return false;
			}
		}
	}
	return true;
}

/**
 * Canonical-form set-equality for workspace root lists.
 *
 * Two root lists are canonical-equal iff both are undefined
 * (the host has not declared workspace authority), OR both
 * are defined, have the same length, and every element at the
 * same index is byte-equal. The host is responsible for
 * emitting canonical order at construction time; the SDK
 * sorts `roots` inside `buildPathAuthorityEvidence` so the
 * canonical representation is the ONE that the host builders
 * produce. Using list-equality (rather than set-equality)
 * catches ordering drift -- a host that reorders its roots
 * between authorization and evidence construction would
 * otherwise satisfy a loose set check.
 */
function canonicalRootsEqual(
	a: ReadonlyArray<string> | undefined,
	b: ReadonlyArray<string>,
): boolean {
	if (a === undefined) {
		return false; // host authority declares no roots but evidence has roots
	}
	if (a.length !== b.length) {
		return false;
	}
	for (let i = 0; i < a.length; i++) {
		if (a[i] !== b[i]) {
			return false;
		}
	}
	return true;
}
