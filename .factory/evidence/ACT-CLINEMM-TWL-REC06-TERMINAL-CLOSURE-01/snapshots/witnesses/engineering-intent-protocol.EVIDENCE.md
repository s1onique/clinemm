# ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 — Evidence

- PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06` (lifecycle `in_progress`, acceptance `pending`, ledger revision 101 at entry)
- ENTRY HEAD / REVIEWED HEAD: `41e4fc9aabc1bddee6139b0b28e9eadfcd02d5dd`
- Authority: native FWL (`.leamas/ledger`)
- LIVE_SESSION: `1796056917701_ui0tc`
- Terminal disposition: **`PASS_ENGINEERING_INTENT_PROTOCOL`**

Nothing here reopens the TWL/Elm transition architecture. No `.elm` source was
modified (`Transition.elm` / `Domain.elm` / `Codec.elm` / `Main.elm` digests
unchanged; native Elm tests run 20/20).

## W0 — Frozen live capture

Tracked cleanliness at entry: `git status --short` empty.

### Frozen artifacts (copied read-only outside the repository)

| Artifact | Size | SHA-256 |
| --- | --- | --- |
| `1796056917701_ui0tc.work-ledger.json` (frozen copy) | 33,615 B | `8f34f10f15bdbaaab2760c82edea20ff4f404083e0cc6b2f16870bdef40e7f27` |
| `1796056917701_ui0tc.work-ledger.init.json` | 85 B | `35c8348865a34b0c2ad7b37b98d0c3d97b293a0805147456c39466ea68ab5070` |

Honest classification: the session was still live, so the on-disk sidecar kept
advancing (its digest is now `ebfb2a3c38cccecc679c7aa385a77df37b8dc2b692b9a78c0c73efa4a4e246b9`).
The transcript was read once at capture time
(`…messages.json`, `e106af8ae84b3e3d3a2fd4ddc85f85573c3dd1c9db598677b98f0a5d7d6ec98b`,
626,033 B) and all identities below are bound to message indices, not to the
file digest.

Sanitized frozen structure: schema 3, `revision` 134, `activeItemId: root`,
`status.kind: initialized`, `suspended: false`, `quantum.roundsUsed 7/8`, four
items — `root` (in_progress, 79 charged rounds, semantic), `r1-r5-evidence`
(awaiting_verification, 24 charged, pending request 86), `r6-r10-evidence`
(awaiting_verification, 8 charged, pending request 98), `verdict-matrix`
(pending, dependencies on both evidence items). No credential-shaped key names
present (`*key*`, `*token*`, `*secret*`, `*password*`, `*authorization*`,
`*credential*`): none.

### Reconstructed mutation population, messages 126–235

| msg | operation | sent `expectedRevision` | disposition | reason |
| --- | --- | --- | --- | --- |
| 126 | propose_breakdown | 47 | committed | — |
| 164 | checkpoint | — | refused | `expectedRevision is required …` |
| 168 | select | 66 | refused | `duplicate_active_execution:r1-r5-evidence` |
| 170 | checkpoint | 66 | committed | — |
| 180 | checkpoint | 71 | committed | — |
| 188 | select | **76** | `stale_proposal` | current token 77 |
| 190 | select | 77 | refused | `duplicate_active_execution:r1-r5-evidence` |
| 192 | attest_completion | 77 | refused | `attestation_without_request:r1-r5-evidence` |
| 194 | request_verification | **81** (durable) | `stale_proposal` | current token 77 |
| 198 | select | 77 | refused | `duplicate_active_execution:r1-r5-evidence` |
| 200 | request_verification | 77 | committed | — |
| 202 | select | 87 | committed | — |
| 204 | checkpoint | 88 | committed | — |
| 220 | select | 90 | refused | `unresolved_blockers:verdict-matrix` |
| 222 | request_verification | **97** (durable) | `stale_proposal` | current token 90 |
| 224 | request_verification | 90 | committed | — |
| 230 | select | **99** | `stale_proposal` | current token 100 |
| 232 | select | 100 | refused | `unresolved_blockers:verdict-matrix` |
| 234 | select | **104** (durable) | `stale_proposal` | current token 100 |

Totals: 19 attempts, 7 committed, 12 unsuccessful, 5 stale, 3 duplicate-active,
2 unresolved-blockers, 1 missing revision, 1 attestation-without-request; zero
successful attestations. The three durable substitutions (81/97/104) and the two
previously valid tokens (76/99) are exactly the stated population.

Intervening transitions for 76→77 and 99→100 (established, not assumed): the
engineering revision advances only on a commit; round charging never advances it;
no TWL call by the model occurred between result and use (three `run_commands`
turns at 182–187, two at 226–229); the only host-initiated engineering commit on
that seam is `ensureInitialSchedulingOwner` → `select_item` after quantum expiry
plus the bounded grace. Ownership was re-established by the host (`r1-r5-evidence`
active at 169/191, `r6-r10-evidence` active at 203).

## W1 — one model-visible mutation token

- Model-facing results and the nested projection carry no durable counter. Every
  numeric `*revision*` field in a result is `revision` plus its byte-identical
  alias `engineeringRevision` (witnessed by enumeration, not by spot check).
- The durable counter remains authoritative in `binding.projection().revision`,
  in the durable sidecar and in the ledger record; the W1 witness reads it from
  the sidecar to prove accounting still advances while the token does not.
- Sending the durable counter is still refused as `stale_proposal` with the token
  in force (the substitution cannot be silently accepted).
- Opacity removed from missing-argument refusals: `missing_required_argument:<arg>`,

## W2 — runtime-owned scheduling vs the model's mutation authority

Witness `W2` block (real `feedTaskWorkLedgerRuntimeRound` + real scheduling
notice seam):

- after a model selection the token is T; eight charges expire the quantum
  (`activeItemId: null`) and the token is still T;
- the expiry notice states `revision T`;
- three grace turns, then turn 12 commits the host continuation
  (`activeItemId: "root"`), the durable revision is strictly greater than T, and
  the token is still T;
- the `host_continuation` notice is delivered at that turn and states
  `mutation token is still T`;
- a checkpoint formed with T commits — the live 76→77 refusal cannot recur;
- a proposal formed against superseded ENGINEERING state is still refused.

Handoff witness: `select b` while `a` owns the quantum composes
`yield_quantum(a)` + `select(b)`; both steps are reported; `activeItemId` becomes
`b`; `a` stays outstanding with `yieldCount 1`, its checkpoint intact, present in
`mandatoryOutstanding` — no withdrawal, no abandonment.

## W3 — one semantic completion intent

- One `attest_completion` commits and reports
  `steps: [request_verification, attest_completion]`, both `committed`; the item
  ends `attested` and no host-verified receipt exists (attestation is never
  promoted to verification).
- A machine-checkable item (`exists:<missing>`) is refused
  `attestation_not_admissible:<id>` (item neither attested nor verified); after
  the artifact exists the same intent reports `already_verified` and the item is
  `verified` — a machine-checkable condition is never attested.
- Parent completion with outstanding children is refused
  `unresolved_children:<parent>` naming the children (`blockedBy`).

## W4 — actionable refusals (measured)

| Family | Result fields |
| --- | --- |
| missing argument | `reason: missing_required_argument:checkpointId`, `requiredArguments: [itemId, checkpointId, summary]`, `revision`, `nextStep` |
| missing revision | `reason: expectedRevision is required …`, `requiredArguments: [itemId, expectedRevision]`, `revision`, `nextStep` with `expectedRevision: N` |
| stale proposal | both revisions named, `revision` = current token, `nextStep` = inspect + reconsider, no blind resubmission |
| unresolved blockers | `blockedBy: [first, second]`, `nextStep` naming the prerequisites |
| attestation without request | kernel guard preserved for non-eligible items, with `nextStep` |

Bounded: the missing-argument refusal serialized is well under 1.5 kB (asserted).


## W5 — measured protocol comparison

Command: `vitest run --config vitest.config.ts src/sdk/__tests__/task-work-ledger.engineering-intent-protocol.test.ts`

```json
{"repaired":{"interactions":35,"accepted":10,"committed":10,"stale":0,"ownership":0,
 "completionRefusals":0,"argumentRefusals":0,"bytes":46485,"chargedRounds":26,
 "expiries":2,"continuations":2,"durableRevision":48,
 "items":{"root":"attested","r1-r5-evidence":"attested","r6-r10-evidence":"attested","verdict-matrix":"attested"}},
 "predecessor":{"interactions":43,"accepted":13,"committed":13,"stale":1,"ownership":0,
 "completionRefusals":0,"argumentRefusals":0,"bytes":55547,"chargedRounds":28,
 "expiries":2,"continuations":2,"durableRevision":50,
 "items":{"root":"attested","r1-r5-evidence":"attested","r6-r10-evidence":"attested","verdict-matrix":"attested"}}}
```

Both runs cross two quantum boundaries under accounting and reach terminal
`completed` with the same four obligations resolved. Bytes are measured
serialized UTF-8 of the results the model received; no provider-token estimate is
claimed.

**Three sources, kept distinct (CORRECTION-01, W3).** The `predecessor` object
above is an EXECUTED scripted emulation of the predecessor *surface* (it
re-publishes the durable counter and drives the explicit request chain). It is
not the live session, and the live refusal counts are not measurements of that
run:

| Quantity | Repaired (executed) | Predecessor emulation (executed) | Historical live (observed 126–235) |
| --- | --- | --- | --- |
| ledger interactions | 35 | 43 | 19 mutation attempts |
| committed intents | 10 | 13 | 7 |
| stale proposals | 0 | 1 | 5 |
| ownership refusals | 0 | 0 | 3 (`duplicate_active_execution`) |
| completion-protocol refusals | 0 | 0 | 1 `attestation_without_request`, 0 successful attestations |
| serialized response bytes | 46,485 | 55,547 | not reconstructed |
| charged rounds | 26 | 28 | not reconstructed |
| quantum expiries / host continuations | 2 / 2 | 2 / 2 | 2 host re-acquisitions (76→77, 99→100) |
| obligations resolved | 4 of 4 | 4 of 4 | none completed inside the captured window |
| final ledger / durable revision | terminal `completed`, rev 48 | terminal `completed`, rev 50 | `initialized`, rev 134, `activeItemId: root` at capture |

Consequently the earlier ACT row that attributed "3 ownership refusals" and
"2 completion-protocol refusals" to the predecessor arm was wrong: those are
HISTORICAL LIVE counts. The executed predecessor arm produced neither.

### Retained outstanding live behavioural investigation (revision 134 root fallback)

The frozen capture shows `revision` 134 / `status.kind: initialized` /
`activeItemId: root`, with `root` `in_progress` and 79 charged rounds, while
`r1-r5-evidence` and `r6-r10-evidence` were `awaiting_verification` and
`verdict-matrix` had unresolved dependencies. That state is reachable through the
EXISTING `selectContinuationTarget` fallback: children that are
awaiting-verification (or blocked/dependency-incomplete) are not continuable, so
the only eligible candidate is the `root` container. Whether the host SHOULD
continue a container while its children await verification is an OUTSTANDING
LIVE BEHAVIOURAL INVESTIGATION. It is recorded here, not changed: no scheduling
policy was modified by this ACT or by this correction.

## W6 — gates

| Gate | Command | Result |
| --- | --- | --- |
| Full TWL regression inventory | `vitest run --config vitest.config.ts src/sdk/__tests__/task-work-ledger` | **15 files, 169 tests passed** |
| New witness | same config, `task-work-ledger.engineering-intent-protocol.test.ts` | **14 passed / 14** |
| Connected bridge witnesses | `vitest run --config vitest.config.c2-4-c-bridge.ts <2 twl bridge suites>` | **3 passed / 3** |
| Typecheck | `tsc --noEmit -p tsconfig.json` (apps/vscode) | **exit 0, no output** |
| Lint/format (8 touched files) | `biome check --config-path ./biome.jsonc …` | **clean** (1 informational `any` note required by the dynamic runtime constructor) |
| Native Elm qualification | `ELM_BIN=/opt/homebrew/bin/elm ELM_TEST_BIN=/opt/homebrew/bin/elm-test ./elm/task-work-ledger/scripts/test-elm.sh` | **TEST RUN PASSED, 20 passed / 0 failed** |
| FWL validation | `leamas ledger validate` | see handoff receipt |

### Necessity (ablation)

Reverting only the three production files to ENTRY HEAD
(`git checkout HEAD -- ledger-tool.ts session-host.ts coordinator.ts`) and
re-running the new witness:

```
× a result carries exactly one revision identity, top level and nested
× the durable counter is still refused as a mutation token and the refusal names the one token
× bounded host continuation does not consume the model's token, and is notified
× selecting another item hands ownership over through the existing transitions
× one attest_completion composes the request, the settlement and the attestation
× a machine-checkable obligation can never be dispositioned by attestation
× missing required argument: one bounded refusal, no thrown message
× missing revision names the token and the operation's required set
× unresolved blockers name the outstanding prerequisites and what to do next
× attestation without an open request names the composition that resolves it
× the repaired protocol completes the same work with no stale, ownership or completion refusals
Tests  11 failed | 3 passed (14)
```

Restoring the corrections returns **14 passed / 14**. The three witnesses that
pass on the predecessor are universal invariants it also satisfied (genuine stale
refusal, stale-proposal naming, bounded refusals); they are retained deliberately
so the repair cannot be achieved by weakening them.

## Source identity

| File | Size | SHA-256 |
| --- | --- | --- |
| `apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts` | 42,405 B | `648b84bf20f79acccb1c317f84bbfc149098f1f65e6842397e15837ad72f8a0b` |
| `apps/vscode/src/sdk/task-work-ledger/session-host.ts` | 52,049 B | `ebc51b7beb8e82b6ab366bdb98515bc4c3dd627be3e22222fa5e0c5d5fd5c7c3` |
| `apps/vscode/src/sdk/task-work-ledger/coordinator.ts` | 28,516 B | `09555b4d0e800086b7b473f70b9d76d5d3f302d3a2686615468f4f2a1059f91c` |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.engineering-intent-protocol.test.ts` | 36,817 B | `772d41f83c8934a70a0c9c6979d3b11655b8808149b83ff609aedca7a5342131` |

Digests are of the files as committed and were recomputed after the commit hooks
ran.

## Retained work (not deleted, not weakened)

- The 155 pre-existing TWL tests are retained and green (169 total with the 14
  new witnesses).
- Four assertions were updated where they encoded the removed model surface or
  the removed refusal path, each with an explicit comment:
  `live-protocol-effectiveness.test.ts` (durable counter read from the sidecar;
  the explicit request chain replaced by the composed intent plus a kernel-level
  conservation control), `live-protocol-effectiveness-amendment01.test.ts`
  (the nested projection carries no revision identity at all),
  `semantic-completion.test.ts` (the surface refuses a missing citation earlier,
  and the kernel guard is exercised directly so it remains proven),
  `host-assurance-authority.test.ts` (the root may be attested by one intent; the
  machine-checkable child stays outstanding and the ledger cannot complete).

## Commit identity

| Fact | Value |
| --- | --- |
| Correction commit (source, tests, ACT document, this evidence) | `7d3cac852c535f7e17f4de9d039b3fa6421cd3e5` |
| Tree of that commit | `9e6056ad9a14b1aa243fb38080bbb5339e7f7a0e` |
| ENTRY HEAD | `41e4fc9aabc1bddee6139b0b28e9eadfcd02d5dd` |

This identity section was added in the FWL handoff commit, which also records the
ledger evidence binding and the REC-06 checkpoint; the digests in "Source
identity" are of the files **as committed in the correction commit** and were
recomputed after the commit hooks (biome `--write --staged`) ran and matched
exactly.

## Remaining LIVE obligations (not claimed as discharged)

1. Live-model effectiveness of the repaired protocol — not claimed; only a
   scripted-model protocol comparison is recorded.
2. Provider cache/token-cost qualification — untouched; no tokenizer was run.
3. VSIX packaging — owned by the operator; not produced.
4. REC-06 acceptance — remains **pending** in the canonical ledger.

  `requiredArguments`, `missingArgument`, token, `nextStep`.
