# ACT-CLINEMM-AA-05-22-C1-BOUNDED-FILENAME-MATCHING-REPAIR-01

Status: bounded closure. **D1 AA05_22_C1_FILENAME_MATCHING_SOURCE_QUALIFIED** — both P01/P02
materially complete in the authorized source witness domain, old behaviour and authority
conserved, bounded proof/correspondence and mandatory short checks pass. Operator-owned
integrated gates are NOT_EXECUTED and do not block D1.

## PARENT_CONTENT_BINDING
- AA-05-22 reported subject `1fb1c8247b742847d7068e01dfd0f01bf68df376` / tree `2b8a978c6b1e6d4d7dd622e3449ebb609f405aa3`.
- AA-05-22 evidence successor (== THIS ACT entry) `0889e8bec62dda421f269fc7fe9e44356c79d2ae` / tree `4b1ccbe83c1b05ae1fa5b49f23fdb3d9ea249ed4`.
- Parent AA-05-22 evidence manifest re-verified fresh: `shasum -a 256 -c SHA256SUMS` -> 21/21 OK (EXIT 0).

## FROZEN_DENOMINATOR=64
Unchanged (60 frozen AA-05-19 + cohort P = P01..P04; no new occurrence). AA-05-19 ledger occ=60
sha256 `d7fc25962742e14fedd17c5f0805cf7a6c11ac66b624d48ab379afb9896b15fd` (matches parent);
AA-05-22 ledger occ=64. All predecessor rows/evidence preserved byte-for-byte.

## P01/P02_MATERIAL_RESULTS
- **P01** (case-insensitive editor-test inventory): GREEN at the real seam. `nameCaseInsensitive:true`
  over `nameContains:"editor"` returns exactly `[EDITOR-three, EditorApp, EditorOne, editor-service, editorTwo]`
  in deterministic byte order (limit 60 complete); limit 2 is `truncated` with returned=2 and truthful
  `matchedLowerBound=3 < declaredTotal=5` (never complete). Legacy case-sensitive substring preserved
  when the option is omitted (lower==2, upper==2). `caseInsensitive` remains `unsupported_input` (strict schema).
- **P02** (exact filename-pattern groups): GREEN. `namePattern` selects whole-basename groups
  `vitest*.ts`=[vitest.cloud.config.ts,vitest.config.ts], `vitest*.mts`=[vitest.e2e.config.mts],
  `*.json`=[package.json,tsconfig.json] (limit 20 complete), with near misses excluded
  (.js/.jsonc/.mts/.tsx/wrong-prefix); absent `*.cjs` -> `no_matches`; separate typed calls keep
  group identity; legacy substring over-match controls still observable (6 / 5).

## P03/P04_UNCHANGED_UNKNOWN
Separate toolchain-readiness family; NOT reopened. Unresolved without a trusted context-bound receipt.

## PRODUCTION_DELTA
- `apps/vscode/src/sdk/repository-inspection.ts`: added deterministic ASCII fold (`foldAsciiLower`),
  exact whole-basename pattern (`parseNamePattern`/`matchesNamePattern`: literal prefix + optional
  single `*` wildcard + literal suffix, entire basename, invalid `?[]{}\/` or >1 `*` -> unsupported),
  `buildNameFilter` (mutually exclusive `nameContains`/`namePattern`; `nameCaseInsensitive` folds ASCII
  for `nameContains` only; pattern mode case-sensitive). Selection now applies a compiled matcher over
  the already-authorized inventory.
- `apps/vscode/src/sdk/repository-inspection-tool.ts`: strict Zod + JSON schema add `nameCaseInsensitive`
  (boolean) and `namePattern` (string bounded to maxNameFilterChars); pass-through; description updated.
- No change to permissions, shell policy, editor-write authority, profiles, traversal, discovery roots.

## NECESSITY_GREEN
RED (predecessor): case-insensitive not expressible; exact groups over-matched by substring. GREEN:
real-seam witness 13/13; predecessor witness 17/17 still GREEN. Necessity proven by 7 semantic mutants
(one per F1..F7) each rejected at its intended theorem (`w2/mutants.log`), base restored GREEN.

## AUTHORITY_CONSERVATION
New predicates are pure data tests over the already-authorized inventory. Protected/ignored
(`secret.txt`), revoked, untrusted, ownerless and out-of-scope targets refuse/exclude exactly as
before with no disclosure (`controls-protected`/`controls-authority`). Shell policy untouched.

## DOGFOOD_DEFAULT_ON_CONSERVED
`repository-inspection` remains `DOGFOOD_DEFAULT_ON_QUALIFIED` (dogfoodDefault true, stableDefault
false, explicit disable wins); both `list_repository_files` and `inspect_git` registered by dogfood
profile alone; registration independent of read admission. No profile/approval setting changed.

## DAFNY_VERIFY_AUDIT_MUTANTS
- Model `aa0522c1.bounded-filename-matching.dfy`: `dafny verify` 49 verified / 0 errors (`w2/dafny-verify.log`, exit 0).
- Audit: no `assume`/`axiom`/`verify false` in model or harness (`w2/dafny-audit.log`, no hits).
- Mutants: 7/7 REJECTED at intended theorems (F1_LegacyCaseSensitiveLiteral, F2_CIPositiveMixedCase,
  F3_PatternNotSubstring, F4_AuthorityIndependentOfPredicate, F5_IncompleteCannotBeExactCompletion,
  F6_P01P02IndependentEquality, F7_ExplicitDisableWins); `ALL_MUTANTS_REJECTED=True`; BASE_RESTORED_GREEN (`w2/mutants.log`).
- Trusted external boundary: filesystem/authority/OS enforcement outside the model; not an OS proof.

## ORACLE_CORRESPONDENCE_CONTROLS
- Executed oracle `aa0522c1.correspondence-harness.dfy` compiled+run via `dafny run --target:py`
  (python3 3.12.14): 17 AA0522C1_ROW rows + 2 MODEL_ONLY witnesses (`w2/oracle-rows.txt`).
- Independent comparator `w2/compare-rows.py --selftest`: CORRESPONDENCE_PASS 17/17, 0 problems,
  SELFTEST_ALL_REJECTED=True across missing/extra/duplicate/value-mismatch/false-material-completion/
  authority-loss/false-exact-count/group-collapse/malformed (`w2/correspondence-run.log`,
  `w2/correspondence-receipt.json`). MODEL_ONLY never counted as production.

## SHORT_HOST_GATES
- repository-hygiene: PASS (`w3/repository-hygiene.log`, exit 0).
- extension-typecheck (`bun -F @cline/vscode typecheck`): exit 0 (`w3/extension-typecheck.log`).
- NOT_EXECUTED (operator-owned, excluded by this ACT): dogfood-feature conservation, vscode:prepublish,
  full adversarial qualification, VSIX build/install, LQA/Tart, native/live replay.

## EVIDENCE_SHA256SUMS
See `SHA256SUMS` (verified `shasum -a 256 -c`).

## FINAL_HEAD/TREE
Recorded in `w4/FINAL_HEAD.txt`, `w4/final-head.txt`, `w4/final-tree.txt` (source identity of this ACT).

## LEDGER_SETTLEMENT
Root attested with semantic evidence; repository-hygiene and extension-typecheck child obligations
requested for host verification (executable) against the committed subject. A local exit 0 is not
itself a host-verification receipt.

