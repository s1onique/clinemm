# ALM-01-C1 W2 — capability-bound Learn admission (production repair receipt)

## GREEN suites (real production seam; SYNTHETIC_INERT, no OS spawn)
- alm01.learn-consent-lifecycle (W1): exit=0 — Tests  22 passed (22)
- alm01c1.w2.learn-admission (boundary + coordinator): exit=0 — Tests  22 passed (22)
- alm01c1.w2.receiving (real receiving witness): exit=0 — Tests  3 passed (3)

## Touched production source (sha256)
- apps/vscode/src/sdk/alm01c1.learn-admission.ts: 87651071b3f5ce78d48af5530fc76f7647dc881af5ea3075cd06e1d9a9fcc718
- apps/vscode/src/sdk/session-auto-approval.ts: 1f0f6db7d142b74e13f2d361ceb7b77123fd402696b257a96b429615eee92165
- apps/vscode/src/sdk/SdkController.ts: 16c54edffce01edcd1b906292a6fc3f929911e229fb744f14b3108b50c8e2cb9
- apps/vscode/src/sdk/sdk-interaction-coordinator.ts: 5c51f77cb4dafc1da7530addfc79016d0fe3c9cb4028452abba2732d51b9389f

## Post-receipt corrections (2026-12-29, this session)

The first four files above were re-verified after two later changes to `SdkController.ts`:
the W3 observation site and a fail-closed guard on the Learn scope-summary accessor
(`typeof this.sessionAutoApproval.getLearnEnvelopeBinding === "function"`), added because the
unaltered W2 code broke pre-existing partial-stub fixtures (`aa01-c3-c3-c2-host-response-seam.ts:713`
stubs `sessionAutoApproval` with only `snapshot()`), failing the W1 discriminator B/C cases with
`TypeError: this.sessionAutoApproval.getLearnEnvelopeBinding is not a function`.

Current bound source bytes (sha256):

- apps/vscode/src/sdk/alm01c1.learn-admission.ts: 87651071b3f5ce78d48af5530fc76f7647dc881af5ea3075cd06e1d9a9fcc718
- apps/vscode/src/sdk/session-auto-approval.ts: 1f0f6db7d142b74e13f2d361ceb7b77123fd402696b257a96b429615eee92165
- apps/vscode/src/sdk/sdk-interaction-coordinator.ts: 5c51f77cb4dafc1da7530addfc79016d0fe3c9cb4028452abba2732d51b9389f
- apps/vscode/src/sdk/SdkController.ts: 164f4db9b2b8bae1843c6b7a3a353f83fa2e59ac6d29d646cc6c08e20eaa0fd6

Re-executed suites on those bytes:

- alm01.learn-consent-lifecycle (W1): 22 passed (22), exit 0
- alm01c1.w1.discriminator.red: 6 passed (6), exit 0
- alm01c1.w2.learn-admission: 22 passed (22), exit 0
- alm01c1.w2.receiving: 3 passed (3), exit 0
- alm01.baseline-red (parent): 1 passed (1), exit 0

Scoped regressions on the touched seams:

- src/sdk/session-auto-approval.test.ts: 52 passed, exit 0
- src/sdk/session-auto-approval.controller.test.ts: 10 passed, exit 0
- src/sdk/sdk-interaction-coordinator.parser-helper.test.ts: 10 passed, exit 0
- src/sdk/sdk-interaction-coordinator.test.ts: 5 failed | 51 passed (56) — PRE-EXISTING, established by
  rerunning the identical suite against pristine HEAD bytes of `sdk-interaction-coordinator.ts`
  (git checkout of that one file, restored byte-identically afterwards; sha256
  5c51f77cb4dafc1da7530addfc79016d0fe3c9cb4028452abba2732d51b9389f). The five failures are
  edit/diff-preview `vi.waitFor` timeouts ("records the real approval row timestamp…", "denies edit tools…",
  "awaits onToolApprovalAsk…", "still shows the approval ask when onToolApprovalAsk throws",
  "non-command edit with shouldAutoApproveTool=false"), and the W2 coordinator change is additive inside the
  `commandEval` branch those cases never enter.

Commit: `c7fc93a23` — "ACT-CLINEMM-ALM-01-C1 (W2): capability-bound explicit-operator-consent Learn
admission on the incumbent decision boundary" (12 files, +2539/-5).

## New tests
- apps/vscode/src/sdk/__tests__/alm01c1.w2.learn-admission.test.ts: 9109fd81cc793d09bfdb3707c388fe68bbe38d35a35f28fe8457f67bacac8067
- apps/vscode/src/sdk/__tests__/alm01c1.w2.receiving.test.ts: 7cf3bda7980671792cb47c81e95140b452fc70d0ad6000152bc14c671d0fdc2e
