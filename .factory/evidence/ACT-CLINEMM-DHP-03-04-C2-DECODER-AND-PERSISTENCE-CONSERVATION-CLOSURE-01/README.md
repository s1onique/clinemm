# ACT-CLINEMM-DHP-03-04-C2-DECODER-AND-PERSISTENCE-CONSERVATION-CLOSURE-01

**Terminal disposition: D2 — DHP03_04_C2_PARTIAL.**

The classification P0 (R1) is CLOSED with one bounded source correction. The
persistence scope (R2) reproduced a genuine conservation **defect** at the
writer boundary for concurrently-accepted overlapping admission commits; per the
ACT instruction the store was **not** redesigned and the exact reopen condition
is recorded.

## Custody

- ENTRY_HEAD `0c3ea1a5ab9161c1b615085e7806d57b767717ac` (= C1 FINAL_HEAD),
  ENTRY tree `8c00a5a0bee3857a70f7ae9e65061d92e59b8f9e`, branch `main`, tracked
  tree clean, protected stash `stash@{0} SEP01-baseline-vscode` preserved,
  4 prunable detached worktrees under `/private/tmp` (not adopted).
- C1 SUBJECT_HEAD `c6779b47da398c395a11fc85065f968207812d11` verified as a
  commit with tree `50bb3c198077bfd7acaa46b852a24c4f819480be`.
- C1 evidence `SHA256SUMS` verified **13/13 OK**; parent DHP-03-04 evidence
  `SHA256SUMS` verified **9/9 OK**; frozen C6 canonical digest
  `88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a` reconciled.
  Parent/C1 bytes conserved byte-for-byte.

- **SUBJECT_HEAD** (tested/qualified source commit)
  `7bdb3aa8d77dcda4040898b6e28074958815aaa7`,
  **SUBJECT tree** `f6e8228ea964c9f89eab4c4db21ada90bff88ffb`.
  Qualification is bound to this subject, not to ENTRY. All C2 probes, oracle
  correspondence, C1 regressions and both gates were re-run on this committed
  tree. Any evidence-settlement commit adds only evidence metadata; the tested
  production source bytes remain those of SUBJECT_HEAD.

## Real seams

- **Classification (R1):** `createDurableJobLifecycleStore` `restore()` in
  `apps/vscode/src/sdk/durable-job-lifecycle-store.ts` — the disposition
  projection predicate over the committed `globalState.json` bytes.
- **Writer (R2):** `runExclusiveCommit` (`writeInFlight` + FIFO `writeWaiters`)
  and `commitDurablyAsync` (acknowledges only when the sink promise resolves
  true). The acknowledgement flag `admissionDurability` is recorded AFTER
  `commitDurablyAsync` returns.

## R1 — bounded classification correction

- **RED** (raw/r1-red-probe.log): a malformed admission claim
  `{recordKind:"admission", jobId:..., ownerSessionId:...}` (missing
  `admittedAtMs`) was excluded from the admission map yet erroneously projected
  as a disposition by the complement-of-VALID-admission predicate
  `!isDurableJobAdmissionRecord`.
- **Repair** (one predicate): `!isDurableJobAdmissionRecord(record)` →
  `!isAdmissionRecordClaim(record)` in the `restore()` disposition projection.
  Same fixture + same seam; only the classification predicate changed. The
  three categories are now disjoint: valid admission → admission only;
  legitimate disposition → disposition only; rejected/malformed admission claim
  → NEITHER.
- **GREEN** (raw/r1-green-probe.log): 2/2 passed.

## R2 — persistence scope (SERIALIZED_COMMIT_CONSERVATION, reproduced defect)

- Writer serializes commits: `maxInFlight=1`; a second outstanding
  `recordAdmissionAsync` queues (`writeWaiters` FIFO).
- **Sequential/awaited** commits conserve acknowledged facts.
- **Overlapping** concurrent admission commits (the real coordinator
  `registerMarker` fires `void recordAdmissionAsync`) reproduce a **defect**:
  the queued B snapshot is built while A's ack flag is not yet recorded, so
  A is acknowledged in memory but absent from committed bytes until a later
  commit. R2-A deferred sink `snapshotB=["cmd_r2_b"]`; R2-B real writer
  `committedAdmissions=["cmd_r2_ov_b"]`; R2-C real coordinator
  `committedAdmissionsAfterAdmit=["cmd_r2c_b"]`; R2-D
  `inMemoryA=acknowledged_recorded` but `committed=["cmd_r2d_b"]`, restored after
  a later admission C.
- Per the ACT: *"If concurrent calls are accepted and the invariant cannot be
  established at the writer boundary, distinguish missing evidence from a
  reproduced defect and report D2 rather than redesigning the store under this
  ACT."* → **D2**, no store redesign.

## F1–F5 formal qualification

- Model `tools/formal-verification/verification/dhp0304c2.classification-persistence.model.dfy`
  → **38 verified, 0 errors** (raw/dafny-verify-model.log).
- Harness `.../dhp0304c2.classification-harness.dfy` → **1 verified, 0 errors**
  (raw/dafny-verify-harness.log).
- F1 total/exclusive classification; F2 projection conservation; F3
  acknowledgement lineage (CertifiedBy only via resolved-true ack for the exact
  identity; failed/pending/unrelated certify nothing); F4 supported persistence
  composition (SerializedCommit conserves acknowledged facts; failed commit
  conserves committed; `F4_overlap_gap_witness` honestly proves the reproduced
  overlapping gap); F5 nonvacuity (reachable admission / disposition / rejected
  classes; mixed nonvacuous; idempotent restore; decode creates no authority).
- Proof audit: no axioms, no disabled checks, no excluded reachable cases. The
  one environmental assumption (commit acknowledgement + serialization) is
  bound to the named production boundary (`runExclusiveCommit` /
  `commitDurablyAsync`) and witnessed by R2-A/B/C.
- Parent and C1 models/harnesses untouched.

## Compiled oracle <-> real seam correspondence

- Oracle artifact `6e658fcd617c968afa160febdd9ea274a1ee3443c3fa861adeb43421339fc71e`,
  13 rows (raw/dafny-oracle-rows.txt), 7 columns
  `tag|occ|class|inAdmProj|inDispProj|acked|committed`.
- Correspondence (raw/c2-oracle-correspondence-vitest.log): **13 oracle rows,
  13 production rows, 0 missing, 0 extra, 0 mismatched, 0 skipped.**
- Observed: `C2_VALID_ADMISSION`/`C2_VALID_LEGACY_DISPOSITION`/`C2_REJECTED_ENTRY`/
  `C2_MIXED_*` exact; `C2_ACK_SERIALIZED_COMMIT` (a true/true),
  `C2_ACK_FAILED_COMMIT` (a false/false),
  `C2_UNRELATED_ACK_DOES_NOT_CERTIFY_A` (a false/false, negative control),
  `C2_SERIALIZED_CONSERVES_A/B` (true/true),
  `C2_OVERLAP_GAP_A` (true/false — the reproduced defect),
  `C2_OVERLAP_GAP_B` (true/true).

## C1 regressions conserved

- `dhp0304.c1-correspondence.witness.test.ts` **8/8**, `dhp0304c1.oracle-correspondence.test.ts`
  **15/15** (raw/c1-regressions-vitest.log; C1 oracle rows supplied from the
  preserved C1 evidence).

## Gates

| Gate | Result | Receipt |
| --- | --- | --- |
| `bun run verify:repository-hygiene` | EXIT 0, PASS | raw/gate-repository-hygiene.log |
| `bunx tsc --noEmit` (apps/vscode) | EXIT 0, 0 diagnostics | raw/gate-extension-typecheck.log |

A narrow extension-typecheck is not a full build.

## Honest limitations and reopen condition

- No crash, power-loss, fsync, native-restart, live-delivery or exactly-once
  claim is made. "Acknowledged" means the incumbent commit acknowledgement, not
  OS durability.
- **Reopen condition:** strengthen the acknowledgement/snapshot ordering so a
  serialized-but-queued commit's snapshot includes every fact already
  acknowledged before it (the durability flag must be recorded within the
  exclusive section, or the snapshot built from the committed set rather than
  the not-yet-updated ack flag). Re-qualify `SERIALIZED_COMMIT_CONSERVATION`
  against overlapping concurrent admission commits. This ACT does not authorize
  that change.

## No authority expansion

No new execution authority, automated replay, admission class, host binding,
scheduler, ledger, payload store, permission path, notification authority,
production switch, dogfood activation, network call, provider invocation, push,
release or VSIX packaging was introduced. No real command or background job ran.
The only production change is the single-predicate classification fix in
`durable-job-lifecycle-store.ts`.
