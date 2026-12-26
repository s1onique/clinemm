# ACT-CLINEMM-EAC-TOCA-C5-C3-C8-RESUME-IDENTITY-FIXTURE-AND-CANONICAL-CORRESPONDENCE-CLOSURE-01 — TERMINAL REPORT

Disposition: **D1 — EAC_TOCA_C5_C3_C8_FIXTURE_IDENTITY_AND_CANONICAL_CORRESPONDENCE_SOURCE_QUALIFIED**

| Delta | Value |
| --- | --- |
| PRODUCTION_DELTA | NONE |
| FORMAL_MODEL_DELTA | NONE |
| GATE_DELTA | NONE |

## 1. Subject identity

| Role | Commit | Tree |
| --- | --- | --- |
| ACT-drafting reference HEAD | `1f77557a4b54539e822c9fe0039a16ddd35e895d` | `e6dd6124df92cf9cbc6dbc0fdf4ab5b42b2bf68e` |
| Actual C8 ENTRY_HEAD | `934cf17ba21ba1de99c47cef3a90a72c33248b5c` | — |
| QUALIFYING_HEAD (fixture-only correction) | `ae0ca7a57e5e868f05be8aac7753b67dfca219f1` | `be71f4387f172fb914bdb48e65f873a4f775e495` |
| Historical C7 evidence commit | `82e76a772ee253fdb5ba21c2f52425d10bd19eee` | — |

**Entry difference explained (admissible, no subject drift).** While C8 executed, `main` advanced
concurrently from the ACT-drafting reference `1f77557a` to `934cf17ba`
(`qual(espc03c1-c9): P06 finite mixed-trajectory containment proof + parent model population 99`,
preceded by `f6419fcf5 evidence(espc03c1-c8): W1 R23 completeness probe, minimal guarded repair,
ablation record`). `git merge-base --is-ancestor 1f77557a 934cf17ba` = ANCESTOR_YES — a
fast-forward descendant, not a divergent branch. The advance touched **no** C8 protected path.
Not one of the twelve ACT reference SHA-256 paths changed, so the TOCA handoff contract, the
exact roster and every frozen digest are conserved on entry. The advance was **not** amended.

`git diff --name-status 934cf17ba..ae0ca7a5` = `M apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts` **only** (42 insertions, 18 deletions). No production,
formal-model, registry, config or gate change.

## 2. Frozen reference byte identities (verified on entry)

All twelve measured exactly equal to the ACT reference values: BRIDGE `b9493284…ba04d`
(qualified `4fa4a477…77c21`), `sdk-followup-coordinator.ts` `7039c36a…163b`,
`sdk-session-lifecycle.ts` `1a90cd36…1f33`, `vitest.config.c5c3c1.ts` `26840fb8…d169`,
`tsconfig.c5c3c1.json` `5b5bf315…b221`, `vtk_toca.committed-handoff-settlement.dfy`
`c9b8ec06…7d17d`, `.formal-verify.ts` `dae76d85…536a`, `.mutants.ts` `e429ccec…437f`,
`.correspondence.ts` `355e1d01…a6f2`, `.case-index.ts` `2b9aed25…996d`, `gate/kernels.ts`
`df9d93cd…af90e`, `gate/vtk-qualify.ts` `7c102176…0ebf`.

Custody: branch `main`, origin `git@github.com:s1onique/clinemm.git`, clean
`git status --porcelain -uall`, no merge/cherry-pick/revert/rebase markers, two pre-existing
stashes preserved (`stash@{0} daf01-wip`, `stash@{1} WIP b2bf0c6c1`), fifteen pre-existing
prunable worktrees preserved. No fetch/reset/switch/clean was performed.

## 3. W0 — RED reproduced (W0.2)

Toolchain: pinned `nix develop path:./tools/formal-verification` → Dafny 4.11.0
(`/nix/store/n51w75qr…-Dafny-4.11.0/bin/dafny`), Z3 4.16.0 (`z3 4.16.0 - 64 bit`), node
v22.22.3. The nix fetcher cache under `~/.cache/nix` was read-only, so `XDG_CACHE_HOME` was
redirected to a writable invocation-owned dir — no PATH broadening, no alternate toolchain.
Incumbent Bun launcher from `~/.bun/bin`.

Command: `nix develop path:./tools/formal-verification --command env TOCA_EVIDENCE_OUT=<fresh dir>
bun tools/formal-verification/verification/vtk_toca.committed-handoff.correspondence.ts`.

| Run | On | Exit | Result |
| --- | --- | --- | --- |
| RED 1 | `1f77557a` (drafting reference) | 1 | `w0-red-entry/` — 13 failures |
| RED 2 | `934cf17ba` (actual entry, pre-fix BRIDGE restored from it) | 1 | `w0-red-actual-entry/` — identical 13 failures |

Both runs: `VTK_TOCA_HANDOFF_CORRESPONDENCE=FAIL (13 failure(s))`; BRIDGE non-zero exit 1; the
same three required-witness failures (F1, F2, F3) and the same **exactly nine**
`REQUIRED_ROW_NOT_ESTABLISHED` rows — **L05, L06, R05, R06, D01, D07, D09, Q05, Q08** (the
diagnosed dependent set; no additional unexplained RED).

`bridge-vitest.json` (both runs): `numTotalTests` 23, `numPassedTests` 20, `numFailedTests` 3,
pending 0, todo 0, skipped 0; all three failures' first `failureMessage` is
`AssertionError: expected undefined to be defined` — the `expect(resumedSendPromise).toBeDefined()`
dispatch-presence assertion.

Causal diagnosis confirmed from source: `SdkSessionLifecycle.getActiveSession()` returns
`this.activeSession` (identity persists until a real replacement), while the three fixtures
returned a fresh object literal per read; the OPD-01-C9-C2 current-operation identity fence at
`sdk-followup-coordinator.ts:283–290` (`liveSession !== activeSession`) therefore correctly
abandoned a resume that was never superseded. The fixture made a non-replacement look like a
replacement. The ESPC-semantic-drift hypothesis is not the demonstrated failure boundary.

## 4. W1 — bounded fixture-only correction

Exactly three Resume-coordinator fixture blocks amended (was lines 2656 / 3236 / 5797). Each now
allocates one per-case object outside the accessor closure and returns it by reference:

```ts
const resumedActiveSession = {
    sessionId: SESSION_ID,
    sdkHost: resumedHost,
    isRunning: false,
    unsubscribe: () => {},
}
// inside the existing sessions adapter:
getActiveSession: () => resumedActiveSession,
```

Preserved: `onFollowUpAbandoned: () => {}`, the real call-through `fireAndForgetSend` assignment,
actual `resumedHost.send` → `f.host.runTurn`, the operator prompt, the real production
`askResponse`, and **every** incumbent dispatch / commit / owner / exhaustion / late-handoff
assertion after Resume. No permissive cast, threshold, cardinality, skip, retry, timeout or title
changed. The fourth `getActiveSession` literal (general event coordinator fixture, line 719) was
**not** touched. No `onTrustedTaskActivation` rewiring was needed.

### Three-case matrix

| Witness | RED (baseline) | GREEN (corrected) | Ablation | Restore (byte-exact) |
| --- | --- | --- | --- | --- |
| F1 `L05/L06/R05: authorized operator intervention after bounded recovery exhaustion …` | FAIL `expected undefined to be defined` | PASS | FAIL (same assertion) | PASS |
| F2 `W1/W3 REAL SessionRuntime lifecycle: exhaustion stays authoritative after activeRuntime release …` | FAIL `expected undefined to be defined` | PASS | FAIL (same assertion) | PASS |
| F3 `R06 pause lifecycle: through the real SessionRuntime an owned outstanding terminal obligation J …` | FAIL `expected undefined to be defined` | PASS | FAIL (same assertion) | PASS |

Focused selector `--testNamePattern='L05/L06/R05: authorized operator intervention|W1/W3 REAL
SessionRuntime lifecycle: exhaustion stays authoritative|R06 pause lifecycle:'` selected
**exactly** the three original identities (23 collected, 3 passed, 20 skipped by the pattern).

| Step | Exit | Report |
| --- | --- | --- |
| Focused GREEN | 0 | `w1/c8-green-focus.json` (23 total, 3 passed, 0 failed) |
| Necessity ablation | 1 | `w1/c8-ablation.json` (23 total, 0 passed, 3 failed) |
| Restore (SHA-256 back to `4fa4a477…77c21`) | 0 | `w1/c8-restored.json` (23 total, 3 passed, 0 failed) |

### Mandatory real-replacement negative control (incumbent OPD C9-C2 W3-X)

`bun x vitest run --config vitest.config.opd01c9c2.ts
src/sdk/__tests__/opd01c9c2.resume-owner-correspondence.test.ts
--testNamePattern='X: a resume abandoned during mention resolution'` → exit 0,
`w1/c8-xcontrol.json` numTotalTests 6 / numPassedTests 1 / numFailedTests 0; the exact title
**`X: a resume abandoned during mention resolution leaves the newer owner/phase/seq/dispatch
intact`** PASSED (not an empty filtered suite). No OPD file modified.

## 5. W2 — mandatory scoped canonical qualification (fresh)

Single invocation on the committed subject `ae0ca7a5`:

```
nix develop path:./tools/formal-verification --command env \
  TOCA_HANDOFF_RUN_OUT=$RUN/gates TOCA_HANDOFF_RECEIPT_OUT=$RUN/target-receipt.txt \
  bash tools/formal-verification/qualify.sh --adversarial \
  --target toca.committed-handoff-settlement
```

`SCOPED_EXIT=0`. Native `qualify.log`, `target-receipt.txt` and the three gate producer
directories are sealed under `w2/`. All three registered external producers ran **fresh** in this
same invocation (roster `formal-verify,correspondence,mutation-campaign`).

| Obligation | Outcome | Evidence |
| --- | --- | --- |
| **V** Dafny verification | 147 verified, 0 errors, 0 timeouts, Dafny 4.11.0; frozen dfy SHA-256 `c9b8ec06…7d17d`; 68 required declarations, rows L01–L08 8/8 and R01–R07 7/7 (L01 6/6, L02 4/4, L03 4/4, L04 7/7, L05 17/17, L06 7/7, L07 7/7, L08 9/9, R01–R07 1/1 each); omission control DETECTED | `w2/formal-verify/formal-verify-receipt.txt` |
| **A** audit | `AUDIT_FINDINGS=0`, `NO_BYPASS_STATIC_SCAN=CLEAN`; `CONTROL_NONZERO_AUDIT=DETECTED`, `CONTROL_SPAWN_ERROR=DETECTED`, `CONTROL_WRONG_VERSION=REJECTED`, `CONTROL_OMITTED_REQUIRED_DECLARATION=DETECTED` | same receipt |
| **M** semantic mutation | `MUTANTS_KILLED=8/8` (M01–M08), `GATE_CONTROLS_DETECTED=4/4` (G01–G04), positive control verifies | `w2/mutation-campaign/` (8 mutant logs + receipt + `positive-control-verify.log`) |
| **C** executable correspondence | bridge **23/23** passed, 0 failed, 0 skipped; `BRIDGE_EXIT=0`; `TYPECHECK_EXIT=0`; `WITNESS_IN_PROGRAM=YES`; `ROWS_ESTABLISHED` = all **30** rows, `ROWS_NOT_ESTABLISHED=NONE`; `BRIDGE_SHA256=4fa4a477…77c21` | `w2/correspondence/` (JSON, typecheck, inclusion, receipt) |
| **Result** | `VTK_CANONICAL_QUALIFICATION=PASS`, `VTK_TOCA_HANDOFF_TARGET_ID=toca.committed-handoff-settlement`, `TOCA_HANDOFF_MODE=adversarial`, `TOCA_HANDOFF_VERIFIED=147`, three external gates `EXECUTED` with `_EXIT=0` (receipt digests `4061f7f5…`, `2447b699…`, `1e2551e8…`); final line `TOCA_HANDOFF_QUALIFICATION_VERDICT=PASS` | `w2/target-receipt.txt`, `w2/qualify.log` |

All `TOCA_HANDOFF_BIND` digests agree with the committed bytes. The incumbent handwritten model is
unchanged; correspondence is established through the executed real composed witnesses and the
case-index producer, not a compiled Dafny oracle. No second model, harness, comparator, state
machine or dedicated testbed was created; no qualification code was amended; no OPD admission
manifest rebind was made.

## 6. W3 — short gates on the committed subject

| Gate | Command | Exit | Result |
| --- | --- | --- | --- |
| repository-hygiene | `bun run verify:repository-hygiene` | 0 | `repository-root hygiene gate PASS: 28221 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths` — `w3/c8-hygiene.log` |
| extension-typecheck | `cd apps/vscode && bun run check-types` | 0 | protos + `tsc --noEmit` + compat + webview clean — `w3/c8-typecheck.log` |
| focused Biome lint of BRIDGE | incumbent `biome lint --config-path ./biome.jsonc --no-errors-on-unmatched --files-ignore-unknown=true --diagnostic-level=error <BRIDGE>`, cwd `apps/vscode` | 0 | `Checked 1 file in 260ms. No fixes applied.` — no ACT-introduced diagnostics — `w3/c8-biome.log` |

The typecheck's proto regeneration produced **no** tracked delta (`git status` clean afterwards).
The canonical correspondence producer's own semantic bridge typecheck and inclusion proof are
separate and mandatory (see W2/C) and are not conflated with extension-typecheck.

## 7. Evidence seal

All raw evidence was copied from invocation-owned temp output into this ACT-owned directory and is
sealed by `SHA256SUMS` (verify with `shasum -a 256 -c SHA256SUMS` from this directory). No host
session evidence directory was listed, probed or written. No user secret or environment dump is
included. Historical bundles were not overwritten. Final head/tree of the evidence-only successor
are recorded externally (no self-referential predicted hash).

## 8. Scope of this closure

This ACT closes **only** the retained-object fixture integration defect and re-establishes the
registered TOCA committed-handoff qualification on the corrected subject.

- `UNSCOPED_ADVERSARIAL=NOT_EXECUTED_IN_C8`
- `PACKAGING=OPERATOR_OWNED_NOT_EXECUTED`
- `ARTIFACT=UNBOUND`
- `LIVE=NOT_OBSERVED`
- `MODEL_SELECTION=NOT_EXECUTED`
- `NATIVE_ENFORCEMENT=NOT_EXECUTED`
- `UX_IMPROVEMENT=UNMEASURED`

C7 historical D2 and any independent remaining OPD / ESPC / Q01–Q13 / live prerequisites are
preserved. A scoped PASS is neither a full dogfood preflight PASS nor a release receipt. No
automatic successor ACT is launched.
