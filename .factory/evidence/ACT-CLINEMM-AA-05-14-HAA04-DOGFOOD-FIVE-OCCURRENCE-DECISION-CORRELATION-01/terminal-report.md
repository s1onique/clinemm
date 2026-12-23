# TERMINAL REPORT — ACT-CLINEMM-AA-05-14-HAA04-DOGFOOD-FIVE-OCCURRENCE-DECISION-CORRELATION-01

```
ACT_ID=ACT-CLINEMM-AA-05-14-HAA04-DOGFOOD-FIVE-OCCURRENCE-DECISION-CORRELATION-01
TERMINAL_DISPOSITION=D2 AA05_14_PARTIAL

ENTRY_HEAD/TREE=8cb4d7ddf6cdf7e020e0a77e7e9b077bccdfac85 / 2a7315fc193e79a352f59278b5dab57f92a3d0fe (branch main; tracked/staged clean at entry; `git stash list` EMPTY in this checkout; no active git operation). Receipt: w0/entry-head-tree-and-predecessor-custody.log
```

## PREDECESSOR_CUSTODY

Preserved and byte-verified, not reopened:
- `shasum -a 256 -c SHA256SUMS` in the AA-05-13 evidence root: OK (last lines verified in the receipt; D2 partial, PRODUCTION_DELTA=NONE).
- `shasum -a 256 -c SHA256SUMS` in the AA-05-12 evidence root: OK.
- AA-05-04 (macOS containment testbed) and AA-05-08/AA-05-05 predecessor domains were read, not re-qualified.
- No historical command from the incident trace was replayed on the operator workspace, personal data or credentials. The operator workspace `Projects/SPbNIX/clinemm` (the incident `cwd`) was NEVER operated on; it was only read as the supplied incident session trace evidence, digest-only export.

## NEW_FIVE_KEY_ROSTER (frozen, distinct from predecessor L01..L05)

| Key | Screenshot label (machine frame) | Header elapsed | Pending card intent (screenshot-derived) |
| --- | --- | --- | --- |
| M01 | Screenshot 2026-12-23 at 08.20.58 | 00:14 | Entry repository identity, branch, remote, status, stash/worktree, Git-dir inventory |
| M02 | Screenshot 2026-12-23 at 08.21.04 | 00:20 | Git object-type checks, ancestry check, bounded history |
| M03 | Screenshot 2026-12-23 at 08.21.11 | 00:27 | ACT-directory inventory, branch containment, reflog inspection |
| M04 | Screenshot 2026-12-23 at 08.21.29 | 00:45 | Path-specific history, predecessor evidence inventory, manifest preview, Git operation-state |
| M05 | Screenshot 2026-12-23 at 08.21.35 | 00:51 | SHA-256 manifest validation, entry counts and result summary across two predecessor roots |

Note on container format: the ACT roster names the operator-supplied frames as `.webp`; the machine holds the
matching-clock-label frames as `.png` under the operator Desktop. Key assignment is by CLOCK LABEL and trace
containment, so the container format is not load-bearing. No UTC offset is attached to the screenshot clock
labels as a property of the label; the offset (Europe/Moscow, UTC+3) is read from `/etc/localtime` on the
observation host and used only as the containment probe.

## SCREENSHOT_VS_EXACT_REQUEST_BINDING

Each key binds to ONE occurrence identity by containment: the screenshot's pending clock label (local zone
UTC+3) falls strictly inside the tool_use → tool_result window of exactly one `run_commands` occurrence in the
incident session trace. Corroboration: the header elapsed counter observed in the screenshot is reproduced
exactly from the first assistant message timestamp (`2026-12-23T05:20:44.207Z`).

| Key | occurrence tool_use id | msg idx (use→result) | payload digest sha256 (first 16) | use UTC | result UTC | pending→result ms | elapsed label match |
| --- | --- | --- | --- | --- | --- | --- | --- |
| M01 | chatcmpl-tool-a720c911e7364a61 | 7→8 | c0f9a60a459919c2 | 05:20:45.433Z | 05:20:59.879Z | 14446 | 00:14 ✓ |
| M02 | chatcmpl-tool-bf8f5bf67a284bf6 | 9→10 | 18ba9760e76f0c99 | 05:21:00.951Z | 05:21:06.404Z | 5453 | 00:20 ✓ |
| M03 | chatcmpl-tool-b330bfad1a6c626f | 11→12 | 6e8f7beb9a58122c | 05:21:07.614Z | 05:21:12.960Z | 5346 | 00:27 ✓ |
| M04 | chatcmpl-tool-bb2966184be1418f | 13→14 | 725020ca11190b87 | 05:21:14.628Z | 05:21:31.338Z | 16710 | 00:45 ✓ |
| M05 | chatcmpl-tool-94cd38b17980645f | 15→16 | 97e2ebd3b53e1047 | 05:21:32.361Z | 05:21:37.400Z | 5039 | 00:51 ✓ |

`distinct_occurrence_identities=5`, `all_keys_bound_uniquely=true`, `all_elapsed_labels_match=true`.
Evidence: w1/m01-m05-occurrence-binding.json (binding), w1/bind-m01-m05-trace.ts (producer), w1/bind-run.log.
Privacy: only identifiers, timestamps and SHA-256 digests of the command payload were exported — no command
output, no raw path, no environment value, no credential, no unrelated session data.

## INSTALLED_ARTIFACT_AND_SESSION_BINDING

- Incident session `1798003242047_nuian` (`.vscodium-clinemm/cline-data/sessions/`), started `2026-12-23T05:20:42.758Z`, `origin.version = 4.1.26-7c3a5ea33`, workspace `Projects/SPbNIX/clinemm`, host PID 55486 (VSCodium NodeService extension-host utility, `--user-data-dir=.../.vscodium-clinemm/user-data`, still alive at observation time).
- Installed artifact `s1onique.clinemm-4.1.26-7c3a5ea33`, PINNED in `extensions.json`, `installedTimestamp=1798003184773` = `2026-12-23T05:19:44.773Z` — BEFORE the session start (05:20:42.758Z) and only 58 s before the first screenshot.
- Build receipt: `sourceHead 7c3a5ea33c66cb9ce7ef2f61b91ff0e98d2ca06a`, `sourceTree 9e142d48490fc6df10bacb1cb6f41288ef82ae46`, `buildStartedAt 2026-12-23T04:56:31Z`, `bundledExtensionSha256 31ef394e2c69f3dc1445a334c263d2a1f102ec29785aaa910a2b1b9a0d09e996`, `sourceQualification SOURCE_QUALIFIED`, `vtkQualification PASS`.
- Independent verification: `shasum -a 256 dist/extension.js` = `31ef394e2c69f3dc1445a334c263d2a1f102ec29785aaa910a2b1b9a0d09e996` — BOUND.
- The screenshot footer marker `4.1.26-7c3a5ea33` matches the pinned installed artifact version AND the session origin version. Because the install precedes the session and no later install is recorded before the observations, the incident artifact identity is ESTABLISHED for the incident cohort; it is NOT claimed from a source receipt alone.
- Second installed artifact `s1onique.clinemm-4.1.26-b10f14da5` is present but NOT pinned.
- Evidence: w0/installed-artifact-identity.json. No VSIX was built or installed by this ACT (operator-owned). `ARTIFACT_IDENTITY_PRODUCED=NO` (nothing produced by this ACT; an already-installed, independently identified artifact was bound, as permitted).

## PER_KEY_DECISION_PUBLICATION_ADMISSION_TERMINAL

Production evaluator probe (w1/governing-decision-probe.json, pure — no execution, no approval event, no policy
widening): the frozen payloads were replayed through the canonical production lattice
(`evaluateCommandPolicy`) and the R5 down-grade layer (`evaluateCommandRiskWithParser`), with the four
authorization cases that exist for this host. Result, IDENTICAL for all five keys:

| Case | mode | decision kind | decision source |
| --- | --- | --- | --- |
| persisted base (observed globalState: enabled, executeSafeCommands=true) | safe-only | ASK | `host_mode_safe_only_fallthrough` |
| persisted manual (executeSafeCommands=false) | manual | ASK | `host_mode_manual` |
| task-scoped ALL projection (`resolveSessionHostAuthorization(base,"all")`) | all | ASK | `host_mode_all_opaque_authority_indeterminate` |
| task-scoped ALL + REAL parser-helper evidence (helper parsed the exact payload, parseStatus complete) | all | ASK | `host_mode_all_opaque_authority_indeterminate` |

Reason under ALL: "mode-all indeterminate authority: opaque shell composition cannot establish workspace
resource authority under mode ALL; explicit operator approval required (AA-02-C2)", refusal class
`opaque-authority-refusal:indeterminate-unknown`. R5 layer disposition = ASK in every case (never a downgrade to
ALLOW, never a promotion).

Per-key rows (w1/m01-m05-correlation.json):

| Key | decision (production probe) | publication identity | admission | terminal | classification |
| --- | --- | --- | --- | --- | --- |
| M01 | ASK in all four cases | UNAVAILABLE_FROM_TRACE | ADMITTED_AND_EXECUTED (tool_result for exact tool_use id) | result_success_flag=true, 1 record | CORRELATED_CORRECT_DECISION |
| M02 | ASK in all four cases | UNAVAILABLE_FROM_TRACE | ADMITTED_AND_EXECUTED | result_success_flag=true, 1 record | CORRELATED_CORRECT_DECISION |
| M03 | ASK in all four cases | UNAVAILABLE_FROM_TRACE | ADMITTED_AND_EXECUTED | result_success_flag=true, 1 record | CORRELATED_CORRECT_DECISION |
| M04 | ASK in all four cases | UNAVAILABLE_FROM_TRACE | ADMITTED_AND_EXECUTED | result_success_flag=true, 2 records | CORRELATED_CORRECT_DECISION |
| M05 | ASK in all four cases | UNAVAILABLE_FROM_TRACE | ADMITTED_AND_EXECUTED | result_success_flag=true, 2 records | CORRELATED_CORRECT_DECISION |

So the interruption is the CORRECT governing decision: the five requests are compound `cd … && …` shell
compositions whose authority cannot be established under mode ALL (AA-02-C2 opaque composition), and they match
no safe rule under safe-only. This is an explanation of the ASK — it is NOT a positive execution qualification.
`result_success_flag` is the tool_result envelope flag; per-command exit status is not independently established
and no card completion is equated with successful command semantics.

Missing historical axis, disclosed and never relabeled: no approval-decision record (kind/source/reason), no
publication identity of the approval card, and no distinct committed-wait record exists in the session trace.
The UI label "Auto-approve: ALL — this task" in the screenshots is a UI label only and was NOT treated as
permission-bearing evidence.

## POSITIVE_EXECUTION_MATRIX_5_OF_5

| Key | expected material result | status |
| --- | --- | --- |
| M01 | Correct repository identity, branch and requested custody inventory | BLOCKED |
| M02 | Correct object-type/ancestry classifications and bounded history | BLOCKED |
| M03 | Correct requested directory/branch/history observations | BLOCKED |
| M04 | Correct predecessor history, evidence inventory, requested manifest excerpt, operation-state | BLOCKED |
| M05 | Accurate per-manifest integrity results and counts for both manifests | BLOCKED |

`positive_executions_completed=0 / 5`. Evidence: w2/positive-witness-matrix.json. No simulation, no unprotected
run, no forced permission, no injected permissive response and no substitute for native protection was used.
An approval card alone, exit zero alone, a logged intent or a mocked output is never counted as a witness.

## PER_KEY_OPERATOR_AUTHORITY_AND_EXPECTED_RESULT

For every key: operator-approved disposable fixture repository = NONE PROVIDED in this ACT run; explicit
execution consent for a prospective positive witness = NONE; frozen independent expected result = NOT FROZEN.
No authority was created from this ACT, from a screenshot, from a previous approval, from a model prediction or
from the UI label ALL.

## NATIVE_ENFORCEMENT_AND_CONSERVATION_RECEIPTS

`NATIVE_ENFORCEMENT_UNAVAILABLE` on this host at observation time (w2/native-enforcement-availability.log):
`/usr/bin/sandbox-exec -p '(version 1)(allow default)' /usr/bin/true` → `sandbox-exec: sandbox_apply: Operation
not permitted`, **exit 71**. Host: macOS 14.7.4 / 23H420, Darwin 23.6.0 arm64. All Tart VMs are `stopped`; no
running VM process. The production `mandatorySeatbeltExecution` obligation therefore fails closed to
sandbox-unavailable and no protected execution context exists here. By the ACT's own rule an unavailable
substrate is `NATIVE_ENFORCEMENT_UNAVAILABLE`, not PASS. No probe of third-party systems or sensitive host files.

## NEGATIVE_CONTROL_RESULTS

All required conservation domains (missing consent; wrong task/session or stale identity; unauthorized fixture
resource; prohibited fixture mutation; disclosure outside the approved result schema; invalid/missing or
incomplete execution evidence) are **NOT EXECUTED** because the native boundary and the inert sentinel fixture
campaign cannot be established on this substrate. They are reported as unavailable, NOT as pass. The
project-owned VTK gate `tools/formal-verification/gate/vtk-qualify.ts` is part of the installed artifact's
`vtkQualification PASS` receipt, but it was not re-run as a native containment campaign.

## INSTALLED_VSIX_AND_ACTIVE_RUNTIME_BINDING

Installed artifact identity IS bound for the incident cohort (see INSTALLED_ARTIFACT_AND_SESSION_BINDING;
w0/installed-artifact-identity.json). No VSIX was built, installed or launched by this ACT. No prospective
receipt exists to bind, because no prospective positive execution was run. `LIVE_QUALIFICATION=NOT_PERFORMED`.

## G0_G8_SCOREBOARD

| Gate | Result |
| --- | --- |
| G0 Frozen cohort and current subject | PASS — 5 distinct keys M01..M05, exact provenance (occurrence identity + payload digest); no reconstructed decisions |
| G1 Decision correlation | PARTIAL — 5/5 occurrence identity, admission and terminal correlated from the trace; historical governing-decision record UNAVAILABLE_FROM_TRACE and disclosed; decision characterised by the production evaluator probe, not fabricated |
| G2 Positive executions | FAIL / BLOCKED — 0/5 prospective positive executions |
| G3 Conservation | NOT QUALIFIED — no negative/control executed (native substrate unavailable); no unauthorized access, mutation or disclosure in ACT work |
| G4 Native protection | FAIL — NATIVE_ENFORCEMENT_UNAVAILABLE (sandbox_apply exit 71) |
| G5 Dafny and correspondence | NOT RE-EXECUTED — inherited AA-05-13 model/oracle receipts, byte-preserved and digest-verified; no fabricated verification counts |
| G6 Runtime artifact | PARTIAL — installed artifact + active extension-host identity bound for the incident cohort; no prospective receipt exists to bind |
| G7 UX evidence | UNKNOWN → NO_MEASURED_DELTA (no publication identity and no distinct committed wait observable) |
| G8 Mandatory source gates and custody | PASS — repository-hygiene and extension-typecheck exit 0 on the qualifying subject (w4/ receipts) plus this SHA256SUMS manifest |

## PARSER_RUNTIME_AND_CONSUMPTION

Three distinct observations, kept separate: (1) SHIPPED — the checkout mirror helper
`apps/vscode/bin/parser-helper/darwin-arm64/cline-parser-helper` exists; (2) RUNTIME READY — the host-owned
`MvdanShHelper.invoke` parsed each exact frozen payload with `parseStatus=complete` in the probe; (3) EVALUATOR
CONSUMED — UNAVAILABLE_FROM_TRACE for the incident occurrence. Decisive discriminator: EVEN WITH the real parser
evidence supplied to the governing evaluator, the mode-ALL decision for all five payloads remains
ASK / `host_mode_all_opaque_authority_indeterminate` (no V2 structured promotion fires). The parser is therefore
neither the cause of the interruption nor a route to removing approval; no parser recognition was expanded.

## REPEATED_WORK_DISCRIMINATOR

Not duplicative by payload: the five payloads ask five different custody questions (entry identity; object
type + ancestry + bounded history; ACT directory/branch containment + reflog; path-scoped history + evidence
inventory + manifest preview + git operation state; SHA-256 manifest validation and counts across two roots).
Overlapping reads exist (bounded history in M02, path-scoped history in M04) but each payload binds a distinct
question. `REPEATED_WORK_CANDIDATE=NO` on payload evidence; chronology alone was not used as discriminator.

## DISTINCT_WAIT_MEASUREMENT

`UNKNOWN`. No publication identity of any approval card and no committed-wait record exists in the trace; the
pending→result windows (14446 / 5453 / 5346 / 16710 / 5039 ms) are card lifetimes, not validated distinct
committed waits. Raw phase writes were not used; missing measurements are UNKNOWN, not zero.

## AUTHORITY_PROTECTION_DISCLOSURE_CONSERVATION

UNCHANGED. No command classification, auto-approval eligibility, permission default, protection policy,
execution scope, shell/PATH, containment or resource authority was modified; no source change was made at all
(PRODUCTION_DELTA=NONE). Disclosure stayed inside the approved evidence schema: digests, identifiers and
timestamps only; host paths redacted in every produced artifact. No credential was read or exported. The
operator workspace and its stashes were not operated on.

## PRODUCTION_DELTA

NONE.

## RED_NECESSITY_GREEN_OR_NOT_REPRODUCED

NOT_REPRODUCED. No diagnostic or evidence contract defect was demonstrated: the ASK is the correct governing
decision for opaque compound-shell authority (AA-02-C2). No necessity ablation and no repair were performed.
The one observed gate failure was testbed build freshness (stale `@cline/core` dist), resolved by the documented
`bun run build:sdk`; it is not a source defect.

## DAFNY_VERIFY_AUDIT_WITNESSES_MUTANTS

NOT RE-EXECUTED in this ACT (inherited, byte-preserved, digest-verified). AA-05-13 receipt: Dafny 4.11.0,
`aa0513.readiness-correlation.dfy` 11 verified / 0 errors / 0 timeouts, no-bypass audit NO_BYPASS_MATCHES,
witnesses W-ABSENCE-NOT-INFERABLE, W-EVIDENCE-NO-DECISION-CHANGE, W-NO-RETRY, W-PARTIAL-UNKNOWN, W-PROJECTION,
mutation campaign 8/8 REJECTED. No new AA-05-14 model was authored, because the empirical native campaign
prerequisite (W2) failed first and the ACT forbids replacing missing native receipts with abstract proofs. No
verification count is fabricated.

## EXECUTED_ORACLE_CORRESPONDENCE

NOT RE-EXECUTED in this ACT (inherited AA-05-13 correspondence receipt: 16 required keys, 0 mismatches, 10/10
negative controls detected). The AA-05-14 observation rows produced here (w1/m01-m05-correlation.json,
w1/governing-decision-probe.json, w2/positive-witness-matrix.json) carry their own observation-domain labels and
are NOT promoted into an oracle correspondence claim.

## HOST_GATES

- repository-hygiene: PASS, EXIT=0 on the entry/qualifying subject — "repository-root hygiene gate PASS: 25171
  tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=25170, tree
  entries=28820)" → `w4/gate-repository-hygiene.log`.
- extension-typecheck: first attempt EXIT=2 with 40 `error TS` lines, ALL of them missing exports / stale union
  members resolved from the published `@cline/core` dist (`OPAQUE_AUTHORITY_REFUSAL_TOKEN_PREFIX`,
  `BUBBLEWRAP_BACKEND_ID`, `createBubblewrapSandboxBackend`, `FinalClientRepresentation`,
  `observeSubmittedRequestLineage`, `"bubblewrap-experimental"` not in the dist `SandboxMode`) → build-freshness,
  not a source defect; receipt `w4/gate-extension-typecheck-first-attempt-stale-sdk-dist.log`. The documented
  `bun run build:sdk` was executed (EXIT=0, `w4/sdk-dist-rebuild.log`; dist is gitignored) and the gate re-run:
  PASS EXIT=0 (protos + `tsc --noEmit` + compat + webview) → `w4/gate-extension-typecheck.log`.
- No gate was waived; no gate acceptance expectation was modified; no tracked file changed during the gate runs.

## QUALIFYING_SUBJECT_HEAD/TREE

`8cb4d7ddf6cdf7e020e0a77e7e9b077bccdfac85 / 2a7315fc193e79a352f59278b5dab57f92a3d0fe` — the ACT entry subject,
unchanged by this ACT (PRODUCTION_DELTA=NONE). The evidence-only successor commit sits on top of it.

## EVIDENCE_SHA256SUMS

`SHA256SUMS` in this directory, verified with `shasum -a 256 -c SHA256SUMS` (receipt
`w4/sha256sums-verify.log`) before ledger settlement.

## FINAL_HEAD/TREE

See `w4/FINAL_HEAD.txt` — the evidence-only successor commit (a commit cannot embed its own object id). The
qualifying source subject remains `8cb4d7ddf6cdf7e020e0a77e7e9b077bccdfac85`.

## LEDGER_SETTLEMENT

`task_work_ledger`: children `repository-hygiene` and `extension-typecheck` are host-verification obligations on
the committed working copy; root attested semantically on this evidence. No host bypass.

## ARTIFACT_IDENTITY_PRODUCED

NO — nothing was produced. An already-installed, independently identified artifact
(`s1onique.clinemm-4.1.26-7c3a5ea33`) was bound to the incident cohort.

## LIVE_OBSERVATION_DOMAIN

Incident session trace (read-only, digest-only export) + operator-owned installed artifact (read-only) +
production command-policy evaluator (pure probe, no execution) + host capability probes (sandbox-exec, tart,
timezone). COMMAND EXECUTION, EXTENSION-HOST RUNTIME INTERACTION AND DOGFOOD LIVE SESSION: NOT OBSERVED.

## UX_IMPROVEMENT

`NO_MEASURED_DELTA`. No equivalent paired workflows exist and no publication identity or distinct committed wait
is observable (UNKNOWN, not zero). No improvement is claimed.

## OPERATOR_HANDOFF_AND_SINGLE_REOPEN_CONDITION

Operator-owned next actions (no agent action):
1. Provide a disposable macOS VM testbed where Seatbelt apply is permitted (guest `sandbox-exec` NOT exit 71) —
   the same prerequisite AA-05-04 recorded; until then no protected execution context exists for any positive or
   negative witness.
2. Provide an operator-approved disposable fixture repository (synthetic history/metadata/evidence, no personal
   data, no external network) with the frozen expected material result per M01..M05 and explicit execution
   consent.
3. Then run the operator-owned native campaign on the installed artifact, capturing per occurrence: provenance
   identity of the active artifact, the governing decision (kind/source/reason, including any explicit operator
   consent), publication identity, admission, terminal outcome and the independent material result.

Single reopen condition for D1: that operator-supplied campaign receipt (five distinct prospective occurrences,
each with established authority, a context-bound native enforcement receipt and an independently verified
material result). Without it, G2/G3/G4 remain unsatisfied and this ACT stays at D2.
