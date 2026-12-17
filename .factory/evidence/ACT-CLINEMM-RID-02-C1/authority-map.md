# Source authority map (changed production surface)

1. sdk/packages/core/src/runtime/config/agent-message-codec.ts
   - providerMessagesForModelRequest: builds grouping from the same rule as canonical toProviderVisibleMessages; verifies ordered contiguous-span consumption with exact group exhaustion; non-head attributed member fails closed to plain projection.
   - runtimeOwnedAttributionMetadata: exported; accepts unknown; returns ONLY {runtimeAuthority:"execution_stagnation_recovery", executionStagnationRecoveryAttemptRef:<non-empty string>}. Stale ref preserved; invalid/absent -> undefined.
2. sdk/packages/core/src/session/services/message-builder.ts
   - shouldMergeUserAfterToolResults: refuses to merge a user message that carries runtime-owned recovery attribution into the preceding tool-result user message (preserves narrow attribution through the installed host path; matches canonical projection separation).
3. Downstream host path: SessionRuntime.prepareMessagesForModelRequest -> providerMessagesForModelRequest -> prepareProviderMessagesForApi (MessageBuilder.buildForApi) -> messagesToAgentMessages -> AgentRuntime observer. Provider-visible projection (toProviderVisibleMessages) carries only {role,content}.
Trust boundary: metadata is an in-memory bag; authenticity is not cryptographic. Only shape + exact authority/ref contract is validated; unrelated content/metadata gains no authority.
