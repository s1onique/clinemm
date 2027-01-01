# HISTORICAL FAILURE NOTE — NOT_ACCEPTED, ZERO_CREDIT

**Status: NOT_ACCEPTED. ZERO_CREDIT. Historical diagnostics only.**

This root records a **failed** C7-R2 segment attempt. It is **not** a successful
qualification, **not** an acceptance, and grants **no** credit toward the frozen
46-mutant aggregate. No manifest and no receipt exist in this root; none may be
synthesized or back-filled.

- Execution owner recorded by `segment-plan.json`:
  `ACT-CLINEMM-CTX-01-C7-SOURCE-BOUND-SEGMENT-AND-NATIVE-CURRENT-CLOSURE-01`
- Subject: `ctx01c2.bounded-context-accounting`
- Scope: `CTX01_C2_BOUNDED_LIFETIME_COVERAGE_CAPACITY_AND_NATIVE_CURRENT_COMPOSED_QUALIFICATION`
- Plan-bound qualifying subject: commit `91eb6f1e4ea32731d5c8176d670d1495cf21fcf5`,
  tree `f26074e0167c5badbdaa260c8e664ed0ed9f9f47`
  (`closureFingerprint` `63880978827f4346048a26af8940f0448ce3fec23e51dbd5caf3b48c922b4f12`)
- Plan id: `3b39d3f19629ca260479acfee802b1fb7de2639d3d5cd4a4173e1ffd6f0ed79e`

## Attempt results (as measured on disk)

| Artifact | Actual result | Credit |
| --- | --- | --- |
| `segments/seg-01/attempt-1` | child exit 2; comparator `MISMATCH` rows carried ANSI colour escapes, so the anchored classifier did not see them | 0 |
| `segments/seg-01/attempt-2` | child completed with `total=3 detected=3 invalid=0` (M01/M02/M03 `DIFFERENTIAL_DETECTED`); the writer then reported `ok:false` with `ARTIFACT_BYTES_INVALID:segment.rawStderr`; **no manifest was written** | 0 |

`attempt-2/runner-out.json` measures `total: 3`, `detected: 3`, `invalid: 0`,
`requested`/`executed` `[M01, M02, M03]`, each row `outcome:
DIFFERENTIAL_DETECTED` with `exitCode: 1` and `compared=95 mismatches=57`,
plus `baselineVerifyExit: 0` (`114 verified, 0 errors`).

## Root cause of the failed acceptance (P0, empty diagnostic artifact)

`segments/seg-01/attempt-2/campaign.stderr.bin` is **exactly 0 bytes**:

- measured length: `0`
- measured sha256: `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`

The child legitimately emitted no stderr. The segment validator rejected the
zero-length diagnostic binding (`ARTIFACT_BYTES_INVALID` structurally, and
`ARTIFACT_EMPTY` on the disk/view re-read path), so the finalizer never wrote a
schema-2 manifest. This is a receiving-side defect, not a semantic failure of
the three arms.

## Custody

The bytes in this root are **preserved verbatim** and were committed as a single
evidence-only historical diagnostic custody commit. This note is the only added
file. The failure classification and the plan-bound commit/tree above are
unchanged. No manifest, receipt, or candidate was created.

This historical diagnostic root is **never** admitted as fresh evidence for a
successor execution: a fresh execution owner and fresh confined root are
required, and the failed plan (bound to the old qualifying subject) may not be
rebound or manually migrated.
