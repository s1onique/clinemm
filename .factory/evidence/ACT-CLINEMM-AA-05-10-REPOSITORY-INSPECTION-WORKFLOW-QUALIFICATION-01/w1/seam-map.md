# W1 production seam map (PRODUCTION_DELTA delivered)

## Real causal discriminator (RED -> GREEN)
RED: the recurring inspection pattern in the incident is `run_commands` carrying `python3 -c`/heredoc JSON reading. That request is arbitrary interpreter execution and its incumbent decision is a conservative ASK; it is NOT a parser defect (AA-05-05/06/08/09 established that). The product gap is the ABSENCE of an authorized alternative that performs the same bounded transformation over data the caller already holds.
GREEN: `inspect_json` + the pure kernel deliver that alternative at the real production seam. No shell decision changed.

## New production source
- apps/vscode/src/sdk/structured-data-inspection.ts — PURE bounded kernel. Imports: none (types only). No fs, no child_process, no net, no eval/Function, no regex. Closed mode union: shape|count|select|record|excerpt. Truthful statuses: complete|truncated|malformed|missing|ambiguous|unsupported|refused. Input budget (maxInputChars 262144), output budget (maxOutputChars 4096), field cap 32, depth cap 12, record scan cap 4096, shape key cap 128. NO digest. `dataScope` is always `caller_supplied_content_only`.
- apps/vscode/src/sdk/structured-data-inspection-tool.ts — model-callable `inspect_json` (createTool + strict zod schema; unknown fields REJECTED, so no request can name a path/uri/ref/root/grant/authority). No host authority seam because the operation performs no resource access of its own.

## Registration (reachability)
- apps/vscode/src/sdk/sdk-tool-policies.ts — `inspect_json` added to the read-class list (buildToolPolicies + isReadTool), i.e. governed by the incumbent readFiles auto-approval authority; no new approval default.
- apps/vscode/src/sdk/vscode-runtime-builder.ts — tool registered only when `resolveStructuredDataInspectionEnabled()` is true; stable profile leaves the tool set byte-identical.
- apps/vscode/src/sdk/dogfood-feature-profile.ts — registry entry `structured-data-inspection`, DOGFOOD_DEFAULT_ON_QUALIFIED, behaviour CHANGES, authorityImpact NONE, override `CLINEMM_STRUCTURED_DATA_INSPECTION`, stable OFF / dogfood ON.
- apps/vscode/src/sdk/dogfood-feature-activation.ts — feature id, activation state bit, resolution through the same registry precedence, resolver.

## Not changed
No shell decision, no command-policy source, no approval default, no filesystem root, no native-read protection authority, no subprocess/network path, no packaging path.
