# ACT-CLINEMM-SDT-06-C2 — Storage identity and executable qualification closure

- **ACT**: `ACT-CLINEMM-SDT-06-C2-STORAGE-IDENTITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01`
- **Epic**: EPIC-SDT — Structured Developer Tools
- **Predecessor**: `ACT-CLINEMM-SDT-06-C1-GIT-BOUNDARY-INTEGRITY-AND-MANDATORY-FORMAL-CLOSURE-01`
- **Terminal disposition**: **D1** — `SDT06_C2_STORAGE_IDENTITY_AND_EXECUTABLE_QUALIFICATION_SOURCE_CLOSED_DOGFOOD_HANDOFF_READY`
- **Dogfood handoff**: **GO** (ordinary operator handoff only; no build/install/GUI/live execution by this ACT)
- **NATIVE_LIVE_QUALIFICATION** = `NOT_EXECUTED`; **ECONOMIC_EFFECT** = `UNMEASURED`
- **Claim limit**: `OBSERVED_FINITE_AUTHORITY_AND_IDENTITY_CONTINUITY_ONLY`

## 1. Custody (W0)

- Repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Origin: `git@github.com:s1onique/clinemm.git`; branch `main`
- `ENTRY_HEAD` = `1982950681640f4b29c1f2619c20c249df85bb90`
- `ENTRY_TREE` = `8ba48c62481468341acd46b6fe204eeebb04dbd4`
- Tracked/staged state at entry: clean. Protected `stash@{0}` (`SEP01-baseline-vscode`) preserved; foreign prunable worktrees untouched.
- Toolchain actually observed: git 2.54.0, bun 1.4.4 (`~/.bun/bin/bun`), Dafny 4.11.0 (`/run/current-system/sw/bin/dafny`); node/z3 not on PATH in the probe subshell (`NOT_DETECTED_IN_CONTEXT`, solver embedded in the Dafny distribution).
- C1 evidence root (7 files) present and hash-verified; frozen parent model `sdt06.bounded-git-history.dfy` SHA-256 `a5b0f04e…5222` byte-exact.
- **Lineage note (not promoted)**: the admission brief's C1 delivery commit `a33760a6dd2222a00ba10c61a6fcc99f11c8759d` is absent from this clone; the C1 delivery commit present here is `1982950681640f4b29c1f2619c20c249df85bb90`. Recorded as a historical note, not used as a receipt.
- Frozen accepted C1 boundaries conserved (regression-only in C2): **F1** lossless UTF-8/filename identity, **F3** complete NUL framing, **F4** shallow parent completeness, plus the parent Dafny model, the public contract (tool name, schema, four modes, statuses, read class), host ceilings and profile defaults.

## 2. W1 — two remaining F2 P0 defects closed

Production diff scope (bounded, 3 files):

| File | Change |
| --- | --- |
| `apps/vscode/src/sdk/git-history-inspection.ts` | **F2-A**: `discoverGitStoragePerimeter` now admits the *effective* storage layout (root, `.git` dir/`gitdir:` file, gitDir, commondir marker/commonDir, `objects`, `objects/info`, `objects/pack` + pack files, each two-hex loose fan-out dir), refusing non-empty alternates/http-alternates/grafts, `.promisor` packs, symlinks, unreadable/over-cap dirs (`GIT_STORAGE_ENTRY_CAP = 1024`) **before any dispatch**. **F2-B**: identity = `{dev, ino, kind}` via `fs.lstatSync(..., { bigint: true })`; `gitStoragePerimeterIntact` re-runs discovery and compares canonical paths, component count and per-component identity; loss latches permanently in decision state and dominates any prior complete/partial/cancelled result; `onStorageAdmitted` callback exposed for outer re-consumption. |
| `apps/vscode/src/sdk/git-history-inspection-decision.ts` | `authority_loss` is never absorbed by a terminal outcome (latch precedence). |
| `apps/vscode/src/sdk/repository-inspection-tool.ts` | Outer publication gate re-consumes the same admitted storage observation at the final boundary before serialization. |

Redundant post-admission alternates/promisor re-checks were moved pre-dispatch (no second check path).

### Discriminators

- **RED** reproduced on the incumbent seam before the repair: `w1/01-pre-repair-red.log` — 4 failed / 2 passed, exit 1.
- **GREEN** after the bounded repair (same witnesses):
  - `sdt06c2.storage-identity.witness.test.ts` — 6/6
  - `sdt06c1.git-boundary-integrity.witness.test.ts` — 13/13 (C1 witnesses conserved, assertions unchanged)
  - combined 19/19, exit 0.

## 3. W2 — mandatory Dafny proof and full executable correspondence

| Artifact | Fact |
| --- | --- |
| Parent model `sdt06.bounded-git-history.dfy` | `dafny verify` → **43 verified, 0 errors**, exit 0 (`w2/06`); `dafny audit` → no findings, exit 0 (`w2/07`); SHA-256 `a5b0f04e…5222` |
| Successor delta `sdt06c2.storage-identity.dfy` | `dafny verify` → **57 verified, 0 errors**, exit 0 (`w2/02`); `dafny audit` → no findings, exit 0 (`w2/03`); SHA-256 `a761e646…a39c` |
| Executable harness `sdt06c2.correspondence-harness.dfy` | `dafny verify` → **67 verified, 0 errors** (`w2/02`); `dafny audit` → no findings (`w2/03`); SHA-256 `dc1844e2…ace7` |
| Executed oracle rows | `dafny run --target:py` → **24** raw rows, exit 0 (`w2/04`); identical to committed fixture `apps/vscode/src/sdk/__tests__/fixtures/sdt06c2.oracle-rows.txt` (SHA-256 `86c91447…68d4`) |
| Family denominators | F1=6, F2=4, F3=3, F4=3, F5=5, F6=3 (24 total); **missing=0, duplicate=0, extra=0, mismatch=0** |
| Correspondence test | `sdt06c2.correspondence.test.ts` — 7/7: field-for-field oracle↔independent-production match across all six families + comparator self-tests that refuse omitted / extra / duplicate / changed / malformed rows |
| Isolated negative controls | 8 controls discriminate and exit 1 (`w2/05`): NC1, NC2, NC3a, NC3b, NC4a, NC4b, NC5a, NC5b |

NC semantics: NC1 positive membership admission; NC2 shallow/incomplete parent truth; NC3a receiving stop at the same binding; NC3b outer publication revalidation; NC4a lossy path decoding; NC4b incomplete terminal framing; NC5a effective storage admission; NC5b original filesystem identity continuity. Each mutates the exercised seam (never the oracle), runs against a disposable mutant copy, and is removed from the default suite.

## 4. W3 — registered composition witnesses and inherited regressions

New suite `apps/vscode/src/sdk/sdt06c2.registered-composition.witness.test.ts` (5/5, exit 0) observes, through the registered tool path with real disposable Git repositories:

- Registration/read class: `inspect_git_history` is READ-class; registered profile entry `repository-inspection` (`stableDefault: false`, override `CLINEMM_REPOSITORY_INSPECTION`, `authorityImpact: SECURITY_OR_AUTHORITY`); model-visible tool name and closed input schema.
- Real Git metadata: A/M/D, rename represented as A+D (no rename detection), segment-aware directory scope (`src` never matches `src2/...`).
- No writes: refs, `.git/index` mtime, `git status --porcelain` and worktree listing identical before/after; every dispatched argv begins with a fixed read-only verb and never contains model text.
- Ancestry three-valued: positive answer exact in a shallow clone; a negative over an incomplete shallow graph returns `unknown`, never `false`.

Suites and exits (no overlapping sum reported):

| Suite | Result |
| --- | --- |
| `sdt06c1.git-boundary-integrity.witness.test.ts` | 13/13 |
| `sdt06c2.storage-identity.witness.test.ts` | 6/6 |
| `sdt06c2.registered-composition.witness.test.ts` | 5/5 |
| `sdt06c2.correspondence.test.ts` | 7/7 |
| **W3 roster run** (`w3/02-registered-witness-roster.log`) | **31/31, exit 0** |
| Inherited regressions (`w3/01-inherited-regressions.log`) | exit 0 |
| Dogfood feature conservation (`w3/03-dogfood-feature-conservation.log`) | exit 0 |

## 5. W4 — applicable formal/CQ disposition and host gates

- Governing policy observed: `policy=cq02c1-status-policy-v1` via `bun tools/formal-verification/status/freshness-status.ts --human` (DEV-ONLY, READ-ONLY), roster enumerated from `tools/formal-verification/gate/kernels.ts` (23 subjects at ENTRY_HEAD) — `w4/20-cq-freshness-status.log`.
- Enrollment scan: no `sdt06`/`SDT-06` entry exists in `gate/kernels.ts`, `status/registrations.ts` or `status/accepted-receipts.index.json` — `w4/21-cq-sdt06-enrollment-scan.log`.
- **Determination** (`w4/22-cq-disposition.txt`): under the governing roster policy the CQ acceptance/enrollment stage is **NOT APPLICABLE** to SDT-06 — there is no SDT-06 subject to bind. No `CURRENT` is claimed; no receipt was forged, copied or backdated; no roster/index was edited. General reusable composed transport and other-family enrollment remain owned by parallel EPIC-CQ (`espc02` composed subject); this ACT does not preempt or duplicate that work. Reopen condition: a future policy that enrolls an SDT-06 subject id.
- All actually applicable formal gates were executed and are green (§3).
- Host gates on the working tree: `bun run verify:repository-hygiene` → PASS, exit 0 (`w4/10`); `bun run check-types` (apps/vscode) → exit 0 (`w4/11`). Re-executed on the committed subject as recorded in the terminal return contract.

## 6. Claim limits

This ACT qualifies **finite observed authority and storage-identity continuity** at admitted program boundaries under documented filesystem/Git premises. Path and filesystem observations are not an atomic OS sandbox or a filesystem snapshot, and this is **not** proof against arbitrary concurrent swaps during a subprocess or after the final check. No claim of race-free hostile-directory isolation, proof of Git internals, hard wall-clock enforcement or kernel-level read confinement is made. Source-qualified is not live-qualified: live behavior and economics remain unmeasured.

## 7. Handoff

D1 — the existing registered `inspect_git_history` route is source-closed and route **GO** for ordinary operator dogfood handoff under the existing repository-inspection profile. No push, release, packaging, VSIX, install or live GUI execution was performed by this ACT.

