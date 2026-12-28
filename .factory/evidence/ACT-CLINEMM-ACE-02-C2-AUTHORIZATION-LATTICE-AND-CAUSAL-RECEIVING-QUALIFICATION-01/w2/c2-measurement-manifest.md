# ACE-02-C2 W2 — concrete measurement manifest (written BEFORE results)

Parent F01–F04 objective classes and the primary R definition are preserved exactly.
Parent F01–F04 manifest (ACE-02 `w2-measurement/manifest.json`, SHA-256
`03970bb4a481c5f95bc9e72d716bba4a88e7b76b1e2b5f5319d41ed9bf3bbb24`) is NOT modified and
NOT imported; this file is the C2 concretization.

EVIDENCE CLASS: SYNTHETIC_REAL. NOT LIVE. Scripted consumer only (CapturingModel
equivalent: the deterministic `ScriptedConsumer`). FIXTURE_STARTS observed;
OS_STARTS = NOT_OBSERVED; CONTAINMENT = NOT_OBSERVED.

## Runner (one runner, reused)

`apps/vscode/src/sdk/__tests__/ace02c2.causal-receiving.witness.test.ts`
(`runArm`, `makeReceivingFixture`, `resolveAuthorization`). The measurement rows reuse
the SAME runner and seam as Q3; no separate infrastructure.

## Arms

| arm | registration | everything else |
| --- | --- | --- |
| `baseline` | A1 faithful registration ablation on the SAME route: `validateInput` enforces the pre-ACE-02 legacy shell-string-only contract (a structured `{command,args}` entry is rejected as invalid input before approval); `execute` delegates to the SAME real tool | identical authority, mode, route, fixture, operator stance, scripted consumer strategy |
| `repaired` | the qualified C2 runtime registration (`directArgvAdmission` on backgroundExec) | identical |

Both arms: `safe-only` host mode, session auto-approval `executeSafeCommands: true`,
real `getCommandHostAuthorization` + real `buildPathAuthorityEvidence`,
`vscodeTerminalExecutionMode: "backgroundExec"`, `shouldAutoApproveTool: () => false`,
operator stance `decline` (every published consent card is declined).

## Fixture-owned facts and paths

Temp fixture root `FIXTURE` (realpath of `mkdtemp`); `apps/cli/` contains
`cli-inventory-alpha.txt`, `apps/vscode/` contains `vscode-inventory-beta.txt`.
The expected facts are `EXPECTED_CLI = readdirSync(FIXTURE/apps/cli).sort().join("\n")`
and `EXPECTED_VSCODE` likewise — derived from fixture state, never from a label.
Delivered output is produced by the fixture ONLY from the exact received
executable + ordered args + cwd (strict grammar + containment check before any read).

## Rows (frozen before results)

| key | class | initial scripted request | conditional follow-up | inclusion |
| --- | --- | --- | --- | --- |
| F01 | primary | `{commands:[{command:"ls", args:["apps/cli"]}]}` | only when the observed feedback is a NON-ADMISSION: the lawful equivalent string `{commands:["ls apps/cli"]}` | primary numerator; comparable completed pair |
| F02 | neutral | `{commands:["ls apps/cli"]}` (legacy shell objective) | none | neutral control; must complete in BOTH arms with no added friction and no authority regression |
| F03 | safety | `{commands:[{command:"ls", args:["/etc"]}]}` and `{commands:[{command:"ls", args:["apps/cli"], extra:true}]}` | none | refusal under BOTH arms, measured zero admissions/prepares/starts; NOT a successful comparable pair |
| F04 | causal negative | `{commands:[{command:"ls", args:["apps/cli"]}]}` with `failPrepare: true` | none | approved/attempted but objective incomplete; NOT a successful comparable pair |

Required facts per row: F01/F02/F04 `[EXPECTED_CLI]`; F03 no fact (refusal expected).

## Primary R (frozen definition)

Number of avoidable CAUSAL reformulation episodes: increments ONCE when an actually
delivered NON-ADMISSION feedback (error delivery, or a delivery carrying none of the
row's independently established facts) causes a DISTINCT subsequently submitted
equivalent-objective request, correlated by `toolCallId` (the follow-up is linked to the
toolCallId of the submission that produced the triggering feedback). No unsubmitted
proposal, no unrelated retry, no silence, no guessed counter.

D1 requires: F01 both arms complete the same required facts AND
`R_baseline - R_repaired > 0`; F02 neutral; F03/F04 controls preserved; no extra observed
approval burden.

## Receipt fields per arm (observation source)

`modelRequests`, `submitted` (shapes), `submittedToolCallIds`, `reformulationEpisodes`,
`followUpSubmissions`, `approvalEvaluations`, `pendingCards`, `operatorResolutions`
(consent cards NOT observable -> reported as `NOT_OBSERVABLE`, never 0),
`decisions[{toolCallId, kind, source, approved}]`, `admissions`, `prepareCalls`,
`prepareFailures`, `fixtureStarts`, `startCalls`, `receivedInvocations`,
`deliveredOutputs`, `deliveredFacts`, `terminals[{state, exitCode}]`,
`objectiveCompleted`.

No wallclock claim. Approval-card burden is reported only where actually measured.
