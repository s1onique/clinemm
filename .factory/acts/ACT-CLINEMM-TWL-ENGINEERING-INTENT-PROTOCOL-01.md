# ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01

- PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
- Authority: native FWL (`.leamas/ledger`)
- Predecessor: `ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01` /
  `-AMENDMENT-01`
- LIVE_SESSION: `1796056917701_ui0tc`
- ENTRY HEAD: `41e4fc9aabc1bddee6139b0b28e9eadfcd02d5dd`
- Terminal disposition: `PASS_ENGINEERING_INTENT_PROTOCOL`
- REC-06 acceptance: **pending** (unchanged by this ACT)

## Objective

Reduce model-side TWL administration while preserving deterministic transition
authority, stale-proposal protection, evidence authority and truthful completion.
Primary epistemic purpose: causal reproduction and bounded protocol repair. The
Elm architecture is not reopened: no `.elm` source was modified.

## W0 — Freeze live evidence

The session sidecars are siblings of the session directory:

```
~/.vscodium-roz/cline-data/sessions/1796056917701_ui0tc.work-ledger.json
~/.vscodium-roz/cline-data/sessions/1796056917701_ui0tc.work-ledger.init.json
~/.vscodium-roz/cline-data/sessions/1796056917701_ui0tc/1796056917701_ui0tc.json
~/.vscodium-roz/cline-data/sessions/1796056917701_ui0tc/1796056917701_ui0tc.compaction.json
~/.vscodium-roz/cline-data/sessions/1796056917701_ui0tc/1796056917701_ui0tc.messages.json
```

The ledger sidecar and the session metadata were copied **read-only** to a
private scratch directory outside the repository before analysis; only sizes,
digests, identifiers and sanitized structure are disclosed in the evidence
document. The live session continued after capture, so the on-disk sidecar
advanced; the exact frozen artifacts this ACT analysed are the copies whose
digests are recorded in `EVIDENCE.md` under "frozen capture".

The observed mutation population in messages 126–235 was independently
reconstructed from the message transcript and matched the stated population
exactly: 19 mutation attempts, 7 committed, 12 unsuccessful, 5
`stale_proposal`, 3 `duplicate_active_execution`, 2 `unresolved_blockers`, 1
missing `expectedRevision`, 1 `attestation_without_request`, and no successful
attestation.

Tool-call/result identity is preserved per message index, tool-use id,
operation, `expectedRevision`, disposition and the result's revision fields.

## W1 — One model-visible mutation token

Every model-facing TWL surface was inspected: inspect results, mutation results,
refusal results, the nested projection, the scheduling notice, completion
results and compaction-recovery instructions.

The three durable-counter substitutions are exact:

| Result (msg) | carried `revision` / `ledgerRevision` | model sent |
| --- | --- | --- |
| 193 `attest_completion` refusal | 77 / 81 | 81 |
| 221 `select` refusal | 90 / 97 | 97 |
| 233 `select` refusal | 100 / 104 | 104 |

Repair: the model-facing surface exposes exactly one revision identity —
`revision`, mirrored as the byte-identical alias `engineeringRevision`. The
durable counter is removed from every model-facing result and from the nested
projection; it remains authoritative in the operator projection
(`binding.projection().revision`), in the durable sidecar and in the ledger. No
stale proposal is rebased and no token is substituted at dispatch.

Missing mutation-authority arguments now produce a concise refusal naming the
missing argument, the operation's required set, the token in force and the next
valid action.

## W2 — Host/model scheduling coordination

The two tokens that were valid when the model received them are 76 (result at
message 181, used at message 188) and 99 (result at message 225, used at message
230). Between each result and its use the model made **no** TWL call (three and
two `run_commands` turns respectively), yet the engineering revision advanced by
exactly one commit (76→77, 99→100).

Established cause — not assumed: the engineering revision is advanced only by a
commit (`TaskWorkLedgerCoordinator.commitCandidate`), round charging explicitly
does not advance it, and the only host-initiated engineering commit on that seam
is `ensureInitialSchedulingOwner` → `select_item` after the quantum expired and
the bounded grace elapsed. The durable snapshot corroborates it: `r1-r5-evidence`
was still the active item at messages 169/191 and `r6-r10-evidence` was active at
203, i.e. ownership was re-established by the host, not by the model.

The authority conflict: a runtime-owned scheduling act committed into the same
counter that gates the model's `expectedRevision`, at a point the model can never
observe (turn-started precedes request preparation, and the notice was suppressed
because an item was active again).

Repair, at the existing runtime seam, bounded to one ownership correction: a
host-owned continuation is committed with `runtimeOwnedScheduling`, so it
advances the durable revision (it must be persisted and acknowledged) but not the
model's mutation token. The host also publishes a `host_continuation` scheduling
notice carrying the item and the still-current token, delivered at the same
turn's request. Genuine engineering movement still refuses stale proposals;
nothing is suppressed and no latest revision is substituted.

The three `duplicate_active_execution` refusals are reproduced and resolved
without model-side ownership management: selecting a different item while another
owns the quantum now composes the **existing** `yield_quantum` (returns the
current item to the parent as unfinished work) and `select_item` transitions.
Single active ownership is preserved; nothing is withdrawn, abandoned or
fabricated, and partial persistence (a yield that committed while the following
select refused) is reported as such.

## W3 — Semantic completion intent

The observed chain (evidence-bearing checkpoint → attestation refused
`attestation_without_request` → verification request → host settlement → separate
attestation) was classified: the evidence, the account and the decision to claim
completion are engineering decisions; the verification request and its settlement
are internal lifecycle bookkeeping the kernel requires before an attestation is
admissible.

Repair: `attest_completion` is one engineering intent. When the item has no open
request, the trusted host adapter composes the existing `request_verification`,
the existing host settlement (`verifyItem` → `consumeVerification`) and the
existing attestation transition. No second verifier, reducer, scheduler or
lifecycle machine is added; the kernel still decides admissibility.

Invariants preserved and witnessed: effective assurance stays host-derived; a
machine-checkable condition cannot be bypassed (it is host-verified or refused);
semantic completion requires authorized policy, resolved evidence references and
a non-empty account; outstanding children block parent completion with a named
refusal; stale intent is rejected; foreign-session evidence stays inadmissible;
blocked obligations stay outstanding; partial orchestration is reported
truthfully; repeated requests cannot duplicate a committed attestation.

## W4 — Actionable refusal contract

Every recoverable refusal now states what prevented the operation, the relevant
item or prerequisite, the next valid engineering action and the sole mutation
token: `missing_required_argument:<arg>` (with `requiredArguments`),
`expectedRevision is required …`, `stale_proposal` (both revisions, inspect and
reconsider, never blind resubmission), `unresolved_blockers` (with `blockedBy`),
`unresolved_children`, `duplicate_active_execution`, `attestation_without_request`,
`host_verification_required`, `attestation_not_authorized`, `item_not_eligible`,
`unknown_item`, `terminal_ledger_frozen`, plus `attestation_not_admissible` for a
composed completion whose settlement did not open an attestation window. Routine
refusals stay bounded (< 1.5 kB serialized).


## W5 — Connected effectiveness witness

`apps/vscode/src/sdk/__tests__/task-work-ledger.engineering-intent-protocol.test.ts`
drives the real seams (`attachTaskWorkLedgerForStartedSession` →
`SidecarTWLSnapshotStore` → `TaskWorkLedgerCoordinator` → compiled Elm kernel;
`createTaskWorkLedgerTool`; `AgentRuntime` + the real canonical-event
subscription + the real scheduling-notice consumption seam). One connected
read-only engineering task covers root decomposition, scoped child execution,
ordinary evidence acquisition, two quantum boundaries, host continuation, safe
ownership handoff, resolution of semantic children, dependent verdict-matrix
execution and parent completion. The scripted model uses only ordinary
provider-visible information; the only substituted boundary is model transport.

Measured comparison (same work, same kernel, same runtime). Three DISTINCT
sources are separated on purpose — an executed repaired arm, an executed
predecessor-protocol emulation arm, and the counts observed in the frozen live
session (not re-executed):

| Quantity | Repaired (executed) | Predecessor emulation (executed) | Historical live (observed 126–235) |
| --- | --- | --- | --- |
| ledger interactions | 35 | 43 | 19 mutation attempts |
| committed intents | 10 | 13 | 7 |
| stale proposals | 0 | 1 | 5 |
| ownership refusals | 0 | 0 | 3 (`duplicate_active_execution`) |
| completion-protocol refusals | 0 | 0 | 1 `attestation_without_request` + 0 successful attestations |
| serialized response bytes | 46,485 | 55,547 | not reconstructed |
| charged rounds | 26 | 28 | not reconstructed |
| quantum expiries / host continuations | 2 / 2 | 2 / 2 | 2 host re-acquisitions (76→77, 99→100) |
| obligations resolved | 4 of 4 | 4 of 4 | none completed inside the captured window |
| final ledger / durable revision | terminal `completed`, rev 48 | terminal `completed`, rev 50 | `initialized`, rev 134, `activeItemId: root` at capture |

The predecessor row is a **scripted-model protocol emulation**, not a live-model
result: it re-publishes the durable counter the predecessor surface carried and
drives the explicit verification chain. Live-model effectiveness remains
unclaimed.

## W6 — Conservation and handoff

Gates (measured in `EVIDENCE.md`): full TWL regression inventory (15 files, 169
tests), the two connected bridge witnesses under the dedicated bridge config (3
tests), typecheck, biome on the touched files, native Elm qualification
(`TEST RUN PASSED`, 20/20) and FWL validation. Affected tests whose assertions
encoded the removed model surface were updated with explicit comments; nothing
was deleted or weakened.

Necessity (ablation): reverting only `ledger-tool.ts`, `session-host.ts` and
`coordinator.ts` to ENTRY HEAD makes 11 of the 14 new witnesses fail; restoring
them returns 14/14.

No mandatory-decomposition policy, no provider-specific planning mechanism, no
temporary instrumentation and no VSIX packaging were introduced.

## Terminal disposition

`PASS_ENGINEERING_INTENT_PROTOCOL`.

REC-06 acceptance remains **pending**.

## CORRECTION-01

- Review head / entry: `9ed8ff8f3c377f9a6fc1771b45f4ca1b40c0beb9`; tracked tree clean.
- Disposition: `PASS_ENGINEERING_INTENT_PROTOCOL`. Evidence:
  `.factory/evidence/ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01-CORRECTION01/EVIDENCE.md`.

### W1 — parent assurance conservation (P0, repaired)

`Transition.elm` leaves the ROOT parent `InProgress` after a breakdown (only
non-root parents become `Decomposed`), so the predecessor adapter's
`state === "decomposed"` guard never fired for a root and committed a parent
attestation while a mandatory machine-verifiable child was outstanding; an
already-open root request was a second path to the same premature commit.

Reproduced through the real tool → coordinator → kernel in all four reachable
lifecycle shapes (root `in_progress`, non-root `decomposed`, root
`awaiting_verification`, all children host-verified). RED: expected `refused`,
received `committed`.

Repair: the completion boundary now consults the kernel's own child-obligation
contract (`unresolvedMandatoryChildren` over the parent's `childItemIds` and the
projection's `mandatoryOutstanding`) before any request is composed or any
attestation proposed, independent of the parent's lifecycle state. No second
authority, no duplicated eligibility rule, terminal gate unchanged and no longer
the only protection. Arm 4 still completes after the host verified every child.

### W2 — mutation authority under concurrent dispatch (P0, repaired)

Two tool dispatches could both observe the same token, both pass
`expectedRevision`, and both commit — including a composed handoff — because the
coordinator serializes only the kernel application, after the tool's check. The
smallest correction is at the existing boundary: `withMutationAuthority` makes
the token check and the transitions it authorises one per-binding section. The
superseded intent is now refused as `stale_proposal`; renewed authority
succeeds.

### W3 — cleanup

Blocked-item attestation refusals name the actual blocker instead of prescribing
an identical retry. The W5 comparison separates the executed repaired arm, the
executed predecessor-protocol emulation arm and the historical live refusal
counts (see the corrected table above). The revision-134 root-fallback
observation is retained as an outstanding live behavioural investigation. No
scheduling policy was changed.

### W4 — gates

Full TWL inventory 16 files / 177 passed; 13 assurance controls; 3 mutation
authority controls; 2 bridge suites / 3 passed; typecheck exit 0; biome clean;
native Elm 20/20; `leamas ledger validate` PASSED. Ablations: disabling only the
child guard fails exactly 5 assurance controls; disabling only the dispatch
section fails exactly 2 authority controls. No VSIX packaging.
