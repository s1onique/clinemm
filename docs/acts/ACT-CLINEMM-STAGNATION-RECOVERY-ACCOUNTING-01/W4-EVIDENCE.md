# ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01 (SRA-01) — W4: EVIDENCE SURVIVABILITY

**Alias:** SRA-01
**Phase:** W4 — evidence survivability

---

## 1. THE QUESTION W4 MUST ANSWER

> Ensure terminal recovery accounting can be exported after the corresponding
> runtime has stopped, using existing retention infrastructure where possible.
> Distinguish prepared, injected, provider-bound, superseded and unknown
> outcomes. No raw prompt capture by default.

---

## 2. THE INCUMBENT INFRASTRUCTURE THIS REUSES

W4 introduced **no new export path**. It reuses the incumbent retention and
export chain end to end:

| Stage | Incumbent production component |
| --- | --- |
| Capture | `ExecutionStagnationDecisionHistory` — the bounded ring buffer (`sdk/packages/shared/src/agents/execution-stagnation-decision-history.ts`), 512 records / 262 144 bytes, with eviction and append-failure disclosure |
| Runtime emission | `AgentRuntime.buildExecutionStagnationTerminalEvidence` → the `stagnationDecisionHistory` payload on the abort observation |
| Recorder | the REAL `modelBehaviorTraceSink` (`apps/vscode/src/sdk/model-behavior-trace-runtime.ts`) |
| Projection | `projectStagnationDecisionHistory` (`apps/vscode/src/sdk/incident-evidence-mbt-facts.ts`) — the privacy-safe closed-vocabulary projection |
| Bundle | `buildAutomaticIncidentExportBundle` (`apps/vscode/src/sdk/automatic-incident-export.ts`) |
| Archive | `writeAutomaticIncidentZip` — the REAL archive writer |

The witness reads the archive back with the system `unzip`, so it observes the
artifact a reviewer would actually receive, not an internal structure.

---

## 3. THE SURVIVABILITY WITNESS

**File:** `apps/vscode/src/sdk/__tests__/execution-stagnation-recovery-accounting-export.sra01.test.ts`

The trajectory is executed by the REAL `AgentRuntime`; the runtime TERMINATES;
the incident bundle is built by the REAL bundle builder; the archive is written
by the REAL archive writer; and the archive is then read back.

### 3.1 The survivability claim

**The terminal recovery accounting survives the runtime's stop.** After the run
has terminated with `stopReason: "execution_stagnation_recovery_exhausted"`,
the exported archive still carries:

* the decision history (`stagnationDecisionHistory`, non-empty);
* the terminal snapshot (`stagnationTerminalEvaluation`,
  `stagnationTerminalOutcome`, the effective thresholds);
* the truncation/coverage disclosure
  (`stagnationDecisionHistoryTruncated`, `stagnationDecisionHistoryDroppedCount`,
  `stagnationDecisionHistoryRetainedCount`).

### 3.2 The outcome distinction

Each exported `recovery_injection` record carries its outcome token, and the
exported token is constrained to the closed vocabulary:

| Outcome | Exported | Provider-bound identity |
| --- | --- | --- |
| `injected` | yes | `modelRequestId` present — the request the provider actually received |
| `prepared_not_injected` | yes (retained for backward compatibility) | absent |
| `prepared_transcript_not_delivered` | yes | absent |
| `superseded` | yes | absent |
| `unknown` | yes | absent |

So a reviewer reading the archive can tell **which** interventions reached a
provider-bound request and **which** did not — the distinction that the incident
archive could not express.

### 3.3 NO RAW PROMPT CAPTURE BY DEFAULT

The witness asserts that the archive contains **none** of:

* the tool input (`absent-job`),
* the model prompt (`do the thing`),
* the tool path (`src/example.ts`).

This is the incumbent privacy property: a decision record carries only
closed-vocabulary verdicts, numeric counters, boolean predicates and opaque
identities. The W3 repair adds tokens to that closed vocabulary; it adds no
free-form text and no content capture.

### 3.4 The identity join survives export

The exported records remain joinable by identity, not by chronology: the
`recoveryAttemptRef` survives export on every injection record, and the
`modelRequestId` survives on the delivered ones. A reviewer can therefore walk
charge → attempt → request → outcome entirely inside the archive.

---

## 4. THE INCIDENT ARCHIVE'S OWN GAP — AND WHAT CHANGED

The incident archive this ACT was opened against carries
`evidence-execution-stagnation-decision.jsonl` as a **0-byte file**. The
decision history was never exported by the incident capture.

Two facts follow, and they are different in kind:

1. **The gap is in the CAPTURE COVERAGE, not in the retention.** The
   `ExecutionStagnationDecisionHistory` ring buffer DID hold the records — the
   runtime recorded them, and the projection accepts them. The incident archive
   simply did not include that evidence file's content.
2. **The gap in the vocabulary is what the incident could not have read even
   had it been exported.** The incumbent `prepared_not_injected` token cannot
   distinguish "the runtime prepared it and the request-shaping seam dropped
   it" from "the runtime never prepared it". That is the W3 repair.

W4 addresses the first fact by proving the surviving path works end to end
through the REAL archive writer; W3 addresses the second.

---

## 5. THE EXECUTED EVIDENCE

```
$ bun x vitest run src/sdk/__tests__/execution-stagnation-recovery-accounting-export.sra01.test.ts
 ✓ src/sdk/__tests__/execution-stagnation-recovery-accounting-export.sra01.test.ts (1 test) 54ms
 Test Files  1 passed (1)
      Tests  1 passed (1)
```

The witness drives the REAL runtime to a REAL terminal stop, builds the REAL
incident bundle, writes the REAL archive, and reads the artifact back with the
system `unzip`.

---

## 6. EVIDENCE LIMITATIONS

* The model transport and the tool handler are synthetic and labelled; the tool
  inputs are classification inputs only and are never executed as commands.
* The archive is written to a temporary directory and read back in the same
  process; the witness does not exercise an archive-transport failure mode.
* The `superseded` and `unknown` tokens are **expressible** in the export
  (the closed vocabulary accepts them), but the incumbent runtime does not
  currently emit them: no production path was found that abandons a pending
  injection between the charge and the request assembly. Their presence in the
  vocabulary is therefore a forward-looking affordance, not an observed
  emission. The witness asserts their *exportability*, not their occurrence.
* The decision history is bounded by design (512 records / 262 144 bytes). A
  very long incident evicts the oldest records, and the eviction is DISCLOSED
  through `stagnationDecisionHistoryTruncated` and the dropped range — so a
  missing predecessor is identifiable as missing rather than inferred to have
  never existed.
