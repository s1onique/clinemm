# W2 — Dafny verify + audit renewal and F01–F05 premise/non-vacuity audit (C4)

ACT: ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C4 (qualification only;
no proof, model, production, policy, runner or registration byte changed).

## 1. Actual executed verification and audit

Model: `tools/formal-verification/verification/rp18.persistent-private-tmp-projection.dfy`
sha256 `29db4bb92f881901123bc526ebfe099d0c2f27e49d6f4823e112560b45944e01`
(identical to the C3/C2 anchor and to the W0 frozen baseline).

Toolchain actually observed and used (raw header in `dafny-verify.out` /
`dafny-audit.out`):

| Tool | Observed |
| --- | --- |
| dafny | `dafny --version` → `4.11.0` (host nix store `...-Dafny-4.11.0`) |
| z3 | `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3` → `Z3 version 4.16.0 - 64 bit` (placed on `PATH` for the run) |
| bun / node | `~/.bun/bin/bun` 1.4.4, `/opt/homebrew/bin/node` v26.0.0 (not used by Dafny) |

Recorded commands (cwd = repository root):

- `dafny verify tools/formal-verification/verification/rp18.persistent-private-tmp-projection.dfy`
  → `Dafny program verifier finished with 35 verified, 0 errors`, `VERIFY_EXIT=0`.
- `dafny audit tools/formal-verification/verification/rp18.persistent-private-tmp-projection.dfy`
  → `Dafny auditor completed with 0 findings`, `AUDIT_EXIT=0`.

No skipped definitions, no weakened options, no proof edit. The 35/0 result
reproduces the C3 observation on a verifier **build identity different** from
the C3 store path (`hjbzcay8...` here vs `n51w75qr...` in C3), which is why the
result is re-earned rather than reused.

Lemma/definition inventory actually present in the model (30 named lemmas, 56
top-level declarations), grouped by the frozen property it serves:

- F01: `Project_Preserves_Base`, `Project_Union_When_Granted`,
  `Project_Unchanged_When_NotGranted`, `Project_Introduces_No_Other_Root`,
  `NoGrant_NoFixedRoot`, `NonMacOS_NoFixedRoot`, `MismatchedIdentity_NoFixedRoot`,
  `Projection_Exact_Contract`.
- F02: `TempLease_Ceiling`, `TempLease_ExactBoundary`,
  `F02_Timed_Contribution_Shrinks`, `F02_Timed_Drops_At_Expiry`,
  `F02_Timed_Drops_Beyond_Ceiling`, `F02_Projection_Conserves_Timed_Contribution`,
  `Persistent_FixedRoot_DoesNotExpire`,
  `F02_Persistent_Singleton_Persists_Across_Clock_Advance`.
- F03: `F03_Incumbent_CachedOverwrite_Resurrects` (the counterexample family),
  `F03_Repaired_Preserves_Authoritative_Flag`,
  `F03_Repaired_Preserves_Unrelated_Key`,
  `F03_ExplicitFalse_Revokes_And_ExplicitTrue_Regrants`,
  `F03_UnrelatedSequence_CannotRestoreGrant`.
- F04: `F04_Failure_Leaves_Committed_Authority_Unchanged`,
  `F04_FailedEnable_Is_Not_A_Grant`, `F04_FailedDisable_Does_Not_Claim_Revocation`,
  `F04_Failed_Intent_Is_Not_Replayed`, `F04_Committed_Is_Acknowledged_As_Committed`,
  `F04_Confirmed_Never_Substitutes_Intent`.
- F05: `F05_SameOccurrence_IdenticalRoots`, `F05_NextOccurrence_Sees_Disable`,
  `F05_UnrelatedPatch_DoesNot_Resurrect`.

## 2. Independent premise / non-vacuity audit against the integrated seams

The verifier/auditor result is NOT accepted as sufficient on its own. Each
frozen property was reconciled against the production seam that must supply its
premises, using the executable C4 witnesses (W1) and the incumbent ones.

**F01 — exact fixed singleton iff strict true, Darwin, canonical identity.**
Model: `Project_*`, `NoGrant_*`, `NonMacOS_*`, `MismatchedIdentity_*`.
Runtime premises: `isPersistentPrivateTmpGrantEnabled` (literal `=== true`),
`process.platform === "darwin"`, and `realpathSync("/private/tmp") === CONSTANT`
in `resolveActiveTemporaryExternalCanonicalRootsFromBackingFile`. Non-vacuity:
E14-C4 shows a truthy non-boolean is never persisted as an enable; E07-final
shows the positive arm (ALLOW) and the absent-payload negative (ASK) on the
SAME read, so the F01 conclusion is not trivially true because "nothing is ever
allowed". The `MismatchedIdentity_NoFixedRoot` lemma has no in-harness runtime
equivalent in C4 (a planted `/private/tmp` symlink cannot be created on the
host root) — recorded as an unobservable premise, covered by the isolated
mutant M08 class and the model, not by a live witness.

**F02 — timed-filter conservation, distinct-time behaviour, explicit ceiling
premise, expiry equality/24h boundary and independence.**
Premise made explicit: the 24h ceiling is a POLICY premise
(`MAX_TEMPORARY_EXTERNAL_PATH_HOURS = 24`, enforced at write time by
`validateTemporaryExternalPathAuthorities` and at read time by
`isWithinTwentyFourHourCeiling`), not a theorem of time itself.
Runtime: E13-bound asserts exact `now + 24h` ACTIVE and `now + 24h + 1ms`
INACTIVE **at the final policy**, plus fixed-grant time-independence and that
the timed list never becomes a permanent grant. Canonical T02 (host test)
asserts zero auto-admission for expired/equality/invalid/beyond-ceiling/
nonexistent roots and PASSES at this baseline. Non-vacuity: the positive timed
control in E09-adverse/E11-next admits inside the granted root, so the negative
arms are not vacuous.

**F03 — serialized authoritative patch conservation and non-resurrection.**
Runtime (incumbent, re-run GREEN in the C4 corpus): C1 E01/E02/E03 (two-writer,
two-process barrier lost-update, unrelated queued write) and the C3 E04 arm.
Model counterexample family: `F03_Incumbent_CachedOverwrite_Resurrects`.
C4 adds the wire-presence arm (E08-wire): absence stays absent, explicit false
revokes, explicit true grants, with an independent timed row and an unrelated
key conserved in every arm and in the failure arm — the executable negative of
"absence is not explicit false".

**F04 — acknowledgement tied to committed publication.**
Runtime: E06-host (real awaited `updateSettings` rejection in BOTH directions;
`postStateToWebview` never called = no false success; durable bytes unchanged;
later unrelated flush does not replay), E08-wire failure arm, E14-C4
(confirmed state is what the UI shows, never the desired state). Premise: the
host awaits the real publication boundary (`flushPendingState`), so "committed"
is the durable bytes, not the cache. Non-vacuity: the positive arms
(E07-final/E10) show a successful committed enable reaching an ALLOW verdict.

**F05 — one captured snapshot through evidence and authorization across the
await; next occurrence fresh; independence premise; containment vs final
authorization.**
Runtime: E12-fixed counts exactly ONE durable backing read, taken BEFORE the
awaited evidence boundary, with a REAL independent writer flipping the durable
flag false DURING that await; the occurrence still decides on the pre-await
snapshot and the next invocation reads again and sees the revocation.
Independence premise: E11-next uses a separate workspace root so the only
possible admission is the independent timed lease. Containment vs final
authorization: E10 shows a CONTAINED non-R0 operand that is ASK, i.e.
containment is necessary but never sufficient — hence the M14 class is a
monitor-only (non-theorem) discriminator, NOT a fabricated formal pair.

**M14 classification (honest).** "Mere containment treated as final
authorization" has no model theorem to mutate; it is a production-only
discriminator witnessed by E10 and reported as non-theorem.

## 3. What C4 does NOT claim

- No blanket production proof: the model covers the pure projection/filter
  contracts, not the filesystem, the OS lock, or the process lifecycle.
- No live/installed-extension qualification; all C4 evidence is
  REAL_PRODUCTION_SEAM + SYNTHETIC_REAL isolated fixtures.
- No native CQ acceptance, no strict CURRENT, no accepted receipt.
