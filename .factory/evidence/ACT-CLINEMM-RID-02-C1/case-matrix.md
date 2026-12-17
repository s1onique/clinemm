# Case matrix C01–C12

C01 | c1.test.ts: "C01: canonical projection groups three distinct tool results in source order", "C01 RED: recovery attribution survives a three-result merge group", "C01 GREEN: a recovery instruction BEFORE the three-result group keeps its ref" | pre-fix RED recorded (attribution undefined); post-fix GREEN 3/3.
C02 | c1.matrix.test.ts: group size 1/2/3/4/8 (keep + recovery-before), "two disjoint tool-result groups", "multi-block tool-result message" | 21/21 matrix GREEN; canonical shape asserted from canonical projection.
C03 | c1.matrix.test.ts: "repeated identical tool-result output keeps distinct ids/order", "repeated recovery TEXT with distinct refs keeps each ref".
C04 | c1.matrix.test.ts: "attribution on a NON-HEAD group member fails closed", "a malformed ref is never fabricated into attribution".
C05 | c1.host.test.ts: installed hook 3-result group; "compacted-style RETAINED recovery keeps its ref; a discarded recovery is truthful absence". Incumbent compaction.execution-stagnation-delivery01.test.ts 5/5 (real compaction wrapper + MessageBuilder). c1.runtime.test.ts installed arm. Source evidence: carry-forward reconstructs notice text (no original metadata -> truthful non-attribution when discarded).
C06 | c1.matrix.test.ts: ordinary messages, wrong authority, unrelated metadata stripped, stale ref preserved, identical text unrelated origin.
C07 | c1.runtime.test.ts: "C07 GREEN (installed hook)…", "C07 RED (pre-repair content-only ablation)…"; rid02.test.ts R01/ABLATION/R02/CONTROL/R03.
C08 | c1.runtime.test.ts "C08 (genuine omission)…"; rid02.test.ts R03.
C09 | c1.runtime.test.ts "C09: progress resets the episode only; run charges reach four; terminal exhausted once".
C10 | Incumbent controls green: session-runtime-orchestrator.test.ts 80/80; agents progress-controls01, recovery-instruction-delivery.rid01, false-positive01. Builder merge guard is narrow (only attributed recovery messages), so cancellation/resume/duplicate/stale controls unchanged; no new witness required.
C11 | c1.host.test.ts "C11: provider-visible projection has no new fields and leaks no host-only metadata"; rid02.test.ts Q09; agent-message-codec.test.ts.
C12 | core suites 191/191; agents suites 47/47; core typecheck matches baseline (no ACT-owned); vscode check-types exit 0; biome 6 changed files exit 0; verify:repository-hygiene PASS; git diff --check 0.
