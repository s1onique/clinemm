// ACT-CLINEMM-AA-05-13-PRODUCTION-PARSER-AND-TOOLCHAIN-READINESS-QUALIFICATION-01
//
// EXECUTABLE CORRESPONDENCE ORACLE (compiled + executed).
// Emits AA0513_* oracle rows computed from the additive model. Proves nothing
// about production by itself; `aa0513.correspondence-check.ts` compares each
// oracle row with an INDEPENDENT production observation for the same key.
include "aa0513.readiness-correlation.dfy"

function ReadinessName(r: Readiness): string {
  match r
  case KnownAvailable => "KNOWN_AVAILABLE"
  case KnownUnavailable => "KNOWN_UNAVAILABLE"
  case Unknown => "UNKNOWN"
}

datatype TerminalState =
  | TExited | TCancelled | TDeadlineExceeded | TSpawnFailed
  | TContainmentFailed | TNotAdmitted | TUnknown

function OutcomeName(t: TerminalState): string {
  match t
  case TExited => "EXITED"
  case TCancelled => "CANCELLED"
  case TDeadlineExceeded => "DEADLINE_EXCEEDED"
  case TSpawnFailed => "START_FAILED"
  case TContainmentFailed => "CONTAINMENT_UNAVAILABLE"
  case TNotAdmitted => "NOT_ADMITTED"
  case TUnknown => "UNKNOWN"
}

function FieldText(f: FieldValue): string {
  match f
  case Observed(v) => v
  case Unavailable => "UNAVAILABLE"
}

/** Readiness-probe rows: readiness + reported only (no terminal observed). */
method EmitReadiness(key: string, e: ReadinessEvidence)
{
  var a := Attempt(false, false, ResolveReadiness(e));
  print "AA0513_ROW|", key,
    "|readiness=", ReadinessName(ResolveReadiness(e)),
    "|reported=", ReportedCategory(a), "\n";
}

/** Toolchain rows: readiness + reported + production attempt outcome. */
method EmitTool(key: string, a: Attempt, t: TerminalState)
{
  print "AA0513_ROW|", key,
    "|readiness=", ReadinessName(a.authoritativeAvailability),
    "|reported=", ReportedCategory(a),
    "|outcome=", OutcomeName(t), "\n";
}

/** Correlation rows: historical row returned unchanged by CorrelateHistorical. */
method EmitCorrelation(h: IncidentRow, p: IncidentRow)
{
  var c := CorrelateHistorical(h, p);
  print "AA0513_CORR|", h.key,
    "|artifactIdentity=", FieldText(c.artifactIdentity),
    "|contextIdentity=", FieldText(c.contextIdentity),
    "|parserStatus=", FieldText(c.parserStatus),
    "|decision=", FieldText(c.decision),
    "|admission=", FieldText(c.admission),
    "|terminal=", FieldText(c.terminal), "\n";
}

method Main()
{
  // --- Readiness probe roster (artifact / source / absent / stale) ---------
  // Context-matched availability was OBSERVED by the production helper probe
  // for the installed artifacts and the checkout helper.
  EmitReadiness("R-ARTIFACT-2767", ContextMatchedEvidence(true));
  EmitReadiness("R-ARTIFACT-90A", ContextMatchedEvidence(true));
  EmitReadiness("R-REPO", ContextMatchedEvidence(true));
  // Presence WITHOUT a parse probe (artifact present only): UNKNOWN.
  EmitReadiness("R-PARTIAL", ArtifactPresentOnly);
  // Helper absent for the platform: no evidence at all.
  EmitReadiness("R-ABSENT", NoEvidence);
  // Helper path resolves to a non-existent binary (stale identity).
  EmitReadiness("R-STALE", StaleOrForeignIdentity);

  // --- Toolchain rows (AA-05-08 diagnostic vocabulary) --------------------
  EmitTool("T-P1", Attempt(true, true, Unknown), TExited);
  EmitTool("T-CLEAN", Attempt(false, false, Unknown), TExited);
  EmitTool("T-CONTAINMENT", Attempt(false, true, Unknown), TContainmentFailed);
  EmitTool("T-SPAWN", Attempt(false, true, Unknown), TSpawnFailed);
  EmitTool("T-L03-SHAPE", Attempt(false, true, Unknown), TExited);

  // --- Correlation rows: frozen historical keys L01..L05 -----------------
  // Every historical field is UNAVAILABLE; the prospective row carries
  // observed values and MUST NOT upgrade the historical row.
  var hist := IncidentRow("L01",
    Unavailable, Unavailable, Unavailable, Unavailable,
    Observed("ADMITTED_AND_EXECUTED"), Observed("SUCCESS_TRUE"));
  var prosp := IncidentRow("L01",
    Observed("ARTIFACT-2767"), Observed("CTX-PROSPECTIVE"),
    Observed("COMPLETE"), Observed("ASK"), Observed("ADMITTED"),
    Observed("SUCCESS_TRUE"));
  EmitCorrelation(hist, prosp);

  EmitCorrelation(IncidentRow("L02",
    Unavailable, Unavailable, Unavailable, Unavailable,
    Observed("ADMITTED_AND_EXECUTED"), Observed("SUCCESS_TRUE")), prosp);
  EmitCorrelation(IncidentRow("L03",
    Unavailable, Unavailable, Unavailable, Unavailable,
    Observed("ADMITTED_AND_EXECUTED"), Observed("SUCCESS_TRUE")),
    IncidentRow("L03",
      Observed("ARTIFACT-2767"), Observed("CTX-PROSPECTIVE"),
      Observed("COMPLETE"), Observed("ASK"), Observed("ADMITTED"),
      Observed("SUCCESS_TRUE")));
  EmitCorrelation(IncidentRow("L04",
    Unavailable, Unavailable, Unavailable, Unavailable,
    Observed("ADMITTED_AND_EXECUTED"), Observed("SUCCESS_TRUE")), prosp);
  EmitCorrelation(IncidentRow("L05",
    Unavailable, Unavailable, Unavailable, Unavailable,
    Observed("ADMITTED_AND_EXECUTED"), Observed("SUCCESS_TRUE")), prosp);

  // --- MODEL-ONLY witness rows (never counted as production matches) ------
  print "AA0513_WITNESS|W-ABSENCE-NOT-INFERABLE|absenceInferable=",
    InstallationAbsenceInferable(Attempt(true, true, Unknown)), "\n";
  print "AA0513_WITNESS|W-EVIDENCE-NO-DECISION-CHANGE|decision=",
    if Authorize(DecisionAsk, ContextMatchedEvidence(true)) == DecisionAsk
      then "DecisionAsk" else "MUTATED", "\n";
  print "AA0513_WITNESS|W-NO-RETRY|retry=",
    if RetryTriggered(ContextMatchedEvidence(true)) then "true" else "false", "\n";
  print "AA0513_WITNESS|W-PARTIAL-UNKNOWN|readiness=",
    ReadinessName(ResolveReadiness(ArtifactPresentOnly)), "\n";
  print "AA0513_WITNESS|W-PROJECTION|projected=",
    ProjectedField(Observed("zsh:1: command not found: bun")), "\n";
}
