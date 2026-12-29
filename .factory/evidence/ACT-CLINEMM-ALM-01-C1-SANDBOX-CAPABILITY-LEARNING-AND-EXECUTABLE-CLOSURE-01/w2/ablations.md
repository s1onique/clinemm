# ALM-01-C1 W2 — separability ablations (production seam)

BASELINE (unmutated) exit=0 failures=0

## A-capability-consent-binding
- mutated: apps/vscode/src/sdk/alm01c1.learn-admission.ts
- exit=1 (expected non-zero)
- sha256 before=87651071b3f5ce78d48af5530fc76f7647dc881af5ea3075cd06e1d9a9fcc718
- sha256 after restore=87651071b3f5ce78d48af5530fc76f7647dc881af5ea3075cd06e1d9a9fcc718 identical=True
- failing:
  - FAIL  src/sdk/__tests__/alm01c1.w2.learn-admission.test.ts > ALM-01-C1 W2 — normative selector (pure): protections dominate Learn > refuses every missing positive predicate (fail closed)
  - FAIL  src/sdk/__tests__/alm01c1.w2.learn-admission.test.ts > ALM-01-C1 W2 — capability-bound Learn admission on the production callback > ALM-01-C1 W2 — negative capability/consent cases on the production callback > a capability change (effective envelope differs) prevents the stale admission

## B-mandatory-containment-handoff
- mutated: apps/vscode/src/sdk/SdkController.ts
- exit=1 (expected non-zero)
- sha256 before=093aea1c0396646d7626f7645897eb91cbb70ef23085918b1a52c36e21bc1509
- sha256 after restore=093aea1c0396646d7626f7645897eb91cbb70ef23085918b1a52c36e21bc1509 identical=True
- failing:
  - FAIL  src/sdk/__tests__/alm01c1.w2.learn-admission.test.ts > ALM-01-C1 W2 — capability-bound Learn admission on the production callback > positive: explicit envelope-bound Learn consent admits the discretionary ASK and preserves the shadow verdict
  - FAIL  src/sdk/__tests__/alm01c1.w2.learn-admission.test.ts > ALM-01-C1 W2 — coordinator level: Learn admission suppresses card/reformulation > positive: coordinated Learn admission returns approved with the shadow verdict, NO card and NO reformulation

## C-record-before-suppression
- mutated: apps/vscode/src/sdk/alm01c1.learn-admission.ts
- exit=1 (expected non-zero)
- sha256 before=87651071b3f5ce78d48af5530fc76f7647dc881af5ea3075cd06e1d9a9fcc718
- sha256 after restore=87651071b3f5ce78d48af5530fc76f7647dc881af5ea3075cd06e1d9a9fcc718 identical=True
- failing:
  - FAIL  src/sdk/__tests__/alm01c1.w2.learn-admission.test.ts > ALM-01-C1 W2 — capability-bound Learn admission on the production callback > ALM-01-C1 W2 — negative capability/consent cases on the production callback > reservation unavailable → ordinary enforcement (no unrecorded suppression)

FINAL (restored) exit=0 failures=0

## RE-RUN of B-mandatory-containment-handoff on the post-guard bytes (2026-12-29)

Ablations A and C mutate `apps/vscode/src/sdk/alm01c1.learn-admission.ts`, whose sha256 is unchanged
(`87651071b3f5ce78d48af5530fc76f7647dc881af5ea3075cd06e1d9a9fcc718`), so their receipts above still bind
exactly. Ablation B mutates `apps/vscode/src/sdk/SdkController.ts`, which changed afterwards (W3
observation site + this session's fail-closed guard around the Learn scope-summary accessor), so B was
re-executed against the CURRENT bytes:

- file: apps/vscode/src/sdk/SdkController.ts
- sha256 before mutation: `164f4db9b2b8bae1843c6b7a3a353f83fa2e59ac6d29d646cc6c08e20eaa0fd6`
- mutation (one site, line 1257, Learn admission result): `mandatorySeatbeltExecution: true,` → `false,`
  (the independent mandatory-containment handoff is dropped from the Learn admission, dominated by no other guard)
- child: `env -C apps/vscode bun x vitest run --config vitest.config.ts src/sdk/__tests__/alm01c1.w2.learn-admission.test.ts`
- exit=1 — Tests 2 failed | 20 passed (22), failing exactly the two obligations that assert the handoff:
  - `positive: explicit envelope-bound Learn consent admits the discretionary ASK and preserves the shadow verdict` (line 286 `mandatorySeatbeltExecution`)
  - `positive: coordinated Learn admission returns approved with the shadow verdict, NO card and NO reformulation` (line 487 `mandatorySeatbeltExecution`)
- sha256 after restore: `164f4db9b2b8bae1843c6b7a3a353f83fa2e59ac6d29d646cc6c08e20eaa0fd6` identical=True
- post-restore re-run: exit=0 — Tests 22 passed (22)

The re-run discriminates the intended defect (the mandatory-containment handoff), not an unrelated failure.
