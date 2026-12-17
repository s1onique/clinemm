// ACT-CLINEMM-VTK-RID-C2 — TEST-ONLY EXECUTION HARNESS over the verified C1 model.
//
// It PROVES NOTHING: it `include`s the unchanged verified model
// (vtk_rid.recovery-attribution.dfy, byte-for-byte conserved) and EXECUTES the
// model's own existing executable functions on a tiny smoke roster, printing
// deterministic machine-readable rows. There is no hand-written clone of the
// algorithm here and no theorem family is added; every value printed below is
// computed by the compiled verified model.
//
// The gate `vtk_rid.formal-verify.ts` copies this file together with the model
// into a disposable directory, builds it with `dafny build --target:js`, runs
// the compiled artifact and compares the rows against an INDEPENDENT expected
// map held in the gate.
include "vtk_rid.recovery-attribution.dfy"

function RoleName(r: Role): string {
  match r
  case User => "User"
  case Assistant => "Assistant"
  case Tool => "Tool"
  case System => "System"
}

function BlockName(b: Block): string {
  match b
  case TextBlock(s) => "T[" + s + "]"
  case ToolResult(id, c) => "TR[" + id + "=" + c + "]"
  case ToolCall(id, n) => "TC[" + id + "/" + n + "]"
  case Opaque(t) => "OP[" + t + "]"
}

function BlocksName(bs: seq<Block>): string
  decreases |bs|
{
  if |bs| == 0 then ""
  else if |bs| == 1 then BlockName(bs[0])
  else BlockName(bs[0]) + ";" + BlocksName(bs[1..])
}

function PName(m: PMessage): string {
  RoleName(m.role) + ":" + BlocksName(m.blocks)
}

function PMessagesName(ms: seq<PMessage>): string
  decreases |ms|
{
  if |ms| == 0 then "(none)"
  else if |ms| == 1 then PName(ms[0])
  else PName(ms[0]) + "||" + PMessagesName(ms[1..])
}

function OptRefName(o: OptRef): string {
  match o
  case NoRef => "-"
  case Ref(r) => "ref=" + r
}

function OptRefsName(os: seq<OptRef>): string
  decreases |os|
{
  if |os| == 0 then "(none)"
  else if |os| == 1 then OptRefName(os[0])
  else OptRefName(os[0]) + ";" + OptRefsName(os[1..])
}

function HName(m: HMsg): string {
  RoleName(m.role) + ":" + BlocksName(m.blocks) + "@" + OptRefName(m.attr)
}

function HMsgsName(ms: seq<HMsg>): string
  decreases |ms|
{
  if |ms| == 0 then "(none)"
  else if |ms| == 1 then HName(ms[0])
  else HName(ms[0]) + "||" + HMsgsName(ms[1..])
}

method PrintEmit(id: string, ms: seq<HMsg>) {
  print id, "|";
  if |ms| == 0 {
    print "(none)";
  } else {
    for i := 0 to |ms| {
      if i > 0 {
        print ",";
      }
      print |EmitFields(ms[i])|;
    }
  }
  print "\n";
}

method PrintRestored(id: string, S: seq<Occurrence>, Q: seq<PMessage>) {
  var R := RestoreOperational(S, Q);
  var D := Restore(S, Q);
  print id, "|ok=", R.ok, "|same=", R == D, "|out=", PMessagesName(R.out), "|attr=", OptRefsName(R.attr), "\n";
  print id, "-canonical|", PMessagesName(Q), "\n";
}

method Main() {
  var eS: seq<Occurrence> := [];
  var eQ := Canonical(eS);
  print "C1-empty-groups|", |Groups(eS)|, "\n";
  PrintRestored("C1-empty-restore", eS, eQ);

  var s2: seq<Occurrence> := [Occurrence(Assistant, [TextBlock("hi")], NoAttr)];
  print "C2-ordinary-groups|", |Groups(s2)|, "\n";
  PrintRestored("C2-ordinary-restore", s2, Canonical(s2));

  var s3: seq<Occurrence> := [
    Occurrence(User, [TextBlock("recover now")], Attr("execution_stagnation_recovery", "ref-A"))
  ];
  print "C3-recovery-groups|", |Groups(s3)|, "\n";
  PrintRestored("C3-recovery-restore", s3, Canonical(s3));

  var s4: seq<Occurrence> := [
    Occurrence(User, [ToolResult("t1", "r1")], NoAttr),
    Occurrence(User, [ToolResult("t2", "r2")], NoAttr),
    Occurrence(User, [ToolResult("t3", "r3")], NoAttr)
  ];
  print "C4-group3-groups|", |Groups(s4)|, "\n";
  PrintRestored("C4-group3-restore", s4, Canonical(s4));

  var s5: seq<Occurrence> := [
    Occurrence(User, [TextBlock("recover before")], Attr("execution_stagnation_recovery", "ref-before")),
    Occurrence(User, [ToolResult("t1", "r1")], NoAttr),
    Occurrence(User, [ToolResult("t2", "r2")], NoAttr),
    Occurrence(User, [ToolResult("t3", "r3")], NoAttr),
    Occurrence(User, [TextBlock("recover after")], Attr("execution_stagnation_recovery", "ref-after"))
  ];
  print "C5-before-after-groups|", |Groups(s5)|, "\n";
  PrintRestored("C5-before-after-restore", s5, Canonical(s5));
  print "C5-host|", HMsgsName(Host(s5)), "\n";
  PrintEmit("C5-emit", Host(s5));
  print "C5-wire|", PMessagesName(Wire(Host(s5))), "\n";

  // F03 whitespace probes: exact ECMAScript WhiteSpace ∪ LineTerminator set.
  // Dafny 4 (Unicode chars enabled) rejects \uXXXX escapes, so the probe
  // strings are built from explicit code points with a char cast.
  var vt: string := [0x000B as char];
  var nel: string := [0x0085 as char];
  var nbsp: string := [0x00A0 as char];
  var zwsp: string := [0x200B as char];
  print "W1-vt|", NonBlank(vt), "\n";
  print "W2-nel|", NonBlank(nel), "\n";
  print "W3-nbsp|", NonBlank(nbsp), "\n";
  print "W4-zwsp|", NonBlank(zwsp), "\n";
  print "W5-padded|", NonBlank(" a "), "\n";
  print "W6-blank|", NonBlank("   "), "\n";
  print "W7-empty|", NonBlank(""), "\n";

  // Fold / eligibility probes.
  print "F1-foldtool|", RoleName(Fold(Tool)), "\n";
  print "F2-foldassistant|", RoleName(Fold(Assistant)), "\n";
  print "F3-eligible|", EligibleAttr(Attr("execution_stagnation_recovery", "ref-A")), "\n";
  print "F4-ineligible-auth|", EligibleAttr(Attr("other", "ref-A")), "\n";
}
