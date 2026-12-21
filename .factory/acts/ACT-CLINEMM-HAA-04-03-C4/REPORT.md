# ACT-CLINEMM-HAA-04-03-C4 — PREPARATION IDENTITY -> DISPATCH / PHYSICAL ATTEMPT / USAGE RECEIPT -> ARCHIVE (PARTIAL)

ACT_ID=ACT-CLINEMM-HAA-04-03-C4-DISPATCH-IDENTITY-AND-USAGE-BINDING-01
TERMINAL_DISPOSITION=D2 HAA04_03_C4_IDENTITY_BINDING_PARTIAL
HAA04_03_OVERALL=D2
OPERATOR_POLICY=DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF
DATE=2026-12-21

## Identity and custody

ENTRY_HEAD/TREE=ebdbda94d78b9925abe83881ba3920ccb21cd179 / 22a505e8abeb3ebafc36bd1600f54c97f01baf41
BRANCH=main. ENTRY_STATE=tracked and staged clean (`git status --short` empty);
protected stash `stash@{0}` (SEP01-baseline-vscode) preserved, untouched; the
foreign prunable worktrees were not touched.

Predecessor custody (verified, not reopened):
- C3 source is present in this history as `cd15409b0` (dogfood-default capture
  activation + beforeModel scoped-context observation) and `64f6b338e` (stub
  binding); C3 evidence root `.factory/acts/ACT-CLINEMM-HAA-04-03-C3/` is present
  and was read, not modified.
- ACTUAL C3 SUBJECT identity `fe77f46b247edbf6ca891a4fdfab1a3cb7a75441` has tree
  `9cfbf2762325dbbf0578e169b71c6ad721fb1894`. The prompt's quoted SUBJECT tree
  `7bace3eab30dc1348554dbcbd7f3b3f747d54b9b` does NOT match the actual commit
  tree; the FINAL `e9f5b03fcd1cd7e580c560e414a7df40e894e7a5` tree
  `4a3014cbc7bc8b807f47a05f34d3326dc32b957e` matches and is NOT an ancestor of
  this checkout (normal concurrent history, no artifact rewritten).
- C1's historical evidence root is absent in this checkout and was NOT
  fabricated. C2/C3 settled partial history untouched.
- Parent Dafny obligation set re-executed on this subject: 176 (HAA-04-02-C2
  include set) + 49 (HAA-04-03 E1–E5 model) = 225 verified, 0 errors; audit 0
  findings (`haa0403c4-dafny-*.txt`). No parent model/harness/evidence edited.

## What was delivered (bounded W2 slice)

### I1 — authoritative preparation identity at the real beforeModel evaluation

- `sdk/packages/shared/src/agent.ts`: `AgentBeforeModelContext` gains the
  optional READ-ONLY `preparationRequestId?: string`. It is a hook evaluation
  context property only — not provider-visible, not a wire field, not workspace
  state, and no new id is minted.
- `sdk/packages/agents/src/agent-runtime.ts`: the beforeModel hook is invoked
  with `preparationRequestId: modelRequestId` — the EXACT id `prepareModelRequest`
  already minted and already forwarded to `prepareTurnForModelRequest`
  (`preparationRequestId: modelRequestId`) and carried by every provider
  submission/completion observation. The mutable `activePreparationRequestId`
  (set only later in `streamPreparedRequest`) is deliberately NOT used.
- `sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts`:
  the production beforeModel wrapper forwards `ctx.preparationRequestId`
  VERBATIM into the `PreparationObservationContext` of the real
  `prepareMessagesForModelRequest` -> `prepareProviderMessagesForApi`
  observation.
- SDK dist rebuilt because the selected route consumes it: `@cline/shared`
  (`bun run build`) and `@cline/agents` (`bun run build`, dist/index.js
  regenerated). Without the rebuild the witness RED-ed with `undefined` — the
  dist/source correspondence is therefore observed, not assumed.

### I3 — physical attempts, usage receipts and the incumbent archive member

- `apps/vscode/src/sdk/cache-economics-export.ts`: the archive member row is
  now `ProjectionAttributionEvidenceRecord` = the retained preparation record
  PLUS a content-free `dispatch` binding
  (`status: joined|unjoined|ambiguous|unknown`, `attempts[]` with the
  runtime-minted attempt id, `usageStatus: known|unknown`, the certified
  per-attempt provider-reported metrics, `cacheBasis: inclusive`,
  `basis: attempt`, `semantics: provider_reported`). The summary's
  `projectionAttribution.dispatchBinding` carries per-status preparation counts
  and attempt counts (counts only — no summed token total, no incident
  population claim).
- `apps/vscode/src/sdk/automatic-incident-export-sources.ts`:
  `joinPreparationDispatchBindings(sessionId, records)` joins the retained
  preparation observations to the INCUMBENT dispatch attribution authority
  (`dispatchAttributionProjectionForSession`) by the EXACT preparation identity,
  inside the incident's OWN session. No chronological, ordinal or
  most-recent-request join; >1 match is `ambiguous`; 0 matches is `unjoined`;
  no identity is `unknown`.
- The same file: `joinCacheEvidence` previously returned early (dropping ALL
  projection attribution) when the cache-usage producer ring was unavailable —
  an independent producer input erased a real observation. The early-return
  branch now carries the bound projection attribution and its dispatch bindings
  under the same strict incident-identity discipline.
- No new accounting engine, ledger, sink, member or telemetry was added: the
  data flows through the EXISTING fixed member
  `cache-evidence-projection-attribution.jsonl` and the existing summary.

## Executed evidence (SYNTHETIC_REAL, never LIVE)

- `haa0403c4-affected-suites.txt` — 4 files / 57 tests PASS:
  `haa0403c4-dispatch-identity-binding.witness.test.ts` (2),
  `haa0403c3-dogfood-activation-and-projection.witness.test.ts` (6),
  `dogfood-diagnostic-profile-myc-clinemm01.test.ts` (46),
  `tdp03c4.usage-receipt-provenance.test.ts` (3, incl. the incumbent
  before-model STOP / no-dispatch / no-receipt control).
- `haa0403c4-witness-restored-green.txt` — the C4 witness GREEN after the
  ablation was restored (2/2).
- `haa0403c4-ablation-red.txt` — controlled necessity ablation: the single
  `preparationRequestId` forwarding removed from the orchestrator -> C4-REAL-1
  RED (`expected 'undefined' to be 'string'`); source restored byte-for-byte ->
  GREEN.
- `haa0403c4-core-kernel-and-c2.txt` — 20/20 PASS (HAA-04-03 kernel 17 + C2
  historical unarmed witness 3).
- `haa0403c4-dafny-version.txt` = 4.11.0;
  `haa0403c4-dafny-c2-conservation.txt` = 176 verified, 0 errors;
  `haa0403c4-dafny-model.txt` = 49 verified, 0 errors;
  `haa0403c4-dafny-audit.txt` = 0 findings.

### The actual emitted / readback assertions (C4-REAL-1)

1. Preparation observation: `originalBytes=14000`, `projectedBytes=8000`,
   `stageExact=true`, `stageNet=6000`, `sessionId=taskId=<session>`, and
   `preparationRequestId` is a non-empty STRING.
2. The incumbent dispatch attribution projection for the same session has ONE
   invocation whose `record.key.preparationRequestId` EQUALS that exact
   preparation id, `attemptCount=1`, `attemptsAdmitted=1`, the attempt carries
   the provider-reported metrics, and `effective === null` (attempt usage is NOT
   fanned out into a logical total).
3. The ACTUAL incident archive (manual capture -> `prepareAutomaticIncidentExport`
   -> `writeAutomaticIncidentZip` -> unzip -> read
   `cache-evidence-projection-attribution.jsonl`) contains ONE row carrying the
   preparation id, `stageNet=6000`, `stageExact=true`, and
   `dispatch.status="joined"` with ONE attempt whose `attemptId` equals the
   projection attempt id, `usageStatus="known"`, exact input/output/cache-read/
   cache-write values, `cacheBasis="inclusive"`, `basis="attempt"`,
   `semantics="provider_reported"`.
4. `cache-evidence-summary.json` `projectionAttribution.dispatchBinding`:
   `joinedPreparations=1`, `unjoinedPreparations=0`,
   `unknownIdentityPreparations=0`, `certifiedAttempts=1`,
   `attemptsWithKnownUsage=1`.

Control (C4-REAL-2): the public profile stays OFF, dispatches once, and emits
ZERO preparation records — the provider-ready outcome is unchanged.

## NOT DELIVERED (honest PARTIAL — D2)

- **W3 formal bridge proofs C3-A01, C1-I1/C4-B1, C1-I3/C4-B2, C1-I4/C4-B3**:
  NOT delivered. No new Dafny model, no negative discriminators, no translated
  Dafny oracle over the real TS decisions or the emitted archive rows. Only the
  225 parent obligations were re-executed (176 + 49, audit 0 findings).
- **W4 rows NOT exercised this round**: two physical attempts of ONE preparation
  through the runtime retry control and duplicate-receipt replay;
  delayed/mismatched/conflicting receipt identities and retention/fault
  injection on the archive route; unknown-usage archive row; explicit observer
  disabled/enabled/fault non-interference matrix on the archive route. Existing
  coverage reused: `tdp03c4` before-model STOP control, `tdp03c5`
  unknown-usage export.
- **Pre-existing entry-state test failure (NOT ACT-owned)**:
  `dogfood-feature-profile.test.ts` fails 2 assertions on this ENTRY already
  (its hardcoded changed-feature list omits C3's
  `haa0403-context-economics-attribution-capture` and
  `twl-baseline-relative-admission`). The C4 diff does not touch that file.
- **Extension typecheck / repository hygiene**: left to the host children.

## Mandatory terminal report

ACT_ID=ACT-CLINEMM-HAA-04-03-C4-DISPATCH-IDENTITY-AND-USAGE-BINDING-01
TERMINAL_DISPOSITION=D2 HAA04_03_C4_IDENTITY_BINDING_PARTIAL
HAA04_03_OVERALL=D2
OPERATOR_POLICY=DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF
ENTRY_HEAD/TREE=ebdbda94d78b9925abe83881ba3920ccb21cd179 / 22a505e8abeb3ebafc36bd1600f54c97f01baf41
PREDECESSOR_CUSTODY_AND_PARENT_225_CONSERVATION=C3 source cd15409b0/64f6b338e present; C3 evidence root read-only; ACTUAL C3 SUBJECT fe77f46 tree 9cfbf276 (the quoted 7bace3ea tree does not match the actual commit); C3 FINAL e9f5b03 tree 4a3014cb not an ancestor (normal concurrent history); C1 evidence root absent, not fabricated; 225 parent Dafny obligations re-executed on this subject (176 + 49 verified, 0 errors; audit 0 findings).
ACTUAL_SELECTED_RUNTIME_DISPATCH_AND_EXPORT_AUTHORITY=SessionRuntime.createRuntimeHooks().beforeModel -> prepareMessagesForModelRequest (now forwarding ctx.preparationRequestId) -> prepareProviderMessagesForApi -> MessageBuilder.buildForApi -> AgentRuntime -> deterministic offline provider; TDP03_DISPATCH_ATTRIBUTION_SINK + real TWL binding resolver; prepareAutomaticIncidentExport -> writeAutomaticIncidentZip -> actual member readback.
PREPARATION_ID_PROPAGATION_GAP_GREEN_AND_ABLATION=GREEN: retained record.preparationRequestId === projection record.key.preparationRequestId; archive row preparationRequestId matches; ablation (forwarding removed) -> C4-REAL-1 RED, restored -> GREEN (2/2).
PHYSICAL_ATTEMPT_RETRY_RECEIPT_IDENTITY_AND_USAGE_BINDING=ONE certified physical attempt joined by exact identity; attempt usage bound (known/unknown) with cacheBasis=inclusive, basis=attempt, semantics=provider_reported; effective logical contribution stays null. RETRY two-physical-attempts and duplicate-receipt replay NOT exercised in this round.
ACTUAL_REFUSAL_AND_AFTER_SUBMIT_OUTCOME_WITNESSES=Incumbent tdp03c4 before-model STOP control re-executed in the affected suite run (0 provider dispatch, 0 logical invocations, 0 receipts). No NEW C4 refusal/after-submit witness; the archive binding for a refused preparation is `unjoined` by construction but was not separately exercised.
PROJECTION_MEASUREMENT_SCOPE_AND_RETENTION_NONINTERFERENCE=E2 scope unchanged from C3 (originalBytes 14000 -> projectedBytes 8000, stageExact, stageNet 6000); public profile OFF emits zero records while dispatching once; no extra builder call, no extra provider request; observation failure-isolated.
ACTUAL_ARCHIVE_READBACK_AND_DUPLICATE_UNKNOWN_CONTROLS=Actual ZIP round trip read back: 1 row in cache-evidence-projection-attribution.jsonl with preparationRequestId, stageNet 6000, dispatch.status=joined, 1 attempt with matching attemptId and usage; summary dispatchBinding counts joined=1, unjoined=0, unknown=0, certifiedAttempts=1, attemptsWithKnownUsage=1. Duplicate-receipt/unknown-usage/delayed-receipt archive controls NOT exercised this round.
FORMAL_COVERAGE_C3_A01_C1_I1_I3_I4_RELEVANT_FRAGMENTS=NOT DELIVERED (no new theorem for C3-A01, C1-I1/C4-B1, C1-I3/C4-B2, C1-I4/C4-B3); see formal-coverage.md. Only the 225 parent proofs were re-executed.
DAFNY_VERIFY_AUDIT_AND_NEGATIVE_DISCRIMINATORS=Dafny 4.11.0; 176 + 49 verified, 0 errors; audit 0 findings. No new formal mutants or negative discriminators.
EXECUTABLE_MODEL_TO_ACTUAL_RUNTIME_ARCHIVE_CORRESPONDENCE=NOT DELIVERED as a formal oracle. The EXECUTED correspondence is the real runtime-to-archive witness (C4-REAL-1) and the controlled ablation.
REMAINING_E3_SUPERSESSION_OR_OTHER_FORMAL_SCOPE=Unchanged: full E3 fresh/identical/append/replaced/model/scope-change comparator and supersession stress campaign remain NOT delivered; HAA04_03_OVERALL stays D2.
AFFECTED_TESTS_TYPECHECK_LINT_AND_ARTIFACT_GATES=57/57 PASS across the 4 affected suites (C4 witness 2, C3 witness 6, dogfood diagnostic profile 46, tdp03c4 3); core 20/20; SDK dist for @cline/shared and @cline/agents rebuilt and observed as required by the selected route. Extension typecheck and repository hygiene are host children.
HOST_LEDGER_SETTLEMENT=Children repository-hygiene and extension-typecheck (host-verified) plus root semantic attestation as an honest PARTIAL (D2) account.
SUBJECT_HEAD/TREE=cf91c683d0983f873691148d68211f6c8572fce1 / 558ffab5d55ca2219e9c334634136ab6bf08d4cd
FINAL_HEAD/TREE=evidence commit adding .factory/acts/ACT-CLINEMM-HAA-04-03-C4/.
EVIDENCE_ROOT_AND_SHA256_MANIFEST=.factory/acts/ACT-CLINEMM-HAA-04-03-C4/ (REPORT.md, formal-coverage.md, SHA256SUMS and the receipts enumerated above).
TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED
LIVE_QUALIFICATION=NOT_EXECUTED
VSIX_INSTALL=NOT_AUTHORIZED
PUSH=NOT_PERFORMED
NEXT_SINGLE_STEP=Deliver the W3 formal bridge proofs (C3-A01, C1-I1/C4-B1, C1-I3/C4-B2, C1-I4/C4-B3) with negative discriminators and a translated-oracle correspondence over the real TS decisions and emitted archive rows, and exercise the remaining W4 rows (retry two-physical-attempts + duplicate receipt replay, delayed/mismatched/conflicting receipts, unknown usage, observer disabled/fault non-interference) on the now-qualified identity binding.

