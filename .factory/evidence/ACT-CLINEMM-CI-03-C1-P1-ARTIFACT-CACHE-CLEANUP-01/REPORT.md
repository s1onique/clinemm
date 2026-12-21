# ACT-CLINEMM-CI-03-C1 P1 — artifact-cache cleanup on seeded AND unseeded acquisition

Narrow successor obligation to ACT-CLINEMM-CI-03-C1. Separate from CI-04.

## Defect (was pending)

In `scripts/build_elm_policy_kernels.sh::hydrate_external_dependency_content()`:

- the **seeded** control path (`ELM_DEPENDENCY_CACHE` set) returned `0` early
  before any `artifacts.dat` cleanup, so a precompiled compiler artifact cache
  copied from the seed could remain in `${ELM_HOME}/0.19.2/packages` and stand
  in for the verified package sources during the authoritative build;
- the **unseeded** path used `find … -name 'artifacts.dat' -delete 2>/dev/null || true`,
  which swallowed deletion errors and never proved zero residual `artifacts.dat`.

## Repair

- New sourceable+executable helper `scripts/elm_artifact_cache_cleanup.sh` exporting
  `drop_compiler_artifact_cache <packages_dir>`:
  - a missing/unprovided packages dir → refuse (return 1);
  - a `find -delete` error is PROPAGATED (no `|| true`);
  - residual enumeration must be empty, else refuse with the residual list;
  - `packages/lock` removal failure refuses;
  - success prints `ELM_ARTIFACT_CACHE_CLEANUP=ZERO_RESIDUAL packages_dir=…`.
- `scripts/build_elm_policy_kernels.sh` sources the helper and calls it on BOTH
  control paths — seeded (before the early `return 0`) and unseeded (after the
  disposable project is removed) — before any authoritative kernel build.
- Compiler admission, the shared resolver, the commitment reconciliation and
  `verifyExternalDependencyContents` are unchanged.

## Witnesses (`receipts/p1-witness.sh` → `receipts/p1-witness.log`)

- Normal cleanup: exit 0, zero residual `artifacts.dat`, `lock` removed,
  `ZERO_RESIDUAL` marker printed.
- Refused failed-cleanup path (read-only package dir → deletion error propagated):
  exit 1, `HALT_ELM_ARTIFACT_CACHE_CLEANUP` reason.
- Summary: `pass=6 fail=0`, witness exit 0.

## Honest limitation

Unseeded (network) acquisition is NOT executed here — the hosted witness remains
pending and is not claimed GREEN. Both control paths were verified statically to
invoke the shared helper, and the helper's success/refusal contract was executed
against fixtures.
