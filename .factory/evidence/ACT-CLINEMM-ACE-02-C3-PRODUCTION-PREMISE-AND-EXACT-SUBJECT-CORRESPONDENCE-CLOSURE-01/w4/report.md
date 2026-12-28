# ACE-02-C3 W4 — terminal report and disposition

ACT: ACT-CLINEMM-ACE-02-C3-PRODUCTION-PREMISE-AND-EXACT-SUBJECT-CORRESPONDENCE-CLOSURE-01
Disposition: **D2 — ACE02_C3_BOUNDED_PREMISE_OR_EXECUTABLE_CORRESPONDENCE_RESIDUAL**

FINAL_HEAD: the evidence-only commit that carries this report (see SHA256SUMS);
QUALIFYING_HEAD / QUALIFYING_TREE (no qualifying code changed by the seal):
- QUALIFYING_HEAD = ac957ebc4291cbc5279d9ae7382e9f2b8092d245
- QUALIFYING_TREE = eb37ac8fe779d66b49b5e8be0c1df3de1147fb88

SOURCE_QUALIFICATION=NOT_CLOSED

## Admitted identity (W0)

- Root: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth, branch main.
- ENTRY HEAD 1abd1e4462fc80ee1b99e3ca066015973569b8db (ACE-02-C2 seal).
- Parent C2 seal verified: `shasum -a 256 -c` over all 32 SHA256SUMS entries = OK;
  worktree clean, so the admitted bytes equal the committed Git blobs.
- Protected stash `stash@{0}` preserved; prunable foreign worktrees untouched.
- CORPUS_DELTA=NONE. EXISTING_FORMAL_MODEL_DELTA=NONE.
- PRODUCTION_DELTA=NONE (no production guard was changed).

## What C3 actually established

1. **E2 premise relation (real seams, observed).** Measured that
   `isArgvFaithfulProjection({command:"cat",args:["'a'"]}) === true` while the
   real parser-helper decodes the arg vector `["a"]` (shell quote removal) and
   the real `buildPathAuthorityEvidence` reports operand `"'a'"`. So the sealed
   model's `parserSubjectFaithful`/`SubjectDigest` premise is STRONGER than the
   implemented guard. Witness: 2/2 passed
   (`sdk/packages/core/src/extensions/tools/ace02c3.production-premise.witness.test.ts`).
2. **No reproduced authority increase.** With evidence bound to the decoded word
   vs the typed token, both decisions are `ask/host_mode_safe_only_fallthrough`.
   The production guard is conservative in this class (parser-derived operand
   does not match typed-operand evidence). No production P0 repair, no causal
   ablation needed, no production change made.
3. **E3 old-seam RED reproduced.** The frozen C2 comparator accepts a completely
   unbound five-key runtime file (no invocation id, subject, digest or child
   status): `normalPass:true, admittedFields:14, matchedFields:14,
   controlsTotal:10, rejectedCorrectly:10`
   (`w3/old-seam/old-seam-red-receipt.json`).
4. **E4 old-seam RED reproduced.** A property declared twice under the same
   DECODED name (`"v1"` then `"\u00761"`) with a CONFLICTING first value is
   silently resolved to the later value and accepted by the frozen comparator
   (`normalPass:true`, 14/14 matched, controls 9/10)
   (`w3/old-seam/escaped-duplicate-property-runtime.jsonl`).
5. **Additive strict comparator** `tools/formal-verification/verification/ace02c3.correspondence-check.ts`:
   decoded duplicate-property rejection, exact roster/field admission, string-only
   typing (no bool/int coercion, no default), receipt binding to the admitted
   subject commit (ACTUAL Git blob digests via `git show`), manifest and
   comparator digests, raw output digest over the bytes actually read, child
   command/route, terminal status (exit/signal/timeout), single complete
   emission, and distinct oracle/runtime invocation identities.
6. **Measured verdict** (`w3/matcher-verdict.json`): admitted 14 fields,
   matched 14 fields, **24/24 controls rejected by intended cause**, including
   the two declared necessity ablations (receipt guard disabled → foreign
   subject survives; value compare disabled → v1 mismatch survives). All on one
   normal admission path.

Important honesty limits on item 6: the qualified positive path runs over the
bounded FIVE-KEY ACE-02-C2 roster, emitted by a DECLARED SELF-QUALIFICATION
CHILD (`ace02c3.selfqual.child.ts`) through the real runner
(`ace02c3.capture-runner.ts`). It is NOT the compiled Dafny oracle and NOT a
production capture. It proves the comparator's admission/comparison path and its
controls are non-vacuous; it proves nothing about production correspondence.

## Residual (why D2, not D1)

E1 is NOT closed. The required 18-family roster (P01-P04, N01-N10, F01-F04 plus
named Q1/Q2/Q3 discriminators) was neither predeclared nor captured, and the
sealed compiled harness `Main` still never calls `V2Row`, so no compiled row
compares Q2 `PromoteV2`, exact argv/operand vectors or receiving-occurrence
identity. See `w1/premise-map.md` E1-PANEL for the exact missing families and
the reopen condition.

E2 is mapped (not assumed) and the production guard is conservatively sound for
the reproduced class, but the model premise remains an overstatement: the C3
adapter/successor contract that would state the narrower relation, the fresh
Dafny verify + separate audit, and the mutant renewal (including CM1/CM2/CM3)
were NOT executed. No new formal artifact was added.

Not executed in this ACT: fresh compiled Dafny oracle run; fresh 18-family
production capture; fresh verify/audit; mutant campaign; scoped Biome and the
focused test roster re-run on the qualifying bytes; host gates
(repository-hygiene, extension-typecheck) were not requested or recorded here.

## Inherited and unmeasured

- EFFECTIVENESS = MEASURED_STRICT_REDUCTION (INHERITED from the sealed C2 F01
  experiment: R 1→0, model requests 3→2, equivalent delivered inventory fact
  with terminal exited/0, cards 0→0). NOT re-measured, NOT reopened; no
  production change affects those premises.
- LIVE=NOT_OBSERVED, WAIT_REDUCTION=NOT_MEASURED, INSTALLED_ARTIFACT=UNBOUND,
  MODEL_ADOPTION=NOT_OBSERVED, OS_STARTS=NOT_OBSERVED.
- CONTAINMENT: unobserved fixture class only (SYNTHETIC_REAL); no OS containment
  claim is made.
- Parked tracks unchanged: native W02 A05, AA-05-29 publication, AAR/AA closed
  scopes. No push, no VSIX, no packaging, no live dogfood.
