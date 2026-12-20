# W0-P1 — provider-policy wording fix-forward (policy.provider)

Verified at the OpenCode stable pin bd15a6c20e7fc1af357e209f5627f184e644c40c:

    git -C /private/tmp/chp-opencode-stable rev-parse bd15a6c2...:packages/core/src/config/plugin/policy.ts
      -> 7fccd1e3f2b88f2dd7d1be4a673a4a31ce7de363   (matches the recorded anchor blob)

The blob consumes the managed policy decision inside `ctx.provider.transform((providers) => { ... })` and, for each
registry record whose `provider.use` decision is `deny` (or whose integration is denied), calls
`providers.remove(record.provider.id)`; it collects denied ENABLED provider ids and only `Effect.logDebug("providers
denied by policy", ...)`. No per-inference refusal / exception path is present in this consumer.

## Before -> after (policy.provider, capabilities.json)

| Field | BEFORE | AFTER |
| --- | --- | --- |
| contract.observableResult | "disallowed providers are denied before inference; allowed providers proceed to the selected route" | "a denied provider is removed from the effective provider registry and is not offered as a selectable provider; an allowed provider remains in the registry. Inference-time behaviour after registry removal was NOT exercised at this pin" |
| differingDimensions[0] (OpenCode) | "packages/core/src/config/plugin/policy.ts consumes the evaluated decision and the refusal surfaces as a permission/policy error" | "packages/core/src/config/plugin/policy.ts consumes the evaluated decision inside ctx.provider.transform and removes a denied provider from the effective provider registry (providers.remove(record.provider.id)); the demonstrated effect is registry removal, and a later inference call / specific per-inference refusal exception was NOT exercised and is not asserted" |
| differingDimensions[1] (ClineMM) | "... located at clinemm-current; ..." (references a superseded snapshot key) | "... located at the active clinemm pin 2767b0f3; ..." (matches the bound negativeSearchScope) |

Classification NOT changed for this correction: comparison=OPENCODE_ONLY, intent=ADOPT, opencode
REACHABLE_GATED/STATIC_PRODUCTION_PATH, clinemm ABSENT_WITHIN_DECLARED_SCOPE/STATIC_PRODUCTION_PATH, gate=null.

Conservation: CHP-04-A's own review evidence already recorded this scope; the canonical record and the generated claim
card (docs/upstream-parity/chp-claim-cards.md) now agree with it. Historical C2/CHP-04-A prose is conserved in Git
objects and in .factory/evidence/ACT-CLINEMM-CHP-04-A/.
