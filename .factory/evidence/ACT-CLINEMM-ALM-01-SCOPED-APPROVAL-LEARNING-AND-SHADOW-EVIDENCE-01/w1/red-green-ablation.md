# ACT-CLINEMM-ALM-01 — W1 explicit operator-owned learning consent

Subject: `e893701a6a9651eeeafe6a65b1234bb9bafc23df` (tree `a1fd3e7bf1451b00e6ec4e15afd5650910f45d78`), branch `main`.
Parent / admitted subject: `c36b6cab845e8775f67912e499dfb5f40d30684f`.

## What was implemented (production delta, bounded)

Learning is an explicit operator-owned **task-scoped selection on the existing ALL authority basis**
(`"all-learn"`). It adds NO authority mode: every authority projection is derived from one predicate
so the Enforce arm and the Learn arm produce an identical canonical decision — the arms differ only in
the *disposition* of a discretionary ASK.

| File | Change |
| --- | --- |
| `apps/vscode/src/sdk/session-auto-approval.ts` | `SessionAutoApprovalOverride` extended to `"none" \| "all" \| "all-learn"`; added `LEARN_OVERRIDE`, `isAllAuthorityOverride`, `isLearnConsentSelected`, `parseSessionAutoApprovalOverride` (single owner of the accepted vocabulary); `LearnConsentToken` + `getLearnConsentToken` / `isLearnConsentTokenValid` bound to the live session id **and** the incumbent `boundAuthorityGeneration` fence. `isYoloSessionRequested`, `resolveEffectiveHostMode`, `resolveSessionHostAuthorization` now derive from `isAllAuthorityOverride`. `setOverride` **refuses** to pre-arm learning consent. |
| `apps/vscode/src/core/controller/state/setSessionAutoApprovalOverride.ts` | The real webview→host RPC handler validates through `parseSessionAutoApprovalOverride` and forwards `"all-learn"`; unknown values still degrade to `"none"`. |
| `apps/vscode/src/sdk/sdk-session-auto-approval-coordinator.ts` | `applyRebuildFailurePolicy` handles `"all-learn"` explicitly: a rebuild failure **ends** the task-scoped consent instead of re-arming it for the next task. Incumbent `"all"` re-arm and `"none"` clear paths unchanged. |
| `apps/vscode/src/shared/ExtensionMessage.ts` | Wire/UI mirror type extended with `"all-learn"`. |
| `apps/vscode/webview-ui/src/components/chat/auto-approve-menu/SessionAutoApprovalToggle.tsx` | User-facing opt-in: the existing ALL row reads both `"all"` and `"all-learn"` as bound-to-this-task; a separate **“Learn — this task”** control renders ONLY while a task is active, is visibly ON while learning (“Learning active for this task — revert to Enforce”), and reverts in one click to `"all"` (Enforce-on-ALL, never a weaker profile). |
| `apps/vscode/src/sdk/alm01.learn-consent-lifecycle.test.ts` | New executable witness (22 assertions). |

## GREEN — executable evidence

Command (single non-composed command; see admission.md for why):

```
env -C apps/vscode /opt/homebrew/bin/bun x vitest run --config vitest.config.ts src/sdk/alm01.learn-consent-lifecycle.test.ts
```

Observed on the **committed** subject (after lint-staged/biome reformatting):

```
RUN  v4.1.10 /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/apps/vscode
✓ src/sdk/alm01.learn-consent-lifecycle.test.ts (22 tests) 9ms
Test Files  1 passed (1)
     Tests  22 passed (22)
  Start at  16:57:09
```

Provenance of every assertion: the **real** operator-control ingress (`setSessionAutoApprovalOverride`
RPC handler) and the incumbent host-owned store (`SessionAutoApprovalStore`). No test-only consent
path exists.

Proved lifecycle properties:
default unchanged (fresh store grants nothing) · explicit active-task selection binds and is visible
via `snapshot()` · revert-to-Enforce invalidates the token · revoke clears the bound authority ·
task replacement (`clearActiveOverride`) destroys consent · a stale session id cannot read another
task's consent · **ABA** disable/re-enable invalidates the pre-loss token while a fresh token is valid
at a higher generation · a re-bind (context/grant change) advances the fence · **pre-arm of Learn is
inert** (`consumePendingOverride` returns false) · incumbent ALL pre-arm still works and carries no
learning consent · pre-armed ALL survives `clearActiveOverride` ·
`resolveSessionHostAuthorization` / `resolveEffectiveAutoApproval` / `resolveEffectiveHostMode` /
`isYoloSessionRequested` are equal for `"all"` and `"all-learn"`, and `explicitDenyRules` remains
structural in both arms.

## Discriminating one-site ablation — consent/stale-guard

Locus: `SessionAutoApprovalStore.isLearnConsentTokenValid` in
`apps/vscode/src/sdk/session-auto-approval.ts` (the bound-authority generation conjunct).

Mutant (one site, semantic, not a syntax error):

```
-   this.boundAuthorityGeneration === token.generation
+   true // ALM-01-W1 ABLATION (temporary): generation fence removed
```

Observed with the mutant applied — **2 failed | 20 passed (22)**, i.e. the guard is independently
discriminating, and the two failures are exactly the two fence invariants:

```
× ABA (disable then re-enable) cannot revive the earlier decision
   AssertionError: expected true to be false   (…test.ts:216:50)
× a context/grant change is observed as an advanced bound-authority generation
   AssertionError: expected true to be false   (…test.ts:234:50)
 Test Files  1 failed (1)
      Tests  2 failed | 20 passed (22)
```

The mutant was then restored **byte-identically** and the same command re-run:

```
✓ src/sdk/alm01.learn-consent-lifecycle.test.ts (22 tests) 9ms
Test Files  1 passed (1)
     Tests  22 passed (22)
  Start at  16:56:52
```

## NOT ESTABLISHED in this session — honest residuals for W1

1. **Baseline RED — the discretionary ASK is now witnessed; the other three controls are not.**
   Commit `ab6b69b92`, `apps/vscode/src/sdk/alm01.baseline-red.test.ts` drives only the REAL seam
   (`buildPathAuthorityEvidence` → `getCommandHostAuthorization` →
   `resolveSessionHostAuthorization(…, "all")` → `MvdanShHelper` → `evaluateCommandToolApprovalWithPlan`
   → `SdkInteractionCoordinator.handleRequestToolApproval`), SYNTHETIC_INERT (no command spawned; temp
   workspace with two inert text files; no forged approval event, no widened policy input, no
   historical command string).
   Run: `env -C apps/vscode /opt/homebrew/bin/bun x vitest run --config vitest.config.ts src/sdk/alm01.baseline-red.test.ts`
   → `✓ 1 test`, `Tests 1 passed (1)`, Start 17:04:33 (re-run after biome reformatting, i.e. on the
   committed bytes). Asserted incumbent facts: `decision.kind === "ask"`,
   `decision.source === "host_mode_all_opaque_authority_indeterminate"`, `approved === false`, and
   **an approval card IS published (publications ≥ 1)** for an inert, in-workspace, independently
   authorized compound. STILL MISSING from the RED family: the ungranted-authority ASK, the R5
   never-auto-approve ASK, and an explicit DENY control.

   Two findings recorded from writing the RED (each cost a failed run; neither was tuned to pass):
   - `cat A && cat B` under mode ALL is **ALLOW, not ASK** — each member matches a step-2 safe rule,
     so the aggregate is allow and the conservative mode-ALL opaque gate is never reached (the first
     run failed `expected 'allow' to be 'ask'`). The friction-bearing shape is `cd <ws> && <pipeline>; …`,
     which has no whole-command safe-rule match and falls through step 2.
   - The incumbent outcome on that class is a **published card**, not a reformulation; an initial
     card-XOR-reformulation assertion was wrong and was replaced by `publications ≥ 1` with
     `approved === false`.
2. **No second one-site ablation** on the pre-arm refusal site (`setOverride`); only the
   generation-fence site was ablated with a byte-identical restore.
3. **Gates — now RUN and host-verified, and one of them found a real defect in this delivery.**
   `repository-hygiene` exit 0 (host receipt `executable-evidence:cmd_my8ru14z1u8i8sj6`) and full
   canonical `apps/vscode check-types` exit 0 (host receipt `executable-evidence:cmd_my8ryefq0yvzntbq`)
   on clean committed subject `241866fca`. The FIRST `check-types` run failed (exit 2) because this
   ACT's type widening broke the shared AA-01-C3 seam fixture
   `src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts`, which re-declared the override
   vocabulary locally as `"none" | "all"` (TS2322 at 427,4 / 437,4 / 1028,46). Repaired in commit
   `241866fca` by pointing the fixture at the single `SessionAutoApprovalOverride` type (types only,
   one file, 11/11 lines), then re-verified. STILL NOT RUN: `verify:sdk-artifact-freshness`
   (`@cline/core` declaration/runtime freshness per C8-B1) — the honest residual on the freshness axis.

## Relevant incumbent fact discovered (carried into W2)

Under host mode `"all"`, the canonical policy
(`sdk/packages/core/src/runtime/command-policy/command-policy.ts`) returns ALLOW for both
`host_mode_all` and `host_mode_all_seatbelt_required`. The genuinely *discretionary* ASK sources
reachable under mode ALL are therefore narrow:

- `host_mode_all_opaque_authority_indeterminate` — opaque shell composition (AA-02-C2 gate), and
- `host_mode_all_argv_projection_indeterminate` — non-token-faithful argv projection (ACE-02-C2 Q1).

Every other ASK under mode ALL arrives from the step-2 host-evidence gates
(`host_workspace_realpath_authority`, `host_mktemp_*`), i.e. from *unestablished resource authority* —
which the ALM-01 decision table explicitly refuses to Learn-admit. This is the concrete seam W2 must
be composed against, and it is why "just flip `approved=true`" is forbidden here.

