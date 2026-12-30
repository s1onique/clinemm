# W3 — pre-existing incumbent baseline (honest record)

`apps/vscode/src/sdk/sdk-interaction-coordinator.test.ts` was run twice on the same
machine, same toolchain, same command (`bunx vitest run src/sdk/sdk-interaction-coordinator.test.ts`
from `apps/vscode`):

| Run | Subject | Result |
| --- | --- | --- |
| PRE  | coordinator file reverted to committed HEAD (no C3 W3 OFF-ON guard) | **5 failed | 51 passed (56)** |
| POST | with the C3 W3 OFF-ON guard applied | **5 failed | 51 passed (56)** |

The failure roster is IDENTICAL in both runs:

1. records the real approval row timestamp that the translator reuses
2. denies edit tools with an explicit file-was-not-modified reason
3. awaits onToolApprovalAsk before emitting the approval ask
4. still shows the approval ask when onToolApprovalAsk throws
5. CORRECTION04 non-command regression: ToolPolicy.autoApprove must not be intercepted by atomic command evaluator / non-command edit with shouldAutoApproveTool=false => approval UI opened

Conclusion: these 5 failures are PRE-EXISTING and independent of this ACT. They are
NOT silently dropped, NOT reclassified as passing, and NOT attributed to the C3
repair. Logs: `w3-incumbent-coordinator-pre-baseline.log`, `w3-incumbent-coordinator-post.log`.
