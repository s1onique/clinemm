# ACT-CLINEMM-OPD-01-C5 — Canonical Formal Gate Integration and Adversarial Qualification

ACT_ID: `ACT-CLINEMM-OPD-01-C5-CANONICAL-FORMAL-GATE-INTEGRATION-AND-ADVERSARIAL-QUALIFICATION-01`
DATE: 2026-12-21
PREDECESSOR: `ACT-CLINEMM-OPD-01-C3-C9-FROZEN-SUBJECT-EXECUTABLE-CORRESPONDENCE-CLOSURE-01`

## Disposition

**D2 — `OPD01_C5_CANONICAL_KERNEL_INTEGRATED_ROSTER_PARTIAL`.**

The OPD backend is now a **single authoritative native gate registration**
(`opd01-canonical-adversarial-gate`) in the canonical gate (`tools/formal-verification/qualify.sh`
→ `gate/vtk-qualify.ts`, kernel manifest `gate/kernels.ts`). Discovered and enforced by the
canonical entrypoint, it PASSED on the exact committed subject `b7056bf7…` (its logical verdict is
the AND of identity/A02, artifact admission, both-model formal verification, 13-mutant adversarial
rejection, and the exact 27-row + 33-witness correspondence). The W2 gate-readiness residue is
hardened (real A02 rejection, exact witness-set with multiplicity, AFV-before-import). Host gates
PASS and custody is clean.

The **full canonical adversarial roster** could not be completed within the host's ~600 s command
deadline: it was terminated by `SIGTERM` at the deadline (`containment_failed`,
`deadlineRemainingMs=0`) after 65 PASS stages (overlays, all executables, the full RID target's 3
fresh external gates, and TOCA formal-verify). No `QUALIFICATION_VERDICT` was emitted. Per the ACT
this is **not** a PASS; the native OPD kernel is qualified but the full gate is not.

```
OPD_NATIVE_KERNEL_REGISTERED         = YES
OPD_NATIVE_ADVERSARIAL_RESULT        = PASS
FULL_CANONICAL_ADVERSARIAL_ROSTER    = INCOMPLETE (host 600 s deadline, SIGTERM; last stage TOCA_EXTERNAL_GATE formal-verify)
CANONICAL_TERMINAL_VERDICT           = NOT_OBSERVED
CANONICAL_GATE                       = INCOMPLETE (not PASS)
UI_RENDER_RESUME_ACTION_QUALIFICATION= PENDING (C4 rendered UI independent; not delivered by this ACT)
DURABILITY                           = NOT_DELIVERED
INCIDENT_EXPORT                      = NOT_DELIVERED
LIVE_QUALIFICATION                   = PENDING_OPERATOR
OPD01_OVERALL                        = D2 (backend canonical gate qualified; full roster + rendered UI + live pending)
```

**Reopen condition for full-roster closure:** an execution environment with a command budget greater
than the ~600 s host deadline (operator longer budget, or an existing supported long-running gate
execution environment). No policy was weakened, no kernel dropped, no stage faked to shorten the run.

## Identity

- ENTRY HEAD / TREE = `bc97c45abc7d7b49df133489b7f5563f0a4ae02e` / `19af934f8df31889e20cb390ef776e73d4de8c66` (actual checkout discovered).
- **QUALIFYING SUBJECT HEAD / TREE** (committed gate integration) = `b7056bf731b8951f41123969518195325e584f1f` / `2eac3b383a4c40b5675bc50918001bc072ce2407`.
- Predecessor C9 identities (preserved, untouched): ENTRY `655d8999…`/`f546c7af…`, qualifying subject `6d3fce1be…`/`fa51cb7e…`, evidence successor `2886db12…`/`3fa25a31…`.
- Frozen C9 participant hashes recomputed on the entry subject: **35/35 match** (0 mismatches) — no `HALT_SUBJECT_DIVERGED`.
- Final custody: tracked working tree clean beyond the ACT evidence root; pre-existing stashes (`stash@{0}` daf01-wip, `stash@{1}` …) and prunable foreign worktrees preserved untouched.

## W0 — Canonical gate source map

```
qualify.sh [--adversarial] [--target <id>] [--kernel <id>]
  -> bun tools/formal-verification/gate/vtk-qualify.ts
       --target <id>  -> per-target Main(): brqMain | tocaMain | tocaHandoffMain | vtk08Main |
                         vtk09Main | aa01Main | opdMain (NEW) | ridMain
       unscoped run   -> activeOverlays()[BASE PROOF] -> executables [EXECUTABLE] ->
                         rid target -> toca target -> toca-handoff target -> opd target (NEW) ->
                         ADVERSARIAL_QUALIFICATION -> FINAL_COMPOSED_QUALIFICATION -> QUALIFICATION_VERDICT
  kernel manifest: gate/kernels.ts (OPD_TARGET registered; TOCA/BRQ/RID/VTK08/09/AA01 incumbents unchanged)
  result schema: baseReceipt(...) + per-target KEY=VALUE receipts; terminal QUALIFICATION_VERDICT
```

Native OPD stage (`opdMain` → `qualifyOpdTarget`, `--target opd01-canonical-adversarial-gate`):
1. `opdIdentitySnapshot` binds all model/oracle/driver/roster/manifest/gate files.
2. `checkRidModelIdentity` + `checkRidNoBypass` + `checkRidAudit` + `checkRidVerification` for **both** models (70 / 32).
3. 13 semantic mutants (`dafny verify`, `classifyVerification == proof_failed`) — run in both modes.
4. Real A02 source admission (`validateOpdSourceManifest`, 39 subjects).
5. **AFV preflight** (`sdk-artifact-freshness.ts` on the C9 route + 4 specifiers) — **before** the dist-importing driver is spawned.
6. `executeOpdExternalGate` spawns the versioned driver (`opd01c5.formal-verify.ts`) fresh → validates its receipt → asserts identity unchanged.

Normal vs adversarial: the 13 mutants, A02, AFV and correspondence are enforced in **both** modes (fail-closed); the adversarial mode adds the incumbent `SEMANTIC_MUTATIONS` + integrity-challenge campaign. No required layer is downgraded.

## W1 — Single authoritative OPD registration

- `gate/kernels.ts`: `OPD_TARGET` (`opd01-canonical-adversarial-gate`) — two frozen models (c3c3 `f0cda86b…` 70 verified; c8 `f3eee91e…` 32 verified), oracle `25cbe6ac…`, 13 mutant ids, AFV route `apps/vscode/vitest.config.opd01c3c9.ts` + specifiers `@cline/shared,@cline/llms,@cline/agents,@cline/core`, one `correspondence` external gate with exact markers.
- `gate/vtk-qualify.ts`: `opdMain`/`qualifyOpdTarget`/`validateOpdGateReceipt`/`executeOpdExternalGate`/`opdAfvPreflight`/`opdScopeSelection`; `main()` dispatch and unscoped-run inclusion. Historical OPD01/C1/C2/C3-C1… are **not** registered as competitors.
- `gate/opd01c5-gate-integration.test.ts`: 14/14 PASS (see W2).

## W2 — Hardened successor correspondence + failure acceptance

Versioned successor (C9 `opd01c3c8.*`/`opd01c3c3.*` bytes untouched, SHA-256 unchanged):
- `opd01c5.correspondence.manifest.json` — source-only manifest, **no hardwired dist hash**; 39 subject keys bound from the authority map.
- `opd01c5.source-admission.ts` — real A02 validator (`validateOpdSourceManifest`): rejects malformed JSON, duplicate/ambiguous raw keys, missing, extra, malformed-hash and recomputed mismatch. Shared by gate and driver.
- `opd01c5.witness.roster.ts` — frozen **exact 33-witness** roster (file + exact `it` title + per-witness obligation id) + `validateWitnessSet` (exact set, multiplicity 1, status `passed`; rejects missing/duplicate/unexpected/non-passed/malformed) + fail-closed `parseVitestWitnessReport`. Replaces C9's prefix `SEAM_MAP` + `count >= 33`.
- `opd01c5.formal-verify.ts` — driver: A02 + CORP (27 independent-oracle rows) + SEAM (exact set); structured KEY=VALUE receipt; `OPD_MANIFEST_PATH` override for disposable tamper controls.

Controls executed (all as tests, same validators the native stage uses):
- witness-set: missing / duplicate / unmapped-extra / skipped-pending / substituted-same-count / malformed / bad report schema — all rejected.
- A02: tampered hash, missing key, extra key, malformed hash, duplicate raw key — all rejected; canonical manifest accepted (39 checked).
- receipt acceptance: exact accepted; wrong GATE / FAILURE key / vitest-exit!=0 / truncated witness roster / malformed line — all rejected at `OPD_EXTERNAL_GATE_RECEIPT`.
- failure propagation (native stage): child exit 1 / signal / spawn-failure → `OPD_EXTERNAL_GATE_EXECUTION`; exit 0 without receipt → `OPD_EXTERNAL_GATE_RECEIPT`.
- **real driver subprocess** on a tampered manifest: exit `!= 0`, stdout `OPD_C5_CORRESPONDENCE=FAIL`, never `=PASS`.

## W3 — Formal / adversarial qualification (native, current subject)

Pinned toolchain: Dafny 4.11.0 (`/run/current-system/sw/bin/dafny`), Bun 1.4.4, Node 22.22.3.
- `opd01c3c3.terminal-application-authority.dfy`: **70 verified, 0 errors**, audit clean.
- `opd01c3c8.terminal-admission-atomicity.dfy`: **32 verified, 0 errors**, audit clean.
- 13 semantic mutants (C3-C3 M1–M10 + C8 M1–M3): **13/13 rejected on intended postconditions**.
- F-A1/F-A2/F-A3/F-C and C3-C3 QF1–QF7/QF9 (incl. stateless QF4a + mixed-validity MV1–4) retained; C9 E1 finite-chronology / producer-transport and older-start limits remain explicit and are not enlarged.

## W4 — Compiled-artifact admission on committed subject

AFV (`sdk-artifact-freshness.ts --config apps/vscode/vitest.config.opd01c3c9.ts --base-dir apps/vscode --specifiers '@cline/shared,@cline/llms,@cline/agents,@cline/core'`) run **before** the driver is spawned:
- outcome `FRESH_AFTER_REBUILD`, `ok=true`, subjectHead `b7056bf731b8951f41123969518195325e584f1f`, subjectTree `2eac3b383a4c40b5675bc50918001bc072ce2407` (matches committed HEAD/TREE).
- resolved dist digests: `@cline/shared 5e1f2c205e9a…`, `@cline/llms ddfbd05c409f…`, `@cline/agents c26e07932630…`, `@cline/core 468813b15256…`.
- receipt: `evidence/native-opd-run/opd-afv-receipt.json`.

## W5 — Native OPD and full canonical run

Native OPD (`qualify.sh --adversarial --target opd01-canonical-adversarial-gate`) on `b7056bf7`:
```
PASS [OPD_FORMAL] c3c3 verified=70 audit clean
PASS [OPD_FORMAL] c8   verified=32 audit clean
PASS [OPD_MUTATIONS] 13/13 semantic mutants rejected on intended postconditions
PASS [OPD_A02] 39 source subjects admitted (manifest a58570c205e31315…)
PASS [OPD_AFV] FRESH_AFTER_REBUILD subject=b7056bf731b8…
PASS [OPD_EXTERNAL_GATE] correspondence executed fresh exit=0 receipt=b11d8576bc6d6f99
OPD_QUALIFICATION_VERDICT=PASS   EXIT=0
```
Correspondence receipt: `CORP_ROWS_PASSED=27/27`, `SEAM_WITNESSES_MATCHED=33/33`, `SEAM_VITEST_EXIT=0`,
exact `SEAM_WITNESS_IDS` C1,C2,R2,C3,C3-obsolete,C4,C4-negative,C4-unknown,O2,O3,T1a-d,T2a-c,O4a,O4b,T3,A1a,A1b,A2a-d,A3a,A3b,A3-excl,A3c,E1,E2-a,E2-b.

Full canonical adversarial roster (`qualify.sh --adversarial`, unscoped) on `b7056bf7`: terminated by
host 600 s deadline (`containment_failed`, `SIGTERM`); 65 PASS stages reached; last stage
`PASS [TOCA_EXTERNAL_GATE] formal-verify`; OPD target not yet reached (scheduled after toca-handoff);
no `QUALIFICATION_VERDICT`, no full receipt emitted. Recorded as INCOMPLETE, not PASS.

## W6 — Host gates, custody, evidence

- repository-hygiene: **PASS** (23661 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths). `evidence/c5-repository-hygiene.txt`.
- extension-typecheck (`apps/vscode` `bun run check-types`, folded into four `tsc` passes): **EXIT=0**. `evidence/c5-extension-typecheck.txt`.
- No production runtime delta: the C9 coordinator and all OPD production participants are byte-identical (35/35). The committed source delta is gate/qualification only: `gate/kernels.ts` (+148), `gate/vtk-qualify.ts` (+414), the four `opd01c5.*` files, and `gate/opd01c5-gate-integration.test.ts`.
- Evidence root: `docs/acts/ACT-CLINEMM-OPD-01-C5-…/` with `REPORT.md`, `SHA256SUMS`, `evidence/`.

## Limitations (honest classification)

- E1 is a finite real-seam chronology (SYNTHETIC_REAL / REAL_PRODUCTION_SEAM), not exhaustive proof of all scheduler interleavings; the older-start exclusion relies on the observed producer transport constraint. Not LIVE.
- The native OPD PASS qualifies the backend gate layers only; it does not prove rendered React (UI render/resume) or live provider behavior.
- Full canonical adversarial roster INCOMPLETE: host 600 s deadline; requires a longer-budget / existing supported execution environment to close.

