# ACT-CLINEMM-OPD-01-C9-C2-C10-P-PLUS-MINUS-DECISION-AND-TERMINAL-CORRESPONDENCE-CLOSURE-01

**Status: D2 — PARTIAL, EXACT REOPEN REQUIRED.** Do **not** read this as D1.

`BOUNDED_B3_B4_AND_P_PLUS_MINUS_DISPOSITION = D2_C9C2_C10_PARTIAL_EXACT_REOPEN_REQUIRED`
`OVERALL_P_C9C2_OPD_DISPOSITION = NOT_PROMOTED`
`PRODUCTION_DELTA = NONE`

This ACT was NOT completed to D1. The bounded B3/B4 decision → executor →
authentic terminal → effective-settlement correspondence chain that C10 was
chartered to close is **not qualified**. Only the bounded W0 custody +
integrated-tree conservation preflight was executed and established. Root is
left **not attested** (per the contract: "D2 leave root not attested … even if
host invites attestation").

## 1. What was actually established (executed, observed)

### 1.1 W0 — custody at execution

Observed at execution (not the preparation observation):

- `ENTRY_HEAD = 6d501ab5f1076677b0a18406fcc7ec1a6f925ea0`
- `ENTRY_TREE = e5a3b29686e89179339e6feb9ac34b25bd9502a2`

HEAD had advanced past the preparation observation `34224716d…` through the
TWL terminal-duration telemetry integration (`391ecc40b`, `3bed87885`), the
AA-05-32 work and evidence-only commits, and the IWAD evidence commits.
Ancestry was preserved (no reset/rebase/cherry-pick/stash). No unexpected
tracked dirt was present at entry (`git status --short` clean for tracked
files).

### 1.2 Frozen-custody verification (byte-exact)

The four frozen C9 qualification files were verified byte-exact against the
preparation-anchored SHA-256 values:

| Path | SHA-256 | Matches preparation |
| --- | --- | --- |
| `apps/vscode/src/sdk/__tests__/opd01c9c2c9.registered-bound-start-capture.test.ts` | `1755f6e1a4844d2226893d20459f5ee39285ecb322f62bfb0214283e176dc028` | yes |
| `tools/formal-verification/verification/opd01c9c2c9.correspondence-comparator.ts` | `fa3330046c78867e23e74c06520680ab1f10c63961cef842cd357ea7e6276c3c` | yes |
| `tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.dfy` | `40966dbf8f0172fc0e3312d27d6e58c335010b0173ebf3cd166ae863fc97d1bb` | yes |
| `tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.harness.dfy` | `77c0d344c737642c6827f3bb0ea1769cda83561bab2050b62d0d1351a51dc2ec` | yes |

Preparation-path correction (P1, corrected in the successor without rewriting
history): the ACT preparation text recorded the C9 witness at
`apps/vscode/src/sdk/tests/…`; the actual committed path is
`apps/vscode/src/sdk/__tests__/…`. The four hashes above are the real committed
files.

Production anchors at execution: 5 of 6 matched the preparation values;
`SdkController.ts` differed (`38ea3bbe…` vs preparation `a1fc4d0a…`) because of
the TWL terminal-duration telemetry integration commits, exactly as the ACT
anticipated ("no inheritance of an exact-subject executable PASS to the new
tree"). The unchanged anchors:

| File (under `apps/vscode/src/sdk/`) | SHA-256 |
| --- | --- |
| `sdk-interaction-coordinator.ts` | `1f63089ee40c622e98fd76192e133b29c277f93c913b371a6241b64bd7ce2e73` |
| `sdk-session-event-coordinator.ts` | `2ce8738bebabf428452d21e363a1f953e36ec136dea31567a8048cc6959b78b0` |
| `sdk-session-lifecycle.ts` | `1a90cd362bccdddcf173e2ba73fb5f3beefe09f6b8039416fb5f8b243c0f1f33` |
| `sdk-task-start-coordinator.ts` | `8b051b1d7c1010acb089f77cec44db8d5ab415b49d21ee6db08693a343ae801a` |
| `approval-request-identity.ts` | `cca213f9e9e0f313907837610320b105d85dc276f2fc67d048a25ad24b693137` |

The C9 ACT manifest was verified independently (`shasum -a 256 -c SHA256SUMS`
from its own directory): 17/17 entries OK.

### 1.3 Toolchain (discovered, not assumed)

- Pinned formal shell `nix develop path:./tools/formal-verification`:
  Dafny 4.11.0, Z3 4.16.0, Node v22.22.3.
- `bun 1.4.4` at `$HOME/.bun/bin/bun` (C9 used a homebrew `bun 1.3.14`;
  discrepancy recorded — no pinned alternates were present).
- `python3` at `/run/current-system/sw/bin/python3`; `nix` at
  `/run/current-system/sw/bin/nix`.
- This is a Nix host — there is no `/opt/homebrew/bin/bun` here (C9 ran on a
  different host). A writable `XDG_CACHE_HOME` was required for `nix develop`
  because the default nix fetcher cache is read-only in this environment; the
  preflight script sets it in-script (a bare `VAR=val cmd` prefix is rejected by
  the task policy as a composed shell request).
- `bignumber.js` resolves from `$ROOT/tools/formal-verification/node_modules`
  (confirmed present under that absolute path).

### 1.4 Integrated B1/B2 conservation preflight — GREEN

Executed on the integrated ENTRY tree (`evidence/w0-preflight.sh`):

- Frozen C9 compiled oracle freshly rebuilt:
  `oracle_build_exit=0`, `Dafny program verifier finished with 2 verified, 0
  errors`, `node` run exit 0, `expected_rows=8`.
- Real C9 witness re-executed through incumbent Vitest: **3 passed (3)**.
- Strict C9 comparator on the fresh expected/observed pair:
  `status=GREEN requiredRows=8 executedRows=8 comparedFields=134
  passedFields=134 problems=[] mismatches=0`.
- Frozen C8 witness re-executed: **2 passed (2)**.

This conserves the accepted C9 B1/B2 result on the new integrated tree. It is a
conservation check, not a re-open of B1/B2 and not C10 evidence.

## 2. What was NOT established (this is why D2, not D1)

None of the C10 substantive deliverables were produced or executed:

- **W1** — the versioned C10 witness
  (`opd01c9c2c10.p-decision-terminal-correspondence.test.ts`) extending the C9
  real-seam route through matched YES/NO → resolved approval → runtime
  continuation → executor admission (P+) / zero affirmative admission (P−) →
  producer terminal → registered callback → owner admission → committed
  terminal publication. Not delivered. No P+ or P− C10 trace was executed.
- **W2** — the C10 Dafny successor model + harness
  (`opd01c9c2c10.p-decision-terminal-successor.dfy` and its harness), the strict
  C10 comparator, and the first executable strict GREEN. Not delivered.
- **W3** — fresh per-file verify + transitive audit of the C10 closure, compiled
  oracle regeneration, the M1–M9 semantic mutants, the comparator/admission
  controls, and the fresh replay. Not delivered.
- **W4** — sealing (REPORT/SHA256SUMS/raw records/mutation+control logs/replay),
  the source+evidence commits, the mandatory repository-hygiene and
  extension-typecheck gates on a final clean committed subject, and bounded
  attestation. Not delivered.

Accordingly **no C10 evidence exists**; the historical C6 RED stays sealed and
is not relabeled as a passing C10 comparator. Nothing in this ACT promotes the
broader P family, C9-C2, OPD, canonical VTK/CQ, artifact or live status.

## 3. Source map that was established (grounded on live source)

This reconnaissance is the durable partial result of the session and is what a
reopened C10 should build on (line references at ENTRY tree):

- **Decision admission** — `SdkController.askResponse` (~6917) refuses a
  stale/unbound bound decision at entry
  (`isBoundApprovalDecisionResponse(taskState.askResponse, approvalRequestId) &&
  !hasMatchingPendingToolApproval(...)`). A matching decision flows through
  `performCanonicalTurnStart` (~7051, writer `controller-ask-response`) →
  `SdkFollowupCoordinator.askResponse` (~115) →
  `SdkInteractionCoordinator.resolvePendingToolApproval` (~1264), which consumes
  the pending slot exactly once, computes `approved = responseType ===
  "yesButtonClicked"`, writes phase `streaming` with writer
  `interaction-resolve-tool-approval-yes-no` (~1323), and resolves the approval
  promise with `{approved, executionPlan|reason}` (~1346).
- **Approval identity** — `approval-request-identity.ts`:
  `isBoundApprovalDecisionResponse` (YES/NO + non-empty id) and
  `approvalRequestIdentityMatches` (exact equality); the minted id is
  `apv1.session.epoch.messageTs.toolCallId` — a distinct namespace from the
  runtime `runId`.
- **Approval mint** — `handleRequestToolApproval` (~432) installs
  `pendingToolApprovalResolve` / `pendingToolApprovalMessage` (incl.
  `approvalRequestId`) and returns the `approval` promise.
- **Terminal admission** — `handleSessionEvent` gates `done` BEFORE translation
  (~5905–5933): `terminalEventOccurrence` reads `done.runId`;
  `isTerminalOccurrenceAuthorized` (~1372) compares it to `acceptedOwnerRunId`;
  `observeTerminalOccurrenceAdmission` (~2145) records the already-computed
  verdict (one verdict, one call). A rejected terminal returns (no-op). The
  admitted owner generation is sampled once (~5931).
- **Terminal branch** — ~7660–8050: the *actual* effective writer/phase is
  branch- and reason-sensitive (e.g. ordinary completion with a committed
  terminal response →
  `session-event-turn-complete-awaiting-followup`; interrupted → `resumable`
  writer `session-event-turn-complete-interrupted-resumable`; the deferred /
  straggler-preserve path deposits a `deferredContinuation` marker and writes
  `session-event-turn-complete-resumable-straggler-preserve`). C10 must not
  hardcode the old C6 `resumable` expectation.

The historical C6 witness (`opd01c9c2c6`, 444 lines) used the fixture
`buildHostSeam` + `SdkController.prototype.askResponse` and delivered
`handleSessionEvent` DIRECTLY (disallowed), assigned the decision from the
request (disallowed) and swallowed a terminal timeout (the row-04 defect). C10
must extend the C9 real-`Controller` + `initTask` + registered-transport route
instead — that is the seam the W0 preflight conserved. Note that the C9 route's
`Controller` is constructed via `new Controller(makeStubContext())` and reaches
`this.task` through the task-start `setTask` wiring (SdkController ~3746), so
the real `askResponse` entry is reachable on that route.

## 4. Exact reopen condition

Reopen this ACT (a fresh C10 attempt) at **W1**, on a freshly observed entry
tree, to deliver the complete chain in §2: the versioned C10 witness over the
C9 real-seam route for BOTH P+ and P−, the C10 Dafny successor + harness, the
strict C10 comparator, the executable strict GREEN, the fresh per-file
verify/audit, the M1–M9 semantic mutants, the comparator/admission controls, the
fresh replay, and the sealed evidence — with `PRODUCTION_DELTA=NONE` throughout.
HALT_NEW_P0 if a genuine new production failure with a real-seam discriminator
emerges.

## 5. Evidence index (this directory)

- `evidence/w0-preflight.sh` — the executed W0 conservation preflight runner.
- `evidence/w0-preflight.log` — its captured output (ENTRY subject, oracle
  build/run exits, C9 witness count, strict C9 comparator result, C8 witness
  count).
- `evidence/w0-strict-conservation.json` — the C9 strict comparator JSON
  produced by the preflight (8/8 rows, 134/134 fields, 0 problems, 0
  mismatches).
- `SHA256SUMS` — manifest of this ACT directory (excluding itself).
