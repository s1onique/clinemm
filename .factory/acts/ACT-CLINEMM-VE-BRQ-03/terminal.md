# ACT-CLINEMM-VE-BRQ-03 — terminal report

```
ACT_ID=ACT-CLINEMM-VE-BRQ-03
TERMINAL_DISPOSITION=D1 — BRQ03_STRUCTURED_PAIRED_EVIDENCE_SOURCE_QUALIFIED
ENTRY_HEAD/TREE=5140f61716e6150f5af37abafea8cecf9a3e2966 / 20a59911cdbae699aa273c83d07453c50f0b9359
SUBJECT_HEAD/TREE=19d3f56e2a99abe92c1702d10b69ef356348d0d9 / 659a08c564111db7e24462930fc170daaeb1dde2 (production module + additive exports + real-seam witness suite)
FINAL_HEAD/TREE=<evidence-only successor on top of SUBJECT; see git log + SHA256SUMS>
```

## 1. Custody

PARENT_BRQ01_BRQ02_C1_CUSTODY=VERIFIED BEFORE AND AFTER. `.factory/acts/ACT-CLINEMM-VE-BRQ-01/`
SHA256SUMS 9/9 OK; `ACT-CLINEMM-VE-BRQ-02/` 18/18 OK; `ACT-CLINEMM-VE-BRQ-02-C1/` 32/32 OK.
Entry worktree clean (`git status --porcelain=v2` empty), no MERGE_HEAD/REBASE_HEAD, protected
stashes `stash@{0}` (daf01-wip) and `stash@{1}` preserved, foreign worktrees preserved, no push,
no release, no packaging, no VSIX install, no operator setting changed.

CORRECTED_DAFNY_MODEL_IDENTITY_AND_SCOPE_CONSERVED=CONSERVED, UNMODIFIED, NOT RE-VERIFIED.
`tools/formal-verification/verification/brq02.baseline-relative-qualification.dfy` sha256
`7ae0539e52e68c453c89c118adbea8c32d5bc7cb0e75687a8e0a0b616a98a1c8`;
`brq02.execution-harness.dfy` sha256 `f6b06482bf7b331bb5d90afe060776a21405a050e42f1df15c73415f6bed04a5`.
The Dafny gate was NOT re-executed in this ACT; the parent 127/81/19 results are NOT presented as
rerun evidence.

## 2. Selected route, reuse, and what changed

SELECTED_REAL_PRODUCTION_ROUTE_AND_REUSE_DISPOSITION=incumbent committed-subject producer
(`defineCommittedSubjectCheck` → `runCommittedSubjectQualification` → retained manifest + JUnit
artifact → `validateCommittedSubjectQualificationEvidence`) through the incumbent
`CommandJobManager`; family `clinemm.commit-subject.bun-test.v1`. REUSED, NOT REPLACED. New typed
seam: `apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation.ts`. The only edits to
the incumbent file are three ADDITIVE read-only exports (`canonicalJson`,
`inspectEvidenceManifestShape`, `computeCommittedSubjectCheckDefinitionDigest`). No new generic XML
framework, no persistent store, no public protocol, no runner abstraction, no env-driven bypass.

## 3. Runner, policy, assurance

RUNNER_VERSION_CHECK_POLICY_AND_ASSURANCE_DOMAIN=
- runner: `/Volumes/UserData/Users/chistyakov/.bun/bin/bun` version 1.4.4, binary sha256
  `0a2237cdcfa0d16ef501d9acca9f0026309ef348bea7393a64e8d1e3609565cc` (homebrew bun 1.3.14 also
  present on the host and NOT the selected runner);
- observation schema `clinemm.baseline-relative-observation.v1`; frozen policy revision
  `clinemm.baseline-relative-observation.policy.v1` (part of every observation identity and of
  every comparison authorization, so a policy change is a distinct authorized identity);
- assurance class `LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION`; a required assurance other
  than that refuses (`assurance_not_admitted`).

REAL_RUNNER_REPORTER_AND_TERMINAL_CONTRACT=(bounded, pinned-version evidence, not a universal law)
`<testsuites tests failures skipped assertions>` → file `<testsuite name file tests failures
skipped hostname>` → nested `<testsuite name file line tests failures skipped>` per `describe` →
`<testcase name classname file line assertions>` with at most ONE of `<failure type message>BODY`,
`<error>`, `<skipped/>`; `classname` = describe hierarchy REVERSED joined by `" > "`.
`test.each` carries the parameter identity in the case NAME (`param 1`, `param 2`) at the same
line. `it.skip`/`it.todo` emit `<skipped/>` and the run can still exit 0. A module import error
exits 1 with NO report; an unhandled error between tests exits 1 with `failures="0"`.
TERMINAL RULE: exit 0 ⇔ complete non-empty all-executed/all-pass; exit 1 ⇔ ≥1 executed failing
case with no error/unexecuted case; every other state REFUSES.

## 4. Structured extraction and canonical case association

STRUCTURED_EXTRACTION_AND_CANONICAL_CASE_ASSOCIATION=bounded document TREE parser (8 MiB / 20 000
elements / depth 16 / 2 000 cases / attribute 16 KiB / case name 400 chars / message 2 000 chars);
one root, balanced tags, quoted attributes, no DTD/comment/CDATA, whitespace-only outside the root.
Case association is STRUCTURAL: the case's own `<failure>`/`<skipped>`/`<error>` child and the
nesting of `<testsuite>` elements around it — flat name/message arrays are never paired by index.
Canonical identity = `{ file (repository-relative, normalized), suitePath (describe hierarchy
outermost-first), name }`; canonical key = sha256 of canonical JSON of that exact structure (no
delimiter concatenation); `classname` must agree with the structural hierarchy; duplicate logical
keys, ambiguous outcome children, unknown elements, count mismatches, unauthorized/absent
selection files and unusable paths/names REFUSE the whole report. Counts are corroborated across
root, file suites and every nested suite, and against the manifest's recorded check counts.

COMPLETENESS_INVENTORY_AND_EXTENSION_AUTHORITY=the baseline's required universe is derived by the
HOST from the COMPLETE validated baseline inventory (never a caller subset); the candidate must
execute that universe (missing → `required_case_missing`). Closed inventory by default: an
unreviewed additional case → `unauthorized_additional_case`. A host-authorized additive extension
(`admitsNewCases=true` at authorization) admits additional PASSING cases and INCLUDES them in the
admitted inventory (`inventoryPolicy=authorized_additive`); their baseline row is `absent`, never a
pass; removing a required case is never permitted. Skipped/unexecuted cases can never join the
required universe (`report_contains_unexecuted_case`).

FAILURE_EQUIVALENCE_AND_STABILITY_POLICY=signature uses only stable fields: the failure element's
`type` and its normalized `message` (ANSI stripped, CRLF unified, trailing whitespace trimmed,
trailing newlines removed) hashed as canonical JSON; the element BODY (file:line stack), `time`,
`line` and `hostname` are EXCLUDED; no raw failure text is stored in the observation. Unknown
(absent/over-bound/unusable message) stays UNKNOWN and is never forced equal or unequal.
Equivalence = known_equal / known_different / unknown / not_applicable.
STABILITY is a bounded policy: a single observation records
`single_observation_not_nondeterminism_proof`; two real observations of the same committed source
must agree exactly (identical observation identity, distinct invocation and job) to record
`consistent_repeat`; a conflicting repeat refuses `baseline_observations_inconsistent`.

## 5. Observation identity and anchor authority

OBSERVATION_IDENTITY_AND_INDEPENDENT_ANCHOR_AUTHORITY=`observationId = sha256(canonicalJson(normalized
content))` over schema, policy revision, repository root, commit/tree/content digest, check id,
family, definition digest, executable digest, selection, KEY-ordered case rows and counts — so
semantic case ORDER cannot change the identity while raw artifact bytes stay separately bound.
The HOST reads the manifest and the structured artifact bytes itself and records
`BroHostAnchor { anchorId, manifestPath, manifestByteSize, manifestSha256,
structuredArtifactPath, structuredArtifactByteSize, structuredArtifactSha256, captureSequence }` in
a run-scoped in-process registry; a producer-returned digest is never used as the anchor. At
admission both anchors are revalidated (bytes still present and unchanged → otherwise
`observation_not_host_bound`), and a binding whose recorded observation identity no longer follows
from its content refuses `observation_identity_mismatch`.

ABSOLUTE_VALIDATOR_NON_PASS_CONSERVATION=UNCHANGED. A completed failure stays non-pass; both
failing manifests refuse `outcome_not_pass` even with a supplied manifest digest; the clean
manifest remains `valid=true`; the new path emits no absolute-pass receipt (`absoluteCredit:
not_issued`). Incumbent committed-subject suites re-run: 28/28 passed across the three csq02a
suites (exit 0).

## 6. Lifecycle authority

ACTUAL_BASELINE_ESTABLISHMENT_AND_EPOCH_AUTHORITY=`BroPairedEvidenceAuthority` is a capped
IN-PROCESS capability created and held by the host; no report or workload assertion can establish
a baseline. `establishBaseline({ observations })` revalidates anchors, requires role `baseline`,
non-empty inventory, distinct runs for repeats, and IMMUTABLE observation identity across repeats;
it then mints a monotonic epoch (probe: epoch 1, event sequence 4) and clears any current
comparison. `replaceBaseline` mints a strictly greater epoch (probe witness: epoch 2) and clears
and supersedes the prior comparison/evaluation.

CURRENT_COMPARISON_REVISION_AND_EVALUATION_OCCURRENCE_BINDING=`authorizeComparison` requires a
current epoch, a usable and DISTINCT candidate invocation, 40-hex candidate commit/tree and the
admitted assurance; it increments a monotonic revision, SUPERSEDES the previous authorization and
mints a FRESH evaluation occurrence BEFORE the candidate runs (probe: revision 1, evaluation
`bro-eval-1-2f98bfe54d9b3f74`, authorized at event 5). Correlation order is an in-process event
counter — never wall-clock or git commit chronology. `admitPairedEvidence` takes ONE coherent
snapshot of the current trusted state and refuses: unknown/superseded/stale authorization,
epoch mismatch, role swap, unbound or substituted observations, baseline observation mismatch,
candidate source or invocation mismatch, reuse of a baseline invocation/job, incompatible
repository/check/runner/selection/policy, missing required case, unauthorized additional case and
assurance mismatch. A candidate verdict never establishes or advances the baseline.

## 7. Real same-repository paired witness

REAL_SAME_REPOSITORY_PAIRED_WITNESS_AND_RAW_EVIDENCE=`probe/brq03.paired-witness.json` (bounded, no
raw failure text). One disposable repository; commits clean `ed26c6c6ec48916138fc8f1f16181b3dc3e7f665`,
debt `f0431fe0244b23810ecd6605973aee2fdf37ad0a`, candidate `6e3620f3efad5be7e4364f94240961434db65a7e`.
Observation ids: clean `20a307a2d7ba85fcceb44d15df515c9ca5f8bc7a85fc8492c8b273f9a6508ea6`, baseline
`9dcc9175e17d7322a5001be97d6a1081291428a4eac6f356efef2f03e67dd6ad`, candidate
`a2f5be0d461b085bdbf5efaf71ae33f809999c9a1070ed4c72a9936d3ac93457`. Anchors: manifest sha256
`a139543f11a0cfce401af92567bb3beab13269febce6c46004729ade2820f41c` (clean, 3718 B),
`ef7e1300079fbb7bd9bb03137edb5a031cd64bb6ebfddebab3f80a849cae44a9` (baseline, 3751 B),
`3f0344c9edbbcedddb673dff764612e34b36a3fa0bc014bd7e0678c6b9d237fe` (candidate, 3766 B); JUnit
artifact sha256 `8463ec435be1e9dbbae3965a7d30a289e8d4b37733c6d5adaf64dd2b5e0e0a88` (baseline, 819 B)
and `3999a736180c1a2461b35d007f45eff455729d8ae14c126807f571b9b4d6c510` (candidate, 820 B).
Check definition `brq03.probe.bun-test.v1`, digest
`157f217d1603ecee6390fa44890a18825b278c319321cdbbf0c0e326e774a89f`, selection `["test/calc.test.ts"]`.
Admission: epoch 1, revision 1, evaluation `bro-eval-1-2f98bfe54d9b3f74`, `inventoryPolicy=closed`,
required inventory = 2 canonical case keys (`1bd7e148…` adds, `95a8488a…` multiplies), stability
`single_observation_not_nondeterminism_proof`, admission event sequence 6.

VALID_COMPLETED_FAILING_OBSERVATION_WITNESS=baseline AND candidate are genuine completed failures:
exit 1, counts tests 2 / pass 1 / fail 1, case `test/calc.test.ts :: multiplies` FAIL with a KNOWN
signature (`AssertionError`, digest `82709edef4446af89246cfa50b206f6f783235a1c827a00b7196842f433b52f6`)
EQUAL on both sides → `failureEquivalence=known_equal`; case `adds` PASS on both sides. Both
absolute receipts refuse `outcome_not_pass`. The pair is admitted as EVIDENCE with
`absoluteCredit=not_issued` and `settlement=not_performed`.

NEGATIVE_CONTROLS_AND_CONSERVATION_RESULTS=`BRQ03-WITNESS-MATRIX.md`: 11/11 executed witness groups
(P01–P12). Real-seam discriminators: `required_case_missing`; skipped required case →
`terminal_corroboration_refused/report_contains_unexecuted_case`; closed inventory →
`unauthorized_additional_case` vs authorized `authorized_additive` (3 cases admitted, required 2);
duplicate logical key → `report_case_identity_duplicate`; module import error →
`required_artifact_absent`; forged anchor → `observation_not_host_bound`; substituted observation →
`observation_identity_mismatch`; role swap → `observation_role_mismatch`; post-capture manifest
rewrite → `observation_not_host_bound`; different check → `incompatible_check_or_runner`; no
baseline → `baseline_not_established`; baseline invocation reuse →
`candidate_invocation_not_distinct`; wrong evaluation → `authorization_unknown`; same-epoch
supersession → `authorization_superseded`; wrong candidate → `candidate_source_mismatch`; replaced
baseline clears the comparison; stale-epoch baseline binding → `baseline_observation_mismatch`;
assurance mismatch → `assurance_not_admitted`. Pure-predicate controls (SYNTHETIC): report structure
and terminal-rule refusal classes. Guards are the ACTUAL production module (no shadow
implementation). No default test fails.

## 8. Handoff and limits

TYPED_PAIRED_EVIDENCE_HANDOFF_AND_C1_INPUT_MAP=`BroPairedEvidenceHandoff` (`kind:
admitted_pair_evidence`) carries epoch, revision, `evaluationId`, both observation ids, both
bindings (anchors, terminal facts), required inventory, inventory policy, ordered admitted case
keys, per-case outcomes + signature equivalence, stability, admission event sequence, assurance
class and explicit limits. `BRQ03-C1-INPUT-MAP.md` maps every corrected-model input (R1/R2/R3) to
its actual observer/authority, mechanism, evidence id and remaining premise. No production
settlement relation was implemented.

ASSURANCE_LIMITS_AND_UNPROVED_EXTERNAL_PREMISES=TCB is the extension-host process. NOT ESTABLISHED
and recorded on every handoff: `reportProvenance` (the JUnit artifact is written while workload
code executes), `osIsolation`, `continuousIntegrity` (endpoint comparison only),
`durableCrossRestartIntegrity` (anchor registry is in-process and run-scoped). Also NOT
ESTABLISHED: persistence, atomicity, effect-time linearization, concurrent-caller safety,
cross-repository identity by remote, runner version STRING (the binary digest is the identity),
and oracle/environment compatibility beyond the host-owned check definition. The terminal rule is
a bounded Bun-family policy, not a universal runner law; failure equivalence is bounded to
(type, normalized message).

BRQ04_PRODUCTION_CORRESPONDENCE_AND_SETTLEMENT_WORK_ORDER=`BRQ03-BRQ04-WORK-ORDER.md` (interfaces,
owner, selected caller/consumer path, gate registration point, and obligations: fresh candidate
invocation per comparison revision, same-epoch supersession, current-state revalidation at
settlement, unresolved persistence/atomicity/currentness, non-interference with absolute credit,
honest assurance, compatibility/epoch policy, real obligation binding).

## 9. Evidence and gates

EVIDENCE_PATH_AND_MANIFEST_VERIFICATION=`.factory/acts/ACT-CLINEMM-VE-BRQ-03/` with `SHA256SUMS`
(terminal.md, W0 contract map, C1 input map, witness matrix, BRQ-04 work order, witness-test log,
incumbent-csq test log, both gate logs, probe script + probe JSON). SHA256SUMS verified after
writing.

EXECUTABLE_GATES_ACTUALLY_RUN=
- `cd apps/vscode && bun x vitest run --config vitest.config.ts
  src/sdk/__tests__/task-work-ledger.baseline-relative-observation01.brq03.test.ts` → exit 0,
  11/11 passed (log `brq03-witness-tests.log`);
- `cd apps/vscode && bun x vitest run --config vitest.config.ts <3 csq02a suites>` → exit 0,
  28/28 passed (log `incumbent-csq-tests.log`);
- `bun factory/scripts/check-repository-hygiene.ts` → exit 0, PASS 21979 tracked paths
  (`gate-repository-hygiene.txt`);
- `cd apps/vscode && bun run check-types` (protos + tsc + compat + webview) → exit 0
  (`gate-extension-typecheck.txt`);
- `bun ../../.factory/acts/ACT-CLINEMM-VE-BRQ-03/probe/brq03.paired-witness.probe.ts` → exit 0
  (`probe/brq03.paired-witness.json`).
NOT run: Dafny gate (not required; bytes conserved), bulk unrelated suites.

## 10. Disposition

LEDGER_DISPOSITION_AND_OUTSTANDING=D1 within the bounded scope above. TWL root settled by
`attest_completion` after its host-verified children (repository-hygiene, extension-typecheck).
No successor work initiated; BRQ-04 is GO only for this actual qualified domain.

PRODUCTION_SEMANTIC_DELTA=bounded NEW evidence boundary only: new module
`baseline-relative-observation.ts` (+ witness suite) and three additive read-only exports in
`committed-subject-qualification.ts`. Absolute verification semantics, catalog predicates and
settlement/completion routes are UNCHANGED.

```
BRQ_PRODUCTION_DECISION_AND_SETTLEMENT=NOT_AUTHORIZED_BY_BRQ03
PRODUCTION_FORMAL_CORRESPONDENCE=NOT_ESTABLISHED
LIVE_QUALIFICATION=NOT_EXECUTED
PUSH_RELEASE_VSIX_INSTALL=NOT_AUTHORIZED
```
