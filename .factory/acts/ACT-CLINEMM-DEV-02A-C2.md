# ACT-CLINEMM-DEV-02A-C2 — Fail-Closed Multi-Obligation Admission and Restoration Repair

```text
ACT_ID=ACT-CLINEMM-DEV-02A-C2
PARENT_ACT=ACT-CLINEMM-DEV-02A-C1
ROOT_ACT=ACT-CLINEMM-DEV-02A
EPIC_ID=EPIC-CLINEMM-DETERMINISTIC-ENGINEERING-VERIFICATION-01
TRACK=DEV
PRIORITY=P1
MODE=BOUNDED_PRODUCTION_CORRECTION
DISPOSITION=D1_MULTI_OBLIGATION_INGRESS_AUTHORITY_SOURCE_QUALIFIED
```

```text
ENTRY_BRANCH=main
ENTRY_HEAD=5ad8d0a23e4b5f323567341f5b49640905feb9e1
ENTRY_TREE=97b3b2f00c200c95f41ce621084ed6ecf6920a20
ENTRY_WORKTREE_STATUS=clean
ENTRY_PROTECTED_STASHES=CONSERVED(daf01-wip, DURABLE-JOB-OBSERVATION-01-CORRECTION-02)
```

The entry identity matched the authorized entry exactly, and the two protected
stashes were present and untouched before and after the work.

## 1. What was repaired

### F01 — silent mandatory authorization omission (FIXED)

`attachTaskWorkLedgerForStartedSession` admitted every spec it could and then
**filtered** the rejected ones out of the trusted mandatory set. Both outcomes
were silent contractions of the host's mandatory authorization:

```text
[valid O1, invalid O2]      -> activated carrying O1 only
[invalid O1, invalid O2]    -> activated carrying NO executable obligation
```

The filter is replaced by an explicit admission loop that stops at the first
rejected spec and **refuses the whole set**, using the incumbent non-silent
attachment mechanism (`requirement.set` + classified `Logger.error` + `null`),
before any durable authorization, executable provisioning or ledger mutation. A
rejected spec is never replaced by another predicate, converted to semantic
assurance, or deduplicated away.

### F02 — ambiguous authorization precedence (FIXED)

The function now reads BOTH raw inputs and, when BOTH are present, refuses the
ambiguity — including an **explicitly empty** plural array, which is a second
authority statement and not an absent input. Established semantics:

```text
neither                     -> incumbent behaviour
singular only               -> incumbent singular behaviour
plural only, nonempty       -> the complete valid set is admitted
explicit empty plural only  -> incumbent fresh-session no-obligation contract
both (any plural, even [])  -> explicit classified refusal
```

### F04 — restoration liveness (FIXED AS BOUNDED RESTORATION REFUSAL)

Measured on P06c/P06d/P06e: a session whose durable ledger carried O1 **and** O2
could be re-activated with an authorization set covering only O1 (or none). The
ledger kept both obligations, but only the admitted ones received a predicate, so
O2 stayed mandatory for ever with no authorized executable route — completion
safety preserved, executable progress destroyed.

A restored session now **refuses** when any identity holding a durable create-once
authorization record is not covered by this activation's admitted set. Identity
enumeration uses the new `durableAuthorizedObligationIds()` helper, which
discovers record scopes in the sessions directory and resolves each identity
through the incumbent typed accessor `readProductExecutableObligationAuthorization`
— no re-derived naming scheme and no filtering on the kernel's assurance label.
The rule can only refuse; it adds no authority and no withdrawal mechanism, and
legitimate extension (the whole set plus O3) is untouched.

### Producer resolvability — repaired premise of F04

`resolveProductAuthorizedCheck` refused unless the committed item's assurance was
`executable_verification`, while the compiled kernel persists the same
host-authorized obligation as `host_verification`. The comparison therefore never
matched, so `checkFor()` answered `null` for EVERY host-authorized executable
obligation and the authorized predicate was structurally unreachable. The gate now
accepts the kernel's own label as well; obligation identity, host naming, the
task requirement and the durable record still decide, so nothing was widened.

## 2. C2 mandatory gate roster — every gate executed

The original DEV-02A G01–G18 and DEV-02A-C1 C01–C12 gates are NOT redefined;
their meaning is preserved. This roster is C2-specific.

| Gate | Disposition | Executed evidence |
| --- | --- | --- |
| C2-G01_ENTRY_BASELINE_REPRODUCED | PASS | committed C1 witness at ENTRY: 40 tests, 35 pass, 5 fail; failing identities P01a, P01b, P01c, P02f, P02g |
| C2-G02_F01_RED_TO_GREEN | PASS | P01a/P01b/P01c GREEN with unchanged assertions (3/3) |
| C2-G03_F02_RED_TO_GREEN | PASS | P02f/P02g GREEN with unchanged assertions (2/2) |
| C2-G04_EXPLICIT_EMPTY_INPUT_CONSERVATION | PASS | P02e (fresh explicit-empty plural) GREEN; P06L-d (explicit-empty restore) refused; both-supplied-with-empty refused |
| C2-G05_RESTORATION_CONTRACT_CONSERVATION | PASS | P06R asserts existence, assurance `host_verification`, original condition, durable oracle digest conservation, producer fact, activation outcome, non-settlement |
| C2-G06_RESTORATION_LIVENESS | PASS | P06L-a..f: O1 only, O2 only, neither, explicit empty, singular ingress, new O3 omitting O1 — all REFUSE |
| C2-G07_PARTIAL_DURABLE_FAILURE | PASS | P04a/P04b (B2) unchanged GREEN |
| C2-G08_ACTUAL_PARTIAL_COMMITMENT_FAILURE | PASS | P05B-a (position 0) and P05B-b (position 1): classified REFUSED_COMMITMENT, record present + item uncommitted, prefix/empty restores refused, complete set restores |
| C2-G09_CLASSIFIED_REFUSAL_CONSERVATION | PASS | predecessor helper rethrows unclassified exceptions; corpus re-executed 40/40 afterwards |
| C2-G10_ORACLE_IDENTITY_CONSERVATION | PASS | P03C2 digest == sha256(authorized oracle) and ≠ other oracle; P03C2-b substitution refused with digest conserved |
| C2-G11_LEGACY_SINGLE_INGRESS | PASS | P10S-a..d through the actual singular path; P10a–P10f conserved |
| C2-G12_FOCUSED_WITNESS_REGRESSION | PASS | 40/40 + 10/10 + 9/9, combined re-run 19/19; no test.fails/skip/todo |
| C2-G13_NO_NEW_PREDECESSOR_REGRESSIONS | PASS | DEV-02 roster executed at ENTRY source and at FINAL source: identical 25 fail / 8 pass and identical identities |
| C2-G14_CANONICAL_TYPECHECK | PASS | `bun x tsc --noEmit` in apps/vscode: exit 0, no diagnostics |
| C2-G15_PATCH_AND_EVIDENCE_HYGIENE | PASS | `git diff --check` over ENTRY..FINAL and DEV-02A base..FINAL both exit 0 after removing the two ACT-owned EOF blank lines |
| C2-G16_OPERATOR_AND_STASH_CONSERVATION | PASS | both protected stashes unchanged; no unrelated operator work staged |
| C2-G17_FINALIZATION_AND_BACKGROUND_SETTLEMENT | PASS | every background job settled (typecheck exit 0); no outstanding terminal result at attestation |

```text
C2_MANDATORY_GATES_TOTAL=17
C2_MANDATORY_GATES_PASS=17
C2_MANDATORY_GATES_FAIL=0
C2_MANDATORY_GATES_PARTIAL=0
C2_MANDATORY_GATES_NOT_EXECUTED=0
```

## 3. Case counts and family coverage

```text
BASELINE_PLURAL_CASES_TOTAL=40
BASELINE_PLURAL_CASES_PASS=35
BASELINE_PLURAL_CASES_FAIL=5

ORIGINAL_RED_CASES_GREEN=5/5   (F01 3/3, F02 2/2)
FINAL_FOCUSED_CASES_TOTAL=59
FINAL_FOCUSED_CASES_PASS=59
FINAL_FOCUSED_CASES_FAIL=0
```

Family coverage: F01 (P01a–c), F02 (P02a–g), duplicates (P03a–d, P03C2),
partial durable (P04a–b), partial commitment (P05a, P05B-a/b), restoration
(P06a–h, P06L-a–f, P06X, P06R), record scope (P07a–f), cross-ingress (P08a–b),
reachability (P09 historical, P09C characterization), legacy singular
(P10a–f, P10S-a–d), identity sets (P02M-a/b).

```text
SILENT_MANDATORY_OMISSIONS=0
AMBIGUOUS_AUTHORIZATIONS_ACCEPTED=0
UNAUTHORIZED_SET_CONTRACTIONS_ACCEPTED=0
UNRECOVERABLE_MANDATORY_ACTIVATIONS=0
WEAKENED_PARTIAL_STATE_COMPLETIONS=0
ARBITRARY_EXCEPTION_REFUSAL_FALSE_PASSES=0
ORACLE_SUBSTITUTION_ACCEPTED=0
PARTIAL_DURABLE_FAILURE_COVERAGE=EXECUTED(B2: P04a,P04b)
PARTIAL_COMMITMENT_FAILURE_COVERAGE=EXECUTED(B3: P05B-a,P05B-b)
ORACLE_SUBSTITUTION_COVERAGE=EXECUTED(P03C2,P03C2-b)
LEGACY_SINGLE_INGRESS_CONSERVED=true
```

## 4. Remaining limitations (recorded, not hidden)

1. **No producer authority object is provisioned.** Measured: the coordinator
   holds no `executableVerification` for a fully admitted and fully committed
   obligation set. F04's accepted outcome is therefore established through its
   REFUSAL branch, and the witnesses assert that distinction explicitly
   (`producerApplicable || producerAuthorityPresent === false`) instead of
   asserting a false `true`. This is a DEV-04 provisioning gap outside C2's
   bounded scope and is the reason the "complete contract stays executable" branch
   is not claimed.
2. **Predecessor roster attribution gap.** The previously reported 43-test
   predecessor baseline is not fully reproduced: the reproducible DEV-02 roster is
   33 tests (all 8 passes and 25 of the 35 failures match exactly), and the two
   DEV-02-C1 ancestry files add 3 more. The remaining historical files were not
   reconstructed, and no 43-test green comparison is claimed.
3. **25 + 3 historical failures remain unresolved** in the DEV-02 / DEV-02-C1
   lineage. They are NOT classified as stale and are NOT repaired here (deferred).
4. **Full build not executed.** `FULL_BUILD_RESULT=NOT_EXECUTED`; the previously
   reported TS1343/TS2307 test-compilation blocker did not reproduce through the
   canonical typecheck, and is recorded as not currently reproducible rather than
   as a pass.

## 5. Required final report

```text
ACT_ID=ACT-CLINEMM-DEV-02A-C2
PARENT_ACT=ACT-CLINEMM-DEV-02A-C1
ROOT_ACT=ACT-CLINEMM-DEV-02A
EPIC_ID=EPIC-CLINEMM-DETERMINISTIC-ENGINEERING-VERIFICATION-01
DISPOSITION=D1_MULTI_OBLIGATION_INGRESS_AUTHORITY_SOURCE_QUALIFIED

ENTRY_HEAD=5ad8d0a23e4b5f323567341f5b49640905feb9e1
ENTRY_TREE=97b3b2f00c200c95f41ce621084ed6ecf6920a20
FINAL_HEAD=RECORDED_BY_THE_DELIVERY_COMMIT_DO_NOT_SELF_REFERENCE
FINAL_TREE=RECORDED_BY_THE_DELIVERY_COMMIT_DO_NOT_SELF_REFERENCE
DELIVERY_COMMITS=1

F01_DISPOSITION=FIXED
F02_DISPOSITION=FIXED
F04_DISPOSITION=BOUNDED_RESTORATION_REFUSAL

F11_WITNESS_CORRECTION=FIXED(strengthened restoration observation)
F12_ACTUAL_COMMITMENT_FAULT=ESTABLISHED(P05B-a,P05B-b)
F13_CLASSIFIED_REFUSAL=FIXED(rethrows unclassified)
F14_ORACLE_IDENTITY=FIXED(digest identity + substitution discriminator)
F15_REACHABILITY_OBSERVATION=CHARACTERIZATION_PRESERVED
F16_GATE_IDENTITY_CONSERVED=true
F17_PATCH_HYGIENE=CLEAN(both ranges exit 0)

BASELINE_PLURAL_CASES_TOTAL=40
BASELINE_PLURAL_CASES_PASS=35
BASELINE_PLURAL_CASES_FAIL=5

ORIGINAL_RED_CASES_GREEN=5/5
FINAL_FOCUSED_CASES_TOTAL=59
FINAL_FOCUSED_CASES_PASS=59
FINAL_FOCUSED_CASES_FAIL=0

SILENT_MANDATORY_OMISSIONS=0
AMBIGUOUS_AUTHORIZATIONS_ACCEPTED=0
UNAUTHORIZED_SET_CONTRACTIONS_ACCEPTED=0
UNRECOVERABLE_MANDATORY_ACTIVATIONS=0
WEAKENED_PARTIAL_STATE_COMPLETIONS=0

PARTIAL_DURABLE_FAILURE_COVERAGE=EXECUTED
PARTIAL_COMMITMENT_FAILURE_COVERAGE=EXECUTED
ORACLE_SUBSTITUTION_COVERAGE=EXECUTED

PREDECESSOR_BASELINE_FAILURES=25(of the reproducible 33-test DEV-02 roster)
PREDECESSOR_FINAL_FAILURES=25(identical identities)
NEW_PREDECESSOR_REGRESSIONS=0
UNRESOLVED_PREDECESSOR_FAILURES=25+3

LEGACY_SINGLE_INGRESS_CONSERVED=true
PRODUCT_CALLER_REACHABILITY=NO_PRODUCT_CALLER_BEYOND_THE_IDENTITY_BOUNDARY
CANONICAL_TYPECHECK=PASS(exit 0)
FULL_BUILD_RESULT=NOT_EXECUTED

C2_MANDATORY_GATES_TOTAL=17
C2_MANDATORY_GATES_PASS=17
C2_MANDATORY_GATES_FAIL=0
C2_MANDATORY_GATES_PARTIAL=0
C2_MANDATORY_GATES_NOT_EXECUTED=0

PRODUCTION_FILES_CHANGED=2
TEST_FILES_CHANGED=3
ACT_EVIDENCE_BINDING=.factory/evidence/ACT-CLINEMM-DEV-02A-C2/gates.json
PATCH_HYGIENE=CLEAN

PROTECTED_STASHES_CONSERVED=true
OPERATOR_WORK_CONSERVED=true
WORKTREE_STATUS=clean after the delivery commit

BACKGROUND_RESULTS_OUTSTANDING=0
LEDGER_OBLIGATIONS_OUTSTANDING=0

FOCUSED_INGRESS_QUALIFICATION=PASS
FULL_DEV_02A_PRODUCTION_JOURNEY=NOT_YET_QUALIFIED

AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED
LIVE_INSTALLED_RUNTIME_QUALIFICATION=PENDING_OPERATOR
ROUND_C_ECONOMIC_IMPROVEMENT=NOT_MEASURED

VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false
```

## 6. Causal narrative

The five RED cases reproduced before any edit (40/35/5, exactly as recorded) were
sufficient grounds to act, and acting on them exposed the shape of the defect: the
boundary treated the trusted mandatory set as a FILTER over what it could admit,
so a rejected spec simply vanished from the contract, and it treated two
authorization inputs as alternatives, so one of them silently disappeared.

Conserving the set and refusing the ambiguity fixed what the corpus could see. It
did not fix what the corpus could NOT see: restoration. P06c/P06d/P06e "passed"
only because the assertion `state !== "verified"` is also true of an obligation
that has been stripped of every way to become verified. Reading the durable
authorization records — the only artefact that exists exactly because the host
demanded an obligation — made the omission decidable, and the boundary now refuses
an activation that cannot cover what it owes.

Strengthening the witnesses then found two further facts the predecessor could not
state: the kernel persists `host_verification` where the resolver required
`executable_verification` (so the authorized predicate was unreachable for every
obligation), and no producer authority object is provisioned at all for a fully
admitted set. The first was repaired. The second is a DEV-04 provisioning gap
outside this ACT's scope, and it is why F04 is qualified through its refusal
branch rather than through a claim of legitimate executability — stated plainly
instead of being dressed up as a pass.

Broad predecessor-suite rehabilitation, the full A01–A15 corpus, the full
two-verified-plus-one-attested journey, general predicate expansion and product
integration remain deferred. Focused ingress qualification is what this ACT
delivers, and it does not represent it as full DEV-02A qualification.
