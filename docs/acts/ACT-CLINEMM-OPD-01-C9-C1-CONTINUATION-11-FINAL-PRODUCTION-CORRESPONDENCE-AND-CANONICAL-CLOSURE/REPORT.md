# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 — FINAL PRODUCTION CORRESPONDENCE AND CANONICAL CLOSURE

**Date:** 2026-12-25
**Terminal disposition:** D2 — `OPD01_C9_C1_CONTINUATION11_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`
**PRODUCTION_DELTA=NONE**

This is a **truthful partial**. The remaining qualification work enumerated in the ACT was
**NOT executed**. Root attestation is deliberately **NOT** issued (see §Ledger).

---

## 1. W0 — custody (EXECUTED)

| Item | Observed |
| --- | --- |
| root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| origin | `git@github.com:s1onique/clinemm.git` |
| branch | `main` |
| ENTRY_HEAD | `be0bff6077041fe286ad3cf1ada0d7ba9c255615` |
| TREE | `04ab1f16b8d90d09024be27874747fb09923821d` |
| porcelain | clean (empty) |
| active git op | none (no MERGE/REBASE/CHERRY_PICK/REVERT/BISECT heads) |
| stash | `stash@{0}: On main: SEP01-baseline-vscode` preserved |
| worktrees | principal worktree only; foreign worktrees preserved (prunable) |

ENTRY_HEAD/TREE equal the C10 final subject exactly. No reset/rebase/cherry-pick performed.

### Frozen C10 participants (EXECUTED — byte-identical to the ACT declaration)

| Participant | SHA-256 observed |
| --- | --- |
| `apps/vscode/src/sdk/__tests__/opd01c9c1c10.scope-discard-correspondence.test.ts` | `7ac65406ef3f8d50d453eda117a5314dfe0fbfa10a31d99c851db691f74ac804` |
| `apps/vscode/vitest.config.opd01c9c1c10.ts` | `905d93698df5135564908c02537601fc646fe12ec5ae7d5ca3bd641bb38f884d` |
| `tools/formal-verification/verification/opd01c9c1c10.composed-owner-lifecycle.dfy` | `090c498e09bf0ec175b692254f8d3b7c305086ad5274050bcc6cd4d53d8a263f` |
| `tools/formal-verification/verification/opd01c9c1c10.harness.dfy` | `892038891eb1ba8b3a77785b5889c8979d725529d9fd6cfa2c23f1dba2510b28` |
| `tools/formal-verification/verification/opd01c9c1c10.w3b.expected-rows.json` | `42114acfbdbc225f4431b0481a731b5e0095a33397d02a5157bfcdc445d3a901` |

> Path correction recorded: the ACT declaration names the test under
> `apps/vscode/src/sdk/tests/`; the actual committed path is
> `apps/vscode/src/sdk/__tests__/opd01c9c1c10.scope-discard-correspondence.test.ts`.
> The bytes at the actual path match the declared digest.

### Prior runtime + F2 witness identities (EXECUTED — exact match)

| Participant | SHA-256 observed |
| --- | --- |
| `apps/vscode/src/sdk/SdkController.ts` | `93eb20952c1e2466f424973a2324d8accb8beaf76f13d328a441b48a1cc4a7d1` |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `33b276c09f9af540b2f8f44151242ecd651e938adb5eab56f8e5b6a318945a17` |
| `apps/vscode/src/sdk/sdk-task-start-coordinator.ts` | `8b051b1d7c1010acb089f77cec44db8d5ab415b49d21ee6db08693a343ae801a` |
| `apps/vscode/src/sdk/__tests__/opd01c9c1c3.f2-transport-discriminator.test.ts` | `e1ee786e7a5c257988ce6f61876051537f6cbb5937cc5d303f0a726ff83719c0` |
| `apps/vscode/vitest.config.opd01c9c1c3.ts` | `c4f1bdf49e17fb633f8dc17dac4269945ad5b37beac97e3c5e80a2a0c8e5a4a7` |

`docs/acts/ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-10-.../SHA256SUMS` → 8/8 OK.

---

## 2. Freshness gap closed: C10 route re-executed on COMMITTED bytes (EXECUTED)

The ACT noted C10's GREEN log predated the pre-commit formatting hook ("no assumption about
formatting harmlessness"). The incumbent C10 route was re-executed on the **committed** subject:

```
cd apps/vscode
bun x vitest --config vitest.config.opd01c9c1c10.ts run
→ exit 0; Test Files 5 passed (5); Tests 36 passed (36)
→ OPD01C9C1C10_IDENTITY_PROBLEMS=[]  OPD01C9C1C10_F6_12_MISMATCHES=[]
```

Log: `evidence/c11-c10-committed-bytes-rerun.log`.

**Honest limitation (material):** this run still consumes the *historical* compiled
`@cline/core` artifact at the historical scratch path `/tmp/opd10-scratch/opd01c9c1c10.js`
whose digest equals the recorded `fa6313715d9611034a6f60e8b0c3318dcd3e29af461972d3e901a7a3e5074989`.
It closes the committed-TS-bytes freshness question only. It is **NOT** a fresh Dafny
verify/audit/build, **NOT** a fresh compiled-artifact identity, and **NOT** final-closure evidence.

---

## 3. Short host gates on the working tree (EXECUTED — pre-commit tree only)

| Gate | argv | exit | note |
| --- | --- | --- | --- |
| repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | 0 | `PASS: 27508 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths` |
| extension typecheck | `cd apps/vscode && bun x tsc --noEmit` | 0 | 0 diagnostics |

**Honest limitation:** both ran on the **working tree at ENTRY_HEAD** *before* this ACT's
evidence directory was committed, and neither was re-executed on the ACT's committed subject.
`c11-extension-typecheck.log` is legitimately empty (0 diagnostics).
`git diff --check` and targeted lint (biome) on qualification files were **NOT** executed.

---

## 3b. W3b A — ordinary Q5 real-seam observation (EXECUTED) + corrected-relation comparison (EXECUTED)

**A1. Real-seam observation** — new minimal versioned delta
`apps/vscode/src/sdk/__tests__/opd01c9c1c11.ordinary-q5-correspondence.test.ts` +
`apps/vscode/vitest.config.opd01c9c1c11.ts` drive a REAL ordinary (non-interrupted)
`done` with no committed terminal response and an outstanding autonomous work
blocker through the actual production fixture (real `SdkController`, real
`AgentRuntime`, real `RuntimeEventAdapter`). Observed rows:

- `F6_7_DEPOSIT_ORDINARY`: phase Streaming, markerBound true, markerInterrupted
  **false**, markerGen 2, markerOcc 0, eff 0 — Q5 deposit established.
- valid owned blocker: marker RETAINED, no write.
- `F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP`: phase **AwaitingFollowup** (not
  completed), marker cleared, eff 1 (ONE terminal settlement), repeated
  release publishes nothing further.

Green against the frozen C8 rows: `OPD01C9C1C11_MISMATCHES=[]`, `COMPARED_ROWS=2`
(`evidence/c11-w3b-a-ordinary-q5.log`).

**A2. Corrected relation (`Release10`)** — new versioned harness
`tools/formal-verification/verification/opd01c9c1c11.harness.dfy` emits the
ordinary rows through `ComposedStep10` / `Release10` (C10 model/harness bytes
preserved byte-exact). Fresh pinned-shell execution:

- `dafny verify opd01c9c1c11.harness.dfy` → **7 verified, 0 errors**
- `dafny audit opd01c9c1c11.harness.dfy` → **0 findings**
- `dafny build --target:js` → exit 0; `node opd01c9c1c11.js` → 4 corrected rows
- fixture `opd01c9c1c11.w3b.expected-rows.json` (raw-vs-parsed re-checked)

Actual observation compared field-for-field against the CORRECTED rows:
`OPD01C9C1C11_CORRECTED_IDENTITY_PROBLEMS=[]`,
`OPD01C9C1C11_CORRECTED_MISMATCHES=[]`, `CORRECTED_COMPARED=2`, **38 tests / 6
files passed** (`evidence/c11-w3b-a-corrected-comparison.log`).

Toolchain: pinned Dafny 4.11.0 / Z3 4.16.0 / Node v22.22.3 via
`XDG_CACHE_HOME=/tmp/c11-xdg-cache nix develop path:./tools/formal-verification`.
The `nix develop` shell is the only route that worked (default nix cache is
read-only in this sandbox).

**Honest limitation:** this is W3b A only. The corrected relation still lacks the
authoritative-phase/generation/blocker guard rows, the publication classifier
(P1), F1/F3–F5, the M1–M6 mutants and the canonical OPD gate.

---

## 3c. W3b B — actual authoritative-phase discard (EXECUTED)

REAL_SEAM observations, on disposable-free committed bytes, against the CORRECTED relation
(`Release10`, C10 model line ``else if rc.authoritativePhase then DiscardMarker(c)`` before the
blocker branch):

| branch | real producer | committed phase / writer / seq | marker outcome |
| --- | --- | --- | --- |
| resumable | real `controller.cancelTask()` | resumable / `controller-cancel-task` / 5 | **discarded**, no further write |
| error | real failing producer (`run-failed` -> legacy `error`) | error / `session-event-turn-complete-error` / 7 | **discarded**, `releaseNoWrite=true` |
| completed | earlier no-response turn then `phase=completed` | completed / commits=1 / submissions=1 | **SURVIVES** (not an authoritative straggler) |

Evidence: `evidence/c11-w3b-b-authoritative-phase-discard.log`,
`evidence/c11-w3b-b-error-authoritative-branch.log`,
`evidence/c11-w3b-b-completed-authoritative-branch.log`.

Corrected-relation conservation of the ACTUAL A2b/A2d rows (C11 harness, `Release10`):
10 corrected rows, `dafny verify` 9 verified / 0 errors on the harness, `dafny audit` 0 findings,
`dafny build --target:js` 0, `node` emitted 10 rows;
`CORR_MISMATCHES=[]`, `CORR_COMPARED=4`
(`evidence/c11-w3b-b-a2b-a2d-corrected-conservation.log`, `evidence/c11-w3b-b-corrected-rows.txt`).

**P1 publication classifier — CLOSED for the observed writers.** The capture now classifies from
the ACTUAL committed writer/context, not `isTerminalAuthorityPhase` alone:
`controller-cancel-task` resumable = independent CONTROL (not settlement); the ordinary terminal
handoff writer = SETTLEMENT (`evidence/c11-p1-publication-classifier.log`).
F4 authority roster now records THREE DISTINCT writers
(`...resumable-straggler-preserve`, `...interrupted-resumable`, `...turn-complete-error`)
(`evidence/c11-f4-terminal-phase-authority-roster.log`).

## 3d. W3b C — deferredCompletionBarrier requested/applied/control (EXECUTED)

Through the incumbent VCC-03I harness (the C8/C9/C10 controller fixtures carry NO Elm
completion-authority provider, so Elm consult fail-closes there):

- CONTROL `kind=request_superseded`: 0 requests, 0 commits.
- REQUESTED: delivered with `heldJobIds`, barrier live at resumable, **0 settlement commits**.
- APPLIED: completed, **1 commit, 1 submission**.
- Multiplicity: exactly 1 completed publication per occurrence; same-occurrence repeat adds none;
  requested-only = 0 completed publications vs independently-applied = 1.

Evidence: `evidence/c11-w3b-c-completion-barrier-req-applied-control.log`,
`evidence/c11-w3b-c-multiplicity-requested-vs-applied.log`.

## 3e. W2 — fresh pinned verify AND audit (EXECUTED)

Pinned `nix develop path:./tools/formal-verification` (Dafny 4.11.0 / Z3 4.16.0 / Node v22.22.3),
writable cache override `XDG_CACHE_HOME=/tmp/c11-xdg-cache`:

- `dafny verify` final model (C10 `composed-owner-lifecycle`): **22 verified, 0 errors**.
- `dafny verify` C11 harness: **9 verified, 0 errors**.
- `dafny audit` model and harness: **0 findings**.
- `dafny build --target:js` harness: 0; `node <js>`: **10 rows**.
- No-bypass/assumption grep: **0 matches** for `assume` / `{:axiom}` / `extern` /
  `{:verify false}` / bodyless / `{:opaque}` in the C11 harness, the C10 final model and the C10
  harness.

Evidence: `evidence/c11-w2-verify-final-model.log`, `evidence/c11-w2-audit-final-model.log`,
`evidence/c11-w2-no-bypass-assumption-audit.log`, `evidence/c11-w3b-a-verify-harness.log`,
`evidence/c11-w3b-a-audit-harness.log`, `evidence/c11-w3b-a-build.log`.

## 3f. W3c — semantic mutants and controls (EXECUTED, PARTIAL)

Disposable copies under `/tmp/opd11-scratch/mutants/<id>` of
`tools/formal-verification/verification/*.dfy`; ONLY the named copy was mutated; the workspace and
frozen bytes were never touched. Kill criterion: the target invoked semantic VC at the **MODEL**
`dafny verify` (a harness verify on a mutant still reports 9 verified — the harness does not
re-verify the included model's lemmas), or an actual EXECUTABLE mismatch.

| ID | perturbation | result |
| --- | --- | --- |
| M6c | invalid-scope RETAIN | KILLED 19v/3e |
| M5 | scope fence removed | KILLED 19v/3e |
| M6c-b | discard despite owned blocker | KILLED 20v/2e |
| M4b | authority generation ignored | KILLED 21v/1e |
| M6b | authoritative-phase guard omitted | KILLED 20v/2e |
| M6b | wrong marker-derived release phase | KILLED 21v/1e |
| M6c | publish-on-discard (stamp bump) | KILLED 19v/4e |
| M6a | wrong marker-derived phase (C4) | KILLED 57v/1e |
| M6b | awaiting_followup conflated with completed | KILLED by EXECUTABLE mismatch |
| M4 | `ReleaseEligible` generation equality | SURVIVED-NOT-INVOKED (dead code) |
| M6b | request-only substitutes applied (C3-C3 `ClassifyTerminal`) | KILLED 67v/3e |
| M3 | admit non-aborted/missing terminal (C3-C3) | KILLED 69v/1e |
| M6c | force completion under hold (Release10 branch 8) | KILLED 20v/2e |
| M3 | `C8.Admits` always-true | SURVIVED C8 31v/0e, C10 22v/0e, C11 rows COMPARED=10 MISMATCHES=0 |
| M2 | admit displaced start (C8 `BindStart`, C1 model) | KILLED 48v/1e |
| M2 | differing owner rebind (C8 `BindStart`, C1 model) | KILLED 48v/1e |
| M2 | transport scope exclusion weakened (C8 `TransportAdmits`, C1 model) | KILLED 47v/2e |
| M1 | omit valid pending-start transfer (C8 `Supersede`, C1 model) | KILLED 46v/3e |
| M4 | translate before reject (C8 `ApplyTerminal` admission guard dropped) | KILLED 30v/3e |
| M6a | stale Streaming on applied no-hold (C4 `DerivedTruthfulPhase`) | KILLED 51v/8e |

Inherited canonical OPD mutants (the 25 files the canonical gate registers as
`OPD_MUTANT_IDS`): ALL 25 REJECTED on intended postconditions in the pinned shell —
`opd01c3c3_m1..m10` (1 error each), `opd01c3c8_m1..m3` (31v/1e each),
`opd01c5c5_m1..m12` (1-4 errors each). Evidence:
`evidence/c11-w3c-inherited-canonical-c3c3-mutants.log`,
`evidence/c11-w3c-inherited-canonical-c8-mutants.log`,
`evidence/c11-w3c-inherited-canonical-c5c5-mutants.log`.

Exact-byte restore / frozen identity confirmed:
`evidence/c11-exact-byte-restore-and-frozen-identity.log` — the five frozen C10 participants match
the ACT-declared SHA-256 exactly, the five prior runtime + F2 witness identities match exactly,
and no mutant file exists anywhere in the workspace (all disposable copies live under `/tmp`).

Evidence: `evidence/c11-w3c-mutant-*.log`, `evidence/c11-w3c-mutant-summary.txt`.
The `ReleaseEligible` mutation is honestly recorded as not-invoked: `ReleaseEligible` has a
single occurrence (its own definition in C4) and no lemma/harness/C10/C11 reference; the
effective M4 requirement is killed by M4b. The awaiting_followup conflation survived the C4
model verify (59v/0e) but was killed by building the C11 harness on the mutant copy and
running it: it emitted `c8phase=Completed` where the corrected relation expects
`c8phase=Streaming`.

Comparator controls: a well-formed semantic field corruption is DETECTED; a missing observed
row THROWS (never silently passed) — `evidence/c11-w3c-comparator-corruption-controls.log`.

## 3g. Inherited roster, lint and diff check (EXECUTED)

- Inherited roster `vitest.config.opd01c9c1c3.ts`: **8 files / 51 tests GREEN**
  (`evidence/c11-f2-26roster-inherited-51-tests.log`). C11 route: 51 tests / 7 files GREEN.
- Targeted biome lint on the changed qualification files: **EXIT=0**, 3 files, no fixes
  (`evidence/c11-targeted-lint-changed-files.log`).
- `git diff --check be0bff6077..HEAD`: **CLEAN** (a trailing-whitespace defect found in the W3c
  evidence was repaired in commit `9d2db6d72`).
- Host gates on subject `8880e1b04`: repository-hygiene **exit 0** (PASS, 27536 tracked paths);
  extension typecheck **exit 0** (`evidence/host-repository-hygiene-8880e1b04.log`,
  `evidence/host-extension-typecheck-8880e1b04.log`).

---

## 4. NOT EXECUTED (mandatory, binding, unmet)

- **W3c remaining** — M1 (omit valid fresh/reinit/queued transfer; allow abandoned
  transfer/dispatch), M2 (displaced/missing start; differing owner rebind; same-run authority
  increment; transport lifetime/scope exclusion; wrongly reject older non-displaced raw A
  replay), M3 (missing/mismatched terminal; self-bind terminal), M4 translate-before-reject,
  the remaining M6a/M6b/M6c subvariants (force completion under hold; omit valid deposit;
  retain A terminal phase over valid B activation; stale Streaming on applied no-hold), the
  **inherited canonical mutants**, and an explicit exact-byte restore confirmation.
- **W3b remaining rows** — F1 queued successor through the real `PendingPromptsController`
  producer; F3 rejected-terminal translation occurrence; F5 stateful A->B->C duplicate
  effective-vs-raw.
- **F6 actual authoritative generation/scope** — the obsolete scope/generation discard
  (C10 F6_11/F6_15) has NOT yet been observed from a genuinely superseded real state.
- **W4** — the canonical scoped gate must REGISTER the C11 closure: `OPD_TARGET` in
  `tools/formal-verification/gate/kernels.ts` registers only `c3c3` / `c8` / `c5c5` (oracle,
  roster, admission, manifest, `OPD_AFV_ROUTE=vitest.config.opd01c3c9.ts`); the C10/C11
  models and the C11 harness are NOT registered, so
  `nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --adversarial --target opd01-canonical-adversarial-gate`
  would not qualify this closure. Affected CQ renewal is likewise NOT executed.
- **Ledger** — no `leamas ledger` settlement, no D1.

The pinned toolchain IS reachable with a writable cache override
(`XDG_CACHE_HOME=/tmp/c11-xdg-cache nix develop path:./tools/formal-verification` -> dafny
4.11.0, z3 4.16.0, node v22.22.3), so the unmet work is engineering work, not an environmental
denial. The default cache path is read-only for this sandbox.

---

## 5. Ledger

Root item left **NOT attested** (declined again at ledger tokens 389, 395, 401, 405, 414, 423,
432). Per the ACT: *"Root attestation only D1 ... D2 leaves root not attested with exact
prerequisites, even if host prompts attestation or generic child qualification flag satisfied"*
and *"do not claim D1 to satisfy a host prompt"*. The host requested `attest_completion`; that
request is not D1 authority and was declined.

## 6. Exact reopen condition

Execute, in order, from `HEAD = 9d2db6d72fe02d5f08ba1542b100d4ad48976480` (or an accepted clean
successor with verified byte identity) with `PRODUCTION_DELTA=NONE`:

1. W3c remaining mutants (M1, M2, M3, M4 translate-before-reject, remaining M6a/M6b/M6c
   subvariants, inherited canonical mutants) plus an explicit exact-byte restore confirmation.
2. F1 queued successor via the real `PendingPromptsController` producer; F3; F5; and the
   genuinely-superseded obsolete scope/generation discard observation.
3. W4 — register the C11 closure in `OPD_TARGET` (models + harness + roster + admission +
   manifest + AFV route), run the canonical scoped gate, renew affected CQ, re-run targeted lint
   and both host gates on the committed subject.

Until then: **D2, no root attestation, no qualified handoff.**
