# ACT-CLINEMM-SDT-06-C2-C1 — Bounded storage admission and executable correspondence closure

- **ACT**: `ACT-CLINEMM-SDT-06-C2-C1-BOUNDED-STORAGE-AND-CORRESPONDENCE-CLOSURE-01`
- **Epic**: EPIC-SDT — Structured Developer Tools
- **Predecessor**: `ACT-CLINEMM-SDT-06-C2-STORAGE-IDENTITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01`
- **Terminal disposition**: **D1** — `SDT06_C2_C1_BOUNDED_STORAGE_AND_CORRESPONDENCE_SOURCE_CLOSED_DOGFOOD_HANDOFF_READY`
- **Dogfood handoff**: **GO** (ordinary operator handoff only; no build / install / GUI / live execution by this ACT)
- **NATIVE_LIVE_QUALIFICATION** = `NOT_EXECUTED`; **ECONOMIC_EFFECT** = `UNMEASURED`
- **Claim limit**: `OBSERVED_FINITE_AUTHORITY_AND_IDENTITY_CONTINUITY_ONLY`

## 1. Custody and predecessor conservation (W0)

- Repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Origin: `git@github.com:s1onique/clinemm.git`; branch `main`
- `ENTRY_HEAD` = `4bd7590eb43e5749415057131f04644bea5b7c77`, `ENTRY_TREE` = `40e0a09edd0aa061641aae75f62606bb36905fb4` (historical C2 FINAL)
- `SUBJECT_HEAD` = `93794c718d3a949a5a77d24dc6aee631acc9ee8b`, `SUBJECT_TREE` = `6b4dd65e20efb1eb81cc8fd6b5a0bdbc66e69501`
- Tracked/staged state at entry: clean. Protected stash `SEP01-baseline-vscode` preserved; foreign prunable worktrees untouched; no fetch / switch / rebase / pop / prune performed.
- Toolchain observed: git `2.54.0`, Dafny `4.11.0` (`/run/current-system/sw/bin/dafny`), bun `1.4.4` (`~/.bun/bin/bun`, required on `PATH` in every probe subshell); `node` NOT on PATH in the probe subshell — recorded as `NOT_DETECTED_IN_CONTEXT`, not absence.
- Frozen predecessor artifacts unchanged byte-exact (`w2/sha256-inputs.txt`):
  - parent model `sdt06.bounded-git-history.dfy` — `a5b0f04eaf43dac588c25539890b6ffbf272d7938f917235f7272e777d2e5222`
  - C2 delta `sdt06c2.storage-identity.dfy` — `a761e646af871731ff67a53cc4fa4b8d4c205603f2ff96319a8e3fcb1503a39c`
  - C2 harness `sdt06c2.correspondence-harness.dfy` — `dc1844e21a47eb38fa07410f328d4d1b6f3f972b6fd015ac73937e6e7f46ace7`
  - frozen 24-row C2 oracle `sdt06c2.oracle-rows.txt` — unchanged (not touched by this ACT)
- C1 accepted boundaries conserved: F1 strict UTF-8 / filename identity, F3 complete NUL framing, F4 shallow-parent conservatism; C2 conserved: exact packed-storage refusal, original filesystem identity continuity, original HEAD pin, loss precedence, outer publication reconsumption.

## 2. W1 — R1 effective storage completeness and R4 genuine bounded observation

Production seam (bounded, one file): `apps/vscode/src/sdk/git-history-inspection.ts`
(+112 / −14 lines; no parser or decision refactor, no new runtime instrumentation).

- **R4** `readStorageDirectory` replaced the accept-only cap over a fully materialized
  listing with a genuine bounded observation: ONE `fs.opendirSync` handle, deterministic
  `finally` close, stop at the incumbent `GIT_STORAGE_ENTRY_CAP = 1024`, and a single
  bounded lookahead entry that distinguishes an EXACT fit from overflow; typed union
  `ok | overflow | unreadable`. No unbounded enumeration, no truncation-after-listing,
  no recursive whole-repository scan.
- **Aggregate observation accounting** (host-owned, not caller-configurable):
  `GIT_STORAGE_AGGREGATE_ENTRY_BUDGET = 20000` charges every examined entry, including
  the lookahead, across repeated perimeter re-observations; exhaustion halts.
- **R1** loose-object storage completeness: each loose fan-out directory now enumerates
  and identity-binds EVERY individual loose object (must be a regular file, non-following
  identity), so a directory-only admission is no longer treated as complete component
  admission. `GitStoragePerimeter` carries internal `observation` accounting
  (examined / retained / budget), private to the operation; no raw path disclosure.
- Unsupported / incomplete / unobservable / unadmitted / over-budget storage is refused
  with the existing truthful typed refusal **before any protected dispatch**.

Discriminators and controls:

| Seam | Evidence |
| --- | --- |
| Bounded observation, audit and completeness (R1/R4 GREEN) | `apps/vscode/src/sdk/sdt06c2c1.bounded-storage.witness.test.ts` — 8/8 |
| R1 negative control NC6 (loose-object completeness derived from the enclosing directory) | `w1/sdt06c2c1.nc6.loose-object-completeness.mutation.ts.log` — exit **1**, `CORRESPONDENCE_MISMATCH_DETECTED` |
| R4 negative control NC7 (accept-only cap over a materialized listing) | `w1/sdt06c2c1.nc7.bounded-observation.mutation.ts.log` — exit **1**, `CORRESPONDENCE_MISMATCH_DETECTED` |
| Conserved C2 identity witnesses | `sdt06c2.storage-identity.witness.test.ts` — 6/6; `sdt06c2.registered-composition.witness.test.ts` — 5/5 |
| Conserved C1 boundary witnesses | `sdt06c1.git-boundary-integrity.witness.test.ts` — 13/13 |

Visible tradeoff: a repository whose supported layout requires more than the finite
aggregate observation budget is conservatively REFUSED (not silently admitted). The
bound is a finite boundary observation, not a hostile-concurrency, snapshot, or OS
sandbox certification.

## 3. W2 — R2 corrected executable correspondence and mandatory formal qualification

Defect corrected: C2's `observedRow` derived the field named `dispatch` from
`result.invocationCount > 0` — a model-visible counter that is INTENTIONALLY SUPPRESSED
on authority loss. Counter suppression is unchanged (no public field added, no private
counter exposed). The PROOF/MEASUREMENT boundary was corrected instead:
`actual` is now an INDEPENDENT observation of the runtime delegate's real invocations,
and `reported` is the returned model-visible counter.

| Artifact | Fact |
| --- | --- |
| Successor delta `tools/formal-verification/verification/sdt06c2c1.dispatch-and-storage.dfy` | includes the frozen C2 model; adds `ActualDispatched` / `ReportedCounter`, `PublishedActual` / `PublishedCounter`, permanent-latch proofs over `LatchState`/`Run`/`Step`/`ObsEvent`, and `StorageObservation` / `BoundedObservation` / `StorageAdmitted` / `StorageBoundReceiving` with R1/R4 refusal lemmas. SHA-256 `776e030a591bf8fedcfc79139646276e47039da340b22e00521c4b265f910037` |
| Successor harness `tools/formal-verification/verification/sdt06c2c1.correspondence-harness.dfy` | corrected 28-case roster. SHA-256 `4509fa59a2932a43373b108e7955c7662e7156cf68468bfb46f21642ab294b8c` |
| `dafny verify` (both files) | **27 verified, 0 errors**, exit **0** (`w2/dafny-verify.log`) |
| Executed oracle | `dafny run --target:py` exit 0; 28 rows frozen to `apps/vscode/src/sdk/__tests__/fixtures/sdt06c2c1.oracle-rows.txt`, SHA-256 `b5d1ddcd310e56ce1a39daafc46fc7a0f5be3e5b637f0fdc1f6242594f2ef623` |
| Family denominators | F1=6, F2=4, F3=3, F4=3, F5=5, F6=3, F7=4 (**28**); missing=0, duplicate=0, extra=0, mismatch=0 |
| Correspondence test `apps/vscode/src/sdk/sdt06c2c1.correspondence.test.ts` | **8/8**: independent observation of actual runner invocations (counting runtime delegate) vs the returned `result.invocationCount`; 7 comparator controls detect a changed `actual=` independently of an unchanged `reported=` |
| R2 negative control NC8 (actual dispatch derived from the suppressed public counter) | `w2/sdt06c2c1.nc8.dispatch-counter-equivalence.mutation.ts.log` — exit **1**, `actual=0` vs oracle `actual=1 reported=0` |
| R2 negative control NC9 (post-loss follow-on accepted after observed loss) | `w2/sdt06c2c1.nc9.post-loss-follow-on.mutation.ts.log` — exit **1** |
| Temporal witness correction | `f5-loss-latched-despite-recovery` now performs a REAL recovery: the original `.git` is renamed aside and restored, dev/ino re-observed equal, plus a healthy follow-on probe that completes; then refusal / actual=1 / reported=0 asserted (no revival, no follow-on actual dispatch, final refusal) |
| Incumbent C2 semantic controls | NC1, NC2, NC3a/b, NC4a/b, NC5a/b re-run against the corrected subject — all **DISCRIMINATES** |
| C2 24-case lineage | preserved; the successor row schema adds `actual=` next to `reported=`; superseded C2 row schema retained unmodified in its own fixture |

The model premises about observations are explicit; they do not claim to prove OS or
Git internals.

## 4. W3 — R3 outstanding registered composition dimensions

New suite `apps/vscode/src/sdk/sdt06c2c1.registered-composition-gap.witness.test.ts`
— **15/15**, exit 0 (covers ONLY the dimensions not already established by C1/C2):

| Dimension | New witness |
| --- | --- |
| Registered admission / profile | FOUR real activation witnesses: dogfood ON with no override (route REACHABLE through the registered tool), stable OFF, explicit operator disable in dogfood, and unbound/absent host authority refused with no protected dispatch |
| Real history and pin | real merge with exact ordered parents + exact tree identity, first-parent ordered merge history, ancestry true/false via `result.verdict`, unborn repo truthfully pinned-absent, abbreviated operand refused pre-dispatch, pin retained across a later ref movement |
| Real changes | real typechange (T) reported, symlink metadata reported WITHOUT traversal, gitlink reported WITHOUT traversal |
| Actual runner and bounds | covered by the W1 R1/R4 observations (loose-object completeness, bounded lookahead) |
| Temporal authority and publication | covered by W2 (independent actual dispatch vs suppressed counter, post-loss follow-on) |
| Final serialization | ACTUAL serialized UTF-8 byte ceiling: exact fit unchanged, one-over whole-row trim with no false `complete`, infeasible cap refused, minimal host limit admitted, and no protected path/content disclosure |

Reused incumbent witnesses (not recreated): C1 `git-boundary-integrity` 13/13,
C2 `storage-identity` 6/6, C2 `registered-composition` 5/5, C2 `correspondence` 7/7.

Actual gate/regression runs on the committed subject (`w3/`):

| Command | Result |
| --- | --- |
| `bunx vitest run sdt06c2c1.{bounded-storage,correspondence,registered-composition-gap}` | 3 files, **31 passed**, exit **0** (`focused-c2c1.log`) |
| `bunx vitest run sdt06c2.{storage-identity,registered-composition,correspondence} sdt06c1.git-boundary-integrity` | 4 files, **31 passed**, exit **0** (`conserved-c1c2.log`) |
| `bunx vitest run sdt06.bounded-git-history sdt06.correspondence sdt01.native-workspace-glob-discovery sdt05*.test.ts` | 7 files, **139 passed**, exit **0** (`inherited-regressions.log`) |
| `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | OK — 10 switches inventoried, exit **0** (`dogfood-feature-conservation.log`) |
| `bun run verify:repository-hygiene` (root, committed subject) | PASS — 26700 tracked paths, exit **0** (`repository-hygiene.log`) |
| `bun run check-types` (apps/vscode, committed subject) | exit **0** (`extension-typecheck.log`) |

Suites overlap; counts are NOT summed.

## 5. W4 — R5 CQ applicability from the committed governing policy

Authoritative determination executed on the committed subject (`w4/`):

| Fact | Observed value |
| --- | --- |
| Governing CI policy version | `cq04-ci-policy-v1` (`CI_POLICY_VERSION`, `tools/formal-verification/status/ci-qualification.ts:95`) |
| Mandatory cohort policy version | `cq06-two-family-mandatory-cohort-v1` (`CI_MANDATORY_COHORT_POLICY_VERSION`, line 119) — this checkout's ACTUAL committed policy; the sibling CQ-06-C3-C2 three-family policy is NOT present here |
| Mandatory subject | `vtk-kernel.renewal-budget` / `RENEWAL_BUDGET_PROOF_RECEIPT`, `resolved=true` |
| Required cohort denominator | **2**: `vtk-kernel.renewal-budget`, `espc02.epistemic-progress-authority` |
| Guard | `ok=true`, `fullCensusOk=false`, **3** classified pending out-of-cohort census types (truthful, non-fatal) |
| `bun tools/formal-verification/status/ci-qualification.ts --mode check --ref HEAD` | exit **1** — `evaluatedCommit` = `4bd7590eb43e…`; the failing reasons belong to the two INCUMBENT cohort members (`UNKNOWN` / `CI_COHORT_NOT_CURRENT`, `ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE`, `LEGACY_UNRECORDED_REQUIRED_INPUTS`, `TOOLCHAIN_IDENTITY_INCOMPLETE`, …); NONE of them is an SDT-06 reason |
| `bun tools/formal-verification/status/freshness-status.ts --human` | exit 0; **23** subjects, 0 SDT-06 subjects; `historical Q/P/NQ/U=14/3/2/4`, census `21 current / 23 added / 2 added-removed reconciliation` |
| SDT-06 presence in the governing authorities | `0` matches for `sdt06`/`SDT-06` in `gate/kernels.ts`, `status/registrations.ts`, `status/accepted-receipts.index.json` |

**Classification**: `CQ_ACCEPTANCE_NOT_CURRENTLY_MANDATORY` / `PENDING_OUT_OF_COHORT`
for the SDT-06 parent, C2 and C2-C1 model/harness paths. This is NOT accepted CURRENT,
NOT an exemption from source-side Dafny qualification (executed above), and NOT
whole-population CQ closure. Follow-on enrollment stays with EPIC-CQ.

Conservation: no CQ policy, accepted index, roster, workflow, required check or general
transport was edited. The incumbent accepted entries and required cohort are untouched;
the read-only `--mode check --ref HEAD` was used with no selector.

## 6. W5 — Delivery, host gates and clean state

- Bounded source/tests/proof committed: `SUBJECT_HEAD` = `93794c718d3a949a5a77d24dc6aee631acc9ee8b`, `SUBJECT_TREE` = `6b4dd65e20efb1eb81cc8fd6b5a0bdbc66e69501` (12 paths: 1 production file, 10 tests/fixtures/harness, 2 Dafny files).
- Evidence committed in a separate evidence-only final commit (below), reusing the exact unchanged source closure.
- Mandatory host gates executed on the committed subject: `bun run verify:repository-hygiene` exit 0, `apps/vscode` `bun run check-types` exit 0.
- No push, no release, no VSIX build/install, no GUI, no VM, no dedicated testbed; disposable Git fixtures under `os.tmpdir()` only; operator repositories and protected content never touched.
- Final tracked/staged state clean after the evidence commit; protected stash and foreign worktrees untouched.

## 7. Claim limits

`OBSERVED_FINITE_AUTHORITY_AND_IDENTITY_CONTINUITY_ONLY`. Source-qualified is not
live-qualified: `NATIVE_LIVE_QUALIFICATION=NOT_EXECUTED`, `ECONOMIC_EFFECT=UNMEASURED`.
No kernel sandbox, atomic OS race, Git-internals or adversarial-snapshot guarantee is
claimed. Finite boundary observation is not hostile-concurrency certification.


