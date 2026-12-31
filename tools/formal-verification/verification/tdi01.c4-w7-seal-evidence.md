# ACT-CLINEMM-TDI-01-C4 — W7 seal: final gates, conservation and managed effective-context discriminator

Subject: `tdi-c4-seal` (W7). Status: **SOURCE/LOCAL qualification CLOSED; OS-managed
launch NOT_EXECUTED (typed residual)**. No INSTALLED / LIVE claim.

## 1. Subject identity

| | commit | tree |
| --- | --- | --- |
| ENTRY (C3 integrated baseline) | `720b2b758a127d8754497a06f139d23695dfa7ad` | `a66d3ec0e66ff5972858e1d6a61915b16a686313` |
| native execute subject (W6) | `e52b5abfb319c97eefb223f8c7f5dc811f85d01e` | `36e350090871d20170d9795b88c4c6b1da2ca183` |
| W7 gate subject | `78a6da3bb103578a50758e9e12aca6cc28c01e0b` | `3280a8110f62b2176d38c59ba3e4b6d8edde2cb1` |

Work commits: W2 GREEN `5a88bb23`, W3 formal `ce29a9d6`, W4 correspondence
`2e1863915`, W5 mutants `65f1c4776`, W6 roster/campaign/parser `a7b3b25a4`,
W6 native admission `e52b5abfb`, accepted receipt + index `3be80598d`, W6
admission controls `56d216f55`, W6 evidence `78a6da3bb`.

Production delta vs ENTRY is confined to TWO modules plus two new witnesses:
`apps/vscode/src/sdk/execution-context-binding.ts`,
`apps/vscode/src/sdk/vscode-session-host.ts`,
`apps/vscode/src/sdk/__tests__/tdi01c4.receiving-binding-freshness.witness.test.ts`,
`apps/vscode/src/sdk/__tests__/tdi01c4.host-receiving-freshness.witness.test.ts`.

## 2. TDI witness selection — GREEN

Run from `apps/vscode` with the canonical config (`vitest run --config vitest.config.ts tdi01`):
**8 test files / 41 tests passed, 0 failed** — includes
`tdi01.deterministic-toolchain-injection`, `tdi01c1.production-composition-and-identity` (16),
`tdi01c2.composition-shared-binding`, `tdi01c2.production-cutover-and-identity`,
`tdi01c3.production-origin-and-shared-binding` (2), `tdi01c3.shared-binding-receipt` (2,
incl. C3-R02b), `tdi01c4.receiving-binding-freshness` (5: C4-R01..R04),
`tdi01c4.host-receiving-freshness` (R-C2-04, A1, A2).

## 3. Frozen / protected blobs (git ls-tree HEAD, byte-identical to Appendix A)

`toolchain-dependency-binding.ts` `d4f97191…` (C2 resolver) · `SdkController.ts`
`16b66522…` · `trusted-toolchain-configuration.ts` `bfbff80e…` ·
`sdk-session-lifecycle.ts` `875132bd…` · `command-job-manager.ts` `cda1bfbe…` ·
`sandbox-policy.ts` `f67ede67…` · `sandbox/environment.ts` `17d1d2ea…` ·
`sandbox/types.ts` `ae6958c0…` · `sandbox/macos/seatbelt-backend.ts` `39c68366…` ·
`rct01c2c1.c6-roster.ts` `441f2289…` (C6 roster FROZEN, not reopened).
D3 = PRESERVED_NOT_REOPENED; R05-A = PRESERVED_NOT_REOPENED. No TWL change.

## 4. Connected suites — honest classification

`command-job-manager` + `sandbox-policy` Vitest filters: 5 passed / 3 failed / 1 skipped
(67 passed, 27 failed, 18 skipped). `sandbox-policy.settings-binding` (10),
`sandbox-policy-production-composition` (5), `command-job-manager-descendant-conservation.dcct01`
(17) and `command-job-manager.async-observation-authority.aol01` (8) PASSED.
All 27 failures share ONE mode: `spawn_failed` at child-process spawn
(`command-job-manager.test.ts` 18, `owner-session-id` 7, `sandbox-integration` 2 /
seatbelt opt-in on darwin). Classification: **execution-environment spawn/containment
limitation, not a C4 regression** — the manager module and all three failing test
files are blob-unchanged from the reviewed baseline, and no C4-changed module is on
their path. Recorded as NOT PASSING; not claimed green.

## 5. Final host gates on the committed subject

- Repository hygiene: `bun factory/scripts/check-repository-hygiene.ts`
  → **PASS** — 32037 tracked paths, 0 ephemeral root fixtures, 0 non-portable
  tracked paths (committed tree blobs 32036, tree entries 36918).
- Extension check-types: `cd apps/vscode && bun run check-types`
  (protos → main `tsc --noEmit` → `check-types:compat` → `check-types:webview`)
  → **EXIT 0**.
- Tracked status re-observed **clean** after protos generation and formatting
  (`git status --short` empty).
- Native strict status on the final committed subject:
  `bun tools/formal-verification/status/freshness-status.ts --strict --require
  tdi01c3.trusted-toolchain-dependency-injection` → **EXIT 0, applicability
  CURRENT**, `sourceFreshness MATCHED / COMPLETE_WHOLE_FILE` (44 bound inputs).

## 6. Managed effective-context discriminator — typed NOT_EXECUTED

`CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION` is **unset** in this environment, so no
operator-provisioned host-owned trusted toolchain configuration (absolute JSON with
exact required version + SHA-256 and documented trusted projection/revision) is
present. Therefore no authorised Seatbelt managed context with the exact configured
tools was available:

- `OS_MANAGED_LAUNCH = NOT_EXECUTED`
- typed reason: `NO_OPERATOR_TRUSTED_TOOLCHAIN_CONFIGURATION` (env var unset)
- DIRECT = NOT_EXECUTED, DESCENDANT = NOT_EXECUTED
- the real receiving fixture evidence of W1/W2/W3/W4 is `SYNTHETIC_REAL`
  (actual production modules driven at their real receiving seam), NOT OS/LIVE
- no escalation, no unsandboxed retry, no automatic VSIX build/install/GUI dogfood

RCT C6 remains FROZEN and separate until an actual effective-context admission
passes. Separately earned source + native CURRENT are preserved.

## 7. Terminal disposition

**D2 — TDI01_C4_BOUNDED_FRESHNESS_OR_NATIVE_QUALIFICATION_RESIDUAL (external
launch residual only).** The source defect is CLOSED, and the corrected committed
subject holds native acceptance + strict CURRENT; the only residual is the
unexecuted OS-managed effective-context launch, whose lawful reopen condition is:

> operator provisions `CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION` as an absolute
> host-owned JSON with the exact required toolchain version + SHA-256 and the
> documented trusted projection/revision, in an authorised Seatbelt context with
> the configured tools provisioned.

Then run a bounded fixed direct + descendant managed invocation and operator
verification on a normal configured session.

SOURCE = CURRENT (qualified). ARTIFACT = not built (no operator instruction).
INSTALL = none. LIVE = none. PUSH = none.
