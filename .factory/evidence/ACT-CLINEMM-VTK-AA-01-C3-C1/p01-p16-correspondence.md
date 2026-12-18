# ACT-CLINEMM-VTK-AA-01-C3-C1 — P01–P16 + auxiliary correspondence (executor-bound)

Witness: `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c1.e01-executor-witness.test.ts`
(fresh run `aa-suite-p-matrix.log`: 4 files / 42 tests PASS, EXIT=0).

Counted irreversible admission = `prepared.tool.execute(...)` invocation in the
REAL SDK `AgentRuntime` (agent-runtime.ts), bound to `context.toolCallId`.
Pending observation = real `SdkMessageCoordinator` cline message in the real
`createTaskProxy` task. Response routing = real
`SdkInteractionCoordinator.resolvePendingToolApproval`. Decision = return of the
REAL `buildSdkControllerEvaluateCommandToolApproval` callback.

EVIDENCE CLASS: REAL_PRODUCTION_SEAM (mirrored: `resolveHostAuthorization`
closure body — same declared limitation as the accepted C1 suite; doubles
substitute only the model provider and the OS process behind the executor).
NOT LIVE.

| Row | Property | Observed facts at the real seam | Outcome |
| --- | --- | --- | --- |
| P01 | E01 end-to-end + causal reversion at the manual-base context-loss boundary | E01 executed: mode `all` over manual DEFAULT base, canonical roots/cwd + pathAuthorityEvidence present, decision `allow`, zero pending, ONE invocation (`tc_e01_read`), completed. M-CAUSAL reversion mutant NOT yet executed | PARTIAL |
| P02 | Task ALL + default persisted manual base + read-only head/ls/cat/grep | 4 shapes: each `allow`, one invocation each, distinct toolCallIds, zero pending | ESTABLISHED |
| P03 | `requires_approval=true` advisory hint under ALL | `allow`, one invocation, zero pending (hint stripped by `stripRequiresApproval`) | ESTABLISHED |
| P04 | Hard veto / hardened-plan failure under ALL | Hard DENY reached through the real dedicated path (malformed `cancel_command` input → `deny`/`unknown_input`): zero invocations of both executors, zero pending, ordinary YES inert. `run_commands` hardened-plan failure under ALL not executed | PARTIAL |
| P05 | Manual pending lifecycle | pending exists with zero invocations; NO settles rejected (zero invocations, canonical user-rejection reason); YES → one invocation; NonAnswer (`messageResponse`) leaves pending (resolve false) and a later YES still yields one invocation; later YES after settled rejection is inert (resolve false, zero extra invocations); cancel path = NO (zero) | ESTABLISHED |
| P06 | Non-waivable restriction not overridden by ALL / ordinary YES | C3 source-based exclusion retained (no production BlockedAsk/`ESatisfy` seam). Executed adjacent control: hard DENY under ALL with ordinary YES inert, zero invocations (same row as C-DENY). Positive separate-authority correspondence remains abstract-only | PARTIAL |
| P07 | Actual settings/task mode change or restore | NOT executed as a change/restore sequence; E01 only proves the override-over-base read at one point | NOT_ESTABLISHED |
| P08 | Switch/resume logical task, stale override, foreign response | Stale override bound to another task id → `ask`, pending, zero invocations after NO. Return-to-task / teardown invalidation (A2) not executed | PARTIAL |
| P09 | Duplicate response and same-occurrence retry | Duplicate/late responses after settlement are inert (resolve `false`, zero extra invocations). Same-occurrence re-admission at the dispatch boundary not executed | PARTIAL |
| P10 | Distinct same-text occurrences | Two occurrences with the same command text: 2 invocations, distinct toolCallIds `tc_p10_a`/`tc_p10_b`, no textual dedup | ESTABLISHED |
| P11 | Cancel/revoke/invalidation before irreversible boundary | Withdrawal before the boundary is covered only by the manual NO path (zero invocations). Pre-boundary revocation of an already-granted ALL allowance not executed | PARTIAL |
| P12 | Prior background completion then ordinary command | NOT executed | NOT_ESTABLISHED |
| P13 | Unrelated lawful pending conserved | Single-slot coordinator architecture; concurrency control not executed | NOT_ESTABLISHED |
| P14 | Missing/invalid/substituted path evidence, outside path, symlink, parser faults | Outside-workspace operand under ALL → `ask` (fail-closed), zero invocations after NO. Missing path / symlink escape / parser / plan / temp faults not executed at the executor boundary | PARTIAL |
| P15 | Committed projection provenance | NOT executed (no committed view/state reducer path driven) | NOT_ESTABLISHED |
| P16 | Fresh subsequent occurrence after rejection | New pending (2 cline messages total), zero invocations before YES, YES → one invocation bound to `tc_p16_second`; no stale reply carry | ESTABLISHED |

## Auxiliary controls

| Control | Observed | Outcome |
| --- | --- | --- |
| C-SAFE-ONLY | C1 component suite: safe-only persisted (no override) allows a safe shape (7/7 C1 pass, re-run in `aa-suite-p-matrix.log`). Not re-executed at the executor boundary | PARTIAL |
| C-MANUAL-NO-OVERRIDE | E01-NEG: manual base, no override → ASK, real pending, zero invocations before response; NO → zero; YES control → one | ESTABLISHED |
| C-DENY | P04: hard DENY under ALL, zero invocations, zero pending, ordinary YES inert | ESTABLISHED |
| C-SEATBELT | Not executed at the executor boundary in this checkpoint | NOT_ESTABLISHED |
| C-PATH-MISSING | Not executed | NOT_ESTABLISHED |
| C-PATH-OUTSIDE | P14: outside-workspace operand under ALL → ASK, zero invocations | ESTABLISHED |
| C-MKTEMP-EVIDENCE-SCOPE | Not executed in this checkpoint | NOT_ESTABLISHED |
| C-BASELINE | AA suites green: witness 12, C1 7, AA-01 7, sdk-tool-policies.command 16 = 42/42, EXIT=0 | ESTABLISHED |

## Frozen model / source identity at this checkpoint

- frozen model sha256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` (unchanged)
- `apps/vscode/src/sdk/sdk-tool-policies.ts` sha256 `60f5a3656545ac4d47bc5bdb39b723cb4ab8e7e247a31d1b12617a568b284656` (unchanged)
- production source delta for C3-C1 so far: 0 (test + evidence only)
