// ACT-CLINEMM-HAA-04-03-C5 — EXECUTABLE CROSS-CHECK HARNESS (binding
// qualification). Proves nothing. Executes the VERIFIED C3-A01 / C4-B1 / C4-B2
// / C4-B3 decisions over a fixed deterministic grid and prints canonical rows so
// the TS cross-check can compare the REAL production decisions (the activation
// resolver, the archive builder's row/summary decision, the incident-scope
// admission) against them.
//
// Translate:
//   dafny translate js --include-runtime haa0403c5.harness.dfy -o <dir>/harness
//   bun <dir>/harness.js
include "haa0403c5.binding-qualification.dfy"

method PrintStatus(s: JoinStatus) {
  match s
    case Joined(atts) => { print "joined:"; print |atts|; }
    case Unjoined => print "unjoined";
    case Ambiguous => print "ambiguous";
    case Unknown => print "unknown";
}

method PrintCounts(c: Counts) {
  print c.joinedPreparations, ",", c.unjoinedPreparations, ",", c.ambiguousPreparations, ",",
    c.unknownIdentityPreparations, ",", c.certifiedAttempts, ",", c.attemptsWithKnownUsage, ",",
    c.attemptsWithUnknownUsage;
}

method PrintAvailability(a: Availability) {
  match a
    case AAvailable => print "AVAILABLE";
    case ACaptureDisabled => print "CAPTURE_DISABLED";
    case ANoEvents => print "NO_EVENTS";
    case AUnavailable => print "UNAVAILABLE";
    case APartial => print "PARTIAL";
}

method A01Row(tag: string, p: Profile, o: OverrideToken) {
  print "A01|", tag, "|";
  if PublishedBit(PublicationFor(p, o)) { print "armed"; } else { print "off"; }
  print "\n";
}

method A01Grid() {
  A01Row("dogfood/absent", PDogfood, OAbsent);
  A01Row("dogfood/on", PDogfood, OOn);
  A01Row("dogfood/off", PDogfood, OOff);
  A01Row("public/absent", PPublic, OAbsent);
  A01Row("public/on", PPublic, OOn);
  A01Row("public/off", PPublic, OOff);
}

method B1Row(tag: string, identity: MaybeKey, invs: seq<Invocation>, s: nat) {
  print "B1|", tag, "|";
  PrintStatus(JoinOne(identity, invs, s));
  print "\n";
}

method B1Grid() {
  var one: seq<Invocation> := [Invocation(7, Key(1), [AttemptRow(11, false, UsageKnown(120, 30))])];
  var twoSameKey: seq<Invocation> := [
    Invocation(7, Key(1), [AttemptRow(11, false, UsageKnown(120, 30))]),
    Invocation(7, Key(1), [AttemptRow(12, false, UsageKnown(120, 30))])
  ];
  var foreign: seq<Invocation> := [Invocation(8, Key(1), [AttemptRow(11, false, UsageKnown(120, 30))])];
  var otherKey: seq<Invocation> := [Invocation(7, Key(4), [AttemptRow(11, false, UsageKnown(120, 30))])];
  B1Row("missing-identity", KeyMissing, one, 7);
  B1Row("unique", Key(1), one, 7);
  B1Row("zero", Key(2), one, 7);
  B1Row("multi", Key(1), twoSameKey, 7);
  B1Row("foreign-scope", Key(1), foreign, 7);
  B1Row("other-key-equal-usage", Key(1), otherKey, 7);
}

method B2Row(tag: string, rows: seq<Row>) {
  print "B2|", tag, "|";
  PrintCounts(CountRows(rows));
  print "\n";
}

method B2Grid() {
  B2Row("joined-one-known", [Row(Key(1), Joined([AttemptRow(11, false, UsageKnown(120, 30))]))]);
  B2Row("joined-two-equal-usage", [
    Row(Key(1), Joined([AttemptRow(11, false, UsageKnown(120, 30)), AttemptRow(12, false, UsageKnown(120, 30))]))
  ]);
  B2Row("joined-known-and-unknown", [
    Row(Key(1), Joined([AttemptRow(11, false, UsageKnown(120, 30)), AttemptRow(12, false, UsageUnknown)]))
  ]);
  B2Row("unjoined", [Row(Key(2), Unjoined)]);
  B2Row("ambiguous", [Row(Key(1), Ambiguous)]);
  B2Row("unknown-identity", [Row(KeyMissing, Unknown)]);
  B2Row("mixed", [
    Row(Key(1), Joined([AttemptRow(11, false, UsageKnown(120, 30))])),
    Row(Key(2), Unjoined),
    Row(KeyMissing, Unknown),
    Row(Key(3), Ambiguous)
  ]);
}

method B3Row(tag: string, producerPresent: bool, armed: bool, n: nat, truncated: bool, evicted: nat) {
  print "B3|", tag, "|";
  PrintAvailability(AttributionAvailability(producerPresent, armed, n, truncated));
  print "|coverage=";
  print CoverageCode(Ring(256, n, n, evicted));
  print "\n";
}

method B3Grid() {
  B3Row("producer-absent", false, false, 0, false, 0);
  B3Row("capture-disabled", true, false, 0, false, 0);
  B3Row("no-events", true, true, 0, false, 0);
  B3Row("truncated", true, true, 1, true, 1);
  B3Row("available", true, true, 1, false, 0);
  B3Row("unresolved-public-absent", true, PublishedBit(PublicationFor(PPublic, OAbsent)), 0, false, 0);
}

method B3RowsRow(
  tag: string,
  incident: IncidentIdentity,
  records: seq<PreparedObservation>,
  invs: seq<Invocation>,
  fault: bool
) {
  print "B3R|", tag, "|rows=";
  print |RowsFor(incident, records, invs, fault)|;
  print "|";
  PrintCounts(CountRows(RowsFor(incident, records, invs, fault)));
  print "\n";
}

method B3RowsGrid() {
  var recs: seq<PreparedObservation> := [
    PreparedObservation(7, 7, Key(1)),
    PreparedObservation(8, 8, Key(1))
  ];
  var invs: seq<Invocation> := [Invocation(7, Key(1), [AttemptRow(11, false, UsageKnown(120, 30))])];
  B3RowsRow("own-scope", KnownIdentity(7, 7), recs, invs, false);
  B3RowsRow("unknown-incident", UnknownIdentity, recs, invs, false);
  B3RowsRow("fault", KnownIdentity(7, 7), recs, invs, true);
  B3RowsRow("no-retained-record", KnownIdentity(9, 9), recs, invs, false);
}

method Main() {
  A01Grid();
  B1Grid();
  B2Grid();
  B3Grid();
  B3RowsGrid();
}
