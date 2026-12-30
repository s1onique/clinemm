# ACT-CLINEMM-ALM-02-C3 — FINAL REPORT (decision D2)

ACT: ACT-CLINEMM-ALM-02-C3-EXACT-APPROVAL-OBSERVATION-AND-HOST-QUALIFICATION-CLOSURE-01
Date: 2026-12-30
ENTRY / QUALIFYING subject: ea25b6f910b600340c798f7cb49fa9cb8453733b (tree bcef4d16c297774c64d61de3cf3f78cb0bdbbbd8)
Branch main, clean at entry, no in-progress markers; C2 ancestry verified; all four bound C2 hashes verified.

## DECISION: D2 — ALM02_C3_BOUNDED_APPROVAL_OBSERVATION_OR_HOST_QUALIFICATION_RESIDUAL

The comparator/capture/formal work is GREEN. D1 is NOT claimed because the two canonical
host executable gates could NOT be host-verified: the canonical executable obligation items
(`repository-hygiene`, `extension-typecheck`) were never committed by the host in this session.

## W1 — host discriminator (c3-host-discriminator, ATTESTED)

CLASSIFICATION: H_UNBOUND_INSTALL_OR_INGRESS. Measured first cause: the occurrence's
TASK-APPLICABILITY decision is UNESTABLISHED.
- H04 trusted host observation: the host ledger holds exactly ONE item, `root`,
  assurance semantic_attestation, mandatoryOutstanding=["root"]; NO canonical executable child.
- H02/H03 executed probe: with the operator's exact plural selection and NO bound task decision the
  resolver returns source=operator_mandated_capability_set and BOTH specs
  [repository-hygiene, extension-typecheck]; with the default UNESTABLISHED decision it returns
  source=task_scope_conflict and specs=[]. With CLINEMM_TWL_TASK_SCOPE=engineering both specs again.
  => the selector is GREEN; the obligation set is dropped one premise earlier.
- dev02b03.ordinary-product-journey: 5 failed / 2 passed on the subject; classified PRE-EXISTING
  (the gating repair c5e2f2e0e is an ancestor of C2's qualifying head; the fixture sets no task scope).
- NO production source change was made. No RED was reproduced at a proven handoff seam, so the
  conditional one-seam host repair is out of scope.
Smallest precise operator action: establish the occurrence's engineering task scope
(CLINEMM_TWL_TASK_SCOPE=engineering or a trusted host engineering authorization). Do NOT re-set
CLINEMM_TWL_LOCAL_QUALIFICATION — it already resolves to both canonical obligations.

## W2 — exact approval capture (c3-approval-capture, ATTESTED)

ADDITIVE witness apps/vscode/src/sdk/__tests__/alm02c3.w2.approval-capture.test.ts, 2 passed.
Same incumbent seam as C2; frozen C2 witness unchanged. Keeps tagged resolution
(handled_yes / handled_no) separate from the interaction count O and from explicitApprovals.
Observed: C3-AP1.approve (cards 1, interactions 1, explicitApprovals 1, starts 1, marker true);
C3-AP2.decline (cards 1, interactions 1, explicitApprovals 0, starts 0, marker false);
C3-AP3.foreign (foreign approvalRequestId did NOT match the card, conferred no approval, pending
occurrence stayed live; rejectedIdentityAttempts 1, interactions 1, starts 0).
DECISIVE: equal interaction count O=1 in both arms, only approve confers approval and start.
Incumbent semantics observed: resolvePendingToolApproval returns handled=true for a FOREIGN identity
(refusal consumed, pending slot untouched), so `handled` is NOT an approval.

## W3 — strict comparator (c3-strict-correspondence, ATTESTED)

X01..X04 reproduced RED against the UNMODIFIED frozen C2 evaluator (4/4, exact_match) using the
accepted C2 runtime E values as fixed sensitivity inputs. Versioned C3 strict comparator added
with four named guards; normal PASS; all four X rejected by intended cause; all four single-site
ablations discriminate; 7 structural controls rejected by intended cause.

## W4 — formal/executable (c3-formal-executable, ATTESTED)

Fresh Dafny 4.11.0: C2 model 37/0, C2 harness 23/0, C3 model 16/0, C3 harness 3/0; audit 0 findings
on all four. C2 frozen hashes unchanged. Renewed 11/11 C2 semantic mutants; new 7/7 C3 semantic
mutants. Compiled correspondence: C2 oracle exit 0; C3 harness emits
ALM02C3_ROW|C3-AP1.approve|1|1|1|1, |C3-AP2.decline|1|0|0|1, |C3-AP3.foreign|1|0|0|1 — equal to the
observed rows.

## W5 — gates and seal (this item)

Local gate runs (NOT host verification):
- repository-hygiene: `bun test ./factory/scripts/repository-hygiene.test.ts` -> 9 pass, 0 fail, exit 0.
- extension-typecheck: `bun run check-types` local -> 0 TypeScript errors in output (exit status not
  captured; the full canonical wrapper ran protos + tsc + compat + webview steps).
BOTH canonical host executable predicates remain UNVERIFIED THROUGH THE HOST: no canonical
obligation item exists to request verification on. Local execution alone does not close them.

## OUTSTANDING / RESIDUAL

1. Host verification of canonical gates (repository-hygiene, extension-typecheck) — blocked by the
   H02 admission premise; nearest lawful reopening: establish the engineering task scope, then
   request_verification on the committed canonical obligation item IDs.
2. Provenance residual: child process identities/digests are not yet bound to committed Git blobs.
3. `reserved` (record-before-suppression reservation) is a modeled premise not separately
   instrumented in the W2 witness.
4. Only the 3 C3 control occurrences were projected; the 13 C2 parent rows were not re-captured under C3.

## AXES

PRODUCTION_DELTA=NONE (no production file changed); CORPUS_DELTA=NONE; EXISTING_FORMAL_MODEL_DELTA=NONE
(C2 model bytes unchanged); LIVE=NOT_OBSERVED; OS_STARTS=NOT_OBSERVED (inert receiver);
WAIT_REDUCTION=NOT_MEASURED; INSTALLED_ARTIFACT=UNBOUND.
Host verified=0, attested=4, blocked=0, outstanding=2 (root + c3-seal at report time).
