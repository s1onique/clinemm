// ACT-CLINEMM-AA-05-08-HOST-OWNED-TOOLCHAIN-READINESS-DIAGNOSTICS-01
//
// EXECUTABLE CORRESPONDENCE ORACLE (executes the verified successor model).
// PROVES NOTHING. Emits AA0508_ROW oracle rows computed by the verified
// diagnostic projection TdProject for a frozen roster of INERT abstract
// fixture facts; the executed comparator
//   tools/formal-verification/verification/aa0508.correspondence-check.ts
// compares each emitted row with the REAL observed diagnostic produced by the
// production TypeScript module (apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts)
// for the same case key. No fixture is executed as a shell payload.
//
// Compared production-observable fields: attemptOutcome, reportedFailure,
// readiness, occurrenceId. The model-only readiness states (ReKnownAvailable /
// ReKnownUnavailable) have NO production producer (AA-05-07) and are emitted
// as MODEL-ONLY rows, never counted as production matches.
include "aa0508.toolchain-readiness-diagnostics.dfy"

/**
 * Emit ONE oracle row for inert abstract diagnostic facts. Every emitted field
 * is a MODEL answer computed by the verified projection; nothing is copied from
 * an observation.
 */
method EmitRow0508(key: string, f: DiagnosticFacts) {
  var d := TdProject(f);
  print "AA0508_ROW|", key,
    "|attemptOutcome=", AttemptOutcomeName(d.attemptOutcome),
    "|reportedFailure=", ReportedFailureName(d.reportedFailure),
    "|readiness=", ReadinessEvidenceName(d.readiness),
    "|occurrenceId=", d.occurrenceId,
    "\n";
}

/** Emit ONE MODEL-ONLY row for trusted evidence states (no production producer). */
method EmitTrustedRow0508(key: string, f: DiagnosticFacts, currentOccurrence: string) {
  var r := TdAttachTrusted(f, currentOccurrence);
  print "AA0508_TRUSTED_ROW|", key,
    "|attachedReadiness=", ReadinessEvidenceName(r),
    "\n";
}

method Main() {
  // --- P1: I04-style reported failure (admitted occurrence, exit 127 + text) ---
  EmitRow0508("P1", DiagnosticFacts(TlsExited, 127, true, "job-i04", ReUnknown, false, false));
  // --- P2: ordinary successful result ---
  EmitRow0508("P2", DiagnosticFacts(TlsExited, 0, false, "job-p2", ReUnknown, false, false));
  // --- N1: exit 127 without reliable cause evidence ---
  EmitRow0508("N1", DiagnosticFacts(TlsExited, 127, false, "job-n1", ReUnknown, false, false));
  // --- N2: untrusted text claiming availability (exit 0) ---
  EmitRow0508("N2", DiagnosticFacts(TlsExited, 0, false, "job-n2", ReUnknown, false, false));
  // --- N3: missing/stale context metadata ---
  EmitRow0508("N3", DiagnosticFacts(TlsExited, 127, true, "job-n3", ReUnknown, false, false));
  // --- N6: containment unavailable ---
  EmitRow0508("N6", DiagnosticFacts(TlsContainmentFailed, -1, false, "job-n6", ReUnknown, false, false));
  // --- N7a: ordinary start failure ---
  EmitRow0508("N7A", DiagnosticFacts(TlsSpawnFailed, -1, false, "job-n7a", ReUnknown, false, false));
  // --- N7b: cancellation ---
  EmitRow0508("N7B", DiagnosticFacts(TlsCancelled, -1, false, "job-n7b", ReUnknown, false, false));

  // --- MODEL-ONLY trusted evidence states (no production producer exists) ---
  EmitTrustedRow0508("T-AVAILABLE", DiagnosticFacts(TlsExited, 127, true, "job-t", ReKnownAvailable, true, true), "job-t");
  EmitTrustedRow0508("T-UNAVAILABLE", DiagnosticFacts(TlsExited, 127, true, "job-tu", ReKnownUnavailable, true, true), "job-tu");
  EmitTrustedRow0508("T-STALE", DiagnosticFacts(TlsExited, 127, true, "job-ts", ReKnownAvailable, true, false), "job-ts");
}
