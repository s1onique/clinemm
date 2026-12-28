# ACT-CLINEMM-AAR-01-C1 — W1 causal RED / GREEN / ablation

Evidence class: REAL_PRODUCTION_SEAM witness, SYNTHETIC_REAL receiving panel.
NOT LIVE. Not installed-artifact-bound.

Witness suite: `apps/vscode/src/sdk/aar01c1.exact-parsed-operand-authority.witness.test.ts`
(vitest exit 0, 10 tests). Drives:
`buildPathAuthorityEvidence` → `getCommandHostAuthorization("run_commands", …)` →
`resolveSessionHostAuthorization(base, "all")` → `MvdanShHelper.invoke` (trusted parser
helper, protocol 4, dialect bash, all `argProvenance` static) →
`buildSdkControllerEvaluateCommandToolApproval` (real host callback) →
`evaluateCommandToolApprovalWithPlan` (canonical policy).

## Reproduced defect (RED, baseline / ablated)

Fixture: harmless inert workspace with `apps/cli`, `apps/vscode`, `.factory/manifest.md`.
Shape: `ls apps/cli; ls apps/vscode` (exact whitespace).

- Host lexical evidence produced literal operands `apps/cli;` (realpath fails, enoent)
  and `ls` (enoent).
- Trusted parse projects structured `pathBearingOperands`
  `[{host_safe_ls,[apps/cli]},{host_safe_ls,[apps/vscode]}]`.
- Exact binding fails → policy verdict `ask`, reason
  `host_mode_all_opaque_authority_indeterminate`, token `[path-authority-unbound]`.
- Zero dispatch before any required consent.

## Repair (GREEN)

- `collectStructuredLiteralOperandInventory` (structured-command-risk.ts): complete
  single-cwd literal inventory only (protocol 4, promotion-capable dialect, zero cd
  transitions, no wrapper/redirect/assign, length-matched all-static `argProvenance`,
  no subshell/opaque; otherwise `complete:false`).
- `buildStructuredLiteralOperandEvidence` (path-authority-evidence-builder.ts): validates
  the complete parse + absence of command substitution + canonical join `sha256`
  source binding; resolves operands with the same `safeRealpathSync` /
  `isCanonicalContained` against the SAME snapshot roots/cwd/temporary roots; only
  appends operand identities not already present; never removes/reorders.
- Exported only via internal barrel `command-risk-internal.ts`; applied in
  `SdkController.ts` `buildSdkControllerEvaluateCommandToolApproval` only when
  `!authorityLost && decisionHostAuthorization.mode === "all" && pathAuthorityEvidence !== undefined`.

Repaired verdict for P01/P02: `allow` / `risk_v2_structured_promotion` (unchanged
consumer logic; only evidence completeness/identity changed).

## Ablation B01

The host callback takes an optional test-only dependency `buildStructuredOperandEvidence`.
With it disabled (baseline arm) the original `ask` / `path-authority-unbound` returns and
the downstream positive ceases. No test assertion or policy input is changed between arms.
GREEN re-run after ablation: 10/10 passed.

## Controls (unchanged behaviour)

- P03 (`ls apps/cli`) `allow` / `host_mode_safe_only_rule` in both arms.
- N01 quoted separator literal `'apps/cli;'`: `pathBearingOperands: []` — no stripping,
  existing policy decides.
- N02/N02B (missing/foreign operand), N03 (mixed unavailable), N03b, N07 (redirect):
  refuse/ask in both arms; zero unauthorized dispatch.
