# ACT-CLINEMM-IEBC-01-C9-C3 — W1 R01 repair record

## RED (reproduced before any edit)

`w1/probe-red.ts` drives the REAL independent receiver
(`parseIebc01C9ComposedReceipt`) with the GENUINE accepted C9-C2 receipt
(sha256 `b56441cfbb45dbbcd19499b1a7add5b2869e021ec14c00d6398aa6e4da1c8673`) and
the REAL committed phase artifacts, over a read-only repository evidence view
with independent Git-object provenance (`git rev-parse` / `git cat-file`).

- baseline: `acceptanceValid=true`, `reasons=[]`, `artifactCount=39`,
  `executionCommit=d837fa39c7428b348c4e84f2b8399ae55da72e5e`.
- in-memory candidate only: F01-absent oracle row argv
  `["F01","ABSENT"] -> ["F01","2"]`, recomputed `argvSha256`, and the declared
  `oracle.json` artifact digest updated to the real altered bytes
  (`a31f64e8cbd072180cbb01770f2962cd1a8d667c360e29f0c0465b16ac37d6f0`).
  Collector, projected producer, oracle decision, recorded oracle command and
  comparator untouched.
- result: `acceptanceValid=true`, `reasons=[]` — a real false typed-validation
  acceptance. `collectorArtifactDeclared=false` (the collector artifact was not
  in the hash-bound X roster).

## The single conservation rule

1. `phases/X/producer-collector.json` is now a DECLARED, hash-bound X artifact
   (`IEBC01_C9_PHASE_ARTIFACT_FILES.X`). The campaign seals the fresh collector
   bytes immediately after the collector child completes and BEFORE the first
   oracle invocation, re-checks the bytes unchanged at seal time, and records a
   minimal typed occurrence association in the X evidence
   (`summary.executionBinding`: collector artifact name, sealed digest, digest
   at seal, collector command ordinal, oracle build ordinal, compiled oracle
   executable, decision framing).
2. `reparseIebc01C9XExecutionBinding` (independent receiver) re-derives every
   edge: raw collector row cardinality/uniqueness/closed-roster/family identity
   BEFORE any Map indexing, strict string argv (no `map(String)` coercion),
   normalized non-empty fields, `measured` record, recomputed `argvSha256` and
   `decisionSha256`; then `collector.argv == oracle.argv == recorded oracle
   invocation argv` per key/occurrence in exact order, equal argv digests,
   `collector.decision == producer.decision == oracle.decision`, the ONE fixed
   build/collector/27-oracle command occurrences with terminal exit 0 and no
   spawn error/signal/timeout, collector completion before every oracle start,
   and the recorded child `stdoutSha256` equal to the exact compiled-oracle
   framing `IEBC01C7_ORACLE_V1\n<decision>\n`.

## GREEN controls (49 pass / 0 fail across the three IEBC qualifier suites)

`selective-requalify.iebc01c9c3.test.ts` — 17 controls, all against the real
receiver with digest-consistent alterations:

- valid-shaped collector-bound fixture accepted;
- the REAL committed C9-C2 27-row collector/oracle/producer/command sample
  accepted;
- the SAME authoring tamper on that real sample REJECTED
  (`..._BINDING_ARGV_DIGEST_DRIFT`, `..._BINDING_ARGV_DRIFT`);
- duplicate collector raw key / collector not a declared artifact / altered
  collector seal / absent execution binding REJECTED;
- collector+oracle argv moved together while the recorded command is unchanged;
  swapped, missing and reused oracle command occurrences; recorded stdout
  digest not matching the exact framing; collector/producer decision drift;
  collector decision digest not recomputing; non-string collector argv; same
  count with a replacement row — all REJECTED with named reason codes.

`selective-requalify.iebc01c9c2.test.ts` (24 pass) and
`selective-requalify.iebc01c9.test.ts` (8 pass) retain every prior assertion;
the shared fixture was advanced to the new collector-bound format and its
provenance stub now serves the committed `flake.lock` text the pinned
environment identity is read from.
