# W1 — Dependency binding (bounded progress; NOT fully closed)

Implemented (committed in 459b2abd):
- `external-dependency-commitment.ts`: added `materialPackageFileCount()` and wired it into
  `verifyExternalDependencyContents`, so a committed `materialFileCount` mismatch is now
  detected (`EXTERNAL_PACKAGE_FILE_COUNT_MISMATCH`) independently of the digest.
- `registrations.ts`: added `VTK10_CANONICAL_EXTERNAL_VERIFIER_PATH` (the verifier
  implementation) to `VTK10_CANONICAL_BUILD_INPUTS`, so a change to the verifier or the
  committed commitment (`elm-external-packages.commitment.json`) invalidates the binding via
  the incumbent freshness authority.
- Campaign `materializeVerifiedElmHome`: now copies ONLY material files (`elm.json` + `src/**`);
  excluded compiler-generated artifacts (e.g. `artifacts.dat`) are NOT imported. `registry.dat`
  resolver metadata is copied SEPARATELY with recorded sha256 identity (`resolverMetadata`).
  Destination re-verified after materialization. L2 now uses the same verified material-only home.
- `preflightCanonicalEnvironment`: now verifies the committed commitment parses, corresponds to
  `elm.json`, and that the effective ELM_HOME content matches the committed material digests,
  refusing unobservable/mismatched dependencies before qualification starts.

NOT closed (honest):
- The inexpensive REAL isolated build probe (fresh package compilation state, tracked compiler,
  verified package content, exact bytes/digest/size + resolver result) was NOT executed in this ACT.
  The historical control (230399 B, sha256 3df8edf8...) was NOT reproduced here. C4 owns the two
  independent full builds. Dependency source provenance is bounded to the repository-owned
  commitment and its declared trust scope — matching local caches alone is not upstream authenticity.
- Mechanically established Elm source membership (added/deleted .elm source files) via the incumbent
  build-input machinery was NOT implemented; the build-input roster remains the frozen explicit list.
