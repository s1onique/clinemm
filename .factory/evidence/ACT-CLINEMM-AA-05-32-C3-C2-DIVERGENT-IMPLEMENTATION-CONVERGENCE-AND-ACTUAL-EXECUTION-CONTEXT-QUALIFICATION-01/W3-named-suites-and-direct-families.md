# W3 — Named suites, direct families and focused lint on the corrected subject

Subject: CONVERGENCE_BASE 8ec9d953e + W2 corrections (uncommitted working tree).
Runner: bun 1.4.4 (/Volumes/UserData/Users/chistyakov/.bun/bin/bun) executing vitest 4.1.10
(darwin-arm64), cwd = apps/vscode, config = vitest.config.ts.

## Fresh named-suite run on the CORRECTED subject

Command: bun node_modules/vitest/vitest.mjs run --config vitest.config.ts
  src/sdk/aa0524.context-bound-toolchain-readiness.witness.test.ts
  src/sdk/aa0524c1.dogfood-readiness-provider.witness.test.ts
  src/sdk/aa0524c2.actual-verification-producer.witness.test.ts
  src/sdk/aa0527c1.nix-toolchain-verification.witness.test.ts
  src/sdk/aa0531c1.generic-prerequisite-verification-composition.witness.test.ts
  src/sdk/aa0532c3.effective-execution-context-binding.witness.test.ts
  src/sdk/aa0532c2.execution-context-and-exact-output-retention.witness.test.ts
  src/sdk/aa0532c3c2.real-route-discriminator.witness.test.ts

Result: Test Files 8 passed (8); Tests 146 passed (146); exit 0.
Per-file test counts: aa0524=20, aa0524c1=13, aa0524c2=17, aa0527c1=17, aa0531c1=29,
aa0532c3=8, aa0532c2=33, aa0532c3c2=9.

## First run on the corrected subject (before re-expression)

Same command produced: Test Files 4 failed | 4 passed (8); Tests 16 failed | 130 passed (146).
All 16 failures were the SAME expected semantic consequence: incumbent witnesses asserted
the pre-correction ordinary-route positive readiness that the W2 correction withholds:
- aa0524c1: 4 (KNOWN_AVAILABLE deliver; WRONG_ENVIRONMENT reason; WRONG_PACKAGE reason;
  KNOWN_UNAVAILABLE negative)
- aa0527c1: 3 (nix KNOWN_AVAILABLE; nix KNOWN_UNAVAILABLE; after-verify KNOWN_AVAILABLE)
- aa0524c2: 2 (positive deliver; Q03 no-tests KNOWN_AVAILABLE)
- aa0531c1: 7 (p1-authorized-positive; p1-independent-identity; p2-absence-isolated;
  p3-authorized-positive-control; p4-read-no-new-launch; p5-readiness-not-admission;
  p6-repeat-read-conserved)

Each was re-expressed as an explicit ROUTE WITHHOLDING control (asserting UNKNOWN +
reason=EFFECTIVE_CONTEXT_UNESTABLISHED, plus not-KNOWN_AVAILABLE/not-KNOWN_UNAVAILABLE), while
every producer-side positive (VERIFIED_AVAILABLE / OBSERVED_UNAVAILABLE / recorded /
attempted / started / acceptedDelta) and every consumer-side independently bound positive
(aa0532c3, aa0532c2) is RETAINED unchanged. No assertion was deleted to obtain GREEN; the
withholding reason is the W2 correction's own output, measured here.

## Focused canonical lint

The repo-root Biome invocation fails with the known nested-root configuration conflict
("Found a nested root configuration"); the APPROVED entrypoint is apps/vscode/package.json's
own `lint` script, so the focused run used exactly that config scope:

  PATH=<nix-store node 22.22.3>/bin:$PATH node_modules/.bin/biome lint \
    --config-path ./biome.jsonc --no-errors-on-unmatched --files-ignore-unknown=true \
    --diagnostic-level=error \
    src/sdk/vscode-run-commands-tool.ts src/sdk/toolchain-readiness-diagnostic.ts \
    src/sdk/toolchain-readiness-observation-provider.ts \
    src/sdk/aa0532c3c2.real-route-discriminator.witness.test.ts \
    src/sdk/aa0524c1.dogfood-readiness-provider.witness.test.ts \
    src/sdk/aa0524c2.actual-verification-producer.witness.test.ts \
    src/sdk/aa0527c1.nix-toolchain-verification.witness.test.ts \
    src/sdk/aa0531c1.generic-prerequisite-verification-composition.witness.test.ts

Result: "Checked 8 files in 77ms. No fixes applied." exit 0.
(npm-style `bunx biome` was NOT used; `node` is not on PATH, so the measured
/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin was prepended.)

## C1–C7 coverage measured on the CORRECTED subject (honest classification)

| Key | Fresh measurement on the corrected subject | Fields observed | Status |
| --- | --- | --- | --- |
| C1 | aa0524c2 (17), aa0527c1 (17), aa0531c1 (29: p1-authorized-positive, p2-absence-isolated) with producer receipt VERIFIED_AVAILABLE / OBSERVED_UNAVAILABLE; ordinary route withheld (P/N1/N2 in aa0532c3c2) | outcome, reason, recorded, attempted, started, acceptedDelta, readiness, readinessReason, ordinaryExit | MEASURED |
| C2 | aa0532c3c2 R02 (firstReason=configured_execution_environment_threw, secondKind=unavailable, recovered=false, identicalMaterialSameToken=false); aa0531c1 p3 refusal counters (0 attempt / 0 start / 0 acceptedDelta), p6 | resolver outcome, counter deltas | MEASURED |
| C3 | aa0532c3 r2-equal-label-cross-context (8 tests); aa0532c2 w1c-configured-b identical labels/different bound env (33 tests); aa0532c3c2 N1 (actualLaunched a:0,b:1 → UNKNOWN), R03 (completion revision in request, withheld) | actual started child, binding, readiness, reason | MEASURED |
| C4 | aa0532c3c2 E1 (opaque ee:<n>; binding/status contain no canary or path; launch copy still carries the canary), R02 frozen snapshot, and the new C4 case: the REAL fixed-check child receives EXACTLY the configured snapshot (complete, not merged) — row: providerOutcome=VERIFIED_AVAILABLE|snapshotFrozen=true|snapshotKeyCount=2|childGotCanary=true|childGotAmbientHome=false|processPathUnchanged=true|ambientIsHostEnv=true | binding shape, canary/path presence, snapshot keys, actual child env, process PATH | MEASURED |
| C5 | aa0531c1 p3-* (forged, untrusted, undefined trust, superseded context, disposed provider, unknown identity, subset), p4-* (wrong env/tool, stale, revoked owner, revision), p6 (repeat read conserved); aa0524c2 (disposed, forged, untrusted); aa0524c1 (revocation, replacement, context invalidation); aa0532c3c2 R04 (different binding no longer displaces: afterB=2, readinessA KNOWN_AVAILABLE, readinessB KNOWN_UNAVAILABLE) | attempt/start/acceptedDelta, readiness, reason | MEASURED |
| C6 | aa0532c3c2 C (startsDelta=0, intakeDelta=0, carriesPermissionField=false); aa0531c1 p5-readiness-not-admission, p4-read-no-new-launch; aa0527c1 "read/status/failure/activation cannot launch; readiness grants no execution" | counters, permission-field presence | PARTIAL — external/protected write-destination refusal NOT measured in this roster |
| C7 | aa0524c2 (exit0-without-identity INCONCLUSIVE, nonzero FAILED, timeout INCONCLUSIVE, already-aborted INCONCLUSIVE); aa0527c1 same family | outcome, reason, recorded | MEASURED |

## Residual gaps (recorded honestly, NOT claimed as met)

1. No single consolidated "frozen per-key C1–C7 schema" artifact was produced; the fields are
   carried by the existing witness rows (fields listed above).
2. C6 external / protected write-destination refusal at the readiness-bearing boundary is NOT
   freshly measured. Classification: the readiness status carries NO authority at all
   (carriesPermissionField=false; startsDelta=0; intakeDelta=0; readiness never alters the
   ordinary command outcome — p5-readiness-not-admission), and the run_commands seam exposes no
   write-destination admission surface at all; a targeted search of the seam found no
   external/protected destination refusal mechanism. The obligation is therefore recorded as
   UNMEASURED_AT_THIS_SEAM (not waived, not promoted to DIRECT).
3. W4 (Dafny 4.11.0 verify + audit, M01–M13 semantic mutants, compiled oracle/comparator and
   negative controls) is BLOCKED: the pinned Dafny 4.11.0 and z3 are not present on this host
   (see W1 toolchain preflight). No formal receipt exists for this ACT.
4. W5 not reached: no commit, no SHA256SUMS seal, no canonical repository-hygiene /
   extension-typecheck gates on a committed subject.

## ADDENDUM (later measured facts — supersedes the two residuals above)

- Subject is now COMMITTED: QUALIFYING_HEAD **ce007dcff** (on CONVERGENCE_BASE 8ec9d953e); the
  corrected working-tree content measured above is what ce007dcff contains. The bounded changes
  include the 8 named suites' witnesses and the ACT evidence.
- C6 CLOSED: the external/protected write-destination obligation was measured FRESH at the
  incumbent mutation-receiving boundary — `src/sdk/__tests__/editor-write-scope-authority01.test.ts`
  on ce007dcff: Test Files 1 passed (1); Tests 12 passed (12). Q03 sibling-repo edit REFUSED
  (approved=false, victim unchanged), Q04 unrelated external scratch destination REFUSED (no
  directory created), Q05 symlink escape REFUSED, Q01/Q02 lawful in-scope edit/create SUCCEED.
  Ready the consolidated per-key schema in W3-c1-c7-panel.md (C6 = MEASURED).
- W4 DELIVERED and attested: see W4-formal-mutation.md / W4-mutation-rows.txt (Dafny 4.11.0
  verify 25 verified / 0 errors; audit 0 findings; harness verify/audit 0 findings;
  18/18 semantic mutants killed at mapped lemmas; baseline restore GREEN, hashes unchanged).


