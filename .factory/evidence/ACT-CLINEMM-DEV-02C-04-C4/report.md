# ACT-CLINEMM-DEV-02C-04-C4 — Mandatory Adversarial Witness Execution and Final Source Qualification

```text
ACT_ID=ACT-CLINEMM-DEV-02C-04-C4
DISPOSITION=D2_DEV02_PRODUCT_SOURCE_CLOSURE_PARTIAL

ENTRY_HEAD=e66f4cf5a963223ec45ccdcef16dda2031473017
ENTRY_TREE=3bfcdb632570fbef5b349bcfa444792cb71038fa
SOURCE_TEST_COMMIT=e0fccce745724661837cc9869d038e5e0c37ac81
SOURCE_TEST_TREE=5d6b6f2179c28f591b31aee753892740350f84ea
FINAL_HEAD=not embedded (a commit cannot contain its own identity)
FINAL_TREE=not embedded

DRIVER_CORRECTION_ANCESTRY=siblings off 2c53356fc; a52dc40c5 existed ONLY in the disposable
  worktree /private/tmp/psc04c2-subj; integrated by `git cherry-pick -x` as e0fccce74 (1 file, +71/-12)
PREDECESSOR_EVIDENCE_COMMITTED=true (commit 956d7e4b1, 4 files, D2 disposition preserved verbatim)

A01=EXECUTED_PASS
A02=EXECUTED_PASS
A03=EXECUTED_PASS
A04=EXECUTED_PASS
A05=EXECUTED_PASS
A06=EXECUTED_PASS
A07=EXECUTED_PASS

P03=EXECUTED_PASS
P04=EXECUTED_PARTIAL_SINGLE_EXPERIMENT_MISSING
P06=EXECUTED_PASS
P07=EXECUTED_PASS

CORRECTED_PREDICATE_DEFINITION_DIGEST=sha256:b39751e92fb75ef31e0e83761cc1533bf759d87f9d8f860597dc80437ab301eb
  (individual-obligation admission; task-level = sha256:42537aa0757bc221b78cba737e78286ad79cfe5401864d10d9e1ca56fc1fb8e0)
TASK_QUALIFICATION_EVIDENCE_ID=executable-evidence:cmd_mxotpzq84doyzerx

UNAUTHORIZED_POLICY_WEAKENINGS_ACCEPTED=0
UNAUTHORIZED_AUTHORITY_REPLACEMENTS=0
OLD_RECEIPTS_AUTHORIZING_CHANGED_DEFINITIONS=0
CROSS_OBLIGATION_SUBSTITUTIONS_ACCEPTED=0
STALE_EVIDENCE_AUTHORIZED_DEPENDENT_SELECTIONS=0
STALE_EVIDENCE_AUTHORIZED_COMPLETIONS=0
PREMATURE_COMPLETION_AUTHORIZATIONS=0
UNAUTHORIZED_TASK_POLICY_QUALIFICATIONS=0

TARGET_COMMITTED_EXECUTABLE_OBLIGATIONS=2
TARGET_VERIFIED_SETTLEMENTS=2
TARGET_CURRENTLY_APPLICABLE_SETTLEMENTS=2
TASK_LEVEL_QUALIFICATION=SATISFIED
MANDATORY_OUTSTANDING=0
COMPLETION_EFFECT=authorize_parent_completion

GENERATED_KERNEL_PROVENANCE_ADMISSION=PASS
PERMANENT_CANONICAL_ORACLE_CONTROLS=5/5
CANONICAL_EXTENSION_CHECK_TYPES=PASS

ENTRY_COMMON_TEST_POPULATION=7 files / 38 tests (predecessor)
FINAL_COMMON_TEST_POPULATION=8 files / 41 tests / 0 failed
NEW_WITNESS_POPULATION=1 file / 3 tests
NEW_FOCUSED_REGRESSIONS=1

PSC_GATES_TOTAL=6
PSC_GATES_PASS=5
PSC_GATES_FAIL=0
PSC_GATES_PARTIAL=1
PSC_GATES_NOT_EXECUTED=0

EVIDENCE_COMMITTED=true
GATE_ACCOUNTING_VALIDATION=PASS
EVIDENCE_REFERENCE_VALIDATION=PASS
FIXTURE_CLEANUP=PASS
PATCH_HYGIENE=PASS
PROTECTED_STASHES_CONSERVED=true
WORKTREE_STATUS=clean

DEV02_SOURCE_DEVELOPMENT_FREEZE_ELIGIBLE=false

SANDBOX_ENABLED_POSITIVE_QUALIFICATION=PENDING_OPERATOR
LIVE_INSTALLED_RUNTIME_QUALIFICATION=PENDING_OPERATOR
AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED
ROUND_C_ECONOMIC_IMPROVEMENT=NOT_MEASURED

VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false

REMAINING_MANDATORY_WITNESSES=P04 (single controlled product-path experiment)
REMAINING_EXPLICIT_DEBT=dev02c01.ordinary-product-verification RED (1 failed | 3 passed)
NEXT_RECOMMENDED_ACT=A bounded ACT that (1) commits a genuine webview defect to a disposable
  product-path subject and observes extension-typecheck fail through the model-facing ledger tool in
  ONE experiment, and (2) resolves the dev02c01 fixture-subject failure. No architecture change.
```

## Causal findings

1. **The corrected driver genuinely existed only in a disposable worktree.** `a52dc40c5` and the
   observed `e66f4cf5a` are *siblings* off merge-base `2c53356fc`; the correction was never on
   `main`. Verified non-overlap (`git diff --stat 2c53356fc HEAD -- scripts/canonical-oracle-controls.ts`
   was empty) and integrated with `git cherry-pick -x` — no reset, no rebase, no rewrite. This was
   load-bearing: the uncorrected driver defaults its subject to its own CWD's repository top level,
   i.e. the operator's checkout, and then mutates it five times (F136).

2. **A stale generated-kernel build-input digest had silently disabled every ledger-host witness.**
   First blocker, recorded verbatim: `[twl-kernel] generated kernel refused
   (build_input_digest_mismatch): recorded=sha256:559be53c… current=sha256:ec98d352…`. Every
   `attachTaskWorkLedgerForStartedSession` threw, so the predecessor's "green" applicability and
   completion populations were **not reproducible as-is** (10 + 5 + 3 + 1 failures). The repair was a
   rebuild of the *gitignored* vendor artifact (`bash scripts/build-elm.sh`) — not a source edit and
   not a history mutation. The rebuilt artifact digest is
   `sha256:3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c`, **byte-identical to the
   historical reference**, which proves the drift was a non-semantic build-input *script* digest and
   not kernel semantics. After the rebuild the same four suites passed 19/19.

3. **The webview leaf projects are now genuinely material.** The C4 witness fixture compiles four
   real `tsc --noEmit` projects, so narrowing `tsconfig.app.json` or `tsconfig.node.json` actually
   removes a diagnostic from the evaluated set. Both weakenings were *otherwise permissive* (a fresh
   admission settled the erroneous implementation as `pass`) and *refused* under the original
   committed authority (`oracle_not_authorized`, `commandJobId=null`). The erroneous implementation
   and the pinned dispatch stayed byte-identical throughout, so a dispatch-only oracle could see
   nothing — the discrimination is the policy closure, not a hash comparison.

## Executed corrections

- Integrated the predecessor driver correction (`e0fccce74`, F136 + F137).
- Rebuilt the generated ELM kernel artifact to restore provenance admission.
- Committed the predecessor C3 evidence tree unchanged (`956d7e4b1`).
- Added and committed one permanent witness file (`5ae7303b8`) covering A01/A02/A03.
- No production source was changed: no predicate capability, no validators, no architecture.

## Counterevidence and retained limitations

- **`dev02c01.ordinary-product-verification` is RED** (1 failed | 3 passed). That fixture's *own*
  subject genuinely fails the canonical check (`DEV02C01_TYPECHECK_DIAG
  verdict=unverified cause=fail receiptId=executable-evidence:cmd_mxotthoycligwopv`) while the test
  expects `verified`. The real checkout's `bun run check-types` is exit 0, so this is a
  fixture-subject matter — but it is unresolved, and it is reported red, never green.
- **P04 is composed, not single-experiment.** Its five required observations were made from two
  genuine seams: the deliberate-defect control (A01/A02, producer path, unchanged trusted policy) and
  the model-visible product-path failure (dev02c01). That composition is why G05 is PARTIAL and why
  the disposition is D2 rather than D1.
- `A05`'s "predecessor identity" is the pre-change admitted definition observed inside the same live
  mechanism, not a reconstructed historical binary receipt. No historical receipt or historical
  binary identity was fabricated.
- Historical 29-suite equivalence remains **NOT_ESTABLISHED**; the 206-file broad regression is
  **NOT_CLAIMED_GREEN**. Both are recorded, not implied.
- The disposable subject `/private/tmp/psc04c2-subj` was **preserved**, not deleted: it is a
  registered git worktree of the operator checkout and its ownership was not established as mine to
  destroy. All ACT-owned `mkdtemp` fixtures were disposed.
- `bunx`/`node` are absent from the non-login shell PATH on this host; suites must run through
  `/bin/zsh -lc` with the package-local `vitest`, and commits through the same shell so the
  repository's husky hooks can execute.

## Why D2

Seven of seven adversarial A-witnesses and three of four P-witnesses are fully executed with observed
outcomes, and the two zero-violation families are measured over **actually attempted** operations
(2 weakened task-policy qualifications, 5 cross-authority consumptions, 3 stale dependent selections,
2 premature completions) — never by converting a `NOT_EXECUTED` into a zero. But `P04` is partial and
a product-path fixture suite is red, so D1 would be a fabricated success claim. No D3, D4 or D5
condition remains: the oracle is 5/5 adequate, no trusted-authority defect is left unresolved, and the
one missing executable prerequisite was identified and established.
