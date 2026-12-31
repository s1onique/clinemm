# ACT-CLINEMM-TDI-01-C4 — W4 strict compiled executable correspondence evidence

Subject: ACT-CLINEMM-TDI-01-C4-RECEIVING-BINDING-FRESHNESS-AND-NATIVE-ACCEPTANCE-01
Entry subject: HEAD 720b2b758a127d8754497a06f139d23695dfa7ad / tree a66d3ec0e66ff5972858e1d6a61915b16a686313.
W2 repaired source committed at 5a88bb233a366f23c3e893f629492d60e2ddcf8c.
W3 formal (F03/F04 freshness boundary) committed at ce29a9d6b83996b4b68e54fe9409d8e5ab1637bf.

## What W4 does

It executes the COMPILED verified Dafny oracle
(`tdi01.correspondence-harness.dfy`, `dafny build --target:js`) and the
INDEPENDENT production collector (`tdi01.observed-rows.produce.ts`, which drives
the real production modules) on the SAME keyed inputs, and diffs them with the
strict comparator (`tdi01.correspondence-check.ts`).

## C4 roster — 12 production-reproducible decision keys (appended to the C3 40)

The W3 draft C4 emitters emitted the opaque `ee:<n>`/`tb:<n>` numeric token,
which is a PROCESS-GLOBAL production mint counter and therefore NOT a
deterministic observable. W4 finalised the C4 oracle emitters to production
DECISION fields only:

| Key | Field schema | Oracle decision = production decision |
| --- | --- | --- |
| C4R01-INITIAL-VALID | effective | RESOLVED |
| C4R01-RETARGET-UNAVAILABLE | effective | UNAVAILABLE:tool_content_mismatch |
| C4R01-OLD-BINDING-INVALIDATED | invalidated | true |
| C4R03-UNCHANGED-STABLE | stable | true |
| C4R02-PRODUCER-EXECUTES-WHEN-VALID | executed\|invocations | true\|1 |
| C4R02-CURRENT-BINDING-RECEIPT-ACCEPTED | receipt | ACCEPTED |
| C4R02-PRODUCER-REFUSES-BEFORE-INVOKING | executed\|invocations | false\|0 |
| C4R02-STALE-RECEIPT-NOT-QUALIFY-AFTER-RETARGET | receipt | REJECTED |
| C4R04-RECOVERY-NEW-BINDING | newBinding | true |
| C4R04-OLD-RECEIPT-AFTER-RECOVERY-REJECTED | receipt | REJECTED |
| C4R05-INVALID-CONFIGURED-UNAVAILABLE | effective | UNAVAILABLE:tool_content_mismatch |
| C4R05-AMBIENT-UNCHANGED-LANE | provenance | default-ambient |

Harness helpers added (harness-level; the model `.dfy` is UNCHANGED by W4):
`EffectiveDecisionName`, `ProducerExecutedName`/`ProducerInvocations`,
`LegacyProvenance` (TdiNoSelection -> `default-ambient`, TdiSelected -> `configured`).

## Production collector (real modules, no ported model, no injected outcome)

The C4 block of `tdi01.observed-rows.produce.ts`, per variant:
- builds the REAL C2 resolver (`createHostToolchainBindingProvider`) over an
  ephemeral symlink lookup dir and a logging `node` shim;
- wires the REAL freshness-aware configured adapter
  (`createHostExecutionEnvironmentProvider({provenance:"configured",
  observeConfiguredEnvironment})`), which re-observes the C2 resolver on every
  resolve();
- drives the REAL toolchain verification producer
  (`createToolchainVerificationProducer`) with a genuinely minted operator
  authorization and a REAL logging shim so the invocation count is an OBSERVED
  fact (delta of logged invocations around each `verify()`);
- decides receipts through the REAL readiness consumer
  (`deriveContextBoundToolchainReadiness`) over the REAL host observation
  provider;
- drives the REAL C2 retarget (lookup symlink target-a -> target-b, original
  executable intact), recovery (target-c, same content) and the real
  `default-ambient` lane.

## Exact executed commands and results (pinned Dafny 4.11.0 / Z3 4.16.0 / Node 22.22.3)

    cd tools/formal-verification/verification
    XDG_CACHE_HOME=/tmp/nixcache-c4 nix develop path:.. --command dafny verify tdi01.toolchain-dependency-injection.dfy
      Dafny program verifier finished with 126 verified, 0 errors
    XDG_CACHE_HOME=/tmp/nixcache-c4 nix develop path:.. --command dafny verify tdi01.correspondence-harness.dfy
      Dafny program verifier finished with 4 verified, 0 errors   (was 3 before W4 emitters)

    dafny build --target:js tdi01.correspondence-harness.dfy -o /tmp/tdi01-w4/oracle/tdi01-oracle
    node /tmp/tdi01-w4/oracle/tdi01-oracle.js  -> /tmp/tdi01-w4/oracle-rows.txt   (78 TDI01_ROW)
    bun tools/formal-verification/verification/tdi01.observed-rows.produce.ts /tmp/tdi01-w4/observed-rows.txt
        -> 52 TDI01_OBS

    bun tools/formal-verification/verification/tdi01.correspondence-check.ts \
        /tmp/tdi01-w4/oracle-rows.txt /tmp/tdi01-w4/observed-rows.txt
      BASELINE ok=true matchedCorrespondence=52 modelOnly=26
      RESULT baseline=PASS matchedCorrespondence=52 controlsPassed=29/29

## Counts (exact denominators, conservation)

| Quantity | C3 | C4 (W4) | Note |
| --- | --- | --- | --- |
| oracle rows (TDI01_ROW) | 66 | 78 | +12 C4 |
| production rows (TDI01_OBS) | 40 | 52 | +12 C4 |
| matchedCorrespondence | 40 | 52 | 40 C3 conserved + 12 C4 |
| modelOnly (declared `origin=model_only`) | 26 | 26 | conserved unchanged |
| comparator controls | 24 | 29 | 24 inherited + 5 C4, all REJECTED |

The 40 C3 production-matched keys and the 26 model-only rows are CONSERVED
(no stale semantics superseded; no C3 row removed).

## C4 comparator negatives (5, all rejected)

- c4-retarget-not-invalidated — old binding not invalidated
- c4-producer-invoked-after-refusal — producer executed after current refusal
- c4-stale-receipt-after-retarget-accepted — stale receipt qualified
- c4-recovery-reused-old-binding — recovery reused the old binding identity
- c4-stale-but-plausible-equal-path-receipt-accepted — recovery binding has the
  SAME PATH string as the initial binding (only identity differs); the control
  re-accepts the old receipt. This is the required stale-but-plausible control
  where the current decision differs DESPITE equal PATH.

## Output and artifact digests (sha256)

    b3513d8ecaa8fda73f05e44fd7ab3845737beeac2775aa82ab6ddc87d8e9825e  oracle-rows.txt
    91a11d8e37d0ed30c77210dda4929cbac6e1d05468664ad0c21426a25172a5c9  observed-rows.txt
    d137515baf886528e9a3569283b07f9d050843d12b05c453f2f5fd3a606c8833  tdi01.correspondence-harness.dfy
    33339de3d438779a833e2ffa6d9714bb2a22523a176e5f3d105d535186063156  tdi01.observed-rows.produce.ts
    bffe698856d717d743783b65adb287ebbfdc218758d0d968af11bb276cb0530b  tdi01.correspondence-check.ts
    c5caab7a3398bd43eadcf1dbe046c04d60f1e59ac6adb8251794d21e8655c636  tdi01.toolchain-dependency-injection.dfy (UNCHANGED by W4)
    28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8  tools/formal-verification/flake.lock (unchanged)

## Evidence class and honest limits

- Evidence class: EXECUTED model↔production module correspondence
  (compiled verified oracle vs real production modules over a controlled
  ephemeral filesystem fixture). Pure-model rows (`origin=model_only`, 26) are
  reported SEPARATELY and never counted as production observations.
- It establishes that the abstract freshness decision (F03/F04) and the real
  receiving modules agree on the same keyed inputs.
- It does NOT establish an OS-managed launch, OS confinement, filesystem
  immutability or a live model. The producer invocation count is a real
  subprocess invocation of the fixture shim, not an OS sandbox launch.
- The W3 draft rows that used the opaque binding token are SUPERSEDED by the
  W4 production-reproducible decision keys above; each replaced by a stricter
  same-semantics production-matched row.
