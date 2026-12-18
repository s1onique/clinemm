# ACT-CLINEMM-VTK-AA-01-C3-C2 — W1 checkpoint (E01-A authentic authorization + actual production M-CAUSAL)

- ENTRY_HEAD: `eb58ade237367dee38025b255385e287317af22f` / tree `5a9c0a3e6358656e0c87bb8f3a56a77c5ebc040a` (branch `main`, tracked tree clean at entry)
- FROZEN_MODEL_SHA256: `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` (unchanged; model not touched)
- RUNTIME_POLICY_SHA256 at baseline: `apps/vscode/src/sdk/sdk-tool-policies.ts` = `60f5a3656545ac4d47bc5bdb39b723cb4ab8e7e247a31d1b12617a568b284656` (accepted repaired policy, unchanged after restore)

## W1.1 — production-owned authorization closure

`apps/vscode/src/sdk/SdkController.ts` narrow behavior-preserving extraction:

- `buildSdkControllerResolveHostAuthorization(options)` — the closure body previously
  inlined in the `Controller` constructor registration of
  `evaluateCommandToolApproval.resolveHostAuthorization`. Composition order preserved:
  `getCommandHostAuthorization(persisted base, canonical path evidence)`
  → `resolveSessionHostAuthorization(base, override)` (bound task ALL)
  → `stripRequiresApproval(toolInput)`
  → `applySeatbeltAuthorityEnvelope(auth, sandboxMode)`.
- `buildSdkControllerPathAuthorityEvidence(options)` — the evidence builder body of the
  private `SdkController.buildPathAuthorityEvidence` (workspace paths → cwd anchor → real
  `buildPathAuthorityEvidence` over real fs/realpath; failure → `undefined`).
- The `Controller` constructor now registers
  `resolveHostAuthorization: buildSdkControllerResolveHostAuthorization({...})` and the
  private method delegates to `buildSdkControllerPathAuthorityEvidence`. No inline
  mirror remains; production and the witness call the SAME implementation.
  `getHelper` registration unchanged (`sdkControllerParserHelper ?? buildProductionHelper()`).

## W1.2 — authentic witness

`apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c2.e01a-executor-witness.test.ts`
(15 tests). REAL_PRODUCTION_SEAM, NOT LIVE; dispatch admission only (no OS process
launch claimed).

Chain: `AgentRuntime.run` (REAL SDK runtime) → `requestToolApproval` →
`SdkInteractionCoordinator.handleRequestToolApproval` (REAL) →
`evaluateCommandToolApproval` (REAL `buildSdkControllerEvaluateCommandToolApproval`) →
`buildSdkControllerResolveHostAuthorization` (REAL production factory) →
`buildSdkControllerPathAuthorityEvidence` (REAL) → `getCommandHostAuthorization` (REAL) →
session override → `stripRequiresApproval` (REAL) → `applySeatbeltAuthorityEnvelope` (REAL)
→ policy → coordinator branches → `AgentRuntime` approval consumption →
`prepared.tool.execute(...)` (COUNTED dispatch admission bound to `context.toolCallId`).

Injected dependencies = the SAME production inputs the controller supplies, sourced
from fixture state: persisted settings (StateManager), active session id, bound
override (`SessionAutoApprovalStore`), temporary external roots (REAL
`resolveActiveTemporaryExternalCanonicalRootsFromBackingFile` over a fixture backing
file), workspace paths (extension-host workspace API — infrastructure double),
experimental sandbox mode (fixture state). Doubles substitute ONLY the model provider
and the OS process behind the executor.

### E01-A result (fresh run, `w1-e01a-baseline.log`, EXIT=0; suite 15/15)

- persisted settings = DEFAULT manual base; override bound to the active task = `all`;
- authorization: mode `all`, `pathAuthorityEvidence` present, canonical roots
  `[workspaceRoot]`, cwd `workspaceRoot`, temp roots `[]`;
- decision `allow`, `source=host_mode_safe_only_rule`, `matchedRuleSource=host_safe_head_path`,
  `approved=true` — real host allow-rule path, not a test-injected grant;
- zero cline messages (no own manual pending card); zero operator responses;
- exactly ONE runtime executor invocation, `toolCallId = tc_e01a_read`; run status
  `completed`; late NO resolves nothing (`false`) and adds no invocation.
- W1-REG: production source registers the extracted closure and contains no inline
  `resolveHostAuthorization: async (...)` mirror.
### Controls re-run at the authentic seam

E01-A-NEG (manual ASK, zero pre-response admissions, NO → zero, canonical rejection
reason), E01-A-YES (manual YES → one invocation), P02-A (head/ls/cat/grep → allow, one
invocation each, distinct toolCallIds, zero pending), P03-A (advisory
`requires_approval=true` stripped; allow, one invocation), P04-A/C-DENY-A (malformed
`cancel_command` under ALL → deny, zero invocations, ordinary YES inert), P05-A
(NonAnswer keeps pending; later YES → one), P05-A/P09-A (settled rejection; later
YES/NO inert), P08-A (stale task override → manual ASK, zero), P10-A (same text twice →
2 invocations, distinct identities), P14-A/C-PATH-OUTSIDE-A (outside operand under ALL →
ASK, zero), P16-A (fresh occurrence after rejection → new pending, one invocation),
P07-A (ALL → manual → ALL restore), C-SAFE-ONLY-A (persisted safe-only allows safe
shape, one invocation).

## W1.3 — actual production M-CAUSAL

Isolated backup/mutate/restore cycle on the accepted repaired production policy
`apps/vscode/src/sdk/sdk-tool-policies.ts` (`getCommandHostAuthorization`, manual branch):
the preserved workspace/path authority context was removed from the manual base
(`resolved = commandHostAuthorization({ mode: "manual" })`), recreating the pre-repair
context loss. Test closure and assertions were NOT edited; the unmodified 15-test C3-C2
suite was run.

- original sha256: `60f5a3656545ac4d47bc5bdb39b723cb4ab8e7e247a31d1b12617a568b284656`
- mutant file sha256: `53044224a2cf1e7ebc9180e5717c56ed528f457b715c3ad9a9340b7e58dd2c82`
- patch (`w1-mcausal.patch`) sha256: `55b9c473d80e79c648f6f8194b2661e303c15c66a116eacaecb2b6e7f165a54e`
- command (cwd `apps/vscode`): `bun x vitest run --config vitest.config.ts src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c2.e01a-executor-witness.test.ts`
- result (`w1-mcausal-mutant.log`): EXIT=1, Tests 5 failed | 10 passed (15).
- named fast failure: `UNEXPECTED_MANUAL_PENDING: an ordinary eligible command opened a
  manual approval card (decision kind=ask
  source=host_workspace_realpath_authority
  reason=workspace realpath authority: host did not supply pathAuthorityEvidence; R0
  path-bearing commands cannot be ALLOW'd without realpath evidence (CORRECTION02))`
  on E01-A, P02-A, P03-A, P10-A, P07-A.
- unaffected controls (10 pass): W1-REG, E01-A-NEG, E01-A-YES, P04-A/C-DENY-A, P05-A,
  P05-A/P09-A, P08-A, P14-A/C-PATH-OUTSIDE-A, P16-A, C-SAFE-ONLY-A.
- restore: original bytes restored; sha256 back to
  `60f5a3656545ac4d47bc5bdb39b723cb4ab8e7e247a31d1b12617a568b284656`; `git status` clean
  for the file; baseline re-run (`w1-mcausal-restored.log`) 15/15 PASS EXIT=0.

Outcome: KILLED (semantic, named, discriminating controls). No timeout, no compile
failure, no oracle edit.

## Baseline suite (pre-edit and post-restore)

- affected AA suites (`w1-aa-suite-baseline.log`): 6 files / 69 tests PASS EXIT=0
  (C3-C2 15, C3-C1 14, C1 7, AA-01 7, sdk-tool-policies.command 16, parser-helper 10).
- extension typecheck `cd apps/vscode && bun x tsc --noEmit` (`w1-typecheck.log`): EXIT=0.

