/*
 * ACT-CLINEMM-IEBC-01-C6 — QUALIFICATION-ONLY COMPILED ORACLE HARNESS (W4 / X).
 *
 * This file INCLUDES the canonical verified C6 model verbatim (no second
 * model) and adds ONLY a compilable entrypoint that EVALUATES the model's
 * decision functions on a FROZEN concrete roster and prints the decisions.
 *
 * The printed decisions are the oracle side of the X correspondence. They are
 * produced by the COMPILED model computation - never by a hand-authored golden,
 * never by a handwritten TypeScript mirror of the model, and never by the
 * production producer describing itself.
 *
 * Roster keys are frozen here BEFORE execution. The producer side (real
 * production seams) is observed separately and compared against these lines by
 * the strict comparator.
 *
 * ABSTRACTION BOUNDARY: as in the model, serialized size is an integer cost and
 * durable measurement is an integer bound to (identity, revision). Nothing here
 * claims to prove JSON/ZIP/filesystem internals.
 */

include "iebc01c6.exact-subject.model.dfy"

module IEBC01C6Oracle {

  import opened IEBC01C6
  import opened IEBC01C3

  /** F01 classification tag - the classification is OBSERVABLE, not the number. */
  function ClassTag(c: Classification): string {
    match c
    case AbsentDefault8 => "ABSENT_DEFAULT_8"
    case InvalidDefaultEight(_) => "INVALID_DEFAULT_8"
    case ExplicitOperatorEnvironment => "OPERATOR_ENVIRONMENT"
  }

  function ProvenanceTag(p: Provenance): string {
    match p
    case CapturedMib(_) => "CAPTURED"
    case LegacyUnknown => "LEGACY_UNKNOWN"
  }

  method PrintConfig(key: string, input: ConfigInput) {
    var mib := ResolvedMib(input);
    var pol := PolicyForMib(mib);
    print key, "|class=", ClassTag(Classify(input)), "|mib=", mib,
      "|P=", pol.perIncidentBytes, "|A=", pol.aggregateRetainedBytes,
      "|E=", pol.exportMemberBytes, "|count=", pol.retainedCount, "\n";
  }

  method PrintVerdict(key: string, v: Verdict) {
    match v
    case Verified(b) => print key, "|verdict=VERIFIED|bytes=", b, "\n";
    case Unverifiable => print key, "|verdict=UNVERIFIABLE\n";
  }

  method PrintExact(key: string, s: StoreState, count: int, aggregate: int) {
    print key, "|inventoryKnown=", s.inventoryKnown,
      "|evictionSucceeded=", s.evictionSucceeded,
      "|entries=", |s.entries|,
      "|verifiedSum=", VerifiedSum(s.entries, s.primaries, 0),
      "|exact=", ReceiptExact(s, count, aggregate), "\n";
  }

  /**
   * C7 W1 — the export authority is computed by the COMPILED model on TWO
   * distinct axes and printed separately:
   *   capturedTag  — the immutable HISTORY tag (CAPTURED / LEGACY_UNKNOWN)
   *   currentBound — the CURRENT normalized policy's export bound E
   * Absence of captured provenance is reported truthfully and is never printed
   * as a refusal: admission is the separate F06 `ExportC6Decide`.
   */
  method PrintAuthority(key: string, a: ExportAuthority) {
    print key, "|captured=", ProvenanceTag(a.capturedTag),
      "|currentBound=", a.currentBound, "\n";
  }

  method PrintExport(key: string, d: C6Export) {
    match d
    case C6ExportAccepted(t) => print key, "|accepted=true|totalBytes=", t, "\n";
    case C6ExportRefused(r, t) => print key, "|accepted=false|reason=", r, "|totalBytes=", t, "\n";
  }

  method Main() {
    print "IEBC01C6_ORACLE_V1\n";

    // ---------------- F01 policy classification ----------------
    PrintConfig("F01-absent", Absent);
    PrintConfig("F01-explicit-8", Present(['8']));
    PrintConfig("F01-leading-zero-08", Present(['0', '8']));
    PrintConfig("F01-explicit-2", Present(['2']));
    PrintConfig("F01-out-of-domain-9", Present(['9']));

    // ---------------- F04 durable quota truth ----------------
    // P0-1: a MEASURED entry with a STALE recorded cost is re-measured at the
    // ACTUAL byte length of the newer same-identity revision.
    var p01Entry := QuotaEntry(1, 1, 5000, Measured);
    var p01Primary := PrimaryDoc(1, 2, 6000, true);
    PrintVerdict("F04-P0-1-stale-measured", Verify(p01Entry, p01Primary));

    // P0-2: a previously measured primary that is GONE is never a silent zero.
    PrintVerdict("F04-P0-2-missing-primary", Verify(p01Entry, PrimaryDoc(1, 2, 0, false)));
    // ...and a document claiming another identity is not this entry's measurement.
    PrintVerdict("F04-P0-2b-foreign-identity", Verify(p01Entry, PrimaryDoc(9, 2, 6000, true)));
    // ...nor is an OLDER revision.
    PrintVerdict("F04-P0-2c-older-revision", Verify(p01Entry, PrimaryDoc(1, 0, 6000, true)));
    // ...and the healthy positive control is an exact measurement.
    PrintVerdict("F04-healthy-verified", Verify(p01Entry, PrimaryDoc(1, 1, 5000, true)));

    // Exact receipts: a healthy store is exact; one unverifiable entry forbids it.
    var healthy := StoreState([p01Entry], [PrimaryDoc(1, 1, 5000, true)], true, true);
    PrintExact("F04-exact-healthy", healthy, 4, 12582912);
    var missing := StoreState([p01Entry], [PrimaryDoc(1, 2, 0, false)], true, true);
    PrintExact("F04-exact-missing-primary", missing, 4, 12582912);
    PrintExact("F04-exact-stale-revision", StoreState([p01Entry], [p01Primary], true, true), 4, 12582912);

    // P0-3: inventory uncertainty is CONSERVED across ordinary writes.
    var unknown := StoreState([p01Entry], [PrimaryDoc(1, 1, 5000, true)], false, true);
    PrintExact("F04-P0-3-unknown-inventory", unknown, 4, 12582912);
    var afterWrite := Persist(unknown, QuotaEntry(2, 1, 700, Measured), PrimaryDoc(2, 1, 700, true));
    PrintExact("F04-P0-3-after-write", afterWrite, 4, 12582912);
    // ...but a genuinely reconciled complete roster IS exact (realizable).
    PrintExact("F04-P0-3-reconciled", StoreState([p01Entry], [PrimaryDoc(1, 1, 5000, true)], true, true), 4, 12582912);

    // ---------------- F05 captured provenance vs CURRENT authority ----------------
    PrintAuthority("F05-captured-8-current-2", AuthorityFor(CapturedMib(8), 2));
    PrintAuthority("F05-captured-2-current-8", AuthorityFor(CapturedMib(2), 8));
    PrintAuthority("F05-legacy-unknown", AuthorityFor(LegacyUnknown, 8));

    // Reconciling the index never rewrites the sealed original.
    var sealedOriginal := SealedOriginal(CapturedMib(8), 1234, 987654);
    var reconciledOriginal := ReconcileIndex(sealedOriginal, 2);
    print "F05-reconcile-immutable|mibTag=", ProvenanceTag(reconciledOriginal.mib),
      "|bytes=", reconciledOriginal.bytes, "|hash=", reconciledOriginal.hash,
      "|unchanged=", reconciledOriginal == sealedOriginal, "\n";

    // ---------------- F06 export admission over the REAL member set ----------------
    var e8 := ExportBoundFor(8);
    print "F06-bound|E8=", e8, "\n";
    PrintExport("F06-incomplete-archive", ExportC6Decide(ArchiveIncomplete, e8));
    PrintExport("F06-accepted-total-includes-manifest", ExportC6Decide(ArchiveComplete([10, 20], 5), 35));
    PrintExport("F06-over-bound-refused", ExportC6Decide(ArchiveComplete([10, 20], 5), 34));
    PrintExport("F06-E-minus-1", ExportC6Decide(ArchiveComplete([e8 - 11], 10), e8));
    PrintExport("F06-E-exact", ExportC6Decide(ArchiveComplete([e8 - 10], 10), e8));
    PrintExport("F06-E-plus-1", ExportC6Decide(ArchiveComplete([e8 - 9], 10), e8));
  }
}
