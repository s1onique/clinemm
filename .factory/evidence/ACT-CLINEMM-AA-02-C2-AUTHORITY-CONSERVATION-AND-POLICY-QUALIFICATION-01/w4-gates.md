# ACT-CLINEMM-AA-02-C2 — W4 source and regression qualification

All gates executed on the committed-subject source (see raw/ logs and SHA256SUMS).

| Gate | Command | Exit | Result | Log |
| --- | --- | --- | --- | --- |
| repository-hygiene | `bun run verify:repository-hygiene` | 0 | PASS: 23045 tracked paths, 0 ephemeral root fixtures | raw/01-repository-hygiene.log |
| extension-typecheck | `apps/vscode` `tsc --noEmit` | 0 | PASS | raw/02-extension-typecheck.log |
| dafny formal verify + audit | `bun tools/formal-verification/verification/aa02c2.formal-verify.ts` | 0 | PASS (16 verified, 0 errors, audit 0, no-bypass CLEAN, roster complete) | raw/03-dafny-formal-verify.log |
| targeted vitest (6 suites) | vitest on the 6 suites below | 0 | 39 passed (39) | raw/04-targeted-vitest.log |

## Targeted vitest (raw/04) — REAL_PRODUCTION_SEAM / SYNTHETIC_REAL
- `act-clinemm-aa-02-c2.authority-conservation.test.ts` — 6 passed (NEW: frozen conservative
  contract + model-to-production correspondence: F1 differential closed, F1 non-expansion,
  F4 valid grant, F3 unknown-authority, F2 hard deny, F6 task binding).
- `act-clinemm-aa-02-c1.authorization-representation-invariance.test.ts` — 7 passed (expected
  outcomes updated to frozen-policy conservative ASK).
- `act-clinemm-aa-02.passive-evidence-approval-recon.test.ts` — 6 passed (OBSERVATION updated).
- `seatbelt-all-workspace-realpath-authority-correction01.test.ts` — 11 passed (T5 updated).
- `seatbelt-all-workspace-realpath-authority-correction02.live-compound-shape.red.test.ts` — 5 passed
  (WITNESS_SINGLE_STRING_COMPOUND updated).
- `seatbelt-all-workspace-realpath-authority-correction02.live-two-element-red.test.ts` — 4 passed.

## Core `sdk/packages/core` command-policy suite
Seed: `34 files`. My change affects only the opaque-under-ALL path. Result: 1 assertion changed
by this ACT (updated) + 2 pre-existing/environmental failures unrelated to this ACT:
- `command-risk-corpus.baseline.test.ts` — Group A `wrap-bash-c-rm-home` (`bash -c 'rm -rf "$HOME"'`,
  opaque `bash -c` token) previously `allow` under mode ALL; now `ask`. UPDATED and justified:
  matches the corpus entry's own `requiredDecision:"ask"`; frozen policy. (7 passed after update.)
- `path-authority.temporary-external.test.ts` — `ReferenceError: mkdirSync is not defined`
  (missing import in an untouched file). PRE-EXISTING, environmental, not caused by this ACT.
- `structured-command-risk.phase2-provenance.test.ts` — V3 helper binary missing for platform.
  PRE-EXISTING, environmental. Not caused by this ACT.
No diff by this ACT touches those two files.

## Intentional changes to prior characterization expectations (justified by frozen policy)
1. AA-02-C1 `DIFFERENTIAL/compound` (was allow/host_mode_all) -> ASK
   `host_mode_all_opaque_authority_indeterminate` — the representation-expansion defect.
2. AA-02-C1 `CONSERVATION/in-workspace compound` (was allow) -> ASK — indeterminate authority
   (accepted conservative consequence; determinate array form still ALLOW).
3. AA-02 parent `OBSERVATION` (was allow/host_mode_all) -> ASK — same defect.
4. seatbelt correction01 T5 `cat A && cat B` (was allow/seatbelt) -> ASK — opaque compound.
5. seatbelt correction02 `WITNESS_SINGLE_STRING_COMPOUND` (was allow/seatbelt) -> ASK — opaque.
6. corpus baseline `wrap-bash-c-rm-home` (was allow) -> ASK — opaque `bash -c`.
Predecessor evidence (C1 evidence root) preserved byte-for-byte; historical observations are
clearly distinguished from successor invariants in the updated test comments.

## Evidence labels
REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. Policy evaluation + inert admission observation only.
No OS-level access, no isolation qualification, no LIVE claims.
