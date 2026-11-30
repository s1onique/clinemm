# ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01-AMENDMENT-01 — Evidence

- PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
- REVIEWED_HEAD: `a76270778c652c5d58121ad440b20e1cba23d8d5`
- ENTRY_HEAD (discovered at entry): `a76270778c652c5d58121ad440b20e1cba23d8d5`
- Authority: native FWL (`.leamas/ledger`)
- Disposition at entry: `PARTIAL_PROTOCOL_EFFECTIVENESS`
- Terminal disposition: **`PASS_PROTOCOL_EFFECTIVENESS_REPAIRED`**

Nothing in this amendment reopens the TWL/Elm transition architecture. No `.elm`
source was modified.

## W0 — Entry and evidence correction

Tracked cleanliness at entry: `git status --short` empty; HEAD == REVIEWED_HEAD.

The reviewed HEAD modified `contracts.ts`, `coordinator.ts`,
`host-verification.ts`, `ledger-tool.ts`, `session-host.ts`, added the
live-protocol-effectiveness witness and its evidence manifest; the reviewer
independently reconstructed all three added files and verified their Git blob
identities.

### Live session sidecars (read-only capture)

The sidecars are **siblings of the session subdirectory**, not inside it:

```
~/.vscodium-roz/cline-data/sessions/1796049719416_4jl1g.work-ledger.json
~/.vscodium-roz/cline-data/sessions/1796049719416_4jl1g.work-ledger.init.json
```

Both were still present at capture time and were copied **read-only** to a
private scratch directory outside the repository. Recorded facts:

| Artifact | Size | SHA-256 |
| --- | --- | --- |
| `1796049719416_4jl1g.work-ledger.json` | 28,981 B | `f43e482531d41701a20a1de934abdbe7dc13bf220b887afbbfc44e2cbb0aa3de` |
| `1796049719416_4jl1g.work-ledger.init.json` | 85 B | `3b6b7093b1a57f9de872e1b681c7f6aba6cfdad920a0bec124073c59cf3df4c0` |

Sanitized structural facts of the later snapshot (schema 3, `sessionId` =
`taskId` = `1796049719416_4jl1g`, revision 65, `activeItemId: null`,
`status.kind: initialized`, `suspended: false`, `quantum.roundsUsed: 4/8`; three
items: `root` awaiting verification with 16 charged rounds and 2 children,
`deliverable-evidence` awaiting verification with 13 charged rounds,
`closure-disposition` awaiting verification with 4 charged rounds). A scan for
credential-shaped key names (`*key*`, `*token*`, `*secret*`, `*password*`,
`*authorization*`, `*credential*`) found none.

### Honest capture classification (no retroactive claims)

The captured snapshot is a **later, advanced** state (mtime 18:48, revision 65).
It is **NOT** the observation the review's P0 findings rest on (that trace showed
revisions 5..8 against engineering revision 2 and 0 charged rounds). The exact
frozen file used for the earlier recount was **not available** at capture time
and is recorded as unavailable rather than substituted. Source repair did not
depend on it: both P0 mechanisms were reproduced from the production seams.

Credential protection: the sidecars live outside the repository, are not copied
into it, and only sizes, digests, identifiers and sanitized structure are
disclosed here.


## W1 — P0 scheduling liveness

### Reproduced defect (RED)

`ensureInitialSchedulingOwner()` returned early whenever
`root.chargedRoundIds.length > 0`, so *after the first quantum expiry* the ledger
could never regain an owner. The prior witness pinned that defect: at turn 12
(after the 8th charge expired the root quantum) the round was asserted to stay
`charged: false` and `activeItemId` to stay `null`.

### Repair (one existing transition, bounded)

`session-host.ts`:

- `selectContinuationTarget(model)` — pure, deterministic candidate selection
  over the kernel's own eligibility rules (continuable state, no blockers, no
  unresolved dependency, no outstanding verification request). A **decomposed
  root is a container**: eligible children are preferred, so the model's own
  decomposition is continued instead of the container being charged. Among
  children, demonstrated intent (checkpoint / next action) is preferred, then
  declared order.
- `ensureInitialSchedulingOwner()` establishes the owner through the existing
  `select_item` transition only when: the ledger is initialized, not suspended,
  `activeItemId === null`, eligible work exists, and the boundary has been
  observed for `TWL_SCHEDULING_GRACE_TURNS = 3` ordinary turns.
- A boundary begins when the quantum becomes ownerless and ends when an item
  takes it. `continuationAttempted` makes automatic continuation **at most once
  per boundary** — the previous "not retried" claim was **false** (the old guard
  re-ran on every round, so a refused bootstrap *was* retried); it is now true by
  construction. No retry infrastructure was added.
- Never: resumes blocked, awaiting-verification, terminal or suspended work;
  never preempts an active item; never treats expiry as completion or
  withdrawal. `select_item` resets the quantum, so continuation is accounting.

The model-facing scheduling notice now states the grace truthfully ("Choosing is
the model's decision for the next 3 ordinary turns; if no eligible item is
selected within that bounded grace the HOST continues the outstanding eligible
work") instead of an unqualified demand to select.

### Discriminator

`task-work-ledger.live-protocol-effectiveness-amendment01.test.ts` (W1 + W5):
the scripted model **never** calls `select` and repeatedly issues ordinary
inspections. Two distinct scheduling boundaries are crossed and ordinary
execution stays under accounting:

- longest consecutive uncharged run ≤ 3 (bounded grace) across a window covering
  two full quanta;
- ≥ 2 charges after the first boundary; root never `verified`; ledger never
  terminal; the durable sidecar records the continuation charges;
- decomposed work: an outstanding eligible child is continued and both children
  remain outstanding;
- a model selection inside the grace is never re-targeted (`activeItemId` stays
  `child-b` through 4 charges).

### Ablation (necessity)

Reverting only `session-host.ts` to ENTRY_HEAD (`git checkout HEAD -- …`) and
re-running the amendment witness:

```
× re-establishes accounting within a bounded grace after the first quantum expiry
× crosses a second scheduling boundary without any voluntary model selection
× decomposed work keeps an outstanding eligible child continued, never lost
× ordinary engineering turns keep being charged across two boundaries
Tests  4 failed | 20 passed (24)
```


## W2 — P0 machine-verification conservation

### Classification against the ENTRY predecessor

The prior amendment routed `exists`, `readText` **and** `resolveEvidenceRef`
through one parser that rejected any reference containing whitespace and stripped
a trailing `#L..` anchor.

| Scenario | ENTRY predecessor | ENTRY_HEAD (defect) | This amendment |
| --- | --- | --- | --- |
| Existing absolute path with spaces (`exists:`) | verified | **unverified (regression)** | verified |
| `structure:` markers in a path with spaces | verified | **unverified (regression)** | verified |
| Workspace-relative `exists:` / `structure:` | unverified (cwd-relative; pre-existing limitation) | verified (first matching root) | verified, unique artifact only |
| Relative name existing under two authorized roots | n/a (never resolved) | **first root silently wins (regression)** | ambiguous → refused |
| Valid line anchor `#L1-L2` | n/a (not a machine form) | resolves, anchor silently dropped | resolves; anchor is an explicit **unverified citation** |
| Impossible anchor `#L20-L12`, `#L0` | n/a | resolves (silently strips) | refused |
| Directory instead of regular file (`structure:`) | unverified (read fails) | unverified | unverified (unchanged) |
| Traversal `../…` outside roots | refused | refused | refused |
| Symlink resolving outside roots | refused | refused | refused |
| Missing artifact | unverified | unverified | unverified |
| Existing artifact never observed by any tool | verified | verified | verified — **documented limitation** |
| Prose reference | refused | refused | refused |

### Repair

`host-verification.ts` now separates two questions:

- **which artifact does this name?** `resolveArtifactPath()` — shared by machine
  verification and evidence references; the name is used **as given** (whitespace
  and `#` survive), absolute names verbatim, relative names against each
  authorized root, real-path de-duplicated, and **ambiguous names refused**
  instead of guessed. Containment, traversal and symlink escape are unchanged.
- **is the name a path at all?** `parseEvidenceReference()` — semantic evidence
  references only; an optional trailing `#L<start>[-L<end>]` anchor is parsed
  structurally (`start ≥ 1`, `end ≥ start`) and returned as `{ verified: false }`,
  so it can never contribute to a verdict. The literal reference is tried first,
  so an artifact whose name genuinely contains `#L12` is never reinterpreted.

`verifyItemContract`'s `evidence_refs_resolve` cause now states that line
anchors, if any, are unverified citations. Host-only verification authority and
the semantic-attestation policy are untouched: no prose becomes host-verified
evidence, and a resolved artifact still proves nothing about a semantic claim.

Whether the existing assurance contract requires actual evidence *acquisition*:
it does not. `artifact_exists` / `artifact_structure` are filesystem observations
inside an authorized root; that limitation is now **pinned by a witness** rather
than left unstated.

### Ablation (necessity)

Reverting only `host-verification.ts` to ENTRY_HEAD:

```
× an existing absolute path containing spaces still verifies
× structure markers are still read from an existing path containing spaces
× an ambiguous relative path across authorized roots is refused, not guessed
× a line anchor is structurally validated and never claims an observed range
Tests  4 failed | 20 passed (24)
```

Restoring the correction returns 24/24.

## W3 — one bounded protocol correction

- The nested model-facing projection no longer exposes a second revision
  identity: `projection.revision` → `projection.ledgerRevision`. `revision` is
  the single mutation token at every level; `engineeringRevision` remains a
  same-valued alias; `ledgerRevision` is the durable counter.
- The unsupported-operation branch previously returned the **durable counter** as
  `revision`; it now uses the same `mutationToken()` as every other result.
- A genuinely stale proposal now instructs: "Inspect the current ledger state
  (`operation: \"inspect\"`), reconsider whether this mutation is still the right
  one …, and resubmit only if it still is. Do not resend the same proposal
  unchanged." The unconditional "re-issue the same proposal with
  expectedRevision: N" instruction is gone; nothing is silently rebased.
- The schema contradiction is resolved: "the only defaulted argument is
  propose_breakdown's parentItemId (the root item)" replaces the claim that
  nothing is ever defaulted while `parentItemId` advertised a default.
- One token mechanism retained; no new token system.


## W4 — objective conservation and measurement

- The 320-character routine objective excerpt is preserved.
- **Intentional retrieval path established:** `inspect` accepts `complete: true`
  and returns the untruncated objective plus, per item, the untruncated title,
  the authorized `verificationCondition` and the untruncated checkpoint / next
  action (scoped by the existing item bound). Routine results stay bounded, so no
  routine amplification is introduced.
- Witness assertions: the routine excerpt is ≤ 320 characters with
  `activeObjectiveTruncated: true` while the durable objective is complete; the
  complete objective is recovered byte-identically; an obligation title longer
  than 320 characters and its completion condition are recovered from the
  authoritative text.

### Measured bytes (actual, not estimated)

Probe: a real attached ledger with a 4,166-character objective, the real
`createTaskWorkLedgerTool` surface, `Buffer.byteLength(JSON.stringify(result),
"utf8")`.

| Quantity | Value |
| --- | --- |
| objective | 4,166 chars = 4,166 UTF-8 bytes (ASCII) |
| routine `inspect` result (this amendment) | **1,186 B** |
| ENTRY predecessor-shaped routine result (complete objective + durable `revision`) | **5,067 B** |
| `inspect { complete: true }` (one-off retrieval) | **9,070 B** (+7,884 B vs routine) |
| 20-call workload, bounded | **23,720 B** |
| 20-call workload, predecessor shape | **101,340 B** |
| delta over 20 calls | **−77,620 B** |

Classification of the numbers:

- **measured bytes**: every row above (serialized UTF-8 of real tool results);
- **calculated bounds**: `TWL_MODEL_OBJECTIVE_MAX_CHARS = 320`,
  `TWL_MODEL_OUTSTANDING_LIMIT = 12`, item title 160 / checkpoint 200 / next
  action 200 (routine only), `TWL_SCHEDULING_NOTICE_MAX_CHARS = 900`;
- **provider-token estimates**: none claimed. No tokenizer was run, so no
  provider token count is asserted for any of the above.

Provider cache behaviour and token-cost qualification remain **LIVE** obligations
(unchanged by this amendment).


## W5 — corrected connected witness

`apps/vscode/src/sdk/__tests__/task-work-ledger.live-protocol-effectiveness-amendment01.test.ts`
(W1/W5 blocks) drives the real seams:

- `attachTaskWorkLedgerForStartedSession` → `SidecarTWLSnapshotStore` →
  `TaskWorkLedgerCoordinator` → compiled Elm kernel (sole transition authority);
- `createTaskWorkLedgerTool` (the real model surface) for decomposition,
  selection, checkpoints and attestation;
- `feedTaskWorkLedgerRuntimeRound` (the real round accounting seam) for every
  ordinary turn.

Established by the witness:

- accountable execution from the bounded bootstrap (turns 1–3 grace, charge from
  turn 4);
- continued scheduling liveness after quantum expiry with the model never
  selecting;
- two distinct scheduling boundaries crossed (charges after both, no uncharged
  run longer than the grace);
- unchanged machine-verification authority (the W2 block runs against
  `defaultVerificationDeps` / `verifyItemContract`);
- actual runtime completion agreement — `evaluateCompletion()` does **not**
  authorize completion of an unverified obligation;
- no silent loss of outstanding obligations (children still outstanding; the root
  obligation still recorded);
- valid semantic completion and two-boundary completion in the retained connected
  store witness (`task-work-ledger.live-protocol-effectiveness.test.ts` W5: 16
  charged rounds across two quanta, attestation commits, ledger terminal
  `completed`).

**Substituted boundary:** model transport only — a deterministic scripted model
plays the model and receives nothing but ordinary tool results. The SDK
`AgentRuntime` and the real canonical-event subscription are exercised by the
retained witness above; the two bridge witnesses
(`twl-connected-lifecycle.amendment01.c24-c-bridge.test.ts`,
`twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts`) run the real
`LocalRuntimeHost` / `SessionRuntime` through the dedicated bridge config and
pass unchanged.

Ablation evidence for both P0 corrections is recorded above (4 RED tests each,
24/24 GREEN on restore).

## W6 — gates, receipts, handoff

| Gate | Command | Result |
| --- | --- | --- |
| Affected TWL suites (13 files) | `bunx vitest run --config vitest.config.ts <13 task-work-ledger suites>` | **145 passed / 145** |
| Amendment witness | same config, `task-work-ledger.live-protocol-effectiveness-amendment01.test.ts` | **24 passed / 24** |
| Connected bridge witnesses | `bunx vitest run --config vitest.config.c2-4-c-bridge.ts <2 twl bridge suites>` | **3 passed / 3** |
| Typecheck | `bun run check-types` (protos + `tsc --noEmit` + compat + webview) | **exit 0** |
| Lint/format (touched files) | `bunx biome check --config-path ./biome.jsonc <5 touched files>` | **clean** |
| Native Elm qualification | `ELM_BIN=/opt/homebrew/bin/elm ./scripts/test-elm.sh` | **TEST RUN PASSED, 20 passed / 0 failed** (existing toolchain; nothing installed) |
| FWL validation | `leamas ledger validate` | **ledger validation PASSED** |

The legacy invalid gate-summary file was **not** used.

Note: the base `vitest.config.ts` aliases `@cline/core` to a stub, so the two
`*.c24-c-bridge.test.ts` TWL witnesses are only meaningful under
`vitest.config.c2-4-c-bridge.ts` (the documented structural pattern); run under
the base config they fail to resolve `@cline-internal/core/...`, independently of
this amendment.

## Source identity

| File | SHA-256 (source as committed) |
| --- | --- |
| `apps/vscode/src/sdk/task-work-ledger/session-host.ts` | `f178b28fd890d356aa3c082b6dbfc1e9f19a2eea7cba8719f33eb9996a407747` |
| `apps/vscode/src/sdk/task-work-ledger/host-verification.ts` | `f91fd86ca495cf5b8b5676f7b55cf5fdec26f76eb9f2dd0616a94b11f34ad976` |
| `apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts` | `135d725fc92cde6763a254b827b301b51dc355576d2093f41ac652fa44c058ab` |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.live-protocol-effectiveness-amendment01.test.ts` | `a5af84d24e9b790dee4372a65136f3563bb6be1ce1dd6209ba293d0043bd2eed` |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.live-protocol-effectiveness.test.ts` | `f844f03fecf4fe05348e476d84be09a4d3d2e73edf00b127a2af4bb467f06c5b` |

Sizes: `session-host.ts` 49,348 B, `host-verification.ts` 19,876 B,
`ledger-tool.ts` 28,108 B.

The commit identity and tree of this evidence set are recorded in the FWL
checkpoint for this ACT and in the terminal handoff.

## Commit identity

| Fact | Value |
| --- | --- |
| Correction commit (source + tests + this evidence) | `30e9173a9b0135b0552ec255f449f0b7b3779e5c` |
| Tree of that commit | `4d6cdf7df33bab5a2db497c8f8e0f770d57ed8d9` |
| ENTRY_HEAD | `a76270778c652c5d58121ad440b20e1cba23d8d5` |

The digests in the table above are the digests of the files **as committed**;
they were recomputed after the commit hooks ran and matched exactly.

## Retained work (not deleted, not weakened)

- The 130-test TWL suite is retained: the affected 13-file run is **145/145**,
  i.e. 121 pre-existing tests plus the 24 new amendment tests.
- Two prior assertions were updated because they encoded behaviour this ACT
  removes: the stale-proposal `nextStep` (a blind-resubmission instruction is now
  forbidden) and the expiry witness's "nothing charges after expiry" expectation
  (now a bounded grace, then host continuation).

## Remaining LIVE obligations (not claimed as discharged)

1. **Provider cache and token-cost qualification** — untouched; no tokenizer was
   run and no cache-behaviour claim is made.
2. **VSIX packaging** — owned by the operator; not produced here.
3. **REC-06 acceptance** — remains **pending** in the canonical ledger.
4. A genuine *refused* automatic continuation could not be produced at the real
   seam (the eligibility predicate excludes every refusal cause by
   construction); the no-retry property is therefore structural
   (boundary-scoped `continuationAttempted`) and no retry infrastructure was
   added.

Restoring the correction returns 24/24. The correction is load-bearing.
