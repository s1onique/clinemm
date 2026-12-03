/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — measured implementation capabilities.
 *
 * Every entry below was OBSERVED in this environment by direct probe, not
 * inferred from documentation. The probe that produced each fact is named so
 * the claim is reproducible.
 */

export type CapabilitySupport = "SUPPORTED" | "PARTIAL" | "UNSUPPORTED" | "UNAVAILABLE"

export interface CapabilityFact {
	readonly capability: string
	readonly support: CapabilitySupport
	readonly evidence: string
	readonly consequence: string
}

export const CEL_CAPABILITIES: readonly CapabilityFact[] = [
	{
		capability: "static type checking of a policy",
		support: "UNSUPPORTED",
		evidence: "cel-js 0.8.2 exports only evaluate/parse (node_modules/cel-js/dist/index.d.ts); no checker is exposed.",
		consequence: "An invalid policy type is not detected before activation; only runtime evaluation can fail.",
	},
	{
		capability: "evaluation cost limit / cost tracking",
		support: "UNSUPPORTED",
		evidence: "cel-js exposes no cost API; cel-go (reference implementation) does (cel.CostLimit / OptTrackCost).",
		consequence: "Resource bound must be enforced externally by the host, not by the evaluator.",
	},
	{
		capability: "map literal with a null value",
		support: "UNSUPPORTED",
		evidence: "evaluate('{\"status\":\"ABSTAIN\",\"id\":null}') -> CelEvaluationError: invalid_argument: null.",
		consequence: "An abstaining decision must omit the field; the host normalises absence to null.",
	},
	{
		capability: "string methods (startsWith, matches)",
		support: "UNSUPPORTED",
		evidence: "parse('\"abc\".startsWith(\"a\")') -> parse error; no string method namespace exists.",
		consequence: "Text predicates must be expressed with comparison operators only.",
	},
	{
		capability: "macros dyn(), int(), string()",
		support: "UNSUPPORTED",
		evidence: "evaluate('dyn(x)') -> Error: Macros dyn not recognized (same for int/string).",
		consequence: "No dynamic-typing escape hatch is available through this implementation.",
	},
	{
		capability: "list sort",
		support: "UNSUPPORTED",
		evidence: "evaluate('h.recs.map(r, r.id).sort()') -> CelEvaluationError: Unknown method: sort.",
		consequence: "Deterministic ordering must be achieved by host-side ordering rules, not by the policy.",
	},
	{
		capability: "list filter/map/exists/all and index access",
		support: "SUPPORTED",
		evidence: "evaluate('h.recs.filter(r, r.ok).map(r, r.id)') -> [\"a\"]; h.recs[0].id -> \"a\".",
		consequence: "Workload B and C are expressible.",
	},
	{
		capability: "missing field access",
		support: "PARTIAL",
		evidence: "evaluate('h.recs[0].nope') -> Error: Identifier \"nope\" not found in context.",
		consequence: "Unknown-field rejection happens at evaluation time, not compile time.",
	},
]

export const CUE_CAPABILITIES: readonly CapabilityFact[] = [
	{
		capability: "if-expression / ternary",
		support: "UNSUPPORTED",
		evidence: "`y: if x > 0 then \"pos\" else \"neg\"` -> missing ',' in struct literal.",
		consequence: "Conditional logic must be expressed through unification, disjunctions or comprehensions.",
	},
	{
		capability: "conditional fields inside a struct",
		support: "SUPPORTED",
		evidence: "`if len(eligible) > 0 { status: \"RECOMMEND\" }` unifies and exports correctly.",
		consequence: "A branch can be selected by making exactly one condition true.",
	},
	{
		capability: "comprehension with filter and index",
		support: "SUPPORTED",
		evidence: "`[for r in records if r.ok {r.id}]` -> [\"a\"]; `xs[0]` -> first element.",
		consequence: "Workload B and C are expressible.",
	},
	{
		capability: "sort / min / max builtins",
		support: "UNSUPPORTED",
		evidence: "`sorted: sort(xs)` / `maxv: max(xs)` -> reference \"sort\" not found.",
		consequence: "Ordering must be achieved by input-order preservation, not by the policy.",
	},
	{
		capability: "string methods",
		support: "UNSUPPORTED",
		evidence: "Only the separate `strings` package provides helpers (strings.Join); no methods on strings.",
		consequence: "The `strings` package must be imported explicitly (packaging dependency).",
	},
	{
		capability: "list.Concat argument shape",
		support: "PARTIAL",
		evidence: "list.Concat(a, b) -> too many arguments (have 2, want 1); list.Concat([a, b]) works.",
		consequence: "The variadic form takes a single list-of-lists argument.",
	},
	{
		capability: "policy is a value unified with data (not a function)",
		support: "SUPPORTED",
		evidence: "`cue export ./` over a package containing policy.cue + input.cue produces the unified result.",
		consequence: "A CUE policy only type-checks against a concrete input; compile must unify with a sample input.",
	},
	{
		capability: "under-determined policy fails loudly",
		support: "SUPPORTED",
		evidence: "`cue export` exits non-zero with 'incomplete value' when a required field stays open.",
		consequence: "A non-concrete policy cannot silently produce a decision.",
	},
]

export const DHALL_CAPABILITIES: readonly CapabilityFact[] = [
	{
		capability: "equality on non-Bool values",
		support: "UNSUPPORTED",
		evidence: "`1 == 1` -> Error: == only works on Bools; the Prelude tree at the pinned commit contains no equal function.",
		consequence: "The shared contract must avoid numeric and text comparison; identity checks are not available.",
	},
	{
		capability: "ordering operators (<, <=, >, >=)",
		support: "UNSUPPORTED",
		evidence: "`x >= 9` -> Invalid input (parse error); no ordering function exists in the Prelude.",
		consequence: "Threshold-style policies cannot be expressed in Dhall without a host-provided helper.",
	},
	{
		capability: "logical operators on Bool (&&, ||, if/else)",
		support: "SUPPORTED",
		evidence: "`a && b` type-checks to Bool; `if x then \"Y\" else \"N\"` type-checks.",
		consequence: "Workload A is expressible.",
	},
	{
		capability: "List/fold, List/head, List/length, List/reverse in core",
		support: "SUPPORTED",
		evidence: "Type checks of `List/fold`, `List/head`, `List/length`, `List/reverse` all succeed with no Prelude.",
		consequence: "Collection workloads are expressible in core Dhall.",
	},
	{
		capability: "List/map and List/filter in core",
		support: "UNSUPPORTED",
		evidence: "`List/map` and `List/filter` are Unbound variables in core; they exist only in the Prelude.",
		consequence: "The Prelude must be available to the policy; see the vendoring note below.",
	},
	{
		capability: "Prelude availability without network access",
		support: "PARTIAL",
		evidence: "Remote imports fail in this environment (TLS 'certificate has unknown CA'); the vendored Prelude subset contains 0 remote imports and resolves by relative path.",
		consequence: "A production host must vendor the Prelude (hash-pinned) rather than import it remotely.",
	},
	{
		capability: "List/fold evaluation order",
		support: "SUPPORTED",
		evidence: "fold over [\"k1\",\"k3\"] with a prepending accumulator yields \"k1,k3\" (input order preserved).",
		consequence: "Stable ordering is achievable, but the accumulator must be prepended.",
	},
	{
		capability: "JSON import and JSON output",
		support: "UNSUPPORTED",
		evidence: "`let x = ./d.json` -> Invalid input; the CLI has no JSON importer and no JSON emitter (only `dhall text`).",
		consequence: "Inputs must be materialised as Dhall literals and results rendered as Text.",
	},
]

export const ALL_CAPABILITIES: Record<string, readonly CapabilityFact[]> = {
	CEL: CEL_CAPABILITIES,
	CUE: CUE_CAPABILITIES,
	Dhall: DHALL_CAPABILITIES,
}
