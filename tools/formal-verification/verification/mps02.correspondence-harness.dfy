// ACT-CLINEMM-MPS-02-SKILL-INVOCATION-MODE-AND-DISCOVERY-INTEROPERABILITY-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified decision contract).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// decision functions (`Normalize`, `InModelCatalog`, `Decide`) over the frozen
// finite population, so every emitted row is a PRODUCED value from the
// verified contract — not a value restated in TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/mps02.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/mps02witness
//   bun <clean-disposable-dir>/mps02witness.js
include "mps02.skill-invocation-mode.dfy"

function RawName(r: RawMode): string
{
  match r
  case Absent => "absent"
  case BoolFalse => "false"
  case BoolTrue => "true"
  case Malformed => "malformed"
}

function ChannelName(c: Channel): string
{
  match c
  case ModelChannel => "model"
  case UserChannel => "user"
}

function OriginName(o: Origin): string
{
  match o
  case HostUser => "host"
  case ModelControlled => "model"
}

function DecisionName(d: Decision): string
{
  match d
  case Invoke(_) => "invoke"
  case Refuse => "refuse"
}

function BoolName(b: bool): string
{
  if b then "true" else "false"
}

/**
 * Emit the complete finite population:
 *   4 raw modes x 2 enabled x 2 model admission x 2 channels x 2 origins = 64 rows
 * plus the fixed identity used for the row (id = 7, arbitrary but fixed) and
 * the model-catalogue membership of the record.
 *
 * `Main` asserts NOTHING: the correspondence runner compares these rows against
 * the production decision seam observed through REAL production functions.
 */
method Main()
{
  var raws: seq<RawMode> := [Absent, BoolFalse, BoolTrue, Malformed];
  var chs: seq<Channel> := [ModelChannel, UserChannel];
  var origins: seq<Origin> := [HostUser, ModelControlled];
  for i := 0 to |raws| {
    for e := 0 to 2 {
      var enabled := e == 1;
      for a := 0 to 2 {
        var admitted := a == 1;
        var rec := Record(7, enabled, raws[i], admitted);
        var cat := InModelCatalog(rec);
        for c := 0 to |chs| {
          for o := 0 to |origins| {
            var d := Decide(rec, chs[c], origins[o]);
            print RawName(raws[i]), "|", BoolName(enabled), "|", BoolName(admitted),
                  "|", ChannelName(chs[c]), "|", OriginName(origins[o]),
                  "|", BoolName(cat), "|", DecisionName(d), "\n";
          }
        }
      }
    }
  }
  EmitC1Roster();
}

// ===========================================================================
// ACT-CLINEMM-MPS-02-C1 — executable C1 roster (FC1-1..FC1-4)
//
// Every emitted value is PRODUCED by the verified model's own functions
// (`DecideModelAt`, `OfferedChoices`, `ExpandAtHostEntry`, `NameFloor`,
// `DescriptionSpend`, `RenderedLength`). Nothing here restates an expected
// result: the correspondence runner compares these rows against the ACTUAL
// production seams.
// ===========================================================================

/** Mode name for the expansion rows. */
function ModeLabel(m: Mode): string
{
  match m
  case Ordinary => "ordinary"
  case UserOnly => "user-only"
}

/** Command kind name for the expansion rows. */
function KindLabel(k: CommandKind): string
{
  match k
  case SkillCommand => "skill"
  case WorkflowCommand => "workflow"
}

/** The description spend that the budget actually permits (nat-safe). */
function SpendFor(items: seq<BudgetItem>, limit: nat): nat
{
  var floor := NameFloor(items);
  if floor > limit then 0 else DescriptionSpend(items, limit - floor)
}

/** A homogeneous budget roster of `n` identical items (executable only). */
function FillBudget(n: nat, item: BudgetItem): seq<BudgetItem>
  decreases n
{
  if n == 0 then []
  else [item] + FillBudget(n - 1, item)
}

/**
 * Emit ONE competing-candidate row:
 *   C1|<caseId>|n=<count>|c<address>:<bare>:<recordId>:<enabled>:<raw>:<admitted>...
 *   |req=<n>|res=<resolved|ambiguous|notfound>|dec=<...>|off=...
 * The candidate identities, the resolution category, the decision identity and
 * the offered choices are all printed from the model's own functions.
 *
 * ACT-CLINEMM-MPS-02-C2: `res=` (from `Resolve`) and the per-candidate record
 * fields (enabled / raw mode / admission) are additional OUTPUT FIELDS emitted
 * from the existing verified model — no new semantics, no theorem change.
 */
method EmitCandidateCase(id: string, cs: seq<Candidate>, req: nat)
{
  var d := DecideModelAt(cs, req);
  var offered := OfferedChoices(cs, req);
  var r := Resolve(cs, req);
  print "C1|", id, "|n=", |cs|;
  for i := 0 to |cs| {
    print "|c", cs[i].address, ":", cs[i].bare, ":", cs[i].record.id,
          ":", BoolName(cs[i].record.enabled), ":",
          RawName(cs[i].record.raw), ":", BoolName(cs[i].record.modelAdmitted);
  }
  print "|req=", req, "|res=";
  if r.NotResolved? {
    print "notfound";
  } else if r.ResolvedCandidate? {
    print "resolved";
  } else {
    print "ambiguous";
  }
  print "|dec=";
  if d.Invoke? {
    print "invoke:", d.id;
  } else {
    print "refuse";
  }
  print "|off=", |offered|;
  for i := 0 to |offered| {
    print ":", offered[i].address;
  }
  print "\n";
}

/** Emit the competing-candidate roster (FC1-1 / FC1-2). */
method EmitCandidateRoster()
{
  // Native user-only `shared`: address 7, bare `shared` = 7.
  var nativeUserOnly := Candidate(7, 7, Record(7, true, BoolTrue, true));
  // Differently-namespaced ORDINARY `shared`: address 2, bare 7.
  var pluginOrdinary := Candidate(2, 7, Record(2, true, BoolFalse, true));
  // A second namespaced user-only `shared`: address 3, bare 7.
  var privateShared := Candidate(3, 7, Record(3, true, BoolTrue, true));
  // A disabled ordinary `shared`: address 4, bare 7, enabled = false.
  var disabledShared := Candidate(4, 7, Record(4, false, BoolFalse, true));
  // A second all-restricted collision: address 5, bare 7.
  var hiddenShared := Candidate(5, 7, Record(5, true, BoolTrue, true));
  // An ordinary `shared` reachable only by its bare name: address 6, bare 7.
  var plainOrdinary := Candidate(6, 7, Record(6, true, BoolFalse, true));
  // ACT-CLINEMM-MPS-02-C2 H1: a DISABLED native exact `shared` (address 7,
  // bare 7). Exact precedence makes the disabled exact identity terminal.
  var nativeDisabledExact := Candidate(7, 7, Record(7, false, BoolFalse, true));
  // ACT-CLINEMM-MPS-02-C2 H2: an ENABLED ORDINARY native exact `shared`
  // (address 7, bare 7). Exact precedence selects it even with a user-only
  // same-bare-name suffix present.
  var nativeOrdinaryExact := Candidate(7, 7, Record(7, true, BoolFalse, true));

  EmitCandidateCase("R1_exact_native_user_only_with_plugin_ordinary",
    [nativeUserOnly, pluginOrdinary], 7);
  EmitCandidateCase("R1_explicit_ordinary_address",
    [nativeUserOnly, pluginOrdinary], 2);
  EmitCandidateCase("R1_reversed_order_exact_user_only",
    [pluginOrdinary, nativeUserOnly], 7);
  EmitCandidateCase("R1_mixed_ambiguity",
    [privateShared, pluginOrdinary], 7);
  EmitCandidateCase("R1_all_restricted_collision",
    [privateShared, hiddenShared], 7);
  EmitCandidateCase("R1_disabled_shadow_ambiguity",
    [disabledShared, pluginOrdinary], 7);
  EmitCandidateCase("R1_ordinary_bare_unique",
    [nativeUserOnly, plainOrdinary], 6);
  EmitCandidateCase("R1_ordinary_only_exact",
    [plainOrdinary], 6);
  EmitCandidateCase("R1_unknown_request",
    [nativeUserOnly, pluginOrdinary], 99);
  // ACT-CLINEMM-MPS-02-C2: two additional distinct semantic keys exercising
  // the EXISTING Resolve / DecideModelAt / OfferedChoices — no new semantics.
  EmitCandidateCase("H1_disabled_exact_with_ordinary_suffix",
    [nativeDisabledExact, pluginOrdinary], 7);
  EmitCandidateCase("H2_ordinary_exact_with_user_only_suffix",
    [nativeOrdinaryExact, privateShared], 7);
}

/** Emit the host-expansion roster (FC1-3): mode x kind x expandSkillCommands. */
method EmitExpansionRoster()
{
  var modes: seq<Mode> := [Ordinary, UserOnly];
  var kinds: seq<CommandKind> := [SkillCommand, WorkflowCommand];
  for m := 0 to |modes| {
    for k := 0 to |kinds| {
      for e := 0 to 2 {
        var expand := e == 1;
        print "E1|", ModeLabel(modes[m]), "|", KindLabel(kinds[k]), "|",
              BoolName(expand), "|", BoolName(ExpandAtHostEntry(modes[m], kinds[k], expand)),
              "|", ExpansionCount(modes[m], kinds[k], expand), "\n";
      }
    }
  }
}

/** Emit the abstract catalogue budget rows (FC1-4). */
method EmitBudgetRoster()
{
  // The production regression roster: 20 entries, addressLen 38, descLen 100.
  var roster := FillBudget(20, BudgetItem(38, 100));
  print "B1|roster20|n=", |roster|, "|floor=", NameFloor(roster),
        "|spend=", SpendFor(roster, 1200),
        "|rendered=", RenderedLength(roster, 1200), "\n";

  // A 40-entry name floor that alone exceeds the 1200 budget (40-char names).
  var flood := FillBudget(40, BudgetItem(40, 100));
  print "B1|flood40|n=", |flood|, "|floor=", NameFloor(flood),
        "|spend=", SpendFor(flood, 1200),
        "|rendered=", RenderedLength(flood, 1200), "\n";

  // Two entries: exact budget boundary behaviour.
  var pair := FillBudget(2, BudgetItem(38, 100));
  print "B1|pair2_1200|n=", |pair|, "|floor=", NameFloor(pair),
        "|spend=", SpendFor(pair, 1200),
        "|rendered=", RenderedLength(pair, 1200), "\n";
  print "B1|pair2_200|n=", |pair|, "|floor=", NameFloor(pair),
        "|spend=", SpendFor(pair, 200),
        "|rendered=", RenderedLength(pair, 200), "\n";
  print "B1|pair2_50|n=", |pair|, "|floor=", NameFloor(pair),
        "|spend=", SpendFor(pair, 50),
        "|rendered=", RenderedLength(pair, 50), "\n";
}

/** Emit the C1 roster (called from Main). */
method EmitC1Roster()
{
  EmitCandidateRoster();
  EmitExpansionRoster();
  EmitBudgetRoster();
}
