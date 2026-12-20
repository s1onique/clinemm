# ACT-CLINEMM-CHP-04-A — priority semantic refresh (source-qualified at pin 2767b0f3)

## P0 — cm.verification.baseline (VE-BRQ)
At 20a7e051: UNQUALIFIED / CODE_PRESENT_UNREACHABLE (no runtime consumer).
At 2767b0f3: CHANGED_REVIEWED. New source present: baseline-relative-observation.ts, baseline-relative-settlement.ts, coordinator.ts methods admitBaselineRelativeObligation (L811) and settleBaselineRelativeObligation (L889), activation-policy.ts selector TWL_BASELINE_RELATIVE_ADMISSION_FEATURE_ID (L433) resolved by resolveBaselineRelativeAdmissionMandate (L443) from dogfood registry entry twl-baseline-relative-admission (EXPLICIT_OPT_IN; dogfoodDefault false; overrideEnvVar CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION). No production call site invokes the coordinator relative methods (tests only). Route is OFF in every profile by default. Claim stays UNQUALIFIED / CODE_PRESENT_UNREACHABLE; negative scope refreshed. No promotion to any executed/live evidence.

## P1 — Verified Execution
- cm.qualification.cq: CHANGED_REVIEWED; freshness-status.ts, selective-requalify.ts, registrations.ts, ci-qualification.ts, accepted-receipts.index.json changed; new ci-runner-admission.ts, ci-unattended-qualification.ts, external-dependency-commitment.ts, canonical-artifact-binding.ts, workflow .github/workflows/vtk-qualification-freshness.yml. Classification PARTIAL_OVERLAP / KEEP unchanged. Source enrollment/invocation/host receipts remain source-level; a workflow file is not operational success. No hosted runner activation inferred.
- cm.verification.twl: CHANGED_REVIEWED; Transition.elm/Codec.elm/Domain.elm/snapshot-store.ts support v4 relative schema; activation-policy.ts changed. Classification PARTIAL_OVERLAP / KEEP unchanged.
- cm.verification.formal: CHANGED_REVIEWED; vtk-qualify.ts/kernels.ts changed. CLINEMM_ONLY / KEEP unchanged; OpenCode absence scope is unchanged-side historical receipt.
- cm.verification.verifiedexecution, cm.continuation.cardinality, cm.background.elm, cm.completion.elm: CHANGED_REVIEWED/UNCHANGED_REBOUND; pathToFileURL(__filename) module-path fixes and kernel-path/executable-predicate edits are test-compile/context compatibility, not contract change.
- cm.admission.durable: UNCHANGED_REBOUND; depends on durable-job-lifecycle-store (unchanged) and dogfood-feature-profile (append-only new registry entry).

## P1 — host authority
- cm.sandbox: CHANGED_REVIEWED (anchor dogfood-feature-profile.ts changed by append). Registry entry unchanged; still REACHABLE_GATED source-defined selector on the applicable macOS route (not a security guarantee).
- cm.approval.revision, tool.edit, cm.sdk.freshness: UNCHANGED_REBOUND (no anchor change; adjacent changes are pathToFileURL/module-path and appends, not authority changes).

## P2 — context policy / evidence
- obs.trace, cm.capture.provider, cm.policy.shadow, cm.resource.admission: CHANGED_REVIEWED (anchor dogfood-feature-profile.ts changed by append only; their own registry entries/defaults unchanged; reachability unchanged).
- context.compaction, context.compaction.objective, cm.capture.incident, cm.instructions.provenance: UNCHANGED_REBOUND (anchors identical; no observed relevant dependency change).

## P2 — configuration and extensibility
- policy.provider: UNCHANGED_REBOUND at ClineMM side (negative scope re-established, no provider operation-authority policy). C8 fix-forward: OpenCode packages/core/src/config/plugin/policy.ts applies managed provider decisions through ctx.provider.transform and removal from the effective provider registry; no specific per-inference refusal exception asserted.
- policy.managed, policy.directory, policy.config, agent.plugin, agent.mcp.resources: UNCHANGED_REBOUND.

## Discovered post-pin mechanisms (not new canonical IDs)
CI runner admission / unattended qualification / external dependency commitment (tools/formal-verification/status/*) and TWL baseline-relative settlement are in-domain refinements linked to cm.qualification.cq and cm.verification.baseline respectively; no new independent canonical IDs added; 97 IDs conserved.
