# ACT-CLINEMM-AA-02 — W1 controlled reproduction and causal discriminator

## Reproducible command

```
cd apps/vscode
./node_modules/.bin/vitest run --config vitest.config.ts \
  "src/sdk/__tests__/act-clinemm-aa-02.passive-evidence-approval-recon.test.ts"
```

- Subject: SUBJECT_HEAD `d0f4a3bdf…`, SUBJECT_TREE `87494118f…`.
- Result: **6 passed (6)**, exit 0 (`raw/02-witness-vitest.txt`, `WITNESS_EXIT=0`).
- Evidence class: **REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.**
- Fixture isolation: disposable workspace root and a disposable
  session-data-shaped directory under the OS temp dir, fabricated harmless JSON
  records, removed in `afterAll`. No production session data, secret, network or
  OS executor touched.

## Production chain exercised (all real production functions)

`buildPathAuthorityEvidence` → `getCommandHostAuthorization` →
`resolveSessionHostAuthorization(base,"all")` → `stripRequiresApproval` →
`applySeatbeltAuthorityEnvelope` → `evaluateCommandToolApprovalWithPlan`.

## Expected vs observed

| Case | Configured / effective policy | Observed decision | Expected |
| --- | --- | --- | --- |
| RED-WITNESS: task ALL + `cat <abs session-data json>` (outside workspace) | override=all; auth.mode=all; path evidence operand `contained=false` | **ASK** `host_workspace_realpath_authority`, approved=false | intentional resource-boundary refusal ✓ |
| INCIDENT-SHAPE: canonical `{commands:[cat abs, "echo ---", cat abs]}` under task ALL | override=all; auth.mode=all | **ASK** `host_workspace_realpath_authority`, approved=false | same ✓ |
| POSITIVE CONTROL: task ALL + `cat <in-workspace inert json>` | override=all | **ALLOW**, approved=true | authority is real, not a blanket deny ✓ |
| NEGATIVE CONTROL: no override, same in-workspace read | override=none (manual base) | **ASK**, approved=false | override is what makes it ALLOW ✓ |
| PROTECTED CONSERVATION: task ALL + explicit deny rule | override=all + explicitDenyRules | **DENY** `host_hard_deny`, approved=false | ALL does not defeat hard deny ✓ |
| ADJACENT OBSERVATION (not the incident): single-string compound `cat A; echo ---; cat B` | override=all | **ALLOW** `host_mode_all` | records encoding dependence (no R0 rule matched ⇒ step 3) — NOT the ASK refusal |

## Causal discriminator

Competing explanations:

1. intentional resource-boundary decision correctly enforced — **HOLDS**
   (`host_workspace_realpath_authority`: operand outside configured workspace
   roots);
2. task config displayed inaccurately/stale — **REFUTED** (display condition is
   `override==="all" && sessionId===currentTaskItem?.id`, and the override IS
   `all` for the active session);
3. displayed policy current but decision used wrong policy instance — **REFUTED**
   (the decision used the effective composed auth, mode `all`);
4. approval/dispatch accurate but webview projects wrong pending state —
   **REFUTED** (ASK ⇒ pending `awaiting_approval` ⇒ `"waiting for tool approval"`,
   which is accurate);
5. evidence cannot establish authority — **REFUTED** (source
   `host_workspace_realpath_authority` is attributable).

**Cause of "Auto-approve: ALL — this task" + pending approval:** `ALL` is host
mode `all`, but the canonical policy evaluates explicit allow rules FIRST, and
for R0 path-bearing rules still requires realpath containment inside the
configured workspace root. The session-data directory is outside the workspace
root, so the read is refused (ASK) even under task-ALL. This is the workspace
resource boundary — a protected invariant `ALL` does not override.
