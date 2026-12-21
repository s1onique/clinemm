# ACT-CLINEMM-OPD-01-C5-C1 — Native Gate Receipt Authority Conservation

ACT_ID: `ACT-CLINEMM-OPD-01-C5-C1-NATIVE-GATE-RECEIPT-AUTHORITY-CONSERVATION-01`
DATE: 2026-12-21
PREDECESSOR: `ACT-CLINEMM-OPD-01-C5-CANONICAL-FORMAL-GATE-INTEGRATION-AND-ADVERSARIAL-QUALIFICATION-01`

## Disposition

**D1 — `OPD01_C5_C1_NATIVE_GATE_RECEIPT_AUTHORITY_SOURCE_QUALIFIED`.**

Two bounded gate-consumer authority gaps were reproduced (RED), repaired, necessity-ablated and
requalified on the committed subject by a fresh native OPD adversarial run:

1. **R-AFV** — the native AFV preflight now proves the *current qualifying Git subject*, the
   selected route/config digest, the exact requested specifiers and the actual resolved
   compiled-artifact identities, instead of merely reading subjectHead/subjectTree after a positive
   freshness outcome.
2. **R-ROSTER** — the native correspondence receipt consumer now conserves the *exact* CORP 27 /
   SEAM 33 identity sets with exact membership and multiplicity (cardinality is a diagnostic only),
   instead of an equal-count comparison.

No production runtime delta. Bounded native-gate receipt qualification only; the full unscoped
canonical roster remains INCOMPLETE (operator longer-budget run).

```
ACT_ID                               = ACT-CLINEMM-OPD-01-C5-C1-NATIVE-GATE-RECEIPT-AUTHORITY-CONSERVATION-01
DISPOSITION                          = D1 OPD01_C5_C1_NATIVE_GATE_RECEIPT_AUTHORITY_SOURCE_QUALIFIED
OPD_NATIVE_KERNEL_REGISTERED         = YES
OPD_NATIVE_ADVERSARIAL_RESULT        = PASS
FULL_CANONICAL_ADVERSARIAL_ROSTER    = INCOMPLETE_PENDING_LONGER_BUDGET_RUN
CANONICAL_TERMINAL_VERDICT           = NOT_OBSERVED (full unscoped run not executed here)
CANONICAL_GATE                       = INCOMPLETE
PRODUCTION_DELTA                     = NONE
UI_RENDER_RESUME_ACTION_QUALIFICATION= PENDING (C4 rendered UI qualification is independent)
DURABILITY / INCIDENT_EXPORT         = NOT_DELIVERED
LIVE_QUALIFICATION                   = PENDING_OPERATOR
OPD01_OVERALL                        = D2 (for the deferred UI/live/full-roster scopes)
```

## Identity / custody (W0)

- Origin `s1onique/clinemm`, branch `main`. ENTRY HEAD/TREE =
  `d3c20197f11ae65a6fc7ed47f53a8b7b8a1bbe3a` / `0e95dcf994c8b4fc2a65bc7523116f63de4bf1b7`;
  tracked/staged clean, no active Git operation, no stashes, single worktree.
- **QUALIFYING SUBJECT (committed C5-C1 source) HEAD/TREE** =
  `15543c954b3b5808a23a578a6aa64a3718def251` / `10576f68c74f00f2d03acec4c7e03427a150bb51`.
- FINAL (evidence successor) HEAD/TREE = `a5307a653f27b6b3c72442a40d15f1cef8ce9201` /
  `4576278657d24652a2e7bea7d80fadb7a2d0108c` — the evidence commit containing this REPORT and all
  C5-C1 evidence. (This REPORT also carries a FINAL-line-update evidence-only successor commit; both
  are evidence-only with qualifying participants unchanged — see `git log`.)
- C5's reported `b7056bf7…` is not an object in this object store; per the ACT the actual repository
  files govern. C5 delivered as commits `facd84e58` + `f9a7e03ae` in this lineage.
- C5 evidence SHA256SUMS: **9/9 OK** (verified from repo root) — predecessor evidence byte-exact.
- C5 historical participant SHA-256 recomputed on ENTRY and matched the C5 digest table exactly
  (vtk-qualify `f477bde9…`, kernels `8ffb0acb…`, manifest `a58570c2…`, formal-verify `399111df…`,
  source-admission `7f9eb5d6…`, witness.roster `a3ac583b…`). C5 manifest `a58570c2…` preserved
  byte-exact.
- Frozen C9 production/proof/route/mutant bytes: **35/35 unchanged** (successor manifest delta =
  only `driver:c5`, `admission:c5`, `gate:vtk-qualify`, `gate:kernels` changed + new
  `identity-sets:c5`; see W2-C).
- Zero runtime delta: no backend production source, model, oracle or mutant byte changed.

## W1/W2 — Bounded repair (forensics → repair → necessity)

Incumbent C5 controls baseline: `bun test tools/formal-verification/gate/opd01c5-gate-integration.test.ts`
= 14/14 pass. New C5-C1 discriminators added to the same suite exercise the REAL native consumer
functions (`opdAfvPreflight`, `validateOpdGateReceipt`, `executeOpdExternalGate`,
`opdRunAdmittedCorrespondence`), not a test-only copy.

### R-AFV — AFV subject/route/artifact authority through native admission

Incumbent (RED, 13 pass / 12 fail): `opdAfvPreflight` accepted a structurally valid but
wrong/null-subject receipt and a wrong-route / incomplete-artifact receipt with `NO_THROW`, after
only checking status/ok/qualifying outcome and reading `subjectHead/subjectTree` (possibly null).

Causal repair (`opdAfvPreflight(target, runDir, expectedSubject, afvRunner?)`):
- freeze the qualifying subject once at native admission: `opdSubjectIdentity()` (trusted
  `git rev-parse HEAD`/`HEAD^{tree}` validated with `vtk08ValidateSubjectIdentity`);
  `qualifyOpdTarget` freezes it and passes it in; the AFV receipt is never its own oracle;
- validate the receipt schema (`RECEIPT_SCHEMA`), literal `subjectHead/subjectTree == expected`,
  selected route config (`resolve(ROOT, target.afvRoute)`) and live `configDigest` (`sha256File`,
  reusing the AFV helper), exact `requestedSpecifiers`, and each required `@cline/*` resolved
  artifact inside the checkout (`realpathOrNull` + `isInsideRepo`) with live `fileSha256`
  (`sha256File`) plus a package `distDigest`; malformed/null subject fails `OPD_AFV_ADMISSION`
  (wrapped `vtk08ValidateSubjectIdentity`);
- pre-import admission seam `opdRunAdmittedCorrespondence(...)` = AFV admission → subject
  re-check → correspondence gates; a wrong-subject AFV prevents ANY correspondence child launch
  (test asserts `launched === 0`), while a valid current AFV launches it exactly once; terminal
  subject re-check added to `qualifyOpdTarget`; receipt records `OPD_SUBJECT_HEAD/TREE`,
  `OPD_AFV_SUBJECT_HEAD/TREE`, `OPD_AFV_CONFIG_DIGEST`, `OPD_AFV_ARTIFACT_<SPEC>`;
- reused the AFV script's own helpers (`sha256File`, `RECEIPT_SCHEMA`, `isInsideRepo`,
  `realpathOrNull`); no second rebuild/freshness mechanism, no hardwired dist hash.

Necessity ablation A: with the literal subject comparison ablated to `false`, R-AFV = 4 pass / 1
fail (the wrong-subject discriminator fails); restored → 5 pass / 0 fail. Evidence:
`evidence/c5c1-ablation-a-subject.txt`.

### R-ROSTER — exact CORP/SEAM identity-set conservation at the native consumer

Incumbent (RED): `validateOpdGateReceipt` accepted a same-count CORP substitution, a same-count
SEAM substitution, a same-count duplicate replace, a missing/absent/malformed list and an exit-0
invalid receipt (all `NO_THROW`) — it compared `ids.length` only.

Causal repair: new pure (compiled-dist-free) shared module
`tools/formal-verification/verification/opd01c5.identity-sets.ts` holding the authoritative
`OPD_CORP_EXPECTED_ROW_IDS` (27; single source, also re-exported by the driver) and
`OPD_EXPECTED_SEAM_WITNESS_IDS` (derived from `OPD_EXPECTED_WITNESSES`, 33), plus
`parseIdentityList` (absent/empty/malformed detected, nothing dropped) and
`validateExactIdentitySet` (exact membership + multiplicity 1, order-insensitive set contract,
count diagnostic-only). `validateOpdGateReceipt` now enforces both exact sets via this comparator;
strict markers / forbidden keys / FAIL values / failed exit/signal/missing-receipt rejection are
preserved. Expected set bodies:
CORP = B01a–B01r, MV1–MV4, W2b, QF4a, D02a, D02b, QF7 (27);
SEAM = C1,C2,R2,C3,C3-obsolete,C4,C4-negative,C4-unknown,O2,O3,T1a–d,T2a–c,O4a,O4b,T3,A1a,A1b,A2a–d,A3a,A3b,A3-excl,A3c,E1,E2-a,E2-b (33).

Necessity ablation B: with the exact-set check ablated back to cardinality, R-ROSTER = 1 pass / 5
fail (substitution/duplicate/malformed/exit-0 accepted); restored → 6 pass / 0 fail. Evidence:
`evidence/c5c1-ablation-b-roster.txt`.

Final C5-C1 suite: `bun test tools/formal-verification/gate/opd01c5-gate-integration.test.ts`
= **27 pass / 0 fail** (14 incumbent C5 + 11 C5-C1 controls + 2 pre-import propagation). Evidence:
`evidence/c5c1-green.txt` (GREEN), `evidence/c5c1-red-incumbent.txt` (RED).

### W2-C — versioned source authority

- New successor manifest
  `tools/formal-verification/verification/opd01c5c1.correspondence.manifest.json` (40 subjects =
  the 39 C5 keys + `identity-sets:c5`); `OPD_MANIFEST` (kernels) and driver `DEFAULT_MANIFEST`
  select it; `identity-sets:c5` added to the source-admission authority map; `OPD_IDENTITY_SETS`
  added to target binding files. C5 manifest preserved byte-exact (`a58570c2…`).
- Successor manifest SHA-256 (native A02) =
  `8aabe68c949dadbde1f3d702431c1219d123ea4bcab9fff1dbc72a1f11011312`.

## W3 — Fresh native adversarial qualification (committed subject)

Command (pinned nix dev shell; the nix fetcher cache was made writable within the sandbox via
`XDG_CACHE_HOME=/tmp/nix-cache`, since `~/.cache/nix/fetcher-cache-v4.sqlite` is read-only here):
```
XDG_CACHE_HOME=/tmp/nix-cache nix develop path:./tools/formal-verification \
  --command bash tools/formal-verification/qualify.sh --adversarial \
  --target opd01-canonical-adversarial-gate
```
Pinned toolchain (from the nix dev shell): Dafny 4.11.0, Z3 4.16.0, Node v22.22.3; bun 1.4.4.

Attempt-1 (preserved, `evidence/native-opd-attempt1-nix-cache-readonly.txt`) failed at the nix
fetcher-cache prerequisite (EXIT=1, gate never ran) — an environment prerequisite failure, not a
qualification result. Attempt-2 (the real run) observed, fresh/current invocation (not copied C5):
```
PASS [OPD_FORMAL] model c3c3 verified=70 audit clean sha=f0cda86b21523500…
PASS [OPD_FORMAL] model c8   verified=32 audit clean sha=f3eee91e0e6e3257…
PASS [OPD_MUTATIONS] 13/13 semantic mutants rejected on intended postconditions
PASS [OPD_A02] 40 source subjects admitted (manifest 8aabe68c949dadbd…)
PASS [OPD_AFV] FRESH_AFTER_REBUILD subject=15543c954b3b… route=@cline/shared,@cline/llms,@cline/agents,@cline/core
PASS [OPD_EXTERNAL_GATE] correspondence executed fresh exit=0 receipt=485b21de576df8d9
OPD_QUALIFICATION_VERDICT=PASS     EXIT=0
```
- Model SHA-256: c3c3 `f0cda86b215235009b44e621540452b50eea60f7c4f5626d30a3299e201dddcd` (70),
  c8 `f3eee91e0e6e3257877b444287dc6c32e2a7c3b6b569897c1274bd1e3cbf6905` (32); audit clean;
  13/13 semantic mutants rejected on intended postconditions.
- A02: 40 source subjects admitted, manifest `8aabe68c…`, 0 mismatch/malformed/missing/extra/dup.
- AFV (before dist-import spawn): expected == observed subject HEAD/TREE
  `15543c954b3b5808a23a578a6aa64a3718def251` / `10576f68c74f00f2d03acec4c7e03427a150bb51`;
  config `apps/vscode/vitest.config.opd01c3c9.ts`, configDigest
  `5f759c54d82dd6485d8ca426a9c20a2ba3b6ba0dc7f3f074918b4bb3be931216`; specifiers
  `@cline/shared,@cline/llms,@cline/agents,@cline/core`; resolved compiled-dist digests:
  shared `4d42c32427ae9df6c0271c256b9c5b72e72f53e1759352443c1061495d494323`,
  llms `c5251ee2d61d8a4a26ae96a413c4df64b6354eae3a4acab005540d4b1d1f2fa5`,
  agents `61f400a6ff1440cbf85287c3b00e7c37d670175becb8603adf49ed1cb87d3b56`,
  core `b06bb34974dfbc05dcfa2e220c23b7576aa706618d6e1b3cfe2557402b8f1ffb`.
  Receipt: `evidence/native-opd-run/opd-afv-receipt.json`.
- Correspondence (independent executable, actual driver exit 0): `CORP_ROWS_PASSED=27/27`,
  `SEAM_WITNESSES_MATCHED=33/33`, `SEAM_VITEST_EXIT=0`, `OPD_C5_CORRESPONDENCE=PASS`; receipt
  `evidence/native-opd-run/correspondence/opd-correspondence-receipt.txt`; exact CORP_ROW_IDS
  (27) and SEAM_WITNESS_IDS (33) as above.
- Native receipt: `evidence/native-opd-receipt.txt`; stdout: `evidence/native-opd-stdout.txt`.
- No redundant separate C9 proof/suite rerun: the native OPD subject route itself executed both
  models, audit and the 13 mutants.

## W4 — Host gates, custody, operator handoff

- repository-hygiene: **PASS** (23755 tracked paths, 0 ephemeral root fixtures, 0 non-portable
  tracked paths) — `evidence/c5c1-repository-hygiene.txt`, HYGIENE_EXIT=0.
- extension-typecheck (`apps/vscode` `bun run check-types` inside the pinned nix dev shell: proto
  generation + four `tsc` passes + biome format): **TYPECHECK_EXIT=0** —
  `evidence/c5c1-extension-typecheck.txt`. Tracked working tree stayed clean after the check.
- Integration controls: 27 pass / 0 fail (see W2). Evidence: red/green/ablations above.
- Final custody: tracked/staged clean beyond the ACT evidence root; stashes and worktrees untouched;
  zero runtime delta; predecessor C5 manifest + evidence byte-exact.

### Operator handoff — full unscoped canonical roster (deferred; do not retry here)

Full unscoped `qualify.sh --adversarial` remains INCOMPLETE from C5 (host ~600 s deadline, SIGTERM
after 65 PASS stages, OPD not reached, no QUALIFICATION_VERDICT). Not retried here under the same
constraint. Run in an authorized operator-controlled environment with sufficient budget:
```
# clean checkout of the exact qualified subject
XDG_CACHE_HOME=<writable> nix develop path:./tools/formal-verification \
  --command bash tools/formal-verification/qualify.sh --adversarial
```
Expected subject: `15543c954b3b5808a23a578a6aa64a3718def251` /
`10576f68c74f00f2d03acec4c7e03427a150bb51` (or a verified equivalent evidence-only successor with
qualifying participants unchanged). Capture raw stdout/stderr, process exit, subject HEAD/TREE,
toolchain, native stage receipts, the entire roster and the terminal `QUALIFICATION_VERDICT`.
A scoped target PASS does not substitute for the unscoped terminal verdict.

## Limitations (honest classification)

- R-AFV/R-ROSTER controls are SYNTHETIC_REAL through a REAL_PRODUCTION_SEAM (synthetic receipts on
  disposable fixtures driven through the real native consumer functions); no claim that the real C5
  child produced a false receipt. The fresh native run is the positive production witness.
- The native OPD PASS qualifies the backend gate layers only; it does not prove rendered React /
  resume UI, live provider behavior, durability/incident export, or the full canonical roster.
- Attempt-1 was a toolchain-prerequisite environment failure (readonly nix fetcher cache), not a
  qualification failure; resolved within the sandbox (writable `XDG_CACHE_HOME`).
- C4 rendered-UI qualification and live provider qualification remain independent and deferred.

