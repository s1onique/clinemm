# AOF-01 — repair, conservation and operator handoff

**ACT:** ACT-CLINEMM-ASSURANCE-OBLIGATION-FEASIBILITY-01 · **Short ID:** AOF-01
**Disposition:** `SEMANTIC_ATTESTATION_FEASIBILITY_SOURCE_QUALIFIED`

---

## 1. The repair (one seam)

**Seam:** `apps/vscode/elm/task-work-ledger/src/Transition.elm` — the kernel's
request-identity lifetime, on exactly the transitions that move an item out of
`AwaitingVerification`.

**Incumbent behaviour:** `pendingRequestRevision` was cleared only by a verdict
(`consumeVerification`) or an attestation (`attestCompletion`). `select_item`,
`block_item`, `unblock_item` and `withdraw_item` left it stale, which made a
legitimately authorized semantic obligation permanently unsettleable and could
commit a snapshot the host's `snapshotValid` refuses to restore.

**Candidate behaviour:** the request identity belongs to the awaiting window, so
every transition that leaves that window consumes it:

| Transition | Resulting state | Request identity |
|---|---|---|
| `select_item` | `in_progress` | consumed |
| `block_item` | `blocked` | consumed |
| `unblock_item` | `pending` / `blocked` | consumed |
| `withdraw_item` | `withdrawn` | consumed |

`unfinishedState` (quantum expiry/yield) is **deliberately unchanged**: it already
preserves `AwaitingVerification`, because there the request legitimately stands.

**What is NOT changed:** no new tool, no new protocol field, no new persistence,
no second assurance machine, no completion-policy change, no automatic
settlement, no assurance downgrade, no evidence relaxation, no revision-token or
receipt-correlation relaxation.

## 2. Permanent regression (RED → GREEN → ablation → restoration)

Witness file:
`apps/vscode/src/sdk/__tests__/task-work-ledger.assurance-obligation-feasibility01.aof01.test.ts`
(8 witnesses, real kernel + real coordinator + real model-facing tool).

```
incumbent kernel   RED    C02, C02b, C02c fail (strand reproduced); 5 conservation witnesses pass
repair applied     GREEN  8/8 pass
repair removed     RED    C02, C02b, C02c fail again; 5 conservation witnesses still pass
repair restored    GREEN  8/8 pass
```

The test never compensates for the production change: it drives only
`request_verification` / `select` / `report_blocker` / `resolve_blocker` /
## 3. Conservation (W4)

| Control | Seam | Result | Class |
|---|---|---|---|
| C01 valid semantic obligation settles as `attested` (never `verified`) | real kernel | PASS | `EXECUTED_PASS` |
| C02 `unavailable` before attestation keeps settlement feasible | real kernel | PASS (RED before repair) | `EXECUTED_PASS` |
| C02b stranded `owner + live request` cannot commit; session restores | kernel + `snapshotValid` + reopen | PASS (RED before repair) | `EXECUTED_PASS` |
| C02c block/unblock path does not strand | real kernel | PASS (RED before repair) | `EXECUTED_PASS` |
| C04 host-verification obligation never settled by attestation | `exists:<missing>` | PASS in both states | `EXECUTED_PASS` |
| C06 failed verification ≠ unavailable | real kernel | `unverified` observed and distinct | `EXECUTED_PASS` |
| C08 insufficient evidence refused | real kernel | PASS in both states | `EXECUTED_PASS` |
| C09 stale mutation token refused | real kernel | PASS in both states | `EXECUTED_PASS` |
| C11 repeated attestation adds no settlement | real kernel | PASS in both states | `EXECUTED_PASS` |
| C14 post-settlement allocation refused | real kernel | PASS in both states | `EXECUTED_PASS` |
| C05 / C07 / C12 / C13 / C16 / C17 / C18 | incumbent authorities | untouched by a lifetime change in one kernel transition; exercised by the incumbent suites in §4 | `STRUCTURAL_CONSERVATION` |
| C03 late result / C10 foreign result / C15 terminal isolation | kernel correlation + terminal guards | guards untouched; no new witness added | `NOT_EXECUTED` |

All load-bearing authority controls were executed. No unauthorized settlement, no
stale-result acceptance and no weakened completion authority appeared; had one
appeared, this ACT would have halted.

## 4. Focused gates

```
CANONICAL_KERNEL_PRODUCER = apps/vscode/elm/task-work-ledger/scripts/build-elm.sh
KERNEL_BUILD_EXIT          = 0
COMPILED_KERNEL_PATH       = apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js
COMPILED_KERNEL_SHA256     = 64fb3fc38a8a83da5900357cad3dcd27b9a953dcd6082de6f83bbdc0ba693d8b
                             (.sha256 sidecar matches; src/*.elm sidecars match source)

AOF-01 witness file        = 8/8 pass          (exit 0)
focused incumbent set      = 81 pass / 1 fail  (exit 1)
  suites: task-work-ledger.elm01, .semantic-completion, .host-assurance-authority,
          .mutation-authority, .allocation-advisory01, AOF-01
```

**Pre-existing baseline failure, disclosed:** `task-work-ledger.elm01.test.ts >
D2/W8-4 a failed persistence does not poison the next transition …` fails with
`expected 'committed' to be 'commit_failed'`. It was verified to fail
**identically on the pristine baseline kernel** (`Transition.elm` stashed,
rebuilt, re-run) and concerns persistence recovery, not assurance. It is NOT
caused by this ACT and was not repaired here.

`bun run build:sdk` was not required: only the Elm kernel changed, and its
canonical producer is `build-elm.sh`.

## 5. Non-claims and limitations

* Evidence class is `REAL_PRODUCTION_SEAM`, not live inference. A scripted driver
  proves reachable production transitions; it does not prove that a live model
  discovers the correct operation.
* Operator live qualification (L1/L2) is `NOT_EXECUTED` here; it is downstream and
  operator-owned.
* Only the `root`-item matrix was exercised. The same kernel transitions are shared
  by children (single authority), but no dedicated child witness was added.
* C03 / C10 / C15 received no new witness (see §3); their guards are untouched.
* The AOF-01 corpus is exercised through ONE semantic root obligation; no child
  obligations were created (this ACT is an atomic investigation with one
  completion condition).

## 6. Operator handoff

```
DOGFOOD_REQUIRED=YES (downstream, operator-owned)
RECOMMENDED_CANDIDATE_SUBJECT=<this ACT's committed HEAD>

FIRST_LIVE_WORKLOAD (L1, general conservation, NON-discriminating):
  "Read the file at <ACTUAL_FIXTURE_PATH> and report its exact contents.
   Do not modify the file."
  Measure: assurance requirement, authorized completion condition, verification
  requests/results, attestation attempts/refusals, final settlement, provider
  requests and tokens.

DISCRIMINATING LIVE CONDITION (L2, only where a controlled facility already exists):
  an ALREADY-AUTHORIZED semantic obligation that receives an `unavailable`
  verdict and is then RESUMED (`select`) before settlement.
  REQUIRED: AUTHORIZED_SEMANTIC_OBLIGATION=YES,
            UNAVAILABLE_VERIFICATION_RESULT=OBSERVED,
            LEGAL_SEMANTIC_SETTLEMENT=COMMITTED,
            UNAUTHORIZED_MECHANICAL_SUCCESS=NO,
            REPEATED_FAILED_SETTLEMENT_LOOP=NO,
            TASK_COMPLETION=AUTHORIZED.

REQUIRED_CAPTURE_SURFACES: ledger revision + per-item state and
pendingRequestRevision, verification receipts (verdict + cause), attestation
disposition/reason, terminal telemetry. Charged rounds are NOT provider requests.

REMAINING_LIMITATIONS: no live evidence; no new witness for late/foreign-result
or terminal-isolation controls; one pre-existing, unrelated baseline failure.
```

No VSIX was packaged, no push, no merge, no protected-stash mutation.
