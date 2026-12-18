# ACT-CLINEMM-VTK-AA-01-C3-C2 — W2 correspondence matrix (authentic production seam)

Witness: `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c2.e01a-executor-witness.test.ts`
sha256 `9b4769f852817310d9cfccaa953ea17ce9928a8f33a884264923088f22ca492e`
Fresh run (`w2-rows.log` / `w-final-aa-suite.log`): 25/25 PASS EXIT=0; full affected AA
suites 6 files / 79 tests PASS EXIT=0.

Authentic seam: `AgentRuntime.run` → `requestToolApproval` →
`SdkInteractionCoordinator.handleRequestToolApproval` →
`buildSdkControllerEvaluateCommandToolApproval` →
`buildSdkControllerResolveHostAuthorization` (production-owned factory the Controller
constructor registers) → `buildSdkControllerPathAuthorityEvidence` /
`getCommandHostAuthorization` / `resolveSessionHostAuthorization` / `stripRequiresApproval`
/ `applySeatbeltAuthorityEnvelope` → coordinator branches → `AgentRuntime` consumption →
`prepared.tool.execute(...)` (COUNTED dispatch admission bound to `context.toolCallId`).

EVIDENCE CLASS: REAL_PRODUCTION_SEAM, NOT LIVE. Dispatch admission only; no OS process
launch, process completion or live extension claim.

| Row | Fresh receipt (test) | Observed | Outcome |
| --- | --- | --- | --- |
| P01 | E01-A + W1 M-CAUSAL | mode all over DEFAULT manual base; canonical roots/cwd + evidence; allow source=host_mode_safe_only_rule matchedRuleSource=host_safe_head_path; zero pending; ONE dispatch tc_e01a_read; late NO inert. Actual production-source M-CAUSAL killed | ESTABLISHED |
| P02 | P02-A | head/ls/cat/grep in real workspace: allow, one dispatch each, distinct toolCallIds, zero pending | ESTABLISHED |
| P03 | P03-A | requires_approval=true stripped; allow, one dispatch, zero pending | ESTABLISHED |
| P04 | P04-A/C-DENY-A; P04-B; P04-C | malformed cancel deny zero/ordinary YES inert; catastrophic `rm -rf /` under ALL downgraded ASK risk_hard_floor zero pre-dispatch; malformed run_commands ASK unknown_input zero. Hardened-plan `execution_plan_invalid` refusal path not driven | PARTIAL |
| P05 | P05-A; P05-A/P09-A; E01-A-NEG; E01-A-YES | pending with zero dispatch; NO settles rejected (canonical reason); YES one dispatch; NonAnswer keeps pending; settled rejection not revived | ESTABLISHED |
| P06 | C3 source exclusion + P04-A adjacent control | no production BlockedAsk/ESatisfy ingress exists (abstract-only); adjacent hard DENY under ALL with ordinary YES inert executed. Positive separate-authority correspondence not claimed | ABSTRACT_ONLY_EXCLUSION (declared) |
| P07 | P07-A | override ALL → manual → ALL at the seam: allow/1 dispatch, ASK pending/zero, allow/1 dispatch. Override store semantics proven at the seam, not the host settings/task-mode ingress UI path | PARTIAL |
| P08 | P08-A; P08-B/A2 | stale override bound to another task → manual ASK zero; epoch switch new sessionId → no carry; teardown clearActiveOverride → no resurrection | ESTABLISHED (at seam) |
| P09 | P05-A/P09-A; P09-B; P10-A | duplicate/late YES/NO after settled occurrence inert (false, no extra dispatch); at most one dispatch per occurrence | ESTABLISHED |
| P10 | P10-A | same command text twice → 2 dispatches, distinct identities | ESTABLISHED |
| P11 | P11-B | pre-dispatch revocation withdraws ALL for next occurrence (ASK, zero extra dispatch); completed dispatch not retroactively revoked | ESTABLISHED |
| P12 | — | background terminal observation/completion ingress followed by ordinary command NOT executed | NOT_ESTABLISHED |
| P13 | — | independent lawful pending conservation through unrelated authority/response/publication NOT executed (single-slot coordinator) | NOT_ESTABLISHED |
| P14 | P14-A; P14-B/C-PATH-MISSING; P14-C; A7-B | outside operand ASK zero; missing in-workspace operand ASK host_workspace_realpath_authority with operand resolvedRealPath null; symlink escape canonical realpath outside root ASK zero; expired persisted temp root dropped → outside ASK. Parser/plan faults and positive temporary-root grant not exercised | PARTIAL |
| P15 | — | committed host→view state/projection path NOT driven | NOT_ESTABLISHED |
| P16 | P16-A | fresh occurrence after rejection: new pending (2 cline messages), zero before YES, YES → one dispatch tc_p16a_second; no stale reply carry | ESTABLISHED |

## Auxiliary controls

| Control | Fresh receipt | Observed | Outcome |
| --- | --- | --- | --- |
| C-MANUAL-NO-OVERRIDE | E01-A-NEG | manual base, no override → ASK, pending, zero pre-response dispatch, NO → zero | ESTABLISHED |
| C-SAFE-ONLY | C-SAFE-ONLY-A | persisted safe-only (no override) → allow, one dispatch | ESTABLISHED |
| C-DENY | P04-A/C-DENY-A | hard DENY under ALL, zero dispatch, ordinary YES inert | ESTABLISHED |
| C-SEATBELT | C-SEATBELT | seatbelt-experimental + ALL → mandatorySeatbelt=true, source host_mode_all_seatbelt_required, mandatorySeatbeltExecution=true, one dispatch (no broadening of the lattice) | ESTABLISHED |
| C-PATH-MISSING | P14-B | real evidence operand binding null resolution, ASK, zero dispatch | ESTABLISHED |
| C-PATH-OUTSIDE | P14-A | outside operand under ALL → ASK, zero | ESTABLISHED |
| C-MKTEMP-EVIDENCE-SCOPE | C-MKTEMP-EVIDENCE-SCOPE | cancel path no eager mktemp evidence; explicit /usr/bin/mktemp binds host evidence | PARTIAL (positive temp-root transfer not exercised) |
| C-BASELINE | w-final-aa-suite.log | 6 files / 79 tests PASS EXIT=0; no pre-existing failing test observed | ESTABLISHED |

## A2 / A7

- A2 identity non-reuse/teardown: P08-B/A2 at the seam — epoch switch to a new session id
  yields override `none` (manual ASK, zero dispatch); `clearActiveOverride()` teardown does
  not resurrect the grant for the old identity. Production identity construction is the
  real `SessionAutoApprovalStore.getOverride` binding plus the live session id source;
  full host task switch/resume transition NOT driven → PARTIAL.
- A7 fact binding: E01-A and A7-B assert real canonical roots/cwd and per-operand evidence
  (`operand`, `resolvedRealPath`, `contained`, `reason`) bound to the occurrence; the
  adversarial expired persisted temporary-root case is dropped (stale fact cannot
  authorize). A substituted/favorable-evidence injection through production was NOT
  constructed → PARTIAL.

## Abstract-only exclusions

- BlockedAsk / ESatisfy (separate independently required operator authority): no
  production ingress discovered in the current source (consistent with C3). Declared
  ABSTRACT_ONLY_EXCLUSION, not a positive correspondence claim. Adjacent reachable
  refusal control: hard DENY under ALL with ordinary YES inert (P04-A/C-DENY-A).
- Residual revalidation and separate-authority satisfaction remain formal-model-only;
  no new separate-authority feature was implemented to fill a row.

