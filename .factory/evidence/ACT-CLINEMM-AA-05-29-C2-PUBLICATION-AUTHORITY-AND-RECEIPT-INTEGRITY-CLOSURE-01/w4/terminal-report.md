# W4 — terminal report (ACT-CLINEMM-AA-05-29-C2)

DISPOSITION: **D2 AA05_29_C2_PARTIAL**

## Identity
ENTRY HEAD e63756ebc089ab62c930e0294ca3d0c558488e70 / tree 02067f72b4bd65d9d4232501e2278ca5247d6740
QUALIFYING/EVIDENCE/FINAL identities are recorded in w4/final-identity.txt
(discovered after the commit; no predicted SHA is asserted here).

## Parent byte identity
C1 evidence SHA256SUMS and the two C1/AA-05-29 witnesses were preserved
byte-for-byte (no predecessor evidence file edited; the C2 reconciliation is
confined to this successor directory). FROZEN_DENOMINATOR=90 corpus ledger was
not appended, reserialised or re-decided.

## RED / GREEN / ABLATION by defect
A (P0): RED reproduced (capability minted + published with no publication
authorization). GREEN: observation grant alone now mints NO writer and refuses
`publication_authority_unavailable` (a1-observation-grant-only, artifactsCreated=0);
independent valid grant admits (a1-positive-independent-grant, status=published).
ABLATION: the C1 witness's ablation test removes ONLY the capability while the
grant and containment premise are held fixed — it refuses and mints nothing
(26/26 C1 witness green).
B (P0): RED reproduced (tampered dirty flag accepted as duplicate=true while
reported dirty=false and persisted dirty=true). GREEN: the tampered candidate is
refused `receipt_integrity_invalid`, persisted bytes untouched; a SELF-CONSISTENT
recomputed digest over a wrong subject is also refused.
C (P0): structural gap established (no directory-relative handle primitive; Node
exposes no openat). GREEN = FAIL-CLOSED: the PRODUCTION host declares
containment `unsupported` and the tool refuses
`destination_containment_unsupported` with zero side effects
(c1-production-containment-unsupported-guard). **Positive publication remains
OPEN — this is why the disposition is D2, not D1.**
D (P1): process-local counter removed; retention derived from ACTUAL disk
occupancy of the fixed namespace; bounded read replaces unbounded readFileSync;
oversized candidate refused before reading; restart-conserved
(d1-restart-retained); replay conserves retention (d1-replay-conserves).
E (P1): not closed — W3 formal/comparator receipts NOT delivered (w3/FORMAL-STATUS.md).

## Grant source and independent admission
Grant ingress: `VscodeRepositoryCustodyPublicationHostOptions.resolvePublicationGrant`
only. It is NOT derived from `resolveEvidenceLocation()` (observation authority),
read liveness, task-scope ALL, feature registration, workspace trust, a
successful Git observation, a canonical path or evidence-directory existence.
In production wiring no grant is supplied, so nothing is authorized.

## Containment primitive / premise
NONE SUPPORTED on this platform. Node exposes no openat; no incumbent
host-owned protected destination adapter or directory-relative handle operation
exists. The route is withheld (fail closed). Reopen prerequisite: a host-owned
protected destination adapter or supported directory-relative
create/inspect/readback primitive with enforceable confinement, plus a
qualification of that primitive.

## Validated receipt and replay/subject semantics
Strict validation recomputes the payload digest/size from validated persisted
content and compares to the host-produced expectation; derived identities are
recomputed; canonical serialization is required. On replay the result binds the
PERSISTED subject and the ORIGINAL recorded epochs, never a fresh observation.
Stable logical invocation identity (session, task, repository, operationId) owns
the receipt name: one invocation ⇒ at most one committed artifact; drift is a
conflict.

## Bounded retained count/bytes/in-flight and recovery
MAX_PUBLICATIONS_PER_INCARNATION=32 (disk-derived count of receipt-grammar
entries), MAX_TOTAL_RETAINED_BYTES=32*8192, MAX_RECEIPT_BYTES=8192, plus a
single-flight in-flight reservation. Recovery: no automatic deletion or
overwrite; a leftover owned partial consumes capacity.

## Formal counts / correspondence
Dafny verify/audit/mutants/oracle/comparator: NOT EXECUTED (see w3/FORMAL-STATUS.md).
W2 direct rows: required=33, observed=33, matched=33 (observed-only; no model
correspondence claim). C1 historical matchedCorrespondence=15 is preserved as
HISTORICAL and is NOT inflated by this successor.

## Gates and ledger
repository-hygiene PASS (exit 0). extension-typecheck PASS (exit 0).
focused lint PASS (exit 0). Named regressions: C1 witness 26/26, C2 witness 33/33.
Ledger settlement: performed via the ledger tool; no hand-edit.

## External trusted boundaries
The filesystem/kernel (O_CREAT|O_EXCL, O_NOFOLLOW, fstat mode/nlink/size,
device/inode identity, fsync durability), the host clock and the SHA-256
implementation are TRUSTED, not proved. No cryptographic authenticity is
claimed; the receipt is honestly labelled
`non_authoritative_shared_workload_filesystem`. Even exact byte equality cannot
establish authorship against an adversary with full filesystem write authority
without an incumbent protected anchor.

## Labels
MODEL_SELECTION=NOT_EXECUTED  LIVE=NOT_OBSERVED  ARTIFACT=UNBOUND
UX_IMPROVEMENT=UNMEASURED

## Reopen prerequisites (exact)
1. A supported storage containment boundary (host-owned protected destination or
directory-relative handle operations) with a qualified isolation premise.
2. W3 formal receipt set: successor Dafny model C2-F1..F6 + verify + audit,
   one-site semantic mutants, compiled oracle, strict comparator with executed
   negative perturbations (ALL_NEGATIVE_CONTROLS_REJECTED).
3. Host-settled executable verification receipts for repository-hygiene and
   extension-typecheck on the committed qualifying subject.

No claim is made that 90 commands were allowed, that all objectives are
complete, that native enforcement was verified, or that approvals were reduced.
