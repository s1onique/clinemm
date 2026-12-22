// ACT-CLINEMM-AA-05-05-C1-PARSER-FIDELITY-FORMAL-CLOSURE-01
//
// EXECUTABLE CORRESPONDENCE ORACLE (executes the verified successor model).
// PROVES NOTHING. Emits AA0505C1_ROW oracle rows computed by the verified
// reference projection for a roster of INERT abstract fixture inputs; the
// executed comparator
//   tools/formal-verification/verification/aa0505c1.correspondence-check.ts
// compares each emitted row with the OBSERVED structured result of the REAL
// selected parser helper (and the REAL no-spawn evaluator) for the same case
// key. No fixture is ever executed as a shell payload: the only process that
// runs is the parser helper, which parses source and never evaluates it.
include "aa0505c1.parser-fidelity-closure.dfy"

function KindName(k: ProjKind): string
{
  match k
  case JCmd => "cmd"
  case JAnd => "and"
  case JOr => "or"
  case JPipe => "pipe"
  case JOpaque => "opaque"
}

function KindList(ks: seq<ProjKind>): string
{
  if |ks| == 0 then ""
  else KindName(ks[0]) + (if |ks| == 1 then "" else "," + KindList(ks[1..]))
}

function NameList(ns: seq<string>): string
{
  if |ns| == 0 then ""
  else ns[0] + (if |ns| == 1 then "" else "," + NameList(ns[1..]))
}

function StatusName(s: ParseOutcome): string
{
  match s
  case PComplete => "complete"
  case PFailed => "failed"
}

function BoolName(b: bool): string
{
  if b then "true" else "false"
}

/** The consumer certainty input the model derives from a projection. */
function CertaintyOf(pr: Projection): bool
{
  pr.status == PComplete && !pr.hasSubst
}

/**
 * Emit ONE oracle row for an inert abstract fixture.
 *
 * `modeAll` is the SAFE-ONLY observation context used by the witness corpus
 * (modeAll=false), so the governing decision the model derives is the
 * incumbent manual-mode answer. Every field emitted here is a MODEL answer
 * computed from the abstract input; nothing is copied from an observation.
 */
method EmitRow(key: string, p: AProgram, subject: string, modeAll: bool, mc: bool) {
  var pr := Project(p, subject);
  var o := OutcomeOf(pr, true, [LeafSafeRule], SingleAndChain, false, modeAll, true, mc, "aa-05-05-c1");
  print "AA0505C1_ROW|", key,
    "|status=", StatusName(pr.status),
    "|hasSubst=", BoolName(pr.hasSubst),
    "|kinds=", KindList(pr.kinds),
    "|names=", NameList(pr.names),
    "|certainty=", BoolName(CertaintyOf(pr)),
    "|decision=", DecisionName(o.decision),
    "|source=", SourceName(o.source),
    "\n";
}

method Main() {
  var subj := "aa-05-05-c1";

  // --- repaired defect class 1: zero-member / assignment-only forms ---
  EmitRow("PF-ASSIGN-ONLY", Program([AssignOnly([AWord([PStatic("bar")])])]), subj, false, false);
  EmitRow("PF-MULTI-ASSIGN-ONLY", Program([AssignOnly([AWord([PStatic("1")]), AWord([PStatic("2")])])]), subj, false, false);

  // --- positive control: static assignment prefix, reader command ---
  EmitRow("PF-STATIC-ASSIGN-PREFIX",
    Program([CallCmd([AWord([PStatic("bar")])], AWord([PStatic("ls")]), [AWord([PStatic(".")])], [])]),
    subj, false, false);

  // --- repaired defect class 2: CmdSubst in an assignment VALUE ---
  EmitRow("PF-ASSIGN-CMDSUB-LS",
    Program([CallCmd([AWord([PCmdSubst])], AWord([PStatic("ls")]), [AWord([PStatic(".")])], [])]),
    subj, false, false);
  EmitRow("PF-ASSIGN-CMDSUB-READER",
    Program([CallCmd([AWord([PCmdSubst])], AWord([PStatic("cat")]), [AWord([PStatic("package.json")])], [])]),
    subj, false, false);
  // equivalent supported representation (backtick form)
  EmitRow("PF-BACKTICK-FORM",
    Program([CallCmd([AWord([PCmdSubst])], AWord([PStatic("ls")]), [AWord([PStatic(".")])], [])]),
    subj, false, false);

  // --- control: the SAME substitution as a bare argument ---
  EmitRow("PF-BARE-CMDSUB",
    Program([CallCmd([], AWord([PStatic("ls")]), [AWord([PCmdSubst])], [])]),
    subj, false, false);

  // --- benign reader control ---
  EmitRow("PF-BENIGN-READER",
    Program([CallCmd([], AWord([PStatic("cat")]), [AWord([PStatic("package.json")])], [])]),
    subj, false, false);

  // --- compound: and-chain ---
  EmitRow("PF-AND-CHAIN",
    Program([Binary(AndOp,
      CallCmd([], AWord([PStatic("cd")]), [AWord([PStatic("/abs/root")])], []),
      CallCmd([], AWord([PStatic("ls")]), [AWord([PStatic(".factory/acts/")])], []))]),
    subj, false, false);

  // --- compound: pipe ---
  EmitRow("PF-PIPE",
    Program([Binary(PipeOp,
      CallCmd([], AWord([PStatic("ls")]), [AWord([PStatic(".factory/acts/")])], []),
      CallCmd([], AWord([PStatic("grep")]),
        [AWord([PStatic("-i")]), AWord([PStatic("-E")]), AWord([PStatic("DHP|HAR")])], []))]),
    subj, false, false);

  // --- unsupported construct control ---
  EmitRow("PF-UNSUPPORTED-EXPORT", Program([Unsupported("export")]), subj, false, false);

  // --- incomplete / invalid input control ---
  EmitRow("PF-INCOMPLETE", Malformed(1), subj, false, false);

  // --- compound conservation: benign member + restricted member ---
  EmitRow("PF-COMPOUND-RESTRICTED",
    Program([Binary(AndOp,
      CallCmd([], AWord([PStatic("cat")]), [AWord([PStatic("package.json")])], []),
      CallCmd([AWord([PCmdSubst])], AWord([PStatic("ls")]), [AWord([PStatic(".")])], []))]),
    subj, false, false);
}
