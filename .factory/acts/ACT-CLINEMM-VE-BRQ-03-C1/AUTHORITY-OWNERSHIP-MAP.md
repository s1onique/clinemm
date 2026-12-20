# ACT-CLINEMM-VE-BRQ-03-C1 — Causal Seam and Authority Ownership Map

Source under qualification: `apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation.ts`
(`BroPairedEvidenceAuthority`) with the incumbent producer
`apps/vscode/src/sdk/task-work-ledger/committed-subject-qualification.ts`
(`runCommittedSubjectQualification` at line 1402, `onExecutionStarted({ jobId })` at line 1517,
`validateCommittedSubjectQualificationEvidence` at line 2014).

## 1. Actual producer and launch seam (discovered from source)

- The incumbent producer `runCommittedSubjectQualification` materializes the committed
  subject, creates the `CommandJobManager` job (`onExecutionStarted` fires at the actual
  launch with the host-assigned `jobId`), runs the real Bun junit reporter, publishes the
  evidence manifest + structured artifact and returns typed terminal facts.
- No second runner, identity service, wire API or global test hook is introduced. The
  smallest correct integration point is a **host-only orchestration adapter on the
  authority**: `BroPairedEvidenceAuthority.launchAuthorizedCandidate` (line 2037).
- `launchAuthorizedCandidate` resolves the CURRENT authorization + epoch, rejects a
  superseded/unknown/foreign evaluation, validates the check definition digest, check
  identity, selection, repository root and assurance, records a `launching` occurrence
  keyed by the evaluation id, calls the incumbent producer with
  `onExecutionStarted` capturing the actual job id, then verifies returned invocation,
  subject source, check identity, execution, job correlation and evidence presence before
  delegating to the occurrence-bound capture.

## 2. Host-owned state (private, never returned by reference)

| Owned state | Location | Notes |
| --- | --- | --- |
| `canonicalRecords: Map<anchorId, BroCanonicalObservationRecord>` | class field line 1621 | Exact frozen binding + anchor recorded at capture; keyed by host-minted anchor id |
| `occurrences: Map<evaluationId, BroOccurrenceRecord>` | class field line 1623 | One launch occurrence per authorization; carries authorizationRev/epoch/source/invocation/launch sequence/jobId/anchor/observation/terminal/capture sequence |
| `baseline: BroBaselineRecord \| null` | class field line 1629 | Epoch, baseline observation id, frozen inventory copy, source, check/runner identity, accepted anchor ids |
| `authorization: BroAuthorizationRecord \| null` | class field line 1630 | Revision, epoch, evaluation id, baseline id, candidate source/invocation, admitsNewCases, assurance |
| `supersededEvaluationIds`, `admittedPairEventSequences`, sequences, epochs | class fields lines 1624–1631 | Monotonic only |

## 3. Capture boundary

- `captureObservation` (line 1665): a **bare** `subject` capture is refused with
  `candidate_launch_association_required` (no caller assertion can create a candidate
  observation). A baseline capture is the only public capture path.
- `captureObservationInternal` (line 1678):
  - For `subject`: requires a private `BroOccurrenceCaptureContext` matching the CURRENT
    authorization revision/evaluation/epoch and the owned occurrence's invocation, job,
    launch sequence and terminal job; otherwise refuses
    `evaluation_occurrence_mismatch` / `evaluation_occurrence_unbound`.
  - Reads manifest bytes itself, parses, locates the structured artifact, reads the
    artifact bytes itself, computes both digests, builds the normalized observation via
    `buildBroObservation`, then stores a `deepClone` + `deepFreeze` canonical binding and
    anchor in `canonicalRecords` (lines 1769–1777) and returns the frozen canonical object.
- All returned objects (snapshot, establishment, authorization, launch view, handoff)
  are fresh copies or deep-frozen values; internal maps are never exposed.

## 4. Revalidation at every authority boundary

`resolveCanonicalRecord` (line 1790) is used by baseline establishment/replacement
(line 1887) and paired admission (line 2306):

1. Requires a host-minted `anchorId` present in `canonicalRecords` (unbound → `observation_not_host_bound`).
2. Compares the COMPLETE supplied binding against the owned canonical binding with a
   stable canonical serialization (`stableCanonical`). A self-consistent caller record
   that differs in ANY field is refused (`observation_not_host_bound`); an observation id
   that does not follow from its own content is `observation_identity_mismatch`.
3. Re-reads the retained manifest bytes: exact byte size and SHA-256 against the anchor,
   manifest shape via `inspectEvidenceManifestShape`, then `verifyRetainedArtifacts`
   (incumbent retained-artifact verification) and a direct re-read of the structured
   artifact bytes/size/digest/path. Missing, changed, invalid or unavailable evidence
   fails closed as `observation_not_host_bound`.
4. Returns the OWNED canonical binding; all downstream admission uses these canonical
   values, not caller-supplied fields.

## 5. Evaluation occurrence conservation

- `authorizeComparison` (line 1961) mints a fresh revision + evaluation id and supersedes
  the previous one; a candidate invocation may not reuse a baseline invocation.
- `launchAuthorizedCandidate` records the occurrence's `launchEventSequence` (> the
  authorization event sequence) at the launch boundary, then binds the capture (whose
  `capturedEventSequence` > launch sequence). One occurrence per evaluation
  (`candidate_occurrence_already_used` on reuse).
- `admitPairedEvidence` (line 2265) resolves both canonical records, checks the accepted
  baseline anchor ids and baseline observation identity, checks authorized candidate
  source/invocation, baseline invocation/job distinctness, then requires the owned
  occurrence for the CURRENT evaluation to be `captured` with matching authorization
  revision, epoch, source, invocation, anchor id, observation id, job id, terminal facts
  and the strict order `authorizationSeq < launchEventSeq < capturedEventSeq`.
- A successor authorization (same epoch, same source, same invocation string) has NO
  occurrence until it launches one; an older observation cannot promote itself by
  recapture or relabel.

## 6. Baseline / inventory / supersession conservation

- `establishBaselineEpoch` (line 1876) resolves every supplied observation through
  `resolveCanonicalRecord`, builds the required inventory from the baseline observation
  itself (`Object.freeze`), records accepted anchor ids, advances a monotonic epoch and
  clears/supersedes any current authorization. `replaceBaseline` is the same explicit
  epoch step. A candidate outcome never advances the baseline.

## 7. Limits (explicit, unchanged)

- Assurance remains `LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION` in the bounded
  pinned Bun family.
- Report provenance, OS isolation, continuous integrity and durable cross-restart
  integrity remain `NOT_ESTABLISHED`.
- In-process lifetime and ownership only; no universal concurrency safety, no durable
  atomicity, no settlement-time linearization, no verdict, no relative/absolute credit.

