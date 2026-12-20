# W2 — governance, observability and ClineMM-first cohort adjudication (11 rows)

All rows: reviewedAt 2026-12-20; bilateral availability/evidence/anchors recorded in
factory/inventories/harness-parity/capabilities.json; every anchor path exists in the snapshot leaves TSV with a
matching blob objectId. Evidence class is STATIC_PRODUCTION_PATH everywhere (never a real production seam or live).
No new canonical IDs were created; the 97 IDs are conserved.

## C8-A — Configuration and governance (5 rows)

### policy.managed — PARTIAL_OVERLAP / intent ADOPT
OpenCode: REACHABLE_GATED. managed-policy.ts (9a9571d4) POLICY_DECISION; config/discovery.ts (302a3a77)
CONFIG_DEFAULT (macOS `ai.opencode.managed` plist, Windows Group Policy registry, system config); plugin/policy.ts
(7fccd1e3) CONSUMER; config/normalize.ts (59391d85) POLICY_DECISION. Centrally authoritative managed policy with
deny precedence (earliest-loaded wins).
ClineMM: REACHABLE_GATED. remote-config/integration.ts (18ac31de) EFFECT; cli/utils/enterprise.ts (7baf666e)
CONSUMER; vscode remote-config/sdk-refresh.ts (b9a02a7e) ACTIVATION. Hosted-account remote-config default bundle,
not OS/administrator-managed policy. Reopen: managed-policy authority in ClineMM; installed remote-config path.

### policy.provider — OPENCODE_ONLY / intent ADOPT
OpenCode: REACHABLE_GATED. managed-policy.ts provider.use evaluation; config/normalize.ts legacy
enabled/disabled_providers → provider.use deny/allow; plugin/policy.ts CONSUMER; config/discovery.ts CONFIG_DEFAULT.
ClineMM: ABSENT_WITHIN_DECLARED_SCOPE. Bounded search (see negative-searches.txt) exited 0 with 2 excluded
comments/metadata and exited 1 (zero) on the broader perimeter. Credential requirement (provider-auth-registry)
and model-catalog filters excluded as non-authority. NEGATIVE_SEARCH anchors: summary-acceptance.ts (aae908ed)
and provider-options.ts (c349f9d5).

### policy.directory — PARTIAL_OVERLAP / intent KEEP
OpenCode: REACHABLE_GATED. file-access.ts (336871eb) POLICY_DECISION; permission/policy.ts (5f837d2b)
POLICY_DECISION; permission.ts (97925518) CONSUMER; instance.ts (2dfe424b) ACTIVATION; config/normalize.ts
(59391d85) CONFIG_DEFAULT.
ClineMM: REACHABLE_GATED. editor-path-authority.ts (c4655719) POLICY_DECISION L104-120; editor-auto-approval-policy.ts
(fe8b9a58), sdk-interaction-coordinator.ts (ca70a1d9), code-intelligence-tool.ts (4c5b2ea0) CONSUMER;
AutoApprovalSettings.ts (9a8a2b75) CONFIG_DEFAULT; vscode-runtime-builder.ts (43381b55) REGISTRATION.
Distinctions: external-directory permission vs realpath edit containment. No confinement/security claim.

### policy.config — PARTIAL_OVERLAP / intent KEEP
OpenCode: REACHABLE_DEFAULT. config/discovery.ts (302a3a77) CONFIG_DEFAULT; config/normalize.ts (59391d85)
POLICY_DECISION; plugin/internal.ts (e0443775) REGISTRATION.
ClineMM: REACHABLE_DEFAULT. settings-service.ts (4fe2fffb) EFFECT; settings/index.ts (faf8f698) REGISTRATION;
cline-core/runtime-services.ts (13e9211f) CONSUMER; refreshSkills.ts (4efc8c66) CONSUMER.
Frozen stable tree only; current OpenCode docs were not blended. Ordinary preferences ≠ managed policy.

### policy.enterprise — PARTIAL_OVERLAP / intent KEEP
OpenCode: REACHABLE_GATED. identity.ts (d390ddda) EFFECT (OIDC identity token / header substitution);
config/integration.ts (decce867) CONFIG_DEFAULT; config/discovery.ts CONFIG_DEFAULT; plugin/internal.ts REGISTRATION.
ClineMM: REACHABLE_GATED. provider-auth-registry.ts (eb90ffec) EFFECT; auth-service.ts (6861c65c) EFFECT;
cli/utils/enterprise.ts (7baf666e) CONSUMER; extension.ts (6c64d429) ENTRYPOINT.
Distinction: identity federation vs provider OAuth/API-key credentials + hosted enterprise remote-config.
No live service/account/IdP/gateway claim; external control-plane behavior excluded.

## C8-B — Observability and diagnostic surfaces (2 rows)

### obs.logs — PARTIAL_OVERLAP / intent KEEP
OpenCode: REACHABLE_DEFAULT. export-logs lib.rs (b5adf0a1) EFFECT; redact/secrets.rs (810d1127) POLICY_DECISION;
Cargo.toml (c30ee35e) REGISTRATION; core event-logger.ts (b187b26d) EFFECT.
ClineMM: REACHABLE_DEFAULT. Logger.ts (cbed5019) EFFECT; automatic-incident-export.ts (888af1a7) EFFECT;
incident-evidence-inventory.ts (c8ff4075) CONSUMER; extension.ts (6c64d429) ENTRYPOINT.
Support bundle ≠ runtime event trace; aggregate counts ≠ complete traces.

### obs.trace — PARTIAL_OVERLAP / intent KEEP
OpenCode: REACHABLE_GATED. diag capture/mod.rs (88d5342d) EFFECT; diag lib.rs (bd1b5420) REGISTRATION;
diag Cargo.toml (6106b858) REGISTRATION (.runecap privacy-safe capture + readback).
ClineMM: REACHABLE_GATED. model-behavior-trace-runtime.ts (5f9c684f) EFFECT; apps/vscode/package.json (7d5af268)
REGISTRATION (cline.debug.toggleModelBehaviorTrace); dogfood-feature-profile.ts (fb952694) CONFIG_DEFAULT;
extension.ts ENTRYPOINT. Public-profile default OFF, armed explicitly. No speed/causality claim.

## C8-C — ClineMM-first control and evidence mechanisms (4 rows)

### cm.sandbox — CLINEMM_ONLY / intent KEEP
ClineMM: REACHABLE_GATED. sandbox-policy.ts (0df4e7c7) POLICY_DECISION (resolveExperimentalSandboxMode
secure-by-default darwin seatbelt-experimental; break-glass CLINEMM_EXPERIMENTAL_SANDBOX=off; unsupported
platform/value rejection); command-job-manager.ts (cfb3d6fb) CONSUMER; dogfood-feature-profile.ts CONFIG_DEFAULT.
OpenCode: ABSENT_WITHIN_DECLARED_SCOPE. Bounded search found only the CEF browser-engine helper Seatbelt comment
(dd306401) and a test-fixture recording; `\bsandbox\b` over core/cli/cli-rs zero matches; permission policy
(5f837d2b) is not OS isolation. No active sandbox or escape test; no confinement effectiveness claim.

### cm.capture.provider — CLINEMM_ONLY / intent KEEP
ClineMM: REACHABLE_GATED. provider-request-capture-export.ts (cff2a6cd) EFFECT; llms provider-request-capture.ts
(26972822) EFFECT observation point; incident-evidence-inventory.ts (c8ff4075) CONSUMER;
dogfood-feature-profile.ts CONFIG_DEFAULT.
OpenCode: ABSENT_WITHIN_DECLARED_SCOPE. Bounded capture search exit 1 (zero); http-recorder recorder.ts
(bc215638) reviewed as a test-traffic recorder, not production provider capture. No real provider data collected.

### cm.capture.incident — PARTIAL_OVERLAP / intent KEEP
ClineMM: REACHABLE_GATED. automatic-incident-export.ts (888af1a7) EFFECT; -runtime.ts (da37bc1c) CONSUMER;
incident-evidence-inventory.ts CONSUMER; extension.ts ENTRYPOINT.
OpenCode: REACHABLE_GATED. export-logs lib.rs (b5adf0a1) EFFECT; redact/secrets.rs (810d1127) POLICY_DECISION;
Cargo.toml REGISTRATION. On-demand debug log bundle; no automatic incident trigger/owner located.
Neither is complete incident causal evidence; a historical fixture is not live observation.

### cm.instructions.provenance — PARTIAL_OVERLAP / intent KEEP
ClineMM: REACHABLE_GATED. instruction-document-provenance.ts (22bb0a2a) EFFECT; user-instruction-plugin.ts
(d581bfdc) REGISTRATION; session-runtime-orchestrator.ts (f1798074) CONSUMER; shared/runtime/instruction-provenance.ts
(125a0ba1) EFFECT; provider-request-capture.ts (26972822) CONSUMER.
OpenCode: REACHABLE_GATED. instruction-discovery.ts (ea384f20) EFFECT; session/instructions.ts (8d429377) CONSUMER;
plugin/internal.ts (e0443775) REGISTRATION; instructions/index.ts (c9c5b59f) REGISTRATION. Bounded provenance search
over instruction paths exit 1 (zero): composition exists, request-bound provenance carrier not located.
Test paths (AG-04 etc.) were discovery anchors only, not production activation.

## C8-D — conserved non-admission
cm.verification.baseline: UNQUALIFIED / KEEP conserved exactly (C2 disposition
CHP02C2_DOWNGRADED_BASELINE_RELATIVE_PURE_RELATION_NO_RUNTIME_SETTLEMENT). The pure relation is present at
clinemm-current 20a7e051 without established production settlement authority. Newer BRQ authority is a CHP-04
refresh lead only and is NOT used as authority at the frozen pin. Reopen in CHP-04 with an independently bound
successor ClineMM comparison pin and the authoritative admission/settlement production path. This is the only
remaining UNQUALIFIED ID; that is catalogue classification progress, not full content coverage or parity proof.

