# W4 — qualification gates on the committed subject

Date: 2026-12-29
Source subject (qualifying commit): `635ce25d09ac67b8bc00914e134e36b6f6b585fb` (tree `512520c10921f60d1e9826019eca6d27863a8e80`)

## Canonical extension typecheck — PASS (exit 0)

```
cd apps/vscode && PATH=<bun-bin>:… bun run check-types
  bun run protos && bunx tsc --noEmit && bun run check-types:compat && bun run check-types:webview
→ protos regenerated (25 files, formatted 352), tsc --noEmit clean,
  vscode-compat leg clean, webview-ui app + node legs clean, exit 0
```

Run on the committed working tree (clean after `git commit`). Earlier in the
same session the gate found four real type errors in the W1/W2 delta, all
fixed before the commit: missing `CommandCapability` import in
`command-job-manager.ts`; `learnReceivingBinding` added to the three local
approval-result type shapes in `sdk-interaction-coordinator.ts` (two) and
`SdkController.ts` (one); `learn_proposal_id` marked `optional` in
`proto/cline/state.proto` so the generated request type accepts its absence
(an absent id still cannot authorize Learn).

## Scoped lint — PASS

```
bunx biome lint --config-path ./biome.jsonc --diagnostic-level=error <12 changed source files>
→ Checked 12 files in 648ms. No fixes applied.
```

## Repository hygiene — PASS

```
bun factory/scripts/check-repository-hygiene.ts
→ repository-root hygiene gate PASS: 30481 tracked paths, 0 ephemeral root fixtures,
  0 non-portable tracked paths
```

## Pre-commit hook (real scanner, no bypass)

`gitleaks` ran (no leaks found) and `lint-staged` ran
`biome check --write --staged --semicolons=as-needed` over the 13 staged files
(formatting only). No allowlist, no `--no-verify`.

## Affected tests (this session, post-repair)

- `alm01c2.w1.receiving.red.test.ts` — 5 passed (R1 positive start once; R2 no
  prepare; R3/R3b/R4 no start)
- `alm01c2.w2.consent.red.test.ts` — 8 passed (H1–H3, G1–G5)
- `alm01c2.w2.consent.webview.test.tsx` — 5 passed (U1–U4, U6)
- `alm01c1.w2.receiving` (3) + `alm01c1.w2.learn-admission` (22) +
  `alm01c1.w4.paired-panel` (19) + C1/C2 W1 (5) + W2 (8) → 57 passed
- `setSessionAutoApprovalOverride.test.ts` (5) +
  `alm01.learn-consent-lifecycle.test.ts` (22) +
  `session-auto-approval-active-session-rebuild.test.ts` (10) → 37 passed

## Not executed / residual (honest)

- W3b runtime E1–E11 witness, C2 comparator + runner, comparator guard-necessity
  ablation, correspondence/verify/audit receipts for `c2-formal-correspondence`
  are NOT closed. `c2-formal-correspondence` is not attested.
