# TERMINAL REPORT — ACT-CLINEMM-AA-05-12-CCC-DOGFOOD-FIVE-OCCURRENCE-WORKLOAD-QUALIFICATION-01

ACT_ID=ACT-CLINEMM-AA-05-12-CCC-DOGFOOD-FIVE-OCCURRENCE-WORKLOAD-QUALIFICATION-01

TERMINAL_DISPOSITION=D2 AA05_12_QUALIFICATION_PARTIAL

The five frozen keys L01..L05 are accounted for with the exact recovered request
bytes, an executed REAL-incumbent causal discriminator, an additive Dafny model
(16 verified / 0 errors) with a compiled executable correspondence oracle
(13/13 required keys matched, 8/8 negative controls detected) and green host
gates. D2 rather than D1 because the complete EQUIVALENT EXECUTED pair is NOT
established: the benign baseline command cannot execute through the actual
incumbent protected execution path on this host (macOS Seatbelt substrate
unavailable → `spawn_failed`) ⇒ WORKFLOW_UNQUALIFIED / NO_MEASURED_DELTA.

ENTRY_HEAD/TREE=1441e0415561154188ffd3793babb31ce384cb12 / 2840b1e67301adb974352b1fff05f579e74b4286 (clean, branch main, clinemm-fourth). Protected stashes and unrelated untracked work untouched. No reset/fetch/pull/push/merge/packaging/activation.

PREDECESSOR_AND_INCIDENT_CUSTODY=Predecessor model digests re-verified at entry (unchanged): `aa0511c4.bounded-transform-eligibility.dfy` sha256 aa00999f294a6c238f2b2226f0eaed86a1b6be78a28f1ca61fb99940dcff64c4; `aa0511c1.context-correspondence.dfy` bd5c5c9221172eb09ee74c63dbbef64bc424232735f3625d6a2934532e7e6443; `aa0511c4.correspondence-check.ts` b86afe4479282c24ed096001dd77c503520a5f7e317c05518ce0901229a031b5. C4 pure JSON contract and C6 honest D2 preserved unchanged. Incident evidence recovered from operator session `1797998821240_hvz5w` (CCC-01-C4 session, cwd SPbNIX/clinemm) — only bounded relevant fields captured (w0/incident-session-tool-calls.json). No historical shell command was replayed against the operator workspace/home/credentials.

FIVE_KEY_ROSTER_AND_EXACT_OCCURRENCE_DENOMINATOR=5 keys L01..L05 = exactly 5 occurrences across 4 distinct workload families (L04 and L05 are two separate occurrences of the same test family — distinct requests, distinct tail limits). Frozen roster: w0/five-key-incident-roster.json. Screenshot descriptions are labelled SCREENSHOT_DERIVED_DESCRIPTION_NOT_EXACT_SHELL_BYTES; the exact submitted command bytes were recovered from the session transcript tool_use inputs (OPERATOR_SUPPLIED_SESSION_TRANSCRIPT_TOOL_USE_INPUT).

INSTALLED_ARTIFACT_AND_ACTUAL_CONTEXT_OR_UNAVAILABLE=Session metadata records sessionHistoryOrigin version 4.1.26-b10f14da5, provider openai-compatible, model deepseek-v4.1-flash; VSIX artifact identity UNAVAILABLE_FROM_TRACE. Effective task context, active owner/grant identity, governing decision kind/source/reason, publication identity and containment receipt are UNAVAILABLE_FROM_TRACE for all five occurrences (the messages carry no approval metadata; the Pending card and the ALL label are live UI evidence, not a governing decision record). Historical outcome is observable from the tool_result: all five occurrences were admitted and executed (success=true). L03 additionally observed `bun not found` / `node not found` from `which -a bun node` — a readiness/lookup outcome separate from the ASK.

L01_L02_L03_L04_L05_DECISIONS_REASONS_AND_OUTCOMES=
- L01 (workspace tsconfig/vitest inspection, 4 commands): GENUINE_CONSENT_REQUIRED for the shell form (real incumbent decision ask / host_mode_manual under read consent; ask / host_workspace_realpath_authority under ALL with no host realpath evidence supplied). Existing authorized structural equivalent EXISTS and was EXECUTED: `read_files` under read consent → 0 publications, admitted, 1 executor invocation, bytes identical. Baseline protected shell attempt → spawn_failed (RUNTIME_OR_CONTAINMENT_UNAVAILABLE) ⇒ no complete matched pair.
- L02 (shasum manifests, evidence roots, git log/diff, 5 commands): GENUINE_CONSENT_REQUIRED (ask/host_mode_manual under read consent; under ALL 4 ask/host_mode_all_opaque_authority_indeterminate + 1 allow/host_mode_all for `git diff --stat`). Directory transitions and pipelines interpreted AS SUBMITTED. No parser-fidelity defect demonstrated; the trusted V2 parser helper binary is absent from this checkout so V2 promotion is dormant (fail-closed). Manifest bytes confer no resource authority; C2 native-integrity fail-closed unchanged.
- L03 (bun/node discovery + external locations + workspace metadata, 3 commands): GENUINE_CONSENT_REQUIRED (external/home discovery is outside workspace-scoped authority) AND TOOLCHAIN_READINESS_FAILURE (observed `bun not found`/`node not found`; AA-05-08 half-path yields reportedFailure=OTHER_COMMAND_FAILURE, readiness=UNKNOWN, no permission-bearing field). Readiness is separate from authorization; no PATH change, no home scan, no toolchain change implemented.
- L04 (focused CCC-01-C4 vitest run with PATH adjustment, 1 command): GENUINE_CONSENT_REQUIRED — test execution is execution of code, not metadata inspection; ask/host_mode_manual and ask/host_mode_all_opaque_authority_indeterminate; normal operator consent and containment preserved; no automatic download or environment mutation; protected path unavailable (spawn_failed).
- L05 (same focused test rerun, tail -90, 1 command): GENUINE_CONSENT_REQUIRED — a separate occurrence/revision; a previous execution or approval does not establish current authority (model T2). Same blocked protected path.

REUSED_CAPABILITIES_AND_ACTUAL_CAUSAL_DISCRIMINATOR=Reused incumbents only: the REAL command evaluator `getCommandHostAuthorization` + `resolveSessionHostAuthorization` + `evaluateCommandToolApproval`; `SdkInteractionCoordinator` + `SdkMessageCoordinator` + `createTaskProxy`; `CommandJobManager` (protected baseline attempt); `deriveToolchainFailureDiagnostic` (AA-05-08); the `read_files` executor via `@cline/core`; the C4 `inspect_json` contract untouched. The discriminator witness `apps/vscode/src/sdk/aa0512.five-occurrence.workload.witness.test.ts` (11/11 PASS) reads the frozen roster and records the evaluator's OWN decision per recovered command under two frozen contexts. No stub replaced the evaluator; no initial ASK was forced.

PRODUCTION_DELTA_OR_NONE=NONE. No RED (no implementation-contract defect) was established, so no production source change was made. Retained incumbent behavior.

MATCHED_WORKFLOW_RESULTS_AND_APPROVAL_PUBLICATIONS=Baseline (run_commands via the real evaluator + coordinator): publications=1 per key per context (10/10 key×context rows), rawAwaitingApprovalPhaseWrites=2 per row, admitted=false under reject settlement. Structural read route: publications=0, admitted=true, executorInvocations=1, bytesMatch=true. No complete EQUIVALENT EXECUTED pair (baseline blocked) ⇒ NO_MEASURED_DELTA; no strict-decrease claim; no friction-improvement claim. Zero-unnecessary-publication target not claimed from these screenshots.

RAW_PHASE_WRITES_DISTINCT_WAITS_ACTUAL_ADMISSIONS_TERMINALS=Raw phase writes and committed waits are reported distinctly: rawAwaitingApprovalPhaseWrites counted; distinctCommittedWaits=UNKNOWN everywhere (setTurnPhase carries no occurrence identity) and never treated as zero. Baseline attempts terminate `spawn_failed` with no material result; the structural read terminal is complete with real bytes. An approval promise resolution is a decision, not an admission or terminal.

AUTHORITY_PROTECTION_AND_NEGATIVE_CONTROLS=Unavailable/absent authority (N2 no read consent), out-of-scope resource (N1 /etc/passwd), invalid request (N3 empty command) all fail closed with approved=false. Model theorems T3..T6 (out-of-scope, read-consent, opaque, missing realpath never approved) verified. Comparator negative controls 8/8 DETECTED: missing key, extra key, duplicate key, context mismatch, occurrence-identity mismatch (L04/L05), result conflation, publication conflation, readiness promotion.

DAFNY_PROOF_AUDIT_WITNESSES_MUTANTS=Dafny 4.11.0 on the exact subject: new additive `aa0512.five-occurrence-workload.dfy` 16 verified / 0 errors; predecessor `aa0511c4.bounded-transform-eligibility.dfy` re-verified 36 verified / 0 errors (w3/formal-verify.log, w3/formal-verify-predecessor.log). Static no-bypass audit: NO_BYPASS_MATCHES (w3/no-bypass-audit.log). Theorem roster T1..T10, witness roster incl. Witness_AllowAll, Witness_ReadConsentAlwaysAsks, Witness_OpaqueAsksUnderAll, Witness_PathWithoutRealpathAsks, Witness_OutOfScopeNeverApproved, Witness_ReadToolEligiblePublishesNothing. Mutation campaign 8/8 REJECTED (w3/mutants.log, w3/mutants/*.dfy), base re-verifies 16/0. Model-only vs observable production facts distinguished.

EXECUTED_ORACLE_CORRESPONDENCE_AND_SENSITIVITY=PASS. Oracle harness `aa0512.correspondence-harness.dfy` compiled and executed (`dafny translate py --include-runtime` → python3) → 14 rows (13 required + 1 model-only W-ALLOW-ALL). Independent production observation from the W1 witness (w1/observed-rows.json). Comparator `aa0512.correspondence-check.ts`: required_keys=13 checked=13 missing=[] extra=[] duplicates=[] mismatch_count=0; 8/8 negative controls DETECTED; verdict AA0512_CORRESPONDENCE=PASS (w3/correspondence-receipt.json, w3/correspondence-run.log).

FROZEN_RELEVANT_REGRESSIONS_AND_SOURCE_GATE_RECEIPTS=AA-05-11-C6 witness 11 tests + AA-05-11-C4 witness 10 tests = 21 passed (w4/frozen-predecessor-witnesses.log). AA-05-05 parser corpus correspondence + corpus baseline/v1-contract: 3 files / 60 tests passed (w4/frozen-parser-corpus.log; 107-row explicit enumeration not re-opened — predecessor receipt binding reused). repository-hygiene PASS (25035 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths; w4/gate-repository-hygiene.log EXIT=0). extension-typecheck PASS (tsc full + compat + webview rc=0; w4/gate-extension-typecheck.log), re-run on the committed subject below.

QUALIFYING_SUBJECT_HEAD/TREE=see w4/FINAL_HEAD.txt (recorded by the commit; no predicted identity).

EVIDENCE_SHA256SUMS_VERIFICATION=SHA256SUMS in this directory, verified with `shasum -a 256 -c SHA256SUMS` (w4/sha256sums-verify.log) before ledger settlement.

FINAL_HEAD/TREE=see w4/FINAL_HEAD.txt.

LEDGER_SETTLEMENT=task_work_ledger: children repository-hygiene + extension-typecheck host-verified; root semantic attestation.

ARTIFACT_IDENTITY=NOT_PRODUCED

LIVE_QUALIFICATION=NOT_PERFORMED

OS_ENFORCEMENT_QUALIFICATION=NOT_PERFORMED

REMAINING_SCOPE_AND_SINGLE_REOPEN_CONDITION=No production change, no authorization-scope change, no new execution capability. Single reopen condition: run the W1 witness on a host where the incumbent protected command execution path can execute (Seatbelt substrate available) to establish a complete EQUIVALENT EXECUTED pair and measure the approval-publication delta; separately, the V2 parser helper absence (dormant fail-closed) and the AA-05-01/AA-05-06..09 predecessor receipts remain reused rather than freshly re-executed.

After source handoff: STOP. Operator owns packaging/installation and live dogfooding.
