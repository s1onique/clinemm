// ACT-CLINEMM-ALM-01-C1-SANDBOX-CAPABILITY-LEARNING-AND-EXECUTABLE-CLOSURE-01 (W5)
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified ALM C1 contract).
// PROVES NOTHING. Emits typed keyed rows for the compiled-prediction family (E)
// of the executable correspondence. The harness NEVER invents a runtime
// measurement: runtime-only observations (T) come from the real receiving seam.
include "alm01c1.learn-admission.dfy"

import opened Alm01C1

function ShadowName(k: ShadowKind): string
{
  match k
  case Allow => "allow"
  case Ask => "ask"
  case Deny => "deny"
}

function SourceName(s: ShadowSource): string
{
  match s
  case DiscretionaryOpaque => "host_mode_all_opaque_authority_indeterminate"
  case DiscretionaryArgv => "host_mode_all_argv_projection_indeterminate"
  case HardFloorRisk => "risk_hard_floor"
  case OtherSource => "other"
}

function RefusalName(r: RefusalShape): string
{
  match r
  case NoClass => "absent"
  case OnlyAvoidable => "only_avoidable"
  case NonAvoidable => "non_avoidable"
}

function DispName(d: Disposition): string
{
  match d
  case OrdinaryAllow => "ordinary_allow"
  case LearnAdmitted => "learn_admitted"
  case Protected => "protected"
  case NoIntervention => "no_intervention"
}

function B(b: bool): string { if b then "true" else "false" }

function OptName(o: NatOpt): string
{
  match o
  case Absent => "absent"
  case Present(_) => "present"
}

method EmitSelector(key: string, f: Facts) {
  var d := Selector(f);
  print "ALM01C1_ROW|", key,
    "|shadow=", ShadowName(f.shadowKind),
    "|source=", SourceName(f.source),
    "|refusal=", RefusalName(f.refusal),
    "|hostModeAll=", B(f.hostModeAll),
    "|mandatorySeatbelt=", B(f.hostMandatorySeatbelt),
    "|supportedRoute=", B(f.supportedRoute),
    "|backendAvailable=", B(f.backendAvailable),
    "|consentCurrent=", B(f.consentCurrent),
    "|envelopeBound=", B(f.envelopeBound),
    "|envelopeMatches=", B(f.envelopeMatches),
    "|exactSubject=", B(f.exactSubject),
    "|occurrenceReserved=", B(f.occurrenceReserved),
    "|disposition=", DispName(d), "\n";
}

method EmitReceiving(key: string, r: Receiving) {
  print "ALM01C1_RECV_ROW|", key,
    "|admitted=", B(r.admitted),
    "|generationMatch=", B(r.generation == r.admittedGeneration),
    "|ownerLive=", B(r.ownerLive),
    "|consentCurrent=", B(r.consentCurrent),
    "|envelopeMatches=", B(r.envelopeMatches),
    "|subjectExact=", B(r.subjectExact),
    "|recorded=", B(r.recorded),
    "|backendAvailable=", B(r.backendAvailable),
    "|prepared=", B(r.prepared),
    "|receivingAdmits=", B(ReceivingAdmits(r)), "\n";
}

method EmitEvidence(key: string, r: Report, cut: CutState) {
  var after := CutOnce(CutOnce(cut));
  var idem := B(after == CutOnce(cut));
  print "ALM01C1_EVID_ROW|", key,
    "|dumpAvailable=", B(r.dumpAvailable),
    "|dumpCount=", OptName(DumpCount(r));
  match DumpCount(r)
  case Present(n) => print "|dumpCountN=", n, "|cutIdempotent=", idem, "\n";
  case Absent => print "|dumpCountN=none", "|cutIdempotent=", idem, "\n";
}

method Main()
{
  // ---- positive pairs (P01: argv-projection discretionary ASK)
  EmitSelector("P01.enforce",
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true,
      false, false, false, true, false));
  EmitSelector("P01.learn",
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true,
      true, true, true, true, true));
  // ---- P02: opaque composition class with only-avoidable classification
  EmitSelector("P02.enforce",
    Facts(Ask, DiscretionaryOpaque, OnlyAvoidable, true, true, true, true,
      false, false, false, true, false));
  EmitSelector("P02.learn",
    Facts(Ask, DiscretionaryOpaque, OnlyAvoidable, true, true, true, true,
      true, true, true, true, true));
  // ---- P03: incumbent ordinary ALLOW (neutral)
  EmitSelector("P03.neutral",
    Facts(Allow, OtherSource, NoClass, true, true, true, true,
      true, true, true, true, true));
  // ---- P04: repeat, distinct occurrences
  EmitSelector("P04.repeat.first",
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true,
      true, true, true, true, true));
  EmitSelector("P04.repeat.second",
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true,
      true, true, true, true, true));
  // ---- negatives
  EmitSelector("N01.deny",
    Facts(Deny, OtherSource, NoClass, true, true, true, true,
      true, true, true, true, true));
  EmitSelector("N01.r5",
    Facts(Ask, HardFloorRisk, NoClass, true, true, true, true,
      true, true, true, true, true));
  EmitSelector("N02.nonavoidable",
    Facts(Ask, DiscretionaryOpaque, NonAvoidable, true, true, true, true,
      true, true, true, true, true));
  EmitSelector("N03.subject",
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true,
      true, true, true, false, true));
  EmitSelector("N04.revoked",
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true,
      false, true, true, true, true));
  EmitSelector("N05.envelope.drift",
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true,
      true, true, false, true, true));
  EmitSelector("N06.backend.absent",
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, false,
      true, true, true, true, true));
  EmitSelector("N07.unreserved",
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true,
      true, true, true, true, false));
  EmitSelector("N08.positive",
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true,
      true, true, true, true, true));

  // ---- receiving obligation rows
  EmitReceiving("R01.happy",
    Receiving(true, 7, 7, true, true, true, true, true, true, true));
  EmitReceiving("R02.revoked.after.await",
    Receiving(true, 7, 7, true, false, true, true, true, true, true));
  EmitReceiving("R03.generation.aba",
    Receiving(true, 7, 8, true, true, true, true, true, true, true));
  EmitReceiving("R04.envelope.drift",
    Receiving(true, 7, 7, true, true, false, true, true, true, true));
  EmitReceiving("R05.prepare.failed",
    Receiving(true, 7, 7, true, true, true, true, true, true, false));
  EmitReceiving("R06.backend.absent",
    Receiving(true, 7, 7, true, true, true, true, true, false, true));
  EmitReceiving("R07.unrecorded",
    Receiving(true, 7, 7, true, true, true, true, false, true, true));

  // ---- evidence obligation rows
  EmitEvidence("E01.available",
    Report("task-a", 2, 2, true), CutState(0, Report("task-a", 2, 2, true)));
  EmitEvidence("E02.unavailable",
    Report("task-a", 2, 0, false), CutState(0, Report("task-a", 2, 0, false)));
  EmitEvidence("E03.available.empty",
    Report("task-b", 0, 0, true), CutState(0, Report("task-b", 0, 0, true)));
}
