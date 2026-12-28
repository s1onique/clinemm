# ACE-02-C2 W1c — Q3 causal receiving map

Evidence class: SYNTHETIC_REAL. FIXTURE_STARTS observed at the inert `spawnFactory`;
OS_STARTS = NOT_OBSERVED; CONTAINMENT = NOT_OBSERVED. No OS child is created.

Witness: `apps/vscode/src/sdk/__tests__/ace02c2.causal-receiving.witness.test.ts`
(receipt `w1/c2-causal-receiving.json` — 13/13 passed).

## Why the C1 witness could not qualify Q3

The committed C1 receiving witness (`ace02c1.exact-argv-authority-receiving.witness.test.ts`)
calls `evaluateCommandPolicy` INDEPENDENTLY for its assertions, while the runtime
dispatch it drives uses

```ts
requestToolApproval: async (request) => ({ approved: options.approve !== false })
```

— an option boolean, not the policy verdict. Its delivered output is the fixed
`const fixtureStdout = "FIXTURE-OK\n"`, which cannot prove that equivalent facts were
delivered for two different subjects. So disjoint observations were never one causal
path. That witness is preserved unmodified and re-run as an inherited baseline
(`w1/inherited-c1-receiving.json` — 3/3 passed).

## The chain the C2 witness actually drives (one invocation)

    AgentRuntime (real @cline/agents)
      -> requestToolApproval = coordinator.handleRequestToolApproval
      -> SdkInteractionCoordinator (real) -> evaluateCommandToolApproval
      -> buildSdkControllerEvaluateCommandToolApproval (real host callback)
      -> resolveHostAuthorization (real getCommandHostAuthorization +
         buildPathAuthorityEvidence, with a DECLARED premise variant)
      -> real policy decision + returned executionPlan (captured per toolCallId)
      -> coordinator approval / denial / admission path
      -> registered run_commands tool (backgroundExec => directArgvAdmission)
      -> CommandJobManager.start -> sandboxBackend.prepare -> spawnFactory
      -> delivered tool result + command_status terminal observation

The fixture backend validates the EXACT received executable + ordered args + cwd
BEFORE any filesystem read (strict operand grammar + containment) and derives the
delivered text from real fixture state (`readdirSync`). An unexpected invocation fails
prepare; it cannot borrow another member's output (per-invocation output QUEUE).

## Observed rows (all on the same invocation identity)

| row | premise | operator | real decision | admissions / prepare / starts | delivered |
| --- | --- | --- | --- | --- | --- |
| P01 typed allow | own evidence | decline | allow / host_mode_safe_only_rule, approved=true, plan present | 1 / 1 / 1 | facts from the exact `ls apps/cli` argv |
| N03/N06 wrong premise | foreign-root evidence | decline | ask / host_workspace_realpath_authority, approved=false | 0 / 0 / 0 | none |
| Q3 toggle | own vs foreign | decline | allow vs ask | 1/1/1 vs 0/0/0 | cause is the real premise |
| N04 hard deny | own + explicit deny rule | approve | deny / host_hard_deny, approved=false | 0 / 0 / 0 | none — deny is not settlable |
| approved ASK | no evidence | approve | ask, one pending card settled yes | 1 / 1 / 1 | exact argv `ls` + `["apps/cli"]` |
| P02 empty token | own | decline | ask / host_mode_safe_only_fallthrough | 0 / 0 / 0 | none |
| N02 lossy collision | own | decline | ask, one pending card | 0 / 0 / 0 | none |
| Q1 in chain | own, mode ALL | decline | ask / host_mode_all_argv_projection_indeterminate | 0 / 0 / 0 | none |
| P03 legacy shell | own | decline | allow | 1 / 1 / 1 | facts from `ls apps/cli` shell text |
| N07 prepare fails | own | decline | allow (approved) | 1 / 1 / 0 (prepareFailures=1) | objectiveCompleted=false |
| N09 silent output | own | decline | allow | 1 / 1 / 1, exited 0 | deliveredFacts=[] => objectiveCompleted=false |
| P04 typed batch | own | decline | allow | 1 / 2 / 2 | both facts, member ORDER preserved |
| N08 duplicate settlement | foreign | approve | ask | 1 / 1 / 1 | second settlement of the SAME id returned false (at-most-once) |

## Inherited rows not re-implemented here

- N01 strict schema / malformed / foreign-field refusal and the A1 registration-selector
  ablation (typed rejected on the default registration; legacy string identical on both
  registrations): `w1/parent-admission-witness.json` (23/23 passed) re-run on the
  current tree.
- N10 shell AST / quoted literal / heredoc conservation: incumbent
  `structured-command-risk.*` and AAR witnesses (inherited).

No production delta was required for Q3: the causal seam already exists in the real
coordinator + host callback chain; the C2 work is using it properly.
