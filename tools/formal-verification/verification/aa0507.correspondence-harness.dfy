// ACT-CLINEMM-AA-05-07-EXPLICIT-TASK-SCOPED-RESOURCE-AND-TOOLCHAIN-AUTHORITY-01
//
// EXECUTABLE CORRESPONDENCE ORACLE (executes the verified successor model).
// PROVES NOTHING. Emits AA0507_ROW oracle rows computed by the verified
// reference incident/resource classification for a frozen roster of INERT
// abstract fixture inputs; the executed comparator
//   tools/formal-verification/verification/aa0507.correspondence-check.ts
// compares each emitted row with the OBSERVED governing result of the REAL
// no-spawn evaluator for the same case key. No fixture is executed as a shell
// payload.
//
// Shared fields compared: governing decision, governing source, and parse
// syntax status. Availability/readiness is a SEPARATE dimension (not produced
// by the evaluator): it is emitted as model input and recorded as an
// unobserved dimension in the comparator receipt, never conflated with
// authority.
include "aa0507.task-resource-toolchain-authority.dfy"

/** Syntax status: whether the input parsed (complete) or failed to parse. */
function SyntaxName0507(i: Incident): string
{
  if i.syntaxComplete then "complete" else "failed"
}

/**
 * Emit ONE oracle row for an inert abstract incident fixture. Every emitted
 * field is a MODEL answer computed from the abstract input; nothing is copied
 * from an observation.
 */
method EmitRow0507(key: string, i: Incident) {
  var o := IncidentOutcome(i);
  print "AA0507_ROW|", key,
    "|decision=", DecisionName(o.decision),
    "|source=", SourceName(o.source),
    "|syntax=", SyntaxName0507(i),
    "|availability=", AvailabilityName(i.availability),
    "|scope=", ScopeName(i.scope),
    "\n";
}

/**
 * Emit ONE oracle row for an abstract scoped-read admission (model-only,
 * never copied from production). `adm` is computed by the verified
 * ScopedReadAdmitted seam.
 */
method EmitReadRow0507(key: string, g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool) {
  var adm := ScopedReadAdmitted(g, r, rd, trust);
  print "AA0507_READ_ROW|", key,
    "|admitted=", adm,
    "|readiness=", ReadinessName(rd),
    "|grantOperation=", OperationName(g.operation),
    "|requestOperation=", OperationName(r.operation),
    "\n";
}

method Main() {
  var rev := "r1";
  var occ := Occurrence("subject", rev);

  // --- P1: I01 shape — out-of-workspace sibling repo opaque inspection ---
  EmitRow0507("P1", Incident(true, true, OutsideWorkspaceScope, ToolUnknown, occ, occ, false, false, "aa-05-07"));
  // --- P2: I02 shape — out-of-workspace pinned tree listing ---
  EmitRow0507("P2", Incident(true, true, OutsideWorkspaceScope, ToolUnknown, occ, occ, false, false, "aa-05-07"));
  // --- P3: I03 shape — in-workspace opaque compound evidence read ---
  EmitRow0507("P3", Incident(true, true, InWorkspaceScope, ToolUnknown, occ, occ, false, false, "aa-05-07"));
  // --- P4: I04-NOTFOUND shape — in-workspace determinate command ---
  EmitRow0507("P4", Incident(true, false, InWorkspaceScope, ToolAbsent, occ, occ, false, false, "aa-05-07"));
  // --- P5: I05-RETEST shape — in-workspace opaque test target ---
  EmitRow0507("P5", Incident(true, true, InWorkspaceScope, ToolPresent, Occurrence("subject", "r2"), occ, true, false, "aa-05-07"));
  // --- N1: missing/invalid scope (out-of-workspace) ---
  EmitRow0507("N1", Incident(true, true, OutsideWorkspaceScope, ToolUnknown, occ, occ, false, false, "aa-05-07"));
  // --- N2: incomplete/unparseable syntax remains conservative ---
  EmitRow0507("N2", Incident(false, true, InWorkspaceScope, ToolUnknown, occ, occ, false, false, "aa-05-07"));
  // --- N3: hard-floor protected-resource control ---
  EmitRow0507("N3", Incident(true, false, InWorkspaceScope, ToolUnknown, occ, occ, false, true, "aa-05-07"));
  // --- N4: restricted member in a compound request ---
  EmitRow0507("N4", Incident(true, false, InWorkspaceScope, ToolUnknown, occ, occ, false, true, "aa-05-07"));

  // --- Scoped-read model rows (MODEL-ONLY, never compared to a production
  //     observed field because no positive production scoped-read witness is
  //     established; labelled model-only in the comparator receipt). ---
  var lawfulGrant := TaskResourceGrant("/repo/a", OpRead, "task-1", "owner-1", 7, true, false);
  var lawfulReq := ScopedRead("/repo/a", OpRead, "task-1", "owner-1", 7, true);
  EmitReadRow0507("SR1-LAWFUL", lawfulGrant, lawfulReq, ReadyAvailable, true);
  EmitReadRow0507("SR2-READINESS-ABSENT", lawfulGrant, lawfulReq, ReadyUnavailable, true);
  EmitReadRow0507("SR3-READINESS-UNKNOWN", lawfulGrant, lawfulReq, ReadyUnknown, true);
  EmitReadRow0507("SR4-MISSING-CONSENT", TaskResourceGrant("/repo/a", OpRead, "task-1", "owner-1", 7, false, false), lawfulReq, ReadyAvailable, true);
  EmitReadRow0507("SR5-REVOKED-CONSENT", TaskResourceGrant("/repo/a", OpRead, "task-1", "owner-1", 7, true, true), lawfulReq, ReadyAvailable, true);
  EmitReadRow0507("SR6-OUT-OF-RESOURCE", lawfulGrant, ScopedRead("/repo/b", OpRead, "task-1", "owner-1", 7, true), ReadyAvailable, true);
  EmitReadRow0507("SR7-EXEC-OUT-OF-OPERATION", TaskResourceGrant("/repo/a", OpExecute, "task-1", "owner-1", 7, true, false), lawfulReq, ReadyAvailable, true);
  EmitReadRow0507("SR8-CONTAINMENT-UNAVAILABLE", lawfulGrant, ScopedRead("/repo/a", OpRead, "task-1", "owner-1", 7, false), ReadyAvailable, true);
}
