# ACT-CLINEMM-VTK-CFP-02 — CFP02 Abstraction (corrected, frozen at W1)

Date: 2026-12-19
ENTRY_HEAD: 78a2e579d813305acf477dc297dad1acf2e281d3 (= CFP-01 final HEAD)
ENTRY_TREE: 0f34db67e82d4a7f35415acb0625779d91cf9154 (= CFP-01 final TREE)
Parent: ACT-CLINEMM-VTK-CFP-01 / D1 CFP01_PRODUCTION_FACT_PRESERVATION_CONTRACT_FROZEN
Status: corrected abstraction delivered with the W2 kernel and the W3/W4 evidence.

## 0. Mandatory entry correction (resolves the CFP-01 contradiction)

CFP-01's frozen contract listed `session_compaction_state_boundary` in the
protected `Authority` map while its canonical value was the WHOLE sidecar
(`updated_at`, `source_message_count`, `source_prefix_hash`,
`source_last_message_key`, `messages[]`). That is not implementable: a successful
compaction legitimately writes NEW boundary metadata and NEW narrative, so the
parent contract would be unsatisfiable. CFP-01's frozen evidence is NOT edited.
CFP-02 corrects the mapping here and in `CFP02-FACT-DOMAIN.json`.

| Parent class | What stays protected | Legitimately CHANGEABLE representation |
| --- | --- | --- |
| `session_compaction_state_boundary` | (a) `conversation_id` scope binding and `version == 1`; (b) cutoff `source_message_count <= |canonical transcript|` and its prefix identity `source_prefix_hash` = the canonical prefix it names; (c) the transcript prefix itself is NOT rewritten by compaction | `updated_at` ordinal, the new cutoff (advances to the current canonical length), `source_last_message_key` (derived from the new cutoff), `messages[]` narrative |

Decision ordinal/iteration and resource consumption are also NOT in `A(s)`
(semantic authority): they may advance, but only through modelled **authorized
events** (`AdvanceIteration`, `RecordConsumption`) — never through compaction.

## 1. Projections

Derived from concrete kernel fields (`tools/formal-verification/verification/cfp02.compaction-fact-conservation.dfy`):

| Projection | Kernel field / function | Treatment |
| --- | --- | --- |
| `A(s)` semantic authority | `s.authority : map<FactKey, Fact>` | Read from the concrete typed authority store. Conserved EXACTLY absent legitimate events. `FactKey = (classId, scope, identity)` — a class id is NOT a unique fact key. `Fact = (value, status, provenance, revision)` — canonical value + typed status + provenance link + revision. |
| `T(s)` canonical source transcript | `s.transcript : seq<Message>` | Compaction must not rewrite content: `T(s') == T(s)` for a compaction-only step. A separate authorized `AppendTranscript` event extends it. |
| `B(s)` concrete compaction boundary | `s.boundary : InstalledBoundary` | May change. `ValidConcrete` requires `version == 1`, `conversation_id == sessionId`, `sourceMessageCount <= |T(s)|`, `sourcePrefixIdentity == T(s)[..count]`, last-key match. NOT part of exact semantic equality. |
| `C(s)` deterministic carry-forward | `C(s) = Collect(T(s), boundary.sourceMessageCount)` | Derived ONLY from the canonical transcript prefix; grows monotonically under `UniqueRegistrations`. Proved: keys carried before compaction remain carried with the same value after a committed compaction. |
| `N(s)` untrusted narrative | `s.narrative : seq<Message>` | May change arbitrarily. Never an authority input: `Step` conditions depend only on the candidate `boundary`; `Theorem_K03_NarrativeIndependent` proves outcome AND authority are independent of the narrative. |
| `E` ordered authorized events | `AuthorityEvent` + `TraceEntry` | The ONLY way `A(s)` changes. `EventTrace` excludes compaction stutters, preserves order and multiplicity. |

`Step(s, c, cancelled)` COPIES `authority`, `transcript`, `iteration`,
`consumption`; it writes only `boundary := Installed(c.boundary)` and
`narrative := c.narrative` on the committed branch. No ghost field, no premise
asserting the conclusion.

## 2. Guards (source-supported, independently defined)

`AdmissibleCandidate(s, c)` never mentions `A(s')`:

- `ScopeBound` — `canPersistCompactionState` (`local-runtime-host.ts:3407`): non-empty `conversation_id` equal to the session, `version == 1`.
- `Projectable` — `projectSessionCompactionState` (`session-compaction.ts:229`): `source_message_count <= |transcript|`, `source_prefix_hash` matches the canonical prefix, legacy `source_last_message_key` matches when count > 0.
- `FreshBoundary` — `isIncomingCompactionStateStale` (`local-runtime-host.ts:300`): if count differs, the smaller count is stale; else the smaller `updated_at` is stale.
- `CoversCanonicalTranscript` — `createSessionCompactionState` (`session-compaction.ts:201`) derives the NEW boundary over the WHOLE canonical transcript at that moment (count == length).

Refusal order models the traced seam (`compaction.ts:3154..` / `local-runtime-host.ts:3462..3492`):
`Cancelled` (abort signal at the seam / queued durable-commit boundary) →
`PersistenceFailed` (scope/projection refused before the commit boundary) →
`StaleState` (stale guard) → `Committed`.

## 3. Target theorem (proved in W2)

- `Theorem_K01_K02_Conservation` — membership + identity + canonical value +
  typed status conserved for ALL outcomes; transcript, iteration, consumption
  unchanged.
- `Theorem_K03_NarrativeIndependent` — outcome and authority do not depend on
  `N(s)`; compaction is not a registration/settlement/revocation event.
- `Theorem_K04` family (order/guards) — `Lemma_AdmissibleCommits`,
  `Lemma_CommittedImpliesAdmissible`, `Lemma_StaleRefused`,
  `Lemma_RevokedNotRevived`, `Lemma_RegisterNoOverwrite`,
  `Lemma_CompactionDoesNotReactivate`.
- `Theorem_K05_ReplayEquivalence` —
  `Replay(s, trace).authority == ApplyEventAuthorities(s.authority, EventTrace(trace))`
  for ANY trace (failed/rejected compaction stutters included); induction over
  the trace. Admission is re-evaluated on the CONCRETE state at each step, so a
  candidate invalidated by an intervening step is refused by its own guard, not
  assumed away by the abstraction.
- `Theorem_K06_CarryForwardAndRepresentation` + `Lemma_CommittedPreservesValid`
  + `NonVacuityWitness` + `StaleCandidateRefusedWitness` — successful change of
  boundary/narrative with a nonempty protected projection and monotone
  carry-forward; stale candidate refused with state unchanged.

## 4. Out of scope / not claimed

- Arbitrary natural-language semantic extraction completeness, future relevance,
  model understanding/compliance — NOT CLAIMED.
- Cryptographic collision-freedom of sha256, storage crash-authenticity — TCB
  assumption only.
- Non-local/hub/remote runtime host persistence — OUT_OF_SCOPE
  (LINEARIZATION_UNPROVEN).
- HEP compaction shadow — observational/advisory only; `effectiveDecision`
  always equals the incumbent (`hep-compaction-shadow.ts:716`), NOT promoted and
  NOT an admission authority.
- Manual VSCode seam (`sdk-compaction.ts` / `sdk-compaction-coordinator.ts`) —
  not exercised in the kernel correspondence; excluded explicitly.
- Production behavioral change — NONE.

## 5. Correspondence boundary (bounded, local host only)

Kernel symbols ↔ production source anchors (HEAD 78a2e57):
`Step` committed branch ↔ `createCompactionStateAwarePrepareTurn` saveState path
(`compaction.ts:3154`, `:3644`) consumed by `LocalRuntimeHost.updateSessionCompactionState`
(`local-runtime-host.ts:3260`) → `persistActiveSessionCompactionState`
(`:3420`) → `enqueueCompactionStateWrite` (`:3507`) → atomic write `:3496` +
in-memory install `:3504`. `Cancelled` ↔ abort signal check `:3462`; `StaleState`
↔ `isIncomingCompactionStateStale` `:3484`; `PersistenceFailed` ↔
`canPersistCompactionState` false. `Collect`/`C(s)` ↔ deterministic carry-forward
sections (`applyTaskContractToCompactedMessages`, `applyVerifiedEvidenceToCompactedMessages`,
`applySourceBoundEvidenceToCompactedMessages`, `applyAdjudicationCarryForward`).
`N(s)` ↔ `SessionCompactionState.messages[]` narrative. `A(s)` ↔ independent
authority stores listed in `CFP02-FACT-DOMAIN.json` (TWL ledger, terminal
observations, execution policy, evidence registry, session/epoch identity).

W4 measures the real-host correspondence; anything not measured there is
labelled PARTIAL / NOT_ESTABLISHED in `OBLIGATION-MATRIX.json`.

