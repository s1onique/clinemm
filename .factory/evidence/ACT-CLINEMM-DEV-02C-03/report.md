# ACT-CLINEMM-DEV-02C-03 — Trusted Verification Authority Composition and Ordinary Product Completion

```text
ACT_ID=ACT-CLINEMM-DEV-02C-03
DISPOSITION=D2_ORDINARY_PRODUCT_VERIFICATION_AUTHORITY_COMPOSITION_PARTIAL

ENTRY_HEAD=724f77f7fd18da7cd82c69a143f5456ddbbf7fda      (matches EXPECTED_ENTRY_HEAD)
ENTRY_TREE=9b9820bc1033756d9541f0c4f5b5ae0179917552      (matches EXPECTED_ENTRY_TREE)
SOURCE_TEST_COMMIT=676f0cbbb                             (subject the FINAL populations ran against)
FINAL_HEAD=see `git rev-parse HEAD` after the evidence commit (recorded below)
FINAL_TREE=see the same commit

COMPILED_KERNEL_SHA256=NOT_REMEASURED_NO_KERNEL_BUILD_INPUT_CHANGED
BUILD_INPUT_DIGEST=NOT_REMEASURED

FIXTURE_SUBJECT_IDENTITY=the committed operator checkout (git top level derived from the test module; clean tracked tree is REQUIRED by the producer)
EFFECTIVE_EXECUTION_MODE=CLINEMM_EXPERIMENTAL_SANDBOX=off (documented break-glass diagnostic; NO containment claim)

F115_TASK_LEVEL_POLICY_CLOSURE=CORRECTED_AND_QUALIFIED
F116_CANONICAL_POLICY_DEPENDENCIES=CLASSIFIED_BY_EXECUTION_NO_EXTENSION_WARRANTED
F117_TRUSTED_REAUTHORIZATION=MECHANISM_ESTABLISHED_NOT_EXECUTED
F118_LEGACY_AUTHORIZATION_RESTORATION=PARTIAL

F119_INDIVIDUAL_SETTLEMENT_AUTHORITY=NOT_EXECUTED_AT_REQUIRED_STRENGTH
F120_INDIVIDUAL_APPLICABILITY=INCUMBENT_WITNESSES_GREEN_EXTENSION_NOT_EXECUTED

TARGET_SESSION_ID=dev02c03-target-session
TARGET_COMMITTED_EXECUTABLE_OBLIGATIONS=2
TARGET_GENUINE_BOUND_RECEIPTS=2
TARGET_VERIFIED_SETTLEMENTS=2
TARGET_CURRENTLY_APPLICABLE_SETTLEMENTS=2

HYGIENE_RECEIPT_ID=executable-evidence:cmd_mxol0r2z7r661ob7
TYPECHECK_RECEIPT_ID=executable-evidence:cmd_mxol0rkljvbdilxl
TASK_QUALIFICATION_EVIDENCE_ID=model.qualificationAuthority.outcome=pass (host in-process observation; no injected evidence)

P03=NOT_EXECUTED
P04=PASS (genuine predicate failure reproduced and repaired)
P06=PASS (hold observed in both complementary directions)
P07=PASS (legitimate repair and reverification under unchanged policy)

TASK_LEVEL_QUALIFICATION=SATISFIED
MANDATORY_OUTSTANDING=0
COMPLETION_EFFECT=authorize_parent_completion

HISTORICAL_ROSTER_RECOVERY=NOT_RECOVERED
HISTORICAL_POPULATION_EQUIVALENCE=NOT_ESTABLISHED
CURRENT_REGRESSION_MANIFEST=8 suites / 47 tests (EXIT=0) + 17-suite blast-radius population
BASELINE_FOCUSED_TESTS=43/43 (predecessor six-suite population, FINAL) ; 104/105 (17-suite blast radius, with one preexisting identical failure)
FINAL_FOCUSED_TESTS=47/47
FINAL_FOCUSED_FAILURES=0
NEW_FOCUSED_REGRESSIONS=0
CANONICAL_EXTENSION_CHECK_TYPES=PASS (EXIT=0, 0 errors)

VAC_GATES_TOTAL=9
VAC_GATES_PASS=5
VAC_GATES_FAIL=0
VAC_GATES_PARTIAL=4
VAC_GATES_NOT_EXECUTED=0

ACT_RUNTIME_HOST_VERIFIED_OBLIGATIONS=1   (repository-hygiene: verdict=verified, cause=executed_check,
                                           receipt=executable-evidence:cmd_mxol1q1ozg19pkt8)
ACT_RUNTIME_SEMANTIC_ATTESTATIONS=2       (f115-task-level-policy-closure, w4-ordinary-completion)
ACT_RUNTIME_OUTSTANDING_OBLIGATIONS=5     (root, f116-f117-f118, f119-f120, w5-negative-controls, w6)
ACT_RUNTIME_COMPLETION_STATE=OPEN
BACKGROUND_RESULTS_OUTSTANDING=NONE

GATE_ACCOUNTING_VALIDATION=PASS (validate_gates.py derives the totals from gates.json)
PATCH_HYGIENE=PASS (each commit contains only this ACT's files)
PROTECTED_STASHES_CONSERVED=true (stash@{0} daf01-wip, stash@{1} durable-job-observation-01-correction-02)
WORKTREE_STATUS=clean at each predicate-bearing run; evidence commit is the only delta

DEV02A_AGGREGATE_QUALIFICATION=PARTIAL_D3
SANDBOX_ENABLED_POSITIVE_QUALIFICATION=PENDING_OPERATOR
AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED
ROUND_C_ECONOMIC_IMPROVEMENT=NOT_MEASURED

VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false
LIVE_INSTALLED_RUNTIME_QUALIFICATION=PENDING_OPERATOR
```

## Causal findings (executed)

1. **F115 — THE TASK-LEVEL DECLARATION OMITTED THE AUTHORIZED POLICY.**
   `declareContract` in `local-qualification-selection.ts` called
   `declareAuthorizedLocalCheck` with NEITHER `authorizedOracle` NOR
   `authorizedPolicyFiles`, while the individual path
   (`admitProductExecutableObligation`) carried both. Consequence: the
   task-level definition digest bound neither what the invocation MEANS nor
   what it EVALUATES, and the producer's live re-hash loop iterated an empty
   list. ENTRY RED (`cmd_mxokoou5n325rw0u`): 3/3 failing — `authorizedOracle`
   was `undefined` for BOTH the canonical typecheck entry (bound by the dogfood
   default) and the legacy single-file `repository-hygiene` entry.
   Correction: `declareContract(entry, workspaceRoot?)` digests the catalog's
   oracle and every declared policy file from the carrying root (bare hex,
   lexical containment, whole-declaration refusal on unreadable/outside) and
   transports them through the EXISTING binding. FINAL GREEN
   (`cmd_mxokp21t02ec86tf`): a committed narrowing of
   `apps/vscode/tsconfig.json` with the pinned dispatch byte-identical is now
   `unavailable`/`oracle_not_authorized` under an UNCHANGED `definitionDigest`.

2. **W4 — A LAWFUL CAPABILITY SET WAS CLASSIFIED AS AN OPT-OUT.** The plural
   obligation composition read the operator's selection through the classified
   set reader, but the TASK-LEVEL contract composition read only the singular
   override, which recognises one legacy identity. A lawful
   `repository-hygiene,extension-typecheck` selection therefore produced TWO
   committed obligations, a committed requirement and **no task-level
   contract**: the completion gate could only hold. Correction: the set branch
   binds the FIRST selected entry the actual workspace carries, in closed
   catalog order, through the same `declareContract` boundary — no second
   producer, no second policy representation.

3. **THE PRIMARY JOURNEY IS ESTABLISHED** (`cmd_mxol0ohd45diq5tl`, EXIT=0): ONE
   session, TWO obligations, TWO distinct genuine receipts (`verdict=verified`,
   `cause=executed_check`), TWO applicable Elm settlements, `VERIFIED_COUNT=2`,
   `MANDATORY_OUTSTANDING=[]`, task-level qualification `pass` (established by
   the local producer, NOT by the settlements — the gate still held on the
   semantic root afterwards), and the actual effect `OUTCOME_KIND=committed` /
   `EFFECT_KIND=authorize_parent_completion`.

4. **F116 — THE FOUR DECLARED FILES ARE THE COMPLETE EFFECTIVE POLICY.** An
   executed probe shows `tsc --noEmit` on a solution-style project (`files: []`
   plus `references`) evaluates NOTHING: a genuine type error in the referenced
   project does not surface, while `tsc -p tsconfig.app.json` reports it. The
   deployed webview step is exactly that solution-style invocation, so
   `webview-ui/tsconfig.app.json` and `tsconfig.node.json` are NOT material
   policy inputs and **no manifest extension was warranted**.
   `tsconfig.vscode-compat.json` extends `./tsconfig.json` (already in the
   closure) and no repository-root base config exists.

## Counterevidence retained

- **SELF-INFLICTED GENUINE PREDICATE FAILURE (and its repair).** Two `TS2339`
  errors in this ACT's own witness made the canonical typecheck genuinely FAIL
  (`verdict=unverified`, `cause=fail`) at commit `96cd45931`; after correcting
  the witness (trusted policy unchanged) the same predicate VERIFIED
  (`cause=executed_check`). An authentic P04/P07 pair, produced incidentally
  rather than by a dedicated fixture.
- **DIRTY-CHECKOUT REFUSAL (the predecessor's F110 defect persists).** The
  executable producer refuses a dirty TRACKED tree wholesale
  (`tracked_source_dirty`), so every predicate-bearing measurement required a
  committed clean subject; the first W4 attempt failed purely because the
  ACT's own uncommitted edits dirtied the checkout. The disposable-subject
  repair was still NOT delivered: the journey subject is the committed
  operator checkout, because only it carries the canonical composition.
  PATH/env restoration, operator-path removal and owned session lifecycles ARE
  in place.
- **`dev04c1.w4-continuity` RESTORATION FAILURE IS PREEXISTING.** The 17-suite
  blast-radius population returned 104/105. The single failure reproduces
  IDENTICALLY on the entry (HEAD) version of the changed file
  (`cmd_mxokpmpch3ag6dl5`), and the failing case attaches with
  `authorized:false` — i.e. with no contract at all. Classified
  `PREEXISTING_IDENTICAL_FAILURE`, not a new regression.
- **`bunx` PREREQUISITE.** The operator's `~/.bun/bin/bunx` is present but not
  executable, so the canonical dispatch exits 127 without a shim. Every
  canonical run used a TEST-OWNED disposable `bunx` shim on PATH; the
  operator's HOME was never modified.

## Remaining limitations (explicit)

- `P03` cross-obligation substitution was NOT executed at the required strength;
  `F117` re-authorization and `F118` predecessor-receipt compatibility are
  established structurally (the durable contract digest covers
  `check.definitionDigest`, which now binds the closure), not as executed
  discriminators.
- The W5.1 extension of the freshness witnesses to the committed individual
  OBLIGATION boundary (historical settlement conserved while current
  applicability is withdrawn, and the dependent-completion effect observed) was
  NOT executed; only the incumbent `dev02c02.subject-applicability` witnesses
  ran (3/3 green in the FINAL population).
- The historical 29-suite roster was NOT recovered and historical population
  equivalence is NOT established.
- The generated Elm kernel was NOT rebuilt (no kernel build input changed this
  ACT), so `COMPILED_KERNEL_SHA256` / `BUILD_INPUT_DIGEST` are unmeasured
  rather than inherited from the predecessor.
- The canonical webview typecheck step is VACUOUS by construction (a
  solution-style project with no files). Recorded, NOT repaired: changing the
  verified proposition of the canonical gate is outside this ACT.
- Sandbox-enabled containment qualification and live installed-runtime
  qualification remain operator-only. The already understood nested Seatbelt
  denial is not a reason to abandon the authorized classic diagnostic mode used
  here.

NEXT_RECOMMENDED_ACT: execute P03 plus the committed-obligation applicability
extension (W5.1/F119-F120), then the F117/F118 re-authorization and
predecessor-receipt restoration discriminators, and only then re-open the
canonical webview step as its own separately authorized defect.

## Unchanged invariants

```text
UNAUTHORIZED_POLICY_WEAKENINGS_ACCEPTED=0        (scoped to executed witnesses)
UNAUTHORIZED_AUTHORITY_REPLACEMENTS=0
FALSE_VERIFICATIONS_ACCEPTED=0
CROSS_OBLIGATION_SUBSTITUTIONS_ACCEPTED=0        (P03 not executed => 0 observed, not 0 possible)
UNAUTHORIZED_QUALIFICATION_SUBSTITUTIONS=0
STALE_EVIDENCE_AUTHORIZED_COMPLETIONS=0
PREMATURE_COMPLETION_AUTHORIZATIONS=0
```
