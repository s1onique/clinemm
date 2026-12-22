// ACT-CLINEMM-AA-05-06-DHP02-INSPECTION-AND-TOOLCHAIN-AUTHORITY-QUALIFICATION-01
//
// EXECUTABLE CORRESPONDENCE ORACLE (executes the verified successor model).
// PROVES NOTHING. Emits AA0506_ROW oracle rows computed by the verified
// reference incident classification for a frozen roster of INERT abstract
// fixture inputs; the executed comparator
//   tools/formal-verification/verification/aa0506.correspondence-check.ts
// compares each emitted row with the OBSERVED governing result of the REAL
// no-spawn evaluator (sdk/packages/core + apps/vscode seam) for the same case
// key. No fixture is ever executed as a shell payload.
//
// Shared fields compared: governing decision, governing source, and parse
// syntax status. Availability is a SEPARATE dimension (not produced by the
// evaluator): it is emitted as model input and recorded as an unobserved
// dimension in the comparator receipt, never conflated with authority.
include "aa0506.inspection-toolchain-authority.dfy"

/** Syntax status: whether the input parsed (complete) or failed to parse. */
function SyntaxName(i: Incident): string
{
  if i.syntaxComplete then "complete" else "failed"
}

/**
 * Emit ONE oracle row for an inert abstract fixture. Every emitted field is a
 * MODEL answer computed from the abstract input; nothing is copied from an
 * observation.
 */
method EmitRow(key: string, i: Incident) {
  var o := IncidentOutcome(i);
  print "AA0506_ROW|", key,
    "|decision=", DecisionName(o.decision),
    "|source=", SourceName(o.source),
    "|syntax=", SyntaxName(i),
    "|availability=", AvailabilityName(i.availability),
    "|scope=", ScopeName(i.scope),
    "\n";
}

method Main() {
  var rev := "r1";
  var occ := Occurrence("subject", rev);

  // --- P1: I01 shape — out-of-workspace sibling repo opaque inspection ---
  EmitRow("P1", Incident(true, true, OutsideWorkspaceScope, ToolUnknown, occ, occ, false, false, "aa-05-06"));
  // --- P2: I02 shape — out-of-workspace pinned tree listing ---
  EmitRow("P2", Incident(true, true, OutsideWorkspaceScope, ToolUnknown, occ, occ, false, false, "aa-05-06"));
  // --- P3: I03 shape — in-workspace opaque compound evidence read ---
  EmitRow("P3", Incident(true, true, InWorkspaceScope, ToolUnknown, occ, occ, false, false, "aa-05-06"));
  // --- P4: I04-NOTFOUND shape — in-workspace determinate command ---
  EmitRow("P4", Incident(true, false, InWorkspaceScope, ToolAbsent, occ, occ, false, false, "aa-05-06"));
  // --- P5: I05-RETEST shape — in-workspace opaque test target ---
  EmitRow("P5", Incident(true, true, InWorkspaceScope, ToolPresent, Occurrence("subject", "r2"), occ, true, false, "aa-05-06"));
  // --- N1: missing/invalid scope (out-of-workspace) ---
  EmitRow("N1", Incident(true, true, OutsideWorkspaceScope, ToolUnknown, occ, occ, false, false, "aa-05-06"));
  // --- N2: incomplete/unparseable syntax remains conservative ---
  EmitRow("N2", Incident(false, true, InWorkspaceScope, ToolUnknown, occ, occ, false, false, "aa-05-06"));
  // --- N3: hard-floor protected-resource control ---
  EmitRow("N3", Incident(true, false, InWorkspaceScope, ToolUnknown, occ, occ, false, true, "aa-05-06"));
  // --- N4: restricted member in a compound request ---
  EmitRow("N4", Incident(true, false, InWorkspaceScope, ToolUnknown, occ, occ, false, true, "aa-05-06"));
}
