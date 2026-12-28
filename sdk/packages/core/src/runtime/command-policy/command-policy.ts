/**
 * Command Approval Policy Composition
 *
 * ACT-CLINEMM-TOOL-COMMAND-APPROVAL-AUTHORITY01-CORRECTION02
 * ACT-CLINEMM-TOOL-COMMAND-APPROVAL-AUTHORITY01-CORRECTION04
 *
 * The canonical `evaluateCommandPolicy()` entry point. Hosts translate
 * their user-facing settings into `CommandHostAuthorization` (mode +
 * optional explicit allow/deny rules) and call this function. The result
 * carries:
 *
 *   - decision.kind     allow / ask / deny   (lattice verdict)
 *   - decision.source   provenance for telemetry
 *   - decision.reason   human-readable explanation
 *   - commands[i]       per-command EvaluatedCommand carrying the
 *                       matched-rule source and (for safe-only ALLOW)
 *                       the safe execution profile the executor MUST
 *                       apply at execution time.
 *
 * Composition rule (monotonic authority lattice):
 *   decision = host_base.max_restrictive(model_escalation)
 *
 * Execution constraints are independent:
 *   - per-command profiles travel with the EvaluatedCommand;
 *   - model escalation raises the lattice verdict but does NOT
 *     erase the per-command profile (a user-approved ASK still runs
 *     hardened).
 *
 * Steps:
 *   1. Normalize the input via the canonical SDK normalizer.
 *      Failure => ASK (source: unknown_input).
 *   2. Per-command host base resolution: each normalized command
 *      yields its own kind/source/profile (CORRECTION04).
 *   3. Aggregate the lattice verdict across all commands.
 *   4. Apply model hint escalation ONLY.
 *      - model_escalation=true  => at least ASK
 *      - model_escalation=false => no weakening
 *      - missing/malformed      => no weakening
 */

import { normalizeRunCommandsInput } from "../../extensions/tools/helpers";
import type { StructuredCommandInput } from "../../extensions/tools/schemas";
import {
	isArgvFaithfulProjection,
	parseCommandModelHints,
	renderNormalizedCommand,
} from "./command-model-hints";
import type {
	CommandDecision,
	CommandDecisionKind,
	CommandDecisionSource,
	CommandHostAuthorization,
	EvaluateCommandPolicyResult,
	EvaluatedCommand,
	NormalizationResult,
	NormalizedCommand,
} from "./command-policy-types";
import { findSafeRuleMatch, isOpaqueShellRendered } from "./command-safe-rules";
import {
	evaluateCommandRealpathConformance,
	extractR0PathOperands,
} from "./path-authority";
import type { WorkspacePathOperandEvidence } from "./path-authority-evidence";
import {
	getSafeExecutionProfileForSource,
	type SafeExecutionProfile,
} from "./safe-execution-profile";

export interface EvaluateCommandPolicyInput {
	toolInput: unknown;
	hostAuthorization: CommandHostAuthorization;
}

/**
 * Compose the final command decision.
 *
 * This function is the single authoritative entry point used by VS Code
 * and CLI. Any host that wishes to gate `run_commands` / `execute_command`
 * tools MUST route through here.
 */
export function evaluateCommandPolicy(
	input: EvaluateCommandPolicyInput,
): EvaluateCommandPolicyResult {
	// 1. Normalize input via the canonical SDK normalizer.
	const normalization = normalizeForPolicy(input.toolInput);
	if (!normalization.ok) {
		const decision: CommandDecision = {
			kind: "ask",
			reason: `unable to parse command: ${normalization.reason}`,
			source: "unknown_input",
		};
		return {
			decision,
			commands: [],
			modelHints: parseCommandModelHints(input.toolInput),
		};
	}

	// 2. Per-command host base resolution (CORRECTION04): each command
	//    is evaluated independently. Each entry carries its own
	//    matched-rule source AND its own safe execution profile.
	const perCommand = resolvePerCommand(
		normalization.commands,
		input.hostAuthorization,
	);

	// 3. Aggregate the lattice verdict across all commands.
	const aggregateKind = aggregateLattice(perCommand);

	// 4. Model hint aggregation.
	const modelHints = parseCommandModelHints(input.toolInput);

	// 5. Compose monotonically: model escalation raises the lattice
	//    verdict but does NOT erase per-command profiles. The profiles
	//    remain attached to the per-command entries so a user-approved
	//    ASK still runs hardened (defense in depth).
	let finalKind = aggregateKind;
	let finalReason = aggregateReason(perCommand);
	let finalSource = aggregateSource(
		perCommand,
		input.hostAuthorization,
		finalKind,
	);

	if (modelHints.effectiveEscalation && finalKind === "allow") {
		finalKind = "ask";
		finalReason = `${aggregateReason} (model requested approval)`;
		finalSource = "model_escalation";
	}

	// 6. Convenience pointer for single-command ALLOW verdicts: expose
	//    the matched safe rule source on the aggregate decision for
	//    back-compat callers. For multi-command inputs this is undefined
	//    and callers MUST consult `commands[i].matchedRuleSource`.
	const singleMatchedSource =
		perCommand.length === 1 ? perCommand[0]?.matchedRuleSource : undefined;

	// 7. Materialize per-command EvaluatedCommand[].
	const evaluatedCommands: EvaluatedCommand[] = perCommand.map((ev) => ({
		index: ev.index,
		normalized: ev.normalized,
		matchedRuleSource: ev.matchedRuleSource,
		safeExecutionProfile: ev.safeExecutionProfile,
	}));

	return {
		decision: {
			kind: finalKind,
			reason: finalReason,
			source: finalSource,
			matchedRuleSource: singleMatchedSource,
		},
		commands: evaluatedCommands,
		modelHints,
	};
}

/**
 * Normalize raw tool input through the canonical SDK normalizer and
 * collapse its return shape into a `NormalizationResult` (the policy only
 * cares about "did we get commands?").
 */
function normalizeForPolicy(input: unknown): NormalizationResult {
	if (input == null) {
		return { ok: false, reason: "input is null/undefined" };
	}

	let normalized: ReadonlyArray<string | StructuredCommandInput>;
	try {
		normalized = normalizeRunCommandsInput(input);
	} catch {
		return { ok: false, reason: "canonical normalizer rejected input" };
	}

	if (normalized.length === 0) {
		return { ok: false, reason: "empty command list" };
	}

	const out: NormalizedCommand[] = [];
	for (const element of normalized) {
		if (typeof element === "string") {
			if (element.length === 0) {
				return { ok: false, reason: "empty command element" };
			}
			out.push(element);
			continue;
		}
		if (
			element &&
			typeof element === "object" &&
			typeof (element as StructuredCommandInput).command === "string" &&
			(element as StructuredCommandInput).command.length > 0
		) {
			out.push(element as StructuredCommandInput);
			continue;
		}
		return { ok: false, reason: "unparseable command element" };
	}

	return { ok: true, commands: out };
}

/**
 * Per-command host evaluation record (internal to the policy module).
 * The EvaluatedCommand exposed to callers is the public projection of
 * this record.
 */
interface PerCommandEvaluation {
	index: number;
	normalized: NormalizedCommand;
	kind: CommandDecisionKind;
	source: CommandDecisionSource;
	matchedRuleSource?: string;
	reason: string;
	safeExecutionProfile?: SafeExecutionProfile;
}

/**
 * Resolve each normalized command independently against the host
 * authorization. This is the per-command host base evaluation (CORRECTION04);
 * aggregate decisions live in `evaluateCommandPolicy`.
 *
 * Per-command precedence (highest restrictiveness wins per command):
 *   1. explicit deny rules  -> DENY  (host_hard_deny)
 *   2. explicit allow rules  -> ALLOW (host_mode_safe_only_rule, plus
 *                                the safe execution profile from the
 *                                matched rule's source)
 *   3. "all" mode            -> ALLOW (host_mode_all, no overlay)
 *   4. "safe-only" mode      -> ALLOW if a rule matches else ASK
 *                                (safe_only_rule / safe_only_fallthrough)
 *   5. "manual" mode         -> ASK   (host_mode_manual)
 */
function resolvePerCommand(
	commands: ReadonlyArray<NormalizedCommand>,
	auth: CommandHostAuthorization,
): PerCommandEvaluation[] {
	// ACT-CLINEMM-SEATBELT-ALL-WORKSPACE-REALPATH-AUTHORITY-CORRECTION02:
	// Precompute per-command expected-operand-count offsets UPFRONT so
	// the per-command path-bearing gate can slice the flat evidence
	// operands array element-wise. The host evidence builder flattens
	// operands across commands (see
	// path-authority-evidence-builder.ts:380-439): for EACH command in
	// the input array it appends the command's path operands to the
	// shared `operandEvidence[]` list, regardless of whether the
	// command matches an R0 safe rule. Commands without an R0 safe
	// rule still contribute operands (the builder's per-source
	// dispatch falls through to the generic `extractPathOperands`
	// which returns all non-option tokens). Therefore the offset
	// advance must use the same per-source dispatch the gate uses,
	// not just R0-matched commands.
	let cumulativeOffset = 0;
	const offsets: number[] = [];
	for (const cmd of commands) {
		offsets.push(cumulativeOffset);
		const match = findSafeRuleMatch(cmd, auth.explicitAllowRules ?? []);
		const source = match?.source ?? "";
		cumulativeOffset += extractR0PathOperands(cmd, source).length;
	}
	return commands.map((normalized, index) => {
		const evaluated = evaluateOne(normalized, auth, offsets[index]!);
		return { index, normalized, ...evaluated };
	});
}

function evaluateOne(
	command: NormalizedCommand,
	auth: CommandHostAuthorization,
	// ACT-CLINEMM-SEATBELT-ALL-WORKSPACE-REALPATH-AUTHORITY-CORRECTION02:
	// The cumulative offset into the flat `auth.pathAuthorityEvidence.operands`
	// array where THIS command's operand evidence starts. For single-element
	// inputs this is always 0; for multi-element inputs it accumulates
	// preceding commands' expected operand counts. When `undefined`, no
	// offset is applied (legacy callers; equivalent to offset=0).
	evidenceOperandsOffset?: number,
): Omit<PerCommandEvaluation, "index" | "normalized"> {
	// 1. Explicit deny rules win absolutely.
	if (auth.explicitDenyRules && auth.explicitDenyRules.length > 0) {
		const rendered = renderNormalizedCommand(command);
		for (const rule of auth.explicitDenyRules) {
			if (rule.pattern.test(rendered)) {
				return {
					kind: "deny",
					source: "host_hard_deny",
					reason: `host deny rule matched: ${rule.source}`,
				};
			}
		}
	}

	const allowRules = auth.explicitAllowRules ?? [];

	// 2. Explicit allow rules (safe-only rule set).
	if (allowRules.length > 0) {
		const match = findSafeRuleMatch(command, allowRules);
		if (match) {
			// ACT-CLINEMM-COMMAND-RISK-R0-WORKSPACE-PATH-AUTHORITY01:
			// The R0 rule matched the command's argv shape (e.g.
			// "ls with reviewed options" / "find with stdout-only
			// actions"). Before we grant ALLOW, the workspace
			// path authority must confirm that every path operand
			// resolves inside an authorized workspace root.
			//
			// This is a STRICT SUBSET gate: it only removes
			// ALLOWs, never adds them. A command that was ASK
			// before this ACT remains ASK. A command that was
			// ALLOW with a path outside the workspace root
			// becomes ASK with the
			// `host_workspace_path_authority` source.
			//
			// The path authority is consulted only when the host
			// has supplied `workspaceRoots`. A host that does not
			// supply roots is treated as "no configuration", and
			// path-bearing commands fall through to ASK — this
			// closes the regression where a missing
			// `workspaceRoots` field was effectively equivalent
			// to "any path is allowed".
			//
			// ACT-CLINEMM-COMMAND-RISK-R0-WORKSPACE-PATH-AUTHORITY01-CORRECTION01
			// REALPATH_WORKSPACE_CONFINEMENT (CORRECTION02):
			//
			// Production ALLOW eligibility for an R0 path-bearing
			// rule REQUIRES host-supplied realpath evidence. There
			// is NO V1 lexical fallback in the production ALLOW
			// path: when `pathAuthorityEvidence` is missing /
			// failed / operand-mismatched, the command falls
			// through to ASK with `host_workspace_realpath_authority`.
			//
			// CORRECTION01 had a regression here: when evidence
			// construction failed (`buildPathAuthorityEvidence`
			// returned `ok:false`), the host code DID NOT pass
			// evidence to the policy, and the policy fell back to
			// the V1 lexical gate. V1 lexical ALLOWs the symlink
			// escape the reviewer identified. CORRECTION02 closes
			// this by requiring evidence as a precondition for
			// ALLOW, regardless of whether the V1 lexical check
			// would have passed.
			//
			// The V1 lexical primitives (`isLexicallyContained`,
			// `evaluateCommandPathConformance`) remain in the SDK
			// for unit-testing and diagnostics, but they are no
			// longer part of the canonical command policy's
			// production ALLOW path.
			//
			// Operand identity binding (CORRECTION02): the
			// evidence's `operands[i].operand` MUST equal the
			// extracted `expectedOperands[i]` verbatim. This
			// closes the "evidence-for-different-command" attack
			// where an attacker reuses a single-operand ALLOW
			// evidence record for a different single-operand
			// command.
			if (isR0ReadonlyRuleSource(match.source)) {
				const evidence = auth.pathAuthorityEvidence;
				// ACT-CLINEMM-COMMAND-RISK-R0-READER-PATH-AUTHORITY-INTEGRATION01:
				// dispatch per-safe-rule-source so commands like
				// `head -n 30 FILE` produce an `expectedOperands`
				// list of `[FILE]` (not `[30, FILE]`). The
				// generic `extractPathOperands` returns
				// `[30, FILE]` which would fail operand identity
				// binding on evidence `[FILE]` and force ASK.
				const expectedOperands = extractR0PathOperands(command, match.source);
				if (evidence === undefined) {
					return {
						kind: "ask",
						source: "host_workspace_realpath_authority",
						reason:
							"workspace realpath authority: host did not supply pathAuthorityEvidence; R0 path-bearing commands cannot be ALLOW'd without realpath evidence (CORRECTION02)",
					};
				}
				// ACT-CLINEMM-SEATBELT-ALL-WORKSPACE-REALPATH-AUTHORITY-CORRECTION02:
				// Slice the host's flat evidence.operands array by THIS
				// command's offset. The host builder flattens operands
				// across commands; without this slice the per-command
				// cardinality check sees operands from sibling commands
				// and fails closed (ASK with
				// host_workspace_realpath_authority) for benign inputs.
				const offset = evidenceOperandsOffset ?? 0;
				const perCommandOperands: ReadonlyArray<WorkspacePathOperandEvidence> =
					evidence.operands.slice(offset, offset + expectedOperands.length);
				// ACT-CLINEMM-COMMAND-RISK-R0-READER-PATH-AUTHORITY-INTEGRATION01:
				// V1 authority-context binding (the V2 binder
				// does the same check; V1 must not be a
				// weaker gate). The evidence's `roots` set
				// MUST equal the current authorization's
				// `workspaceRoots` by canonical-form set-
				// equality; otherwise an evidence record from
				// a broader scope would unlock ALLOW under a
				// narrower current authority (capability
				// reuse across root sets, the exact
				// CORRECTION04 attack on the pipe path).
				if (
					auth.workspaceRoots === undefined ||
					auth.workspaceRoots.length !== evidence.roots.length
				) {
					return {
						kind: "ask",
						source: "host_workspace_realpath_authority",
						reason:
							"workspace realpath authority: host authority workspaceRoots do not match evidence.roots; R0 path-bearing commands cannot be ALLOW'd with mismatched authority scope (CORRECTION04 invariant)",
					};
				}
				for (let i = 0; i < auth.workspaceRoots.length; i++) {
					if (auth.workspaceRoots[i] !== evidence.roots[i]) {
						return {
							kind: "ask",
							source: "host_workspace_realpath_authority",
							reason: `workspace realpath authority: host authority roots[${i}] ("${auth.workspaceRoots[i]}") does not match evidence.roots[${i}] ("${evidence.roots[i]}"); stale evidence scope rejected (CORRECTION04 invariant)`,
						};
					}
				}
				// cwd binding: the evidence's `cwd` must equal
				// the current authorization's `cwd` exactly
				// (host-side canonicalization in
				// `buildPathAuthorityEvidence` ensures both
				// are realpath strings).
				if (auth.cwd !== evidence.cwd) {
					return {
						kind: "ask",
						source: "host_workspace_realpath_authority",
						reason: `workspace realpath authority: host authority cwd ("${auth.cwd ?? "<undefined>"}") does not match evidence.cwd ("${evidence.cwd ?? "<null>"}"); stale cwd rejected (CORRECTION04 invariant)`,
					};
				}
				if (perCommandOperands.length !== expectedOperands.length) {
					return {
						kind: "ask",
						source: "host_workspace_realpath_authority",
						reason: `workspace realpath authority: host evidence operand count (${perCommandOperands.length}) does not match command operand count (${expectedOperands.length})`,
					};
				}
				// Operand identity binding: each evidence operand
				// must exactly equal the command's extracted
				// operand at the same index.
				for (let i = 0; i < expectedOperands.length; i++) {
					const expected = expectedOperands[i]!;
					const actual = perCommandOperands[i]?.operand;
					if (actual !== expected) {
						return {
							kind: "ask",
							source: "host_workspace_realpath_authority",
							reason: `workspace realpath authority: host evidence operand[${i}] ("${actual ?? "<missing>"}") does not match command operand ("${expected}")`,
						};
					}
				}
				// ACT-CLINEMM-SEATBELT-ALL-WORKSPACE-REALPATH-AUTHORITY-CORRECTION02:
				// Realpath conformance MUST be evaluated on the per-command
				// operand slice, not on the host's flat operands array.
				// Sibling-command operands would otherwise be tested for
				// containment in this command's workspace authority scope.
				const perCommandEvidence = {
					...evidence,
					operands: perCommandOperands,
				};
				const conformance =
					evaluateCommandRealpathConformance(perCommandEvidence);
				if (!conformance.conforming) {
					const nonconforming = conformance.operands.find(
						(o) => !o.result.conforming,
					);
					const reason = nonconforming
						? `workspace realpath authority: operand "${nonconforming.operand}" resolves to "${nonconforming.result.resolvedRealPath ?? "unresolved"}" outside configured workspace roots (${nonconforming.result.reason ?? "unknown"}, hostReason=${nonconforming.result.hostReason})`
						: `workspace realpath authority: at least one path operand is outside configured workspace roots`;
					return {
						kind: "ask",
						source: "host_workspace_realpath_authority",
						reason,
					};
				}
			}
			// ACT-CLINEMM-COMMAND-RISK-V2-MKTEMP-TEMP-AUTHORITY01-CORRECTION01:
			// Some safe rules are bound by HOST EVIDENCE rather than by
			// rendered shape alone. Currently:
			//   host_safe_mktemp_default_temp
			//     -- the bare `mktemp` / `mktemp -d` form has no
			//        caller-selected pathname in the command text,
			//        but the parent process environment (process.env.TMPDIR)
			//        can steer the destination under GNU mktemp. On
			//        darwin (BSD mktemp) the bare form is intrinsically
			//        anchored by _CS_DARWIN_USER_TEMP_DIR; the darwin
			//        host is the only platform for which this rule is
			//        approved in this ACT.
			//
			// Gate (all must hold for promotion):
			//   (a) auth.tempAuthorityEvidence is present;
			//   (b) auth.tempAuthorityEvidence.platform === "darwin";
			//   (c) auth.tempAuthorityEvidence.effectiveDefaultTempRoot
			//       is a non-empty string;
			//   (d) auth.tempAuthorityEvidence.canonicalDefaultTempRoot
			//       is a non-empty string.
			//
			// If any gate fails: ASK with
			// source="host_mktemp_temp_authority_unbound".
			//
			// The check is intentionally a STRICT SUBSET gate: it only
			// removes ALLOWs, never adds them. A command that was ASK
			// before this ACT remains ASK.
			if (isTempAuthorityHostEvidenceBoundRuleSource(match.source)) {
				// ACT-CLINEMM-COMMAND-RISK-V2-MKTEMP-TEMP-AUTHORITY01-CORRECTION03:
				// The CORRECTION03 contract is that the policy
				// can only prove execution-time identity for
				// SLASH-PREFIXED command names. Per GNU Bash
				// Reference Manual, Command Search and Execution:
				//
				//   "If the command name contains a slash, Bash
				//    uses it as a pathname and executes it
				//    directly, without performing function or
				//    builtin lookup."
				//
				// For command names WITHOUT a slash, bash's
				// lookup order is shell-function -> builtin ->
				// PATH. The parent shell can `export -f mktemp`
				// or set BASH_ENV to a file that defines
				// mktemp(); the policy cannot prove the executed
				// identity in that case. The CORRECTION02
				// evidence is only "PATH lookup result" -- it
				// does not bound the function/builtin channel.
				// So the gate first rejects BARE forms (mktemp,
				// mktemp -d) with ASK + new source label
				// host_mktemp_shell_resolution_unbound. The
				// slash-prefixed form (/usr/bin/mktemp,
				// /usr/bin/mktemp -d) then continues to the
				// CORRECTION02 host-evidence gate.
				const cmdStr = renderNormalizedCommand(command);
				if (!/^\s*\//u.test(cmdStr)) {
					return {
						kind: "ask",
						source: "host_mktemp_shell_resolution_unbound",
						reason: `shell resolution unbound: rendered command "${cmdStr}" has no slash in the command name; bash will perform shell-function -> builtin -> PATH lookup, and the policy cannot prove the executed identity. GNU Bash Reference Manual: "If the command name contains a slash, Bash uses it as a pathname and executes it directly, without performing function or builtin lookup." Re-issue as \`/usr/bin/mktemp\` (with the explicit path) to obtain AUTO on darwin hosts.`,
					};
				}
				// ACT-CLINEMM-COMMAND-RISK-V2-MKTEMP-TEMP-AUTHORITY01-CORRECTION02:
				// The CORRECTION02 contract requires BOTH
				//   (a) executable identity bound to /usr/bin/mktemp
				//       (PATH-resolved + realpath; only Apple-system
				//        identity reviewed in this ACT)
				//   (b) true Darwin per-user temp root from
				//       /usr/bin/getconf DARWIN_USER_TEMP_DIR
				//       (NOT from os.tmpdir(), which honors
				//        inherited TMPDIR/TMP/TEMP)
				//
				// The CORRECTION01 evidence accepted "darwin +
				// non-empty strings" as proof; that gate was
				// environment-steerable (P0-1) and blind to
				// executable identity (P0-2). CORRECTION02
				// tightens the gate to require each proven
				// property explicitly, with a distinct
				// source label so the operator can see which
				// gate failed.
				const evidence = auth.tempAuthorityEvidence;
				if (evidence === undefined || evidence.platform !== "darwin") {
					const missing =
						evidence === undefined
							? "host did not supply tempAuthorityEvidence"
							: `host tempAuthorityEvidence.platform = "${evidence.platform}" (only darwin is approved for host_safe_mktemp_default_temp in this ACT)`;
					return {
						kind: "ask",
						source: "host_mktemp_temp_authority_unbound",
						reason: `temp authority unbound: ${missing}; CORRECTION02 requires host evidence that the destination is intrinsically bounded by the Apple-authoritative per-user temp directory (not by inherited environment)`,
					};
				}
				if (
					typeof evidence.executablePath !== "string" ||
					evidence.executablePath.length === 0 ||
					typeof evidence.executableRealpath !== "string" ||
					evidence.executableRealpath.length === 0
				) {
					return {
						kind: "ask",
						source: "host_mktemp_executable_identity_unbound",
						reason: `executable identity unbound: host tempAuthorityEvidence.executablePath or executableRealpath is empty; CORRECTION02 requires the host to PATH-resolve and realpath the mktemp binary and bind it to /usr/bin/mktemp`,
					};
				}
				if (evidence.executableRealpath !== "/usr/bin/mktemp") {
					return {
						kind: "ask",
						source: "host_mktemp_executable_identity_unbound",
						reason: `executable identity unbound: host PATH-resolved mktemp realpath = "${evidence.executableRealpath}" (not /usr/bin/mktemp); the policy only approves Apple-system BSD mktemp in this ACT. Shadowing via homebrew/nix coreutils, PATH manipulation, or any other resolution that does not yield /usr/bin/mktemp fails closed to ASK.`,
					};
				}
				if (
					typeof evidence.darwinUserTempRoot !== "string" ||
					evidence.darwinUserTempRoot.length === 0 ||
					typeof evidence.canonicalDarwinUserTempRoot !== "string" ||
					evidence.canonicalDarwinUserTempRoot.length === 0
				) {
					return {
						kind: "ask",
						source: "host_mktemp_temp_authority_unbound",
						reason: `temp authority unbound: host tempAuthorityEvidence.darwinUserTempRoot or canonicalDarwinUserTempRoot is empty; CORRECTION02 requires the host to source the per-user temp directory from /usr/bin/getconf DARWIN_USER_TEMP_DIR (confstr) -- NOT from os.tmpdir(), which honors inherited TMPDIR/TMP/TEMP`,
					};
				}
			}
			const profile = getSafeExecutionProfileForSource(match.source);
			return {
				kind: "allow",
				source: "host_mode_safe_only_rule",
				reason: `host-proven safe (${match.source})`,
				matchedRuleSource: match.source,
				safeExecutionProfile: profile,
			};
		}
	}

	// 3. Mode-based resolution.
	switch (auth.mode) {
		case "all":
			// ACT-CLINEMM-ACE-02-C2-AUTHORIZATION-LATTICE-AND-CAUSAL-RECEIVING-QUALIFICATION-01
			//
			// Q1: THE NON-TOKEN-FAITHFUL TYPED SUBJECT CANNOT FALL THROUGH TO ALL.
			//
			// Step 2 withholds the positive safe-rule match when the rendered
			// display is not a token-faithful projection of the argv
			// (`findSafeRuleMatch`, C1). Withholding the match also SKIPS the
			// step-2 workspace realpath gate, which is the only place the host's
			// resource-operand authority is consulted. An argv whose operands
			// were therefore never established must not then be promoted by the
			// mode-ALL fallthrough: the equal-display shell rendering of the same
			// text IS refused by that gate, so promoting the lossy typed vector
			// here is a representation that increases permission (the same
			// defect class the AA-02-C2 opaque-shell gate closed).
			//
			// Conservative correction: an indeterminate argv projection under
			// mode ALL degrades to ASK (explicit operator approval), NEVER
			// ALLOW. This is a STRICT SUBSET gate — it removes ALLOWs only,
			// preserves hard-deny precedence (step 1) and rule-matched ALLOWs
			// (step 2), and leaves every token-faithful subject (and every shell
			// string, which is its own subject) unchanged.
			if (!isArgvFaithfulProjection(command)) {
				return {
					kind: "ask",
					source: "host_mode_all_argv_projection_indeterminate",
					reason:
						"mode-all indeterminate authority: the rendered display is not a token-faithful projection of the exact argv, so resource-operand authority cannot be established under mode ALL; explicit operator approval required (ACE-02-C2 Q1)",
				};
			}
			// ACT-CLINEMM-AA-02-C2-AUTHORITY-CONSERVATION-AND-POLICY-QUALIFICATION-01:
			// FROZEN POLICY (operator option C): mode ALL authorizes automatic
			// approval WITHIN established delegated authority. ALL is NOT an
			// unrestricted resource grant. Missing or indeterminate resource
			// authority CANNOT establish automatic permission.
			//
			// An OPAQUE shell composition (OPAQUE_SHELL_TOKENS: ';', '&&',
			// '||', '|', '$(', backtick, redirects, ...) makes the host
			// safe-rule engine unable to establish the governed resource
			// operands: `isOpaqueShellRendered` makes `findSafeRuleMatch`
			// return undefined, so the step-2 workspace realpath gate never
			// fires and the command falls through to THIS mode branch.
			// Treating that indeterminate representation as ALLOW is exactly
			// the representation-invariance defect: an opaque compound reached
			// `host_mode_all` while the equivalent array form was refused by
			// the realpath gate (a representation change that increased
			// permission).
			//
			// Conservative correction: an opaque rendering degrades to ASK
			// (explicit operator approval), NEVER ALLOW. This is a STRICT SUBSET
			// gate — it only removes ALLOWs, preserves hard-deny precedence
			// (step 1) and rule-matched ALLOWs (step 2), and does NOT treat
			// OS-level Seatbelt as proof of resource containment. Non-opaque
			// commands (the determinate delegation the user actually granted)
			// are unchanged.
			//
			// Accepted consequence: additional prompts for opaque requests
			// whose resource authority cannot be established.
			{
				const renderedForOpaqueAuthority =
					renderNormalizedCommand(command).trim();
				if (isOpaqueShellRendered(renderedForOpaqueAuthority)) {
					return {
						kind: "ask",
						source: "host_mode_all_opaque_authority_indeterminate",
						reason:
							"mode-all indeterminate authority: opaque shell composition cannot establish workspace resource authority under mode ALL; explicit operator approval required (AA-02-C2)",
					};
				}
			}
			// ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01:
			// Conditional authority class. When the host has asserted
			// `mandatorySeatbelt: true`, emit the new
			// `host_mode_all_seatbelt_required` source so the executor
			// (CommandJobManager.start) enforces the Seatbelt obligation.
			// The lattice (allow) is unchanged; only the source label
			// changes. INV-1, INV-2, INV-4, INV-5, INV-6.
			if (auth.mandatorySeatbelt === true) {
				return {
					kind: "allow",
					source: "host_mode_all_seatbelt_required",
					reason:
						"user enabled execute-all-commands mode with mandatory Seatbelt obligation",
				};
			}
			return {
				kind: "allow",
				source: "host_mode_all",
				reason: "user enabled execute-all-commands mode",
			};
		case "safe-only":
			return {
				kind: "ask",
				source: "host_mode_safe_only_fallthrough",
				reason: "safe-only mode did not match any host safe rule",
			};
		case "manual":
		default:
			return {
				kind: "ask",
				source: "host_mode_manual",
				reason: "manual mode requires approval",
			};
	}
}

function aggregateLattice(
	perCommand: PerCommandEvaluation[],
): CommandDecisionKind {
	let anyAsk = false;
	let anyDeny = false;
	let anyAllow = false;
	for (const ev of perCommand) {
		if (ev.kind === "deny") {
			anyDeny = true;
		} else if (ev.kind === "ask") {
			anyAsk = true;
		} else {
			anyAllow = true;
		}
	}
	if (anyDeny) {
		return "deny";
	}
	if (anyAsk) {
		return "ask";
	}
	return anyAllow ? "allow" : "ask";
}

function aggregateReason(perCommand: PerCommandEvaluation[]): string {
	if (perCommand.length === 1) {
		return perCommand[0]?.reason ?? "policy result";
	}
	const allowed: string[] = [];
	const asked: string[] = [];
	const denied: string[] = [];
	perCommand.forEach((ev, idx) => {
		const label = `[${idx}] ${ev.matchedRuleSource ?? ev.source}`;
		if (ev.kind === "allow") {
			allowed.push(label);
		} else if (ev.kind === "ask") {
			asked.push(label);
		} else {
			denied.push(label);
		}
	});
	const parts: string[] = [];
	if (allowed.length > 0) {
		parts.push(`auto-allow: ${allowed.join(", ")}`);
	}
	if (asked.length > 0) {
		parts.push(`needs-approval: ${asked.join(", ")}`);
	}
	if (denied.length > 0) {
		parts.push(`denied: ${denied.join(", ")}`);
	}
	return parts.join("; ");
}

function aggregateSource(
	perCommand: PerCommandEvaluation[],
	auth: CommandHostAuthorization,
	aggregateLatticeKind: CommandDecisionKind,
): CommandDecisionSource {
	if (perCommand.length === 1) {
		// ACT-CLINEMM-SEATBELT-ALL-R0-EXECUTION-OBLIGATION-REPAIR01:
		// The single-element short-circuit must mirror the multi-element
		// strict-suppressor at line 749-751. Under
		//   (auth.mandatorySeatbelt === true && auth.mode === "all")
		// the executor-side Seatbelt obligation is already in force;
		// the legacy R0 safe-rule source label is overridden in favor
		// of the conditional Seatbelt-ALL branch so the executor
		// obligation propagates for single-element inputs as well.
		// Inversion ONLY fires when the aggregate lattice verdict is
		// `allow` (when the per-command verdict is `ask`, the lattice
		// correctly stays `ask` and the source label preserves the
		// ASK-class provenance). This enforces the invariant:
		//   source === "host_mode_all_seatbelt_required"
		//     ⇒ kind === "allow"
		// (an ALLOW-class authority label must not be attached to an
		// ASK verdict).
		const singleSeatbeltObligationActive =
			auth.mandatorySeatbelt === true && auth.mode === "all";
		if (
			singleSeatbeltObligationActive &&
			aggregateLatticeKind === "allow" &&
			perCommand[0]!.source === "host_mode_safe_only_rule"
		) {
			return "host_mode_all_seatbelt_required";
		}
		return perCommand[0]!.source;
	}
	let anyDeny = false;
	let anyManual = false;
	let anySafeOnlyFallthrough = false;
	let anySafeOnlyRule = false;
	let anyAll = false;
	// ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01:
	// Conditional authority class. Multi-command aggregate preserves
	// the executor Seatbelt obligation if ANY command required it.
	let anyAllSeatbeltRequired = false;
	let anyWorkspacePathAuthority = false;
	let anyWorkspaceRealpathAuthority = false;
	// ACT-CLINEMM-AA-02-C3-C2-BATCH-AUTHORITY-AND-CONTAINMENT-CONTRACT-01:
	// Governed ASK-class member reasons that were previously NOT tracked
	// in the multi-command aggregate. Because they were untracked, a
	// batch containing such a member fell through the ALLOW-source
	// branches (`host_mode_safe_only_rule` / `host_mode_all_seatbelt_required`)
	// and attached an ALLOW-class source label to an ASK verdict, masking
	// the actual governing ASK reason (the incident's dominant
	// `ask / host_mode_all_seatbelt_required` composition). These are
	// tracked so the aggregate emits the truthful ASK-class source.
	//   - opaque authority indeterminate: the mode-ALL opaque-shell gate
	//     (§ AA-02-C2). It is the exact label the V2 opaque-authority
	//     promotion keys on; masking it defeated promotion for batches
	//     while the single-entry equivalent was promoted.
	//   - mktemp authority unbound: host-evidence-bound temp authority
	//     moved from an explicit source label, never promotable.
	let anyAllOpaqueAuthorityIndeterminate = false;
	let mktempUnboundSource: CommandDecisionSource | undefined;
	for (const ev of perCommand) {
		if (ev.kind === "deny") {
			anyDeny = true;
		} else if (ev.source === "host_mode_manual") {
			anyManual = true;
		} else if (ev.source === "host_mode_safe_only_fallthrough") {
			anySafeOnlyFallthrough = true;
		} else if (ev.source === "host_mode_safe_only_rule") {
			anySafeOnlyRule = true;
		} else if (ev.source === "host_mode_all") {
			anyAll = true;
		} else if (ev.source === "host_mode_all_seatbelt_required") {
			// ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01:
			// Track the conditional authority source separately so
			// the multi-command aggregate preserves the executor
			// obligation. ANY command carrying this source forces
			// the aggregate to carry the executor obligation too.
			anyAllSeatbeltRequired = true;
		} else if (ev.source === "host_workspace_path_authority") {
			anyWorkspacePathAuthority = true;
		} else if (ev.source === "host_workspace_realpath_authority") {
			anyWorkspaceRealpathAuthority = true;
		} else if (ev.source === "host_mode_all_opaque_authority_indeterminate") {
			anyAllOpaqueAuthorityIndeterminate = true;
		} else if (
			ev.source === "host_mktemp_temp_authority_unbound" ||
			ev.source === "host_mktemp_executable_identity_unbound" ||
			ev.source === "host_mktemp_shell_resolution_unbound"
		) {
			// Preserve the FIRST governed member's exact reason so the
			// operator sees which mktemp authority gate failed.
			if (mktempUnboundSource === undefined) {
				mktempUnboundSource = ev.source;
			}
		}
	}
	if (anyDeny) {
		return "host_hard_deny";
	}
	if (anyManual) {
		return "host_mode_manual";
	}
	if (mktempUnboundSource !== undefined) {
		return mktempUnboundSource;
	}
	// ACT-CLINEMM-COMMAND-RISK-R0-WORKSPACE-PATH-AUTHORITY01-CORRECTION01
	// REALPATH_WORKSPACE_CONFINEMENT:
	// Realpath authority is the most specific path authority
	// downgrade reason, so it takes precedence in the
	// multi-command aggregate (over the V1 lexical-only
	// `host_workspace_path_authority` source and over the generic
	// safe-only fallthrough).
	//
	// ACT-CLINEMM-SEATBELT-ALL-WORKSPACE-REALPATH-AUTHORITY-CORRECTION01
	// (CORRECTION01 + CORRECTION02):
	// STRICT SUPPRESSOR. Under `mode=all + mandatorySeatbelt=true` the
	// executor-side Seatbelt obligation is already in force; the legacy
	// R0 realpath source label is overridden in favor of the conditional
	// Seatbelt-ALL branch. Inversion ONLY fires when the aggregate
	// lattice verdict is `allow` (when ANY per-command verdict is
	// `ask`, the lattice correctly stays `ask` and the source label
	// preserves the ASK-class provenance). When the (a)+(b)
	// intersection holds AND the aggregate is ALLOW, the
	// realpath / safe-only source labels fall through to step 7
	// (`host_mode_all_seatbelt_required`). Outside that intersection
	// the existing behavior is byte-identical.
	const seatbeltObligationActive =
		auth.mandatorySeatbelt === true && auth.mode === "all";
	// CORRECTION02: the seatbelt-OVERRIDE predicate gates the source
	// election ONLY when the aggregate lattice is ALLOW. When the
	// aggregate is ASK (because at least one per-command verdict
	// failed realpath / safe-rule / etc.), the source label stays
	// the original ASK-class label so consumers see a coherent
	// (kind=ask, source=realpath_authority) pair. This enforces the
	// invariant: `source === "host_mode_all_seatbelt_required"` IMPLIES
	// `kind === "allow"` (an ALLOW-class authority label must not be
	// attached to an ASK verdict).
	if (anyWorkspaceRealpathAuthority) {
		if (seatbeltObligationActive && aggregateLatticeKind === "allow") {
			// Skip the realpath downgrade; the executor-side Seatbelt
			// obligation is the gate. Fall through to step 7
			// (`host_mode_all_seatbelt_required`).
		} else {
			return "host_workspace_realpath_authority";
		}
	}
	// ACT-CLINEMM-COMMAND-RISK-R0-WORKSPACE-PATH-AUTHORITY01:
	// A workspace path authority downgrade is a more specific
	// reason for ASK than the generic safe-only fallthrough, so
	// it takes precedence in the multi-command aggregate.
	if (anyWorkspacePathAuthority) {
		return "host_workspace_path_authority";
	}
	if (anySafeOnlyFallthrough) {
		return "host_mode_safe_only_fallthrough";
	}
	// ACT-CLINEMM-AA-02-C3-C2-BATCH-AUTHORITY-AND-CONTAINMENT-CONTRACT-01:
	// A batch member refused by the mode-ALL opaque-shell gate is a
	// genuinely governed ASK, and it is the label the V2 opaque-authority
	// promotion keys on (`command-risk.ts` requires
	// `finalSource === "host_mode_all_opaque_authority_indeterminate"`).
	// Emit it BEFORE the ALLOW-source branches (`safe_only_rule`,
	// `host_mode_all_seatbelt_required`, `host_mode_all`) so:
	//   (a) an ALLOW-class label is never attached to an ASK verdict
	//       (the incident's `ask / host_mode_all_seatbelt_required`
	//       and `ask / host_mode_safe_only_rule` masks);
	//   (b) a batch whose every governed member is authorized by a
	//       complete, source-bound structured determination can reach
	//       the same promotion a single-entry equivalent already gets.
	// This only changes attribution, never the lattice verdict: the
	// aggregate is already `ask` here (anyAllOpaqueAuthorityIndeterminate
	// implies an ASK member). No authority is added.
	if (anyAllOpaqueAuthorityIndeterminate) {
		return "host_mode_all_opaque_authority_indeterminate";
	}
	if (anySafeOnlyRule) {
		// ACT-CLINEMM-SEATBELT-ALL-WORKSPACE-REALPATH-AUTHORITY-CORRECTION01
		// (CORRECTION01 + CORRECTION02): same strict-suppressor logic.
		// When the (a)+(b) intersection holds AND the aggregate lattice
		// is ALLOW, the executor-side Seatbelt obligation wins over the
		// safe-only source label so the executor obligation propagates
		// for ANY aggregate that contains at least one safe-rule ALLOW
		// under ALL+mandatorySeatbelt. Outside that intersection the
		// existing behavior is byte-identical.
		if (!(seatbeltObligationActive && aggregateLatticeKind === "allow")) {
			return "host_mode_safe_only_rule";
		}
	}
	// ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01:
	// The conditional authority class wins over plain host_mode_all
	// in the aggregate. If ANY command in the multi-command input
	// requires Seatbelt, the whole aggregate requires Seatbelt.
	if (
		anyAllSeatbeltRequired ||
		(auth.mandatorySeatbelt === true && auth.mode === "all")
	) {
		return "host_mode_all_seatbelt_required";
	}
	if (anyAll || auth.mode === "all") {
		return "host_mode_all";
	}
	return "host_mode_manual";
}

/**
 * ACT-CLINEMM-COMMAND-RISK-R0-WORKSPACE-PATH-AUTHORITY01
 * ACT-CLINEMM-COMMAND-RISK-R0-READER-PATH-AUTHORITY-INTEGRATION01
 *
 * Set of safe-rule sources that are R0 read-only and therefore
 * subject to the workspace path authority gate. The R0 family
 * today is:
 *   - `host_safe_ls`            (parent ACT)
 *   - `host_safe_find`          (parent ACT)
 *   - `host_safe_find_parser_proven_static_patterns`
 *                              (ACT-CLINEMM-COMMAND-RISK-V2-QUOTED-PATTERN-PROVENANCE01;
 *                               parser-proven V2 branch for `find`
 *                               with quoted-static pattern operands.
 *                               Same authority operands as
 *                               `host_safe_find` -- the search
 *                               roots only -- and dispatched to the
 *                               same find-specific extractor case
 *                               in both `extractR0PathOperands` and
 *                               `extractPathOperandsFromStructured`)
 *   - `host_safe_cat`           (READER ACT)
 *   - `host_safe_head_path`     (READER ACT; stdin-only head
 *                                is a separate V2 path)
 *   - `host_safe_tail_path`     (READER ACT; stdin-only tail
 *                                is a separate V2 path)
 *
 * pwd/git_* are NOT included because they either take no path
 * operands (pwd, git status, git log, git diff, git rev-parse)
 * or operate on an in-tree repository rooted at the host cwd by
 * design (git show/rev-list/branch).
 *
 * Adding a new R0 family that takes path operands MUST also
 * add its source here so the path gate fires for it.
 */
const R0_READONLY_PATH_BEARING_SOURCES: ReadonlySet<string> = new Set([
	"host_safe_ls",
	"host_safe_find",
	"host_safe_find_parser_proven_static_patterns",
	"host_safe_cat",
	"host_safe_head_path",
	"host_safe_tail_path",
]);

function isR0ReadonlyRuleSource(source: string): boolean {
	return R0_READONLY_PATH_BEARING_SOURCES.has(source);
}

// ACT-CLINEMM-COMMAND-RISK-V2-MKTEMP-TEMP-AUTHORITY01-CORRECTION01:
// Safe rules whose promotion to ALLOW is bound by HOST EVIDENCE
// rather than by rendered shape alone. The lexical regex still
// gates the rendered shape; this set routes the matched rule
// through the temp-authority host-evidence check below.
//
// Adding a new rule here means: the lexical regex match is NOT
// sufficient -- the host must supply the corresponding evidence
// (currently: tempAuthorityEvidence). Without evidence, the rule
// falls through to ASK with the corresponding source label.
const TEMP_AUTHORITY_HOST_EVIDENCE_BOUND_SOURCES: ReadonlySet<string> = new Set(
	["host_safe_mktemp_default_temp"],
);

function isTempAuthorityHostEvidenceBoundRuleSource(source: string): boolean {
	return TEMP_AUTHORITY_HOST_EVIDENCE_BOUND_SOURCES.has(source);
}

/**
 * CORRECTION02: export the predicate so the V2 structured
 * classifier (`structured-command-risk.ts`) can also recognize
 * path-bearing leaves in pipe/and/or composition. Before this
 * export, only V1's per-command resolution could consult the
 * R0 set; the V2 aggregator returned `aggregated-pipe` /
 * `aggregated-and` / `aggregated-or`, hiding the constituent
 * leaves. A pipe `ls <path> | head -30` was therefore ALLOW-able
 * via parser-proven promotion of the `head` leaf even when no
 * path-authority evidence existed for the `ls` operand, because
 * V1 sees the pipe as one opaque shape and emits
 * `host_mode_safe_only_fallthrough` (which IS in the promotable
 * set), and V2 sees a parser-proven `head` leaf.
 *
 * This is the surgical seam that closes the new positive-V2-
 * capability bypass without changing V1's pipe handling.
 */
export function isR0PathBearingRuleSource(source: string): boolean {
	return R0_READONLY_PATH_BEARING_SOURCES.has(source);
}

export function isTempAuthorityHostEvidenceBound(source: string): boolean {
	return TEMP_AUTHORITY_HOST_EVIDENCE_BOUND_SOURCES.has(source);
}

export { buildCommandExecutionPlan } from "./command-execution-plan";
export {
	type CommandModelHint,
	type CommandModelHints,
	parseCommandModelHints,
	renderNormalizedCommand,
} from "./command-model-hints";
export {
	type CommandDecision,
	type CommandDecisionKind,
	type CommandDecisionSource,
	type CommandHostAllowRule,
	type CommandHostAuthorization,
	type CommandHostMode,
	commandHostAuthorization,
	type EvaluateCommandPolicyResult,
	type EvaluatedCommand,
	isMoreRestrictive,
	maxRestrictive,
	type NormalizationResult,
	type NormalizedCommand,
	type NormalizedCommands,
	type NormalizedFailure,
} from "./command-policy-types";
export {
	DEFAULT_COMMAND_HOST_ALLOW_RULES,
	findSafeRuleMatch,
	isOpaqueShellRendered,
	OPAQUE_SHELL_TOKENS,
} from "./command-safe-rules";
