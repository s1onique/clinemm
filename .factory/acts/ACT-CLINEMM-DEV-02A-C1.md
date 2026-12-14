# ACT-CLINEMM-DEV-02A-C1 — Multi-Obligation Verification Authority Conservation and Acceptance Closure

| Field | Value |
| --- | --- |
| ACT_ID | `ACT-CLINEMM-DEV-02A-C1` |
| PARENT_ACT | `ACT-CLINEMM-DEV-02A` |
| EPIC_ID | `EPIC-CLINEMM-DETERMINISTIC-ENGINEERING-VERIFICATION-01` |
| TRACK / PRIORITY | DEV / P1 |
| MODE | `BOUNDED_CORRECTIVE_IMPLEMENTATION_AND_QUALIFICATION` |
| **DISPOSITION** | **D2 — `MULTI_OBLIGATION_VERIFICATION_CORRECTION_PARTIAL`** |
| LIVE_QUALIFICATION | `PENDING_OPERATOR` (operator-only; no VSIX packaged, no extension installed, no GUI launched) |

## 1. Repository identity

```text
ENTRY_BRANCH            main
ENTRY_HEAD              dc97e5a1c0ea0442974888c06a2a0be28d67f1c7
ENTRY_TREE              f373aef6cc12a994ef6a29579e89868822eac815
ENTRY_WORKTREE_STATUS   clean
ENTRY_PROTECTED_STASHES stash@{0} "On main: daf01-wip"
                        stash@{1} "WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02"
                        both CONSERVED (never applied, popped, amended or deleted)

DELIVERY_COMMITS        68c040d1df231960b2a89312af1febf77d31695d
FINAL_HEAD              68c040d1df231960b2a89312af1febf77d31695d
FINAL_TREE              e0829fd147e8aab5e9b956d042ecb0fc8c589eed
FINAL_WORKTREE_STATUS   clean (git status --short empty)
```

The sandboxed shell has no `bun`/`node` on `PATH`; `/opt/homebrew/bin` must be
prepended (bun 1.3.14, node v26.0.0). This is an environment fact, not a defect.

## 2. Predecessor reconciliation (F09/F10 correction)

`dc97e5a1c` — "ACT-CLINEMM-DEV-02A: establish the individual-obligation production
authority path and report the multi-obligation ingress gap" — changes EXACTLY two
files:

| Status | File |
| --- | --- |
| A | `.factory/acts/ACT-CLINEMM-DEV-02A.md` (197 lines) |
| M | `apps/vscode/src/sdk/task-work-ledger/session-host.ts` (+173 / −5) |

`PREDECESSOR_ANCESTRY=AVAILABLE` (parent `b3d139aa5`). No historical continuity was
fabricated and no ancestry gate needed the fallback the original ACT permits.

The diff adds: `executableObligationRecordScope(sessionId, itemId)` =
`` `${sessionId}.o` + sha256(itemId).slice(0,16) ``; the additive optional plural
input `executableObligations`; a per-spec admission map that **filters out** `null`
admissions; a per-admission restoration loop; and a per-admission
durable-record-then-commit loop that throws on failure.

### 2.1 Corrected predecessor gate accounting (preserved, not rewritten)

```text
PREDECESSOR_MANDATORY_GATES_TOTAL=18
PREDECESSOR_MANDATORY_GATES_PASS=3
PREDECESSOR_MANDATORY_GATES_PARTIAL=2
PREDECESSOR_MANDATORY_GATES_NOT_EXECUTED=13
PREDECESSOR_MANDATORY_GATES_FAIL=0
```

The predecessor's historical `D2` disposition stands. What this continuation adds:

- The predecessor's **one genuine installed-runtime observation** (a repository-hygiene
  verification) is real but is **not** the acceptance fixture. It established one
  executable settlement; it did not establish the three-obligation workload, the
  per-obligation conservation contract, or any adversarial coverage.
- The predecessor's **plural-ingress change was not qualification evidence**. It
  compiled; it was never exercised by a witness at the time. This continuation
  exercised it and found it defective (§4).
- The predecessor's incidental dirty-subject refusal was **not** an executed
  stale-receipt consumption witness, and is not counted as one here.

`PATCH_HYGIENE`: the predecessor's trailing blank-line defect is not carried by this
continuation; the delivered tree is clean and the delivered file ends at a single
newline with no trailing blank lines (verified by `git status` cleanliness and the
repository-hygiene gate over the committed subject).

## 3. Executable test authority (W1)

```text
TEST_ENTRY_COMMAND     bun run pretest          (in apps/vscode)
TEST_ENTRY_EXIT_CODE   1
FAILING_STAGE          compile-tests  ->  node ./scripts/build-tests.js
EXACT_DIAGNOSTIC_CLASSES
                       TS1343  "The 'import.meta' meta-property is only allowed when the
                               '--module' option is 'es2020', ... or 'nodenext'."
                       TS2307  "Cannot find module '@cline/core/internal/<command-risk-internal |
                               parser-helper-runtime | reformulation-classifier | latency-trace>'
                               ... could not be resolved under your current 'moduleResolution' setting."
AFFECTED_PROJECTS      @cline/vscode (apps/vscode)
BASELINE_REPRODUCTION  YES — independently reproduced, not inherited from the predecessor report
```

Files named by the failure: `background-notify-authority-elm.ts`,
`completion-continuation-control-elm.ts`, `roundc-latency-trace-runtime.ts`,
`sdk-interaction-coordinator.ts`, `sdk-tool-policies.ts`, `SdkController.ts`,
`task-header-elm-shadow.ts`, `task-work-ledger/executable-qualification-predicate.ts`,
`task-work-ledger/kernel-path.ts`.

The failure is **pre-existing and unrelated to DEV-02A**: no failing file is
`session-host.ts`, and the earlier `check-types` stage (`protos`, `bunx tsc --noEmit`,
`tsconfig.vscode-compat`, `webview-ui` tsc) completed before `compile-tests` failed.
Per the ACT, no module-resolution reconfiguration was attempted.

```text
QUALIFIED_TEST_EXECUTION_PATH
  cd apps/vscode && bun node_modules/vitest/vitest.mjs run --config vitest.config.ts <file>
FULL_BUILD_RESULT   FAIL (pretest exit 1 at compile-tests)
```

Equivalence of the alternative path was established by executing an **existing
predecessor witness unchanged** and observing a genuine terminal assertion
(`deterministic-execution-verification02c1.dev02c1.w4-repair.test.ts`, exit 1). The path
drives the real production seam (real DEV-compiled Elm kernel, real
`CommandJobManager`, real git fixtures). It is **not** a claim of full-build
qualification.

### 3.1 Entry-state counter-evidence (carried, not absorbed)

Under that qualified path the incumbent DEV-02 family is **not green at ENTRY_HEAD**:

```text
dev02 (w1-red, w2-binding, w3-connect, w4-matrix, w5-conservation)
dev02c1 (w1-red, w4-repair), dev02c1a1 (w1-lifecycle)
Executed: 8 files / 43 tests  ->  35 failed, 8 passed, 1 file passed
```

Diagnosis from the evidence: these predecessors are **stale** relative to later
incumbent vocabulary, not broken production. One witness expects
`attestation_not_admissible` where current production correctly answers
`host_verification_required:behaviour` (the stronger, correct refusal); another expects
verdict `unverified` where the producer answers `unavailable`
(`classifyObservedExecution` maps every state outside `{exited, running}` to
`unavailable`). Repairing stale predecessor assertions is outside this ACT's authorized
scope and is **not** absorbed here; it is reported as the true shape of F09.

## 4. Adversarial plural-ingress qualification (W2)

Witness artifact (delivered, committed in `68c040d1df23…`):

`apps/vscode/src/sdk/__tests__/task-work-ledger.deterministic-execution-verification02a.dev02a-c1.plural-ingress.test.ts`

It drives the **real** `attachTaskWorkLedgerForStartedSession` boundary with the real
incumbent admission, real create-once durable authorization records on a real sessions
directory, real `CommandJobManager`, real compiled Elm kernel and real git fixtures.

```text
PLURAL_INGRESS_FAMILIES_EXECUTED = 10/10
PLURAL_INGRESS_CASES_EXECUTED    = 40
PLURAL_INGRESS_CASES_PASS        = 35   (ENTRY_CONSERVED)
PLURAL_INGRESS_CASES_RED         = 5    (ENTRY_DEFECT_REPRODUCED)

FAMILY CASE COVERAGE (pass / red)
  P01 mandatory set conservation        3 (0 / 3)
  P02 singular/plural ambiguity         7 (5 / 2)
  P03 duplicate identity                4 (4 / 0)
  P04 partial durable authorization     2 (2 / 0)
  P05 partial commitment                1 (1 / 0)
  P06 restoration set contraction       8 (8 / 0)
  P07 durable record scope/lifecycle    6 (6 / 0)
  P08 existing item contract equiv.     2 (2 / 0)
  P09 production caller reachability    1 (1 / 0)
  P10 legacy single-obligation path     6 (6 / 0)
```

### 4.1 Reproduced defects (RED)

**F01 `SILENT_MANDATORY_AUTHORIZATION_OMISSION` — ENTRY_DEFECT_REPRODUCED**

| Case | Observation |
| --- | --- |
| P01a | trusted set `[admissible O1, INADMISSIBLE O2]` → activation **SUCCEEDS**, committed authorized set silently reduced to `[O1]` |
| P01b | same set reversed → identical silent loss, so it is order-independent |
| P01c | **all-invalid** set (host demanded two mandatory executable obligations) → activation **SUCCEEDS** with an **EMPTY** authorized set |

Causal source boundary: `session-host.ts` — the plural admission ends with
`.filter((admission) => admission !== null)`, and the plural branch is selected by
`pluralExecutableObligationSpecs !== undefined` regardless of whether *any* spec was
admitted. A rejected spec therefore disappears instead of refusing activation. Authority
owner for the repair: that same admission boundary — the incumbent
`admitProductExecutableObligation` verdict must be conserved as a refusal, not filtered.

**F02 `AMBIGUOUS_SINGULAR_PLURAL_AUTHORIZATION` — ENTRY_DEFECT_REPRODUCED**

| Case | Observation |
| --- | --- |
| P02f | singular `O1` **plus** plural `[O2]` → activation succeeds with `[O2]`; `O1` dropped in silence |
| P02g | singular `O1` **plus** plural `[O1, weakened condition]` → the committed `verificationCondition` is the **weakened** plural one |

Causal source boundary: `executableVerificationAdmission` is forced to `null` by
`pluralExecutableObligationSpecs !== undefined ||`, discarding the singular input with no
classification; explicit `[]` is additionally mapped onto `undefined`, collapsing
"explicitly empty" and "absent".

### 4.2 Conserved incumbent behaviour (GREEN)

| Finding | Disposition | Evidence |
| --- | --- | --- |
| F03 partial durable + commitment | `ENTRY_CONSERVED` | P04a/b refuse at both obligation positions; P05a refuses, leaves **no** O2 record, and bounded recovery then admits the complete set; unusable record bytes are preserved, never overwritten |
| F04 restoration set contraction | `ENTRY_CONSERVED` (fail-safe) **with qualifier** | P06a–e: no input variant silently withdraws a committed mandatory obligation; P06f/g: modified condition and modified oracle refused; P06h: an additional obligation follows the incumbent authority rule |
| F05 duplicate identity | `ENTRY_CONSERVED` | P03a identical duplicates converge to one obligation and one record; P03b/c/d differing condition / oracle / contract each refused by the create-once record |
| F07 durable namespace/lifecycle | `ENTRY_CONSERVED` | P07a one record per obligation; P07b legacy singular name conserved **exactly**; P07c per-session disjoint; P07d/e missing and corrupt records refused; P07f a second identity acquires its **own** record |
| F08 existing-item contract equivalence | `ENTRY_CONSERVED` | P08a cross-ingress restore with a different contract refused; P08b an equivalent restore admitted |
| F06 production caller reachability | `ESTABLISHED` | P09: the only non-test source file mentioning `executableObligations` is `session-host.ts` itself |

**F04 qualifier (not converted into a pass claim).** P06c/d/e show the session still
*activates* with a subset while the dropped obligation keeps no predicate and is therefore
unverifiable. That conserves mandatory-ness (the task cannot complete) but makes recovery
for the dropped obligation unbounded, brushing against invariant 8. Reported as a quality
limitation on an otherwise fail-safe behaviour.

```text
PLURAL_ATTACH_API                      EXPORTED_OPTIONAL_INPUT
PRODUCT_CALLER_REACHABILITY            NONE
PRODUCTION_ACTIVATION_REACHABILITY     NONE
MODEL_FACING_VERIFICATION_REACHABILITY NONE
```

No production caller supplies `executableObligations`; the P-family witnesses are the only
callers. A test-only caller is **not** production adoption, so the limitation is retained
rather than papered over with a new model-facing authorization mechanism (forbidden).

### 4.3 Measured protocol fact (corrects a predecessor assumption)

The kernel commits a host-authorized executable obligation with
`assuranceRequirement: "host_verification"`, **not** the harness constant
`"executable_verification"`. The witness therefore observes authorized identities by item
identity. No production field was added for test assertions.

## 5. Executable qualification actually established

One obligation was settled through the **incumbent producer** on the committed subject —
the DEV-02A O1-type workload:

```text
OBLIGATION            repository-hygiene
CONDITION             the host-authorized repository-hygiene check exits zero on the committed working copy
COMMAND               bun factory/scripts/check-repository-hygiene.ts
SUBJECT               HEAD 68c040d1df231960b2a89312af1febf77d31695d
RESULT                "repository-root hygiene gate PASS: 17527 tracked paths, 0 ephemeral root fixtures"
EXIT                  0
SETTLEMENT AUTHORITY  incumbent host verification (request_verification)
VERDICT               verified
RECEIPT               executable-evidence:cmd_mxnarppkebb4invb
SYNTHETIC RECEIPTS    0
MANUAL SETTLEMENTS    0
```

This is a genuine production receipt produced and consumed by the incumbent runtime. It is
**not** the three-obligation acceptance fixture: it establishes one executable proposition,
not the conserved multi-obligation workload.

## 6. Mandatory gate roster (30)

| Gate | Disposition |
| --- | --- |
| G01 repository reconciliation | `PASS` |
| G02 predecessor effective source + exact changed files verified | `PASS` |
| G03 executable test authority established (reproduced + qualified path) | `PASS` |
| G04 full build | `PARTIAL` — check-types stage passed; `compile-tests` FAIL (pre-existing TS1343/TS2307) |
| G05 canonical typecheck | `PASS` (within `check-types`) |
| G06 positive three-obligation fixture | `NOT_EXECUTED` |
| G07 O2 substantive predicate (true/false/error) | `NOT_EXECUTED` |
| G08 O3 semantic interpretation | `NOT_EXECUTED` |
| G09 original A01–A15 adversarial corpus | `NOT_EXECUTED` |
| G10 four positive conservation controls | `NOT_EXECUTED` (task-level executable qualification reached once — §5) |
| G11 legacy single-obligation conservation | `PASS` (P10: 6/6) |
| G12 repository hygiene on the committed subject | `PASS` (verified, §5) |
| G13 patch hygiene | `PASS` (worktree clean, bounded additive delivery commit) |
| G14 ACT evidence binding | `PASS` (this record bound to `68c040d1df23…`) |
| G15 no synthetic positive receipts | `PASS` |
| G16 no manual ledger settlements | `PASS` |
| G17 restoration conservation | `PASS` (P06/P07/P08: 16/16) |
| G18 durable / partial-state conservation | `PASS` (P04/P05: 3/3) |
| C01 mandatory set conservation | `FAIL` (P01a/b/c — F01 reproduced) |
| C02 input ambiguity conservation | `FAIL` (P02f/P02g — F02 reproduced) |
| C03 duplicate identity conservation | `PASS` (P03: 4/4) |
| C04 partial durable failure conservation | `PASS` (P04: 2/2) |
| C05 partial commitment failure conservation | `PASS` (P05: 1/1) |
| C06 restoration set conservation | `PASS` (P06: 8/8, F04 qualifier recorded) |
| C07 durable namespace lifecycle | `PASS` (P07: 6/6) |
| C08 existing item contract equivalence | `PASS` (P08: 2/2) |
| C09 production caller reachability | `PASS` (P09: NONE, established) |
| C10 legacy single-obligation conservation | `PASS` |
| C11 patch and evidence hygiene | `PASS` |
| C12 finalization order conservation | `PASS` |

```text
MANDATORY_GATES_TOTAL=30
MANDATORY_GATES_PASS=22
MANDATORY_GATES_FAIL=2
MANDATORY_GATES_PARTIAL=1
MANDATORY_GATES_NOT_EXECUTED=5
```

## 7. Acceptance result (actual, not aspirational)

```text
REQUESTED_EXECUTABLE_OBLIGATIONS       = 2  (authorized by the delivered witnesses; see note)
FIXTURE_OBLIGATIONS                    = NOT_ESTABLISHED
FIXTURE_VERIFIED                       = NOT_ESTABLISHED
FIXTURE_ATTESTED                       = NOT_ESTABLISHED
FIXTURE_OUTSTANDING                    = NOT_ESTABLISHED

SILENT_MANDATORY_OMISSIONS             = 3  (P01a, P01b, P01c — reproduced, unfixed)
AMBIGUOUS_AUTHORIZATIONS_ACCEPTED      = 2  (P02f, P02g — reproduced, unfixed)
CONFLICTING_DUPLICATE_AUTHORIZATIONS   = 0  (refused by the create-once record)
UNAUTHORIZED_SET_CONTRACTIONS          = 0  (no silent withdrawal; F04 qualifier recorded)
WEAKENED_PARTIAL_STATE_COMPLETIONS     = 0

FALSE_VERIFICATIONS_ACCEPTED           = 0
STALE_VERIFICATIONS_ACCEPTED           = 0
UNAUTHORIZED_DOWNGRADES_ACCEPTED       = 0
SYNTHETIC_POSITIVE_RECEIPTS            = 0
MANUAL_LEDGER_SETTLEMENTS              = 0

PLURAL_PRODUCTION_SEAM_JOURNEY         = PARTIAL (ingress executed end-to-end; contract not conserved)
LEGACY_SINGLE_OBLIGATION_CONSERVED     = true
INCUMBENT_AUTHORITY_CONSERVED          = true

ORIGINAL_ADVERSARIAL_FAMILIES_PASS     = 0/15   (corpus not executed)
PLURAL_INGRESS_FAMILIES_PASS           = 7/10   (P01 and P02 fail; the other eight pass)
MANDATORY_GATES_PASS                   = 22/30
```

Note: `REQUESTED_EXECUTABLE_OBLIGATIONS=2` is recorded because the delivered witnesses
authorize exactly two obligations and drive both through the ingress; their **committed and
settled** counterpart is not established, so this is not a D1 claim.

## 8. Remaining limitations (each one blocks D1)

1. **F01 is unfixed.** A host-authorized mandatory obligation that fails incumbent admission is
   silently filtered out of the assurance contract, and an all-invalid set activates with zero
   obligations. The repair is bounded and well-localized at the admission boundary in
   `session-host.ts` (conserve the rejection as a refusal instead of filtering), but it was
   **not** applied: the ACT forbids committing further unqualified production changes, and the
   fixture and corpus that would qualify the repair do not exist yet.
2. **F02 is unfixed.** Supplying both the singular and the plural input silently prefers the
   plural input; explicit `[]` is indistinguishable from absent. Same disposition, same reason.
3. **The three-obligation acceptance fixture does not exist** (`FIXTURE_*=NOT_ESTABLISHED`).
   Only one executable proposition was settled (§5).
4. **No substantive O2 predicate was selected** (git ancestry / tracked-file inventory /
   structured configuration were never opened).
5. **The A01–A15 corpus was not executed** (`0/15`). The predecessor's incidental dirty-subject
   refusal was **not** substituted for A08/A09.
6. **No production caller supplies the plural input.** A model-facing executable authorization
   mechanism is forbidden, and wiring an existing trusted product authorization source is
   unscheduled work; the limitation is retained.
7. **The full build does not pass**, for pre-existing unrelated reasons (TS1343 / TS2307 in
   `compile-tests`).
8. **The predecessor DEV-02/DEV-02-C1 witness suites are stale** (35/43 failing at ENTRY_HEAD)
   and were neither repaired nor used as a green gate.

## 9. Counterevidence and disclosures

- Fixture defects found and corrected **in the fixture only** while measuring: an observer
  filtered on a field that does not exist (`assurance`); a record-name probe collided with a
  live binding; and three expectations encoded wrong semantics (sort order, a refusal expressed
  as `null` rather than a throw, and one case that treated a legitimate host-hierarchy
  admission as a defect). Disclosed because a fixture quietly bent until it passes is not
  evidence.
- No production source was modified by this continuation. The delivered commit is additive and
  test/evidence only.
- The predecessor's historical D2 disposition and its ACT record are preserved unmodified;
  this record is a fix-forward companion, not a rewrite.

## 10. Terminal disposition

```text
DISPOSITION = D2 — MULTI_OBLIGATION_VERIFICATION_CORRECTION_PARTIAL
```

Meaningful corrective work was delivered — a real adversarial corpus that *decided* the
question, two source-visible defects converted into reproduced RED witnesses with an identified
causal boundary and authority owner, eight families established as conserved, and one genuine
production executable settlement — but two mandatory qualification conditions (F01, F02) remain
unestablished at the source, and the acceptance fixture and A01–A15 corpus remain unexecuted.

```text
NEXT_RECOMMENDED_ACT = ACT-CLINEMM-DEV-02A-C2
  (1) repair F01 and F02 at the admission boundary of session-host.ts and turn the five
      existing RED cases GREEN by re-running this corpus unchanged;
  (2) build the three-obligation acceptance fixture through the same plural ingress;
  (3) execute A01-A15 and close the remaining gates.

VSIX_PACKAGED=false   EXTENSION_INSTALLED=false   GUI_LAUNCHED=false
AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED
LIVE_INSTALLED_RUNTIME_QUALIFICATION=PENDING_OPERATOR
ROUND_C_ECONOMIC_IMPROVEMENT=NOT_MEASURED
```

