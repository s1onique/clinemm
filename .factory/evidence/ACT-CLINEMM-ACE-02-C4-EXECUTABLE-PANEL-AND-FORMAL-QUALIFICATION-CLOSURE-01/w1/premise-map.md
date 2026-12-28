# ACE-02-C4 W1 — predeclared panel, field provenance, premise relation

## Captured children (both real production seams, unchanged subject)

| Child | File | Seam | Rows |
| --- | --- | --- | --- |
| runtimeCore | `sdk/packages/core/src/extensions/tools/ace02c4.panel-capture.witness.test.ts` | real `evaluateCommandPolicy`, `renderNormalizedCommand`, `isArgvFaithfulProjection`, `buildPathAuthorityEvidence`, `evaluateCommandRiskWithParser`, vendored parser-helper | 14 |
| runtimeReceiving | `apps/vscode/src/sdk/__tests__/ace02c4.panel-receiving.witness.test.ts` | real `AgentRuntime` -> `SdkInteractionCoordinator` -> `buildSdkControllerEvaluateCommandToolApproval` -> real `run_commands` plan/exec -> `CommandJobManager.prepare/start/spawnFactory` | 10 |

Family coverage: P01 P02 P03 P04 (core); N01 N02 N03 N04/Q1 N10 (core);
Q2 (core); N05 N06/Q3 N07 N08 N09 Q3 F01 F02 F03 F04 (receiving).

Honest limitation: N06 captures the same-invocation binding (`Q3_same_invocation`)
and a foreign-scope authority refusal (`N06_foreign_binding`). A separately
observed *stale* or *revoked* receipt is NOT captured in this panel.

## Field provenance

Every emitted field is produced by a production function or a live counter.
No field is copied from an oracle, an expectation, or from command spelling.
See `predeclared-manifest.json` for the exact per-key field type list and the
provenance string per field.

## Premise relation (E2 bridge) — observed, not assumed

1. Whitespace/boundary guard vs actual shell word identity.
   - `isArgvFaithfulProjection({command:"cat",args:["'a'"]}) === true`
     (`Q2_quote_token.typingFaithful`), while the same row reports
     `parserReportedVectors = [["a"]]` and `evidenceOperand = "'a'"`.
   - Display collision: `N02_display_collision.display = "cat a b"` is shared by
     `{command:"cat",args:["a b"]}` and the shell string `"cat a b"`; the two
     are different vectors with different decision sources
     (`host_mode_all_argv_projection_indeterminate` vs
     `host_workspace_realpath_authority`).
2. Effect-specific path/evidence relation vs abstract `BoundAll`.
   - `Q2_faithful_positive` and `Q2_lossy_withheld` differ only in typing
     faithfulness (`true` vs `false`) and land on `allow` vs `ask`.
   - `N10_punctuation_operand` records a typed option/`--`/positional vector
     `cat -n -- a` with display `cat -n -- a`, decided
     `ask/host_mode_safe_only_fallthrough`.
3. Actual V1 mode-ALL authority and V2 promotion gates.
   - `N04Q1`: lossy typed subject under mode all -> `ask /
     host_mode_all_argv_projection_indeterminate`; hard deny ->
     `deny / host_hard_deny`; faithful positive under mode all ->
     `allow / host_safe_cat`.
   - Q2: `Q2_quote_token` both `ask` (no erroneous promotion reproduced);
     `Q2_lossy_withheld` `ask`; `Q2_exec_token` `ask`; `Q2_faithful_positive`
     `allow`.

## Parser source digest vs typed identity (captured)

Premise probe emitted by the core child:
`display = "cat 'a'"`,
`sourceSha256 = parserSourceSha256 =
2b07dec973b939f57dd76be4911a31c1c57308dc6602ad00571be8d68f6eb6f9`.
The parser source digest authenticates the DISPLAY, not the typed argv.

## Inherited effectiveness decision (unchanged premise)

F01 re-measured on this subject: `baselineR=1 -> repairedR=0`,
`baselineModelRequests=3 -> repairedModelRequests=2`, cards `0 -> 0`, both arms
`objectiveCompleted=true`. This CONFIRMS the inherited C2 narrow synthetic-real
claim; no new live/card/wait claim is made.
