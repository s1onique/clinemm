# ACT-CLINEMM-DHP-03-02-C1 — reference conservation correspondence closure

Terminal disposition: **D1 DHP03_02_C1_CONSERVATION_CORRESPONDENCE_CLOSED** (scope: reconstructed-service /
real production seam, not live).

Parent: `ACT-CLINEMM-DHP-03-02-DURABLE-TOOL-RESULT-REFERENCE-RECOVERY-01` (D1). Purpose: close the bounded
formal-to-production correspondence discrepancy flagged in the parent's review, with one bounded repair only
where the real seam required it.

## W0 — admission and custody

- ENTRY_HEAD `a807d2bd635de401ba750812071082abdec465d9` / ENTRY_TREE
  `93989635e3f2259adedef6aee60f20100d1e4e78`, branch `main`, tracked/staged worktree CLEAN, no active Git
  mutation; protected stash `stash@{0}` (`SEP01-baseline-vscode`) and foreign prunable worktrees preserved
  (`raw/w0-custody.txt`).
- Parent evidence roots verified: DHP-03-02 **21/21 OK**, DHP-03-01 **10/10 OK**, DHP-02-C6 **16/16 OK**;
  frozen C6 canonical snapshot SHA-256 `88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a`.
- Parent production/proof/witness bytes conserved (not modified).

## W1 — bounded real-seam discriminator (fresh RED)

Fixture `sdk/packages/core/src/session/services/dhp0302c1.correspondence-boundary.test.ts` drives the real
`ToolResultCache` / `toolResultReferenceId` / `prepareToolResultRecovery` seam with deterministic harmless
synthetic content and a real provider in the production shape.

Pre-repair observed **3 failed | 1 passed (4)** (`raw/w1-red-pre-repair-observed.log`):

| ID | Finding |
|---|---|
| A1 | Projection emitted the resident reference bound to `(t1, A)` when asked about `(t1, B)` — production selected a resident reference by `tool_use_id` alone while the model requires the full `Reference(owner, toolUseId, content)` binding. |
| A2 | (passed) A reference derived for the unretained queried binding is refused by the existing read interface. |
| B1 | After the authoritative retained set dropped the occurrence, the stale resident copy still projected a reference and still resolved. |
| B2 | A stored-but-uncommitted occurrence was projected as durably recoverable. |

Source discrepancy established: (i) identity/projection — the resident fast path was less specific than the
modelled occurrence identity and the comparator reduced the notice to a boolean; (ii) lifetime/publication — the
model synchronised authoritative removal with resident invalidation while the adapter performed cache cleanup
itself instead of the production transition. The pre-edit historical RED transcript of the parent contract is
absent; the fresh RED above is the receipt for the newly identified defect only.

## W2 — one bounded repair + formal correspondence closure

Repair (one file, `sdk/packages/core/src/session/services/tool-result-cache.ts`):

- resident references and cached entries carry the occurrence `bindingId` issued at `store()`;
- `uriForResult` requires the queried occurrence identity (session, `tool_use_id`, canonical content) and
  exactly one authoritative canonical occurrence match; a cache with no canonical occurrence authority makes no
  durable notice claim;
- `read()` serves a resident copy only while its occurrence binding is still authoritatively retained;
- structured (non-durable) resident references and in-memory-only caches keep incumbent in-lifetime behaviour;
  canonical storage, bounded cache, result policy, owning-session authority, stale/unavailable behaviour and
  producer count conservation are preserved.

Post-repair: discriminator **4/4**, parent witness **7/7** (R1–R8 conserved; same reference re-entry, exact range
digest, producer count 1 → 1), incumbent suites **36/36**, necessity ablation **PASS**.

Formal closure (`tools/formal-verification/verification/dhp0302.durable-reference.model.dfy` +
`dhp0302.correspondence-harness.dfy`, Dafny 4.11.0): **65 verified / 0 errors / 0 warnings**
(`raw/dafny-verify-standalone.log`).

- Model refined to the actual supported transitions: `WellFormed` now permits stale resident entries
  (production does not eagerly clean the cache on authoritative removal); `ResidentHit` / `ResidentResolution`
  filter by authoritative retention; `RemoveAuthoritative` no longer filters resident entries;
  `NoticeDecisionOf` names the exact occurrence target; F1/F4/F5 notice lemmas prove exact target,
  retention-only notice and content conservation; non-vacuity extended with reachable stale-resident and
  different-content-query states.
- Explicit remaining environmental assumption A4: the boundary between the retained transcript set and an
  acknowledged durable save is NOT modelled; it is established (with limits) by the real-seam persistence tests
  R1/R2/R8.

Executed correspondence: runner `dhp0302.formal-correspondence.ts` — `DHP0302_CORRESPONDENCE=PASS`,
`VERIFIED_COUNT=65`, `ORACLE_ROWS=20`, `VITEST_TOTAL=6`, `VITEST_PASSED=6`, `VITEST_FAILED=0`,
`VITEST_SKIPPED=0` (`raw/formal-correspondence/`).

- Roster: parent 17 rows retained as regression + 3 decision-critical rows (`RESIDENT_DIFFERENT_CONTENT`,
  `RESIDENT_REMOVED_AUTHORITATIVE`, `RESIDENT_UNCOMMITTED`); **20 matched, 0 missing, 0 mismatched**.
- Notice comparison checks the **exact occurrence-bound target** (`notice_target`). Justified normalisation: the
  emitted reference id is mapped to the declared occurrence whose derived identity
  `toolResultReferenceId(owner, toolUseId, content)` equals it; anything else is `unmapped_reference`.
- Transition honesty: the adapter no longer performs cache cleanup on `remove`; it mutates only the
  authoritative retained set. Production refinement of publish/reconstruct/evict/remove is established by the
  real-seam witness R1/R2/R5/R8 and the W1 discriminator B1/B2, not by adapter-side cleanup.
- Negative controls: comparator disagreement, equal-content non-aliasing, absent-retention unavailability,
  wrong notice target with the same availability boolean, and wrong availability for the three boundary rows.

## Gates and baseline diagnostics

- `verify:repository-hygiene`: PASS (`raw/gate-repository-hygiene.log`).
- Extension typecheck `cd apps/vscode && bun run check-types`: EXIT=0 (`raw/gate-extension-typecheck.log`).
- Core `tsc -p tsconfig.dev.json --noEmit`: EXIT=2 with **60 pre-existing errors**, 0 in ACT files
  (`raw/core-typecheck.log`); baseline unchanged from ENTRY.

## Limits (unobserved runtime boundaries)

Reconstructed-service / real-seam only; no live provider, host, VS Code, OS process restart, power-loss, fsync
or compaction-driven conversation replacement through a public `SessionRuntime` API. Compaction-driven
authoritative removal that bypasses cache clearing is not observed end-to-end; its production refinement rests
on the canonical occurrence provider consulted by the repaired decision seam.

Reopen condition: a supported public transition that drops a retained occurrence without updating the canonical
occurrence authority, or a state in which a projected reference cannot be derived from the queried occurrence
identity.

## Files

`subjects.json`, `qualification.json`, `raw/w0-custody.txt`, `raw/w1-red-pre-repair-observed.log`,
`raw/w1-discriminator-green-vitest.log`, `raw/dhp0302-witness-vitest.log`, `raw/incumbent-suites-vitest.log`,
`raw/necessity-ablation.log`, `raw/dafny-verify-standalone.log`, `raw/formal-correspondence/`,
`raw/gate-repository-hygiene.log`, `raw/gate-extension-typecheck.log`, `raw/core-typecheck.log`,
`SHA256SUMS`.

