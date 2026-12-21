# ACT-CLINEMM-HAA-04-03-C3 — DOGFOOD ACTIVATION AND FINAL ATTRIBUTION CLOSURE (PARTIAL)

ACT_ID=ACT-CLINEMM-HAA-04-03-C3-ACTIVATION-AND-FINAL-ATTRIBUTION-CLOSURE-01
TERMINAL_DISPOSITION=D2 HAA04_03_C3_INTEGRATION_PARTIAL
HAA04_03_OVERALL=D2
OPERATOR_POLICY=DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF
DATE=2026-12-21

## Identity and custody

ENTRY_HEAD/TREE=6b6f4fd8f837b995ceab7bc959554f17fa6856c7 / 92ff4b5f240638761545e7148129266f76c91742
BRANCH=main. ENTRY_STATE=tracked and staged clean; protected stash `stash@{0}`
(SEP01-baseline-vscode) preserved, untouched.
C1/C2 custody: C1 source is present at ENTRY as `e594dacec` (the seven-file C1
diff). C2 is `ea32bb4e9` (W1 witness test) + `6b6f4fd8f` (C2 evidence root). The
historical C2 FINAL `abf1306b7` is NOT an ancestor of this checkout (a normal
concurrent/re-ordered history, not a rewrite of any preserved artifact); the C2
evidence root `.factory/acts/ACT-CLINEMM-HAA-04-03-C2/` present here matches its
manifest SHA256SUMS byte-for-byte and was preserved unmodified. The C1
historical evidence root is absent in this checkout and was NOT fabricated.
Historical settled reviews were not reopened. Parent
`.factory/acts/ACT-CLINEMM-HAA-04-03/` intact.

## What was executed

### W0 — admission and selected route

Selected route (unchanged from C2): `SessionRuntime.createRuntimeHooks().beforeModel`
-> `prepareMessagesForModelRequest` -> `prepareProviderMessagesForApi` ->
`MessageBuilder.buildForApi` -> `AgentRuntime` admission -> non-network
`ScriptedModel` provider spy. Incumbent authorities reused, not modified:
`AgentRuntime` preparation/dispatch identities, `modelBehaviorTraceSink`, the TDP
dispatch attribution adapter, `cache-usage-evidence-source`, and the incident
export chain (`automatic-incident-export.ts`,
`automatic-incident-export-sources.ts::joinCacheEvidence`,
`cache-economics-export.ts::buildCacheEvidence`).

### W1/W2 — bounded actual repair (activation + final beforeModel observation)

1. `apps/vscode/src/sdk/dogfood-feature-profile.ts` — registered the delivered
   capability `haa0403-context-economics-attribution-capture` in
   `DOGFOOD_FEATURE_REGISTRY`: `DOGFOOD_DEFAULT_ON`, `OBSERVES`, authority impact
   `NONE`, `overrideEnvVar=CLINEMM_HAA_CONTEXT_ATTRIBUTION_CAPTURE`,
   `stableDefault=false`, `dogfoodDefault=true`, `dogfoodOnly=true`, with the
   operator decision recorded in `justification`.
2. `apps/vscode/src/sdk/dogfood-feature-activation.ts` — the SOLE production
   activation authority now (a) resolves
   `haaContextAttributionCapture = profile === "dogfood" && isDogfoodFeatureEnabled(...)`
   (the PROFILE GATE is applied at the activation authority, so public/stable/
   unset/unknown/malformed profiles stay OFF even under an apparent enable), and
   (b) CALLS `setPreparationAttributionCaptureArmed(state.haaContextAttributionCapture)`
   inside `applyDogfoodFeatureActivationProfile` (called once from
   `extension.ts:1018`, before any SDK session). This is the FIRST production
   caller of the arming setter — the C2-reproduced ACTUAL-ACTIVATION GAP. It
   also publishes a DISARM, so a disabled capture is never re-armed by a later
   profile default. `resolveHaaContextAttributionCaptureEnabled()` added
   (fail-closed when the registry has not spoken).
3. `sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts`
   — the `beforeModel` path now passes a real scoped
   `PreparationObservationContext` (runtime snapshot session/conversation
   identity, this session's model/provider) through
   `prepareMessagesForModelRequest` into `prepareProviderMessagesForApi`, so the
   FINAL beforeModel preparation is observed. The `beforeModel` hook context
   forwards NO preparation identity, so that field stays ABSENT and the gate
   records the logical identity honestly as UNKNOWN.
4. `apps/vscode/src/test/cline-core-vitest-stub.ts` — re-exports the REAL core
   capture functions (incumbent re-export pattern) so extension-side tests
   resolve the same module instance the activation seam arms.

### Executed evidence

- `haa0403c3-dogfood-activation-witness.txt` — 6/6 PASS. C3-A01-a dogfood with
  no override arms the capture; C3-A01-b explicit disable in dogfood stays OFF
  and is not re-armed; C3-A01-c public/unset/unknown/malformed profile with an
  attempted `=1` enable stays OFF; C3-A01-d unresolved lifecycle authority stays
  OFF and `readRetainedPreparationAttribution()` is undefined; C3-REAL-1 the
  REAL selected beforeModel path under real dogfood activation dispatched once
  and retained exactly 1 record with `originalBytes=14000`,
  `projectedBytes=8000`, `stageExact=true`, `stageNet=6000`, readable by the
  incumbent export reader; C3-REAL-2 the public profile dispatched once and
  retained 0 records with `captureArmed=false`.
- `haa0403c3-ablation-activation-red.txt` — controlled ablation: the single
  arming call removed from the activation seam -> 3/6 RED (C3-A01-a, C3-REAL-1,
  C3-REAL-2). Source restored byte-for-byte; GREEN re-verified.
- `haa0403c3-core-kernel-and-c2.txt` — core HAA-04-03 kernel 17/17 + the C2
  historical unarmed-mechanics witness 3/3 = 20/20 PASS (C2 test file preserved
  byte-for-byte, still valid because nothing arms the module inside that test).
- `haa0403c3-dogfood-profile-regression.txt` — 46/46 PASS (existing dogfood
  feature profile / activation conservations unchanged).
- `haa0403c3-dafny-version.txt` — Dafny 4.11.0.
- `haa0403c3-dafny-c2-conservation.txt` — `dafny verify --verify-included-files
  haa0402c2.composed-omission-conservation.dfy` = 176 verified, 0 errors (the
  pinned HAA-04-02-C2 obligation set re-executed on this subject).
- `haa0403c3-dafny-model.txt` — `dafny verify haa0403.context-economics-attribution.dfy`
  = 49 verified, 0 errors.
- `haa0403c3-dafny-audit.txt` — `dafny audit` = 0 findings.
  225 predecessor obligations (176 + 49) re-executed and conserved; no parent
  source or evidence was modified.
- `haa0403c3-source-activation-scan.txt` — production scan: the arming setter
  now has exactly ONE production caller (the activation seam); the feature id
  is registered once.

### NOT DELIVERED (honest PARTIAL — D2)

- **Final dispatch/physical-attempt/usage attribution closure**: no
  preparation -> physical attempt (`modelRequestId`) -> usage receipt join was
  implemented; E3 retry/fresh/append/replacement is not emitted from real
  dispatch; the E3 logical identity is honestly UNKNOWN on the beforeModel path
  because the hook context forwards no preparation identity.
- **Refusal / supersession** (hard cap, token stop, cancel-before-submit) and
  after-submit failure usage retention: NOT implemented or witnessed.
- **Export readback** through the actual fixed incident archive member was not
  executed end to end (the reader is exercised directly, not through the
  archive writer/reader round trip).
- **C1-I1..I4 and C3-A01 Dafny bridge model, negative discriminators, model-to-
  runtime oracle correspondence**: NOT delivered; only the 225 predecessor
  obligations were re-executed.
- **Extension typecheck / repository hygiene**: left to the host children.

## Mandatory terminal report

ACT_ID=ACT-CLINEMM-HAA-04-03-C3-ACTIVATION-AND-FINAL-ATTRIBUTION-CLOSURE-01
TERMINAL_DISPOSITION=D2 HAA04_03_C3_INTEGRATION_PARTIAL
HAA04_03_OVERALL=D2
OPERATOR_POLICY=DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF
ENTRY_HEAD/TREE=6b6f4fd8f837b995ceab7bc959554f17fa6856c7 / 92ff4b5f240638761545e7148129266f76c91742
C1_C2_CUSTODY_HISTORICAL_GAPS_AND_PARENT_225_CONSERVATION=C1 source at ENTRY as e594dacec (C1 evidence root absent, not fabricated); C2 = ea32bb4e9 + 6b6f4fd8f with its evidence root byte-identical to its SHA256SUMS; historical C2 FINAL abf1306b7 not an ancestor (normal concurrent history). 225 parent Dafny obligations re-executed on this subject: 176 (C2 include set) + 49 (HAA-04-03 model) verified, 0 errors; audit 0 findings.
ACTUAL_PROFILE_AUTHORITY_ACTIVATION_RED_GREEN_AND_ABLATION=GREEN: applyDogfoodFeatureActivationProfile now arms/disarms the core capture via setPreparationAttributionCaptureArmed (first production caller), gated to profile===dogfood; 6/6 witness PASS. ABLATION: arming call removed -> 3/6 RED; restored -> 6/6 GREEN.
SELECTED_ACTUAL_PREPARATION_FINAL_DISPATCH_EXPORT_AUTHORITY=SessionRuntime.beforeModel -> prepareMessagesForModelRequest (now passing real scoped context) -> prepareProviderMessagesForApi -> MessageBuilder.buildForApi -> AgentRuntime admission -> non-network ScriptedModel spy; reader readRetainedPreparationAttribution exercised directly. Final physical-attempt/usage join and archive round-trip NOT DELIVERED.
ACTUAL_E2_ENDPOINTS_MEASUREMENT_SCOPE_AND_SIGNED_NET=Real dogfood activation: originalBytes=14000, projectedBytes=8000 (same named UTF-8 tool-result text scope measured before/after the production builder), stageExact=true, stageNet=6000 on the real beforeModel path under real activation. No chars/bytes-to-tokens claim.
ACTUAL_E3_RETRY_FRESH_APPEND_REPLACEMENT_SCOPE_UNKNOWN=NOT DELIVERED. Logical preparation identity is UNKNOWN on the beforeModel path (hook context forwards none); no retry/fresh/append/replacement emitted in production.
REFUSAL_SUPERSESSION_FAILED_ATTEMPT_AND_RECEIPT_CORRELATION=NOT DELIVERED.
RETENTION_PRIVACY_READBACK_AND_OBSERVER_NONINTERFERENCE=Content-free counts/ids/enums only; public-profile run dispatched once with zero records and captureArmed=false; unresolved authority returns undefined. Archive readback round-trip NOT executed.
FORMAL_COVERAGE_E1_E5_C1_I1_I4_C3_A01=Parent E1-E5 model re-verified unchanged (49 verified). C1-I1..I4 and C3-A01 bridge proofs NOT DELIVERED (see formal-coverage.md).
DAFNY_VERIFY_AUDIT_AND_NEGATIVE_DISCRIMINATORS=Dafny 4.11.0; 176 + 49 verified, 0 errors; audit 0 findings. New negative discriminators/mutations NOT executed.
EXECUTABLE_MODEL_TO_ACTUAL_RUNTIME_CAPTURE_EXPORT_CORRESPONDENCE=NOT DELIVERED (no oracle run over actual emitted records).
UNCOVERED_OR_UNOBSERVABLE_FORMAL_PROVIDER_SCOPE=Unchanged from parent: no whole-runtime, wire-equivalence, cache-hit or cost claim.
AFFECTED_TESTS_TYPECHECK_LINT_AND_ARTIFACT_GATES=Targeted: 6/6 C3 witness (apps/vscode), 20/20 core kernel + C2 witness, 46/46 dogfood profile regression. Extension typecheck and repository hygiene left to host children; affected lint NOT executed.
HOST_LEDGER_SETTLEMENT=Children repository-hygiene and extension-typecheck (host-verified executable) plus root semantic attestation as an honest PARTIAL (D2) account.
SUBJECT_HEAD/TREE=source/test commit of this ACT (recorded in the terminal report).
FINAL_HEAD/TREE=evidence commit adding .factory/acts/ACT-CLINEMM-HAA-04-03-C3/.
EVIDENCE_ROOT_AND_SHA256_MANIFEST=.factory/acts/ACT-CLINEMM-HAA-04-03-C3/ (REPORT.md, formal-coverage.md, SHA256SUMS and the receipts enumerated above).
TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED
LIVE_QUALIFICATION=NOT_EXECUTED
VSIX_INSTALL=NOT_AUTHORIZED
PUSH=NOT_PERFORMED
NEXT_SINGLE_STEP=Close the final dispatch/physical-attempt/usage attribution join (preparation identity forwarded on the beforeModel path; E3 retry/fresh/append/replacement from the real final surface), refusal/supersession, archive readback round-trip, then the C1-I1..I4 + C3-A01 Dafny bridge proofs, negative discriminators and the model-to-runtime oracle.

### Extension typecheck

- `haa0403c3-extension-typecheck.txt` — `bunx tsc --noEmit` (apps/vscode) on the
  committed subject: EXIT=0 (an earlier draft imported the SDK orchestrator by
  deep relative path, which broke the extension program rootDir; the witness now
  reads the REAL `SessionRuntime` from the same `@cline/core` namespace the
  runtime resolves and the typecheck is clean).
