# ACT-CLINEMM-DEV-02A-C3-C3 — Durable Intent Integrity and Commitment-Refusal Closure

```text
ACT_ID=ACT-CLINEMM-DEV-02A-C3-C3
PARENT_ACT=ACT-CLINEMM-DEV-02A-C3-C2
ROOT_ACT=ACT-CLINEMM-DEV-02A
EPIC_ID=EPIC-CLINEMM-DETERMINISTIC-ENGINEERING-VERIFICATION-01
DISPOSITION=D2_DURABLE_AUTHORIZATION_INTENT_HARDENING_PARTIAL

ENTRY_HEAD=8d1c43b43eeec2b5f6973b32934346a045edba01
ENTRY_TREE=1d0cd95e8a510d641dab6386b47a2c45ac1d5692
SOURCE_TEST_COMMIT=b90671735cdf73a110169f337ca68a98794c2b10
SOURCE_TEST_TREE=37fbadde6a25fdec00a97cf503bdc79fb0f85c68
FINAL_HEAD=<recorded by DELIVERY_RECORD.md in the additive fix-forward commit>
FINAL_TREE=<recorded by DELIVERY_RECORD.md in the additive fix-forward commit>
DELIVERY_COMMITS=<source/test commit, evidence commit, additive delivery record>
COMPILED_KERNEL_SHA256=fc5308ac94902f2ad59084d8e349b641d30bc31a3d5bcf76c62ff2b1faf91751

SUPPORTED_PERSISTENCE_FAILURE_MODEL=the durable complete intent is published at ONE linearization point BEFORE any per-obligation record; a failure before it is an unaccepted fresh admission, a failure after it leaves the WHOLE demanded set durable. Loss is recoverable while ANY authority survives — the complete intent, a per-obligation record, or the durable ledger's own executable_verification items. TOTAL loss of all three is NOT recoverable and is NOT claimed.
DURABLE_INTENT_AUTHORITY_OWNER=product-executable-obligation-selection.ts (incumbent per-session durable record mechanism; no second ledger, no parallel settlement authority)
DURABLE_LINEARIZATION_POINT=the complete-intent publication (`<sessionId>.executable-obligation-set.json`), before any per-obligation authorization record and before any ledger commitment
PUBLICATION_DURABILITY_MECHANISM=unique-per-attempt temp sibling + fsync(file) + rename over target + fsync(containing directory); platforms without a directory handle keep their journal contract
EXTENSION_SERIALIZATION_AUTHORITY=the incumbent SYNCHRONOUS single-entry read-validate-merge-publish (exactly one production caller, session-host.ts:4723); a competing extension receives an explicit classified refusal rather than a silent merge

F29_INTENT_LOSS_DISPOSITION=CORRECTED_AND_CONSERVED (I01/I03 reproduced a weakened activation at ENTRY; both REFUSED now)
F30_PUBLICATION_DURABILITY_DISPOSITION=CORRECTED (directory fsync added after the rename; contract declared)
F31_CONCURRENT_EXTENSION_DISPOSITION=CONSERVED (I11: exactly one extension admitted, the other explicitly refused)
F32_TEMPORARY_FILE_RECOVERY_DISPOSITION=CORRECTED (per-attempt unique temp name) and CONSERVED (I14/I15)
F33_CANONICAL_REPRESENTATION_DISPOSITION=CORRECTED (duplicate-identity canonicalisation) and CONSERVED (I16a-I16h)
F34_NAMESPACE_DISPOSITION=EXECUTED (I17: suffix identity ADMITTED with exact ownership; predecessor's grammar conclusion corrected)
F35_COMMITMENT_FAILURE_DISPOSITION=PARTIAL (I19/D13 PASS, I20/D14 PASS; I18/D12 NOT_EXECUTED)
F36_EVIDENCE_BINDING_DISPOSITION=this directory, bound to SOURCE_TEST_COMMIT

D12_TRANSITION_REFUSAL=NOT_EXECUTED
D13_PERSISTENCE_FAILURE=PASS
D14_POST_PERSISTENCE_RECOVERY=PASS

UNAUTHORIZED_SET_CONTRACTIONS_ACCEPTED=0
ACKNOWLEDGED_AUTHORIZATIONS_LOST=0
CONFLICTING_CONTRACTS_ACCEPTED=0
WEAKENED_ACTIVATIONS=0
WEAKENED_COMPLETIONS=0
   ^ population = the EXECUTED witnesses I01-I17, I19, I20. I18 was NOT executed, so no
     zero-violation claim is made for the transition-refusal population.

BASELINE_FOCUSED_TESTS=126
FINAL_FOCUSED_TESTS=158
FINAL_FOCUSED_FAILURES=0
NEW_FOCUSED_REGRESSIONS=0

INDIVIDUAL_EXECUTABLE_JOURNEY=CARRIED (established by DEV-02A-C3; not reimplemented)
TASK_QUALIFICATION_COMPOSITION=CONSERVED (C3-C1: obligations 3 / verified 2 / attested 1 / outstanding 0; authorize_parent_completion)

CANONICAL_TYPECHECK=PASS
PRETEST_COMPILATION=NOT_RUN_SEPARATELY
FULL_BUILD_RESULT=NOT_CLAIMED (a passing typecheck is not full-build success)

DIH_MANDATORY_GATES_TOTAL=17
DIH_MANDATORY_GATES_PASS=15
DIH_MANDATORY_GATES_FAIL=0
DIH_MANDATORY_GATES_PARTIAL=1
DIH_MANDATORY_GATES_NOT_EXECUTED=1

PRODUCTION_FILES_CHANGED=2
TEST_FILES_CHANGED=4
PATCH_HYGIENE=PASS
ACT_EVIDENCE_BINDING=.factory/evidence/ACT-CLINEMM-DEV-02A-C3-C3 @ SOURCE_TEST_COMMIT
PROTECTED_STASHES_CONSERVED=2
OPERATOR_WORK_CONSERVED=NONE_PRESENT
WORKTREE_STATUS=clean after the evidence and delivery-record commits

BACKGROUND_RESULTS_OUTSTANDING=0
LEDGER_OBLIGATIONS_OUTSTANDING=0
RUNTIME_COMPLETION_STATUS=SOURCE_QUALIFIED_WITH_ONE_RETAINED_BLOCKER

RECEIPT_LIFECYCLE_QUALIFICATION=DEFERRED
KERNEL_NEGATIVE_COMPATIBILITY=DEFERRED
GENERATED_ARTIFACT_FRESHNESS_GATE=DEFERRED
FULL_DEV_02A_AGGREGATE_QUALIFICATION=PENDING

VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false

REMAINING_LIMITATIONS=I18/D12 genuine kernel TRANSITION refusal not constructed (blocker retained, forbidden substitutes not used); DIH-G04 legacy-absence compatibility is PARTIAL (only the no-obligation legacy shape was executed); physical power-loss durability is NOT claimed (syscall-level only); cross-process extension serialization was not exercised.
NEXT_RECOMMENDED_ACT=a bounded ACT that locates an authorized coordinator transition seam able to return a genuine classified refusal (D12/I18), and that synthesizes a pre-intent legacy session carrying per-obligation records to close DIH-G04.
```

## 1. Causal findings (executed, not asserted)

### 1.1 F29 — a LOST complete intent still authorised a weakened session

The predecessor conserved the demanded set **while the complete-intent record
survives** but read a *missing* intent as **legacy absence**, so the mandatory set was
`union(per-obligation records, intent)` — built from evidence that **disappears when it
is lost**. Two genuine, detectable weakenings were measured at the real attach seam
*before* any correction:

| Witness | Fault / boundary | Durable state at restoration | Outcome at ENTRY |
| --- | --- | --- | --- |
| I01 | interrupted before O2's record, then the intent deleted; restore with **no** authorization | intent absent, records `[O1]`, ledger owes O1 | **ADMITTED** while O1 was owed and unproducible |
| I03 | intent **and** O2's record deleted; restore O1-only | intent absent, records `[O1]`, ledger owes O1 **and** O2 | **ADMITTED** with O2 owed and unproducible |

The first RED measurement was **refined before it was accepted as a defect**: the
witness initially flagged *any* owed obligation present in the ledger, including ones
the activation already covered, so it was narrowed to **owed AND uncovered**; a second
artifact was also removed (an admitted restore leaves a live binding, so the next
restore idempotently returned it instead of re-evaluating — the witness now releases
between restores). Only then was the defect claimed.

**Correction (no new store, no second authority).** The durable ledger is an authority
the records are not: it records every item with the assurance class the **host**
decided at commitment. `durableLedgerExecutableObligationIds()` reads the *existing*
TWL sidecar and returns every item still carried with
`assuranceRequirement === "executable_verification"`; that set is unioned into
`requiredObligations`, so an obligation the ledger still owes is mandatory even when
its record **and** intent are gone. An unreadable snapshot returns `null` and
**refuses** (an unreadable ledger is not an empty one). I20 independently confirms the
discriminator: the committed item persists with exactly
`assuranceRequirement: "executable_verification"`.

Final: I01 O1-only **admitted** (owed *and covered*), neither **refused**; I03 O1-only
**refused**; I02 subset **refused**, complete set **admitted** (the surviving records
pin the same oracle+contract digests, so the remaining authority *is* sufficient).

### 1.2 F30/F32 — the rename was not durable, and an orphan could block recovery

`writeSetIntentAtomically` fsynced the payload, renamed it, and **never synchronised
the containing directory**: `fsync(file)` makes the *bytes* durable but a host crash
may still lose the **rename**, silently restoring the previous, weaker intent. It also
derived the temporary name from `process.pid`, so a stale orphan at that path collided
with the exclusive create and refused **every** later publication for the life of the
process.

Corrections: `syncDirectoryDurably()` runs **after** the rename (a platform with no
directory handle — `EISDIR`/`EPERM`/`EACCES`/`EBADF` — keeps its own journal contract,
documented as such), and the temporary name is now **unique per attempt**
(`randomBytes(8)`), preserving exclusive creation so no other active writer's file is
ever opened, truncated, unlinked or adopted. The contract is declared in
`TWL_SET_INTENT_DURABILITY_CONTRACT` and does **not** claim power-loss durability.

Executed fault witnesses, authoritative target observed before/after each failure:
I06 `temporary_file_creation` → `[O1]`→`[O1]`, refused; I07 `payload_write` →
unchanged, refused; I08 `file_synchronization` → unchanged, refused; I09
`publication_rename` → unchanged, refused, no temp left behind; I10
`directory_synchronization` → `[O1]`→`[O1,O2]` with an **explicit** refusal
(*durability could not be established*), never an acknowledgement; I10b observes all
five stages **actually running** on the success path. An uncertain publication can
therefore only ever be *more* demanding.

### 1.3 F33 — the writer could create an authority its own reader rejects

The reader classifies a stored intent naming one obligation **twice** as `invalid`, and
`invalid` is **never replaced** — a permanent, self-inflicted loss. The writer did not
apply that rule. Executed before the fix:

```text
[I16 equivalent-duplicate] written=true refusal=NONE canonical="invalid: the set intent names obligation \"c3c3-rt-one\" twice"
[I16 conflicting-duplicate] written=true refusal=NONE canonical="invalid: the set intent names obligation \"c3c3-rt-one\" twice"
```

`canonicalizeSetIntentRequest()` now applies the **reader's own policy** at the write
boundary: an *equivalent* duplicate (same identity, same oracle **and** predicate) is
canonicalised to one entry, and a *conflicting* duplicate is **refused before anything
is written**. Final: equivalent → `written=true`, canonical `[O1]` (not invalid);
conflicting → `written=false`, canonical `absent`.

### 1.4 F34 — the authoritative namespace, strengthened beyond the predecessor

The predecessor inferred from the *generator's* id format that `<base>.o<16hex>` was
grammar-excluded. I17 exercises the **actual admission boundary**: that identity is
**ADMITTED** (`{"admitted":true}`), and exact ownership nevertheless holds — distinct
intent paths, the base records only its own obligation, the suffix session only its
own, and the base still restores successfully beside a live neighbouring suffix
identity. Generated ids remain `Date.now()_nanoid(5)`; the two claims are kept apart.

### 1.5 F35 — commitment failure and persisted state

I19 (D13 strengthened) refuses with the incumbent classification
`... could not be committed (commit_failed)` and then reads the **authoritative** state
from disk rather than inferring it from the disposed binding: intent `[O1,O2]`, records
`[O1]`, sidecar holding **only `root`** — the commitment genuinely did not happen while
the whole contract is already durable; the subset restore is refused. I20 (D14)
observes the persisted committed item *before* restoring, then refuses subset and
no-input restore, admits the complete set, and admits a **repeat** with an identical
committed population (idempotent). The inaccurate predecessor comment about the
**second and later** authorization-record boundary was corrected in production source:
at `index === 1` the earlier obligations are already recorded **and committed**, which
is exactly why a weaker restore must be refused.

### 1.6 What was NOT executed, and why that is reported rather than substituted

**I18 / D12 — a genuine kernel TRANSITION refusal — NOT_EXECUTED.** The ACT forbids
substituting a precommit callback exception, an authorization-record write failure, a
ledger persistence failure (that is I19), or a malformed test-only kernel response. No
authorized public seam was located that makes a coordinator/kernel transition return a
genuine classified refusal *after* a successful durable authorization; the two seams
available to this suite are precisely those forbidden substitutes. The blocker is
retained — the same bounded gap the predecessor recorded (DAC-G10 PARTIAL) — and **no
pass is claimed**. This is why the disposition is **D2**, not D1: the acceptance block
requires `DIH_MANDATORY_GATES_PASS=17/17` and the delivered roster is **15/17 PASS,
1 PARTIAL, 1 NOT_EXECUTED**.

## 2. Corrections delivered (production)

1. `durableLedgerExecutableObligationIds()` + union into `requiredObligations`
   (`session-host.ts`) — F29.
2. `syncDirectoryDurably()` after the rename, unique per-attempt temporary name, and
   `TWL_SET_INTENT_DURABILITY_CONTRACT`
   (`product-executable-obligation-selection.ts`) — F30/F32.
3. `canonicalizeSetIntentRequest()` — duplicate canonicalisation and conflicting-
   duplicate refusal (same file) — F33.
4. Correction of the inaccurate second-boundary comment (`session-host.ts`) — I20.

No second ledger, no parallel verifier registry, no general-purpose transaction
system, no competing settlement authority, and no completion authority was
reimplemented.

## 3. Verification identity

Baseline (entry, before any production change) **9 suites / 126 tests / 126 passed**;
final **13 files / 158 tests / 158 passed**, of which the incumbent 9 suites still
contribute exactly **126** and the **32** new witnesses contribute
12 (durable-intent) + 9 (intent-loss) + 8 (writer-reader) + 3 (namespace-commitment).
`NEW_FOCUSED_REGRESSIONS=0`. Canonical typecheck (`bun run check-types`: protos →
`tsc --noEmit` → vscode-compat → webview-ui) exited **0** on the final formatted state.
Formatting is the repository's own (`biome check --write`), applied and then
re-verified by re-executing the suites.
