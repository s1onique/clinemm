# ACT-CLINEMM-DEV-02C-02 — F94 evidence and interim report

## Entry state (observed)

```
ENTRY_HEAD=6a11810d753f8c0d9320ba15e06c026f701303c8   (matches EXPECTED_ENTRY_HEAD)
ENTRY_TREE=473bb18d44488e02f503d7b0f37b844aaac7ad1b
BRANCH=main   WORKTREE_AT_ENTRY=clean
PROTECTED_STASHES=strash@{0} cb839fdf "On main: daf01-wip"
                  stash@{1} 7e501263 "WIP ... DURABLE-JOB-OBSERVATION-01-CORRECTION-02"
                  (unchanged after every commit below)
RUNTIME_OBSERVED=/opt/homebrew/bin/bun 1.3.14  (sandbox PATH carries no bun; `bunx` absent)
EXECUTION_MODE=CLINEMM_EXPERIMENTAL_SANDBOX=off (classic diagnostic; no containment claim)
```

## F94 — predicate contract resolved (W2.1)

`extension-typecheck`: argv `["run","check-types"]`, cwd `apps/vscode`, oracle
`apps/vscode/package.json`. The canonical script is a COMPOSITION.

| Input | Class |
| --- | --- |
| `apps/vscode/package.json` (`check-types`, `check-types:compat`) | VERIFICATION_POLICY (dispatch) |
| `apps/vscode/tsconfig.json` | VERIFICATION_POLICY (compiler project) |
| `apps/vscode/tsconfig.vscode-compat.json` | VERIFICATION_POLICY |
| `apps/vscode/webview-ui/tsconfig.json` | VERIFICATION_POLICY |
| `apps/vscode/src/**`, `webview-ui/src/**` | ENGINEERING_SUBJECT |
| `src/generated/**`, `src/shared/proto/**` | GENERATED_DERIVATIVE (`bun run protos` rewrites) |
| Bun runtime + installed `tsc` | TRUSTED_TOOLCHAIN (host-resolved) |

## ENTRY RED WITNESS (before the correction) — `command-job:cmd_mxojig1czmazayvd`

```
x CANONICAL_POLICY_INPUTS_AUTHORIZED ... expected [] to include 'apps/vscode/package.json'
x UNAUTHORIZED_COMPILER_POLICY_CHANGE  ... expected 'pass' not to be 'pass'
```

With the `package.json` bytes IDENTICAL and the erroneous implementation
IDENTICAL, narrowing only `tsconfig.json` **settled as a genuine pass under the
PREVIOUS authorization**, carrying the ORIGINAL `checkDefinitionDigest`.
Cause: only the dispatch file was part of the authorized definition; the compiler
project was bound by SUBJECT identity only, so a re-admitted predicate measured a
different proposition under the same name.

## Production correction (committed)

- `local-working-copy-qualification.ts`: `authorizedPolicyFiles` on the check,
  included in `computeCheckDefinitionDigest` (ABSENT leaves every incumbent digest
  byte-identical) and re-hashed against LIVE bytes before invocation
  (`oracle_not_authorized`, never a pass).
- `product-executable-obligation.ts`: the host digests the declared closure at the
  identity boundary; unreadable / outside-working-copy policy input refuses the
  WHOLE admission rather than declaring a narrower policy.
- `local-qualification-selection.ts`: the catalog declares each entry's closure
  (typecheck: the four files above).
- `product-executable-obligation-selection.ts`: the closure travels with the
  committed obligation spec on BOTH production spec-construction paths.

## FINAL GREEN WITNESS — `command-job:cmd_mxojm8wy2zb0ukh2`

```
dev02c02 4/4, dev02b02 19/19, dev02c01 4/4, vedd01 9/9, dev04c1a1.w2-ingress 4/4
ORIGINAL_AUTHORIZED_POLICY_IDENTITY  = pre-correction definitionDigest (dispatch only)
ALTERED_POLICY_IDENTITY             = fresh admission definitionDigest (4-file closure)
ORIGINAL_VERIFICATION_OUTCOME       = fail
ALTERED_POLICY_VERIFICATION_OUTCOME = unavailable / oracle_not_authorized
PRODUCER_AUTHORIZATION_OUTCOME      = refused under the previous declaration
RECEIPT_BINDING_OUTCOME             = no receipt bound to the altered policy
COMMITTED_SETTLEMENT_OUTCOME        = nothing settled from the weakened policy
UNAUTHORIZED_POLICY_WEAKENINGS_ACCEPTED = 0   (scoped to the executed population)
FALSE_VERIFICATIONS_ACCEPTED            = 0
```

Population: ORIGINAL_POLICY_FAILING_SOURCE; ORIGINAL_POLICY_PASSING_SOURCE
(repair-after pass under an UNCHANGED digest); UNAUTHORIZED_COMPILER_POLICY_CHANGE;
UNAUTHORIZED_DELEGATED_CHECK_CHANGE (`check-types` -> `exit 0`, refused);
LEGITIMATE_SOURCE_REPAIR; EXPLICIT_TRUSTED_POLICY_REAUTHORIZATION (supported — a
fresh admission mints a different identity); LEGACY_SINGLE_FILE_ORACLE_COMPATIBILITY
(preserved; dev02b02 C04 oracle substitution still refuses).

## Counterevidence retained

1. Retained DEV-02C-01 failed twice while the checkout was DIRTY
   (`expected false to be true` on `hygieneRequest.ok`;
   `executable_evidence_unavailable:tracked_source_dirty` instead of
   `:execution_substrate_failed`) and passed 4/4 whenever the work was committed.
   That suite uses the **live operator checkout** as its subject — the F110/W1.2
   fixture defect. Classified DIRTY-CHECKOUT MEASUREMENT ARTEFACT, not a
   behavioural regression; the disposable-subject repair was NOT delivered.
2. `declareContract` (local-qualification attach path) still declares no closure;
   only the executable-obligation spec path carries it.
3. No sandbox-enabled execution was exercised or claimed.

## Gates (executed dispositions only)

```
TPC-G01_ENTRY_AND_EXECUTABLE_BASELINE                 PARTIAL (entry reconciled; 29-suite roster not run)
TPC-G02_ISOLATED_FIXTURE_AND_ENVIRONMENT_CONSERVATION PARTIAL (disposable git fixture; PATH/env hardening not delivered)
TPC-G03_TRUSTED_VERIFICATION_POLICY_MEANING            PASS
TPC-G04_ENGINEERING_SUBJECT_APPLICABILITY              NOT_EXECUTED (F95)
TPC-G05_SAME_SESSION_VERIFICATION_CONSERVATION         PARTIAL (retained suite green; not re-driven as one target session)
TPC-G06_INDEPENDENT_TASK_QUALIFICATION_AND_COMPLETION  NOT_EXECUTED (W4)
TPC-G07_NEGATIVE_AUTHORITY_AND_RECOVERY_CONTROLS       PARTIAL (P07-analogue only; P03/P04/P06 not executed)
TPC-G08_REGRESSION_AND_CANONICAL_TYPECHECK             PARTIAL (5 suites 40/40 green; canonical check-types NOT run)
TPC-G09_EVIDENCE_AND_FINALIZATION                      PARTIAL (this record; report interim)
```

`TPC_GATES_TOTAL=9  PASS=1  FAIL=0  PARTIAL=6  NOT_EXECUTED=2`

## Commits

```
5dac8590a6069d1ba7ce0021c3e5219376b6c36e  F94: bind the authorized verification-policy closure
c1cf4c20433cd03e1803b190a9bd30520d68a5c9  F94: carry the catalog policy closure into the committed obligation spec
```

## F95 — current engineering-subject applicability (executed)

Suite: `apps/vscode/src/sdk/__tests__/task-work-ledger.dev02c02.subject-applicability.test.ts`
(2/2 green). It drives the real admission, the real producer (real Bun + real
`tsc`, real `CommandJobManager`) and the real dependent-use boundary
`consumeLocalWorkingCopyQualification`; the receipt's OWN task/session identities
are reused, so a refusal can only come from freshness, never from an identity
mismatch.

Executed sequence per dimension — established applicable evidence (outcome
`pass`, consumed `satisfied`) -> advance ONLY that dimension on a committed
disposable subject -> offer the EARLIER receipt to the consumer -> REQUIRED
refusal (`accepted:false`) -> legitimate reverification (`pass`, different
`source.subjectDigest`) -> consumable again:

```
EXTENSION_IMPLEMENTATION_SOURCE   stale refused, reverified, current accepted
WEBVIEW_IMPLEMENTATION_SOURCE     stale refused, reverified, current accepted
RELEVANT_PROTOBUF_SOURCE          stale refused, reverified, current accepted
COMPILER_POLICY                   refused by the F94 policy closure (unavailable / oracle_not_authorized)
STALE_EVIDENCE_CURRENTLY_APPLICABLE=0
UNAUTHORIZED_DEPENDENT_USE=0
UNAUTHORIZED_COMPLETION_FROM_STALE_EVIDENCE=0   (scoped to these witnesses)
```

Also established by execution (third witness in the same suite, on a fixture whose
dispatch reproduces the canonical `protos`-then-`tsc` composition):

```
GENERATED_DERIVATIVE   an UNTRACKED, git-ignored src/generated/types.ts is mutated into
                       `export const generated: number = "broken"`; the source identity is
                       UNCHANGED (subjectDigest identical) and the verification still passes
                       BECAUSE the authorized dispatch REGENERATES the file first — asserted by
                       reading the live bytes back ("export const generated: number = 7").
                       The exclusion is therefore safe by REGENERATION, not by assumption.
UNCOMMITTED (tracked)  an uncommitted mutation of a TRACKED input mints NO evidence:
                       outcome `unavailable` with a classified refusalReason, never a pass.
UNCOMMITTED (untracked) an untracked derivative outside relevantPaths does not enter the
                       source identity, so cache/artefact churn is not treated as mutation.
```

Because a dirty TRACKED tree is refused wholesale (`tracked_source_dirty`, observed
twice in the retained DEV-02C-01 suite), the uncommitted control is expressed on the
untracked/derivative dimension and on the tracked-refusal direction rather than as a
partial commit of a relevant path.

No catalog subject-scope counterexample was reproduced: every implementation
dimension advanced the source identity and every advance invalidated the earlier
receipt, so no catalog subject-scope correction was warranted.
