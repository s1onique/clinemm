# W2 — independent lemma-by-lemma premise / vacuity and source audit

ACT: ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C3-EXECUTABLE-QUALIFICATION-CLOSURE-01
Frozen proof: `tools/formal-verification/verification/rp18.persistent-private-tmp-projection.dfy`
sha256 `29db4bb92f881901123bc526ebfe099d0c2f27e49d6f4823e112560b45944e01`
Toolchain: Dafny 4.11.0, Z3 4.16.0, Node v22.22.3 (pinned dev shell, reproduced in W2).

Executed commands (raw output in `dafny-verify.out`, `dafny-audit.out`):
- `dafny verify <proof>` -> exit 0, **35 verified, 0 errors**.
- `dafny audit <proof>` -> exit 0, **0 findings**, and the auditor itself printed
  `Dafny program verifier did not attempt verification`. So the audit is a REPORT
  of surface constructs (no `assume`/`axiom`/bodyless/external-contract findings)
  and is NOT a proof of adequacy. The lemma-by-lemma reasoning below is an
  INDEPENDENT audit, not the auditor's output.

Input closure: the model has NO `include`/`import`; the closure is the single
committed file. Classes below distinguish (T) theorem proved in this file,
(S) production source observation at the repaired boundary, and (X) executed
correspondence witness.

---

## F01 — exact fixed singleton added iff strict true + Darwin + exact canonical identity

Statement (T): `Project(base, rawFlag, platform, resolved)` returns
`base + {FIXED}` iff `rawFlag == VLiteralTrue` AND `platform == "darwin"` AND
`resolved == "/private/tmp"`; otherwise it returns `base` unchanged.

Proof anchors: `Project_Unchanged_When_NotGranted`, `Project_Union_When_Granted`,
`Project_Introduces_No_Other_Root` (`<= base + {FIXED}`),
`Project_Preserves_Base` (`base <= Project(...)`), `NoGrant_NoFixedRoot`,
`NonMacOS_NoFixedRoot`, `MismatchedIdentity_NoFixedRoot`,
`Projection_Exact_Contract`.

- Positive witness (X): E14 explicit-`true` UI payload -> durable `true` ->
  `roots()` contains `/private/tmp`; E08 CLI explicit `true`.
- Adverse witnesses (X): E14 non-boolean `"true"` decoded strictly to `false`;
  incumbent P04 mismatched/failed/null identity adds nothing;
  `temporaryExternalPathAuthorities.test.ts` 64/64 covers the strict decoder.
- Mutants: M07 (truthiness/default-on instead of literal `true`), M08 (remove the
  canonical identity guard).
- Enforced source (S): `isPersistentPrivateTmpGrantEnabled` (`rawValue === true`),
  the platform + identity guards in `projectPersistentPrivateTmpCanonicalRoots`
  (`apps/vscode/src/shared/storage/temporaryExternalPathAuthorities.ts`).
- Premise boundary: filesystem resolution of `"/private/tmp"` is a production/OS
  premise (NOT proved here); `Project` takes the resolved identity as a parameter.
  `Project_Introduces_No_Other_Root` is `<=`, so a timed lease may independently
  contribute the fixed root — the claim is "this feature introduces nothing new".
- Vacuity: NOT vacuous — `IsWellFormedTrueGrant(VLiteralTrue)` is satisfiable and
  `Project_Union_When_Granted` instantiates it.

---

## F02 — timed-filter conservation at distinct times under explicit premises

Statement (T): `TempEntryActive(expiry, now) == (now < expiry && expiry <=
now + 24h)`. `F02_Persistent_Singleton_Persists_Across_Clock_Advance` relates
DISTINCT terms at `t1 <= t2`: the singleton is in `RootsAt(...,t1)` and in
`RootsAt(...,t2)`, and `RootsAt == TimedRootsAt + {FIXED}` at each reading.

Ceiling / time premise (T, audited): `F02_Timed_Contribution_Shrinks` carries the
explicit premise `forall l | active at t2 :: l.expiry <= t1 + 24h`. The model's
own comment records that Dafny FOUND the counterexample to the omitted premise: a
lease with `expiry > t1 + 24h` but `expiry <= t2 + 24h` is INACTIVE at `t1`, so
"monotone shrink" is UNCONDITIONAL-FALSE. The premise is therefore load-bearing,
not decorative. No unconditional monotonic shrink is asserted anywhere.

- Boundary (T): `F02_Timed_Drops_At_Expiry` — at `now == expiry` inactive, at
  `now - 1` active (with the unique-path premise so set membership is decided by
  THIS lease). `F02_Timed_Drops_Beyond_Ceiling` — `expiry > now + 24h` dropped
  although in the future.
- Independence (T): `F02_Projection_Conserves_Timed_Contribution`
  (`TimedRootsAt <= RootsAt`). The persistent flag is time-independent
  (`Persistent_FixedRoot_DoesNotExpire`).
- Executed (X): E13 incumbent CORRECTION01 arms — `expiresAt = now + 24h` ACTIVE,
  `now + 24h + 1ms` INACTIVE, `now + 25h`/`+100h` INACTIVE, expiry equality drops;
  `temporaryExternalPathAuthorities.test.ts` boundary arms; E14 independent timed
  row conserved and never converted into a permanent entry.
- Mutants: M10 (PM-RP18-EXPIRY, disable ordinary expiry predicate) and M11
  (disable the ordinary 24h ceiling). NOTE: `TempEntryActive` models the TIMED
  lease predicate; the "24h ceiling" obligations are `TempLease_Ceiling` /
  `F02_Timed_Drops_Beyond_Ceiling` on that same timed predicate.
- Enforced source (S): `filterActiveTemporaryExternalPathEntries` and
  `isWithinTwentyFourHourCeiling` in `temporaryExternalPathAuthorities.ts`.

---

## F03 — authoritative serialized patch conservation

Statement (T): `PublishRepaired(authoritative, patch) == authoritative + patch`
(only patch keys applied). `FlagOf` keeps THREE-WAY distinct: `VLiteralTrue` /
`VLiteralFalse` / `VAbsent` — absence is never conflated with `false`.

- `F03_Repaired_Preserves_Authoritative_Flag`: a patch not mentioning the flag
  preserves the authoritative flag in all three categories.
- `F03_Repaired_Preserves_Unrelated_Key`: unrelated committed keys survive.
- Counterexample (T) to the incumbent stale overwrite:
  `F03_Incumbent_CachedOverwrite_Resurrects` — `PublishIncumbent(staleLocalDoc)`
  resurrects `VLiteralTrue` while `PublishRepaired` does not (formal pair M01/E01).
- Sequence (T): `F03_UnrelatedSequence_CannotRestoreGrant` — after the committed
  authority is false/absent, a sequence of unrelated patches cannot restore
  granted authority. `F03_ExplicitFalse_Revokes_And_ExplicitTrue_Regrants` — the
  next EXPLICIT committed true is the only way back.
- Premises (production-owned, explicitly bounded, S): SUPPORTED WRITERS — every
  active writer publishes through the repaired protocol; a legacy whole-document
  writer is an explicit UNSUPPORTED mixed-version premise (no compatibility claim).
  LINEARIZATION — the bounded `O_CREAT|O_EXCL` sibling lock admits at most one
  writer into the read-modify-publish critical section, so committed order is
  lock-acquisition order. Both are SOURCE observations at
  `ClineFileStorage.acquirePublicationLock` / `setBatch`, not theorems.
- Executed (X): E01/E02 (C1 suite), E03 two-process barrier, E04 stale queued
  flush, E08 unrelated-key conservation, cross-instance 13/13.
- Mutants: M01, M02, M03, M06 (rollback arm) target F03.

---

## F04 — acknowledgement bound to a corresponding actual successful publication

Statement (T): `Outcome = AckCommitted(committed) | AckFailed(prior)`;
`ConfirmedFlag` derives ONLY from the committed document.

- `F04_FailedEnable_Is_Not_A_Grant`, `F04_FailedDisable_Does_Not_Claim_Revocation`,
  `F04_Confirmed_Never_Substitutes_Intent`,
  `F04_Failure_Leaves_Committed_Authority_Unchanged`,
  `F04_Committed_Is_Acknowledged_As_Committed`.
- No hidden replay (T): `F04_Failed_Intent_Is_Not_Replayed` —
  `PendingAfterFailure(pending, failedKeys) == pending - failedKeys`, so the flag
  key is not pending after a failure.
- Premises (production-owned): durability is the COMMITTED backing-file state (no
  OS crash / power-loss claim); a competing writer's commit is never rolled back
  by our reconciliation (the reconciler writes only its own cache).
- Enforced source (S): `ClineFileStorage.setBatch` (throws
  `DurablePublicationError`, reconciles the cache on failure, publishes under the
  lock); `StateManager.persistGlobalStateBatch` (awaits `setBatch`, on failure
  calls `reconcileGlobalStateAfterFailedPublication` and rethrows);
  `StateManager.reconcileGlobalStateAfterFailedPublication` (deletes each
  attempted key from `pendingGlobalState`, reconciles the cache to the
  AUTHORITATIVE document, drops the key when the document is unreadable);
  `updateSettings.ts:391-412` and `updateSettingsCli.ts:293-310` (await
  `flushPendingState` and rethrow — never acknowledge from the cache).
- Executed (X): E05 both directions (C1 suite, `chflags uchg` publication-only
  fault with a reached-publication discriminator, rotated back in `finally`),
  E06 failed enable + failed disable + truthful unknown + no replay + no stale
  rollback of a competing commit, E08 CLI error arm, E07 adverse.
- Mutants: M04 (swallow publication failure), M05 (ack before the durable
  boundary), M06 (retain failed intent for replay) target F04.

---

## F05 — same captured roots through evidence/admission across await

Statement (T): `Occurrence(capturedRoots)`; `EvidenceRoots(o) == DecisionRoots(o)`
for ONE occurrence, so a durable change landing during the async boundary cannot
split them and there is no mid-occurrence re-read. The NEXT occurrence reads the
latest committed state: `F05_NextOccurrence_Sees_Disable` yields the fixed root in
`RootsAt(..., VLiteralTrue, ...)` and NOT in `RootsAt(..., VLiteralFalse, ...)` /
`RootsAt(..., VAbsent, ...)`.

Independence premise (T, audited): that lemma REQUIRES
`FIXED !in TimedRootsAt(leases, now)`. The model's own comment records that Dafny
FOUND this: an independent TIMED lease can grant the same path, so "absent after a
disable" holds only when no independent timed/workspace authority contributes it.
That is exactly the production contract (the persistent grant and the timed list
are independent). The counterexample to the omitted premise is an independent
timed lease over `/private/tmp`. `F05_UnrelatedPatch_DoesNotResurrect` adds the
same premise.

Containment is NOT final authorization (premise boundary, S): the model does NOT
claim a containment fact authorizes. `buildPathAuthorityEvidence` is a pure
containment-fact producer; hard-deny / Seatbelt / sensitive-file / write /
network / SSH composition is the incumbent policy layer (witness P05). The
model's own header lists single-durable-file-read per occurrence, canonical
identity resolution and the resolution/use filesystem race as production/OS
premises NOT proved.

- Executed (X): E07 composed seam (UI payload -> ingress -> durable ->
  reconstructed consumer at injected +30d -> `buildPathAuthorityEvidence`
  containment of an eligible `/private/tmp` read), E11/P06 two isolated consumers
  see the disable on the next occurrence with an independent timed grant still
  honoured, E12/P07 + CORRECTION05 single-snapshot witness.
- Mutants: M09 (ignore durable false on the next occurrence), M12 (reread roots
  across the await), M14 (mere containment treated as final authorization).

---

## Honest classification

- Theorem: F01–F05 lemma statements above, proved by Dafny 4.11.0 (35 verified,
  0 errors) in the single self-contained file.
- Source observation (NOT proved): lock linearization, supported-writer set,
  single backing-file read, canonical identity resolution, durability of committed
  bytes (no crash/power-loss), downstream policy composition.
- Executed correspondence: the E-row witnesses listed against each F-row.
- No `assume`, no `axiom`, no bodyless function, no `verify false` (auditor 0
  findings). No reflexivity-only obligation remains: C1 retired the predecessor's
  `X == X` / `P <==> P` lemmas and replaced them with distinct-term obligations.


