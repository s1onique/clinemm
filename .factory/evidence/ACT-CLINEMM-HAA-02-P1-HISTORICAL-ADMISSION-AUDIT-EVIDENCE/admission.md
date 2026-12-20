# ACT-CLINEMM-HAA-02-P1 — Admission and custody

## Identities

| Field | Value |
| --- | --- |
| ACT_ID | ACT-CLINEMM-HAA-02-P1 |
| Title | Historical Admission Audit Evidence (Phase II, bounded production audit/diagnostic capability) |
| Epic | HAA-02 — Phase II, production delivery |
| Predecessor | ACT-CLINEMM-HAA-02-10 (D3 HAA02_10_HISTORICAL_PROVENANCE_UNAVAILABLE_INVESTIGATION_ARCHIVED) |
| Repository | /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review |
| Origin | git@github.com:s1onique/clinemm.git (sanitized, expected) |
| Branch | main |
| ENTRY_HEAD | 602620e97520b9a13927590a0c7ca79ab1ad5ea9 |
| ENTRY_TREE | 70dd2cb49ccde0a35edf674b71416aa265946ed2 |
| SUBJECT_HEAD | ab3f6debae24f41e2abf988785585a9b03b34f9f |
| SUBJECT_TREE | 51d3fe630c285050db708b07af910109b35fbe59 |
| FINAL_HEAD / FINAL_TREE | recorded in the terminal report after the evidence commit (not self-referential) |
| Terminal disposition | **D2 HAA02_P1_PASSIVE_AUDIT_PARTIAL** |

Entry custody: tracked/staged clean at ENTRY_HEAD (no untracked ACT files yet), no
active Git operation (MERGE_HEAD / CHERRY_PICK_HEAD / REVERT_HEAD / BISECT_LOG /
rebase-merge / rebase-apply absent), no stashes, single worktree (main). No
fetch / recreate / backfill / prune performed. Receipt: `raw/00-entry-custody.txt`.

This ACT is a **bounded production passive-audit delivery**: it adds one isolated
passive, read-only retrospective audit component and its qualification suite.
Production delta = two new source files (the isolated passive reader and its focused
test suite); **no existing production file was modified**.

## Predecessor custody (preserved, frozen bytes)

Verified immediately before the evidence commit against each root's own
`SHA256SUMS` (`raw/04-predecessor-custody.log`):

| Root | Files OK | FAILED/MISSING |
| --- | --- | --- |
| HAA-02-05-C1 (presentation transport/attribution conservation) | 13 | 0 |
| HAA-02-07 (runtime admission-evidence correspondence) | 15 | 0 |
| HAA-02-08 (admission-evidence contract + formal qualification) | 15 | 0 |
| HAA-02-09 (passive admission-evidence representation) | 15 | 0 |
| HAA-02-10 (historical audit producer provenance) | 11 | 0 |

5 roots, 69 files OK, 0 FAILED. HAA-02-08 formal source and HAA-02-09 test-only
representation are byte-preserved and were not modified.

## Real predecessor identity (discovered, not hinted)

The task hints named HAA-02-10 as `602620e97520b9a13927590a0c7ca79ab1ad5ea9` /
tree `70dd2cb49ccde0a35edf674b71416aa265946ed2`; this matches the actual
ENTRY_HEAD/ENTRY_TREE (the HAA-02-10 evidence commit, parent of this ACT's subject).
No ancestry gate was invented; predecessor integrity rests on the verified
`SHA256SUMS` above.

## Selected retrospective observation boundary (W0/W1 outcome)

**Selected boundary:** the incumbent host-generated **v2-capture diagnostic JSONL**
(`apps/vscode/src/sdk/v2-capture.ts#emitV2Capture`), read passively (read-only) by
the new isolated module `apps/vscode/src/sdk/historical-admission-audit.ts`.

**Eligibility (source-verified):**
- It is a real host-side, write-only diagnostic observation sink outside admission
  authority, tool dispatch, scheduling and execution control.
- Its approval-decision chain observes the **composed host POLICY decision**
  (`hostDecision.compose.v2`: allow/ask/deny + source) at the approval-request
  boundary plus request-scope `approval.entry.v2` / `approval.terminal.v2`.
- It does **NOT** observe the runtime ADMISSION decision (HAA-02-06/07/08/10:
  admission is in-memory only, `agent-runtime.ts:13728-13755`).

**Narrower truthful fact (D2, not D1).** Because the historical ADMISSION decision is
unobservable from any incumbent passive source, this ACT qualifies the narrower
truthful passive observation: a retrospective host-policy-decision observation with
explicit provenance, attribution limits, availability, acknowledgment limits and
constant non-claims. It does **not** fabricate admission semantics; every observation
keeps `event.admissionFact = "NotEstablished"`.

**Attribution limits (source-verified).** Decision-chain records carry only
`correlationId` (per-request short ULID tail) + `commandDigest` (sha256 prefix), no
`toolCallId`, no session id and no revision binding. The observation reports
`correlationScope: "RequestScopeOnly"`, occurrence attribution
`NotEstablishableFromSelectedSource`, session attribution
`NotRecordedBySelectedSource`, revision correspondence `RevisionUnknown`; correlation
reuse or conflicting observations is `AmbiguousIdentity`, never a positive fact.

## Bounded authorization (what was done / not done)

**Authorized and performed:** read incumbent production monitoring/audit/diagnostic
source and tests (v2-capture.ts, v2-capture tests, sdk-interaction-coordinator.ts,
SdkController.ts, HAA-02-09 candidate + suite, diagnostics docs, capture collector);
select the existing host-generated retrospective boundary; implement one isolated
passive read-only audit component + readback + human readout; qualify it with
synthetic inert observations in disposable test storage; run incumbent regressions,
repository-hygiene and extension-typecheck; settle host-verifiable obligations in
the Factory ledger; commit ACT-owned source/tests and evidence separately.

**NOT done (out of scope):** any change to admission/approval authority, tool
dispatch, invocation gates, scheduling, model behavior, task continuation, execution
wrappers or controller decisions; no pre-effect record barrier, write-before-effect
ordering, operational journal, recovery, retry/replay, redispatch, restoration or
resumption authority; no new tool adapter, shell execution, network effect, live
provider, MCP, real task/session data, credential, destructive fault injection,
real crash/restart test, or any verification requiring an actual effect; no new
operational UI action, public wire/protocol extension, remote log destination,
storage migration or general logging subsystem; no admission fact manufactured from
a model payload, policy decision, result presence, timestamp or caller-asserted
identity; no VSIX, release, push or live qualification.

## Scope freeze

Only these two source files were added:
- `apps/vscode/src/sdk/historical-admission-audit.ts` (isolated passive reader)
- `apps/vscode/src/sdk/__tests__/act-clinemm-haa-02-p1.historical-admission-audit.test.ts` (Q0–Q9)

Evidence root (this directory) is the only other added content. Fixture isolation:
`mkdtempSync(tmpdir())` roots removed after every case; no ambient `~/.cline` store
touched; no host permission broadened.
