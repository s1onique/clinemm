# ACT-CLINEMM-DEV-02A-C3-C3-C1 — Complete-Intent Loss, Publication Retry and Durable Authority Closure

```text
ACT_ID=ACT-CLINEMM-DEV-02A-C3-C3-C1
PARENT_ACT=ACT-CLINEMM-DEV-02A-C3-C3
ROOT_ACT=ACT-CLINEMM-DEV-02A
EPIC_ID=EPIC-CLINEMM-DETERMINISTIC-ENGINEERING-VERIFICATION-01
TRACK=DEV
PRIORITY=P1
MODE=BOUNDED_DURABLE_AUTHORITY_CORRECTION
DISPOSITION=D1_DURABLE_AUTHORIZATION_CLOSURE_SOURCE_QUALIFIED
LIVE_QUALIFICATION=OPERATOR_ONLY (not performed; no VSIX packaged, no extension installed, no GUI launched)
```

## 0. Identity chain

```text
ENTRY_HEAD=01c0eb4bccb42fe2b261118c96dee9bc916df367
ENTRY_TREE=db9a57d08f982b5eba98ce8496e8a002e1a90304          (exact match to EXPECTED_ENTRY_*)
PREDECESSOR_SOURCE_TEST_COMMIT=b90671735cdf73a110169f337ca68a98794c2b10
SOURCE_TEST_COMMIT=2424598c73bb3146ed6ea532ef3d73244fb9d26e
SOURCE_TEST_TREE=e1a73a7cd7577d7003fb581fdcd0791c703ce3a3
EVIDENCE_COMMIT=the delivery-record commit containing this document and
                .factory/evidence/ACT-CLINEMM-DEV-02A-C3-C3-C1/evidence.json
                (`git log -- .factory/acts/ACT-CLINEMM-DEV-02A-C3-C3-C1`)
FINAL_HEAD=2424598c73bb3146ed6ea532ef3d73244fb9d26e            (source + tests + evidence)
DELIVERY_COMMITS=2424598c7 fix(twl): close complete-intent loss, directory-failure
                  classification and publication-retry durability
COMPILED_KERNEL_SHA256=fc5308ac94902f2ad59084d8e349b641d30bc31a3d5bcf76c62ff2b1faf91751
                     (apps/vscode/vendor/task-work-ledger.js rebuilt with the incumbent
                      apps/vscode/elm/task-work-ledger/scripts/build-elm.sh, elm 0.19.2;
                      the emitted sidecar agrees)
BASELINE_FOCUSED_ROSTER=SUITES=13 TESTS=158 PASS=158
```

Worktree at entry and at delivery: clean. Protected stashes preserved unchanged:
`stash@{0} = On main: daf01-wip`, `stash@{1} = WIP on main: b2bf0c6c1 ...`.

## 1. F37 — complete-intent loss accepted an original-set contraction

```text
F37_ENTRY_COUNTEREXAMPLE=[I01] O1-only restoration: {"admitted":true}
F37_FINAL_DISPOSITION=CLOSED
```

The incumbent I01 assertion could only detect an obligation that BOTH survived in
the current ledger AND lacked a supplied predicate. It could not detect the
DISAPPEARANCE of an originally mandatory obligation, so deleting the complete
intent after O1 was recorded (and before O2 could be committed) admitted an
O1-only restoration while the host's O1+O2 contract had vanished.

`F37_CORRECTION` — the smallest durable identity commitment inside incumbent
persistence ownership: a **complete-intent declaration**
(`*.executable-obligation-set.declared.json`) holding the canonical digest over
`itemId + oracleDigest + contractDigest` for the whole demanded set, published
BEFORE any per-obligation record can become durable. Restoration classifies
provenance into exactly four outcomes — `genuine_pre_intent_legacy_session`,
`session_expecting_complete_intent`, `complete_intent_lost`,
`authorization_state_unknown` — and a lost declaration still pins the WHOLE
contract, so an activation may proceed ONLY by reconstituting exactly that
declared identity; a surviving O1 commitment cannot reconstruct a lost O2
requirement, and inventing it is forbidden. An unusable declaration fails closed
(it is not an absent one). A genuine pre-intent legacy session keeps the incumbent
legacy behaviour exactly. The declaration can only ever REFUSE: it is an identity
commitment, never a second copy of the set and never a second oracle or predicate
authority.

`POST_INTENT_LOSS_PROVENANCE=POST_INTENT_LOSS_DISTINGUISHED_FROM_LEGACY (true)`

`LEGACY_RECORD_COMPATIBILITY=PASS` — genuine legacy fixtures are produced in the
actual predecessor writer format in an isolated source subject (not by deleting a
record from a newly created session), covering singular legacy restoration, the
supported legacy plural representation and its migration, legitimate
equivalent-contract restoration, oracle/predicate substitution refusal, and
missing/corrupt record behaviour.

Final observation of the same counterexample: `[I01] O1-only restoration:
{"admitted":false}`. The strict assertion was NOT weakened to accommodate the
implementation.

## 2. F38 — directory permission failure misclassified as unsupported

```text
F38_DIRECTORY_FAILURE_DISPOSITION=CLOSED
```

`syncDirectoryDurably()` suppressed `EISDIR`, `EPERM`, `EACCES` and `EBADF` as
"unsupported platform", so a genuine POSIX permission failure could be reported as
a successful durable publication. Capability is now PLATFORM-derived
(`platformLacksDirectoryHandle() === (process.platform === "win32")`), never
inferred from an errno, and the exported synchronizer returns a classified
outcome: `synchronized | unsupported_platform | open_failed |
synchronization_failed`. A witness reaches a real `EACCES` at the directory-open
boundary (not a pre-open callback throw) and observes a classified refusal with
the authoritative record unchanged.

```text
SUPPORTED_PLATFORM_DURABILITY_CONTRACT=
  POSIX   : rename + directory fsync, performed and observed.
  Windows : durability is explicitly DELEGATED to the filesystem metadata
            journal. Equivalence to POSIX crash durability is NOT claimed and no
            power-loss qualification is asserted (physical power-loss testing is
            outside this ACT).
```

## 3. F39 — uncertain-publication retry bypassed the durability barrier

```text
F39_PUBLICATION_RETRY_DISPOSITION=CLOSED
```

The unchanged-set fast path returned the existing intent without re-establishing
the failed barrier, so a retry after a failed directory synchronization could
acknowledge success on unproven durability. The fast path is removed: every
recording republishes through the full atomic + durable sequence, so the required
guarantee is re-established before success, or the activation is explicitly
refused. Both the successful retry and repeated synchronization failure are
exercised; the latter never returns an acknowledged successful authorization.
Monotonic intent and idempotent semantics are preserved. No second persistence
journal was introduced.

## 4. F40 — production cross-process serialization

```text
F40_PRODUCTION_LOCK_AUTHORITY=
  The incumbent O_EXCL claim (`${sessionId}.work-ledger.lock`,
  SidecarTWLSnapshotStore) covers ONLY the ledger sidecar, NOT the complete-intent
  read -> validate -> merge -> publish -> establish durability -> acknowledge path.
  ENTRY_NOT_CONSERVED: the production path was therefore NOT serialized, so the
  predecessor's I11 (a sequential same-process sequence) was not cross-process
  exclusion. The correction reuses the SAME incumbent O_EXCL mechanism in the same
  sessions directory (`${sessionId}.executable-obligation-set.lock`) with the same
  conservative semantics the sidecar already chose: a foreign claim is never
  unlinked, never inferred dead from a pid, never reclaimed by a contender; the
  contender spins a bounded time then REFUSES explicitly; the claim carries the
  writer identity and is released only while the payload still names this
  acquisition.
```

```text
CROSS_PROCESS_WITNESS_RESULT=PASS
  participants : two REAL child processes, distinct pids 68632 and 68633, spawned
                 concurrently, each importing the real production writer.
  shared state : one real sessions directory; initial durable set O1.
  requests     : A -> O1+O2 ; B -> O1+O3.
  observed     : A acknowledged [O1,O2]; B explicitly refused ("a WEAKER or
                 DIFFERENT executable authorization set was requested ... the
                 request omits the durable obligation O2"); FINAL_INTENT=[O1,O2];
                 no orphan lock after either process.
  conflicting contract for the SAME identity: refused (pins a different
                 authorized oracle) and the original pinned oracle + predicate
                 survive byte-identically.
```

## 5. F41 — exact authorization pathname collision

```text
F41_EXACT_PATH_COLLISION_DISPOSITION=CLOSED
BASE_SESSION_ID=c3c3c1-collision-base
BASE_OBLIGATION_ID=c3c3c1-serialization-one
BASE_AUTHORIZATION_PATH=c3c3c1-collision-base.o424892926ac620be.executable-obligation-authorization.json
SECOND_SESSION_ID=c3c3c1-collision-base.o424892926ac620be
SECOND_AUTHORIZATION_PATH=c3c3c1-collision-base.o424892926ac620be.executable-obligation-authorization.json
PATH_COLLISION=true
RECORD_OWNERSHIP=recordSessionId=c3c3c1-collision-base
ACTIVATION_OUTCOME=refused (real attach seam); the foreign write throws and the base bytes are unchanged
```

The pathname is DERIVED from the incumbent naming mechanism
(`${sessionId}.o${sha256(itemId).slice(0,16)}` + the record suffix) and the
colliding identity is constructed exactly from that scope. The correction is the
smallest ownership boundary: the per-obligation record carries its OWNING session
(optional `recordSessionId`, so genuine pre-ACT legacy records keep name-based
ownership), the restore decision refuses a record naming a different owning
session even when identity/oracle/contract match, the writer refuses to converge
on or overwrite a foreign record, and trusted-set enumeration skips foreign
records instead of adopting them. No broad session-identity redesign.

## 6. D12 — bounded reachability adjudication

```text
D12_REACHABILITY_CLASSIFICATION=D12_REACHABLE_AND_EXECUTED
D12_TRANSITION_REFUSAL_EXECUTED=TRUE
D12_QUALIFICATION_AMENDMENT_REQUIRED=FALSE
```

The commitment transition invoked by attachment is
`coordinator.proposeBreakdown("root", [spec])` -> kernel
`breakdown "propose_breakdown"` (Transition.elm:914), whose refusal conditions are
`UninitializedLedger`, `TerminalLedgerFrozen`, `StaleRevision`,
`BreakdownTooLarge`, `UnknownItem(parent)`, `ImplicitScopeExpansion`,
`DuplicateItemId`, `SelfDependency`, `UnknownItem(dependency)`,
`CyclicDependency` and `AssuranceRequirementNotAdmissible`. The upstream contract
pre-excludes most of them BY CONSTRUCTION: the coordinator always supplies
`expectRevision = this.committed.revision`, the seam skips an obligation the
committed model already carries, it supplies no dependencies, and the parent is
literally `root`.

The one genuinely reachable condition is `AssuranceRequirementNotAdmissible`: the
kernel refuses a spec declaring executable verification when the COMMITTED model's
`qualificationRequirement` is not `executable_required`, and a RESTORED legacy
ledger keeps its persisted `none` because the committed model wins, while the host
may lawfully re-activate that session with an executable requirement.

```text
D12   : legacy ledger admitted (revision=1, qualificationRequirement=none,
        items=[root]); re-attach with the executable requirement + authorized
        obligation REFUSED with the kernel's own classified violation
        `assurance_requirement_not_admissible:c3c3c1-d12-one` while the durable
        singular authorization record was ALREADY present
        (SINGULAR_RECORD=recorded); a subset restoration is then refused.
D12-P : the same refusal through the PLURAL ingress leaves the COMPLETE intent
        durably recorded with BOTH demanded obligations BEFORE the refusal, and a
        covering-SUBSET restoration is refused while the durable intent remains
        recorded with both.
```

No production authority was changed to make D12 reachable, and no callback
exception, durable-write error, ledger persistence failure or fabricated kernel
response was substituted.

## 7. W5 — focused regression conservation

```text
BASELINE_FOCUSED_TESTS=13 suites / 158 tests / 158 pass
FINAL_FOCUSED_TESTS=13 suites / 158 tests (incumbent roster) + 4 suites / 19 tests (new witnesses)
FINAL_FOCUSED_FAILURES=0
NEW_FOCUSED_REGRESSIONS=0
```

The incumbent roster was re-executed after the production corrections and matched
the baseline BY IDENTITY: the same 13 suites and exactly 158 passing tests. The
four new witness suites (`strict-intent-conservation` 7, `publication-retry` 7,
`serialization-namespace` 3, `d12-reachability` 2) are GREEN on the committed
content. Preserved controls include F01/F02 GREEN assertions, the F19/F22
RED/GREEN behaviour, duplicate canonicalization, orphan temporary-file recovery,
committed-obligation conservation, the persistence-failure and post-persistence
recovery controls, and the established individual and task-level verification
journey.

```text
POSITIVE_REGRESSION_FIXTURE:
  FIXTURE_OBLIGATIONS=3  FIXTURE_VERIFIED=2  FIXTURE_ATTESTED=1  FIXTURE_OUTSTANDING=0
  counts = {obligations:3, rootObligations:1, nonRootObligations:2, verified:2,
            rootVerified:0, nonRootVerified:2, attested:1, rootAttested:1,
            nonRootAttested:0, outstanding:0}
  TASK_LEVEL_QUALIFICATION=SATISFIED
    ([C3C1][W1.4_CHAIN] outcome=pass exitCode=0 consumption kind=accepted
     qualificationStatus=satisfied)
  COMPLETION_EFFECT=authorize_parent_completion
    ([C3C1][W1.4_KERNEL_EFFECT] effect {kind: authorize_parent_completion,
     revision: 11} with counts 3/2/1/0)

INDIVIDUAL_EXECUTABLE_JOURNEY=CONSERVED
TASK_QUALIFICATION_COMPOSITION=CONSERVED
CANONICAL_TYPECHECK=PASS   (`bun run check-types`, exit 0)
```

Measurements are scoped to the executed witness populations only: 19 new witnesses
plus the 158 incumbent tests. No wider population is claimed.

```text
UNAUTHORIZED_SET_CONTRACTIONS_ACCEPTED=0
UNPROVEN_DURABILITY_ACKNOWLEDGEMENTS=0
ACKNOWLEDGED_AUTHORIZATIONS_LOST=0
FOREIGN_SESSION_AUTHORITY_ACCEPTED=0
```

## 8. Mandatory gate dispositions

```text
DIC_MANDATORY_GATES_TOTAL=11
DIC_MANDATORY_GATES_PASS=11
DIC_MANDATORY_GATES_FAIL=0
DIC_MANDATORY_GATES_PARTIAL=0
DIC_MANDATORY_GATES_NOT_EXECUTED=0
```

| Gate | Disposition | Basis |
| --- | --- | --- |
| DIC-G01_ENTRY_AND_BASELINE | PASS | entry HEAD/tree exact match; kernel rebuilt (sha256 recorded); roster 13/158/158 |
| DIC-G02_STRICT_COMPLETE_INTENT_LOSS_CONSERVATION | PASS | strict I01 refuses; strict suite 7/7; intent-loss 9/9; durable-intent-integrity 12/12 |
| DIC-G03_GENUINE_LEGACY_RECORD_COMPATIBILITY | PASS | genuine predecessor-format legacy fixtures; provenance 4-way classification; migration and refusal controls |
| DIC-G04_DIRECTORY_FAILURE_CLASSIFICATION | PASS | real `EACCES` at the open boundary classified as failure; platform-derived capability |
| DIC-G05_UNCERTAIN_PUBLICATION_RETRY_CONSERVATION | PASS | fast path removed; retry re-establishes durability or refuses; repeated failure never acknowledges |
| DIC-G06_PRODUCTION_CROSS_PROCESS_SERIALIZATION | PASS | two real processes (68632/68633); acknowledged set survives; competitor explicitly refused |
| DIC-G07_EXACT_AUTHORIZATION_NAMESPACE_OWNERSHIP | PASS | exact derived path collision; foreign owner refused for write, restore and activation |
| DIC-G08_D12_REACHABILITY_ADJUDICATION | PASS | `D12_REACHABLE_AND_EXECUTED`; kernel refusal executed after the durable authorization existed |
| DIC-G09_POSITIVE_AND_FOCUSED_REGRESSION_CONSERVATION | PASS | 13/158/158 by identity; 19/19 new witnesses; fixture 3/2/1/0 with qualification SATISFIED |
| DIC-G10_TYPECHECK_AND_PATCH_HYGIENE | PASS | `bun run check-types` exit 0; `git diff --check` clean over the delivery range |
| DIC-G11_EVIDENCE_AND_FINALIZATION_CONSERVATION | PASS | machine-readable evidence + this record committed; stashes and operator work conserved |

## 9. Delivery and finalization

```text
PRODUCTION_FILES_CHANGED=2
  apps/vscode/src/sdk/task-work-ledger/product-executable-obligation-selection.ts
  apps/vscode/src/sdk/task-work-ledger/session-host.ts
TEST_FILES_CHANGED=4 (new)
  ...dev02a-c3c3c1.strict-intent-conservation.test.ts
  ...dev02a-c3c3c1.publication-retry.test.ts
  ...dev02a-c3c3c1.serialization-namespace.test.ts
  ...dev02a-c3c3c1.d12-reachability.test.ts
PATCH_HYGIENE=CLEAN (`git diff --check` over the delivery range: no whitespace
              errors, no trailing blank lines, no unrelated file touched)
ACT_EVIDENCE_BINDING=.factory/evidence/ACT-CLINEMM-DEV-02A-C3-C3-C1/evidence.json
PROTECTED_STASHES_CONSERVED=true (stash@{0}=daf01-wip, stash@{1}=WIP on main b2bf0c6c1)
OPERATOR_WORK_CONSERVED=true (no unrelated tracked change modified, reverted or cleaned)
WORKTREE_STATUS=CLEAN
BACKGROUND_RESULTS_OUTSTANDING=0 (the canonical typecheck background job was observed to exit 0)
LEDGER_OBLIGATIONS_OUTSTANDING=0 (all five work-owning groups settled)
PRETEST_COMPILATION=NOT_RUN_AS_A_SEPARATE_GATE (the canonical `check-types` gate was run
                     instead; no unrelated pretest/build repair was absorbed)
FULL_BUILD_RESULT=NOT_RUN (outside this bounded ACT; no packaging was authorized)
RECEIPT_LIFECYCLE_QUALIFICATION=DEFERRED
KERNEL_NEGATIVE_COMPATIBILITY=DEFERRED
GENERATED_ARTIFACT_FRESHNESS_GATE=DEFERRED
FULL_DEV_02A_AGGREGATE_QUALIFICATION=PENDING
VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false
```

## 10. Remaining limitations

```text
1. Windows durability is DELEGATED to the filesystem metadata journal; it is not
   claimed equivalent to POSIX rename+fsync crash durability. No power-loss
   qualification and no physical power-loss testing were performed.
2. The cross-process witness establishes exclusion for the complete-intent path
   under the incumbent O_EXCL discipline. It does not qualify crash recovery of a
   process killed while holding the claim; a left claim refuses rather than being
   reclaimed, which is the deliberate conservative choice.
3. The zero-violation measurements are scoped to the executed witness populations
   (19 new witnesses + 158 incumbent tests), not to all conceivable schedules.
4. D12 was reached through the `AssuranceRequirementNotAdmissible` condition of a
   restored legacy ledger. The other kernel refusal conditions remain pre-excluded
   by the host contract rather than executed, and that exclusion is argued from
   source, not measured.
5. LIVE_QUALIFICATION is operator-only and was not performed: no installed-runtime
   qualification, no packaging, no GUI launch.
```

```text
NEXT_RECOMMENDED_ACT=
  Operator-authorized LIVE qualification of the delivered durable-authorization
  closure (installed runtime), and the separate outstanding cutover obligation
  EPIC-CLINEMM-FACTORY-INFRASTRUCTURE/FWL-AUTHORITATIVE-CUTOVER-APPROVAL-V2.
```

## 11. Causal narrative

The ACT began from a measured counterexample, not a hypothesis: the predecessor
admitted an O1-only restoration after the complete intent had been deleted, which
proved that the trusted contract could be contracted without anyone noticing. The
cause was that the durable state carried no evidence that a complete set had ever
been declared, so "the intent record is missing" was indistinguishable from "this
session never had one". The repair therefore had to be an IDENTITY commitment
published before any partial authority could become durable — not a second copy of
the set, and not a second authority. Once that declaration exists, provenance
becomes decidable, restoration can only ever refuse a set it cannot cover, and
genuine legacy sessions keep their incumbent behaviour exactly.

The publication defects had the same shape: a classification inferred from a
symptom (an errno) rather than established from the platform, and a fast path that
returned success without re-establishing the guarantee it was supposed to provide.
Both were repaired at the smallest existing boundary — the platform is now the
authority for capability, and the full atomic + durable sequence runs on every
recording — so an uncertain publication can no longer be acknowledged as durable.

The qualification gaps were closed by construction rather than assertion. The
predecessor's "sequential same-process" control could not have detected a
cross-process loss, so the witness now uses two real processes with distinct pids
against one real directory; the loser of the race is explicitly refused and every
acknowledged authorization survives. The collision witness derives the actual
record pathname from the incumbent naming mechanism and constructs the adversarial
session identity from it, which turned a theoretical namespace concern into a
measured refusal at the write, restore and activation boundaries.

Finally, D12 was adjudicated by execution instead of argument. Enumerating the
kernel's refusal conditions showed which ones the host pre-excludes by
construction, and which one it does not: an executable-verification specification
against a committed model that does not carry the executable requirement. Driving
the real attach seam reached exactly that refusal AFTER the durable authorization
record existed, and the plural variant proved that the complete intent survives the
refusal and cannot be contracted by a covering-subset restoration. D12 is therefore
executed, the predecessor's remaining transition-refusal guarantee is established,
and no qualification-contract amendment is required.
