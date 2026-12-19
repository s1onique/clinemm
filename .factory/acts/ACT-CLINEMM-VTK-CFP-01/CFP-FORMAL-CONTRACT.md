# ACT-CLINEMM-VTK-CFP-01 — CFP Formal Contract & Correspondence Boundary (W4)

Date: 2026-12-19
ENTRY_HEAD: 32f3acf2b263a75bb47719053c37eac92ef41292
ENTRY_TREE: eea138a90fb73100c8caed122a057820cf674032
Status: **CONTRACT FROZEN** (ACT 01). Proof implementation is ACT 02 subject.

This document freezes the contract only. No theorem below is reported as
verified. `FORMAL_PROOF = NOT_EXECUTED`.

## 1. Chosen abstraction

The incumbent mechanism already separates authoritative facts from a lossy
narrative summary. The simplest abstraction supported by W1–W3 is therefore an
**independent-authority projection** (NOT a new journal, NOT a snapshot store):

- The **Authority** is the tuple of independently-owned authoritative facts
  (`FACT-AUTHORITY-INVENTORY.json`). It is derived from the *existing* runtime
  authorities (session identity, TWL ledger, background/terminal authority,
  budget/grant, evidence/verification, execution policy, supersession records),
  never from the compaction candidate.
- Compaction operates on a **candidate narrative** (`SessionCompactionState.messages[]`)
  plus deterministic **boundary fields** (`source_message_count`,
  `source_prefix_hash`, `source_last_message_key`, `conversation_id`,
  `system_prompt`) and deterministic **carry-forward sections**.
- The supported protected projection `Authority(s)` is exactly the ordered map
  from `class_id → canonical value` for every in-scope class whose
  `preservation_disposition ∈ {INDEPENDENT_OF_COMPACTION, RETAINED_BY_MECHANISM}`.

Because every in-scope authoritative class is either (a) held outside the
compaction sidecar entirely, or (b) retained by a deterministic mechanism
(prefix-hash boundary + deterministic carry-forward sections), the central
target theorem is provable as a **stutter** over `Authority` while allowing the
narrative to change arbitrarily.

## 2. Candidate mathematical types (Dafny-ready shapes)

```
// Opaque, per-class canonical fact value.  Value equality is BYTE/CANONICAL
// equality of the serialized canonical form (not cardinality).
type FactValue

// A class identifier from the frozen closed set (FACT-AUTHORITY-INVENTORY.json).
datatype ClassId = SessionTaskEpochIdentity | CompactionStateBoundary
                 | TwlWorkAndSettlement | BackgroundTerminalObservation
                 | ResourceBudgetState | EvidenceAndVerification
                 | RepositoryActIdentity | OperatorConstraint
                 | ExplicitInvalidationSupersession        // (narrative excluded)

// A single authoritative fact: identity + scope + status + value + provenance.
datatype Fact = Fact(
  classId: ClassId,
  scope:   Scope,        // sessionId / conversationId / decision ordinal
  status:  Status,       // active | settled | superseded | revoked (typed)
  value:   FactValue,
  provenance: Provenance // typed link to a genuine record (not proof of truth)
)

// The authoritative projection: a MAP (not just a count / set size).
type Authority = map<FactKey, Fact>   // FactKey = (classId, scope)

// A compaction candidate (untrusted narrative + deterministic boundary).
datatype Candidate = Candidate(
  boundary: Boundary,        // source_message_count, source_prefix_hash, ...
  narrative: Narrative,      // opaque lossy text (NOT an authority)
  carriedSections: set<FactKey>  // deterministic carry-forward references
)

datatype State = State(
  authority: Authority,
  installed: Set<Boundary>,  // installed sidecar boundaries (recent first)
  transcriptPrefix: seq<Message>
)
```

### Ordering / events

```
// Authoritative events are the ONLY way authority changes.
datatype Event =
  | SessionIdentity(s: SessionId, ordinal: nat)
  | TwlTransition(item: ItemId, from: Status, to: Status)
  | TerminalObservation(job: JobId, transition: ObservationState)
  | BudgetGrant(scope: Scope, decision: GrantDecision)
  | EvidenceRegistered(id: ReceiptId, claim: Claim, disposition: Disposition)
  | ExecutionPolicy(session: SessionId, policy: EffectivePolicy)
  | Supersede(key: FactKey, revision: nat)
  | Revoke(key: FactKey)

// Applied in order; deterministic, total.
function ApplyEvents(a: Authority, es: seq<Event>): Authority
  requires ValidAuthority(a)
```

### Operations (frozen; each has a source correspondence in §6)

```
// Admissibility is defined by ACTUAL predicates, not by assuming the conclusion.
predicate AdmissibleCandidate(s: State, c: Candidate)
  reads: boundary role/prefix-hash validity, stale-state guard, non-empty projection

// The transition relation.  NOTE: does NOT take Authority equality as a premise.
predicate CommitCompaction(s: State, c: Candidate, s': State)
  requires Valid(s)
  // 1. admissibility is the real predicate set (not the target equality)
  ensures  AdmissibleCandidate(s, c)
  // 2. the ONLY authority change permitted is by independent authorised events
  //    (represented as an interleaving; compaction itself is a stutter)
  ensures  Authority(s').authority == Authority(s).authority
  ensures  Valid(s')
```

### Asynchronous interleaving (the real target theorem)

```
// events arrive concurrently with an asynchronous compaction.
// Compaction must be equivalent to the SAME ordered events WITHOUT compaction.
lemma CompactionCommutesWithEvents(s: State, c: Candidate, es: seq<Event>)
  requires Valid(s) && AdmissibleCandidate(s, c)
  ensures  Authority(CommitInterleaved(s, c, es))
        == Authority(ApplyEvents(s, es))
```

Where `CommitInterleaved(s,c,es)` applies the events (in order) around the
compaction stutter; the compaction never mutates `authority`, so replay
equivalence holds by induction on `es`.

## 3. Obligation classification (freeze)

`READY_FOR_PROOF` = seam + domain + correspondence sufficient for ACT 02.
`PARTIAL` = provable over the authoritative subset only; an explicit assumption
remains. `BLOCKED` = cannot proceed without a further precondition closure.

| ID | Obligation | Class | Reason |
| --- | --- | --- | --- |
| FP-01 | Conservation: every in-scope required active fact preserved; no silent drop | **READY_FOR_PROOF** | in-scope classes are either independent of the sidecar or deterministically retained; `Authority` is a map keyed by `(classId,scope)` |
| FP-02 | Integrity: equality includes canonical value, scope, identity, status, not mere cardinality | **READY_FOR_PROOF** | `Fact` carries value+scope+status+provenance; equality is over the full map |
| FP-03 | Provenance: preserved evidence identity + recoverable reference; storage/authenticity assumptions explicit | **PARTIAL** | `provenance` is a typed link to a genuine record; storage authenticity of the atomic store is a TCB assumption, not proved |
| FP-04 | Non-fabrication: compaction alone cannot register/settle/supersede/elevate a narrative claim | **READY_FOR_PROOF** | `narrative_summary_prose` is excluded from `Authority`; `CommitCompaction` stutters on `authority`; only `Event`s mutate authority |
| FP-05 | Supersession: legitimate order/status transitions preserved; stale values not resurrected | **READY_FOR_PROOF** | `Supersede`/`Revoke` events + stale-state/prefix guards; narrative cannot re-add a superseded key |
| FP-06 | Obligation conservation: typed pending/settled and observed/consumed preserved exactly absent an authoritative transition | **PARTIAL** | TWL & terminal authorities are independent (typed); exact type-equality needs formalising their status lattice (ACT 02) |
| FP-07 | Compositionality: induction over finite successful compactions; interleaved event replay equivalence | **READY_FOR_PROOF** | `n`-step induction over stutter + `CompactionCommutesWithEvents` lemma |
| FP-08 | Atomicity: reject/stale/cancel/failure preserves committed authority; persistence/recovery linearization identified | **PARTIAL** | local host linearization proven by CMP06 witness; non-local hosts `LINEARIZATION_UNPROVEN`; persistence is a TCB assumption |
| FP-09 | Availability: each fact required by a named deterministic consumer available in canonical form when it acts (≠ prompting/comprehension) | **PARTIAL** | deterministic consumers (task contract, verified-outcome, adjudication, PCK) read carry-forward sections/authorities; model comprehension NOT claimed |
| FP-10 | Boundedness/totality: fixed context capacity cannot force dropping required authority; overflow explicitly represented / safe fallback exists | **PARTIAL** | incumbent safe path = decline compaction / no-compaction fallback + history branch; explicit overflow representation is an open design requirement for ACT 02 |

**Potential vacuity guards.** The transition relation must NOT take
`Authority(s').authority == Authority(s).authority` as its only premise. The
admissible-candidate predicate (`AdmissibleCandidate`) is defined from the REAL
source predicates: boundary-role role/key validity, `source_prefix_hash` match,
stale-state guard, non-empty projection. An explicit equality-checking admission
gate (future) is defensible only if ACT 02 proves it compares INDEPENDENTLY-
DERIVED, complete in-scope projections AND that the committed result is the
result checked.

**Excluded classes (explicit).** `narrative_summary_prose` (lossy, untrusted,
unregistered). Also excluded: unrestricted semantic-extraction completeness,
arbitrary future relevance of narrative, and unqualified cryptographic/storage
guarantees (no claim that the sha256 hash is collision-resistant or that the
atomic write is crash-consistent beyond the host's own contract).

## 4. Trusted computing base (TCB)

- Serializer/parser: `SessionCompactionStateSchema` (zod) +
  `parseSessionCompactionState`; canonical `source_prefix_hash` derivation
  (`sourcePrefixHash`, sha256 over normalized role/content/metadata).
- Persistence/host adapters: `LocalRuntimeHost` durable-commit queue
  (`enqueueCompactionStateWrite` → `persistSessionCompactionState` atomic write);
  non-local host adapters are OUTSIDE the TCB (unproven).
- Identity/clock: `updated_at` ISO timestamp; `isIncomingCompactionStateStale`
  ordering; the authoritative `epochProvider` for HEP attribution.
- Authoritative stores: TWL snapshot store, terminal/background authority,
  execution-policy store, evidence registry (their own TCBs are assumed).

## 5. Correspondence table (per obligation)

| Obligation | Abstract state/transition | Source path/symbol + commit boundary | Existing / missing witness | Successor proof obligation |
| --- | --- | --- | --- | --- |
| FP-01 | `Authority` map conservation under `CommitCompaction` | `compaction.ts:2670`/`:1119`; sidecar `session-compaction.ts:201`; independent authorities | R01/R03/R04 PARTIAL; `cmp06` | prove `Authority(s')=Authority(s)` for in-scope map |
| FP-02 | `Fact` value+scope+status equality | `session-compaction.ts:25` schema; `Fact` datatype | STRUCTURAL; `factual-preservation` 17/17 | prove map equality implies no drop/mutation |
| FP-03 | `Provenance` typed link | `source_prefix_hash` (`session-compaction.ts:164`); evidence registry | STRUCTURAL; `source-bound-evidence` | prove provenance preserved; storage/authenticity as assumption |
| FP-04 | narrative excluded; only `Event`s mutate authority | `sidecar.messages[]`; commit stutter | `factual-preservation` (contradiction not credited) | prove `Authority` independent of `narrative` |
| FP-05 | `Supersede`/`Revoke` events; stale guard | `local-runtime-host.ts:3475`; `projectSessionCompactionState` prefix-hash | R05/R07 PARTIAL | prove stale value cannot be re-added by narrative |
| FP-06 | typed pending/settled + observed/consumed | `terminal-telemetry-projection.ts:179`; TWL status lattice | R03/R04 PARTIAL | formalise status lattice; prove type conservation |
| FP-07 | induction over finite stutters + replay | `CommitCompaction` stutter; event sequences | R02 STRUCTURAL | prove `CompactionCommutesWithEvents` + induction |
| FP-08 | reject/stale/cancel leaves authority | `local-runtime-host.ts:3462` cancel; `:3475` stale; durable queue | `cmp06` 6/6 PASS | prove atomicity; non-local hosts remain assumption |
| FP-09 | deterministic consumer availability | task-contract / verified-outcome / adjudication / PCK carry-forward (`compaction.ts:3258+`) | STRUCTURAL; R10 PARTIAL | name each deterministic consumer; prove canonical availability |
| FP-10 | overflow explicitly represented / safe fallback | decline branch `compaction.ts:1608`; history branch `:3302` | STRUCTURAL | define overflow representation; prove no drop of required authority |

## 6. Successor recommendation (ONE)

**Recommendation: `VTK-CFP-02 — Dafny proof kernel and explicit abstraction`.**

Justification: the seam is established (`LocalRuntimeHost` durable commit +
`createCompactionStateAwarePrepareTurn` stutter) and the supported fact domain
is sufficient: every in-scope authoritative class is independently owned or
deterministically retained, and the narrative is cleanly excluded. The contract
freeze in §1–§5 is viable.

**Reuse (can):**
- HEP policy/host (`@cline/policy-host`) — observational seam only; the shadow
  is NOT an admission authority and is NOT promoted.
- Existing VTK Dafny infrastructure under `tools/formal-verification/`
  (`tools/formal-verification/gate/vtk-qualify.ts`,
  `tools/formal-verification/verification/*.dfy`).
- TWL authority types (`task-work-ledger/contracts.ts`) and the
  `SessionCompactionState` boundary types as correspondence source.

**Cannot reuse / excluded:**
- The untrusted narrative summarizer (`summary-generation.ts`) — NOT proved to
  preserve semantics.
- Non-local runtime host persistence — `LINEARIZATION_UNPROVEN`.
- HEP shadow telemetry — NOT an admission authority.

**ACT 02 acceptance contract:**
1. A Dafny kernel formalising `Authority`, `Fact`, `CommitCompaction`,
   `AdmissibleCandidate`, `ApplyEvents`, and lemmas for FP-01/02/04/05/07
   (READY_FOR_PROOF) plus PARTIAL obligations over the authoritative subset with
   explicit assumptions.
2. A correspondence table binding each abstract operation to the ENTRY_HEAD
   symbols above, plus executed verification receipts (`dafny verify`).
3. Proof-vacuity guards: `CommitCompaction` must not assume the conclusion;
   `AdmissibleCandidate` defined from real predicates.
4. Exclusions recorded verbatim (narrative, non-local hosts, storage authenticity).

**Exclusions from ACT 02:** no production repair, no admission-policy change, no
prompt change, no new journal, no live/dogfood qualification.

**Smallest precondition closure (only if ACT 02 cannot proceed):** NONE required
now — the seam and domain are sufficient; the PARTIAL obligations are explicitly
scoped for ACT 02, not blocking the freeze.


