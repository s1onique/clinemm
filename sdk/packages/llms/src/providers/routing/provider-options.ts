import type {
	GatewayProviderContext,
	GatewayStreamRequest,
} from "@cline/shared";
import { buildAnthropicProviderOptions } from "./anthropic-compatible";
import { buildCompatibleProviderOptions } from "./generic-compatible";
import { withoutPortableReasoning } from "./portable-reasoning";
import {
	buildProviderOptionRulePatches,
	matchProviderOptionRules,
	PROVIDER_OPTION_RULES,
	resolveProviderOptionSuppressions,
} from "./provider-option-rules";
import {
	type AiSdkProviderOptionsTarget,
	inferProviderOptionsTarget,
	type ProviderOptionMatchInput,
} from "./provider-options-types";
import { normalizeReasoningRequest } from "./reasoning-options";
import { type ProviderOptionsPatch, toProviderOptionsKey } from "./utils";

export type { AiSdkProviderOptionsTarget } from "./provider-options-types";
export type { ProviderOptionsPatch } from "./utils";

/**
 * Merge patches in order. Later patches override earlier ones per bucket key;
 * nested object values are replaced, not deep-merged.
 */
export function mergeProviderOptionPatches(
	patches: ReadonlyArray<ProviderOptionsPatch | undefined>,
): Record<string, unknown> {
	const result: Record<string, Record<string, unknown>> = {};
	for (const patch of patches) {
		if (!patch) {
			continue;
		}
		for (const [bucket, options] of Object.entries(patch)) {
			result[bucket] = { ...(result[bucket] ?? {}), ...options };
		}
	}
	return result;
}

function buildBaseProviderOptionsPatch(
	compatibleOptions: Record<string, unknown>,
	anthropicOptions: Record<string, unknown>,
): ProviderOptionsPatch {
	return {
		anthropic: anthropicOptions,
		openaiCompatible: compatibleOptions,
	};
}

/**
 * Compose AI SDK `providerOptions` from named provider/model-family rules.
 *
 * The rule table in `provider-option-rules.ts` is the behavior matrix for
 * special providers and model families. Keep the composer boring: build shared
 * buckets once, then merge ordered rule patches.
 *
 * Routing ownership boundary:
 * - Gateway model capabilities say what a model can do, such as reasoning.
 * - Model metadata records stable known-model facts, such as
 *   `reasoningDefaultOn`.
 * - Provider metadata records stable provider policy, such as prompt caching.
 * - Provider-option rules encode only non-portable request intent into
 *   provider wire formats, such as exact budgets and native toggle objects.
 */
export function composeAiSdkProviderOptions(
	request: GatewayStreamRequest,
	context: GatewayProviderContext,
	target: AiSdkProviderOptionsTarget = inferProviderOptionsTarget(
		request.providerId,
	),
): Record<string, unknown> {
	const normalizedRequest = normalizeReasoningRequest(
		withoutPortableReasoning(request, context),
		context,
	);
	const providerOptionsKey = toProviderOptionsKey(normalizedRequest.providerId);
	const matchInput: ProviderOptionMatchInput = {
		request: normalizedRequest,
		context,
		providerOptionsKey,
		target,
	};
	const matchedRules = matchProviderOptionRules(
		PROVIDER_OPTION_RULES,
		matchInput,
	);
	const suppressions = resolveProviderOptionSuppressions(matchedRules);
	const compatibleOptions = buildCompatibleProviderOptions({
		request: normalizedRequest,
		context,
		target,
		suppressions,
	});
	const anthropicOptions = buildAnthropicProviderOptions(
		normalizedRequest,
		context,
	);
	const buildInput = {
		...matchInput,
		compatibleOptions,
		anthropicOptions,
		suppressions,
	};

	return mergeProviderOptionPatches([
		buildBaseProviderOptionsPatch(compatibleOptions, anthropicOptions),
		...buildProviderOptionRulePatches(matchedRules, buildInput),
		buildRequestInferencePolicyPatch(normalizedRequest, target),
	]);
}

/**
 * ACT-CLINEMM-PCK-QWEN-INFERENCE-POLICY-01.
 *
 * The EXPLICIT, request-scoped response-format constraint.
 *
 * The openai-compatible adapter applies its request-body passthrough from
 * the `openaiCompatible` bucket: every key that is not one of the
 * adapter's own documented options is spread into the body verbatim. The
 * constraint therefore reaches the wire as
 * `response_format: { type: "json_object" }` — the exact shape the
 * qualified endpoint accepts.
 *
 * It is applied ONLY when the request carries the explicit policy, so
 * every other request keeps its pre-ACT body exactly.
 *
 * ============================================================================
 * ACT-CLINEMM-PCK-STRATA-STRUCTURED-OUTPUT-COMPATIBILITY-01
 * ============================================================================
 *
 * THE PROVIDER-SIDE INCOMPATIBILITY, AND WHY THE CONSTRAINT IS DROPPED
 * EXACTLY THERE.
 *
 * The qualified endpoint REFUSES a structured response format that arrives
 * together with tools:
 *
 *   "structured response_format with tools/MCP is not supported"
 *
 * That refusal is a property of the ENDPOINT, not of the client: the
 * client's request is refused before the engine is loaded. The refused
 * combination is exactly the one the prefix-preserving (B') checkpoint
 * route produces, because that route advertises the PARENT's visible tool
 * schema so the rendered request matches the parent's prefix.
 *
 * So the constraint is DROPPED when — and only when — the request carries
 * client tools. The dropped request keeps every other policy parameter
 * (the reasoning level, the temperature and the hard output budget), keeps
 * the parent's tool schema, keeps the parent's system prompt, and keeps
 * the parent's messages byte for byte.
 *
 * THE LOCAL AUTHORITY IS UNCHANGED, AND IT IS THE DECISIVE ONE.
 *
 * The checkpoint's structured-output authority does NOT come from the
 * provider. It comes from the host:
 *
 *   - the extraction suffix states the REQUIRED JSON shape,
 *   - `extractCheckpointJson` parses the model's reply locally,
 *   - `extractCheckpointProposals` reads the `records` array,
 *   - `validateClosedProposalShape` enforces the closed vocabulary, and
 *   - `gateClosedProposals` enforces reference membership, bounds the
 *     assurance and mints the aliases.
 *
 * A provider-side response format is a SHAPE CONSTRAINT on the reply. It
 * is not a member of that authority: it can make a malformed reply rarer,
 * but it can never make an invalid record admissible, and dropping it
 * weakens no validation. The gate is the authority, and the gate is
 * untouched.
 *
 * WHY THE CONSTRAINT IS NOT DROPPED FOR THE WHOLE POLICY.
 *
 * The legacy PCK route carries NO tools, so its request is accepted with
 * the constraint and keeps it. Dropping the constraint for that route
 * would change a request that the endpoint accepts, for no reason.
 *
 * WHY THE TOOLS ARE NOT REMOVED INSTEAD.
 *
 * The tools ARE the prefix-preserving route's reason to exist: the
 * rendered request must match the parent's so the provider's cache can
 * serve the parent's prefix. Removing them would trade a cache-prefix
 * guarantee for a wire-compatibility guarantee, and the ACT's authority
 * forbids that trade. The endpoint's own upstream repair
 * ("chat completions: allow response_format with tools") takes the other
 * side of the trade: it keeps the tools and drops the refusal.
 *
 * The repair below is therefore the CLIENT-SIDE half of that upstream
 * change, and it is the half that does not require the deployed endpoint
 * to be rebuilt. It is scoped to the exact refused combination, so the
 * legacy route, every other provider and every other request keep their
 * pre-ACT body exactly.
 */
function buildRequestInferencePolicyPatch(
	request: GatewayStreamRequest,
	target: AiSdkProviderOptionsTarget,
): ProviderOptionsPatch | undefined {
	const responseFormat = request.inferencePolicy?.responseFormat;
	if (!responseFormat) {
		return undefined;
	}
	// The constraint is an OpenAI-compatible wire shape. A provider that
	// owns a different shape must not receive it.
	if (target !== "openai-compatible") {
		return undefined;
	}
	// ACT-CLINEMM-PCK-STRATA-STRUCTURED-OUTPUT-COMPATIBILITY-01.
	//
	// THE REFUSED COMBINATION. A request that carries client tools and a
	// structured response format is refused by the qualified endpoint with
	// "structured response_format with tools/MCP is not supported", so the
	// constraint is dropped for it. The tools, the system prompt and the
	// messages are untouched: only the response-format constraint is
	// omitted, and the local publication authority is unchanged.
	//
	// The check is on the request's OWN tools, which is the same condition
	// the endpoint applies to the tools it received.
	if (request.tools !== undefined && request.tools.length > 0) {
		return undefined;
	}
	return {
		openaiCompatible: {
			response_format: { type: responseFormat.type },
		},
	};
}
