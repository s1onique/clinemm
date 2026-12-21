# ACT-CLINEMM-TDP-04-C1 — Profiler Qualification Soundness and Formal Correspondence

ACT_ID: ACT-CLINEMM-TDP-04-C1-PROFILER-QUALIFICATION-SOUNDNESS-AND-FORMAL-CORRESPONDENCE-01

## Custody (observed)
- ENTRY_HEAD: 2886db12d791d170b4f928286825a38a4d114de3
- ENTRY_TREE: 3fa25a317c933f0cc7e54d885a503120c25c27ab
- Note: differs from the parent-reported historical SUBJECT_HEAD/FINAL_HEAD
  (dec236b6… / 655d8999…); legitimate rebase reconciled by bytes and Git history.
- Parent subject `tdp04.real-capture.test.ts` blob ca7bfb61ca7a66650e9904f3ab421158d1bdb87e
  verifies. Parent manifest SHA-256 transcription error superseded here by
  recomputed actual SHA-256:
  9da17296b2c61a83306954d3261075e6b165470ba2bedd09b1ccb8c79d30896c
  (P2; historical evidence left unchanged).

## Source repairs (offline consumer only; no runtime/SDK delta)
- core.ts: `declaredVersion` requires exact safe integer (no Math.trunc); added
  `declaredVersionMalformed` (R05/R04 root cause).
- profile.ts:
  - R07: node/per-item counters nullable (no `?? 0`), unknown-member typed
    lower_bound/unavailable, unavailable share denominator instead of zero-derived exact.
  - R08: graph producer equations enforced; duplicates/malformed counted not filtered;
    exact whole graph only for valid conserved v2 capture with zero omitted/dup/unresolved.
  - R01–R03: `EvolutionProfile.scopeMatchesCapture`; exactHistory requires origin 0,
    contiguous certified chain, endpoint == snapshot cut, count conservation, no loss/restore.
  - R04–R06: closed literal constants, eligibleMatchesOuter/partitionValid, comparable
    denominator requires valid basis + conserved metrics; partitions certified only for
    provider_reported/estimated semantics.
  - sameCutJuxtaposition now a component scope/cut validation; added
    `joins.sameCutJuxtapositionReasons`.

## Subject identity (blob + SHA-256)
- apps/vscode/src/sdk/tdp04/core.ts
  blob=2cabe8f1e05bbcaedb9efaac0e4e2d0526bfaf38
  sha256=3fda7e85379570390c22e9f3eb3d9f67d05bbf2ccff9361e4d202193524446ec
- apps/vscode/src/sdk/tdp04/profile.ts
  blob=6ad71023d1a60023fb21e613cdd1daea02d56edf
  sha256=870e4dbe05db6d8bc1e907e68700f21ced0e5ab54e0ca076412174d3089315a3
- apps/vscode/src/sdk/__tests__/tdp04.decomposition-profiler.test.ts
  blob=286b304ef0598491fea60510509b6ffc5272b3ee
  sha256=830458e8bf677beddebe516e95f27564724f45b68749f59531158cd1f2ed0b60
- apps/vscode/src/sdk/__tests__/tdp04.real-capture.test.ts
  blob=ca7bfb61ca7a66650e9904f3ab421158d1bdb87e
  sha256=9da17296b2c61a83306954d3261075e6b165470ba2bedd09b1ccb8c79d30896c
- tools/formal-verification/verification/tdp04.decomposition-profiler.dfy
  blob=b8d52ebbe655077f95cf78d73459816525bbc2ad
  sha256=a8ce2fd2190354416f91ccb3a0d8ad730944b9df69c3251a5c5d38fa1a3dbce2

## Executed qualification (actual observation)
- RED (parent, unmodified): receipts/R01-R08-red.json (all eight reproduced).
- GREEN unit tests: 55 passed (54 tdp04.decomposition-profiler + 1 tdp04.real-capture)
  — receipts/C1-Q01-green-unit-tests.txt.
- Formal: Dafny 4.11.0, `dafny verify tools/formal-verification/verification/tdp04.decomposition-profiler.dfy`
  => "38 verified, 0 errors", exit 0 — receipts/formal-dafny-verify.txt.
  F1–F6 strengthened to model decision inputs (conservation, knownness/checked arithmetic,
  coverage monotonicity, schema/basis, scope/identity, graph/time soundness) with
  non-vacuity and R01–R08 negative witnesses.
- Gates: repository-hygiene PASS; extension-typecheck (tsc --noEmit) PASS;
  scoped biome lint PASS; `git diff --check` PASS — receipts/gate-*.txt.

## Honest limits (D2 reopen conditions for full D1)
- Distinct receipts not yet produced for: C1-Q02 real ZIP/member/profile digest witness
  (real-capture test passes, digests not separately captured); C1-Q03 public-CLI
  repeatability/determinism + malformed raw-JSONL guard; C1-Q04 explicit legacy
  version-first regression enumeration; separate F1–F6 -> TS correspondence map artifact.
- Classification: FORMAL_QUALIFICATION=PROVED_ABSTRACT_CONTRACT (abstract model only;
  no JSON/ZIP/UTF-8/hash/IO/live-model proof); RUNTIME_CORRESPONDENCE=EXECUTED_PASS
  for R01–R08 via actual profileRecord unit tests.
- LIVE_QUALIFICATION=PENDING_OPERATOR.
