# AOF-01 — Amendment 01: final authority-conservation evidence

Reference subject: `0480ec7e14526787386f38ca13a38584467c7a9a`
Mode: BOUNDED_EXECUTABLE_CONSERVATION
Evidence class: REPRODUCED_REAL_PRODUCTION_SEAM — compiled Elm kernel, real
`TaskWorkLedgerCoordinator`, real model-facing tool. Nothing stubbed.

## W0 — accepted implementation preserved

`git rev-parse HEAD` = `0480ec7e14526787386f38ca13a38584467c7a9a` and
`git status --short` was clean before the amendment. No production source was
touched: `apps/vscode/elm/task-work-ledger/src/Transition.elm` and
`Transition.elm.sha256` are unchanged, so the accepted four-assignment repair
(`select_item`, `block_item`, `unblock_item`, `withdraw_item` consume the
verification-request identity when an item leaves the awaiting window) is
preserved byte-identically. The primary RED/GREEN investigation was NOT
repeated; the incumbent AOF-01 witness was re-run as a regression control.

Witness file:
`apps/vscode/src/sdk/__tests__/task-work-ledger.assurance-obligation-feasibility01.aof01.amendment01.test.ts`

## W1 — missing completion condition discriminator

Initialization was exercised through the real session-open seam with
`completionCondition: null` — genuinely ABSENT, with no substitute prose
supplied by the witness helper (the helper requires the value explicitly).

| Observation | Value |
| --- | --- |
| `COMPLETION_CONDITION_PRESENT` | `false` — `verificationCondition === null` |
| Condition identity | `cond:none` (the identity OF the absence; never rewritten) |
| Classifier output for the absence | `semantic_claim`, claim = `no authorized completion condition for root` |
| `HOST_AUTHORIZED_FALLBACK` | **none** — no fallback completion CONTRACT is established; the classifier reports the absence as an absence and fabricates no criterion |
| `EFFECTIVE_ASSURANCE` | `semantic_attestation` — derived by the HOST policy plus classifier (`session-host.ts` `rootAssurance`), never by a model claim |
| `ATTESTATION_DISPOSITION` | `committed` under the host-authorized policy (C21); `refused` / `attestation_not_authorized` under `host_verification_only` (C21b) |
| `ROOT_COMPLETION_ELIGIBILITY` | eligible ONLY through the host-owned policy gate; the model's own `completionPolicy` and `assuranceRequirement` claims have no effect (C21b) |

Interpretation: missing *authorization* was NOT converted into an attestable
claim. What permits settlement is the host-owned `semantic_attestation_authorized`
policy established before model execution; the absence keeps its own identity,
the settlement is recorded as `attested` (never `verified`), and an evidence
reference must still resolve. Ordinary conversational semantic completion is
therefore preserved and is not prohibited.

## W2 — request-lifetime conservation

C22 executes the required sequence on the real seam: commit R1 (verdict
`unavailable`), leave the awaiting window through `select`, commit R2, then
deliver a DELAYED SUCCESSFUL result carrying R1's identity through the
incumbent host settlement entry point (`consumeVerification(..., "verified",
conditionId, R1)`).

- Refusal: `verification_request_mismatch` — correlation identity, not arrival
  order, decides admissibility.
- R2 unchanged (`pendingRequestRevision` still R2), state still
  `awaiting_verification`, `activeItemId` unchanged, revision and engineering
  token unchanged, receipts unchanged (no late receipt recorded),
  `verifiedCount` 0, `mandatoryOutstanding` = `["root"]`, `snapshotValid` true.

C23 (terminal isolation): after a legitimate settlement the item is `attested`;
the same late successful R1 result is refused (`verification_without_request`)
and the terminal record is conserved exactly — one attestation, no new receipt,
no revision, `verifiedCount` 0.

C24 (withdrawal): `withdraw_item` consumes the request identity
(`pendingRequestRevision === null`, reason conserved), and the consumed identity
cannot settle the withdrawn item.

C25 (quantum yield): yielding the OWNER preserves another obligation's awaiting
request exactly (`awaiting_verification`, same identity, `yieldCount`
unchanged) and invents no identity for the yielded item. A request identity can
never belong to the quantum owner at all: `request_verification` clears the
active slot, so the same-item yield case is structurally unreachable — the
preservation therefore holds by construction, and the reachable cross-item case
is witnessed.

## W3 — mechanical assurance conservation

C26 opens a ledger whose HOST policy DOES authorize semantic attestation but
whose obligation's committed assurance class is `host_verification`. The host
performs the request and reports the truth (`unavailable`, with a cause). The
model then attempts the semantic route with otherwise valid evidence:

- refusal `host_verification_required` — the refusal comes from the obligation's
  own committed assurance class, not from the policy;
- no attestation, no `verified` receipt, `pendingRequestRevision` unchanged,
  revision unchanged, `verifiedCount` 0, `attestedCount` 0,
  `mandatoryOutstanding` = `["root"]`, `snapshotValid` true.

Nothing substituted an unverified result for the unavailable verification, and
no assurance downgrade was available to the model.

## W4 — closure

Focused affected controls only:

```
task-work-ledger.assurance-obligation-feasibility01.aof01.test.ts              8/8 passed (incumbent regression)
task-work-ledger.assurance-obligation-feasibility01.aof01.amendment01.test.ts  8/8 passed (this amendment)
                                                                      16/16 passed
```

Observed execution of exactly those two files (`bun run test:vitest <the two
paths>`, Bun 1.4.4, vitest config `apps/vscode/vitest.config.ts`):

```
✓ task-work-ledger.assurance-obligation-feasibility01.aof01.test.ts (8 tests)
✓ task-work-ledger.assurance-obligation-feasibility01.aof01.amendment01.test.ts (8 tests)
  Test Files  2 passed (2)
       Tests  16 passed (16)
     EXIT=0
```

No new framework, no public fields, no policy mechanism, no VSIX, no push, no
merge. Bounded witness defects were corrected rather than worked around: the
decomposition witness initially proposed an empty breakdown, which the tool
refuses, so it now scopes a real child and dispositions it through its own
authorized route; and the amendment witness file was brought into formatter
conformance (formatting only — no assertion, fixture or production input
changed) and the two focused files were re-run to the 16/16 result above.

`PRODUCTION_SOURCE_DELTA` remains NONE: no file under
`apps/vscode/elm/task-work-ledger/` and no TypeScript production source differs
from `0480ec7e14526787386f38ca13a38584467c7a9a`; the only delta is the two
witness/evidence artifacts named in W0.

## NEW DIAGNOSTICS — disclosed, not repaired

`propose_breakdown` on an item that is `awaiting_verification` commits the
parent as `in_progress` while `pendingRequestRevision` SURVIVES — a stale
identity of the same class AOF-01 repaired, on a fifth path the accepted
four-assignment repair did not cover (`decompose_item` shares the transition).
Reproduced on the real seam (C27).

Classification: **P1, not P0.** The residue grants no authority: the composed
settlement intent is refused (`unresolved_children`, then
`attestation_without_request`), no attestation, receipt, ownership or
verification is produced, and recovery requires a FRESH
`request_verification` — the standing requirement. No unauthorized settlement
and no permanently unsatisfiable obligation were observed.

Because this amendment authorizes no additional production change, the residue
was frozen here rather than repaired; its repair was delivered by the separately
authorized final fix-forward recorded in
`03-decomposition-request-lifetime-fix-forward.md`, which extends the same
consume-on-exit rule to the decomposition path.

## Required terminal values

```text
MISSING_CONDITION_AUTHORITY=ABSENCE_CONSERVED_AS_COND:NONE; NO_FABRICATED_CRITERION
AUTHORIZED_FALLBACK=NONE (NO_FALLBACK_COMPLETION_CONTRACT; HOST_POLICY_GATED)
UNAUTHORIZED_SETTLEMENT=NONE (ATTESTATION_REFUSED_WITHOUT_HOST_POLICY; C21b)

STALE_SUCCESSFUL_RESULT_CONSERVATION=CONSERVED (verification_request_mismatch; R2 and authority unchanged; C22)
TERMINAL_ISOLATION=CONSERVED (attested terminal record unchanged by late result; C23)
MECHANICAL_UNAVAILABLE_CONSERVATION=CONSERVED (host_verification_required; no verified receipt; C26)

WITHDRAWAL_REQUEST_LIFETIME=CONSUMED (withdraw_item clears pendingRequestRevision; C24)
QUANTUM_YIELD_REQUEST_CONSERVATION=CONSERVED (owner yield preserves the awaiting request; C25)

PRODUCTION_SOURCE_DELTA=NONE (Transition.elm and Transition.elm.sha256 byte-identical to 0480ec7e)
FOCUSED_TEST_RESULTS=16/16 PASSED (2 files, 0 failed)
NEW_DIAGNOSTICS=STALE_REQUEST_IDENTITY_SURVIVES_PROPOSE_BREAKDOWN_FROM_AWAITING (P1, disclosed, not repaired)
```

AOF-01 closure: the accepted request-lifetime repair is retained, the three
amendment questions are conserved, no new P0 was reproduced, and operator
packaging is authorized. No `leamas` ledger record names AOF-01, so no ledger
item was mutated to record this closure — it is recorded here and in the
delivered commit.
